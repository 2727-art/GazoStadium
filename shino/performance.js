// 管理人室 v08 用。呼吸・髪・両目の開閉は Editor から書き出した時間曲線を使う。
// 会話を切り出した動画は使わず、表情と短い動作を毎回独立に合成する。
import { createRig } from './rig.js';

const faceIds = Array.from({ length: 12 }, (_, i) => 'E' + String(i + 1).padStart(2, '0'));
const hold = [0.9, 1.1, 1.2, 0.85, 1.3, 0.22, 0.65, 0.7, 1, 1.6, 1.1, 0.45];
const gestures = {
  N01: ['E02', 1.6],
  N02: ['E03', 0.9],
  N03: ['E03', 0.75],
  N04: ['E04', 1.3],
  N06: ['E11', 1.85],
  N07: ['E02', 1.55],
  N08: ['E09', 1.25],
  N08light: ['E04', 1.25],
  N10: ['E02', 1.35],
  W01: ['E01', 1.58],
  caught: ['E05', 2.3],
};
const fps = 30;
const root = new URL('assets/rig/', import.meta.url).href;
const mix = (a, b, f) => a + f * (b - a);
function smooth(x) {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}
function windowAt(t, start, peak, sustain, end) {
  return smooth((t - start) / (peak - start)) * smooth((end - t) / (end - sustain));
}
function cubic(a, b, c, d, t) {
  const z = 1 - t;
  return z * z * z * a + 3 * z * z * t * b + 3 * z * t * t * c + t * t * t * d;
}

// この motion3 は制限なしの三次ベジェと直線。時間軸も解いて30fpsで先に標本化する。
export function idleTrack(data) {
  const n = Math.round(data.Meta.Duration * fps);
  if (n !== 360 || data.Meta.Fps !== fps) throw Error('RIG_MOTION');
  const samples = Array.from({ length: n }, () => ({}));
  for (const { Id, Segments: v } of data.Curves) {
    let f = 0;
    for (let k = 2; k < v.length;) {
      const t0 = v[k - 2],
        y0 = v[k - 1],
        type = v[k++];
      if (type !== 0 && type !== 1) throw Error('RIG_CURVE');
      const j = k + type * 4,
        t1 = v[j],
        y1 = v[j + 1];
      while (f < n && f / fps <= t1 + 0.00001) {
        const t = f / fps;
        if (type === 0) {
          samples[f][Id] = mix(y0, y1, (t - t0) / (t1 - t0));
        } else {
          let lo = 0,
            hi = 1;
          for (let step = 0; step < 15; step++) {
            const u = (lo + hi) / 2;
            if (cubic(t0, v[k], v[k + 2], t1, u) < t) lo = u;
            else hi = u;
          }
          samples[f][Id] = cubic(y0, v[k + 1], v[k + 3], y1, (lo + hi) / 2);
        }
        f++;
      }
      k = j + 2;
    }
    if (f < n) throw Error('RIG_CURVE_END');
  }
  // 日誌を読む動きはW01へ分離する。基本待機では視線と首振りの幅を抑える。
  samples.forEach((sample, f) => {
    const reading = windowAt(f, 101, 123, 214, 251);
    sample.ParamEyeBallX *= 1 - reading;
    sample.ParamEyeBallY *= 1 - reading;
    sample.ParamAngleX *= 0.58 - 0.42 * reading;
    sample.ParamAngleY *= 0.65 - 0.6 * reading;
    sample.ParamAngleZ *= 0.36 - 0.22 * reading;
    sample.ParamHairSide *= 0.36 - 0.22 * reading;
  });
  return samples;
}

