// Each range belongs to R, SR, SSR or LR, in that order. A missing range locks the ability.
const points=value=>'+'+value+'ポイント';
const flat=value=>'+'+value;
const increase=value=>'+'+value+'%';
const chance=value=>value+'%';
const reduction=value=>'−'+value+'%';
function define(slot,id,name,description,format,ranges,maxCopies=1) {
  return [id,{slot,name,description,format,ranges,maxCopies}];
}
export const GEAR_ABILITIES=Object.freeze(Object.fromEntries([
  define('weapon','attack','攻撃力アップ','通常攻撃の攻撃力が上がる。',flat,[[1,2],[2,3],[3,5],[5,7]]),
  define('weapon','critRate','会心率アップ','一撃ごとの会心率が上がる。',points,[[1,2],[2,3],[3,5],[5,7]]),
  define('weapon','critDamage','会心ダメージアップ','会心の一撃のダメージ倍率に加算する。',v=>'倍率 +'+(v/100).toFixed(2),[null,[15,22],[25,35],[40,50]]),
  define('weapon','pierce','防御貫通','敵の守備力の一部を無視する。',chance,[null,[10,16],[18,27],[28,40]]),
  define('weapon','poisonStrike','毒刃','通常攻撃時に確率で敵を毒にする。',chance,[null,[12,18],[20,26],[28,36]]),
  define('weapon','multiHit','連撃','枠ごとに追加の一撃を抽選する。各打で会心が出る。',chance,[null,null,[12,18],[20,25]],2),
  define('weapon','poisonBane','毒特効','毒の敵へのダメージが増える。',increase,[null,null,[20,30],[32,45]]),
  define('weapon','dragonBane','竜特効','飛竜・古竜の系統に与えるダメージが増える。',increase,[null,null,[22,32],[35,50]]),
  define('weapon','riposte','返し刃','盾受け成功後の次の通常攻撃が強くなる。',increase,[null,null,null,[30,45]]),
  define('weapon','lastStandAttack','背水の一撃','残りHPが3割以下のときに攻撃が強くなる。',increase,[null,null,null,[35,50]]),
  define('weapon','lifeSteal','ダメージ吸収','剣で削った敵のHPに応じて回復する。2枠付くと吸収率が合算される。',chance,[null,null,[5,8],[8,12]],2),
  define('shield','defense','守備力アップ','物理攻撃への守備力が上がる。',flat,[[1,2],[2,3],[3,5],[5,7]]),
  define('shield','blockRate','盾受け率アップ','敵の攻撃を自動で盾受けする確率が上がる。',points,[[2,4],[5,7],[8,10],[11,14]]),
  define('shield','blockPower','盾受け強化','盾受け成功時の軽減率が上がる。',points,[null,[10,16],[18,25],[27,35]]),
  define('shield','maxHp','最大HPアップ（固定）','装備中、最大HPに表示値を加える。装備しても現在HPは回復しない。',flat,[null,[3,6],[7,12],[13,18]]),
  define('shield','poisonResist','毒耐性','敵から毒を受ける確率が下がる。',reduction,[null,[15,25],[30,40],[45,60]]),
  define('shield','heavyResist','強打耐性','敵が予告してから放つ強打のダメージを軽減する。',reduction,[null,null,[15,22],[25,35]]),
  define('shield','magicResist','魔法耐性','魔法で受けるダメージを軽減する。',reduction,[null,null,[15,22],[25,35]]),
  define('shield','lastStandDefense','背水の守り','残りHPが3割以下のときに被ダメージを軽減する。',reduction,[null,null,[15,22],[25,35]]),
  define('shield','blockHeal','盾受け回復','盾受け成功時に最大HPに応じて回復する。',v=>'最大HPの'+v+'%',[null,null,null,[3,6]]),
  define('shield','endure','踏みとどまり','探索中に1回、致死ダメージを受けてもHP1で耐える。',()=>'探索中1回',[null,null,null,[1,1]]),
  define('shield','maxHpPercent','最大HPアップ（割合）','冒険者レベルで決まる基礎HPの一定割合を最大HPに加える。端数は切り捨て。装備しても現在HPは回復しない。',increase,[null,[5,7],[8,10],[11,15]]),
  define('wardrobe','victoryHeal','戦闘後回復','勝利後にHPを回復する。',flat,[]),
  define('wardrobe','escape','逃走率アップ','逃げる成功率が上がる。',points,[]),
  define('wardrobe','dodge','回避率アップ','敵の直接攻撃を回避する。毒の継続ダメージは対象外。',chance,[]),
  define('wardrobe','allyPower','なかまの威力','なかまの援護・反撃ダメージが増える。',increase,[]),
  define('wardrobe','chestChance','宝箱発見率','入った階に宝箱が出現する確率が上がる。',points,[]),
  define('wardrobe','criticalHeal','会心時のHP回復','会心の一撃が出るたびにHPを回復する。',flat,[]),
  define('wardrobe','assistRate','援護発動率','なかまの通常援護の発動率が上がる。',points,[]),
  define('wardrobe','survival','致死時の生存率','致死ダメージを受けたとき、確率でHP1で耐える。',chance,[]),
  define('wardrobe','finisher','瀕死の敵への威力','残りHPが3割以下の敵に剣で与えるダメージが増える。',increase,[]),
  define('wardrobe','reflect','被ダメージ反射','直接攻撃に耐えると、受けたダメージの一部を返す。',chance,[]),
  define('wardrobe','extraAction','再行動率','剣攻撃後、確率でもう一度剣を振る。再行動から再発動しない。',chance,[]),
]));

