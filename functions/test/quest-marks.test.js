"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {Firestore} = require("firebase-admin/firestore");
const {validAwardId, validRankCursor, rankMarkAmount, readRankRewards, readRankClaim, stageRankClaims} = require("../quest-marks");

test("guild marks follow every confirmed position, including a flat award after tenth", () => {
  const ranks = Array.from({length: 12}, (_, index) => index + 1);
  assert.deepEqual(ranks.map(rank => rankMarkAmount("weekly", rank)), [12,11,10,9,8,7,6,5,4,3,2,2]);
  assert.deepEqual(ranks.map(rank => rankMarkAmount("monthly", rank)), [36,33,30,27,24,21,18,15,12,9,6,6]);
  assert.equal(rankMarkAmount("weekly", 1001), 2);
  assert.equal(rankMarkAmount("weekly", 0), 0);
  assert.equal(rankMarkAmount("daily", 1), 0);
  assert.equal(rankMarkAmount("monthly", "1"), 0);
  assert.equal(validRankCursor(null), true);
  for (const id of ["weekly_2026-07-27", "weekly_2026-11-30", "monthly_2026-08"]) assert.ok(validAwardId(id));
  for (const id of ["daily_2026-11-30", "weekly_2026-11-31", "weekly_2026-10-32", "weekly_2026-11",
    "weekly_2026-07-20", "monthly_2026-07", "monthly_2026-11-30", "monthly_2026-99", "weekly_../awards"]) {
    assert.equal(validRankCursor(id), false);
  }
});

test("past, current and partially finalized guild awards are paged per owner and paid atomically once", {
  skip: !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || ""),
}, async t => {
  // Use a fresh demo namespace so a ranking finalizer in another emulator test cannot touch these periods.
  const db = new Firestore({projectId: "demo-marks-" + Date.now().toString(36)});
  t.after(() => db.terminate());
  const owner = "traveler", account = db.doc("questInventories/" + owner);
  const ownAward = id => db.doc("serverRankingProfiles/" + owner + "/awards/" + id);
  const batch = db.batch();
  batch.set(account, {marks: 0});
  const week = 7 * 86400000;
  const weeks = Array.from({length: 17}, (_, i) => "weekly_" +
    new Date(Date.UTC(2026, 7, 3) + i * week).toISOString().slice(0, 10));
  const months = ["monthly_2026-08", "monthly_2026-09", "monthly_2026-10", "monthly_2026-11"];
  const legacy = "weekly_2026-07-27";
  const all = [legacy, ...weeks, ...months];
  const pending = weeks[7], withdrawn = weeks[5], stale = weeks[2];
  for (const id of all) {
    const [period, key] = id.split("_");
    const row = {period, key, rank: 11, endsAt: 1, awardedAt: 2};
    if (id === legacy) {
      batch.set(ownAward(id), {...row, version: 1, matches: 3});
    } else {
      batch.set(ownAward(id), {...row, source: "crown-circuit", rulesetVersion: 2});
      const parent = db.doc("crownCircuitPeriods/" + id);
      batch.set(parent, {period, key, status: id === pending ? "finalizing" : "finalized"});
      batch.set(parent.collection("entries").doc(owner), {...row, status: "finalized",
        rank: id === withdrawn ? 0 : id === stale ? 1 : row.rank});
    }
  }
  batch.set(ownAward("daily_2026-11-30"), {period: "daily", key: "2026-11-30", rank: 1});
  await batch.commit();

  const read = cursor => db.runTransaction(tx => readRankRewards(tx, db, account, owner, cursor));
  const first = await read(null);
  assert.ok(first.nextCursor);
  const second = await read(first.nextCursor);
  assert.equal(second.nextCursor, null);
  const offered = [...first.rewards, ...second.rewards];
  assert.deepEqual(offered.map(r => r.id).sort(), all.filter(id => id !== withdrawn && id !== pending).sort());
  assert.equal(offered.find(r => r.id === stale).amount, 12);
  assert.equal(offered.find(r => r.id === legacy).amount, 2);
  assert.equal(offered.find(r => r.id === months[1]).amount, 6);
  assert.deepEqual(await db.runTransaction(tx => readRankClaim(tx, db, "other", [legacy])), []);
  assert.deepEqual(await db.runTransaction(tx => readRankClaim(tx, db, owner, [legacy, legacy])), []);
  assert.deepEqual(await db.runTransaction(tx => readRankClaim(tx, db, owner, [pending, withdrawn])), []);

  async function claim() {
    return db.runTransaction(async tx => {
      const original = await tx.get(account);
      const rewards = await readRankClaim(tx, db, owner, [legacy, months[1]]);
      if (!rewards.length) return 0;
      assert.equal(rewards.length, 2);
      const total = rewards.reduce((sum, r) => sum + r.amount, 0);
      stageRankClaims(tx, db, owner, rewards, 1000);
      tx.update(account, {marks: original.get("marks") + total});
      return total;
    });
  }
  assert.deepEqual((await Promise.all([claim(), claim()])).sort((a,b) => a-b), [0, 8]);
  assert.equal((await account.get()).get("marks"), 8);
  assert.deepEqual((await ownAward(legacy).get()).get("questMarksClaim"), {claimedAt: 1000, rank: 11, amount: 2});
  assert.deepEqual(await db.runTransaction(tx => readRankClaim(tx, db, owner, [legacy, months[1]])), []);
  await db.doc("crownCircuitPeriods/" + pending).update({status: "finalized"});
  assert.equal((await db.runTransaction(tx => readRankClaim(tx, db, owner, [pending])))[0].amount, 2);
});
