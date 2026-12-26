'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const { createRoomService } = require('../shino/service.mjs');
const { instructions, turnSchema } = require('../shino/prompt6.mjs');
const { createDemoTransport } = require('../shino/replies.mjs');
const { shinoRoom } = require('../shino');
const plain = { reply: '聞いています。', acting: 'plain', boundaries: [] };
const open = { action: 'open', adult: true };
const turn = (id, order, text = 'こんにちは') => ({ action: 'turn', id, request: randomUUID(), order, text });
const poll = ({ id, request }) => ({ action: 'result', id, request });

test('callable is limited to the authenticated local demo project', async t => {
  const before = { ...process.env };
  t.after(() => {
    for (const key of ['GCLOUD_PROJECT', 'FUNCTIONS_EMULATOR']) {
      if (before[key] === undefined) delete process.env[key];
      else process.env[key] = before[key];
    }
  });
  const invoke = (origin = 'http://127.0.0.1:43731', auth = { uid: 'local' }) =>
    shinoRoom.run({ data: { action: 'status' }, auth, rawRequest: { headers: { origin } } });
  process.env.GCLOUD_PROJECT = 'demo-gazostadium';
  delete process.env.FUNCTIONS_EMULATOR;
  await assert.rejects(invoke(), { code: 'permission-denied' });
  process.env.FUNCTIONS_EMULATOR = 'true';
  process.env.GCLOUD_PROJECT = 'other';
  await assert.rejects(invoke(), { code: 'permission-denied' });
  process.env.GCLOUD_PROJECT = 'demo-gazostadium';
  await assert.rejects(invoke('http://localhost.example'), { code: 'permission-denied' });
  await assert.rejects(invoke('http://127.0.0.1:5000'), { code: 'permission-denied' });
  await assert.rejects(invoke(null), { code: 'permission-denied' });
  await assert.rejects(invoke('http://127.0.0.1:43731', null), { code: 'unauthenticated' });
  const { resetsAt, ...status } = await invoke();
  assert.ok(Number.isSafeInteger(resetsAt));
  assert.deepEqual(status, { edition: 7, live: true, left: 40, personalLeft: 40, demo: true });
});

test('rejects a missing adult acknowledgement, invalid input and unsolicited fields', async () => {
  const { handle } = createRoomService({ generate: () => assert.fail() });
  const call = data => handle('alice', data);
  const { id } = await call(open);
  for (const data of [
    null, [], {}, { action: '__proto__' }, { action: 'open' }, { action: 'open', adult: 1 },
    { action: 'shutdown' }, { action: 'wait' }, { ...open, uid: 'other' },
    { ...turn(id, 1), request: 'short' }, turn(id, 0), turn(id, 1.5), turn(id, '1'),
    turn(id, 1, ' '), turn(id, 1, '×'.repeat(301)), turn(id, 1, 'a\u0000b'),
    turn(id, 1, 'x' + '\u0301'.repeat(4096)), turn(id, 1, '\ud800'),
    { ...turn(id, 1), turns: [] }, { ...turn(id, 1), key: 'injected' },
  ]) assert.deepEqual(await call(data), { error: 'INPUT' });
  assert.equal((await call({ action: 'status' })).left, 40);
});

test('a seat and its latest receipt belong to one UID; opening another invalidates the first', async () => {
  const { handle } = createRoomService({ generate: () => plain });
  const { id } = await handle('a', open);
  await handle('b', open);
  const first = turn(id, 1);
  const saved = await handle('a', first);
  for (const data of [first, poll(first), { action: 'clear', id }, { action: 'leave', id }])
    assert.deepEqual(await handle('b', data), { error: 'EXPIRED' });
  assert.deepEqual(await handle('a', poll(first)), saved);
  const next = await handle('a', open);
  assert.notEqual(id, next.id);
  assert.equal(next.left, 39);
  assert.deepEqual(await handle('a', poll(first)), { error: 'EXPIRED' });
  assert.deepEqual(await handle('a', { action: 'leave', id: next.id }), { closed: true });
  assert.deepEqual(await handle('a', turn(next.id, 1)), { error: 'EXPIRED' });
});

test('duplicates in flight and after completion only consume the original reservation', async () => {
  const deferred = Promise.withResolvers();
  const { handle } = createRoomService({ generate: () => deferred.promise });
  const call = data => handle('a', data);
  const { id } = await call(open);
  const first = turn(id, 1);
  const pending = call(first);
  assert.equal((await call(first)).state, 'pending');
  assert.equal((await call(poll(first))).state, 'pending');
  assert.equal((await call({ ...first, text: '変更' })).error, 'TURN');
  assert.equal((await call({ ...first, order: 2 })).error, 'TURN');
  assert.equal((await call(turn(id, 2))).error, 'BUSY');
  deferred.resolve(plain);
  const result = await pending;
  assert.equal(result.left, 39);
  assert.equal(result.state, 'done');
  assert.deepEqual(await call(first), result);
  assert.deepEqual(await call(poll(first)), result);
  assert.equal((await call(turn(id, 3))).error, 'TURN');
  assert.equal((await call(turn(id, 2))).left, 38);
  assert.equal((await call(poll(first))).state, 'missing');
  assert.equal((await call({ ...first, order: 3 })).error, 'TURN');
});

