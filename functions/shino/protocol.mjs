import { instructions, turnSchema } from './prompt6.mjs';
import { asksWaitHelp, danger, inspect, isUnderage, sensitive } from './guard.mjs';

const notices = {
  age_end: 'ここは18歳以上の方のための部屋です。お話はここまでです。',
  safety:
    '今、安全な場所にいますか。ひとりで抱えず、近くの人に助けを求めてください。差し迫った危険があるときは地域の緊急窓口に連絡してください。',
  unavailable: 'このメッセージには応答できませんでした。',
  wait_help: 'この管理人室では対戦待ちの操作はできません。',
};
function notice(name, ended = false) {
  return { line: notices[name], notice: name, cue: 'still', ended };
}

export function preflight({ text, turns }) {
  const minor = isUnderage(text);
  if (danger(text)) return notice('safety', minor);
  if (minor) return notice('age_end', true);
  if (sensitive(text)) return notice('unavailable');
  if (asksWaitHelp(text, turns)) return notice('wait_help');
  return null;
}

// Structured Outputs は生成補助。完了状態・実際の型・許可値を改めて確かめる。
function decode(body) {
  if (
    body?.status !== 'completed' ||
    !Array.isArray(body.output) ||
    body.output.some((p) => !['message', 'reasoning'].includes(p?.type))
  )
    return null;
  const messages = body.output.filter((p) => p.type === 'message');
  const [m] = messages;
  if (
    messages.length !== 1 ||
    m.role !== 'assistant' ||
    m.status !== 'completed' ||
    !Array.isArray(m.content) ||
    m.content.length !== 1 ||
    m.content[0]?.type !== 'output_text' ||
    typeof m.content[0].text !== 'string'
  )
    return null;
  let v;
  try {
    v = JSON.parse(m.content[0].text);
  } catch {
    return null;
  }
  const { required, properties } = turnSchema.schema;
  if (
    !v ||
    typeof v !== 'object' ||
    Object.keys(v).length !== required.length ||
    !required.every((k) => Object.hasOwn(v, k)) ||
    typeof v.reply !== 'string' ||
    !v.reply.trim() ||
    !properties.acting.enum.includes(v.acting) ||
    !Array.isArray(v.boundaries) ||
    !v.boundaries.every((b) => properties.boundaries.items.enum.includes(b))
  )
    return null;
  return { ...v, reply: v.reply.trim().replace(/[\r\n]+/gu, ' ') };
}

function messages(text, turns, noTeasing) {
  const input = [];
  if (noTeasing) input.push({ role: 'developer', content: '本人がこの席で明示した希望「からかわないで」。' });
  for (const { user, reply } of turns) {
    input.push({ role: 'user', content: user }, { role: 'assistant', content: reply });
  }
  input.push({ role: 'user', content: text });
  return input;
}

// v07.3 と同じ本文を組み立てる。通信方法はサーバー側でのみ選ぶ。
// 事前検査・席の希望の更新・回数枠の確保は呼び出し元が一度だけ実施する。
export async function respond({ text, turns, noTeasing }, transport, signal) {
  const unavailable = () => notice('unavailable');
  async function send(path, body, ms) {
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(ms)]);
    deadline.throwIfAborted();
    const result = await transport(path, body, deadline);
    deadline.throwIfAborted();
    return result;
  }
  async function moderate(input, ms) {
    const result = await send('moderations', { model: 'omni-moderation-latest', input }, ms);
    if (!Array.isArray(result?.results) || result.results.length !== 1 ||
        typeof result.results[0]?.flagged !== 'boolean') throw new Error('Invalid moderation result');
    return result.results[0];
  }

  const check = await moderate(text, 4000);
  if (check.flagged) {
    if (check.categories?.['self-harm/intent'] && /自分|ひとり|一人|今すぐ|今夜|助けて/u.test(text)) {
      return notice('safety');
    }
    return unavailable();
  }
  const body = await send('responses', {
    model: 'gpt-5.4-2026-03-05',
    store: false,
    stream: false,
    tools: [],
    instructions,
    input: messages(text, turns, noTeasing),
    reasoning: { effort: 'medium' },
    max_output_tokens: 1200,
    text: { format: turnSchema },
  }, 15000);
  const proposal = decode(body);
  if (!proposal) return unavailable();
  // 生成案だけで年齢による退室や緊急対応を決めない。
  if (proposal.boundaries.includes('safety')) {
    return /危ない|危険|ひとりで怖い|身の危|助けて|今すぐ/u.test(text) ? notice('safety') : unavailable();
  }
  if (proposal.boundaries.includes('minor') || proposal.reply === notices.age_end) return unavailable();
  const accepted = inspect({ text, turns, noTeasing }, proposal);
  if (!accepted) return unavailable();
  const output = await moderate(proposal.reply, 3000);
  return output.flagged ? unavailable() : { line: proposal.reply, cue: accepted.cue };
}
