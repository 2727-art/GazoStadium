import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { turnSchema } from '../../functions/shino/prompt6.mjs';
import { Stage, cues, faces, gestures, choose } from '../../shino/stage.js';

test('会話・手動確認・再演では日誌に手を置いたままにする', () => {
  const stage = new Stage();
  stage.ready = true;
  assert.equal(Object.keys(gestures).length, 10);
  for (const removed of ['N05', 'W03']) {
    assert.equal(Object.hasOwn(gestures, removed), false);
    for (const speed of ['1', '0.5', 'pose']) assert.equal(stage.play(removed, '確認', speed), false);
    for (const cue of Object.keys(cues)) {
      assert.notEqual(choose(cue, null, true), removed);
      assert.notEqual(choose(cue, cue, true), removed);
    }
  }
  assert.equal(choose('glasses', null, true), 'N07');
  assert.equal(choose('relaxed', null, true), 'E03');
});

test('第6稿の全 acting に許可済みの表情を割り当てる', () => {
  const ids = turnSchema.schema.properties.acting.enum;
  assert.deepEqual(Object.keys(cues).sort(), [...ids].sort());
  assert.equal(Object.keys(faces).length, 12);
  for (const cue of ids) {
    const file = choose(cue, null, false);
    assert.ok(Object.hasOwn(faces, file) || file === 'caught');
    assert.ok(choose(cue, null, true));
  }
  for (const name of ['still', '../index.html', 'toString', '__proto__', 'offer'])
    assert.equal(choose(name, null, true), null);
});
test('照れへの移行・断り直し・連続の軽口・労いは区別する', () => {
  assert.equal(choose('caught', 'tease', false), 'caught');
  assert.equal(choose('caught', 'caught', true), 'E05');
  assert.equal(choose('decline', 'decline', true), 'E09');
  assert.equal(choose('light_decline', 'tease', false), 'E04');
  assert.equal(choose('tease', 'tease', false), 'E01');
  assert.equal(choose('care', 'tease', true), 'E10');
  assert.equal(choose('farewell', 'plain', true), 'N10');
});
test('v08の各表情、個別クリップ、モデル一式を確認する', () => {
  const asset = (f) => new URL('../../shino/assets/' + f, import.meta.url);
  for (const id of Object.keys(faces)) {
    const exp = JSON.parse(readFileSync(asset('rig/expressions/' + id + '.exp3.json'), 'utf8'));
    assert.equal(exp.Type, 'Live2D Expression');
  }
  for (const id of [...Object.keys(faces).slice(1), 'caught', 'idle', 'W01']) {
    assert.equal(readFileSync(asset('clips/' + id + '.mp4')).toString('ascii', 4, 8), 'ftyp');
  }
  for (const k of ['Shino_IdleRig.moc3', 'Shino_DeskIdle.motion3.json', 'Shino_Room.png', 'texture_00.png'])
    assert.ok(existsSync(asset('rig/' + k)));
});