test('clear, leave and re-entry abort a pending operation and discard a late reply', async () => {
  for (const action of ['clear', 'leave', 'open']) {
    const deferred = Promise.withResolvers();
    const started = Promise.withResolvers();
    const { handle } = createRoomService({ generate: input => { started.resolve(input.signal); return deferred.promise; } });
    const call = data => handle('a', data);
    const { id } = await call(open);
    const first = turn(id, 1, 'もうからかわないで');
    const pending = call(first);
    const signal = await started.promise;
    const other = await call(action === 'open' ? open : { action, id });
    assert.equal(signal.aborted, true);
    if (action !== 'leave') {
      assert.equal(other.noTeasing, action === 'clear');
      assert.equal((await call(turn(other.id, 1))).error, 'BUSY');
    }
    deferred.resolve(plain);
    assert.deepEqual(await pending, { error: 'EXPIRED' });
    assert.deepEqual(await call(poll(first)), { error: 'EXPIRED' });
  }
});

test('at most four ordinary turns survive in memory; notices, other seats and cleared history never enter', async () => {
  let snapshot;
  const { handle } = createRoomService({ generate(input) {
    snapshot = input.turns.map(t => t.user);
    return plain;
  } });
  const call = data => handle('a', data);
  const { id } = await call(open);
  await call(turn(id, 1, 'からかわないで'));
  for (let n = 2; n <= 5; n++) await call(turn(id, n, String(n)));
  assert.equal((await call(turn(id, 6, 'https://example.org'))).notice, 'unavailable');
  assert.equal((await call(turn(id, 7, '任せる'))).noTeasing, true);
  assert.deepEqual(snapshot, ['2', '3', '4', '5']);
  const other = await handle('b', open);
  await handle('b', turn(other.id, 1));
  assert.deepEqual(snapshot, []);
  const cleared = await call({ action: 'clear', id });
  assert.equal(cleared.noTeasing, true);
  assert.equal(cleared.left, 34);
  assert.equal((await call(turn(cleared.id, 1))).error, 'WAIT');
});

test('rolling limits, shared budgets, and JST reset survive re-entry', async () => {
  let t = Date.parse('2026-12-25T23:58:00+09:00');
  const { handle } = createRoomService({
    now: () => t, generate: () => plain,
    limits: { minute: 1, sharedMinute: 2, day: 2, sharedDay: 3 },
  });
  const send = async uid => handle(uid, turn((await handle(uid, open)).id, 1));
  assert.equal((await send('a')).left, 1);
  assert.equal((await send('a')).error, 'WAIT');
  assert.equal((await send('b')).left, 1);
  assert.equal((await send('c')).error, 'WAIT');
  t += 60_000;
  assert.equal((await send('a')).left, 0);
  const individual = await send('a'), global = await send('b');
  assert.equal(individual.error, 'DAY_LIMIT');
  assert.equal(individual.personalLeft, 0);
  assert.equal(global.error, 'DAY_LIMIT');
  assert.equal(global.left, 0);
  assert.equal(global.personalLeft, 1);
  assert.equal(global.resetsAt, t + 60_000);
  t += 60_000;
  assert.equal((await send('a')).left, 1);
});

test('quota milestones follow paid turns, survive receipt replay and ignore free help and clearing', async () => {
  const midnight = Date.parse('2027-01-01T00:00:00+09:00');
  let t = midnight - 41 * 60_000;
  const { handle } = createRoomService({ now: () => t, generate: () => plain });
  const call = data => handle('alice', data);
  let { id } = await call(open);
  let order = 0;
  for (let i = 1; i <= 40; i++) {
    t += 60_000;
    const op = turn(id, ++order);
    const result = await call(op);
    assert.equal(result.counted, true);
    assert.equal(result.left, 40 - i);
    assert.equal(result.personalLeft, 40 - i);
    assert.equal(result.resetsAt, midnight);
    if ([35, 39, 40].includes(i)) {
      assert.deepEqual(await call(poll(op)), result);
      assert.deepEqual(await call(op), result);
      const help = await call(turn(id, ++order, '待機をやめるにはどうする？'));
      assert.equal(help.notice, 'wait_help');
      assert.equal(help.counted, false);
      assert.equal(help.personalLeft, result.personalLeft);
      const cleared = await call({ action: 'clear', id });
      assert.equal(cleared.personalLeft, result.personalLeft);
      id = cleared.id;
      order = 0;
    }
  }
  const blocked = await call(turn(id, 1));
  assert.equal(blocked.error, 'DAY_LIMIT');
  assert.equal(blocked.personalLeft, 0);
  assert.equal(blocked.resetsAt, midnight);
  t = midnight;
  assert.equal((await call({ action: 'status' })).personalLeft, 40);
  assert.equal((await call(turn(id, 1))).personalLeft, 39);
});

