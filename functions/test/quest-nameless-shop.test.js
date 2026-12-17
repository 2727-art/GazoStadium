"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {Firestore}=require("firebase-admin/firestore");
const {HttpsError}=require("firebase-functions/v2/https");
const {createQuestShopService}=require("../quest-shop-service");
const {goddessCalendar}=require("../quest-goddess-ranking");
const {GEAR_SLOTS}=require("../quest-engine/gear-catalog.mjs");
const {createEncounter}=require("../quest-engine/dungeon-battle.mjs");
const {mergeActionView}=require("../../quest/action-reply.mjs");
const finishes=require("../quest-nameless-art.json");

const emulated={skip:process.env.RUN_NAMELESS_SHOP_EMULATOR!=="1",timeout:120000};
const denied={code:"failed-precondition"},invalid={code:"invalid-argument"};
const costs=[6000,1000,1500,2000,2500,3000,5000,8000,11000,20000,40000];
const idFor=slot=>slot+"-nameless";
const piece=(view,slot="weapon")=>view.gear.find(item=>item.id===idFor(slot));
const rawPiece=(slot,level)=>({gearId:idFor(slot),id:idFor(slot),level});
const artKeys=finish=>[...Object.values(finish.icons),...Object.values(finish.looks),finish.aura].filter(Boolean);

async function setup(t,shards) {
  const host=process.env.FIRESTORE_EMULATOR_HOST;
  assert.match(host || "",/^127\.0\.0\.1:\d+$/);
  const db=new Firestore({projectId:"demo-nameless-"+randomUUID().slice(0,8),host,ssl:false});
  t.after(()=>db.terminate());
  const uid="traveler",ref=db.doc("questInventories/"+uid);
  const walletRef=id=>db.doc("wallets/"+id);
  await walletRef(uid).set({balance:37});
  const service=createQuestShopService({firestore:db,HttpsError,walletRef,readWallet:s=>s.data(),
    anjuPayLedgerConfigRef:()=>db.doc("ledger/config"),crownCircuitRunRef:()=>db.doc("runs/today")});
  const call=(action,fields={})=>service.performAction(uid,{action,expectedUid:uid,bestiary:3,riverVersion:2,
    gearVersion:3,requestId:randomUUID(),...fields});
  const act=(slot,level,fields={})=>call(level===0?"exchangeNameless":"temperNameless",{
    slot,expectedLevel:level-1,expectedCost:costs[level],...fields,
  });
  const state=()=>call("state");
  const starter=await state();
  await ref.update({namelessShards:shards});
  return {uid,db,ref,call,act,state,starter,wallet:walletRef(uid)};
}

