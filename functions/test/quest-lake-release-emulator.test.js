"use strict";
// This suite deliberately changes audience settings. Run only with
// run-fishing-v2-local.cjs --release in a clean disposable instance.
const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {setTimeout:delay}=require("node:timers/promises");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
const {project,createGuest,firestoreBase}=require("./helpers/quest-emulator.cjs");
const {isLocal}=require("../quest-fishing-save");
const release=require("../quest-lake-release");
const skip=process.env.RUN_QUEST_RELEASE_EMULATOR!=="1";
const locked={code:"FAILED_PRECONDITION"};
const failure=reason=>({...locked,details:{reason}});
const buy={quantity:1,expectedCost:1};
const boat={expectedCost:60};
const line={kind:"boat",habitat:"白砂の浜",season:1,time:1,weather:0,bait:0,target:10};

async function guest(t,db){
  const {uid,act,authHeaders}=await createGuest(t,80);
  const call=(action,fields={},client=true)=>act({action,expectedUid:uid,gearVersion:3,bestiary:3,riverVersion:2,
    ...(client?{fishingVersion:2}:{}),...(["state","lakeStatus"].includes(action)?{}:{requestId:randomUUID()}),...fields});
  const ref=db.doc("questInventories/"+uid),audit=ref.collection("fishingMigrations").doc("v2");
  const state=(fields={})=>call("state",{facilityView:1,...fields});
  return {uid,act,authHeaders,ref,audit,call,state};
}

