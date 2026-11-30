"use strict";

const FIRST_CAPACITY=2;
const MAX_CAPACITY=30;
const SLOT_PRICE_STEP=500;
const STORAGE_ACTIONS=new Set(["depositGear","withdrawGear","expandStorage"]);

function nextPrice(capacity) {
  return capacity<MAX_CAPACITY ? (capacity-FIRST_CAPACITY+1)*SLOT_PRICE_STEP : null;
}

function loadStorage(raw,carried,validGear,requireState) {
  if(raw===undefined)return {capacity:FIRST_CAPACITY,gear:[]};
  requireState(Number.isInteger(raw?.capacity) && raw.capacity>=FIRST_CAPACITY && raw.capacity<=MAX_CAPACITY
    && Array.isArray(raw.gear) && raw.gear.length<=raw.capacity && raw.gear.every(validGear),
    "倉庫の保存状態を確認できません。");
  const ids=new Set(carried.map(item=>item.id));
  for(const item of raw.gear) {
    requireState(!ids.has(item.id),"倉庫の装備記録が重複しています。");
    ids.add(item.id);
  }
  return {capacity:raw.capacity,gear:raw.gear};
}

function storageView({capacity,gear}) {
  return {capacity,gear,nextCost:nextPrice(capacity),maxCapacity:MAX_CAPACITY};
}

function applyStorage(state,order,{balance,requireState,catalog,townMaxHp}) {
  const storage=state.guildStorage;
  requireState(!state.run,"倉庫は街のギルドで利用できます。");
  if(order.action==="expandStorage") {
    const cost=nextPrice(storage.capacity);
    requireState(cost!==null,"倉庫は最大まで拡張済みです。");
    requireState(order.expectedCost===cost,"倉庫の拡張料が変わりました。最新の金額を確認してください。");
    requireState(balance>=cost,"倉庫を拡張するAnjuPayが足りません。");
    storage.capacity++;
    return {event:{type:"storageExpansion",capacity:storage.capacity,cost},
      payment:{kind:"quest_storage_expansion",target:"guildStorage",delta:-cost}};
  }
  const depositing=order.action==="depositGear";
  if(depositing)requireState(storage.gear.length<storage.capacity,"倉庫がいっぱいです。");
  const from=depositing?state.gear:storage.gear;
  const index=from.findIndex(item=>item.id===order.itemId);
  requireState(index>=0,depositing?"その装備は手元にありません。":"その装備は倉庫にありません。");
  const [item]=from.splice(index,1);
  const slot=catalog[item.gearId].slot;
  if(depositing) {
    storage.gear.push(item);
    if(state.equipped[slot]===item.id) {
      state.equipped[slot]=null;
      state.adventure.hp=Math.min(state.adventure.hp,townMaxHp(state));
    }
  } else {
    state.gear.push(item);
    // Returning a complete loadout replaces the smith's recovery kit after a wipe.
    if(state.recovery && state.gear.some(other=>catalog[other.gearId].slot!==slot))state.recovery=null;
  }
  return {event:{type:order.action,itemId:item.id,gearId:item.gearId}};
}

module.exports={STORAGE_ACTIONS,loadStorage,storageView,applyStorage};