test("exchange and temper use trusted costs and inventory, retry once, and serialize two devices",emulated,async t=>{
  const {ref,call,act,state,wallet}=await setup(t,7000);
  const initial=await state();
  assert.equal(initial.nameless.shards,7000);
  assert.equal(initial.nameless.exchange,6000);
  assert.deepEqual(initial.nameless.effects,[]);
  assert.ok(finishes.flatMap(artKeys).every(key=>!JSON.stringify(initial).includes(key)));
  for(const slot of ["__proto__","armor",["weapon"]])await assert.rejects(act(slot,0),invalid);
  for(const fields of [{expectedUid:"other"},{expectedUid:undefined},{gearVersion:2},{expectedCost:1}])
    await assert.rejects(act("weapon",0,fields),denied);
  await assert.rejects(act("weapon",1),denied);
  await assert.rejects(act("weapon",0,{runId:randomUUID(),revision:0}),invalid);
  assert.equal((await ref.get()).get("namelessShards"),7000);
  const retry={requestId:randomUUID(),level:10,power:50000,abilities:[{id:"critRate",value:100}],
    namelessShards:999999,nameless:{inscription:"侵入",rings:{hp:99}}};
  const replies=await Promise.all([act("weapon",0,retry),act("weapon",0,retry)]);
  assert.deepEqual(replies.map(v=>v.replayed).sort(),[false,true]);
  for(const v of replies) {
    assert.equal(v.nameless.shards,1000);
    assert.equal(v.sequence,initial.sequence+1);
    assert.equal(v.gear.filter(g=>g.id===idFor("weapon")).length,1);
    assert.equal(piece(v).level,0);
    assert.equal(piece(v).nameless.power,1);
    assert.equal(piece(v).nameless.cost,1000);
    assert.deepEqual(piece(v).abilities,[]);
    for(const key of ["inscription","invitation","rings","nextPower","maxLevel"])assert.equal(piece(v).nameless[key],undefined);
  }
  await assert.rejects(act("shield",0,retry),{code:"already-exists"});
  await assert.rejects(act("shield",0,{namelessShards:10000}),denied);
  await assert.rejects(act("weapon",0),denied);
  await assert.rejects(act("weapon",1,{expectedCost:999}),denied);
  await assert.rejects(call("dedicateNameless",{slot:"weapon",text:"星月"}),denied);
  await assert.rejects(call("state",{gearVersion:2}),denied);
  const two=await Promise.allSettled([act("weapon",1),act("weapon",1)]);
  assert.equal(two.filter(x=>x.status==="fulfilled").length,1);
  assert.equal(two.find(x=>x.status==="rejected").reason.code,denied.code);
  const current=await act("weapon",0,retry);
  assert.equal(current.replayed,true);
  assert.equal(current.nameless.shards,0);
  assert.equal(piece(current).level,1);
  assert.equal(piece(current).nameless.power,2);
  assert.equal(current.sequence,initial.sequence+2);
  assert.deepEqual((await wallet.get()).data(),{balance:37});
  assert.deepEqual(piece((await ref.get()).data()),rawPiece("weapon",1));
});

test("only a completed piece can be inscribed once, and storage cannot duplicate or erase it",emulated,async t=>{
  const {ref,call,act,state}=await setup(t,106000);
  const itemId=idFor("weapon");
  let view,spent=0;
  for(const [level,cost] of costs.entries()) {
    view=await act("weapon",level);
    spent+=cost;
    assert.equal(view.nameless.shards,106000-spent);
    assert.equal(piece(view).level,level);
    assert.equal(piece(view).nameless.cost,costs[level+1]);
    assert.equal(Boolean(piece(view).nameless.invitation),level===10);
    const stage=[0,0,0,1,1,2,2,2,3,3,4][level];
    const earned=[finishes[stage].icons.weapon,finishes[stage].looks.weapon];
    const response=JSON.stringify(view);
    assert.deepEqual(finishes.flatMap(artKeys).filter(key=>response.includes(key)),earned);
    if(level===0)await call("equipGear",{itemId});
    else assert.equal(view.equipped.weapon,itemId);
  }
  assert.equal(spent,100000);
  assert.equal(piece(view).nameless.power,35);
  await assert.rejects(act("weapon",11,{expectedCost:40000}),denied);
  const name=(text,requestId=randomUUID())=>call("dedicateNameless",{slot:"weapon",text,requestId});
  for(const word of ["","    ","名".repeat(13),"<script>","a\u202eb","名\n前"])await assert.rejects(name(word),invalid);
  const key=randomUUID(),named=await name("  星月  ",key);
  assert.equal(piece(named).nameless.inscription,"星月");
  assert.equal(piece(named).nameless.invitation,undefined);
  assert.equal((await name("星月",key)).replayed,true);
  await assert.rejects(name("別名"),denied);
  const saved=await call("depositGear",{itemId});
  assert.equal(saved.equipped.weapon,null);
  assert.deepEqual(saved.nameless.stored,["weapon"]);
  assert.equal(piece(saved.guildStorage).nameless.inscription,"星月");
  assert.equal(piece(await state()),undefined);
  await assert.rejects(act("weapon",0),denied);
  await assert.rejects(act("weapon",1),denied);
  const doc=(await ref.collection("storage").doc("guild").get()).data();
  assert.deepEqual(piece(doc),{...rawPiece("weapon",10),nameless:{inscription:"星月"}});
  assert.equal(piece((await call("guildStorage")).guildStorage).level,10);
  const restored=await call("withdrawGear",{itemId});
  assert.deepEqual(restored.nameless.stored,[]);
  assert.equal(restored.nameless.shards,6000);
  assert.deepEqual(piece(await state()),piece(named));
  await assert.rejects(call("withdrawGear",{itemId}),denied);
  await assert.rejects(act("weapon",0),denied);
  const expectedSequence=restored.sequence;
  await assert.rejects(call("upgradeGear",{itemId,level:1}),denied);
  await assert.rejects(call("sellGear",{itemId,expectedPrice:1}),denied);
  await assert.rejects(call("sellGearBatch",{itemIds:[itemId],expectedPrice:1,expectedSequence}),denied);
  await assert.rejects(call("discardGear",{itemId,expectedSequence}),denied);
  await assert.rejects(call("reserveGear",{itemId,expectedSequence,reserved:true}),denied);
  assert.equal((await state()).sequence,expectedSequence);
});

