import {rollAbilitiesForDesign,validAbilitiesForDesign,sumAbilities} from './gear-abilities.mjs?v=wardrobe-v1';
export {GEAR_ABILITIES,abilityText,gearDropRates} from './gear-abilities.mjs?v=wardrobe-v1';

export const RANKS = ['R', 'SR', 'SSR', 'LR'];
const tierDesigns = [
  [['bronze-edge','青銅の短剣'], ['hunting-saber','山刀'], ['oak-round','樫の丸盾'], ['rim-buckler','鉄縁の小盾']],
  [['crystal-rapier','水晶の細剣'], ['crescent-saber','三日月の曲剣'], ['silver-wing','銀翼の盾'], ['ore-kite','鉱石の角盾']],
  [['ember-brand','炎紋の大剣'], ['frost-fang','氷牙の双刃剣'], ['drake-scale','竜鱗の盾'], ['mirror-ice','氷鏡の盾']],
  [['star-ring','星環の剣'], ['dawn-brand','暁光の聖剣'], ['astral-crown','星冠の盾'], ['sun-disc','日輪の大盾']],
];
const starterGear = [
  {id:'wood-sword',name:'木の剣',slot:'weapon',material:'wood',base:2},
  {id:'iron-sword',name:'鉄の剣',slot:'weapon',material:'iron',base:4},
  {id:'wood-shield',name:'木の盾',slot:'shield',material:'wood',base:0},
  {id:'iron-shield',name:'鉄の盾',slot:'shield',material:'iron',base:1},
].map(gear=>({...gear,rank:null,upgradeUnit:gear.material==='wood'?20:30}));

export const LOOT_GEARS = tierDesigns.flatMap((designs,tier) =>
  designs.map(([id,name],index) => ({
    id,name,rank:RANKS[tier],slot:index<2?'weapon':'shield',
    material:'iron',base:index<2?3+tier:1+tier,upgradeUnit:[20,30,45,60][tier],
  }))
);
const fishingGear = [
  {id:'marlin-sword',name:'カジキの剣',slot:'weapon',rank:'SSR',base:5,upgradeUnit:45},
  {id:'pearl-shield',name:'真珠貝の盾',slot:'shield',rank:'SR',base:2,upgradeUnit:30},
].map(gear=>({...gear,origin:'fishing',material:'iron'}));
// Fixed abilities belong to the design so stashing, re-equipping or reloading never rerolls a relic.
const dollRelics=[
  {id:'doll-liberator-sword',name:'ドールヲ解放セシ剣',slot:'weapon',base:5,effect:'riposte',value:25},
  {id:'doll-liberator-shield',name:'ドールヲ解放セシ盾',slot:'shield',base:3,effect:'blockRate',value:7},
].map(({effect,value,...gear})=>({...gear,rank:null,origin:'dollmaster',material:'iron',permanent:true,
  fixedAbilities:Object.freeze([Object.freeze({id:effect,value})])}));
export const GEAR_SLOTS=Object.freeze(['weapon','shield','head','body','arms','legs']);
const wardrobeBase={weapon:9,shield:7,head:6,body:5,arms:3,legs:8};
const series={holy:'聖騎士',dragon:'黒竜',frost:'氷晶',flame:'紅蓮',moon:'月影',leaf:'翠嵐',star:'星詠み',beast:'神獣'};
const labels={
  head:['翼兜','角兜','結晶冠','炎冠','フード','狩人帽','とんがり帽','耳飾り'],
  body:['胸甲','竜鎧','氷鎧','戦鎧','外套','狩装束','長衣','毛皮鎧'],
  arms:['籠手','竜爪','腕輪','腕甲','手袋','手甲','長手袋','肉球手袋'],
  legs:['具足','脚甲','氷靴','脚甲','足袋','革靴','長靴','毛皮靴'],
  weapon:['聖剣','魔剣','細剣','大剣','曲剣','短剣','星剣','牙剣'],
  shield:['大盾','鱗盾','氷盾','円盾','月盾','木盾','星盾','守り盾'],
};
const uniqueGear=[
  ['weapon','blood','血喰いの魔剣','剣で与えたダメージの30%を吸収。薬草の回復量は半減する。'],
  ['weapon','twin','千刃の双剣','一撃の威力が65%になり、必ず2回攻撃する。'],
  ['shield','fudo','不動明王の盾','防御したとき、受けたダメージの200%を反射する。'],
  ['head','king','獣王の冠','なかまの通常援護の発動率が25%から50%になる。'],
  ['head','rage','狂戦士の兜','残りHPが30%以下のとき、攻撃力が80%上がる。'],
  ['body','phoenix','不死鳥の鎧','1回の探索につき一度だけ、最大HPの50%で復活する。'],
  ['arms','asura','修羅の籠手','連撃のたびに会心率が5ポイント上がる。戦闘終了で戻る。'],
  ['arms','gold','黄金の籠手','魔物の装備ドロップ率が1.5倍になる。攻撃力は10%下がる。'],
  ['legs','wind','疾風の脚甲','戦闘開始時、20%の確率で先制攻撃する。'],
  ['legs','ghost','亡霊の足袋','敵の直接攻撃を15%の確率で回避する。'],
];
function wardrobeGear(slot,style,name,description='') {
  return Object.freeze({id:slot+'-'+style,slot,style,name,description,unique:Boolean(description),
    rank:'LR',origin:'wardrobe',material:'iron',base:wardrobeBase[slot]});
}
export const WARDROBE_GEARS=Object.freeze([
  ...Object.entries(series).flatMap(([style,title],index)=>
    GEAR_SLOTS.map(slot=>wardrobeGear(slot,style,title+'の'+labels[slot][index]))),
  ...uniqueGear.map(entry=>wardrobeGear(...entry)),
]);

