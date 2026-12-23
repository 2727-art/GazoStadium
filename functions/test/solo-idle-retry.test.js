"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.resolve(__dirname, "../../online.js"), "utf8");
const between = (start, end) => {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert.ok(a >= 0 && b > a, start);
  return source.slice(a, b);
};
const matching = new vm.Script([
  between("const SOLO_MATCH_RECOVERY_BASE_MS", "const SOLO_FAMILIAR_STAGES"),
  between("function isCurrentMatchmakingGeneration", "async function cancelSoloSessionRoomOnce"),
  between("function processIncomingOffers", "function normalizeSoloPermitCandidate"),
  between("function attemptCurrentSoloMatchmaking", "function soloHostedOfferWatchIsCurrent"),
  between("async function acceptOffer(", "async function enterRoom("),
  between("async function cleanupMatchmaking", "async function cleanupOnlineResources"),
].join("\n"));

const idle = { outcome: "waiting", queueIdle: true };
const flush = () => new Promise(resolve => setImmediate(resolve));
async function harness({ result = idle, ready = true, random = .5, ...options } = {}) {
  let now = 0, id = 0;
  const timers = new Map(), subs = new Map(), calls = [];
  const state = {
    uid: "solo", clientSessionId: "one", soloSessionGeneration: "first",
    screen: "matching", matchmakingGeneration: 1, soloSessionLeaseHeld: true,
    p2pAutoRequeueStartedAt: 0, matchUnsubscribers: [], disconnectHandles: [],
    offerRecoveryAttempt: 0, soloServerMatchRetryAttempt: 0, soloIdleSearchCount: 0,
    ...options,
  };
  const h = { state, calls, result, timers, subs };
  const context = vm.createContext({
    state, active: true, matchmakingGenerationCounter: 1,
    document: { visibilityState: "visible" }, navigator: { onLine: true },
    ONLINE_SESSION_PROTOCOL_VERSION: 2, Math: Object.assign(Object.create(Math), { random: () => random }),
    console: { error() {} }, showToast() {}, render() {}, stopSoloHostedOfferWatch() {},
    handleRecoverableError: assert.fail, database: {}, ref: (_, name) => name,
    soloOfferPath: () => "offers", soloQueueEntryPath: () => "queue", serverNow: () => now,
    update: async () => {}, get: async () => ({ val: () => null }),
    onValue(name, next, error) {
      subs.set(name, { emit: data => next({ val: () => data }), error });
      return () => subs.delete(name);
    },
    window: {
      setTimeout(fn, delay) { timers.set(++id, { fn, at: now + delay }); return id; },
      clearTimeout(i) { timers.delete(i); },
    },
    async soloSessionActionCallable(req) {
      calls.push({ at: now, action: req.action });
      if (req.action === "accept") return { data: { accepted: true } };
      if (h.result instanceof Error) throw h.result;
      return { data: await h.result };
    },
    async enterRoom(room) { state.roomId = room; await context.cleanupMatchmaking(true); },
  });
  h.context = context;
  h.delay = () => timers.get(state.soloServerMatchRetryTimer)?.at - now;
  h.advance = async duration => {
    const until = now + duration;
    for (;;) {
      const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at >= until) break;
      timers.delete(next[0]);
      now = next[1].at;
      next[1].fn();
      await flush();
    }
    now = until;
  };
  matching.runInContext(context);
  context.subscribeToOwnOffers("offers");
  context.watchSoloMatchConnectivity("offers");
  subs.get(".info/connected").emit(true);
  if (ready) subs.get("offers").emit(null);
  await context.attemptCurrentSoloMatchmaking();
  return h;
}

test("a full hour alone cuts search traffic while preserving startup cadence and heartbeat budget", async t => {
  const { ONLINE_SESSION_LEASE_DEFAULTS } = await import("../../online-session-guard.mjs");
  const hour = 3_600_000;
  const heartbeats = hour / ONLINE_SESSION_LEASE_DEFAULTS.heartbeatIntervalMs;
  assert.equal(heartbeats, 240);
  const old = await harness({ result: { outcome: "waiting" } });
  const current = await harness();
  for (const h of [old, current]) {
    await h.advance(hour);
    assert.equal(h.timers.size, 1);
    assert.deepEqual(h.calls.slice(0, 5).map(c => c.at), [0, 3000, 9000, 21000, 41000]);
  }
  assert.equal(old.calls.length, 182);
  assert.equal(current.calls.length, 69);
  t.diagnostic("try_match: " + old.calls.length + " -> " + current.calls.length
    + ", with scheduled heartbeats: " + (old.calls.length + heartbeats) + " -> " + (current.calls.length + heartbeats));
});

