"use strict";

const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const test = require("node:test");

// RUN_WALLET_SYNC_EMULATOR_TESTS=1 under firebase emulators:exec
// --project demo-wallet-sync --only database,firestore. The handler runs
// in process, with a local UID instead of an Auth or App Check round trip.
const projectId = "demo-wallet-sync";
const databaseHost = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const enabled = process.env.RUN_WALLET_SYNC_EMULATOR_TESTS === "1" && databaseHost && firestoreHost;

test("AnjuPay wallet sync preserves balances, ledger and RTDB projections", {
  skip: enabled ? false : "requires opt-in and isolated RTDB and Firestore emulators",
  timeout: 60_000,
}, async t => {
  assert.equal(process.env.GCLOUD_PROJECT, projectId, "dedicated demo project required");
  assert.equal(process.env.GOOGLE_CLOUD_PROJECT || projectId, projectId, "conflicting Firestore project");
  for (const host of [databaseHost, firestoreHost]) {
    assert.match(host, /^(?:127\.0\.0\.1|localhost):[1-9]\d{0,4}$/, "loopback emulators only");
    assert.ok(Number(host.split(":")[1]) <= 65535);
  }

  const { economyAction } = require("../index");
  const { getApp, deleteApp } = require("firebase-admin/app");
  const { getDatabase } = require("firebase-admin/database");
  const { getFirestore } = require("firebase-admin/firestore");
  const { activateAnjuPayWallet } = require("../anju-pay-ledger");
  const products = require("../product-catalog");
  const app = getApp();
  assert.equal(app.options.databaseURL, `https://${projectId}-default-rtdb.firebaseio.com`);
  const firestore = getFirestore(), realtime = getDatabase();
  t.after(async () => {
    await firestore.terminate();
    await deleteApp(app);
  });

  const now = Date.now() - 60_000;
  await firestore.doc("systemConfig/anjuPayLedger").set({ enabled: true, activatedAt: now, schemaVersion: 1 });

  function player() {
    const uid = `wallet-${randomUUID()}`;
    const wallet = firestore.doc(`wallets/${uid}`);
    const ledger = wallet.collection("anjuPayEntries");
    const mirror = realtime.ref(`online/economy/${uid}`);
    const act = (action, fields = {}) => economyAction.run({
      auth: { uid }, data: { action, expectedUid: uid, ...fields },
    });
    const history = fields => act("get_anju_pay_wallet", fields);
    return { uid, wallet, ledger, mirror, act, history };
  }

  await t.test("initialization corrects stale points and history reads preserve an active wallet", async () => {
    const { uid, wallet, ledger, mirror, act, history } = player();
    const balance = 1000;
    const { walletPatch, openingEntry } = activateAnjuPayWallet({ balance }, now);
    const opening = ledger.doc("opening-v1");
    await Promise.all([
      wallet.set({ balance, reservedIncoming: 17, initializedAt: now, updatedAt: now, ...walletPatch }),
      firestore.doc(`economyProgress/${uid}`).set({
        periodRewards: { daily: { "2026-01-01": { matches: 1, wins: 1, claimed: true } } },
      }),
      opening.set(openingEntry),
      mirror.set({ points: 8, inventory: { reaction_color: true }, equipped: { title: "retained" } }),
    ]);
    const before = await wallet.get();
    const first = await act("initialize");
    assert.equal(first.outcome, "ready");
    assert.equal(first.balance, balance);
    assert.equal(Object.hasOwn(first, "walletHistory"), false);
    const synced = (await mirror.get()).val();
    assert.equal(synced.points, balance);
    assert.equal(synced.inventory.reaction_color, true);
    assert.equal(synced.equipped.title, "retained");
    assert.equal(synced.daily.dateKey, first.daily.dateKey);
    assert.equal(synced.periodRewards.daily["2026-01-01"].claimed, true);
    assert.equal(synced.patron.lifetimeSpent, first.patron.lifetimeSpent);

    // A history refresh should also heal drift without rewriting other projections.
    await mirror.update({ points: 3, updatedAt: now });
    const page = await history();
    assert.equal(page.available, true);
    assert.equal(page.balance, balance);
    assert.equal(page.availableBalance, balance);
    assert.equal(page.historyStartedAt, now);
    assert.equal(page.entries.length, 1);
    assert.equal(page.entries[0].id, "opening-v1");
    assert.equal(page.entries[0].balanceAfter, balance);
    const bundled = await act("initialize", { includeWalletHistory: true });
    assert.equal(bundled.balance, balance);
    assert.deepEqual(bundled.walletHistory, page);
    assert.equal(Object.hasOwn(bundled.walletHistory, "reservedIncoming"), false);
    const repaired = (await mirror.get()).val();
    assert.equal(repaired.points, balance);
    assert.deepEqual(repaired.inventory, synced.inventory);
    assert.deepEqual(repaired.equipped, synced.equipped);
    // A sentinel catches redundant writes even when two requests share a clock tick.
    await mirror.child("updatedAt").set(now);
    assert.deepEqual(await history(), page);
    assert.deepEqual((await mirror.get()).val(), { ...repaired, updatedAt: now });
    await mirror.child("points").remove();
    assert.deepEqual(await history(), page);
    assert.equal((await mirror.child("points").get()).val(), balance);
    assert.ok(before.updateTime.isEqual((await wallet.get()).updateTime));
    assert.equal((await ledger.get()).size, 1);
  });

  await t.test("an absent mirror for a zero balance is initialized exactly once", async () => {
    const { wallet, mirror, history } = player();
    await wallet.set({ balance: 0, reservedIncoming: 0, initializedAt: now });
    assert.equal((await mirror.get()).exists(), false);
    const first = await history();
    assert.equal(first.balance, 0);
    assert.equal((await mirror.child("points").get()).val(), 0);
    await mirror.child("updatedAt").set(now);
    assert.deepEqual(await history(), first);
    assert.equal((await mirror.child("updatedAt").get()).val(), now);
  });

  await t.test("a migrated player pays once across concurrent purchases and a later retry", async () => {
    const { uid, wallet, ledger, mirror, act, history } = player();
    const productId = "stamp_god_photo";
    const price = products[productId].price;
    const balance = 1000, remaining = balance - price;
    await mirror.set({ points: balance, inventory: { reaction_color: true }, equipped: { title: "retained" } });
    const initial = await history();
    assert.equal(initial.balance, balance);
    assert.deepEqual(initial.entries.map(entry => entry.sequence), [0]);
    const purchase = () => act("purchase", { productId });
    const results = await Promise.all([purchase(), purchase()]);
    assert.deepEqual(results.map(result => result.outcome).sort(), ["owned", "purchased"]);
    assert.ok(results.every(result => result.balance === remaining));
    assert.equal((await mirror.child("points").get()).val(), remaining);
    const spent = await wallet.get();
    assert.equal(spent.get("balance"), remaining);
    assert.equal(spent.get("ledgerSequence"), 1);
    const receipt = await firestore.doc(`economyPurchases/${uid}/items/${productId}`).get();
    assert.equal(receipt.get("price"), price);
    assert.deepEqual(await purchase(), { outcome: "owned", balance: remaining, price: 0 });
    const projected = (await mirror.get()).val();
    assert.equal(projected.points, remaining);
    assert.equal(projected.inventory[productId], true);
    assert.equal(projected.inventory.reaction_color, true);
    assert.equal(projected.equipped.title, "retained");
    assert.equal(projected.equipped.stamps[productId], true);

    const page = await history({ limit: 1 });
    assert.equal(page.balance, remaining);
    assert.equal(page.availableBalance, remaining);
    assert.equal(page.entries.length, 1);
    const [debit] = page.entries;
    assert.equal(debit.kind, "store_purchase");
    assert.equal(debit.details.productId, productId);
    assert.equal(debit.sequence, 1);
    assert.equal(debit.balanceBefore, balance);
    assert.equal(debit.delta, -price);
    assert.equal(debit.balanceAfter, remaining);
    assert.equal(page.nextCursor, 1);
    const refreshed = await act("initialize", { includeWalletHistory: true });
    assert.equal(refreshed.balance, remaining);
    assert.deepEqual(refreshed.walletHistory.entries, [debit, ...initial.entries]);
    const previous = await history({ cursor: page.nextCursor, limit: 1 });
    assert.deepEqual(previous.entries, initial.entries);
    assert.equal(previous.nextCursor, null);
    assert.equal((await ledger.get()).size, 2);
    assert.ok(spent.updateTime.isEqual((await wallet.get()).updateTime));
    assert.equal((await mirror.child("points").get()).val(), remaining);
  });

  await t.test("history settles a pending creator refund once and mirrors the post-transaction balance", async () => {
    const { wallet, ledger, mirror, history } = player();
    const { walletPatch, openingEntry } = activateAnjuPayWallet({ balance: 100 }, now);
    await Promise.all([
      wallet.set({
        balance: 100, reservedIncoming: 12, ...walletPatch,
        creatorCardRetirementRefund: { version: 1, amount: 500, credited: 0, claimCount: 0, grantedAt: now },
      }),
      ledger.doc("opening-v1").set(openingEntry),
      mirror.set({ points: 100, inventory: { feature_top_message: true } }),
    ]);
    const page = await history();
    assert.equal(page.balance, 600);
    assert.deepEqual(page.entries.map(entry => [entry.kind, entry.delta, entry.balanceAfter]), [
      ["creator_card_refund", 500, 600], ["opening", 0, 100],
    ]);
    assert.equal((await mirror.child("points").get()).val(), 600);
    assert.deepEqual(await history(), page);
    const settled = await wallet.get();
    assert.equal(settled.get("balance"), 600);
    assert.equal(settled.get("reservedIncoming"), 12);
    assert.equal(settled.get("creatorCardRetirementRefund.claimCount"), 1);
    assert.equal((await ledger.get()).size, 2);
  });

  await t.test("a purchase still settles an existing refund first, including a retry", async () => {
    const { wallet, ledger, mirror, act, history } = player();
    const productId = "stamp_god_photo";
    const { walletPatch, openingEntry } = activateAnjuPayWallet({ balance: 0 }, now);
    await Promise.all([
      wallet.set({
        balance: 0, reservedIncoming: 12, ...walletPatch,
        creatorCardRetirementRefund: { version: 1, amount: 500, credited: 0, claimCount: 0, grantedAt: now },
      }),
      ledger.doc("opening-v1").set(openingEntry),
      mirror.set({ points: 0 }),
    ]);
    assert.equal((await act("purchase", { productId })).outcome, "purchased");
    assert.equal((await act("purchase", { productId })).outcome, "owned");
    const remaining = 500 - products[productId].price;
    assert.equal((await mirror.child("points").get()).val(), remaining);
    const page = await history();
    assert.equal(page.balance, remaining);
    assert.deepEqual(page.entries.map(entry => entry.kind), ["store_purchase", "creator_card_refund", "opening"]);
    assert.equal((await wallet.get()).get("reservedIncoming"), 12);
  });

  await t.test("display and settlement read budgets on a stable account", async trace => {
    const { wallet, mirror, history, act } = player();
    await mirror.set({ points: 5000 });
    await history();
    const { DocumentReference, Transaction } = require("firebase-admin/firestore");
    const reads = [], writes = [];
    const configPath = "systemConfig/anjuPayLedger";
    for (const Type of [DocumentReference, Transaction]) {
      const get = Type.prototype.get;
      trace.mock.method(Type.prototype, "get", function (...args) {
        const path = (Type === Transaction ? args[0] : this).path;
        if (path === wallet.path || path === configPath) reads.push(path);
        return get.apply(this, args);
      });
    }
    const proto = Object.getPrototypeOf(mirror);
    for (const name of ["set", "update", "transaction"]) {
      const write = proto[name];
      trace.mock.method(proto, name, function (...args) {
        if (this.isEqual(mirror.child("points"))
            || (this.isEqual(mirror) && Object.hasOwn(args[0], "points"))) writes.push(name);
        return write.apply(this, args);
      });
    }
    function budget(expectedWrites) {
      assert.deepEqual(reads.splice(0).sort(), [wallet.path, wallet.path, configPath].sort());
      assert.equal(writes.splice(0).length, expectedWrites);
    }
    const init = await act("initialize", { includeWalletHistory: true });
    budget(0);
    assert.deepEqual(await history(), init.walletHistory);
    budget(0);
    assert.equal((await act("purchase", { productId: "stamp_god_photo" })).outcome, "purchased");
    budget(1);
    assert.equal((await act("claim_daily_play")).outcome, "none");
    budget(1);
  });

  await t.test("an intervening purchase wins over a delayed display repair", async race => {
    const { wallet, mirror, act, history } = player();
    await mirror.set({ points: 1000 });
    const original = await history();
    await mirror.child("points").set(1);
    const proto = Object.getPrototypeOf(mirror);
    const transaction = proto.transaction;
    let paid;
    race.mock.method(proto, "transaction", async function (...args) {
      if (!paid && this.isEqual(mirror.child("points"))) {
        paid = await act("purchase", { productId: "stamp_god_photo" });
      }
      return transaction.apply(this, args);
    });
    const oldPage = await history();
    assert.equal(paid.outcome, "purchased");
    assert.deepEqual(oldPage, original);
    assert.equal((await mirror.child("points").get()).val(), paid.balance);
    assert.equal((await wallet.get()).get("balance"), paid.balance);
    const latest = await history();
    assert.equal(latest.balance, paid.balance);
    assert.equal(latest.entries[0].balanceAfter, paid.balance);
  });

  await t.test("account or ledger mismatch cannot debit an active wallet", async () => {
    const { wallet, ledger, mirror, history, act } = player();
    const productId = "stamp_god_photo";
    await mirror.set({ points: 2000 });
    await history();
    for (const action of ["initialize", "purchase", "claim_daily", "claim_daily_play", "claim_periods"]) {
      await assert.rejects(act(action, { productId, includeWalletHistory: true, expectedUid: "different" }),
        error => error.details?.reason === "account-mismatch");
    }
    const config = firestore.doc("systemConfig/anjuPayLedger");
    const saved = (await config.get()).data();
    try {
      await config.delete();
      await assert.rejects(act("purchase", { productId }), { code: "unavailable" });
      await assert.rejects(act("initialize", { includeWalletHistory: true }), { code: "unavailable" });
    } finally {
      await config.set(saved);
    }
    assert.equal((await wallet.get()).get("balance"), 2000);
    assert.equal((await ledger.get()).size, 1);
    assert.equal((await mirror.child("points").get()).val(), 2000);
  });
});
