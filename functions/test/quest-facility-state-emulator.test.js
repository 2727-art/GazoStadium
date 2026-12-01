"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {Firestore}=require("firebase-admin/firestore");
const {HttpsError}=require("firebase-functions/v2/https");
const {createQuestShopService}=require("../quest-shop-service");

test("facility confirmation checks the current wallet and exact inventory, with a full response on expiry or change",{
  skip:process.env.RUN_QUEST_SHOP_EMULATOR!=="1",timeout:60000,
},async t=>{
  const host=process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
  assert.match(host,/^127\.0\.0\.1:\d+$/);
  const db=new Firestore({projectId:"demo-facility-"+randomUUID().slice(0,8),host,ssl:false});
  t.after(()=>db.terminate());
  const uid="buyer",walletRef=id=>db.doc("wallets/"+id);
  const service=createQuestShopService({firestore:db,HttpsError,walletRef,readWallet:s=>s.data()});
  const state=(extra={})=>service.performAction(uid,{action:"state",expectedUid:uid,bestiary:2,facilityView:1,...extra});
  await walletRef(uid).set({balance:37});
  const initial=await state();
  assert.ok(Array.isArray(initial.gear));
  const baseline=await state();
  assert.ok(baseline.facilityRevision);
  const condition={stateIfCurrent:true,baseSequence:baseline.sequence,facilityRevision:baseline.facilityRevision,
    stateAsOf:baseline.fishing.serverNow};
  await walletRef(uid).set({balance:18});
  const confirmed=await state(condition);
  assert.deepEqual(confirmed,{stateUnchanged:true,ownerUid:uid,sequence:baseline.sequence,
    balance:18,serverNow:confirmed.serverNow,facilityRevision:baseline.facilityRevision});
  const expired=await state({...condition,stateAsOf:Date.now()-20000});
  assert.ok(Array.isArray(expired.fishing.fish));
  const quest=db.doc("questInventories/"+uid);
  await quest.update({"inventory.herb":12});
  const changed=await state(condition);
  assert.equal(changed.sequence,baseline.sequence);
  assert.equal(changed.inventory.herb,12);
  assert.notEqual(changed.facilityRevision,baseline.facilityRevision);
  assert.equal(changed.stateUnchanged,undefined);
  const legacy=await state({facilityView:undefined});
  assert.equal(legacy.facilityRevision,undefined);
  assert.ok(Array.isArray(legacy.gear));
});
