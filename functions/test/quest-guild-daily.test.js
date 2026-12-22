"use strict";
const assert=require("node:assert/strict");
const test=require("node:test");
const {parseDaily,applyDaily,recordDailyActivity,dailyView}=require("../quest-guild-daily");

const beforeMidnight=Date.parse("2026-11-30T23:59:59+09:00");
const nextDay=beforeMidnight+1000;
const makeState=()=>({run:null,fishing:{schemaVersion:2,bait:0,fish:[],cast:null}});
const requireState=(ok,msg)=>{if(!ok)throw Error(msg);};
const view=(s,t=beforeMidnight,balance=0)=>dailyView(s,balance,t);
const claim=(s,quest,amount,t=beforeMidnight,day=view(s,t).day)=>applyDaily(s,
  {action:"claimDaily",quest,day,expectedReward:amount},{balance:10000,receivedAt:t,now:t},requireState);
const bought=(s,item,price,t=beforeMidnight)=>recordDailyActivity(s,{action:item==="bait"?"buyBait":"buy",item},
  {payment:{kind:"quest_item_purchase",target:item,delta:-price}},t);
const caught=(s,t=beforeMidnight)=>recordDailyActivity(s,{action:"reelLine"},{event:{type:"catch",fish:{id:"from-server"}}},t);
const victory=(s,action="runTurn")=>recordDailyActivity(s,{action},{event:{type:"battle",outcome:"victory"}},beforeMidnight);

test("the public town keeps its 30 Pay limit until the server migrates the player's fishing record",()=>{
  const s=makeState();
  delete s.fishing.schemaVersion;
  for(let n=0;n<10;n++)caught(s);
  bought(s,"bait",50);
  assert.deepEqual(view(s).quests.fishing,{target:10,progress:10,spent:30,claimed:false,reward:30,payable:30});
  const migrated=structuredClone(s);
  migrated.fishing.schemaVersion=2;
  assert.throws(()=>claim(migrated,"fishing",30));
  assert.equal(claim(migrated,"fishing",5).payment.delta,5);
  assert.equal(claim(s,"fishing",30).payment.delta,30);
  s.fishing.schemaVersion=2;
  assert.throws(()=>claim(s,"fishing",5),/受取済み/);
});

test("daily goals use verified catches or victories and only reimburse the corresponding purchases",()=>{
  const s=makeState();
  assert.equal(view(s).day,"2026-11-30");
  assert.equal(view(s).resetsAt,nextDay);
  for(const r of [{action:"castLine",event:{type:"catch"}},{action:"reelLine",event:{type:"miss"}},
    {action:"runTurn",event:{type:"battle",outcome:"escaped"}},{action:"runTurn",event:{type:"move"}}]) {
    recordDailyActivity(s,{action:r.action},{event:r.event},beforeMidnight);
  }
  bought(s,"scroll",15);
  assert.equal(s.guildDaily,undefined);
  bought(s,"herb",5);
  bought(s,"bait",5);
  assert.throws(()=>claim(s,"dungeon",5));
  victory(s);victory(s);victory(s,"use"); // Enemy poison can finish a battle during a herb turn.
  assert.throws(()=>claim(s,"dungeon",10));
  s.run={id:"run"};assert.throws(()=>claim(s,"dungeon",5));s.run=null;
  assert.equal(claim(s,"dungeon",5).payment.kind,"quest_daily_dungeon");
  bought(s,"herb",5);
  assert.equal(view(s).quests.dungeon.spent,5);
  assert.throws(()=>claim(s,"dungeon",5));
  for(let i=0;i<12;i++)caught(s);
  for(let i=0;i<8;i++)bought(s,"bait",5);
  assert.deepEqual(view(s).quests.fishing,{target:10,reward:5,progress:10,spent:5,claimed:false,payable:5});
  assert.throws(()=>claim(s,"fishing",30));
  assert.deepEqual(claim(s,"fishing",5).payment,{kind:"quest_daily_fishing",target:"fishing",delta:5});
});