// Keep the old weapon/shield roll order and ranges independent of the six new slots.
const wardrobePools={
  head:['magicResist','critRate','allyPower','maxHp','poisonResist','defense'],
  body:['maxHp','defense','heavyResist','poisonResist','magicResist','dodge'],
  arms:['multiHit','critDamage','attack','critRate','pierce','allyPower'],
  legs:['dodge','victoryHeal','escape','chestChance','maxHp','defense'],
  weapon:['attack','critRate','lifeSteal','multiHit','critDamage','pierce'],
  shield:['blockRate','defense','heavyResist','maxHp','magicResist','poisonResist'],
};
const wardrobeRanges={
  maxHp:[8,18],attack:[3,7],defense:[3,7],critRate:[3,7],critDamage:[20,50],
  blockRate:[6,14],magicResist:[12,25],poisonResist:[20,60],victoryHeal:[1,4],
  multiHit:[8,18],lifeSteal:[6,12],heavyResist:[15,35],escape:[5,15],
  dodge:[1,5],allyPower:[8,20],chestChance:[3,8],pierce:[20,40],
  criticalHeal:[3,8,100],assistRate:[3,7,100],survival:[2,6,200],
  finisher:[10,25,200],reflect:[4,12,300],extraAction:[2,5,300],
};
const depthRates=[
  // Floor, total LR percentage, chance of optional abilities, maximum slots.
  [20,10,35,3],[50,12,50,3],[80,15,65,4],[100,18,80,4],
  [150,20,90,5],[200,25,100,5],[300,30,100,6],
];
export function gearDropRates(floor) {
  const row=depthRates.findLast(([from])=>floor>=from);
  if(!row)return {lr:floor>=6?Math.min(9,(floor-5)*.8):0,op:25,maxOps:3};
  const [,lr,op,maxOps]=row;
  return {lr,op,maxOps};
}
function wardrobePool(slot,floor) {
  const deep=Object.keys(wardrobeRanges).filter(id=>floor>=wardrobeRanges[id][2]);
  return [...wardrobePools[slot],...deep];
}
function rollWardrobe(design,roll,floor) {
  const rates=gearDropRates(floor);
  if(!design.unique && roll(100)>=rates.op)return [];
  const count=design.unique?rollRange(1,2,roll):rollRange(3,rates.maxOps,roll);
  const pool=wardrobePool(design.slot,floor);
  return Array.from({length:count},()=>{
    const [id]=pool.splice(roll(pool.length),1);
    const [min,max]=wardrobeRanges[id];
    return {id,value:rollRange(min,max,roll)};
  });
}
function validWardrobe(design,abilities,floor) {
  if(!Array.isArray(abilities) || !Number.isSafeInteger(floor) || floor<20)return false;
  if(design.unique ? abilities.length<1 || abilities.length>2 :
    abilities.length!==0 && (abilities.length<3 || abilities.length>gearDropRates(floor).maxOps))return false;
  const available=new Set(wardrobePool(design.slot,floor));
  for(const ability of abilities) {
    if(!available.delete(ability?.id))return false;
    const [min,max]=wardrobeRanges[ability.id];
    if(!Number.isSafeInteger(ability.value) || ability.value<min || ability.value>max)return false;
  }
  return true;
}