test("only worn pieces stack, dungeon deltas refresh the rings, and all six survive defeat",emulated,async t=>{
  const {ref,call,act,state,starter}=await setup(t,6000);
  const levels=[10,10,8,9,5,6];
  const gear=GEAR_SLOTS.map((slot,i)=>rawPiece(slot,levels[i]));
  // Never trust derived fields left behind by a prior writer.
  gear[0].nameless={power:9999,rings:{combat:999}};
  gear[1].abilities=[{id:"attack",value:9999}];
  await ref.update({gear:[...starter.gear,...gear]});
  const carried=await state();
  assert.equal(piece(carried).nameless.power,35);
  assert.equal(piece(carried,"shield").abilities.some(op=>op.id==="attack"),false);
  assert.deepEqual(carried.nameless.effects,[]);
  for(const [i,slot] of GEAR_SLOTS.entries()) {
    const view=await call("equipGear",{itemId:idFor(slot)});
    assert.equal(view.nameless.effects.length,Math.floor((i+1)/2));
  }
  const full=await state();
  assert.equal(piece(full).nameless.rings.hp,30);
  assert.equal(piece(full).nameless.rings.combat,8);
  assert.equal(piece(full).nameless.rings.judgment,25);
  assert.equal(piece(full,"head").nameless.look,finishes[3].looks.head+finishes[2].aura);
  assert.equal(full.adventure.hp,starter.adventure.hp);
  const run=await call("startRun");
  await assert.rejects(act("arms",6),denied);
  const packet=await call("unequipGear",{itemId:idFor("legs"),runId:run.run.id,revision:run.run.revision,
    replyVersion:1,baseSequence:run.sequence,reuseBalance:true});
  assert.equal(packet.replyVersion,1);
  const reduced=mergeActionView(run,packet);
  assert.equal(reduced.nameless.effects.length,2);
  assert.equal(piece(reduced).nameless.rings.judgment,undefined);
  assert.equal(piece(reduced,"legs").nameless.rings,undefined);
  const lethal={...createEncounter(1,()=>0),attack:10000};
  await ref.update({"run.snapshot.hp":1,"run.snapshot.battle":lethal});
  const lost=await call("runTurn",{runId:reduced.run.id,revision:reduced.run.revision,command:{type:"battle",action:"guard"}});
  assert.equal(lost.run,null);
  assert.equal(lost.lastOutcome.kind,"lost");
  assert.equal(lost.lastOutcome.count,starter.gear.length);
  assert.equal(lost.gear.length,6);
  assert.equal(lost.recovery,null);
  assert.equal(lost.nameless.shards,6000);
  assert.deepEqual(GEAR_SLOTS.map(slot=>piece(lost,slot).level),levels);
  assert.deepEqual((await state()).gear,lost.gear);
});

