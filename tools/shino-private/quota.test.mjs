import test from 'node:test';
import assert from 'node:assert/strict';
import { quotaAside, quotaLabel } from '../../shino/quota.js';
import { faces, gestures } from '../../shino/stage.js';

const paid = personalLeft => ({ personalLeft, left: personalLeft, counted: true, cue: 'plain' });

test('残数の少ない方を表示し、本人の35、39、40通目だけにひと言を添える', () => {
  for (let left = 0; left < 40; left++) {
    const data = paid(left);
    const aside = quotaAside(data);
    assert.equal(Boolean(aside), [5, 1, 0].includes(left));
    assert.equal(quotaLabel(data), left > 5 ? '' : left ? 'あと' + left + '通' : '本日終了');
    if (aside) assert.ok(gestures[aside.motion] || faces[aside.motion]);
    if (left >= 5) continue;
    const shared = { ...data, personalLeft: left + 1 };
    assert.match(quotaLabel(shared), /^全体/);
    assert.equal(quotaAside(shared), null);
  }
});

test('案内、終了、線引き、別れの返事や古い送信結果に台詞を足さない', () => {
  for (const left of [5, 1, 0]) {
    for (const change of [{ counted: false }, { counted: undefined }, { notice: 'safety' }, { ended: true },
      { cue: 'decline' }, { cue: 'light_decline' }, { cue: 'farewell' }, { left: 0, personalLeft: 5 }]) {
      assert.equal(quotaAside({ ...paid(left), ...change }), null);
    }
  }
});

test('聞き役に回るときには冗談を控え、待機中は相手探しを妨げない', () => {
  for (const left of [5, 1, 0]) {
    const turn = paid(left);
    const calm = quotaAside({ ...turn, cue: 'care' });
    assert.deepEqual(quotaAside({ ...turn, noTeasing: true }), calm);
    assert.deepEqual(quotaAside(turn, true, true), calm);
    assert.doesNotMatch(calm.line, /機嫌|試合|日誌、/);
    assert.notEqual(quotaAside(turn).line, calm.line);
  }
  assert.equal(quotaAside(paid(0), false, true).motion, 'N10');
  assert.match(quotaAside(paid(0), false, true).line, /出番/);
});
