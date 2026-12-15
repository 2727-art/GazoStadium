import {GEAR_CATALOG,GEAR_SLOTS} from './gear-catalog.mjs?v=wardrobe-v1';

export function equippedLook(loadout,wardrobe={}) {
  const worn={},levels={},skins={};
  for(const slot of GEAR_SLOTS) {
    const item=loadout[slot];
    if(item) {
      worn[slot]=item.gearId;
      if(item.level)levels[slot]=item.level;
    }
    if(wardrobe.skins?.[slot])skins[slot]=wardrobe.skins[slot];
  }
  return visibleLook({worn,levels,skins,hideHead:wardrobe.hideHead===true,effects:wardrobe.effects!==false});
}

function visibleLook({worn,levels,skins,hideHead,effects}) {
  const visible={weapon:'none',shield:'none',...worn,...skins};
  return {...visible,hideHead,effects,worn,skins,levels,
    shieldLevel:skins.shield?0:levels.shield || 0,weaponLevel:skins.weapon?0:levels.weapon || 0,
    outfit:JSON.stringify({worn,levels,skins,hideHead,effects})};
}

// Older sessions have only the two legacy presence fields. Never interpret
// those fields as authority for an unlocked appearance.
export function readTownLook(outfit) {
  if(typeof outfit!=='string' || outfit.length>1024)return null;
  try {
    const {worn,levels,skins,hideHead,effects}=JSON.parse(outfit);
    if(typeof hideHead!=='boolean' || typeof effects!=='boolean')return null;
    const valid=(slot,id)=>GEAR_SLOTS.includes(slot) && typeof id==='string' && GEAR_CATALOG[id]?.slot===slot;
    if(!Object.entries(worn).every(([slot,id])=>valid(slot,id)) ||
       !Object.entries(skins).every(([slot,id])=>valid(slot,id) && GEAR_CATALOG[id].origin==='wardrobe') ||
       !Object.entries(levels).every(([slot,n])=>worn[slot] && GEAR_SLOTS.includes(slot) && Number.isInteger(n) && n>0 && n<=3))return null;
    return visibleLook({worn,levels,skins,hideHead,effects});
  } catch {return null;}
}
export function legacyHand(id) {
  const design=GEAR_CATALOG[id];
  if(!design)return id;
  return design.origin==='wardrobe'?'iron':design.rank || design.permanent?id:design.material;
}
