"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {setTimeout:delay}=require("node:timers/promises");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getFirestore,FieldValue}=require("firebase-admin/firestore");
const {project,createGuest}=require("./helpers/quest-emulator.cjs");
const {isLocal,administer}=require("../quest-fishing-save");
const {convertProgress}=require("../quest-fishing-progress");
const {jstDay}=require("../quest-guild-daily");
const {afterWinding}=require("./quest-landing-fixture");

const options={skip:process.env.RUN_QUEST_FISHING_V2_EMULATOR!=="1",timeout:90000};
const locked={code:"FAILED_PRECONDITION"},invalid={code:"INVALID_ARGUMENT"};
let db;
if(!options.skip){
  assert.ok(isLocal()&&process.env.FIRESTORE_EMULATOR_HOST==="127.0.0.1:8080");
  const app=initializeApp({projectId:project},"current-fishing");
  db=getFirestore(app);
  test.after(()=>deleteApp(app));
}

async function existingGuest(t){
  const {uid,act}=await createGuest(t,80),ref=db.doc("questInventories/"+uid);
  const audit=ref.collection("fishingMigrations").doc("v2");
  t.after(async()=>{
    for(const row of (await audit.collection("events").get()).docs)await row.ref.delete();
    await audit.delete();
  });
  const send=(action,params={},v2=true)=>act({action,expectedUid:uid,gearVersion:3,bestiary:3,riverVersion:2,
    ...(v2?{fishingVersion:2}:{}),...(["state","fishJournal"].includes(action)?{}:{requestId:randomUUID()}),...params});
  // Initialize the inventory using the actual current client protocol, before opting into the lake.
  const town=await send("state",{},false);
  assert.equal(town.fishing.schemaVersion,undefined);
  return {uid,send,ref,audit};
}

const opposite=direction=>direction==="left"?"right":"left";
const delta=({sequence})=>({replyVersion:1,baseSequence:sequence,reuseBalance:true});
// The second resident here is locked until level 10, leaving this school
// available in any weather for the migrated level-5 angler.
const line={habitat:"白砂の浜",kind:"boat",season:1,time:1,weather:0,bait:0,target:10};