// 表情に先立つ視線、少し遅れる首と口元。手動の単独表情には会話の癖を足さない。
function overlay(p, action, t, faces) {
  const { id, face, duration, plan } = action;
  const { FadeInTime, FadeOutTime } = faces[face];
  const cue = plan?.cue;
  const move = plan?.movement ?? 1,
    intensity = plan?.intensity ?? 1;
  const side = plan?.direction ?? 1,
    glance = plan?.glance ?? 1;
  const beat = plan?.pause ?? 0;
  const delayed = plan?.firstBlush
    ? 0.2
    : face === 'E11'
      ? beat || 0.35
      : id === 'caught'
        ? 0.34 + beat
        : id === 'N01'
          ? 0.32
          : 0;
  const out = smooth((duration - t) / FadeOutTime);
  const fade = smooth((t - delayed) / FadeInTime);
  const pulse = (a, b, c, d) => windowAt(t, a, b, c, d);
  const ease = pulse(0, 0.14, duration - 0.2, duration);
  function add(name, weight) {
    for (const { Id, Value } of faces[name].Parameters) {
      let w = weight;
      // 眉が緩み、目元がほどけ、そのあとで口角が上がる。
      if (name === 'E11' && Id.startsWith('ParamBrow')) w = smooth((t - delayed + 0.12) / 0.34) * out * intensity;
      if (name === 'E11' && Id === 'ParamMouthForm') w *= smooth((t - delayed - 0.05) / 0.36);
      if (name === 'E04' && Id === 'ParamShinoWry') w *= smooth((t - 0.14) / 0.22);
      if (name === 'E04' && Id === 'ParamMouthForm') w *= smooth((t - 0.08) / 0.19);
      if (name === 'E05' && Id === 'ParamCheek') w *= smooth((t - delayed - 0.11) / 0.31);
      if (name === 'E06' && Id === 'ParamMouthOpenY') w *= smooth((t - 0.05) / 0.1);
      if (cue === 'light_decline' && Id === 'ParamShinoWry') w = 0;
      p[Id] = (p[Id] ?? 0) + Value * w;
    }
  }
  if (id === 'caught') add('E06', smooth(t / 0.12) * (1 - fade) * intensity);
  add(face, fade * out * (cue === 'light_decline' ? 0.48 : 1) * intensity);
  function look(x, y, w) {
    p.ParamEyeBallX = mix(p.ParamEyeBallX, x, w);
    p.ParamEyeBallY = mix(p.ParamEyeBallY, y, w);
  }
  const lean = (yaw, pitch, roll, w) => {
    p.ParamAngleX += yaw * 1.22 * move * w;
    p.ParamAngleY += pitch * move * w;
    // v08ではParamAngleZを10動かすと目線を結ぶ線が約1.1度傾く。
    // 待機の傾きと逆向きでも意図した方へ向くよう、首の寄りを抑えて合成。
    p.ParamAngleZ = mix(p.ParamAngleZ, roll * 2.85, w * move);
  };
  if (plan) look(0, 0, action.fromJournal ? smooth((duration - t) / 0.28) : ease * 0.93);
  // 頬に色がのるまで目を外し、まず相手の方角、次に正面を見る。
  if (plan?.firstBlush) {
    // 質問を受け止める一拍。目元を緩めてからわずかに伏し目、顔を上げる前に視線を戻す。
    // 驚き顔の加算も、口を開ける動きも使わない。
    look(-0.35 * glance, -0.62 * glance, pulse(0.26, 0.52, 0.65, 0.99));
    lean(-2.3, -8.5, -5.6, pulse(0.36, 0.82, 0.97, 1.58));
  } else if (face === 'E05') {
    const u = t - delayed;
    const away = windowAt(u, 0, 0.16, 0.51, 0.74) * 0.76 + windowAt(u, 0, 0.16, 0.88, 1.14) * 0.24;
    look(-0.55 * side * glance, -0.48 * glance, away);
    const bow = windowAt(u, 0.12, 0.5, 0.76, 1.42);
    lean(-5.4 * side, -8.5, -6.6 * side, bow);
    if (id === 'caught') lean(0, plan?.disarmed ? 4.8 : 3, 1.4, pulse(0.1, 0.23, delayed, delayed + 0.25));
  }
  if (face === 'E04' && cue !== 'light_decline' && id !== 'N08light') {
    look(0.49 * side * glance, -0.08, pulse(0.02, 0.14, 0.39, 0.59));
    lean(4.4 * side, 2.6, 5.4 * side, pulse(0.13, 0.43, 0.66, 1.21));
  }
  if (face === 'E11') {
    look(0.38 * side * glance, -0.32 * glance, pulse(0, 0.15, delayed, delayed + 0.23));
    if (id === 'N06') {
      lean(1.8 * side, -13, -3.6 * side, pulse(delayed + 0.05, delayed + 0.45, delayed + 0.64, duration - 0.09));
    }
  }
  if (cue === 'relaxed') {
    // 相づちの間は目を合わせ、呼気で力が抜ける程度に傾ける。
    look(0.09 * side, -0.13, pulse(0.05, 0.24, 0.42, 0.67) * glance);
    lean(1.8 * side, -3.7, 4.6 * side, pulse(0.17, 0.63, 0.91, duration));
    p.ParamBreath = mix(p.ParamBreath, 0.22, 0.28 * move * pulse(0.1, 0.78, 1.04, duration));
  }
  if (cue === 'work_break') {
    look(-0.17 * glance, -0.34 * glance, pulse(0.02, 0.16, 0.43, 0.68));
    lean(-1.8, -6, 2.1, pulse(0.14, 0.44, 0.61, 1.2));
  }
  if (cue === 'wry') {
    look(0.17 * side, -0.045, pulse(0.01, 0.14, 0.31, 0.49) * glance);
    lean(1.7 * side, 1.6, -5.8 * side, pulse(0.13, 0.42, 0.67, 1.19));
  }
  if (cue === 'care' || cue === 'decline' || cue === 'light_decline') {
    // うなずきや横目を重ねず、労う時は相手を見たまま呼吸を続ける。
    look(0, 0, ease);
    for (const id of ['ParamAngleX', 'ParamAngleY', 'ParamAngleZ']) p[id] *= 1 - ease * 0.83;
  }
  switch (id) {
    case 'W01':
      look(mix(-0.34, 0.12, smooth((t - 0.5) / 0.25)), -0.7, pulse(0, 0.19, 0.91, 1.17));
      lean(-2, -12.5, -2.1, pulse(0.14, 0.61, 0.99, 1.58));
      break;
    case 'N01':
      look(-0.16, -0.68, 1 - smooth((t - 0.12) / 0.21));
      lean(0, -12, 0, 1 - smooth((t - 0.27) / 0.45));
      lean(0, -6, 1.8, pulse(0.8, 1.02, 1.09, 1.55));
      break;
    case 'N02':
      look(0, 0, ease);
      lean(1, 0, 3 * side, pulse(0.09, 0.39, 0.52, 0.9));
      break;
    case 'N03':
      look(0, 0, ease);
      lean(0, -12, 1.8, pulse(0.07, 0.32, 0.37, 0.75));
      break;
    case 'N07': {
      const w = pulse(0.12, 0.52, 0.84, 1.55);
      p.ParamBreath = mix(p.ParamBreath, 1, w * 0.62 * move);
      lean(-2.4, 5, 4.6, w);
      break;
    }
    case 'N08':
    case 'N08light': {
      // 一度だけ。折り返す幅は控え、正面に戻る方をゆっくりにする。
      const w = pulse(0.06, 0.31, 0.33, 0.64) - 0.63 * pulse(0.49, 0.79, 0.82, 1.25);
      lean(action.fromJournal ? 10.5 : 15, 0, 2.2, w);
      break;
    }
    case 'N10':
      p.ParamAngleZ *= 1 - ease;
      look(0, -0.54, pulse(0.1, 0.36, 0.66, 1.05));
      lean(0, -17, 2.35, pulse(0.24, 0.64, 0.73, 1.35));
      break;
  }
}
// 左右のまぶたは元の手付けの曲線で一度だけ閉じる。間隔を独立させ、
// 驚きの頂点で閉眼しないよう、始まっていないまばたきだけを後ろへ送る。
const gaps = [98, 121, 82, 133, 104, 88, 127, 86, 115];
const peakAt = {
  caught: 0.89,
  W01: 0.64,
  N01: 0.94,
  N02: 0.4,
  N03: 0.33,
  N04: 0.36,
  N06: 0.91,
  N07: 0.7,
  N08: 0.32,
  N08light: 0.32,
  N10: 0.65,
  E04: 0.37,
  E05: 0.45,
  E06: 0.2,
};
const faceTime = (face, exp) =>
  exp.FadeInTime + hold[faceIds.indexOf(face)] + exp.FadeOutTime + (face === 'E11' ? 0.35 : 0);

