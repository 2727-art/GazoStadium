"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const core=require("../quest-engine/game-core.mjs");
const catalog=require("../quest-engine/gear-catalog.mjs");
const {createQuestRules}=require("../quest-expedition");
const {initialFishing}=require("../quest-fishing");
const {replayableBattleRoll}=require("../quest-leviathan");
const rules=createQuestRules(core,catalog,Error);
const now=100000;
function player() {
  const state=rules.load({},false,{},now);
  state.fishing=initialFishing();state.fishing.xp=22695;
  return state;
}
function catchFish(state,bossTicket,castId="leviathan-test-fish-1") {
  const start=Math.max(now,state.fishing.nextCastAt);
  const ctx={requestId:castId,now:start,receivedAt:start,roll:limit=>limit-1,bossTicket};
  const shore={x:4,y:10,facing:"left"};
  rules.apply(state,{action:"castLine",shore},ctx);
  const {biteAt}=state.fishing.cast;
  return rules.apply(state,{action:"reelLine",direction:"left",castId},{...ctx,receivedAt:biteAt,now:biteAt}).event;
}
function command(state,action,roll=()=>99) {
  const {id,revision}=state.leviathan.encounter;
  return rules.apply(state,{action:"leviathanAction",encounterId:id,revision,command:action},
    {now,receivedAt:now,battleRoll:roll}).event;
}
test("the shadow uses its own successful-catch tickets, with the same fish and goods",()=>{
  for(const [xp,wins,ticket,expected] of [[22694,0,0,false],[22695,0,3,true],[22695,0,4,false],
    [22695,1,0,true],[22695,1,1,false],[54000,21,11999,false]]) {
    const state=player();state.fishing.xp=xp;state.leviathan={wins,encounter:null};
    const fish=catchFish(state,ticket);
    assert.equal(fish.type,"catch");assert.equal(state.fishing.fish.length,1);
    assert.equal(state.fishing.journal[fish.fish.speciesId].count,1);
    assert.equal(Boolean(state.leviathan.encounter),expected);
    if(expected) {
      assert.equal(state.leviathan.encounter.id,fish.fish.id);
      assert.deepEqual(state.leviathan.encounter.shore,{x:4,y:10,facing:"left"});
    }
  }
  const state=player();
  rules.apply(state,{action:"castLine"},{requestId:"leviathan-test-miss-1",now,receivedAt:now,roll:()=>0});
  assert.equal(rules.apply(state,{action:"reelLine",direction:"left",castId:state.fishing.cast.id},
    {now,receivedAt:now,bossTicket:0}).event.type,"miss");
  assert.ok(!state.leviathan);
});

test("a first clear awards one pearl and a guild right independent of another pending recruit",()=>{
  const state=player();catchFish(state,0);const accepted=command(state,"challenge");
  assert.equal(accepted.outcome,"started");
  const waiting={id:"a".repeat(32),kind:"gel",variant:0};
  state.companions.pending=waiting;
  state.leviathan.encounter.battle.hp=1;
  const victory=command(state,"attack");
  assert.equal(victory.outcome,"victory");assert.equal(victory.firstWin,true);
  assert.deepEqual(state.leviathan,{wins:1,encounter:null});assert.equal(state.accessories["leviathan-pearl"],1);
  assert.deepEqual(state.companions.pending,waiting);
  assert.ok(!state.companions.members.leviathan);
  assert.equal(state.companions.leviathanRank,"SS");
  rules.apply(state,{action:"claimLeviathanCompanion"},{});
  assert.equal(state.companions.leviathanRank,undefined);
  assert.deepEqual(state.companions.members.leviathan,{wins:0,colors:[0],rank:"SS",bond:0});
  assert.deepEqual(state.companions.active,{kind:"leviathan",variant:0});
  assert.deepEqual(state.companions.pending,waiting);
  assert.throws(()=>rules.apply(state,{action:"claimLeviathanCompanion"},{}));
});
test("every repeat boss victory after recruitment rolls a rank independently from the LR reward",()=>{
  const state=player();
  state.fishing.bait=4;
  state.leviathan={wins:1,encounter:null};
  rules.apply(state,{action:"claimLeviathanCompanion"},{});
  const member=state.companions.members.leviathan;
  assert.equal(member.rank,"B");
  for(const [ticket,rank,bond] of [[0,"B",1],[95,"S",0],[95,"S",1],[99,"SS",0]]) {
    catchFish(state,0,"leviathan-repeat-"+state.leviathan.wins);
    command(state,"challenge");
    state.leviathan.encounter.battle.hp=1;
    const event=command(state,"attack",limit=>limit===100?ticket:0);
    assert.equal(event.outcome,"victory");
    assert.equal(event.companionRank.rank,rank);
    assert.equal(member.rank,rank);
    assert.equal(member.bond,bond);
    assert.equal(member.wins,state.leviathan.wins-1);
    assert.equal(catalog.GEAR_CATALOG[event.loot.gearId].rank,"LR");
  }
});

