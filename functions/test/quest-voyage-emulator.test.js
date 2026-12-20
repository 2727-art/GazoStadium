"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {setTimeout:delay}=require("node:timers/promises");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
const {project,createGuest}=require("./helpers/quest-emulator.cjs");
const {isLocal,administer}=require("../quest-fishing-save");
const local={skip:process.env.RUN_QUEST_FISHING_V2_EMULATOR!=="1",timeout:120000};
const locked={code:"FAILED_PRECONDITION"},invalid={code:"INVALID_ARGUMENT"};
let db,app;
if(!local.skip){
  assert.ok(isLocal()&&process.env.FIRESTORE_EMULATOR_HOST==="127.0.0.1:8080");
  app=initializeApp({projectId:project,databaseURL:"https://"+project+"-default-rtdb.firebaseio.com"},"voyage");
  db=getFirestore(app);
  test.after(()=>deleteApp(app));
}

async function guest(t,pay=80){
  const {uid,act}=await createGuest(t,pay);
  const ref=db.doc("questInventories/"+uid);
  const send=(action,params={},requestId=randomUUID())=>act({action,expectedUid:uid,fishingVersion:2,gearVersion:3,riverVersion:2,bestiary:3,
    ...(["state","fishJournal"].includes(action)?{}:{requestId}),...params});
  const lobby=data=>act(data,true,"questLobbyAction");
  let initial=await send("state");
  if(initial.fishing.needsMigration)initial=await send("state");
  assert.equal(initial.fishing.schemaVersion,2);
  return {uid,send,lobby,ref};
}
const cat={coatId:4,name:"ひみつのミケ"};
const cast={habitat:"白砂の浜",kind:"boat",season:1,time:1,weather:0,bait:0,target:10};

test("preflight reports invalid data without names, IDs, writes or automatic migration",local,async t=>{
  const {uid,ref}=await guest(t);
  await ref.update({"fishing.xp":-1,questDisplayName:"name-not-for-the-report"});
  const before=await ref.get();
  const result=await administer(db,"preflight");
  assert.equal(result.status,"hold");
  assert.ok(result.reasons["incomplete-fishing"]>=1);
  assert.ok(result.checked>=2);
  assert.ok(!JSON.stringify(result).includes(uid)&&!JSON.stringify(result).includes("name-not-for-the-report"));
  assert.ok(before.updateTime.isEqual((await ref.get()).updateTime));
});

test("one boat per owner, one kitten, private growth and no duel presence during a voyage",local,async t=>{
  const {uid,ref,send,lobby}=await guest(t),other=await guest(t);
  await assert.rejects(send("departLake"),locked);
  await assert.rejects(send("buyBoat",{expectedCost:0}),locked);
  await assert.rejects(send("adoptCat",{...cat,exp:3000}),invalid);
  await assert.rejects(send("adoptCat",{...cat,coatId:6}),invalid);
  const results=await Promise.allSettled([send("buyBoat",{expectedCost:60}),send("buyBoat",{expectedCost:60})]);
  assert.equal(results.filter(x=>x.status==="fulfilled").length,1);
  assert.equal((await send("state")).balance,20);
  await assert.rejects(send("departLake"),locked);
  const adoptId=randomUUID();
  await send("adoptCat",cat,adoptId);
  assert.equal((await send("adoptCat",cat,adoptId)).replayed,true);
  await assert.rejects(send("adoptCat",{coatId:1,name:"雪"}),locked);
  await assert.rejects(send("setCatForm",{selectedForm:2}),locked);
  const join=()=>({action:"join",sid:randomUUID().replaceAll("-",""),name:"旅人",x:12,y:5});
  const a=join(),b=join();
  await lobby(a);await other.lobby(b);
  const peers=async()=>(await other.lobby({action:"roster",sid:b.sid})).peers.find(p=>p.id===a.sid);
  assert.ok(await peers());
  const presence=async()=> (await require("firebase-admin/database").getDatabase(app).ref("questTown/sessions/"+a.sid+"/presence").get()).val();
  assert.deepEqual((await presence()).cat,{coatId:4,selectedForm:0});
  await send("departLake");
  assert.equal(await peers(),undefined);
  await assert.rejects(lobby(a),locked);
  await assert.rejects(send("buyBait",{quantity:1,expectedCost:1}),locked);
  assert.equal((await administer(db,"rollback",uid,1)).status,"refused");
  assert.equal((await ref.get()).get("fishing.lake.companion.name"),cat.name);
  assert.equal((await other.send("state")).fishing.lake.companion,null);
  await send("returnTown");
  await lobby(a);
  assert.ok(await peers());
  assert.deepEqual((await presence()).cat,{coatId:4,selectedForm:0});
});