test("a pending weekly seal can pay for an exchange in the same transaction without a double claim",emulated,async t=>{
  const {ref,db,act,state}=await setup(t,5500);
  const {weekStart}=goddessCalendar(Date.now());
  const week=goddessCalendar(weekStart).day;
  await ref.update({namelessSeals:{[weekStart]:{paid:0}}});
  const record=db.doc("questGoddessWeeks/"+week+"/standings/participant");
  await record.set({totalDamage:10000});
  const key={requestId:randomUUID()};
  const [first,other]=await Promise.all([act("shield",0,key),act("shield",0,key)]);
  assert.deepEqual([first.replayed,other.replayed].sort(),[false,true]);
  assert.equal((await state()).nameless.shards,0);
  await record.update({totalDamage:60000});
  const refresh=await Promise.all([state(),state()]);
  assert.ok(refresh.every(v=>v.nameless.shards===2500));
  assert.equal((await ref.get()).get("namelessShards"),2500);
  assert.equal((await act("shield",0,key)).nameless.shards,2500);
});

test("the live raid freezes six earned pieces, settles the extra damage once and exposes only earned shards",emulated,async t=>{
  const {ref,call,state}=await setup(t,0);
  const gear=GEAR_SLOTS.map(slot=>rawPiece(slot,10));
  const equipped=Object.fromEntries(GEAR_SLOTS.map(slot=>[slot,idFor(slot)]));
  await ref.update({gear,equipped,"adventure.grade":5});
  const expectedDay=goddessCalendar(Date.now()).day;
  const start=(await call("goddessStart",{expectedDay,attack:99999})).goddess.active;
  assert.equal(start.combat.maxHp,416);
  assert.equal(start.combat.loadout,undefined);
  const frozen=(await ref.get()).get("goddess.active.combat.loadout");
  assert.equal(frozen.attack,250);
  assert.equal(frozen.defense,208);
  assert.equal(frozen.weapon.judgment.percent,100);
  await assert.rejects(call("dedicateNameless",{slot:"head",text:"月輪"}),denied);
  let active=start;
  const command=action=>call("goddessTurn",{command:action,encounterId:active.id,revision:active.revision,score:9999999});
  for(let n=1;n<=3;n++) {
    const before=active.score;
    active=(await command("attack")).goddess.active;
    const last=active.combat.last;
    const blade=last.attack.reduce((sum,hit)=>sum+hit.damage,0);
    assert.equal(last.judgment ?? 0,n===3?blade:0);
    assert.equal(active.score-before,n===3?blade*2:blade);
  }
  const earned=active.score<=1000?active.score:1000+Math.floor((active.score-1000)/5);
  const result=(await command("retreat")).goddess;
  assert.equal(result.lastResult.shards,earned);
  assert.equal(result.namelessShards,earned);
  assert.equal((await command("retreat")).goddess.namelessShards,earned);
  const view=await state();
  assert.equal(view.nameless.shards,earned);
  assert.equal(view.nameless.effects.length,3);
});

test("a complete replacement kit clears recovery, and malformed saved pieces are rejected",emulated,async t=>{
  const {ref,act,state}=await setup(t,12000);
  const recovery={lossId:randomUUID(),work:0};
  await ref.update({gear:[],equipped:{weapon:null,shield:null},recovery});
  assert.deepEqual((await act("weapon",0)).recovery,recovery);
  assert.equal((await act("shield",0)).recovery,null);
  const [sword,shield]=(await ref.get()).get("gear");
  for(const gear of [[sword,sword],[{...sword,id:"copy"}],[{...sword,level:11}],
    [{...sword,nameless:{inscription:"星月"}}],[{...shield,level:10,nameless:{inscription:"<b>"}}]]) {
    await ref.update({gear});
    await assert.rejects(state(),denied);
  }
});
