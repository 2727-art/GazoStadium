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

test("a boundary sends all directions without previewing an encounter, hazard or staircase",async()=>{
  for(const {x,y,direction,encounter,hp} of [
    {x:10,y:10,direction:"right",encounter:2},
    {x:7,y:10,direction:"right",hp:10},
    {x:7,y:10,direction:"right",hp:1},
    {x:8,y:5,direction:"right"},
    {x:12,y:10,direction:"left"},
  ]) {
    const {game,walk,sent,shown}=await walkingAt(x,y);
    if(encounter)game.stepsToEncounter=encounter;
    if(hp)game.hp=hp;
    game.minedFloors.set(80,new Map([[2,"floor"]]));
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
