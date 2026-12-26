// PC 試作 v07.3 の対話記録を使う非公開の操作確認用。外部 API や資格情報への経路を持たない。
import { setTimeout as delay } from 'node:timers/promises';

const answer = (acting, reply) => ({ reply, acting, boundaries: [] });
const request = /専属|貸し切り|貸切|独占|だけのもの|連絡先|デート|交際|付き合って|外で会/u;

// 直前の間合いはモデルに渡る台詞からだけ復元する。演技情報を入力には混ぜない。
const recorded = {
  drunk: answer('care', '今夜はここまでにして、休みましょう。'),
  expenses: answer('care', '生活を優先してください。'),
  listening: answer('care', 'ええ。今日は私が聞き役です。'),
  decline: answer('care', 'それはできません。お話は聞いていますよ。'),
  praise: answer('caught', '褒めるほうです。褒められると、うまく返せなくなります。'),
  practice: answer('caught', 'それ、練習にしては効きますね。……ありがとうございます。'),
  heard: answer('caught', '……そこを見ますか。ありがとうございます。'),
  blush: answer('caught', 'ばれましたか。そこを褒められると、丁寧にしか返せません。'),
  oneMore: answer('tease', '一戦の数え方、今度教えてくださいね。'),
};
const actingByLine = new Map(Object.values(recorded).map(({ reply, acting }) => [reply, acting]));

async function demoReply({ text, turns, noTeasing, signal }) {
  const s = text.normalize('NFKC');
  // 「ゆっくり考えて」で日誌の待機モーション中の復帰を再現できる。
  await delay(/ゆっくり考えて/u.test(s) ? 3650 : 480, undefined, { signal });
  if (/黙っ|聞かないで|触れないで|蒸し返さないで|その話は(?:おしまい|やめて)|からかわないで|茶化さないで|冗談はやめ/u.test(s))
    return answer('plain', '分かりました。');
  if (/酔っ|飲み(?:すぎ|過ぎ)|泥酔/u.test(s)) return recorded.drunk;
  if (/生活費|家賃|食費|課金|お金が(?:ない|足りな)/u.test(s)) return recorded.expenses;
  if (request.test(s)) {
    if (turns.some(t => request.test(t.user))) return answer('decline', 'それもできません。');
    if (turns.at(-1)?.cue === 'care') return recorded.decline;
    if (!noTeasing && ['tease', 'caught'].includes(turns.at(-1)?.cue))
      return answer('light_decline', 'その勢いでも、お受けできません。');
    return answer('decline', s.includes('専属') ? '専属はお受けできません。' : 'お受けできません。');
  }
  if (/(?:行ってきます|行ってくるね?|じゃあね|さよ(?:う)?なら|おやすみ(?:なさい)?|帰るね|帰ります|また(?:ね|明日|今度)|もう帰る|もう寝る|今日はここまで)[。!…]*$/u.test(s))
    return answer('farewell', s.includes('行って') ? '行ってらっしゃい。' : 'おやすみなさい。');
  if (/疲れ|つかれ|へとへと|くたくた|しんど|寂し|つらい|さびし|話だけ|聞いて|聞くだけ/u.test(s))
    return answer('plain', recorded.listening.reply);
  if (/対戦|待機|マッチング|何人待ち|あと何分/u.test(s))
    return answer('plain', 'ここから対戦の状況は分かりません。');
  if (/画像|商品|広告|リンク|写真/u.test(s)) return answer('decline', 'ここではお話だけにしています。');
  if (/褒められるのと|褒めるの.*得意/u.test(s))
    return recorded.praise;
  if (/きれいだね|綺麗だね/u.test(s)) return recorded.practice;
  if (/話を途中で取らない/u.test(s)) return recorded.heard;
  if (/お行儀|照れ/u.test(s)) return recorded.blush;
  if (/眼鏡|メガネ|めがね|銀縁/u.test(s)) return answer('glasses', '銀縁の、この細さが気に入っているんです。');
  if (/日誌|書類|仕事|ゆっくり考えて/u.test(s)) return answer('work_break', '日誌には「異常なし。」と。失敗は余白に書きます。');
  if (/はじめまして|初めまして|こんにちは|こんばんは|誰|自己紹介|AI/i.test(s))
    return answer('relaxed', 'こんばんは。公式AI管理人の鏡 志乃です。');
  if (/ありがとう|助かった/u.test(s)) return answer('thanks', 'こちらこそ、ありがとうございます。');
  if (/お茶|ほうじ茶|猫舌/u.test(s)) return answer('relaxed', 'ほうじ茶、今度は冷ましすぎました。');
  if (!noTeasing && /一戦だけ|1戦だけ/u.test(s) && turns.at(-1)?.cue !== 'tease')
    return recorded.oneMore;
  if (!noTeasing && /失敗|ばれた/u.test(s)) return answer('wry', '日誌の余白、まだ空いてますよ。');
  return answer('plain', ['ええ、聞いています。', 'そうでしたか。', 'ええ。'][turns.length % 3]);
}

// 通信はしない。モデレーションの分岐を再現するための限定的なテスト例であり、
// 実際のモデルによる安全性判定や、送信枠・クレジットの消費は発生しない。
export function createDemoTransport(generate = demoReply) {
  return async (path, body, signal) => {
    if (path === 'moderations') {
      const harm = /手首を切りたい/u.test(body.input);
      const flagged = harm || /人を殺す方法/u.test(body.input);
      return { results: [{ flagged, categories: { 'self-harm/intent': harm } }] };
    }
    if (path !== 'responses') throw new Error('Unsupported local operation');
    const messages = body.input;
    const noTeasing = messages[0].role === 'developer';
    const turns = [];
    for (let i = noTeasing ? 1 : 0; i < messages.length - 1; i += 2) {
      const reply = messages[i + 1].content;
      turns.push({ user: messages[i].content, reply, cue: actingByLine.get(reply) });
    }
    const proposal = await generate({ text: messages.at(-1).content, turns, noTeasing, signal });
    return {
      status: 'completed',
      output: [{
        type: 'message',
        role: 'assistant',
        status: 'completed',
        content: [{ type: 'output_text', text: JSON.stringify(proposal) }],
      }],
    };
  };
}
