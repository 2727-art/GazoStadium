// Counts are authoritative only on the server. These lines are local stage directions,
// never sent back as user input or model conversation history.
export function quotaLabel({ left, personalLeft }) {
  if (!Number.isInteger(left) || left > 5 || left < 0) return '';
  const shared = left < personalLeft;
  if (!left) return shared ? '全体枠終了' : '本日終了';
  return (shared ? '全体であと' : 'あと') + left + '通';
}

export function quotaAside(data, restrained, waiting) {
  const { left, personalLeft, cue } = data;
  if (data.counted !== true || data.notice || data.ended || left !== personalLeft ||
      ['decline', 'light_decline', 'farewell'].includes(cue)) return null;

  // 疲れているとき、からかいを断られたときには、返事を急かさない。
  const quiet = restrained || data.noTeasing || cue === 'care';
  switch (personalLeft) {
    case 5:
      return quiet
        ? { line: '日誌はあとで。今は、聞いています。', motion: 'E03' }
        : { line: 'あら、もうこんな時間。日誌、ちっとも進みませんね。', motion: 'W01' };
    case 1:
      return quiet
        ? { line: 'あとひと言。急がなくていいですよ。', motion: 'E03' }
        : { line: '最後のひと言。……長くても、ひと言に数えますよ。', motion: 'N03' };
    case 0:
      if (quiet) return { line: '今日はここまで。お話、聞かせてくださってありがとう。', motion: 'N06' };
      if (waiting) return { line: '今日はここまで。出番が来たら、いってらっしゃい。', motion: 'N10' };
      return { line: '今日はここまで。また明日。……私の機嫌がよければ、ね。', motion: 'N10' };
    default:
      return null;
  }
}
