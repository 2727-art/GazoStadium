"use strict";

// Keep the entire progression in the trusted service. The shared combat engine
// receives just the power and fixed abilities earned by the current instance.
const pieces={
  weapon:{power:[1,2,3,4,5,7,8,10,15,22,35],
    pierce:[5,7,10,15,20,30],critRate:[0,0,0,0,10,15],multiHit:[0,0,0,0,0,20]},
  shield:{power:[0,1,2,3,4,5,7,9,12,17,26],
    blockRate:[4,6,8,11,15,20],blockHeal:[0,0,1,2,3,5]},
  head:{power:[0,2,3,5,7,9,12,16,23,34,50],
    assistRate:[3,5,7,10,14,20],allyPower:[0,0,5,12,25,40]},
  body:{power:[0,1,2,3,4,5,6,8,11,16,24],
    heavyResist:[5,7,10,15,22,30],magicResist:[5,7,10,15,22,30],poisonResist:[0,0,15,25,40,60]},
  arms:{power:[0,1,2,3,4,5,6,7,10,14,20],
    critDamage:[10,15,20,30,45,60],extraAction:[0,0,3,6,10,18]},
  legs:{power:[0,1,2,3,5,7,9,12,17,26,40],
    dodge:[1,2,3,5,8,12],victoryHeal:[0,0,2,4,7,12]},
};

function makeNamelessGear(slot,level,inscription="") {
  if(!Object.hasOwn(pieces,slot) || !Number.isSafeInteger(level) || level<0 || level>=pieces[slot].power.length)
    throw new RangeError("無名の装備を確認できません。");
  const {power,...traits}=pieces[slot], gearId=slot+"-nameless";
  const abilities=[];
  for(const [id,values] of Object.entries(traits)) {
    const value=values[level-5];
    if(value)abilities.push({id,value});
  }
  return {id:gearId,gearId,level,abilities,nameless:{power:power[level],...(inscription && {inscription})}};
}

function applyNamelessSet(loadout) {
  const worn=[];
  for(const slot of Object.keys(pieces)) {
    const item=loadout[slot];
    if(item?.gearId===slot+"-nameless" && item.nameless)worn.push(item);
  }
  // The second, fourth and sixth highest levels are the highest thresholds
  // satisfied independently. No ring is inherited from a saved or preview kit.
  const levels=worn.map(item=>item.level).sort((a,b)=>b-a);
  const tier=level=>level>=10?3:level>=8?2:level>=5?1:0;
  const hp=10*tier(levels[1]), combat=4*tier(levels[3]), judgment=[0,25,60,100][tier(levels[5])];
  const rings={...(hp && {hp}),...(combat && {combat}),...(judgment && {judgment,interval:3,title:"無名の審判"})};
  for(const item of worn) {
    if(hp)item.nameless.rings=rings;
    else delete item.nameless.rings;
  }
  return loadout;
}

module.exports={makeNamelessGear,applyNamelessSet};
