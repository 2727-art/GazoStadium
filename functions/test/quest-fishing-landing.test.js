"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {createQuestRules}=require("../quest-expedition");
const {initialFishing,expireCast,refundCast,fishingView,fishingActivityView}=require("../quest-fishing");
const silhouettes=require("../quest-fish-silhouettes");
const {recordDailyActivity}=require("../quest-guild-daily");
const {landingOrder}=require("./quest-landing-fixture");
const core=require("../quest-engine/game-core.mjs");
const rules=createQuestRules(core,require("../quest-engine/gear-catalog.mjs"),Error);
const now=Date.parse("2026-12-15T10:00:00+09:00");
const max=n=>n-1;

function hooked(spot,{xp=0,bonusSpot,roll=max}={}) {
  const state=rules.load({},false,{},now);
  const f=state.fishing=initialFishing();
  f.xp=xp;
  if(bonusSpot!==undefined)f.bonusSpot=bonusSpot;
  const act=(request,time,draw=max)=>{
    const data={requestId:randomUUID(),...request};
    const order=rules.parse(data);
    const result=rules.apply(state,order,{receivedAt:time,now:time,requestId:data.requestId,roll:draw,bossTicket:0});
    recordDailyActivity(state,order,result,time);
    return result.event;
  };
  const castId=randomUUID();
  act({action:"castLine",requestId:castId,spot},now);
  const reel={action:"reelLine",castId,direction:"left"};
  const hit=f.cast.biteAt+50;
  assert.deepEqual(act(reel,hit,roll),{type:"hook"});
  const cast=fishingView(f,hit).cast;
  assert.deepEqual(fishingActivityView(f,reel).cast,cast);
  const {fish:candidate,...visible}=f.cast.fight;
  assert.deepEqual(cast.fight,{...visible,silhouette:silhouettes[candidate.speciesId]});
  assert.equal(cast.id,castId);
  assert.equal(cast.spot,spot);
  assert.equal(cast.fight.startedAt,hit);
  assert.equal(cast.fight.spot,spot);
  assert.equal(cast.endsAt,hit+5000+cast.fight.durationMs);
  assert.equal(cast.fight.expiresAt,cast.endsAt);
  assert.equal(f.bait,2);
  assert.equal(f.xp,xp);
  assert.deepEqual(f.fish,[]);
  assert.deepEqual(f.journal,{});
  assert.equal(f.best,null);
  assert.ok(!state.leviathan?.encounter);
  assert.ok(!state.guildDaily);
  return {act,cast,hit,f,state,reel,candidate};
}

test("each species has its own anonymous outline independent of the hooked length",()=>{
  const {f,hit}=hooked(0);
  const {speciesGuide}=fishingView(f,hit);
  const paths=new Set();
  for(const {speciesId,name,level} of speciesGuide){
    for(const lengthMm of [11,4242]){
      f.cast.fight.fish={speciesId,name,level,lengthMm};
      const fight=fishingView(f,hit).cast.fight;
      assert.deepEqual(fight,fishingActivityView(f,{action:"reelLine"}).cast.fight);
      assert.equal(fight.silhouette,silhouettes[speciesId]);
      assert.match(fight.silhouette,/^M\d+ \d+(?: \d+ \d+)+Z$/);
      assert.ok(!["fish","speciesId","name","level","lengthMm"].some(key=>key in fight));
      paths.add(fight.silhouette);
    }
  }
  assert.equal(paths.size,speciesGuide.length);
});

test("landing uses only the hooked fish and pays XP, loot, daily progress and the sea dragon once",()=>{
  for(const spot of [0,1,2]) {
    const {act,cast,hit,f,state,reel}=hooked(spot,{xp:54000});
    const fish=f.cast.fight.fish,gearCount=state.gear.length;
    assert.equal(fish.speciesId,"star-sovereign");
    assert.equal(fish.level,99);
    assert.equal(cast.fight.runs.length,spot+1);
    assert.throws(()=>act(reel,hit+50));
    assert.throws(()=>act({action:"castLine",spot},hit+3000));
    const land={...landingOrder(cast),fish:{name:"forged",lengthMm:999999},power:999999,spot:0};
    assert.throws(()=>act(land,hit+100),"impossible elapsed time");
    assert.throws(()=>act({...land,inputs:[0],elapsedMs:10},hit+100),"fight still in progress");
    assert.throws(()=>act({...land,castId:randomUUID()},hit+land.elapsedMs));
    const {silhouette,...params}=cast.fight;
    assert.equal(silhouette,silhouettes[fish.speciesId]);
    assert.deepEqual(f.cast.fight,{...params,fish});
    const caught=act(land,hit+land.elapsedMs,()=>0);
    assert.equal(caught.type,"catch");
    assert.equal(caught.fish.id,cast.id);
    assert.equal(caught.fish.speciesId,fish.speciesId);
    assert.equal(caught.fish.lengthMm,fish.lengthMm);
    assert.equal(caught.fish.golden,true);
    assert.equal(f.xp,54005);
    assert.equal(f.bait,2);
    assert.equal(f.fish.length,1);
    assert.equal(f.best.id,cast.id);
    assert.equal(f.journal[fish.speciesId].count,1);
    assert.equal(f.cast,null);
    assert.equal(f.bonusSpot,(spot+1)%3);
    assert.equal(fishingActivityView(f,land,caught).bonusSpot,f.bonusSpot);
    assert.equal(state.guildDaily.fishing.progress,1);
    assert.equal(state.leviathan.encounter.id,cast.id);
    assert.equal(state.gear.length,gearCount+1);
    assert.ok(caught.accessoryId);
    assert.throws(()=>act(land,hit+land.elapsedMs+1));
    assert.equal(f.fish.length,1);
  }
});

