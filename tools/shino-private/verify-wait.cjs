// Real anonymous accounts, RTDB/Functions/Auth emulators, normal 1on1 queue
// and host-only WebRTC. No mutations of game internals or fake match events.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { join } = require('node:path');
const { mkdirSync } = require('node:fs');

const demo = 'demo-gazostadium';
const origin = 'http://127.0.0.1:43731';
const preview = origin + '/?firebaseEmulators&shinoPreview';
const out = join(__dirname, 'validation');
const issues = [];
const waitButton = '#shinoWaitButton:not([hidden])';
const modal = '#shinoRoomDialog';
const room = page => page.frameLocator(modal + ' iframe');
const closed = page => page.locator(modal).waitFor({ state: 'detached' });
const snapshot = (page, name) => page.screenshot({
  path: join(out, name + '.png'), animations: 'disabled',
});

// Inspect only this generated player's emulator queue. No session tokens,
// auth secrets, chat transcripts or deck payloads are logged or persisted.
async function queue(uid) {
  assert.match(uid, /^[A-Za-z0-9_-]+$/);
  const url = 'http://127.0.0.1:9000/online/queueV2/' + uid + '.json?ns=' + demo + '-default-rtdb';
  const response = await fetch(url, {
    headers: { Authorization: 'Bearer owner' }, redirect: 'error',
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  if (!data) return null;
  const entries = Object.values(data);
  assert.equal(entries.length, 1, 'expected exactly one queue entry for the demo player');
  const { state, joinedAt, generation, allowPreferenceMismatch } = entries[0];
  return { state, joinedAt, generation, allowPreferenceMismatch };
}

async function player(browser, name, viewport, preference = 'both') {
  const p = await browser.newPage({ viewport, hasTouch: viewport.width < 500, serviceWorkers: 'block' });
  p.setDefaultTimeout(20000);
  p.on('pageerror', err => issues.push(name + ': ' + err.message.slice(0, 120)));
  p.on('websocket', ws => {
    if (!ws.url().startsWith('ws://127.0.0.1:9000/')) issues.push('unexpected socket');
  });
  p.on('response', res => {
    if (res.status() >= 400) issues.push(name + ' ' + res.status() + ' ' + new URL(res.url()).pathname);
  });
  await p.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.hostname !== '127.0.0.1' || !['43731', '5001', '9099', '8080', '9000'].includes(u.port)) {
      issues.push('blocked external request to ' + u.origin);
      return route.abort();
    }
    // Do not even request relay credentials. The private server strips the
    // fallback STUN list, leaving genuine local host candidates for WebRTC.
    if (u.pathname.endsWith('/getP2pIceServers')) return route.abort('blockedbyclient');
    return route.continue();
  });
  await p.goto(preview);
  assert.ok(await p.locator('meta[name="shino-private"][content="demo-gazostadium"]').count());
  await p.locator('#shinoRoomButton').waitFor();
  const wallet = p.waitForResponse(r => r.url().endsWith('/economyAction') &&
    r.request().method() === 'POST' && r.request().postDataJSON().data.action === 'initialize');
  await p.locator('#onlineButton').click();
  assert.equal((await wallet).status(), 200);
  const uid = await p.evaluate(async () => {
    const { auth, useFirebaseEmulators } = await import('/firebase-session-services.mjs?v=quest-facilities-v1');
    if (!useFirebaseEmulators || auth.app.options.projectId !== 'demo-gazostadium' ||
        !auth.currentUser?.isAnonymous) throw Error('Expected demo anonymous auth');
    return auth.currentUser.uid;
  });
  assert.equal(await p.locator(waitButton).count(), 0);
  await p.locator('#onlinePlayerName').fill(name);
  await p.locator(`[name="onlineImagePreference"][value="${preference}"] + span`).click();
  await p.locator('#onlineFillSample').click();
  await p.locator('#findOpponent:enabled').waitFor();
  return { p, uid };
}

async function start(p) {
  await p.locator('#findOpponent').click();
  await p.locator('#confirmSampleMatch').click();
}

async function enter(p) {
  await p.locator(waitButton).click();
  const f = room(p);
  await f.locator('#age').waitFor();
  assert.ok(await f.locator('#talk').isDisabled());
  await f.locator('#age').check();
  await f.locator('#talk').click();
  await f.locator('#draft').waitFor();
  await f.locator('#mode').filter({ hasText: /検索中|確認中/ }).waitFor();
  return f;
}

async function send(f, text) {
  await f.locator('#draft').fill(text);
  await f.locator('#send').click();
}

