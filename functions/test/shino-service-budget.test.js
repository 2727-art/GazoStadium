'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Timestamp } = require('firebase-admin/firestore');
const { usageMicros, release, limitsAt, fitRequest, reservation, reserve, settle, leaseMs } = require('../shino/budget.mjs');
const { openAITransport } = require('../shino/openai.mjs');
const { shinoRoom, shinoRoomTurn, cleanupShinoRooms } = require('../shino');
const { jstDay } = require('../shino/service.mjs');

const today = Date.UTC(2026, 11, 26, 4);
const tomorrow = Date.UTC(2026, 11, 26, 15);
const config = {
  enabled: true, budgetMicros: 150_000_000, period: 'shino-1',
  startsAt: Timestamp.fromMillis(today), endsAt: Timestamp.fromMillis(tomorrow),
};

test('period cannot silently roll over, exceed the approved limit or reuse a ledger for different dates', () => {
  const valid = release(config, today);
  assert.equal(valid.cap, 150_000_000);
  assert.ok(release(config, tomorrow - 1));
  assert.equal(release(config, today - 1), null);
  assert.equal(release(config, tomorrow), null);
  for (const change of [
    { period: 'a/b' }, { budgetMicros: 150_000_001 }, { enabled: false }, { budgetMicros: 0 },
    { budgetMicros: '42' }, { startsAt: 0 }, { endsAt: Timestamp.fromMillis(today + 33 * 86400_000) },
  ]) assert.equal(release({ ...config, ...change }, today), null);
  const { budget } = limitsAt(null, null, valid, today);
  assert.equal(limitsAt(null, budget, { ...valid, end: tomorrow + 1 }, today).available, false);
});

test('usage counts cache discount and all output exactly once, missing data keeps full reservation', () => {
  assert.equal(reservation, 83_000);
  assert.equal(usageMicros({ input_tokens: 1, output_tokens: 1 }), 18);
  assert.equal(usageMicros({ input_tokens: 10, input_tokens_details: { cached_tokens: 4 },
    output_tokens: 2, output_tokens_details: { reasoning_tokens: 1 } }), 46);
  for (const data of [null, { input_tokens: 1 }, { input_tokens: -1, output_tokens: 2 },
    { input_tokens: 1, output_tokens: 1, input_tokens_details: { cached_tokens: 3 } }])
    assert.equal(usageMicros(data), reservation);
});

test('JST allocation reserves concurrent work, credits known usage once and holds unknown cost', () => {
  const cfg = { ...release(config, today), cap: reservation * 2, end: tomorrow + 86400_000 };
  const first = limitsAt(undefined, undefined, cfg, today);
  assert.equal(reserve(first, cfg, 't1', today), null);
  const { budget } = first;
  assert.equal(reserve(limitsAt(null, budget, cfg, today), cfg, 't2', today), 'BUDGET');
  assert.equal(settle(budget, 't1', jstDay(today), 2000), true);
  assert.equal(settle(budget, 't1', jstDay(today), 0), false);
  assert.equal(budget.spent, 2000);
  const second = limitsAt(null, budget, cfg, tomorrow);
  assert.equal(second.budget.daily, 0);
  assert.equal(reserve(second, cfg, 't3', tomorrow), null);
  const third = limitsAt(null, budget, cfg, tomorrow + leaseMs);
  assert.equal(third.budget.active.length, 0);
  assert.equal(settle(third.budget, 't3', jstDay(tomorrow), 0), false);
  assert.equal(third.budget.spent, reservation + 2000);
  assert.equal(third.available, false);
});

test('global concurrency, rolling minute/day and UID hold limits include unsettled operations', () => {
  const cfg = release(config, today);
  const { budget } = limitsAt(null, null, cfg, today);
  const first = limitsAt(null, budget, cfg, today);
  assert.equal(reserve(first, cfg, 'a', today), null);
  assert.equal(reserve(limitsAt(first.user, budget, cfg, today), cfg, 'b', today), 'BUSY');
  for (const key of ['c', 'd', 'e']) assert.equal(reserve(limitsAt(null, budget, cfg, today), cfg, key, today), null);
  assert.equal(reserve(limitsAt(null, budget, cfg, today), cfg, 'f', today), 'BUSY');
  budget.times = Array(60).fill(today);
  const after = today + leaseMs + 1;
  assert.equal(reserve(limitsAt(null, budget, cfg, after), cfg, 'g', after), 'WAIT');
  budget.count = 800;
  assert.equal(reserve(limitsAt(null, budget, cfg, after), cfg, 'h', after), 'DAY_LIMIT');
});

test('the 40th individual and 800th site turn are inclusive and reset at midnight in Japan', () => {
  const cfg = { ...release(config, today), end: tomorrow + 86_400_000 };
  const { user, budget } = limitsAt(null, null, cfg, today);
  user.count = 39;
  budget.count = 400;
  const individual = limitsAt(user, budget, cfg, today);
  assert.equal(individual.personalLeft, 1);
  assert.equal(individual.left, 1);
  assert.equal(individual.resetsAt, tomorrow);
  assert.equal(reserve(individual, cfg, '40th', today), null);
  assert.equal(individual.personalLeft, 0);
  assert.equal(individual.left, 0);
  assert.equal(reserve(limitsAt(user, budget, cfg, today), cfg, '41st', today), 'DAY_LIMIT');
  assert.equal(budget.count, 401);
  budget.count = 799;
  const global = limitsAt(null, budget, cfg, today);
  assert.equal(global.personalLeft, 40);
  assert.equal(global.left, 1);
  assert.equal(reserve(global, cfg, '800th', today), null);
  assert.equal(global.personalLeft, 39);
  assert.equal(global.left, 0);
  assert.equal(reserve(limitsAt(null, budget, cfg, tomorrow - 1), cfg, '801st', tomorrow - 1), 'DAY_LIMIT');
  assert.equal(budget.count, 800);
  const next = limitsAt(user, budget, cfg, tomorrow);
  assert.equal(next.left, 40);
  assert.equal(next.personalLeft, 40);
  assert.equal(next.budget.count, 0);
  assert.equal(next.resetsAt, tomorrow + 86_400_000);
  assert.equal(next.budget.spent, 2 * reservation);
});

