"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.resolve(__dirname, "../../online.js"), "utf8");
function fn(name) {
  const match = new RegExp("(?:async )?function " + name + "\\(").exec(source);
  assert.ok(match, name);
  const body = source.slice(match.index);
  return body.slice(0, /\n\}\r?\n/.exec(body).index + 2);
}

function harness() {
  const state = {
    uid: "my-id", clientSessionId: "my-session", clientLeaseToken: "never-expose",
    soloSessionGeneration: "lease-generation", matchmakingGeneration: 3,
    screen: "matching", roomId: "", p2pAutoRequeueStartedAt: 0,
    soloSessionLeaseHeld: true, soloSessionLease: { expiresAt: 2000 },
    soloSessionFence: {}, publicPresenceId: "local", publicPresenceState: "waiting",
    soloOffersReady: true, ownOfferUnsubscribe() {}, soloMatchConnected: true,
    imagePreference: "illustration", matchScopeExpanded: false, matchScopeAvailable: false,
    deck: ["deck-item"], soloSessionHeartbeat: 1,
  };
  const calls = [];
  const rooms = [];
  const context = vm.createContext({
    active: true, state, AbortController, console: { error() {} },
    window: {
      clearTimeout() {},
      HariaiShino: { openWaiting(api) { rooms.push(api); } },
    },
    document: { visibilityState: "visible" }, navigator: { onLine: true },
    getImagePreferenceOption: () => ({ shortLabel: "イラスト" }),
    serverNow: () => 1000,
    soloSessionActionCallable: async input => {
      calls.push({ ...input });
      return { data: { released: true } };
    },
    setOnlineChrome() {},
    clearSoloSessionHeartbeat() {},
    scheduleSoloSessionLeaseHeartbeat() {},
    dispatchP2pRecoveryEvent() {},
    beginOnlineStateTransition() { return 1; },
    isOnlineStateTransitionCurrent() { return state === context.state; },
    cleanupOnlineResources: async () => {
      state.shinoWait?.cleanup();
      state.matchmakingGeneration++;
      state.publicPresenceId = "";
    },
    render() { state.shinoWait?.sync(); },
    database: {}, ref: () => ({}), soloQueueEntryPath: () => "queue",
    update: async (_ref, data) => { calls.push({ ...data }); },
    attemptCurrentSoloMatchmaking: async gen => calls.push(gen),
    renderStatusCard: input => input, escapeHtml: s => s, getDeckSampleCount: () => 0,
    getStartingHp: () => 20, soloServerMatchmakingEnabled: () => true,
    MATCH_SCOPE_EXPAND_DELAY_MS: 20000, MAX_HP: 20, renderBattlePresenceCheck: () => "",
  });
  vm.runInContext([
    "createShinoWait", "soloHiddenWaitContext", "isCurrentMatchmakingGeneration",
    "stopSoloHiddenMatchmaking", "cancelMatching", "renderMatching", "expandMatchmakingScope",
    "enterRoom",
  ].map(fn).join("\n"), context);
  const button = { addEventListener(type, handler) { this[type] = handler; } };
  const bridge = state.shinoWait = context.createShinoWait(state);
  bridge.bind(button);
  return { state, button, rooms, calls, context, bridge, open() { button.click(); return rooms.at(-1); } };
}

test("Shino opens only from a ready solo queue, never a town duel, reconnect, or unavailable feature", () => {
  const h = harness();
  assert.match(h.context.renderMatching().details, /^<button [^>]*id="shinoWaitButton" [^>]*hidden>/);
  h.state.questDuel = "town";
  assert.doesNotMatch(JSON.stringify(h.context.renderMatching()), /shinoWaitButton/);
  h.button.click();
  h.state.questDuel = "";
  h.context.window.HariaiShino = undefined;
  assert.doesNotMatch(JSON.stringify(h.context.renderMatching()), /shinoWaitButton/);
  assert.equal(h.rooms.length, 0);
  for (const [key, value] of Object.entries({
    soloHiddenWaitInitializationBusy: true, soloSessionFence: null, soloSessionLeaseHeld: false,
    soloSessionLease: { expiresAt: 800 }, publicPresenceId: "", publicPresenceState: "playing",
    soloOffersReady: false, ownOfferUnsubscribe: null, soloMatchConnected: false,
    pendingIncomingOffer: {}, pendingOffer: {}, acceptingOffer: true, soloSessionCleanupPending: true,
  })) {
    const trial = harness();
    trial.state[key] = value;
    trial.bridge.sync();
    assert.equal(trial.button.hidden, true, key);
    assert.equal(trial.open(), undefined, key);
  }
});

test("opening, returning and reopening keep deck and generation, without disclosing queue data or writing", () => {
  const h = harness();
  const first = h.open();
  assert.ok(first.isWaiting());
  assert.equal(first.getStatus().phase, "waiting");
  assert.deepEqual(Object.keys(first).sort(), ["cancel", "expand", "getStatus", "isWaiting", "signal"]);
  assert.deepEqual(Object.keys(first.getStatus()).sort(), ["canExpand", "expanded", "phase", "preference"]);
  const rerendered = { addEventListener: h.button.addEventListener };
  h.bridge.bind(rerendered);
  h.button.click();
  assert.equal(h.rooms.length, 1);
  rerendered.click();
  assert.equal(h.rooms.length, 2);
  assert.equal(h.rooms[1].signal, first.signal);
  assert.equal(h.state.matchmakingGeneration, 3);
  assert.deepEqual(h.state.deck, ["deck-item"]);
  assert.equal(h.state.publicPresenceId, "local");
  assert.deepEqual(h.calls, []);
});