test("only consecutive healthy empty-index replies can extend retry, for at most 60s", async () => {
  for (const [random, delay] of [[0, 51000], [1, 60000]]) {
    const h = await harness({ random });
    await h.advance(46000);
    assert.equal(h.calls.length, 5);
    assert.equal(h.delay() + 46000 - h.calls[4].at, delay);
  }
  for (const config of [{ questDuel: "town" }, { ready: false }, { soloSessionLeaseHeld: false },
    { p2pAutoRequeueStartedAt: 100 }, { result: { outcome: "occupied", queueIdle: true } },
    { result: { outcome: "waiting", queueIdle: 1 } }, { result: new Error("offline") }]) {
    const h = await harness(config);
    await h.advance(100000);
    assert.equal(h.calls.length, 7);
    assert.equal(h.state.soloIdleSearchCount, 0);
  }
});

test("a new offer during the long delay is accepted immediately; stale callbacks cannot restart the queue", async () => {
  const h = await harness();
  await h.advance(55000);
  const stale = h.timers.get(h.state.soloServerMatchRetryTimer).fn;
  h.subs.get("offers").emit({ room: {
    protocolVersion: 2, toUid: "solo", toSessionId: "one", sessions: { solo: { generation: "first" } },
  } });
  await flush();
  assert.deepEqual(h.calls.at(-1), { action: "accept", at: 55000 });
  assert.equal(h.state.roomId, "room");
  assert.equal(h.subs.size, 0);
  assert.equal(h.timers.size, 0);
  stale();
  await h.advance(120000);
  assert.equal(h.calls.length, 6);
});

test("loss of offer delivery cancels a long delay; a reconnect searches immediately", async () => {
  for (const name of ["offers", ".info/connected"]) {
    const h = await harness();
    await h.advance(42000);
    assert.ok(h.delay() > 50000);
    h.subs.get(name).error(new Error("unavailable"));
    assert.equal(h.delay(), 3000);
    assert.equal(h.state.soloIdleSearchCount, 0);
  }
  const h = await harness();
  await h.advance(42000);
  h.subs.get(".info/connected").emit(false);
  assert.equal(h.delay(), 3000);
  h.subs.get(".info/connected").emit(true);
  await flush();
  assert.equal(h.calls.at(-1).at, 42000);
  assert.equal(h.delay(), 3000);
});

test("changed conditions, interrupted streaks and failed requests never inherit the long retry", async () => {
  for (const result of [{ outcome: "waiting" }, new Error("network")]) {
    const h = await harness();
    await h.advance(42000);
    h.result = result;
    await h.advance(h.delay() + 1);
    assert.equal(h.state.soloIdleSearchCount, 0);
    assert.ok(h.delay() <= 20000);
  }
  const h = await harness();
  await h.advance(42000);
  await h.context.expandMatchmakingScope();
  assert.equal(h.calls.at(-1).at, 42000);
  assert.equal(h.delay(), 3000);
});

test("a pending search cannot replace the retry scheduled after a change in scope", async () => {
  const h = await harness();
  await h.advance(42000);
  const pending = Promise.withResolvers();
  h.result = pending.promise;
  await h.advance(h.delay() + 1);
  await h.context.expandMatchmakingScope();
  const timer = h.state.soloServerMatchRetryTimer;
  assert.equal(h.delay(), 3000);
  pending.resolve(idle);
  await flush();
  assert.equal(h.state.soloServerMatchRetryTimer, timer);
  assert.equal(h.state.soloIdleSearchCount, 0);
  assert.equal(h.timers.size, 1);
});

test("a stale waiting response cannot undo an accepted offer or rearm a cancelled search", async () => {
  for (const arrival of [true, false]) {
    const h = await harness();
    const pending = Promise.withResolvers();
    h.result = pending.promise;
    await h.advance(3100);
    assert.equal(h.state.soloServerMatchBusy, true);
    if (arrival) {
      h.subs.get("offers").emit({ room: {
        protocolVersion: 2, toUid: "solo", toSessionId: "one", sessions: { solo: { generation: "first" } },
      } });
      await flush();
      assert.equal(h.state.roomId, "room");
    } else {
      await h.context.cleanupMatchmaking(false);
    }
    pending.resolve(idle);
    await flush();
    assert.equal(h.timers.size, 0);
    assert.equal(h.subs.size, 0);
    assert.equal(h.state.soloIdleSearchCount, 0);
    assert.equal(h.calls.length, arrival ? 3 : 2);
  }
});
