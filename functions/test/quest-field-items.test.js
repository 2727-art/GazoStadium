"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const core = import("../../quest/game-core.mjs");

test("town lighting changes at 05:00, 10:00 and 18:00 Japan time and stays night past midnight", async () => {
  const {townPeriodAt} = await import("../../quest/town-time.mjs");
  for (const [instant, expected] of [
    ["2026-11-30T19:59:59.999Z", "night"],
    ["2026-11-30T20:00:00.000Z", "morning"],
    ["2026-12-01T00:59:59.999Z", "morning"],
    ["2026-12-01T01:00:00.000Z", "day"],
    ["2026-12-01T08:59:59.999Z", "day"],
    ["2026-12-01T09:00:00.000Z", "night"],
    ["2026-12-01T15:00:00.000Z", "night"],
  ]) {
    assert.equal(townPeriodAt(Date.parse(instant)), expected, instant);
  }
});

test("town seasons change at midnight in Japan on the first of March, June, September and December", async () => {
  const {townSeasonAt}=await import("../../quest/town-time.mjs");
  for(const [instant,before,after] of [
    ["2028-03-01T00:00:00+09:00","winter","spring"],
    ["2028-06-01T00:00:00+09:00","spring","summer"],
    ["2028-09-01T00:00:00+09:00","summer","autumn"],
    ["2028-12-01T00:00:00+09:00","autumn","winter"],
    ["2029-01-01T00:00:00+09:00","winter","winter"],
  ]) {
    const midnight=Date.parse(instant);
    assert.equal(townSeasonAt(midnight-1),before,instant);
    assert.equal(townSeasonAt(midnight),after,instant);
  }
});

test("seasonal trees cast towards the same world direction even when their artwork is mirrored", async () => {
  const {townShadowFrame}=await import("../../quest/town-shadow-frames.mjs");
  for(const tree of ["tree","pine","tree-spring","tree-autumn","tree-autumn-gold","tree-winter","pine-winter"]) {
    for(const flip of [false,true]) {
      const frame=period=>townShadowFrame(tree,period,flip);
      const [,,morningWidth,,morningLeft]=frame("morning");
      const [,,dayWidth,,dayLeft]=frame("day");
      const [,,rootWidth,,rootLeft]=frame("night");
      const root=rootLeft+rootWidth/2;
      assert.ok(morningLeft+morningWidth/2<root && dayLeft+dayWidth/2>root,tree);
      assert.ok(morningWidth>dayWidth && dayWidth>rootWidth,tree);
    }
  }
});

function arrive(q, game, landmark) {
  // These cases isolate terrain and items. Encounter cadence has its own suite.
  game.stepsToEncounter=1000;
  assert.ok(q.walkToLandmark(game, landmark));
  let event;
  while (game.path.length) {
    event = q.tickPath(game);
    assert.equal(event?.damage, undefined, "an automatic route should avoid crystal floors");
  }
  return event;
}

function nextCrystal(q, game) {
  return Object.entries({up:[0,-1], down:[0,1], left:[-1,0], right:[1,0]}).find(
    ([, [dx,dy]]) => q.tileAt(game, game.player.x + dx, game.player.y + dy) === "shards",
  )?.[0];
}

test("the shop building and entrance lead to the shop without crossing the cave gate", async () => {
  const q = await core;
  const game = q.createGame();
  for (const [x,y] of [[17,3], [17,5]]) {
    assert.ok(q.walkTo(game,x,y));
    let action;
    while (game.path.length) action = q.tickPath(game);
    assert.equal(action.type, "shop");
    assert.equal(q.getInteraction(game).id, "shop");
    assert.equal(game.zone, "town");
  }
  assert.equal(arrive(q,game,"forge").type, "forge");
  assert.equal(arrive(q,game,"gate").type, "enter");
});

test("the north inn can be reached from its building, town guide, or doorstep", async () => {
  const q=await core, game=q.createGame();
  assert.ok(q.walkTo(game,9,3));
  let event;
  while(game.path.length)event=q.tickPath(game);
  assert.equal(event.type,"inn");
  assert.equal(arrive(q,game,"inn").type,"inn");
  assert.equal(q.step(game,"down").type,"move");
  assert.equal(q.interact(game).type,"inn");
  assert.equal(arrive(q,game,"gate").type,"enter");
  assert.equal(q.walkToLandmark(game,"inn"),false);
});

test("the ranch can be approached on foot or by map and is available only in town", async () => {
  const q = await core;
  const game = q.createGame();
  const {x,y} = q.TOWN_TARGETS.ranch;
  assert.ok(q.walkTo(game,x,y));
  const events = [];
  while (game.path.length) events.push(q.tickPath(game)?.type);
  assert.ok(events.length > 1);
  assert.ok(events.slice(0,-1).every(type => type === "move"));
  assert.equal(events.at(-1),"ranch");
  assert.equal(game.zone,"town");
  assert.equal(q.step(game,"down").type,"move");
  assert.equal(q.getInteraction(game)?.id,"ranch");
  assert.equal(q.interact(game).type,"ranch");
  assert.equal(arrive(q,game,"gate").type,"enter");
  assert.equal(q.walkToLandmark(game,"ranch"),false);
});

