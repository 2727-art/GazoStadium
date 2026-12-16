"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const {afterWinding}=require("./quest-landing-fixture");

// Run against the loopback demo only, with its existing AnjuPay ledger initialized.
const project = "demo-gazostadium";
const authBase = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:";
const firestoreBase = "http://127.0.0.1:8080/v1/projects/" + project + "/databases/(default)/documents/";
const functionsBase = "http://127.0.0.1:5001/" + project + "/us-central1/";
const adminHeaders = {Authorization: "Bearer owner"};
const rootDb = "http://127.0.0.1:9000/online/economy/";

function emulatorToken() {
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return [encode({alg: "none", typ: "JWT"}), encode({
    aud: ["projects/" + project], iss: "https://firebaseappcheck.googleapis.com/" + project,
    sub: "1:000000000000:web:0000000000000000000000", iat: now, exp: now + 3600,
  }), "emulator"].join(".");
}

const emulatorOnly={skip:process.env.RUN_QUEST_SHOP_EMULATOR!=="1",timeout:180000};
async function createGuest(t,opening) {
  const signup = await fetch(authBase + "signUp?key=demo-api-key", {
    method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({returnSecureToken: true}),
  });
  assert.ok(signup.ok);
  const {localId: uid, idToken} = await signup.json();
  const wallet = firestoreBase + "wallets/" + uid;
  const inventory = firestoreBase + "questInventories/" + uid;
  const legacy = rootDb + uid + ".json?ns=" + project + "-default-rtdb";
  const authHeaders = {Authorization: "Bearer " + idToken, "Content-Type": "application/json", "X-Firebase-AppCheck": emulatorToken()};
  async function act(data, auth = true, callable = "questShopAction") {
    if(callable==="questShopAction")data={bestiary:3,gearVersion:2,riverVersion:2,...data};
    const response = await fetch(functionsBase + callable, {
      method: "POST", headers: auth ? authHeaders : {...authHeaders, Authorization: ""}, body: JSON.stringify({data}),
    });
    const body = await response.json();
    if (!response.ok) throw Object.assign(new Error(body.error?.message), {code: body.error?.status});
    return body.result;
  }
  async function children(base, collection) {
    const url=new URL(base+"/"+collection);
    url.searchParams.set("pageSize","100");
    const docs=[];
    while (true) {
      const response=await fetch(url,{headers:adminHeaders});
      assert.ok(response.ok);
      const page=await response.json();
      docs.push(...(page.documents || []));
      if (!page.nextPageToken) return docs;
      url.searchParams.set("pageToken",page.nextPageToken);
    }
  }
  t.after(async () => {
    const subdocs = [...await children(wallet, "anjuPayEntries"), ...await children(inventory, "operations")];
    await Promise.all(subdocs.map(doc => fetch("http://127.0.0.1:8080/v1/" + doc.name, {method: "DELETE", headers: adminHeaders})));
    await Promise.all([wallet, inventory, inventory+"/storage/guild", legacy,firestoreBase+"questFishRecords/"+uid,firestoreBase+"questDungeonRecords/"+uid]
      .map(url => fetch(url, {method: "DELETE", headers: adminHeaders})));
    await fetch(authBase + "delete?key=demo-api-key", {
      method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({idToken}),
    });
  });
  assert.ok((await fetch(legacy, {method: "PUT", headers: adminHeaders, body: JSON.stringify({points: opening})})).ok);
  return {act,uid,idToken,inventory,wallet,legacy};
}

test("shop herbs and antidotes spend once, restore after reload and respect battle state",emulatorOnly,async t=>{
  const {act,inventory,uid}=await createGuest(t,20);
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  const order=(action,fields={})=>({action,expectedUid:uid,requestId:randomUUID(),...fields});
  const rejected={code:"FAILED_PRECONDITION"};
  let view=await act({action:"state"});
  for(const [item,price] of [["highHerb",15],["antidote",5]]) {
    assert.equal(view.prices[item],price);
    const buy=order("buy",{item});
    const before=view.balance;
    const replies=await Promise.all([act(buy),act(buy)]);
    assert.ok(replies.every(r=>r.inventory[item]===1 && r.balance===before-price));
    view=replies[0];
    await assert.rejects(act(order("use",{item})),rejected);
  }
  view=await act(order("startRun"));
  const inRun=()=>({runId:view.run.id,revision:view.run.revision});
  const use=item=>order("use",{item,...inRun()});
  const battle={...createEncounter(23,n=>n-1),attack:2,playerPoison:2,venom:true};
  assert.equal(battle.kind,"viper");
  await seedRunSnapshot(inventory,{...view.run.snapshot,hp:7,battle});
  await assert.rejects(act({action:"state",bestiary:2}),rejected);
  for(const item of ["antidote","highHerb"]) {
    await assert.rejects(act(order("runTurn",{...inRun(),command:{type:"battle",action:item}})),{code:"INVALID_ARGUMENT"});
    const command=use(item),revision=view.run.revision;
    const replies=await Promise.all([act(command),act(command)]);
    view=await act({action:"state"});
    assert.ok(replies.every(r=>r.run.revision===revision+1 && r.inventory[item]===0));
    assert.equal(view.inventory[item],0);
    assert.equal(view.run.snapshot.battle.playerPoison,0);
    if(item==="antidote")assert.equal(view.run.snapshot.hp,6);
    else assert.ok(view.run.snapshot.hp>=18);
  }
});

test("the two monthly shrine leaders grant one JST daily prayer per authenticated traveler",emulatorOnly,async t=>{
  const {uid,act}=await createGuest(t,0);
  const {jstMonthKey,previousMonthKey,jstMonthStart,LIMITS}=require("../tribute-rules");
  const now=Date.now(),month=previousMonthKey(jstMonthKey(now));
  const hallUrl=firestoreBase+"tributeHallOfFame/"+month;
  const history=await fetch(hallUrl,{headers:adminHeaders});
  const read=()=>act({action:"shrines",expectedUid:uid});
  if(now<jstMonthStart(jstMonthKey(now))+LIMITS.monthCloseGraceMs) {
    const {shrines}=await read();
    assert.equal(shrines.ready,false);assert.deepEqual(shrines.statues,[]);
    return;
  }
  if(history.status===404) {
    // A live preview may already have finalized its own leaders. Only initialize an empty demo.
    const row=(managerUid,personaName)=>({arrayValue:{values:[{mapValue:{fields:{
      managerUid:{stringValue:managerUid},personaName:{stringValue:personaName},rank:{integerValue:"1"},
    }}}]}});
    const fields={monthKey:{stringValue:month},closedAt:{integerValue:String(now)},
      score:row("demo-shrine-score","番付の管理人"),gross:row("demo-shrine-gross","総額の管理人")};
    const added=await fetch(hallUrl+"?currentDocument.exists=false",{method:"PATCH",headers:adminHeaders,body:JSON.stringify({fields})});
    assert.ok(added.ok);
    t.after(()=>fetch(hallUrl,{method:"DELETE",headers:adminHeaders}));
  } else assert.ok(history.ok);
  const {shrines,shrinePrayer}=await read();
  assert.equal(shrines.ready,true);assert.equal(shrines.month,month);assert.equal(shrinePrayer,null);
  assert.ok(shrines.statues.length<=2);
  const worship=statue=>({action:"worship",expectedUid:uid,day:shrines.day,month,kind:statue.kind,expectedName:statue.name,requestId:randomUUID()});
  const rejected={code:"FAILED_PRECONDITION"};
  await assert.rejects(act({action:"shrines",expectedUid:uid+"-other"}),rejected);
  await assert.rejects(act(worship({kind:"challenge",name:"見覚えのない銘板"})),rejected);
  if(!shrines.statues.length)return;
  for(const statue of shrines.statues)assert.deepEqual(Object.keys(statue).sort(),["kind","name"]);
  const choices=[worship(shrines.statues[0]),worship(shrines.statues.at(-1))];
  await assert.rejects(act({...choices[0],expectedUid:uid+"-other"}),rejected);
  await assert.rejects(act({...choices[0],day:"2000-01-01"}),rejected);
  const reports=await Promise.allSettled(choices.map(order=>act(order)));
  const win=reports.findIndex(r=>r.status==="fulfilled");
  assert.ok(win>=0 && reports[1-win].reason?.code===rejected.code);
  const prayer={kind:choices[win].kind,day:shrines.day,expiresAt:Date.parse(shrines.day+"T00:00:00+09:00")+86400000};
  assert.deepEqual(reports[win].value.shrinePrayer,prayer);
  assert.ok((await act(choices[win])).replayed);
  assert.deepEqual((await read()).shrinePrayer,prayer);
  const entered=await act({action:"startRun",requestId:randomUUID()});
  assert.ok(entered.run);assert.deepEqual(entered.shrinePrayer,prayer);
  await assert.rejects(read(),rejected);
  await assert.rejects(act({...choices[win],requestId:randomUUID()}),rejected);
});

test("the smith's batch credits exactly the reviewed items and discards an unreserved spare without pay",emulatorOnly,async t=>{
  const {act,inventory}=await createGuest(t,0);
  const initial=await act({action:"state"});
  const item=(id,gearId,foundFloor=1)=>({id,gearId,foundFloor,level:0});
  const shallow=item("ordinary","bronze-edge"),deep=item("deep","star-ring",90);
  const capped=item("capped","dawn-brand"), kept=item("kept","silver-wing"), fish=item("fish","pearl-shield");
  const relic={id:"doll-liberator-sword",gearId:"doll-liberator-sword",level:0};
  const gear=[...initial.gear,shallow,deep,capped,kept,fish,relic];
  const {adventureProgress}=await import("../quest-engine/game-core.mjs");
  let xp=0;
  while(adventureProgress(xp).level<90)xp=adventureProgress(xp).nextLevelXp;
  const adventure={...initial.adventure,xp,checkpointFloor:90,ordinaryGearSales:{resetsAt:initial.gearSale.resetsAt,paid:14}};
  const db=await fetch(inventory+"?updateMask.fieldPaths=gear&updateMask.fieldPaths=adventure",{
    method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},body:JSON.stringify({fields:{gear:firestoreValue(gear),adventure:firestoreValue(adventure)}})});
  assert.ok(db.ok,await db.text());
  const order=(action,fields)=>({action,...fields,requestId:randomUUID()});
  const rejected={code:"FAILED_PRECONDITION"};
  const read=()=>act({action:"state"});
  const before=await read();
  const stale=order("sellGearBatch",{itemIds:[shallow.id,deep.id],expectedSequence:before.sequence,expectedPrice:17});
  const held=await act(order("reserveGear",{itemId:kept.id,expectedSequence:before.sequence,reserved:true}));
  await assert.rejects(act(stale),rejected);
  const batch=(items,price)=>order("sellGearBatch",{itemIds:items.map(i=>i.id),expectedSequence:held.sequence,expectedPrice:price});
  for(const blocked of [capped,kept,fish,relic,initial.gear[0]]) {
    await assert.rejects(act(batch([shallow,blocked],2)),rejected);
  }
  await assert.rejects(act(batch([deep,shallow],1)),rejected);
  await assert.rejects(act(batch([deep,deep],32)),{code:"INVALID_ARGUMENT"});
  const retry=batch([deep,shallow],17);
  const sold=await Promise.all([act(retry),act(retry)]);
  assert.deepEqual(sold.map(v=>v.replayed).sort(),[false,true]);
  for(const result of sold) {
    assert.equal(result.balance,17);
    assert.equal(result.gearSale.remaining,0);
    assert.equal(result.gear.length,gear.length-2);
    assert.equal(result.gear.find(i=>i.id===kept.id).reserved,true);
  }
  const discard=id=>order("discardGear",{itemId:id,expectedSequence:sold[0].sequence});
  for(const id of [kept.id,relic.id,initial.equipped.weapon])await assert.rejects(act(discard(id)),rejected);
  await assert.rejects(act(order("sellGear",{itemId:kept.id,expectedPrice:1})),rejected);
  const remove=discard(capped.id);
  const removed=await act(remove);
  assert.equal(removed.balance,17);
  assert.equal(removed.gear.some(i=>i.id===capped.id),false);
  assert.equal((await act(remove)).replayed,true);
  const {entries}=await act({action:"get_anju_pay_wallet"},true,"economyAction");
  assert.equal(entries.filter(e=>e.kind==="quest_gear_sale").length,1);
});

test("only the authenticated achievement owner may pull each permanent relic, including after storage and death",emulatorOnly,async t=>{
  const {act,uid,idToken,inventory}=await createGuest(t,100);
  const action=(name,data={})=>({action:name,expectedUid:uid,requestId:randomUUID(),...data});
  const inspect=()=>act({action:"relics",expectedUid:uid});
  const profile=firestoreBase+"achievementProfiles/"+uid;
  t.after(()=>fetch(profile,{method:"DELETE",headers:adminHeaders}));
  assert.deepEqual((await inspect()).relics,{unlocked:false,claimed:{sword:false,shield:false}});
  await assert.rejects(act(action("pullRelic",{item:"sword",unlocked:true})),{code:"FAILED_PRECONDITION"});
  const grant=await fetch(profile,{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
    body:JSON.stringify({fields:{unlocked:firestoreValue({special_dollmaster:Date.now()})}})});
  assert.ok(grant.ok);
  assert.equal((await inspect()).relics.unlocked,true);
  for(const expectedUid of [undefined,"another-player"])
    await assert.rejects(act(action("pullRelic",{item:"sword",expectedUid})),{code:"FAILED_PRECONDITION"});
  const orders=[action("pullRelic",{item:"sword"}),action("pullRelic",{item:"sword"})];
  const attempts=await Promise.allSettled(orders.map(order=>act(order)));
  assert.equal(attempts.filter(v=>v.status==="fulfilled").length,1);
  const won=attempts.findIndex(v=>v.status==="fulfilled");
  const pulled=attempts[won].value,sword=pulled.event.itemId;
  assert.equal(pulled.balance,100);assert.deepEqual(pulled.relicClaims,{sword:true});
  assert.equal((await act(orders[won])).replayed,true);
  await act(action("depositGear",{itemId:sword}));
  assert.deepEqual((await inspect()).relics.claimed,{sword:true,shield:false});
  await assert.rejects(act(action("pullRelic",{item:"sword"})),{code:"FAILED_PRECONDITION"});
  const shield=(await act(action("pullRelic",{item:"shield"}))).event.itemId;
  await act(action("withdrawGear",{itemId:sword}));
  const ordinary=await act({action:"state"});
  assert.equal(ordinary.relics,undefined);
  assert.deepEqual(ordinary.relicClaims,{sword:true,shield:true});
  assert.equal(ordinary.gear.length,4);
  for(const itemId of [sword,shield]) {
    await assert.rejects(act(action("sellGear",{itemId,expectedPrice:1})),{code:"FAILED_PRECONDITION"});
    await assert.rejects(act(action("upgradeGear",{itemId,expectedCost:0,level:1})),{code:"FAILED_PRECONDITION"});
    assert.equal(ordinary.gearSale.quotes[itemId],undefined);
  }
  await act(action("equipGear",{itemId:sword}));
  await act(action("equipGear",{itemId:shield}));
  const sid=randomUUID().replaceAll("-","");
  const lobby=data=>act({...data,sid},true,"questLobbyAction");
  const join={action:"join",name:"石座の旅人",x:11,y:10,facing:"up",weapon:sword,shield,weaponLevel:0,shieldLevel:0};
  await assert.rejects(lobby({...join,weaponLevel:1}),{code:"INVALID_ARGUMENT"});
  await lobby(join);
  try {
    const url=new URL("http://127.0.0.1:9000/questTown/sessions/"+sid+"/presence.json");
    url.searchParams.set("ns",project+"-default-rtdb");url.searchParams.set("auth",idToken);
    const pose=await (await fetch(url)).json();
    assert.equal(pose.weapon,sword);assert.equal(pose.shield,shield);
    assert.equal(pose.relicClaims,undefined);assert.equal(pose.relics,undefined);
    const walk=extra=>fetch(url,{method:"PATCH",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({x:12,at:{".sv":"timestamp"},...extra})});
    assert.ok((await walk({})).ok);
    for (const unexpected of [{weaponLevel:1},{shieldLevel:1}]) {
      const response=await walk(unexpected);
      assert.ok([401,403].includes(response.status));
    }
  } finally { await lobby({action:"leave"}); }
  await act(action("equipGear",{itemId:ordinary.equipped.weapon}));
  const expedition=await act(action("startRun"));
  await assert.rejects(inspect(),{code:"FAILED_PRECONDITION"});
  await assert.rejects(act(action("pullRelic",{item:"sword"})),{code:"FAILED_PRECONDITION"});
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  await seedRunSnapshot(inventory,{...expedition.run.snapshot,hp:1,battle:createEncounter(100,()=>0)});
  const wiped=await act(action("runTurn",{runId:expedition.run.id,revision:0,command:{type:"battle",action:"attack"}}));
  assert.equal(wiped.lastOutcome.kind,"lost");assert.equal(wiped.lastOutcome.count,2);
  assert.deepEqual(wiped.gear.map(g=>g.id).sort(),[sword,shield].sort());
  assert.deepEqual(wiped.equipped,{weapon:null,shield});assert.equal(wiped.recovery,null);
  const worn=await act(action("equipGear",{itemId:sword}));
  assert.equal(worn.adventure.hp,1);assert.equal(worn.balance,100);
  assert.ok((await act(action("startRun"))).run);
});

test("guild warehouse transfers and paid expansion commit once under concurrent requests",emulatorOnly,async t=>{
  const {act,inventory}=await createGuest(t,1499);
  const order=(action,data={})=>({action,requestId:randomUUID(),...data});
  const rejected={code:"FAILED_PRECONDITION"};
  const open=()=>act({action:"guildStorage"});
  const first=await open();
  assert.deepEqual(first.guildStorage,{capacity:10,maxCapacity:100,nextCost:500,gear:[]});
  const {weapon,shield}=first.equipped;
  const deposit=order("depositGear",{itemId:weapon});
  const copies=await Promise.all([act(deposit),act(deposit)]);
  assert.deepEqual(copies.map(v=>v.replayed).sort(),[false,true]);
  await act(order("depositGear",{itemId:shield}));
  const duplicate=await act(deposit);
  assert.deepEqual(duplicate.guildStorage.gear.map(g=>g.id),[weapon,shield]);
  assert.deepEqual(duplicate.gear,[]);
  assert.deepEqual(duplicate.equipped,{weapon:null,shield:null});
  assert.equal(duplicate.balance,1499);

  const expand=order("expandStorage",{expectedCost:500});
  const expansions=await Promise.allSettled([act(expand),act(order("expandStorage",{expectedCost:500}))]);
  assert.equal(expansions.filter(x=>x.status==="fulfilled").length,1);
  assert.ok(expansions.some(x=>x.reason?.code===rejected.code));
  const latest=await open();
  assert.equal(latest.balance,999);
  assert.equal(latest.guildStorage.capacity,11);
  assert.equal(latest.guildStorage.nextCost,1000);
  await assert.rejects(act(order("expandStorage",{expectedCost:1000})),rejected);
  const history=await act({action:"get_anju_pay_wallet"},true,"economyAction");
  const charges=history.entries.filter(row=>row.kind==="quest_storage_expansion");
  assert.equal(charges.length,1);
  assert.equal(charges[0].delta,-500);
  assert.equal(charges[0].balanceAfter,999);

  const back=order("withdrawGear",{itemId:weapon});
  await act(back);
  const replay=await act(back);
  assert.ok(replay.replayed);
  assert.equal(replay.gear.filter(item=>item.id===weapon).length,1);
  assert.deepEqual(replay.guildStorage.gear.map(g=>g.id),[shield]);
  await assert.rejects(act(order("withdrawGear",{itemId:weapon})),rejected);
  const ordinary=await act({action:"state"});
  assert.equal(ordinary.guildStorage,undefined);
  assert.deepEqual(ordinary.gearSale.storedSlots,["shield"]);
  await act(order("depositGear",{itemId:weapon}));
  for(const slot of ["weapon","shield"]) {
    const bought=await act(order("buyGear",{slot,gear:"iron"}));
    const item=bought.gear.find(g=>g.gearId===(slot==="weapon"?"iron-sword":"iron-shield"));
    await act(order("equipGear",{itemId:item.id}));
  }
  const expedition=await act(order("startRun"));
  assert.ok(expedition.run);
  await assert.rejects(open(),rejected);
  await assert.rejects(act(order("withdrawGear",{itemId:shield})),rejected);
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  await seedRunSnapshot(inventory,{...expedition.run.snapshot,hp:1,battle:createEncounter(100,()=>0)});
  const wiped=await act(order("runTurn",{runId:expedition.run.id,revision:0,command:{type:"battle",action:"guard"}}));
  assert.equal(wiped.lastOutcome.kind,"lost");assert.equal(wiped.lastOutcome.count,2);
  assert.deepEqual(wiped.gear,[]);
  const preserved=await open();
  assert.equal(preserved.guildStorage.capacity,11);
  assert.deepEqual(preserved.guildStorage.gear.map(item=>item.id).sort(),[weapon,shield].sort());
  for(const itemId of [weapon,shield]) {
    await act(order("withdrawGear",{itemId}));
    await act(order("equipGear",{itemId}));
  }
  assert.ok((await act(order("startRun"))).run);
});