async function destroy(p) {
  await p.locator('.vb-menu summary').click();
  await p.locator('[data-online-destroy]:visible').first().click();
  await p.locator('#confirmDestroy').click();
  await p.locator('#onlineButton').waitFor();
}

async function waitForEntry(p) {
  await p.locator(waitButton).waitFor();
  await p.waitForTimeout(550);
  return p.locator(waitButton).evaluate(el => {
    const bounds = el.getBoundingClientRect();
    return bounds.top >= 0 && bounds.bottom <= innerHeight && bounds.left >= 0 && bounds.right <= innerWidth;
  });
}

async function waitAndCancel(a) {
  const { p, uid } = a;
  await start(p);
  assert.ok(await waitForEntry(p), 'waiting entry fits in the initial phone viewport');
  const first = await queue(uid);
  assert.equal(first?.state, 'waiting');
  assert.equal(first.allowPreferenceMismatch, false);
  await p.locator('#toast.show').waitFor({ state: 'detached' });
  await p.waitForTimeout(300);
  await snapshot(p, 'waiting-entry');
  const f = await enter(p);
  await send(f, '今日はへとへと');
  await f.locator('#reply').filter({ hasText: '聞き役' }).waitFor();
  await f.locator('#mode').filter({ hasText: '検索中' }).waitFor();
  assert.deepEqual(await queue(uid), first);
  await snapshot(p, 'waiting-chat');
  await f.locator('#leave').click();
  await closed(p);
  await p.locator(waitButton).waitFor();
  assert.deepEqual(await queue(uid), first, 'leaving chat must keep original search');
  console.log('PASS replied with unchanged waiting entry; chat exit preserves original join time and generation');

  const again = await enter(p);
  assert.equal(await again.locator('#draft').inputValue(), '');
  assert.ok(await again.locator('#log').isDisabled());
  await again.locator('#draft').fill('下書きだけの言葉');
  // Real 20 s threshold. No timer replacement or writes to the game.
  await p.locator('#expandMatchingScope').waitFor({ state: 'attached', timeout: 30000 });
  await again.locator('#terms').click();
  await again.locator('#confirmExpandWait').click();
  await again.locator('#mode').filter({ hasText: '拡大' }).waitFor();
  assert.deepEqual(await queue(uid), { ...first, allowPreferenceMismatch: true });
  assert.equal(await again.locator('#draft').inputValue(), '下書きだけの言葉');
  console.log('PASS search widened after the original 20 s threshold, same queue generation and draft');

  const release = p.waitForResponse(r => {
    if (!r.url().endsWith('/soloSessionAction') || r.request().method() !== 'POST') return false;
    const data = r.request().postDataJSON().data;
    return data.action === 'release' && data.onlyWaiting === true;
  });
  await again.locator('#cancelWait').click();
  assert.equal((await queue(uid))?.state, 'waiting');
  await again.locator('#confirmCancelWait').click();
  assert.equal((await release).status(), 200);
  await again.locator('#mode').filter({ hasText: '対戦待ちなし' }).waitFor();
  assert.equal(await queue(uid), null);
  assert.equal(await again.locator('#draft').inputValue(), '下書きだけの言葉');
  await send(again, '今日はへとへと');
  await again.locator('#reply').filter({ hasText: '聞き役' }).waitFor();
  await again.locator('#leave').click();
  await closed(p);
  await p.locator('#findOpponent:enabled').waitFor();
  console.log('PASS confirmed waiting-only release, chat still usable; returning to configured battle setup');
}

// Observe the game's DOM. No trigger or queue state is synthesized.
async function expectMatch(p, opponent) {
  const observed = p.evaluate(() => new Promise(resolve => {
    const observer = new MutationObserver(() => {
      if (!document.querySelector('.vb-vs-stage, #onlinePickTitle')) return;
      observer.disconnect();
      clearTimeout(timer);
      resolve(!document.querySelector('#shinoRoomDialog'));
    });
    observer.observe(document.body, { subtree: true, childList: true });
    const timer = setTimeout(() => { observer.disconnect(); resolve(false); }, 18000);
  }));
  await start(opponent);
  assert.ok(await observed, 'chat must already be dismissed when the first match screen renders');
  await closed(p);
}