const directions={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};

test("every contact between a walkable bank or bridge and river water offers fishing in place", async () => {
  const q=await core, game=q.createGame();
  const facings=new Set();
  for(let y=0;y<q.ROWS;y++)for(let x=0;x<q.COLS;x++) {
    for(const [facing,[dx,dy]] of Object.entries(directions)) {
      const pose={x,y,facing}, water={x:x+dx,y:y+dy};
      const contact=q.isWalkable(game,x,y) && q.tileAt(game,water.x,water.y)==="water";
      assert.deepEqual(q.getFishingWater(pose),contact?water:null);
      if(!contact)continue;
      facings.add(facing);
      game.player={...pose};
      assert.equal(q.getInteraction(game)?.id,"fishing");
      assert.deepEqual(q.interact(game),{type:"fishing"});
      assert.deepEqual(q.step(game,facing),{type:"fishing"});
      assert.deepEqual(game.player,pose);
    }
  }
  assert.equal(facings.size,4);
  for(const invalid of [null,{}, {x:0,y:8,facing:"toString"}, {x:0,y:8,facing:["down"]},
    {x:"0",y:8,facing:"down"}, {x:-1,y:9,facing:"right"}, {x:0,y:8.9,facing:"down"}]) {
    assert.equal(q.getFishingWater(invalid),null);
  }
  game.player={x:0,y:8,facing:"left"};
  assert.equal(q.step(game,"left"),null);
  assert.notEqual(q.getInteraction(game)?.id,"fishing");
});

test("tapping any stretch of river reaches a nearby bank without opening fishing along the route", async () => {
  const q=await core, map=q.createGame();
  const shores=new Set();
  for(let y=0;y<q.ROWS;y++)for(let x=0;x<q.COLS;x++) {
    if(q.tileAt(map,x,y)!=="water")continue;
    const game=q.createGame();
    assert.ok(q.walkTo(game,x,y));
    while(game.path.length>1)assert.equal(q.tickPath(game)?.type,"move");
    const {x:bankX,y:bankY}=game.player;
    assert.equal(q.tickPath(game)?.type,"fishing");
    assert.equal(game.path.length,0);
    assert.equal(game.player.x,bankX);assert.equal(game.player.y,bankY);
    const water=q.getFishingWater(game.player);
    if(Object.values(directions).some(([dx,dy])=>q.isWalkable(map,x+dx,y+dy))) {
      assert.deepEqual(water,{x,y});
    } else {
      assert.equal(Math.abs(water.x-x)+Math.abs(water.y-y),1);
    }
    shores.add(bankX+","+bankY);
  }
  assert.ok(shores.size>2);
  assert.equal(q.walkToLandmark(map,"fishing"),false);
  // Crossing the main bridge should not start fishing.
  for(const [x,y] of [[5,11],[5,12],[5,13]]) {
    assert.ok(q.walkTo(map,x,y));
    while(map.path.length)assert.equal(q.tickPath(map)?.type,"move");
  }
  assert.equal(arrive(q,map,"fountain").type,"fountain");
});

test("the side pier is water and unfinished casts there resume from the main bridge",async()=>{
  const q=await core, game=q.createGame(), shore={x:5,y:12,facing:"right"};
  assert.equal(q.TOWN_OBJECTS.some(obj=>obj.kind==="pier"),false);
  assert.equal(q.tileAt(game,6,12),"water");
  assert.equal(q.isWalkable(game,6,12),false);
  assert.equal(q.tileAt(game,5,12),"bridge");
  for(const old of [undefined,{x:6,y:12,facing:"down"}]) {
    game.player=q.resumeFishingShore(old);
    assert.deepEqual(game.player,shore);
    assert.deepEqual(q.getFishingWater(game.player),{x:6,y:12});
    assert.deepEqual(q.step(game,"right"),{type:"fishing"});
    assert.deepEqual(game.player,shore);
  }
  const otherBank={x:0,y:8,facing:"down"};
  assert.deepEqual(q.resumeFishingShore(otherBank),otherBank);
});

test("each seeded floor has visible crystals and a safe walk between both stairs", async () => {
  const q = await core;
  for (let seed=0; seed<50; seed++) {
    const game = q.createGame({seed});
    arrive(q,game,"gate");
    const first = game.dungeon.grid;
    assert.equal(first.flat().filter(tile => tile === "shards").length, 6);
    assert.ok(nextCrystal(q,game));
    assert.equal(arrive(q,game,"down").type, "descend");
    assert.equal(arrive(q,game,"up").type, "ascend");
    assert.deepEqual(game.dungeon.grid, first);
    assert.equal(arrive(q,game,"up").type, "return");
    assert.equal(game.hp, q.MAX_HP);
  }
});