test("a legacy full-size guild warehouse keeps all 28 paid slots and charges once for the next one",emulatorOnly,async t=>{
  const {act,inventory}=await createGuest(t,30000);
  await act({action:"state"});
  const legacy={capacity:30,gear:[],accessories:{"ebb-bracelet":2}};
  const seeded=await fetch(inventory+"?updateMask.fieldPaths=guildStorage",{
    method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
    body:JSON.stringify({fields:{guildStorage:firestoreValue(legacy)}})});
  assert.ok(seeded.ok,await seeded.text());
  const before=await act({action:"guildStorage"});
  assert.deepEqual(before.guildStorage,{...legacy,capacity:38,maxCapacity:100,used:2,nextCost:14500});
  assert.equal(before.balance,30000);
  const migrated=await fetch(inventory,{headers:adminHeaders});
  assert.equal((await migrated.json()).fields.guildStorage,undefined);

  // A pending confirmation from the old 30th slot must show today's capacity.
  const {fingerprint}=require("../quest-expedition");
  const requestId=randomUUID(),order={action:"expandStorage",expectedCost:14000};
  const event={type:"storageExpansion",capacity:30,cost:14000};
  const receipt={fingerprint:fingerprint(order),sequence:before.sequence,event,at:Date.now()};
  const written=await fetch(inventory+"/operations/"+requestId,{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
    body:JSON.stringify({fields:firestoreValue(receipt).mapValue.fields})});
  assert.ok(written.ok,await written.text());
  const previous=await act({...order,requestId});
  assert.equal(previous.replayed,true);
  assert.deepEqual(previous.event,{...event,capacity:38});
  assert.equal(previous.balance,30000);

  const expand={action:"expandStorage",expectedCost:14500,requestId:randomUUID()};
  const paid=await act(expand);
  const retry=await act(expand);
  assert.equal(paid.replayed,false);
  assert.equal(retry.replayed,true);
  for(const view of [paid,retry,await act({action:"guildStorage"})]) {
    assert.deepEqual(view.guildStorage,{...before.guildStorage,capacity:39,nextCost:15000});
    assert.equal(view.balance,15500);
  }
});

async function catchOne(act) {
  const {fishing:{cast}}=await act({action:"castLine",spot:0,requestId:randomUUID()});
  const pull={action:"reelLine",requestId:randomUUID(),castId:cast.id,direction:cast.direction==="left"?"right":"left"};
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,cast.biteAt+80-Date.now())));
  const hooked=await act(pull);
  assert.equal(hooked.event.type,"hook");
  const caught=await act(await afterWinding(hooked.fishing.cast));
  assert.equal(caught.event?.type,"catch");
  return caught;
}

function firestoreValue(value) {
  if (value===null) return {nullValue:null};
  if (typeof value==="string") return {stringValue:value};
  if (typeof value==="boolean") return {booleanValue:value};
  if (typeof value==="number") return Number.isInteger(value)?{integerValue:String(value)}:{doubleValue:value};
  if (Array.isArray(value)) return {arrayValue:{values:value.map(firestoreValue)}};
  return {mapValue:{fields:Object.fromEntries(Object.entries(value).map(([k,v])=>[k,firestoreValue(v)]))}};
}

// Set up a precise position on the isolated guest; inventory, progress and rewards
// still change only through the callable game transactions exercised below.
async function seedRunSnapshot(inventory,snapshot) {
  const url=new URL(inventory);
  url.searchParams.set("updateMask.fieldPaths","run.snapshot");
  const res=await fetch(url,{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
    body:JSON.stringify({fields:{run:firestoreValue({snapshot})}})});
  assert.ok(res.ok,await res.text());
}

function restoreGame(core,view) {
  const game=core.createGame({xp:view.adventure.xp,grade:view.adventure.grade});
  core.setGearLoadout(game,Object.fromEntries(Object.entries(view.equipped).map(([slot,id])=>[slot,view.gear.find(g=>g.id===id)])));
  return core.restoreExpedition(game,view.run.snapshot);
}

// Move the test guest deeper into the current run, keeping the chosen departure floor.
function reachedFloor(core,view,seed,floor) {
  const player={...core.generateDungeon(seed,floor).up,facing:"down"};
  const game=core.createGame({grade:view.adventure.grade});
  return core.restoreExpedition(game,{...view.run.snapshot,seed,floor,player});
}

test("deep chest, compact equip, safe return and outfit save are authoritative and replay safe",emulatorOnly,async t=>{
  const {act,uid,inventory}=await createGuest(t,100);
  const core=await import("../quest-engine/game-core.mjs");
  const {GEAR_CATALOG}=await import("../quest-engine/gear-catalog.mjs");
  const {mergeActionView}=await import("../../quest/action-reply.mjs");
  const order=(action,data={})=>({action,requestId:randomUUID(),expectedUid:uid,...data});
  const read=()=>act({action:"state",expectedUid:uid});
  const rejected={code:"FAILED_PRECONDITION"};
  await act(order("buy",{item:"scroll"}));
  let view=await act(order("startRun"));
  const turn=(action,data)=>order(action,{runId:view.run.id,revision:view.run.revision,
    replyVersion:1,baseSequence:view.sequence,...data});
  let seed=1;
  while(seed<50000 && core.gearDrop(seed,300,"chest")?.gearId!=="head-holy")seed++;
  assert.ok(seed<50000);
  const seeded=reachedFloor(core,view,seed,300);
  const {x,y}=seeded.dungeon.chest;
  const [dx,dy]=[[1,0],[-1,0],[0,1],[0,-1]].find(([dx,dy])=>core.tileAt(seeded,x+dx,y+dy)==="floor");
  Object.assign(seeded.player,{x:x+dx,y:y+dy});
  seeded.discoveredChests.add(300);
  await seedRunSnapshot(inventory,core.serializeExpedition(seeded));
  view=await read();
  const chest=turn("runTurn",{command:{type:"chest",x,y}});
  await assert.rejects(act({...chest,gearVersion:1}),rejected);
  assert.equal((await read()).sequence,view.sequence);
  const open=await act(chest);
  assert.equal(open.replyVersion,1);
  view=mergeActionView(view,open);
  const {itemId,gearId}=view.event.loot;
  assert.equal(GEAR_CATALOG[gearId].slot,"head");
  assert.equal(view.gear.find(item=>item.id===itemId).foundFloor,300);
  assert.deepEqual(view.wardrobe.unlocked,[]);
  assert.equal((await act(chest)).replayed,true);
  const set=skins=>order("setWardrobe",{skins,hideHead:false,effects:false});
  await assert.rejects(act(set({head:gearId})),rejected);
  view=mergeActionView(view,await act(turn("equipGear",{itemId})));
  assert.equal(view.equipped.head,itemId);
  assert.equal((await read()).equipped.head,itemId);
  const back=turn("use",{item:"scroll"});
  const safe=await act(back);
  assert.equal(safe.replyVersion,1);
  assert.deepEqual(safe.event.registered,[gearId]);
  assert.deepEqual(safe.wardrobe.unlocked,[gearId]);
  assert.equal((await act(back)).replayed,true);
  await assert.rejects(act(set({head:"head-frost"})),rejected);
  await assert.rejects(act({...set({}),expectedUid:uid+"-other"}),rejected);
  await act(order("unequipGear",{itemId}));
  await act(set({head:gearId}));
  const save=order("saveOutfit",{index:1});
  await act(save);
  assert.ok((await act(save)).replayed);
  const clear=await act(set({}));
  const latest=await read();
  assert.equal(latest.sequence,clear.sequence);
  assert.deepEqual(latest.wardrobe,{unlocked:[gearId],skins:{},hideHead:false,effects:false,
    styles:[null,{skins:{head:gearId},hideHead:false},null]});
  assert.equal(latest.equipped.head,undefined);
  assert.equal(latest.gear.filter(item=>item.id===itemId).length,1);
});

test("golden cave swarm rewards and its exhausted floor survive authenticated retries and state reloads",emulatorOnly,async t=>{
  const {act,uid,inventory}=await createGuest(t,0);
  const core=await import("../quest-engine/game-core.mjs");
  const order=(action,fields={})=>({action,expectedUid:uid,requestId:randomUUID(),...fields});
  const read=()=>act({action:"state",expectedUid:uid});
  let view=await act(order("startRun"));
  const seeded=core.createGame();
  core.beginExpedition(seeded,11); // An ordinary B1 layout with the three-member golden swarm.
  assert.deepEqual(view.run.snapshot.goldenVictories,{});
  await seedRunSnapshot(inventory,core.serializeExpedition(seeded));
  view=await read();
  const turn=command=>order("runTurn",{runId:view.run.id,revision:view.run.revision,command});
  function walk(steps) {
    const game=restoreGame(core,view),directions=[];
    const deltas={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
    while(directions.length<steps && !game.battle) {
      const direction=Object.keys(deltas).find(dir=>{
        const [dx,dy]=deltas[dir];
        return core.tileAt(game,game.player.x+dx,game.player.y+dy)==="floor";
      });
      core.step(game,direction,true);directions.push(direction);
    }
    return turn({type:"walk",directions,guidedSteps:(1<<directions.length)-1});
  }
  for(const [index,reward] of [24,84,84].entries()) {
    view=await act(walk(24));
    assert.equal(view.event.type,"encounter");
    assert.equal(view.run.snapshot.battle.golden,true);
    const resumed=await read();
    assert.deepEqual(resumed.run.snapshot,view.run.snapshot);
    const before=view.adventure.xp;
    while(view.run.snapshot.battle) {
      const attack=turn({type:"battle",action:"attack"});
      view=await act(attack);
      if(view.event.outcome==="victory") {
        const retry=await act(attack);
        assert.equal(retry.replayed,true);
        assert.deepEqual(retry.event,view.event);
        assert.equal(retry.run.revision,view.run.revision);
      }
    }
    view=await read();
    assert.equal(view.adventure.xp,before+reward);
    assert.deepEqual(view.run.snapshot.goldenVictories,{"1":index+1});
  }
  for(let i=0;i<2;i++) {
    view=await act(walk(24));
    assert.equal(view.event.type,"move");
    assert.equal(view.run.snapshot.battle,null);
  }
  assert.equal((await read()).adventure.xp,192);
});

test("a river encounter resumes across tablets; its turns, pearl and guild right settle exactly once",emulatorOnly,async t=>{
  const {uid,inventory,act}=await createGuest(t,0);
  const order=(action,extra={})=>({action,expectedUid:uid,requestId:randomUUID(),...extra});
  const saved=()=>act({action:"state"});
  let view=await saved();
  const patch=async values=>{
    const url=new URL(inventory);
    for(const key of Object.keys(values))url.searchParams.append("updateMask.fieldPaths",key);
    const res=await fetch(url,{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
      body:JSON.stringify({fields:Object.fromEntries(Object.entries(values).map(([k,v])=>[k,firestoreValue(v)]))})});
    assert.ok(res.ok,await res.text());
  };
  async function offer(wins) {
    await patch({leviathan:{wins,encounter:{id:randomUUID(),revision:0,phase:"offer",startedAt:Date.now()}}});
    view=await saved();
  }
  const turn=command=>order("leviathanAction",{encounterId:view.leviathan.encounter.id,revision:view.leviathan.encounter.revision,command});
  const blocked={code:"FAILED_PRECONDITION"};
  await offer(0);
  await assert.rejects(act({...turn("challenge"),expectedUid:uid+"-other"}),blocked);
  const start=turn("challenge");
  const begins=await Promise.all([act(start),act(start)]);
  view=begins[0];assert.deepEqual(view.leviathan,begins[1].leviathan);
  assert.equal(view.leviathan.encounter.phase,"battle");assert.equal(view.leviathan.encounter.revision,1);
  assert.equal(view.fishing.speciesGuide,undefined);assert.equal(view.fishing.cookingTiers,undefined);
  assert.deepEqual((await saved()).leviathan,view.leviathan);
  await assert.rejects(act(order("startRun")),blocked);
  await assert.rejects(act(order("depositGear",{itemId:view.equipped.weapon})),blocked);

  // Set up a surviving enemy within one hit. All rewards use real callable transactions.
  view.leviathan.encounter.battle.hp=1;
  await patch({leviathan:{wins:0,encounter:view.leviathan.encounter}});
  const finish=turn("attack"),obsolete=turn("guard");
  const [win,retry]=await Promise.all([act(finish),act(finish)]);
  assert.equal(win.event.outcome,"victory");assert.ok(win.event.firstWin);
  assert.deepEqual(retry.event,win.event);assert.equal(retry.accessories["leviathan-pearl"],1);
  assert.equal(win.leviathan.wins,1);
  await assert.rejects(act(obsolete),blocked);
  assert.equal((await act({action:"guild",expectedUid:uid})).companionBook.leviathanClaimable,true);
  const claim=order("claimLeviathanCompanion");
  await Promise.all([act(claim),act(claim)]);
  assert.equal((await saved()).activeCompanion.kind,"leviathan");
  await assert.rejects(act(order("claimLeviathanCompanion")),blocked);

  // Earn a repeat LR reward then verify its appraisal and the two defeat paths.
  await offer(1);view=await act(turn("challenge"));view.leviathan.encounter.battle.hp=1;
  await patch({leviathan:{wins:1,encounter:view.leviathan.encounter}});
  view=await act(turn("attack"));
  assert.equal(view.leviathan.wins,2);assert.equal(view.event.firstWin,false);
  const loot=view.gear.find(item=>item.id===view.event.loot.itemId);
  assert.equal(loot.origin,"leviathan");assert.equal(view.gearSale.ordinaryQuotes[loot.id],3);
  view=await act(order("equipAccessory",{accessoryId:"leviathan-pearl"}));
  await patch({adventure:{...view.adventure,hp:1}});
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  view=await act(order("startRun"));
  const ready={...createEncounter(1,()=>0),hp:20,maxHp:20};
  await seedRunSnapshot(inventory,{...view.run.snapshot,hp:20,battle:ready});
  const call=()=>order("runTurn",{command:{type:"battle",action:"tideCall"},runId:view.run.id,revision:view.run.revision});
  const aid=call();
  view=await act(aid);
  assert.equal(view.event.assist.kind,"leviathan");assert.equal(view.run.snapshot.tideCallUsed,true);
  assert.deepEqual((await act(aid)).event.assist,view.event.assist);
  await assert.rejects(act(call()),blocked);
  await seedRunSnapshot(inventory,{...view.run.snapshot,hp:1,battle:createEncounter(100,()=>0)});
  view=await act(order("runTurn",{command:{type:"battle",action:"guard"},runId:view.run.id,revision:view.run.revision}));
  assert.equal(view.lastOutcome.kind,"lost");assert.equal(view.accessories["leviathan-pearl"],1);
  assert.deepEqual(view.equippedAccessories,["leviathan-pearl"]);
  assert.ok(!view.gear.some(item=>item.id===loot.id));assert.equal(view.leviathan.wins,2);
  for(const step of [1,2,3])view=await act(order("help",{lossId:view.recovery.lossId,step}));
  await offer(2);view=await act(turn("challenge"));view=await act(turn("guard"));
  assert.equal(view.adventure.hp,1);assert.ok(view.leviathan.encounter.endureUsed);
  view=await saved();const release=turn("release");view=await act(release);
  assert.equal(view.event.outcome,"released");assert.equal(view.adventure.hp,1);
  assert.equal(view.gear.length,2);assert.equal((await act(release)).leviathan.wins,2);
  await offer(2);view=await act(turn("challenge"));view=await act(turn("guard"));view=await act(turn("guard"));
  assert.equal(view.event.outcome,"lost");assert.ok(view.recovery);assert.equal(view.leviathan.wins,2);
  assert.equal(view.accessories["leviathan-pearl"],1);assert.equal(view.equippedAccessories[0],"leviathan-pearl");
  assert.equal(view.activeCompanion.kind,"leviathan");
});

test("the guild promotes a legacy Lv.99 account exactly once per grade and keeps its earned progress",emulatorOnly,async t=>{
  const {act,uid,inventory}=await createGuest(t,55);
  const core=await import("../quest-engine/game-core.mjs");
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  const action=(name,args={})=>({action:name,expectedUid:uid,requestId:randomUUID(),...args});
  const promote=grade=>action("promote",{expectedGrade:grade});
  const rejected={code:"FAILED_PRECONDITION"};
  async function set(fields) {
    const url=new URL(inventory);
    for(const key of Object.keys(fields))url.searchParams.append("updateMask.fieldPaths",key);
    const body={fields:Object.fromEntries(Object.entries(fields).map(([key,value])=>[key,firestoreValue(value)]))};
    const result=await fetch(url,{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},body:JSON.stringify(body)});
    assert.ok(result.ok,await result.text());
  }
  const original=await act({action:"state"});
  const deepItem={id:"deep-sword",gearId:"dawn-brand",level:1,foundFloor:90};
  // This profile was saved before grades existed and already has a deep checkpoint.
  const legacy={xp:core.maxAdventureXp(0)-1,hp:7,checkpointFloor:90,startedAt:original.adventure.startedAt};
  const gear=[...original.gear,deepItem];
  await set({adventure:legacy,gear,inventory:{herb:2,scroll:1}});
  assert.equal((await act({action:"guild"})).adventure.grade,0);
  await assert.rejects(act(promote(0)),rejected);
  await set({adventure:{...legacy,xp:core.maxAdventureXp(0)}});
  const sessionIds=Array.from({length:2},()=>randomUUID().replaceAll("-",""));
  const sessionGrade=sid=>"http://127.0.0.1:9000/questTown/sessions/"+sid+"/presence/grade.json?ns="+project+"-default-rtdb";
  for(const sid of sessionIds) {
    await act({action:"join",sid,name:"ギルドの旅人",x:8,y:8,grade:5},true,"questLobbyAction");
    assert.equal(await (await fetch(sessionGrade(sid),{headers:adminHeaders})).json(),null);
  }
  const first=promote(0);
  await assert.rejects(act({...first,expectedUid:"different-account"}),rejected);
  await assert.rejects(act({...first,expectedUid:undefined}),rejected);
  const pair=await Promise.all([act(first),act(first)]);
  assert.deepEqual(pair.map(v=>v.replayed).sort(),[false,true]);
  let view=pair[0];
  assert.deepEqual(view.adventure,{...legacy,xp:0,grade:1});
  assert.deepEqual(view.event,{type:"promotion",grade:1});
  assert.equal(view.balance,55);
  assert.deepEqual(view.gear,gear);
  assert.deepEqual(view.equipped,original.equipped);
  assert.deepEqual(view.inventory,{herb:2,highHerb:0,antidote:0,scroll:1});
  assert.equal(view.gearSale.quotes[deepItem.id],16);
  for(const sid of sessionIds)assert.equal(await (await fetch(sessionGrade(sid),{headers:adminHeaders})).json(),1);
  assert.ok((await fetch(sessionGrade(sessionIds[1]),{method:"DELETE",headers:adminHeaders})).ok);
  assert.equal((await act(first)).replayed,true);
  assert.equal(await (await fetch(sessionGrade(sessionIds[1]),{headers:adminHeaders})).json(),1);
  await assert.rejects(act(promote(0)),rejected);
  await set({adventure:{...view.adventure,xp:core.maxAdventureXp(0)}});
  await assert.rejects(act(promote(1)),rejected);
  await set({adventure:{...view.adventure,xp:core.maxAdventureXp(1)-1}});
  view=await act(action("startRun",{floor:90}));
  await assert.rejects(act(promote(1)),rejected);
  const weak={...createEncounter(90,()=>0),hp:1};
  await seedRunSnapshot(inventory,{...view.run.snapshot,battle:weak});
  view=await act(action("runTurn",{runId:view.run.id,revision:view.run.revision,command:{type:"battle",action:"attack"}}));
  assert.equal(view.event.outcome,"victory");
  assert.equal(view.adventure.xp,core.maxAdventureXp(1));
  assert.equal(view.run.snapshot.xp,core.maxAdventureXp(1));
  await assert.rejects(act(promote(1)),rejected);
  view=await act(action("use",{item:"scroll",runId:view.run.id,revision:view.run.revision}));
  const raced=await Promise.allSettled([act(promote(1)),act(promote(1))]);
  assert.equal(raced.filter(r=>r.status==="fulfilled").length,1);
  assert.equal(raced.find(r=>r.status==="rejected").reason.code,rejected.code);
  view=raced.find(r=>r.status==="fulfilled").value;
  assert.equal(view.adventure.grade,2);
  const retainedHp=view.adventure.hp;
  for(let grade=2;grade<5;grade++) {
    await set({adventure:{...view.adventure,xp:core.maxAdventureXp(grade)}});
    view=await act(promote(grade));
    assert.equal(view.adventure.grade,grade+1);
    assert.equal(view.adventure.xp,grade===4?core.maxAdventureXp(5):0);
    assert.equal(view.adventure.hp,retainedHp);
  }
  assert.equal(core.adventureProgress(view.adventure.xp,5).level,99);
  await assert.rejects(act(promote(5)),{code:"INVALID_ARGUMENT"});
  assert.equal((await act(first)).adventure.grade,5);
  view=await act(action("startRun",{floor:90}));
  await seedRunSnapshot(inventory,{...view.run.snapshot,battle:createEncounter(2500,()=>0),hp:1});
  for(let n=0;n<4 && view.run;n++)
    view=await act(action("runTurn",{runId:view.run.id,revision:view.run.revision,command:{type:"battle",action:"guard"}}));
  assert.equal(view.lastOutcome.kind,"lost");
  assert.equal(view.adventure.hp,1);
  assert.equal(view.adventure.grade,5);
  assert.equal(view.adventure.checkpointFloor,90);
  assert.equal(core.adventureProgress(view.adventure.xp,5).level,99);
  assert.deepEqual((await act({action:"state"})).adventure,view.adventure);
});

