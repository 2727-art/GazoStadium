"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { dailyPlayRewardSummary } = require("../daily-play-rewards");

const source = fs.readFileSync(path.resolve(__dirname, "../../online.js"), "utf8");
const day = "2026-12-23";
const now = Date.parse(day + "T06:00:00Z");
const periods = {
  daily: { [day]: { matches: 1, verifiedMatches: 1, wins: 1 } }, weekly: {}, monthly: {},
};
const pending = dailyPlayRewardSummary(periods, {}, now);
const settled = dailyPlayRewardSummary(periods, { [day]: { claimed: { daily_play_1: true } } }, now);

function section(from, to) {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start + 1);
  assert.ok(start >= 0 && end > start, from);
  return source.slice(start, end);
}

function harness() {
  const calls = [];
  const reads = [];
  const context = vm.createContext({
    active: true, state: { uid: "player", screen: "missions" }, auth: { currentUser: { uid: "player" } },
    economyInitialization: null, database: {}, ref: (_, key) => key,
    LEADERBOARD_PERIODS: ["daily", "weekly", "monthly"], LEADERBOARD_MODES: ["solo", "strategy"],
    SHOP_PRODUCTS: [{ id: "title", type: "title" }], MAX_EQUIPPED_REACTIONS: 4,
    normalizeEquippedStamps: () => ({}), getEquippedChatCosmetics: () => ({}),
    leaderboardPeriodStartAt: () => now, leaderboardPeriodInfoFor: () => ({ nextResetAt: now + 1000 }),
    jstDateKey: () => day, applyAchievementPayload() {}, showToast() {}, render() {}, formatAnjuPay: String,
    get: async (key) => {
      reads.push(key);
      const data = reads.length === 1
        ? { points: 70, inventory: { title: true }, equipped: { title: "title" } }
        : { points: 103, inventory: {}, equipped: {} };
      return { exists: () => true, val: () => data };
    },
    economyActionCallable: async (request) => {
      calls.push(request.action);
      assert.equal(request.expectedUid, "player");
      if (request.action === "initialize") return { data: context.initial };
      assert.equal(request.action, "claim_daily_play");
      return { data: context.claim };
    },
  });
  vm.runInContext([
    section("const MAX_POINTS =", "const RANCH_DECORATION_TYPES"),
    section("function periodRewardKeyIsValid", "function periodRewardEntries"),
    section("function createEmptyDailyPlayRewardState", "function emptyOverallModeRecord"),
    section("function createEmptyEconomy", "const shared ="),
    section("async function requestEconomyInitialization", "function notifyAchievementUnlocks"),
    section("function applyEconomySnapshot", "async function claimDailyMission"),
    section("function completeDailyPlayClaim", "async function purchaseShopProduct"),
  ].join("\n"), context);
  context.initial = { balance: 80, dailyPlay: pending };
  context.claim = {
    balance: 100, claimedCount: 1, credited: 20, nominal: 20,
    daily: { ...context.createEmptyEconomy(day).daily, matches: 1, claimed: { play_solo: true } },
    dailyPlay: settled, periodRewards: periods,
  };
  return { context, calls, reads };
}

test("manual reward and purchase responses must belong to the current session", async () => {
  for (const [action, invoke] of [
    ["purchase", c => c.purchaseShopProduct("title")],
    ["claim_daily", c => c.claimDailyMission("play_solo")],
    ["claim_periods", c => c.claimClosedPeriodRewards()],
  ]) {
    for (const switchAt of ["call", "read"]) {
      const { context: c, reads } = harness();
      c.useOfflineMarketPreview = false;
      c.RANCH_DECORATION_TYPES = new Set();
      vm.runInContext([
        section("async function purchaseShopProduct", "async function toggleShopProductEquip"),
        section("async function claimDailyMission", "function dailyPlayProgressMessage"),
        section("async function claimClosedPeriodRewards", "async function openPostMatchMissions"),
      ].join("\n"), c);
      c.initial.dailyPlay = settled;
      await c.initializeEconomy();
      let sent;
      c.economyActionCallable = async request => {
        sent = request;
        if (switchAt === "call") c.auth.currentUser = { uid: "different" };
        return { data: { balance: 0 } };
      };
      const read = c.get;
      c.get = async key => {
        c.auth.currentUser = { uid: "different" };
        return read(key);
      };
      await invoke(c);
      assert.equal(sent.action, action);
      assert.equal(sent.expectedUid, "player");
      assert.equal(c.state.economy.points, 80);
      assert.equal(c.state.economyBusy, false);
      assert.equal(reads.length, switchAt === "call" ? 1 : 2);
    }
  }
});

