// Browser coverage of the final six replies. Real local demo sessions, synthetic daily counters.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { mkdirSync } = require('node:fs');
const preview = 'http://127.0.0.1:43731/?firebaseEmulators&shinoPreview';
const endpoint = 'http://127.0.0.1:5001/demo-gazostadium/us-central1/shinoRoom';
const out = join(__dirname, 'validation');
const failures = [];

async function openDemo(browser, { sharedOnly = false, motion = false } = {}) {
  const page = await browser.newPage({
    viewport: motion ? { width: 390, height: 844 } : { width: 320, height: 568 }, hasTouch: true,
    reducedMotion: motion ? 'no-preference' : 'reduce', serviceWorkers: 'block',
  });
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => failures.push(e.name));
  page.on('response', r => {
    if (r.status() >= 400) failures.push(r.status() + ' ' + new URL(r.url()).pathname);
  });
  await page.routeWebSocket('**/*', socket => {
    if (socket.url().startsWith('ws://127.0.0.1:9000/')) return socket.connectToServer();
    failures.push('Blocked non-demo socket');
    return socket.close();
  });
  let consumed = 0;
  await page.route('**/*', async route => {
    const req = route.request(), u = new URL(req.url());
    if (u.protocol !== 'http:' || u.hostname !== '127.0.0.1' || !['43731', '5001', '9099', '8080', '9000'].includes(u.port)) {
      failures.push('Blocked non-demo request');
      return route.abort();
    }
    if (req.method() !== 'POST' || ![endpoint, endpoint + 'Turn'].includes(req.url())) return route.continue();
    const { action } = req.postDataJSON().data;
    if (!['status', 'open', 'turn'].includes(action)) return route.continue();
    const response = await route.fetch({ maxRedirects: 0 });
    const body = await response.json(), result = body.result;
    if (!response.ok() || !result?.demo || (action === 'turn' && (result.state !== 'done' || result.generated))) {
      failures.push('Expected demo ' + action);
      return route.fulfill({ response });
    }
    if (action === 'turn') {
      assert.equal(result.counted, result.notice !== 'wait_help');
      if (result.counted) consumed++;
      if (consumed === 5) {
        // Force the last-page branch even on browsers with compact fallback fonts.
        result.line += '少しだけ、今夜のことを書き留めておきますね。'.repeat(3);
      }
    }
    const midnight = new Date(Date.now() + 9 * 3600000);
    result.resetsAt = midnight.setUTCHours(24, 0, 0, 0) - 9 * 3600000;
    result.left = 6 - consumed;
    result.personalLeft = (sharedOnly ? 40 : 6) - consumed;
    if (motion && consumed === 6) {
      if (action === 'turn') result.resetsAt = Date.now() + 4500;
      if (action === 'status') result.personalLeft = result.left = 40;
    }
    return route.fulfill({ response, json: body });
  });
  await page.goto(preview);
  await page.locator('meta[name="shino-private"][content="demo-gazostadium"]').waitFor({ state: 'attached' });
  await page.locator('#shinoRoomButton').click();
  const room = page.frameLocator('#shinoRoomDialog iframe');
  await room.locator('#age').check();
  await room.locator('#talk').click();
  await room.locator('#draft').waitFor();
  assert.ok(await room.locator('#quotaNote').isHidden());
  return { page, room, consumed: () => consumed };
}

async function send(room, text, response) {
  await room.locator('#draft').fill(text);
  await room.locator('#send').click();
  await room.locator('#reply').filter({ hasText: response }).waitFor();
  assert.equal(await room.locator('#who').innerText(), '鏡 志乃');
  const next = room.locator('#next');
  let pages = 1;
  while (await next.isVisible() && await next.isEnabled()) {
    assert.ok(pages++ < 15);
    assert.ok(await room.locator('#quotaNote').isHidden(), 'read the original reply before the special line');
    await next.click();
  }
  return pages;
}

async function visibleBox(room, id) {
  const target = room.locator('#' + id);
  await target.waitFor();
  const fits = await target.evaluate(el => {
    const box = el.getBoundingClientRect();
    return box.top >= -1 && box.bottom <= innerHeight + 1 && box.left >= -1 && box.right <= innerWidth + 1 &&
      el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1;
  });
  assert.ok(fits, id + ' must fit the narrow viewport');
}

