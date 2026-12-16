// The follower uses the tile the adventurer just left, including at corners.
// An arrival or teleport has no history. Place it on a free adjacent tile.
const vectors={down:[0,1],left:[-1,0],right:[1,0],up:[0,-1]};
function toward(from,to,fallback) {
  if(from.x!==to.x)return to.x>from.x?'right':'left';
  if(from.y!==to.y)return to.y>from.y?'down':'up';
  return fallback;
}
export function arrivalTile(owner,canStand) {
  const direction=owner.facing in vectors?owner.facing:'down';
  for(const facing of [direction,...Object.keys(vectors).filter(value=>value!==direction)]) {
    const [dx,dy]=vectors[facing],x=owner.x-dx,y=owner.y-dy;
    if(canStand(x,y))return {x,y};
  }
  return {x:owner.x,y:owner.y};
}
export function companionStep(from,to,progress,facing,moving) {
  return {x:from.x+(to.x-from.x)*progress,y:from.y+(to.y-from.y)*progress,
    facing:toward(from,to,facing),moving};
}
export function secondArrival(owner,first,canStand) {
  const facing=toward(first,owner,owner.facing);
  return arrivalTile({...first,facing},(x,y)=>(x!==owner.x || y!==owner.y) && canStand(x,y));
}
export function localCompanionTrail(old,owner,scene,canStand) {
  if(old?.scene===scene) {
    const distance=Math.abs(owner.x-old.x)+Math.abs(owner.y-old.y);
    if(!distance)return old;
    if(distance===1)return {scene,x:owner.x,y:owner.y,from:old.to,to:{x:old.x,y:old.y},
      supportFrom:old.supportTo,supportTo:old.to};
  }
  const place=arrivalTile(owner,canStand);
  const second=secondArrival(owner,place,canStand);
  return {scene,x:owner.x,y:owner.y,from:place,to:place,supportFrom:second,supportTo:second};
}

// The row order is also used by art/companions_source.py.
const species=['gel','bat','rat','toadstool','spider','beetle','wolf','skeleton','golem','mage','wyvern','dragon'];
const groveRows=['viper','fairy'];
// One row per model in art/rare_monsters_source.py; these species have one form.
const rareRows=['bell-crab','mirror-moth','star-stag'];
const facingColumn={down:0,left:1,right:2,up:3};
export function companionFrame(companion,pose) {
  if(companion?.kind==='leviathan' && companion.variant===0)
    return {sheet:'leviathan',sx:(facingColumn[pose.facing]??0)*32,sy:0};
  const rareRow=rareRows.indexOf(companion?.kind);
  if(rareRow>=0 && companion.variant===0)
    return {sheet:'rare-companions',sx:(facingColumn[pose.facing]??0)*32,sy:rareRow*32};
  if(!Number.isInteger(companion?.variant) || companion.variant<0 || companion.variant>3)return null;
  const sx=(companion.variant*4+(facingColumn[pose.facing]??0))*32;
  const groveRow=groveRows.indexOf(companion.kind);
  if(groveRow>=0)return {sheet:'grove-companions',sx,sy:groveRow*32};
  const row=species.indexOf(companion.kind);
  return row<0?null:{sx,sy:row*32};
}