// 音声やDOM、応答時刻から独立させた描画用時計。時刻はすべてperformance.now()と同じミリ秒。
export function createMotion(idle, faces, start = 0) {
  let action = null,
    release = null,
    lastOffset = {},
    reading = false,
    pitchVelocity = 0,
    sway = 0,
    lastTick = start;
  let blinkAt = 31,
    gapIndex = 0;
  const frameAt = (now) => Math.max(0, Math.floor(((now - start) * fps) / 1000));
  function play(id, now, speed = 1, freeze = false, plan = null) {
    // stop と次の play が同じフレームなら、直前の画面から一度だけつなぐ。
    if (freeze) release = null;
    else if (reading) {
      // 読み始めと読み終わりには深く俯いた時ほどの間を取らない。
      const depth = Math.min(1, Math.abs(lastOffset.ParamAngleY || 0) / 12.5);
      const attention = Math.min(1, Math.abs(lastOffset.ParamEyeBallY || 0) / 0.7);
      const neck = 200 * Math.max(attention, depth) + 275 * Math.sqrt(depth);
      release = {
        // 読み終えて目だけが待機軌道に戻った時も、そこから補間する。
        offset: { ParamEyeBallX: 0, ParamEyeBallY: 0, ...lastOffset },
        at: now,
        journal: neck > 95,
        neck: Math.max(230, neck),
        velocity: Math.min(depth * 0.022, pitchVelocity),
      };
    } else if (action || !release?.journal || now - release.at >= release.neck) {
      release = { offset: lastOffset, at: now, neck: 282 };
    }
    reading = false;
    action = null;
    if (id === 'idle') return 0;
    const choice = Object.hasOwn(gestures, id)
      ? gestures[id]
      : Object.hasOwn(faces, id)
        ? [id, faceTime(id, faces[id])]
        : null;
    if (!choice) return 0;
    const [face, base] = choice;
    const duration = base + (plan?.linger || 0);
    const rate = speed * (plan?.tempo || 1);
    // 本文は即時に表示済み。日誌の途中なら視線、顎、次の仕草の順に戻す。
    // 首を動かさない気遣いや断り直しは、目が戻る間に表情を変えられる。
    const fromJournal = !!(release?.journal && plan);
    const lead =
      fromJournal && plan.movement > 0
        ? Math.max(0, release.at + release.neck - now) + (id === 'N08' ? 90 : 40)
        : 0;
    const f = frameAt(now + lead);
    if (
      (id === 'caught' || face === 'E06') &&
      blinkAt >= f - 5 &&
      blinkAt >= frameAt(now) &&
      blinkAt < f + (fps * 0.58) / rate
    )
      blinkAt = f + Math.ceil((fps * 0.64) / rate);
    action = { id, face, duration, speed: rate, at: now + lead, plan, freeze, fromJournal };
    return lead / 1000 + duration / rate;
  }
  function sample(now) {
    const i = frameAt(now);
    if (action?.freeze) {
      const { id, duration, face } = action;
      const p = { ...idle[0] };
      const peak = action.plan?.firstBlush
        ? 0.75
        : (peakAt[id] ?? (duration + faces[face].FadeInTime - faces[face].FadeOutTime) / 2);
      overlay(p, action, peak + (action.plan?.disarmed ? 0.12 : 0), faces);
      sway = 0;
      lastOffset = {};
      lastTick = now;
      return p;
    }
    while (i > blinkAt + 6) {
      blinkAt += gaps[gapIndex++ % gaps.length];
    }
    const base = idle[i % idle.length];
    const p = { ...base };
    const eyes = i < blinkAt ? idle[0] : idle[31 + i - blinkAt];
    p.ParamEyeLOpen = eyes.ParamEyeLOpen;
    p.ParamEyeROpen = eyes.ParamEyeROpen;
    if (action) {
      const elapsed = Math.max(0, ((now - action.at) * action.speed) / 1000);
      if (elapsed >= action.duration) action = null;
      else overlay(p, action, elapsed, faces);
    }
    // まばたきと呼吸の位相はリセットしない。中断時に残った差分だけを戻す。
    if (release) {
      const t = Math.max(0, now - release.at);
      if (t >= release.neck) release = null;
      else
        for (const [key, delta] of Object.entries(release.offset)) {
          const neck = key.startsWith('ParamAngle');
          const ms = key.startsWith('ParamEyeBall') ? (release.journal ? 196 : 164) : neck ? release.neck : 210;
          const old = (base[key] ?? 0) + delta;
          const delay = release.journal && neck && release.velocity <= 0 ? 48 : 0;
          p[key] = mix(old, p[key] ?? 0, smooth((t - delay) / (ms - delay)));
          // 読み始めと読み終わりは今の顎の速度を短く引き継ぐ。
          if (release.journal && key === 'ParamAngleY') p[key] += release.velocity * t * (1 - smooth(t / 155));
        }
    }
    const pitch = p.ParamAngleY - base.ParamAngleY;
    const velocity = (pitch - (lastOffset.ParamAngleY ?? 0)) / Math.max(1, now - lastTick);
    pitchVelocity = reading ? Math.min(0.018, Math.max(-0.018, velocity)) : 0;
    reading = action?.id === 'W01';
    lastOffset = {};
    for (const key in p) {
      if (key === 'ParamEyeLOpen' || key === 'ParamEyeROpen') continue;
      const v = p[key] - (base[key] ?? 0);
      if (Math.abs(v) > 1e-5) lastOffset[key] = v;
    }
    const tilt = p.ParamAngleZ - base.ParamAngleZ;
    p.ParamHairSide += sway;
    sway += (tilt * 0.018 - sway) * (1 - Math.exp(-Math.min(120, Math.max(0, now - lastTick)) / 132));
    lastTick = now;
    return p;
  }
  return { sample, play };
}

