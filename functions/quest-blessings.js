"use strict";

const {validAwardId,validRankCursor}=require("./quest-marks");
const blessingNames=["attack","defense","vitality","adventure","fishing","loot"];
const BLESSING_ACTIONS=new Set(["claimRankMarks","upgradeBlessing"]);

function loadBlessingRanks(saved) {
  const ranks={};
  for(const name of blessingNames) {
    const rank=saved?.[name];
    if(Number.isSafeInteger(rank) && rank>0)ranks[name]=rank;
  }
  return ranks;
}

function parseRankPage(data,invalid) {
  const cursor=data.cursor ?? null;
  if(!validRankCursor(cursor))return invalid();
  return {action:"rankRewards",cursor};
}

function parseBlessingOrder(order,data,invalid) {
  if(order.action==="claimRankMarks") {
    const ids=data.awardIds;
    if(!Array.isArray(ids) || ids.length<1 || ids.length>20 || !ids.every(validAwardId) ||
      new Set(ids).size!==ids.length)return invalid();
    order.awardIds=[...ids].sort();
  } else {
    if(!blessingNames.includes(data.blessing) || !Number.isSafeInteger(data.expectedRank) || data.expectedRank<0 ||
      !Number.isSafeInteger(data.expectedCost) || data.expectedCost<2)return invalid();
    Object.assign(order,{blessing:data.blessing,expectedCost:data.expectedCost,expectedRank:data.expectedRank});
  }
  return order;
}

function applyUpgrade(state,order,requireState) {
  requireState(!state.run,"街に戻ってからギルドを利用してください。");
  const rank=state.blessings[order.blessing] ?? 0;
  const cost=2*(rank+1);
  requireState(rank===order.expectedRank && Number.isSafeInteger(cost) && cost===order.expectedCost,
    "加護の段階が変わりました。効果と必要な証をもう一度確認してください。");
  requireState(Number.isSafeInteger(state.marks) && state.marks>=cost,"貼り合いの証が足りません。");
  state.marks-=cost;
  state.blessings={...state.blessings,[order.blessing]:rank+1};
  return {event:{type:"blessingUpgrade",blessing:order.blessing,rank:rank+1,cost}};
}

module.exports={BLESSING_ACTIONS,loadBlessingRanks,parseRankPage,parseBlessingOrder,applyUpgrade};