test("a victory offer survives reload, recruits once, unlocks colors and keeps its training after defeat",emulatorOnly,async t=>{
  const {act,uid,inventory}=await createGuest(t,0);
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  const order=(action,fields={})=>({action,expectedUid:uid,requestId:randomUUID(),...fields});
  const rejected={code:"FAILED_PRECONDITION"};
  await act({action:"state"});
  let view=await act(order("startRun"));
  const boundary=await fetch(inventory+"?updateMask.fieldPaths=companions",{method:"PATCH",
    headers:{...adminHeaders,"Content-Type":"application/json"},body:JSON.stringify({fields:{
      companions:firestoreValue({firstWins:9,active:null,pending:null,members:{}})}})});
  assert.ok(boundary.ok);
  const turn=action=>order("runTurn",{runId:view.run.id,revision:view.run.revision,command:{type:"battle",action}});
  const encounter=createEncounter(1,()=>0);
  async function meet(battle,hp=view.run.snapshot.hp){
    await seedRunSnapshot(inventory,{...view.run.snapshot,encounterSerial:view.run.snapshot.encounterSerial+1,battle,hp});
  }
  await meet({...encounter,hp:1});
  const attack=turn("attack");
  const [first,retry]=await Promise.all([act(attack),act(attack)]);
  assert.equal(first.event.outcome,"victory");
  const offer=first.companionOffer;
  assert.equal(offer.kind,"gel");
  assert.ok(["C","B","A","S","SS"].includes(offer.rank));
  assert.deepEqual(retry.companionOffer,offer);
  assert.deepEqual((await act({action:"state"})).companionOffer,offer);
  const accept=order("recruitCompanion",{offerId:offer.id,accept:true});
  await assert.rejects(act({...accept,expectedUid:uid+"-other"}),rejected);
  const [a,b]=await Promise.all([act(accept),act(accept)]);
  assert.deepEqual(a.activeCompanion,{kind:"gel",variant:0,level:1,wins:0,colors:[0],rank:offer.rank});
  assert.deepEqual(a.activeCompanion,b.activeCompanion);
  assert.ok(!a.companionOffer);
  await assert.rejects(act({...accept,requestId:randomUUID(),accept:false}),rejected);
  await assert.rejects(act(order("selectCompanion",{kind:null})),rejected);
  view=a;
  await meet({...encounter,variant:1,name:"蒼紋のしずくスライム",hp:1});
  view=await act(turn("attack"));
  assert.deepEqual(view.event.companionColor,{kind:"gel",variant:1});
  assert.equal(view.activeCompanion.wins,1);
  const rank=view.event.companionRank?.rank ?? offer.rank,bond=view.event.companionRank?.bond ?? 0;
  await meet(createEncounter(100,()=>0),1);
  view=await act(turn("guard"));
  assert.equal(view.lastOutcome.kind,"lost");
  assert.ok(view.event.enemyStrike);
  assert.deepEqual(view.activeCompanion,{kind:"gel",variant:0,level:1,wins:1,colors:[0,1],rank});
  const guild=await act({action:"guild",expectedUid:uid});
  assert.deepEqual(guild.companionBook.members,{gel:{colors:[0,1],wins:1,rank,bond}});
  await assert.rejects(act(order("selectCompanion",{kind:"gel",variant:2})),rejected);
  assert.equal((await act(order("selectCompanion",{kind:"gel",variant:1}))).activeCompanion.variant,1);
  assert.ok(!(await act(order("selectCompanion",{kind:null}))).activeCompanion);
  assert.deepEqual((await act({action:"guild",expectedUid:uid})).companionBook,guild.companionBook);
});

test("a guild duo survives reload, concurrent victories train both slots once, and stale edits cannot replace the pair",emulatorOnly,async t=>{
  const {act,uid,inventory}=await createGuest(t,0);
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  const order=(action,fields={})=>({action,expectedUid:uid,requestId:randomUUID(),...fields});
  let view=await act({action:"state"});
  const members=Object.fromEntries(["skeleton","rat","gel"].map(kind=>[kind,{wins:0,colors:[0]}]));
  const seeded=await fetch(inventory+"?updateMask.fieldPaths=companions",{method:"PATCH",
    headers:{...adminHeaders,"Content-Type":"application/json"},body:JSON.stringify({fields:{
      companions:firestoreValue({active:{kind:"skeleton",variant:0},members,firstWins:10,pending:null})}})});
  assert.ok(seeded.ok);
  const select=order("selectCompanion",{kind:"skeleton",variant:0,support:{kind:"rat",variant:0},expectedSequence:view.sequence});
  view=await act(select);
  assert.equal(view.activeCompanion.kind,"skeleton");
  assert.equal(view.supportCompanion.kind,"rat");
  assert.deepEqual((await act(select)).supportCompanion,view.supportCompanion);
  await assert.rejects(act({...select,requestId:randomUUID(),support:{kind:"gel",variant:0}}),{code:"FAILED_PRECONDITION"});
  view=await act(order("startRun"));
  await assert.rejects(act(order("selectCompanion",{kind:"skeleton",variant:0,support:null})),{code:"FAILED_PRECONDITION"});
  const enemy=createEncounter(1,()=>0);
  for(let win=1;win<=2;win++) {
    await seedRunSnapshot(inventory,{...view.run.snapshot,battle:{...enemy,hp:1},encounterSerial:view.run.snapshot.encounterSerial+1});
    const kill=order("runTurn",{runId:view.run.id,revision:view.run.revision,command:{type:"battle",action:"attack"},
      replyVersion:1,baseSequence:view.sequence});
    const replies=await Promise.all([act(kill),act(kill)]);
    const compact=replies.find(result=>result.replyVersion===1);
    assert.ok(compact);assert.equal(compact.activeCompanion.wins,win);
    if(win===2)assert.equal(compact.supportCompanion.wins,1);
    else assert.equal(compact.supportCompanion,undefined);
    view=await act({action:"state"});
    assert.equal(view.activeCompanion.wins,win);
    assert.equal(view.supportCompanion.wins,Math.floor(win/2));
    const persisted=await (await fetch(inventory,{headers:adminHeaders})).json();
    const member=persisted.fields.companions.mapValue.fields.members.mapValue.fields.rat.mapValue.fields;
    assert.equal(member.supportHalf?.booleanValue,win===1?true:undefined);
  }
});
test("a rare duplicate promotes the support once, including the compact reply and saved half victory",emulatorOnly,async t=>{
  const {act,uid,inventory}=await createGuest(t,0);
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  const order=(action,fields={})=>({action,expectedUid:uid,requestId:randomUUID(),...fields});
  await act({action:"state"});
  const members={gel:{wins:30,colors:[0]},"bell-crab":{wins:220,colors:[0],rank:"S",bond:49}};
  const companions={members,active:{kind:"gel",variant:0},support:{kind:"bell-crab",variant:0},firstWins:10,pending:null};
  const seeded=await fetch(inventory+"?updateMask.fieldPaths=companions",{method:"PATCH",
    headers:{...adminHeaders,"Content-Type":"application/json"},body:JSON.stringify({fields:{companions:firestoreValue(companions)}})});
  assert.ok(seeded.ok);
  const view=await act(order("startRun"));
  assert.equal(view.activeCompanion.rank,"B");
  assert.equal(view.supportCompanion.rank,"S");
  const battle={...createEncounter(10,()=>0,0),hp:1};
  await seedRunSnapshot(inventory,{...view.run.snapshot,battle,encounterSerial:1});
  const kill=order("runTurn",{runId:view.run.id,revision:view.run.revision,command:{type:"battle",action:"attack"},
    replyVersion:1,baseSequence:view.sequence});
  const replies=await Promise.all([act(kill),act(kill)]);
  assert.deepEqual(replies[0].event.companionRank,replies[1].event.companionRank);
  const compact=replies.find(reply=>reply.replyVersion===1);
  assert.equal(compact.event.companionRank.previousRank,"S");
  assert.equal(compact.event.companionRank.bond,0);
  assert.equal(compact.companionOffer,null);
  assert.equal(compact.supportCompanion.rank,"SS");
  const saved=await act({action:"state"});
  assert.deepEqual(saved.supportCompanion,compact.supportCompanion);
  assert.equal(saved.supportCompanion.wins,220);
  assert.equal(saved.activeCompanion.wins,31);
  const persisted=await (await fetch(inventory,{headers:adminHeaders})).json();
  const member=persisted.fields.companions.mapValue.fields.members.mapValue.fields["bell-crab"].mapValue.fields;
  assert.equal(member.supportHalf.booleanValue,true);
  assert.equal(member.bond.integerValue,"0");
  assert.equal(member.rank.stringValue,"SS");
});
test("an existing companion protects again on later turns after reload and applies once on a retried turn",emulatorOnly,async t=>{
  const {act,uid,inventory}=await createGuest(t,0);
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  const order=(action,fields={})=>({action,expectedUid:uid,requestId:randomUUID(),...fields});
  await act({action:"state"});
  const seed=await fetch(inventory+"?updateMask.fieldPaths=companions",{method:"PATCH",
    headers:{...adminHeaders,"Content-Type":"application/json"},body:JSON.stringify({fields:{
      companions:firestoreValue({firstWins:10,pending:null,active:{kind:"spider",variant:0},
        members:{spider:{wins:0,colors:[0,1,2,3]}}})}})});
  assert.ok(seed.ok);
  const {run}=await act(order("startRun"));
  const turn=revision=>order("runTurn",{runId:run.id,revision,command:{type:"battle",action:"guard"}});
  // Resume an encounter saved before repeatable skills, after this companion already acted.
  await seedRunSnapshot(inventory,{...run.snapshot,encounterSerial:1,battle:{...createEncounter(1,()=>0),turn:1,intent:"heavy",allyUsed:true}});
  const command=turn(run.revision);
  const [first,retry]=await Promise.all([act(command),act(command)]);
  assert.deepEqual(retry.event,first.event);
  assert.match(first.event.messages.join(" "),/21\.24%軽減/);
  const resumed=(await act({action:"state"})).run;
  assert.equal(resumed.snapshot.battle.turn,2);
  assert.equal(resumed.revision,run.revision+1);
  await seedRunSnapshot(inventory,{...resumed.snapshot,battle:{...resumed.snapshot.battle,intent:"heavy"}});
  const again=turn(resumed.revision);
  const [second,duplicate]=await Promise.all([act(again),act(again)]);
  assert.deepEqual(duplicate.event,second.event);
  assert.equal(second.event.messages.filter(text=>text.includes("21.24%軽減")).length,1);
  assert.equal(second.run.snapshot.battle.turn,3);
  const final=(await act({action:"state"})).run;
  assert.equal(final.revision,run.revision+2);
  assert.equal(final.snapshot.hp,second.run.snapshot.hp);
});

test("a timed shield counter settles one victory and one companion win across concurrent retries",emulatorOnly,async t=>{
  const {act,uid,inventory}=await createGuest(t,0);
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  const order=(action,fields={})=>({action,expectedUid:uid,requestId:randomUUID(),...fields});
  await act({action:"state"});
  const entry=await act(order("startRun"));
  const battle={...createEncounter(1,()=>0),hp:1,intent:"heavy"};
  await seedRunSnapshot(inventory,{...entry.run.snapshot,encounterSerial:1,battle});
  const seed=await fetch(inventory+"?updateMask.fieldPaths=companions",{method:"PATCH",
    headers:{...adminHeaders,"Content-Type":"application/json"},body:JSON.stringify({fields:{
      companions:firestoreValue({members:{skeleton:{wins:0,colors:[0]}},active:{kind:"skeleton",variant:0},firstWins:0,pending:null})}})});
  assert.ok(seed.ok);
  const guard=order("runTurn",{runId:entry.run.id,revision:entry.run.revision,command:{type:"battle",action:"guard"}});
  const [first,retry]=await Promise.all([act(guard),act(guard)]);
  assert.deepEqual(first.event,retry.event);
  assert.equal(first.event.outcome,"victory");
  assert.equal(first.event.enemyStrike.intent,"heavy");
  assert.deepEqual(first.event.assist,{kind:"skeleton",variant:0,damage:1,counter:true});
  const resumed=await act({action:"state"});
  assert.equal(resumed.run.revision,entry.run.revision+1);
  assert.equal(resumed.run.snapshot.battle,null);
  assert.equal(resumed.activeCompanion.wins,1);
  assert.equal(resumed.adventure.xp,entry.adventure.xp+first.event.xpGain);
});

test("rare cave recruitment survives a defeat and promotion, and concurrent turns settle a single kill and offer",emulatorOnly,async t=>{
  const {act,uid,inventory}=await createGuest(t,0);
  const {createEncounter,maxAdventureXp}=await import("../quest-engine/dungeon-battle.mjs");
  const order=(action,fields={})=>({action,expectedUid:uid,requestId:randomUUID(),...fields});
  let view=await act({action:"state"});
  const seed=await fetch(inventory+"?updateMask.fieldPaths=adventure&updateMask.fieldPaths=companions",{
    method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},body:JSON.stringify({fields:{
      adventure:firestoreValue({...view.adventure,xp:maxAdventureXp(0),checkpointFloor:10}),
      companions:firestoreValue({members:{gel:{wins:0,colors:[0]}},active:{kind:"gel",variant:0},pending:null,firstWins:9,
        rareWins:{"bell-crab":3}}),
    }})});
  assert.ok(seed.ok);
  const rejected={code:"FAILED_PRECONDITION"};
  async function meet(battle,hp=view.run.snapshot.hp) {
    await seedRunSnapshot(inventory,{...view.run.snapshot,hp,encounterSerial:view.run.snapshot.encounterSerial+1,battle});
  }
  const turn=action=>order("runTurn",{runId:view.run.id,revision:view.run.revision,command:{type:"battle",action}});
  const start=()=>act(order("startRun",{floor:10}));
  const answer=accept=>order("recruitCompanion",{offerId:view.companionOffer.id,accept});
  const rare={...createEncounter(10,()=>0,0),hp:1};
  assert.equal(rare.kind,"bell-crab");
  view=await start();
  await meet(rare);
  await assert.rejects(act({action:"state",bestiary:1}),rejected);
  const resumed=await act({action:"state"});
  assert.equal(resumed.run.revision,view.run.revision);
  assert.equal(resumed.run.snapshot.battle.kind,rare.kind);
  assert.equal(resumed.run.snapshot.battle.hp,1);
  const kill=turn("attack");
  const [first,retry]=await Promise.all([act(kill),act(kill)]);
  assert.equal(first.activeCompanion.wins,1);
  assert.equal(retry.activeCompanion.wins,1);
  assert.deepEqual(first.companionOffer,retry.companionOffer);
  const persisted=await (await fetch(inventory,{headers:adminHeaders})).json();
  const book=persisted.fields.companions.mapValue.fields;
  assert.equal(book.rareWins.mapValue.fields["bell-crab"].integerValue,"4");
  assert.equal(book.firstWins.integerValue,"9");
  view=first;
  if(view.companionOffer)view=await act(answer(false));
  const hard={...createEncounter(10,()=>0),attack:10000};
  await meet(hard,1);
  view=await act(turn("guard"));
  assert.equal(view.lastOutcome.kind,"lost");
  const lossId=view.recovery.lossId;
  assert.equal((await act(order("promote",{expectedGrade:0}))).adventure.grade,1);
  for(let step=1;step<=3;step++)await act(order("help",{lossId,step}));
  view=await start();
  await meet(rare);
  view=await act(turn("attack"));
  assert.equal(view.companionOffer.kind,"bell-crab");
  assert.equal(view.activeCompanion.wins,2);
  view=await act({action:"state"});
  view=await act(answer(false));
  await meet(rare);
  view=await act(turn("attack"));
  assert.equal(view.companionOffer.kind,"bell-crab");
  const rank=view.companionOffer.rank;
  const recruit=answer(true);
  const responses=await Promise.all([act(recruit),act(recruit)]);
  assert.ok(responses.every(result=>!result.companionOffer && result.activeCompanion.kind==="gel" && result.activeCompanion.wins===3));
  await assert.rejects(act({...recruit,requestId:randomUUID()}),rejected);
  view=responses[0];
  await meet(hard,1);
  view=await act(turn("guard"));
  assert.equal(view.lastOutcome.kind,"lost");
  const guild=await act({action:"guild",expectedUid:uid});
  assert.deepEqual(guild.companionBook.members["bell-crab"],{wins:0,colors:[0],rank,bond:0});
  assert.deepEqual(guild.activeCompanion,{kind:"gel",variant:0,level:2,wins:3,colors:[0],rank:"B"});
  assert.equal((await act(order("selectCompanion",{kind:"bell-crab",variant:0}))).activeCompanion.kind,"bell-crab");
});

