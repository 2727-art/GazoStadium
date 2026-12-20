"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {invalidReason,checkClient}=require("../quest-fishing-save");
const {convertProgress,progressView,creditRiverCatch,creditLakeCatch}=require("../quest-fishing-progress");
const {createQuestRules}=require("../quest-expedition");
const {initialFishing,fishingView,fishingActivityView,refundCast}=require("../quest-fishing");
const {landingOrder}=require("./quest-landing-fixture");
const {applyLake}=require("../quest-lake");
const {applyHarbor}=require("../quest-harbor");
const {value,species}=require("../quest-lake-species");
const rules=createQuestRules(require("../quest-engine/game-core.mjs"),require("../quest-engine/gear-catalog.mjs"),Error);
const max=n=>n-1;
const requireState=(ok,why)=>assert.ok(ok,why);
const now=Date.parse("2026-12-15T10:00:00+09:00");

function fixture(xp=0,remainder=0,catches=0){
  const state=rules.load({},false,{},now);
  const fishing={...initialFishing(),xp,xpRemainder:remainder};
  if(catches)fishing.journal.minnow={count:catches,maxLengthMm:28};
  state.equipmentVersion=1;
  state.fishing={...fishing,schemaVersion:2,progressV2:convertProgress(xp,{remainder,catches}),lake:{
    boat:false,companion:null,coins:0,rod:"bamboo",baits:{},upgrades:{}
  }};
  const act=(command,time,roll=max)=>{
    const data={requestId:randomUUID(),...command};
    const result=rules.apply(state,rules.parse(data),{requestId:data.requestId,now:time,receivedAt:time,roll,bossTicket:11999});
    assert.equal(invalidReason(state),null);
    return result.event;
  };
  return {state,f:state.fishing,act};
}

test("a bonus river catch, a lake catch, then a second river fight retain the correct count and raw career XP",()=>{
  const {state,f,act}=fixture(801,67,59);
  assert.throws(()=>applyHarbor(state,{action:"buyBoat",expectedCost:0},{balance:0},requireState));
  f.tackle={rod:4,bait:{gold:3},upgrades:{power:7,time:4,quick:8,relief:2}};
  state.equippedAccessories=["fisher-band","ocean-band","dragon-jewel"];
  state.blessings={fishing:2};
  const fight=(time,spot)=>{
    const castId=randomUUID();
    act({action:"castLine",requestId:castId,rod:4,spot,specialBait:"gold"},time);
    assert.equal(f.cast.baitId,"gold");
    const hit=f.cast.biteAt+25;
    const hook=act({action:"reelLine",castId,direction:"left"},hit);
    assert.equal(hook.type,"hook");
    const order=landingOrder(fishingView(f,hit).cast);
    const caught=act(order,hit+order.elapsedMs,n=>n===100?0:max(n));
    assert.equal(caught.type,"catch");
    assert.equal(caught.fish.origin,"river-v2");
    assert.equal(caught.fish.golden,true);
    assert.equal(caught.xpGained,17.4);
    const patch=fishingActivityView(f,order,caught), full=fishingView(f,hit+order.elapsedMs);
    for(const k of ["level","xp","xpRemainder","carryNum","carryDen","lifetimeCatches"])
      assert.equal(patch[k],full[k]);
    return caught.fish;
  };
  const river=fight(now,1);
  assert.equal(f.xp,819);assert.equal(f.xpRemainder,7);
  assert.equal(progressView(f).lifetimeCatches,60);
  applyHarbor(state,{action:"buyBoat",expectedCost:0},{balance:0},requireState);
  applyHarbor(state,{action:"adoptCat",coatId:3,name:"シマ"},{},requireState);
  applyHarbor(state,{action:"departLake"},{},requireState);
  const tackle=structuredClone(f.tackle),riverBefore=progressView(f);
  const command=(order,time)=>applyLake(state,order,{requestId:randomUUID(),receivedAt:time,now:time,roll:max},requireState);
  command({action:"castLake",kind:"boat",habitat:"灯りの浅瀬",target:8,bait:0,time:1,weather:0,season:1},now+40000);
  const fish=command({action:"reelLake",castId:f.lake.cast.id,direction:"left",trace:[]},now+44000).event;
  assert.equal(fish.type,"lakeCatch");assert.ok(fish.exp>0);
  assert.equal(invalidReason(state),null);
  assert.equal(progressView(f).lifetimeCatches,61);
  assert.equal(progressView(f).xp,riverBefore.xp+fish.exp);
  assert.equal(f.xp,819);assert.equal(f.xpRemainder,7);
  assert.deepEqual(f.tackle,tackle);
  applyHarbor(state,{action:"returnTown"},{},requireState);
  assert.deepEqual(fishingView(f,now+50000).fish.map(v=>v.id),[river.id]);
  fight(now+60000,2);
  assert.equal(f.xp,836);assert.equal(f.xpRemainder,47);
  const p=convertProgress(836,{remainder:47,catches:61});
  assert.equal(f.progressV2.wholeXp,p.wholeXp+fish.exp);
  assert.equal(f.progressV2.carryNum,p.carryNum);
  assert.equal(f.progressV2.carryDen,p.carryDen);
  assert.equal(f.tackle.bait.gold,1);
  assert.equal(f.bait,3);
  assert.equal(progressView(f).lifetimeCatches,62);
});

