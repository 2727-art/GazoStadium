import { Stage, createDirector } from './stage.js';
import { quotaAside, quotaLabel } from './quota.js?v=quota-1';

const bridge = window.frameElement?.shinoRoom;
if (!bridge) throw Error('ROOM_REQUIRES_GAME');

const $ = (id) => document.getElementById(id);
const graphemes = new Intl.Segmenter('ja', { granularity: 'grapheme' });
const units = (text) => Array.from(graphemes.segment(text), (x) => x.segment);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const stage = new Stage($('actor'), $('source'), $('playing'), stageUpdate);
const drafts = [
  '志乃さん、褒められるのと、褒めるの、どっちが得意？',
  'じゃあ練習。今日もきれいだね。',
  'ごめん、今の取り消し。人の話を途中で取らないとこ、好きだよ。',
];
let seat = null,
  state = null,
  opening = 0;
let display = 'motion',
  folded = false,
  panel = '',
  composing = false,
  autoFold = false;
let pending = null,
  last = null,
  memo = [],
  turn = {},
  version = 0,
  tipTimer,
  resetTimer,
  expiry,
  hold = false;
let layoutFrame,
  historyLayout,
  draftStarted = false;
const speech = $('draft');
const errors = {
  PAUSED: 'ただいま管理人室はお休みです。通常対戦はご利用いただけます。',
  BUDGET: 'ただいま会話の利用枠がありません。対戦は引き続きご利用いただけます。',
  MATCH_CHECK: '対戦の状況を確認しています。',
  OPENAI_TIMEOUT: '応答の期限を過ぎました。',
  WAIT: '1分に6通までです。少し間を置いてください。',
  DAY_LIMIT: '本日の会話枠を使い切りました。',
  INPUT: '空白を除いて300文字以内で入力してください。',
  BUSY: '前の送信を確認しています。',
  EXPIRED: 'この席の有効時間が切れたか、別の席が開かれました。',
};
const explain = (code) => errors[code] || '応答を確認できませんでした。接続をご確認ください。';
async function api(route, body = {}, signal) {
  signal?.throwIfAborted();
  const data = await bridge.request(route, body);
  signal?.throwIfAborted();
  if (data.error) throw Object.assign(Error('REQUEST'), { code: data.error, quota: data.error === 'DAY_LIMIT' ? data : null });
  return data;
}
function showQuota() {
  const label = seat && !seat.ended ? quotaLabel(seat) : '';
  const note = label && turn.aside?.line;
  $('quota').hidden = !label;
  $('quotaCount').textContent = label;
  $('quotaNote').hidden = !note;
  $('quotaNote').textContent = note || '';
  $('room').classList.toggle('withNote', !!note);
}
// Refresh from the same server clock that charged the turn. A page left open
// through midnight never grants itself a new allowance.
function armReset() {
  clearTimeout(resetTimer);
  const current = seat || state;
  if (!current?.resetsAt || current.ended) return;
  const day = current.resetsAt;
  const delay = Math.max(300, day - Date.now() + 250);
  if (delay > 86401000) return;
  resetTimer = setTimeout(async () => {
    if (current !== (seat || state) || pending || opening) return;
    if (!seat) return status(day);
    const order = current.order;
    const latest = await api('status').catch(() => null);
    if (current !== seat || pending || order !== seat.order) return;
    if (!latest || latest.resetsAt === day) {
      resetTimer = setTimeout(armReset, 60000);
      return;
    }
    if (latest.enabled === false) {
      exit(errors.PAUSED);
      return;
    }
    Object.assign(seat, { left: latest.left, personalLeft: latest.personalLeft, resetsAt: latest.resetsAt });
    turn.aside = null;
    showQuota();
    controls();
    paginateTurn();
    armReset();
  }, delay);
}
function tip(text) {
  clearTimeout(tipTimer);
  $('tip').textContent = text;
  $('tip').hidden = !text;
  if (text) tipTimer = setTimeout(() => tip(''), 3200);
}
function controls() {
  const checking = bridge.status().phase === 'checking';
  const open = !!state && state.left !== 0 && $('age').checked && !opening && !checking;
  $('replace').disabled = !open;
  $('talk').disabled = !open;
  const closed = !seat || seat.ended || seat.left === 0;
  $('examples').disabled = closed || !!pending || !!speech.value;
  const text = speech.value.trim();
  $('send').disabled = checking || closed || !!pending || !text || units(text).length > 300;
  speech.disabled = closed;
  speech.placeholder = seat?.ended ? '会話を終了しました' : seat?.left === 0 ? '本日分は終了' :
    pending ? '次の言葉を下書き…' : '志乃に話す…';
  $('check').hidden = !pending?.unknown;
  $('recover').hidden = !turn.failed || !!speech.value;
  $('log').disabled = !memo.length;
  $('unfold').hidden = !folded;
}
async function status(previousReset) {
  try {
    const data = await api('status');
    if (data.edition !== 7 || data.demo !== bridge.demo) throw Error('VERSION');
    if (data.enabled === false) throw Object.assign(Error('PAUSED'), { code: 'PAUSED' });
    state = data;
    if (!$('entryNote').dataset.message) {
      const shared = data.left < data.personalLeft;
      $('entryNote').textContent = data.left === 0
        ? (shared ? '本日は全体の会話枠が終了しました。' : errors.DAY_LIMIT) + ' 日本時間0時に更新します。'
        : (bridge.demo ? 'テスト応答　·　利用枠はあと' : shared ? '本日は全体であと' : '本日の会話枠はあと') + state.left + '通';
    }
    if (previousReset && previousReset === data.resetsAt) resetTimer = setTimeout(armReset, 60000);
    else armReset();
  } catch (error) {
    state = null;
    $('entryNote').textContent = errors[error.code] || '接続できません。いったん戻って、もう一度お試しください。';
  }
  controls();
}
async function enter(replace = false) {
  if (!state || state.left === 0 || !$('age').checked || opening || seat) return;
  const op = (opening = performance.now());
  controls();
  try {
    const data = await api('open', { adult: true, ...(!bridge.demo && { consent: 1 }), ...(replace && { replace: true }) });
    $('replace').hidden = true;
    $('talk').hidden = false;
    if (op !== opening || !$('age').checked) {
      api('leave', { id: data.id }).catch(() => {});
      return;
    }
    seat = {
      ...data,
      order: 0,
      since: Date.now(),
      ended: false,
      direct: createDirector(),
      greeting: performance.now(),
    };
    $('entry').hidden = true;
    $('room').hidden = false;
    stage.failed = stage.coreFailed = false;
    hold = false;
    last = null;
    memo = [];
    folded = false;
    draftStarted = false;
    speech.value = '';
    showTurn({
      line: bridge.status().phase === 'waiting' ? 'お呼びがかかったら、お返事は途中で結構ですよ。どうぞ、こちらへ。' : 'ここのAI管理人、鏡 志乃です。どうぞ。今、そこの本をどけますから。',
    });
    armExpiry();
    layout();
    $('leave').focus({ preventScroll: true });
  } catch (e) {
    if (e.code === 'OCCUPIED') {
      $('talk').hidden = true;
      $('replace').hidden = false;
      $('entryNote').textContent = '前の席が残っています。入り直すと前の席の会話は消えます。';
    } else $('entryNote').textContent = errors[e.code] || '入室できませんでした。接続をご確認ください。';
  } finally {
    if (op === opening) opening = 0;
    controls();
  }
}
function armExpiry() {
  armReset();
  clearTimeout(expiry);
  expiry = setTimeout(() => exit(errors.EXPIRED), Math.min(1800000, seat.since + 7200000 - Date.now()));
}
function wipe() {
  version++;
  clearTimeout(resetTimer);
  clearTimeout(expiry);
  pending?.abort.abort();
  pending = null;
  last = null;
  memo = [];
  turn = {};
  showQuota();
  tip('');
  closePanel(false);
  hold = false;
  speech.value = '';
  draftStarted = false;
  composing = false;
  for (const id of ['announce', 'reply', 'said']) $(id).textContent = '';
  stage.set('off');
}
function exit(message = '') {
  const old = seat;
  seat = null;
  opening = 0;
  wipe();
  if (old) api('leave', { id: old.id }).catch(() => {});
  $('room').hidden = true;
  $('entry').hidden = false;
  $('entryNote').dataset.message = message;
  if (message) {
    $('entryNote').textContent = message;
    $('age').checked = false;
    controls();
  }
}
async function erase() {
  if (!seat || seat.ended) return;
  const old = seat;
  wipe();
  hold = true;
  seat.ended = true;
  showTurn({ notice: true, line: '端末から消去しました。サーバーの消去を確認中です。' });
  syncStage();
  try {
    const data = await api('clear', { id: old.id });
    if (old !== seat) {
      api('leave', { id: data.id }).catch(() => {});
      return;
    }
    seat = { ...data, since: old.since, order: 0, ended: false, direct: createDirector() };
    hold = false;
    showTurn({
      notice: true,
      line: '会話を消去しました。' + (seat.noTeasing ? 'からかいを控えるご希望は、この席で引き継ぎます。' : ''),
    });
    armExpiry();
    syncStage();
  } catch {
    if (old === seat) exit('端末から消去しました。サーバーの消去は未確認です。');
  }
}

