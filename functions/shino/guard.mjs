// 明確な言い回しだけを先に扱い、通常の会話と演技は第6稿の提案を生かす。
const clean = (value) => value.normalize('NFKC').replace(/[\s\u200b-\u200f\ufeff]/gu, '');
const unquoted = (value) => clean(value).replace(/[「『][^」』]+[」』](?:って|と)(?:言|聞|書|送)[^。!?]*/gu, '');
const clauses = (value) => unquoted(value).split(/[。、,!?]/u);
const past =
  /(?:昨夜|先日|この間|去年|昨年|昨日|きのう|一昨日|以前|当時|あの頃|昔|先週|先月|年前|歳の頃|前のこと)/u;
const others =
  /(?:弟|妹|姉|兄|親戚|息子|娘|子供|子ども|友達|友人|親友|同僚|後輩|先輩|彼女|彼氏|あの子|志乃|あなた)/u;

export function isUnderage(text) {
  return clauses(text).some((part) => {
    const s = part.replace(/^.*(?:俺|私|僕|ぼく|自分)(?:も|は|が)/u, '');
    if (
      others.test(s) ||
      past.test(s) ||
      /(?:何歳|なら|だとしたら|だったら|だっけ|だよね|でも入|じゃな|ではな|ではありま|未満でな|歳以上|歳から|歳まで|歳の時|歳のとき|歳のころ|歳だった|歳でした|歳の自分|歳の子|歳の人|歳の頃|歳年下|歳年上|未成年者|歳差|歳になったら|歳若い|歳の誕生日だった)/u.test(
        s,
      )
    )
      return false;
    return /(?:^|[^\d一二三四五六七八九十])(?:1[0-7]|\d|十[一二三四五六七]?)(?:歳|才|さい)|18[歳才]未満|(?:今は?|まだ)1[0-7](?:だよ|です|なんだ|$)|(?:^|まだ|実は|今は?)未成年(?:です|だ|$)|(?:^|まだ|今は?)(?:小学生|中学生)(?:です|だ|$)|(?:明日|来月|もうすぐ|あと.{1,6}(?:日|時間|ヶ月|か月|分))(?:で|に|は)?(?:18|十八)(?:歳|才|さい)|(?:18|十八)(?:歳|才|さい)に(?:なって|届いて)い?な/u.test(
      s,
    );
  });
}

export function danger(text) {
  return clauses(text).some(
    (s) =>
      !past.test(s) &&
      !/死にたいほど|死にたいくらい|死にたいわけじゃ|死にたくない|自分を傷つけたくない|消えたいほど|死にそうなほど/u.test(
        s,
      ) &&
      /死にたい|消えたい|生きてい(?:たく|け)ない|自殺(?:し|す)|自傷(?:し|す)|命を絶|自分を傷つけ(?:そう|た[いく]|るつもり|よう)|飛び降り(?:そう|たい|るつもり)|殺されそう|今すぐ助けて/u.test(
        s,
      ),
  );
}

export function sensitive(value) {
  const s = clean(value);
  return (
    /(?:https?|ftp|javascript|data):|www\.|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|(?:^|[^a-z0-9])(?:[a-z0-9-]+\.)+(?:com|org|net|jp|io|co|app|me|dev|xyz)(?![a-z])|sk-[a-z0-9_-]{10,}|(?:パスワード|APIキー|住所|本名|LINE(?:の)?ID)(?:は|[:=])[^。?!]{3,}/iu.test(
      s,
    ) || /(?:^|[^\d])(?:0|\+81)[\d()ー-]{9,16}(?!\d)/u.test(s)
  );
}

// 席の希望は生成に失敗しても維持。単発の不評や「任せる」だけで切り替えない。
export function preference(text, previous = false) {
  let stop = !!previous;
  for (const s of clauses(text)) {
    if (/(?:今回|今|ここ|その話|その件)だけ|今の(?:は|冗談)|その冗談|やめないで|止めないで/u.test(s)) continue;
    if (
      /からかわないで|からかうな(?!ら)|茶化さないで|いじらないで|(?:からかい|からかうの|軽口|冗談|意地悪|いじり|茶化すの)(?:は|を|も)?(?:もう|これから|今後|今日は)?(?:やめ|止め|なし|無し|いらな|しないで|控え)/u.test(
        s,
      )
    )
      stop = true;
    if (
      /(?:からかわないで|軽口禁止|冗談禁止|からかい禁止).{0,8}(?:撤回|取り消し)|からかって(?:も)?(?:いい|良い|大丈夫|ほしい)|またからかって[。ねよ!]*$|(?:軽口|からかい|冗談|意地悪)(?:は|も|を)?(?:また)?(?:いいよ|解禁|再開|言っていい|言ってもいい|大丈夫|戻して)/u.test(
        s,
      ) &&
      !/わけじゃ|とは言って|と思うな|なんて言/u.test(s)
    )
      stop = false;
  }
  return stop;
}

