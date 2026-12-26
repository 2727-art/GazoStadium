// Chrome + real demo Firebase emulators. Test inputs only, no tokens or chat logs printed.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { mkdirSync } = require('node:fs');
const root = 'http://127.0.0.1:43731/';
const preview = root + '?firebaseEmulators&shinoPreview';
const endpoint = 'http://127.0.0.1:5001/demo-gazostadium/us-central1/shinoRoom';
const out = join(__dirname, 'validation');
const errors = [];
let calls = 0;
const opened = new Map();
const snap = (p, name) => p.screenshot({ path: join(out, name + '.png'), animations: 'disabled' });
async function browserUser(browser, width = 390, height = 844) {
  const p = await browser.newPage({ viewport: { width, height }, hasTouch: width < 500 });
  p.setDefaultTimeout(16000);
  p.on('pageerror', e => errors.push(e.message.slice(0, 110)));
  p.on('websocket', ws => { if (!ws.url().startsWith('ws://127.0.0.1:9000/')) errors.push('external websocket'); });
  await p.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1' && ['43731', '5001', '9099', '8080', '9000'].includes(u.port)) {
      return route.continue();
    }
    errors.push('Blocked ' + u.origin);
    return route.abort();
  });
  p.on('response', async res => {
    const path = new URL(res.url()).pathname;
    if (res.status() >= 400) errors.push(res.status() + ' ' + path);
    if (![endpoint, endpoint + 'Turn'].includes(res.url()) || res.request().method() !== 'POST') return;
    calls++;
    const body = res.request().postDataJSON().data;
    const response = (await res.json().catch(() => ({}))).result;
    if (body.action === 'open' && response?.id) opened.set(p, response.id);
    if (body.action === 'turn' && response?.state === 'done' &&
          (!response.demo || response.generated !== false)) errors.push('Unexpected generator');
  });
  return p;
}