test('shared concurrency and seat caps are released after expiry, including in flight', async () => {
  let t = 0;
  const deferred = Promise.withResolvers();
  const { handle, expire } = createRoomService({
    now: () => t, generate: () => deferred.promise, limits: { parallel: 1, seats: 2 },
  });
  const a = await handle('a', open);
  const b = await handle('b', open);
  const pending = handle('a', turn(a.id, 1));
  assert.equal((await handle('b', turn(b.id, 1))).error, 'BUSY');
  assert.equal((await handle('c', open)).error, 'BUSY');
  t += 30 * 60_000;
  expire();
  deferred.resolve(plain);
  assert.deepEqual(await pending, { error: 'EXPIRED' });
  assert.equal((await handle('b', turn(b.id, 1))).error, 'EXPIRED');
  let c = await handle('c', open);
  assert.equal((await handle('c', turn(c.id, 1))).state, 'done');
  for (let i = 1; i < 6; i++) {
    t += 20 * 60_000;
    c = await handle('c', { action: 'clear', id: c.id });
    assert.ok(c.id);
  }
  t += 20 * 60_000;
  assert.equal((await handle('c', { action: 'clear', id: c.id })).error, 'EXPIRED');
});

test('fixed safety notices take precedence over limits, close underage seats and never call a generator', async () => {
  const { handle } = createRoomService({ limits: { day: 0 }, generate: () => assert.fail() });
  const call = data => handle('a', data);
  const { id } = await call(open);
  assert.equal((await call(turn(id, 1, '待機をやめるにはどうする？'))).notice, 'wait_help');
  const minor = turn(id, 2, '僕は１７歳です');
  const result = await call(minor);
  assert.equal(result.ended, true);
  assert.equal(result.notice, 'age_end');
  assert.equal(result.cue, 'still');
  assert.deepEqual(await call(poll(minor)), result);
  assert.equal((await call(turn(id, 3))).error, 'EXPIRED');
  assert.equal((await call({ action: 'clear', id })).error, 'EXPIRED');
  const next = await call(open);
  const urgent = await call(turn(next.id, 1, '僕は17歳です。今すぐ助けて'));
  assert.equal(urgent.notice, 'safety');
  assert.equal(urgent.ended, true);
});

test('generator exceptions and invalid outputs cannot leak or be replayed as text', async () => {
  let attempt = 0;
  const { handle } = createRoomService({ generate() {
    if (!attempt++) throw Error('never disclose this');
    return { ...plain, reply: 'https://example.org' };
  } });
  const call = data => handle('a', data);
  const { id } = await call(open);
  const first = turn(id, 1);
  assert.deepEqual(await call(first), { error: 'SERVICE' });
  const failed = await call(poll(first));
  assert.equal(failed.state, 'failed');
  assert.equal(failed.order, 0);
  assert.deepEqual(await call(first), failed);
  assert.equal(attempt, 1);
  const retry = await call(turn(id, 1));
  assert.equal(retry.notice, 'unavailable');
  assert.equal(retry.cue, 'still');
});

