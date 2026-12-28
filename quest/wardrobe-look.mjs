import {GEAR_CATALOG,GEAR_SLOTS} from './gear-catalog.mjs?v=quest-cavern-1';

export function equippedLook(loadout,wardrobe={}) {
  const worn={},levels={},skins={},art={};
  let glow;
  for(const slot of GEAR_SLOTS) {
    const item=loadout[slot];
    if(item) {
      worn[slot]=item.gearId;
      if(item.level)levels[slot]=item.level;
      if(item.nameless?.look)art[slot]=item.nameless.look;
      if(item.nameless?.rings?.hp)glow=item.nameless.rings.combat?2:1;
    }
    if(wardrobe.skins?.[slot])skins[slot]=wardrobe.skins[slot];
  }
  return visibleLook({worn,levels,skins,art,glow,hideHead:wardrobe.hideHead===true,effects:wardrobe.effects!==false});
}

function visibleLook({worn,levels,skins,art={},glow,hideHead,effects}) {
  const visible={weapon:'none',shield:'none',...worn,...skins};
  for(const slot of Object.keys(art))if(skins[slot] || (slot==='head' && hideHead))delete art[slot];
  if(art.head && Object.keys(art).length!==GEAR_SLOTS.length)art.head=art.head.slice(0,32);
  const style={worn,levels,skins,hideHead,effects,...(Object.keys(art).length?{art}:{})};
  if(style.art && glow)style.glow=glow;
  // Classic hand finishes have only three levels. Keep them independent of
  // the server's full-outfit projection and the level shown in town details.
  const finish=slot=>skins[slot] || GEAR_CATALOG[worn[slot]]?.origin==='nameless'?0:levels[slot] || 0;
  return {...visible,...style,shieldLevel:finish('shield'),weaponLevel:finish('weapon'),outfit:JSON.stringify(style)};
}

// Older sessions have only the two legacy presence fields. Never interpret
// those fields as authority for an unlocked appearance.
export function readTownLook(outfit) {
  if(typeof outfit!=='string' || outfit.length>1024)return null;
  try {
    const {worn,levels,skins,hideHead,effects,art={},glow}=JSON.parse(outfit);
    if(typeof hideHead!=='boolean' || typeof effects!=='boolean')return null;
    if(glow!==undefined && glow!==1 && glow!==2)return null;
    if(!art || typeof art!=='object' || Array.isArray(art))return null;
    const valid=(slot,id)=>GEAR_SLOTS.includes(slot) && typeof id==='string' && GEAR_CATALOG[id]?.slot===slot;
    if(!Object.entries(worn).every(([slot,id])=>valid(slot,id)) ||
       !Object.entries(skins).every(([slot,id])=>valid(slot,id) && GEAR_CATALOG[id].origin==='wardrobe') ||
       !Object.entries(levels).every(([slot,n])=>worn[slot] && GEAR_SLOTS.includes(slot) && Number.isSafeInteger(n) && n>0 &&
         (n<=3 || GEAR_CATALOG[worn[slot]]?.origin==='nameless')) ||
       !Object.entries(art).every(([slot,key])=>GEAR_SLOTS.includes(slot) && GEAR_CATALOG[worn[slot]]?.origin==='nameless' &&
         typeof key==='string' && (/^[a-f0-9]{32}$/.test(key) || (slot==='head' && /^[a-f0-9]{64}$/.test(key)))))return null;
    return visibleLook({worn,levels,skins,art,glow,hideHead,effects});
  } catch {return null;}
}
export function legacyHand(id) {
  const design=GEAR_CATALOG[id];
  if(!design)return id;
  return design.origin==='wardrobe' || design.origin==='nameless'?'iron':design.rank || design.permanent?id:design.material;
}