test('warnings at 70 and 90 percent are latched and unexpectedly expensive results stop new requests', () => {
  const cfg = { ...release(config, today), cap: 10 * reservation };
  let { budget } = limitsAt(null, null, cfg, today);
  let warnings = [];
  for (let i = 0; i < 10; i++) {
    const next = limitsAt(null, budget, cfg, today);
    assert.equal(reserve(next, cfg, String(i), today), null);
    if (next.warning) warnings.push(next.warning);
    assert.ok(settle(budget, String(i), jstDay(today), reservation));
  }
  assert.deepEqual(warnings, [70, 90]);
  const limits = limitsAt(null, null, cfg, today);
  reserve(limits, cfg, 'overflow', today);
  settle(limits.budget, 'overflow', jstDay(today), reservation + 1);
  assert.equal(limitsAt(null, limits.budget, cfg, today).available, false);
});

test('oversized context drops older pairs without truncating instructions, final input or preference', () => {
  const preference = { role: 'developer', content: 'からかわないで' };
  const final = { role: 'user', content: '今はどう？' };
  const pair = [{ role: 'user', content: 'あ'.repeat(5000) }, { role: 'assistant', content: 'はい。' }];
  const body = { model: 'gpt-5.4-2026-03-05', max_output_tokens: 1200, instructions: '固定',
    input: [preference, ...pair, ...pair, final] };
  const result = fitRequest(body);
  assert.deepEqual(result.input, [preference, ...pair, final]);
  assert.equal(result.instructions, body.instructions);
  assert.throws(() => fitRequest({ ...body, instructions: 'あ'.repeat(9000) }));
  assert.throws(() => fitRequest({ ...body, model: 'other' }));
});

test('upstream transport allows only the exact HTTPS endpoints and exposes no raw failure', async t => {
  const controller = new AbortController();
  const send = openAITransport(() => 'synthetic-test-value');
  const calls = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.match(url, /^https:\/\/api\.openai\.com\/v1\/(?:responses|moderations)$/);
    assert.equal(init.method, 'POST');
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers.Authorization, 'Bearer synthetic-test-value');
    assert.equal(init.signal, controller.signal);
    return { ok: true, json: async () => ({ ok: true }) };
  });
  for (const name of ['moderations', 'responses'])
    assert.deepEqual(await send(name, {}, controller.signal), { ok: true });
  await assert.rejects(send('other', {}, controller.signal));
  assert.equal(calls.mock.callCount(), 2);
  calls.mock.mockImplementation(async () => { throw Error('must never reach the client'); });
  await assert.rejects(send('responses', {}, controller.signal), { message: 'SERVICE' });
  controller.abort();
  await assert.rejects(send('responses', {}, controller.signal), { message: 'OPENAI_TIMEOUT' });
  assert.equal(calls.mock.callCount(), 3);
});

test('only the turn function binds an OpenAI secret, and production rejects wrong origins, missing auth and app', async t => {
  if (process.env.FUNCTIONS_EMULATOR === 'true') return t.skip('production-only manifest');
  const project = process.env.GCLOUD_PROJECT;
  t.after(() => { if (project === undefined) delete process.env.GCLOUD_PROJECT; else process.env.GCLOUD_PROJECT = project; });
  process.env.GCLOUD_PROJECT = 'gazostadium';
  assert.equal(shinoRoom.__endpoint.secretEnvironmentVariables, undefined);
  assert.equal(cleanupShinoRooms.__endpoint.secretEnvironmentVariables, undefined);
  assert.deepEqual(shinoRoomTurn.__endpoint.secretEnvironmentVariables, [{ key: 'SHINO_OPENAI_API_KEY' }]);
  const auth = { uid: 'synthetic' }, app = { appId: 'synthetic' };
  const site = { headers: { origin: 'https://hariaistadium.com' } };
  for (const endpoint of [shinoRoom, shinoRoomTurn]) {
    await assert.rejects(endpoint.run({ auth, app, rawRequest: { headers: { origin: 'https://hariaistadium.com.example' } } }),
      { code: 'permission-denied' });
    await assert.rejects(endpoint.run({ app, rawRequest: site }), { code: 'unauthenticated' });
    await assert.rejects(endpoint.run({ auth, rawRequest: site }), { code: 'unauthenticated' });
  }
  assert.deepEqual(await shinoRoom.run({ auth, app, rawRequest: site, data: { action: 'turn' } }), { error: 'INPUT' });
  assert.deepEqual(await shinoRoomTurn.run({ auth, app, rawRequest: site, data: { action: 'open' } }), { error: 'INPUT' });
});
