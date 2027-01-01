"use strict";

const assert=require("node:assert/strict");
const test=require("node:test");
const {randomUUID}=require("node:crypto");
const {Firestore}=require("firebase-admin/firestore");
const {HttpsError}=require("firebase-functions/v2/https");
const {newYearView}=require("../quest-new-year");
const {createQuestShopService}=require("../quest-shop-service");
const {createGoddessService}=require("../quest-goddess");
const {createQuestRules}=require("../quest-expedition");
const core=require("../quest-engine/game-core.mjs");
const {createEncounter}=require("../quest-engine/dungeon-battle.mjs");
const rules=createQuestRules(core,require("../quest-engine/gear-catalog.mjs"),HttpsError);

const start=Date.parse("2027-01-01T00:00:00+09:00"),end=Date.parse("2027-01-08T00:00:00+09:00");
const day="2027-01-01",tomorrow=start+86400000;
const denied={code:"failed-precondition"};
const draw={action:"newYear",day};
const context=(now,newYearRoll=0)=>({requestId:randomUUID(),seed:15,receivedAt:now,now,newYearRoll});

test("the event is inclusive Jan 1 through 7 JST and expires in all later years",()=>{
  assert.equal(newYearView(null,start-1),null);
  const saved={day,rank:"power",expiresAt:end};
  assert.deepEqual(newYearView(saved,start),{day,rank:"power",expiresAt:tomorrow});
  assert.deepEqual(newYearView(saved,tomorrow),{day:"2027-01-02",rank:null,expiresAt:tomorrow+86400000});
  assert.deepEqual(newYearView(saved,end-1),{day:"2027-01-07",rank:null,expiresAt:end});
  assert.equal(newYearView(saved,end),null);
  assert.equal(newYearView(saved,Date.parse("2028-01-01T00:00:00+09:00")),null);
});

test("daily draw has exact weights, ignores client overrides and heals even if the first draw was at full HP",()=>{
  const order=rules.parse({...draw,requestId:randomUUID(),rank:"super",amount:999,newYearRoll:0});
  assert.deepEqual(order,draw);
  for(const extra of [{day:1},{day:""},{requestId:""},{runId:randomUUID(),revision:1}]) {
    assert.throws(()=>rules.parse({...draw,requestId:randomUUID(),...extra}),{code:"invalid-argument"});
  }
  const counts={};
  for(let i=0;i<100;i++) {
    const state=rules.load({blessings:{vitality:12}},false,{});
    const full=state.adventure.hp;
    const {event,payment}=rules.apply(state,draw,context(start,i));
    assert.equal(payment,undefined);
    assert.deepEqual(event,{type:"newYear",day,drawn:true,rank:state.newYear.rank,amount:0});
    counts[event.rank]=(counts[event.rank] ?? 0)+1;
    state.adventure.hp=1;
    const next=rules.apply(state,draw,context(tomorrow-1,(i+50)%100)).event;
    assert.deepEqual(next,{...event,drawn:false,amount:full-1});
    assert.equal(state.adventure.hp,full);
    const second=rules.apply(state,{...draw,day:"2027-01-02"},context(tomorrow,99)).event;
    assert.equal(second.drawn,true);
    assert.equal(second.rank,"loot");
  }
  assert.deepEqual(counts,{super:5,great:15,treasure:20,power:25,fish:20,loot:15});
});

test("late transactions and occupied characters cannot receive a free heal",()=>{
  for(const [ctx,fields] of [
    [context(start-1),{}],[context(tomorrow),{}],[context(end),{}],[{...context(start),now:tomorrow},{}],
    [context(start),{newYear:{day:"2027-01-02",rank:"great"}}],
    [context(start),{fishing:{cast:{}}}],[context(start),{fishing:{lake:{away:true}}}],
    [context(start),{run:{}}],[context(start),{leviathan:{encounter:{}}}],
  ]) {
    const state={...rules.load({},false,{}),...fields};
    state.adventure.hp=2;
    assert.throws(()=>rules.apply(state,draw,ctx),denied);
    assert.equal(state.adventure.hp,2);
  }
});

test("a resumed run keeps its map but does not retain a buff for new turns after midnight",()=>{
  const state=rules.load({},false,{});
  rules.apply(state,draw,context(start));
  rules.apply(state,{action:"startRun"},context(start));
  assert.equal(state.run.snapshot.chestBonus,15);
  assert.equal(state.run.snapshot.newYearRank,undefined);
  function win(now) {
    state.run.snapshot.battle={...createEncounter(1,()=>0),hp:1};
    return rules.apply(state,{action:"runTurn",runId:state.run.id,revision:state.run.revision,
      command:{type:"battle",action:"attack"}},context(now)).event;
  }
  assert.equal(win(tomorrow-1).xpGain,10);
  assert.equal(state.adventure.xpRemainder,40);
  assert.equal(win(tomorrow).xpGain,8);
  assert.equal(state.adventure.xpRemainder,40);
  assert.equal(state.newYear,null);
});

