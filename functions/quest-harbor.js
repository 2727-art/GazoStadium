"use strict";

const {catForm}=require("./quest-lake");
const {progressView}=require("./quest-fishing-progress");
const BOAT_COST=60;
const fields={
  buyBoat:["expectedCost"],adoptCat:["coatId","name"],renameCat:["name"],
  setCatForm:["selectedForm"],departLake:[],returnTown:[],
};
const HARBOR_ACTIONS=new Set(Object.keys(fields));

function cleanCatName(name){
  if(typeof name!=="string")return null;
  const value=name.normalize("NFC").trim();
  if(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(value)||
      Array.from(value).length>12)return null;
  return value;
}
function parseHarbor(data,invalid){
  const action=data.action,keys=fields[action];
  if(!keys||Object.keys(data).some(k=>!["action","requestId","expectedUid","fishingVersion",...keys].includes(k)))invalid();
  const order={action};
  for(const key of keys){
    let value=data[key];
    if(key==="name"){
      value=cleanCatName(value);
      if(value===null)invalid();
    }
    if(key==="expectedCost"&&![0,BOAT_COST].includes(value))invalid();
    if(key==="coatId"&&(!Number.isInteger(value)||value<0||value>5))invalid();
    if(key==="selectedForm"&&![null,0,1,2].includes(value))invalid();
    order[key]=value;
  }
  return order;
}

function applyHarbor(state,order,{balance,now},requireState){
  const {action}=order, f=state.fishing, lake=f.lake, cat=lake.companion;
  if(action==="returnTown"){
    requireState(lake.away===true,"すでに街に戻っています。");
    // Ending an unfinished cast does not refund consumed bait.
    delete lake.cast;
    lake.away=false;
    if(lake.dragonOffer){
      state.leviathan={wins:state.leviathan?.wins??0,encounter:{
        id:lake.dragonOffer,phase:"offer",revision:0,startedAt:now}};
      delete lake.dragonOffer;
    }
    return {event:{type:"returned"}};
  }
  if(action==="renameCat"||action==="setCatForm"){
    requireState(cat,"船着き場でなかまを選んでください。");
    if(action==="renameCat")cat.name=order.name;
    else {
      const unlocked=catForm(cat.exp);
      requireState(order.selectedForm===null||order.selectedForm<=unlocked,"まだ選べない姿です。");
      cat.auto=order.selectedForm===null;
      cat.selectedForm=order.selectedForm??unlocked;
    }
    return {event:{type:action}};
  }
  requireState(!lake.away&&!f.cast,"一投を終えて、街の船着き場に戻ってください。");
  if(action==="buyBoat"){
    requireState(!lake.boat,"ボートは購入済みです。");
    // River XP can include bonuses. Use the same catch counter as the pier UI.
    const price=progressView(f).lifetimeCatches>=BOAT_COST?0:BOAT_COST;
    requireState(order.expectedCost===price,"価格を確認し直してください。");
    requireState(balance>=price,"残高が足りません。川で累計60尾を釣ると無料で引き換えられます。");
    lake.boat=true;
    return {event:{type:"boat",price},payment:price?
      {kind:"quest_item_purchase",target:"fishingBoat",name:"水鏡の木製ボート",delta:-price}:null};
  }
  if(action==="adoptCat"){
    requireState(!cat,"なかまはすでに決まっています。");
    lake.companion={coatId:order.coatId,name:order.name,exp:0,selectedForm:0,auto:true};
    return {event:{type:"adopted"}};
  }
  requireState(action==="departLake"&&lake.boat&&cat,"ボートとなかまの猫が揃うと出航できます。");
  lake.away=true;
  return {event:{type:"departed"}};
}
module.exports={HARBOR_ACTIONS,parseHarbor,applyHarbor,cleanCatName};
