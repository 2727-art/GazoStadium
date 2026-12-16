"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const engine=import("../quest-engine/game-core.mjs");
const catalogue=import("../quest-engine/gear-catalog.mjs");

const starters={weapon:{id:"s",gearId:"wood-sword",level:0},shield:{id:"b",gearId:"wood-shield",level:0}};
function enter(q,seed,slots=starters) {
  const game=q.createGame();
  q.setGearLoadout(game,slots);
  assert.equal(q.beginExpedition(game,seed).type,"enter");
  return game;
}
function go(q,game,landmark) {
  game.stepsToEncounter=1000;
  assert.ok(q.walkToLandmark(game,landmark));
  const events=[];
  while(game.path.length)events.push(q.tickPath(game));
  return events;
}
function approachChest(q,game,chest) {
  const sides=[[1,0,"left"],[-1,0,"right"],[0,-1,"down"],[0,1,"up"]];
  game.stepsToEncounter=1000;
  for(const [dx,dy,facing] of sides) {
    const x=chest.x+dx,y=chest.y+dy;
    if(q.tileAt(game,x,y)!=="floor" || !q.walkTo(game,x,y))continue;
    while(game.path.length)assert.ok(!q.tickPath(game)?.damage);
    assert.equal(Math.abs(game.player.x-chest.x)+Math.abs(game.player.y-chest.y),1);
    return facing;
  }
  assert.fail("chest must be approachable from an ordinary floor tile");
}
test("the forest rift is reachable from town on foot, by tapping the rift, or by selecting its landmark",async()=>{
  const q=await engine;
  for(const way of ["foot","tap","landmark"]) {
    const game=q.createGame(),target=q.TOWN_TARGETS.goddess;
    if(way==="foot"){
      for(const direction of q.route(game,target.x,target.y))assert.equal(q.step(game,direction).type,"move");
    } else {
      assert.ok(way==="tap"?q.walkTo(game,20,2):q.walkToLandmark(game,"goddess"));
      let event;
      while(game.path.length)event=q.tickPath(game);
      assert.equal(event.type,"goddess");
    }
    assert.equal(q.interact(game).type,"goddess");
    assert.equal(game.zone,"town");
  }
});
test("the public and Firebase packaged expedition engines are identical",()=>{
  for(const file of ["game-core.mjs","dungeon-battle.mjs","gear-catalog.mjs","gear-abilities.mjs","health-state.mjs","accessories.mjs","companions.mjs","grades.mjs"]) {
    const source=dir=>fs.readFileSync(path.join(__dirname,dir,file),"utf8").replaceAll("\r\n","\n");
    assert.equal(source("../quest-engine"),source("../../quest"),"Synchronize "+file+" into functions/quest-engine before shipping");
  }
});
test("walk batches cover a whole encounter interval and stop at the first field event",async()=>{
  const [q,c]=await Promise.all([engine,catalogue]);
  const rules=require("../quest-expedition").createQuestRules(q,c,Error);
  const runId="known-batched-run", requestId="known-walk-request";
  function command(revision,input) {
    return rules.parse({action:"runTurn",runId,revision,requestId,command:input});
  }
  for(const directions of [[],Array(25).fill("right"),["right","invalid"],[null],"right"]) {
    assert.throws(()=>command(0,{type:"walk",directions}),/invalid-argument/);
  }
  const longRoute={type:"walk",directions:Array(24).fill("right")};
  assert.equal(command(0,{...longRoute,guidedSteps:2**23}).command.guidedSteps,2**23);
  assert.throws(()=>command(0,{...longRoute,guidedSteps:2**24}),/invalid-argument/);
  assert.throws(()=>command(0,{type:"strike",x:10,y:8}),/invalid-argument/);
  const scenarios=[
    {start:[10,10],directions:Array(5).fill("right"),count:5,event:"move"},
    {start:[14,10],directions:Array.from({length:24},(_,i)=>i%2?"left":"right"),count:23,event:"encounter",stepsToEncounter:23},
    {start:[11,8],directions:["down","up"],seed:6,count:1,event:"move",discoveredChest:true},
    {start:[10,10],directions:["right","right","right"],count:2,event:"encounter",stepsToEncounter:2},
    {start:[12,10],directions:["right","up","right"],count:2,event:null},
    {start:[7,10],directions:["right","right","left"],count:3,event:"move",hp:1},
    {start:[8,5],directions:["right","right","left"],count:2,event:"descend"},
    {start:[12,10],directions:["left","left","right"],count:2,event:"return"},
  ];
  for(const scenario of scenarios) {
    const state=rules.load({},false,{});
    const seed=scenario.seed ?? 1;
    rules.apply(state,{action:"startRun"},{requestId:runId,seed});
    const game=enter(q,seed);
    const [x,y]=scenario.start;
    game.player={x,y,facing:"down"};
    game.stepsToEncounter=scenario.stepsToEncounter??20;
    game.hp=scenario.hp??game.hp;
    state.run.snapshot=q.serializeExpedition(game);
    const legacy=structuredClone(state);
    const {event}=rules.apply(state,command(0,{type:"walk",directions:scenario.directions}),{});
    let last;
    for(const direction of scenario.directions.slice(0,scenario.count)) {
      last=rules.apply(legacy,command(legacy.run.revision,{type:"step",direction}),{}).event;
    }
    assert.equal(event?.type??null,scenario.event);
    if(scenario.discoveredChest)assert.equal(event.discoveredChest,true);
    assert.deepEqual(event,last);
    if(scenario.hp===1)assert.equal(state.run.snapshot.hp,1);
    if(state.run) {
      assert.equal(state.run.revision,1);
      legacy.run.revision=1;
    }
    assert.deepEqual(state,legacy);
    assert.throws(()=>rules.apply(state,command(0,{type:"walk",directions:["right"]}),{}),/failed-precondition/);
    if(scenario.event==="encounter") {
      assert.throws(()=>rules.apply(state,command(1,{type:"walk",directions:["right"]}),{}),/failed-precondition/);
    }
  }
});
test("the smith starts buying on day one, rewards deep progression, and renews ordinary purchases at midnight in Japan",async()=>{
  const [q,c]=await Promise.all([engine,catalogue]);
  const rules=require("../quest-expedition").createQuestRules(q,c,Error);
  const now=Date.parse("2026-01-31T14:59:59.999Z");
  const state=rules.load({},false,{},now);
  const ordinary=[1,1,2,3];
  const expectedDeep={};
  const expectedOrdinary={};
  for(const [floor,prices] of [
    [undefined,[1,2,4,8]],[1,ordinary],[49,ordinary],[50,[1,2,4,8]],[69,[1,2,4,8]],
    [70,[1,3,6,12]],[89,[1,3,6,12]],[90,[2,4,8,16]],[10000,[2,4,8,16]],
  ]) {
    for(const [index,gearId] of ["bronze-edge","silver-wing","ember-brand","star-ring"].entries()) {
      const id="find-"+(floor??"legacy")+"-"+gearId;
      state.gear.push({id,gearId,level:3,...(floor===undefined?{}:{foundFloor:floor})});
      expectedDeep[id]=prices[index];
      expectedOrdinary[id]=ordinary[index];
    }
  }
  state.gear.push({id:"from-fishing",gearId:"marlin-sword",level:3});
  const first=rules.gearSale(state,now);
  assert.deepEqual(first.quotes,expectedOrdinary);
  assert.deepEqual(first.ordinaryQuotes,expectedOrdinary);
  assert.equal(first.remaining,15);
  assert.equal(first.resetsAt,now+1);
  const setLevel=level=>{
    let xp=0;
    while(q.adventureProgress(xp).level<level)xp=q.adventureProgress(xp).nextLevelXp;
    state.adventure.xp=xp;
  };
  state.adventure.checkpointFloor=90;
  setLevel(50);
  assert.equal(rules.gearSale(state,now).quotes["find-90-star-ring"],8);
  setLevel(90);
  state.adventure.checkpointFloor=70;
  assert.equal(rules.gearSale(state,now).quotes["find-90-star-ring"],12);
  state.adventure.checkpointFloor=90;
  assert.deepEqual(rules.gearSale(state,now).quotes,expectedDeep);
  state.adventure.ordinaryGearSales={resetsAt:now+1,paid:14};
  const sell=(id,price,time)=>rules.apply(state,{action:"sellGear",itemId:id,expectedPrice:price},{receivedAt:time});
  const late=rules.gearSale(state,now);
  assert.equal(late.ordinaryQuotes["find-49-star-ring"],3);
  assert.equal(late.quotes["find-49-star-ring"],undefined);
  assert.throws(()=>sell("find-49-star-ring",3,now));
  assert.equal(sell("find-1-bronze-edge",1,now).payment.delta,1);
  assert.equal(rules.gearSale(state,now).remaining,0);
  assert.equal(sell("find-90-star-ring",16,now).payment.delta,16);
  assert.equal(rules.gearSale(state,now).remaining,0);
  assert.equal(sell("find-49-star-ring",3,now+1).payment.delta,3);
  assert.equal(rules.gearSale(state,now+1).remaining,12);
  // A delayed pre-midnight request must never overwrite the newer daily counter.
  assert.equal(sell("find-1-silver-wing",1,now).payment.delta,1);
  assert.equal(rules.gearSale(state,now+1).remaining,11);
  state.run={};
  assert.deepEqual(rules.gearSale(state,now+1).quotes,{});
  assert.throws(()=>sell("find-50-star-ring",8,now+1));
});

