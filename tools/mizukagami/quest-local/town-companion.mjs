// This companion is part of the town view. It never occupies a gameplay tile.
import {TILE,isWalkable} from './game-core.mjs?v=checkpoint-chests-v1';

function beside(game,{x,y,facing}){
  const back={left:[1,0],right:[-1,0],up:[0,1]}[facing];
  // Facing the camera, leave the adventurer's silhouette clear.
  for(const [dx,dy] of [back,[-1,0],[1,0],[0,1],[0,-1]].filter(Boolean)){
    if(isWalkable(game,x+dx,y+dy))return {x:x+dx,y:y+dy};
  }
  return {x,y};
}
function direction(dx,dy){
  return Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up');
}

// Retiming a step keeps the feet on the same safe path around bends and
// along the bridge. A kitten hangs back then catches up, a youngster springs
// ahead and an adult walks more evenly. No clock or state is sent to peers.
const paces=[
  {start:-2.8,walk:-1.35,turn:.19},
  {start:1.9,walk:.95,turn:.14},
  {start:-.65,walk:-.25,turn:.36}
];
function footfall(p,pace,starting){
  const arc=p*(1-p);
  // Both ends pin to the original footprint. The in-motion curve also
  // preserves speed across consecutive tile boundaries.
  return p+arc*(starting ? .72*(2*p-1)+arc*pace.start : arc*pace.walk);
}

export function createCompanion(reduced=false){
  let leader,from,to,position,facing,passing,stillSince,stride=0;
  let starting=false;
  function update(game,view,time){
    if(game.zone!=='town'||view.coat===-1){
      leader=null;
      return null;
    }
    const {x,y}=game.player;
    const form=view.catForm??0, pace=paces[form]??paces[0];
    const dx=x-(leader?.x??x),dy=y-(leader?.y??y);
    if(!leader || Math.abs(dx)+Math.abs(dy)>1){
      leader={x,y};
      from=to=position=beside(game,game.player);
      facing=direction(x-to.x,y-to.y);
      passing=false;
      stillSince=time;
      stride=0;
    }else if(dx || dy){
      // Advance one footprint behind, even when a frame was skipped at a corner.
      starting=!stride || time-stillSince>220;
      from=to;
      to=leader;
      leader={x,y};
      passing=Math.round(from.x)===x && Math.round(from.y)===y;
      facing=direction(to.x-from.x,to.y-from.y);
      if(dy>0){
        // Walk a little to one side when the player would hide the cat.
        const side=from.x>to.x?1:-1;
        const lane=[side,-side].find(s=>isWalkable(game,x+s,to.y) && isWalkable(game,x+s,y));
        // On a one-tile bridge leave a longer gap, still inside the previous tile.
        to=lane?{x:x+lane*.72,y:to.y}:{x:x+side*.32,y:to.y-.4};
      }
    }

    const travel=Math.max(0,Math.min(1,1-Math.hypot(x-view.x,y-view.y)));
    const p=reduced?travel:footfall(travel,pace,starting);
    // Finish crossing a narrow stretch before stepping sideways onto the bank.
    const across=to.y-from.y>1?p*p:p;
    const next={x:from.x+(to.x-from.x)*across,y:from.y+(to.y-from.y)*p};
    // Slip around the player's feet during a U-turn, even on a narrow bridge.
    if(passing && p<1){
      const offset=.44*Math.sin(Math.PI*p);
      if(y===to.y){
        const room=isWalkable(game,x,y+1) && isWalkable(game,to.x,y+1);
        next.y+=room?offset:-offset;
      }else if(Math.abs(next.x-x)<offset){
        next.x=x+(next.x>x?offset:-offset);
      }
    }
    const distance=Math.hypot(next.x-position.x,next.y-position.y);
    if(distance>.0001){
      stride+=distance*TILE;
      position=next;
      stillSince=time;
    }
    const moving=time-stillSince<80 && stride>0;
    const idle=moving?0:(time-stillSince)/1000;
    if(idle>pace.turn)facing=direction(x-to.x,y-to.y);
    return {x:(position.x+.5)*TILE,y:(position.y+.86)*TILE,
      facing,form,coat:view.coat??0,moving,stride,idle};
  }
  return {update};
}
