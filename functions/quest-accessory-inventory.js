"use strict";

const {ACCESSORIES,ACCESSORY_SLOTS}=require("./quest-engine/accessories.mjs");

function loadAccessoryCounts(raw,requireState) {
  if(raw===undefined)return {};
  requireState(raw && typeof raw==="object" && !Array.isArray(raw) &&
    Object.entries(raw).every(([id,count])=>Object.hasOwn(ACCESSORIES,id) && Number.isSafeInteger(count) && count>0),
    "アクセサリーの所持記録を確認できません。");
  return {...raw};
}

function loadAccessories(raw,requireState) {
  const accessories=loadAccessoryCounts(raw.accessories,requireState);
  const equippedAccessories=raw.equippedAccessories===undefined?[]:raw.equippedAccessories;
  requireState(Array.isArray(equippedAccessories) && equippedAccessories.length<=ACCESSORY_SLOTS &&
    new Set(equippedAccessories).size===equippedAccessories.length &&
    equippedAccessories.every(id=>typeof id==="string" && Object.hasOwn(accessories,id)),
    "アクセサリーの装備記録を確認できません。");
  return {accessories,equippedAccessories:[...equippedAccessories]};
}

function accessoryCount(counts) {
  return Object.values(counts ?? {}).reduce((sum,count)=>sum+count,0);
}

function addAccessory(counts,id,change,requireState) {
  const count=(counts[id] ?? 0)+change;
  requireState(Number.isSafeInteger(count) && count>=0,"アクセサリーの所持数を確認してください。");
  if(count===0)delete counts[id];
  else counts[id]=count;
}

module.exports={loadAccessoryCounts,loadAccessories,accessoryCount,addAccessory};