test("fishing accessories share three slots and warehouse space, cook in batches, and permanent or stored copies survive death",emulatorOnly,async t=>{
  const {act,uid,inventory}=await createGuest(t,0);
  const command=(action,data={})=>({action,expectedUid:uid,requestId:randomUUID(),...data});
  const wear=accessoryId=>act(command("equipAccessory",{accessoryId}));
  const rejected={code:"FAILED_PRECONDITION"};
  await act({action:"state"});
  const fish=Array.from({length:9},(_,i)=>({id:randomUUID(),speciesId:"minnow",name:"メダカ",lengthMm:30+i,price:1,
    ...(i===2?{healingRank:"SSR"}:i===8?{reserved:true}:{})}));
  const owned={"grill-charm":1,"ebb-bracelet":2,"skewer-brooch":1,"tide-earring":1};
  const journal={minnow:{count:9,maxLengthMm:38}};
  const gear=Array.from({length:8},(_,i)=>({id:"stored-"+i,gearId:"wood-sword",level:0}));
  const url=new URL(inventory);
  for(const path of ["accessories","fishing.fish","fishing.journal","guildStorage"])url.searchParams.append("updateMask.fieldPaths",path);
  const seeded=await fetch(url,{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
    body:JSON.stringify({fields:{accessories:firestoreValue(owned),fishing:firestoreValue({fish,journal}),
      guildStorage:firestoreValue({version:2,capacity:10,gear})}})});
  assert.ok(seeded.ok,await seeded.text());
  const cook=selected=>command("cookFishBatch",{fishIds:selected.map(f=>f.id)});
  await assert.rejects(act(cook(fish.slice(0,3))),rejected);
  const two=await act(cook(fish.slice(0,2)));
  assert.deepEqual(two.fishing.meals,{R:2,SR:0,SSR:0,LR:0});
  assert.deepEqual(two.fishing.fish.map(f=>f.id),fish.slice(2).map(f=>f.id));
  await wear("grill-charm");await wear("ebb-bracelet");
  const contenders=await Promise.allSettled(["skewer-brooch","tide-earring"].map(wear));
  assert.equal(contenders.filter(v=>v.status==="fulfilled").length,1);
  assert.ok(contenders.some(v=>v.reason?.code===rejected.code));
  const worn=(await act({action:"state"})).equippedAccessories;
  assert.equal(new Set(worn).size,3);
  await assert.rejects(act(cook([fish[2],fish[8]])),rejected);
  await assert.rejects(act(cook(fish.slice(2,8))),{code:"INVALID_ARGUMENT"});
  const five=cook(fish.slice(2,7));
  const pair=await Promise.all([act(five),act(five)]);
  assert.deepEqual(pair.map(v=>v.replayed).sort(),[false,true]);
  for(const view of pair) {
    assert.deepEqual(view.fishing.meals,{R:6,SR:0,SSR:1,LR:0});
    assert.deepEqual(view.fishing.fish.map(f=>f.id),[fish[7].id,fish[8].id]);
    assert.equal(view.fishing.fish[1].reserved,true);
    assert.deepEqual(view.fishing.journal,journal);
  }
  const deposit=command("depositAccessory",{accessoryId:"ebb-bracelet"});
  const copies=await Promise.all([act(deposit),act(deposit)]);
  assert.deepEqual(copies.map(v=>v.replayed).sort(),[false,true]);
  assert.equal(copies[0].guildStorage.accessories["ebb-bracelet"],1);
  assert.equal(copies[0].accessories["ebb-bracelet"],1);
  assert.ok(copies[0].equippedAccessories.includes("ebb-bracelet"));
  const saved=await act(command("depositAccessory",{accessoryId:"tide-earring"}));
  assert.equal(saved.guildStorage.used,10);
  await assert.rejects(act(command("depositGear",{itemId:saved.equipped.shield})),rejected);
  const {run}=await act(command("startRun"));
  await assert.rejects(act(command("withdrawAccessory",{accessoryId:"ebb-bracelet"})),rejected);
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  await seedRunSnapshot(inventory,{...run.snapshot,hp:1,battle:createEncounter(100,()=>0)});
  const loss=await act(command("runTurn",{runId:run.id,revision:run.revision,command:{type:"battle",action:"attack"}}));
  assert.equal(loss.lastOutcome.kind,"lost");
  const kept={"ebb-bracelet":1,"skewer-brooch":1};
  assert.deepEqual(loss.accessories,kept);
  assert.deepEqual(loss.equippedAccessories,worn.filter(id=>kept[id]));
  assert.equal(loss.balance,0);assert.deepEqual(loss.fishing.journal,journal);
  const after=await act({action:"guildStorage"});
  assert.deepEqual(after.guildStorage.accessories,{"ebb-bracelet":1,"tide-earring":1});
  assert.deepEqual(after.guildStorage.gear,gear);
  const withdrawal=command("withdrawAccessory",{accessoryId:"ebb-bracelet"});
  const restored=await act(withdrawal);
  assert.deepEqual(restored.accessories,{"ebb-bracelet":2,"skewer-brooch":1});
  assert.deepEqual((await act(withdrawal)).accessories,restored.accessories);
});

test("the brooch and bracelet have independent expedition charges across retries, floors, and equipment changes",emulatorOnly,async t=>{
  const {act,uid,inventory}=await createGuest(t,0);
  const order=(action,data={})=>({action,expectedUid:uid,requestId:randomUUID(),...data});
  const rejected={code:"FAILED_PRECONDITION"};
  await act({action:"state"});
  const fixture=await fetch(inventory+"?updateMask.fieldPaths=accessories&updateMask.fieldPaths=fishing.meals",{
    method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},body:JSON.stringify({fields:{
      accessories:firestoreValue({"skewer-brooch":1,"ebb-bracelet":1}),fishing:firestoreValue({meals:{SR:3}})
    }})});
  assert.ok(fixture.ok,await fixture.text());
  for(const accessoryId of ["skewer-brooch","ebb-bracelet"])await act(order("equipAccessory",{accessoryId}));
  let view=await act(order("startRun"));
  const request=(action,data={})=>order(action,{runId:view.run.id,revision:view.run.revision,...data});
  const turn=command=>request("runTurn",{command});
  const state=()=>act({action:"state"});
  const core=await import("../quest-engine/game-core.mjs"),{createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  const arrival=view.run.snapshot.player;
  await seedRunSnapshot(inventory,{...view.run.snapshot,hp:6,stepsToEncounter:20,battle:createEncounter(1,()=>0)});
  await assert.rejects(act(turn({type:"recall"})),rejected);
  const meal=turn({type:"battle",action:"meal",rank:"SR"});
  view=await act(meal);
  assert.equal(view.run.snapshot.battle.turn,1);
  assert.ok(view.run.snapshot.hp>6);
  assert.equal(view.fishing.meals.SR,2);
  assert.ok(view.run.snapshot.battleMealUsed);
  assert.ok((await act(meal)).replayed);
  view=await state();
  await assert.rejects(act(turn({type:"battle",action:"meal",rank:"SR"})),rejected);
  await seedRunSnapshot(inventory,{...view.run.snapshot,battle:null});
  for(const action of ["unequipAccessory","equipAccessory"])view=await act(request(action,{accessoryId:"skewer-brooch"}));
  assert.ok(view.run.snapshot.battleMealUsed);
  const game=restoreGame(core,view);
  const [direction]=[["left",-1,0],["right",1,0],["up",0,-1],["down",0,1]].find(([,dx,dy])=>
    core.tileAt(game,arrival.x+dx,arrival.y+dy)==="floor" && core.isWalkable(game,arrival.x+dx,arrival.y+dy));
  view=await act(turn({type:"step",direction}));
  const recall=turn({type:"recall"});
  view=await act(recall);
  assert.equal(view.run.snapshot.floor,1);
  assert.equal(view.run.snapshot.player.x,arrival.x);assert.equal(view.run.snapshot.player.y,arrival.y);
  assert.ok(view.run.snapshot.recallUsed);assert.ok(view.run.snapshot.battleMealUsed);
  assert.ok((await act(recall)).replayed);
  for(const action of ["unequipAccessory","equipAccessory"])view=await act(request(action,{accessoryId:"ebb-bracelet"}));
  view=await state();
  view=await act(turn({type:"step",direction}));
  await assert.rejects(act(turn({type:"recall"})),rejected);
  await seedRunSnapshot(inventory,{...view.run.snapshot,player:arrival});
  view=await act(turn({type:"interact"}));
  assert.equal(view.lastOutcome.kind,"safe");
  view=await act(order("startRun"));
  assert.ok(!view.run.snapshot.recallUsed && !view.run.snapshot.battleMealUsed);
  assert.equal(view.fishing.meals.SR,2);
});

function encounterApproach(core,view) {
  const game=restoreGame(core,view);
  const floor=(x,y)=>core.tileAt(game,x,y)==="floor" && core.isWalkable(game,x,y);
  let point;
  for(let y=1;y<core.ROWS-1 && !point;y++) {
    for(let x=1;x<core.COLS-2;x++) if(floor(x,y) && floor(x+1,y)){point={x,y};break;}
  }
  assert.ok(point);
  game.player={...point,facing:"right"};
  for(let i=0;i<200;i++) {
    const command={type:"step",direction:i%2?"left":"right"};
    const before=core.serializeExpedition(game);
    if(core.replayCommand(game,command)?.type==="encounter") return {before,command};
  }
  assert.fail("no random encounter while walking");
}

test("a 50-bait purchase spends 50 AnjuPay and adds 50 bait exactly once",emulatorOnly,async t=>{
  const {act,uid,wallet}=await createGuest(t,50);
  const before=await act({action:"state"});
  const purchase={action:"buyBait",quantity:50,expectedCost:50,expectedUid:uid,requestId:randomUUID()};
  await assert.rejects(act({...purchase,expectedCost:5}),{code:"FAILED_PRECONDITION"});
  const views=await Promise.all([act(purchase),act(purchase)]);
  assert.deepEqual(views.map(v=>v.replayed).sort(),[false,true]);
  for(const view of views){
    assert.equal(view.balance,0);
    assert.equal(view.fishing.bait,before.fishing.bait+50);
    assert.deepEqual(view.event,{type:"bait",quantity:50});
  }
  await assert.rejects(act({...purchase,quantity:5,expectedCost:5}),{code:"ALREADY_EXISTS"});
  await assert.rejects(act({...purchase,requestId:randomUUID()}),{code:"FAILED_PRECONDITION"});
  const after=await act({action:"state"});
  assert.equal(after.fishing.bait,before.fishing.bait+50);assert.equal(after.balance,0);
  const entries=await (await fetch(wallet+"/anjuPayEntries",{headers:adminHeaders})).json();
  const debits=entries.documents.filter(doc=>doc.fields.kind.stringValue==="quest_item_purchase");
  assert.equal(debits.length,1);assert.equal(debits[0].fields.delta.integerValue,"-50");
});

test("bait, timed fishing, durable records and one fish sale share the real account",emulatorOnly,async t=>{
  const {act,uid,inventory}=await createGuest(t,5);
  const state=()=>act({action:"state"}), order=(action,data={})=>({action,requestId:randomUUID(),...data});
  const fresh=await state();
  assert.equal(fresh.fishing.bait,3);
  assert.deepEqual(fresh.fishing.journal,{});
  assert.equal(fresh.fishing.journalReady,true);
  const purchase=order("buyBait",{quantity:5,expectedCost:5});
  const bought=await Promise.all([act(purchase),act(purchase)]);
  assert.ok(bought.every(v=>v.fishing.bait===8 && v.balance===0));
  const shore={x:10,y:14,facing:"left"};
  const castRequest=order("castLine",{shore,spot:0});
  const {fishing:{cast}}=await act(castRequest);
  assert.deepEqual(cast.shore,shore);
  assert.deepEqual((await act(castRequest)).fishing.cast,cast);
  const resumed=await state();
  assert.equal(resumed.fishing.bait,7);
  assert.deepEqual(resumed.fishing.cast,cast);
  await assert.rejects(act(order("startRun")),{code:"FAILED_PRECONDITION"});
  const opposite=cast.direction==="left"?"right":"left";
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,cast.biteAt-Date.now()+80)));
  const pull=order("reelLine",{direction:opposite,castId:cast.id});
  const hooks=await Promise.all([act(pull),act(pull)]);
  assert.ok(hooks.every(v=>v.event.type==="hook" && !v.fishing.xp && !v.fishing.fish.length));
  assert.equal(hooks.filter(v=>v.replayed).length,1);
  const landing=await afterWinding(hooks[0].fishing.cast);
  const catches=await Promise.all([act(landing),act(landing)]);
  assert.ok(catches.every(v=>v.fishing.xp===(v.event.fish.golden?5:1) && v.fishing.fish.length===1 && !v.fishing.cast));
  const fish=catches[0].event.fish;
  const {guildDaily}=await act({action:"guild"});
  assert.equal(guildDaily.quests.fishing.progress,1);
  assert.equal(guildDaily.quests.fishing.spent,5);
  assert.equal(fish.price,1);
  const journal={[fish.speciesId]:{count:1,maxLengthMm:fish.lengthMm}};
  for(const view of catches) {
    assert.deepEqual(view.fishing.journal,journal);
    assert.deepEqual(view.event.journalMilestone,{type:"first"});
  }
  assert.equal(catches.filter(view=>view.replayed).length,1);
  await assert.rejects(act({...pull,requestId:randomUUID()}),{code:"FAILED_PRECONDITION"});
  await assert.rejects(act({...landing,requestId:randomUUID()}),{code:"FAILED_PRECONDITION"});
  const board=await fetch(firestoreBase+"questFishRecords/"+uid,{headers:adminHeaders});
  assert.equal((await board.json()).fields.score.integerValue,String(fish.lengthMm));
  const sale=order("sellFish",{fishId:fish.id,expectedPrice:fish.price});
  await assert.rejects(act({...sale,expectedPrice:2000}),{code:"FAILED_PRECONDITION"});
  const sold=await Promise.all([act(sale),act(sale)]);
  assert.ok(sold.every(v=>v.balance===1 && v.fishing.fish.length===0 && v.fishing.best.id===fish.id));
  for(const view of sold) assert.deepEqual(view.fishing.journal,journal);
  assert.deepEqual((await state()).fishing.journal,journal);
  const afterSaleReplay=await act(landing);
  assert.equal(afterSaleReplay.replayed,true);
  assert.deepEqual(afterSaleReplay.event,catches[0].event);
  assert.deepEqual(afterSaleReplay.fishing.journal,journal);
  assert.equal(afterSaleReplay.fishing.fish.length,0);
  await assert.rejects(act({...sale,requestId:randomUUID()}),{code:"FAILED_PRECONDITION"});
  const wallet=await act({action:"get_anju_pay_wallet"},true,"economyAction");
  assert.deepEqual(wallet.entries.filter(e=>e.kind==="quest_fish_sale").map(e=>e.delta),[1]);
  let view=await act(order("buyBait",{quantity:1,expectedCost:1}));
  assert.equal(view.balance,0);assert.equal(view.fishing.bait,8);
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,view.fishing.nextCastAt+20-Date.now())));
  const {fishing:{cast:secondCast}}=await act(order("castLine",{spot:1}));
  assert.ok(!Object.hasOwn(secondCast,"shore"));
  // Pulling toward the fish loses it even if the request arrives after the bite.
  const missed=await act(order("reelLine",{direction:secondCast.direction,castId:secondCast.id}));
  assert.equal(missed.event.type,"miss");
  assert.deepEqual(missed.fishing.journal,journal);
  view=await act(order("startRun"));
  assert.equal(view.run.snapshot.floor,1);
  await assert.rejects(act(order("castLine",{spot:1})),{code:"FAILED_PRECONDITION"});
  const depth=await fetch(firestoreBase+"questDungeonRecords/"+uid,{headers:adminHeaders});
  assert.equal((await depth.json()).fields.score.integerValue,"1");
  assert.ok((await fetch(inventory,{headers:adminHeaders})).ok);
});

test("campfire meals preserve old catches, apply once, and heal in town and between dungeon battles",emulatorOnly,async t=>{
  const {act,inventory,uid}=await createGuest(t,0);
  const order=(action,data={})=>({action,expectedUid:uid,requestId:randomUUID(),...data});
  const fresh=await act({action:"state"});
  const fish={id:randomUUID(),speciesId:"minnow",name:"メダカ",lengthMm:32,price:1};
  const reserved={...fish,id:randomUUID(),reserved:true};
  const healing={...fish,id:randomUUID(),healingRank:"SR",lengthMm:40};
  const journal={minnow:{count:3,maxLengthMm:40}};
  const saved={fish:[fish,reserved,healing],best:healing,journal,xp:3};
  const url=new URL(inventory);
  for(const key of Object.keys(saved))url.searchParams.append("updateMask.fieldPaths","fishing."+key);
  const seed=await fetch(url,{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
    body:JSON.stringify({fields:{fishing:firestoreValue(saved)}})});
  assert.ok(seed.ok,await seed.text());
  const rejected={code:"FAILED_PRECONDITION"};
  await assert.rejects(act(order("cookFish",{fishId:reserved.id})),rejected);
  const cook=order("cookFish",{fishId:healing.id});
  const cooked=await Promise.all([act(cook),act(cook)]);
  assert.deepEqual(cooked.map(v=>v.replayed).sort(),[false,true]);
  for(const view of cooked) {
    assert.equal(view.fishing.meals.SR,1);
    assert.equal(view.fishing.fish.length,2);
    assert.deepEqual(view.fishing.journal,journal);
    assert.equal(view.adventure.hp,fresh.adventure.hp);
  }
  await assert.rejects(act(order("cookFish",{fishId:healing.id})),rejected);
  await assert.rejects(act(order("sellFish",{fishId:healing.id,expectedPrice:1})),rejected);
  await assert.rejects(act(order("eatMeal",{rank:"SR"})),rejected);
  const wound=await fetch(inventory+"?updateMask.fieldPaths=adventure.hp",{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
    body:JSON.stringify({fields:{adventure:firestoreValue({hp:fresh.adventure.hp-9})}})});
  assert.ok(wound.ok,await wound.text());
  await assert.rejects(act(order("eatFish",{fishId:fish.id,healingRank:"LR",healHp:70})),rejected);
  const eat=order("eatMeal",{rank:"SR"});
  const responses=await Promise.all([act(eat),act(eat)]);
  assert.equal(responses.filter(v=>v.replayed).length,1);
  for(const view of responses) {
    assert.equal(view.event.amount,9);
    assert.equal(view.adventure.hp,fresh.adventure.hp);
    assert.equal(view.fishing.meals.SR ?? 0,0);
    assert.equal(view.fishing.best.id,healing.id);
    assert.deepEqual(view.fishing.journal,journal);
    assert.equal(view.balance,0);
  }
  await act(order("cookFish",{fishId:fish.id}));
  const {run}=await act(order("startRun"));
  await assert.rejects(act(order("cookFish",{fishId:reserved.id})),rejected);
  const mealOrder=()=>order("eatMeal",{rank:"R",runId:run.id,revision:run.revision});
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  await seedRunSnapshot(inventory,{...run.snapshot,hp:2,battle:createEncounter(1,()=>0)});
  await assert.rejects(act(mealOrder()),rejected);
  await seedRunSnapshot(inventory,{...run.snapshot,hp:2});
  await assert.rejects(act({...mealOrder(),revision:run.revision+1}),rejected);
  const inCave=mealOrder(),used=await act(inCave);
  assert.equal(used.run.snapshot.hp,8);
  assert.equal(used.run.revision,run.revision+1);
  assert.equal((await act(inCave)).replayed,true);
  const restored=await act({action:"state"});
  assert.deepEqual(restored.fishing.journal,journal);
  assert.deepEqual(restored.fishing.fish.map(f=>f.id),[reserved.id]);
  assert.equal(restored.fishing.meals.R ?? 0,0);
  assert.equal(restored.adventure.hp,8);
  assert.equal(restored.balance,0);
});

test("the fish market reappraises saved fish by absolute size and credits exactly the quoted amount",emulatorOnly,async t=>{
  const {act,inventory}=await createGuest(t,0);
  const sample=[["perch","スズキ",899,1],["perch","スズキ",900,2],["bream","マダイ",979,1],["bream","マダイ",980,3],
    ["amberjack","ブリ",1299,1],["amberjack","ブリ",1300,5],["marlin","カジキ",2499,3],["marlin","カジキ",2500,12],
    ["bluefin","クロマグロ",2999,8],["bluefin","クロマグロ",3000,120],["oarfish","リュウグウノツカイ",6999,12],
    ["oarfish","リュウグウノツカイ",7000,220],["star-sovereign","星冠のヌシ",8999,20],["star-sovereign","星冠のヌシ",9000,400]];
  await act({action:"state"});
  const ids=sample.map(()=>randomUUID());
  const values=sample.map(([speciesId,name,lengthMm],i)=>({mapValue:{fields:{id:{stringValue:ids[i]},speciesId:{stringValue:speciesId},
    name:{stringValue:name},lengthMm:{integerValue:String(lengthMm)},price:{integerValue:"99"}}}}));
  const wrote=await fetch(inventory+"?updateMask.fieldPaths=fishing.fish",{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
    body:JSON.stringify({fields:{fishing:{mapValue:{fields:{fish:{arrayValue:{values}}}}}}})});
  assert.ok(wrote.ok,await wrote.text());
  const before=await act({action:"state"});
  assert.deepEqual(before.fishing.fish.map(f=>f.price),sample.map(row=>row[3]));
  await assert.rejects(act({action:"sellFish",requestId:randomUUID(),fishId:ids[0],expectedPrice:99}),{code:"FAILED_PRECONDITION"});
  let earned=0;
  for(const [i,fish] of before.fishing.fish.entries()) {
    earned+=sample[i][3];
    const result=await act({action:"sellFish",requestId:randomUUID(),fishId:fish.id,expectedPrice:fish.price});
    assert.equal(result.balance,earned);assert.equal(result.event.fish.price,sample[i][3]);
  }
  assert.equal(earned,808);
  const wallet=await act({action:"get_anju_pay_wallet"},true,"economyAction");
  assert.equal(wallet.availableBalance,earned);
  const sales=wallet.entries.filter(e=>e.kind==="quest_fish_sale").sort((a,b)=>a.sequence-b.sequence);
  assert.deepEqual(sales.map(entry=>[entry.details.questItem,entry.details.questGearName,entry.delta]),
    sample.map(([speciesId,name,,price])=>[speciesId,name,price]));
});

