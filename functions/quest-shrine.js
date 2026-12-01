"use strict";

const {jstDay}=require("./quest-guild-daily");
const {LIMITS,cleanLine,previousMonthKey,jstMonthStart}=require("./tribute-rules");

const kinds=new Set(["challenge","harvest","dual"]);
const nextMidnight=day=>Date.parse(day+"T00:00:00+09:00")+86400000;

function parseWorship(data,invalid) {
  const {kind,month,day,expectedName}=data;
  if(!kinds.has(kind) || typeof month!=="string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
    typeof day!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(day) || typeof expectedName!=="string" ||
    !expectedName || cleanLine(expectedName,LIMITS.personaName)!==expectedName ||
    data.runId!=null || data.revision!=null)return invalid();
  return {action:"worship",kind,month,day,expectedName};
}

function activeShrinePrayer(saved,now) {
  if(!saved || !kinds.has(saved.kind) || saved.day!==jstDay(now))return null;
  return {kind:saved.kind,day:saved.day,expiresAt:nextMidnight(saved.day)};
}

// The ranch finalizer freezes both the leader's identity and the inscription. A block
// hides that specific winner, never promotes the runner-up, and is checked again on prayer.
async function readShrineView(tx,uid,hall,now,isBlocked) {
  const day=jstDay(now),currentMonth=day.slice(0,7),month=previousMonthKey(currentMonth);
  const ready=Boolean(hall?.monthKey===month && hall.closedAt>0);
  const view={day,month,expiresAt:nextMidnight(day),ready,statues:[]};
  if(!ready) {
    const closesAfter=jstMonthStart(currentMonth)+LIMITS.monthCloseGraceMs;
    view.retryAt=now<closesAfter?closesAfter:now+60_000;
    return view;
  }
  const top=board=>hall[board]?.find(row=>row.rank===1 && row.managerUid);
  const score=top("score"),gross=top("gross");
  const winners=score && score.managerUid===gross?.managerUid?
    [{kind:"dual",row:score}]:[{kind:"challenge",row:score},{kind:"harvest",row:gross}].filter(entry=>entry.row);
  const visible=await Promise.all(winners.map(async({kind,row})=>{
    if(uid!==row.managerUid && await isBlocked(uid,row.managerUid,tx))return null;
    return {kind,name:row.personaName};
  }));
  view.statues=visible.filter(Boolean);
  return view;
}

function applyWorship(state,order,view,receivedAt,now,requireState) {
  requireState(!state.run,"街に戻ってから銅像に参拝してください。");
  requireState(order.day===jstDay(receivedAt) && order.day===jstDay(now) && order.day===view.day &&
    order.month===view.month,"日本時間の日付が変わりました。銘板を確認してください。");
  requireState(view.ready && view.statues.some(statue=>statue.kind===order.kind && statue.name===order.expectedName),
    "この銅像には今は参拝できません。街の銘板を確認してください。");
  requireState(!state.shrinePrayer || state.shrinePrayer.day<order.day,"今日はすでに参拝しました。");
  state.shrinePrayer={day:order.day,kind:order.kind};
  return {event:{type:"shrinePrayer",...activeShrinePrayer(state.shrinePrayer,now)}};
}

module.exports={parseWorship,activeShrinePrayer,readShrineView,applyWorship};
