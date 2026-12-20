"use strict";

const {createHash}=require("node:crypto");
const {createQuestChannels}=require("./quest-channels");
const {ensureQuestPopulation}=require("./quest-population");
const boardNames={fish:"questFishRecords",dungeon:"questDungeonRecords"};
const cleanName=name=>String(name || "旅人").replace(/[\u0000-\u001f\u007f]/g,"").trim().slice(0,16) || "旅人";
const actorKey=uid=>createHash("sha256").update("quest-occupancy:"+uid).digest("hex").slice(0,32);

// Inventory and scoreboard records are written in the same game-action transaction.
function stageQuestRecords(tx,firestore,uid,{records={},name,floor,fish,at=Date.now()}) {
  const next={...records};
  function record(kind,score,extra) {
    const field=kind==="fish"?"lengthMm":"floor";
    if(!Number.isSafeInteger(score) || score<=0 || score<=(next[field] || 0))return;
    next[field]=score;
    tx.set(firestore.collection(boardNames[kind]).doc(uid),{score,at,name:cleanName(name),...extra});
  }
  record("dungeon",floor,{});
  if(fish)record("fish",fish.lengthMm,{fishName:fish.fishName});
  return next;
}

async function readQuestBoard(firestore) {
  async function read(kind) {
    const rows=await firestore.collection(boardNames[kind]).orderBy("score","desc").orderBy("at","asc").limit(10).get();
    return rows.docs.map(doc=>{
      const {name,score,fishName}=doc.data();
      return kind==="fish"?{name,fishName,lengthMm:score}:{name,floor:score};
    });
  }
  const [fish,dungeon]=await Promise.all([read("fish"),read("dungeon")]);
  return {fish,dungeon};
}
function renameQuestRecords(tx,firestore,uid,records,name) {
  if(records?.lengthMm)tx.update(firestore.collection(boardNames.fish).doc(uid),{name});
  if(records?.floor)tx.update(firestore.collection(boardNames.dungeon).doc(uid),{name});
}

// Promotions are permanent. A delayed publish can fill a missing grade, never
// lower a newer one or bring a disconnected session back to life.
function syncSessionGrade(ref,uid,grade) {
  return ref.transaction(row=>{
    if(!row)return null;
    if(row.uid!==uid || !row.presence || (row.presence.grade ?? 0)>=grade)return row;
    return {...row,presence:{...row.presence,grade}};
  });
}
async function publishTownGrade(realtime,uid,grade) {
  const rows=await realtime.ref("questTown/sessions").orderByChild("uid").equalTo(uid).get();
  const updates=[];
  rows.forEach(row=>{
    if((row.child("presence/grade").val() ?? 0)<grade)updates.push(syncSessionGrade(row.ref,uid,grade));
  });
  await Promise.all(updates);
}

function savedZone(data={},at=Date.now()) {
  return {zone:data?.run || data?.goddess?.active?.expiresAt>at ? "dungeon":data?.fishing?.lake?.away?"lake":"town",sequence:data?.sequence || 0};
}
function syncSessionLeviathan(ref,uid,busy,sequence) {
  return ref.transaction(row=>{
    if(!row)return null;
    if(row.uid!==uid || !row.presence || (row.leviathanSequence ?? -1)>sequence)return row;
    return {...row,leviathanSequence:sequence,presence:{...row.presence,leviathan:busy || null}};
  });
}
async function publishTownLeviathan(realtime,uid,busy,sequence) {
  const rows=await realtime.ref("questTown/sessions").orderByChild("uid").equalTo(uid).get();
  const updates=[];
  rows.forEach(row=>{updates.push(syncSessionLeviathan(row.ref,uid,busy,sequence));});
  await Promise.all(updates);
}
function setLeaseZone(ref,actor,zone,sequence) {
  return ref.transaction(old=>{
    if(!old || old.actor!==actor || old.sequence>=sequence)return old;
    return {...old,zone,sequence};
  });
}

async function updateQuestZone(realtime,uid,zone,sequence) {
  const actor=actorKey(uid);
  const active=realtime.ref("questTown/occupancy");
  const [leases,previousTown]=await Promise.all([
    active.orderByChild("actor").equalTo(actor).get(),
    zone!=="town"?realtime.ref("questTown/sessions").orderByChild("uid").equalTo(uid).get():null,
    zone!=="town"?createQuestChannels({realtime}).releaseForDungeon(uid,sequence):null,
  ]);
  const updates=[];
  leases.forEach(row=>{updates.push(setLeaseZone(row.ref,actor,zone,sequence));});
  previousTown?.forEach(row=>{
    updates.push(row.ref.transaction(old=>{
      if(old?.uid===uid && (old.townSequence || 0)<sequence)return null;
      return old;
    }));
  });
  await Promise.all(updates);
}

async function registerAttendance({realtime,firestore,HttpsError,now},uid,sid) {
  const actor=actorKey(uid), users=realtime.ref("questTown");
  const ref=users.child("occupancy/"+sid), inventory=firestore.collection("questInventories").doc(uid);
  const [first]=await Promise.all([inventory.get(),users.child("attendanceKeys/"+uid).set(actor)]);
  const initial=savedZone(first.data(),now());
  const result=await ref.transaction(old=>old && old.actor!==actor?old:{
    ...(old && old.sequence>initial.sequence?{zone:old.zone,sequence:old.sequence}:initial),actor,at:now(),
  });
  if(result.snapshot.val()?.actor!==actor)throw new HttpsError("already-exists","人数表示に接続し直してください。");
  // A transition may have committed while the new tab was registering its lease.
  const latest=savedZone((await inventory.get()).data(),now());
  await setLeaseZone(ref,actor,latest.zone,latest.sequence);
  await ensureQuestPopulation(realtime);
  return {ok:true};
}

module.exports={stageQuestRecords,renameQuestRecords,readQuestBoard,registerAttendance,updateQuestZone,syncSessionGrade,publishTownGrade,syncSessionLeviathan,publishTownLeviathan,cleanName};
