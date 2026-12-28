// Shows the 2.5D cave in front of the flat field while the traveler is
// underground. The flat field keeps the town, pointer and keyboard focus, and
// takes over whenever the cave is still loading, unsupported or too slow.
import {TOWN_TARGETS,generateFloor} from '../game-core.mjs?v=quest-cavern-1';

const VERSION='quest-cavern-1';
const FLAT_INTERVAL=24, DIALOG_INTERVAL=90;
const sample=60, settle=12;

function supported() {
  const probe=document.createElement('canvas').getContext('webgl2');
  if(!probe)return false;
  const ok=Boolean(probe.getExtension('EXT_color_buffer_float') || probe.getExtension('EXT_color_buffer_half_float'));
  probe.getExtension('WEBGL_lose_context')?.loseContext();
  return ok;
}

async function loadParts() {
  const at=file=>new URL(file,import.meta.url).href;
  const known=globalThis.THREE?.REVISION==='160'?globalThis:null;
  const [view,{THREE}]=await Promise.all([import('./view.mjs?v=quest-cavern-1'),known || import('./three.mjs?v=quest-cavern-1')]);
  return {view,THREE,assets:await view.loadCavern(name=>at('../assets/cavern/'+name+'?v='+VERSION))};
}

// A driver may accept every call and still show nothing. Real frames always
// contain lit rock, so one flat colour means the picture failed.
function isBlank(canvas) {
  const small=document.createElement('canvas');small.width=24;small.height=16;
  const c=small.getContext('2d',{willReadFrequently:true});c.drawImage(canvas,0,0,24,16);
  const pixels=c.getImageData(0,0,24,16).data;let low=255,high=0;
  for(let i=0;i<pixels.length;i+=4){const v=Math.max(pixels[i],pixels[i+1],pixels[i+2]);low=Math.min(low,v);high=Math.max(high,v);}
  return high-low<10;
}

export function withCavern(canvas,flat,images,{enabled=true}={}) {
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let off=!enabled || !supported(), quality=matchMedia('(pointer: coarse)').matches?'light':'high';
  let parts=null,loading=false,retryAt=0;
  let deep=null,front=null,shown=false,leftAt=0,losses=0,lostAt=0,floor='';
  let gaps=[],lastDraw=0,scene=null;

  function load() {
    if(off || parts || loading || performance.now()<retryAt)return;
    loading=true;
    loadParts().then(value=>{parts=value;}).catch(error=>{
      console.warn('洞窟の立体表示を読み込めませんでした。',error);retryAt=performance.now()+30000;
    }).finally(()=>{loading=false;});
  }
  function open() {
    front=document.createElement('div');front.className='cavern-view';front.setAttribute('aria-hidden','true');
    const picture=document.createElement('canvas');front.append(picture);canvas.after(front);
    picture.addEventListener('webglcontextlost',event=>{
      if(!deep || !front?.contains(picture))return;
      event.preventDefault();
      // Phones drop the context of a hidden page. Repeated losses in a short
      // time mean the device cannot hold the cave.
      const now=performance.now();losses=now-lostAt<60000?losses+1:1;lostAt=now;
      if(losses>2)off=true;
      close();
    });
    try {deep=parts.view.makeCavern(picture,{THREE:parts.THREE,assets:parts.assets,images,quality,still});}
    catch(error){console.warn('洞窟の立体表示を開けませんでした。',error);deep=null;}
    if(!deep){off=true;front.remove();front=null;}
    gaps=[];floor='';
  }
  function close() {
    const old=deep;
    // The field still holds the town from before. Bring it up to date first.
    if(shown && scene)flat.draw(...scene);
    deep=null;shown=false;front?.remove();front=null;
    try {old?.close();} catch { /* the context is already gone */ }
  }
  function show(value) {
    if(shown===value || !front)return;
    shown=value;front.classList.toggle('is-shown',value);
  }
  // Compare whole seconds of frames, away from the first ones on each floor.
  function measure(time,busy) {
    const gap=time-lastDraw;lastDraw=time;
    if(busy || document.hidden || gap>400){gaps=[];return;}
    gaps.push(gap);
    if(gaps.length<sample+settle)return;
    const middle=gaps.slice(settle).sort((a,b)=>a-b)[sample>>1];gaps=[];
    if(quality==='high' && middle>40){quality='light';close();}
    else if(quality==='light' && middle>70){off=true;close();}
  }
  function drawDeep(game,view,time) {
    if(!deep)open();
    if(!deep)return false;
    const key=game.seed+'/'+game.floor, fresh=key!==floor;
    try {
      deep.draw(game,view,time);
      if(!shown && (deep.broken || isBlank(front.firstChild)))throw Error('The cave picture is empty.');
    } catch(error) {
      console.warn('洞窟の立体表示を続けられないため、通常の表示に戻します。',error);
      off=true;close();return false;
    }
    if(fresh) {
      floor=key;gaps=[];
      for(const next of [game.floor+1,game.floor-1])if(next>=1 && next>=game.entryFloor) {
        deep.prepare(game.seed,next,generateFloor(game.seed,next,game.terrain,false,0,game.entryFloor));
      }
    }
    return true;
  }
  function draw(game,view,time) {
    scene=[game,view,time];
    if(game.zone==='dungeon') {
      leftAt=0;load();
      if(!off && parts && drawDeep(game,view,time)){show(true);measure(time,Boolean(game.battle || document.querySelector('dialog[open]')));return;}
    } else {
      const gate=TOWN_TARGETS.gate;
      // Fetch the scenery on the way to the entrance, not at every visit.
      if(view.goal===gate || Math.abs(game.player.x-gate.x)+Math.abs(game.player.y-gate.y)<=7)load();
      if(deep){leftAt||=time;if(time-leftAt>45000)close();}
    }
    show(false);
    flat.draw(game,view,time);
  }
  return {...flat,draw,
    resize(){flat.resize();deep?.resize();},
    toTile:(x,y)=>(shown?deep:flat).toTile(x,y),
    peerAt:(x,y)=>shown?undefined:flat.peerAt(x,y),
    interval:busy=>!shown?FLAT_INTERVAL:busy?DIALOG_INTERVAL:quality==='high'?12:FLAT_INTERVAL,
    get cavern(){return {shown,quality,off,view:deep};},
  };
}
