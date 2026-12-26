// All performances are local. No API response can specify a path or script.
export const faces = {
  E01: '中立',
  E02: '歓迎',
  E03: '傾聴',
  E04: '軽口',
  E05: '照れ',
  E06: '驚き',
  E07: '疑問',
  E08: '得意',
  E09: '線引き',
  E10: '気遣い',
  E11: '遅い笑み',
  E12: '笑いをこらえる',
};
export const gestures = {
  caught: '驚きから照れへ',
  W01: '日誌に目を落とす',
  N01: '顔を上げて会釈',
  N02: '首を傾ける',
  N03: '小さく頷く',
  N04: '横目で軽口',
  N06: 'お礼の会釈',
  N07: '眼鏡の話に乗る',
  N08: '小さく首を振る',
  N10: 'お見送り',
};
export const cues = {
  plain: ['E01', '中立'],
  relaxed: ['E03', 'くつろぎ'],
  work_break: ['E01', '仕事の合間'],
  tease: ['E04', '軽口', 'N04'],
  caught: ['caught', '図星'],
  thanks: ['E11', 'お礼', 'N06'],
  glasses: ['E02', '眼鏡の話', 'N07'],
  wry: ['E07', '聞き返し'],
  decline: ['E09', '線引き', 'N08'],
  light_decline: ['E04', '軽いお断り'],
  care: ['E10', '気遣い'],
  farewell: ['E02', '見送り', 'N10'],
};
export function choose(cue, previous, live) {
  if (!Object.hasOwn(cues, cue)) return null;
  const [face, , motion] = cues[cue];
  if (cue === previous) {
    if (cue === 'caught') return 'E05';
    if (cue === 'tease') return 'E01';
    return face;
  }
  return live && motion ? motion : face;
}
// 返事を確定した時だけ進める。台詞や下書きは保持せず、席ごとに直近の合図と時刻だけを使う。
export function createDirector() {
  let last = null,
    before = null,
    lastNod = -Infinity,
    lastGlance = -Infinity;
  const playful = ['tease', 'light_decline', 'wry'];
  const quiet = ['care', 'decline', 'farewell'];
  return function direct(cue, now, { live = true, noTeasing = false, restrained = false, nod = false } = {}) {
    if (!Object.hasOwn(cues, cue)) {
      last = before = null;
      lastNod = lastGlance = -Infinity;
      return null;
    }
    const calm = restrained || (noTeasing && playful.includes(cue));
    if (calm && !quiet.includes(cue)) cue = 'plain';
    // A repeated refusal stays quiet even after a pause. A fresh topic leaves the
    // previous mood behind. Short exchanges share a direction of attention.
    const prev =
      last && (now - last.at < 45000 || (cue === 'decline' && last.cue === 'decline')) ? last.cue : null;
    const repeat = prev === cue;
    const afterQuiet = quiet.includes(prev);
    const settling = afterQuiet || (prev === 'plain' && before === 'care');
    const answeredBack = prev === 'tease' || prev === 'wry';
    // 席に着いたばかりの一言には、目を合わせて微笑む程度の照れを返す。
    // 前の返事から45秒経っただけで初対面には戻さない。
    const firstBlush = cue === 'caught' && last === null;
    const disarmed = cue === 'caught' && answeredBack && !noTeasing;
    const grateful = cue === 'thanks' && (prev === 'caught' || prev === 'relaxed');
    const composed = calm || noTeasing || settling;
    let id = choose(cue, prev, live);
    if (live && !composed && cue === 'plain' && nod && prev && !answeredBack && now - lastNod > 26000) {
      id = 'N03';
      lastNod = now;
    }
    if (cue === 'decline' && (prev === 'light_decline' || afterQuiet)) id = 'E09';
    if (cue === 'thanks' && (composed || now - lastNod < 5800)) id = 'E11';
    if (cue === 'caught' && (composed || firstBlush)) id = 'E05';
    // 照れが続いたら、何度も同じ側へ顔を伏せず、一度だけ目を合わせて微笑む。
    const regain = cue === 'caught' && repeat && before === 'caught' && last.id === 'E05' && !composed;
    if (regain) id = 'E11';
    if (id === 'N06') lastNod = now;
    // Keep a quick second exchange small. Don't look away twice in succession.
    const quick = prev !== null && now - last.at < 5000;
    const pause = regain ? 0.39 : cue === 'thanks' ? (grateful ? 0.44 : 0.35) : disarmed ? 0.12 : 0;
    const intensity = calm ? 0 : cue === 'care' ? 1 : repeat ? 0.72 : settling ? 0.76 : noTeasing ? 0.85 : 1;
    const movement =
      calm || cue === 'care' || cue === 'light_decline' || (cue === 'decline' && id === 'E09')
        ? 0
        : repeat
          ? 0.46
          : composed
            ? 0.62
            : quick
              ? 0.83
              : 1;
    const directGaze = cue === 'decline' || cue === 'care' || cue === 'light_decline' || calm;
    const glance = directGaze ? 0 : movement * (now - lastGlance < 4400 && !disarmed ? 0.45 : 1);
    if (!firstBlush && glance > 0.62 && ['caught', 'thanks', 'tease'].includes(cue)) lastGlance = now;
    const direction = prev === 'caught' || prev === 'thanks' || repeat ? -1 : 1;
    const linger = disarmed ? 0.28 : grateful ? 0.21 : cue === 'relaxed' && !repeat ? 0.18 : 0;
    const result = {
      id,
      cue,
      pause,
      firstBlush,
      intensity: regain ? 0.38 : firstBlush ? 0.64 : intensity,
      movement: regain ? 0 : firstBlush ? 0.28 : movement,
      glance: regain ? 0 : firstBlush ? 0.34 : glance,
      direction,
      linger,
      disarmed,
      tempo:
        firstBlush || regain ? 0.94 : cue === 'care' ? 1 : disarmed ? 0.94 : repeat ? 1.09 : grateful ? 0.95 : 1,
    };
    before = calm || !prev ? null : prev;
    last = { cue, id, at: now };
    return result;
  };
}

