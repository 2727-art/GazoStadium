"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {createQuestRules}=require("../quest-expedition");
const {storageView}=require("../quest-guild-storage");

async function setup() {
  const [core,catalog]=await Promise.all([import("../quest-engine/game-core.mjs"),import("../quest-engine/gear-catalog.mjs")]);
  const rules=createQuestRules(core,catalog,Error);
  const state=rules.load({},false,{});
  function act(action,params={},balance=1000) {
    const requestId=randomUUID();
    return rules.apply(state,rules.parse({action,requestId,...params}),{requestId,balance,seed:123,receivedAt:1,now:1});
  }
  return {rules,state,act};
}

test("old saves get two empty slots; carried, worn and stored gear must have consistent identities",async()=>{
  const {rules,state,act}=await setup();
  assert.deepEqual(storageView(state.guildStorage),{capacity:2,gear:[],nextCost:500,maxCapacity:30});
  const raw={...state,equipmentVersion:1};
  delete raw.guildStorage;
  assert.deepEqual(rules.load(raw,false,{}).guildStorage,state.guildStorage);
  for(const guildStorage of [
    {capacity:1,gear:[]},{capacity:31,gear:[]},{capacity:2,gear:[state.gear[0]]},
    {capacity:2,gear:[{id:"bad",gearId:"missing",level:0}]},
    {capacity:2,gear:Array(3).fill(state.gear[0])},
  ])assert.throws(()=>rules.load({...raw,guildStorage},false,{}),/failed-precondition/);
  assert.throws(()=>act("depositGear",{itemId:"invalid/id"}),/invalid-argument/);
  assert.throws(()=>act("withdrawGear",{itemId:"unknown"}),/failed-precondition/);
  for(const expectedCost of [undefined,0,-500,"500"])assert.throws(()=>act("expandStorage",{expectedCost}),/invalid-argument/);
});

test("equipped items retain upgrades and abilities in storage, with no free heal on withdrawal",async()=>{
  const {rules,state,act}=await setup();
  const relic={id:"saved-relic",gearId:"silver-wing",level:3,foundFloor:50,abilities:[{id:"maxHp",value:6}]};
  const initialHp=state.adventure.hp;
  state.gear.push(structuredClone(relic));
  act("equipGear",{itemId:relic.id});
  state.adventure.hp=initialHp+4;
  act("depositGear",{itemId:relic.id});
  assert.equal(state.equipped.shield,null);
  assert.equal(state.adventure.hp,initialHp);
  assert.deepEqual(state.guildStorage.gear,[relic]);
  assert.equal(state.gear.some(g=>g.id===relic.id),false);
  assert.throws(()=>act("depositGear",{itemId:relic.id}),/failed-precondition/);
  const saved=rules.load(structuredClone({...state,equipmentVersion:1}),false,{});
  assert.deepEqual(saved.guildStorage,state.guildStorage);
  state.adventure.hp--;
  act("withdrawGear",{itemId:relic.id});
  act("equipGear",{itemId:relic.id});
  assert.equal(state.adventure.hp,initialHp-1);
  assert.deepEqual(state.gear.find(g=>g.id===relic.id),relic);
  assert.deepEqual(state.guildStorage.gear,[]);
});

test("storage has a hard capacity and every extra slot has a distinct server price",async()=>{
  const {state,act}=await setup();
  const sword=state.equipped.weapon,shield=state.equipped.shield;
  act("depositGear",{itemId:sword});act("depositGear",{itemId:shield});
  state.gear.push({id:"spare",gearId:"wood-sword",level:0});
  assert.throws(()=>act("depositGear",{itemId:"spare"}),/failed-precondition/);
  assert.throws(()=>act("expandStorage",{expectedCost:500},499),/failed-precondition/);
  assert.equal(state.guildStorage.capacity,2);
  for(let capacity=2;capacity<30;capacity++) {
    const cost=(capacity-1)*500;
    const quote=storageView(state.guildStorage).nextCost;
    assert.equal(quote,cost);
    const {payment}=act("expandStorage",{expectedCost:cost},cost);
    assert.deepEqual(payment,{kind:"quest_storage_expansion",target:"guildStorage",delta:-cost});
    assert.throws(()=>act("expandStorage",{expectedCost:cost},100000),/failed-precondition/);
  }
  act("depositGear",{itemId:"spare"});
  assert.equal(storageView(state.guildStorage).nextCost,null);
});

test("a real wipe loses carried gear only; a recovered sword and shield can enter the next expedition",async()=>{
  const {state,act}=await setup();
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  const reserve=[{id:"reserve-sword",gearId:"iron-sword",level:2},{id:"reserve-shield",gearId:"iron-shield",level:1}];
  state.gear.push(...structuredClone(reserve));
  for(const item of reserve)act("depositGear",{itemId:item.id});
  act("startRun");
  for(const [action,params] of [["depositGear",{itemId:state.equipped.weapon}],["withdrawGear",{itemId:reserve[0].id}],["expandStorage",{expectedCost:500}]])
    assert.throws(()=>act(action,params),/failed-precondition/);
  const runId=state.run.id;
  state.run.snapshot.hp=1;
  state.run.snapshot.battle=createEncounter(100,()=>0);
  act("runTurn",{runId,revision:0,command:{type:"battle",action:"guard"}});
  assert.equal(state.lastOutcome.kind,"lost");
  assert.equal(state.lastOutcome.count,2);
  assert.deepEqual(state.gear,[]);
  assert.deepEqual(state.guildStorage.gear,reserve);
  act("withdrawGear",{itemId:reserve[0].id});
  assert.equal(state.recovery.lossId,runId);
  act("withdrawGear",{itemId:reserve[1].id});
  assert.equal(state.recovery,null);
  assert.throws(()=>act("help",{lossId:runId,step:1},0),/failed-precondition/);
  for(const item of reserve)act("equipGear",{itemId:item.id});
  assert.equal(act("startRun").event.type,"enter");
});
