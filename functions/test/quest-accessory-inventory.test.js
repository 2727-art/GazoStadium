"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {ACCESSORIES,rollAccessory}=require("../quest-engine/accessories.mjs");
const {createQuestRules}=require("../quest-expedition");
const {initialFishing}=require("../quest-fishing");
const {storageView}=require("../quest-guild-storage");

async function traveler() {
  const [core,catalog]=await Promise.all([import("../quest-engine/game-core.mjs"),import("../quest-engine/gear-catalog.mjs")]);
  const rules=createQuestRules(core,catalog,Error);
  const state=rules.load({},false,{});
  state.fishing=initialFishing();
  function act(action,data={},context={}) {
    const requestId=randomUUID();
    return rules.apply(state,rules.parse({action,requestId,...data}),{requestId,now:0,receivedAt:0,seed:15,balance:500,...context});
  }
  return {rules,state,act};
}

test("each of the 120,000 successful-catch tickets awards at most one accessory with exact rank odds",()=>{
  const counts={};
  for(let ticket=0;ticket<120000;ticket++) {
    const id=rollAccessory(max=>{assert.equal(max,120000);return ticket;});
    counts[id]=(counts[id] ?? 0)+1;
  }
  assert.deepEqual(counts,{"track-shell":40,"trophy-pin":40,"grill-charm":40,"tide-earring":12,
    "scale-monocle":12,"skewer-brooch":3,"ebb-bracelet":3,null:119850});
});

test("a level-one catch can award an SSR; the trophy pin reserves only trophy fish and the weapon roll is independent",async()=>{
  const {state,act}=await traveler();
  function catchWith(choose) {
    state.fishing.bait=1;
    state.fishing.nextCastAt=0;
    act("castLine",{},{roll:()=>0});
    const cast=state.fishing.cast;
    let draw=0;
    return act("reelLine",{castId:cast.id,direction:"right"},
      {receivedAt:cast.biteAt,now:cast.biteAt,bossTicket:11999,roll:bound=>choose(bound,draw++)}).event;
  }
  const first=catchWith(bound=>bound===120000?147:0);
  assert.equal(first.accessoryId,"ebb-bracelet");assert.equal(first.gearId,null);
  assert.equal(state.accessories["ebb-bracelet"],1);assert.equal(state.fishing.fish.length,1);
  assert.equal(state.fishing.journal[first.fish.speciesId].count,1);
  state.fishing.xp=54000;
  state.accessories["trophy-pin"]=1;
  act("equipAccessory",{accessoryId:"trophy-pin"});
  const draw=(bound,i,large)=>i===0?94:i===1 && large?bound-1:bound===120000?144:0;
  const trophy=catchWith((bound,i)=>draw(bound,i,true));
  assert.equal(trophy.fish.speciesId,"perch");assert.ok(trophy.fish.lengthMm>=900);assert.equal(trophy.fish.reserved,true);
  assert.equal(trophy.gearId,"pearl-shield");assert.equal(trophy.accessoryId,"skewer-brooch");
  assert.throws(()=>act("sellFish",{fishId:trophy.fish.id,expectedPrice:trophy.fish.price}),/failed-precondition/);
  assert.equal(catchWith((bound,i)=>draw(bound,i,false)).fish.reserved,undefined);
  act("unequipAccessory",{accessoryId:"trophy-pin"});
  assert.equal(catchWith((bound,i)=>draw(bound,i,true)).fish.reserved,undefined);
});