test("old fishing spend survives the lower cap, stale quotes fail and previously paid days cannot be paid again",()=>{
  const day=view(makeState()).day;
  const old={day,starterClaimed:true,proofClaimed:true,
    fishing:{progress:10,spent:30,claimed:false},dungeon:{progress:3,spent:20,claimed:false}};
  const s={...makeState(),guildDaily:structuredClone(old)};
  const stale={day,quest:"fishing",expectedReward:30};
  const order={action:"claimDaily"};
  parseDaily(order,stale,assert.fail); // Prior operation receipts still use this fingerprint.
  assert.deepEqual(order,{action:"claimDaily",...stale});
  assert.deepEqual(view(s).quests.fishing,{...old.fishing,target:10,reward:5,payable:5});
  bought(s,"bait",50);
  assert.throws(()=>claim(s,"fishing",30),/受取額/);
  assert.throws(()=>claim(s,"fishing",6),/受取額/);
  assert.deepEqual(s.guildDaily,old);
  const paid=claim(s,"fishing",5);
  assert.equal(paid.event.amount,5);
  assert.equal(paid.payment.delta,5);
  assert.deepEqual(s.guildDaily,{...old,fishing:{...old.fishing,claimed:true}});
  assert.throws(()=>claim(s,"fishing",5),/受取済み/);
  assert.equal(claim(s,"dungeon",20).payment.delta,20);
  const already={...makeState(),guildDaily:{...old,fishing:{...old.fishing,claimed:true}}};
  const original=structuredClone(already);
  assert.equal(view(already).quests.fishing.claimed,true);
  assert.throws(()=>claim(already,"fishing",5),/受取済み/);
  assert.throws(()=>claim(already,"fishing",30),/受取済み/);
  assert.deepEqual(already,original);
  for(const spent of ["30",6.5,-1]){
    const damaged={...makeState(),guildDaily:{...old,fishing:{...old.fishing,spent}}};
    assert.equal(view(damaged).quests.fishing.payable,0);
    assert.throws(()=>claim(damaged,"fishing",5),/受取額/);
  }
});

test("only basic town bait is reimbursed up to 5 Pay per JST day, with no minimum payout",()=>{
  const s=makeState();
  for(let i=0;i<10;i++){
    recordDailyActivity(s,{action:"reelLake"},{event:{type:"lakeCatch",fish:{}}},beforeMidnight);
  }
  recordDailyActivity(s,{action:"buyLakeBait"},{payment:{kind:"quest_item_purchase",delta:-20}},beforeMidnight);
  assert.deepEqual(view(s).quests.fishing,{target:10,reward:5,progress:0,spent:0,claimed:false,payable:0});
  for(let i=0;i<10;i++)caught(s);
  bought(s,"bait",2);
  assert.equal(view(s).quests.fishing.payable,2);
  assert.throws(()=>claim(s,"fishing",5));
  assert.equal(claim(s,"fishing",2).payment.delta,2);
  bought(s,"bait",5);
  assert.throws(()=>claim(s,"fishing",3));
  bought(s,"bait",50,nextDay);
  for(let i=0;i<10;i++)caught(s,nextDay);
  assert.equal(claim(s,"fishing",5,nextDay).payment.delta,5);
});

test("unpaid expenses, unclaimed goals and late transactions cannot cross JST midnight",()=>{
  const s=makeState();
  for(let i=0;i<10;i++)caught(s);
  assert.throws(()=>claim(s,"fishing",1));
  assert.equal(view(s).quests.fishing.claimed,false);
  bought(s,"bait",1);
  const oldDay=view(s).day;
  assert.throws(()=>applyDaily(s,{action:"claimDaily",quest:"fishing",day:oldDay,expectedReward:1},
    {balance:10,receivedAt:beforeMidnight,now:nextDay},requireState));
  assert.equal(view(s,nextDay).day,"2026-12-01");
  assert.equal(view(s,nextDay).quests.fishing.spent,0);
  bought(s,"bait",1,nextDay);
  caught(s,nextDay);caught(s,beforeMidnight);bought(s,"bait",5,beforeMidnight);
  assert.equal(view(s,nextDay).quests.fishing.progress,1);
  assert.equal(view(s,nextDay).quests.fishing.spent,1);
  assert.throws(()=>claim(s,"fishing",1,nextDay,oldDay));
});

