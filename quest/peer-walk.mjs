// The wire pose remains the authority for talking and duels. These segments
// are only the path the map has yet to draw.
import {COLS,ROWS} from './game-core.mjs?v=quest-cavern-1';
import {arrivalTile,companionStep,secondArrival} from './companion-trail.mjs?v=rare-cave-v1';

const directions = {
  u: {dx:0,dy:-1,facing:'up'},
  d: {dx:0,dy:1,facing:'down'},
  l: {dx:-1,dy:0,facing:'left'},
  r: {dx:1,dy:0,facing:'right'},
};
const TILE_MS=150;
const MAX_QUEUED_STEPS=7;

function packetFor(peer) {
  const match=typeof peer.walk==='string' && /^([1-9][0-9]{0,11}):([udlr]{1,3})$/.exec(peer.walk);
  return match ? {sequence:Number(match[1]),route:match[2]} : null;
}

function standing(peer,sequence=0) {
  return {peer,sequence,segments:[],initialFacing:peer.facing,lastPacketAt:-Infinity,stepMs:TILE_MS,warmPair:false};
}

export function samplePeerWalk(walk,time) {
  for(const segment of walk.segments) {
    if(time>=segment.end)continue;
    const progress=Math.max(0,(time-segment.start)/(segment.end-segment.start));
    return {
      x:segment.x+segment.direction.dx*progress,
      y:segment.y+segment.direction.dy*progress,
      facing:segment.direction.facing,
      moving:time>=segment.start,
    };
  }
  const {x,y,facing}=walk.peer;
  return {x,y,facing,moving:false};
}

function trailTiles(owner,history,canStand) {
  const first=history.behind || arrivalTile({...owner,facing:history.initialFacing},canStand);
  const second=history.secondBehind || (history.behind
    ? arrivalTile({...first,facing:history.initialFacing},canStand)
    : secondArrival({...owner,facing:history.initialFacing},first,canStand));
  return [first,second];
}
export function samplePeerCompanion(walk,time,canStand,slot=0) {
  for(const seg of walk.segments) {
    if(time>=seg.end)continue;
    const tiles=trailTiles(seg,seg,canStand);
    const progress=Math.max(0,(time-seg.start)/(seg.end-seg.start));
    return companionStep(tiles[slot],slot===1?tiles[0]:seg,progress,seg.direction.facing,time>=seg.start);
  }
  const tile=trailTiles(walk.peer,walk,canStand)[slot];
  return {...tile,facing:walk.peer.facing,moving:false};
}

function adjacentDirection(from,to) {
  return Object.keys(directions).find(code=>
    from.x+directions[code].dx===to.x && from.y+directions[code].dy===to.y);
}

export function receivePeerWalk(old,peer,now,reduceMotion=false) {
  const packet=packetFor(peer);
  const seq=packet?.sequence || 0;
  if(!old)return standing(peer,seq);
  if(packet && seq<old.sequence)return old;
  const sameTile=old.peer.x===peer.x && old.peer.y===peer.y;
  // An upgraded sender removes its route on a teleport or a fresh admission.
  // The same endpoint can still have several old steps waiting to be drawn.
  if(old.sequence && !packet)return standing(peer);
  if(packet && seq===old.sequence && !sameTile)return standing(peer,seq);
  if(sameTile && (!packet || seq===old.sequence)) {
    // Equipment, heartbeats and turns in place can arrive mid-animation.
    return {...old,peer,sequence:seq};
  }
  // Older browsers send one tile at a time. If any path prefix was missed,
  // snap to the known endpoint instead of inventing a line through scenery.
  const route=packet ? packet.route : adjacentDirection(old.peer,peer);
  if(!route || (packet && old.sequence && seq!==old.sequence+1))return standing(peer,seq);
  const segments=old.segments.filter(segment=>segment.end>now);
  if(segments.length+route.length>MAX_QUEUED_STEPS)return standing(peer,seq);
  const elapsed=now-old.lastPacketAt;
  const first=Boolean(packet && route.length===1 && elapsed>350 && !segments.length);
  const warmPair=Boolean(packet && old.warmPair && route.length===2 && elapsed<550);
  let stepMs=old.stepMs;
  if(first)stepMs=TILE_MS;
  else if(packet && elapsed>0 && elapsed<650) {
    const observed=Math.min(180,Math.max(135,elapsed/route.length));
    stepMs=(stepMs+observed)/2;
  }

  // The sender ramps from one step to two, then three at a time. Start the
  // first stride promptly and spread the short opening batches over the gap
  // to the next one. Subsequent batches keep about two frames of jitter room.
  let cursor=Math.max(segments.at(-1)?.end ?? now,now+(first?24:0));
  const nextBatch=first ? 2 : warmPair ? 3 : route.length;
  const budget=packet ? nextBatch*stepMs+32-(cursor-now) : TILE_MS;
  const duration=Math.max(85,Math.min(first?315:warmPair?250:195,budget/route.length));
  let x=old.peer.x,y=old.peer.y,behind=old.behind,secondBehind=old.secondBehind;
  const initialFacing=old.initialFacing || old.peer.facing;
  for(const code of route) {
    const direction=directions[code];
    segments.push({x,y,direction,behind,secondBehind,initialFacing,start:cursor,end:cursor+duration});
    secondBehind=behind;
    behind={x,y};
    x+=direction.dx;y+=direction.dy;cursor+=duration;
    if(x<0 || x>=COLS || y<0 || y>=ROWS)return standing(peer,seq);
  }
  if(x!==peer.x || y!==peer.y)return standing(peer,seq);
  return {peer,sequence:seq,segments:reduceMotion?[]:segments,lastPacketAt:now,stepMs,warmPair:first,behind,secondBehind,initialFacing};
}