const emulator={skip:process.env.RUN_NEW_YEAR_EMULATOR!=="1",timeout:45000};
function setup(t) {
  const host=process.env.FIRESTORE_EMULATOR_HOST;
  assert.match(host || "",/^127\.0\.0\.1:\d+$/);
  const db=new Firestore({projectId:"demo-new-year-"+randomUUID().slice(0,8),host,ssl:false});
  t.after(()=>db.terminate());
  const uid="traveler",ref=db.doc("questInventories/"+uid),walletRef=id=>db.doc("wallets/"+id);
  const service=createQuestShopService({firestore:db,HttpsError,walletRef,readWallet:s=>s.data()});
  const call=(action,fields={})=>service.performAction(uid,{expectedUid:uid,action,...(action==="state"?{}:{requestId:randomUUID()}),
    bestiary:3,gearVersion:3,riverVersion:2,fishingVersion:2,...fields});
  return {db,uid,ref,wallet:walletRef(uid),call};
}

test("two devices draw once, duplicate operations do not re-heal, and stale days cannot overwrite the next draw",emulator,async t=>{
  const {ref,wallet,call}=setup(t);
  let clock=start+60000;
  t.mock.method(Date,"now",()=>clock);
  await wallet.set({balance:7});
  const initial=await call("state");
  assert.deepEqual(initial.newYear,{day,rank:null,expiresAt:tomorrow});
  await ref.update({"adventure.hp":1});
  const act=(extra={})=>call("newYear",{day,...extra});
  for(const expectedUid of [undefined,"other"])await assert.rejects(act({expectedUid}),denied);
  const ids=[randomUUID(),randomUUID()];
  const responses=await Promise.all(ids.map(requestId=>act({requestId})));
  const [first,second]=responses.slice().sort((a,b)=>a.sequence-b.sequence);
  assert.equal(first.event.drawn,true);
  assert.equal(second.event.drawn,false);
  assert.equal(first.event.amount,initial.adventure.hp-1);
  assert.equal(second.event.amount,0);
  assert.deepEqual(first.newYear,second.newYear);
  assert.deepEqual((await ref.get()).get("newYear"),first.newYear);
  assert.equal(second.adventure.hp,initial.adventure.hp);
  await ref.update({"adventure.hp":2});
  const replay=await act({requestId:ids[0]});
  assert.equal(replay.replayed,true);
  assert.equal(replay.sequence,second.sequence);
  assert.equal(replay.adventure.hp,2);
  const heal=await act();
  assert.equal(heal.event.drawn,false);
  assert.equal(heal.event.amount,initial.adventure.hp-2);
  assert.deepEqual(heal.newYear,first.newYear);
  clock=tomorrow;
  await assert.rejects(act({requestId:ids[0]}),denied);
  assert.equal((await call("state")).newYear.rank,null);
  const next=await act({day:"2027-01-02"});
  assert.equal(next.event.drawn,true);
  await assert.rejects(act(),denied);
  const run=await call("startRun",{replyVersion:1,baseSequence:next.sequence});
  assert.deepEqual(run.newYear,next.newYear);
  await assert.rejects(act({day:"2027-01-02"}),denied);
  clock=end;
  await assert.rejects(act({day:"2027-01-08"}),denied);
  assert.equal((await call("state")).newYear,undefined);
  assert.deepEqual((await wallet.get()).data(),{balance:7});
});

test("the goddess uses frozen equipment but loses today's power bonus during a raid crossing midnight",emulator,async t=>{
  const {db,ref,uid,call,wallet}=setup(t);
  await wallet.set({balance:0});
  await call("state");
  await ref.update({"adventure.grade":5,newYear:{day:"2027-01-07",rank:"power"}});
  let now=end-1000;
  const service=createGoddessService({firestore:db,HttpsError,getRules:()=>rules,now:()=>now});
  const invoke=(action,data)=>service.perform(uid,{action,expectedUid:uid,requestId:randomUUID(),...data});
  const {goddess:{active}}=await invoke("goddessStart",{expectedDay:"2027-01-07"});
  const saved=(await ref.get()).get("goddess.active");
  const base=saved.beforeNewYear;
  for(const key of ["attack","defense"])assert.equal(saved.combat.loadout[key],base[key]*1.1);
  assert.equal(active.beforeNewYear,undefined);
  now=end;
  await invoke("goddessTurn",{encounterId:active.id,revision:0,command:"guard"});
  const current=(await ref.get()).get("goddess.active");
  assert.equal(current.beforeNewYear,undefined);
  for(const key of ["attack","defense"])assert.equal(current.combat.loadout[key],base[key]);
});
