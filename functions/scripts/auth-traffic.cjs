"use strict";

// node functions/scripts/auth-traffic.cjs [--baseline-only] [--json]
// Exercise the shipped browser SDK with offline responses and a virtual clock.
// Counts token requests and provider calls, not production charges or byte sizes.
const assert = require("node:assert/strict");
const { mock } = require("node:test");
const manifest = require("../../assets/firebase/manifest.json");
const sdk = name => import("../../" + manifest.entries[name]);
const baselineOnly = process.argv.includes("--baseline-only");
const hour = 3_600_000;
const uid = "demo-user";
const rows = [];
let now = Date.parse("2026-12-23T01:00:00Z");
let counts;
let latestToken;
const limitedChecks = new Set();

function resetCounts() {
  counts = { refresh: 0, appCheck: 0, callables: 0, bothHeaders: 0 };
}

// Never send a request, even if a future SDK changes the endpoint.
async function offlineResponse(url, init) {
  const endpoint = new URL(url);
  assert.equal(endpoint.hostname, "127.0.0.1");
  switch (endpoint.pathname.split("/").pop()) {
    case "accounts:signUp":
      latestToken = "demo-initial";
      return Response.json({ localId: uid, idToken: latestToken, refreshToken: "demo-renew", expiresIn: "3600" });
    case "accounts:lookup":
      return Response.json({ users: [{ localId: uid, createdAt: String(now), lastLoginAt: String(now) }] });
    case "token":
      counts.refresh++;
      latestToken = "demo-refreshed-" + now;
      return Response.json({ access_token: latestToken, refresh_token: "demo-renew", expires_in: "3600" });
    case "testAction":
    case "testLimitedAction": {
      counts.callables++;
      const headers = new Headers(init.headers);
      const attestation = headers.get("x-firebase-appcheck");
      if (headers.get("authorization") === "Bearer " + latestToken &&
          attestation?.startsWith("demo-check-")) counts.bothHeaders++;
      if (endpoint.pathname.endsWith("/testLimitedAction")) limitedChecks.add(attestation);
      const { data } = JSON.parse(init.body);
      assert.equal(data.expectedUid, uid);
      return Response.json({ result: data.index });
    }
    default:
      throw Error("Unexpected request in offline SDK test");
  }
}

async function measure(mode, createTokenGate) {
  resetCounts();
  const { initializeApp } = await sdk("app");
  const { initializeAuth, inMemoryPersistence, signInAnonymously, connectAuthEmulator } = await sdk("auth");
  const { initializeAppCheck, CustomProvider } = await sdk("app-check");
  const { getFunctions, connectFunctionsEmulator, httpsCallable } = await sdk("functions");
  const app = initializeApp({ apiKey: "demo-key", projectId: "demo-gazostadium", appId: "1:00000000:web:0000" }, mode);
  let issued = 0;
  initializeAppCheck(app, {
    // Keep background timers out of this request-driven comparison.
    isTokenAutoRefreshEnabled: false,
    provider: new CustomProvider({
      async getToken() {
        counts.appCheck++;
        return { token: "demo-check-" + (++issued), expireTimeMillis: now + hour };
      },
    }),
  });
  const auth = initializeAuth(app, { persistence: inMemoryPersistence });
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const functions = getFunctions(app);
  connectFunctionsEmulator(functions, "127.0.0.1", 5001);
  const action = httpsCallable(functions, "testAction");
  const limited = httpsCallable(functions, "testLimitedAction", { limitedUseAppCheckTokens: true });
  await signInAnonymously(auth);
  assert.equal(auth.currentUser.uid, uid);
  const ready = createTokenGate?.(() => auth.currentUser);

  async function batch(scenario, n, expectedRefresh, expectedChecks, callable = action) {
    resetCounts();
    const results = await Promise.all(Array.from({ length: n }, async (_, index) => {
      const dispatch = () => callable({ index, expectedUid: uid });
      const response = ready && callable === action ? await ready(uid, dispatch) : await dispatch();
      return response.data;
    }));
    assert.deepEqual(results, Array.from({ length: n }, (_, i) => i));
    assert.deepEqual(counts, { refresh: expectedRefresh, appCheck: expectedChecks, callables: n, bothHeaders: n },
      mode + " " + scenario);
    rows.push({ mode, scenario, ...counts });
  }

  // Initial sign-in has already populated both caches and is excluded.
  await batch("valid", 6, 0, 0);
  now += hour + 1000;
  await batch("expired", 6, ready ? 1 : 6, 1);
  await batch("valid-again", 6, 0, 0);
  now += hour + 1000;
  await batch("next-expiration", 1, 1, 1);
  limitedChecks.clear();
  await batch("limited-use", 2, 0, 2, limited);
  assert.equal(limitedChecks.size, 2, "limited-use tokens must not be shared");
}

async function run() {
  globalThis.self = globalThis;
  mock.method(globalThis, "fetch", offlineResponse);
  mock.method(Date, "now", () => now);
  await measure("before");
  if (!baselineOnly) {
    const { createTokenGate } = await import("../../auth-session-core.mjs");
    assert.equal(typeof createTokenGate, "function");
    await measure("after", createTokenGate);
  }
  if (process.argv.includes("--json")) console.log(JSON.stringify({ sdk: manifest.version, rows }));
  else console.table(rows);
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => mock.restoreAll());
