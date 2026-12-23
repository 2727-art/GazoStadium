import { httpsCallable as sdkCallable } from "./assets/firebase/firebase-functions-TFNFZUKR.js";
import { auth } from "./firebase-session-services.mjs?v=quest-facilities-v1";
import { assertHariaiUser } from "./auth-session.js?v=auth-session-v1-lazy-loading-v1-mobile-loading-v1";
import { createTokenGate } from "./auth-session-core.mjs?v=auth-session-v2";

const ready = createTokenGate(assertHariaiUser);

// Gate only ordinary signed-in requests. Each operation still goes through
// the SDK (including App Check) independently, with its original options.
export function httpsCallable(functions, name, options) {
  const send = sdkCallable(functions, name, options);
  if (options?.limitedUseAppCheckTokens || name === "accountTransfer" || name === "freeTableInvitePreview") return send;
  return data => ready(data?.expectedUid ?? auth.currentUser?.uid, () => send(data));
}
