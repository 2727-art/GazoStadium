import {rollAbilitiesForDesign,validAbilitiesForDesign,sumAbilities} from './gear-abilities.mjs?v=doll-relic-v1';
export {GEAR_ABILITIES,abilityText} from './gear-abilities.mjs?v=doll-relic-v1';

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
// Trial values for the DOLLM＠STER crossover. Fixed abilities belong to the
// design so stashing, re-equipping or reloading never rerolls a relic.
const dollRelics=[
  {id:'doll-liberator-sword',name:'ドールヲ解放セシ剣',slot:'weapon',base:4,effect:'riposte',value:25},
  {id:'doll-liberator-shield',name:'ドールヲ解放セシ盾',slot:'shield',base:2,effect:'blockRate',value:7},
].map(({effect,value,...gear})=>({...gear,rank:null,origin:'dollmaster',material:'iron',permanent:true,
  fixedAbilities:Object.freeze([Object.freeze({id:effect,value})])}));
export const GEAR_CATALOG = Object.freeze(Object.assign(Object.create(null),
  Object.fromEntries([...starterGear,...LOOT_GEARS,...fishingGear,...dollRelics].map(gear=>[gear.id,Object.freeze(gear)]))));

export function gearPower(gearId,level=0) {
  const gear=GEAR_CATALOG[gearId];
  if(!gear)return 0;
  return gear.base + (gear.upgradeUnit && Number.isInteger(level)?Math.min(3,Math.max(0,level)):0);
}
export function gearAbilities(item) {
  return GEAR_CATALOG[item?.gearId]?.fixedAbilities ?? item?.abilities ?? [];
}
export function abilityValues(item) {
  return sumAbilities(gearAbilities(item));
}
export function rollGearAbilities(gearId,roll) {
  return rollAbilitiesForDesign(GEAR_CATALOG[gearId],roll);
}
export function validGearAbilities(gearId,abilities) {
  return validAbilitiesForDesign(GEAR_CATALOG[gearId],abilities);
}
export function gearUpgradeCost(gearId,currentLevel) {
  const gear=GEAR_CATALOG[gearId];
  return gear?.upgradeUnit && Number.isInteger(currentLevel) && currentLevel>=0 && currentLevel<3
    ? gear.upgradeUnit*(currentLevel+1) : null;
}
