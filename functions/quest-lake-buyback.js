"use strict";

const {progressView}=require("./quest-fishing-progress");
const {species}=require("./quest-lake-species");
const {lakeBuybackQuote}=require("./quest-engine/lake-buyback.mjs");
const {jstDay}=require("./quest-guild-daily");

function validPayDay(day){
  if(typeof day!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
  const ms=Date.parse(day+"T00:00:00+09:00");
  return Number.isFinite(ms)&&jstDay(ms)===day;
}

// Rates are Pay per 100 fish. A rank requires every threshold, independently
// of which fish the player kept, ate, displayed or previously sold for G.
const tiers=[
  {tier:"見習い",level:1,catches:0,species:0,rate:1},
  {tier:"初級",level:10,catches:100,species:5,rate:4},
  {tier:"中級",level:30,catches:500,species:10,rate:10},
  {tier:"上級",level:50,catches:1500,species:15,rate:20},
  {tier:"名人",level:75,catches:3000,species:20,rate:30},
  {tier:"太公望",level:99,catches:6000,species:25,rate:40},
];
function buybackView(fishing,now=Date.now()){
  const {level}=progressView(fishing);
  const catches=fishing.progressV2.lakeCatches??0;
  // Count stable lake keys only. The legacy river journal can have the same
  // display names. A released Leviathan is a record but never a sale item.
  let recorded=0;
  for(const {speciesId} of species)if(fishing.journal?.[speciesId]?.count>0)recorded++;
  const index=tiers.findLastIndex(t=>level>=t.level&&catches>=t.catches&&recorded>=t.species);
  const {tier,rate}=tiers[index];
  // Only the paid-fish counter expires. Do not mutate old saves on read.
  const day=jstDay(now),daily=fishing.lake.payDaily;
  const sold=daily?.day===day?daily.sold:0;
  return {tier,rate,day,sold,level,catches,species:recorded,remainder:fishing.lake.payRemainder??0,
    next:tiers[index+1]?{...tiers[index+1]}:null};
}

function paySale(fishing,order,requireState,{receivedAt,now=receivedAt??Date.now()}){
  const current=buybackView(fishing,now);
  const count=order.fishIds.length;
  const {price,remainder,units}=lakeBuybackQuote(current,count);
  const {day,sold}=current;
  // An old request has no daily quote. Only honor it when the entire value,
  // including fractional credit, exactly matches what that client saw.
  const confirmed=order.expectedDay===undefined&&order.expectedSold===undefined?
    units===count*current.rate:order.expectedDay===day&&order.expectedSold===sold;
  requireState(confirmed&&day===jstDay(receivedAt??now)&&!(fishing.lake.payDaily?.day>day)&&
    Number.isSafeInteger(sold+count)&&order.expectedRate===current.rate&&order.expectedRemainder===current.remainder&&
    order.expectedPrice===price,"買取条件が変わりました。査定額と繰越額をもう一度ご確認ください。");
  fishing.lake.payDaily={day,sold:sold+count};
  fishing.lake.payRemainder=remainder;
  const event={type:"lakePaySale",price,rate:current.rate,units,day,sold:sold+count,remainder,fishIds:order.fishIds};
  if(!price)return {event};
  return {event,payment:{kind:"quest_fish_sale",target:"lake-basket",name:"大水域の魚 "+count+"匹",delta:price}};
}

module.exports={buybackView,paySale,validPayDay};
