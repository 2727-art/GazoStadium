"use strict";

const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const test = require("node:test");

// Run with RUN_SOLO_WAIT_EMULATOR_TESTS=1 and a fresh demo-solo-wait project
// under firebase emulators:exec --only database,firestore. No callable HTTP,
// Auth or App Check traffic: .run executes the actual handler with local UIDs.
const projectId = "demo-solo-wait";
const databaseHost = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const enabled = process.env.RUN_SOLO_WAIT_EMULATOR_TESTS === "1" && databaseHost && firestoreHost;

test("a newcomer matches an idle solo waiter through its offer subscription, without another search", {
  skip: enabled ? false : "requires opt-in and isolated RTDB and Firestore emulators",
  timeout: 45_000,
}, async t => {
  assert.equal(process.env.GCLOUD_PROJECT, projectId, "dedicated demo project required");
  assert.equal(process.env.GOOGLE_CLOUD_PROJECT || projectId, projectId, "conflicting Firestore project");
  for (const host of [databaseHost, firestoreHost]) {
    assert.match(host, /^(?:127\.0\.0\.1|localhost):[1-9]\d{0,4}$/, "loopback emulators only");
    assert.ok(Number(host.split(":")[1]) <= 65535);
  }

  const { soloSessionAction } = require("../index");
  const { getApp, deleteApp } = require("firebase-admin/app");
  const { getDatabase } = require("firebase-admin/database");
  const { getFirestore } = require("firebase-admin/firestore");
  const client = require("firebase/app");
  const { connectDatabaseEmulator, getDatabase: clientDatabase, onValue, ref, set } = require("firebase/database");
  const namespace = `${projectId}-default-rtdb`;
  const app = getApp();
  assert.equal(app.options.databaseURL, `https://${namespace}.firebaseio.com`);
  const online = getDatabase().ref("online");
  const clients = [];
  const run = randomUUID().slice(0, 8);
  let unsubscribe;
  t.after(async () => {
    unsubscribe?.();
    const ids = clients.map(instance => instance.name);
    await Promise.all(clients.map(instance => client.deleteApp(instance)));
    // On an early assertion failure, keep our stale queue entries out of a rerun.
    await Promise.all(ids.map(uid => online.child(`queueV2Index/${uid}`).remove()));
    await getFirestore().terminate();
    await deleteApp(app);
  });

  const calls = [];
  async function join(role) {
    const uid = `${role}-${run}`;
    const [host, port] = databaseHost.split(":");
    const instance = client.initializeApp({ projectId, databaseURL: `http://${databaseHost}?ns=${namespace}` }, uid);
    clients.push(instance);
    const db = clientDatabase(instance);
    connectDatabaseEmulator(db, host, Number(port), { mockUserToken: { sub: uid } });

    const sessionId = randomUUID(), leaseToken = randomUUID();
    const act = (action, fields = {}) => {
      calls.push([uid, action]);
      return soloSessionAction.run({ auth: { uid }, data: { action, sessionId, leaseToken, ...fields } });
    };
    const claim = await act("claim", { profileProjectionVersion: 2 });
    assert.equal(claim.claimed, true, JSON.stringify(claim));
    const joinedAt = Date.now();
    await set(ref(db, `online/queueV2/${uid}/${sessionId}`), {
      protocolVersion: 2, profileProjectionVersion: 2, uid, sessionId, leaseToken,
      generation: claim.sessionGeneration, connectionGeneration: 1,
      name: uid, pursuitLine: "よろしくお願いします", streak: 0, rating: 1000,
      ratingPreference: "both", allowPreferenceMismatch: false, reunionPreference: false,
      sampleCount: 0, startingHp: 30, joinedAt, lastSeen: joinedAt,
      expiresAt: claim.lease.expiresAt, state: "waiting",
    });
    return { uid, sessionId, generation: claim.sessionGeneration, db, act };
  }

  const first = await join("first");
  const ready = Promise.withResolvers();
  const received = Promise.withResolvers();
  unsubscribe = onValue(ref(first.db, `online/offersV2/${first.uid}/${first.sessionId}`), snapshot => {
    if (!snapshot.exists()) ready.resolve();
    else received.resolve(snapshot.val());
  }, error => {
    ready.reject(error);
    received.resolve({ error });
  });
  await ready.promise;
  const idle = await first.act("try_match");
  assert.equal(idle.outcome, "waiting");
  assert.equal(idle.queueIdle, true);
  assert.equal((await online.child(`queueV2Index/${first.uid}/sessionId`).get()).val(), first.sessionId);

  const refresh = await first.act("heartbeat", { generation: first.generation });
  assert.equal(refresh.claimed, true);
  const indexed = (await online.child(`queueV2Index/${first.uid}`).get()).val();
  assert.equal(indexed.expiresAt, refresh.lease.expiresAt);
  assert.equal(indexed.generation, first.generation);

  const second = await join("second");
  const match = await second.act("try_match");
  assert.equal(match.outcome, "hosted", JSON.stringify(match));
  assert.equal(match.candidate.uid, first.uid);
  const offers = await received.promise;
  if (offers.error) throw offers.error;
  assert.deepEqual(Object.keys(offers), [match.roomId]);
  const offer = offers[match.roomId];
  assert.equal(offer.toSessionId, first.sessionId);
  assert.equal(offer.fromSessionId, second.sessionId);
  assert.equal(offer.attemptId, match.attemptId);
  assert.deepEqual(calls, [
    [first.uid, "claim"], [first.uid, "try_match"], [first.uid, "heartbeat"],
    [second.uid, "claim"], [second.uid, "try_match"],
  ]);

  const accepted = await first.act("accept", { roomId: offer.roomId });
  assert.equal(accepted.accepted, true, JSON.stringify(accepted));
  assert.equal(accepted.candidate.uid, second.uid);
  assert.equal((await online.child(`rooms/${match.roomId}/status`).get()).val(), "active");
  for (const { uid, sessionId } of [first, second]) {
    const active = (await online.child(`activeV2/${uid}/${sessionId}`).get()).val();
    assert.equal(active.roomId, match.roomId);
    assert.equal(active.attemptId, match.attemptId);
    assert.equal((await online.child(`queueV2Index/${uid}`).get()).exists(), false);
  }
});