test("closed → pilot → percentage → open → pause → resume → withdrawal keeps town saves and permits a safe return",
  {skip,timeout:100000},async t=>{
    assert.ok(isLocal()&&process.env.FIRESTORE_EMULATOR_HOST==="127.0.0.1:8080");
    const app=initializeApp({projectId:project},"lake-release");
    t.after(()=>deleteApp(app));
    const db=getFirestore(app),config=db.doc(release.controlPath);
    assert.equal((await config.get()).exists,false,"use a fresh emulator only");
    assert.equal((await db.collection("questInventories").limit(1).get()).empty,true);
    let revision=0;
    const change=async(action,fields={})=>{
      const saved=await release.transact(db,{action,expectedRevision:revision,...fields});
      assert.equal(saved.revision,++revision);
      return saved;
    };
    const a=await guest(t,db),b=await guest(t,db);
    const status=async(person,access)=>assert.deepEqual(await person.call("lakeStatus"),{ownerUid:person.uid,lakeAccess:access});
    await status(a,"closed");
    assert.equal((await a.ref.get()).exists,false,"polling must not initialize a save");
    await assert.rejects(a.call("lakeStatus",{expectedUid:b.uid}),locked);
    await assert.rejects(a.call("lakeStatus",{mode:"open"}),{code:"INVALID_ARGUMENT"});
    const old=await a.call("state",{},false);
    assert.equal(old.fishing.schemaVersion,undefined);
    const closed=await a.state();
    assert.equal(closed.fishing.lakeAccess,"closed");
    assert.equal(closed.fishing.schemaVersion,undefined);
    assert.equal(closed.fishing.needsMigration,undefined);
    const before=await a.ref.get();
    await assert.rejects(a.call("buyBoat",boat),failure("lake-closed"));
    await assert.rejects(a.call("adoptCat",{name:"みけ",coatId:4}),failure("lake-closed"));
    assert.ok((await a.ref.get()).updateTime.isEqual(before.updateTime));
    assert.equal((await a.audit.get()).exists,false);
    assert.equal((await b.state()).balance,80);
    await change("set",{mode:"allowlist",allowlist:[a.uid]});
    await status(a,"open");
    await status(b,"closed");
    // Neither settings nor their audit events are readable/writable as an ordinary player.
    for(const path of [release.controlPath,release.controlPath+"/events/1"]){
      for(const method of ["GET","PATCH"]){
        const response=await fetch(firestoreBase+path,{method,headers:b.authHeaders,
          ...(method==="PATCH"?{body:JSON.stringify({fields:{mode:{stringValue:"open"}}})}:{})});
        assert.equal(response.status,403);
      }
    }
    const outside=await b.call("buyBait",buy);
    assert.equal(outside.balance,79);
    // Both tabs use the V2 client; only the server's eligible save changes economy.
    const allowance=async person=>(await person.act({action:"guild",expectedUid:person.uid,
      fishingVersion:2,gearVersion:3,bestiary:3,riverVersion:2})).guildDaily.quests.fishing.reward;
    assert.equal(await allowance(b),30);
    // A veteran with old stock entering the lake for the first time.
    await b.ref.update({marks:6,"fishing.xp":54000,"fishing.journal":{minnow:{count:54000,maxLengthMm:36}},
      "fishing.tackle":{rod:0,bait:{rare:7,dragon:2},upgrades:{}}});
    assert.equal((await b.audit.get()).exists,false);
    await assert.rejects(b.call("buyBoat",boat),failure("lake-closed"));
    const admitted=await a.state();
    assert.equal(await allowance(a),5);
    assert.equal(await allowance(b),30);
    assert.equal(admitted.fishing.schemaVersion,2);
    assert.equal(admitted.fishing.lakeAccess,"open");
    assert.equal((await a.audit.get()).get("generation"),1);
    await assert.rejects(a.call("buyBait",buy,false),failure("client-version"));
    await a.call("adoptCat",{name:"みけ",coatId:4});
    const payment={...boat,requestId:randomUUID()};
    assert.equal((await a.call("buyBoat",payment)).balance,20);
    const cohort=await change("set",{mode:"percent",percent:10});
    await status(a,"open");
    await status(b,release.access(cohort,b.uid));
    await change("set",{mode:"open"});
    await status(b,"open");
    assert.equal((await b.state()).fishing.schemaVersion,2);
    const rare={kind:"bait",item:"rare",expectedRank:7,expectedCost:1,requestId:randomUUID()};
    const dragon={kind:"bait",item:"dragon",expectedRank:2,expectedCost:3};
    await assert.rejects(b.call("exchangeTackle",rare),locked);
    await b.call("buyBoat",{expectedCost:0});
    const pack=await b.call("exchangeTackle",rare);
    assert.deepEqual(pack.fishing.tackle.bait,{rare:17,dragon:2});
    assert.equal(pack.guildBlessings.balance,5);
    await a.call("departLake");
    const cast=(await a.call("castLake",line)).fishing.lake.cast;
    const cached=await a.state();
    const away=await a.ref.get();
    await change("pause");
    await status(a,"paused");
    assert.equal((await b.call("exchangeTackle",rare)).replayed,true);
    await assert.rejects(b.call("exchangeTackle",dragon),failure("lake-paused"));
    const townPack=await b.call("exchangeTackle",{kind:"bait",item:"giant",expectedRank:0,expectedCost:1});
    assert.deepEqual(townPack.fishing.tackle.bait,{rare:17,dragon:2,giant:10});
    assert.equal(townPack.guildBlessings.balance,4);
    await assert.rejects(release.transact(db,{action:"resume",expectedRevision:revision-1}),release.ReleaseError);
    const fresh=await a.state({stateIfCurrent:true,baseSequence:cached.sequence,
      facilityRevision:cached.facilityRevision,stateAsOf:cached.fishing.serverNow});
    assert.equal(fresh.fishing.lakeAccess,"paused");
    const replay=await a.call("buyBoat",payment);
    assert.ok(replay.replayed);
    assert.equal(replay.balance,20);
    await assert.rejects(a.call("renameCat",{name:"変更"}),failure("lake-paused"));
    await assert.rejects(a.call("buyLakeBait",{bait:1,quantity:1,expectedCost:6}),failure("lake-paused"));
    assert.ok((await a.ref.get()).updateTime.isEqual(away.updateTime));
    await delay(Math.max(0,cast.startedAt+1150-Date.now()));
    const reel={castId:cast.id,direction:cast.direction==="left"?"right":"left",trace:[],requestId:randomUUID()};
    const landed=await a.call("reelLake",reel);
    assert.equal(landed.event.type,"lakeCatch");
    assert.equal((await a.call("reelLake",reel)).replayed,true);
    await assert.rejects(a.call("castLake",line),failure("lake-paused"));
    const shield={itemId:landed.equipped.shield};
    assert.ok(shield.itemId);
    await assert.rejects(a.call("unequipShield",shield),failure("lake-paused"));
    const returned=await a.call("returnTown");
    assert.equal(returned.fishing.lake.away,false);
    assert.equal(returned.fishing.lakeFish.length,1);
    await assert.rejects(a.call("eatFish",{fishId:landed.event.fish.id}),failure("lake-paused"));
    await assert.rejects(a.call("sellLakeFish",{fishIds:[landed.event.fish.id],expectedPrice:landed.event.fish.price}),failure("lake-paused"));
    const paySale={fishIds:[landed.event.fish.id],currency:"pay",expectedPrice:0,expectedRate:1,expectedRemainder:0};
    await assert.rejects(a.call("sellLakeFish",paySale),failure("lake-paused"));
    await assert.rejects(a.call("departLake"),failure("lake-paused"));
    assert.equal((await a.call("unequipShield",shield)).equipped.shield,null);
    assert.equal((await a.call("equipGear",shield)).equipped.shield,shield.itemId);
    assert.equal((await a.call("buyBait",buy)).balance,19,"town purchases stay available");
    const c=await guest(t,db);
    assert.equal((await c.state()).fishing.schemaVersion,undefined);
    assert.equal((await c.audit.get()).exists,false);
    const races=await Promise.allSettled([1,2].map(()=>release.transact(db,{action:"resume",expectedRevision:revision})));
    assert.equal(races.filter(x=>x.status==="fulfilled").length,1);
    revision++;
    await status(a,"open");
    await status(b,"open");
    const resumed=await a.state();
    const dragonPack=await b.call("exchangeTackle",dragon);
    assert.deepEqual(dragonPack.fishing.tackle.bait,{rare:17,dragon:12,giant:10});
    assert.equal(dragonPack.guildBlessings.balance,1);
    assert.equal(resumed.fishing.lake.companion.name,"みけ");
    assert.equal(resumed.fishing.lakeFish[0].id,landed.event.fish.id);
    assert.equal(resumed.fishing.lifetimeCatches,1);
    await a.call("departLake");
    await change("set",{mode:"allowlist",allowlist:[b.uid]});
    await status(a,"closed");
    await assert.rejects(a.call("castLake",line),failure("lake-closed"));
    assert.equal((await a.call("returnTown")).fishing.lake.away,false);
    await change("set",{mode:"closed"});
    await assert.rejects(b.call("exchangeTackle",{...rare,expectedRank:17,requestId:randomUUID()}),failure("lake-closed"));
    const final=await a.state();
    assert.equal(final.balance,19);
    assert.deepEqual(final.fishing.lakeFish,resumed.fishing.lakeFish);
    assert.deepEqual(final.fishing.journal,resumed.fishing.journal);
    assert.equal((await a.audit.collection("events").get()).size,1,"no second migration");
    assert.equal((await config.collection("events").get()).size,revision);
    await config.update({mode:"open",percent:0});
    await status(a,"closed");
    await assert.rejects(a.call("sellLakeFish",paySale),failure("lake-closed"));
    await assert.rejects(a.call("departLake"),failure("lake-closed"));
  });