export function label(id) {
  return id === 'caught'
    ? 'E06 → E05'
    : id === 'idle'
      ? '呼吸とまばたき'
      : id + ' ' + (faces[id] || gestures[id] || '');
}

function movie(id) {
  const el = document.createElement('video');
  el.muted = el.defaultMuted = el.playsInline = el.disablePictureInPicture = true;
  el.preload = 'auto';
  el.src = new URL('assets/clips/' + id + '.mp4', import.meta.url).href;
  el.loop = id === 'idle';
  return el;
}
function removeMovie(el) {
  if (!el) return;
  el.onerror = el.onended = null;
  el.pause();
  el.removeAttribute('src');
  el.load();
  el.remove();
}
// Reference frames of the individual silent clips. Only used on explicit manual preview.
const peak = {
  E01: 0,
  E02: 30,
  E03: 32,
  E04: 18,
  E05: 3,
  E06: 13,
  E07: 27,
  E08: 31,
  E09: 17,
  E10: 34,
  E11: 56,
  E12: 14,
  caught: 29,
  W01: 18,
};
let corePromise;
function core() {
  return (corePromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    // Hosted Cubism Web Core 6.0.1. Use the same pinned build on the local emulator.
    script.crossOrigin = 'anonymous';
    script.referrerPolicy = 'no-referrer';
    script.integrity = 'sha256-Ql6I2/UCrjqRwA6oVDyVPv/oJUlJDO40r3absDiffWs=';
    script.src = window.frameElement.shinoRoom.demo
      ? '/shino/live2dcubismcore.min.js'
      : 'https://cubism.live2d.com/sdk-web/core/06/live2dcubismcore.min.js';
    script.onload = resolve;
    script.onerror = () => {
      corePromise = null;
      reject(Error('CORE'));
    };
    document.head.appendChild(script);
  }));
}