function paginate(el, text) {
  const parts = units(text),
    pages = [];
  const style = getComputedStyle(el);
  const probe = el.cloneNode(false);
  probe.removeAttribute('id');
  probe.setAttribute('aria-hidden', 'true');
  const height = el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  const lines = Math.max(1, Math.floor((height + 0.5) / parseFloat(style.lineHeight)));
  probe.style.cssText =
    'position:fixed;visibility:hidden;pointer-events:none;inset:0 auto auto 0;height:auto;padding:0';
  for (const key of ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing'])
    probe.style[key] = style[key];
  probe.style.width = el.clientWidth + 'px';
  el.parentElement.appendChild(probe);
  let i = 0;
  while (i < parts.length) {
    let low = i + 1,
      high = parts.length;
    while (low < high) {
      const point = Math.ceil((low + high) / 2);
      probe.textContent = parts.slice(i, point).join('');
      if (probe.scrollHeight <= lines * parseFloat(style.lineHeight) + 1) low = point;
      else high = point - 1;
    }
    if (low < parts.length) {
      const limit = low - Math.floor((low - i) * 0.32);
      for (let j = low; j > limit; j--)
        if (/[。！？、」…\n]/u.test(parts[j - 1])) {
          low = j;
          break;
        }
      while (low > i + 1 && (/[。、？！）」』]/u.test(parts[low]) || /[「（『]/u.test(parts[low - 1]))) low--;
    }
    pages.push({ start: i, text: parts.slice(i, low).join('') });
    i = low;
  }
  probe.remove();
  return pages.length ? pages : [{ start: 0, text: '' }];
}
function playAside(reply) {
  const aside = reply.aside;
  if (turn !== reply || !aside?.ready || aside.played || !canPreview() || !stage.rig ||
      $('quotaNote').classList.contains('later') || speech.value || stage.finish) return;
  aside.played = true;
  if (aside.motion === 'W01') seat.lastRead = performance.now();
  stage.play(aside.motion, '日誌 · ');
}
function paginateTurn() {
  if (!seat || !$('reply').clientWidth || !$('reply').clientHeight) return;
  const pages = paginate($('reply'), turn.line || '');
  const i = pages.findLastIndex((p) => p.start <= (turn.start || 0));
  // Reserve the same space across pages so the last page never moves underneath the reader.
  const reveal = i === pages.length - 1;
  $('quotaNote').classList.toggle('later', !reveal);
  if (reveal && turn.aside && !turn.aside.read && !panel && !document.hidden) {
    turn.aside.read = true;
    const current = turn;
    // Both gates must be open: the last page has settled and the response gesture has ended.
    setTimeout(() => {
      if (turn !== current || !current.aside) return;
      current.aside.ready = true;
      playAside(current);
    }, 1300);
  }
  const jump = (n) => {
    if (pages[n]) {
      turn.start = pages[n].start;
      paginateTurn();
    }
  };
  if ($('reply').textContent !== pages[i].text) $('reply').textContent = pages[i].text;
  $('paging').hidden = pages.length < 2;
  $('page').textContent = i + 1 + '/' + pages.length;
  $('prev').disabled = !i;
  $('next').disabled = i === pages.length - 1;
  $('prev').onclick = () => jump(i - 1);
  $('next').onclick = () => jump(i + 1);
  $('reply').onclick = () => {
    if (!window.getSelection().toString()) jump(i + 1);
  };
}
function showTurn(value) {
  turn = value;
  showQuota();
  $('own').hidden = !value.user;
  $('said').textContent = value.user || '';
  $('who').textContent = value.notice ? 'ご案内' : value.status ? '送信中' : '鏡 志乃';
  $('turn').classList.toggle('notice', !!(value.notice || value.status));
  if (!panel && !document.hidden)
    $('announce').textContent = [value.line, $('quotaCount').textContent, value.aside?.line].filter(Boolean).join('　');
  controls();
  paginateTurn();
}
function syncStage() {
  const hidden = !seat || display === 'off' || folded || autoFold;
  const still = display === 'still' || document.hidden || panel || reduced.matches || stage.failed;
  if (hold && !hidden && !still && stage.rig) {
    if (!stage.pinned) stage.play('E01', '静止 · ', 'pose');
  } else {
    stage.set(hidden ? 'off' : still || hold ? 'still' : 'motion', seat?.live);
  }
  controls();
}
function layout() {
  cancelAnimationFrame(layoutFrame);
  const vv = window.visualViewport;
  const screen = $('screen');
  const w = Math.round(vv?.width ?? innerWidth),
    h = Math.round(vv?.height ?? innerHeight);
  const width = Math.min(w, 1440);
  const height = Math.min(h, 920);
  Object.assign(screen.style, {
    width: width + 'px',
    height: height + 'px',
    margin: '0',
    right: 'auto',
    bottom: 'auto',
    left: (vv?.offsetLeft || 0) + (w - width) / 2 + 'px',
    top: (vv?.offsetTop || 0) + (h - height) / 2 + 'px',
  });
  if (!seat) return;
  const desktop = width >= 900;
  autoFold = height < (desktop ? 360 : 440);
  $('room').classList.toggle('fold', folded || display === 'off' || autoFold);
  const actor = $('actor');
  const sh = $('scene').clientHeight,
    sw = $('scene').clientWidth;
  const ah = desktop ? Math.max(sh, (sw * 9) / 16) : Math.max(portraitHeight(width), (sw * 9) / 16);
  const y = desktop ? 0 : Math.min(0, 104 - Math.round(ah * 0.3));
  // Keep the crop fixed and use extra height for dialogue below the desk.
  $('room').style.setProperty('--portrait', Math.round(ah + y) + 'px');
  Object.assign(actor.style, { width: (ah * 16) / 9 + 'px', height: ah + 'px', top: y + 'px' });
  syncStage();
  paginateTurn();
  historyLayout?.();
}
function portraitHeight(width) {
  // Hold the upper crop across IME changes. The lower desk may be cropped.
  return Math.max(446, Math.min(700, Math.round(width * 1.13)));
}
function resize() {
  cancelAnimationFrame(layoutFrame);
  layoutFrame = requestAnimationFrame(layout);
}

function canPreview() {
  return !!seat && !pending && !panel && !seat.ended && !hold && stage.ready && !document.hidden;
}
function stageUpdate(ready, id, live) {
  if (ready && seat?.greeting != null) {
    const fresh = performance.now() - seat.greeting < 1500;
    seat.greeting = null;
    if (fresh && live && !seat.order && !speech.value && canPreview()) stage.play('N01', '入室 · ');
  }
}
function onTurn(p, data) {
  if (pending !== p || !seat || seat.id !== p.id || data.request !== p.request || data.order !== p.order) return;
  pending = null;
  p.abort.abort();
  Object.assign(seat, { order: data.order, noTeasing: data.noTeasing, left: data.left, ended: data.ended,
    personalLeft: data.personalLeft, resetsAt: data.resetsAt });
  armExpiry();
  let line = data.line;
  if (data.notice === 'wait_help') line = waitingHelp();
  // 確定した返事だけを扱う。新しい下書きには触れない。
  const restrained = /聞かないで|黙っ|やめて|からかわないで|茶化さないで|いじらないで|触れないで|蒸し返さないで|その話はおしまい/u.test(p.text);
  const plan = seat.direct(data.notice || data.ended ? null : data.cue, performance.now(), {
    live: !!stage.rig,
    noTeasing: seat.noTeasing,
    restrained,
    nod: /^(?:ええ、|そうですね|なるほど|たしかに|確かに)/u.test(line),
  });
  const id = plan?.id ?? null;
  const attention = data.notice === 'safety' || data.ended;
  if (attention) {
    closePanel(false);
    layout();
  }
  if (data.ended) {
    memo = [];
    speech.value = '';
    layout();
  }
  hold = !id;
  last = { cue: plan?.cue ?? data.cue, id, plan };
  stage.stop();
  const aside = quotaAside(data, restrained, bridge.status().phase === 'waiting');
  if (!data.notice) memo.push({ user: p.text, line: aside ? line + '\n\n' + aside.line : line });
  showTurn({ user: data.notice ? null : p.text, line, notice: data.notice, aside });
  if (panel === 'history') $('fresh').hidden = false;
  syncStage();
  if (id && p.version === version && !panel && !document.hidden && stage.ready) {
    const current = turn;
    stage.play(id, '会話 · ', '1', plan, aside ? () => playAside(current) : null);
  }
  if (attention) $('help').focus({ preventScroll: true });
}
function failure(p, code, quota) {
  if (p !== pending) return;
  pending = null;
  p.abort.abort();
  if (code === 'EXPIRED' || code === 'TURN') {
    exit(errors.EXPIRED);
    return;
  }
  if (code === 'DAY_LIMIT') {
    seat.left = 0;
    seat.personalLeft = quota?.personalLeft;
    seat.resetsAt = quota?.resetsAt ?? seat.resetsAt;
  }
  armReset();
  hold = true;
  const line = code === 'DAY_LIMIT' && seat.personalLeft > 0 ? '本日は全体の会話枠が終了しました。' : explain(code);
  showTurn({ notice: true, failed: true, user: p.text, line });
  syncStage();
}
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function poll(p, manual = false) {
  if (p !== pending || p.checking) return;
  p.checking = true;
  p.unknown = false;
  stage.stop();
  hold = true;
  syncStage();
  showTurn({ user: p.text, notice: true, line: '送信状況を確認しています。' });
  for (let i = 0; i < (manual ? 1 : 2); i++) {
    if (i) await pause(3000);
    if (pending !== p) return;
    try {
      const r = await api('result', { id: p.id, request: p.request }, AbortSignal.timeout(2400));
      if (pending !== p) return;
      if (r.state === 'done') return onTurn(p, r);
      if (r.state === 'failed') return failure(p, r.error);
      if (r.state === 'missing' && i === 1) return failure(p, 'MISSING');
    } catch (e) {
      if (e.code === 'EXPIRED') return failure(p, e.code);
    }
  }
  if (pending !== p) return;
  p.unknown = true;
  p.checking = false;
  showTurn({ user: p.text, notice: true, line: '送信状況が不明です。再送せず、状況を確認してください。' });
}
function timer(p, ms, fn) {
  const key = setTimeout(() => {
    if (pending === p && !p.checking && !p.unknown) fn();
  }, ms);
  p.abort.signal.addEventListener('abort', () => clearTimeout(key), { once: true });
}
async function send() {
  const text = speech.value.trim();
  if (!seat || seat.ended || seat.left === 0 || composing || pending || !text || panel || bridge.status().phase === 'checking') return;
  if (units(text).length > 300) {
    tip('300文字以内にしてください。');
    return;
  }
  const p = (pending = {
    id: seat.id,
    order: seat.order + 1,
    request: crypto.randomUUID(),
    text,
    abort: new AbortController(),
    version: ++version,
  });
  speech.value = '';
  draftStarted = false;
  tip('');
  stage.stop();
  hold = last?.cue === 'care' || last?.cue === 'still' || hold;
  syncStage();
  showTurn({ user: text, status: true, line: '送信しています' });
  timer(p, 500, () => showTurn({ user: text, status: true, line: '志乃の返事を待っています' }));
  timer(p, 3000, () => {
    if (
      version === p.version &&
      !hold &&
      !panel &&
      !document.hidden &&
      stage.ready &&
      performance.now() - (seat.lastRead ?? -Infinity) > 18000
    ) {
      if (stage.play('W01', '待機 · ')) seat.lastRead = performance.now();
    }
  });
  timer(p, 12000, () => showTurn({ user: text, status: true, line: '返事に少し時間がかかっています' }));
  timer(p, 26000, () => poll(p));
  try {
    const data = await api('turn', { id: p.id, order: p.order, request: p.request, text }, p.abort.signal);
    if (data.state === 'done') onTurn(p, data);
    else if (p === pending) poll(p);
  } catch (e) {
    if (pending !== p) return;
    if (e.code && !e.code.startsWith('functions/')) failure(p, e.code, e.quota);
    else poll(p);
  }
}
function closePanel(resume = true) {
  if (!panel) return;
  panel = '';
  historyLayout = null;
  $('fresh').hidden = true;
  $('content').replaceChildren();
  $('panel').hidden = true;
  $('conversation').inert = $('entry').inert = false;
  if (resume && seat) {
    syncStage();
    layout();
  }
}
function dialog(name, title) {
  closePanel(false);
  version++;
  panel = name;
  $('panel').classList.toggle('inRoom', !!seat);
  $('heading').textContent = title;
  $('panel').hidden = false;
  $('conversation').inert = $('entry').inert = true;
  $('closePanel').focus({ preventScroll: true });
  syncStage();
}
function add(tag, text, clicked, parent = $('content')) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (clicked) {
    el.className = 'action';
    el.onclick = clicked;
  }
  parent.append(el);
  return el;
}
const action = (text, fn) => add('button', text, fn);
const para = (text) => add('p', text);
function detail() {
  dialog('details', 'この席について');
  para('18歳以上の方のための、架空の公式AI管理人との会話です。人間の担当者にはつながりません。');
  if (bridge.demo) para('この非公開テストは、話題に合わせて用意した返事を表示します。外部AIには送信しません。氏名や連絡先は入力しないでください。');
  else para('入力と返答の安全確認、応答の生成にOpenAIを使用します。送信した文と直近4往復までを処理し、対戦中の画像や相手の情報は送りません。応答の保存指定はオフです。提供元の不正利用監視では原則最長30日間保持されることがあります。Live2Dの表示時は公式配信元から描画用ファイルを読み込みます。');
  para('下書きと表示用履歴はこの画面限りです。会話を続けるための直近の文脈と送信結果はサーバーで一時保管し、退室、無通信30分、入室から2時間、または入り直しで席が失効します。期限切れのデータは定期的に削除します。会話を消しても利用回数の制限は続きます。');
  para('1人あたり1分6通・1日40通、全体で1日800通まで。日本時間の午前0時に通数が更新されます。利用枠の状況により早めに終了する場合があります。話題を選ぶだけでは送信されません。');
  guidance();
  action('閉じる', () => closePanel());
}
function guidance() {
  add('h3', '相談先');
  para('今すぐ身に危険があるときは、安全な場所へ移り、近くの人や地域の緊急窓口に助けを求めてください。');
  para(
    'つらい気持ちは身近な人や地域の保健所・精神保健福祉センターへ。生活費や買い物の悩みは自治体の生活相談窓口や消費生活センターに相談できます。',
  );
}
function settings() {
  dialog('settings', 'この席の設定');
  add('h3', '志乃の表示');
  const row = add('div', '');
  row.className = 'row';
  for (const [k, name] of Object.entries({ motion: '動かす', still: '静止画', off: '非表示' })) {
    const button = add(
      'button',
      name,
      () => {
        display = k;
        folded = false;
        stage.failed = stage.coreFailed = false;
        closePanel();
      },
      row,
    );
    button.setAttribute('aria-pressed', k === display);
    button.disabled = k === 'motion' && reduced.matches;
  }
  if (reduced.matches) para('端末の「動きを減らす」に合わせて静止しています。');
  para((seat.left < seat.personalLeft ? '本日は全体であと' : bridge.demo ? 'テスト応答　／　あと' : '本日の会話枠はあと') + seat.left + '通');
  if (seat.noTeasing) para('からかいを控えています。希望を明示的に取り消すか、退室するまで引き継ぎます。');
  action('データの扱い・利用枠', detail);
  if (!seat.ended)
    action('会話を消去', () => {
      dialog('erase', '会話を消去しますか');
      para('この席の会話と下書きを消去します。口調のご希望は残ります。');
      action('消去する', erase);
      action('取り消す', () => closePanel());
    });
  action('会話に戻る', () => closePanel());
}
function history(full = false) {
  const turns = full ? [{ user: turn.user }] : memo.slice();
  if (!turns.length) return;
  dialog('history', full ? 'あなたの言葉' : '今夜の会話');
  let i = turns.length - 1,
    start = 0;
  const row = add('div', '');
  row.className = 'row';
  const prev = add('button', '前の会話', () => change(-1), row);
  const count = add('span', '', null, row);
  const next = add('button', '次の会話', () => change(1), row);
  row.hidden = full;
  const el = add('div', '');
  el.id = 'historyPage';
  el.className = 'prose';
  const pager = add('div', '');
  pager.className = 'pager';
  const back = add('button', '戻る', () => {}, pager);
  const page = add('span', '', null, pager);
  const more = add('button', '続き', () => {}, pager);
  function change(n) {
    i += n;
    start = 0;
    draw();
  }
  function draw() {
    const pair = turns[i];
    const text = full ? pair.user : 'あなた　' + pair.user + '\n\n鏡 志乃　' + pair.line;
    const pages = paginate(el, text);
    const j = pages.findLastIndex((p) => p.start <= start);
    count.textContent = i + 1 + ' / ' + turns.length;
    prev.disabled = i === 0;
    next.disabled = i === turns.length - 1;
    el.textContent = pages[j].text;
    pager.hidden = pages.length < 2;
    page.textContent = j + 1 + ' / ' + pages.length;
    back.disabled = j === 0;
    more.disabled = j === pages.length - 1;
    back.onclick = () => {
      start = pages[j - 1].start;
      draw();
    };
    more.onclick = () => {
      start = pages[j + 1].start;
      draw();
    };
    el.onclick = () => {
      if (!more.disabled && !window.getSelection().toString()) more.click();
    };
  }
  historyLayout = draw;
  draw();
  const backToRoom = action('会話に戻る', () => closePanel());
  backToRoom.classList.add('historyReturn');
}