test("the fishing boss uses the guild support slot and settles its banked training point",()=>{
  const state=player();
  state.companions.members={gel:{wins:0,colors:[0]},rat:{wins:0,colors:[0],supportHalf:true}};
  state.companions.active={kind:"gel",variant:0};state.companions.support={kind:"rat",variant:0};
  catchFish(state,0);command(state,"challenge");
  const first=command(state,"attack");
  assert.match(first.messages.join(""),/先駆け/);
  assert.throws(()=>rules.apply(state,{action:"selectCompanion",kind:"rat",variant:0,support:null},{}));
  state.leviathan.encounter.battle.hp=1;
  assert.equal(command(state,"attack").outcome,"victory");
  assert.deepEqual(state.companions.members,{gel:{wins:1,colors:[0]},rat:{wins:1,colors:[0]}});
});
test("repeat victories select one of four LR designs and allow only ordinary appraisal",()=>{
  const ids=catalog.LOOT_GEARS.filter(item=>item.rank==="LR").map(d=>d.id);
  assert.equal(ids.length,4);
  for(const [index,gearId] of ids.entries()) {
    const state=player();state.leviathan={wins:1,encounter:null};
    state.adventure.grade=5;state.adventure.checkpointFloor=250;
    catchFish(state,0);command(state,"challenge");state.leviathan.encounter.battle.hp=1;
    const event=command(state,"attack",limit=>limit===4?index:0);
    assert.equal(event.firstWin,false);assert.equal(event.loot.gearId,gearId);
    const item=state.gear.find(i=>i.id===event.loot.itemId);
    assert.equal(item.abilities.length,3);assert.equal(item.origin,"leviathan");
    assert.equal(rules.gearSale(state,now).ordinaryQuotes[item.id],3);
    const sale=rules.apply(state,{action:"sellGear",itemId:item.id,expectedPrice:3},{receivedAt:now});
    assert.equal(sale.payment.delta,3);assert.equal(rules.gearSale(state,now).remaining,12);
    assert.ok(!state.accessories["leviathan-pearl"]);
  }
});

test("the offer/turn CAS locks equipment; a player can hold at 1 HP or continue and lose the carried kit",()=>{
  const state=player();catchFish(state,0);
  state.accessories={"leviathan-pearl":1,"skewer-brooch":1,"sea-crown":2,"fisher-band":1};state.equippedAccessories=["leviathan-pearl","skewer-brooch","sea-crown"];
  assert.throws(()=>rules.apply(state,{action:"startRun"},{seed:1}));
  const oldTurn={action:"leviathanAction",encounterId:state.leviathan.encounter.id,revision:0,command:"release"};
  command(state,"challenge");
  assert.throws(()=>rules.apply(state,oldTurn,{}));
  assert.throws(()=>rules.apply(state,{action:"unequipAccessory",accessoryId:"skewer-brooch"},{}));
  state.adventure.hp=1;state.leviathan.encounter.battle.attack=100000;
  assert.equal(command(state,"guard").outcome,"ongoing");assert.equal(state.adventure.hp,1);
  assert.equal(state.leviathan.encounter.endureUsed,true);
  const saved=structuredClone(state),leaving=command(saved,"release");
  assert.equal(leaving.outcome,"released");assert.equal(saved.adventure.hp,1);assert.equal(saved.gear.length,2);
  const event=command(state,"guard");
  assert.equal(event.outcome,"lost");assert.equal(state.leviathan.wins,0);assert.equal(state.adventure.hp,1);
  assert.deepEqual(state.accessories,{"leviathan-pearl":1,"skewer-brooch":1,"sea-crown":2});
  assert.deepEqual(state.equippedAccessories,["leviathan-pearl","skewer-brooch","sea-crown"]);
  assert.equal(state.gear.length,0);assert.equal(state.lastOutcome.count,3);assert.ok(state.recovery.lossId);
  assert.equal(state.fishing.fish.length,1);
});
test("retried Firestore battle turns use the same dice",()=>{
  const cache=[],first=replayableBattleRoll(cache),retry=replayableBattleRoll(cache);
  const limits=[100,100,4,100,6];assert.deepEqual(limits.map(first),limits.map(retry));
});
