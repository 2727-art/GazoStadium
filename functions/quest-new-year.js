"use strict";

const {jstDay}=require("./quest-guild-daily");

// A fixed event window. Never renew automatically in subsequent winters.
const startsAt=Date.parse("2027-01-01T00:00:00+09:00");
const endsAt=Date.parse("2027-01-08T00:00:00+09:00");
const ranks=["super","great","treasure","power","fish","loot"];
const cutoffs=[5,20,40,65,85,100];

function newYearView(saved,now) {
  if(!(now>=startsAt && now<endsAt))return null;
  const day=jstDay(now);
  const rank=saved?.day===day && ranks.includes(saved.rank)?saved.rank:null;
  return {day,rank,expiresAt:Date.parse(day+"T00:00:00+09:00")+86400000};
}

function applyNewYear(state,order,{receivedAt,now,newYearRoll},maxHp,requireState) {
  const current=newYearView(state.newYear,now);
  requireState(current && current.day===order.day && jstDay(receivedAt)===current.day,
    "日本時間の日付が変わったか、お正月の催しが終了しました。");
  requireState(!state.run && !state.fishing?.cast && !state.fishing?.lake?.away,
    "釣りや探索を終えて、街の鏡餅を調べてください。");
  // Firestore serializes this check, the fortune and the free heal on the
  // player's inventory document. A different request ID can only heal again.
  const drawn=!current.rank;
  if(drawn) {
    requireState(!state.newYear || state.newYear.day<current.day,"今日のおみくじの記録を確認できません。");
    requireState(Number.isInteger(newYearRoll) && newYearRoll>=0 && newYearRoll<100,"おみくじを引けませんでした。");
    current.rank=ranks[cutoffs.findIndex(limit=>newYearRoll<limit)];
  }
  state.newYear=current;
  const amount=maxHp-state.adventure.hp;
  state.adventure.hp=maxHp;
  return {event:{type:"newYear",day:current.day,rank:current.rank,amount,drawn}};
}

module.exports={newYearView,applyNewYear};
