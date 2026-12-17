"use strict";

const {GEAR_SLOTS}=require("./quest-engine/gear-catalog.mjs");
// The catalogue and filenames stay on the server. Each sheet contains one
// piece in its current finish, with the two travelers and all walking poses.
const finishes=require("./quest-nameless-art.json");
function finish(level) {
  if (!Number.isSafeInteger(level) || level<0 || level>10) return null;
  return finishes[level<3?0:level<5?1:level<8?2:level<10?3:4];
}
function namelessArt(slot,level,items=[]) {
  const stage=finish(level);
  if (!stage || !GEAR_SLOTS.includes(slot)) return {};
  let look=stage.looks[slot];
  if (slot==="head") {
    // An isolated high-level piece must never reveal an unearned full outfit.
    const levels=GEAR_SLOTS.map(s=>items.find(g=>g?.gearId===s+"-nameless")?.level);
    if (levels.every(n=>finish(n))) look+=finish(Math.min(...levels)).aura;
  }
  return {icon:"./assets/relics/"+stage.icons[slot]+".webp",look};
}

module.exports={namelessArt};