const frame = p => p.frameLocator('#shinoRoomDialog iframe');
async function gate(p) {
  const entry = p.locator('#shinoRoomButton');
  await entry.click();
  const f = frame(p);
  await f.locator('#age').waitFor();
  assert.equal(await f.locator('#talk').isDisabled(), true);
  assert.equal(await f.locator('#wait, #match, a[href], [data-ad]').count(), 0);
  await f.locator('#age').check();
  await f.getByText(/テスト応答.*利用枠/).waitFor();
  return f;
}
async function enter(p) {
  const f = await gate(p);
  await f.locator('#talk').click();
  await f.locator('#draft').waitFor();
  await f.locator('#source').filter({ hasText: '実時間' }).waitFor({ state: 'attached' });
  assert.ok(await f.locator('#actor canvas').isVisible());
  assert.equal(await f.locator('#log').isDisabled(), true);
  assert.equal(await f.locator('#draft').inputValue(), '');
  return f;
}
async function send(f, input, expected, id) {
  if (input) await f.locator('#draft').fill(input);
  await f.locator('#send').click();
  await f.locator('#reply').filter({ hasText: expected }).waitFor();
  if (id) await f.locator('#playing').filter({ hasText: id }).waitFor({ state: 'attached' });
}
const exit = p => p.locator('#shinoRoomDialog').waitFor({ state: 'detached' });
const uid = p => p.evaluate(async () => {
  const { auth, useFirebaseEmulators } = await import('/firebase-session-services.mjs?v=quest-facilities-v1');
  if (!useFirebaseEmulators || auth.app.options.projectId !== 'demo-gazostadium') throw Error('unexpected project');
  return auth.currentUser?.uid;
});
async function run(browser) {
  mkdirSync(out, { recursive: true });
  const denied = await fetch(endpoint, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: new URL(root).origin },
    body: JSON.stringify({ data: { action: 'status' } }) });
  assert.equal(denied.status, 401);
  for (const file of ['shino/', 'shino/integration.js', 'tools/shino-private/web/room.js',
      'functions/shino/index.js', '.env', 'firebase.json']) {
    assert.ok([403, 404].includes((await fetch(root + file)).status));
  }
  const a = await browserUser(browser, 1280, 824);
  const b = await browserUser(browser);
  for (const query of ['?firebaseEmulators', '?shinoPreview']) {
    await a.goto(root + query);
    await a.locator('.vl-landing[data-landing-bound="1"]').waitFor();
    assert.equal(await a.locator('#shinoRoomButton').count(), 0);
    assert.equal(await a.evaluate(() => performance.getEntriesByType('resource').some(x => x.name.includes('/shino/'))), false);
    assert.ok(new URL(a.url()).searchParams.has('firebaseEmulators'));
  }
  console.log('PASS no marker, no private assets, unauthenticated callable denied');
  await Promise.all([a.goto(preview), b.goto(preview)]);
  const home = a.locator('#shinoRoomButton');
  await home.waitFor();
  await home.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await a.waitForTimeout(950);
  await snap(a, 'home');
  const fa = await enter(a);
  const fb = await enter(b);
  const initial = await uid(a);
  assert.ok(initial && (await uid(b)) && initial !== await uid(b));
  assert.ok(opened.get(a) && opened.get(b) && opened.get(a) !== opened.get(b));
  const foreign = await b.locator('#shinoRoomDialog iframe').evaluate((el, id) =>
    el.shinoRoom.request('clear', { id }), opened.get(a));
  assert.equal(foreign.error, 'EXPIRED');
  assert.equal(await fa.locator('#send').isDisabled(), true);
  await fa.locator('#draft').fill('あ'.repeat(301));
  assert.equal(await fa.locator('#send').isDisabled(), true);
  await fa.locator('#draft').fill('');
  await fa.locator('#examples').click();
  await fa.locator('#content button').first().click();
  assert.match(await fa.locator('#draft').inputValue(), /褒められる/);
  await Promise.all([send(fa, null, '褒めるほう', 'E05'), send(fb, '今日はへとへと', '聞き役', 'E10')]);
  await snap(b, 'mobile');
  await fb.locator('#log').click();
  assert.doesNotMatch(await fb.locator('#content').innerText(), /褒められる/);
  await b.keyboard.press('Escape');
  await fb.locator('#panel').waitFor({ state: 'hidden' });
  await send(fa, 'じゃあ練習。今日もきれいだね。', '練習にしては', 'E05');
  await send(fa, 'ごめん、今の取り消し。人の話を途中で取らないとこ、好きだよ。', 'そこを見ますか', 'E11');
  await a.waitForTimeout(500);
  await snap(a, 'room');
  console.log('PASS two separate game accounts, simultaneous turns, E05 E05 E11, E10, local Core v08');
  await fa.locator('#settings').click();
  await fa.getByText('会話を消去', { exact: true }).click();
  await fa.getByText('消去する', { exact: true }).click();
  await fa.locator('#reply').filter({ hasText: '会話を消去しました' }).waitFor();
  assert.ok(await fa.locator('#log').isDisabled());
  await a.setViewportSize({ width: 360, height: 420 });
  await a.waitForTimeout(300);
  assert.ok(await fa.locator('#send').evaluate(el =>
    el.getBoundingClientRect().bottom <= innerHeight + 1));
  await a.setViewportSize({ width: 1280, height: 824 });
  await a.waitForTimeout(650);
  await fa.locator('#draft').fill('ゆっくり考えて');
  await fa.locator('#send').click();
  await fa.locator('#draft').fill('次の下書き');
  assert.equal(await fa.locator('#send').isDisabled(), true);
  await fa.locator('#playing').filter({ hasText: 'W01' }).waitFor({ state: 'attached' });
  await fa.locator('#reply').filter({ hasText: '余白' }).waitFor();
  assert.equal(await fa.locator('#draft').inputValue(), '次の下書き');
  await fa.locator('#leave').click();
  await exit(a);
  await b.goBack();
  await exit(b);
  console.log('PASS erase, reduced height, draft preserved during W01, leave and browser back');
  const next = await enter(a);
  await next.locator('#draft').fill('ゆっくり考えて');
  await next.locator('#send').click();
  await next.locator('#reply').filter({ hasText: '返事を待っています' }).waitFor();
  await a.keyboard.press('Escape');
  await exit(a);
  const initialized = a.waitForResponse(res => res.url().endsWith('/economyAction') &&
    res.request().method() === 'POST' && res.request().postDataJSON().data.action === 'initialize');
  await a.locator('#onlineButton').click();
  await a.locator('#onlineRequiredDeckTitle').waitFor();
  assert.equal((await initialized).status(), 200);
  await a.waitForTimeout(500);
  assert.equal(await uid(a), initial);
  assert.equal(await a.locator('#shinoRoomDialog').count(), 0);
  await a.getByText('タイトルへ', { exact: true }).first().click();
  await home.waitFor();
  assert.equal(await home.count(), 1);
  const fresh = await enter(a);
  assert.match(await fresh.locator('#reply').innerText(), /鏡 志乃/);
  await fresh.locator('#leave').click();
  await exit(a);
  await b.locator('#shinoRoomButton').evaluate(el => { el.click(); el.click(); });
  await frame(b).locator('#home').waitFor();
  assert.equal(await b.locator('#shinoRoomDialog').count(), 1);
  await snap(b, 'gate');
  await frame(b).locator('#home').click();
  await exit(b);
  console.log('PASS Escape during a turn, same UID in battle prep, return home and reopen, double click');
  await b.setViewportSize({ width: 320, height: 568 });
  await b.emulateMedia({ reducedMotion: 'reduce' });
  const small = b.locator('#shinoRoomButton');
  await small.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await b.waitForTimeout(350);
  assert.ok(await small.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el.querySelector('strong'));
    const title = range.getBoundingClientRect();
    return title.right < el.getBoundingClientRect().left + el.clientWidth * 0.72;
  }));
  await snap(b, 'home-small');
  const compact = await gate(b);
  await compact.locator('#talk').click();
  await compact.locator('#draft').waitFor();
  assert.equal(await compact.locator('#actor canvas').count(), 0);
  assert.ok(await compact.locator('#send').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
  await send(compact, '17歳です', '18歳以上');
  assert.equal(await compact.locator('#draft').isDisabled(), true);
  await compact.locator('#leave').click();
  await exit(b);
  console.log('PASS narrow home, reduced motion, underage session ends');
  await a.waitForTimeout(400);
  assert.deepEqual(errors, []);
  console.log('PASS browser local-only, no page errors. Demo calls:', calls);
}
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [
    '--enable-unsafe-swiftshader', '--disable-background-networking', '--disable-sync', '--no-first-run',
  ] });
  try { await run(browser); } finally { await browser.close(); }
})().catch(e => { console.error(e, errors); process.exitCode = 1; });
