export const GRILL_CHARM_BATCH_LIMIT = 5;

export function campfireBatchLimit(equippedAccessories = []) {
  return equippedAccessories.includes('grill-charm') ? GRILL_CHARM_BATCH_LIMIT : 2;
}

// The optional last column restricts the drop, never where the item works.
const entries = [
  ['track-shell', '足跡の貝輪', 'R', '今いる階で直近8歩の足跡を残す。'],
  ['trophy-pin', '魚拓の留め針', 'R', '大物価格が付くサイズの魚を釣ると、自動で取り置きする。'],
  ['grill-charm', '炭火の串飾り', 'R', `焚き火で同じ魚種を一度に焼ける上限が2匹から${GRILL_CHARM_BATCH_LIMIT}匹に増える。`],
  ['tide-earring', '潮騒の耳飾り', 'SR', '魔物との遭遇まで残り3歩になると、潮の音と波紋で知らせる。'],
  ['scale-monocle', '銀鱗の片眼鏡', 'SR', '戦闘中、敵の次の行動とその次の行動が見える。'],
  ['skewer-brooch', '銀串のブローチ', 'SSR', '1探索に1回、戦闘中に1ターンを使って焼き魚を食べられる。'],
  ['ebb-bracelet', '引き潮の腕輪', 'SSR', '1探索に1回、戦闘の合間に今の階の到着地点へ戻れる。'],
  ['fisher-band', '漁師の腕輪', 'R', '釣りで得られる経験値が20%増える。', 0],
  ['bounty-earring', '豊漁の耳飾り', 'R', '釣り上げるたびに15%の確率で通常の餌を1個獲得。特殊餌でも有効。', 0],
  ['koi-necklace', '黄金鯉の首飾り', 'SR', '金鱗の確率が5ポイント上昇。通常の水面なら1%から6%に。', 2],
  ['whale-ring', '巨鯨の指輪', 'SR', '体長をもう一度抽選し、最大の値を採用。深みと巨魚の餌を合わせて最大4回。', 1],
  ['seeker-compass', '探求者の羅針盤', 'SR', '釣り図鑑で未発見の魚の抽選の重みが4倍。解放済みの魚が対象。', 2],
  ['ocean-band', '海神の腕輪', 'SSR', '釣りで得られる経験値が50%増える。漁師の腕輪と合わせて70%増加。', 0],
  ['dragon-jewel', '竜宮の勾玉', 'SSR', '金鱗の魚から得られる基本の釣り経験値が5から10に増える。', 2],
  ['abyss-orb', '深淵の宝玉', 'SSR', '10匹釣ると、次の魚の体長がその魚種の抽選範囲の上位10%に入る。', 1],
  ['taikobo-inro', '太公望の印籠', 'LR', '釣り図鑑で狙う魚を1種指定。その魚が生息する釣り場で抽選の重みが10倍。'],
  ['sea-crown', '海王の王冠', 'LR', '20匹釣ると海王の祝福が発動。次の魚は金鱗で、体長は抽選範囲の上位10%。'],
];

export const ACCESSORY_SLOTS = 3;
const fishingDesigns=entries.map(([id,name,rank,description,spot])=>[id,Object.freeze({
  id,name,rank,description,...(spot!==undefined?{spot}:{}),
  ...(rank==='SSR' || rank==='LR'?{permanent:true}:{}),
})]);
const pearl=Object.freeze({id:'leviathan-pearl',name:'海竜の真珠',rank:'ユニーク',permanent:true,
  description:'洞窟で1探索に1回、潮呼びで剣を振り、なかまの援護を確定させる。剣だけで倒したときは回数が残る。'});
export const ACCESSORIES = Object.freeze({...Object.fromEntries(fishingDesigns),[pearl.id]:pearl});

// Rank is rolled first, so the number of eligible designs never changes
// the total drop rate. A second, uniform draw only happens on a win.
export function rollAccessory(roll,spot,goldenWater=false) {
  const ticket=roll(100000);
  const lrTickets=spot===2 && goldenWater?6:2;
  if(ticket>=620+lrTickets)return null;
  const rank=ticket<500?'R':ticket<600?'SR':ticket<620?'SSR':'LR';
  return pickDesign(roll,spot,rank);
}

// Lake ranks occupy disjoint intervals. Locked ranks never turn into extra
// lower-rank tickets. Legacy lines and river fishing still use rollAccessory.
export function rollLakeAccessory(roll,spot,level,goldenBonus) {
  const ticket=roll(100000);
  if(ticket<500)return pickDesign(roll,spot,'R');
  if(ticket<650&&level>=10)return pickDesign(roll,spot,'SR');
  if(ticket<690&&level>=30)return pickDesign(roll,spot,'SSR');
  if(ticket<(spot===2&&goldenBonus?705:695)&&level>=50)return pickDesign(roll,spot,'LR');
  return null;
}

function pickDesign(roll,spot,rank) {
  const pool=fishingDesigns.filter(([,item])=>item.rank===rank && (item.spot===undefined || item.spot===spot));
  return pool[roll(pool.length)][0];
}
