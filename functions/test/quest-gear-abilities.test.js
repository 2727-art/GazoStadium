"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const catalog=import("../quest-engine/gear-catalog.mjs");

const swords=["bronze-edge","crystal-rapier","ember-brand","star-ring"];
const shields=["oak-round","ore-kite","drake-scale","sun-disc"];
const chances=[3,6,12,25];
const minimum=[1,1,2,3],maximum=[1,2,2,3];

test("browser and server use the same eleven weapon and eleven shield abilities",async()=>{
  const {GEAR_ABILITIES,abilityValues}=await catalog;
  const file=dir=>fs.readFileSync(path.join(__dirname,dir,"gear-abilities.mjs"),"utf8").replaceAll("\r\n","\n");
  assert.equal(file("../quest-engine"),file("../../quest"));
  const defs=Object.values(GEAR_ABILITIES);
  assert.equal(defs.filter(a=>a.slot==="weapon" || a.slot==="shield").length,22);
  for(const slot of ["weapon","shield"]) {
    const pool=defs.filter(a=>a.slot===slot);
    assert.deepEqual([0,1,2,3].map(tier=>pool.filter(a=>a.ranges[tier]).length),slot==="weapon"?[2,5,9,11]:[2,6,9,11]);
  }
  assert.ok(Object.values(abilityValues()).every(value=>value===0));
});

test("ranked shields can roll flat and percentage HP together from SR, within their own ranges",async()=>{
  const {GEAR_ABILITIES,rollGearAbilities,validGearAbilities,abilityText}=await catalog;
  const flat=GEAR_ABILITIES.maxHp,percent=GEAR_ABILITIES.maxHpPercent;
  assert.deepEqual(flat.ranges,[null,[3,6],[7,12],[13,18]]);
  assert.deepEqual(percent.ranges,[null,[5,7],[8,10],[11,15]]);
  for(const tier of [1,2,3]) {
    const shield=shields[tier];
    const pool=Object.keys(GEAR_ABILITIES).filter(id=>GEAR_ABILITIES[id].slot==="shield" && GEAR_ABILITIES[id].ranges[tier]);
    const rolls=[0];
    if(tier===1)rolls.push(1); // Choose both slots on an SR shield.
    for(const id of ["maxHp","maxHpPercent",...(tier===3?["defense"]:[])]) {
      const index=pool.indexOf(id);
      assert.ok(index>=0);
      pool.splice(index,1);
      rolls.push(index,0);
    }
    const abilities=rollGearAbilities(shield,()=>rolls.shift());
    assert.deepEqual(rolls,[]);
    assert.deepEqual(abilities.slice(0,2),[{id:"maxHp",value:flat.ranges[tier][0]},{id:"maxHpPercent",value:percent.ranges[tier][0]}]);
    assert.ok(validGearAbilities(shield,abilities));
    assert.match(abilityText(abilities[1]),new RegExp("\\+"+percent.ranges[tier][0]+"%"));
    assert.ok(!validGearAbilities(swords[tier],abilities));
    for(const value of [percent.ranges[tier][0]-1,percent.ranges[tier][1]+1]) {
      assert.ok(!validGearAbilities(shield,abilities.map(a=>a.id==="maxHpPercent"?{...a,value}:a)));
    }
    assert.ok(!validGearAbilities(shield,[abilities[1],...abilities.slice(1)]));
  }
  assert.ok(!validGearAbilities(shields[0],[{id:"maxHpPercent",value:5}]));
});

test("each rank gates slot-specific affixes at the original probability and slot count",async()=>{
  const {rollGearAbilities,validGearAbilities,GEAR_ABILITIES,GEAR_CATALOG}=await catalog;
  for(const [index,chance] of chances.entries()) {
    for(const gearId of [swords[index],shields[index]]) {
      let enchanted=0;
      for(let die=0;die<100;die++) {
        let first=true;
        const chooseHigh=die%2===1;
        const roll=n=>{if(first){first=false;return die;}return chooseHigh?n-1:0;};
        const abilities=rollGearAbilities(gearId,roll);
        assert.ok(validGearAbilities(gearId,abilities));
        if(!abilities.length)continue;
        enchanted++;
        assert.equal(abilities.length,chooseHigh?maximum[index]:minimum[index]);
        for(const {id,value} of abilities) {
          const definition=GEAR_ABILITIES[id];
          assert.equal(definition.slot,GEAR_CATALOG[gearId].slot);
          const range=definition.ranges[index];
          assert.equal(value,chooseHigh?range[1]:range[0]);
        }
      }
      assert.equal(enchanted,chance);
    }
  }
  for(const id of ["wood-sword","iron-shield","pearl-shield","marlin-sword"]) {
    assert.deepEqual(rollGearAbilities(id,()=>assert.fail("non-dungeon gear consumed a roll")),[]);
  }
});

