"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");

async function walkingAt(x,y) {
  const [core,{createDungeonWalk}]=await Promise.all([
    import("../../quest/game-core.mjs"),import("../../quest/dungeon-walk.mjs"),
  ]);
  const game=core.createGame();
  core.beginExpedition(game,1);
  game.player={x,y,facing:"down"};
  game.stepsToEncounter=20;
  const sent=[],shown=[];
  const walk=createDungeonWalk(game,{
    showStep(event){shown.push(event);},
    flush(){sent.push(walk.take().command.directions);},
  });
  return {game,walk,sent,shown};
}

test("walking renders immediately, sends on the fifth step and flushes a short walk after idle",async()=>{
  const {game,walk,sent,shown}=await walkingAt(10,10);
  for(let index=0;index<4;index++)walk.add("right",index);
  assert.equal(game.player.x,14);
  assert.equal(sent.length,0);
  assert.equal(shown.length,4);
  walk.add("right",4);
  assert.deepEqual(sent,[Array(5).fill("right")]);
  walk.add("left",5);
  assert.equal(game.player.x,14);
  await new Promise(resolve=>setTimeout(resolve,500));
  assert.deepEqual(sent,[Array(5).fill("right"),["left"]]);
  assert.equal(walk.take(),null);
});

test("a boundary sends all directions without previewing an encounter or staircase",async()=>{
  for(const {x,y,direction,encounter} of [
    {x:10,y:10,direction:"right",encounter:2},
    {x:8,y:5,direction:"right"},
    {x:12,y:10,direction:"left"},
  ]) {
    const {game,walk,sent,shown}=await walkingAt(x,y);
    if(encounter)game.stepsToEncounter=encounter;
    game.lootedSources.add("80:chest");
    walk.add(direction,0);
    const before=structuredClone(game);
    walk.add(direction,150);
    assert.deepEqual(sent,[[direction,direction]]);
    assert.equal(shown.length,1);
    assert.deepEqual(game,before);
  }
});

test("turning into a wall saves the new facing once, including any preceding steps",async()=>{
  const {game,walk,sent}=await walkingAt(12,10);
  walk.add("right",0);
  walk.add("up",150);
  assert.deepEqual(sent,[["right","up"]]);
  assert.deepEqual(game.player,{x:13,y:10,facing:"up"});
  walk.add("up",300);
  assert.equal(walk.take(),null);
});

test("mixed stair guidance and manual steps share a packet and discover the same chest on client and server",async()=>{
  const [core,catalog,{createDungeonWalk}]=await Promise.all([
    import("../../quest/game-core.mjs"),import("../quest-engine/gear-catalog.mjs"),import("../../quest/dungeon-walk.mjs"),
  ]);
  const rules=require("../quest-expedition").createQuestRules(core,catalog,Error);
  const runId="guided-steps-fixture",state=rules.load({},false,{});
  rules.apply(state,{action:"startRun"},{requestId:runId,seed:6});
  const game=core.restoreExpedition(core.createGame(),state.run.snapshot);
  game.player={x:11,y:8,facing:"down"};game.stepsToEncounter=30;
  state.run.snapshot=core.serializeExpedition(game);
  const sent=[];
  const walk=createDungeonWalk(game,{showStep(){},flush(){sent.push(walk.take().command);}});
  for(const [direction,guided] of [["down",true],["up",false],["down",true]]) {
    walk.add(direction,0,guided);
    assert.equal(core.visibleDungeonChest(game),null,"only guided steps reached the coffer");
  }
  walk.add("up",0);
  walk.add("down",0);
  assert.deepEqual(sent,[{type:"walk",directions:["down","up","down","up","down"],guidedSteps:5}]);
  assert.equal(core.visibleDungeonChest(game)?.opened,false);
  const parse=command=>rules.parse({action:"runTurn",runId,revision:0,requestId:"guide-order-request",command});
  for(const bad of [-1,32,2.5,"5",null])assert.throws(()=>parse({...sent[0],guidedSteps:bad}),/invalid-argument/);
  const guidedOnly=structuredClone(state);
  rules.apply(guidedOnly,parse({...sent[0],guidedSteps:31}),{});
  assert.equal(guidedOnly.run.snapshot.discoveredChests,undefined);
  const {event}=rules.apply(state,parse(sent[0]),{});
  assert.deepEqual(event,{type:"move",discoveredChest:true});
  assert.deepEqual(state.run.snapshot,core.serializeExpedition(game));
});
