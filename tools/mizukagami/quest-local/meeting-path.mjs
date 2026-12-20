import {isWalkable,TILE} from './game-core.mjs?v=checkpoint-chests-v1';

const tile=v=>Math.floor(v/TILE);
const key=(x,y)=>x+','+y;
const steps=[[0,1],[-1,0],[1,0],[0,-1]];

// The two approach lanes are disjoint, so even cats with different strides
// can use the same paths in reverse. Search only a few steps from each cat.
export function meetingPath(game,a,b,obstacles=[]){
  if(game.zone!=='town')return null;
  // Both screens may pass their own cat first. Break ties by position so
  // equally short approaches use the same side and the same meeting point.
  const swap=a.x>b.x||a.x===b.x&&a.y>b.y;
  if(swap)[a,b]=[b,a];
  const blocked=new Set();
  function reserve(x,y){
    // Include a neighbour if a body straddles a tile boundary. Y is the foot.
    for(let i=tile(x-8);i<=tile(x+8);i++)
      for(let j=tile(y-15);j<=tile(y+4);j++)blocked.add(key(i,j));
  }
  for(const cat of [a,b])reserve(cat.ownerX,cat.ownerY);
  for(const actor of obstacles)reserve(actor.x,actor.y);

  function reach(cat){
    const queue=[],paths=new Map();
    function visit(x,y,path){
      const id=key(x,y);
      if(blocked.has(id)||paths.has(id)||!isWalkable(game,x,y))return;
      const next=[...path,{x,y}];
      paths.set(id,next);
      if(next.length<=4)queue.push(next);
    }
    visit(tile(cat.x),tile(cat.y),[]);
    for(const path of queue){
      const {x,y}=path[path.length-1];
      for(const [dx,dy] of steps)visit(x+dx,y+dy,path);
    }
    return paths;
  }

  const p=reach(a),q=reach(b);
  const midX=(a.ownerX+b.ownerX)/2,midY=(a.ownerY+b.ownerY)/2;
  // Leave the owners in the background when the pair stands side by side.
  const preferY=midY+(Math.abs(a.ownerY-b.ownerY)<TILE?TILE:0);
  let best,cost=Infinity;
  for(const path of p.values()){
    const end=path[path.length-1];
    for(const dir of [1,-1]){
      const other=q.get(key(end.x+dir,end.y));
      if(!other||path.some(u=>other.some(v=>u.x===v.x&&u.y===v.y)))continue;
      const x=(end.x+(dir>0?1:0))*TILE,y=(end.y+.86)*TILE;
      const score=Math.abs(x-midX)+Math.abs(y-preferY)+
        6*(path.length+other.length)+3*Math.abs(path.length-other.length);
      if(score>=cost)continue;
      cost=score;
      best={x,y,left:dir>0?0:1,routes:[route(a,path,x-14*dir,y),route(b,other,x+14*dir,y)]};
    }
  }
  if(!best)return null;
  if(swap){
    best.left=1-best.left;
    best.routes.reverse();
  }
  return best;
}

function route(cat,path,x,y){
  const points=[{x:cat.x,y:cat.y}];
  // First bring any offset footprint to the middle of its own lane. Keep
  // every bend so interpolation cannot cut through the bank or a building.
  for(const tile of path){
    const p={x:(tile.x+.5)*TILE,y:(tile.y+.86)*TILE};
    const prev=points[points.length-1],before=points[points.length-2];
    if(prev.x===p.x&&prev.y===p.y)continue;
    if(before&&((before.x===prev.x&&p.x===prev.x)||(before.y===prev.y&&p.y===prev.y)))points.pop();
    points.push(p);
  }
  if(points.length>1)points.pop();
  points.push({x,y});
  return points;
}
