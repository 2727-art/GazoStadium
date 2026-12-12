"use strict";

const assert=require("node:assert/strict");
const test=require("node:test");
const core=require("../quest-engine/game-core.mjs");
const combat=require("../quest-engine/dungeon-battle.mjs");

function enter(floor,seed) {
  const game=core.createGame();
  assert.equal(core.beginExpedition(game,seed,floor).type,"enter");
  return game;
}
function ordinaryDirection(game) {
  const deltas={right:[1,0],left:[-1,0],down:[0,1],up:[0,-1]};
  return Object.keys(deltas).find(direction=>{
    const [dx,dy]=deltas[direction];
    return core.tileAt(game,game.player.x+dx,game.player.y+dy)==="floor";
  });
}
function meet(game) {
  game.stepsToEncounter=1;
  assert.equal(core.step(game,ordinaryDirection(game)).type,"encounter");
}
function takeStairs(game,landmark) {
  game.stepsToEncounter=1000;
  assert.ok(core.walkToLandmark(game,landmark));
  while(game.path.length)core.tickPath(game);
}

test("golden floor odds rise with depth and peak at each floor ending in nine",()=>{
  for(const [floor,percent] of [[1,.5],[8,.5],[9,2],[18,.5],[19,2],[20,1],[29,4],[49,4],[50,2],[58,2],[59,8],[999,8],[1000,2]]) {
    assert.equal(core.goldenSwarmChance(floor),percent);
  }
  assert.equal(enter(59,4).dungeon.goldenRemaining,3);
  assert.equal(enter(59,1).dungeon.goldenRemaining,null);
  assert.equal(enter(1,11).dungeon.goldenRemaining,3);
  // A winning rare-monster ticket cannot replace a golden swarm member.
  const golden=combat.createEncounter(59,()=>0,0,true);
  assert.equal(golden.kind,"gel");
  assert.equal(golden.name,"金色のしずくスライム");
  assert.equal(combat.createEncounter(59,()=>0,0).kind,"mirror-moth");
});

test("each victory consumes one swarm member; reloads and revisits cannot replenish the three",async()=>{
  const client=await import("../../quest/game-core.mjs");
  const game=enter(59,4);
  meet(game);
  assert.ok(game.battle.golden);
  // Escaping has no effect on the floor's remaining members.
  game.battle.attack=1;
  let escape;
  do {escape=core.replayCommand(game,{type:"battle",action:"flee"});} while(game.battle);
  assert.equal(escape.outcome,"escaped");
  assert.equal(game.dungeon.goldenRemaining,3);
  for(let remaining=2;remaining>=0;remaining--) {
    meet(game);
    assert.equal(game.battle.golden,true);
    game.battle.hp=1;
    const save=core.serializeExpedition(game);
    const replay=client.restoreExpedition(client.createGame(),structuredClone(save));
    assert.deepEqual(replay.battle,game.battle);
    const turn={type:"battle",action:"attack"};
    const result=core.replayCommand(game,turn);
    assert.equal(result.outcome,"victory");
    if(remaining===2)assert.equal(result.xpGain,186);
    assert.deepEqual(client.replayCommand(replay,turn),result);
    assert.deepEqual(client.serializeExpedition(replay),core.serializeExpedition(game));
    assert.equal(game.dungeon.goldenRemaining,remaining);
    takeStairs(game,"down");assert.equal(game.floor,60);
    takeStairs(game,"up");assert.equal(game.floor,59);
    core.restoreExpedition(game,core.serializeExpedition(game));
    assert.equal(game.dungeon.goldenRemaining,remaining);
  }
  game.stepsToEncounter=1;
  game.equippedAccessories=["tide-earring"];
  for(let i=0;i<30;i++) {
    const event=core.step(game,ordinaryDirection(game));
    assert.equal(event.type,"move");
    assert.equal(event.encounterWarning,undefined);
  }
  assert.equal(game.battle,null);
  takeStairs(game,"down");meet(game);
  assert.equal(game.battle.golden,undefined);
});

test("pre-event expeditions keep their ordinary battle and floor until the next departure",()=>{
  const game=enter(59,4);
  const legacy=core.serializeExpedition(game);
  delete legacy.goldenVictories;
  legacy.battle={...combat.createEncounter(59,()=>0),hp:1};
  core.restoreExpedition(game,legacy);
  assert.equal(game.dungeon.goldenRemaining,null);
  assert.equal(core.replayCommand(game,{type:"battle",action:"attack"}).xpGain,62);
  takeStairs(game,"down");takeStairs(game,"up");
  assert.equal(game.dungeon.goldenRemaining,null);
  assert.equal(core.serializeExpedition(game).goldenVictories,undefined);
  assert.equal(core.applyQuestItem(game,"scroll").type,"return");
  core.beginExpedition(game,4,59);
  assert.equal(game.dungeon.goldenRemaining,3);
});
