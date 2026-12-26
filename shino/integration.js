// The parent owns the game's Firebase session. Only UI actions go through the bridge.
const base = new URL('./', import.meta.url);
const styles = document.createElement('link');
styles.rel = 'stylesheet';
styles.href = new URL('integration.css', base);
document.head.append(styles);
let active = false;
const demo = location.hostname === '127.0.0.1';

async function getSession() {
  const [{ auth, functions, useFirebaseEmulators }, { ensureHariaiUser }, { httpsCallable }] = await Promise.all([
    import('/firebase-session-services.mjs?v=quest-facilities-v1'),
    import('/auth-session.js?v=auth-session-v1-lazy-loading-v1-mobile-loading-v1'),
    import('/firebase-functions-session.mjs?v=auth-gate-v1'),
  ]);
  if (demo !== useFirebaseEmulators || auth.app.options.projectId !== (demo ? 'demo-gazostadium' : 'gazostadium'))
    throw Error('WRONG_PROJECT');
  const { uid } = await ensureHariaiUser();
  const control = httpsCallable(functions, 'shinoRoom', { timeout: 15000 });
  const turn = httpsCallable(functions, 'shinoRoomTurn', { timeout: 35000 });
  return {
    watch(close) {
      return auth.onAuthStateChanged(user => { if (user?.uid !== uid) close(); });
    },
    async send(data) {
      if (auth.currentUser?.uid !== uid) throw Error('ACCOUNT_CHANGED');
      const result = await (data.action === 'turn' ? turn : control)(data);
      if (auth.currentUser?.uid !== uid) throw Error('ACCOUNT_CHANGED');
      return result.data;
    },
  };
}

export function attachRoom(landing, isLanding, prepare) {
  if (landing.querySelector('#shinoRoomButton')) return;
  const entry = document.createElement('button');
  entry.type = 'button';
  entry.id = 'shinoRoomButton';
  entry.setAttribute('aria-haspopup', 'dialog');
  entry.innerHTML = '<span class="shino-insignia">STADIUM LOUNGE <i>18+</i></span>' +
    '<strong>志乃の管理人室</strong><span class="shino-note">AI管理人とひと休み' + (demo ? '　·　非公開テスト' : '') + '</span>' +
    '<span class="shino-arrow" aria-hidden="true">›</span>';
  landing.querySelector('.vl-hero').after(entry);
  entry.addEventListener('click', () => {
    if (active || !isLanding() || document.querySelector('#loadingOverlay')) return;
    showRoom(entry, isLanding, { prepare });
  });
}

export function openWaiting(queue) {
  return showRoom(document.getElementById('shinoWaitButton'),
    () => !queue.signal.aborted && queue.getStatus().phase !== 'closed', { queue });
}

async function showRoom(entry, isCurrent, { prepare, queue }) {
  if (active || !isCurrent()) return;
  active = true;
  const dialog = document.createElement('dialog');
  dialog.id = 'shinoRoomDialog';
  dialog.setAttribute('aria-label', '志乃の管理人室');
  const frame = document.createElement('iframe');
  frame.title = '志乃の管理人室';
  const events = new AbortController();
  const signal = events.signal;
  let session, unwatch, seat;
  const marker = crypto.randomUUID();

  function close() {
    if (signal.aborted) return;
    events.abort();
    unwatch?.();
    observer.disconnect();
    // A turn that finishes after exit must never update a new seat.
    if (seat) session.send({ action: 'leave', id: seat }).catch(() => {});
    dialog.close();
    dialog.remove();
    active = false;
    if (entry?.isConnected && isCurrent()) entry.focus({ preventScroll: true });
    if (history.state?.shino === marker) history.back();
  }

  const observer = new MutationObserver(() => { if (!isCurrent()) close(); });
  if (!queue) observer.observe(document.getElementById('app'), { childList: true });
  queue?.signal.addEventListener('abort', close, { once: true, signal });
  frame.shinoRoom = {
    close, demo,
    status: () => queue?.getStatus() ?? { phase: 'idle' },
    cancel: queue?.cancel,
    expand: queue?.expand,
    prepare: prepare && (() => {
      if (!isCurrent() || signal.aborted) return;
      close();
      prepare();
    }),
    async request(action, body) {
      if (signal.aborted || !isCurrent()) throw Error('CLOSED');
      if (['turn', 'open'].includes(action) && queue?.getStatus().phase === 'checking') {
        return { error: 'MATCH_CHECK' };
      }
      if (!session) {
        if (action !== 'status') throw Error('NOT_READY');
        const next = await getSession();
        if (signal.aborted) throw Error('CLOSED');
        session = next;
        unwatch = session.watch(close);
      }
      const data = await session.send({ ...body, action });
      if ((action === 'open' || action === 'clear') && data.id) {
        if (signal.aborted) session.send({ action: 'leave', id: data.id }).catch(() => {});
        else seat = data.id;
      }
      if (action === 'leave' && seat === body.id) seat = null;
      if (signal.aborted) throw Error('CLOSED');
      return data;
    },
  };
  // Track the visual viewport of the host, including the software keyboard.
  function fit() {
    const v = window.visualViewport;
    Object.assign(dialog.style, {
      width: (v?.width ?? innerWidth) + 'px', height: (v?.height ?? innerHeight) + 'px',
      top: (v?.offsetTop ?? 0) + 'px', left: (v?.offsetLeft ?? 0) + 'px',
    });
  }
  visualViewport?.addEventListener('resize', fit, { signal });
  visualViewport?.addEventListener('scroll', fit, { signal });
  window.addEventListener('resize', fit, { signal });
  window.addEventListener('popstate', close, { signal });
  window.addEventListener('pagehide', close, { signal });
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); }, { signal });
  // Same-origin srcdoc keeps the site's DENY framing policy intact. Only load
  // a static template from this release, never conversation text or a user URL.
  try {
    const res = await fetch(new URL('./', base), { signal, redirect: 'error' });
    if (!res.ok || !res.headers.get('content-type')?.startsWith('text/html')) throw Error('TEMPLATE');
    const html = await res.text();
    if (signal.aborted || !isCurrent()) return close();
    if (!html.includes('id="shinoTemplate"')) throw Error('TEMPLATE');
    history.pushState({ ...history.state, shino: marker }, '');
    frame.srcdoc = html;
    dialog.append(frame);
    document.body.append(dialog);
    dialog.showModal();
    fit();
    frame.focus();
  } catch {
    if (signal.aborted) return;
    close();
    if (entry?.isConnected) {
      const msg = document.createElement('span');
      msg.role = 'status';
      msg.textContent = '管理人室を開けませんでした。もう一度お試しください。';
      entry.after(msg);
      setTimeout(() => msg.remove(), 5000);
    }
  }
}
