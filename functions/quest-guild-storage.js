"use strict";

const {loadAccessoryCounts,accessoryCount,addAccessory}=require("./quest-accessory-inventory");
const STORAGE_VERSION=2;
const LEGACY_FIRST_CAPACITY=2;
const LEGACY_MAX_CAPACITY=30;
const FIRST_CAPACITY=10;
const MAX_CAPACITY=100;
const SLOT_PRICE_STEP=500;
const STORAGE_ACTIONS=new Set(["depositGear","withdrawGear","depositAccessory","withdrawAccessory","expandStorage"]);

function nextPrice(capacity) {
  return capacity<MAX_CAPACITY ? (capacity-FIRST_CAPACITY+1)*SLOT_PRICE_STEP : null;
}

function loadStorage(raw,carried,validGear,requireState) {
  if(raw===undefined)return {version:STORAGE_VERSION,capacity:FIRST_CAPACITY,gear:[]};
  // Unversioned saves included two free slots. Validate the original limits
  // before carrying paid slots over to the new allowance on the next write.
  const legacy=raw?.version===undefined;
  const base=legacy?LEGACY_FIRST_CAPACITY:FIRST_CAPACITY;
  requireState((legacy || raw.version===STORAGE_VERSION) && Number.isInteger(raw?.capacity)
    && raw.capacity>=base && raw.capacity<=(legacy?LEGACY_MAX_CAPACITY:MAX_CAPACITY)
    && Array.isArray(raw.gear) && raw.gear.length<=raw.capacity && raw.gear.every(validGear),
    "倉庫の保存状態を確認できません。");
  const ids=new Set(carried.map(item=>item.id));
  for(const item of raw.gear) {
    requireState(!ids.has(item.id),"倉庫の装備記録が重複しています。");
    ids.add(item.id);
  }
  const accessories=loadAccessoryCounts(raw.accessories,requireState);
  requireState(raw.gear.length+accessoryCount(accessories)<=raw.capacity,"倉庫の保管数を確認できません。");
  const capacity=FIRST_CAPACITY+(raw.capacity-base);
  return {version:STORAGE_VERSION,capacity,gear:raw.gear,...(Object.keys(accessories).length?{accessories}:{})};
}

function storageView({capacity,gear,accessories}) {
  const count=accessoryCount(accessories);
  return {capacity,gear,nextCost:nextPrice(capacity),maxCapacity:MAX_CAPACITY,...(count?{accessories,used:gear.length+count}:{})};
}

function applyStorage(state,order,{balance,requireState,catalog,townMaxHp}) {
  const storage=state.guildStorage;
  requireState(!state.run && storage,"倉庫は街のギルドで利用できます。");
  if(order.action==="expandStorage") {
    const cost=nextPrice(storage.capacity);
    requireState(cost!==null,"倉庫は最大まで拡張済みです。");
    requireState(order.expectedCost===cost,"倉庫の拡張料が変わりました。最新の金額を確認してください。");
    requireState(balance>=cost,"倉庫を拡張するAnjuPayが足りません。");
    storage.capacity++;
    return {event:{type:"storageExpansion",capacity:storage.capacity,cost},
      payment:{kind:"quest_storage_expansion",target:"guildStorage",delta:-cost}};
  }
  const depositing=order.action==="depositGear" || order.action==="depositAccessory";
  if(depositing)requireState(storage.gear.length+accessoryCount(storage.accessories)<storage.capacity,"倉庫がいっぱいです。");
  if(order.action==="depositAccessory" || order.action==="withdrawAccessory") {
    const saved=storage.accessories ?? {};
    const from=depositing?state.accessories:saved;
    const to=depositing?saved:state.accessories;
    const id=order.accessoryId;
    requireState(from[id]>0,depositing?"そのアクセサリーは手元にありません。":"そのアクセサリーは倉庫にありません。");
    addAccessory(to,id,1,requireState);
    addAccessory(from,id,-1,requireState);
    if(depositing && !from[id])state.equippedAccessories=state.equippedAccessories.filter(worn=>worn!==id);
    if(Object.keys(saved).length)storage.accessories=saved;
    else delete storage.accessories;
    return {event:{type:order.action,accessoryId:id}};
  }
  const from=depositing?state.gear:storage.gear;
  const index=from.findIndex(item=>item.id===order.itemId);
  requireState(index>=0,depositing?"その装備は手元にありません。":"その装備は倉庫にありません。");
  const [item]=from.splice(index,1);
  const slot=catalog[item.gearId].slot;
  if(depositing) {
    storage.gear.push(item);
    if(state.equipped[slot]===item.id) {
      if(slot==="weapon" || slot==="shield")state.equipped[slot]=null;
      else delete state.equipped[slot];
      if(state.wardrobe)delete state.wardrobe.skins[slot];
      state.adventure.hp=Math.min(state.adventure.hp,townMaxHp(state));
    }
  } else {
    state.gear.push(item);
    // Returning a complete loadout replaces the smith's recovery kit after a wipe.
    if(state.recovery && ["weapon","shield"].every(required=>
      state.gear.some(other=>catalog[other.gearId].slot===required)))state.recovery=null;
  }
  return {event:{type:order.action,itemId:item.id,gearId:item.gearId}};
}

module.exports={STORAGE_ACTIONS,loadStorage,storageView,applyStorage};
