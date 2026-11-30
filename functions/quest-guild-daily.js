"use strict";

const DAILY_ACTIONS = new Set(["claimDaily", "guildBait"]);
const goals = {fishing:{target:10,reward:30}, dungeon:{target:3,reward:20}};
const starterQuantity = 3;
const dayMs = 86400000;
const japanOffset = 9 * 3600000;

function jstDay(time) {
  return new Date(time + japanOffset).toISOString().slice(0,10);
}
function recordFor(state,time) {
  const day=jstDay(time);
  // Transactions can retry after another device has already started the next day.
  if (state.guildDaily && state.guildDaily.day>=day) return state.guildDaily;
  return {day,starterClaimed:false,fishing:{progress:0,spent:0,claimed:false},dungeon:{progress:0,spent:0,claimed:false}};
}
function parseDaily(order,data,invalid) {
  if (typeof data.day!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(data.day))invalid();
  order.day=data.day;
  if (order.action==="claimDaily") {
    if (typeof data.quest!=="string" || !Object.hasOwn(goals,data.quest) || !Number.isSafeInteger(data.expectedReward) ||
      data.expectedReward<1 || data.expectedReward>goals[data.quest].reward)invalid();
    order.quest=data.quest;order.expectedReward=data.expectedReward;
  }
}
function recordDailyActivity(state,order,{event,payment},time) {
  let quest, key, increment;
  if (order.action==="reelLine" && event?.type==="catch" && event.fish) {
    quest="fishing";key="progress";increment=1;
  } else if ((order.action==="runTurn" || order.action==="use") && event?.type==="battle" && event.outcome==="victory") {
    quest="dungeon";key="progress";increment=1;
  } else if (payment?.kind==="quest_item_purchase" && payment.delta<0 &&
      (order.action==="buyBait" || (order.action==="buy" && order.item==="herb"))) {
    quest=order.action==="buyBait"?"fishing":"dungeon";
    key="spent";increment=-payment.delta;
  } else return;
  const daily=recordFor(state,time);
  const entry=daily[quest], limit=key==="spent"?goals[quest].reward:goals[quest].target;
  if (daily.day!==jstDay(time) || entry.claimed || entry[key]>=limit)return;
  state.guildDaily={...daily,[quest]:{...entry,[key]:Math.min(limit,entry[key]+increment)}};
}
function eligibleForBait(state,balance) {
  return balance===0 && state.fishing.bait===0 && !state.fishing.cast && !state.fishing.fish.length;
}
function dailyView(state,balance,time) {
  const daily=recordFor(state,time);
  const resetsAt=Date.parse(daily.day+"T00:00:00+09:00")+dayMs;
  const quests={};
  for (const [quest,goal] of Object.entries(goals)) {
    const entry=daily[quest];
    quests[quest]={...goal,...entry,payable:entry.spent};
  }
  return {day:daily.day,resetsAt,serverNow:time,quests,
    starterBait:{quantity:starterQuantity,claimed:daily.starterClaimed,
      available:!daily.starterClaimed && eligibleForBait(state,balance)}};
}
function applyDaily(state,order,{balance,receivedAt,now},requireState) {
  requireState(!state.run,"街に戻ってからギルドを利用してください。");
  const daily=recordFor(state,receivedAt);
  requireState(order.day===daily.day && order.day===jstDay(receivedAt) && order.day===jstDay(now),
    "日本時間の日付が変わりました。今日の依頼を確認してください。");
  if (order.action==="guildBait") {
    requireState(!daily.starterClaimed && eligibleForBait(state,balance),
      "支援の餌は残高・餌・魚籠が空で釣りをしていないときに、1日1回受け取れます。");
    state.fishing.bait+=starterQuantity;
    state.guildDaily={...daily,starterClaimed:true};
    return {event:{type:"guildBait",quantity:starterQuantity}};
  }
  const quest=order.quest,entry=daily[quest];
  requireState(!entry.claimed,"この依頼の報酬は受取済みです。");
  requireState(entry.progress>=goals[quest].target,"依頼の目標を達成してから報告してください。");
  requireState(entry.spent>0 && entry.spent===order.expectedReward,"今日の購入費と受取額を確認してください。");
  state.guildDaily={...daily,[quest]:{...entry,claimed:true}};
  return {event:{type:"guildDaily",quest,amount:entry.spent},
    payment:{kind:"quest_daily_"+quest,target:quest,delta:entry.spent}};
}
module.exports={DAILY_ACTIONS,parseDaily,recordDailyActivity,dailyView,applyDaily};
