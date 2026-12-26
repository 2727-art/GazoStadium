'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const { createSharedRoom, expireSharedRooms } = require('../shino/shared.mjs');
const { createDemoTransport } = require('../shino/replies.mjs');
const { reservation } = require('../shino/budget.mjs');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');

const request = (id, order = 1, text = 'こんばんは') => ({
  action: 'turn', id, request: randomUUID(), order, text,
});
const enter = { action: 'open', adult: true, consent: 1 };
const expired = { error: 'EXPIRED' };

test('real Firestore emulator: independent workers cannot mix, revive or double-charge seats', {
  skip: process.env.RUN_SHINO_SERVICE_EMULATOR_TESTS !== '1',
  timeout: 120_000,
}, async t => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');
  const app = initializeApp({ projectId: 'demo-shino-backend' }, 'shino-' + randomUUID());
  const db = getFirestore(app);
  const period = 'qa-' + randomUUID();
  const control = db.doc('shinoControls/release');
  const ledger = db.doc('shinoBudgets/' + period);
  const user = randomUUID(), other = randomUUID();
  const ref = (name, uid) => db.doc(name + '/' + createHash('sha256').update(uid).digest('hex'));
  const seat = ref('shinoRooms', user);
  const limit = ref('shinoLimits', user);
  t.after(async () => {
    await Promise.all([
      control, ledger, seat, limit, ref('shinoRooms', other), ref('shinoLimits', other),
    ].map(doc => doc.delete()));
    await db.terminate();
    await deleteApp(app);
  });
  let clock = Date.UTC(2027, 0, 3, 3);
  const config = {
    enabled: true, period, startsAt: Timestamp.fromMillis(clock - 500),
    endsAt: Timestamp.fromMillis(clock + 3_600_000 * 8), budgetMicros: 1_000_000,
  };
  const fake = createDemoTransport(() => ({ reply: 'こんばんは。', acting: 'plain', boundaries: [] }));
  let gate, arrive, calls = 0, unknown = false;
  const pause = () => {
    let resume;
    gate = new Promise(resolve => { resume = resolve; });
    const started = new Promise(resolve => { arrive = resolve; });
    return { started, resume };
  };
  async function transport(path, body, signal) {
    if (path === 'moderations') return fake(path, body, signal);
    calls++;
    arrive?.();
    await gate;
    if (unknown) throw Error('upstream error detail');
    const raw = await fake(path, body, signal);
    return { ...raw, usage: { input_tokens: 1000, input_tokens_details: { cached_tokens: 800 }, output_tokens: 100 } };
  }
  const worker = () => createSharedRoom({ db, transport, now: () => clock, warn() {} }).handle;
  const a = worker(), b = worker();
  const send = op => a(user, op);
  const read = op => b(user, { action: 'result', id: op.id, request: op.request });
  const spent = async () => (await ledger.get()).data().spent;
  const realCost = 200 * 2.5 + 800 * 0.25 + 100 * 15;

  await control.set({ enabled: false });
  assert.equal((await send({ action: 'status' })).enabled, false);
  assert.equal((await send(enter)).error, 'PAUSED');
  assert.equal((await send({ action: 'open', adult: true })).error, 'INPUT');
  await control.set(config);
  const opened = await send(enter);
  assert.equal(opened.left, 40);
  assert.equal(opened.personalLeft, 40);
  assert.equal(opened.resetsAt, Date.UTC(2027, 0, 3, 15));
  assert.equal((await b(user, enter)).error, 'OCCUPIED');
  const op = request(opened.id);
  const deferred = pause();
  const inFlight = send(op);
  await deferred.started;
  assert.equal((await b(user, op)).state, 'pending');
  assert.equal((await read(op)).state, 'pending');
  assert.equal((await b(user, { ...op, text: '別の本文' })).error, 'TURN');
  assert.equal((await b(user, request(op.id))).error, 'BUSY');
  assert.deepEqual(await b(other, { action: 'clear', id: op.id }), expired);
  assert.equal(await spent(), reservation);
  assert.equal((await seat.get()).data().turns.length, 0);
  deferred.resume();
  const first = await inFlight;
  assert.equal(first.state, 'done');
  assert.equal(first.counted, true);
  assert.equal(first.personalLeft, 39);
  assert.equal(first.resetsAt, opened.resetsAt);
  assert.deepEqual(await read(op), first);
  assert.deepEqual(await b(user, op), first);
  assert.equal(calls, 1);
  assert.equal(await spent(), realCost);
  assert.equal((await seat.get()).data().turns.length, 1);

  const next = pause();
  const pending = send(request(op.id, 2));
  await next.started;
  const reset = await b(user, { action: 'clear', id: op.id });
  assert.notEqual(reset.id, op.id);
  assert.equal(reset.personalLeft, 38);
  assert.equal((await send(request(reset.id))).error, 'BUSY');
  assert.deepEqual(await read(op), expired);
  next.resume();
  assert.deepEqual(await pending, expired);
  assert.equal(await spent(), 2 * realCost);
  assert.equal((await seat.get()).data().turns.length, 0);
  assert.deepEqual(await send({ action: 'leave', id: op.id }), expired);

  const last = pause();
  const working = send(request(reset.id));
  await last.started;
  assert.deepEqual(await b(user, { action: 'leave', id: reset.id }), { closed: true });
  last.resume();
  assert.deepEqual(await working, expired);
  assert.equal((await seat.get()).exists, false);
  assert.equal(await spent(), 3 * realCost);

  const fresh = await send(enter);
  assert.equal(fresh.left, 37);
  const lost = request(fresh.id);
  unknown = true;
  assert.deepEqual(await send(lost), { error: 'SERVICE' });
  const failed = await read(lost);
  assert.equal(failed.state, 'failed');
  assert.deepEqual(await b(user, lost), failed);
  assert.equal(calls, 4);
  assert.equal(await spent(), 3 * realCost + reservation);
  unknown = false;
  await control.update({ budgetMicros: 3 * realCost + reservation });
  assert.equal((await send(request(fresh.id))).error, 'BUDGET');
  const notice = await send(request(fresh.id, 1, '17歳です'));
  assert.equal(notice.ended, true);
  assert.equal(notice.counted, false);
  assert.equal(notice.personalLeft, 36);
  assert.deepEqual(await send(request(fresh.id, 2)), expired);
  assert.equal(calls, 4);

  await control.set(config);
  const held = await send(enter);
  const delayed = pause();
  const turn = send(request(held.id));
  await delayed.started;
  await control.update({ enabled: false });
  delayed.resume();
  assert.deepEqual(await turn, { error: 'PAUSED' });
  assert.equal((await seat.get()).data().turns.length, 0);
  assert.equal((await send(request(held.id))).error, 'PAUSED');
  assert.equal((await send({ action: 'leave', id: held.id })).closed, true);
  await control.set(config);

  const final = await send(enter);
  const race = request(final.id);
  const both = await Promise.all([send(race), b(user, race)]);
  assert.ok(both.some(r => r.state === 'done'));
  assert.ok(both.every(r => ['done', 'pending'].includes(r.state)));
  assert.equal(calls, 6);
  assert.equal((await send(request(final.id, 2))).error, 'WAIT');
  assert.equal((await limit.get()).data().count, 6);
  clock += 1800_001;
  assert.deepEqual(await read(race), expired);
  assert.equal((await seat.get()).exists, false);
  const guest = await send(enter);
  await limit.update({ count: 34 });
  const milestone = request(guest.id);
  const lastFive = await send(milestone);
  assert.equal(lastFive.personalLeft, 5);
  assert.equal(lastFive.left, 5);
  assert.equal(lastFive.counted, true);
  assert.deepEqual(await read(milestone), lastFive);
  await limit.update({ count: 38 });
  assert.equal((await send(request(guest.id, 2))).personalLeft, 1);
  assert.equal((await send(request(guest.id, 3))).personalLeft, 0);
  const blocked = await send(request(guest.id, 4));
  assert.equal(blocked.error, 'DAY_LIMIT');
  assert.equal(blocked.personalLeft, 0);
  assert.equal(blocked.resetsAt, opened.resetsAt);

  await ledger.update({ count: 799 });
  const otherSeat = await b(other, enter);
  assert.equal(otherSeat.personalLeft, 40);
  assert.equal(otherSeat.left, 1);
  const lastSiteTurn = await b(other, request(otherSeat.id));
  assert.equal(lastSiteTurn.left, 0);
  assert.equal(lastSiteTurn.personalLeft, 39);
  const sharedBlock = await b(other, request(otherSeat.id, 2));
  assert.equal(sharedBlock.error, 'DAY_LIMIT');
  assert.equal(sharedBlock.personalLeft, 39);
  const help = await b(other, request(otherSeat.id, 2, '待機をやめるにはどうする？'));
  assert.equal(help.counted, false);
  assert.equal(help.left, 0);
  assert.equal(help.personalLeft, 39);
  assert.equal((await ledger.get()).data().count, 800);
  assert.equal(calls, 10);
  clock += 36 * 3_600_000 + 1000;
  await expireSharedRooms(db, clock);
  assert.equal((await seat.get()).exists, false);
  assert.equal((await limit.get()).exists, false);
  assert.equal((await ledger.get()).exists, true);
});
