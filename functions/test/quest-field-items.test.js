"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const core = import("../../quest/game-core.mjs");

test("town lighting changes at 05:00, 10:00, 16:00 and 18:00 Japan time and stays night past midnight", async () => {
  const {townPeriodAt} = await import("../../quest/town-time.mjs");
  for (const [instant, expected] of [
    ["2026-11-30T19:59:59.999Z", "night"],
    ["2026-11-30T20:00:00.000Z", "morning"],
    ["2026-12-01T00:59:59.999Z", "morning"],
    ["2026-12-01T01:00:00.000Z", "day"],
    ["2026-12-01T06:59:59.999Z", "day"],
    ["2026-12-01T07:00:00.000Z", "dusk"],
    ["2026-12-01T08:59:59.999Z", "dusk"],
    ["2026-12-01T09:00:00.000Z", "night"],
    ["2026-12-01T15:00:00.000Z", "night"],
  ]) {
    assert.equal(townPeriodAt(Date.parse(instant)), expected, instant);
  }
});

test("the village light fades between existing plates over ten minutes without an abrupt jump at the hour",async()=>{
  const {townLightAt,townLight}=await import("../../quest/town-time.mjs");
  const periods=["morning","day","night"];
  function weights({from,to,blend,warmth}) {
    assert.ok(periods.includes(from)&&periods.includes(to));
    return [...periods.map(p=>(p===from?1-blend:0)+(p===to?blend:0)),warmth];
  }
  for(const [hour,before,after] of [
    ["05","night","morning"],["10","morning","day"],["16","day","dusk"],["18","dusk","night"]
  ]) {
    const boundary=Date.parse("2026-04-01T"+hour+":00:00+09:00");
    const start=weights(townLight(before)),end=weights(townLight(after));
    const at=minutes=>weights(townLightAt(boundary+minutes*60000));
    assert.deepEqual(at(-5),start);
    assert.deepEqual(at(5),end);
    for(let i=-5;i<=5;i++) {
      const a=at(i),t=(i+5)/10,mix=t*t*(3-2*t);
      for(let j=0;j<a.length;j++)assert.ok(Math.abs(a[j]-(start[j]+(end[j]-start[j])*mix))<1e-9);
    }
  }
  const dusk=townLightAt(Date.parse("2026-04-01T17:00:00+09:00"));
  assert.equal(dusk.warmth,1);
  assert.equal(dusk.to,"night");
  assert.ok(dusk.blend>0&&dusk.blend<1);
});