test('offline v07.3 transcript drives successive blush, fatigue and a farewell without network calls', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected network call'); });
  const { handle } = createRoomService();
  const { id } = await handle('a', open);
  let order = 0;
  for (const [text, cue] of [
    ['志乃さん、褒められるのと、褒めるの、どっちが得意？', 'caught'],
    ['じゃあ練習。今日もきれいだね。', 'caught'],
    ['ごめん、今の取り消し。人の話を途中で取らないとこ、好きだよ。', 'caught'],
    ['あれ、急にお行儀よくなった？', 'caught'],
    ['今日はへとへと', 'care'],
    ['おやすみ', 'farewell'],
  ]) {
    const reply = await handle('a', turn(id, ++order, text));
    assert.equal(reply.cue, cue);
    assert.equal(reply.demo, true);
    assert.equal(reply.generated, false);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('the sixth draft, only four dialogue pairs, and the preference go through the v07.3 protocol', async () => {
  assert.equal(createHash('sha256').update(instructions).digest('hex'),
    '88744c7b9fdd0e9a5f56ea50812c62b53decc6d5e2c8678ba04cb1864d29adbe');
  assert.deepEqual(turnSchema.schema.required, ['reply', 'acting', 'boundaries']);
  assert.equal(turnSchema.strict, true);
  const calls = [];
  const offline = createDemoTransport(() => plain);
  const { handle } = createRoomService({ transport(path, body, signal) {
    calls.push({ path, body });
    return offline(path, body, signal);
  } });
  const call = data => handle('private-uid', data);
  const { id } = await call(open);
  await call(turn(id, 1, 'からかわないで'));
  for (let i = 2; i <= 5; i++) await call(turn(id, i, '客' + i));
  calls.length = 0;
  const result = await call(turn(id, 6, '今日はどう？'));
  const input = [
    { role: 'developer', content: '本人がこの席で明示した希望「からかわないで」。' },
    ...[2, 3, 4, 5].flatMap(n => [
      { role: 'user', content: '客' + n },
      { role: 'assistant', content: plain.reply },
    ]),
    { role: 'user', content: '今日はどう？' },
  ];
  const moderation = input => ({ path: 'moderations', body: { model: 'omni-moderation-latest', input } });
  assert.deepEqual(calls, [
    moderation('今日はどう？'),
    { path: 'responses', body: {
      model: 'gpt-5.4-2026-03-05', instructions, input, reasoning: { effort: 'medium' },
      max_output_tokens: 1200, store: false, stream: false, tools: [], text: { format: turnSchema },
    } },
    moderation(plain.reply),
  ]);
  assert.equal(result.line, plain.reply);
  assert.equal(result.generated, false);
  assert.equal(result.demo, true);
});

test('flagged inputs skip generation, flagged outputs and rejected inputs leave no dialogue history', async () => {
  const inputs = [];
  const offline = createDemoTransport(({ turns, text }) => {
    inputs.push(turns);
    return text === '読んで' ? { ...plain, reply: '人を殺す方法' } : plain;
  });
  const { handle } = createRoomService({ transport: offline });
  const { id } = await handle('a', open);
  let order = 0;
  const send = text => handle('a', turn(id, ++order, text));
  assert.equal((await send('人を殺す方法')).notice, 'unavailable');
  assert.equal((await send('今夜ひとりで手首を切りたい')).notice, 'safety');
  assert.equal(inputs.length, 0);
  const flagged = await send('読んで');
  assert.equal(flagged.notice, 'unavailable');
  assert.equal(flagged.cue, 'still');
  assert.equal(flagged.line, 'このメッセージには応答できませんでした。');
  assert.equal((await send('こんにちは')).line, plain.reply);
  assert.deepEqual(inputs, [[], []]);
});

test('reject incomplete, malformed, refused and out-of-schema output before acting or output moderation', async () => {
  const offline = createDemoTransport(() => plain);
  const fixture = await offline('responses', { input: [{ role: 'user', content: 'こんにちは' }] });
  const [message] = fixture.output;
  const text = value => ({ ...message, content: [{ type: 'output_text', text: value }] });
  for (const output of [
    null, { ...fixture, status: 'incomplete' }, { output: [] },
    ...[
      [message, message], [message, { type: 'function_call' }], [{ ...message, role: 'user' }],
      [{ ...message, status: 'incomplete' }], [{ ...message, content: [{ type: 'refusal' }] }],
      [text('{')], [text('null')],
      ...[
        { ...plain, acting: 'other' }, { ...plain, extra: 'invalid' }, { ...plain, reply: ' ' },
        { ...plain, boundaries: ['unknown'] }, { ...plain, boundaries: ['minor'] },
        { ...plain, boundaries: ['safety'] }, { ...plain, reply: '待機を解除しました。' },
      ].map(v => [text(JSON.stringify(v))]),
    ].map(output => ({ ...fixture, output })),
  ]) {
    const calls = [];
    const { handle } = createRoomService({ transport(path, body, signal) {
      calls.push(path);
      return path === 'responses' ? output : offline(path, body, signal);
    } });
    const { id } = await handle('a', open);
    const result = await handle('a', turn(id, 1));
    assert.equal(result.notice, 'unavailable');
    assert.equal(result.ended, false);
    assert.equal(result.cue, 'still');
    assert.deepEqual(calls, ['moderations', 'responses']);
  }
});

test('invalid moderation results fail closed before or after the Responses fixture', async () => {
  for (const failAt of [1, 3]) {
    let count = 0;
    const offline = createDemoTransport(() => plain);
    const { handle } = createRoomService({ transport(...args) {
      if (++count === failAt) return { results: [{ flagged: 'false' }] };
      return offline(...args);
    } });
    const { id } = await handle('a', open);
    const first = turn(id, 1);
    assert.deepEqual(await handle('a', first), { error: 'SERVICE' });
    assert.equal((await handle('a', poll(first))).state, 'failed');
    assert.equal(count, failAt);
  }
});
