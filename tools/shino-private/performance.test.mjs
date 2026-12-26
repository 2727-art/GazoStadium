import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDirector, cues, faces as names } from '../../shino/stage.js';
import { idleTrack, createMotion } from '../../shino/performance.js';
const read = (f) => JSON.parse(readFileSync(new URL('../../shino/assets/rig/' + f, import.meta.url), 'utf8'));
const idle = idleTrack(read('Shino_DeskIdle.motion3.json'));
const faces = Object.fromEntries(Object.keys(names).map((id) => [id, read('expressions/' + id + '.exp3.json')]));
const scene = () => createMotion(idle, faces);
const still = idle.map(() => ({ ...idle[0] }));
function act(motion, plan, now = 0) {
  return motion.play(plan.id, now, 1, false, plan);
}

test('同じ図星でも直前の軽口・連続・長い間で表情と間が変わる', () => {
  const d = createDirector();
  const first = d('caught', 0);
  assert.equal(first.id, 'E05');
  assert.equal(first.firstBlush, true);
  const repeat = d('caught', 8000);
  assert.equal(repeat.id, 'E05');
  assert.ok(!repeat.firstBlush && repeat.movement < 0.5);
  d('tease', 13000);
  const after = d('caught', 16400);
  assert.equal(after.id, 'caught');
  assert.ok(after.pause > first.pause && after.linger > 0 && after.tempo < 1);
  const thanks = d('thanks', 21400);
  assert.ok(thanks.pause > 0.35);
  const later = d('caught', 80000);
  assert.equal(later.id, 'caught');
  assert.equal(later.firstBlush, false);
  assert.ok(later.movement > first.movement);
  assert.equal(d('still', 82000), null);
  assert.deepEqual(d('relaxed', 84000), createDirector()('relaxed', 84000));
});
test('実会話で図星が4回連続した時は一度相手を見たまま微笑み、同じ俯きを繰り返さない', () => {
  const d = createDirector();
  const plans = [0, 11200, 23900, 33700].map((t) => d('caught', t));
  assert.deepEqual(
    plans.map((p) => p.id),
    ['E05', 'E05', 'E11', 'E05'],
  );
  const m = createMotion(still, faces);
  act(m, plans[2]);
  const early = m.sample(300),
    late = m.sample(1120);
  assert.ok(!early.ParamMouthForm && late.ParamMouthForm > 0.3 && late.ParamMouthForm < 0.45);
  assert.ok(Math.abs(late.ParamEyeBallY) < 0.0001);
  assert.ok(Math.abs(late.ParamAngleY) < 0.0001);
  assert.equal(d('caught', 36000, { noTeasing: true }).id, 'E05');
  assert.equal(d('still', 38000), null);
  assert.equal(d('caught', 40000).firstBlush, true);
});
test('線引き、気遣い、からかい停止、未知の合図は軽口に流れない', () => {
  const d = createDirector();
  assert.equal(d('decline', 0).id, 'N08');
  assert.equal(d('decline', 67000).id, 'E09');
  assert.equal(d('care', 71000).id, 'E10');
  assert.equal(d('thanks', 75000).id, 'E11');
  for (const cue of ['tease', 'wry', 'light_decline']) assert.equal(d(cue, 80000, { noTeasing: true }).id, 'E01');
  assert.equal(d('plain', 83000, { restrained: true, nod: true }).id, 'E01');
  assert.equal(d('care', 85000, { restrained: true }).id, 'E10');
  for (const cue of ['constructor', '__proto__', 'N05', 'W03', 'still', null]) assert.equal(d(cue, 89000), null);
  for (const cue in cues) {
    const plan = d(cue, 93000, { live: false });
    assert.ok(plan.id === 'caught' || Object.hasOwn(faces, plan.id));
  }
});
test('相づちの重複を防ぎ、手動確認の流れは本来の席に影響しない', () => {
  const user = createDirector(),
    preview = createDirector();
  user('relaxed', 0);
  preview('tease', 0);
  assert.equal(user('plain', 4500, { nod: true }).id, 'N03');
  assert.equal(user('plain', 9000, { nod: true }).id, 'E01');
  assert.equal(preview('caught', 3500).disarmed, true);
  assert.equal(user('caught', 14000).disarmed, false);
});
test('横目、首、口角の順で軽口へ。お礼は眉の後で微笑む', () => {
  const a = createMotion(still, faces),
    d = createDirector();
  act(a, d('tease', 0));
  const eyes = a.sample(120),
    smile = a.sample(400);
  assert.ok(eyes.ParamEyeBallX > 0.35 && Math.abs(eyes.ParamAngleZ) < 0.3);
  assert.ok(!eyes.ParamShinoWry && smile.ParamShinoWry > 0.8 && smile.ParamAngleZ > 9);
  act(a, d('thanks', 6000), 6000);
  const brow = a.sample(6350),
    thanks = a.sample(6900);
  assert.ok(brow.ParamBrowLY > 0 && !brow.ParamMouthForm);
  assert.ok(thanks.ParamMouthForm > 0.8 && thanks.ParamAngleY < -9);
});
test('驚きの間はまばたきを遅らせ、照れた後に目から戻る', () => {
  const m = createMotion(still, faces),
    d = createDirector();
  d('plain', -8000);
  act(m, d('caught', 0));
  const surprise = m.sample(180),
    away = m.sample(750),
    back = m.sample(1410);
  assert.ok(surprise.ParamMouthOpenY > 0.4 && surprise.ParamBrowRY > 0.7);
  assert.ok(away.ParamCheek > 0.2 && away.ParamEyeBallY < -0.3 && away.ParamAngleZ < -10);
  assert.ok(Math.abs(back.ParamEyeBallY) < 0.09 && back.ParamAngleZ < -4);
  const live = scene();
  act(live, d('tease', 500), 500);
  act(live, d('caught', 900), 900);
  let closed = 0;
  for (let i = 28; i < 80; i++) {
    const v = live.sample((i * 1000) / 30 + 0.01);
    assert.ok(Math.abs(v.ParamEyeLOpen - v.ParamEyeROpen) < 0.002);
    if (i < 43) assert.ok(v.ParamEyeLOpen > 0.99);
    else if (v.ParamEyeLOpen < 0.01) closed++;
  }
  assert.ok(closed >= 1 && closed <= 3);
});
test('W01の途中で到着しても跳ねずに目→首の順で復帰。気遣い中に横目は出ない', () => {
  const m = createMotion(still, faces),
    d = createDirector();
  m.play('W01', 0);
  const reading = m.sample(540);
  assert.ok(reading.ParamAngleY < -11 && reading.ParamEyeBallY < -0.6);
  m.play('idle', 541);
  act(m, d('care', 541), 541);
  const start = m.sample(541),
    gaze = m.sample(745),
    focus = m.sample(1030);
  assert.equal(start.ParamAngleY, reading.ParamAngleY);
  assert.equal(start.ParamEyeBallY, reading.ParamEyeBallY);
  assert.ok(Math.abs(gaze.ParamEyeBallY) < 0.01 && gaze.ParamAngleY < -2);
  assert.ok(Math.abs(focus.ParamAngleY) < 0.02 && Math.abs(focus.ParamEyeBallX) < 0.01);
  assert.ok(focus.ParamBrowLAngle < 0 && !focus.ParamShinoWry);
});
test('初対面の照れは最初に相手を見て、口を開けずにわずかに俯く。表情単体と二言目は別', () => {
  const m = createMotion(still, faces),
    d = createDirector();
  const first = d('caught', 0);
  act(m, first);
  const listen = m.sample(160),
    glance = m.sample(580),
    dip = m.sample(940),
    back = m.sample(1130);
  assert.ok(!listen.ParamCheek && !listen.ParamMouthOpenY && Math.abs(listen.ParamEyeBallY) < 0.01);
  assert.ok(glance.ParamEyeBallY < -0.15 && Math.abs(glance.ParamAngleZ) < 2.5);
  assert.ok(dip.ParamCheek > 0.2 && dip.ParamCheek < 0.3 && dip.ParamAngleZ < -3 && dip.ParamAngleZ > -5);
  assert.ok(Math.abs(back.ParamEyeBallY) < 0.01 && back.ParamAngleY < -1);
  const check = createMotion(still, faces);
  act(check, first);
  for (let ms = 0; ms <= 2300; ms += 16) {
    const p = check.sample(ms);
    assert.ok(!p.ParamMouthOpenY && (p.ParamBrowRY ?? 0) <= 0 && Math.abs(p.ParamAngleY) < 2.5);
  }
  assert.equal(createDirector()('caught', 0, { live: false }).id, 'E05');
  m.play(first.id, 2400, 1, true, first);
  assert.ok(m.sample(2400).ParamCheek > 0.2);
  m.play('caught', 2800);
  assert.ok(m.sample(2970).ParamMouthOpenY > 0.4);
  d('tease', 4000);
  const retort = d('caught', 10000);
  assert.ok(retort.disarmed && !retort.firstBlush && retort.id === 'caught');
});
test('日誌のどの深さで呼ばれても視線→顎→小さい首振り。連続stopも同じ動き', () => {
  for (const cut of [350, 700, 1100]) {
    const run = (stops) => {
      const m = createMotion(still, faces);
      m.play('W01', 0);
      for (let i = 0; i < cut; i += 33) m.sample(i);
      const prev = m.sample(cut);
      for (let i = 0; i < stops; i++) m.play('idle', cut);
      const duration = act(m, createDirector()('decline', cut), cut);
      const frames = Array.from({ length: 66 }, (_, i) => m.sample(cut + (i * 1000) / 30));
      assert.equal(frames[0].ParamAngleY, prev.ParamAngleY);
      assert.equal(frames[0].ParamEyeBallY, prev.ParamEyeBallY);
      const eye = frames.findIndex((p) => Math.abs(p.ParamEyeBallY) < 0.05);
      const up = frames.findIndex((p) => p.ParamAngleY >= -0.75);
      const shake = frames.findIndex((p) => p.ParamAngleX > 2);
      assert.ok(eye >= 0 && up > eye && shake >= up + 4);
      const peak = Math.max(...frames.map((p) => p.ParamAngleX));
      assert.ok(peak > 9 && peak < 13);
      assert.ok(duration > 1.5 && duration < 2);
      for (const [index, p] of frames.entries()) {
        if (!index) continue;
        assert.ok(Math.abs(p.ParamAngleY - frames[index - 1].ParamAngleY) < 1.85);
        assert.ok(Math.abs(p.ParamAngleX - frames[index - 1].ParamAngleX) < 2.85);
      }
      assert.ok(!frames.at(-1).ParamMouthForm && Math.abs(frames.at(-1).ParamAngleX) < 0.01);
      return frames;
    };
    assert.deepEqual(run(0), run(2));
  }
});
test('読み終わりの待機視線も含め、日誌から全合図に移る瞬間の姿勢を保つ', () => {
  for (const cue in cues) {
    for (const start of [100, 900, 3000, 5100, 7200, 9600, 11000]) {
      for (const cut of [40, 150, 350, 530, 700, 975, 1100, 1250, 1390]) {
        const m = scene(),
          t = start + cut;
        m.play('W01', start);
        m.sample(t - 1000 / 30);
        const before = m.sample(t);
        m.play('idle', t);
        m.play('idle', t);
        act(m, createDirector()(cue, t), t);
        const after = m.sample(t);
        for (const k of ['ParamEyeBallX', 'ParamEyeBallY', 'ParamAngleX', 'ParamAngleY', 'ParamAngleZ']) {
          assert.ok(Math.abs(before[k] - after[k]) < 0.0001, [cue, start, cut, k].join(' '));
        }
      }
    }
  }
});
test('日誌から復帰中に停止した時は、予約された首振りが後から出ない', () => {
  const m = createMotion(still, faces);
  m.play('W01', 0);
  m.sample(675);
  act(m, createDirector()('decline', 676), 676);
  m.sample(811);
  m.play('idle', 811);
  for (let i = 812; i < 3150; i += 33) assert.ok(m.sample(i).ParamAngleX < 1);
  assert.ok(!m.sample(3200).ParamMouthForm);
});
test('お礼の会釈を送信で中断。髪と口元が一コマで戻らない', () => {
  const m = createMotion(still, faces);
  act(m, createDirector()('thanks', 0));
  for (let i = 0; i < 27; i++) m.sample((i * 1000) / 30);
  const bow = m.sample(910);
  m.play('idle', 911);
  const next = m.sample(942),
    done = m.sample(1250);
  assert.ok(bow.ParamMouthForm > 0.9 && next.ParamMouthForm > 0.85);
  assert.ok(next.ParamAngleY < -10 && next.ParamHairSide < -0.05);
  assert.ok(!done.ParamMouthForm && Math.abs(done.ParamAngleY) < 0.001);
});
test('全合図・半速・静止で有限な顔の値を出し、手・小物・胴体は駆動しない', () => {
  const m = scene(),
    d = createDirector();
  const allowed = new Set([
    ...Object.keys(idle[0]),
    ...Object.values(faces).flatMap((f) => f.Parameters.map((v) => v.Id)),
  ]);
  let now = 0;
  for (const cue of Object.keys(cues)) {
    const plan = d(cue, now),
      len = act(m, plan, now);
    for (let i = 0; i <= len * 30; i++) {
      const p = m.sample(now + (i * 1000) / 30);
      for (const [id, value] of Object.entries(p)) {
        assert.ok(allowed.has(id) && Number.isFinite(value), id);
        assert.doesNotMatch(id, /Body|Hand|Gesture|Tea|Arm/);
      }
      assert.ok(Math.abs(p.ParamAngleZ) <= 25 && Math.abs(p.ParamAngleY) <= 25);
    }
    now += 4500;
    assert.equal(m.play(plan.id, now, 0.5, false, plan), len * 2);
    m.play(plan.id, now, 1, true, plan);
    assert.deepEqual(m.sample(now), m.sample(now + 1900));
    now += 2100;
  }
});