export async function performer(host, signal) {
  signal?.throwIfAborted();
  const controller = new AbortController();
  const own = controller.signal;
  const image = new Image();
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  image.alt = '';
  image.draggable = false;
  for (const layer of [image, canvas]) {
    layer.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  }
  let frame;
  function dispose() {
    if (own.aborted) return;
    controller.abort();
    signal?.removeEventListener('abort', dispose);
    canvas.removeEventListener('webglcontextlost', lost);
    cancelAnimationFrame(frame);
    image.removeAttribute('src');
    image.remove();
    canvas.remove();
  }
  function lost() {
    if (own.aborted) return;
    dispose();
    host.dispatchEvent(new Event('rigerror'));
  }
  signal?.addEventListener('abort', dispose, { once: true });
  canvas.addEventListener('webglcontextlost', lost);
  async function json(file) {
    const res = await fetch(root + file, { signal: own, redirect: 'error' });
    if (!res.ok) throw Error('RIG_MISSING');
    return res.json();
  }
  try {
    image.src = root + 'Shino_Room.png';
    const faces = {};
    const [player, idle] = await Promise.all([
      createRig(canvas, own),
      json('Shino_DeskIdle.motion3.json').then(idleTrack),
      image.decode(),
      ...faceIds.map(async (id, i) => {
        const exp = await json('expressions/' + id + '.exp3.json');
        if (exp.Parameters.some((p) => p.Blend !== 'Add' || !Number.isFinite(p.Value))) throw Error('RIG_FACE');
        faces[id] = exp;
      }),
    ]);
    own.throwIfAborted();
    const start = performance.now();
    const motion = createMotion(idle, faces, start);
    let last = -1,
      pinned = false;
    function tick(now) {
      if (own.aborted || pinned) return;
      const i = Math.max(0, Math.floor(((now - start) * fps) / 1000));
      if (i !== last) {
        last = i;
        try {
          player.draw(motion.sample(now));
        } catch {
          lost();
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    }
    function play(id, speed = 1, freeze = false, plan = null) {
      if (own.aborted) return 0;
      const now = performance.now();
      const seconds = motion.play(id, now, speed, freeze, plan);
      if (freeze && seconds) {
        pinned = true;
        cancelAnimationFrame(frame);
        try {
          player.draw(motion.sample(now));
        } catch {
          lost();
        }
      } else if (pinned) {
        pinned = false;
        last = -1;
        frame = requestAnimationFrame(tick);
      }
      return seconds;
    }
    host.append(image, canvas);
    tick(start);
    own.throwIfAborted();
    return { play, dispose };
  } catch (e) {
    dispose();
    throw e;
  }
}