test("bulk fish sales pay once for the previewed catches and preserve reservations, later catches and the journal",emulatorOnly,async t=>{
  const {act,inventory}=await createGuest(t,0);
  await act({action:"state"});
  const fish=[
    {id:randomUUID(),speciesId:"minnow",name:"メダカ",lengthMm:40,price:99},
    {id:randomUUID(),speciesId:"marlin",name:"カジキ",lengthMm:2600,price:1},
    {id:randomUUID(),speciesId:"minnow",name:"メダカ",lengthMm:30,price:1,healingRank:"R"},
  ];
  const journal={minnow:{count:2,maxLengthMm:40},marlin:{count:1,maxLengthMm:2600}};
  async function saveFish(fields) {
    const url=new URL(inventory);
    for(const key of Object.keys(fields))url.searchParams.append("updateMask.fieldPaths","fishing."+key);
    const write=await fetch(url,{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
      body:JSON.stringify({fields:{fishing:firestoreValue(fields)}})});
    assert.ok(write.ok,await write.text());
  }
  await saveFish({fish,best:fish[1],xp:3,journal});
  const reserve=reserved=>act({action:"setFishReserved",requestId:randomUUID(),fishId:fish[2].id,reserved});
  const held=await reserve(true);
  assert.ok(held.fishing.fish[2].reserved);
  assert.ok((await act({action:"state"})).fishing.fish[2].reserved);
  const quote=held.fishing.fish.filter(f=>!f.reserved);
  const sale={action:"sellFishBatch",requestId:randomUUID(),fishIds:quote.map(f=>f.id),expectedPrice:13};
  const rejected={code:"FAILED_PRECONDITION"};
  await assert.rejects(act({...sale,fishIds:fish.map(f=>f.id),expectedPrice:14}),rejected);
  await assert.rejects(act({action:"sellFish",requestId:randomUUID(),fishId:fish[2].id,expectedPrice:1}),rejected);
  await assert.rejects(act({...sale,expectedPrice:11}),rejected);
  const later={...fish[0],id:randomUUID(),price:1};
  await saveFish({fish:[...held.fishing.fish,later],xp:4,journal:{...journal,minnow:{count:3,maxLengthMm:40}}});
  const [first,retry]=await Promise.all([act(sale),act(sale)]);
  assert.notEqual(first.replayed,retry.replayed);
  for(const view of [first,retry]) {
    assert.equal(view.balance,13);
    assert.deepEqual(view.event,{type:"fishBatchSale",count:2,price:13});
    assert.deepEqual(view.fishing.fish.map(f=>f.id),[held.fishing.fish[2].id,later.id]);
    assert.deepEqual(view.fishing.fish[0],held.fishing.fish[2]);
    assert.equal(view.fishing.best.id,fish[1].id);
    assert.equal(view.fishing.journal.minnow.count,3);
    assert.equal(view.fishing.journal.marlin.maxLengthMm,2600);
  }
  await assert.rejects(act({...sale,requestId:randomUUID()}),rejected);
  const wallet=await act({action:"get_anju_pay_wallet"},true,"economyAction");
  assert.deepEqual(wallet.entries.filter(entry=>entry.kind==="quest_fish_sale").map(entry=>entry.delta),[13]);
  assert.ok(!(await reserve(false)).fishing.fish[0].reserved);
  assert.equal((await act({action:"sellFish",requestId:randomUUID(),fishId:fish[2].id,expectedPrice:1})).balance,14);
});

test("the fishing journal restores sold and held fish once per cast across receipt pages",emulatorOnly,async t=>{
  const {act,uid}=await createGuest(t,0);
  const state=()=>act({action:"state"});
  const journal=sequence=>act({action:"fishJournal",expectedUid:uid,baseSequence:sequence,reuseBalance:true});
  const sell=fish=>act({action:"sellFish",requestId:randomUUID(),fishId:fish.id,expectedPrice:fish.price});
  await state();
  // Leave a real pair of successful catch and sale receipts in the old account.
  const original=(await catchOne(act)).event.fish;
  await sell(original);

  const value=firestoreValue;
  let sequence=3;
  const allCatches=[original], writes=[];
  const path="projects/"+project+"/databases/(default)/documents/questInventories/"+uid;
  function oldFish(key,speciesId,name,lengthMm,price=1) {
    const fish={id:"0000-legacy-specimen-"+key,speciesId,name,lengthMm,price};
    allCatches.push(fish);
    return fish;
  }
  function receipt(event) {
    const fields=value({sequence:++sequence,at:Date.now(),event}).mapValue.fields;
    writes.push({update:{name:path+"/operations/"+randomUUID(),fields}});
  }
  // The leading single puts the 200th pair either side of the 400-row page boundary.
  receipt({type:"fishSale",fish:oldFish("000","perch","スズキ",700)});
  for(let index=1;index<=201;index++) {
    const fish=index%2 ? oldFish(String(index).padStart(3,"0"),"minnow","メダカ",50)
      : oldFish(String(index).padStart(3,"0"),"goby","ハゼ",200);
    receipt({type:"catch",fish,gearId:null});
    receipt({type:"fishSale",fish});
  }
  const held=oldFish("held","ayu","アユ",230);
  receipt({type:"catch",fish:held,gearId:null});
  const basketOnly=oldFish("basket","char","イワナ",350);
  const bestOnly=oldFish("best","marlin","カジキ",2850,12);
  receipt({type:"fishSale",fish:oldFish("sold-bream","bream","マダイ",250)});
  receipt({type:"fishSale",fish:oldFish("sold-amberjack","amberjack","ブリ",560)});
  receipt({type:"miss",reason:"wrong"});
  const oldFishing={bait:3,xp:allCatches.length+7,fish:[held,basketOnly],best:bestOnly,cast:null,nextCastAt:0};
  writes.push({update:{name:path,fields:{fishing:value(oldFishing),sequence:value(sequence)}},
    updateMask:{fieldPaths:["fishing","sequence"]}});
  const seeded=await fetch(firestoreBase.slice(0,-1)+":commit",{method:"POST",headers:{...adminHeaders,"Content-Type":"application/json"},
    body:JSON.stringify({writes})});
  assert.ok(seeded.ok,await seeded.text());

  const before=await act({action:"state",expectedUid:uid,baseSequence:sequence,reuseBalance:true});
  assert.equal(before.fishing.journalReady,false);
  assert.equal(Object.hasOwn(before,"balance"),false);
  // Before opening the journal, every catchable species occurs only in past receipts.
  const [sold,caught]=await Promise.all([sell(basketOnly),catchOne(act)]);
  assert.equal(sold.event.type,"fishSale");
  const {speciesId,lengthMm}=caught.event.fish;
  assert.equal(before.fishing.journal[speciesId],undefined);
  const previousMax=Math.max(...allCatches.filter(fish=>fish.speciesId===speciesId).map(fish=>fish.lengthMm));
  assert.ok(previousMax>0);
  assert.deepEqual(caught.event.journalMilestone,lengthMm>previousMax?{type:"record",previousLengthMm:previousMax}:null);
  allCatches.push(caught.event.fish);
  const expected={};
  for(const {speciesId,lengthMm} of allCatches) {
    const entry=expected[speciesId]??={count:0,maxLengthMm:0};
    entry.count++;
    entry.maxLengthMm=Math.max(entry.maxLengthMm,lengthMm);
  }
  const currentSequence=Math.max(caught.sequence,sold.sequence);
  const first=await journal(currentSequence);
  assert.equal(Object.hasOwn(first,"balance"),false);
  assert.equal(first.fishing.journalReady,false);
  // Two clients can ask for the next page together.
  await Promise.all([journal(currentSequence),journal(currentSequence)]);
  const completed=await journal(currentSequence);
  assert.equal(completed.fishing.journalReady,true);
  assert.deepEqual(completed.fishing.journal,expected);
  assert.equal(completed.fishing.xp,oldFishing.xp+caught.event.xpGained);
  const afterSale=await sell(held);
  assert.deepEqual(afterSale.fishing.journal,expected);
  assert.deepEqual((await state()).fishing.journal,expected);
  assert.deepEqual((await journal(afterSale.sequence)).fishing.journal,expected);
});

test("only accepting a real town duel refunds unfinished fishing for its participants",emulatorOnly,async t=>{
  const [a,b]=await Promise.all([createGuest(t,0),createGuest(t,0)]);
  const key=()=>randomUUID().replaceAll("-","");
  const api=(player,data)=>player.act(data,true,"questLobbyAction");
  const sidA=key(),sidB=key(),duel=key();
  const db="http://127.0.0.1:9000/questTown/";
  t.after(()=>Promise.all(["sessions/"+sidA,"sessions/"+sidB,"duels/requests/"+duel,"duels/players/"+a.uid,"duels/players/"+b.uid]
    .map(p=>fetch(db+p+".json?ns="+project+"-default-rtdb",{method:"DELETE",headers:adminHeaders}))));
  await Promise.all([api(a,{action:"join",sid:sidA,name:"竿のテストA",x:12,y:5}),
    api(b,{action:"join",sid:sidB,name:"竿のテストB",x:12,y:6})]);
  await Promise.all([a.act({action:"state"}),b.act({action:"state"})]);
  await api(a,{action:"invite",sid:sidA,target:sidB,id:duel});
  const [ca,cb]=await Promise.all([a.act({action:"castLine",spot:1,requestId:key()}),b.act({action:"castLine",spot:2,requestId:key()})]);
  assert.ok(ca.fishing.cast && cb.fishing.cast);
  await api(b,{action:"respond",sid:sidB,id:duel,accept:true});
  await api(b,{action:"respond",sid:sidB,id:duel,accept:true});
  for (const player of [a,b]) {
    const {fishing}=await player.act({action:"state"});
    assert.equal(fishing.cast,null);assert.equal(fishing.bait,3);assert.equal(fishing.xp,0);
  }
});

test("town duels release an offered leviathan but cannot interrupt a committed battle",emulatorOnly,async t=>{
  const [a,b]=await Promise.all([createGuest(t,0),createGuest(t,0)]);
  const key=()=>randomUUID().replaceAll("-","");
  const sa=key(),sb=key(),late=key(),duel=key(),db="http://127.0.0.1:9000/questTown/";
  const endpoint=path=>db+path+".json?ns="+project+"-default-rtdb";
  t.after(()=>Promise.all(["sessions/"+sa,"sessions/"+sb,"sessions/"+late,"duels/requests/"+duel,
    "duels/players/"+a.uid,"duels/players/"+b.uid].map(path=>fetch(endpoint(path),{method:"DELETE",headers:adminHeaders}))));
  const town=(user,data)=>user.act(data,true,"questLobbyAction");
  const join=(user,sid,y)=>town(user,{action:"join",sid,name:"川辺の旅人",x:12,y});
  const invite=()=>town(b,{action:"invite",sid:sb,target:sa,id:duel});
  const readBusy=async sid=>(await (await fetch(endpoint("sessions/"+sid+"/presence/leviathan"),{headers:adminHeaders})).json());
  const initial=await a.act({action:"state"});
  await b.act({action:"state"});
  await join(a,sa,5);await join(b,sb,6);
  const offer=async()=>{
    const encounter={id:key(),phase:"offer",revision:0,startedAt:Date.now()};
    const res=await fetch(a.inventory+"?updateMask.fieldPaths=leviathan",{method:"PATCH",headers:adminHeaders,
      body:JSON.stringify({fields:{leviathan:firestoreValue({wins:0,encounter})}})});
    assert.ok(res.ok);return encounter.id;
  };
  const command=(id,revision,action)=>a.act({action:"leviathanAction",encounterId:id,revision,command:action,expectedUid:a.uid,requestId:key()});
  const first=await offer();
  await invite();
  await command(first,0,"challenge");
  assert.equal(await readBusy(sa),true);
  await join(a,late,5);
  assert.equal(await readBusy(late),true);
  const rejected={code:"FAILED_PRECONDITION"};
  await assert.rejects(town(a,{action:"respond",sid:sa,id:duel,accept:true}),rejected);
  await assert.rejects(invite(),rejected);
  const release=await command(first,1,"release");
  assert.equal(release.adventure.hp,initial.adventure.hp);
  assert.deepEqual(release.gear,initial.gear);
  assert.equal(await readBusy(sa),null);assert.equal(await readBusy(late),null);
  const second=await offer();
  await town(a,{action:"respond",sid:sa,id:duel,accept:true});
  let after=await a.act({action:"state"});
  assert.ok(!after.leviathan?.encounter);assert.equal(after.fishing.bait,initial.fishing.bait);
  await assert.rejects(command(second,0,"challenge"),rejected);
  const third=await offer();
  await town(a,{action:"respond",sid:sa,id:duel,accept:true});
  after=await a.act({action:"state"});
  assert.equal(after.leviathan.encounter.id,third);
  await assert.rejects(command(third,0,"challenge"),rejected);
});

