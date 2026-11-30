"use strict";
const assert=require("node:assert/strict");
const test=require("node:test");
const {parseDaily,applyDaily,recordDailyActivity,dailyView}=require("../quest-guild-daily");

const beforeMidnight=Date.parse("2026-11-30T23:59:59+09:00");
const nextDay=beforeMidnight+1000;
const makeState=()=>({run:null,fishing:{bait:0,fish:[],cast:null}});
const requireState=(ok,msg)=>{if(!ok)throw Error(msg);};
const view=(s,t=beforeMidnight,balance=0)=>dailyView(s,balance,t);
const claim=(s,quest,amount,t=beforeMidnight,day=view(s,t).day)=>applyDaily(s,
  {action:"claimDaily",quest,day,expectedReward:amount},{balance:10000,receivedAt:t,now:t},requireState);
const bought=(s,item,price,t=beforeMidnight)=>recordDailyActivity(s,{action:item==="bait"?"buyBait":"buy",item},
  {payment:{kind:"quest_item_purchase",target:item,delta:-price}},t);
const caught=(s,t=beforeMidnight)=>recordDailyActivity(s,{action:"reelLine"},{event:{type:"catch",fish:{id:"from-server"}}},t);
const victory=(s,action="runTurn")=>recordDailyActivity(s,{action},{event:{type:"battle",outcome:"victory"}},beforeMidnight);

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
  assert.deepEqual(view(s).quests.fishing,{target:10,reward:30,progress:10,spent:30,claimed:false,payable:30});
  assert.deepEqual(claim(s,"fishing",30).payment,{kind:"quest_daily_fishing",target:"fishing",delta:30});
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
  assert.equal(grant().event.quantity,3);s.fishing.bait=0;
  assert.throws(()=>grant());assert.equal(view(s).quests.fishing.spent,0);
  assert.equal(grant(0,nextDay).event.quantity,3);
  for(const bad of [{quest:["fishing"],expectedReward:5},{quest:"toString",expectedReward:1},
    {quest:"dungeon",expectedReward:21},{quest:"fishing",expectedReward:0}])
    assert.throws(()=>parseDaily({action:"claimDaily"},{day:"2026-12-01",...bad},()=>{throw Error("invalid");}));
});