test("failed and abandoned fights consume one bait and cannot be resubmitted for a catch",()=>{
  for(const [reason,trace] of [
    ["snap",{inputs:[0],elapsedMs:5000}],
    ["spam",{inputs:[0,40,80,120,160,200],elapsedMs:200}],
    ["timeout",{inputs:[],elapsedMs:16000}],
    ["abandon",{abandon:true}],
  ]){
    const {act,cast,hit,f,state}=hooked(1,{xp:54000,bonusSpot:1});
    const before=structuredClone(state);
    const order={action:"landFish",castId:cast.id,...trace};
    assert.deepEqual(act(order,hit+(trace.elapsedMs||1),()=>0),{type:"miss",reason});
    before.fishing.cast=null;delete before.fishing.bonusSpot;
    assert.deepEqual(state,before);
    assert.equal(f.bait,2);
    const retry=landingOrder(cast);
    assert.throws(()=>act(retry,hit+retry.elapsedMs));
  }
});

test("the marker survives an interrupted fight, accelerates its marked spot and expires with an abandoned line",()=>{
  const {cast,f}=hooked(2,{bonusSpot:2});
  const normal=hooked(2,{bonusSpot:1}).cast;
  assert.equal(cast.bonus,true);
  assert.ok(!normal.bonus);
  assert.equal(cast.fight.power,Math.round(normal.fight.power*125)/100);
  assert.equal(fishingView(f,now).bonusSpot,null);
  const away=structuredClone(f);
  assert.equal(refundCast(f,cast.endsAt-1),true);
  assert.equal(f.bait,3);
  assert.equal(fishingView(f,now).bonusSpot,2);
  assert.equal(refundCast(f,cast.endsAt-1),false);
  assert.equal(expireCast(away,cast.endsAt+300),false);
  assert.equal(expireCast(away,cast.endsAt+301),true);
  assert.equal(away.bait,2);
  assert.equal(away.bonusSpot,undefined);
  const late=hooked(0);
  assert.deepEqual(late.act(landingOrder(late.cast),late.cast.endsAt+301),{type:"miss",reason:"timeout"});
});

test("spots favor food, larger draws, and rarer species while respecting the level gate",()=>{
  for(const spot of [0,1,2])assert.equal(hooked(spot).candidate.level,1);
  const sample=spot=>Array.from({length:100},(_,i)=>{
    const roll=n=>Math.floor(n*(i+.5)/100);
    return hooked(spot,{xp:54000,roll}).candidate;
  });
  const [shallow,deep,rapids]=[0,1,2].map(sample);
  const food=fish=>fish.filter(item=>item.level===1).length;
  const rare=fish=>fish.filter(item=>item.level>=50).length;
  assert.ok(food(shallow)>food(deep) && food(shallow)>food(rapids));
  assert.ok(rare(rapids)>rare(deep) && rare(rapids)>rare(shallow));
  // Force the first length roll to minimum and the second to maximum.
  const length=spot=>{
    let draw=0;
    return hooked(spot,{roll:n=>++draw===3?n-1:0}).candidate.lengthMm;
  };
  assert.ok(length(1)>length(0));
});

test("cast and landing requests reject malformed or unbounded input before applying any inventory change",()=>{
  const requestId=randomUUID();
  for(const spot of [-1,3,1.1,null,"0"])assert.throws(()=>rules.parse({action:"castLine",requestId,spot}));
  const land={action:"landFish",requestId,castId:randomUUID(),inputs:[0],elapsedMs:100};
  for(const inputs of [null,{},[5],[0,1,-2],[0,3,2],[0,1.5],[0,101],[0,"1"],Array(65).fill(0)])
    assert.throws(()=>rules.parse({...land,inputs}));
  for(const elapsedMs of [-1,0.2,NaN,Infinity,"5"])assert.throws(()=>rules.parse({...land,elapsedMs}));
  assert.throws(()=>rules.parse({...land,castId:"other"}));
  assert.throws(()=>rules.parse({...land,abandon:"true"}));
});
