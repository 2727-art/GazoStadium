import {
  CustomProvider,
  ReCaptchaEnterpriseProvider,
  initializeAppCheck,
  onTokenChanged,
  setTokenAutoRefreshEnabled,
} from "./assets/firebase/firebase-app-check-AI5YAVGB.js";
import { appCheckRecaptchaEnterpriseSiteKey } from "./firebase-config.js?v=app-check-v3";

let appCheck = null;
let gameRefreshNeeded = false;

function base64UrlJson(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/u, "");
}

function createEmulatorAppCheckToken(firebaseApp) {
  const projectId = String(firebaseApp?.options?.projectId || "");
  const appId = String(firebaseApp?.options?.appId || "");
  if (!projectId.startsWith("demo-") || !appId) {
    throw new Error("App Check emulator token requires an isolated demo project.");
  }
  const issuedAt = Math.floor(Date.now() / 1_000);
  return [
    base64UrlJson({ alg: "none", typ: "JWT" }),
    base64UrlJson({
      aud: [`projects/${projectId}`],
      exp: issuedAt + 3_600,
      iat: issuedAt,
      iss: `https://firebaseappcheck.googleapis.com/${projectId}`,
      sub: appId,
    }),
    "emulator",
  ].join(".");
}

export function initializeHariaiAppCheck(firebaseApp) {
  if (appCheck) return appCheck;
  const isLocalhost = ["127.0.0.1", "localhost"].includes(location.hostname);
  const searchParams = new URLSearchParams(location.search);
  if (isLocalhost && searchParams.has("firebaseEmulators")) {
    const token = createEmulatorAppCheckToken(firebaseApp);
    appCheck = initializeAppCheck(firebaseApp, {
      provider: new CustomProvider({
        getToken: async () => ({
          token,
          expireTimeMillis: Date.now() + 3_600_000,
        }),
      }),
      isTokenAutoRefreshEnabled: false,
    });
    return appCheck;
  }
  // 読み取り専用previewは本番App Checkへ接続しません。
  if (isLocalhost
      && (searchParams.has("marketPreview")
        || searchParams.has("aiTextTrainingPreview")
        || searchParams.has("rouletteTrainingPreview"))) {
    return null;
  }
  const siteKey = String(appCheckRecaptchaEnterpriseSiteKey || "").trim();
  if (!siteKey) return null;
  if (isLocalhost && searchParams.has("appCheckDebug")) {
    self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  }
  appCheck = initializeAppCheck(firebaseApp, {
    provider: new ReCaptchaEnterpriseProvider(siteKey),
    // The landing page fetches one protected RTDB snapshot. The SDK still
    // supplies App Check on demand, without a timer for an idle menu.
    isTokenAutoRefreshEnabled: false,
  });
  gameRefreshNeeded = firebaseApp.automaticDataCollectionEnabled !== false;
  return appCheck;
}

// Promote once, before any game session starts. Keep refreshing throughout
// play, including background listeners and subsequent returns to the menu.
export function enableGameAppCheck() {
  if (!gameRefreshNeeded) return;
  setTokenAutoRefreshEnabled(appCheck, true);
  // As in the SDK's automatic bootstrap, start the refresh cycle even when
  // Functions is the first consumer and no database listener exists yet.
  onTokenChanged(appCheck, () => {});
  gameRefreshNeeded = false;
}