const tiers={
  R:{index:0,chance:3,min:1,max:1},
  SR:{index:1,chance:6,min:1,max:2},
  SSR:{index:2,chance:12,min:2,max:2},
  LR:{index:3,chance:25,min:3,max:3},
};
const noAbilities=Object.fromEntries(Object.keys(GEAR_ABILITIES).map(id=>[id,0]));
const rollRange=(min,max,roll)=>min===max?min:min+roll(max-min+1);

// Both lookups receive the equipment design from gear-catalog. Fishing rewards and
// purchases never use the dungeon roll, even when a fishing reward has a rank.
export function rollAbilitiesForDesign(design,roll,floor=20) {
  if(design?.origin==='wardrobe')return rollWardrobe(design,roll,floor);
  const tier=tiers[design?.rank];
  if(!tier || design.origin==='fishing' || roll(100)>=tier.chance)return [];
  const pool=Object.entries(GEAR_ABILITIES)
    .filter(([,ability])=>ability.slot===design.slot && ability.ranges[tier.index])
    .map(([id,ability])=>({id,remaining:ability.maxCopies}));
  const count=rollRange(tier.min,tier.max,roll), result=[];
  for(let i=0;i<count;i++) {
    const index=roll(pool.length), option=pool[index], id=option.id;
    option.remaining--;
    if(option.remaining===0)pool.splice(index,1);
    const [min,max]=GEAR_ABILITIES[id].ranges[tier.index];
    result.push({id,value:rollRange(min,max,roll)});
  }
  return result;
}

export function validAbilitiesForDesign(design,abilities,floor=300) {
  if(design?.origin==='wardrobe')return validWardrobe(design,abilities===undefined?[]:abilities,floor);
  if(abilities===undefined)return true;
  if(!Array.isArray(abilities))return false;
  if(abilities.length===0)return true;
  const tier=tiers[design?.rank];
  if(!tier || design.origin==='fishing' || abilities.length<tier.min || abilities.length>tier.max)return false;
  const copies=new Map();
  for(const entry of abilities) {
    if(typeof entry?.id!=='string' || !Object.hasOwn(GEAR_ABILITIES,entry.id))return false;
    const ability=GEAR_ABILITIES[entry.id], range=ability.ranges[tier.index];
    const count=(copies.get(entry.id) ?? 0)+1;
    if(count>ability.maxCopies || ability.slot!==design.slot || !range || !Number.isSafeInteger(entry.value) || entry.value<range[0] || entry.value>range[1])return false;
    copies.set(entry.id,count);
  }
  return true;
}

export function sumAbilities(abilities) {
  const values={...noAbilities};
  for(const {id,value} of abilities) {
    if(Object.hasOwn(values,id))values[id]+=value;
  }
  return values;
}
export function abilityValues(item) {
  return sumAbilities(item?.abilities ?? []);
}

export function abilityText({id,value}) {
  const ability=GEAR_ABILITIES[id];
  return ability.name+' '+ability.format(value);
}
