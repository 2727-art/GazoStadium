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

test("new and pre-storage saves get ten free slots; invalid warehouses are rejected",async()=>{
  const {rules,state,act}=await setup();
  assert.deepEqual(storageView(state.guildStorage),{capacity:10,gear:[],nextCost:500,maxCapacity:100});
  const raw={...state,equipmentVersion:1};
  delete raw.guildStorage;
  assert.deepEqual(rules.load(raw,false,{}).guildStorage,state.guildStorage);
  for(const guildStorage of [
    {capacity:1,gear:[]},{capacity:31,gear:[]},{capacity:2,gear:[state.gear[0]]},
    {capacity:2,gear:[{id:"bad",gearId:"missing",level:0}]},
    {capacity:2,gear:Array(3).fill(state.gear[0])},
    {capacity:2,gear:[],accessories:{"ebb-bracelet":3}},
    {...state.guildStorage,capacity:9},{...state.guildStorage,capacity:101},
    {...state.guildStorage,version:3},{...state.guildStorage,gear:[state.gear[0]]},
  ])assert.throws(()=>rules.load({...raw,guildStorage},false,{}),/failed-precondition/);
  assert.throws(()=>act("depositGear",{itemId:"invalid/id"}),/invalid-argument/);
  assert.throws(()=>act("withdrawGear",{itemId:"unknown"}),/failed-precondition/);
  for(const expectedCost of [undefined,0,-500,"500"])assert.throws(()=>act("expandStorage",{expectedCost}),/invalid-argument/);
});

test("legacy storage gains eight free slots once and keeps its gear, accessories and paid tier",async()=>{
  const {rules,state}=await setup();
  const gear=[{id:"reserve",gearId:"iron-shield",level:2}];
  const accessories={"ebb-bracelet":1};
  const reload=guildStorage=>rules.load(structuredClone({...state,equipmentVersion:1,guildStorage}),false,{}).guildStorage;
  for(const capacity of [2,3,10,22,30]) {
    const migrated=reload({capacity,gear,accessories});
    assert.deepEqual(storageView(migrated),{capacity:capacity+8,maxCapacity:100,gear,accessories,used:2,nextCost:(capacity-1)*500});
    assert.deepEqual(reload(migrated),migrated);
  }
});

test("a summary alone preserves sale, relic, wardrobe and starter equipment checks",async()=>{
  const {rules,state,act}=await setup();
  const weapon=state.equipped.weapon;
  act("depositGear",{itemId:weapon});
  const sword="doll-liberator-sword";
  state.guildStorage.gear.push({id:sword,gearId:sword,level:0},
    {id:"stored-iron",gearId:"iron-shield",level:0},{id:"helm",gearId:"head-holy",level:0,foundFloor:30});
  const summary=rules.storageSummary(state);
  assert.equal(summary.firstSword,true);
  assert.equal(summary.ironShield,true);
  const reload=guildStorageSummary=>rules.load({...state,equipmentVersion:1,guildStorage:undefined,guildStorageSummary},false,{});
  const town=reload(summary);
  assert.equal(town.guildStorage,undefined);
  assert.deepEqual(rules.gearSale(town,1).storedSlots,["weapon","shield","head"]);
  assert.equal(rules.needsWardrobe(town),true);
  assert.deepEqual(rules.relicClaims(town),{sword:true});
  assert.throws(()=>rules.apply(town,{action:"pullRelic",item:"sword"},{relicUnlocked:true}),/failed-precondition/);
  assert.throws(()=>rules.apply(town,{action:"depositGear",itemId:town.equipped.shield},{}),/failed-precondition/);
  assert.throws(()=>reload({...summary,slots:["unknown"]}),/failed-precondition/);
  assert.throws(()=>reload({...summary,relics:["wood-sword"]}),/failed-precondition/);
  act("withdrawGear",{itemId:weapon});
  act("withdrawGear",{itemId:"stored-iron"});
  const updated=rules.storageSummary(state);
  assert.equal(updated.firstSword,false);
  assert.equal(updated.ironShield,false);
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

test("each of the 90 paid slots has a distinct price and storage stops at 100 items",async()=>{
  const {rules,state,act}=await setup();
  const deposit=index=>{
    const itemId="spare-"+index;
    state.gear.push({id:itemId,gearId:"wood-sword",level:0});
    act("depositGear",{itemId});
  };
  for(let i=1;i<=10;i++)deposit(i);
  assert.throws(()=>act("depositGear",{itemId:state.equipped.weapon}),/failed-precondition/);
  assert.throws(()=>act("expandStorage",{expectedCost:500},499),/failed-precondition/);
  assert.equal(state.guildStorage.capacity,10);
  for(let paidSlots=1;paidSlots<=90;paidSlots++) {
    const cost=paidSlots*500;
    const quote=storageView(state.guildStorage).nextCost;
    assert.equal(quote,cost);
    const {payment,event}=act("expandStorage",{expectedCost:cost},cost);
    assert.deepEqual(payment,{kind:"quest_storage_expansion",target:"guildStorage",delta:-cost});
    assert.equal(event.capacity,10+paidSlots);
    assert.throws(()=>act("expandStorage",{expectedCost:cost},100000),/failed-precondition/);
    deposit(10+paidSlots);
  }
  assert.equal(storageView(state.guildStorage).nextCost,null);
  assert.throws(()=>act("expandStorage",{expectedCost:45500},100000),/failed-precondition/);
  assert.throws(()=>act("depositGear",{itemId:state.equipped.weapon}),/failed-precondition/);
  assert.equal(state.guildStorage.gear.length,100);
  assert.deepEqual(rules.load({...state,equipmentVersion:1},false,{}).guildStorage,state.guildStorage);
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
