"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {createQuestRules}=require("../quest-expedition");

test("the fixed relic effects increase block chance and strengthen exactly one counterattack",async()=>{
  const {createGame,setGearLoadout}=await import("../quest-engine/game-core.mjs");
  const {createEncounter,battleTurn}=await import("../quest-engine/dungeon-battle.mjs");
  const game=createGame();
  const item=gearId=>({id:gearId,gearId,level:0});
  const weapon=item("doll-liberator-sword");
  function guardWith(shield,roll,enemyAttack=1) {
    setGearLoadout(game,{weapon,shield:item(shield)});
    game.battle={...createEncounter(1,()=>0),hp:100,maxHp:100,attack:enemyAttack,armor:0};
    battleTurn(game,"guard",()=>roll);
    return game.battle.riposte;
  }
  assert.equal(guardWith("iron-shield",11),false);
  const hpBeforeGuard=game.hp;
  assert.equal(guardWith("doll-liberator-shield",12,10),false);
  assert.equal(hpBeforeGuard-game.hp,3); // (10 attack - 3 defense) × 0.45 while guarding.
  assert.equal(guardWith("doll-liberator-shield",11),true);
  const strike=()=>battleTurn(game,"attack",()=>99).attack.hits[0].damage;
  assert.equal(strike(),6); // 5 attack × 1.25 after blocking, rounded.
  assert.equal(strike(),5);
});

test("one surviving relic keeps its slot and the second relic can complete recovery after a wipe",async()=>{
  const core=await import("../quest-engine/game-core.mjs"),catalog=await import("../quest-engine/gear-catalog.mjs");
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  const rules=createQuestRules(core,catalog,Error),state=rules.load({},false,{});
  function act(action,data={},relicUnlocked=true) {
    const requestId=randomUUID();
    return rules.apply(state,rules.parse({action,...data,requestId}),{requestId,seed:123,balance:0,now:1,receivedAt:1,relicUnlocked});
  }
  for(const item of ["weapon","__proto__",["sword"],null])assert.throws(()=>act("pullRelic",{item}),/invalid-argument/);
  assert.throws(()=>act("pullRelic",{item:"sword"},false),/failed-precondition/);
  const sword=act("pullRelic",{item:"sword"}).event.itemId;
  act("equipGear",{itemId:sword});act("startRun");
  const run=state.run;run.snapshot.hp=1;run.snapshot.battle=createEncounter(100,()=>0);
  act("runTurn",{runId:run.id,revision:0,command:{type:"battle",action:"guard"}});
  assert.equal(state.lastOutcome.count,2);
  assert.deepEqual(state.equipped,{weapon:sword,shield:null});
  assert.deepEqual(state.recovery,{lossId:run.id,work:0});
  assert.deepEqual(rules.projection(state).owned.weapon,{wood:false,iron:false});
  assert.throws(()=>act("startRun"),/failed-precondition/);
  const shield=act("pullRelic",{item:"shield"}).event.itemId;
  assert.equal(state.recovery,null);assert.equal(state.adventure.hp,1);
  assert.throws(()=>act("help",{lossId:run.id,step:1}),/failed-precondition/);
  act("equipGear",{itemId:shield});
  const saved=structuredClone({...state,equipmentVersion:1});
  assert.deepEqual(rules.relicClaims(rules.load(saved,false,{})),{sword:true,shield:true});
  for(const altered of [{level:1},{id:"copy"}, {abilities:[{id:"multiHit",value:50}]}]) {
    const raw=structuredClone(saved);
    Object.assign(raw.gear[0],altered);
    assert.throws(()=>rules.load(raw,false,{}),/failed-precondition/);
  }
  act("startRun");assert.equal(state.run.snapshot.hp,1);
});
