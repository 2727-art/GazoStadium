"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {randomBytes} = require("node:crypto");
const {pairIdFor} = require("../player-safety");
const {createQuestLobbyService} = require("../quest-lobby");

const enabled = process.env.RUN_QUEST_LOBBY_EMULATOR === "1";
const project = "demo-gazostadium";
const dbBase = "http://127.0.0.1:9000";
const databaseURL = "https://" + project + "-default-rtdb.firebaseio.com";
const id = () => randomBytes(16).toString("hex");
const json = async res => {const value=await res.json(); assert.ok(res.ok,JSON.stringify(value)); return value;};
async function api(user,data,ok=true,endpoint="questLobbyAction") {
  const at=Math.floor(Date.now()/1000), encode=v=>Buffer.from(JSON.stringify(v)).toString("base64url");
  const token=[encode({alg:"none",typ:"JWT"}),encode({aud:["projects/"+project],exp:at+3600,iat:at,
    iss:"https://firebaseappcheck.googleapis.com/"+project,sub:"1:000000000000:web:0000000000000000000000"}),"emulator"].join(".");
  const res=await fetch("http://127.0.0.1:5001/"+project+"/us-central1/"+endpoint,{
    method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+user.idToken,"X-Firebase-AppCheck":token},
    body:JSON.stringify({data})});
  const result=await res.json();
  assert.equal(res.ok,ok,JSON.stringify(result));
  return result.result;
}
function request(path,user,method="GET",value) {
  const url=new URL(dbBase+"/"+path+".json");url.searchParams.set("ns",project+"-default-rtdb");
  const headers={"Content-Type":"application/json"};
  if(user==="admin") headers.Authorization="Bearer owner";
  else url.searchParams.set("auth",user.idToken);
  return fetch(url,{method,headers,body:value===undefined?undefined:JSON.stringify(value)});
}
async function guest() {
  return json(await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key",
    {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({returnSecureToken:true})}));
}
test("town stamps use purchased inventory across saves and tabs, with the same audience as the avatar",
  {skip:!enabled,timeout:60000},async t=>{
  const [sender,viewer]=await Promise.all([guest(),guest()]);
  const sid=id(),otherTab=id(),viewSid=id(),sessionPath="questTown/sessions/"+sid;
  const gate="online/contactGates/"+pairIdFor(sender.localId,viewer.localId);
  const inventory="online/economy/"+sender.localId+"/inventory";
  const fs="http://127.0.0.1:8080/v1/projects/"+project+"/databases/(default)/documents/";
  const headers={Authorization:"Bearer owner","Content-Type":"application/json"};
  const receipt="economyPurchases/"+sender.localId+"/items/stamp_genius";
  const profile="questInventories/"+sender.localId;
  t.after(async()=>{
    const paths=[sessionPath,"questTown/sessions/"+otherTab,"questTown/sessions/"+viewSid,gate,inventory];
    await Promise.all(paths.map(path=>request(path,"admin","DELETE")));
    await Promise.all([receipt,profile,"questInventories/"+viewer.localId].map(path=>fetch(fs+path,{method:"DELETE",headers})));
  });
  const join=(user,sid)=>api(user,{action:"join",sid,x:10,y:10,name:"旅人"});
  await join(sender,otherTab);
  await Promise.all([join(sender,sid),join(viewer,viewSid)]);
  const list={action:"stampList",sid}, send={action:"sendStamp",sid,stampId:"stamp_genius",id:id()};
  assert.deepEqual((await api(sender,list)).stampIds,[]);
  await api(sender,send,false);
  await json(await request(inventory,"admin","PUT",{stamp_hit:true,stamp_like:true,reaction_color:true}));
  await json(await fetch(fs+receipt,{method:"PATCH",headers,body:JSON.stringify({fields:{productId:{stringValue:"stamp_genius"}}})}));
  assert.deepEqual((await api(sender,list)).stampIds,["stamp_genius","stamp_hit"]);
  await api(sender,{...send,stampId:"stamp_like"},false);
  await api(sender,{...send,stampId:"reaction_color"},false);
  await api(viewer,send,false);
  await api(viewer,list,false);
  const {stamp}=await api(sender,send);
  const next={...send,id:id(),sid:otherTab,stampId:"stamp_hit"};
  await api(sender,next,false);
  const retry=await api(sender,send);
  assert.equal(stamp.stampId,send.stampId);assert.equal(stamp.id,send.id);
  assert.equal(stamp.expiresAt-stamp.sentAt,4000);
  assert.deepEqual(retry.stamp,stamp);
  const path=sessionPath+"/stamp";
  assert.deepEqual(await json(await request(path,sender)),stamp);
  assert.equal((await request(path,sender,"PUT",{...stamp,stampId:"stamp_more"})).ok,false);
  assert.equal((await request(path,viewer)).ok,false);
  await api(viewer,{action:"roster",sid:viewSid});
  assert.deepEqual(await json(await request(path,viewer)),stamp);
  await json(await request(sessionPath+"/presence",sender,"PATCH",{x:11,at:Date.now()}));
  assert.deepEqual(await json(await request(path,viewer)),stamp);
  await json(await request(gate,"admin","PUT",{blocked:true,version:1}));
  assert.equal((await request(path,viewer)).ok,false);
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,stamp.sentAt+2050-Date.now())));
  assert.equal((await api(sender,next)).stamp.stampId,"stamp_hit");
  await api(sender,send,false);
  await json(await fetch(fs+profile+"?updateMask.fieldPaths=run",{method:"PATCH",headers,
    body:JSON.stringify({fields:{run:{mapValue:{fields:{id:{stringValue:"active"}}}}}})}));
  await api(sender,list,false);
  await api(sender,next,false);
});
test("one player's tabs share the server zone, and active expeditions cannot use town challenges or the board",
  {skip:!enabled,timeout:90000},async t=>{
  const [angler,other]=await Promise.all([guest(),guest()]);
  const sid=id(),otherSid=id(),lease=id(),tab=id(),invite=id();
  const path=key=>"questTown/occupancy/"+key;
  const fs="http://127.0.0.1:8080/v1/projects/"+project+"/databases/(default)/documents/";
  t.after(async()=>{
    const paths=[path(lease),path(tab),"questTown/sessions/"+sid,"questTown/sessions/"+otherSid,"questTown/duels/requests/"+invite];
    for(const user of [angler,other])paths.push("questTown/attendanceKeys/"+user.localId,"questTown/duels/players/"+user.localId);
    await Promise.all(paths.map(key=>request(key,"admin","DELETE")));
    for(const user of [angler,other]) {
      for(const collection of ["questInventories","questDungeonRecords"]) {
        await fetch(fs+collection+"/"+user.localId,{method:"DELETE",headers:{Authorization:"Bearer owner"}});
      }
    }
  });
  for(const key of [lease,tab])await api(angler,{action:"attendance",sid:key});
  const old=await json(await request(path(lease),"admin"));
  assert.equal(old.zone,"town");
  assert.equal((await json(await request(path(tab),"admin"))).actor,old.actor);
  assert.notEqual(old.actor,angler.localId);
  assert.equal(Object.hasOwn(old,"uid"),false);
  assert.equal((await request(path(lease)+"/at",angler,"PUT",Date.now())).ok,true);
  assert.equal((await request(path(lease)+"/at",other,"PUT",Date.now())).ok,false);
  assert.equal((await request(path(lease)+"/zone",angler,"PUT","dungeon")).ok,false);
  assert.equal((await request("questTown/occupancy",other)).ok,false);
  const query=new URL(dbBase+"/questTown/occupancy.json");
  for(const [key,value] of Object.entries({ns:project+"-default-rtdb",auth:other.idToken,orderBy:'"at"',startAt:Date.now()-90000}))
    query.searchParams.set(key,value);
  const publicRows=await json(await fetch(query));
  assert.equal(publicRows[lease].actor,publicRows[tab].actor);
  const pose={action:"join",name:"桟橋の旅人",x:8,y:9,shield:"pearl-shield",weapon:"marlin-sword",fishing:true};
  await api(angler,{...pose,sid});await api(other,{...pose,sid:otherSid,x:9});
  const appearance=await json(await request("questTown/sessions/"+sid+"/presence",angler));
  assert.equal(appearance.fishing,true);assert.equal(appearance.shield,"pearl-shield");assert.equal(appearance.weapon,"marlin-sword");
  const rows=await api(angler,{action:"board"});
  assert.ok(rows.fish.length<=10 && rows.dungeon.length<=10);
  await api(other,{action:"invite",sid:otherSid,target:sid,id:invite});
  const start=await api(angler,{action:"startRun",requestId:id()},true,"questShopAction");
  for(const key of [lease,tab])assert.equal((await json(await request(path(key),"admin"))).zone,"dungeon");
  await api(angler,{action:"respond",id:invite,sid,accept:true},false);
  await api(angler,{...pose,sid},false);
  await api(angler,{action:"board"},false);
  assert.equal(await json(await request("questTown/sessions/"+sid,"admin")),null);
  await json(await request(path(lease),angler,"DELETE"));
  assert.ok(await json(await request(path(tab),"admin")));
  // The entrance spawns the adventurer on B1's exit tile.
  const home=await api(angler,{action:"runTurn",runId:start.run.id,revision:start.run.revision,
    command:{type:"interact"},requestId:id()},true,"questShopAction");
  assert.equal(home.run,null);
  assert.equal((await json(await request(path(tab),"admin"))).zone,"town");
  await api(angler,{...pose,sid});
  await api(angler,{action:"rename",sid,name:"改名した釣り人"});
  const record=await json(await fetch(fs+"questDungeonRecords/"+angler.localId,{headers:{Authorization:"Bearer owner"}}));
  assert.equal(record.fields.name.stringValue,"改名した釣り人");
});

