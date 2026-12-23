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
    ...(["state","fishJournal","guild"].includes(action)?{}:{requestId}),...params});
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

test("old daily spending remains intact and competing claims pay the reduced refund exactly once",local,async t=>{
  const {ref,send}=await guest(t);
  const day=require("../quest-guild-daily").jstDay(Date.now());
  const record={day,starterClaimed:false,fishing:{spent:30,progress:10,claimed:false},
    dungeon:{spent:10,progress:1,claimed:false}};
  await ref.update({guildDaily:record});
  const before=(await ref.get()).data().fishing;
  const params={day,quest:"fishing",expectedReward:5};
  const offer=(await send("guild")).guildDaily.quests.fishing;
  assert.equal(offer.spent,30);
  assert.equal(offer.payable,5);
  await assert.rejects(send("claimDaily",{...params,expectedReward:30}),locked);
  const id=randomUUID();
  const results=await Promise.all([send("claimDaily",params,id),send("claimDaily",params,id)]);
  assert.ok(results.every(r=>r.balance===85));
  assert.equal(results.filter(r=>r.replayed).length,1);
  await assert.rejects(send("claimDaily",params),locked);
  const after=(await ref.get()).data();
  assert.deepEqual(after.fishing,before);
  assert.deepEqual(after.guildDaily,{...record,fishing:{...record.fishing,claimed:true}});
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

test("pre-adjustment save, ongoing cast and meals keep their original value through a later voyage",local,async t=>{
  const {send,ref}=await guest(t);
  await send("adoptCat",cat);
  await send("buyBoat",{expectedCost:60});
  await send("departLake");
  const {convertProgress}=require("../quest-fishing-progress");
  const p=convertProgress(801,{catches:798,remainder:37});
  const companion={...cat,exp:1001,auto:false,selectedForm:0};
  // This demo account migrated at zero. Only catches made after that
  // migration may be simulated here, preserving the audit baseline.
  const before={...p,baseCatchCount:0,baseOldXp:0,baseRemainder:0,riverCatches:798,
    wholeXp:p.wholeXp+600,lakeXp:600,lakeCatches:100};
  const saved={...((await ref.get()).get("fishing")),xp:801,xpRemainder:37,progressV2:before,
    journal:{minnow:{count:798,maxLengthMm:39},"lake-azure-smelt":{species:16,count:100,maxLengthMm:240}}};
  Object.assign(saved.lake,{companion,coins:300,meals:63,upgrades:{bamboo:2},baits:{silver:15}});
  await ref.update({fishing:saved});
  const initial=await send("state");
  assert.equal(initial.fishing.xp,before.wholeXp);
  assert.equal(initial.fishing.carryNum,before.carryNum);
  assert.equal(initial.fishing.carryDen,before.carryDen);
  assert.deepEqual((await ref.get()).get("fishing"),saved);
  const reel=async old=>{
    // The second resident and seasonal visitors in this area are still
    // locked, so the school is present regardless of the emulator clock.
    const line=(await send("castLake",{...cast,habitat:"青の深み",target:16})).fishing.lake.cast;
    assert.equal(line.species,16);
    if(old){
      delete line.rewardVersion;
      await ref.update({"fishing.lake.cast":line});
    }
    await delay(1130);
    const result=await send("reelLake",{castId:line.id,direction:line.direction==="left"?"right":"left",trace:[]});
    assert.equal(result.event.type,"lakeCatch",result.event.reason);
    assert.equal(result.event.exp,old?6:1);
    return result.event.fish;
  };
  const prior=await reel(true);
  await send("moveLakeFish",{fishId:prior.id,source:"bag",destination:"tank"});
  const fresh=await reel(false);
  await send("returnTown");
  const check=await send("state");
  assert.equal(check.fishing.xp,before.wholeXp+7);
  assert.equal(check.fishing.lifetimeCatches,900);
  assert.equal(check.fishing.journal[prior.speciesId].count,102);
  assert.deepEqual(check.fishing.lake.companion,companion);
  assert.deepEqual(check.fishing.lakeFish,[{...prior,location:"tank"},fresh]);
  assert.deepEqual(check.fishing.lake.upgrades,{bamboo:2});
  assert.equal(check.fishing.lake.coins,300);
  await send("departLake");
  await assert.rejects(send("upgradeRod",{rod:"bamboo",level:2,expectedCost:18}),locked);
  await send("upgradeRod",{rod:"bamboo",level:2,expectedCost:300});
  await send("moveLakeFish",{fishId:prior.id,source:"tank",destination:"bag"});
  const points=16+Math.floor(prior.lengthMm/100);
  assert.equal((await send("feedCat",{fishId:prior.id,shared:false})).event.gain,points);
  const meal={fishId:fresh.id,shared:true},token=randomUUID();
  const sharedPoints=fresh.lengthMm<200?2:3;
  assert.equal((await send("feedCat",meal,token)).event.gain,sharedPoints);
  assert.equal((await send("feedCat",meal,token)).replayed,true);
  const final=await send("returnTown");
  assert.deepEqual(final.fishing.lake.companion,{...companion,exp:companion.exp+points+sharedPoints});
  assert.equal(final.fishing.lake.meals,65);
  assert.equal(final.fishing.lake.coins,0);
  assert.equal(final.fishing.lake.upgrades.bamboo,3);
  assert.deepEqual(final.fishing.lake.baits,saved.lake.baits);
  assert.equal(final.balance,20);
  const after=(await ref.get()).get("fishing");
  assert.equal(after.xpRemainder,37);
  assert.deepEqual(after.progressV2,{...before,wholeXp:before.wholeXp+7,lakeXp:607,lakeCatches:102});
});

function lakeStock(length){
  const {species,value}=require("../quest-lake-species");
  return Array.from({length},(_,i)=>({
    id:randomUUID(),species:8,speciesId:species[8].speciesId,name:species[8].name,
    lengthMm:150,seed:i,habitatId:"灯りの浅瀬",kind:"boat",season:1,time:1,weather:0,bait:0,
    caughtAt:Date.now(),origin:"lake-v2",ruleset:"lake-v2",location:"bag",price:value(8,150),
    ...(i%2?{rewardVersion:2}:{})
  }));
}

const lakeHints=view=>({replyVersion:2,baseSequence:view.sequence,reuseBalance:true});

test("lake cast and reel deltas require a current view, while replays and stale clients recover the full save",local,async t=>{
  const {uid,send,ref}=await guest(t);
  await send("adoptCat",cat);
  await send("buyBoat",{expectedCost:60});
  const initial=await send("departLake");
  const checkDelta=(reply,base)=>{
    assert.equal(reply.ownerUid,uid);
    assert.equal(reply.replyVersion,2);
    assert.equal(reply.baseSequence,base.sequence);
    assert.equal(reply.sequence,base.sequence+1);
    assert.equal(reply.replayed,false);
    assert.equal(Object.hasOwn(reply,"balance"),false);
    assert.equal(Object.hasOwn(reply.fishing,"lakeFish"),false);
    assert.equal(reply.fishing.lakeAccess,"open");
    assert.ok(reply.fishing.serverNow>=base.fishing.serverNow);
  };
  const checkFull=reply=>{
    assert.equal(reply.ownerUid,uid);
    assert.equal(reply.replyVersion,undefined);
    assert.equal(reply.balance,20);
    assert.equal(reply.fishing.lakeAccess,"open");
    assert.ok(Array.isArray(reply.fishing.lakeFish));
  };
  checkFull(initial);
  const castId=randomUUID(),reelId=randomUUID();
  const line=await send("castLake",{...cast,...lakeHints(initial)},castId);
  checkDelta(line,initial);
  assert.equal(line.event.castId,castId);
  const saved=(await ref.get()).get("fishing.lake.cast");
  assert.equal(saved.id,castId);
  assert.deepEqual(line.fishing.lake.cast,saved);
  await delay(1120);
  const pull={castId,direction:saved.direction==="left"?"right":"left",trace:[]};
  const landed=await send("reelLake",{...pull,...lakeHints(line)},reelId);
  checkDelta(landed,line);
  assert.equal(landed.event.type,"lakeCatch");
  assert.equal(landed.event.fish.id,castId);
  assert.equal(landed.fishing.lake.cast,undefined);
  assert.equal(landed.fishing.journal[landed.event.fish.speciesId].count,1);

  // Even with an up-to-date revision, a receipt replay cannot append the fish a second time.
  const replay=await send("reelLake",{...pull,...lakeHints(landed)},reelId);
  checkFull(replay);
  assert.equal(replay.replayed,true);
  assert.equal(replay.sequence,landed.sequence);
  assert.deepEqual(replay.fishing.lakeFish,[landed.event.fish]);
  const oldCast=await send("castLake",cast,castId);
  checkFull(oldCast);
  assert.equal(oldCast.replayed,true);
  assert.equal(oldCast.fishing.lake.cast,undefined);

  const move={fishId:castId,source:"bag",destination:"tank"};
  const moved=await send("moveLakeFish",{...move,...lakeHints(replay)});
  assert.equal(Object.hasOwn(moved,"balance"),false);
  assert.equal(moved.fishing.lakeFish[0].location,"tank");
  const restored=await send("moveLakeFish",{...move,source:"tank",destination:"bag",
    reuseBalance:true,baseSequence:moved.sequence}); // No V2 reply opt-in.
  checkFull(restored);
  const stale=await send("castLake",{...cast,...lakeHints(moved)});
  checkFull(stale);
  assert.equal(stale.sequence,restored.sequence+1);
  const released=await send("reelLake",{castId:stale.fishing.lake.cast.id,direction:"miss",
    reuseBalance:true,baseSequence:stale.sequence});
  checkFull(released);
  assert.equal(released.event.type,"lakeMiss");
  assert.deepEqual(released.fishing.lakeFish,[landed.event.fish]);
});

test("lake balance hints never suppress an authoritative Pay quote, settlement or replay",local,async t=>{
  const {uid,send,ref}=await guest(t);
  await send("adoptCat",cat);
  await send("buyBoat",{expectedCost:60});
  await send("departLake");
  const stock=lakeStock(2),firstId=randomUUID(),secondId=randomUUID();
  await ref.update({"fishing.fish":stock,"fishing.best":stock[0],"fishing.lake.payRemainder":98,
    "fishing.journal":{[stock[0].speciesId]:{species:8,count:2,maxLengthMm:150}},
    "fishing.progressV2.lakeCatches":2,"fishing.progressV2.lakeXp":2,"fishing.progressV2.wholeXp":2});
  const start=await send("state");
  const order=(i,view)=>({fishIds:[stock[i].id],currency:"pay",expectedRate:1,
    expectedDay:view.fishing.lakeBuyback.day,expectedSold:i,expectedRemainder:98+i,expectedPrice:i,...lakeHints(view)});
  const partial=order(0,start);
  const first=await send("sellLakeFish",partial,firstId);
  assert.equal(first.balance,20);
  assert.equal(first.fishing.lakeBuyback.remainder,99);
  const paid=await send("sellLakeFish",order(1,first),secondId);
  assert.equal(paid.balance,21);
  assert.equal(paid.fishing.lakeBuyback.remainder,0);
  assert.deepEqual(paid.fishing.lakeFish,[]);
  // Re-read the first receipt after the second operation changed the wallet.
  const replay=await send("sellLakeFish",{...partial,...lakeHints(paid)},firstId);
  assert.equal(replay.replayed,true);
  assert.equal(replay.balance,21);
  assert.equal(replay.sequence,paid.sequence);
  const wallet=db.doc("wallets/"+uid);
  assert.equal((await wallet.get()).get("balance"),21);
  const entries=(await wallet.collection("anjuPayEntries").get()).docs.map(d=>d.data());
  assert.deepEqual(entries.filter(e=>e.kind==="quest_fish_sale").map(e=>[e.delta,e.balanceBefore,e.balanceAfter]),[[1,20,21]]);
});

test("lake Pay sales carry through town, post one ledger credit, and race atomically with G",local,async t=>{
  const {uid,send,ref}=await guest(t);
  await send("adoptCat",cat);
  await send("buyBoat",{expectedCost:60});
  await send("departLake");
  const {species}=require("../quest-lake-species");
  const original=(await ref.get()).get("fishing"),stock=lakeStock(85);
  // A V2 player with pre-existing lake records and no fractional credit.
  const journal=Object.fromEntries([8,6,10,14,16].map((index,i)=>[species[index].speciesId,
    {species:index,count:i===0?96:1,maxLengthMm:200}]));
  const progressV2={...original.progressV2,lakeCatches:100,lakeXp:120,wholeXp:120};
  const saved={...original,progressV2,journal,fish:stock,best:stock[0]};
  await ref.update({fishing:saved});
  const wallet=db.doc("wallets/"+uid);
  const sales=async()=> (await wallet.collection("anjuPayEntries").get()).docs.map(d=>d.data()).filter(e=>e.kind==="quest_fish_sale");
  const status=await send("state");
  assert.equal(status.fishing.lakeBuyback.tier,"初級");
  assert.equal(status.fishing.lakeBuyback.remainder,0);
  assert.deepEqual((await ref.get()).get("fishing"),saved);
  const expectedDay=status.fishing.lakeBuyback.day;
  assert.equal(status.fishing.lakeBuyback.sold,0);
  const pay=(from,to,expectedRemainder,expectedPrice,expectedSold=from)=>({fishIds:stock.slice(from,to).map(f=>f.id),
    currency:"pay",expectedRate:4,expectedRemainder,expectedPrice,expectedDay,expectedSold});
  const sale=(data,token)=>send("sellLakeFish",data,token);
  const id=randomUUID(),partial=pay(0,24,0,0);
  const first=await sale(partial,id);
  assert.equal(first.balance,20);
  assert.equal(first.fishing.lakeBuyback.remainder,96);
  assert.equal(first.fishing.lake.coins,0);
  assert.equal((await sales()).length,0);
  assert.equal((await sale(partial,id)).replayed,true);
  const inTown=(await send("returnTown")).fishing.lakeBuyback;
  assert.equal(inTown.remainder,96);
  assert.equal(inTown.sold,24);
  const townOrder=pay(24,25,96,1);
  await assert.rejects(sale({...townOrder,expectedRemainder:0,expectedPrice:0}),locked);
  await assert.rejects(sale({...townOrder,expectedRate:40}),locked);
  await assert.rejects(sale({...townOrder,expectedPrice:100}),locked);
  const ticket=randomUUID();
  const settled=await Promise.all([sale(townOrder,ticket),sale(townOrder,ticket)]);
  assert.equal(settled.filter(s=>s.replayed).length,1);
  assert.ok(settled.every(v=>v.balance===21&&v.fishing.lakeBuyback.remainder===0));
  const entries=await sales();
  assert.equal(entries.length,1);
  assert.deepEqual([entries[0].delta,entries[0].balanceAfter,entries[0].details.questItem],[1,21,"lake-basket"]);
  // At the beginner rate the next 55 fish earn 5×4 + 30×2 + 20×1 hundredths.
  const g={fishIds:stock.slice(25,80).map(f=>f.id),expectedPrice:55*stock[25].price};
  await assert.rejects(sale({fishIds:townOrder.fishIds,expectedPrice:stock[24].price},ticket),{code:"ALREADY_EXISTS"});
  const race=await Promise.allSettled([sale(g),sale(pay(25,80,0,1))]);
  assert.equal(race.filter(r=>r.status==="fulfilled").length,1);
  const gold=race[0].status==="fulfilled";
  const result=await send("state");
  assert.equal(result.balance,gold?21:22);
  assert.equal(result.fishing.lake.coins,gold?g.expectedPrice:0);
  assert.equal((await sales()).length,gold?1:2);
  assert.equal(result.fishing.lakeBuyback.remainder,0);
  const sold=gold?25:80,unit=gold?4:1;
  assert.equal(result.fishing.lakeBuyback.sold,sold);
  assert.deepEqual(result.fishing.lakeFish,stock.slice(80));
  const final=(await ref.get()).get("fishing");
  for(const key of ["xp","xpRemainder","progressV2","journal","best","tackle"])assert.deepEqual(final[key],saved[key]);
  assert.deepEqual(final.lake.companion,saved.lake.companion);
  // A failed deposit must leave both the fish and the prior remainder intact.
  await sale(pay(80,81,0,0,sold));
  const before=await ref.get();
  assert.deepEqual(before.get("fishing.lake.payDaily"),{day:expectedDay,sold:sold+1});
  assert.equal(before.get("fishing.lake.payRemainder"),unit);
  await wallet.update({balance:require("../anju-pay-ledger").ANJU_PAY_MAX_BALANCE});
  await ref.update({"fishing.lake.payRemainder":100-unit});
  const full=await ref.get();
  await assert.rejects(sale(pay(81,82,100-unit,1,sold+1)),locked);
  assert.ok(full.updateTime.isEqual((await ref.get()).updateTime));
  assert.equal(before.get("fishing.fish").length,4);
  assert.equal((await sales()).length,entries.length+Number(!gold));
});

test("the JST sale count resets alone, spans both markets, and guards identical-price concurrent quotes",local,async t=>{
  const {uid,send,ref}=await guest(t);
  await send("adoptCat",cat);
  await send("buyBoat",{expectedCost:60});
  await send("departLake");
  const {species}=require("../quest-lake-species");
  const {jstDay}=require("../quest-guild-daily");
  const previous=jstDay(Date.now()-86400000),stock=lakeStock(154);
  const saved=(await ref.get()).get("fishing");
  saved.fish=stock;
  saved.best=stock[0];
  saved.journal=Object.fromEntries(species.filter(s=>s.id!==5).slice(0,25).map(s=>
    [s.speciesId,{species:s.id,count:s.id===8?5976:1,maxLengthMm:s.hi*10}]));
  Object.assign(saved.progressV2,{lakeCatches:6000,lakeXp:20000,wholeXp:20000,carryNum:0,carryDen:1});
  Object.assign(saved.lake,{payRemainder:73,payDaily:{day:previous,sold:150}});
  await ref.update({fishing:saved});
  const info=(await send("state")).fishing.lakeBuyback;
  assert.equal(info.day,jstDay(Date.now()));
  assert.deepEqual([info.rate,info.sold,info.remainder],[40,0,73]);
  assert.deepEqual((await ref.get()).get("fishing"),saved);

  const pay=(from,to,expectedRemainder,expectedPrice)=>({currency:"pay",expectedRate:40,expectedRemainder,
    expectedPrice,fishIds:stock.slice(from,to).map(f=>f.id)});
  const sale=(order,id)=>send("sellLakeFish",order,id);
  // Legacy requests still work in the initial band, without losing yesterday's credit.
  const legacy=pay(0,29,73,12);
  const first=await sale(legacy);
  assert.equal(first.balance,32);
  assert.deepEqual(first.fishing.lake.payDaily,{day:info.day,sold:29});
  assert.equal((await send("returnTown")).fishing.lakeBuyback.remainder,33);

  // One cart crosses all three boundaries: 40 + 30×20 + 40×10 + 2×4 = 1048.
  const cart={...pay(29,102,33,10),expectedDay:info.day,expectedSold:29};
  const prior=await ref.get();
  await assert.rejects(sale({...cart,expectedDay:previous}),locked);
  await assert.rejects(sale({...cart,expectedSold:0}),locked);
  // A legacy quote cannot silently pay the same 1 Pay with 13 instead of 53 in carry.
  await assert.rejects(sale(pay(29,32,33,1)),locked);
  assert.ok(prior.updateTime.isEqual((await ref.get()).updateTime));
  const id=randomUUID();
  const paid=await sale(cart,id);
  assert.equal(paid.balance,42);
  assert.deepEqual([paid.fishing.lakeBuyback.sold,paid.fishing.lakeBuyback.remainder],[102,81]);
  assert.equal((await sale(cart,id)).replayed,true);
  const g=stock[102];
  await sale({fishIds:[g.id],expectedPrice:g.price});
  const again=(await send("departLake")).fishing.lakeBuyback;
  assert.deepEqual([again.sold,again.remainder],[102,81]);

  // Each cart nets 1 Pay with unchanged carry and disjoint IDs. Only the count
  // identifies a stale quote when the second transaction reads the first commit.
  const orders=[103,128].map(i=>({...pay(i,i+25,81,1),expectedDay:info.day,expectedSold:102}));
  const attempts=await Promise.allSettled(orders.map(order=>sale(order)));
  assert.equal(attempts.filter(r=>r.status==="fulfilled").length,1);
  const retry=attempts.findIndex(r=>r.status==="rejected");
  assert.equal(attempts[retry].reason.code,locked.code);
  const final=await sale({...orders[retry],expectedSold:127});
  assert.equal(final.balance,44);
  assert.deepEqual([final.fishing.lakeBuyback.sold,final.fishing.lakeBuyback.remainder],[152,81]);
  const after=(await ref.get()).get("fishing");
  assert.deepEqual(after,{...saved,fish:stock.slice(153),lake:{...saved.lake,coins:g.price,
    payRemainder:81,payDaily:{day:info.day,sold:152}}});
  const receipts=await db.doc("wallets/"+uid).collection("anjuPayEntries").get();
  const posted=receipts.docs.map(d=>d.data()).filter(e=>e.kind==="quest_fish_sale");
  assert.deepEqual(posted.map(r=>r.delta).sort((a,b)=>a-b),[1,1,10,12]);
});

test("the local advanced option is new-guest-only and preserves the zero migration baseline",local,async t=>{
  const {grantTrialCredit}=require("../scripts/quest-trial-credit.cjs");
  const {uid,send,ref}=await guest(t,0);
  const audit=ref.collection("fishingMigrations").doc("v2");
  const origin=await audit.get();
  const grants=await Promise.all([grantTrialCredit(uid,true),grantTrialCredit(uid,true)]);
  assert.equal(grants.filter(r=>r.granted).length,1);
  const state=await send("state");
  assert.equal(state.fishing.level,90);
  assert.equal(state.balance,80);
  assert.equal(state.fishing.lifetimeCatches,1);
  assert.deepEqual(state.fishing.tackle.bait,{giant:10,gold:10,rare:10,dragon:10});
  assert.equal(state.fishing.lake.rod,"dragon");
  assert.ok(origin.updateTime.isEqual((await audit.get()).updateTime));
  await send("adoptCat",cat);
  await send("buyBoat",{expectedCost:60});
  await send("departLake");
  for(const specialBait of ["giant","gold","rare","dragon"]){
    const {fishing}=await send("castLake",{...cast,target:null,specialBait});
    assert.equal(fishing.tackle.bait[specialBait],9);
    await send("reelLake",{castId:fishing.lake.cast.id,direction:"miss"});
  }
  // Exercise actual client input and a duplicate receipt. Move only the
  // emulator cast's timestamps so the test need not wait for three runs.
  const dragon={...cast,habitat:"竜の淵",target:5};
  for(const attempt of [1,2]){
    const line=(await send("castLake",dragon)).fishing.lake.cast;
    const trace=require("./helpers/quest-dragon-trace.cjs")(line);
    await ref.update({"fishing.lake.cast.startedAt":line.startedAt-60000,"fishing.lake.cast.endsAt":line.endsAt-60000});
    const requestId=randomUUID(),input={castId:line.id,direction:line.direction==="left"?"right":"left",trace};
    const result=await send("reelLake",input,requestId);
    assert.equal(result.event.type,"lakeLegend");
    assert.equal(result.event.rareBaitGift,attempt===1?10:undefined);
    assert.equal(result.fishing.lake.legendInvited,true);
    assert.equal(result.fishing.lake.legendCount,attempt);
    assert.equal(result.fishing.journal["lake-leviathan"].count,attempt);
    assert.equal(result.fishing.lakeFish.length,0);
    assert.equal(result.fishing.tackle.bait.rare,19);
    const replay=await send("reelLake",input,requestId);
    assert.equal(replay.replayed,true);
    assert.equal(replay.fishing.tackle.bait.rare,19);
    assert.equal(replay.fishing.lake.legendCount,attempt);
    if(attempt===1){
      assert.equal(result.fishing.lake.dragonOffer,line.id);
      await send("returnTown");
      assert.equal((await ref.get()).get("leviathan.encounter.id"),line.id);
      await send("leviathanAction",{encounterId:line.id,command:"release",revision:0});
      await send("departLake");
    }
  }
  const prior=await ref.get();
  assert.equal((await grantTrialCredit(uid,true)).granted,false);
  assert.ok(prior.updateTime.isEqual((await ref.get()).updateTime));
  assert.equal((await send("state")).balance,20);
  const other=await guest(t,0);
  await other.send("adoptCat",cat);
  const snapshot=await other.ref.get();
  assert.equal((await grantTrialCredit(other.uid,true)).granted,false);
  assert.ok(snapshot.updateTime.isEqual((await other.ref.get()).updateTime));
});

test("guild bait is spent once on an accepted cast, never on a target, failed request or replay",local,async t=>{
  const {send,ref}=await guest(t);
  await send("adoptCat",cat);
  await send("buyBoat",{expectedCost:60});
  await send("departLake");
  const stock={giant:2,rare:1,gold:1,dragon:1};
  await ref.update({"fishing.tackle":{rod:0,upgrades:{},bait:stock},
    "fishing.lake.baits":{silver:4},"fishing.lake.payRemainder":87,
    accessories:{"whale-ring":1},equippedAccessories:["whale-ring"]});
  const before=await ref.get(),order={...cast,specialBait:"giant",target:null};
  for(const extra of [{target:10},{bait:3},{lootVersion:1},{specialBait:"silver"},{legendInvited:true}]){
    await assert.rejects(send("castLake",{...order,...extra}),invalid);
  }
  for(const specialBait of ["gold","rare","dragon"])await assert.rejects(send("castLake",{...order,specialBait}),locked);
  assert.ok(before.updateTime.isEqual((await ref.get()).updateTime));
  const id=randomUUID(),sends=await Promise.all([send("castLake",order,id),send("castLake",order,id)]);
  assert.equal(sends.filter(r=>r.replayed).length,1);
  for(const {fishing} of sends){
    assert.deepEqual(fishing.tackle.bait,{...stock,giant:1});
    assert.equal(fishing.lake.cast.specialBait,"giant");
    assert.equal(fishing.lake.cast.baitCount,1);
    assert.equal(fishing.lake.cast.baitId,"guild-giant");
  }
  await assert.rejects(send("castLake",order),locked);
  await assert.rejects(send("castLake",{...order,specialBait:"gold"},id));
  await send("reelLake",{castId:id,direction:"miss"});
  assert.equal((await send("castLake",order,id)).fishing.lake.cast,undefined);
  await send("castLake",order);
  await send("returnTown");
  const saved=await ref.get();
  const expected=before.get("fishing");
  expected.lake.away=false;
  expected.tackle.bait.giant=0;
  assert.deepEqual(saved.get("fishing"),expected);
  for(const key of ["inventory","gear","accessories","equippedAccessories","equipped"])
    assert.deepEqual(saved.get(key),before.get(key));
  assert.equal((await send("state")).balance,20);
  await send("departLake");
  await assert.rejects(send("castLake",order),locked);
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
    assert.equal(line.rewardVersion,2);
    await delay(1120);
    const id=randomUUID();
    const input={castId:line.id,direction:line.direction==="left"?"right":"left",trace:[]};
    const outcome=await send("reelLake",input,id);
    assert.equal(outcome.event.type,"lakeCatch");
    assert.equal(outcome.event.exp,1);
    assert.equal(outcome.event.fish.rewardVersion,2);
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
  const upgrade={rod:"bamboo",level:0,expectedCost:100};
  await assert.rejects(send("upgradeRod",{...upgrade,expectedCost:6}),locked);
  await assert.rejects(send("upgradeRod",upgrade),locked);
  let proceeds=first.price,sold=1;
  while(proceeds<106){
    const fish=await pull();
    await send("sellLakeFish",{fishIds:[fish.id],expectedPrice:fish.price});
    proceeds+=fish.price;sold++;
  }
  const upgradeId=randomUUID();
  const rod=await send("upgradeRod",upgrade,upgradeId);
  assert.equal(rod.fishing.lake.upgrades.bamboo,1);
  assert.equal(rod.fishing.lake.coins,proceeds-100);
  assert.equal((await send("upgradeRod",upgrade,upgradeId)).replayed,true);
  await assert.rejects(send("upgradeRod",upgrade),locked);
  await send("buyLakeBait",{bait:1,quantity:1,expectedCost:6});
  const second=await pull();
  const meal=await send("feedCat",{fishId:second.id,shared:true});
  assert.equal(meal.fishing.lake.companion.exp,10);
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
  assert.equal(town.fishing.lake.coins,proceeds-106);
  assert.equal(town.fishing.lake.upgrades.bamboo,1);
  assert.equal(town.fishing.lake.companion.exp,10);
  assert.equal(town.fishing.journal[first.speciesId].count,sold+2);
  assert.equal(town.fishing.lifetimeCatches,sold+2);
  assert.equal(town.fishing.xp,sold+2);
  assert.equal(town.fishing.lakeGuide.length,54);
  assert.equal((await db.doc("questFishRecords/"+uid).get()).get("score"),town.fishing.best.lengthMm);
  assert.equal((await ref.get()).get("fishing.xp"),0);
  await assert.rejects(send("castLake",cast),locked);
});