test("current river save → migration → blessed fight → free boat → lake → town retains the same gear and ledger",options,async t=>{
  const {uid,ref,send,audit}=await existingGuest(t);
  const initial=(await ref.get()).data();
  const sword={id:"angler-"+randomUUID(),gearId:"marlin-sword",level:2,reserved:true};
  const shield={id:"angler-"+randomUUID(),gearId:"pearl-shield",level:1};
  const koi={id:randomUUID(),speciesId:"koi",name:"ニシキゴイ",lengthMm:807,price:4,golden:true,reserved:true};
  const tackle={rod:4,bait:{gold:7,rare:4,giant:2},upgrades:{power:6,time:4,quick:8,relief:3}};
  const equippedAccessories=["sea-crown","dragon-jewel","ocean-band"];
  const prayer={kind:"harvest",day:jstDay(Date.now())};
  await ref.update({
    sequence:81,gear:[...initial.gear,sword,shield],equipped:{...initial.equipped,weapon:sword.id,shield:shield.id},
    accessories:Object.fromEntries(equippedAccessories.map(id=>[id,1])),equippedAccessories,
    blessings:{fishing:2},shrinePrayer:prayer,marks:19,
    fishing:{...initial.fishing,xp:205,xpRemainder:67,fish:[koi],best:koi,tackle,targetSpeciesId:"koi",
      crownCount:20,abyssCount:7,bonusSpot:1,meals:{R:2,SR:1},
      journal:{minnow:{count:58,maxLengthMm:39},koi:{count:1,maxLengthMm:807}}},
  });
  const current=(await ref.get()).data();
  assert.equal((await administer(db,"inspect",uid)).status,"ready");
  const first=await send("state",{facilityView:1});
  assert.equal(first.fishing.migrated,true);
  assert.equal(first.fishing.level,5);
  assert.equal(first.fishing.speciesGuide.length,25);
  assert.deepEqual(first.fishing.speciesGuide.filter(f=>f.town).map(f=>f.speciesId),["minnow","goby","gold-minnow"]);
  assert.equal(first.fishing.speciesGuide.find(f=>f.speciesId==="koi").lakeRegion,"葦の入江");
  await assert.rejects(send("castLine",{spot:1,rod:4,specialBait:"rare"}),locked);
  assert.equal(first.fishing.lifetimeCatches,59);
  assert.equal(first.fishing.fish[0].reserved,true);
  assert.deepEqual(first.equippedAccessories,equippedAccessories);
  assert.equal(first.shrinePrayer.kind,"harvest");
  const after=(await ref.get()).data();
  assert.deepEqual(after.fishing.progressV2,convertProgress(205,{remainder:67,catches:59}));
  for(const k of ["schemaVersion","progressV2","lake"])delete after.fishing[k];
  assert.deepEqual(after,current);
  await send("state");
  assert.equal((await audit.collection("events").get()).size,1);
  await assert.rejects(send("buyBoat",{expectedCost:0}),locked);
  await assert.rejects(send("castLine",{spot:1,rod:4},false),locked);
  await assert.rejects(send("castLine",{spot:1,rod:4,xp:100}),invalid);
  const cast=await send("castLine",{spot:1,rod:4,specialBait:"gold",...delta(first)});
  assert.equal(cast.replyVersion,1);
  assert.equal(cast.fishing.tackle.bait.gold,6);
  const c=cast.fishing.cast;
  assert.equal(c.blessing,"crown");
  assert.equal(c.bonus,true);
  await delay(Math.max(0,c.biteAt-Date.now()+100));
  const hook=await send("reelLine",{castId:c.id,direction:opposite(c.direction),...delta(cast)});
  assert.equal(hook.event.type,"hook");
  assert.equal(hook.fishing.cast.fight.fish,undefined);
  const landing={...await afterWinding(hook.fishing.cast),...delta(hook)};
  const result=await send("landFish",landing);
  assert.equal(result.event.type,"catch");
  assert.equal(result.event.fish.golden,true);
  assert.equal(result.event.fish.origin,"river-v2");
  assert.ok(["minnow","goby","gold-minnow"].includes(result.event.fish.speciesId));
  assert.equal(result.event.gearId??null,null);
  assert.equal(result.event.accessoryId??null,null);
  assert.equal(result.event.xpGained,15.9);
  assert.equal(result.fishing.lifetimeCatches,60);
  assert.equal((await send("landFish",landing)).replayed,true);
  const river=(await ref.get()).get("fishing");
  assert.equal(river.xp,221);
  assert.equal(river.xpRemainder,57);
  assert.equal(river.crownCount,1);
  assert.equal(river.abyssCount,7);
  assert.equal(river.progressV2.riverCatches,1);
  assert.deepEqual(river.fish[0],koi);
  assert.deepEqual(river.tackle,{...tackle,bait:{...tackle.bait,gold:6}});
  assert.equal((await administer(db,"rollback",uid,1)).status,"refused");
  assert.equal((await send("buyBoat",{expectedCost:0})).balance,80);
  await send("adoptCat",{coatId:1,name:"なぎ"});
  await send("departLake");
  const noShield=await send("unequipShield",{itemId:shield.id});
  assert.equal(noShield.equipped.shield,null);
  const restoredShield=await send("equipGear",{itemId:shield.id});
  assert.equal(restoredShield.equipped.shield,shield.id);
  assert.equal(restoredShield.fishing.lake.away,true);
  await send("equipRod",{rod:"master"});
  const lakeCast=(await send("castLake",line)).fishing.lake.cast;
  const sky=require("../quest-lake-sky").current(lakeCast.startedAt);
  for(const key of ["season","time","weather"])assert.equal(lakeCast[key],sky[key]);
  assert.equal(lakeCast.rod,"master");
  assert.equal(lakeCast.weaponId,sword.id);
  assert.equal(lakeCast.shieldId,shield.id);
  assert.equal(lakeCast.support.large,10);
  assert.ok(lakeCast.support.load>=10);
  await assert.rejects(send("unequipShield",{itemId:shield.id}),locked);
  await assert.rejects(send("equipGear",{itemId:initial.equipped.weapon}),locked);
  await assert.rejects(send("equipRod",{rod:"bamboo"}),locked);
  await delay(Math.max(0,lakeCast.startedAt-Date.now()+1150));
  const lake=await send("reelLake",{castId:lakeCast.id,trace:[],direction:opposite(lakeCast.direction)});
  assert.equal(lake.event.type,"lakeCatch");
  const fish=lake.event.fish;
  const town=await send("returnTown");
  assert.equal(town.balance,80);
  assert.equal(town.fishing.lifetimeCatches,61);
  assert.equal(town.fishing.xp,result.fishing.xp+lake.event.exp);
  assert.equal(town.fishing.journal[fish.speciesId].count,1);
  assert.deepEqual(town.fishing.fish.map(v=>v.id),[koi.id,c.id]);
  assert.deepEqual(town.fishing.lakeFish.map(v=>v.id),[fish.id]);
  await assert.rejects(send("sellFish",{fishId:fish.id,expectedPrice:fish.price}),locked);
  const final=(await ref.get()).data();
  for(const k of ["xp","xpRemainder","tackle","crownCount","abyssCount","meals","targetSpeciesId"])
    assert.deepEqual(final.fishing[k],river[k]);
  for(const k of ["equipped","equippedAccessories","blessings","shrinePrayer","marks","inventory"])
    assert.deepEqual(final[k],current[k]);
  for(const item of current.gear)assert.deepEqual(final.gear.find(g=>g.id===item.id),item);
  for(const id of equippedAccessories)assert.ok(final.accessories[id]>=1);
  assert.equal((await administer(db,"inspect",uid)).status,"applied");
});