test("a monster's actual floor follows its drop back to town, independently of the run's peak",async()=>{
  const [q,c,battle]=await Promise.all([engine,catalogue,import("../quest-engine/dungeon-battle.mjs")]);
  const rules=require("../quest-expedition").createQuestRules(q,c,Error);
  const state=rules.load({},false,{});
  for(let seed=1;seed<=256;seed++) {
    const game=q.createGame();
    q.beginExpedition(game,seed,50);
    game.battle=battle.createEncounter(50,()=>0);
    game.battle.hp=1;
    state.run={id:"known-expedition",revision:0,peakFloor:70,snapshot:q.serializeExpedition(game),finds:[]};
    const command={action:"runTurn",runId:state.run.id,revision:0,command:{type:"battle",action:"attack"}};
    const {event}=rules.apply(state,command,{});
    if(!event.loot)continue;
    const item=state.gear.find(candidate=>candidate.id===event.loot.itemId);
    assert.equal(item.foundFloor,50);
    assert.deepEqual(state.run.finds,[item.id]);
    state.inventory.scroll=1;
    rules.apply(state,{action:"use",item:"scroll",runId:state.run.id,revision:state.run.revision},{});
    assert.equal(state.run,null);
    assert.equal(state.adventure.checkpointFloor,70);
    assert.equal(state.gear.find(candidate=>candidate.id===item.id).foundFloor,50);
    return;
  }
  assert.fail("expected at least one deterministic battle drop");
});
test("all sixteen collectible models can be awarded at their depth, each instance levels independently",async()=>{
  const q=await engine,c=await catalogue;
  for(const rank of c.RANKS)for(const slot of ["weapon","shield"])
    assert.equal(c.LOOT_GEARS.filter(item=>item.rank===rank && item.slot===slot).length,2);
  const found=new Set();
  for(const floor of [1,3,6,16])for(let seed=0;seed<600;seed++)for(const source of ["chest","gel","bat"]) {
    const reward=q.gearDrop(seed,floor,source);
    assert.deepEqual(q.gearDrop(seed,floor,source),reward);
    const {rank}=c.GEAR_CATALOG[reward.gearId];
    if(floor<3)assert.ok(["R","SR"].includes(rank));
    if(floor<6)assert.notEqual(rank,"LR");
    found.add(reward.gearId);
  }
  assert.equal(found.size,16);
  const blade={id:"a",gearId:"bronze-edge",level:3};
  assert.equal(q.weaponAttack(blade),6);
  assert.equal(q.weaponAttack({...blade,id:"b",level:0}),3);
  assert.equal(c.gearUpgradeCost(blade.gearId,2),60);
  assert.equal(c.gearUpgradeCost(blade.gearId,3),null);
  assert.equal(q.monsterDamage("bat",{id:"c",gearId:"sun-disc",level:2}),1);
});
test("chest odds rise by ten points per floor and repeat every ten floors",async()=>{
  const q=await engine;
  assert.equal(q.chestSpawnChance(1,1),10);
  assert.equal(q.chestSpawnChance(30,30),0);
  assert.equal(q.chestSpawnChance(30,20),100);
  for(const base of [0,10,90,10000])for(let i=1;i<=10;i++)
    assert.equal(q.chestSpawnChance(base+i),i*10);
  // Exercise the real floor generator, not just the displayed percentage.
  for(const floor of [1,5,9,10,11,15,19,20]) {
    const samples=256,rate=q.chestSpawnChance(floor)/100;
    let present=0;
    for(let seed=0;seed<samples;seed++)
      if(q.generateDungeon(seed,floor).chest)present++;
    if(rate===1)assert.equal(present,samples);
    else assert.ok(Math.abs(present/samples-rate)<.09,`B${floor}: ${present}/${samples}`);
  }
});
test("a selected checkpoint stays empty across reloads, stair travel and new runs",async()=>{
  const q=await engine,game=q.createGame();
  for(const [floor,seed] of [[10,6],[20,1],[30,36552],[30,18],[90,42]]) {
    assert.equal(q.beginExpedition(game,seed,floor).type,"enter");
    const normal=q.generateDungeon(seed,floor);
    assert.ok(normal.chest);
    assert.equal(game.dungeon.chest,null);
    assert.deepEqual(game.dungeon.grid,normal.grid);
    q.restoreExpedition(game,q.serializeExpedition(game));
    assert.equal(game.dungeon.chest,null);
    approachChest(q,game,normal.chest);
    const {x,y}=normal.chest;
    assert.equal(q.visibleDungeonChest(game),null);
    assert.equal(q.replayCommand(game,{type:"chest",x,y}),null);
    assert.equal(game.lootedSources.size,0);
    go(q,game,"down");
    assert.deepEqual(game.dungeon.chest,q.generateDungeon(seed,floor+1).chest);
    if(seed===18)assert.ok(game.dungeon.chest,"B31 can still roll a chest");
    q.restoreExpedition(game,q.serializeExpedition(game));
    go(q,game,"up");
    assert.equal(game.floor,floor);
    assert.equal(game.dungeon.chest,null);
    assert.equal(go(q,game,"up").at(-1).type,"return");
  }
});
test("equipment bonuses cannot create a chest on the selected floor but still apply below it",async()=>{
  const q=await engine,game=q.createGame();
  // Seed 13 rolls below 8% on B30 and between 10% and 18% on B31.
  q.setGearLoadout(game,{...starters,legs:{id:"legs",gearId:"legs-star",level:0,abilities:[{id:"chestChance",value:8}]}});
  q.beginExpedition(game,13,30);
  assert.equal(game.chestBonus,8);
  assert.equal(game.dungeon.chest,null);
  const saved=q.serializeExpedition(game);
  q.restoreExpedition(game,{...saved,legacyChestFloor:30,discoveredChests:[30]});
  assert.equal(game.dungeon.chest,null,"even an old discovery cannot restore a checkpoint chest");
  go(q,game,"down");
  assert.equal(q.generateDungeon(13,31).chest,null);
  assert.ok(game.dungeon.chest);
  go(q,game,"up");
  assert.equal(game.dungeon.chest,null);
});
test("descending through B29 still yields the guaranteed B30 chest",async()=>{
  const q=await engine,game=q.createGame();
  q.beginExpedition(game,36552,20);
  for(let floor=21;floor<=30;floor++) {
    go(q,game,"down");
    assert.equal(game.floor,floor);
    assert.deepEqual(game.dungeon.chest,q.generateDungeon(36552,floor).chest);
  }
  const chest=game.dungeon.chest;
  assert.ok(chest);
  approachChest(q,game,chest);
  const event=q.replayCommand(game,{type:"chest",x:chest.x,y:chest.y});
  assert.deepEqual(event.loot,q.gearDrop(36552,30,"chest"));
});
test("chests are discovered by hand and present or absent consistently across reloads and floor changes",async()=>{
  const q=await engine;
  for(let seed=0;seed<24;seed++) {
    const game=enter(q,seed);
    for(let floor=1;floor<=20;floor++) {
      const chest=game.dungeon.chest;
      assert.equal(q.walkToLandmark(game,"chest"),false);
      if(floor%10===0)assert.ok(chest);
      if(chest) {
        const cmd={type:"chest",x:chest.x,y:chest.y};
        assert.equal(q.visibleDungeonChest(game),null);
        assert.equal(q.walkTo(game,chest.x,chest.y),true,"tapping hidden treasure routes like ordinary ground");
        assert.ok(game.path.every(direction=>typeof direction==="string"),"a distant tap cannot queue collection");
        assert.equal(q.replayCommand(game,cmd),null,"cannot collect remotely");
        const facing=approachChest(q,game,chest);
        let reward;
        if(seed%2) {
          assert.ok(q.walkTo(game,chest.x,chest.y));
          assert.deepEqual(game.path,[cmd]);
          reward=q.tickPath(game);
        } else {
          game.player.facing=facing;
          reward=q.interact(game);
        }
        assert.equal(reward.type,"loot");
        assert.deepEqual(reward.loot,q.gearDrop(seed,floor,"chest"));
        assert.equal(q.replayCommand(game,cmd),null);
      } else {
        assert.equal(q.replayCommand(game,{type:"chest",x:game.player.x+1,y:game.player.y}),null);
        assert.equal(game.lootedSources.has(floor+":chest"),false);
      }
      const before=q.serializeExpedition(game);
      const restored=q.createGame();
      q.setGearLoadout(restored,starters);
      q.restoreExpedition(restored,JSON.parse(JSON.stringify(before)));
      assert.deepEqual(restored.dungeon.chest,chest);
      assert.deepEqual(q.serializeExpedition(restored),before);
      if(chest) {
        assert.equal(restored.dungeon.chest.opened,true);
        assert.equal(q.replayCommand(restored,{type:"chest",x:chest.x,y:chest.y}),null);
      }
      go(q,game,"down");
      assert.equal(go(q,game,"up").at(-1).type,"ascend");
      assert.deepEqual(game.dungeon.chest,chest);
      go(q,game,"down");
    }
  }
});
test("only manual exploration reveals nearby chests, including after save and stair travel",async()=>{
  const q=await engine,game=enter(q,6);
  const chest=game.dungeon.chest;
  assert.deepEqual(chest,{x:12,y:9,opened:false});
  const command={type:"chest",x:12,y:9};
  game.stepsToEncounter=1000;
  assert.ok(q.walkToLandmark(game,"down"));
  for(let i=0;i<6;i++)assert.deepEqual(q.tickPath(game),{type:"move"});
  assert.deepEqual(game.player,{x:11,y:9,facing:"down"});
  assert.equal(q.visibleDungeonChest(game),null);
  assert.equal(q.getInteraction(game),null);
  assert.equal(q.replayCommand(game,command),null,"a blind adjacent command cannot loot without discovery");
  assert.equal(q.walkTo(game,12,9),true);
  assert.deepEqual(game.path,["right"]);
  assert.deepEqual(q.tickPath(game),{type:"discoverChest"});
  assert.equal(game.dungeon.chest.opened,false);
  assert.equal(q.getInteraction(game).id,"chest");
  const known=q.serializeExpedition(game);
  assert.deepEqual(known.discoveredChests,[1]);
  q.restoreExpedition(game,JSON.parse(JSON.stringify(known)));
  assert.deepEqual(q.visibleDungeonChest(game),chest);
  go(q,game,"down");go(q,game,"up");
  assert.deepEqual(q.visibleDungeonChest(game),chest);
  assert.equal(q.applyQuestItem(game,"scroll").type,"return");
  q.beginExpedition(game,6);
  assert.equal(q.visibleDungeonChest(game),null,"new visit starts a new hunt");

  // At the same coordinates a hidden cache and a plain piece of floor offer
  // the same distant tap route, even if the tap is directly on the cache.
  const empty=enter(q,6);empty.dungeon.chest=null;
  assert.equal(q.walkTo(game,12,9),q.walkTo(empty,12,9));
  assert.deepEqual(game.path,empty.path);
  game.stepsToEncounter=1000;
  let last;
  while(game.path.length)last=q.tickPath(game);
  assert.deepEqual(last,{type:"move",discoveredChest:true});
  assert.deepEqual(q.visibleDungeonChest(game),chest);
  assert.equal(game.dungeon.chest.opened,false);
  assert.equal(q.replayCommand(game,command).type,"loot");
  const old=q.serializeExpedition(game);
  delete old.discoveredChests;
  q.restoreExpedition(game,old);
  assert.equal(q.visibleDungeonChest(game).opened,true,"legacy claims remain visible");
});
test("replay resumes a random battle without changing its next roll or duplicating victory XP",async()=>{
  const q=await engine,game=enter(q,314159);
  game.stepsToEncounter=1;
  q.walkToLandmark(game,"down");
  const entry=q.tickPath(game);
  assert.equal(entry.type,"encounter");
  assert.equal(game.path.length,0);
  const before=q.serializeExpedition(game);
  const resumed=q.createGame();q.setGearLoadout(resumed,starters);
  q.restoreExpedition(resumed,JSON.parse(JSON.stringify(before)));
  assert.deepEqual(q.serializeExpedition(resumed),before);
  const cmd={type:"battle",action:"attack"};
  let result;
  do {
    result=q.replayCommand(game,cmd);
    assert.deepEqual(q.replayCommand(resumed,cmd),result);
    assert.deepEqual(q.serializeExpedition(resumed),q.serializeExpedition(game));
  } while(game.battle);
  assert.equal(result.outcome,"victory");
  assert.equal(resumed.xp,8);
  assert.equal(q.replayCommand(resumed,cmd),null);
  assert.equal(resumed.xp,8);
  assert.equal(q.applyQuestItem(resumed,"scroll").reason,"scroll");
  assert.equal(q.getEquippedGear(resumed,"weapon").id,"s");
  assert.equal(q.serializeExpedition(resumed),null);
});
test("a legacy snapshot keeps the current chest, historical claims and independent terrain and battle rolls",async()=>{
  const q=await engine,game=enter(q,1);
  assert.equal(game.dungeon.chest,null);
  assert.deepEqual(game.dungeon.up,{x:10,y:10});
  assert.deepEqual(game.dungeon.down,{x:10,y:5});
  assert.equal(game.stepsToEncounter,8);
  assert.deepEqual(q.gearDrop(1,1,"battle-1"),{source:"1:battle-1",gearId:"oak-round"});
  const old=q.serializeExpedition(game);
  for(const key of ["xp","battle","entryFloor","legacyChestFloor","encounterSerial","stepsToEncounter","endureUsed"])delete old[key];
  old.monsters={"1":{"1-gel":0}};
  const resumed=q.createGame({xp:24});
  q.restoreExpedition(resumed,old);
  assert.deepEqual(resumed.dungeon.grid,game.dungeon.grid);
  const oldChest={x:15,y:11,opened:false};
  assert.deepEqual(resumed.dungeon.chest,oldChest);
  assert.deepEqual(resumed.dungeon.monsters,[]);
  assert.equal(resumed.xp,24);
  assert.equal(resumed.stepsToEncounter,8);
  for(const explorer of [resumed,game]) {
    explorer.stepsToEncounter=1;
    q.walkToLandmark(explorer,"down");
    assert.equal(q.tickPath(explorer).kind,"gel");
  }
  assert.deepEqual(resumed.battle,game.battle);
  q.restoreExpedition(resumed,old);
  go(q,resumed,"down");
  assert.equal(resumed.dungeon.chest,null,"only the pre-update current floor retains an unopened chest");
  q.restoreExpedition(resumed,q.serializeExpedition(resumed));
  go(q,resumed,"up");
  assert.deepEqual(resumed.dungeon.chest,oldChest);
  approachChest(q,resumed,oldChest);
  const cmd={type:"chest",x:15,y:11};
  assert.equal(q.replayCommand(resumed,cmd).type,"loot");
  go(q,resumed,"down");
  const oldWithClaim=q.serializeExpedition(resumed);
  delete oldWithClaim.legacyChestFloor;
  q.restoreExpedition(resumed,oldWithClaim);
  go(q,resumed,"up");
  assert.deepEqual(resumed.dungeon.chest,{...oldChest,opened:true});
  approachChest(q,resumed,oldChest);
  assert.equal(q.replayCommand(resumed,cmd),null);
});
test("exhaustion clears all gear while keeping even the current level's unfinished XP",async()=>{
  const q=await engine,game=enter(q,314159);
  game.xp=57;game.hp=1;game.stepsToEncounter=1;
  q.walkToLandmark(game,"down");q.tickPath(game);
  const end=q.replayCommand(game,{type:"battle",action:"guard"});
  assert.equal(end.reason,"exhausted");
  assert.equal(game.lootedSources.size,0);
  assert.deepEqual(game.gearLoadout,{weapon:null,shield:null});
  assert.equal(game.xp,57);
  assert.equal(q.beginExpedition(game,4).type,"needsGear");
  assert.equal(game.zone,"town");
  assert.equal(q.replayCommand(game,{type:"interact"}),null);
});

