"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const core=require("../quest-engine/game-core.mjs");
const catalog=require("../quest-engine/gear-catalog.mjs");
const {createEncounter}=require("../quest-engine/dungeon-battle.mjs");
const {createQuestRules}=require("../quest-expedition");
const rules=createQuestRules(core,catalog,Error);
const blocked=/failed-precondition/;
const bad=/invalid-argument/;

function traveler(){
  const state=rules.load({},false,{});
  const act=(action,fields={})=>{
    const requestId=randomUUID();
    return rules.apply(state,rules.parse({action,requestId,...fields}),
      {requestId,now:0,receivedAt:0,seed:15,balance:500}).event;
  };
  const turn=(action,fields)=>act(action,{runId:state.run.id,revision:state.run.revision,...fields});
  const reload=(fields={})=>rules.load(structuredClone({...state,equipmentVersion:1,...fields}),false,{});
  const equip=item=>act("equipGear",{itemId:item.id});
  const dress=(skins,hideHead=false,effects=true)=>act("setWardrobe",{skins,hideHead,effects});
  const bringBack=()=>{
    state.inventory.scroll++;
    act("startRun");
    return turn("use",{item:"scroll"});
  };
  return {state,act,turn,reload,equip,dress,bringBack};
}

// Exercise actual rolls, including the ability validation for saved items.
const designs=new Map();
function find(state,gearId) {
  if(!designs.has(gearId)) {
    for(let seed=1;seed<=50000 && !designs.has(gearId);seed++) {
      const drop=core.gearDrop(seed,300,"chest");
      if(drop)designs.set(drop.gearId,drop.abilities);
    }
  }
  assert.ok(designs.has(gearId),gearId);
  const gear={id:randomUUID(),gearId,level:0,foundFloor:300};
  if(designs.get(gearId))gear.abilities=structuredClone(designs.get(gearId));
  state.gear.push(gear);
  return gear;
}

test("old sword and shield saves gain empty styles without changing their kit or HP",()=>{
  const {state,reload,act,equip}=traveler();
  const old=reload({wardrobe:undefined});
  assert.deepEqual(old.equipped,state.equipped);
  assert.deepEqual(old.gear,state.gear);
  assert.deepEqual(old.wardrobe,{unlocked:[],skins:{},hideHead:false,effects:true,styles:[null,null,null]});
  assert.throws(()=>reload({equipped:{...state.equipped,legs:state.equipped.weapon}}),blocked);
  assert.throws(()=>reload({wardrobe:{...old.wardrobe,skins:{head:"head-holy"}}}),blocked);
  const hp=state.adventure.hp;
  for(const slot of catalog.GEAR_SLOTS) equip(find(state,slot+"-holy"));
  assert.equal(state.adventure.hp,hp);
  assert.deepEqual(reload().equipped,state.equipped);
  assert.equal(Object.keys(state.equipped).length,6);
  assert.throws(()=>act("unequipGear",{itemId:state.equipped.weapon}),blocked);
  assert.throws(()=>act("unequipShield",{itemId:state.equipped.head}),blocked);
  act("restInn",{expectedCost:rules.prices.inn});
  for(const slot of ["head","body","arms","legs"]) {
    act("unequipGear",{itemId:state.equipped[slot]});
    assert.ok(!state.equipped[slot]);
    assert.ok(state.adventure.hp<=core.maxHp(rules.townGame(state)));
  }
  assert.throws(()=>reload({gear:state.gear.map(item=>item.gearId==="head-holy"?{...item,foundFloor:1}:item)}),blocked);
});