test("backfill deduplicates historical sales, then rollback and reapply leave old catches intact",options,async t=>{
  const {send,ref,audit,uid}=await existingGuest(t);
  const kept={id:randomUUID(),speciesId:"goby",name:"ハゼ",lengthMm:101,price:1};
  const sold={id:randomUUID(),speciesId:"goby",name:"ハゼ",lengthMm:170,price:1};
  await ref.update({sequence:5,"fishing.fish":[kept],"fishing.best":kept,"fishing.xp":2,
    "fishing.xpRemainder":20,"fishing.journal":FieldValue.delete()});
  for(const [sequence,type,fish] of [[1,"catch",kept],[2,"catch",sold],[3,"fishSale",sold]])
    await ref.collection("operations").doc(randomUUID()).set({sequence,event:{type,fish}});
  const pending=await send("state");
  assert.equal(pending.fishing.journalReady,false);
  assert.equal((await audit.get()).exists,false);
  assert.equal((await administer(db,"inspect",uid)).reason,"journal");
  const restored=await send("fishJournal");
  assert.equal(restored.fishing.journalReady,true);
  assert.deepEqual(restored.fishing.journal.goby,{count:2,maxLengthMm:170});
  const before=(await ref.get()).data();
  const migrated=await send("state");
  assert.equal(migrated.fishing.lifetimeCatches,2);
  assert.equal((await administer(db,"rollback",uid,1)).status,"rolled-back");
  assert.deepEqual((await ref.get()).data(),before);
  assert.equal((await send("state")).fishing.schemaVersion,undefined);
  assert.equal((await administer(db,"reapply",uid,1)).generation,2);
  assert.deepEqual((await send("state")).fishing.journal,restored.fishing.journal);
  assert.equal((await audit.collection("events").get()).size,3);
});

test("an existing river cast finishes under the current protocol before the one-time migration",options,async t=>{
  const {send,ref,audit,uid}=await existingGuest(t);
  const cast=(await send("castLine",{spot:0},false)).fishing.cast;
  assert.equal((await administer(db,"inspect",uid)).reason,"cast");
  const pending=await send("state");
  assert.equal(pending.fishing.cast.id,cast.id);
  assert.equal((await audit.get()).exists,false);
  const missed=await send("reelLine",{castId:cast.id,direction:cast.direction});
  assert.equal(missed.event.type,"miss");
  const upgraded=await send("state");
  assert.equal(upgraded.fishing.schemaVersion,2);
  assert.equal(upgraded.fishing.lifetimeCatches,0);
  assert.equal((await ref.get()).get("fishing.bait"),2);
  assert.equal((await audit.collection("events").get()).size,1);
});