test("scope only expands explicitly when the original timer allows, and at most once", async () => {
  const h = harness();
  const room = h.open();
  assert.equal(await room.expand(), false);
  h.state.matchScopeAvailable = true;
  assert.equal(room.getStatus().canExpand, true);
  assert.deepEqual(await Promise.all([room.expand(), room.expand()]), [true, false]);
  assert.deepEqual(h.calls, [{ allowPreferenceMismatch: true, lastSeen: 1000 }, 3]);
  assert.equal(room.getStatus().expanded, true);
  assert.equal(room.getStatus().canExpand, false);
  assert.equal(room.signal.aborted, false);
});

test("manual stop uses the fenced waiting-only RPC and keeps the same chat on setup", async () => {
  const h = harness();
  const room = h.open();
  assert.deepEqual(await Promise.all([room.cancel(), room.cancel()]), [true, false]);
  assert.deepEqual(h.calls, [{
    action: "release", onlyWaiting: true, sessionId: "my-session",
    leaseToken: "never-expose", generation: "lease-generation",
  }]);
  assert.equal(h.state.screen, "setup");
  assert.equal(h.state.soloHiddenWaitStopped, false);
  assert.equal(room.isWaiting(), false);
  assert.equal(room.getStatus().phase, "stopped");
  assert.equal(room.signal.aborted, false);
  assert.deepEqual(h.state.deck, ["deck-item"]);
  assert.equal(await room.cancel(), false);
  assert.equal(await room.expand(), false);
  h.bridge.cleanup();
  assert.ok(room.signal.aborted);
});

test("an unconfirmed release closes the overlay and retains a conditional-only recovery action", async () => {
  const h = harness();
  const room = h.open();
  h.context.soloSessionActionCallable = async () => { throw Error("offline"); };
  assert.equal(await room.cancel(), false);
  assert.ok(room.signal.aborted);
  assert.equal(h.state.screen, "matching");
  const actions = h.context.renderMatching().actions;
  assert.match(actions, /retryShinoWaitStop/);
  assert.doesNotMatch(actions, /cancelMatching/);
  assert.equal(h.state.soloSessionLeaseHeld, true);
});

test("a candidate pauses interaction; a racing reservation cannot be unconditionally released", async () => {
  const h = harness();
  const room = h.open();
  h.state.pendingOffer = {};
  h.bridge.sync();
  assert.equal(room.getStatus().phase, "checking");
  assert.equal(await room.cancel(), false);
  assert.deepEqual(h.calls, []);
  h.state.pendingOffer = null;
  h.context.soloSessionActionCallable = async data => {
    assert.equal(data.onlyWaiting, true);
    return { data: { released: false, reason: "match-in-progress" } };
  };
  assert.equal(await room.cancel(), false);
  assert.equal(h.state.screen, "matching");
  assert.equal(h.state.soloSessionLeaseHeld, true);
  assert.equal(room.signal.aborted, false);
});

test("a verified room aborts chat synchronously before any connecting UI or P2P setup", async () => {
  const h = harness();
  const chat = h.open();
  const order = [];
  chat.signal.addEventListener("abort", () => order.push("aborted"));
  const room = {
    hostUid: "my-id", guestUid: "peer", members: { "my-id": true, peer: true },
    sessions: { "my-id": { sessionId: "my-session", generation: "lease-generation" }, peer: { sessionId: "peer-session" } },
    protocolVersion: 2, signalingVersion: 2, connectionGeneration: "generation", attemptId: "abcdefgh",
    players: { "my-id": { uid: "my-id" }, peer: { uid: "peer" } },
  };
  Object.assign(h.context, {
    ONLINE_SESSION_PROTOCOL_VERSION: 2,
    armActiveReservationDisconnect: async () => true,
    get: async () => ({ val: () => room }),
    isValidOnlineSessionId: id => id === "peer-session",
    stopSoloHostedOfferWatch() {},
    normalizeRoomAchievementShowcases() { order.push("setup"); throw Error("stop at setup"); },
  });
  h.context.document.visibilityState = "hidden";
  await assert.rejects(h.context.enterRoom("room-id"), /stop at setup/);
  assert.deepEqual(order, ["aborted", "setup"]);
  assert.equal(h.state.roomId, "room-id");
  assert.equal(chat.getStatus().phase, "closed");
  assert.equal(await chat.cancel(), false);
  assert.deepEqual(h.calls, []);
});

test("a pending poll may finish before a stop, but an offer during that poll has priority", async () => {
  for (const candidate of [true, false]) {
    const h = harness();
    const room = h.open();
    h.state.soloServerMatchBusy = true;
    let resume;
    h.context.window.setTimeout = callback => { resume = callback; };
    const pending = room.cancel();
    assert.equal(room.getStatus().phase, "checking");
    assert.deepEqual(h.calls, []);
    h.state.soloServerMatchBusy = false;
    if (candidate) h.state.pendingOffer = { roomId: "pending" };
    resume();
    assert.equal(await pending, !candidate);
    assert.equal(h.calls.length, candidate ? 0 : 1);
    assert.equal(h.state.screen, candidate ? "matching" : "setup");
  }
});

test("hidden-tab stop and stale cleanup abort without granting a stale handle the next queue", async () => {
  const h = harness();
  const room = h.open();
  await h.context.stopSoloHiddenMatchmaking(h.state, 3);
  assert.ok(room.signal.aborted);
  assert.equal(h.state.soloHiddenWaitStopped, true);
  const next = harness();
  const stale = next.open();
  next.state.matchmakingGeneration++;
  next.bridge.sync();
  assert.ok(stale.signal.aborted);
  assert.equal(await stale.cancel(), false);
  assert.deepEqual(next.calls, []);
});
