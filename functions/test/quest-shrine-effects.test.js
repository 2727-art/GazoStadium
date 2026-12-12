"use strict";

const assert=require("node:assert/strict");
const test=require("node:test");
const {applyFishing,initialFishing,fishingView}=require("../quest-fishing");
const midnight=Date.parse("2026-12-02T00:00:00+09:00");
const receipt=kind=>({day:"2026-12-01",kind});

test("challenge and the double crown heal in town, in the dungeon and in battle until JST midnight",async()=>{
  const [core,catalog,combat]=await Promise.all([import("../quest-engine/game-core.mjs"),
    import("../quest-engine/gear-catalog.mjs"),import("../quest-engine/dungeon-battle.mjs")]);
  const rules=require("../quest-expedition").createQuestRules(core,catalog,Error);
  for(const kind of ["challenge","harvest","dual"]) {
    const state=rules.load({blessings:{adventure:10}},false,{});
    state.shrinePrayer=receipt(kind);
    state.inventory.herb=4;
    const heal=kind==="harvest"?10:12;
    const act=(action,at,extra={})=>rules.apply(state,{
      action,...(state.run?{runId:state.run.id,revision:state.run.revision}:{}),...extra,
    },{receivedAt:at,now:at,requestId:"praying-test-adventurer",seed:5}).event;
    state.adventure.hp=1;
    assert.equal(act("use",midnight-60_000,{item:"herb"}).amount,heal);
    act("startRun",midnight-30_000);
    state.run.snapshot.hp=state.adventure.hp=1;
    assert.equal(act("use",midnight-20_000,{item:"herb"}).amount,heal);
    state.run.snapshot.hp=state.adventure.hp=1;
    state.run.snapshot.battle=combat.createEncounter(1,()=>0);
    assert.ok(act("use",midnight-10_000,{item:"herb"}).messages.includes("薬草でHPを"+heal+"回復。"));
    const defeatMonster=at=>{
      state.run.snapshot.battle={...combat.createEncounter(1,()=>0),hp:1};
      return act("runTurn",at,{command:{type:"battle",action:"attack"}});
    };
    assert.equal(defeatMonster(midnight-1).xpGain,kind==="harvest"?9:10);
    state.adventure.xpRemainder=0;
    assert.equal(defeatMonster(midnight).xpGain,9);
    assert.equal(state.adventure.xpRemainder,60);
    state.run.snapshot.hp=state.adventure.hp=1;
    assert.equal(act("use",midnight,{item:"herb"}).amount,10);
  }
});

const cast=(state,now,id)=>applyFishing(state,{action:"castLine"},
  {requestId:id,receivedAt:now,now,roll:()=>0},assert.ok);
const reel=(state,now)=>applyFishing(state,{action:"reelLine",direction:"right",castId:state.fishing.cast.id},
  {receivedAt:now,now,roll:limit=>limit===100?99:0},assert.ok).event;

test("harvest gives the same casting cadence as normal with a longer response window and additive mastery",()=>{
  for(const kind of ["challenge","harvest","dual"]) {
    const state={fishing:initialFishing(),gear:[],blessings:{fishing:10}};
    state.shrinePrayer=receipt(kind);
    state.fishing.bait=20;
    const harvest=kind!=="challenge";
    let time=midnight-90_000;
    for(let i=0;i<20;i++) {
      cast(state,time,"catch-"+i);
      state.fishing=structuredClone(state.fishing);
      const {cast:line,nextCastAt}=fishingView(state.fishing,time,false);
      assert.equal(line.endsAt-line.biteAt,harvest?1700:1500);
      assert.equal(nextCastAt-line.biteAt,1500);
      assert.equal(reel(state,line.biteAt+1000).type,"catch");
      time=nextCastAt;
    }
    assert.equal(state.fishing.xp,harvest?25:24);
    assert.equal(state.fishing.fish.length,20);
    assert.equal(state.fishing.journal.minnow.count,20);
  }
});

test("the overnight rod window clips at midnight and a later catch gets only its permanent mastery",()=>{
  for(const offset of [2600,2400]) {
    const state={shrinePrayer:receipt("harvest"),fishing:initialFishing(),gear:[],blessings:{fishing:1}};
    cast(state,midnight-offset,"midnight-cast");
    const line=state.fishing.cast;
    // A late bite always keeps its ordinary 1.5 s window, even across midnight.
    assert.equal(line.endsAt,Math.max(midnight,line.biteAt+1500));
    assert.equal(reel(state,midnight+10).type,"catch");
    assert.equal(state.fishing.xpRemainder,2);
  }
  const state={shrinePrayer:receipt("dual"),fishing:initialFishing(),gear:[]};
  cast(state,midnight-2850,"last-night-cast");
  // The usual 300 ms transport allowance ran out 50 ms before midnight.
  assert.equal(reel(state,midnight).reason,"late");
});
