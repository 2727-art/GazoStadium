"use strict";

// node functions/scripts/app-check-traffic.cjs [--baseline-only] [--json]
// Offline, with the same Firebase Web version as the browser bundle. Run the
// real bootstrap, token cache and refresher. Only attestation and time are
// simulated. Provider calls are not measurements of billable assessments.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { mock } = require("node:test");
const { initializeApp, SDK_VERSION } = require("firebase-web/app");
const { CustomProvider, initializeAppCheck, setTokenAutoRefreshEnabled,
  onTokenChanged, getToken, getLimitedUseToken } = require("firebase-web/app-check");

const root = path.resolve(__dirname, "../..");
const baselineOnly = process.argv.includes("--baseline-only");
const versions = {
  // Production settings before stage 5, with the same fake provider as after.
  before: `
    function initializeHariaiAppCheck(app) {
      return initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(),
        isTokenAutoRefreshEnabled: true });
    }`,
};
if (!baselineOnly) versions.after = fs.readFileSync(path.join(root, "firebase-app-check.js"), "utf8");
const start = Date.UTC(2026, 0, 1);
const minute = 60_000, lifetime = 60 * minute, latency = 120;
const flush = () => new Promise(resolve => setImmediate(resolve));

// The SDK schedules fresh timers in promise continuations. Drain those after
// each callback, including when the clock has several timers due at once.
function clock() {
  let now = start;
  const timers = [];
  mock.method(Date, "now", () => now);
  mock.method(globalThis, "setTimeout", (fn, ms) => {
    const timer = { at: now + ms, fn };
    timers.push(timer);
    return timer;
  });
  mock.method(globalThis, "clearTimeout", timer => {
    const index = timers.indexOf(timer);
    if (index !== -1) timers.splice(index, 1);
  });
  return async elapsed => {
    await flush();
    const end = start + elapsed;
    assert.ok(end >= now);
    for (let ticks = 0; timers.length; ticks++) {
      timers.sort((a, b) => a.at - b.at);
      if (timers[0].at > end) break;
      assert.ok(ticks < 1000, "unexpected timer loop");
      const timer = timers.shift();
      now = timer.at;
      timer.fn();
      await flush();
    }
    now = end;
    await flush();
  };
}

async function scenario(version, join) {
  const advance = clock();
  const calls = [];
  let enables = 0, listeners = 0;
  const network = mock.method(globalThis, "fetch", async () => { throw Error("network disabled"); });
  const app = initializeApp({ projectId: "demo-local", appId: "offline" }, version + "-" + join);
  // Exercise the production path with a test provider. Never read real site
  // keys or contact reCAPTCHA. The SDK still decides when each token is needed.
  const source = versions[version].replace(/^import[\s\S]*?;\r?\n/gm, "").replace(/^export /gm, "");
  const { init, activate } = vm.runInNewContext(source + `
    ({ init: initializeHariaiAppCheck, activate: typeof enableGameAppCheck === "function"
      ? enableGameAppCheck : null })`, {
    URLSearchParams, location: { hostname: "test.invalid", search: "" },
    appCheckRecaptchaEnterpriseSiteKey: "offline", initializeAppCheck,
    ReCaptchaEnterpriseProvider: function () {
      return new CustomProvider({ getToken: async () => {
        const serial = calls.push(Date.now() - start);
        await new Promise(resolve => setTimeout(resolve, latency));
        return { token: "sample-" + serial, expireTimeMillis: Date.now() + lifetime };
      } });
    },
    setTokenAutoRefreshEnabled(check, enabled) {
      assert.equal(enabled, true);
      enables++;
      return setTokenAutoRefreshEnabled(check, enabled);
    },
    onTokenChanged(...args) { listeners++; return onTokenChanged(...args); },
  });
  if (version === "after") assert.equal(typeof activate, "function");
  const check = init(app);
  assert.ok(check);
  // The landing page opens the public counts via RTDB. A game deep link
  // starts without assuming that any product has registered a listener yet.
  if (join !== 0) onTokenChanged(check, () => {});
  const openGame = () => { activate?.(); activate?.(); };
  if (join === 0) openGame();
  const batch = async at => {
    const request = Promise.all(Array.from({ length: 8 }, () => getToken(check)));
    await advance(at + 1000);
    const tokens = (await request).map(result => result.token);
    assert.equal(new Set(tokens).size, 1);
    return tokens[0];
  };
  const first = await batch(0);
  assert.equal(calls.length, 1, "concurrent regular requests must share one exchange");
  if (join > 0) {
    await advance(join * minute);
    openGame();
    const token = await batch(join * minute);
    if (join * minute > lifetime) assert.notEqual(token, first);
    else assert.equal(token, first);
  }
  await advance(120 * minute);
  const exchanges = calls.length;
  // With a one-hour TTL the pinned SDK refreshes after 35 minutes. The
  // landing-only visit has no scheduled refresh. Joining after expiry adds
  // an exchange on entry, followed by a single scheduled renewal.
  const expected = version === "before" || join === 0 || join === 10 ? 4 : join === 70 ? 3 : 1;
  assert.equal(exchanges, expected, version + " join=" + join + " calls at " + calls);
  if (version === "after" && join === 70) assert.equal(calls[1], 70 * minute);
  const active = version === "after" && join !== null;
  assert.equal(enables, Number(active));
  assert.equal(listeners, Number(active));

  // Probe demand after two hours separately from the idle measurement.
  const current = await batch(120 * minute);
  assert.notEqual(current, first, "an expired token must not be used");
  const onDemand = calls.length - exchanges;
  assert.equal(onDemand, Number(version === "after" && join === null));
  const pair = Promise.all([getLimitedUseToken(check), getLimitedUseToken(check)]);
  await advance(120 * minute + 2000);
  const limited = (await pair).map(result => result.token);
  assert.equal(new Set([current, ...limited]).size, 3);
  const limitedUse = calls.length - exchanges - onDemand;
  assert.equal(limitedUse, 2);
  assert.equal(network.mock.callCount(), 0);
  return { version, gameStartMinute: join, exchangesIn120Min: exchanges, onDemand, limitedUse };
}

async function run() {
  assert.equal(SDK_VERSION, require("../../assets/firebase/manifest.json").version);
  const rows = [];
  for (const join of [null, 0, 10, 70]) for (const version of Object.keys(versions)) {
    try { rows.push(await scenario(version, join)); }
    finally { mock.restoreAll(); }
  }
  if (process.argv.includes("--json")) console.log(JSON.stringify({ sdk: SDK_VERSION,
    tokenLifetimeMinutes: lifetime / minute, latencyMs: latency, rows }));
  else console.table(rows);
}

run().catch(error => { console.error(error); process.exitCode = 1; });
