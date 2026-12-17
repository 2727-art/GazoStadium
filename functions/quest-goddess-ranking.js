"use strict";

const {createHash}=require("node:crypto");
const {AggregateField}=require("firebase-admin/firestore");
const {HttpsError}=require("firebase-functions/v2/https");
const {cleanName}=require("./quest-civic");

const DAY=86_400_000, WEEK=7*DAY, JST=9*3_600_000, GRACE=10*60_000;
const SEAL_GOALS=[10000,30000,60000], SEAL_REWARDS=[500,1000,1500];
const SEAL_TOTAL=SEAL_REWARDS.reduce((total,reward)=>total+reward,0);

function damageShards(score) {
  if(!Number.isSafeInteger(score) || score<0)throw new Error("Invalid authoritative goddess score.");
  return score<=1000?score:1000+Math.floor((score-1000)/5);
}
function sealProgress(damage) {
  const rings=SEAL_GOALS.filter(goal=>damage>=goal).length;
  return {damage,goal:SEAL_GOALS.at(-1),rings,maxRings:SEAL_GOALS.length,goals:SEAL_GOALS,rewards:SEAL_REWARDS};
}
function sealShards(damage) {
  return SEAL_REWARDS.slice(0,sealProgress(damage).rings).reduce((sum,reward)=>sum+reward,0);
}
function creditShards(balance=0,amount) {
  if(!Number.isSafeInteger(balance) || balance<0 || !Number.isSafeInteger(balance+amount))
    throw new HttpsError("out-of-range","無名の欠片の残高を確認できません。");
  return balance+amount;
}

function goddessCalendar(at) {
  const local=new Date(at+JST), midnight=Math.floor((at+JST)/DAY)*DAY-JST;
  return {day:local.toISOString().slice(0,10),weekStart:midnight-((local.getUTCDay()+6)%7)*DAY,nextResetAt:midnight+DAY};
}
const weekRef=(db,weekStart)=>db.collection("questGoddessWeeks").doc(goddessCalendar(weekStart).day);
const players=week=>week.collection("standings");
const damageSum=week=>players(week).aggregate({damage:AggregateField.sum("totalDamage")});

// Claim automatically on the next visit. Keep a cursor for each unfinished week, so a
// Monday attempt before Sunday's expiry grace period ends cannot erase a pending reward.
// A week may be forgotten only after its last pending fight has been recorded.
async function stageGoddessSeals(tx,db,uid,raw,time=Date.now(),finishing=null) {
  const seals={...raw.namelessSeals}, last=raw.goddess?.lastResult;
  let changed=false,award=0;
  // Existing participants at rollout already have a trusted lastResult. An active fight
  // alone does not qualify and a previously closed week must never be reopened.
  for(const result of [raw.namelessSeals?null:last,finishing?.attempt]) {
    if(result?.playerId!==uid || result.mode!=="ranked" || result.status==="active" || seals[result.weekStart])continue;
    seals[result.weekStart]={paid:0};
    changed=true;
  }
  // A visitor expiring several fights at once only needs to save each participant's
  // eligibility. Let owners collect from the completed batch on their next login,
  // without locking the entire standings query once per player in parallel.
  if(finishing?.deferSeals)return changed?{namelessShards:raw.namelessShards ?? 0,namelessSeals:seals}:null;
  const latest=Math.max(...Object.keys(seals).map(Number));
  for(const [key,cursor] of Object.entries(seals)) {
    const start=Number(key);
    if(!cursor.closed) {
      // A result being staged still has its own pending marker until this commit.
      // Don't lock another player's marker during a batch of parallel timeout repairs.
      const week=weekRef(db,start), ended=time>=start+WEEK+GRACE && finishing?.attempt.weekStart!==start;
      const [sum,pending]=await Promise.all([tx.get(damageSum(week)),ended?tx.get(week.collection("pending").limit(1)):null]);
      // Firestore reads are before all writes, so include this transaction's new
      // damage exactly once, even when a replay returns to an already settled day.
      const extra=finishing?.attempt.weekStart===start && finishing.first?finishing.attempt.score:0;
      const paid=Math.max(cursor.paid,sealShards((sum.data().damage || 0)+extra));
      const closed=paid===SEAL_TOTAL || Boolean(pending?.empty);
      award+=paid-cursor.paid;
      if(closed || paid!==cursor.paid) {
        seals[key]={paid,closed};
        changed=true;
      }
    }
    if(seals[key].closed && start!==latest) {
      delete seals[key];
      changed=true;
    }
  }
  return changed?{namelessShards:creditShards(raw.namelessShards,award),namelessSeals:seals}:null;
}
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