test("old town saves start full once and changing an HP shield cannot heal",async()=>{
  const [core,catalog]=await Promise.all([engine,catalogue]);
  const rules=require("../quest-expedition").createQuestRules(core,catalog,Error);
  const starter=rules.load({},false,{});
  const shield={id:"previous-silver",gearId:"silver-wing",level:0,abilities:[{id:"maxHp",value:6}]};
  const raw={...starter,equipmentVersion:1,gear:[...starter.gear,shield],equipped:{...starter.equipped,shield:shield.id}};
  delete raw.adventure.hp;
  const migrated=rules.load(raw,false,{});
  assert.equal(migrated.adventure.hp,26);
  rules.apply(migrated,{action:"equipGear",itemId:starter.equipped.shield},{});
  assert.equal(migrated.adventure.hp,20);
  rules.apply(migrated,{action:"equipGear",itemId:shield.id},{});
  assert.equal(migrated.adventure.hp,20);
  const game=core.createGame();
  core.beginExpedition(game,91);
  game.hp=3;
  const injured=rules.load({...raw,run:{snapshot:core.serializeExpedition(game)}},false,{});
  assert.equal(injured.adventure.hp,3);
  const restored=rules.load({...raw,run:null,adventure:{...migrated.adventure,hp:4}},false,{});
  assert.equal(restored.adventure.hp,4);
});