test("AnjuPay shop commits purchases, shield tiers, inventory and retries once per user operation",emulatorOnly,async t=>{
  const {act,uid,inventory}=await createGuest(t,250);
  await assert.rejects(act({action: "state"}, false), {code: "UNAUTHENTICATED"});
  const initial = await act({action: "state"});
  assert.equal(initial.ownerUid, uid);
  assert.equal(initial.balance, 250);
  assert.deepEqual(initial.inventory, {herb: 0, highHerb: 0, antidote: 0, scroll: 0});
  assert.deepEqual(initial.levels, {wood: 0, iron: 0});
  const starter = {shield: {wood: true, iron: false}, weapon: {wood: true, iron: false}};
  assert.deepEqual(initial.owned, starter);
  assert.deepEqual((await act({action: "state", legacyIron: true})).owned, starter);
  assert.equal(initial.prices.herb,5);
  assert.equal(initial.prices.scroll,15);
  assert.equal(initial.prices.kit,10);
  assert.deepEqual(initial.prices.shieldUpgrade,{wood:[20,40,60],iron:[30,60,90]});
  assert.deepEqual(initial.prices.gear,{shield:{wood:0,iron:40},weapon:{wood:0,iron:35}});
  assert.deepEqual(initial.gear.map(g=>g.gearId).sort(),["wood-shield","wood-sword"]);
  const ironUpgrade = {action: "upgrade", shield: "iron", level: 1, expectedCost: 30, requestId: randomUUID()};
  await assert.rejects(act(ironUpgrade), {code: "FAILED_PRECONDITION"});
  const gear = slot => ({action: "buyGear", slot, gear: "iron", requestId: randomUUID()});
  const ironSword = gear("weapon");
  await assert.rejects(act({...ironSword, expectedCost: 0}), {code: "FAILED_PRECONDITION"});
  const swords = await Promise.all([act(ironSword), act(ironSword)]);
  assert.deepEqual(swords.map(r => r.replayed).sort(), [false, true]);
  assert.ok(swords.every(r => r.balance === 215 && r.owned.weapon.iron && !r.owned.shield.iron));
  await assert.rejects(act({...ironSword, slot: "shield"}), {code: "ALREADY_EXISTS"});
  const shields = await Promise.allSettled([act(gear("shield")), act(gear("shield"))]);
  assert.equal(shields.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(shields.find(r => r.status === "rejected").reason.code, "FAILED_PRECONDITION");
  assert.equal((await act(ironUpgrade)).balance, 145);
  const firstUpgrade = {action: "upgrade", shield: "wood", level: 1, requestId: randomUUID()};
  await assert.rejects(act({...firstUpgrade, expectedUid: "old-account"}), {code: "FAILED_PRECONDITION"});
  await assert.rejects(act({...firstUpgrade, expectedCost: 30}), {code: "FAILED_PRECONDITION"});
  const first = await Promise.all([act(firstUpgrade), act(firstUpgrade)]);
  assert.deepEqual(first.map(r => r.replayed).sort(), [false, true]);
  assert.ok(first.every(r => r.balance === 125 && r.levels.wood === 1));
  assert.equal((await act({...firstUpgrade, expectedCost: 29})).replayed, true);
  await assert.rejects(act({...firstUpgrade, shield: "iron"}), {code: "ALREADY_EXISTS"});
  const upgrades = await Promise.allSettled([1, 2].map(() => act({...firstUpgrade, level: 2, requestId: randomUUID()})));
  assert.equal(upgrades.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(upgrades.find(r => r.status === "rejected").reason.code, "FAILED_PRECONDITION");
  assert.equal((await act({...firstUpgrade, level: 3, requestId: randomUUID()})).balance, 25);
  await assert.rejects(act({...firstUpgrade, level: 4, requestId: randomUUID()}), {code: "INVALID_ARGUMENT"});

  const buy = item => ({action: "buy", item, requestId: randomUUID(), expectedUid: uid});
  const scrolls = await Promise.allSettled([0, 1, 2].map(() => act(buy("scroll"))));
  assert.equal(scrolls.filter(r => r.status === "fulfilled").length, 1);
  assert.ok(scrolls.filter(r => r.status === "rejected").every(r => r.reason.code === "FAILED_PRECONDITION"));
  const herb = buy("herb");
  const bought = await Promise.all([act(herb), act(herb)]);
  assert.ok(bought.every(r => r.balance === 5 && r.inventory.herb === 1));
  await assert.rejects(act({action:"use",item:"herb", requestId:randomUUID()}),{code:"FAILED_PRECONDITION"});
  assert.equal((await act(buy("herb"))).balance, 0);
  const progress=await act({action:"startRun",requestId:randomUUID()});
  await seedRunSnapshot(inventory,{...progress.run.snapshot,hp:10});
  const runId=progress.run.id;
  const use = {action:"use", item:"herb", runId, revision:progress.run.revision, requestId:randomUUID()};
  const used = await Promise.all([act(use), act(use)]);
  assert.ok(used.every(r => r.balance === 0 && r.inventory.herb === 1));
  assert.deepEqual(used.map(r => r.replayed).sort(), [false, true]);
  await assert.rejects(act({...use, requestId: randomUUID()}), {code: "FAILED_PRECONDITION"});
  const scrollUses = await Promise.allSettled([0, 1].map(() => act({...use, item:"scroll",revision:used[0].run.revision,requestId:randomUUID()})));
  assert.equal(scrollUses.filter(r => r.status === "fulfilled").length, 1);
  const final = await act({action: "state"});
  assert.deepEqual(final.inventory, {herb: 1, highHerb: 0, antidote: 0, scroll: 0});
  assert.deepEqual(final.levels, {wood: 3, iron: 1});
  assert.deepEqual(final.owned, {shield: {wood: true, iron: true}, weapon: {wood: true, iron: true}});
  await assert.rejects(act(gear("weapon")), {code: "FAILED_PRECONDITION"});
  assert.equal(final.balance, 0);
  const history = await act({action: "get_anju_pay_wallet"}, true, "economyAction");
  assert.equal(history.availableBalance, 0);
  const charges = history.entries.filter(row => row.category === "spend");
  assert.equal(charges.length, 9);
  assert.equal(charges.reduce((sum, row) => sum + row.delta, 0), -250);
  const forge = charges.filter(row => row.kind === "quest_shield_upgrade");
  assert.deepEqual(forge.filter(row => row.details.questItem === "wood").map(row => row.details.shieldLevel).sort(), [1, 2, 3]);
  assert.equal(forge.find(row => row.details.questItem === "iron").delta, -30);
  assert.deepEqual(charges.filter(row => row.kind === "quest_gear_purchase").map(row => row.details.questItem).sort(), ["iron", "ironSword"]);
  assert.deepEqual(charges.filter(row => row.kind === "quest_item_purchase")
    .map(row => row.details.questItem).sort(), ["herb", "herb", "scroll"]);

  // Restore this test account's v1 document and an old 30-Pay wood receipt.
  // Retrying that completed order under the new 20-Pay price must cost nothing.
  const integer = n => ({integerValue: String(n)});
  const oldSave = {levels: {mapValue: {fields: {wood: integer(1), iron: integer(2)}}},
    inventory: {mapValue: {fields: {herb: integer(4), scroll: integer(0)}}}};
  const legacyOrder = {action: "upgrade", shield: "wood", level: 1, expectedCost: 30, requestId: randomUUID()};
  const write = async (path, fields) => assert.ok((await fetch(path, {
    method: "PATCH", headers: {...adminHeaders, "Content-Type": "application/json"}, body: JSON.stringify({fields}),
  })).ok);
  await write(inventory, oldSave);
  await write(inventory + "/operations/" + legacyOrder.requestId, {action: {stringValue: "upgrade"},
    target: {stringValue: "wood"}, level: integer(1), cost: integer(30)});
  const restored = await act(legacyOrder);
  assert.equal(restored.replayed, true);
  assert.equal(restored.balance, 0);
  assert.deepEqual(restored.levels, {wood: 1, iron: 2});
  assert.equal(restored.inventory.herb, 4);
  assert.deepEqual(restored.owned.shield, {wood: true, iron: true});
  assert.equal(restored.owned.weapon.iron, false);
  assert.deepEqual((await act({action: "state"})).owned, restored.owned);
  assert.equal((await act({action: "get_anju_pay_wallet"}, true, "economyAction")).entries.filter(row => row.category === "spend").length, 9);
});

test("expedition restores, extracts, upgrades, loses all gear and permits exactly one recovery per wipe",emulatorOnly,async t=>{
  const {act,inventory,uid}=await createGuest(t,105);
  const core=await import("../quest-engine/game-core.mjs");
  const catalog=await import("../quest-engine/gear-catalog.mjs");
  let view=await act({action:"state"});
  const catchBeforeRun=await catchOne(act);
  const {speciesId,lengthMm}=catchBeforeRun.event.fish;
  const journalBeforeRun={[speciesId]:{count:1,maxLengthMm:lengthMm}};
  assert.deepEqual(catchBeforeRun.fishing.journal,journalBeforeRun);
  const doAction=async (action,fields={})=>view=await act({action,requestId:randomUUID(),...fields});
  const runFields=()=>({runId:view.run.id,revision:view.run.revision});
  const turn=command=>doAction("runTurn",{...runFields(),command});
  async function go(place,coordinates) {
    const game=restoreGame(core,view), target=coordinates || game.dungeon[place];
    const neighbors=[[1,0,"left"],[-1,0,"right"],[0,1,"up"],[0,-1,"down"]];
    const next=neighbors.find(([dx,dy])=>core.isWalkable(game,target.x+dx,target.y+dy));
    assert.ok(next);
    const [dx,dy,facing]=next;
    game.player={x:target.x+dx,y:target.y+dy,facing};
    await seedRunSnapshot(inventory,core.serializeExpedition(game));
    if(place==="chest" && game.dungeon.chest && !core.visibleDungeonChest(game)) {
      await turn({type:"step",direction:facing});
      assert.equal(view.event.type,"discoverChest");
    }
    await turn(place==="chest"?{type:"chest",x:target.x,y:target.y}:{type:"step",direction:facing});
  }
  async function wipe() {
    const {before,command}=encounterApproach(core,view);
    await seedRunSnapshot(inventory,{...before,hp:1});
    await turn(command);
    assert.equal(view.event.type,"encounter");
    for(let i=0;i<12 && view.run;i++)await turn({type:"battle",action:"guard"});
    assert.equal(view.lastOutcome.kind,"lost");
    assert.equal(view.run,null);
    assert.deepEqual(view.gear,[]);
    assert.deepEqual(view.equipped,{weapon:null,shield:null});
    assert.deepEqual((await act({action:"state"})).fishing.journal,journalBeforeRun);
  }
  const rejected={code:"FAILED_PRECONDITION"};
  const starter=structuredClone(view.equipped);
  await doAction("buy",{item:"herb"});
  await doAction("buy",{item:"scroll"});
  await doAction("startRun");
  const stale=runFields();
  await turn({type:"chest",x:0,y:0});
  assert.equal(view.event,null);
  assert.deepEqual(view.run.finds,[]);
  await assert.rejects(act({action:"runTurn",requestId:randomUUID(),...stale,command:{type:"interact"}}),rejected);
  async function seedFloor(floorSeed,floor=1) {
    const game=reachedFloor(core,view,floorSeed,floor);
    await seedRunSnapshot(inventory,core.serializeExpedition(game));
    view=await act({action:"state"});
  }
  // This seed used to have a chest at (15,11). Trying the command while
  // standing beside that niche on a new run must not create a reward.
  await seedFloor(1);
  assert.equal(restoreGame(core,view).dungeon.chest,null);
  await go("chest",{x:15,y:11});
  assert.equal(view.event,null);
  assert.deepEqual(view.run.finds,[]);
  assert.equal(view.gear.length,2);
  // Both three-slot drain builds come from reaching B30 via the B29 stairs.
  await seedFloor(36552,29);
  await go("down");
  assert.equal(view.run.snapshot.floor,30);
  await go("chest");
  const find=view.gear.find(g=>g.id===view.event.loot.itemId), slot=catalog.GEAR_CATALOG[find.gearId].slot;
  assert.equal(find.foundFloor,30);
  assert.deepEqual(find.abilities.map(a=>a.id).sort(),["lifeSteal","multiHit","multiHit"]);
  assert.deepEqual(find.abilities,view.event.loot.abilities);
  assert.equal(view.gear.length,3);
  const sellFind=()=>act({action:"sellGear",requestId:randomUUID(),itemId:find.id,
    expectedPrice:8});
  await assert.rejects(sellFind(),rejected);
  const revisited=await act({action:"state"});
  assert.deepEqual(revisited.run,view.run);
  assert.deepEqual(revisited.gear.find(g=>g.id===find.id),find);
  await assert.rejects(act({action:"upgradeGear",itemId:find.id,level:1,requestId:randomUUID()}),rejected);
  await doAction("equipGear",{itemId:find.id,...runFields()});
  assert.equal(view.equipped[slot],find.id);
  await doAction("use",{item:"scroll",...runFields()});
  assert.equal(view.lastOutcome.kind,"safe");
  assert.equal(view.lastOutcome.count,1);
  assert.equal(view.adventure.checkpointFloor,30);
  await assert.rejects(sellFind(),rejected);
  const price=view.prices.instanceUpgrade[find.gearId][0];
  await doAction("upgradeGear",{itemId:find.id,level:1,expectedCost:price});
  assert.equal(view.gear.find(g=>g.id===find.id).foundFloor,30);
  // On a direct B30 start, even a command beside the usual coffer gets no loot.
  await doAction("startRun",{floor:30});
  assert.equal(restoreGame(core,view).dungeon.chest,null);
  await go("chest",core.generateDungeon(view.run.snapshot.seed,30).chest);
  assert.equal(view.event,null);
  assert.deepEqual(view.run.finds,[]);
  assert.equal(view.gear.length,3);
  await go("up");
  assert.equal(view.lastOutcome.count,0);
  await doAction("startRun");
  assert.equal(view.equipped[slot],find.id);
  assert.equal(view.gear.find(g=>g.id===find.id).level,1);
  assert.deepEqual(view.gear.find(g=>g.id===find.id).abilities,find.abilities);
  await doAction("equipGear",{itemId:starter[slot],...runFields()});
  await seedFloor(26598,29);
  await go("down");
  await go("chest");
  assert.deepEqual(view.event.loot.abilities.map(a=>a.id).sort(),["lifeSteal","lifeSteal","multiHit"]);
  const remaining=view.balance;
  await wipe();
  assert.ok(view.lastOutcome.count>=4);
  assert.equal(view.balance,remaining);
  assert.equal(view.inventory.herb,1);
  const lossId=view.recovery.lossId;
  const reuse=()=>({reuseBalance:true,expectedUid:uid,baseSequence:view.sequence});
  await assert.rejects(act({action:"help",lossId,step:1,requestId:randomUUID(),...reuse()}),rejected);
  await assert.rejects(act({action:"equipGear",itemId:find.id,requestId:randomUUID()}),rejected);
  await assert.rejects(act({action:"startRun",requestId:randomUUID()}),rejected);
  const paid={action:"buyKit",lossId,expectedCost:10,requestId:randomUUID(),...reuse()};
  const kits=await Promise.all([act(paid),act(paid)]);
  assert.deepEqual(kits.map(v=>v.replayed).sort(),[false,true]);
  view=kits[1];
  assert.equal(view.balance,remaining-10);
  assert.deepEqual(view.gear.map(g=>g.gearId).sort(),["wood-shield","wood-sword"]);
  while (view.balance>5) await doAction("buy",{item:"herb"});
  await assert.rejects(act({action:"help",lossId,step:1,requestId:randomUUID()}),rejected);
  await doAction("startRun");
  await wipe();
  const nextLoss=view.recovery.lossId;
  assert.notEqual(nextLoss,lossId);
  assert.equal(view.balance,5);
  await assert.rejects(act({action:"buyKit",lossId:nextLoss,expectedCost:10,requestId:randomUUID()}),rejected);
  await assert.rejects(act({action:"help",lossId:nextLoss,step:1,requestId:randomUUID()}),rejected);
  assert.equal((await act({action:"state"})).balance,5);
  await doAction("buy",{item:"herb"});
  assert.equal(view.balance,0);
  await assert.rejects(act({action:"help",lossId,step:1,requestId:randomUUID()}),rejected);
  await assert.rejects(act({action:"help",lossId:nextLoss,step:3,requestId:randomUUID()}),rejected);
  await doAction("help",{lossId:nextLoss,step:1,...reuse()});
  assert.equal(view.balance,0);
  assert.equal((await act({action:"state",legacyIron:true})).recovery.work,1);
  await doAction("help",{lossId:nextLoss,step:2});
  const ended=await Promise.allSettled([0,1].map(()=>act({action:"help",lossId:nextLoss,step:3,requestId:randomUUID()})));
  assert.equal(ended.filter(x=>x.status==="fulfilled").length,1);
  view=await act({action:"state"});
  assert.equal(view.balance,0);
  assert.equal(view.recovery,null);
  assert.equal(view.gear.length,2);
  assert.ok(view.gear.every(g=>g.level===0 && !Object.values(starter).includes(g.id)));
  assert.deepEqual((await act(paid)).gear,view.gear);
  await doAction("startRun");
  assert.ok(view.run);
});

test("battle victories persist once, safe returns unlock departure floors and death retains the level",emulatorOnly,async t=>{
  const {act,inventory}=await createGuest(t,15);
  const core=await import("../quest-engine/game-core.mjs");
  const state=()=>act({action:"state"});
  const request=(action,fields={})=>({action,requestId:randomUUID(),...fields});
  const rejected={code:"FAILED_PRECONDITION"};
  let view=await state();
  const startedAt=view.adventure.startedAt;
  assert.ok(Number.isSafeInteger(startedAt) && Math.abs(Date.now()-startedAt)<30000);
  assert.deepEqual(view.adventure,{grade:0,xp:0,checkpointFloor:1,startedAt,hp:20});
  const startXp=core.adventureProgress(0).nextLevelXp-1;
  const setup=await fetch(inventory+"?updateMask.fieldPaths=adventure.xp",{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
    body:JSON.stringify({fields:{adventure:firestoreValue({xp:startXp})}})});
  assert.ok(setup.ok,await setup.text());
  await assert.rejects(act(request("startRun",{floor:10})),rejected);
  await assert.rejects(act(request("startRun",{floor:9})),{code:"INVALID_ARGUMENT"});
  await act(request("buy",{item:"scroll"}));
  view=await act(request("startRun"));
  const current=()=>({runId:view.run.id,revision:view.run.revision});
  const turn=command=>request("runTurn",{...current(),command});
  const {before,command}=encounterApproach(core,view);
  before.stepsToEncounter=23;
  await seedRunSnapshot(inventory,before);
  const back=command.direction==="left"?"right":"left";
  const directions=Array.from({length:23},(_,i)=>i%2?back:command.direction);
  const encounterWalk=turn({type:"walk",directions});
  const walks=await Promise.all([act(encounterWalk),act(encounterWalk)]);
  assert.deepEqual(walks.map(result=>result.replayed).sort(),[false,true]);
  assert.deepEqual(walks[0].run,walks[1].run);
  assert.equal(walks[0].run.revision,view.run.revision+1);
  assert.equal(walks[0].sequence,view.sequence+1);
  await assert.rejects(act({...encounterWalk,command:{type:"walk",directions:["up"]}}),{code:"ALREADY_EXISTS"});
  await assert.rejects(act({...encounterWalk,requestId:randomUUID()}),rejected);
  view=walks[0];
  assert.equal(view.event.type,"encounter");
  assert.deepEqual((await state()).run.snapshot.battle,view.run.snapshot.battle);
  await assert.rejects(act(request("use",{...current(),item:"scroll"})),rejected);
  await assert.rejects(act(request("equipGear",{...current(),itemId:view.equipped.shield})),rejected);
  await assert.rejects(act(turn({type:"step",direction:"right"})),rejected);
  assert.equal((await state()).inventory.scroll,1);
  for(let i=0;i<10 && view.run.snapshot.battle;i++) {
    const command=turn({type:"battle",action:"attack"});
    const pair=await Promise.all([act(command),act(command)]);
    assert.deepEqual(pair.map(result=>result.replayed).sort(),[false,true]);
    assert.deepEqual(pair[0].event,pair[1].event);
    assert.deepEqual(pair[0].adventure,pair[1].adventure);
    view=pair[0];
  }
  assert.equal(view.event.outcome,"victory");
  const earned=view.adventure.xp;
  assert.equal(earned,startXp+view.event.xpGain);
  assert.equal(core.adventureProgress(earned).level,2);
  assert.equal((await state()).adventure.xp,earned);

  // Place this guest at the 10F milestone; the previous safe return is still 1F.
  const deep=reachedFloor(core,view,41,10);
  deep.hp=7;
  await seedRunSnapshot(inventory,core.serializeExpedition(deep));
  view=await state();
  assert.equal(view.adventure.checkpointFloor,1);
  assert.ok(restoreGame(core,view).dungeon.chest);
  view=await act(request("use",{...current(),item:"scroll"}));
  assert.equal(view.lastOutcome.kind,"safe");
  assert.deepEqual(view.adventure,{grade:0,xp:earned,checkpointFloor:10,startedAt,hp:7});
  assert.equal((await act({action:"guild"})).guildDaily.quests.dungeon.progress,1);
  view=await act(request("startRun",{floor:10}));
  assert.equal(view.run.snapshot.floor,10);
  assert.equal(restoreGame(core,view).dungeon.chest,null);
  assert.equal(view.run.snapshot.xp,earned);
  assert.equal(view.run.snapshot.hp,7);

  // Reaching a deeper milestone and falling there must not unlock it.
  const deeper=reachedFloor(core,view,72,20);
  view.run.snapshot=core.serializeExpedition(deeper);
  const approach=encounterApproach(core,view);
  await seedRunSnapshot(inventory,{...approach.before,hp:1});
  view=await act(turn(approach.command));
  assert.equal(view.run.peakFloor,20);
  view=await act(turn({type:"battle",action:"guard"}));
  assert.equal(view.lastOutcome.kind,"lost");
  assert.deepEqual(view.gear,[]);
  assert.deepEqual((await state()).adventure,{grade:0,xp:earned,checkpointFloor:10,startedAt,hp:1});
  for(const step of [1,2,3])view=await act(request("help",{lossId:view.recovery.lossId,step}));
  await assert.rejects(act(request("startRun",{floor:20})),rejected);
  view=await act(request("startRun",{floor:10}));
  assert.equal(core.adventureProgress(view.run.snapshot.xp).level,2);
});

test("removing a shield keeps the item and spent HP, respects run revisions and replays once",emulatorOnly,async t=>{
  const {act,inventory}=await createGuest(t,15);
  const request=(action,fields={})=>({action,requestId:randomUUID(),...fields});
  const precondition={code:"FAILED_PRECONDITION"};
  let view=await act({action:"state"});
  const shield={id:"health-shield",gearId:"drake-scale",level:0,abilities:[{id:"maxHp",value:12},{id:"maxHpPercent",value:9}]};
  const gear=[...view.gear,shield];
  const setup=await fetch(inventory+"?updateMask.fieldPaths=gear",{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
    body:JSON.stringify({fields:{gear:firestoreValue(gear)}})});
  assert.ok(setup.ok,await setup.text());
  const remove=(fields={})=>request("unequipShield",{itemId:shield.id,...fields});
  const equip=(fields={})=>request("equipGear",{itemId:shield.id,...fields});
  await assert.rejects(act(remove(),false),{code:"UNAUTHENTICATED"});
  await assert.rejects(act(remove({itemId:""})),{code:"INVALID_ARGUMENT"});
  await assert.rejects(act(remove()),precondition);
  await assert.rejects(act(remove({itemId:view.equipped.weapon})),precondition);
  await act(equip());
  view=await act(request("restInn",{expectedCost:view.prices.inn}));
  assert.equal(view.adventure.hp,33);
  const drop=remove();
  const results=await Promise.all([act(drop),act(drop)]);
  assert.deepEqual(results.map(v=>v.replayed).sort(),[false,true]);
  view=await act({action:"state"});
  assert.equal(view.adventure.hp,20);
  assert.equal(view.equipped.shield,null);
  assert.deepEqual(view.gear,gear);
  await assert.rejects(act(request("startRun")),precondition);
  await act(equip());
  assert.equal((await act(drop)).equipped.shield,shield.id);
  view=await act(request("startRun"));
  const turn={runId:view.run.id,revision:view.run.revision};
  assert.equal(view.run.snapshot.hp,20);
  await assert.rejects(act(remove()),precondition);
  view=await act(remove(turn));
  assert.equal(view.run.revision,turn.revision+1);
  assert.equal(view.equipped.shield,null);
  await assert.rejects(act(equip(turn)),precondition);
  view=await act(equip({...turn,revision:view.run.revision}));
  assert.equal(view.run.snapshot.hp,20);
  const core=await import("../quest-engine/game-core.mjs");
  const {before,command}=encounterApproach(core,view);
  await seedRunSnapshot(inventory,before);
  view=await act(request("runTurn",{...turn,revision:view.run.revision,command}));
  assert.ok(view.run.snapshot.battle);
  await assert.rejects(act(remove({...turn,revision:view.run.revision})),precondition);
  assert.equal((await act({action:"state"})).equipped.shield,shield.id);
});

test("injuries survive stairs, reload and gear swaps; town herbs and inn stays settle once",emulatorOnly,async t=>{
  const {act,inventory}=await createGuest(t,23);
  const order=(action,fields={})=>({action,requestId:randomUUID(),...fields});
  const rejected={code:"FAILED_PRECONDITION"};
  const state=()=>act({action:"state"});
  let view=await state();
  assert.equal(view.adventure.hp,20);
  assert.equal(view.prices.inn,3*view.prices.herb);
  assert.equal(view.prices.inn,15);
  await assert.rejects(act(order("restInn",{expectedCost:15})),rejected);
  await act(order("buy",{item:"herb",expectedCost:5}));
  view=await act(order("startRun"));
  await assert.rejects(act(order("restInn",{expectedCost:15})),rejected);
  async function returnInjured(hp) {
    await seedRunSnapshot(inventory,{...view.run.snapshot,hp});
    view=await act(order("runTurn",{runId:view.run.id,revision:view.run.revision,command:{type:"interact"}}));
    assert.equal(view.event.type,"return");
    assert.equal(view.adventure.hp,hp);
    assert.equal((await state()).adventure.hp,hp);
  }
  await returnInjured(2);
  await act(order("equipGear",{itemId:view.equipped.shield}));
  assert.equal((await state()).adventure.hp,2);
  await assert.rejects(act(order("use",{item:"scroll"})),rejected);
  const herb=order("use",{item:"herb"});
  const uses=await Promise.all([act(herb),act(herb)]);
  assert.deepEqual(uses.map(r=>r.replayed).sort(),[false,true]);
  assert.ok(uses.every(r=>r.adventure.hp===12 && r.inventory.herb===0));
  await assert.rejects(act(order("restInn",{expectedCost:0})),rejected);
  await assert.rejects(act(order("restInn",{expectedCost:5})),rejected);
  const paid=order("restInn",{expectedCost:15});
  const stays=await Promise.all([act(paid),act(paid)]);
  assert.deepEqual(stays.map(r=>r.replayed).sort(),[false,true]);
  assert.ok(stays.every(r=>r.adventure.hp===20 && r.balance===3));
  assert.deepEqual(stays[0].event,{type:"inn",cost:15,amount:8});
  view=await act(order("startRun"));
  await returnInjured(10);
  view=await act(order("restInn",{expectedCost:3}));
  assert.equal(view.balance,0);
  view=await act(order("startRun"));
  await returnInjured(1);
  view=await act(order("restInn",{expectedCost:0}));
  assert.equal(view.balance,0);
  assert.equal(view.adventure.hp,20);
  const history=await act({action:"get_anju_pay_wallet"},true,"economyAction");
  assert.deepEqual(history.entries.filter(e=>e.kind==="quest_inn_stay").map(e=>e.delta).sort((a,b)=>a-b),[-15,-3]);
  assert.equal((await act(paid)).balance,0);
});

test("an existing quest keeps its Firestore start date and retries an old 100 Pay sale without paying twice",emulatorOnly,async t=>{
  const {act,inventory}=await createGuest(t,100);
  const {fingerprint}=require("../quest-expedition");
  await act({action:"state"});
  const old=await (await fetch(inventory,{headers:adminHeaders})).json();
  const adventure={xp:0,checkpointFloor:1};
  const seeded=await fetch(inventory+"?updateMask.fieldPaths=adventure&updateMask.fieldPaths=sequence",{method:"PATCH",
    headers:{...adminHeaders,"Content-Type":"application/json"},
    body:JSON.stringify({fields:{adventure:firestoreValue(adventure),sequence:firestoreValue(1)}})});
  assert.ok(seeded.ok,await seeded.text());
  const migrated=await act({action:"state",startedAt:0});
  assert.equal(migrated.adventure.startedAt,Date.parse(old.createTime));
  const saved=await (await fetch(inventory,{headers:adminHeaders})).json();
  assert.equal(Number(saved.fields.adventure.mapValue.fields.startedAt.integerValue),migrated.adventure.startedAt);
  assert.equal(migrated.gearSale.remaining,15);
  const requestId=randomUUID();
  const order={action:"sellGear",itemId:"find-old-dawn-brand",expectedPrice:100,expectedLevel:0};
  const event={type:"sale",itemId:order.itemId,gearId:"dawn-brand",level:0,price:100};
  const receipt={fingerprint:fingerprint(order),sequence:migrated.sequence,event,at:migrated.adventure.startedAt};
  const written=await fetch(inventory+"/operations/"+requestId,{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
    body:JSON.stringify({fields:firestoreValue(receipt).mapValue.fields})});
  assert.ok(written.ok,await written.text());
  const prior=await act({...order,requestId});
  assert.equal(prior.replayed,true);
  assert.deepEqual(prior.event,event);
  assert.equal(prior.balance,100);
  assert.equal(prior.sequence,migrated.sequence);
  assert.equal(prior.gearSale.remaining,15);
  const history=await act({action:"get_anju_pay_wallet"},true,"economyAction");
  assert.equal(history.entries.filter(entry=>entry.kind==="quest_gear_sale").length,0);
  await assert.rejects(act({...order,expectedPrice:8,requestId}),{code:"ALREADY_EXISTS"});
});

test("the smith buys on day one, enforces the daily ordinary budget and pays deep quotes exactly once",emulatorOnly,async t=>{
  const {act,inventory,wallet,legacy}=await createGuest(t,35);
  const {GEAR_CATALOG}=await import("../quest-engine/gear-catalog.mjs");
  const {adventureProgress}=await import("../quest-engine/game-core.mjs");
  const {ANJU_PAY_MAX_BALANCE}=require("../anju-pay-ledger");
  const initial=await act({action:"state"});
  assert.equal(initial.prices.sellGear,undefined);
  assert.equal(initial.gearSale.limit,15);
  assert.equal(initial.gearSale.remaining,15);
  assert.deepEqual(initial.gearSale.deepTiers,[50,70,90]);
  const bought=await act({action:"buyGear",slot:"weapon",gear:"iron",expectedCost:35,requestId:randomUUID()});
  assert.equal(bought.balance,0);
  const rejected={code:"FAILED_PRECONDITION"};
  const state=()=>act({action:"state"});
  const sell=(item,expectedPrice)=>({
    action:"sellGear",itemId:item.id,expectedPrice,requestId:randomUUID(),
  });
  const equip=itemId=>act({action:"equipGear",itemId,requestId:randomUUID()});
  const entry=(gearId,level,foundFloor)=>({id:"find-"+randomUUID().replaceAll("-","")+"-"+gearId,gearId,level,
    ...(foundFloor===undefined?{}:{foundFloor})});
  const drainSword={...entry("star-ring",0,90),abilities:[
    {id:"multiHit",value:25},{id:"lifeSteal",value:8},{id:"lifeSteal",value:12},
  ]};
  const relics=[entry("bronze-edge",3),entry("silver-wing",1,69),entry("ember-brand",2,70),drainSword];
  const payouts=[1,2,6,16];
  const duplicate=entry("bronze-edge",0,90), shallow=entry("dawn-brand",2,49);
  const fishing=entry("pearl-shield",0);
  const keep=[duplicate,shallow,fishing];
  const allGear=[...bought.gear,...relics,...keep];
  async function patchField(doc,key,value) {
    const url=new URL(doc);
    url.searchParams.set("updateMask.fieldPaths",key);
    const response=await fetch(url,{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
      body:JSON.stringify({fields:{[key]:value}})});
    assert.ok(response.ok,await response.text());
  }
  // Seed this guest's returned drops so the test exercises all rarity tiers on every run.
  await patchField(inventory,"gear",firestoreValue(allGear));
  let xp=0;
  while(adventureProgress(xp).level<90)xp=adventureProgress(xp).nextLevelXp;
  const start=initial.adventure.startedAt;
  const freshView=await state();
  assert.equal(freshView.gearSale.quotes[drainSword.id],3);
  await assert.rejects(act({...sell(drainSword,16),foundFloor:90,xp,checkpointFloor:90,startedAt:0}),rejected);
  for(const item of [shallow,fishing])await assert.rejects(act({...sell(item,16),foundFloor:90}),rejected);
  await patchField(inventory,"adventure",firestoreValue({startedAt:start,xp,checkpointFloor:90}));
  const open=await state();
  const expectedQuotes=Object.fromEntries(relics.map((item,i)=>[item.id,payouts[i]]));
  expectedQuotes[duplicate.id]=2;expectedQuotes[shallow.id]=3;
  assert.deepEqual(open.gearSale.quotes,expectedQuotes);
  assert.deepEqual(open.gearSale.ordinaryQuotes,{[shallow.id]:3});
  await equip(duplicate.id);
  await assert.rejects(act(sell(duplicate,2)),rejected);
  for (const base of bought.gear.filter(item=>item.gearId.endsWith("-sword"))) {
    await assert.rejects(act(sell(base,5)),rejected);
  }
  const order=sell(relics[0],payouts[0]);
  const other=await createGuest(t,0);
  await assert.rejects(other.act(order),rejected);
  const beginner=await other.act({action:"state"});
  assert.equal(beginner.balance,0);
  const ordinaryFinds=Array.from({length:7},()=>entry("dawn-brand",0,10));
  await patchField(other.inventory,"gear",firestoreValue([...beginner.gear,...ordinaryFinds]));
  const orders=ordinaryFinds.map(item=>sell(item,3));
  const buybacks=await Promise.allSettled(orders.map(order=>other.act(order)));
  assert.equal(buybacks.filter(result=>result.status==="fulfilled").length,5);
  const capped=await other.act({action:"state"});
  assert.equal(capped.balance,15);
  assert.equal(capped.gearSale.remaining,0);
  assert.equal(capped.gear.length,beginner.gear.length+2);
  assert.equal(Object.keys(capped.gearSale.ordinaryQuotes).length,2);
  assert.deepEqual(capped.gearSale.quotes,{});
  const firstOrder=orders[buybacks.findIndex(result=>result.status==="fulfilled")];
  const replay=await other.act(firstOrder);
  assert.equal(replay.replayed,true);
  assert.equal(replay.balance,15);
  assert.equal(replay.gearSale.remaining,0);
  await assert.rejects(act({...order,itemId:"unowned-gear-instance"}),rejected);
  await assert.rejects(act({...order,expectedPrice:6}),rejected);
  await assert.rejects(act({...order,expectedLevel:2}),rejected);
  for(const expectedPrice of [undefined,0,-5,5.5,"5"]) {
    await assert.rejects(act({...order,expectedPrice}),{code:"INVALID_ARGUMENT"});
  }
  await patchField(wallet,"reservedIncoming",{integerValue:String(ANJU_PAY_MAX_BALANCE)});
  await assert.rejects(act(order),rejected);
  const unsold=await state();
  assert.equal(unsold.balance,0);
  assert.deepEqual(unsold.gear,allGear);
  assert.equal((await fetch(inventory+"/operations/"+order.requestId,{headers:adminHeaders})).status,404);
  await patchField(wallet,"reservedIncoming",{integerValue:"0"});

  const retries=await Promise.all([act(order),act(order)]);
  assert.deepEqual(retries.map(result=>result.replayed).sort(),[false,true]);
  for(const response of retries) {
    assert.equal(response.balance,payouts[0]);
    assert.equal(response.gear.some(g=>g.id===relics[0].id),false);
    assert.deepEqual(response.gear.find(g=>g.id===duplicate.id),duplicate);
    assert.equal(response.equipped.weapon,duplicate.id);
  }
  await assert.rejects(act({...order,expectedPrice:15}),{code:"ALREADY_EXISTS"});
  await assert.rejects(act({...order,itemId:duplicate.id}),{code:"ALREADY_EXISTS"});
  const competing=await Promise.allSettled([act(sell(relics[1],payouts[1])),act(sell(relics[1],payouts[1]))]);
  assert.equal(competing.filter(row=>row.status==="fulfilled").length,1);
  const losingAttempt=competing.find(row=>row.status==="rejected").reason;
  assert.equal(losingAttempt.code,rejected.code,losingAttempt.stack);
  await act(sell(relics[2],payouts[2]));
  await act(sell(relics[3],payouts[3]));
  const final=await act(order); // Replay after three more sales must report the current inventory and balance.
  assert.equal(final.replayed,true);
  const totalPaid=payouts.reduce((sum,n)=>sum+n,0);
  assert.equal(final.balance,totalPaid);
  assert.deepEqual(final.gear,[...bought.gear,...keep]);
  assert.equal(final.equipped.weapon,duplicate.id);
  assert.deepEqual((await state()).gear,final.gear);
  assert.equal((await (await fetch(legacy,{headers:adminHeaders})).json()).points,totalPaid);
  const history=await act({action:"get_anju_pay_wallet"},true,"economyAction");
  assert.equal(history.availableBalance,totalPaid);
  const sales=history.entries.filter(row=>row.kind==="quest_gear_sale").sort((a,b)=>a.sequence-b.sequence);
  assert.equal(sales.length,4);
  let total=0;
  for(const [i,row] of sales.entries()) {
    const design=GEAR_CATALOG[relics[i].gearId];
    const price=payouts[i];
    assert.equal(row.category,"earn");
    assert.equal(row.delta,price);
    assert.equal(row.nominalAmount,price);
    assert.equal(row.balanceBefore,total);
    total+=price;
    assert.equal(row.balanceAfter,total);
    assert.equal(row.components.reduce((sum,c)=>sum+c.delta,0),price);
    assert.equal(row.details.mode,"quest");
    assert.equal(row.details.questItem,design.id);
    assert.equal(row.details.questGearName,design.name);
    assert.equal(row.details.questGearRank,design.rank);
  }
});

test("guild daily claims settle once across concurrent reports, survive replay and never pay more than actual purchases",emulatorOnly,async t=>{
  const {act,inventory,legacy}=await createGuest(t,1000);
  const order=(action,data={})=>({action,requestId:randomUUID(),...data});
  const guild=()=>act({action:"guild"});
  const first=await guild(),day=first.guildDaily.day;
  assert.equal(first.guildDaily.quests.fishing.progress,0);
  assert.equal(first.guildDaily.quests.dungeon.spent,0);
  assert.equal((await act({action:"state"})).guildDaily,undefined);
  const fishingClaim=order("claimDaily",{quest:"fishing",day,expectedReward:5});
  await assert.rejects(act({...fishingClaim,progress:100,spent:500}),{code:"FAILED_PRECONDITION"});
  // Prepare an already-active angler one catch away from completion. The
  // final catch, expenses, receipts and both AnjuPay payments use the callable.
  const url=new URL(inventory);url.searchParams.set("updateMask.fieldPaths","guildDaily");
  const restored={day,starterClaimed:false,
    fishing:{progress:9,spent:0,claimed:false},dungeon:{progress:3,spent:0,claimed:false}};
  const seeded=await fetch(url,{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
    body:JSON.stringify({fields:{guildDaily:firestoreValue(restored)}})});
  assert.ok(seeded.ok);
  await assert.rejects(act(order("claimDaily",{day,quest:"dungeon",expectedReward:5})),{code:"FAILED_PRECONDITION"});
  await act(order("buyBait",{quantity:5,expectedCost:5}));await act(order("buy",{item:"herb"}));
  await catchOne(act);
  await assert.rejects(act({...fishingClaim,expectedReward:30}),{code:"FAILED_PRECONDITION"});
  await assert.rejects(act({...fishingClaim,day:"2000-01-01"}),{code:"FAILED_PRECONDITION"});
  const competing=[fishingClaim,{...fishingClaim,requestId:randomUUID()}];
  const replies=await Promise.allSettled(competing.map(cmd=>act(cmd)));
  const winner=replies.findIndex(r=>r.status==="fulfilled");
  assert.ok(winner>=0 && replies[1-winner].reason?.code==="FAILED_PRECONDITION");
  assert.equal(replies[winner].value.balance,995);
  const replay=await act(competing[winner]);
  assert.ok(replay.replayed);assert.equal(replay.guildDaily.quests.fishing.claimed,true);
  await act(order("buyBait",{quantity:1,expectedCost:1}));
  assert.equal((await guild()).guildDaily.quests.fishing.payable,5);
  const dungeonClaim=order("claimDaily",{day,quest:"dungeon",expectedReward:5});
  const paid=await act(dungeonClaim);
  assert.equal(paid.balance,999);
  assert.equal(paid.guildDaily.quests.dungeon.claimed,true);
  assert.equal((await (await fetch(legacy,{headers:adminHeaders})).json()).points,999);
  const wallet=await act({action:"get_anju_pay_wallet"},true,"economyAction");
  assert.deepEqual(wallet.entries.filter(e=>e.kind.startsWith("quest_daily_")).map(e=>[e.kind,e.delta]).sort(),
    [["quest_daily_dungeon",5],["quest_daily_fishing",5]]);
  await act(order("startRun"));
  const away=await guild();
  assert.ok(away.run);assert.equal(away.guildDaily,undefined);assert.equal(away.guildStorage,undefined);
  await assert.rejects(act({...dungeonClaim,requestId:randomUUID()}),{code:"FAILED_PRECONDITION"});
});

test("guild proof supplies use only the owner's completed daily crown run and grant the items once",emulatorOnly,async t=>{
  const {act,uid}=await createGuest(t,0);
  const guild=()=>act({action:"guild",expectedUid:uid});
  const initial=await guild(),day=initial.guildDaily.day;
  const runRef=owner=>firestoreBase+"serverRankingProfiles/"+owner+"/crownRuns/daily_"+day;
  const other="guild-proof-"+randomUUID();
  t.after(()=>Promise.all([uid,other].map(owner=>fetch(runRef(owner),{method:"DELETE",headers:adminHeaders}))));
  async function report(owner,count) {
    const run={period:"daily",key:day,matchCount:count,status:count===3?"complete":"active",
      wins:0,losses:count,draws:0};
    const response=await fetch(runRef(owner),{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
      body:JSON.stringify({fields:firestoreValue(run).mapValue.fields})});
    assert.ok(response.ok);
  }
  const order={action:"claimProofSupplies",day,expectedUid:uid,requestId:randomUUID()};
  assert.equal(initial.guildDaily.proof.progress,0);
  await report(other,3);
  await assert.rejects(act({...order,expectedUid:other}),{code:"FAILED_PRECONDITION"});
  await assert.rejects(act({...order,proofProgress:3}),{code:"FAILED_PRECONDITION"});
  await report(uid,2);
  assert.equal((await guild()).guildDaily.proof.progress,2);
  await assert.rejects(act(order),{code:"FAILED_PRECONDITION"});
  await report(uid,3);
  const commands=[order,{...order,requestId:randomUUID()}];
  const responses=await Promise.allSettled(commands.map(c=>act(c)));
  const winner=responses.findIndex(r=>r.status==="fulfilled");
  assert.ok(winner>=0 && responses[1-winner].reason?.code==="FAILED_PRECONDITION");
  const replay=await act(commands[winner]);
  assert.ok(replay.replayed);
  const claimed=await guild();
  assert.ok(claimed.guildDaily.proof.claimed);assert.equal(claimed.balance,initial.balance);
  assert.equal(claimed.inventory.herb,initial.inventory.herb+2);
  assert.equal(claimed.inventory.scroll,initial.inventory.scroll+1);
  assert.equal(claimed.fishing.bait,initial.fishing.bait+10);
  assert.equal(claimed.guildDaily.quests.fishing.spent,0);assert.equal(claimed.guildDaily.quests.dungeon.spent,0);
});

test("archived weekly and monthly marks fund permanent blessings exactly once across devices",emulatorOnly,async t=>{
  const {act,uid}=await createGuest(t,0);
  const {SERVER_RANKING_VERSION}=require("../server-ranking");
  const dayMs=86400000;
  const closedAt=Date.UTC(2026,8,1),weekly="weekly_2026-07-27",monthly="monthly_2026-08";
  async function put(path,data) {
    const url=firestoreBase+path;
    const old=await fetch(url,{headers:adminHeaders});
    const fields=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,typeof v==="number"?{integerValue:String(v)}:{stringValue:v}]));
    if(old.ok) {
      const original=await old.json();
      t.after(()=>fetch(url,{method:"PATCH",headers:adminHeaders,body:JSON.stringify({fields:original.fields})}));
    } else {
      assert.equal(old.status,404);
      t.after(()=>fetch(url,{method:"DELETE",headers:adminHeaders}));
    }
    assert.ok((await fetch(url,{method:"PATCH",headers:adminHeaders,body:JSON.stringify({fields})})).ok);
  }
  const personal="serverRankingProfiles/"+uid+"/awards/";
  const stamp={endsAt:closedAt,awardedAt:closedAt+dayMs};
  await put(personal+weekly,{period:"weekly",key:"2026-07-27",version:SERVER_RANKING_VERSION,rank:11,...stamp});
  const month={period:"monthly",key:"2026-08",status:"finalized"};
  await put(personal+monthly,{period:month.period,key:month.key,source:"crown-circuit",rank:1,...stamp});
  await put("crownCircuitPeriods/"+monthly,month);
  await put("crownCircuitPeriods/"+monthly+"/entries/"+uid,{...month,rank:1});
  const page=()=>act({action:"rankRewards",expectedUid:uid});
  const claim={action:"claimRankMarks",expectedUid:uid,awardIds:[weekly,monthly],requestId:randomUUID()};
  const spend=(name,rank,cost)=>({action:"upgradeBlessing",expectedUid:uid,blessing:name,expectedRank:rank,expectedCost:cost,requestId:randomUUID()});
  assert.equal((await act({action:"guild"})).guildBlessings.rewards,undefined);
  assert.deepEqual((await page()).guildBlessings.rewards.map(r=>[r.rank,r.amount]),[[1,36],[11,2]]);
  const rejected={code:"FAILED_PRECONDITION"};
  await assert.rejects(act({...claim,expectedUid:uid+"other"}),rejected);
  await assert.rejects(act({...claim,awardIds:["monthly_2026-09",weekly]}),rejected);
  const requests=[claim,{...claim,requestId:randomUUID()}];
  const claimed=await Promise.allSettled(requests.map(c=>act(c)));
  const ok=claimed.findIndex(r=>r.status==="fulfilled");
  assert.ok(ok>=0 && claimed[1-ok].reason?.code===rejected.code);
  assert.equal(claimed[ok].value.guildBlessings.balance,38);
  assert.ok((await act(requests[ok])).replayed);
  assert.deepEqual((await page()).guildBlessings.rewards,[]);
  const purchase=spend("vitality",0,2);
  await assert.rejects(act({...purchase,expectedCost:1}),{code:"INVALID_ARGUMENT"});
  await assert.rejects(act({...purchase,expectedCost:4}),rejected);
  const shoppers=[purchase,{...purchase,requestId:randomUUID()}];
  const bought=await Promise.allSettled(shoppers.map(c=>act(c)));
  const done=bought.findIndex(r=>r.status==="fulfilled");
  assert.ok(done>=0 && bought[1-done].reason?.code===rejected.code);
  assert.equal(bought[done].value.guildBlessings.balance,36);
  assert.ok((await act(shoppers[done])).replayed);
  for(const name of ["attack","defense","adventure","fishing","loot"])await act(spend(name,0,2));
  const upgraded=await act(spend("vitality",1,4));
  assert.equal(upgraded.balance,claimed[ok].value.balance);
  assert.equal(upgraded.guildBlessings.balance,22);
  assert.deepEqual((await act({action:"state"})).blessings,{attack:1,defense:1,vitality:2,adventure:1,fishing:1,loot:1});
  await assert.rejects(act({...purchase,blessing:"reset",requestId:randomUUID()}),{code:"INVALID_ARGUMENT"});
  await act({action:"startRun",requestId:randomUUID()});
  await assert.rejects(act(spend("attack",1,4)),rejected);
  await assert.rejects(page(),rejected);
});