async function stageGoddessResult(tx,db,uid,attempt,{raw,time=Date.now(),deferSeals=false}={}) {
  if(attempt.mode!=="ranked" || attempt.status==="active")return;
  if(attempt.playerId!==uid || !Number.isSafeInteger(attempt.score) || attempt.score<0 ||
    !Number.isSafeInteger(attempt.finishedAt) || goddessCalendar(attempt.startedAt).weekStart!==attempt.weekStart ||
    goddessCalendar(attempt.startedAt).day!==attempt.day)throw new Error("Invalid authoritative goddess result.");
  const week=weekRef(db,attempt.weekStart), record=players(week).doc(uid);
  const previous=(await tx.get(record)).data();
  const first=!previous?.days?.[attempt.day];
  const shards=damageShards(attempt.score);
  let fields=null;
  if(raw) {
    fields=await stageGoddessSeals(tx,db,uid,raw,time,{attempt,first,deferSeals});
    if(first)fields={...fields,namelessShards:creditShards(fields?.namelessShards ?? raw.namelessShards,shards)};
  }
  // There is at most one ranked fight per JST day, so the receipt map has seven keys at most.
  if(first){
    const nextKey=sortKey(attempt.score,attempt.finishedAt,uid);
    const better=!previous || nextKey<previous.order;
    const best=better?{score:attempt.score,at:attempt.finishedAt,order:nextKey,name:cleanName(attempt.name)}:
      {score:previous.score,at:previous.at,order:previous.order,name:previous.name};
    tx.set(record,{...best,totalDamage:(previous?.totalDamage || 0)+attempt.score,days:{...previous?.days,[attempt.day]:attempt.id}});
  }
  tx.delete(marker(week,uid,attempt.id));
  return {fields,shards:first || previous.days[attempt.day]===attempt.id?shards:0,personalAward:first?shards:0};
}

async function settleDue(db,markerRef,now) {
  await db.runTransaction(async tx=>{
    const pending=(await tx.get(markerRef)).data();
    if(!pending || pending.expiresAt>now)return;
    const inventory=db.collection("questInventories").doc(pending.uid);
    const raw=(await tx.get(inventory)).data(),state=raw?.goddess;
    const attempt=state?.active?.id===pending.id?state.active:state?.lastResult?.id===pending.id?state.lastResult:null;
    // Start and completion create/delete the marker in the same transaction as the inventory;
    // an absent attempt here would indicate corrupt data rather than a valid zero score.
    if(!attempt || attempt.mode!=="ranked" || attempt.expiresAt!==pending.expiresAt)throw new Error("Unmatched goddess expiry record.");
    const result=attempt.status==="active"?{...attempt,status:"expired",finishedAt:attempt.expiresAt}:attempt;
    const {fields}=await stageGoddessResult(tx,db,pending.uid,result,{raw,time:now,deferSeals:true});
    if(fields)tx.update(inventory,{...fields,sequence:(raw.sequence || 0)+1,updatedAt:now});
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

// readGoddessRanking repairs the current and previous weeks. A player returning
// after a longer absence could also have an older unfinalized week waiting.
async function drainOverdueSeals(db,seals,now) {
  const {weekStart}=goddessCalendar(now);
  let retry=false;
  for(const [key,cursor] of Object.entries(seals || {})) {
    const start=Number(key);
    if(cursor.closed || now<start+WEEK+GRACE)continue;
    if(start<weekStart-WEEK)await drainWeek(db,weekRef(db,start),now);
    retry=true;
  }
  return retry;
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
    const [self,sum,top]=await Promise.all([tx.get(rows.doc(uid)),tx.get(damageSum(week)),
      includeBoard?tx.get(rows.orderBy("order").limit(10)):null]);
    const board=top?.docs.map((doc,i)=>entry(doc,uid,i+1));
    let best=board?.find(row=>row.id===uid) ?? null;
    if(self.exists && !best){
      const ahead=await tx.get(rows.where("order","<",self.get("order")).count());
      best=entry(self,uid,ahead.data().count+1);
    }
    return {best,community:sealProgress(sum.data().damage || 0),...(includeBoard?{board}:{})};
  },{readOnly:true});
  return {...current,previousPending,previousChampion,weekStart};
}

module.exports={goddessCalendar,stageGoddessStart,stageGoddessResult,readGoddessRanking,
  damageShards,sealProgress,sealShards,stageGoddessSeals,drainOverdueSeals};