test("entry auto-claim merges committed progress and balance into the one fresh equipment read", async () => {
  const { context: c, calls, reads } = harness();
  assert.equal(await c.initializeEconomy(), true);
  assert.deepEqual(calls, ["initialize", "claim_daily_play"]);
  assert.deepEqual(reads, ["online/economy/player"]);
  assert.equal(c.state.economy.points, 100);
  assert.equal(c.state.economy.equipped.title, "title");
  assert.equal(c.state.economy.inventory.title, true);
  assert.equal(c.state.economy.daily.claimed.play_solo, true);
  assert.equal(c.state.economy.periodRewards.daily[day].matches, 1);
  assert.equal(c.state.dailyPlay.pendingCount, 0);
  assert.equal(c.state.dailyPlay.claimedTierIds[0], "daily_play_1");
  assert.equal(c.state.economyBusy, false);
});

test("manual claims still refresh equipment, and balance zero overrides the mirror", async () => {
  const { context: c, reads } = harness();
  c.initial.dailyPlay = settled;
  await c.initializeEconomy();
  c.claim.balance = 0;
  await c.claimDailyPlayRewards();
  assert.equal(reads.length, 2);
  assert.equal(c.state.economy.equipped.title, "");
  assert.equal(c.state.economy.points, 0);
});

test("a zero auto-claim balance is authoritative and a later explicit initialization stays fresh", async () => {
  const { context: c, calls, reads } = harness();
  c.claim.balance = 0;
  await c.initializeEconomy();
  assert.equal(c.state.economy.points, 0);
  assert.equal(reads.length, 1);
  c.initial = { balance: 120, dailyPlay: settled };
  await c.initializeEconomy();
  assert.deepEqual(calls, ["initialize", "claim_daily_play", "initialize"]);
  assert.equal(c.state.economy.points, 120);
  assert.equal(reads.length, 2);
});

test("incomplete, stale or malformed claim replies refresh once and never coerce a missing balance to zero", async () => {
  for (const patch of [
    { balance: null }, { balance: "0" }, { balance: -1 }, { balance: undefined },
    { daily: { dateKey: day } }, { periodRewards: { daily: {} } },
    { periodRewards: { ...periods, daily: { [day]: null } } }, { dailyPlay: { ...settled, tiers: [null] } },
    { dailyPlay: null }, { dailyPlay: { ...settled, dateKey: "2026-12-22" } },
  ]) {
    const { context: c, reads } = harness();
    Object.assign(c.claim, patch);
    await c.initializeEconomy();
    assert.equal(reads.length, 2);
    assert.equal(c.state.economy.points, "balance" in patch ? 103 : 100);
    assert.equal(c.state.economyBusy, false);
  }
});

test("an invalid initial balance does not become a confirmed zero or trigger a claim", async () => {
  const { context: c, calls } = harness();
  c.initial.balance = null;
  await assert.rejects(c.initializeEconomy(), /残高/);
  assert.deepEqual(calls, ["initialize"]);
  assert.ok(!c.state.economyReady);
});

test("late initialization, claim and fallback reads cannot affect another session", async () => {
  for (const step of ["initial read", "claim", "fallback read"]) {
    for (const change of ["state", "uid", "auth", "leave"]) {
      const { context: c } = harness();
      const changeSession = () => {
        if (change === "state") c.state = { uid: "player" };
        if (change === "uid") c.state.uid = "other";
        if (change === "auth") c.auth.currentUser = null;
        if (change === "leave") c.active = false;
        c.state.economy = { points: 501 };
        c.state.dailyPlay = { pendingCount: 7 };
      };
      const read = c.get;
      const call = c.economyActionCallable;
      let count = 0;
      c.get = async (key) => {
        count++;
        if (step === "initial read" || step === "fallback read" && count === 2) changeSession();
        return read(key);
      };
      c.economyActionCallable = async (request) => {
        if (step === "claim" && request.action === "claim_daily_play") changeSession();
        return call(request);
      };
      if (step === "fallback read") c.claim.daily = null;
      assert.equal(await c.initializeEconomy(), false);
      assert.equal(c.state.economy.points, 501);
      assert.equal(c.state.dailyPlay.pendingCount, 7);
    }
  }
});
