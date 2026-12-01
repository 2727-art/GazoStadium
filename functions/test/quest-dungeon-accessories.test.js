"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const core=import("../quest-engine/game-core.mjs");

function roomPair(q,game) {
  for(let y=1;y<q.ROWS-1;y++)for(let x=1;x<q.COLS-2;x++) {
    if([x,x+1].every(col=>q.tileAt(game,col,y)==="floor" && q.isWalkable(game,col,y)))return {x,y};
  }
  assert.fail("No ordinary floor for walking test");
}

test("shell tracks the last eight footsteps and the tide earring warns once without changing encounter timing",async()=>{
  const q=await core,game=q.createGame();
  q.beginExpedition(game,18);game.stepsToEncounter=12;
  const start=roomPair(q,game);Object.assign(game.player,start);
  const other=q.restoreExpedition(q.createGame(),q.serializeExpedition(game));
  game.equippedAccessories=["tide-earring","track-shell"];
  const history=[];
  for(let i=0;i<12;i++) {
    history.push(game.player.y*q.COLS+game.player.x);
    const direction=i%2?"left":"right";
    const event=q.step(game,direction,true);
    const ordinary=q.step(other,direction,true);
    assert.equal(event.type,ordinary.type);assert.equal(game.stepsToEncounter,other.stepsToEncounter);
    assert.equal(Boolean(event.encounterWarning),i===8);assert.equal(ordinary.encounterWarning,undefined);
    assert.deepEqual(game.footprints,history.slice(-8));assert.deepEqual(other.footprints,[]);
  }
  assert.ok(game.battle);assert.deepEqual(game.discoveredChests,new Set());
  const saved=q.serializeExpedition(game);
  assert.deepEqual(q.restoreExpedition(q.createGame(),saved).footprints,game.footprints);
});

test("recall returns to the stair of arrival even after ascending without changing floors, loot or discovery",async()=>{
  const q=await core,game=q.createGame();
  game.equippedAccessories=["ebb-bracelet"];
  q.beginExpedition(game,18);assert.equal(q.canRecall(game),false);
  game.player={...game.dungeon.down,facing:"down"};assert.equal(q.interact(game).type,"descend");
  assert.equal(q.interact(game).type,"ascend");assert.equal(game.arrivalStair,"down");
  assert.equal(q.canRecall(game),false);
  const stair={...game.player};
  Object.assign(game.player,roomPair(q,game));
  const copy=q.restoreExpedition(q.createGame(),q.serializeExpedition(game));
  assert.equal(q.replayCommand(copy,{type:"recall"}),null);
  copy.equippedAccessories=["ebb-bracelet"];const restoreDistance=copy.stepsToEncounter;
  assert.equal(q.replayCommand(copy,{type:"recall"}).type,"recall");
  assert.deepEqual(copy.player,stair);assert.equal(copy.floor,1);
  assert.equal(copy.stepsToEncounter,restoreDistance);
  assert.deepEqual(copy.lootedSources,new Set());assert.deepEqual(copy.discoveredChests,new Set());
  const loaded=q.restoreExpedition(q.createGame(),q.serializeExpedition(copy));loaded.equippedAccessories=["ebb-bracelet"];
  Object.assign(loaded.player,roomPair(q,loaded));assert.equal(q.canRecall(loaded),false);
  assert.equal(q.replayCommand(loaded,{type:"recall"}),null);
  loaded.player={...loaded.dungeon.up,facing:"up"};assert.equal(q.interact(loaded).type,"return");
  q.beginExpedition(loaded,19);Object.assign(loaded.player,roomPair(q,loaded));
  assert.equal(q.canRecall(loaded),true);
});

test("battle meals take a full enemy turn and use one authoritative ranked meal, even on lethal retaliation",async()=>{
  const q=await core,catalog=await import("../quest-engine/gear-catalog.mjs");
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  const {createQuestRules}=require("../quest-expedition");
  const rules=createQuestRules(q,catalog,Error),state=rules.load({},false,{});
  const id="accessory-meal-test";
  state.fishing={meals:{R:3}};
  rules.apply(state,{action:"startRun"},{requestId:id,seed:12});
  const request=()=>rules.parse({action:"runTurn",requestId:"accessory-meal-order",runId:id,
    revision:state.run.revision,command:{type:"battle",action:"meal",rank:"R",healHp:10000}});
  const battle=state.run.snapshot.battle=createEncounter(1,()=>0);
  battle.hp=20;battle.maxHp=20;battle.attack=1;
  state.run.snapshot.hp=1;
  assert.throws(()=>rules.apply(state,request(),{}));assert.equal(state.fishing.meals.R,3);
  state.equippedAccessories=["skewer-brooch"];
  const result=rules.apply(state,request(),{});
  assert.equal(result.event.type,"battle");assert.equal(result.event.action,"meal");
  assert.equal(state.run.snapshot.battle.turn,1);assert.equal(state.run.snapshot.hp,6);
  assert.equal(state.run.snapshot.battleMealUsed,true);assert.equal(state.fishing.meals.R,2);
  assert.throws(()=>rules.apply(state,request(),{}));assert.equal(state.fishing.meals.R,2);
  state.run.snapshot.battleMealUsed=false;state.run.snapshot.battle.attack=1000;
  const death=rules.apply(state,request(),{});
  assert.equal(death.event.reason,"exhausted");assert.equal(state.run,null);assert.equal(state.fishing.meals.R,1);
});
