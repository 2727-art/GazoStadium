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
const {goddessCalendar}=require("../quest-goddess-ranking");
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
  const expired=(await f.start(submit)).goddess;
  assert.equal(expired.available,true);assert.equal(expired.active,null);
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
