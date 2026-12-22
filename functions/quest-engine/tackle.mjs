// Shared by the guild, fishing controls and authoritative settlement.
export const RODS = [
  {rank:'初期', name:'竹の釣竿',     cost:0,  power:0,  relief:0},
  {rank:'R',    name:'樫の釣竿',     cost:2,  power:5,  relief:3},
  {rank:'SR',   name:'翡翠の釣竿',   cost:6,  power:10, relief:6},
  {rank:'SSR',  name:'龍鱗の釣竿',   cost:12, power:18, relief:10},
  {rank:'LR',   name:'太公望の釣竿', cost:22, power:30, relief:15},
];

export const BAIT_PACK = 10;
export const BAITS = {
  giant: {name:'巨魚の餌', cost:1, minLevel:1,  detail:'魚の大きさをもう一度抽選し、一番大きいサイズを採用。深みでは合計3回。'},
  rare:  {name:'幻魚の餌', cost:1, minLevel:2,  detail:'解禁済みの希少種の抽選の重みが2倍。急流の効果と重なります。'},
  gold:  {name:'黄金の餌', cost:2, minLevel:1,  detail:'金鱗の確率が通常は1%から11%に、金の波紋では25%から35%に上昇。'},
  dragon:{name:'海竜の餌', cost:3, minLevel:50, detail:'海竜との遭遇率が3倍。初討伐まで1/1,000、以降は1/4,000。'},
};

// The first seasonal visitor in the lake is unlocked at Lv.30. A river
// player on the classic pool can still exchange rare bait from Lv.2.
export const baitExchangeLevel=(key,lakeRules)=>lakeRules&&key==='rare'?30:BAITS[key].minLevel;

export const MAX_UPGRADE = 20;
export const UPGRADES = {
  power: {name:'剛力', step:1,   unit:'%',  detail:'巻く力が上がります。'},
  relief:{name:'柔軟', step:0.5, unit:'%',  detail:'長押し中の糸の張りが上がりにくくなります。'},
  quick: {name:'俊敏', step:5,   unit:'ms', detail:'見切りに成功する受付時間が延びます。'},
  time:  {name:'集中', step:0.1, unit:'秒', detail:'巻き取りの制限時間が延びます。'},
};

// Based on the current rank, before the upgrade.
export const upgradeCost = rank => 1 + Math.floor(rank/5);

export function rodStats(tackle) {
  const rod=RODS[tackle?.rod] ?? RODS[0];
  const levels=rod.rank==='LR' ? tackle.upgrades : null;
  const bonus=key=>(levels?.[key] ?? 0)*UPGRADES[key].step;
  return {power:rod.power+bonus('power'),relief:rod.relief+bonus('relief'),
    quick:bonus('quick'),time:Math.round(10*bonus('time'))/10};
}
