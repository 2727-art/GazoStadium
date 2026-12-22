"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const fs=require("node:fs"),path=require("node:path");
const {createQuestRules}=require("../quest-expedition");
const {initialFishing,fishingView,refundCast}=require("../quest-fishing");
const {convertProgress}=require("../quest-fishing-progress");
const {createEncounter}=require("../quest-engine/dungeon-battle.mjs");
const {RODS,UPGRADES,BAITS,rodStats,upgradeCost}=require("../quest-engine/tackle.mjs");
const {simulateFight}=require("../quest-engine/river-fight.mjs");
const {landingOrder}=require("./quest-landing-fixture");
const rules=createQuestRules(require("../quest-engine/game-core.mjs"),require("../quest-engine/gear-catalog.mjs"),Error);
const now=Date.parse("2026-12-15T10:00:00+09:00"),max=n=>n-1;
const exchange=(kind,item,expectedRank,expectedCost)=>({action:"exchangeTackle",kind,item,expectedRank,expectedCost});

function angler(xp=0,marks=42) {
  const state=rules.load({},false,{},now);
  const f=state.fishing={...initialFishing(),xp};
  state.marks=marks;
  function act(data,time=now,ctx={}) {
    const requestId=randomUUID(),order=rules.parse({requestId,...data});
    return rules.apply(state,order,{requestId,seed:1,roll:max,receivedAt:time,now:time,bossTicket:11999,...ctx}).event;
  }
  function upgradeRod() {
    for(const [index,cost] of [[1,2],[2,6],[3,12],[4,22]])act(exchange("rod",index,index-1,cost));
  }
  function hook(spot,specialBait,roll=max) {
    act({action:"castLine",rod:f.tackle?.rod,spot,specialBait,power:10000,relief:100});
    act({action:"reelLine",castId:f.cast.id,direction:"left"},f.cast.biteAt,{roll});
    return f.cast;
  }
  function land(ctx) {
    const order=landingOrder(f.cast);
    return act(order,f.cast.fight.startedAt+order.elapsedMs,ctx);
  }
  return {state,f,act,upgradeRod,hook,land};
}

test("tackle catalog matches the browser; only ordered, correctly priced purchases change the saved rod",()=>{
  const source=name=>fs.readFileSync(path.join(__dirname,name));
  assert.deepEqual(source("../../quest/tackle.mjs"),source("../quest-engine/tackle.mjs"));
  assert.deepEqual(RODS.map(r=>[r.cost,r.power,r.relief]),[[0,0,0],[2,5,3],[6,10,6],[12,18,10],[22,30,15]]);
  const {state,f,act,upgradeRod}=angler();
  assert.deepEqual(fishingView(f,now).tackle,{rod:0,upgrades:{},bait:{}});
  const before=structuredClone(state);
  for(const args of [["rod",4,0,22],["rod",1,0,1],["rod",1,1,2],["rod","1",0,2],["rod",0,0,1],
    ["upgrade","power",0,1],["upgrade","__proto__",0,1],["bait","constructor",0,1],["bait","rare",0,1],
    ["bait","dragon",0,3],["bait","gold",10,2],["bait","gold",0,1],["other","giant",0,1]]) {
    assert.throws(()=>act(exchange(...args)));
    assert.deepEqual(state,before);
  }
  for(const specialBait of [0,"constructor","__proto__",["gold"],"unknown",null]) {
    assert.throws(()=>rules.parse({requestId:randomUUID(),action:"castLine",spot:0,specialBait}));
  }
  upgradeRod();
  assert.equal(state.marks,0);
  assert.equal(f.tackle.rod,4);
  assert.throws(()=>act(exchange("upgrade","power",0,1)));
  assert.throws(()=>act({action:"castLine",spot:1}));
  assert.throws(()=>act({action:"castLine",spot:1,rod:3}));
  assert.equal(f.bait,3);
});