test("lake fish cannot be appraised, cooked, reserved or batch sold as river fish; tank fish cannot heal",()=>{
  const {state,f,act}=fixture();
  const id=randomUUID(),t=species[8],lengthMm=t.lo*10;
  const fish={id,species:8,speciesId:t.speciesId,name:t.name,lengthMm,seed:31,habitatId:"灯りの浅瀬",kind:"boat",
    season:1,time:1,weather:0,bait:0,caughtAt:now,origin:"lake-v2",ruleset:"lake-v2",location:"bag",
    price:value(8,lengthMm),healingRank:"SR"};
  creditLakeCatch(f,3);
  f.fish.push(fish);f.journal[t.speciesId]={count:1,maxLengthMm:lengthMm,species:8};
  state.adventure.hp=1;
  for(const order of [
    {action:"sellFish",fishId:id,expectedPrice:fish.price},
    {action:"sellFishBatch",fishIds:[id],expectedPrice:fish.price},
    {action:"cookFish",fishId:id},{action:"setFishReserved",fishId:id,reserved:true},
  ])assert.throws(()=>act(order,now));
  fish.location="tank";
  assert.throws(()=>act({action:"eatFish",fishId:id},now));
  assert.equal(state.adventure.hp,1);
  fish.location="bag";
  const event=act({action:"eatFish",fishId:id},now);
  assert.equal(event.type,"fishMeal");assert.ok(event.amount>0&&event.amount<=12);
  assert.equal(state.adventure.hp,1+event.amount);
  assert.equal(f.fish.length,0);assert.equal(f.journal[t.speciesId].count,1);
  assert.throws(()=>act({action:"eatFish",fishId:id},now));
});

test("the same cast reserves and returns exactly one special bait on a duel, including the fight phase",()=>{
  const {f,act}=fixture(801,57,39);
  f.tackle={rod:1,bait:{rare:1}};
  const castId=randomUUID();
  act({action:"castLine",rod:1,specialBait:"rare",spot:2,requestId:castId},now);
  const time=f.cast.biteAt+100;
  act({action:"reelLine",castId,direction:"left"},time);
  assert.equal(f.tackle.bait.rare,0);
  assert.ok(refundCast(f,time+100));
  assert.equal(f.tackle.bait.rare,1);
  assert.equal(f.bait,3);
  assert.equal(refundCast(f,time+101),false);
  assert.equal(progressView(f).lifetimeCatches,39);
});

test("the V2 client can use main-game delta replies and facilities but cannot add progression or rewards",()=>{
  const meta={expectedUid:"user",fishingVersion:2,bestiary:3,riverVersion:2,gearVersion:3,baseSequence:5,reuseBalance:true};
  for(const data of [
    {action:"state",facilityView:1,facilityRevision:23,stateIfCurrent:true,stateAsOf:now,legacyLoadout:{},legacyIron:false},
    {action:"fishJournal"},
    {action:"landFish",replyVersion:1,inputs:[0],elapsedMs:100,castId:randomUUID()},
    {action:"castLine",replyVersion:1,fullView:true,spot:2,rod:3,specialBait:"rare",shore:{x:2,y:3,facing:"left"}},
    {action:"exchangeTackle",item:1,kind:"rod",expectedRank:0,expectedCost:2},
    {action:"setFishReserved",fishId:randomUUID(),reserved:true},
    {action:"eatMeal",rank:"R",runId:randomUUID(),revision:30},
  ]){
    const command={...meta,...data};
    checkClient(command,"user",Error);
    assert.throws(()=>checkClient({...command,progressV2:{wholeXp:20000}},"user",Error));
    assert.throws(()=>checkClient({...command,expectedUid:"someone"},"user",Error));
  }
});

test("current river progress follows every original level boundary exactly before any lake XP",()=>{
  for(let xp=0;xp<=54000;xp++){
    const remainder=(xp*37)%100, catches=Math.floor(xp/2);
    const raw={xp,xpRemainder:remainder};
    const p=convertProgress(xp,{remainder,catches});
    const f={...raw,schemaVersion:2,progressV2:p,lake:{}};
    const old=progressView(raw),v=progressView(f);
    assert.equal(v.level,old.level);
    assert.equal(v.lifetimeCatches,catches);
    if(old.level!==99){
      assert.equal((v.xp-v.levelStartXp)*p.carryDen+p.carryNum,
        ((xp-old.levelStartXp)*100+remainder)*(v.nextLevelXp-v.levelStartXp));
    }
  }
  const {f}=fixture(53999,99,9999);
  creditLakeCatch(f,20);
  creditRiverCatch(f,151);
  assert.equal(f.xp,54001);assert.equal(f.xpRemainder,50);
  assert.equal(progressView(f).lifetimeCatches,10001);
  assert.equal(progressView(f).xp,20000);
});

test("invalid inventory and ledger combinations are held prior to any migration",()=>{
  for(const change of [
    f=>f.progressV2.baseOldXp++,f=>f.progressV2.carryNum++,f=>f.progressV2.lakeXp=1,
    f=>f.progressV2.riverCatches=1,f=>f.xpRemainder++,f=>f.journal.minnow.count++,
    f=>f.tackle={rod:4,upgrades:{power:21}},f=>f.tackle={bait:{gold:-1}},
    f=>f.tackle={rod:5},f=>f.meals={R:-1},f=>f.crownCount=21,
  ]){
    const {state,f}=fixture(845,23,500);
    change(f);assert.ok(invalidReason(state));
  }
});