test("safe returns unlock each design once, independently of rolls, worn stats and disposal",()=>{
  const {act,state,bringBack,dress,reload,equip}=traveler();
  const helmet=find(state,"head-holy"),other=find(state,"head-dragon");
  find(state,"head-holy");
  assert.throws(()=>dress({head:helmet.gearId}),blocked);
  assert.throws(()=>dress({arms:helmet.gearId}),bad);
  assert.throws(()=>dress({weapon:"wood-sword"}),bad);
  assert.deepEqual(bringBack().registered,[helmet.gearId,other.gearId]);
  assert.equal(bringBack().registered,undefined);
  equip(other);
  const worn=structuredClone(state.equipped);
  const raw=structuredClone(state.wardrobe);
  dress({head:helmet.gearId},true,false);
  assert.deepEqual(state.equipped,worn);
  assert.throws(()=>act("saveOutfit",{index:3}),bad);
  act("saveOutfit",{index:2});
  act("discardGear",{itemId:helmet.id,expectedSequence:state.sequence});
  assert.deepEqual(reload().wardrobe.styles,[null,null,{skins:{head:helmet.gearId},hideHead:true}]);
  assert.equal(reload().wardrobe.effects,false);
  act("unequipGear",{itemId:other.id});
  assert.deepEqual(state.wardrobe.skins,{});
  equip(other);
  act("saveOutfit",{index:0});
  assert.deepEqual(state.wardrobe.styles[0].skins,{head:other.gearId});
  const loaded=reload({wardrobe:raw});
  loaded.wardrobe.unlocked.push("legs-holy");
  assert.deepEqual(raw.unlocked,[helmet.gearId,other.gearId]);
});

test("armor changes require the current run revision, and do not permit changes mid-battle",()=>{
  const {act,state,turn,dress,reload}=traveler();
  const itemId=find(state,"arms-leaf").id;
  act("startRun");
  assert.throws(()=>dress({}),blocked);
  assert.throws(()=>act("saveOutfit",{index:1}),blocked);
  turn("equipGear",{itemId});
  assert.equal(reload().equipped.arms,itemId);
  assert.throws(()=>act("unequipGear",{itemId,runId:state.run.id,revision:0}),blocked);
  turn("unequipGear",{itemId});
  assert.equal(state.run.revision,2);
  state.run.snapshot.battle=createEncounter(200,()=>0);
  assert.throws(()=>turn("equipGear",{itemId}),blocked);
});

test("the two-unique limit is enforced on equip and reload, while a wipe protects every unique and stored item",()=>{
  const {state,act,turn,equip,reload}=traveler();
  const [first,second,third]=["head","arms","legs"].map(slot=>{
    const [id]=Object.entries(catalog.GEAR_CATALOG).find(([,d])=>d.unique && d.slot===slot);
    return find(state,id);
  });
  equip(first);equip(second);
  assert.throws(()=>equip(third),blocked);
  assert.throws(()=>reload({equipped:{...state.equipped,legs:third.id}}),blocked);
  act("unequipGear",{itemId:first.id});
  equip(third);
  const armor=find(state,"body-flame");
  equip(armor);
  act("depositGear",{itemId:armor.id});
  assert.equal(state.equipped.body,undefined);
  equip(find(state,"body-leaf"));
  act("startRun");
  state.run.snapshot.hp=1;
  state.run.snapshot.battle=createEncounter(2500,()=>0);
  turn("runTurn",{command:{type:"battle",action:"guard"}});
  assert.equal(state.lastOutcome.kind,"lost");
  assert.equal(state.lastOutcome.count,3);
  assert.deepEqual(state.gear,[first,second,third]);
  assert.deepEqual(state.wardrobe.unlocked,[]);
  assert.equal(reload().equipped.body,undefined);
  act("withdrawGear",{itemId:armor.id});
  assert.ok(state.recovery);
  assert.deepEqual(reload().gear.at(-1),armor);
});

test("wardrobe gear can be reserved and discarded but cannot be forged or exchanged for Pay",()=>{
  const {state,act}=traveler();
  const itemId=find(state,"legs-star").id;
  const order={itemId,expectedSequence:state.sequence};
  assert.throws(()=>act("sellGear",{itemId,expectedPrice:1}),blocked);
  assert.throws(()=>act("sellGearBatch",{itemIds:[itemId],expectedPrice:1,expectedSequence:state.sequence}),blocked);
  assert.throws(()=>act("upgradeGear",{itemId,level:1}),blocked);
  act("reserveGear",{...order,reserved:true});
  assert.throws(()=>act("discardGear",order),blocked);
  act("reserveGear",{...order,reserved:false});
  act("discardGear",order);
  assert.ok(!state.gear.some(item=>item.id===itemId));
});
