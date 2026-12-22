"use strict";

const {RODS,UPGRADES,MAX_UPGRADE,upgradeCost,BAITS,BAIT_PACK,baitExchangeLevel}=require("./quest-engine/tackle.mjs");

// A rod tier includes all preceding unlocks. Keep tackle with fishing, outside
// the adventurer's carried gear, to survive both dungeon and sea dragon losses.
function tackleView(fishing) {
  const {rod=0,upgrades={},bait={}}=fishing.tackle ?? {};
  return {rod,upgrades,bait};
}

function parseExchange(order,data,invalid) {
  const {kind,item,expectedRank,expectedCost}=data;
  const known=kind==="rod" ? Number.isInteger(item) && item>0 && item<RODS.length :
    typeof item==="string" && ((kind==="upgrade" && Object.hasOwn(UPGRADES,item)) ||
      (kind==="bait" && Object.hasOwn(BAITS,item)));
  if(!known || !Number.isSafeInteger(expectedRank) || expectedRank<0 ||
      !Number.isSafeInteger(expectedCost) || expectedCost<1)invalid();
  Object.assign(order,{kind,item,expectedRank,expectedCost});
}

function checkBaitLevel(item,level,requireState) {
  const {name,minLevel}=BAITS[item];
  requireState(level>=minLevel,name+"は釣りLv."+minLevel+"から利用できます。");
}

function applyExchange(state,order,level,requireState) {
  const {kind,item,expectedRank,expectedCost}=order;
  const tackle=tackleView(state.fishing);
  let cost,rank;
  if(kind==="rod") {
    rank=tackle.rod;
    requireState(item===rank+1,"釣竿は低いランクから順に交換してください。");
    cost=RODS[item].cost;
    tackle.rod=item;
  } else if(kind==="upgrade") {
    requireState(tackle.rod===RODS.length-1,"太公望の釣竿を手に入れると強化できます。");
    rank=tackle.upgrades[item] ?? 0;
    requireState(rank<MAX_UPGRADE,"この強化は上限に達しています。");
    cost=upgradeCost(rank);
    tackle.upgrades={...tackle.upgrades,[item]:rank+1};
  } else {
    const min=baitExchangeLevel(item,state.fishing.schemaVersion===2);
    requireState(level>=min,BAITS[item].name+"は釣りLv."+min+"から交換できます。");
    rank=tackle.bait[item] ?? 0;
    requireState(Number.isSafeInteger(rank+BAIT_PACK),"これ以上は特殊餌を持てません。");
    cost=BAITS[item].cost;
    tackle.bait={...tackle.bait,[item]:rank+BAIT_PACK};
  }
  requireState(rank===expectedRank && cost===expectedCost,"交換条件が変わりました。所持数と必要な証を確認してください。");
  requireState(Number.isSafeInteger(state.marks) && state.marks>=cost,"貼り合いの証が足りません。");
  state.marks-=cost;
  state.fishing.tackle=tackle;
  return {event:{type:"tackleExchange",kind,item,cost}};
}

module.exports={tackleView,parseExchange,checkBaitLevel,applyExchange};
