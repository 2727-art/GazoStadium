"use strict";

const {CROWN_DAILY_MATCH_LIMIT}=require("./crown-circuit");
const DAILY_ACTIONS = new Set(["claimDaily", "guildBait", "claimProofSupplies"]);
const goals = {fishing:{target:10,reward:5}, dungeon:{target:3,reward:20}};
// A previously paid request must still parse before its receipt can be replayed.
const legacyFishingReward = 30;
// Only the server's migrated save opts a player into the lake economy.
// The client protocol version is also sent by ordinary town players.
const rewardLimit=(state,quest)=>quest==="fishing"&&state.fishing?.schemaVersion!==2
  ?legacyFishingReward:goals[quest].reward;
// Old same-day records can contain up to 30 Pay. Keep the original spend and
// claimed flag intact and apply the current cap to both quotes and new payouts.
const payable=(limit,{spent})=>Number.isSafeInteger(spent)&&spent>0?Math.min(spent,limit):0;
const proofSupplies=Object.freeze({herb:2,bait:10,scroll:1});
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
      data.expectedReward<1 || data.expectedReward>(data.quest==="fishing"?legacyFishingReward:goals[data.quest].reward))invalid();
    order.quest=data.quest;order.expectedReward=data.expectedReward;
  }
}
function recordDailyActivity(state,order,{event,payment},time) {
  let quest, key, increment;
  if ((order.action==="landFish" || order.action==="reelLine") && event?.type==="catch" && event.fish) {
    quest="fishing";key="progress";increment=1;
  } else if ((order.action==="runTurn" || order.action==="use") && event?.type==="battle" && event.outcome==="victory") {
    quest="dungeon";key="progress";increment=1;
  } else if (payment?.kind==="quest_item_purchase" && payment.delta<0 &&
      (order.action==="buyBait" || (order.action==="buy" && order.item==="herb"))) {
    quest=order.action==="buyBait"?"fishing":"dungeon";
    key="spent";increment=-payment.delta;
  } else return;
  const daily=recordFor(state,time);
  const entry=daily[quest], limit=key==="spent"?rewardLimit(state,quest):goals[quest].target;
  if (daily.day!==jstDay(time) || entry.claimed || entry[key]>=limit)return;
  state.guildDaily={...daily,[quest]:{...entry,[key]:Math.min(limit,entry[key]+increment)}};
}
function eligibleForBait(state,balance) {
  return balance===0 && state.fishing.bait===0 && !state.fishing.cast &&
    !state.fishing.fish.some(f=>f.origin!=="lake-v2") &&
    !Object.values(state.fishing.tackle?.bait ?? {}).some(count=>count>0);
}
function proofMatchCount(run,day) {
  if(run?.period!=="daily" || run.key!==day || !Number.isInteger(run.matchCount))return 0;
  return Math.max(0,Math.min(CROWN_DAILY_MATCH_LIMIT,run.matchCount));
}
function dailyView(state,balance,time,proofProgress) {
  const daily=recordFor(state,time);
  const resetsAt=Date.parse(daily.day+"T00:00:00+09:00")+dayMs;
  const quests={};
  for (const [quest,goal] of Object.entries(goals)) {
    const entry=daily[quest];
    const reward=rewardLimit(state,quest);
    quests[quest]={...entry,...goal,reward,payable:payable(reward,entry)};
  }
  const claimed=daily.proofClaimed===true;
  const proof=claimed || proofProgress!==undefined?
    {target:CROWN_DAILY_MATCH_LIMIT,progress:claimed?CROWN_DAILY_MATCH_LIMIT:proofProgress,items:proofSupplies,claimed}:null;
  return {day:daily.day,resetsAt,serverNow:time,quests,...(proof?{proof}:{}),
    starterBait:{quantity:starterQuantity,claimed:daily.starterClaimed,
      available:!daily.starterClaimed && eligibleForBait(state,balance)}};
}
function applyDaily(state,order,{balance,receivedAt,now,proofProgress},requireState) {
  requireState(!state.run,"街に戻ってからギルドを利用してください。");
  const daily=recordFor(state,receivedAt);
  requireState(order.day===daily.day && order.day===jstDay(receivedAt) && order.day===jstDay(now),
    "日本時間の日付が変わりました。今日の依頼を確認してください。");
  if (order.action==="claimProofSupplies") {
    requireState(!daily.proofClaimed,"今日の三戦証明の補給品は受取済みです。");
    requireState(proofProgress===CROWN_DAILY_MATCH_LIMIT,"スタジアムで今日の三戦証明を達成してください。");
    const herb=state.inventory.herb+proofSupplies.herb,scroll=state.inventory.scroll+proofSupplies.scroll;
    const bait=state.fishing.bait+proofSupplies.bait;
    requireState([herb,scroll,bait].every(Number.isSafeInteger),"これ以上は補給品を持てません。");
    state.inventory.herb=herb;state.inventory.scroll=scroll;state.fishing.bait=bait;
    state.guildDaily={...daily,proofClaimed:true};
    return {event:{type:"proofSupplies",...proofSupplies}};
  }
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
  const amount=payable(rewardLimit(state,quest),entry);
  requireState(amount>0 && amount===order.expectedReward,"今日の購入費と受取額を確認してください。");
  state.guildDaily={...daily,[quest]:{...entry,claimed:true}};
  return {event:{type:"guildDaily",quest,amount},
    payment:{kind:"quest_daily_"+quest,target:quest,delta:amount}};
}
module.exports={DAILY_ACTIONS,parseDaily,recordDailyActivity,dailyView,applyDaily,jstDay,proofMatchCount};
