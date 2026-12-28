// Read the same six slots as the town. Only the weapon and shield are
// selectable on board. Gear bonuses for a cast are still decided on the server.
import {GEAR_CATALOG,GEAR_SLOTS,equippedPower,gearAbilities} from './gear-catalog.mjs?v=quest-cavern-1';
import {displayGear,gearIcon} from './forge.mjs?v=quest-cavern-1';
import {maxHp} from './dungeon-battle.mjs?v=quest-cavern-1';
export {GEAR_CATALOG as catalog,displayGear};

function loadout(q,pair) {
  return Object.fromEntries(GEAR_SLOTS.map(slot=>{
    const item=q.gear.find(g=>g.id===pair[slot]);
    return [slot,GEAR_CATALOG[item?.gearId]?.slot===slot?item:null];
  }));
}
export function preview(q,pair) {
  const gear=loadout(q,pair);
  const describe=item=>({id:item?.gearId??'',level:item?.level??0,power:equippedPower(item)});
  return {weapon:describe(gear.weapon),shield:describe(gear.shield),
    dragonBane:gearAbilities(gear.weapon).some(a=>a.id==='dragonBane'&&a.value>0)};
}
export function hpLimit(q) {
  return maxHp({...q.adventure,gearLoadout:loadout(q,q.equipped),blessings:q.blessings??{}});
}
export function icon(item) {
  return new URL(item.nameless?.icon || gearIcon(item.gearId),import.meta.url).href;
}