test("starter bait is a once-a-day supply for a stranded angler and never creates spend credit",()=>{
  const s=makeState();
  const grant=(balance=0,t=beforeMidnight)=>applyDaily(s,{action:"guildBait",day:view(s,t).day},
    {balance,receivedAt:t,now:t},requireState);
  assert.throws(()=>grant(1));s.fishing.fish=[{}];assert.throws(()=>grant());
  s.fishing.fish=[];s.fishing.cast={};assert.throws(()=>grant());s.fishing.cast=null;
  s.run={};assert.throws(()=>grant());s.run=null;
    // A tank fish cannot fund the next river cast. Lake trades only award G.
    s.fishing.fish=[{origin:"lake-v2",location:"tank"}];
  assert.equal(grant().event.quantity,3);s.fishing.bait=0;
  assert.throws(()=>grant());assert.equal(view(s).quests.fishing.spent,0);
  assert.equal(grant(0,nextDay).event.quantity,3);
  for(const bad of [{quest:["fishing"],expectedReward:5},{quest:"toString",expectedReward:1},
    {quest:"dungeon",expectedReward:21},{quest:"fishing",expectedReward:0},{quest:"fishing",expectedReward:31}])
    assert.throws(()=>parseDaily({action:"claimDaily"},{day:"2026-12-01",...bad},()=>{throw Error("invalid");}));
});

test("proof supplies use today's verified progress, expire at JST midnight and do not accrue expenses",()=>{
  const s={...makeState(),inventory:{herb:3,scroll:1}};
  const day=view(s).day;
  const grant=(now,dayKey=day)=>applyDaily(s,{action:"claimProofSupplies",day:dayKey},
    {proofProgress:3,balance:5,receivedAt:beforeMidnight,now},requireState);
  assert.throws(()=>grant(nextDay));
  assert.equal(dailyView(s,5,beforeMidnight,2).proof.progress,2);
  assert.deepEqual(grant(beforeMidnight),{event:{type:"proofSupplies",herb:2,bait:10,scroll:1}});
  assert.deepEqual(s.inventory,{herb:5,scroll:2});assert.equal(s.fishing.bait,10);
  assert.throws(()=>grant(beforeMidnight));
  assert.ok(view(s).proof.claimed);assert.equal(view(s).quests.dungeon.spent,0);
  assert.equal(view(s).quests.fishing.spent,0);
  const tomorrow=dailyView(s,5,nextDay,0);
  assert.equal(tomorrow.proof.claimed,false);assert.equal(tomorrow.proof.progress,0);
  const order={action:"claimProofSupplies",day:tomorrow.day};
  const context={receivedAt:nextDay,now:nextDay,balance:5};
  for (const proofProgress of [undefined,0,1,2]) {
    assert.throws(()=>applyDaily(s,order,{...context,proofProgress},requireState));
  }
  s.run={};assert.throws(()=>applyDaily(s,order,{...context,proofProgress:3},requireState));s.run=null;
  s.inventory.scroll=Number.MAX_SAFE_INTEGER;
  assert.throws(()=>applyDaily(s,order,{...context,proofProgress:3},requireState));
  assert.equal(s.inventory.herb,5);assert.equal(s.fishing.bait,10);
  s.inventory.scroll=2;
  applyDaily(s,order,{...context,proofProgress:3},requireState);
  assert.deepEqual(s.inventory,{herb:7,scroll:3});assert.equal(s.fishing.bait,20);
});
