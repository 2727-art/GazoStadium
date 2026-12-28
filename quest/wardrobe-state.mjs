import {GEAR_CATALOG} from './gear-catalog.mjs?v=quest-cavern-1';

export const slotNames=Object.freeze({head:'兜',body:'鎧',legs:'脚',weapon:'武器',shield:'盾',arms:'腕'});
export const slots=Object.keys(slotNames);
export const series=Object.freeze({holy:'聖騎士',dragon:'黒竜',frost:'氷晶',flame:'紅蓮',moon:'月影',leaf:'翠嵐',star:'星詠み',beast:'神獣'});
export const seriesSkins=style=>Object.fromEntries(slots.map(slot=>[slot,slot+'-'+style]));

export function uniqueLimitReached(view,item) {
  const design=GEAR_CATALOG[item.gearId];
  if(!design.unique)return false;
  const other=new Set(slots.filter(slot=>slot!==design.slot).map(slot=>view.equipped[slot]));
  return view.gear.filter(piece=>other.has(piece.id) && GEAR_CATALOG[piece.gearId].unique).length>=2;
}

export function wornItems(view) {
  const carried=new Map(view.gear.map(item=>[item.id,item]));
  return Object.fromEntries(slots.map(slot=>[slot,carried.get(view.equipped[slot]) || null]));
}

// Each physical copy retains its own rolled abilities. Trial pieces carry only a
// design ID. They must never be included in a loadout or assigned inventory IDs.
export function choices(view,slot,appearance) {
  const owned=appearance?[]:view.gear.filter(item=>GEAR_CATALOG[item.gearId].slot===slot);
  const displayed=new Set(owned.map(item=>item.gearId));
  const options=owned.map(item=>({gearId:item.gearId,item,available:true}));
  for(const [gearId,design] of Object.entries(GEAR_CATALOG)) {
    if(design.slot!==slot || design.origin!=='wardrobe' || displayed.has(gearId))continue;
    options.push({gearId,available:appearance && view.wardrobe.unlocked.includes(gearId)});
  }
  return options;
}

export function appearanceOrder(view,appearance) {
  if(!view?.wardrobe || view.run || !view.ownerUid)return null;
  const {skins,hideHead,effects}=appearance;
  if(Object.entries(skins).some(([slot,id])=>{
    const def=GEAR_CATALOG[id];
    return !slots.includes(slot) || def?.slot!==slot || def.origin!=='wardrobe' || !view.wardrobe.unlocked.includes(id);
  }))return null;
  return {action:'setWardrobe',skins:{...skins},hideHead:Boolean(hideHead),effects:Boolean(effects),expectedUid:view.ownerUid};
}

export function gearOrder(view,slot,item,remove=false) {
  if(!item || GEAR_CATALOG[item.gearId]?.slot!==slot || view.run?.snapshot.battle ||
    !view.gear.some(other=>other.id===item.id && other.gearId===item.gearId))return null;
  if(remove) {
    if(slot==='weapon' || view.equipped[slot]!==item.id)return null;
    return {action:slot==='shield'?'unequipShield':'unequipGear',itemId:item.id};
  }
  if(view.equipped[slot]===item.id || uniqueLimitReached(view,item))return null;
  return {action:'equipGear',itemId:item.id};
}