test("the pier shares the guild daily allowance, the free boat uses lifetime catches only",local,async t=>{
  const {send,ref}=await guest(t,0);
  const day=require("../quest-guild-daily").jstDay(Date.now());
  await assert.rejects(send("practiceBait"),invalid);
  await assert.rejects(send("guildBait",{day}),locked);
  await ref.update({"fishing.bait":0});
  const id=randomUUID();
  await send("guildBait",{day},id);
  assert.equal((await send("guildBait",{day},id)).fishing.bait,3);
  await ref.update({"fishing.bait":0});
  await assert.rejects(send("guildBait",{day}),locked);
  const {convertProgress}=require("../quest-fishing-progress");
  await ref.update({"fishing.xp":60,"fishing.progressV2":{...convertProgress(60,{catches:60,remainder:0}),
    baseCatchCount:0,baseOldXp:0,riverCatches:60},"fishing.journal":{minnow:{count:60,maxLengthMm:42}}});
  await send("adoptCat",cat);
  await assert.rejects(send("buyBoat",{expectedCost:60}),locked);
  const receipt=await send("buyBoat",{expectedCost:0});
  assert.equal(receipt.balance,0);
  assert.equal(receipt.fishing.lake.boat,true);
  assert.equal((await send("departLake")).fishing.lake.away,true);
});

test("server-adjudicated cast, tank, competing sale, G, rod, bait, shared meal and return preserve common progress",local,async t=>{
  const {send,ref,uid}=await guest(t);
  await assert.rejects(send("castLake",cast),locked);
  await send("adoptCat",cat);
  await send("buyBoat",{expectedCost:60});
  await send("departLake");
  await assert.rejects(send("castLake",{...cast,lengthMm:9000}),invalid);
  await assert.rejects(send("castLake",{...cast,target:5}),locked);
  await assert.rejects(send("equipRod",{rod:"master"}),locked);
  const pull=async()=>{
    const {fishing:{lake:{cast:line}}}=await send("castLake",cast);
    assert.equal(line.species,cast.target);
    await delay(1120);
    const id=randomUUID();
    const input={castId:line.id,direction:line.direction==="left"?"right":"left",trace:[]};
    const outcome=await send("reelLake",input,id);
    assert.equal(outcome.event.type,"lakeCatch");
    assert.equal((await send("reelLake",input,id)).replayed,true);
    await assert.rejects(send("reelLake",input),locked);
    return outcome.event.fish;
  };
  const first=await pull();
  const move={fishId:first.id,source:"bag",destination:"tank"};
  const displayed=await send("moveLakeFish",move);
  assert.equal(displayed.fishing.fish.length,0);
  assert.equal(displayed.fishing.lakeFish[0].location,"tank");
  const sale={fishIds:[first.id],expectedPrice:first.price};
  await assert.rejects(send("sellLakeFish",sale),locked);
  await send("moveLakeFish",{...move,source:"tank",destination:"bag"});
  await assert.rejects(send("sellLakeFish",{...sale,expectedPrice:50000}),locked);
  const sales=await Promise.allSettled([send("sellLakeFish",sale),send("sellLakeFish",sale)]);
  assert.equal(sales.filter(r=>r.status==="fulfilled").length,1);
  const rod=await send("upgradeRod",{rod:"bamboo",level:0,expectedCost:6});
  assert.equal(rod.fishing.lake.upgrades.bamboo,1);
  await send("buyLakeBait",{bait:1,quantity:1,expectedCost:6});
  const second=await pull();
  const meal=await send("feedCat",{fishId:second.id,shared:true});
  assert.ok(meal.fishing.lake.companion.exp>0);
  await assert.rejects(send("feedCat",{fishId:second.id,shared:false}),locked);
  const third=await pull();
  await send("moveLakeFish",{fishId:third.id,source:"bag",destination:"gallery1"});
  await administer(db,"pause");
  try {
    await assert.rejects(send("castLake",cast),locked);
    const back=await send("returnTown");
    assert.equal(back.fishing.lake.away,false);
  } finally {await administer(db,"resume");}
  const town=await send("state");
  assert.equal(town.fishing.lakeFish[0].location,"gallery1");
  assert.equal(town.balance,20);
  assert.equal(town.fishing.lake.coins,first.price-12);
  assert.equal(town.fishing.journal[first.speciesId].count,3);
  assert.equal(town.fishing.lifetimeCatches,3);
  assert.ok(town.fishing.xp>3);
  assert.equal(town.fishing.lakeGuide.length,32);
  assert.equal((await db.doc("questFishRecords/"+uid).get()).get("score"),town.fishing.best.lengthMm);
  assert.equal((await ref.get()).get("fishing.xp"),0);
  await assert.rejects(send("castLake",cast),locked);
});