$('age').onchange = () => {
  if ($('entryNote').dataset.message) {
    $('entryNote').dataset.message = '';
    status();
  }
  controls();
};
$('talk').onclick = () => enter();
$('replace').onclick = () => enter(true);
$('home').onclick = $('leave').onclick = bridge.close;
$('privacy').onclick = detail;
$('help').onclick = () => {
  dialog('help', 'ご案内');
  guidance();
  action('会話に戻る', () => closePanel());
};
$('settings').onclick = settings;
$('log').onclick = () => history();
$('full').onclick = () => history(true);
$('fresh').onclick = $('closePanel').onclick = () => closePanel();
$('panel').onclick = (e) => {
  if (e.target === $('panel')) closePanel();
};
$('fold').onclick = () => {
  folded = true;
  version++;
  layout();
};
$('unfold').onclick = () => {
  folded = false;
  version++;
  layout();
};
$('examples').onclick = () => {
  if (!seat || pending || seat.ended || seat.left === 0 || speech.value) return;
  dialog('topics', '話題を選ぶ');
  para('入力欄に入ります。書き換えてから送っても構いません。');
  const topic = drafts[seat.order] ?? 'あれ、急にお行儀よくなった？';
  const choices = bridge.demo ? [topic, '今日はへとへと', '一戦だけのつもりがもう三戦', 'ゆっくり考えて', 'おやすみ'] : [
    bridge.status().phase === 'waiting' ? '相手が来るまで、少し付き合ってくれる？' : '今夜は何を飲んでるの？',
    '一戦だけのつもりが、もう三戦。',
    '今日、ちょっといいことがあってね。',
    '今日はへとへと。少し聞いてくれる？',
    '志乃さんが最後に笑ったのは、どんなとき？',
  ];
  for (const text of choices) {
    action(text, () => {
      closePanel();
      speech.value = text;
      speech.focus({ preventScroll: true });
      controls();
    });
  }
};
$('keyboard').onclick = () => speech.blur();
$('recover').onclick = () => {
  if (!speech.value) speech.value = turn.user || '';
  controls();
  speech.focus({ preventScroll: true });
};
$('check').onclick = () => {
  if (pending) poll(pending, true);
};
$('send').onpointerdown = (e) => {
  if (document.activeElement === speech) e.preventDefault();
};
$('send').onclick = send;
speech.oncompositionstart = () => {
  composing = true;
};
speech.oncompositionend = () => {
  composing = false;
  controls();
};
speech.onkeydown = (e) => {
  if (
    e.key === 'Enter' &&
    !e.shiftKey &&
    !e.isComposing &&
    e.keyCode !== 229 &&
    !composing &&
    matchMedia('(pointer:fine)').matches
  ) {
    e.preventDefault();
    send();
  }
};
speech.oninput = () => {
  controls();
  if (units(speech.value.trim()).length > 300) tip('300文字以内にしてください。');
  if (!speech.value) {
    draftStarted = false;
    return;
  }
  if (
    !draftStarted &&
    canPreview() &&
    stage.rig &&
    !['care', 'decline', 'farewell'].includes(last?.cue) &&
    !stage.finish &&
    !stage.pinned &&
    performance.now() - (seat.lastListen ?? -Infinity) > 10500
  ) {
    seat.lastListen = performance.now();
    stage.play('N02', '入力 · ');
  }
  draftStarted = true;
};
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !e.isComposing && !composing) {
    e.preventDefault();
    if (panel) closePanel();
    else bridge.close();
  }
});
document.addEventListener('visibilitychange', () => {
  $('screenLock').hidden = !document.hidden;
  version++;
  syncStage();
});
reduced.addEventListener('change', () => {
  version++;
  syncStage();
});
addEventListener('offline', () => {
  if (pending) poll(pending);
});
addEventListener('resize', resize);
window.visualViewport?.addEventListener('resize', resize);
window.visualViewport?.addEventListener('scroll', resize);
// The matching screen owns all queue state. No deck, player or chat data
// crosses this bridge. Abort on a confirmed match is handled by the parent.
let queueTask = '';
let lastView = '';
function updateWait() {
  const status = bridge.status();
  const key = [status.phase, status.canExpand, status.expanded, queueTask].join('/');
  if (key === lastView) return;
  lastView = key;
  const checking = status.phase === 'checking';
  const searching = checking || status.phase === 'waiting';
  const stopped = status.phase === 'stopped';
  const changing = checking || !!queueTask;
  const back = searching ? '待機へ戻る' : stopped ? '準備へ戻る' : '退室';
  $('home').querySelector('span').textContent = searching || stopped ? back : 'ホームに戻る';
  $('leave').querySelector('span').textContent = back;
  $('mode').textContent = queueTask === 'cancel' ? '解除を確認中' : queueTask === 'expand' ? '変更を確認中'
    : checking ? '確認中' : searching ? (status.expanded ? '検索中・拡大' : '検索中')
    : stopped ? '対戦待ちなし' : bridge.demo ? '非公開　·　テスト応答' : '雑談中';
  $('waitingNote').hidden = !searching;
  $('waitingNote').textContent = checking ? '対戦状況を確認しています。'
    : '対戦相手を探しています。見つかると対戦画面に移ります。';
  $('terms').hidden = $('cancelWait').hidden = !searching;
  $('terms').disabled = $('cancelWait').disabled = changing;
  $('prepare').hidden = !bridge.prepare;
  if ($('confirmExpandWait')) $('confirmExpandWait').disabled = changing || !status.canExpand;
  if ($('confirmCancelWait')) $('confirmCancelWait').disabled = changing;
  if (panel === 'terms' && !changing && searching) showTerms();
  if (turn.notice === 'wait_help') showTurn({ ...turn, line: waitingHelp() });
  controls();
}
function waitingHelp() {
  const { phase } = bridge.status();
  if (phase === 'checking' || queueTask) return '画面上部で対戦の状況をご確認ください。';
  if (phase === 'waiting') return '上の「待機をやめる」から「待機だけやめる」を選べます。会話と下書きは残ります。';
  return '今は対戦相手を探していません。';
}
async function changeQueue(name) {
  if (queueTask || bridge.status().phase !== 'waiting') return;
  queueTask = name;
  closePanel();
  updateWait();
  try {
    const ok = await bridge[name]();
    if (ok) tip(name === 'expand' ? '対戦相手の条件を広げました。' : '待機をやめました。このままお話しできます。');
    else tip('待機画面で状況をご確認ください。');
  } catch {
    tip('待機画面で状況をご確認ください。');
  } finally {
    queueTask = '';
    updateWait();
  }
}
function showTerms() {
  const status = bridge.status();
  dialog('terms', '対戦の条件');
  para('通常型1対1　／　' + status.preference);
  if (status.expanded) para('対戦相手の条件を広げて探しています。');
  else if (status.canExpand) {
    para('見つからないときは、対戦相手の条件を広げられます。');
    action('条件を広げる', () => changeQueue('expand')).id = 'confirmExpandWait';
  }
  action('会話に戻る', () => closePanel());
}
$('terms').onclick = showTerms;
$('cancelWait').onclick = () => {
  dialog('cancel', '対戦待ちをやめますか');
  para('待機だけをやめます。志乃との会話と下書きは残ります。先に対戦が成立した場合は対戦画面に移ります。');
  action('待機だけやめる', () => changeQueue('cancel')).id = 'confirmCancelWait';
  action('待機を続ける', () => closePanel());
};
$('prepare').onclick = () => {
  dialog('prepare', '通常対戦の準備へ');
  para('退室すると会話と下書きは消えます。対戦相手の検索は準備画面から始められます。');
  action('退室して準備へ', () => bridge.prepare());
  action('会話に戻る', () => closePanel());
};
if (bridge.demo) {
  $('disclosure').textContent = '非公開テストです。用意した応答を使います。外部AIには送信しません。個人情報は書かないでください。';
}
updateWait();
if (bridge.status().phase !== 'idle') setInterval(updateWait, 300);
document.body.hidden = false;
document.fonts.ready.then(resize);
layout();
status();
