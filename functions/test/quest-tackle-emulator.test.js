"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {Firestore}=require("firebase-admin/firestore");
const {HttpsError}=require("firebase-functions/v2/https");
const {createQuestShopService}=require("../quest-shop-service");

test("marks, permanent rod, bait, cast replay and duel refund stay atomic across clients",{
  skip:process.env.RUN_QUEST_SHOP_EMULATOR!=="1",timeout:60000,
},async t=>{
  const host=process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
  assert.match(host,/^127\.0\.0\.1:\d+$/);
  const firestore=new Firestore({projectId:"demo-tackle-"+randomUUID().slice(0,8),host,ssl:false});
  t.after(()=>firestore.terminate());
  const uid="angler",ref=firestore.doc("questInventories/"+uid),walletRef=id=>firestore.doc("wallets/"+id);
  const service=createQuestShopService({firestore,HttpsError,walletRef,readWallet:s=>s.data(),
    crownCircuitRunRef:id=>firestore.doc("proof/"+id)});
  const act=(data)=>service.performAction(uid,{expectedUid:uid,bestiary:2,riverVersion:2,requestId:randomUUID(),...data});
  const exchange=(kind,item,expectedRank,expectedCost)=>({action:"exchangeTackle",kind,item,expectedRank,expectedCost});
  const failure={code:"failed-precondition"};
  await walletRef(uid).set({balance:0});
  const old=await act({action:"state"});
  assert.equal(old.fishing.tackle.rod,0);
  await ref.update({marks:45,"fishing.bait":0});
  const rod=exchange("rod",1,0,2);
  await assert.rejects(act({...rod,expectedUid:"someone-else"}),failure);
  await assert.rejects(act({...rod,expectedUid:undefined}),failure);
  const racing=await Promise.allSettled([act(rod),act(rod)]);
  assert.equal(racing.filter(r=>r.status==="fulfilled").length,1);
  assert.equal(racing.find(r=>r.status==="rejected").reason.code,failure.code);
  for(const [i,cost] of [[2,6],[3,12],[4,22]])await act(exchange("rod",i,i-1,cost));
  const upgraded=await act(exchange("upgrade","quick",0,1));
  assert.equal(upgraded.guildBlessings.balance,2);
  const bait={...exchange("bait","gold",0,2),requestId:randomUUID()};
  const pack=await act(bait);
  assert.deepEqual(pack.fishing.tackle,{rod:4,upgrades:{quick:1},bait:{gold:10}});
  assert.equal(pack.guildBlessings.balance,0);
  assert.equal(pack.guildDaily.quests.fishing.spent,0);
  assert.equal(pack.guildDaily.starterBait.available,false);
  assert.equal((await act(bait)).replayed,true);
  await assert.rejects(act({...bait,item:"giant"}),{code:"already-exists"});
  await assert.rejects(act(exchange("upgrade","power",0,1)),failure);
  await assert.rejects(act({action:"castLine",spot:0}),failure);
  const request={action:"castLine",rod:4,spot:0,specialBait:"gold",requestId:randomUUID(),
    replyVersion:1,baseSequence:pack.sequence};
  const cast=await act(request);
  assert.equal(cast.replyVersion,1);
  assert.equal(cast.fishing.bait,0);
  assert.equal(cast.fishing.cast.specialBait,"gold");
  assert.equal(cast.fishing.tackle.bait.gold,9);
  assert.equal((await act(request)).fishing.tackle.bait.gold,9);
  const duel={id:"duel",acceptedAt:cast.fishing.cast.biteAt};
  await service.interruptForDuel([uid],duel);
  await service.interruptForDuel([uid],duel);
  const fresh=await act({action:"guild"});
  assert.equal(fresh.fishing.cast,null);
  assert.equal(fresh.fishing.bait,0);
  assert.equal(fresh.guildBlessings.balance,0);
  assert.deepEqual(fresh.fishing.tackle,pack.fishing.tackle);
  assert.deepEqual((await walletRef(uid).get()).data(),{balance:0});
});
