// Local motion advances one tile per 150 ms. Start a burst immediately, send
// the next two tiles together, then send groups of three while it continues.
const END_DELAY_MS=190;
const BURST_GAP_MS=350;
function stepDirection(from,to) {
  const dx=to.x-from.x,dy=to.y-from.y;
  if(dx===1 && dy===0)return 'r';
  if(dx===-1 && dy===0)return 'l';
  if(dx===0 && dy===1)return 'd';
  if(dx===0 && dy===-1)return 'u';
  return '';
}

export function createWalkSender(initial,{write,onError,nextSequence,now=()=>performance.now(),
  schedule=setTimeout,unschedule=clearTimeout}) {
  let observed={...initial},sent={...initial},trail='',batchSize=2,lastStep=-Infinity;
  let timer=null,inFlight=Promise.resolve(),closed=false;

  function clearTimer() {
    if(timer!==null)unschedule(timer);
    timer=null;
  }
  function flush(clearTrail=false) {
    clearTimer();
    if(closed)return inFlight;
    const patch={};
    for(const key of Object.keys(observed)) {
      if(sent[key]!==observed[key])patch[key]=observed[key];
    }
    if(clearTrail)patch.walk=null;
    else if(trail)patch.walk=nextSequence()+':'+trail;
    trail='';
    if(Object.keys(patch).length) {
      sent={...observed};
      // Firebase queues writes in order on the connection. Waiting for the
      // latest ack also barriers an invite behind earlier movement packets.
      inFlight=write(patch);
      inFlight.catch(onError);
    }
    return inFlight;
  }
  function update(next) {
    if(closed)return;
    const moved=observed.x!==next.x || observed.y!==next.y;
    const direction=stepDirection(observed,next);
    const time=now(),starting=time-lastStep>BURST_GAP_MS;
    if(moved && starting && trail)flush();
    const appearanceChanged=Object.keys(next).some(key=>
      key!=='x' && key!=='y' && key!=='facing' && observed[key]!==next[key]);
    observed={...next};
    if(!moved){flush();return;}
    if(!direction) {
      // Spawn, restore or warp: an intermediate straight line may cross water.
      lastStep=-Infinity;flush(true);return;
    }
    lastStep=time;trail+=direction;
    if(starting) {
      batchSize=2;flush();
    } else if(trail.length>=batchSize) {
      batchSize=3;flush();
    } else if(appearanceChanged) {
      flush();
    } else {
      clearTimer();
      timer=schedule(()=>flush(),END_DELAY_MS);
    }
  }
  function close() {closed=true;clearTimer();trail='';}
  return {update,flush,close};
}

// A quiet session keeps its real tile locally. Its last published tile is
// hidden until the first visible neighbor and the fresh pose are ready.
export function createAudienceWalkSender(initial,options) {
  let latest={...initial},walking=null,pending=Promise.resolve(),closed=false;
  function write(patch) {
    pending=options.write(patch);
    return pending;
  }
  function publish(patch) {write(patch).catch(options.onError);}
  function setAudience(hasNeighbors) {
    if(closed || Boolean(walking)===hasNeighbors)return;
    if(hasNeighbors) {
      walking=createWalkSender(latest,{...options,write});
      publish({...latest,walk:null,sharing:true});
    } else {
      walking.close();walking=null;
      publish({sharing:false});
    }
  }
  function update(next) {
    if(closed)return;
    const previous=latest;
    latest={...next};
    if(walking) {walking.update(latest);return;}
    // Other features, including the cross-channel seeker's name, still use
    // appearance data. A cosmetic change must not also publish a quiet tile.
    const patch={};
    for(const key of Object.keys(latest)) {
      if(key!=='x' && key!=='y' && key!=='facing' && latest[key]!==previous[key])patch[key]=latest[key];
    }
    if(Object.keys(patch).length)publish(patch);
  }
  function flush() {
    walking?.flush();
    return pending;
  }
  function close() {closed=true;walking?.close();walking=null;}
  return {update,setAudience,flush,close};
}