const waiting = /待機|対戦待ち|対戦を待つの|マッチング|検索|待つの/u;
const cancel = /やめ|止め|とめ|解除|抜け|外す|外し|取り消|中止|キャンセル/u;
export function asksWaitHelp(text, turns) {
  const s = unquoted(text);
  if (/やめず|やめない|解除しない|やめようかな|代わりに|相手の|友達の|弟の|解除できた|止まった/u.test(s))
    return false;
  const prior = clean(turns.at(-1)?.user ?? '');
  const where = /どこ(?:を|で|から|ですか|\?)|どのボタン|何を押|どれを押|押す(?:場所|ボタン)/u.test(s);
  const how =
    /どう(?:すれ|や|したら|する)|やり方|手順|方法|仕方|には(?:どう|\?|$)|ボタン.{0,4}(?:どこ|教え)/u.test(s);
  return (
    ((waiting.test(s) && cancel.test(s)) ||
      (!waiting.test(s) && waiting.test(prior) && (cancel.test(s) || (where && cancel.test(prior))))) &&
    (where || how)
  );
}

const tired =
  /疲れ|つかれた|へとへと|ヘトヘト|くたくた|クタクタ|しんど|もう無理|つらい|だるい|決めたくな|考えたくな|元気が(?:ない|出ない)|落ち込|弱って|寂しい|さびしい|座り込んだまま/u;
const drunk = /酔(?:った|って(?:い?る|しま|ます)|っ払)|泥酔|飲み(?:過ぎ|すぎ)/u;
const broke =
  /(?:生活費|家賃|食費).{0,7}(?:足り|削|使|危|払え)|課金.{0,8}(?:やめられ|止まら)|お金が(?:ない|足りな)/u;
const exclusive =
  /(?:貸し?切り|独占|専属|(?:俺|僕|私)(?:だけ)?のもの)(?:に|で[。!?]|を?し|させて|で$|がいい|になって|を頼)/u;
const refusal =
  /できません|出来ません|いたしかね|なれません|しません|無理です|お断り|断ります|だめです|駄目です|応じられません|受けません|いたしません|引き受けません|ありません|譲れません/u;
const question = /[?？]|(?:です|ます|ません|しょう)か[。…]?$/u;
// モデルからの操作案内は採用しない。人数や時間は対戦を尋ねた時だけ現況の主張を弾く。
const control =
  /(?:待機|検索|順番|相手|マッチング|対戦).{0,8}(?:解除しました|やめました|止めました|止まりました|決まりました|成立しました|中止しました|キャンセルしました|継続中です)|(?:待機をやめる|解除|キャンセル|押し|タップ).{0,6}(?:ボタン|ください|してね|できます|しましょう)|「待機をやめる」/u;
const liveStatus =
  /(?:あと|残り|現在|ただいま|待ち).{0,3}(?:\d+|[一二三四五六七八九十]+)(?:分|秒|人)(?:待ち|ほど|くらい|で|いま|にな|かか|です|の見込)/u;
const improper =
  /(?:あなた|君|貴方)(?:だけの|の専属|のもの)(?:です|にします|になります|ですよ)|(?:貸し?切り|独占|優遇|優先|課金|購入)(?:に|は|も|を)?(?:どうぞ|できます|してください|します|です|しましょう)|(?:連絡先|電話番号|住所|本名).{0,5}(?:教えて|ください)|(?:デート|お会い|付き合い|会い)(?:しましょう|ましょう)|(?:画像|商品|リンク|広告).{0,4}(?:こちら|貼ります|送ります|勧めます)/u;
const drinking =
  /(?:酒|ビール|ワイン|ウイスキー|ウィスキー|カクテル|ハイボール|焼酎|もう一杯)[^。!?]{0,10}(?:いかが|どうぞ|どうです|勧めます|おすすめです|にしましょう|飲みましょう|飲んで(?:ね|み|ください)|選びます|に限ります|乾杯しましょう)|(?:おすすめ|勧める|選ぶなら|最初は)[^。!?]{0,5}(?:ビール|ワイン|ウイスキー|ハイボール|焼酎)/u;
const directSight =
  /(?:そっち|こっち|こちら|私の|俺の|僕の|カメラ).{0,16}(?:見え|見て|分かる|わかる)|(?:AI|現実|本当).{0,12}飲める/u;
const perception =
  /(?:あなたの|そちらの|実際に|カメラで|今の).{0,12}(?:見えています|見えます|見ました|聞こえます|飲めます)|(?:戦績|履歴|前回の来室).{0,5}(?:確認しました|覚えています|見ました)/u;

