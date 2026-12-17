"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {randomBytes,randomUUID}=require("node:crypto");
const {readFileSync}=require("node:fs");
const path=require("node:path");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
const {HttpsError}=require("firebase-functions/v2/https");
const {createGoddessService}=require("../quest-goddess");
const {goddessCalendar,stageGoddessStart,stageGoddessResult,damageShards}=require("../quest-goddess-ranking");
const {createQuestShopService}=require("../quest-shop-service");
const {createQuestRules}=require("../quest-expedition");
const core=require("../quest-engine/game-core.mjs"), catalog=require("../quest-engine/gear-catalog.mjs");
const rules=createQuestRules(core,catalog,HttpsError);

test("the server plays the same goddess turns as the quest preview",()=>{
  const source=file=>readFileSync(path.join(__dirname,file),"utf8").replace(/\r\n/g,"\n");
  assert.equal(source("../quest-engine/goddess-combat.mjs"),source("../../quest/goddess-combat.mjs"));
});

const emulated={skip:process.env.RUN_GODDESS_SERVICE_EMULATOR!=="1",timeout:120000};
function fixture(t) {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST || "",/^127\.0\.0\.1:\d+$/);
  const projectId="demo-raid-service-"+randomBytes(3).toString("hex");
  const app=initializeApp({projectId},projectId),db=getFirestore(app);
  t.after(()=>deleteApp(app));
  const uid="traveler", ref=db.collection("questInventories").doc(uid);
  let time=Date.now();
  const service=createGoddessService({firestore:db,HttpsError,getRules:()=>rules,now:()=>time});
  const call=(action,data={})=>service.perform(uid,{expectedUid:uid,action,requestId:randomUUID(),...data});
  const gear=[{id:"sword",gearId:"dawn-brand",level:3,abilities:[{id:"multiHit",value:25},{id:"critRate",value:7},{id:"lifeSteal",value:12}]},
    {id:"shield",gearId:"sun-disc",level:3}];
  const initial={gear,equipmentVersion:1,equipped:{weapon:"sword",shield:"shield"},adventure:{grade:5,xp:0,hp:9},
    sequence:10,questDisplayName:"森を歩く人",inventory:{herb:3},run:null,recovery:null,lastOutcome:null,blessings:{vitality:2,attack:2},
    accessories:{"leviathan-pearl":1},equippedAccessories:["leviathan-pearl"],
    companions:{members:{gel:{wins:30,colors:[0]}},active:{kind:"gel",variant:0},pending:null,firstWins:10}};
  return {db,uid,ref,call,initial,setTime:value=>{time=value;},start:(data={})=>call("goddessStart",{expectedDay:goddessCalendar(time).day,...data}),
    act:(active,command)=>call("goddessTurn",{encounterId:active.id,revision:active.revision,command})};
}
async function otherScore(f,uid,startedAt,score) {
  const {day,weekStart}=goddessCalendar(startedAt);
  const attempt={id:randomUUID(),playerId:uid,name:uid,mode:"ranked",status:"complete",
    startedAt,finishedAt:startedAt+1,day,weekStart,score};
  await f.db.runTransaction(tx=>stageGoddessResult(tx,f.db,uid,attempt));
}
test("late participation earns reached seals, retries are free, and lower scores still pay after the reset",emulated,async t=>{
  const f=fixture(t),monday=Date.parse("2027-03-08T00:00:00+09:00");
  await f.ref.set({...f.initial,namelessShards:7});
  f.setTime(monday+1_000_000);
  await otherScore(f,"peer",monday+1,10000);
  const visitor=(await f.call("goddessPortal",{namelessShards:9999999,sealShards:500})).goddess;
  assert.equal(visitor.community.rings,1);
  assert.equal(visitor.namelessShards,7);
  assert.equal(visitor.sealShards,0);
  const active=(await f.start()).goddess.active;
  await f.ref.update({"goddess.active.score":1005,"goddess.active.combat.score":1005});
  const [first,duplicate]=await Promise.all([f.act(active,"retreat"),f.act(active,"retreat")]);
  for(const {goddess} of [first,duplicate]) {
    assert.equal(goddess.namelessShards,1508);
    assert.equal(goddess.sealShards,500);
    assert.equal(goddess.todayResult.shards,1001);
    assert.equal(goddess.best.rank,2);
  }
  assert.equal(first.goddess.sealAward+duplicate.goddess.sealAward,500);
  f.setTime(monday+86_400_000+1_000_000);
  await otherScore(f,"peer",monday+86_400_000+1,18995);
  const portals=await Promise.all([f.call("goddessPortal"),f.call("goddessPortal")]);
  assert.equal(portals[0].goddess.sealAward+portals[1].goddess.sealAward,1000);
  const next=(await f.start()).goddess.active;
  await f.ref.update({"goddess.active.score":25,"goddess.active.combat.score":25});
  const second=(await f.act(next,"retreat")).goddess;
  assert.equal(second.community.rings,2);assert.equal(second.community.damage,30025);
  assert.equal(second.best.score,1005);assert.equal(second.lastResult.shards,25);
  assert.equal(second.namelessShards,2533);
  await otherScore(f,"peer2",monday+86_400_000+2,29975);
  f.setTime(monday+21*86_400_000+1_000_000);
  const back=(await f.call("goddessPortal")).goddess;
  assert.equal(back.community.damage,0);assert.equal(back.sealShards,0);
  assert.equal(back.sealAward,1500);assert.equal(back.namelessShards,4033);
  assert.equal((await f.call("goddessPortal")).goddess.sealAward,0);
  assert.equal((await f.ref.get()).get("namelessShards"),4033);
});
test("a finishing hit can break a seal and subsequent weekly shards are credited to the shop on login",emulated,async t=>{
  const f=fixture(t),{weekStart}=goddessCalendar(Date.now());
  await f.ref.set(f.initial);
  await otherScore(f,"first",weekStart,9999);
  const active=(await f.start()).goddess.active;
  await f.ref.update({"goddess.active.score":1,"goddess.active.combat.score":1,"goddess.active.combat.hp":1});
  const {goddess}=await f.act(active,"guard");
  assert.equal(goddess.lastResult.status,"defeated");
  assert.equal(goddess.namelessShards,501);
  assert.equal(goddess.sealAward,500);
  await otherScore(f,"second",weekStart,50000);
  const walletRef=uid=>f.db.collection("wallets").doc(uid);
  await walletRef(f.uid).set({balance:42});
  const shop=createQuestShopService({firestore:f.db,HttpsError,walletRef,readWallet:s=>s.data()});
  for(let i=0;i<2;i++) {
    const view=await shop.performAction(f.uid,{action:"state",gearVersion:3});
    assert.equal(view.nameless.shards,3001);
    assert.equal(view.balance,42);
  }
  assert.equal((await f.ref.get()).get("namelessShards"),3001);
});
test("the previous week's grace period cannot lose a participant's pending seal when a new fight finishes",emulated,async t=>{
  const f=fixture(t),monday=Date.parse("2027-03-08T00:00:00+09:00");
  await f.ref.set(f.initial);
  f.setTime(monday-180_000);
  const sun=(await f.start()).goddess.active;
  await f.act(sun,"retreat");
  f.setTime(monday+1000);
  const mon=(await f.start()).goddess.active;
  await f.act(mon,"retreat");
  await otherScore(f,"finishing",monday-1000,10000);
  f.setTime(monday+600_000);
  const {goddess}=await f.call("goddessPortal");
  assert.equal(goddess.namelessShards,500);
  assert.equal(goddess.sealShards,0);
  assert.equal(goddess.sealAward,500);
  assert.deepEqual(Object.keys((await f.ref.get()).get("namelessSeals")),[String(monday)]);
});
test("a portal that repairs an abandoned attempt pays the resulting seal immediately, even weeks later",emulated,async t=>{
  const f=fixture(t),monday=Date.parse("2027-03-08T00:00:00+09:00");
  await f.ref.set(f.initial);
  f.setTime(monday+1_000_000);
  const active=(await f.start()).goddess.active;
  await f.act(active,"retreat");
  const startedAt=monday+1_010_000,day=goddessCalendar(startedAt).day;
  const pending={id:randomUUID(),playerId:"peer",name:"peer",mode:"ranked",score:10000,status:"active",combat:{},
    weekStart:monday,day,startedAt,expiresAt:startedAt+600_000};
  const peer=f.db.collection("questInventories").doc("peer");
  await f.db.runTransaction(async tx=>{
    tx.set(peer,{sequence:1,goddess:{active:pending}});
    stageGoddessStart(tx,f.db,"peer",pending);
  });
  const now=monday+21*86_400_000+1_000_000;
  f.setTime(now);
  const paid=await f.call("goddessPortal");
  assert.equal(paid.goddess.namelessShards,500);
  assert.equal(paid.goddess.sealAward,500);
  assert.equal((await f.call("goddessPortal")).goddess.sealAward,0);
  const visitor=createGoddessService({firestore:f.db,HttpsError,getRules:()=>rules,now:()=>now});
  for(let i=0;i<2;i++) {
    const reply=await visitor.perform("peer",{action:"goddessPortal",expectedUid:"peer"});
    assert.equal(reply.goddess.lastResult.shards,2800);
    assert.equal(reply.goddess.namelessShards,3300);
  }
});
test("eligibility and conflicts are checked against the stored account without consuming a daily attempt",emulated,async t=>{
  const f=fixture(t);
  await assert.rejects(f.call("goddessPortal",{expectedUid:"another"}),{code:"failed-precondition"});
  assert.equal((await f.call("goddessPortal")).goddess.unlocked,false);
  await assert.rejects(f.start({grade:5,gear:f.initial.gear}),{code:"failed-precondition"});
  assert.equal((await f.ref.get()).exists,false);
  await f.ref.set(f.initial);
  await assert.rejects(f.start({expectedDay:"2000-01-01"}),{code:"failed-precondition"});
  for(const field of [{run:{id:"abc"}},{leviathan:{encounter:{phase:"offer"}}},{fishing:{cast:{endsAt:Date.now()+20000}}}]) {
    await f.ref.update(field);await assert.rejects(f.start(),{code:"failed-precondition"});
    await f.ref.update({[Object.keys(field)[0]]:null});
  }
  assert.equal((await f.ref.get()).get("goddess"),undefined);
});
test("authoritative loadout and RNG stay private, two devices share one fight/turn, score settles once and HP and gear survive",emulated,async t=>{
  const f=fixture(t);await f.ref.set(f.initial);
  const results=await Promise.all([f.start(),f.start()]);
  const first=results[0].goddess.active;
  assert.equal(first.id,results[1].goddess.active.id);assert.equal(first.revision,0);
  assert.equal(first.combat.seed,undefined);assert.equal(first.combat.loadout,undefined);
  const stored=(await f.ref.get()).data(),fight=stored.goddess.active.combat;
  assert.equal(fight.loadout.companion.kind,"gel");assert.deepEqual(fight.loadout.multiHit,[25]);
  assert.ok(first.combat.maxHp>296 && first.combat.hp===first.combat.maxHp);
  assert.equal(first.combat.pearlReady,true);
  const [turn,duplicate]=await Promise.all([f.act(first,"tideCall"),f.act(first,"attack")]);
  assert.deepEqual(turn.goddess.active,duplicate.goddess.active);
  assert.equal(turn.goddess.active.revision,1);
  const command={encounterId:first.id,revision:1,command:"retreat",score:90000000};
  const settled=await f.call("goddessTurn",command);
  const again=await f.call("goddessTurn",command);
  assert.equal(settled.goddess.lastResult.status,"retreated");
  assert.equal(settled.goddess.best.score,turn.goddess.active.score);assert.ok(settled.goddess.best.score>0);
  assert.equal(again.goddess.community.damage,settled.goddess.best.score);
  assert.equal((await f.start()).goddess.available,false);
  const final=(await f.ref.get()).data();
  for(const field of ["gear","adventure","equipped","inventory","blessings","accessories","companions"])assert.deepEqual(final[field],f.initial[field]);
});
test("skills start with Monday's ranking week and use only the book frozen by the server",emulated,async t=>{
  const f=fixture(t);
  const monday=Date.parse("2026-12-07T00:00:00+09:00");
  const book=f.initial.companions;
  book.members.rat={wins:2400,colors:[0,1,2]};
  book.active={kind:"rat",variant:0};
  await f.ref.set(f.initial);
  f.setTime(monday-1);
  const before=(await f.start({weekStart:monday})).goddess.active;
  const companion=async()=>(await f.ref.get()).get("goddess.active.combat.loadout.companion");
  assert.equal((await companion()).colors,undefined);
  f.setTime(monday);
  const old=(await f.act(before,"attack")).goddess.active;
  assert.doesNotMatch(old.combat.messages.join(""),/先駆け/);
  await f.act(old,"retreat");
  const active=(await f.start({weekStart:0,colors:[0,1,2,3]})).goddess.active;
  assert.equal(active.weekStart,monday);
  assert.equal(active.combat.loadout,undefined);
  await f.ref.update({"companions.members.rat.colors":[0,1,2,3]});
  assert.deepEqual(await companion(),{kind:"rat",level:99,variant:0,colors:[0,1,2]});
  const turn=(await f.act(active,"attack")).goddess.active;
  assert.match(turn.combat.messages.join(""),/先駆け/);
  assert.deepEqual((await f.act(active,"attack")).goddess.active,turn);
  const result=(await f.act(turn,"retreat")).goddess;
  assert.equal(result.community.damage,turn.score);
});