test("the equipped shield's level controls damage and items take effect in the dungeon", async () => {
  const q = await core;
  const game = q.createGame({seed:42,avatar:"heroine"});
  q.setShieldLevels(game,{wood:1,iron:3});
  assert.equal(q.canUseQuestItem(game,"scroll"), false);
  arrive(q,game,"gate");
  assert.equal(q.applyQuestItem(game,"herb"), null);
  assert.equal(q.step(game,nextCrystal(q,game)).damage, 4);
  assert.equal(game.hp, 16);
  assert.deepEqual(q.applyQuestItem(game,"herb"), {type:"heal",amount:4});
  arrive(q,game,"down");
  q.setShield(game,"iron");
  assert.equal(q.step(game,nextCrystal(q,game)).damage, 1);
  game.hp=2;
  assert.deepEqual(q.applyQuestItem(game,"herb"), {type:"heal",amount:10});
  assert.equal(game.hp,12);
  assert.deepEqual(q.applyQuestItem(game,"scroll"), {type:"return",reason:"scroll"});
  assert.equal(game.zone,"town");
  assert.equal(game.hp,12);
  assert.equal(game.shield,"iron");
  assert.equal(game.avatar,"heroine");
  assert.deepEqual(game.shieldLevels,{wood:1,iron:3});
  assert.deepEqual(q.applyQuestItem(game,"herb"),{type:"heal",amount:8});
  assert.equal(q.applyQuestItem(game,"herb"),null);
  game.hp=9;
  arrive(q,game,"gate");
  assert.equal(game.hp,9);
  game.hp=1;
  assert.deepEqual(q.step(game,nextCrystal(q,game)),{type:"return",reason:"exhausted",damage:1});
  assert.equal(game.zone,"town");
  assert.equal(game.hp,1);
});

function crystalWalls(q,game) {
  return game.dungeon.grid.flatMap((row,y)=>row.flatMap((tile,x)=>q.isCrystalWall(tile)?[{x,y}]:[]));
}

function tapCrystal(q,game,wall) {
  game.stepsToEncounter=1000;
  assert.ok(q.walkTo(game,wall.x,wall.y));
  let action;
  while (game.path.length) {
    action=q.tickPath(game);
    if(action?.type!=="strike") assert.equal(action?.type,"move");
  }
  assert.equal(action.type,"strike");
  return action;
}

test("crystal walls give a safe two-sided passage and respond to a field tap", async () => {
  const q = await core;
  for (let seed=0;seed<80;seed++) {
    const game=q.createGame({seed,weapon:"iron"});
    arrive(q,game,"gate");
    const walls=crystalWalls(q,game);
    assert.ok(walls.length);
    for (const wall of walls) {
      const {x,y}=wall;
      assert.equal(q.isWalkable(game,x,y),false);
      const open=(x,y)=>q.tileAt(game,x,y)==="floor";
      assert.ok(open(x-1,y) && open(x+1,y) || open(x,y-1) && open(x,y+1));
      assert.deepEqual(tapCrystal(q,game,wall),{type:"strike",damage:4,remaining:0,weapon:"iron",x,y});
      assert.equal(q.isWalkable(game,x,y),true);
      assert.equal(game.hp,q.MAX_HP);
    }
    assert.equal(arrive(q,game,"down").type,"descend");
  }
});

test("wood strikes twice, a mined passage lasts across stairs, and a new expedition renews it", async () => {
  const q=await core;
  const game=q.createGame({seed:314159});
  arrive(q,game,"gate");
  const wall=crystalWalls(q,game)[0];
  const {x,y}=wall;
  assert.equal(game.weapon,"wood");
  assert.equal(q.setWeapon(game,"unknown"),false);
  assert.deepEqual(tapCrystal(q,game,wall),{type:"strike",damage:2,remaining:2,weapon:"wood",x,y});
  assert.equal(q.isWalkable(game,x,y),false);
  assert.equal(q.tileAt(game,x,y),"vein-cracked");
  assert.deepEqual(q.getInteraction(game),{id:"vein",label:"結晶壁を砕く",x,y});
  assert.equal(q.interact(game).remaining,0);
  assert.equal(q.step(game,game.player.facing).type,"move");
  assert.deepEqual({x:game.player.x,y:game.player.y},wall);
  arrive(q,game,"down");
  arrive(q,game,"up");
  assert.equal(q.tileAt(game,x,y),"floor");
  assert.equal(q.applyQuestItem(game,"scroll").type,"return");
  assert.equal(q.setWeapon(game,"iron"),true);
  arrive(q,game,"gate");
  assert.equal(q.tileAt(game,x,y),"vein");
  assert.equal(tapCrystal(q,game,wall).remaining,0);
});
