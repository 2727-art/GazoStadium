"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {Firestore,FieldValue}=require("firebase-admin/firestore");
const {HttpsError}=require("firebase-functions/v2/https");
const {createQuestShopService}=require("../quest-shop-service");
const {afterWinding}=require("./quest-landing-fixture");

test("fishing writes omit unchanged baskets and preserve catches, refunds and journal migration",{
  skip:process.env.RUN_QUEST_SHOP_EMULATOR!=="1",timeout:60000,
},async t=>{
  const host=process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
  assert.match(host,/^127\.0\.0\.1:\d+$/);
  const db=new Firestore({projectId:"demo-quest-fishing-"+randomUUID().slice(0,8),host,ssl:false});
  t.after(()=>db.terminate());
  const uid="angler",ref=db.doc("questInventories/"+uid),writes=[];
  const firestore={collection:name=>db.collection(name),runTransaction:execute=>db.runTransaction(tx=>{
    for(const method of ["set","update"]) {
      const send=tx[method].bind(tx);
      tx[method]=(target,data,...options)=>{
        if(target.path===ref.path)writes.push(data);
        return send(target,data,...options);
      };
    }
    return execute(tx);
  })};
  const walletRef=id=>db.doc("wallets/"+id);
  const service=createQuestShopService({firestore,HttpsError,walletRef,readWallet:s=>s.data()});
  const act=(action,data={})=>service.performAction(uid,{action,expectedUid:uid,bestiary:2,riverVersion:2,requestId:randomUUID(),...data});
  await walletRef(uid).set({balance:10});
  await act("state");
  assert.deepEqual(writes.at(-1).fishing.fish,[]);
  const basket=Array.from({length:199},(_,i)=>({id:"catch-"+String(i).padStart(20,"0"),speciesId:"goby",name:"ハゼ",lengthMm:100,price:1}));
  await ref.update({"fishing.fish":basket});
  const expectPaths=(...fields)=>assert.deepEqual(Object.keys(writes.at(-1)).sort(),fields.sort());
  await assert.rejects(act("castLine"),{code:"failed-precondition"});
  await assert.rejects(act("castLine",{spot:0,riverVersion:undefined}),{code:"failed-precondition"});
  assert.equal((await ref.get()).get("fishing.bait"),3);
  const cast=await act("castLine",{spot:0});
  assert.equal(cast.fishing.bait,2);
  expectPaths("fishing.bait","fishing.cast","fishing.nextCastAt","sequence","updatedAt");
  const order={castId:cast.fishing.cast.id,direction:cast.fishing.cast.direction,requestId:randomUUID()};
  const miss=await act("reelLine",order);
  assert.equal(miss.event.type,"miss");
  expectPaths("fishing.cast","sequence","updatedAt");
  const beforeReplay=writes.length;
  assert.ok((await act("reelLine",order)).replayed);
  assert.equal(writes.length,beforeReplay);
  assert.deepEqual((await ref.get()).get("fishing.fish"),basket);

  await ref.update({"fishing.nextCastAt":0});
  const handoff=await act("castLine",{spot:1});
  await service.interruptForDuel([uid],{id:"duel",acceptedAt:handoff.fishing.cast.biteAt});
  const refunded=(await ref.get()).get("fishing");
  assert.equal(refunded.bait,miss.fishing.bait);
  assert.equal(refunded.cast,null);
  assert.deepEqual(refunded.fish,basket);

  await ref.update({"fishing.nextCastAt":0});
  const success=await act("castLine",{spot:0});
  await ref.update({"fishing.cast.biteAt":Date.now()-100,"fishing.cast.endsAt":Date.now()+20000});
  const hooked=await act("reelLine",{castId:success.fishing.cast.id,direction:success.fishing.cast.direction==="left"?"right":"left"});
  assert.equal(hooked.event.type,"hook");
  expectPaths("fishing.cast","sequence","updatedAt");
  const {fish,...publicFight}=(await ref.get()).get("fishing.cast.fight");
  assert.ok(fish.speciesId && fish.lengthMm);
  publicFight.silhouette=require("../quest-fish-silhouettes")[fish.speciesId];
  assert.deepEqual(hooked.fishing.cast.fight,publicFight);
  assert.deepEqual((await act("state")).fishing.cast.fight,publicFight);
  await assert.rejects(act("state",{riverVersion:1}),{code:"failed-precondition"});
  const landing=await afterWinding(hooked.fishing.cast);
  const caught=await act("landFish",landing);
  assert.equal(caught.event.type,"catch");
  assert.equal(caught.event.fish.speciesId,fish.speciesId);
  assert.equal(caught.event.fish.lengthMm,fish.lengthMm);
  assert.deepEqual(writes.at(-1)["fishing.fish"],[...basket,caught.event.fish]);
  assert.equal((await ref.get()).get("fishing.xp"),caught.event.fish.golden?5:1);
  const beforeLandingReplay=writes.length;
  assert.ok((await act("landFish",landing)).replayed);
  assert.equal(writes.length,beforeLandingReplay);
  await assert.rejects(act("landFish",{...landing,requestId:randomUUID()}),{code:"failed-precondition"});
  await ref.update({"fishing.journal":FieldValue.delete()});
  await act("state");
  assert.ok(writes.at(-1)["fishing.journalMigration"]);
  assert.ok(!Object.hasOwn(writes.at(-1),"fishing.fish"));
  await act("fishJournal");
  assert.ok(!Object.hasOwn((await ref.get()).get("fishing"),"journalMigration"));
  assert.equal((await ref.get()).get("fishing.fish").length,200);
});