test("batch cooking uses the equipped limit and preserves individual grades, reservations and journal records",async()=>{
  const {state,act}=await traveler(),ids=Array.from({length:8},()=>randomUUID());
  const fish=ids.map(id=>({id,speciesId:"minnow",name:"メダカ",lengthMm:30}));
  fish[1].healingRank="SR";fish[2].healingRank="SSR";fish[6].reserved=true;fish[7].speciesId="goby";
  state.fishing.fish=fish;
  const journal={minnow:{count:7,maxLengthMm:30},goby:{count:1,maxLengthMm:30}};
  state.fishing.journal=structuredClone(journal);
  const cook=(...fishIds)=>act("cookFishBatch",{fishIds});
  state.accessories["grill-charm"]=1;
  assert.throws(()=>cook(...ids.slice(0,3)),/failed-precondition/);
  assert.deepEqual(cook(ids[0],ids[1]).event,{type:"cookFishBatch",count:2,meals:{R:1,SR:1}});
  act("equipAccessory",{accessoryId:"grill-charm"});
  for(const group of [[ids[2]],[ids[2],ids[2]],ids.slice(2,8)])assert.throws(()=>cook(...group),/invalid-argument/);
  for(const group of [ids.slice(2,7),[ids[2],ids[7]],[ids[2],randomUUID()]])assert.throws(()=>cook(...group),/failed-precondition/);
  act("setFishReserved",{fishId:ids[6],reserved:false});
  act("unequipAccessory",{accessoryId:"grill-charm"});
  assert.throws(()=>cook(...ids.slice(2,7)),/failed-precondition/);
  assert.deepEqual(state.fishing.fish.map(f=>f.id),ids.slice(2));
  assert.deepEqual(state.fishing.meals,{R:1,SR:1});
  act("equipAccessory",{accessoryId:"grill-charm"});
  assert.deepEqual(cook(...ids.slice(2,7)).event,{type:"cookFishBatch",count:5,meals:{R:4,SSR:1}});
  assert.throws(()=>cook(...ids.slice(2,7)),/failed-precondition/);
  assert.deepEqual(state.fishing.meals,{R:5,SR:1,SSR:1});assert.deepEqual(state.fishing.fish.map(f=>f.id),[ids[7]]);
  assert.deepEqual(state.fishing.journal,journal);
});

test("three unique designs can be worn; spare copies share guild capacity with gear and survive a wipe",async()=>{
  const {rules,state,act}=await traveler();
  const ids=Object.keys(ACCESSORIES).slice(0,4);
  state.accessories=Object.fromEntries(ids.map(id=>[id,1]));state.accessories[ids[0]]=2;
  const equip=accessoryId=>act("equipAccessory",{accessoryId});
  ids.slice(0,3).forEach(equip);
  assert.throws(()=>equip(ids[0]),/failed-precondition/);
  assert.throws(()=>equip(ids[3]),/failed-precondition/);
  assert.throws(()=>equip("toString"),/invalid-argument/);
  for(const invalid of [{accessories:{bad:1}},{accessories:{[ids[0]]:-1}},{equippedAccessories:[ids[0],ids[0]]}])
    assert.throws(()=>rules.load({...state,equipmentVersion:1,...invalid},false,{}),/failed-precondition/);
  act("depositAccessory",{accessoryId:ids[0]});
  assert.equal(state.accessories[ids[0]],1);assert.ok(state.equippedAccessories.includes(ids[0]));
  act("depositAccessory",{accessoryId:ids[3]});
  assert.equal(storageView(state.guildStorage).used,2);
  assert.throws(()=>act("depositGear",{itemId:state.gear[0].id}),/failed-precondition/);
  const reloaded=rules.load({...state,equipmentVersion:1},false,{});
  assert.deepEqual(reloaded.guildStorage,state.guildStorage);
  act("startRun");
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  state.run.snapshot.hp=1;state.run.snapshot.battle=createEncounter(100,()=>0);
  assert.throws(()=>act("unequipAccessory",{accessoryId:ids[0],runId:state.run.id,revision:0}),/failed-precondition/);
  act("runTurn",{runId:state.run.id,revision:0,command:{type:"battle",action:"guard"}});
  assert.equal(state.lastOutcome.count,5);assert.deepEqual(state.accessories,{});assert.deepEqual(state.equippedAccessories,[]);
  act("withdrawAccessory",{accessoryId:ids[0]});equip(ids[0]);
  act("depositAccessory",{accessoryId:ids[0]});
  assert.deepEqual(state.equippedAccessories,[]);assert.deepEqual(state.guildStorage.accessories,{[ids[0]]:1,[ids[3]]:1});
});
