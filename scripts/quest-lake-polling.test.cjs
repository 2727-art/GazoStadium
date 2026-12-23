"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { setImmediate: flush } = require("node:timers/promises");

const source = readFileSync(join(__dirname, "../tools/mizukagami/shallows/lake-cloud.js"), "utf8")
  .replace(/import\('\.\.\/shop-network\.mjs[^']*'\)/, "server")
  .replace(/import\('\.\.\/lake-(equipment|buyback)\.mjs[^']*'\)/g, "({})");
const noop = () => {};
const uid = "angler";

async function lake() {
  let now = 0, sequence = 0, timerId = 0;
  const timers = new Map(), events = {}, calls = [];
  const dialog = {
    classList: { add: noop, remove: noop }, querySelector: () => ({ focus: noop }),
    showModal() { this.open = true; }, close() { this.open = false; },
  };
  const document = {
    hidden: false, getElementById: () => dialog, createElement: () => ({ setAttribute: noop }),
    body: { append: noop }, addEventListener: (name, handler) => { events[name] = handler; },
  };
  const server = {
    shopOwner: () => uid,
    status: () => ({ ownerUid: uid, lakeAccess: "open" }),
    change: (reply) => reply,
    requestShop(owner, order) {
      assert.equal(owner, uid);
      calls.push(order.action);
      if (order.action === "lakeStatus") return this.status();
      const reply = {
        ownerUid: uid, sequence, replayed: false, event: null, balance: 5,
        fishing: { schemaVersion: 2, serverNow: now, lakeAccess: "open",
          lake: { boat: true, away: true, companion: {} } },
      };
      if (order.action === "state") return reply;
      reply.sequence = ++sequence;
      return this.change(reply);
    },
  };
  const context = vm.createContext({
    document, server, URLSearchParams, crypto, lakeSky: { clock: noop },
    location: { hostname: "localhost", pathname: "/quest/lake/", search: "?firebaseEmulators" },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    performance: { now: () => now }, addEventListener: noop,
    clearInterval: id => timers.delete(id),
    setInterval(fn, ms) {
      timers.set(++timerId, { fn, ms, next: now + ms });
      return timerId;
    },
  });
  context.window = context;
  vm.runInContext(source, context);
  assert.equal(await context.lakeCloud.connect(), true);
  assert.deepEqual(calls, ["state"]);
  return {
    server, calls, dialog, send: () => context.lakeCloud.send("feedCat"),
    visible(show) { document.hidden = !show; return events.visibilitychange(); },
    async advance(ms) {
      assert.equal(timers.size, 1);
      const end = now + ms;
      const [timer] = timers.values();
      while (timer.next <= end) {
        now = timer.next;
        timer.next += timer.ms;
        timer.fn();
        await flush();
      }
      now = end;
    },
  };
}

test("one foreground hour retains idle checks and coalesces verified actions only", async () => {
  for (const [kind, expected] of [["idle", 60], ["legacy", 60], ["verified", 30]]) {
    const game = await lake();
    if (kind === "legacy") game.server.change = reply => { delete reply.fishing.lakeAccess; return reply; };
    for (let i = 0; i < 30; i++) {
      await game.advance(10_000);
      if (kind !== "idle") await game.send();
      await game.advance(20_000);
      if (kind !== "idle") await game.send();
      await game.advance(90_000);
    }
    assert.equal(game.calls.filter(action => action === "lakeStatus").length, expected);
  }
});

test("each fresh lake action replaces the next poll for exactly 60 seconds after the reply", async () => {
  const game = await lake();
  await game.advance(50_000);
  const pending = Promise.withResolvers();
  game.server.change = async reply => { await pending.promise; return reply; };
  const result = game.send();
  await game.advance(11_000);
  pending.resolve();
  await result;
  await game.advance(59_999);
  assert.deepEqual(game.calls, ["state", "feedCat"]);
  await game.send();
  await game.advance(59_999);
  assert.deepEqual(game.calls, ["state", "feedCat", "feedCat"]);
  game.server.status = () => ({ ownerUid: uid, lakeAccess: "paused" });
  await game.advance(1);
  assert.equal(game.calls.at(-1), "lakeStatus");
  assert.ok(game.dialog.open);
  assert.equal(await game.send(), null);
});

test("replay, legacy, missing or invalid grants cannot keep postponing checks", async () => {
  for (const modify of [r => { r.replayed = true; }, r => { delete r.replayed; },
    r => { delete r.fishing.lakeAccess; }, r => { r.fishing.lakeAccess = "unknown"; }]) {
    const game = await lake();
    game.server.change = reply => { modify(reply); return reply; };
    for (let i = 0; i < 3; i++) {
      await game.advance(19_000);
      await game.send();
    }
    await game.advance(3_000);
    assert.deepEqual(game.calls, ["state", "feedCat", "feedCat", "feedCat", "lakeStatus"]);
  }
});

test("a replay can withdraw access immediately without delaying the scheduled refresh", async () => {
  const game = await lake();
  await game.advance(59_000);
  game.server.change = reply => {
    reply.replayed = true;
    reply.fishing.lakeAccess = "paused";
    return reply;
  };
  await game.send();
  assert.ok(game.dialog.open);
  await game.advance(1_000);
  assert.equal(game.calls.at(-1), "lakeStatus");
  assert.equal(game.dialog.open, false);
});

test("an action without a grant cannot swallow a due or already-running check", async () => {
  for (const checkStarted of [false, true]) {
    const game = await lake();
    const pending = Promise.withResolvers();
    game.server.status = () => checkStarted && game.calls.length === 2
      ? pending.promise : { ownerUid: uid, lakeAccess: "closed" };
    game.server.change = async reply => {
      if (!checkStarted) await pending.promise;
      delete reply.fishing.lakeAccess;
      return reply;
    };
    if (checkStarted) await game.advance(60_000);
    const action = game.send();
    if (!checkStarted) await game.advance(60_000);
    pending.resolve({ ownerUid: uid, lakeAccess: "open" });
    await action;
    await flush();
    assert.equal(game.calls.at(-1), "lakeStatus");
    assert.ok(game.dialog.open);
  }
});

test("a return to the foreground checks immediately even during a verified action", async () => {
  const game = await lake();
  await game.send();
  game.visible(false);
  await game.advance(120_000);
  assert.deepEqual(game.calls, ["state", "feedCat"]);
  await game.visible(true);
  const pending = Promise.withResolvers();
  game.server.change = async reply => { await pending.promise; return reply; };
  const result = game.send();
  game.visible(false);
  await game.visible(true);
  pending.resolve();
  await result;
  await flush();
  assert.deepEqual(game.calls, ["state", "feedCat", "lakeStatus", "feedCat", "lakeStatus"]);
});

test("a delayed open cannot replace a newer pause and a failed poll leaves the next one scheduled", async () => {
  const game = await lake();
  const pending = Promise.withResolvers();
  game.server.status = () => pending.promise;
  await game.advance(60_000);
  game.server.change = reply => { reply.fishing.lakeAccess = "paused"; return reply; };
  await game.send();
  pending.resolve({ ownerUid: uid, lakeAccess: "open" });
  await flush();
  assert.ok(game.dialog.open);
  game.server.status = () => { throw Error("offline"); };
  await game.advance(60_000);
  assert.ok(game.dialog.open);
  game.server.status = () => ({ ownerUid: uid, lakeAccess: "open" });
  await game.advance(60_000);
  assert.equal(game.dialog.open, false);
});