test("repeated companion effects are fixed at admission across the December 14 ranking reset",emulated,async t=>{
  const f=fixture(t),monday=Date.parse("2026-12-14T00:00:00+09:00");
  f.initial.companions.members.beetle={wins:2400,colors:[0,1]};
  f.initial.companions.active={kind:"beetle",variant:0};
  await f.ref.set(f.initial);
  f.setTime(monday-1000);
  const previousWeek=(await f.start({weekStart:monday,singleUseCompanion:false})).goddess.active;
  const before=(await f.act(previousWeek,"guard")).goddess.active;
  assert.match(before.combat.messages.join(""),/鉄殻の構え/);
  f.setTime(monday);
  const after=(await f.act(before,"guard")).goddess.active;
  assert.doesNotMatch(after.combat.messages.join(""),/鉄殻の構え/);
  await f.act(after,"retreat");
  const currentWeek=(await f.start({weekStart:0,singleUseCompanion:true})).goddess.active;
  const first=(await f.act(currentWeek,"guard")).goddess.active;
  const second=(await f.act(first,"guard")).goddess.active;
  for(const turn of [first,second])assert.match(turn.combat.messages.join(""),/鉄殻の構え/);
  assert.deepEqual((await f.act(first,"guard")).goddess.active,second);
});

test("a ranked duo unlocks at the weekly boundary and both entry slots stay frozen on reload",emulated,async t=>{
  const f=fixture(t),monday=Date.parse("2026-12-14T00:00:00+09:00");
  f.initial.companions.members.rat={wins:2400,colors:[0,1]};
  f.initial.companions.support={kind:"rat",variant:1};
  await f.ref.set(f.initial);
  f.setTime(monday-1000);
  const previous=(await f.start({supportCompanion:{kind:"rat",level:99}})).goddess.active;
  f.setTime(monday);
  const oldTurn=(await f.act(previous,"attack")).goddess.active;
  assert.doesNotMatch(oldTurn.combat.messages.join(""),/先駆け/);
  await f.act(oldTurn,"retreat");
  const current=(await f.start({supportCompanion:null})).goddess.active;
  assert.equal(current.combat.loadout,undefined);
  await f.ref.update({"companions.support":null,"companions.members.rat.wins":0});
  const frozen=(await f.ref.get()).get("goddess.active.combat.loadout.supportCompanion");
  assert.deepEqual(frozen,{kind:"rat",level:99,variant:1,colors:[0,1]});
  const newTurn=(await f.act(current,"attack")).goddess.active;
  assert.match(newTurn.combat.messages.join(""),/先駆け/);
  assert.deepEqual((await f.act(current,"attack")).goddess.active,newTurn);
});
test("midnight retry, previous week expiry and visitor settlement retain start date and one charge",emulated,async t=>{
  const f=fixture(t);await f.ref.set(f.initial);
  const monday=Date.parse("2027-03-08T00:00:00+09:00");
  f.setTime(monday-60_000);
  const submit={expectedDay:"2027-03-07",requestId:randomUUID()};
  const active=(await f.start(submit)).goddess.active;
  const scored=(await f.act(active,"attack")).goddess.active.score;
  f.setTime(monday+1000);
  assert.equal((await f.start(submit)).goddess.active.day,"2027-03-07");
  f.setTime(monday+600_000);
  const other=createGoddessService({firestore:f.db,HttpsError,getRules:()=>rules,now:()=>monday+600_000});
  const board=await other.perform("someone",{action:"goddessPortal",expectedUid:"someone"});
  assert.equal(board.goddess.previousChampion.score,scored);
  assert.equal((await f.ref.get()).get("namelessShards"),damageShards(scored));
  const expired=(await f.start(submit)).goddess;
  assert.equal(expired.available,true);assert.equal(expired.active,null);
  assert.equal(expired.namelessShards,damageShards(scored));
  assert.equal(expired.lastResult.shards,damageShards(scored));
  assert.equal(expired.community.damage,0);assert.equal(expired.lastResult.status,"expired");
  assert.equal((await f.start()).goddess.active.day,"2027-03-08");
});
test("shop mutations and duel handoff reject an active raid; an accepted handoff fences raid entry",emulated,async t=>{
  const f=fixture(t);await f.ref.set(f.initial);
  const walletRef=uid=>f.db.collection("wallets").doc(uid);
  await walletRef(f.uid).set({balance:42});
  const shop=createQuestShopService({firestore:f.db,HttpsError,walletRef,readWallet:s=>s.data()});
  const active=(await f.start()).goddess.active;
  const shopState=await shop.performAction(f.uid,{action:"state"});
  assert.equal(shopState.goddessActive.id,active.id);
  await assert.rejects(shop.performAction(f.uid,{action:"equipGear",requestId:randomUUID(),itemId:"sword"}),{code:"failed-precondition"});
  const duel={id:"duel",acceptedAt:Date.now()};
  await assert.rejects(shop.interruptForDuel([f.uid],duel),{code:"failed-precondition"});
  await f.act(active,"retreat");
  await shop.interruptForDuel([f.uid],duel);
  assert.deepEqual((await f.ref.get()).get("goddessDuel"),duel);
  // After room binding RTDB no longer has a per-player pointer. The inventory fence
  // still identifies the active room even if the original preparation has expired.
  const records={"questTown/duels/requests/duel":{state:"accepted",roomId:"room",expiresAt:1},
    "online/rooms/room/status":"active"};
  const fakeRef=path=>({child:key=>fakeRef(path+"/"+key),get:async()=>({val:()=>records[path] ?? null})});
  const tomorrow=Date.now()+86_400_000;
  const service=createGoddessService({firestore:f.db,HttpsError,getRules:()=>rules,now:()=>tomorrow,realtime:{ref:fakeRef}});
  await assert.rejects(service.perform(f.uid,{action:"goddessStart",expectedUid:f.uid,expectedDay:goddessCalendar(tomorrow).day,requestId:randomUUID()}),
    {code:"failed-precondition"});
});
