"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {randomBytes}=require("node:crypto");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
const {goddessCalendar,stageGoddessStart,stageGoddessResult,readGoddessRanking,
  damageShards,sealProgress,sealShards}=require("../quest-goddess-ranking");

const monday=Date.parse("2026-12-07T00:00:00+09:00"), dayMs=86_400_000;
test("damage shards round only above 1000, have no cap and seal awards use unequal milestones",()=>{
  for(const [damage,amount] of [[0,0],[1,1],[999,999],[1000,1000],[1004,1000],[1005,1001],[10000,2800],[1000000,200800]]) {
    assert.equal(damageShards(damage),amount);
  }
  for(const bad of [-1,1.5,"500",NaN,Infinity])assert.throws(()=>damageShards(bad));
  for(const [damage,rings,shards] of [[9999,0,0],[10000,1,500],[29999,1,500],[30000,2,1500],[59999,2,1500],
    [60000,3,3000],[120000,3,3000]]) {
    assert.deepEqual(sealProgress(damage),{damage,rings,goal:60000,maxRings:3,goals:[10000,30000,60000],rewards:[500,1000,1500]});
    assert.equal(sealShards(damage),shards);
  }
});
test("goddess calendar starts a new ranking week on Monday 00:00 JST",()=>{
  const before=goddessCalendar(monday-1),after=goddessCalendar(monday);
  assert.equal(before.day,"2026-12-06");assert.equal(before.nextResetAt,monday);
  assert.equal(after.day,"2026-12-07");assert.equal(after.weekStart,monday);
  assert.equal(before.weekStart,monday-7*dayMs);
});
const enabled=process.env.RUN_GODDESS_RANK_EMULATOR==="1";
test("weekly raid scores settle exactly once, use best for rank, sum days for seal and freeze the preceding champion", {skip:!enabled},async t=>{
  assert.match(process.env.FIRESTORE_EMULATOR_HOST || "",/^127\.0\.0\.1:\d+$/);
  // A separate local project keeps the weekly tests independent of callable QA and other test processes.
  const projectId="demo-raid-rank-"+randomBytes(4).toString("hex");
  const app=initializeApp({projectId},projectId), db=getFirestore(app);
  t.after(()=>deleteApp(app));
  const now=monday+dayMs+500_000;
  function make(uid,startedAt,score,overrides={}){
    const {day,weekStart}=goddessCalendar(startedAt);
    return {id:randomBytes(16).toString("hex"),playerId:uid,name:"旅人"+uid,mode:"ranked",status:"complete",
      day,weekStart,startedAt,expiresAt:startedAt+600_000,finishedAt:startedAt+123,revision:1,score,...overrides};
  }
  const record=attempt=>db.runTransaction(tx=>stageGoddessResult(tx,db,attempt.playerId,attempt));
  const sunday=make("old",monday-60_000,700,{status:"active",finishedAt:null});
  await db.runTransaction(async tx=>{
    stageGoddessStart(tx,db,sunday.playerId,sunday);
    tx.set(db.collection("questInventories").doc(sunday.playerId),{goddess:{active:sunday}});
  });
  const preview=await readGoddessRanking(db,"old",monday-1,{includeBoard:true});
  assert.equal(preview.best,null);assert.equal(preview.community.damage,0);
  const grace=await readGoddessRanking(db,"old",monday+599_999);
  assert.equal(grace.previousPending,true);assert.equal(grace.previousChampion,null);
  const final=await readGoddessRanking(db,"new",monday+600_000);
  assert.equal(final.previousPending,false);assert.equal(final.previousChampion.name,"旅人old");
  assert.equal(final.previousChampion.score,700);assert.equal(final.community.damage,0);
  const late={...sunday,status:"expired",finishedAt:sunday.expiresAt};
  await record(late); // The owner returns after someone else opened the board.
  const cached=await readGoddessRanking(db,"old",now);
  assert.deepEqual(cached.previousChampion,final.previousChampion);

  const early=make("first",monday+10_000,250), duplicate={...early,id:"same-day-double"};
  const later=make("second",monday+11_000,250);
  const weaker=make("second",monday+dayMs+13_000,28);
  const others=Array.from({length:10},(_,i)=>make("other"+i,monday+200_000+i,101+i));
  await Promise.all([record(early),record(later),...others.map(record)]);
  await Promise.all([record(duplicate),record(early),record(weaker),record(weaker)]);
  const board=await readGoddessRanking(db,"other0",now,{includeBoard:true});
  assert.equal(board.board.length,10);
  assert.deepEqual(board.board.slice(0,2).map(row=>row.name),["旅人first","旅人second"]);
  assert.equal(board.best.rank,12);assert.equal(board.best.id,"other0");assert.equal(board.best.score,101);
  assert.equal(board.community.damage,250*2+28+others.reduce((sum,row)=>sum+row.score,0));
  assert.equal(Object.hasOwn(board.board[0],"id"),false);
  const own=await readGoddessRanking(db,"first",now);
  assert.equal(own.best.rank,1);assert.equal(own.best.id,"first");assert.equal(Object.hasOwn(own,"board"),false);

  const finalVisitor=make("last",now-650_000,520,{status:"active",finishedAt:null});
  await db.runTransaction(async tx=>{
    stageGoddessStart(tx,db,"last",finalVisitor);
    tx.set(db.collection("questInventories").doc("last"),{goddess:{active:finalVisitor}});
  });
  const result={...finalVisitor,status:"expired",finishedAt:finalVisitor.expiresAt};
  await Promise.all([readGoddessRanking(db,"first",now),record(result)]);
  const sealed=await readGoddessRanking(db,"last",now,{includeBoard:true});
  assert.equal(sealed.community.damage,board.community.damage+520);
  assert.equal(sealed.community.rings,0);
  assert.equal(sealed.board[0].id,"last");assert.equal(sealed.best.rank,1);
  await record(make("after-seal",now-1200,100));
  assert.equal((await readGoddessRanking(db,"after-seal",now)).community.damage,sealed.community.damage+100);
});