// Raid pieces are neither random drops nor wardrobe trial designs. Their current
// values travel with the owned instance, never as a public progression table.
const namelessGear=Object.entries({weapon:'剣',shield:'盾',head:'兜',body:'鎧',arms:'籠手',legs:'脚甲'})
  .map(([slot,label])=>({id:slot+'-nameless',slot,name:'無名の'+label,origin:'nameless',style:'nameless',
    material:'iron',rank:null,permanent:true,base:0}));
export const GEAR_CATALOG = Object.freeze(Object.assign(Object.create(null),
  Object.fromEntries([...starterGear,...LOOT_GEARS,...fishingGear,...dollRelics,...WARDROBE_GEARS,...namelessGear].map(gear=>[gear.id,Object.freeze(gear)]))));

export function gearPower(gearId,level=0) {
  const gear=GEAR_CATALOG[gearId];
  if(!gear)return 0;
  return gear.base + (gear.upgradeUnit && Number.isInteger(level)?Math.min(3,Math.max(0,level)):0);
}
export function equippedPower(item) {
  return GEAR_CATALOG[item?.gearId]?.origin==='nameless' ? item.nameless?.power ?? 0 : gearPower(item?.gearId,item?.level);
}
export function gearAbilities(item) {
  return GEAR_CATALOG[item?.gearId]?.fixedAbilities ?? item?.abilities ?? [];
}
export function abilityValues(item) {
  return sumAbilities(gearAbilities(item));
}
// Only the actual loadout contributes. Appearance overrides never reach this function.
export function loadoutEffects(loadout) {
  const abilities=GEAR_SLOTS.flatMap(slot=>gearAbilities(loadout?.[slot]));
  const effects=sumAbilities(abilities);
  effects.multiHitRates=abilities.filter(({id})=>id==='multiHit').map(({value})=>value);
  let rings;
  for(const slot of GEAR_SLOTS) {
    const item=loadout?.[slot],design=GEAR_CATALOG[item?.gearId];
    if(design?.origin==='nameless')rings ??= item.nameless?.rings;
    else if(design?.origin!=='wardrobe')continue;
    if(slot==='head' || slot==='legs')effects.maxHp+=equippedPower(item);
    if(slot==='body')effects.defense+=equippedPower(item);
    if(slot==='arms')effects.attack+=equippedPower(item);
    if(design.unique)effects[design.style]=true;
  }
  // All worn pieces carry the same server-calculated set. Apply it only once.
  if(rings) {
    effects.maxHp+=rings.hp ?? 0;
    effects.attack+=rings.combat ?? 0;
    effects.defense+=rings.combat ?? 0;
    if(rings.judgment)effects.judgment={percent:rings.judgment,interval:rings.interval,title:rings.title};
  }
  if(effects.blood)effects.lifeSteal+=30;
  if(effects.king)effects.assistRate+=25;
  if(effects.ghost)effects.dodge+=15;
  return effects;
}
export function rollGearAbilities(gearId,roll,floor) {
  return rollAbilitiesForDesign(GEAR_CATALOG[gearId],roll,floor);
}
export function validGearAbilities(gearId,abilities,floor) {
  return validAbilitiesForDesign(GEAR_CATALOG[gearId],abilities,floor);
}
export function gearUpgradeCost(gearId,currentLevel) {
  const gear=GEAR_CATALOG[gearId];
  return gear?.upgradeUnit && Number.isInteger(currentLevel) && currentLevel>=0 && currentLevel<3
    ? gear.upgradeUnit*(currentLevel+1) : null;
}
