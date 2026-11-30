"use strict";

const {createHash}=require("node:crypto");
const {createQuestChannels}=require("./quest-channels");
const LEASE_MS=90000;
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

function savedZone(data={}) {return {zone:data?.run?"dungeon":"town",sequence:data?.sequence || 0};}
function setLeaseZone(ref,actor,zone,sequence) {
  return ref.transaction(old=>{
    if(!old || old.actor!==actor || old.sequence>=sequence)return old;
    return {...old,zone,sequence};
  });
}

async function updateQuestZone(realtime,uid,zone,sequence) {
  const actor=actorKey(uid);
  const active=realtime.ref("questTown/occupancy");
  const [leases,previousTown,releasedChannel]=await Promise.all([
    active.orderByChild("actor").equalTo(actor).get(),
    zone==="dungeon"?realtime.ref("questTown/sessions").orderByChild("uid").equalTo(uid).get():null,
    zone==="dungeon"?createQuestChannels({realtime}).releaseForDungeon(uid,sequence):null,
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
  if(releasedChannel) await realtime.ref("questTown/channelSignals/"+releasedChannel).set(Date.now());
  if(Object.values(previousTown?.val() || {}).some(row=>row.seeking)) {
    await realtime.ref("questTown/seekerSignal").set(Date.now());
  }
}

async function registerAttendance({realtime,firestore,HttpsError,now},uid,sid) {
  const actor=actorKey(uid), users=realtime.ref("questTown");
  const ref=users.child("occupancy/"+sid), inventory=firestore.collection("questInventories").doc(uid);
  const [first]=await Promise.all([inventory.get(),users.child("attendanceKeys/"+uid).set(actor)]);
  const initial=savedZone(first.data());
  const result=await ref.transaction(old=>old && old.actor!==actor?old:{
    ...(old && old.sequence>initial.sequence?{zone:old.zone,sequence:old.sequence}:initial),actor,at:now(),
  });
  if(result.snapshot.val()?.actor!==actor)throw new HttpsError("already-exists","人数表示に接続し直してください。");
  // A transition may have committed while the new tab was registering its lease.
  const latest=savedZone((await inventory.get()).data());
  await setLeaseZone(ref,actor,latest.zone,latest.sequence);
  const stale=await users.child("occupancy").orderByChild("at").endAt(now()-LEASE_MS).limitToFirst(16).get();
  const cleanup=[];
  stale.forEach(row=>{cleanup.push(row.ref.transaction(old=>old && old.at<=now()-LEASE_MS?null:old));});
  await Promise.all(cleanup);
  return {ok:true};
}

module.exports={stageQuestRecords,renameQuestRecords,readQuestBoard,registerAttendance,updateQuestZone,cleanName};