export class Stage {
  constructor(host, source, playing, changed) {
    this.host = host;
    this.source = source;
    this.playing = playing;
    this.changed = changed;
  }
  report(id, from = '') {
    this.source.textContent = this.ready
      ? this.rig
        ? 'Live2D · v08 実時間'
        : 'Live2D · v08 書き出し'
      : '志乃 · v08';
    this.playing.textContent = this.ready ? from + label(id) : from;
    this.changed(this.ready, id, !!this.rig);
  }
  stop() {
    clearTimeout(this.finish);
    this.finish = null;
    this.pinned = false;
    removeMovie(this.overlay);
    this.overlay = null;
    this.rig?.play('idle');
    if (this.ready) this.report('idle');
  }
  release() {
    this.ready = false;
    this.stop();
    clearTimeout(this.deadline);
    this.load?.abort();
    this.load = null;
    this.rig = null;
    removeMovie(this.base);
    this.base = null;
    this.host.replaceChildren();
  }
  set(mode, withCore) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.release();
    if (mode === 'off') {
      this.report(null, '非表示');
      return;
    }
    const poster = new Image();
    poster.alt = '';
    poster.src = new URL('assets/still.jpg', import.meta.url).href;
    poster.onerror = () => {
      if (this.host.contains(poster) && !this.ready) this.report(null, '鏡 志乃');
    };
    this.host.append(poster);
    this.report(null, mode === 'motion' ? '準備中' : '静止画');
    if (mode !== 'motion') return;
    const load = (this.load = new AbortController());
    const fallback = () => {
      if (load.signal.aborted) return;
      if (withCore && !this.coreFailed) {
        this.coreFailed = true;
        this.mode = null;
        this.set('motion', false);
      } else {
        this.failed = true;
        this.set('still');
        this.report(null, '描画休止 · 設定から再試行');
      }
    };
    this.deadline = setTimeout(fallback, 5000);
    const prepared = () => {
      if (load.signal.aborted) return;
      clearTimeout(this.deadline);
      this.ready = true;
      this.report('idle');
    };
    if (withCore && !this.coreFailed) {
      const target = document.createElement('div');
      target.addEventListener('rigerror', fallback, { signal: load.signal });
      this.host.append(target);
      Promise.all([core(), import('./performance.js')])
        .then(async ([, module]) => {
          load.signal.throwIfAborted();
          const rig = await module.performer(target, load.signal);
          if (!load.signal.aborted) {
            this.rig = rig;
            prepared();
          }
        })
        .catch(fallback);
    } else {
      const idle = (this.base = movie('idle'));
      idle.onerror = fallback;
      this.host.append(idle);
      idle.play().then(prepared, fallback);
    }
  }
  play(id, from = '会話 · ', rate = '1', plan = null, onEnd = null, maxSeconds = Infinity) {
    if (!this.ready || !(Object.hasOwn(faces, id) || Object.hasOwn(gestures, id))) return false;
    this.stop();
    const speed = rate === '0.5' ? 0.5 : 1;
    if (this.rig || (id === 'E01' && rate !== 'pose')) {
      if (this.rig && rate === 'pose') {
        this.pinned = true;
        this.rig.play(id, 1, true, plan);
        this.report(id, '静止 · ');
        return true;
      }
      const seconds = this.rig?.play(id, speed, false, plan) || 1.6;
      this.report(id, from);
      this.finish = setTimeout(
        () => {
          this.stop();
          onEnd?.();
        },
        Math.min(seconds, maxSeconds) * 1000,
      );
      return true;
    }
    if (!Object.hasOwn(faces, id) && !['caught', 'W01'].includes(id)) return false;
    const el = (this.overlay = movie(id === 'E01' ? 'idle' : id));
    el.playbackRate = speed;
    el.style.cssText = 'opacity:0;transition:opacity .085s linear';
    this.host.append(el);
    const fail = () => {
      if (this.overlay !== el) return;
      this.stop();
      this.playing.textContent = 'この演技を再生できません';
    };
    this.finish = setTimeout(fail, 1000);
    el.onerror = fail;
    if (rate === 'pose') {
      this.pinned = true;
      el.onloadedmetadata = () => {
        if (this.overlay === el) el.currentTime = (peak[id] + 0.5) / 30;
      };
      el.onseeked = () => {
        if (this.overlay !== el) return;
        clearTimeout(this.finish);
        el.style.opacity = '1';
        this.report(id, '静止 · ');
      };
      return true;
    }
    el.onended = () => {
      if (this.overlay !== el) return;
      el.style.opacity = '0';
      clearTimeout(this.finish);
      this.finish = setTimeout(() => this.stop(), 95);
    };
    el.play().then(() => {
      if (this.overlay !== el) return;
      clearTimeout(this.finish);
      this.finish = setTimeout(fail, Math.ceil((1000 * el.duration) / speed) + 1200);
      el.style.opacity = '1';
      this.report(id, from);
    }, fail);
    return true;
  }
}