test("the two boards list ten unique personal bests and keep the first achievement on a tie",
  {skip:!enabled,timeout:60000},async t=>{
  const {stageQuestRecords,readQuestBoard}=require("../quest-civic");
  const {initializeApp,deleteApp}=require("firebase-admin/app");
  const {getFirestore}=require("firebase-admin/firestore");
  process.env.FIRESTORE_EMULATOR_HOST="127.0.0.1:8080";
  const app=initializeApp({projectId:"demo-quest-board-"+id().slice(0,8)},"board-"+id());
  const db=getFirestore(app);t.after(async()=>{await db.terminate();await deleteApp(app);});
  async function record(uid,values) {
    const ref=db.collection("testProfiles").doc(uid);
    await db.runTransaction(async tx=>{
      const old=await tx.get(ref);
      const records=stageQuestRecords(tx,db,uid,{records:old.get("records") || {},...values});
      tx.set(ref,{records});
    });
  }
  for(let i=1;i<=12;i++) {
    await record("user"+i,{name:"旅人"+i,at:i,floor:i,fish:{fishName:"川魚",lengthMm:50+i}});
  }
  await record("user3",{name:"旅人3",at:20,floor:12,fish:{fishName:"大魚",lengthMm:62}});
  await record("user3",{name:"旅人3",at:21,floor:1,fish:{fishName:"小魚",lengthMm:23}});
  const board=await readQuestBoard(db);
  for(const list of [board.fish,board.dungeon]) {
    assert.equal(list.length,10);
    assert.equal(new Set(list.map(v=>v.name)).size,10);
    assert.equal(list[0].name,"旅人12");assert.equal(list[1].name,"旅人3");
    assert.ok(list.every(v=>!Object.hasOwn(v,"uid")));
  }
  assert.deepEqual(board.fish[1],{name:"旅人3",fishName:"大魚",lengthMm:62});
  assert.equal(board.dungeon[1].floor,12);
});
test("town visibility, adjacency, consent, races and one-room binding", {skip:!enabled,timeout:120000},async t=>{
  const [a,b,c]=await Promise.all([guest(),guest(),guest()]);
  for(const user of [a,b,c]) {
    user.sid=id();
    await api(user,{action:"join",sid:user.sid,name:user.sid.slice(0,4),x:10,y:10,facing:"down",shield:"wood",
      ...(user===b ? {avatar:"heroine",weapon:"iron",weaponLevel:3,shieldLevel:1} : {})});
  }
  const starts=[];
  const invite=(user,target,ok=true)=>{const key=id();starts.push(key);return api(user,{action:"invite",id:key,sid:user.sid,target:target.sid},ok).then(()=>key);};
  const peerPath=user=>"questTown/sessions/"+user.sid+"/presence";
  const gate="online/contactGates/"+pairIdFor(a.localId,b.localId);
  const fsPolicy="http://127.0.0.1:8080/v1/projects/"+project+"/databases/(default)/documents/playerContactPolicies/"+pairIdFor(a.localId,b.localId);
  t.after(async()=>{
    const deletes=[gate,...starts.map(key=>"questTown/duels/requests/"+key)];
    for(const user of [a,b,c]) deletes.push("questTown/sessions/"+user.sid,"questTown/duels/players/"+user.localId);
    await Promise.all(deletes.map(p=>request(p,"admin","DELETE")));
    await fetch(fsPolicy,{method:"DELETE",headers:{Authorization:"Bearer owner"}});
  });
  assert.equal((await request(peerPath(a),c)).ok,false);
  assert.ok((await api(a,{action:"roster",sid:a.sid})).peers.some(p=>p.id===b.sid));
  const row=await json(await request(peerPath(b),a));
  assert.equal(row.name,b.sid.slice(0,4));
  assert.equal(row.avatar,"heroine");
  assert.equal(row.weapon,"iron");
  assert.equal(row.weaponLevel,3);
  assert.equal(row.shieldLevel,1);
  const starter=await json(await request(peerPath(a),a));
  assert.equal(starter.avatar,"hero");
  assert.equal(starter.weapon,"wood");
  assert.equal(starter.weaponLevel,0);
  assert.equal(starter.shieldLevel,0);
  await api(a,{action:"join",sid:a.sid,x:10,y:10,avatar:"unknown"},false);
  for(const invalid of [{weaponLevel:-1},{shieldLevel:4},{shieldLevel:1.5},{weapon:"none",weaponLevel:1}]) {
    await api(a,{action:"join",sid:a.sid,x:10,y:10,...invalid},false);
    assert.equal((await request(peerPath(b),b,"PATCH",{...invalid,at:Date.now()})).ok,false);
  }
  assert.equal((await request(peerPath(b),b,"PATCH",{avatar:"unknown",at:Date.now()})).ok,false);
  await json(await request(peerPath(b),b,"PATCH",{weapon:"star-ring",weaponLevel:2,shield:"sun-disc",shieldLevel:3,at:Date.now()}));
  const ranked=await json(await request(peerPath(b),a));
  assert.equal(ranked.weapon,"star-ring");
  assert.equal(ranked.shield,"sun-disc");
  assert.equal(ranked.weaponLevel,2);
  assert.equal(ranked.shieldLevel,3);
  assert.equal((await request(peerPath(b),b,"PATCH",{shield:"star-ring",at:Date.now()})).ok,false);
  await json(await request(peerPath(b),b,"PATCH",{weapon:"none",weaponLevel:0,shield:"none",shieldLevel:0,at:Date.now()}));
  assert.equal((await json(await request(peerPath(b),a))).shield,"none");
  const legacy={...row,at:Date.now()};
  delete legacy.avatar;
  delete legacy.weapon;
  delete legacy.weaponLevel;
  delete legacy.shieldLevel;
  await json(await request(peerPath(b),b,"PUT",legacy));
  const previousVersion=await json(await request(peerPath(b),a));
  assert.equal(previousVersion.avatar,undefined);
  assert.equal(previousVersion.weapon,undefined);
  assert.equal(previousVersion.weaponLevel,undefined);
  assert.equal(previousVersion.shieldLevel,undefined);
  await json(await request(peerPath(b),b,"PATCH",{avatar:"heroine",weapon:"wood",at:Date.now()}));
  assert.equal((await json(await request(peerPath(b),a))).avatar,"heroine");
  assert.equal((await request(peerPath(b),a,"PATCH",{x:5})).ok,false);
  assert.ok((await request(peerPath(b),b,"PATCH",{x:15,at:Date.now()})).ok);
  await invite(a,b,false);
  await json(await request(peerPath(b),b,"PATCH",{x:11,at:Date.now()}));
  const ids=[id(),id()];starts.push(...ids);
  const concurrent=await Promise.allSettled(ids.map((key,i)=>api([a,c][i],{action:"invite",id:key,sid:[a,c][i].sid,target:b.sid})));
  assert.equal(concurrent.filter(r=>r.status==="fulfilled").length,1);
  const winner=concurrent.findIndex(r=>r.status==="fulfilled");
  await api(b,{action:"respond",id:ids[winner],sid:b.sid,accept:false});
  assert.equal((await json(await request("questTown/duels/requests/"+ids[winner],b))).state,"declined");
  const key=await invite(a,b);
  const queueId=id(), lease=id(), generation=id().slice(0,22), at=Date.now();
  const queuePath="online/queueV2/"+a.localId+"/"+queueId;
  const claimPath="online/soloSessionClaims/"+a.localId;
  t.after(async()=>{await request(queuePath,"admin","DELETE");await request(claimPath,"admin","DELETE");});
  await json(await request(claimPath,"admin","PUT",{protocolVersion:2,sessionId:queueId,leaseToken:lease,
    generation,claimedAt:at,heartbeatAt:at,expiresAt:at+60000}));
  const entry={protocolVersion:2,uid:a.localId,sessionId:queueId,leaseToken:lease,generation,connectionGeneration:id(),
    name:"A",pursuitLine:"また会おう",streak:0,rating:1500,ratingPreference:"both",allowPreferenceMismatch:false,
    joinedAt:at,lastSeen:at,expiresAt:at+60000,state:"waiting",sampleCount:0,startingHp:30,questDuel:key};
  assert.equal((await request(queuePath,a,"PUT",entry)).ok,false);
  await api(c,{action:"respond",id:key,sid:c.sid,accept:true},false);
  await api(a,{action:"respond",id:key,sid:a.sid,accept:true},false);
  assert.equal((await request("questTown/duels/requests/"+key,c)).ok,false);
  await json(await request(peerPath(b),b,"PATCH",{x:16,at:Date.now()}));
  await api(b,{action:"respond",id:key,sid:b.sid,accept:true});
  await api(b,{action:"respond",id:key,sid:b.sid,accept:true});
  await json(await request(queuePath,a,"PUT",entry));
  assert.equal((await request(queuePath,a,"PATCH",{questDuel:null})).ok,false);
  assert.equal((await request(queuePath,a,"PATCH",{questDuel:id()})).ok,false);
  await api(a,{action:"cancel",id:key,pendingOnly:true});
  assert.equal((await json(await request("questTown/duels/requests/"+key,b))).state,"accepted");
  const {initializeApp,deleteApp} = require("firebase-admin/app");
  const {getDatabase} = require("firebase-admin/database");
  process.env.FIREBASE_DATABASE_EMULATOR_HOST="127.0.0.1:9000";
  const app=initializeApp({projectId:project,databaseURL},"quest-race-"+id());t.after(()=>deleteApp(app));
  const svc=createQuestLobbyService({realtime:getDatabase(app),playerSafety:{assertAllowed:async()=>{}},HttpsError:class extends Error {}});
  const rooms=await Promise.allSettled(["r1","r2"].map(room=>svc.bindRoom(a.localId,key,room)));
  assert.equal(rooms.filter(r=>r.status==="fulfilled").length,1);
  const bound=rooms.find(r=>r.status==="fulfilled").value.roomId;
  assert.equal((await svc.bindRoom(b.localId,key,bound)).roomId,bound);
  assert.equal(await json(await request("questTown/duels/players/"+a.localId,a)),null);
  await json(await request(peerPath(b),b,"PATCH",{x:11,at:Date.now()}));
  const pending=await invite(a,b);
  await json(await request("questTown/sessions/"+a.sid,a,"DELETE"));
  await api(b,{action:"respond",id:pending,sid:b.sid,accept:true},false);
  await api(b,{action:"cancel",id:pending});
  await api(a,{action:"join",sid:a.sid,name:"A",x:10,y:10,shield:"wood",facing:"down"});
  const pair=[a.localId,b.localId].sort();
  await json(await fetch(fsPolicy,{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:"Bearer owner"},body:JSON.stringify({fields:{
    participants:{arrayValue:{values:pair.map(stringValue=>({stringValue}))}},revision:{integerValue:"1"},
    blockedBy:{mapValue:{fields:{[a.localId]:{booleanValue:true}}}}
  }})}));
  await json(await request(gate,"admin","PUT",{blocked:true,version:1}));
  assert.equal((await api(a,{action:"roster",sid:a.sid})).peers.some(p=>p.id===b.sid),false);
  assert.equal((await request(peerPath(b),a)).ok,false);
  await invite(a,b,false);
});
