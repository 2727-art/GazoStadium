export const GRILL_CHARM_BATCH_LIMIT = 5;

export function campfireBatchLimit(equippedAccessories = []) {
  return equippedAccessories.includes('grill-charm') ? GRILL_CHARM_BATCH_LIMIT : 2;
}

// Tickets are per successful catch. Each design of the same rank has the same weight.
const entries = [
  ['track-shell', '足跡の貝輪', 'R', 40, '今いる階で直近8歩の足跡を残す。'],
  ['trophy-pin', '魚拓の留め針', 'R', 40, '大物価格が付くサイズの魚を釣ると、自動で取り置きする。'],
  ['grill-charm', '炭火の串飾り', 'R', 40, `焚き火で同じ魚種を一度に焼ける上限が2匹から${GRILL_CHARM_BATCH_LIMIT}匹に増える。`],
  ['tide-earring', '潮騒の耳飾り', 'SR', 12, '魔物との遭遇まで残り3歩になると、潮の音と波紋で知らせる。'],
  ['scale-monocle', '銀鱗の片眼鏡', 'SR', 12, '戦闘中、敵の次の行動とその次の行動が見える。'],
  ['skewer-brooch', '銀串のブローチ', 'SSR', 3, '1探索に1回、戦闘中に1ターンを使って焼き魚を食べられる。'],
  ['ebb-bracelet', '引き潮の腕輪', 'SSR', 3, '1探索に1回、戦闘の合間に今の階の到着地点へ戻れる。'],
];

export const ACCESSORY_SLOTS = 3;
const fishingDesigns=entries.map(([id,name,rank,,description])=>[id,Object.freeze({id,name,rank,description})]);
const pearl=Object.freeze({id:'leviathan-pearl',name:'海竜の真珠',rank:'ユニーク',permanent:true,
  description:'洞窟で1探索に1回、潮呼びで剣を振り、なかまの援護を確定させる。剣だけで倒したときは回数が残る。'});
export const ACCESSORIES = Object.freeze({...Object.fromEntries(fishingDesigns),[pearl.id]:pearl});

export function rollAccessory(roll) {
  let ticket = roll(120000);
  for (const [id,,,weight] of entries) {
    if (ticket < weight) return id;
    ticket -= weight;
  }
  return null;
}