test("V2 guild requires a boat for lake-only packs and never spends their stock in the river",()=>{
  const {state,f,act}=angler(54000,6);
  f.schemaVersion=2;
  f.journal={minnow:{count:54000,maxLengthMm:36}};
  f.progressV2=convertProgress(f.xp,{catches:54000,remainder:0});
  f.lake={boat:false};
  f.tackle={rod:0,bait:{rare:7,dragon:2},upgrades:{}};
  const packs=[exchange("bait","rare",7,1),exchange("bait","dragon",2,3)];
  const before=structuredClone(state);
  for(const order of packs)assert.throws(()=>act(order));
  assert.deepEqual(state,before);
  act(exchange("bait","gold",0,2));
  f.lake.boat=true;
  for(const order of packs)act(order);
  assert.deepEqual(f.tackle.bait,{rare:17,dragon:12,gold:10});
  assert.equal(state.marks,0);
  const after=structuredClone(state);
  for(const {item} of packs)assert.throws(()=>act({action:"castLine",spot:0,specialBait:item}));
  assert.deepEqual(state,after);
  assert.deepEqual(f.progressV2,before.fishing.progressV2);
  assert.deepEqual(f.journal,before.fishing.journal);
});

test("the first unlocked lake visitor marks the rare bait exchange threshold",()=>{
  for(const xp of [11862,11863]){
    const {f,act}=angler(xp,1);
    Object.assign(f,{schemaVersion:2,progressV2:convertProgress(xp,{catches:xp,remainder:0}),lake:{boat:true}});
    const claim=()=>act(exchange("bait","rare",0,1));
    if(xp===11862)assert.throws(claim,/failed-precondition/);
    else {claim();assert.equal(f.tackle.bait.rare,10);}
  }
});

test("lake-only exchanges still check angler level even with a boat and enough marks",()=>{
  const {state,f,act}=angler(0,6);
  Object.assign(f,{schemaVersion:2,progressV2:convertProgress(0,{catches:0,remainder:0}),lake:{boat:true}});
  const before=structuredClone(state);
  assert.throws(()=>act(exchange("bait","rare",0,1)));
  assert.throws(()=>act(exchange("bait","dragon",0,3)));
  assert.deepEqual(state,before);
});

test("permanent rod, upgrades and bait survive a dungeon wipe and a sea dragon defeat",()=>{
  for(const dungeon of [true,false]) {
    const {state,f,act,upgradeRod}=angler(54000,50);
    upgradeRod();
    act(exchange("upgrade","quick",0,1));
    act(exchange("bait","dragon",0,3));
    const before=structuredClone(f.tackle);
    if(dungeon) {
      act({action:"startRun"});
      assert.throws(()=>act(exchange("upgrade","time",0,1)));
      state.run.snapshot.hp=1;
      state.run.snapshot.battle=createEncounter(100,()=>0);
      act({action:"runTurn",runId:state.run.id,revision:0,command:{type:"battle",action:"guard"}});
    } else {
      const encounterId=randomUUID();
      state.leviathan={wins:0,encounter:{id:encounterId,phase:"offer",revision:0}};
      const command=(command,revision)=>act({action:"leviathanAction",command,revision,encounterId},now,{battleRoll:max});
      command("challenge",0);
      state.adventure.hp=1;
      state.leviathan.encounter.battle.attack=100000;
      command("guard",1);
      command("guard",2);
    }
    assert.equal(state.lastOutcome.kind,"lost");
    assert.equal(state.gear.length,0);
    assert.deepEqual(fishingView(state.fishing,now).tackle,before);
  }
});

test("all four upgrades cap at 20 and fully upgraded rods cannot bypass runs, spam or timeout",()=>{
  for(const spot of [0,1,2]) {
    const {state,f,act,upgradeRod,hook,land}=angler(0,250);
    upgradeRod();
    for(const key of Object.keys(UPGRADES)) {
      for(let i=0;i<20;i++) {
        const cost=1+Math.floor(i/5);
        assert.equal(upgradeCost(i),cost);
        act(exchange("upgrade",key,i,cost));
        assert.throws(()=>act(exchange("upgrade",key,i,cost)));
      }
      assert.throws(()=>act(exchange("upgrade",key,20,5)));
    }
    assert.equal(state.marks,8);
    assert.deepEqual(rodStats(f.tackle),{power:50,quick:100,time:2,relief:25});
    const base=angler().hook(spot).fight;
    const {fight}=hook(spot);
    assert.equal(fight.relief,25);
    assert.equal(fight.quick,100);
    assert.equal(fight.durationMs,base.durationMs+2000);
    assert.ok(Math.abs(fight.power-base.power*1.5)<0.02);
    const play=(inputs,t=fight.durationMs)=>simulateFight(fight,inputs,t);
    assert.equal(play([0],100).stress*100,simulateFight(base,[0],100).stress*75);
    assert.equal(play([0,50,100,150,200,250]).reason,"spam");
    assert.equal(play([0]).reason,"snap");
    assert.equal(play([]).reason,"timeout");
    const dash=220+Math.ceil((100-fight.runs[0])*1000/fight.power);
    assert.equal(play([0,dash+540],dash+540).perfect,true);
    assert.equal(play([0,dash+541],dash+541).perfect,false);
    assert.equal(land().type,"catch");
  }
});

