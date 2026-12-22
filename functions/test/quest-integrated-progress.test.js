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

test("town has one 3 Pay ticket in 100 at every spot, independent of level and equipped charms",()=>{
  for(const [spot,xp] of [0,801,54000].entries()){
    const {f,state,act}=fixture(xp);
    state.equippedAccessories=["seeker-compass","taikobo-inro","whale-ring"];
    f.bait=100;
    f.targetSpeciesId="minnow";
    const gear=structuredClone(state.gear);
    for(const id of ["koi","gold-minnow"])assert.throws(()=>act({action:"setFishingTarget",speciesId:id},now));
    for(let ticket=0;ticket<100;ticket++){
      const start=now+40000*ticket,castId=randomUUID();
      act({action:"castLine",spot,requestId:castId},start);
      const hit=f.cast.biteAt+20;
      act({action:"reelLine",direction:"left",castId},hit,n=>n===100?ticket:max(n));
      const order=landingOrder(fishingView(f,hit).cast);
      const {event}=rules.apply(state,order,{now:hit+order.elapsedMs,receivedAt:hit+order.elapsedMs,roll:()=>0,bossTicket:0});
      assert.equal(event.type,"catch");
      assert.equal(event.gearId,null);
      assert.equal(event.accessoryId,undefined);
      assert.ok(!state.leviathan?.encounter);
      assert.ok(event.fish.lengthMm<=180);
      assert.equal(event.fish.price,ticket===0?3:1);
      assert.ok(ticket===0?event.fish.speciesId==="gold-minnow":["minnow","goby"].includes(event.fish.speciesId));
    }
    assert.deepEqual(state.gear,gear);
    assert.equal(f.journal["gold-minnow"].count,1);
    assert.equal(f.bait,0);
    const order={action:"sellFishBatch",fishIds:f.fish.map(x=>x.id),expectedPrice:102};
    assert.equal(rules.apply(state,order,{now,receivedAt:now}).payment.delta,102);
    assert.throws(()=>rules.apply(state,order,{now,receivedAt:now}));
    assert.equal(progressView(f).lifetimeCatches,100);
    assert.equal(invalidReason(state),null);
  }
});

test("an outstanding old cast and protected trophies retain their former settlement and recipe",()=>{
  const {f,state,act}=fixture(54000,0,1);
  const id=randomUUID(),old={id,speciesId:"star-sovereign",name:"星冠のヌシ",lengthMm:9200,price:400,reserved:true};
  f.journal={"star-sovereign":{count:1,maxLengthMm:9200}};
  f.best={...old};f.fish.push(old);
  const castId=randomUUID();
  act({action:"castLine",spot:2,requestId:castId},now);
  delete f.cast.townPool; // an outstanding V2 line from before redistribution
  const hit=f.cast.biteAt+30;
  act({action:"reelLine",castId,direction:"left"},hit);
  const land=landingOrder(fishingView(f,hit).cast);
  const caught=act(land,hit+land.elapsedMs);
  assert.equal(caught.fish.speciesId,"star-sovereign");
  assert.equal(caught.fish.price,400);
  assert.equal(f.journal["star-sovereign"].count,2);
  assert.deepEqual(f.fish[0],old);
  assert.equal(fishingView(f,now).fish[0].cookRank,"LR");
  const context={now:hit+30000,receivedAt:hit+30000};
  const sale={action:"sellFish",fishId:id,expectedPrice:400};
  assert.throws(()=>rules.apply(state,sale,context));
  act({action:"setFishReserved",fishId:id,reserved:false},context.now);
  assert.equal(rules.apply(state,sale,context).payment.delta,400);
  act({action:"cookFish",fishId:castId},context.now);
  assert.equal(f.meals.LR,1);
  assert.equal(invalidReason(state),null);
});

test("lake loot and a single optional battle reach town without starting combat on the boat",()=>{
  const {state,f}=fixture(22695,0,100);
  const check=(order,at)=>({requestId:randomUUID(),receivedAt:at,now:at,bossTicket:0,
    roll:n=>order.action==="reelLake"?0:max(n)});
  const harbor=action=>applyHarbor(state,action,{now,balance:0},requireState);
  harbor({action:"buyBoat",expectedCost:0});
  harbor({action:"adoptCat",coatId:0,name:"ミナ"});
  harbor({action:"departLake"});
  const play=(order,at)=>applyLake(state,order,check(order,at),requireState).event;
  let first;
  for(let i=0;i<2;i++){
    const at=now+i*4000;
    play({action:"castLake",habitat:"灯りの浅瀬",kind:"boat",bait:0,target:8},at);
    const order={action:"reelLake",direction:"left",castId:f.lake.cast.id,trace:[]};
    const loot=play(order,at+2000);
    first??=order.castId;
    assert.equal(loot.gearId,"pearl-shield");
    assert.ok(loot.accessoryName);
    assert.equal(state.accessories[loot.accessoryId],i+1);
    assert.equal(f.lake.dragonOffer,first);
    assert.ok(!state.leviathan?.encounter);
    assert.throws(()=>play(order,at+2000));
    assert.equal(invalidReason(state),null);
  }
  harbor({action:"returnTown"});
  assert.equal(state.leviathan.encounter.id,first);
  assert.equal(state.leviathan.encounter.phase,"offer");
  assert.equal(f.lake.dragonOffer,undefined);
  assert.equal(invalidReason(state),null);
});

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
  f.tackle={rod:1,bait:{giant:1,rare:1}};
  const castId=randomUUID();
  assert.throws(()=>act({action:"castLine",rod:1,specialBait:"rare",spot:2,requestId:castId},now));
  assert.equal(f.tackle.bait.rare,1);
  act({action:"castLine",rod:1,specialBait:"giant",spot:2,requestId:castId},now);
  const time=f.cast.biteAt+100;
  act({action:"reelLine",castId,direction:"left"},time);
  assert.equal(f.tackle.bait.giant,0);
  assert.ok(refundCast(f,time+100));
  assert.deepEqual(f.tackle.bait,{rare:1,giant:1});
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