test("a shop clock sample corrects both the Japanese season and the light and keeps advancing offline",async t=>{
  const {townPeriodAt,townSeasonAt,syncTownClock}=await import("../../quest/town-time.mjs?offset-test");
  let device=Date.parse("2026-05-31T08:00:00+09:00");
  t.mock.method(Date,"now",()=>device);
  assert.equal(townPeriodAt(),"morning");
  assert.equal(townSeasonAt(),"spring");
  syncTownClock(Date.parse("2026-06-01T17:59:59+09:00"));
  assert.equal(townSeasonAt(),"summer");
  assert.equal(townPeriodAt(),"dusk");
  device+=1000;
  syncTownClock(undefined);
  assert.equal(townPeriodAt(),"night");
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
    assert.equal(event?.damage, undefined, "walking must preserve HP");
  }
  return event;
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

test("the guild north of the noticeboard and the board each have their own reachable entrance", async () => {
  const q=await core, game=q.createGame();
  assert.ok(q.TOWN_TARGETS.guild.y<q.TOWN_TARGETS.board.y);
  for(const [x,y,id] of [[13,3,"guild"],[13,4,"guild"],[13,6,"board"],[13,7,"board"]]) {
    assert.ok(q.walkTo(game,x,y));
    let event;
    while(game.path.length)event=q.tickPath(game);
    assert.equal(event.type,id);
    assert.equal(q.getInteraction(game).id,id);
  }
  assert.equal(arrive(q,game,"guild").type,"guild");
  assert.equal(q.isWalkable(game,13,3),false);
  assert.equal(arrive(q,game,"gate").type,"enter");
  assert.equal(q.walkToLandmark(game,"guild"),false);
});

test("the campfire can be used from four sides while the adjoining riverbank still allows fishing", async () => {
  const q=await core, game=q.createGame();
  const {x,y}=q.TOWN_TARGETS.campfire;
  assert.equal(q.isWalkable(game,x,y),false);
  assert.equal(arrive(q,game,"campfire").type,"campfire");
  for(const [dx,dy,facing] of [[-1,0,"right"],[1,0,"left"],[0,-1,"down"],[0,1,"up"]]) {
    game.player={x:x+dx,y:y+dy,facing};
    assert.ok(q.isWalkable(game,game.player.x,game.player.y));
    assert.equal(q.interact(game).type,"campfire");
    assert.equal(q.step(game,facing).type,"campfire");
    assert.ok(q.walkTo(game,x,y));
    assert.equal(q.tickPath(game).type,"campfire");
    assert.deepEqual(game.player,{x:x+dx,y:y+dy,facing});
  }
  game.player.facing="down";
  assert.equal(q.interact(game).type,"fishing");
  assert.equal(arrive(q,game,"campfire").type,"campfire");
  assert.equal(game.player.facing,"up");
});

test("the sword, shield and guide lead across the bridge to the southwest bank", async () => {
  const q=await core,game=q.createGame();
  const relics=q.TOWN_OBJECTS.filter(object=>object.relic);
  assert.deepEqual(relics.map(object=>object.relic),["sword","shield"]);
  let crossedBridge=false;
  for(const {x,y} of relics) {
    assert.ok(q.walkTo(game,Math.floor(x),Math.floor(y)));
    let event;
    while(game.path.length) {
      event=q.tickPath(game);
      if(q.tileAt(game,game.player.x,game.player.y)==="bridge")crossedBridge=true;
    }
    assert.equal(event.type,"relics");
    assert.deepEqual(game.player,{x:2,y:15,facing:"up"});
    assert.equal(q.getInteraction(game).id,"relics");
    assert.equal(q.interact(game).type,"relics");
  }
  assert.ok(crossedBridge);
  for(const [x,y] of [[11,5],[12,5],[12,6]]) {
    assert.ok(q.walkTo(game,x,y));
    while(game.path.length)assert.equal(q.tickPath(game).type,"move");
  }
  assert.equal(arrive(q,game,"relics").type,"relics");
  assert.equal(arrive(q,game,"guild").type,"guild");
  assert.equal(arrive(q,game,"board").type,"board");
  assert.equal(arrive(q,game,"gate").type,"enter");
  assert.equal(q.walkToLandmark(game,"relics"),false);
});

test("the south road leads to the stadium and remains open when passing to the relics", async () => {
  const q=await core,game=q.createGame();
  const {x,y}=q.TOWN_TARGETS.stadium;
  assert.equal(q.tileAt(game,x,y),"path");
  assert.ok(q.walkTo(game,x,y));
  let event,crossed=false;
  while(game.path.length) {
    event=q.tickPath(game);
    if(q.tileAt(game,game.player.x,game.player.y)==="bridge")crossed=true;
  }
  assert.ok(crossed);
  assert.equal(event.type,"stadium");
  assert.deepEqual(game.player,{x:5,y:15,facing:"down"});
  assert.equal(q.step(game,"down").type,"stadium");
  assert.equal(q.interact(game).type,"stadium");
  assert.equal(arrive(q,game,"relics").type,"relics");
  assert.equal(arrive(q,game,"stadium").type,"stadium");
  assert.equal(arrive(q,game,"gate").type,"enter");
  assert.equal(q.walkToLandmark(game,"stadium"),false);
});

test("only the ranch's current statues have plaques, walk routes and interactive plinths",async()=>{
  const q=await core,game=q.createGame();
  assert.deepEqual(q.activeStatueTargets(game),[]);
  for(const kind of ['challenge','harvest','dual'])assert.equal(q.walkToLandmark(game,kind+'Statue'),false);
  game.statues=[{kind:'challenge',name:'星の管理人'},{kind:'harvest',name:'川の管理人'}];
  const [west,east]=q.activeStatueTargets(game);
  for(const site of [west,east]) {
    assert.equal(q.isWalkable(game,site.x,site.y-1),false);
    assert.equal(q.isWalkable(game,site.x,site.y),true);
    assert.equal(arrive(q,game,site.id).kind,site.kind);
    // Tapping either the statue's own tile or the approach tile reaches its plaque.
    for(const row of [site.y-1,site.y]) {
      assert.ok(q.walkTo(game,site.x,row));
      let event;while(game.path.length)event=q.tickPath(game);
      assert.deepEqual(event,{type:'statue',kind:site.kind});
    }
    game.player={x:site.x-1,y:site.y-1,facing:'right'};
    assert.deepEqual(q.interact(game),{type:'statue',kind:site.kind});
  }
  assert.equal(q.walkToLandmark(game,'dualStatue'),false);
  game.statues=[{kind:'dual',name:'二冠の管理人'}];
  assert.equal(q.walkToLandmark(game,'challengeStatue'),false);
  assert.equal(q.walkToLandmark(game,'harvestStatue'),false);
  assert.equal(q.isWalkable(game,east.x,east.y-1),true);
  assert.deepEqual(arrive(q,game,'dualStatue'),{type:'statue',kind:'dual'});
  assert.equal(arrive(q,game,'ranch').type,'ranch');
  assert.equal(arrive(q,game,'gate').type,'enter');
  assert.equal(q.walkToLandmark(game,'dualStatue'),false);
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

test("all dungeon terrain is either ordinary floor, natural wall or stairs; both stairs are reachable at 1 HP", async () => {
  const q=await core;
  const kinds=new Set(["floor","wall","up","down"]);
  for (let seed=0;seed<40;seed++) {
    for (const floor of [1,10,11,99,200,10001]) {
      const game=q.createGame();
      q.beginExpedition(game,seed,floor);
      game.hp=1;
      const first=game.dungeon.grid;
      for (const row of first) for (const tile of row) assert.ok(kinds.has(tile));
      assert.equal(arrive(q,game,"down").type,"descend");
      assert.equal(arrive(q,game,"up").type,"ascend");
      assert.deepEqual(game.dungeon.grid,first);
      assert.equal(arrive(q,game,"up").type,"return");
      assert.equal(game.hp,1);
    }
  }
});

test("old mined passages and crystal patches load as ordinary floor without moving the player or their opened chest", async () => {
  const q=await core;
  // Coordinates from floor 10 of seed 314159 before removal of mining.
  const game=q.createGame(), pose={x:7,y:4,facing:"left"};
  q.restoreExpedition(game,{seed:314159,floor:10,entryFloor:1,hp:1,xp:12,player:pose,
    mined:{10:{103:"floor",122:"vein-cracked"}},looted:["10:chest"],stepsToEncounter:100});
  assert.deepEqual(game.player,pose);
  assert.deepEqual(game.dungeon.chest,{x:1,y:6,opened:true});
  assert.equal(game.hp,1);
  assert.equal(game.xp,12);
  for (const [x,y] of [[7,4],[2,5],[3,3]]) {
    assert.equal(q.tileAt(game,x,y),"floor");
    assert.ok(q.walkTo(game,x,y));
    while(game.path.length)assert.deepEqual(q.tickPath(game),{type:"move"});
    assert.equal(game.hp,1);
  }
  assert.equal(q.serializeExpedition(game).mined,undefined);
  assert.equal(arrive(q,game,"down").type,"descend");
  assert.equal(arrive(q,game,"up").type,"ascend");
  assert.deepEqual(game.dungeon.chest,{x:1,y:6,opened:true});
  assert.equal(q.tileAt(game,2,5),"floor");
});

test("high herbs heal outside combat in both locations and antidotes require active poison", async () => {
  const q=await core, game=q.createGame({grade:1});
  for(const zone of ["town","dungeon"]) {
    if(zone==="dungeon")arrive(q,game,"gate");
    assert.equal(game.zone,zone);
    assert.equal(q.applyQuestItem(game,"antidote"),null);
    game.hp=q.maxHp(game);
    assert.equal(q.applyQuestItem(game,"highHerb"),null);
    game.hp=5;
    game.challengeGrace=false;
    assert.deepEqual(q.applyQuestItem(game,"highHerb"),{type:"heal",amount:30,item:"highHerb"});
    game.challengeGrace=true;
    assert.equal(q.applyQuestItem(game,"highHerb").amount,36);
    assert.equal(game.hp,71);
  }
});

test("herbs, scrolls and equipped gear persist across the path back to town", async () => {
  const q=await core;
  const game=q.createGame({seed:42,avatar:"heroine"});
  q.setShieldLevels(game,{wood:1,iron:3});
  assert.equal(q.canUseQuestItem(game,"scroll"),false);
  arrive(q,game,"gate");
  assert.equal(q.applyQuestItem(game,"herb"),null);
  game.hp=16;
  assert.deepEqual(q.applyQuestItem(game,"herb"),{type:"heal",amount:4});
  arrive(q,game,"down");
  q.setShield(game,"iron");
  game.hp=2;
  assert.deepEqual(q.applyQuestItem(game,"herb"),{type:"heal",amount:10});
  assert.deepEqual(q.applyQuestItem(game,"scroll"),{type:"return",reason:"scroll"});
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
});