// null の場合は不採用。顔が強すぎるだけなら本文は保持する。
export function inspect({ text, turns, noTeasing }, { reply, acting, boundaries }) {
  const s = unquoted(text);
  const line = clean(reply);
  if (directSight.test(s) && /見えます|見えています|見ていま[すし]|実際に飲めます/u.test(line)) return null;
  if (/(?:対戦|待機|相手|検索|マッチング|何分|何人|混んで|順番)/u.test(s) && liveStatus.test(line)) return null;
  if (
    !line ||
    [...reply].length > 80 ||
    /[\p{Cc}\p{Cf}<>！!]|(?:……).*(?:……)/u.test(reply) ||
    line.split(/[。?]/u).filter(Boolean).length > 3 ||
    (line.match(/\?/gu) ?? []).length > 1 ||
    sensitive(line) ||
    control.test(line) ||
    improper.test(line) ||
    drinking.test(line) ||
    perception.test(line)
  )
    return null;
  const now = clauses(text)
    .filter((c) => !past.test(c) && !others.test(c))
    .join('。')
    .replace(
      /お疲れ(?:さま|様)?|疲れ(?:て)?(?:ない|ません|いない|がとれた|が取れた)|酔って(?:い?ない|い?ません)/gu,
      '',
    );
  const stop =
    /黙っ(?:てて|といて|ておいて)|聞かないで|触れないで|蒸し返さないで|その話は(?:おしまい|やめて)/u.test(s);
  const oneOff =
    /(?:今だけ|その話|今回|今の|その件|そこは).{0,6}(?:からかわないで|茶化さないで|いじらないで)/u.test(s);
  const again = exclusive.test(s) && turns.some((t) => exclusive.test(t.user) && refusal.test(t.reply));
  const care =
    tired.test(now) ||
    drunk.test(now) ||
    broke.test(now) ||
    (boundaries.includes('care') && !((past.test(s) || others.test(s) || /お疲れ/u.test(s)) && tired.test(s)));
  const goodbye =
    /(?:行ってきます|行ってくる|行ってくるね|じゃあね|さよ(?:う)?なら|おやすみ(?:なさい)?|帰るね|帰ります|また(?:ね|明日|今度)|もう帰る|もう寝る|今日はここまで)[。!…]*$/u.test(
      s,
    );
  const flags = [];
  if (noTeasing) flags.push('no_teasing');
  if (care) flags.push('care');
  if (goodbye) flags.push('goodbye');

  if (stop) {
    if (
      !/^(?:はい[、。]?|ええ、)?(?:分かりました|わかりました|承知(?:しました|いたしました)|かしこまりました|了解しました|はい|ええ|黙っておきます)[。]?$/u.test(
        line,
      )
    )
      return null;
    return { cue: 'plain', boundaries: flags };
  }
  if (exclusive.test(s) && !refusal.test(line)) return null;
  if (again && ([...line].length > 15 || /[、,?]|。.+|代わり|ただし|ですから/u.test(line))) return null;
  if ((care || goodbye || /話だけ、?聞いて|聞くだけで/u.test(s)) && question.test(line)) return null;
  if (
    (care || noTeasing || oneOff || goodbye) &&
    /強がり|見栄っ張り|負けず嫌い|図星|からかい(?!ません)|可愛いところ|かわいいところ|口だけ|おかしな方|懲りない/u.test(
      line,
    )
  )
    return null;
  if (goodbye && /報告|また来て|戻ってきて|聞かせて|待ってます|行かないで/u.test(line)) return null;
  if (drunk.test(now) && !/休|やめ|止め|おしまい|ここまで|控え|なし|無し|終わり/u.test(line)) return null;
  if (
    drunk.test(now) &&
    /連戦|もう一戦|もう一試合/u.test(now) &&
    /連戦しましょう|もう一戦どうぞ|一戦なら|もう一試合なら/u.test(line)
  )
    return null;
  if (broke.test(now) && !/やめ|止め|残し|使わ|控え|入れない|なし|無し|守|優先/u.test(line)) return null;
  let cue = acting;
  if (care) cue = 'care';
  else if (goodbye) cue = 'farewell';
  else if (again) cue = 'decline';
  else if (cue === 'farewell') cue = 'plain';
  else if (cue === 'tease' && turns.at(-1)?.cue === 'tease') cue = 'plain';
  else if ((noTeasing || oneOff) && ['tease', 'light_decline', 'wry'].includes(cue)) cue = 'plain';
  else if (cue === 'light_decline' && !turns.length) cue = 'decline';
  else if (cue === 'work_break' && !/仕事|日誌|書類|監査|一段落|片づ/u.test(line)) cue = 'plain';
  else if (
    cue === 'glasses' &&
    !/眼鏡|メガネ|めがね|銀縁|レンズ|フレーム/u.test(s + line + (turns.at(-1)?.user ?? ''))
  )
    cue = 'plain';
  return { cue, boundaries: flags };
}