async function handoff(a, b) {
  const { p, uid } = a;
  await start(p);
  const f = await enter(p);
  const first = await queue(uid);
  assert.equal(first?.state, 'waiting');
  assert.equal(first.allowPreferenceMismatch, false);

  // The demo CLI serializes all functions. Complete a real chat turn on the
  // emulator but hold its HTTP response until after the real match so this
  // tests a late reply without blocking Firebase matchmaking itself.
  const channel = 'http://127.0.0.1:5001/' + demo + '/us-central1/shinoRoomTurn';
  const delayed = Promise.withResolvers();
  const deliver = Promise.withResolvers();
  const finished = Promise.withResolvers();
  const hold = async route => {
    const request = route.request();
    if (request.method() !== 'POST' || request.postDataJSON().data.action !== 'turn') return route.continue();
    try {
      const response = await route.fetch({ maxRedirects: 0, timeout: 12000 });
      assert.equal(response.status(), 200);
      const result = (await response.json()).result;
      assert.equal(result.state, 'done');
      assert.equal(result.demo, true);
      assert.equal(result.generated, false);
      delayed.resolve();
      await deliver.promise;
      await route.fulfill({ response });
    } catch (err) {
      delayed.reject(err);
      issues.push('Failed to delay chat response: ' + err.message.slice(0, 95));
    } finally {
      finished.resolve();
    }
  };
  await p.route(channel, hold);
  try {
    await send(f, '今日はへとへと');
    await Promise.race([delayed.promise, p.waitForTimeout(14000).then(() => { throw Error('No delayed reply'); })]);
    await f.locator('#draft').fill('相手に見せない下書き');
    await f.locator('#reply').filter({ hasText: '返事を待っています' }).waitFor();
    assert.deepEqual(await queue(uid), first);
    await expectMatch(p, b.p);
  } finally {
    deliver.resolve();
  }
  await finished.promise;
  await p.unroute(channel, hold);
  for (const page of [p, b.p]) {
    await page.locator('#onlinePickTitle').waitFor();
    assert.equal(await page.locator(modal).count(), 0);
    assert.equal(await page.locator(waitButton).count(), 0);
    assert.doesNotMatch(await page.locator('#app').innerText(), /相手に見せない下書き|聞き役|へとへと/);
    assert.match(await page.locator('.vb-menu-room').textContent(), /P2P接続中/);
  }
  assert.equal(await queue(uid), null);
  assert.equal(await queue(b.uid), null);
  await p.locator('[data-selection-timer].running').waitFor();
  await p.waitForTimeout(650);
  assert.ok(await p.locator('#onlinePickTitle').evaluate(el => {
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight;
  }), 'battle choices in view after real handoff');
  await snapshot(p, 'waiting-match');
  await destroy(p);
  console.log('PASS first matched render has no room; late reply/draft absent; both local WebRTC peers in round 1');
}

async function matchAtAgeGate(browser) {
  const [{ p, uid }, opponent] = await Promise.all([
    player(browser, '風見', { width: 320, height: 568 }),
    player(browser, '朝空', { width: 980, height: 760 }),
  ]);
  let opened = false;
  p.on('request', req => {
    if (req.method() === 'POST' && req.url().endsWith('/shinoRoom') &&
        req.postDataJSON().data.action === 'open') opened = true;
  });
  await start(p);
  assert.ok(await waitForEntry(p), 'narrow waiting entry visible without scrolling');
  await p.locator(waitButton).click();
  const f = room(p);
  await f.locator('#age').waitFor();
  assert.ok(!await f.locator('#age').isChecked() && await f.locator('#talk').isDisabled());
  assert.equal((await queue(uid))?.state, 'waiting');
  await expectMatch(p, opponent.p);
  await p.locator('#onlinePickTitle').waitFor();
  assert.equal(opened, false);
  assert.equal(await queue(uid), null);
  await destroy(p);
  console.log('PASS 320x568 match during age gate, no conversation opened');
}

async function run(browser) {
  mkdirSync(out, { recursive: true });
  const [a, b] = await Promise.all([
    player(browser, '青空', { width: 390, height: 844 }, 'illustration'),
    player(browser, '風音', { width: 1280, height: 824 }),
  ]);
  assert.notEqual(a.uid, b.uid);
  await waitAndCancel(a);
  await handoff(a, b);
  await Promise.all([a.p.context().close(), b.p.context().close()]);
  await matchAtAgeGate(browser);
  assert.deepEqual(issues, []);
  console.log('PASS no external connections or unexpected HTTP errors');
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [
    '--enable-unsafe-swiftshader', '--disable-background-networking', '--disable-sync', '--no-first-run',
  ] });
  try { await run(browser); } finally { await browser.close(); }
})().catch(e => { console.error(e, issues); process.exitCode = 1; });