test("LR swords can roll either two multi-hit slots or two drain slots without biasing the eligible pool",async()=>{
  const {rollGearAbilities,validGearAbilities,abilityText,abilityValues}=await catalog;
  // The initial gate, followed by one uniform type choice and one value roll per slot.
  const build=(rolls,limits)=>{
    const observed=[];
    const result=rollGearAbilities("star-ring",n=>{observed.push(n);return rolls.shift();});
    assert.deepEqual(observed,limits);
    assert.deepEqual(rolls,[]);
    assert.ok(validGearAbilities("star-ring",result));
    return result;
  };
  const tripleStrike=build([0,5,0,5,5,9,4],[100,11,6,11,6,10,5]);
  assert.deepEqual(tripleStrike,[{id:"multiHit",value:20},{id:"multiHit",value:25},{id:"lifeSteal",value:12}]);
  const doubleDrain=build([0,5,5,10,0,10,4],[100,11,6,11,5,11,5]);
  assert.deepEqual(doubleDrain,[{id:"multiHit",value:25},{id:"lifeSteal",value:8},{id:"lifeSteal",value:12}]);
  assert.equal(abilityValues({abilities:doubleDrain}).lifeSteal,20);
  assert.match(abilityText(doubleDrain[2]),/ダメージ吸収.*12%/);
  const drain=doubleDrain[2],crit={id:"critRate",value:7};
  assert.ok(!validGearAbilities("star-ring",[drain,drain,drain]));
  assert.ok(!validGearAbilities("star-ring",[crit,crit,drain]));
  assert.ok(!validGearAbilities("star-ring",[crit,drain,{id:"lifeSteal",value:13}]));
  assert.ok(validGearAbilities("ember-brand",[{id:"lifeSteal",value:5},{id:"lifeSteal",value:8}]));
  assert.ok(!validGearAbilities("crystal-rapier",[{id:"lifeSteal",value:5}]));
  assert.ok(!validGearAbilities("drake-scale",[{id:"lifeSteal",value:5},{id:"lifeSteal",value:6}]));
});

test("a single LR sword can roll the three compatible critical abilities, retaining their distinct units",async()=>{
  const {rollGearAbilities,validGearAbilities,abilityValues,abilityText}=await catalog;
  const rolls=[0,5,5,1,2,1,10];
  const abilities=rollGearAbilities("star-ring",limit=>{
    const n=rolls.shift();assert.ok(n>=0 && n<limit);return n;
  });
  assert.deepEqual(rolls,[]);
  assert.deepEqual(abilities,[{id:"multiHit",value:25},{id:"critRate",value:7},{id:"critDamage",value:50}]);
  const item={gearId:"star-ring",level:0,abilities};
  const values=abilityValues(item);
  assert.equal(values.multiHit,25);assert.equal(values.critRate,7);assert.equal(values.critDamage,50);
  assert.deepEqual(abilityValues({...item,level:3}),values);
  assert.match(abilityText(abilities[2]),/倍率 \+0\.50/);
  assert.ok(validGearAbilities(item.gearId,abilities));
  assert.ok(validGearAbilities(item.gearId,undefined));
  assert.ok(!validGearAbilities("sun-disc",abilities));
  assert.ok(!validGearAbilities("marlin-sword",abilities));
  assert.ok(!validGearAbilities(item.gearId,[abilities[0],abilities[0],abilities[0]]));
  assert.ok(!validGearAbilities(item.gearId,[abilities[0],abilities[1],{id:"critDamage",value:999}]));
  assert.ok(!validGearAbilities("bronze-edge",[abilities[0]]));
});
