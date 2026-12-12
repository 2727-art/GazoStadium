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
  const sent=[],shown=[],staged=[];
  const walk=createDungeonWalk(game,{
    showStep(event){shown.push(event);},
    stage(command){staged.push(command);},
    flush(){sent.push(walk.take().command.directions);},
  });
  return {game,walk,sent,shown,staged};
}

test("walking renders and stages locally; neither the fifth step nor a pause sends the route",async()=>{
  const {game,walk,sent,shown,staged}=await walkingAt(10,10);
  for(let index=0;index<5;index++)walk.add("right",index);
  assert.equal(game.player.x,15);
  assert.equal(shown.length,5);
  assert.deepEqual(staged[0].directions,["right"]);
  await new Promise(resolve=>setTimeout(resolve,500));
  walk.add("left",500);
  assert.equal(game.player.x,14);
  assert.deepEqual(sent,[]);
  const expected={type:"walk",directions:[...Array(5).fill("right"),"left"]};
  assert.deepEqual(staged.at(-1),expected);
  assert.deepEqual(walk.take(),{action:"runTurn",command:expected});
  assert.equal(walk.take(),null);
});

test("all encounter distances from seven to twenty-three steps use one walk request",async()=>{
  for(let distance=7;distance<=23;distance++) {
    const {game,walk,sent,shown,staged}=await walkingAt(13,10);
    game.stepsToEncounter=distance;
    const directions=Array.from({length:distance},(_,i)=>i%2?"left":"right");
    for(const [i,direction] of directions.entries())walk.add(direction,i,i===distance-1);
    assert.deepEqual(sent,[directions]);
    assert.equal(shown.length,distance-1);
    assert.deepEqual(staged.at(-1),{type:"walk",directions,guidedSteps:1<<(distance-1)});
  }
});

test("an emptied golden floor saves uninterrupted walking in valid 24-step packets",async()=>{
  const {game,walk,sent,staged}=await walkingAt(13,10);
  game.dungeon.goldenRemaining=0;
  const directions=Array.from({length:55},(_,i)=>i%2?"left":"right");
  for(const [i,direction] of directions.entries())walk.add(direction,i,true);
  assert.deepEqual(sent,[directions.slice(0,24),directions.slice(24,48)]);
  assert.equal(staged[23].guidedSteps,(1<<24)-1);
  assert.deepEqual(walk.take().command.directions,directions.slice(48));
  assert.equal(game.battle,null);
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

test("turning into a wall stages the new facing without sending, including any preceding steps",async()=>{
  const {game,walk,sent,staged}=await walkingAt(12,10);
  walk.add("right",0);
  walk.add("up",150,true);
  assert.deepEqual(sent,[]);
  assert.deepEqual(game.player,{x:13,y:10,facing:"up"});
  walk.add("up",300);
  assert.equal(staged.length,2);
  assert.deepEqual(walk.take().command,{type:"walk",directions:["right","up"],guidedSteps:2});
  assert.equal(walk.take(),null);
});

test("a successful move supersedes a wall turn without shifting the guided bits",async()=>{
  const {walk,sent}=await walkingAt(12,10);
  walk.add("right",0,true);
  walk.add("up",150,true);
  walk.add("right",300);
  assert.deepEqual(sent,[]);
  assert.deepEqual(walk.take().command,{type:"walk",directions:["right","right"],guidedSteps:1});
});

test("returning to the initial facing clears a canceled wall turn from the local draft",async()=>{
  const {game,walk,sent,staged}=await walkingAt(8,3);
  game.player.facing="left";
  walk.add("up",0);
  walk.add("left",150);
  assert.deepEqual(staged,[{type:"walk",directions:["up"]},null]);
  assert.deepEqual(sent,[]);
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