async function run(browser) {
  mkdirSync(out, { recursive: true });
  const { page, room, consumed } = await openDemo(browser);
  const notes = new Set();
  const turns = [
    ['こんばんは', 'こんばんは'], ['お茶はいかが', 'ほうじ茶'], ['眼鏡はどんなの', '銀縁'],
    ['ありがとう', 'こちらこそ'], ['日誌を見ていたの', '日誌には'], ['ほうじ茶がいいな', 'ほうじ茶'],
  ];
  for (const [i, [text, response]] of turns.entries()) {
    const left = 5 - i;
    const pages = await send(room, text, response);
    if (left === 1) assert.ok(pages > 1, 'long reply spans pages');
    const note = room.locator('#quotaNote');
    assert.equal(consumed(), i + 1);
    if ([5, 1, 0].includes(left)) {
      await visibleBox(room, 'quotaNote');
      await visibleBox(room, 'reply');
      const line = (await note.innerText()).trim();
      assert.match(line, /[ぁ-ん]/u);
      notes.add(line);
      if (left) {
        await visibleBox(room, 'quotaCount');
        assert.ok((await room.locator('#quotaCount').innerText()).normalize('NFKC').includes(String(left)));
        await visibleBox(room, 'send');
      }
      await page.screenshot({ path: join(out, 'quota-' + left + '.png'), animations: 'disabled' });
      if (left === 5) {
        await room.locator('#draft').fill('待機をやめるにはどうする？');
        await room.locator('#send').click();
        await room.locator('#who').filter({ hasText: 'ご案内' }).waitFor();
        assert.ok(await room.locator('#quotaNote').isHidden(), 'free guidance does not repeat the line');
        assert.equal(consumed(), 1);
      }
    } else assert.ok(await note.isHidden(), 'no special line at ' + left);
  }
  assert.equal(notes.size, 3);
  assert.ok(await room.locator('#draft').evaluate(el => el.disabled || el.readOnly));
  assert.ok(await room.locator('#send').isDisabled());
  await room.locator('#log').click();
  await room.locator('#historyPage').filter({ hasText: 'ほうじ茶がいいな' }).waitFor();
  await room.getByText('前の会話', { exact: true }).click();
  await room.locator('#historyPage').filter({ hasText: '日誌を見ていたの' }).waitFor();
  await room.locator('#closePanel').click();
  await room.locator('#leave').click();
  await page.locator('#shinoRoomDialog').waitFor({ state: 'detached' });
  assert.equal(consumed(), 6);
  console.log('PASS 320x568: 5/1/0, distinct lines, normal replies, input closed, history and exit');

  const shared = await openDemo(browser, { sharedOnly: true });
  await send(shared.room, 'こんばんは', 'こんばんは');
  assert.ok(await shared.room.locator('#quotaNote').isHidden(), 'shared 5, personal 39');
  await shared.room.locator('#leave').click();
  await shared.page.locator('#shinoRoomDialog').waitFor({ state: 'detached' });
  assert.equal(shared.consumed(), 1);
  assert.deepEqual(failures, []);
  console.log('PASS shared 5 alone triggers no personal line, no external requests or extra turns');

  const live = await openDemo(browser, { motion: true });
  const playing = live.room.locator('#playing');
  await live.room.locator('#source').filter({ hasText: '実時間' }).waitFor({ state: 'attached' });
  for (const [i, [text, response]] of turns.entries()) {
    await send(live.room, text, response);
    const motion = ['W01', null, null, null, 'N03', 'N10'][i];
    if (!motion) continue;
    await playing.filter({ hasText: '日誌 · ' + motion }).waitFor({ state: 'attached', timeout: 6000 });
    await visibleBox(live.room, 'quotaNote');
    await live.page.screenshot({ path: join(out, 'quota-motion-' + (5 - i) + '.png') });
  }
  assert.ok(await live.room.locator('#draft').isDisabled());
  await live.room.locator('#quota').waitFor({ state: 'hidden', timeout: 7000 });
  assert.ok(await live.room.locator('#draft').isEnabled());
  assert.equal(live.consumed(), 6);
  await live.room.locator('#leave').click();
  await live.page.locator('#shinoRoomDialog').waitFor({ state: 'detached' });
  assert.deepEqual(failures, []);
  console.log('PASS Live2D W01, N03, N10 and server reset, six turns without extra calls');
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [
    '--enable-unsafe-swiftshader', '--disable-background-networking', '--disable-sync', '--no-first-run',
  ] });
  try { await run(browser); } finally { await browser.close(); }
})().catch(e => { console.error(e, failures); process.exitCode = 1; });