test("the guild can restart fishing at zero Pay, with one supply per day and no reimbursement for the grant",emulatorOnly,async t=>{
  const {act,inventory,uid}=await createGuest(t,0);
  const {guildDaily,sequence}=await act({action:"guild"});
  const reuse={reuseBalance:true,baseSequence:sequence,expectedUid:uid};
  const order={action:"guildBait",day:guildDaily.day,requestId:randomUUID(),...reuse};
  await assert.rejects(act(order),{code:"FAILED_PRECONDITION"}); // Initial three bait remain.
  const url=new URL(inventory);url.searchParams.set("updateMask.fieldPaths","fishing.bait");
  const empty=await fetch(url,{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
    body:JSON.stringify({fields:{fishing:firestoreValue({bait:0})}})});
  assert.ok(empty.ok);
  const eligible=await act({action:"guild",...reuse});
  assert.equal(eligible.balance,0);assert.equal(eligible.guildDaily.starterBait.available,true);
  const grants=await Promise.all([act(order),act(order)]);
  assert.deepEqual(grants.map(v=>v.replayed).sort(),[false,true]);
  assert.ok(grants.every(v=>v.fishing.bait===3 && v.guildDaily.starterBait.claimed &&
    v.balance===0 && v.guildDaily.quests.fishing.spent===0));
  await assert.rejects(act({...order,requestId:randomUUID()}),{code:"FAILED_PRECONDITION"});
});

