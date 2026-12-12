"use strict";
const assert=require("node:assert/strict");
const test=require("node:test");
const core=import("../quest-engine/game-core.mjs");
const combat=import("../quest-engine/dungeon-battle.mjs");
const catalog=import("../quest-engine/gear-catalog.mjs");

test("a blessing above rank 99 costs twice its next rank and still requires sufficient marks",()=>{
  const {applyUpgrade}=require("../quest-blessings");
  const state={marks:202,blessings:{attack:100}};
  const order={blessing:"attack",expectedRank:100,expectedCost:202};
  assert.equal(applyUpgrade(state,order,assert.ok).event.rank,101);
  assert.equal(state.marks,0);
  assert.throws(()=>applyUpgrade(state,{...order,expectedRank:101,expectedCost:204},assert.ok));
  assert.deepEqual(state.blessings,{attack:101});
});

test("blessings scale equipped fighting stats and maximum health without healing",async()=>{
  const [q,{battleTurn,createEncounter,MAX_ADVENTURE_XP}]=await Promise.all([core,combat]);
  const game=q.createGame({xp:MAX_ADVENTURE_XP});
  q.setGearLoadout(game,{
    weapon:{id:"s",gearId:"iron-sword",level:0},
    shield:{id:"h",gearId:"iron-shield",level:0},
  });
  // At level 99 this equipment yields 87 attack, 47 defense and 216 HP.
  game.hp=80;
  game.blessings={attack:10,defense:10,vitality:10};
  assert.equal(q.maxHp(game),248);
  assert.equal(game.hp,80);
  game.battle={...createEncounter(1,()=>0),hp:1000,maxHp:1000,attack:100,armor:10};
  const strike=battleTurn(game,"attack",()=>99);
  assert.equal(strike.attack.hits[0].damage,86);
  assert.equal(game.hp,32);
});

test("blessed adventure XP carries across reloads and death, and the level cap is honored",async()=>{
  const [q,c,{createEncounter,MAX_ADVENTURE_XP,battleTurn}]=await Promise.all([core,catalog,combat]);
  const rules=require("../quest-expedition").createQuestRules(q,c,Error);
  let state=rules.load({blessings:{adventure:1,vitality:10}},false,{});
  rules.apply(state,{action:"startRun"},{seed:5,requestId:"known-blessed-expedition"});
  const turn=()=>rules.apply(state,{action:"runTurn",runId:state.run.id,revision:state.run.revision,command:{type:"battle",action:"attack"}},{}).event;
  for(let i=0;i<7;i++) {
    state.run.snapshot.battle={...createEncounter(1,()=>0),hp:1};
    assert.equal(turn().outcome,"victory");
    state=rules.load({...state,equipmentVersion:1},false,{});
  }
  assert.equal(state.adventure.xp,138);
  assert.equal(state.adventure.xpRemainder,72);
  state.run.snapshot.battle={...createEncounter(1,()=>0),hp:1000,attack:1000};
  assert.equal(turn().reason,"exhausted");
  state=rules.load({...state,equipmentVersion:1},false,{});
  assert.equal(state.adventure.xpRemainder,72);
  assert.equal(state.adventure.hp,1);
  assert.equal(state.blessings.vitality,10);
  const capped=q.createGame({xp:MAX_ADVENTURE_XP-1,xpRemainder:98,blessings:{adventure:10}});
  capped.floor=1;capped.battle={...createEncounter(1,()=>0),hp:1};
  assert.equal(battleTurn(capped,"attack",()=>99).xpGain,1);
  assert.equal(capped.xpRemainder,0);
});

test("loot odds give extra monster drops on the same seeds and keep existing finds identical",async()=>{
  const [q,{createEncounter}]=await Promise.all([core,combat]);
  assert.equal(q.monsterDropChance(0),0.08);
  assert.equal(q.monsterDropChance(10),30/260);
  assert.ok(q.monsterDropChance(100000)>q.monsterDropChance(99999));
  function victory(seed,rank) {
    const game=q.createGame({seed,blessings:{loot:rank}});
    game.floor=10;game.zone="dungeon";game.battle={...createEncounter(10,()=>0),hp:1};
    return q.replayCommand(game,{type:"battle",action:"attack"}).loot;
  }
  let retained=0,extra=0;
  for(let seed=1;seed<=512;seed++) {
    const regular=victory(seed,0),blessed=victory(seed,10);
    if(regular){assert.deepEqual(blessed,regular);retained++;}
    else if(blessed)extra++;
  }
  assert.ok(retained>0 && extra>0);
});

test("five catches with fishing rank ten give six mastery but only five fish and daily credits",()=>{
  const {initialFishing,applyFishing,fishingView}=require("../quest-fishing");
  const {recordDailyActivity}=require("../quest-guild-daily");
  const now=Date.UTC(2026,10,30),state={blessings:{fishing:10},fishing:initialFishing(),gear:[]};
  for(let i=0;i<5;i++) {
    const castId="blessed-fishing-cast-"+i;
    state.fishing.cast={id:castId,biteAt:now-100,endsAt:now+100,direction:"left"};
    const order={action:"reelLine",direction:"right",castId};
    const result=applyFishing(state,order,{now,receivedAt:now,roll:limit=>limit===100?99:0},assert.ok);
    recordDailyActivity(state,order,result,now);
    assert.equal(result.event.type,"catch");
    if(i===0)assert.equal(fishingView(state.fishing,now).xpRemainder,20);
    state.fishing=structuredClone(state.fishing);
  }
  assert.equal(state.fishing.xp,6);
  assert.equal(state.fishing.fish.length,5);
  assert.equal(state.fishing.journal.minnow.count,5);
  assert.equal(state.guildDaily.fishing.progress,5);
});