test("shield changes preserve spent HP and clamp excess HP across town, expedition and saved state",async()=>{
  const [core,catalog]=await Promise.all([engine,catalogue]);
  const rules=require("../quest-expedition").createQuestRules(core,catalog,Error);
  const starter=rules.load({},false,{});
  const shield={id:"health-shield",gearId:"drake-scale",level:0,
    abilities:[{id:"maxHp",value:12},{id:"maxHpPercent",value:9}]};
  const oldShieldId=starter.equipped.shield;
  let state=rules.load({...starter,equipmentVersion:1,gear:[...starter.gear,shield],
    adventure:{...starter.adventure,xp:core.adventureProgress(0).nextLevelXp,hp:11}},false,{});
  function reload() {
    state=rules.load(structuredClone({...state,equipmentVersion:1}),false,{});
  }
  function act(order) {
    const run=state.run?{runId:state.run.id,revision:state.run.revision}:{};
    return rules.apply(state,{...run,...order},{requestId:"health-run",seed:91,balance:100}).event;
  }
  const equip=itemId=>act({action:"equipGear",itemId});
  const rest=()=>act({action:"restInn",expectedCost:rules.prices.inn});
  equip(shield.id);
  reload();
  assert.equal(state.adventure.hp,11);
  assert.equal(rest().amount,24); // Lv.2: 22 + 12 + floor(22 * 9%) = 35.
  assert.equal(state.adventure.hp,35);
  equip(oldShieldId);
  assert.equal(state.adventure.hp,22);
  equip(shield.id);
  assert.equal(state.adventure.hp,22);
  rest();
  act({action:"startRun"});
  reload();
  assert.equal(state.run.snapshot.hp,35);
  equip(shield.id);
  assert.equal(state.run.snapshot.hp,35); // HP above the unmodified cap survives an expedition reload.
  equip(oldShieldId);
  assert.equal(state.run.snapshot.hp,22);
  equip(shield.id);
  reload();
  assert.equal(state.run.snapshot.hp,22);
  assert.equal(state.adventure.hp,22);
  assert.equal(act({action:"runTurn",command:{type:"interact"}}).type,"return");
  reload();
  assert.equal(state.run,null);
  assert.equal(state.adventure.hp,22);
});