async function compactAction(t,act,view,order,label) {
  const {requestActionView}=await import("../../quest/action-reply.mjs");
  const replies=[];
  const merged=await requestActionView(view,order,async data=>{
    const reply=await act(data);replies.push(reply);return reply;
  });
  assert.equal(replies.length,1);
  const [reply]=replies;
  assert.equal(reply.replyVersion,1);
  assert.equal(reply.baseSequence,view.sequence);
  assert.equal(reply.prices,undefined);
  assert.equal(reply.fishing.fish,undefined);
  assert.equal(reply.fishing.speciesGuide,undefined);
  if(order.command?.type==="step") {
    assert.equal(reply.run,undefined);
    assert.equal(reply.runDelta.finds,undefined);
    assert.equal(reply.runDelta.snapshot?.looted,undefined);
    assert.equal(reply.runDelta.snapshot?.discoveredChests,undefined);
  }
  if(reply.event?.type==="catch") assert.deepEqual(Object.keys(reply.fishing.journal),[reply.event.fish.speciesId]);
  // A legacy client retrying this exact ID receives the complete result of the same operation.
  const legacy=await act(order);
  assert.equal(legacy.replyVersion,undefined);assert.equal(legacy.replayed,true);
  for(const key of ["gear","equipped","adventure","inventory","run","recovery","lastOutcome","sequence","balance","prices"])
    assert.deepEqual(merged[key],legacy[key],key);
  assert.deepEqual({...merged.gearSale,serverNow:0},{...legacy.gearSale,serverNow:0});
  const full=await act({action:"state"});
  const {serverNow,...fishing}=merged.fishing;
  assert.ok(Number.isFinite(serverNow));
  const fullFishing={...full.fishing};delete fullFishing.serverNow;
  assert.deepEqual({xpRemainder:0,...fishing},{xpRemainder:0,...fullFishing});
  if(label) {
    const bytes=value=>Buffer.byteLength(JSON.stringify({result:value}));
    const before=bytes({...legacy,replayed:false}),after=bytes(reply);
    assert.ok(after<before,label);
    t.diagnostic(label+": "+before+" -> "+after+" bytes (callable JSON body)");
  }
  return merged;
}

function floorDirection(core,view) {
  const game=restoreGame(core,view);
  return [[1,0,"right"],[-1,0,"left"],[0,1,"down"],[0,-1,"up"]].find(([dx,dy])=>
    core.isWalkable(game,game.player.x+dx,game.player.y+dy) && core.tileAt(game,game.player.x+dx,game.player.y+dy)==="floor")[2];
}

test("compact dungeon turns retain loot, equipment and death results with an empty basket",emulatorOnly,async t=>{
  const {act,inventory,uid}=await createGuest(t,0);
  const sid=randomUUID().replaceAll("-","");
  const townNode=path=>"http://127.0.0.1:9000/questTown/"+path+".json?ns="+project+"-default-rtdb";
  const attendance=townNode("occupancy/"+sid);
  await act({action:"attendance",sid},true,"questLobbyAction");
  t.after(()=>Promise.all([attendance,townNode("attendanceKeys/"+uid)].map(url=>fetch(url,{method:"DELETE",headers:adminHeaders}))));
  async function zone() {
    const response=await fetch(attendance,{headers:adminHeaders});
    assert.ok(response.ok);return (await response.json()).zone;
  }
  const core=await import("../quest-engine/game-core.mjs");
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  let view=await act({action:"state"});
  const run=async(action,fields={},label)=>view=await compactAction(t,act,view,{action,requestId:randomUUID(),...fields},label);
  const turn=(command,label)=>run("runTurn",{runId:view.run.id,revision:view.run.revision,command},label);
  await run("startRun",{},"empty basket - dungeon entry");
  assert.equal(await zone(),"dungeon");
  await turn({type:"step",direction:floorDirection(core,view)},"empty basket - dungeon step");
  assert.equal(await zone(),"dungeon");

  const game=reachedFloor(core,view,36552,30);
  const {x,y}=game.dungeon.chest;
  const [dx,dy,facing]=[[1,0,"left"],[-1,0,"right"],[0,1,"up"],[0,-1,"down"]]
    .find(([dx,dy])=>core.isWalkable(game,x+dx,y+dy));
  game.player={x:x+dx,y:y+dy,facing};game.discoveredChests.add(game.floor);
  for(let floor=1;floor<game.floor;floor++)game.lootedSources.add(floor+":chest");
  await seedRunSnapshot(inventory,core.serializeExpedition(game));
  const finds=Array.from({length:29},(_,index)=>"find-"+String(index+1).padStart(32,"0"));
  const gear=[...view.gear,...finds.map((id,index)=>({id,gearId:"bronze-edge",level:0,foundFloor:index+1}))];
  const history=new URL(inventory);
  history.searchParams.append("updateMask.fieldPaths","run.finds");
  history.searchParams.append("updateMask.fieldPaths","gear");
  const seeded=await fetch(history,{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
    body:JSON.stringify({fields:{run:firestoreValue({finds}),gear:firestoreValue(gear)}})});
  assert.ok(seeded.ok);
  view=await act({action:"state"});
  await turn({type:"chest",x,y});
  const loot=view.gear.find(item=>item.id===view.event.loot.itemId);
  assert.deepEqual(loot.abilities.map(a=>a.id).sort(),["lifeSteal","multiHit","multiHit"]);
  assert.equal(view.run.snapshot.discoveredChests,undefined);
  assert.deepEqual(view.run.finds,[...finds,loot.id]);
  assert.equal(view.run.snapshot.looted.length,30);
  await turn({type:"step",direction:floorDirection(core,view)},"B30 with 30 collected items - dungeon step");
  await run("equipGear",{itemId:loot.id,runId:view.run.id,revision:view.run.revision});
  assert.equal(view.equipped.weapon,loot.id);

  await seedRunSnapshot(inventory,{...view.run.snapshot,hp:1,battle:createEncounter(100,()=>0)});
  view=await act({action:"state"});
  await turn({type:"battle",action:"guard"},"empty basket - fatal battle turn");
  assert.equal(view.lastOutcome.kind,"lost");
  assert.equal(view.run,null);assert.deepEqual(view.gear,[]);
  assert.equal(await zone(),"town");
});

test("compact fishing appends once, keeps recipes and journals, and skips a full basket in the dungeon",emulatorOnly,async t=>{
  const {act,inventory}=await createGuest(t,0);
  let view=await act({action:"state"});
  const fish=Array.from({length:199},(_,i)=>({id:String(i).padStart(32,"0"),name:"ハゼ",speciesId:"goby",lengthMm:100,price:1}));
  const url=new URL(inventory);url.searchParams.append("updateMask.fieldPaths","fishing.fish");
  url.searchParams.append("updateMask.fieldPaths","fishing.journal");
  const journal={goby:{count:199,maxLengthMm:100},oarfish:{count:3,maxLengthMm:7210}};
  const seeded=await fetch(url,{method:"PATCH",headers:{...adminHeaders,"Content-Type":"application/json"},
    body:JSON.stringify({fields:{fishing:firestoreValue({fish,journal})}})});
  assert.ok(seeded.ok);
  view=await act({action:"state"});
  view=await compactAction(t,act,view,{action:"castLine",spot:0,requestId:randomUUID()},"199 fish - cast");
  const {cast}=view.fishing;
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,cast.biteAt+60-Date.now())));
  const reel={action:"reelLine",requestId:randomUUID(),castId:cast.id,direction:cast.direction==="right"?"left":"right"};
  view=await compactAction(t,act,view,reel,"199 fish - hooked");
  assert.equal(view.event.type,"hook");
  assert.equal(Object.hasOwn(view.fishing.cast.fight,"fish"),false);
  assert.equal(view.fishing.fish.length,199);
  view=await compactAction(t,act,view,await afterWinding(view.fishing.cast),"200th fish - catch");
  assert.equal(view.event.type,"catch");
  assert.equal(view.fishing.fish.length,200);
  assert.equal(view.fishing.fish.at(-1).id,view.event.fish.id);
  assert.ok(view.fishing.fish.at(-1).cookHp>0);
  assert.equal(view.fishing.journal[view.event.fish.speciesId].count,(journal[view.event.fish.speciesId]?.count ?? 0)+1);
  assert.deepEqual(view.fishing.journal.oarfish,journal.oarfish);
  view=await compactAction(t,act,view,{action:"startRun",requestId:randomUUID()},"200 fish - dungeon entry");
  const core=await import("../quest-engine/game-core.mjs");
  const player=view.run.snapshot.player;
  view=await compactAction(t,act,view,{action:"runTurn",command:{type:"step",direction:floorDirection(core,view)},runId:view.run.id,
    revision:view.run.revision,requestId:randomUUID()},"200 fish - dungeon step");
  assert.equal(view.fishing.fish.length,200);
  assert.notDeepEqual(view.run.snapshot.player,player);
});

test("compact negotiation falls back to a full result for a stale tab and an already settled request",emulatorOnly,async t=>{
  const {act}=await createGuest(t,5);
  const {requestActionView}=await import("../../quest/action-reply.mjs");
  const stale=await act({action:"state"});
  const bought=await act({action:"buyBait",quantity:1,expectedCost:1,requestId:randomUUID()});
  const cast={action:"castLine",spot:0,requestId:randomUUID()};
  const replies=[];
  const capture=async request=>{const reply=await act(request);replies.push(reply);return reply;};
  const refreshed=await requestActionView(stale,cast,capture);
  assert.equal(replies.length,1);assert.equal(replies[0].replyVersion,undefined);
  assert.equal(refreshed.balance,bought.balance);
  assert.equal(refreshed.fishing.bait,bought.fishing.bait-1);
  const replay=await requestActionView(bought,cast,capture);
  assert.equal(replies.length,2);assert.equal(replay.replyVersion,undefined);
  assert.equal(replay.replayed,true);assert.equal(replay.fishing.bait,refreshed.fishing.bait);
  assert.deepEqual(replay.fishing.cast,refreshed.fishing.cast);
  await act({action:"reelLine",castId:replay.fishing.cast.id,direction:replay.fishing.cast.direction,requestId:randomUUID()});
  const dungeon=await act({action:"startRun",requestId:randomUUID()});
  const core=await import("../quest-engine/game-core.mjs");
  const request={action:"runTurn",runId:dungeon.run.id,revision:dungeon.run.revision,requestId:randomUUID(),
    command:{type:"step",direction:floorDirection(core,dungeon)}};
  // The sequence matches, but the local run revision does not. Recover the original action's result.
  const badRun={...dungeon,run:{...dungeon.run,revision:dungeon.run.revision+10}};
  const recovered=await requestActionView(badRun,request,capture);
  assert.equal(replies.length,4);assert.equal(replies[2].replyVersion,1);
  assert.equal(recovered.replyVersion,undefined);assert.equal(recovered.replayed,true);
  assert.equal(recovered.run.revision,dungeon.run.revision+1);
  assert.deepEqual(recovered.fishing.speciesGuide,dungeon.fishing.speciesGuide);
  assert.deepEqual(recovered.run,(await act({action:"state"})).run);
});

function shopWithReadLog(t) {
  const {Firestore}=require("firebase-admin/firestore");
  const {HttpsError}=require("firebase-functions/v2/https");
  const {createQuestShopService}=require("../quest-shop-service");
  const host=process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
  assert.match(host,/^127\.0\.0\.1:\d+$/);
  const db=new Firestore({projectId:project,host,ssl:false});
  t.after(()=>db.terminate());
  const reads=[];
  // Record the document references passed to the real emulator transaction.
  const firestore={collection:name=>db.collection(name),runTransaction:execute=>db.runTransaction(tx=>{
    const get=tx.get.bind(tx);
    const getAll=tx.getAll.bind(tx);
    tx.get=ref=>{reads.push(ref.path);return get(ref);};
    tx.getAll=(...refs)=>{reads.push(...refs.filter(ref=>ref.path).map(ref=>ref.path));return getAll(...refs);};
    return execute(tx);
  })};
  const service=createQuestShopService({firestore,HttpsError,walletRef:uid=>db.doc("wallets/"+uid),
    readWallet:snapshot=>snapshot.data(),crownCircuitRunRef:uid=>db.doc("proof/"+uid)});
  return {db,service,reads};
}

test("a full warehouse migrates once and is not read by the town, guild, fishing or dungeon",emulatorOnly,async t=>{
  const {db,service,reads}=shopWithReadLog(t);
  const {act,uid}=await createGuest(t,0);
  const inventory=db.doc("questInventories/"+uid),warehouse=inventory.collection("storage").doc("guild");
  await act({action:"state"});
  assert.equal((await warehouse.get()).exists,false);
  const gear=Array.from({length:100},(_,i)=>({id:"in-storage-"+i,gearId:"wood-shield",level:1}));
  const stored={version:2,capacity:100,gear};
  await inventory.update({guildStorage:stored});
  const migrated=await act({action:"state"});
  assert.equal(migrated.guildStorage,undefined);
  assert.deepEqual(migrated.gearSale.storedSlots,["shield"]);
  const saved=(await inventory.get()).data();
  assert.equal(saved.guildStorage,undefined);
  assert.equal(JSON.stringify(saved).includes(gear[0].id),false);
  assert.deepEqual((await warehouse.get()).data(),stored);

  async function measure(action,fields={}) {
    reads.length=0;
    const view=await service.performAction(uid,{action,requestId:randomUUID(),expectedUid:uid,bestiary:2,gearVersion:2,riverVersion:2,...fields});
    assert.equal(reads.filter(path=>path===warehouse.path).length,Number(action==="guildStorage"),action);
    if(action!=="guildStorage")assert.equal(view.guildStorage,undefined,action);
    return view;
  }
  await measure("state");
  assert.ok((await measure("guild")).guildDaily);
  const opened=await measure("guildStorage");
  assert.deepEqual(opened.guildStorage,{gear,capacity:100,maxCapacity:100,nextCost:null});
  const {cast}=(await measure("castLine",{spot:0})).fishing;
  await measure("reelLine",{castId:cast.id,direction:cast.direction});
  // A missing document after migration must never be replaced by an empty warehouse.
  await warehouse.delete();
  const rejected={code:"FAILED_PRECONDITION"};
  await assert.rejects(act({action:"guildStorage"}),rejected);
  await assert.rejects(act({action:"depositGear",requestId:randomUUID(),itemId:migrated.equipped.weapon}),rejected);
  assert.equal((await warehouse.get()).exists,false);
  await warehouse.create(stored);
  const expedition=await measure("startRun");
  const direction=floorDirection(await import("../quest-engine/game-core.mjs"),expedition);
  await measure("runTurn",{runId:expedition.run.id,revision:expedition.run.revision,command:{type:"step",direction}});
});

test("Pay-independent quest actions skip exactly the wallet read for a synchronized client",emulatorOnly,async t=>{
  const {db,service,reads}=shopWithReadLog(t);
  const core=await import("../quest-engine/game-core.mjs");
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  for(const reuse of [false,true]) {
    const {act,uid,inventory}=await createGuest(t,8);
    let view=await act({action:"state",reuseBalance:true,baseSequence:0,expectedUid:uid});
    assert.equal(view.balance,8); // First visit still initializes the actual shared wallet.
    async function measure(action,fields,gameReads,expectWallet=!reuse) {
      const baseline=view.sequence;
      reads.length=0;
      const data={action,expectedUid:uid,bestiary:2,riverVersion:2,...(reuse?{reuseBalance:true,baseSequence:baseline}:{}),...fields};
      view=await service.performAction(uid,data);
      assert.equal(reads.filter(path=>path==="wallets/"+uid).length,Number(expectWallet),action);
      assert.equal(reads.length,gameReads+Number(expectWallet),action);
      assert.equal(Object.hasOwn(view,"balance"),expectWallet,action);
      if(expectWallet)assert.equal(view.balance,8);
      return data;
    }
    await measure("state",{},1);
    const castOrder=await measure("castLine",{spot:0,requestId:randomUUID()},2);
    const cast=view.fishing.cast;
    await measure("castLine",castOrder,2,true);
    assert.ok(view.replayed);assert.equal(view.fishing.bait,2);
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,cast.biteAt+60-Date.now())));
    await measure("reelLine",{castId:cast.id,direction:cast.direction==="left"?"right":"left",requestId:randomUUID()},2);
    assert.equal(view.event.type,"hook");
    await measure("landFish",await afterWinding(view.fishing.cast),2);
    assert.equal(view.event.type,"catch");
    await measure("startRun",{requestId:randomUUID()},2);
    // A pending journal backfill is independent of Pay while this traveler explores.
    await db.doc("questInventories/"+uid).update({"fishing.journalMigration":{throughSequence:view.sequence,knownIds:[]}});
    const turn=command=>measure("runTurn",{runId:view.run.id,revision:view.run.revision,command,requestId:randomUUID()},1);
    await turn({type:"step",direction:floorDirection(core,view)});
    await seedRunSnapshot(inventory,{...view.run.snapshot,battle:createEncounter(1,()=>0)});
    await turn({type:"battle",action:"guard"});
    const stale=view.sequence-1;
    await measure("state",{baseSequence:stale},1,true);
    assert.equal((await act({action:"state",reuseBalance:true,baseSequence:view.sequence})).balance,8);
    await assert.rejects(act({action:"state",reuseBalance:true,baseSequence:view.sequence,expectedUid:uid+"-other"}),
      {code:"FAILED_PRECONDITION"});
  }
});
