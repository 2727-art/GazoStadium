"use strict";

const {FieldPath} = require("firebase-admin/firestore");
const {isCrownCircuitPeriod} = require("./crown-circuit");
const {SERVER_RANKING_CUTOVER_KEYS, SERVER_RANKING_VERSION} = require("./server-ranking");

const RANK_REWARD_PAGE_SIZE = 20;
const periods = ["weekly", "monthly"];

function validAwardId(id) {
  if (typeof id !== "string") return false;
  const match = /^(weekly|monthly)_(\d{4}-(?:0[1-9]|1[0-2])(?:-\d{2})?)$/.exec(id);
  if (!match) return false;
  const [, period, key] = match;
  if (key < SERVER_RANKING_CUTOVER_KEYS[period]) return false;
  if (period === "monthly") return key.length === 7;
  const start = new Date(key + "T00:00:00Z");
  return start.getUTCDay() === 1 && start.toISOString().slice(0, 10) === key;
}

function validRankCursor(cursor) {
  return cursor == null || validAwardId(cursor);
}

function rankMarkAmount(period, rank) {
  if (!periods.includes(period) || !Number.isSafeInteger(rank) || rank < 1) return 0;
  return (rank <= 10 ? 13 - rank : 2) * (period === "monthly" ? 3 : 1);
}

function playerAwards(firestore, uid) {
  return firestore.collection("serverRankingProfiles").doc(uid).collection("awards");
}

async function unpaidRewards(tx, firestore, uid, snapshots) {
  const rewards = [];
  const crownRefs = [];
  for (const snapshot of snapshots) {
    const award = snapshot.data();
    if (!award || award.questMarksClaim || !validAwardId(snapshot.id)) continue;
    const {period, key, rank, endsAt, awardedAt} = award;
    if (snapshot.id !== period + "_" + key || !rankMarkAmount(period, rank) ||
        !Number.isSafeInteger(endsAt) || endsAt <= 0 || !Number.isSafeInteger(awardedAt) ||
        awardedAt < endsAt || awardedAt > Date.now()) continue;
    if (isCrownCircuitPeriod(period, key)) {
      if (award.source !== "crown-circuit") continue;
      const parent = firestore.collection("crownCircuitPeriods").doc(snapshot.id);
      crownRefs.push(parent, parent.collection("entries").doc(uid));
    } else if (award.version === SERVER_RANKING_VERSION && !award.source) {
      // Before the Crown Circuit, each processed award carried its own final rank.
      rewards.push({id: snapshot.id, period, key, rank, amount: rankMarkAmount(period, rank)});
    }
  }
  if (crownRefs.length) {
    // The finalizer writes award/entry batches before marking the period finalized.
    // Read both in this transaction so a partially finalized or retried period cannot pay twice or at a stale rank.
    const records = await tx.getAll(...crownRefs, {fieldMask: ["status", "period", "key", "rank"]});
    for (let i = 0; i < records.length; i += 2) {
      const closed = records[i].data();
      const entry = records[i + 1].data();
      if (closed?.status !== "finalized" || entry?.status !== "finalized" ||
          entry.period !== closed.period || entry.key !== closed.key || records[i].id !== closed.period + "_" + closed.key) continue;
      const {period, key, rank} = entry;
      const amount = rankMarkAmount(period, rank);
      if (amount) rewards.push({id: records[i].id, period, key, rank, amount});
    }
  }
  return rewards.sort((a, b) => b.key.localeCompare(a.key));
}

async function readRankRewards(tx, firestore, questDoc, uid, cursor = null) {
  if (questDoc.id !== uid || !validRankCursor(cursor)) throw new Error("Invalid guild ranking history request.");
  const awards = playerAwards(firestore, uid);
  const boundary = cursor?.split("_")[1] ?? "\uf8ff";
  // The built-in descending period index also sorts document names descending. Merge ISO keys
  // before applying the page size so daily awards and already-viewed periods cost no reads.
  const pages = await Promise.all(periods.map(period => tx.get(awards.orderBy("period", "desc").orderBy(FieldPath.documentId(), "desc")
    .startAfter(period, period + "_" + boundary).endAt(period, period + "_" + SERVER_RANKING_CUTOVER_KEYS[period])
    .limit(RANK_REWARD_PAGE_SIZE + 1))));
  const sorted = pages.flatMap(page => page.docs).sort((a, b) =>
    b.id.split("_")[1].localeCompare(a.id.split("_")[1]));
  const page = sorted.slice(0, RANK_REWARD_PAGE_SIZE);
  return {
    rewards: await unpaidRewards(tx, firestore, uid, page),
    nextCursor: sorted.length > page.length ? page.at(-1).id : null,
  };
}

async function readRankClaim(tx, firestore, uid, ids) {
  if (!Array.isArray(ids) || !ids.length || ids.length > RANK_REWARD_PAGE_SIZE ||
      new Set(ids).size !== ids.length || !ids.every(validAwardId)) return [];
  const awards = playerAwards(firestore, uid);
  return unpaidRewards(tx, firestore, uid, await tx.getAll(...ids.map(id => awards.doc(id))));
}

function stageRankClaims(tx, firestore, uid, rewards, time) {
  // Crown award rewrites merge server fields; this private receipt stays on the owner's award.
  const awards = playerAwards(firestore, uid);
  for (const {id, rank, amount} of rewards) {
    tx.update(awards.doc(id), {questMarksClaim: {rank, amount, claimedAt: time}});
  }
}

module.exports = {RANK_REWARD_PAGE_SIZE, validAwardId, validRankCursor, rankMarkAmount,
  readRankRewards, readRankClaim, stageRankClaims};