test("special bait replaces one ordinary bait, never falls back, and refunds only on interruption",()=>{
  for(const [item,bait] of Object.entries(BAITS)) {
    const {f,act,hook}=angler(54000);
    f.bait=0;
    assert.throws(()=>act({action:"castLine",spot:0,specialBait:item}));
    act(exchange("bait",item,0,bait.cost));
    assert.throws(()=>act({action:"castLine",spot:0}));
    const cast=hook(0,item);
    assert.equal(f.tackle.bait[item],9);
    assert.equal(fishingView(f,now).cast.specialBait,item);
    assert.throws(()=>act(exchange("rod",1,0,2)));
    const copy=structuredClone(f);
    assert.equal(refundCast(copy,cast.endsAt),true);
    assert.equal(refundCast(copy,cast.endsAt),false);
    assert.equal(copy.bait,0);
    assert.equal(copy.tackle.bait[item],10);
    act({action:"landFish",castId:cast.id,abandon:true},cast.endsAt);
    assert.equal(f.bait,0);
    assert.equal(f.tackle.bait[item],9);
    assert.equal(refundCast(f,cast.endsAt),false);
  }
});

test("giant bait adds a bounded size draw and rare bait stacks with the rapids only for unlocked species",()=>{
  for(const spot of [0,1,2]) {
    const {act,hook}=angler();
    act(exchange("bait","giant",0,1));
    let draw=0;
    const fish=hook(spot,"giant",n=>++draw===(spot===1?4:3)?n-1:0).fight.fish;
    assert.equal(fish.speciesId,"minnow");
    assert.equal(fish.lengthMm,45);
  }
  const sample=(spot,specialBait)=>{
    const {act,hook}=angler(5);
    if(specialBait)act(exchange("bait",specialBait,0,1));
    let tickets;
    const fish=hook(spot,specialBait,n=>{tickets??=n;return n-1;}).fight.fish;
    assert.equal(fish.level,2);
    return tickets;
  };
  assert.equal(sample(2),52+42+14*2);
  assert.equal(sample(2,"rare"),52+42+14*4);
  assert.equal(sample(0,"rare"),(52+42)*2+14*2);
});

test("gold and dragon bait modify only their own draw, including golden water and repeat encounters",()=>{
  function caught(item,ticket,{wins=0,goldenWater=false}={}) {
    const {act,hook,land,state}=angler(54000);
    act(exchange("bait",item,0,BAITS[item].cost));
    state.leviathan={wins,encounter:null};
    hook(2,item).goldenWater=goldenWater;
    const event=land({bossTicket:ticket,roll:n=>n===100?ticket:n-1});
    return [!!event.fish.golden,!!state.leviathan.encounter];
  }
  assert.deepEqual(caught("gold",10),[true,false]);
  assert.deepEqual(caught("gold",11),[false,false]);
  assert.deepEqual(caught("gold",34,{goldenWater:true}),[true,false]);
  assert.deepEqual(caught("gold",35,{goldenWater:true}),[false,false]);
  assert.deepEqual(caught("dragon",11),[false,true]);
  assert.deepEqual(caught("dragon",12),[false,false]);
  assert.deepEqual(caught("dragon",2,{wins:1}),[false,true]);
  assert.deepEqual(caught("dragon",3,{wins:1}),[false,false]);
});
