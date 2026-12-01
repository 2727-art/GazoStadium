"use strict";

const {createHash}=require("node:crypto");
const {AggregateField}=require("firebase-admin/firestore");
const {HttpsError}=require("firebase-functions/v2/https");
const {cleanName}=require("./quest-civic");

const DAY=86_400_000, WEEK=7*DAY, JST=9*3_600_000, GRACE=10*60_000;
const SEAL_GOAL=1800, RINGS=3;

function goddessCalendar(at) {
  const local=new Date(at+JST), midnight=Math.floor((at+JST)/DAY)*DAY-JST;
  return {day:local.toISOString().slice(0,10),weekStart:midnight-((local.getUTCDay()+6)%7)*DAY,nextResetAt:midnight+DAY};
}
const weekRef=(db,weekStart)=>db.collection("questGoddessWeeks").doc(goddessCalendar(weekStart).day);
const players=week=>week.collection("standings");
function marker(week,uid,id) {
  const digest=createHash("sha256").update(JSON.stringify([uid,id])).digest("hex");
  return week.collection("pending").doc(digest);
}
// Lexicographic sorting by one indexed field gives identical ordering for top 10, champion
// and the count of entries ahead of the owner. UID breaks ties within the same millisecond.
function sortKey(score,at,uid) {
  return String(Number.MAX_SAFE_INTEGER-score).padStart(16,"0")+"-"+String(at).padStart(16,"0")+"-"+uid;
}
function stageGoddessStart(tx,db,uid,attempt) {
  if(attempt.mode!=="ranked")return;
  tx.set(marker(weekRef(db,attempt.weekStart),uid,attempt.id),{uid,id:attempt.id,expiresAt:attempt.expiresAt});
}

async function stageGoddessResult(tx,db,uid,attempt) {
  if(attempt.mode!=="ranked" || attempt.status==="active")return;
  if(attempt.playerId!==uid || !Number.isSafeInteger(attempt.score) || attempt.score<0 ||
    !Number.isSafeInteger(attempt.finishedAt) || goddessCalendar(attempt.startedAt).weekStart!==attempt.weekStart ||
    goddessCalendar(attempt.startedAt).day!==attempt.day)throw new Error("Invalid authoritative goddess result.");
  const week=weekRef(db,attempt.weekStart), record=players(week).doc(uid);
  const previous=(await tx.get(record)).data();
  // There is at most one ranked fight per JST day, so the receipt map has seven keys at most.
  if(!previous?.days?.[attempt.day]){
    const nextKey=sortKey(attempt.score,attempt.finishedAt,uid);
    const better=!previous || nextKey<previous.order;
    const best=better?{score:attempt.score,at:attempt.finishedAt,order:nextKey,name:cleanName(attempt.name)}:
      {score:previous.score,at:previous.at,order:previous.order,name:previous.name};
    tx.set(record,{...best,totalDamage:(previous?.totalDamage || 0)+attempt.score,days:{...previous?.days,[attempt.day]:attempt.id}});
  }
  tx.delete(marker(week,uid,attempt.id));
}

async function settleDue(db,markerRef,now) {
  await db.runTransaction(async tx=>{
    const pending=(await tx.get(markerRef)).data();
    if(!pending || pending.expiresAt>now)return;
    const state=(await tx.get(db.collection("questInventories").doc(pending.uid))).get("goddess");
    const attempt=state?.active?.id===pending.id?state.active:state?.lastResult?.id===pending.id?state.lastResult:null;
    // Start and completion create/delete the marker in the same transaction as the inventory;
    // an absent attempt here would indicate corrupt data rather than a valid zero score.
    if(!attempt || attempt.mode!=="ranked" || attempt.expiresAt!==pending.expiresAt)throw new Error("Unmatched goddess expiry record.");
    const result=attempt.status==="active"?{...attempt,status:"expired",finishedAt:attempt.expiresAt}:attempt;
    await stageGoddessResult(tx,db,pending.uid,result);
  });
}

async function drainWeek(db,week,now) {
  const due=week.collection("pending").where("expiresAt","<=",now);
  // Only abandoned attempts need draining. Active players settle their own record on their
  // final command. Bound the work for one caller if a large group leaves simultaneously.
  const size=12;
  for(let i=0;i<4;i++){
    const page=await due.limit(size).get();
    if(page.empty)return;
    await Promise.all(page.docs.map(doc=>settleDue(db,doc.ref,now)));
    if(page.size<size)return;
  }
  if(!(await due.limit(1).get()).empty)throw new HttpsError("unavailable","女神戦の記録を集計しています。少し待って開き直してください。");
}
function entry(doc,uid,rank) {
  const {name,score,at}=doc.data();
  return {name,score,achievedAt:at,rank,...(doc.id===uid?{id:uid}:{})};
}
async function champion(db,week,now) {
  const saved=(await week.get()).data();
  if(saved?.finalized)return saved.champion;
  await drainWeek(db,week,now);
  return db.runTransaction(async tx=>{
    const cached=(await tx.get(week)).data();
    if(cached?.finalized)return cached.champion;
    const top=await tx.get(players(week).orderBy("order").limit(1));
    const winner=top.empty?null:entry(top.docs[0],null,1);
    tx.set(week,{finalized:true,champion:winner},{merge:true});
    return winner;
  });
}
async function readGoddessRanking(db,uid,now=Date.now(),{includeBoard=false}={}) {
  const {weekStart}=goddessCalendar(now),week=weekRef(db,weekStart);
  const previousPending=now<weekStart+GRACE;
  const [previousChampion]=await Promise.all([previousPending?null:champion(db,weekRef(db,weekStart-WEEK),now),drainWeek(db,week,now)]);
  const rows=players(week);
  const current=await db.runTransaction(async tx=>{
    const [self,sum,top]=await Promise.all([tx.get(rows.doc(uid)),tx.get(rows.aggregate({damage:AggregateField.sum("totalDamage")})),
      includeBoard?tx.get(rows.orderBy("order").limit(10)):null]);
    const board=top?.docs.map((doc,i)=>entry(doc,uid,i+1));
    let best=board?.find(row=>row.id===uid) ?? null;
    if(self.exists && !best){
      const ahead=await tx.get(rows.where("order","<",self.get("order")).count());
      best=entry(self,uid,ahead.data().count+1);
    }
    const damage=sum.data().damage || 0, rings=Math.min(RINGS,Math.floor(damage*RINGS/SEAL_GOAL));
    return {best,community:{damage,goal:SEAL_GOAL,rings,maxRings:RINGS},...(includeBoard?{board}:{})};
  },{readOnly:true});
  return {...current,previousPending,previousChampion,weekStart};
}

module.exports={goddessCalendar,stageGoddessStart,stageGoddessResult,readGoddessRanking};
