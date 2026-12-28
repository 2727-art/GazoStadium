// Floor plans of the cave, all on the ordinary 24x16 grid: a natural cave, a
// nest of tunnels, a great chasm, an underground lake, a stepped pit, one vast
// hollow and a sunken temple. functions/quest-engine holds the same file.
//
// To the walking rules a tile is open or it is a wall. What a wall looks like
// is told beside the grid:
//   chasm, water  masks of tiles without ground; BRIDGE marks a crossing
//   bridges       straight crossings over either: planks or stepping stones
//   tiers         height of each tile in terraces below the entrance; a half
//                 lies on the slope between two of them, and ramps climb it
//   things        columns, great dripstones and the like standing on open floor
//
// The server replays every step on the same plan, so only integer hashing,
// + - * / and comparisons are used. Math.sin, atan2, hypot and pow may differ
// in the last digit between browsers and Node. A saved expedition stores the
// seed and coordinates only: never change what an existing TERRAIN draws, add
// a new number instead.
export const COLS=24, ROWS=16;
export const TILE=32;
export const TERRAIN=1;
export const FORMS=['cave','nest','chasm','lake','funnel','hollow','temple'];
export const GAP=1, BRIDGE=2;
const AROUND=[[1,0],[-1,0],[0,1],[0,-1]];
const EIGHT=[-1,0,1].flatMap(b=>[-1,0,1].map(a=>[a,b])).filter(([a,b])=>a||b);

function numberGenerator(seed) {
  let state=seed>>>0;
  return limit=>{
    state=(state+0x6d2b79f5)>>>0;
    let mixed=Math.imul(state^(state>>>15),1|state);
    mixed^=mixed+Math.imul(mixed^(mixed>>>7),61|mixed);
    return Math.floor(((mixed^(mixed>>>14))>>>0)/4294967296*limit);
  };
}
const unit=random=>random(65536)/65536;
const rows=value=>Array.from({length:ROWS},()=>Array(COLS).fill(value));
const inner=(x,y)=>x>0&&y>0&&x<COLS-1&&y<ROWS-1;
const keyOf=p=>p.y*COLS+p.x;
const steps=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);

// Smooth random curve and plane, about -1 to 1.
function curve(random,length,spacing) {
  const knots=Array.from({length:Math.ceil(length/spacing)+3},()=>unit(random)*2-1);
  return t=>{const v=t/spacing,i=Math.floor(v),a=v-i,s=a*a*(3-2*a);return knots[i]*(1-s)+knots[i+1]*s;};
}
function patches(random,spacing) {
  const wide=Math.ceil(COLS/spacing)+3,knots=Array.from({length:wide*(Math.ceil(ROWS/spacing)+3)},()=>unit(random)*2-1);
  return (x,y)=>{
    const u=x/spacing,v=y/spacing,i=Math.floor(u),j=Math.floor(v);let a=u-i,b=v-j;a=a*a*(3-2*a);b=b*b*(3-2*b);
    const n=j*wide+i;return (knots[n]*(1-a)+knots[n+1]*a)*(1-b)+(knots[n+wide]*(1-a)+knots[n+wide+1]*a)*b;
  };
}

const openTiles=grid=>{const list=[];for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++)if(grid[y][x]!=='wall')list.push({x,y});return list;};
function flood(grid,start,blocked=new Set()) {
  const distance=new Map([[keyOf(start),0]]),from=new Map(),queue=[start];
  for(const p of queue)for(const [dx,dy] of AROUND) {
    const next={x:p.x+dx,y:p.y+dy},key=keyOf(next);
    if(!inner(next.x,next.y)||grid[next.y][next.x]==='wall'||distance.has(key)||blocked.has(key))continue;
    distance.set(key,distance.get(keyOf(p))+1);from.set(key,p);queue.push(next);
  }
  return {distance,from,queue};
}
function keepLargest(grid) {
  let best=[];const seen=new Set();
  for(const tile of openTiles(grid)) {
    if(seen.has(keyOf(tile)))continue;
    const {queue}=flood(grid,tile);for(const p of queue)seen.add(keyOf(p));
    if(queue.length>best.length)best=queue;
  }
  const kept=new Set(best.map(keyOf));
  for(const tile of openTiles(grid))if(!kept.has(keyOf(tile)))grid[tile.y][tile.x]='wall';
  return best;
}
// Every open tile outside `solid` can still be reached without crossing it.
// Stepping on a stair leaves the floor, so stairs may never plug a passage.
export function staysConnected(grid,solid) {
  const blocked=new Set(solid.map(keyOf)),rest=openTiles(grid).filter(p=>!blocked.has(keyOf(p)));
  return rest.length>0&&flood(grid,rest[0],blocked).queue.length===rest.length;
}

// Tiles that are walls to the walking rules although no rock stands there.
export function bareTiles({grid,chasm,water,tiers,things=[]}) {
  const bare=grid.map((row,y)=>row.map((tile,x)=>tile!=='wall'||chasm?.[y][x]>0||water?.[y][x]>0||tiers?.[y][x]%1>0));
  for(const {x,y,wide=1} of things)for(let b=0;b<wide;b++)for(let a=0;a<wide;a++)bare[y+b][x+a]=true;
  return bare;
}

// Choose stairs about as far apart as in the present dungeon. Encounters are
// counted in steps, so the walk to the next floor sets the number of fights.
function furnish(plan,random) {
  const {grid,ends,tiers,isle}=plan,gap=plan.chasm??plan.water,open=(x,y)=>grid[y][x]!=='wall';
  const level=(x,y)=>tiers?tiers[y][x]:0,sloped=(x,y)=>level(x,y)%1>0;
  const roomy=openTiles(grid).filter(({x,y})=>!gap?.[y][x]&&AROUND.every(([a,b])=>open(x+a,y+b)&&!sloped(x+a,y+b))
    &&EIGHT.filter(([a,b])=>open(x+a,y+b)).length>=7&&!EIGHT.some(([a,b])=>gap?.[y+b][x+a])&&!sloped(x,y));
  if(roomy.length<2)return null;
  const starts=ends?roomy.filter(up=>roomy.some(down=>ends(up,down))):roomy;
  if(!starts.length)return null;
  const want=16+random(9),pairs=[];
  for(let n=0;n<16;n++) {
    const up=starts[random(starts.length)],{distance}=flood(grid,up);
    for(const down of roomy) {
      if(ends&&!ends(up,down))continue;
      pairs.push({up,down,score:Math.abs(distance.get(keyOf(down))-want)+unit(random)*2});
    }
  }
  const pair=pairs.sort((a,b)=>a.score-b.score).slice(0,12).find(p=>p.score<4&&staysConnected(grid,[p.up,p.down]));
  if(!pair)return null;
  const {up,down}=pair,{from}=flood(grid,up),path=[];
  for(let p=down;p;p=from.get(keyOf(p)))path.push(p);
  // The chest stands against rock, away from the direct way, and is opened
  // from the tile in front of it.
  const corners=openTiles(grid).filter(p=>!gap?.[p.y][p.x]&&!open(p.x,p.y-1)&&(!gap?.[p.y-1][p.x]||isle?.(p))&&open(p.x,p.y+1)
    &&!gap?.[p.y+1][p.x]&&steps(p,up)>2&&steps(p,down)>2&&!sloped(p.x,p.y)&&!sloped(p.x,p.y+1)&&level(p.x,p.y-1)<=level(p.x,p.y))
    .map(p=>({p,score:Math.min(9,...path.map(q=>steps(p,q)))+AROUND.filter(([a,b])=>!open(p.x+a,p.y+b)).length*1.6+unit(random)*2.5+(isle?.(p)?4:0)}))
    .sort((a,b)=>b.score-a.score);
  const chest=corners.find(({p})=>staysConnected(grid,[up,down,p]))?.p;
  if(!chest)return null;
  grid[up.y][up.x]='up';grid[down.y][down.x]='down';
  return {grid,up:{...up},down:{...down},monsters:[],chest:{...chest,opened:false},
    ...Object.fromEntries(['chasm','water','bridges','tiers','ramps','things'].filter(k=>plan[k]).map(k=>[k,plan[k]]))};
}

function cave(random) {
  let grid=rows('wall');
  for(let y=1;y<ROWS-1;y++)for(let x=1;x<COLS-1;x++)if(random(100)>=47)grid[y][x]='floor';
  for(let pass=0;pass<3;pass++) {
    const before=grid.map(row=>row.slice());
    for(let y=1;y<ROWS-1;y++)for(let x=1;x<COLS-1;x++) {
      const walls=EIGHT.filter(([a,b])=>before[y+b][x+a]==='wall').length;
      if(walls!==4)grid[y][x]=walls>4?'wall':'floor';
    }
  }
  const size=keepLargest(grid).length;
  return size>=125&&size<=205?{grid}:null;
}

function nest(random) {
  const grid=rows('wall'),pockets=[];
  for(let n=0;n<400&&pockets.length<11;n++) {
    const p={x:2+random(20),y:2+random(12)};
    if(pockets.every(q=>(q.x-p.x)*(q.x-p.x)+(q.y-p.y)*(q.y-p.y)*1.3>21))pockets.push(p);
  }
  if(pockets.length<9)return null;
  const links=[];
  for(let i=0;i<pockets.length;i++)for(let j=i+1;j<pockets.length;j++) {
    const dx=pockets[i].x-pockets[j].x,dy=pockets[i].y-pockets[j].y;links.push({i,j,length:dx*dx+dy*dy});
  }
  links.sort((a,b)=>a.length-b.length);
  // A tree joins every pocket; a few more tunnels close it into loops.
  const group=pockets.map((_,i)=>i),used=pockets.map(()=>0);let loops=0;
  for(const {i,j,length} of links) {
    const joins=group[i]!==group[j];
    if(joins){const old=group[j];for(let k=0;k<group.length;k++)if(group[k]===old)group[k]=group[i];}
    else if(loops>3||length>72||used[i]>2||used[j]>2||random(10)<4)continue;
    else loops++;
    used[i]++;used[j]++;
    let {x,y}=pockets[i];const goal=pockets[j];
    while(x!==goal.x||y!==goal.y) {
      const dx=goal.x-x,dy=goal.y-y;
      if(!dy||Math.abs(dx)>Math.abs(dy)*(.5+unit(random)))x+=Math.sign(dx);else y+=Math.sign(dy);
      grid[y][x]='floor';
    }
  }
  for(const p of pockets) {
    const reach=1.1+unit(random)*3;
    for(let b=-2;b<=2;b++)for(let a=-2;a<=2;a++)if(a*a+b*b<=reach&&inner(p.x+a,p.y+b))grid[p.y+b][p.x+a]='floor';
  }
  const size=keepLargest(grid).length;
  return loops>=2&&size>=88&&size<=150?{grid}:null;
}

function chasm(random) {
  // The crack runs across the floor or, less often, from north to south.
  const across=random(5)<3,long=across?COLS:ROWS,wide=across?ROWS:COLS;
  const grid=rows('wall'),mask=rows(0),tile=(a,c)=>across?{x:a,y:c}:{x:c,y:a};
  const bend=curve(random,long,across?5:4),girth=curve(random,long,3.5),edge=patches(random,3.2);
  const tilt=(unit(random)-.5)*(across?4.6:9),middle=[];
  for(let a=0;a<long;a++) {
    middle[a]=wide/2-.5+tilt*(a/(long-1)-.5)+bend(a)*(across?1.35:2.1);
    for(let c=1;c<wide-1;c++) {
      const {x,y}=tile(a,c);if(!inner(x,y))continue;
      const far=Math.abs(c-middle[a]);
      if(far<1.62+.42*girth(a))mask[y][x]=GAP;
      else if(far<2.8||Math.min(x,COLS-1-x,(y-.2)*1.15,(ROWS-1.2-y)*1.15)+edge(x,y)*1.35>1.15)grid[y][x]='floor';
    }
  }
  const side=p=>{const [a,c]=across?[p.x,p.y]:[p.y,p.x];return c<middle[a]?0:1;};
  for(let n=0,rocks=0;n<40&&rocks<(across?4:6);n++) {
    const x=3+random(COLS-7),y=2+random(ROWS-5),cells=[[0,0],[1,0],[0,1],[1,1]].filter(()=>random(10)<8).map(([a,b])=>({x:x+a,y:y+b}));
    if(cells.some(p=>{const [a,c]=across?[p.x,p.y]:[p.y,p.x];return Math.abs(c-middle[a])<3.5;}))continue;
    for(const p of cells)grid[p.y][p.x]='wall';
    rocks++;
  }
  // A bridge goes straight over and needs solid ground at both ends.
  const crossings=[];
  for(let a=2;a<long-2;a++) {
    const gap=[];for(let c=1;c<wide-1;c++){const p=tile(a,c);if(mask[p.y][p.x])gap.push(c);}
    if(gap.length<2||gap.length>4||gap.at(-1)-gap[0]!==gap.length-1)continue;
    if([-2,-1].some(k=>{const p=tile(a,gap[0]+k);return grid[p.y]?.[p.x]!=='floor';})||[1,2].some(k=>{const p=tile(a,gap.at(-1)+k);return grid[p.y]?.[p.x]!=='floor';}))continue;
    crossings.push({a,gap,score:gap.length+unit(random)*3});
  }
  const bridges=[];
  for(const {a,gap} of crossings.sort((p,q)=>p.score-q.score)) {
    if(bridges.some(b=>Math.abs(b.a-a)<(across?8:5)))continue;
    for(const c of gap){const p=tile(a,c);grid[p.y][p.x]='floor';mask[p.y][p.x]=BRIDGE;}
    bridges.push({a,...tile(a,gap[0]),length:gap.length,axis:across?'y':'x'});
    if(bridges.length===2)break;
  }
  if(bridges.length<2)return null;
  const land=keepLargest(grid),near=land.filter(p=>side(p)===0).length;
  if(near<44||land.length-near<44||bridges.some(b=>grid[b.y][b.x]==='wall'))return null;
  return {grid,chasm:mask,bridges:bridges.map(({x,y,length,axis})=>({x,y,length,axis})),ends:(up,down)=>side(up)!==side(down)};
}

// A lake fills the middle. It reaches the rock on two sides, so the far shore
// is in plain view and still has to be reached over the islands.
function lake(random) {
  const grid=rows('wall'),mask=rows(0),edge=patches(random,3.8),bank=patches(random,3.1);
  const cx=11.5+(unit(random)-.5)*2.4,cy=7.5+(unit(random)-.5),turn=[[0,1],[1,2],[-1,2],[1,0],[2,1],[2,-1]][random(6)],away=(unit(random)-.5)*.7;
  // Each bay is a wedge around one direction from the middle of the lake.
  const bays=[turn,[-turn[0]-turn[1]*away,-turn[1]+turn[0]*away]];
  const bay=(a,b)=>bays.some(([u,v])=>{const along=a*u+b*v;return along>0&&along*along>.90*(a*a+b*b)*(u*u+v*v);});
  for(let y=1;y<ROWS-1;y++)for(let x=1;x<COLS-1;x++) {
    const a=(x-cx)/10.9,b=(y-cy)/6.9,far=a*a+b*b;
    if(far+edge(x,y)*.24>1.04)continue;
    if(far+bank(x,y)*.13<.45||bay(x-cx,(y-cy)*1.25))mask[y][x]=GAP;else grid[y][x]='floor';
  }
  // Islands lie at least two tiles from the shore and from each other.
  const isles=[],still=(x,y,reach)=>{for(let b=-reach;b<=reach;b++)for(let a=-reach;a<=reach;a++)if(mask[y+b]?.[x+a]!==GAP)return false;return true;};
  for(let n=0;n<260&&isles.length<3;n++) {
    const p=n<40?{x:9+random(6),y:6+random(4)}:{x:4+random(16),y:3+random(10)};
    if(!still(p.x,p.y,2)||isles.some(q=>(q.x-p.x)*(q.x-p.x)+(q.y-p.y)*(q.y-p.y)<17))continue;
    const size=1.1+unit(random)*(isles.length?1.4:2.6);isles.push(p);
    for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++)if(a*a+b*b<=size){grid[p.y+b][p.x+a]='floor';mask[p.y+b][p.x+a]=0;}
  }
  if(isles.length<2)return null;
  // Name every separate piece of land. Scraps of shore sink into the lake.
  const piece=rows(-1),lands=[];
  for(const tile of openTiles(grid)) {
    if(piece[tile.y][tile.x]>=0)continue;
    const {queue}=flood(grid,tile);
    if(queue.length<3){for(const p of queue){grid[p.y][p.x]='wall';mask[p.y][p.x]=GAP;}continue;}
    for(const p of queue)piece[p.y][p.x]=lands.length;
    lands.push({size:queue.length,isle:isles.some(i=>queue.some(p=>p.x===i.x&&p.y===i.y))});
  }
  const shores=lands.map((l,i)=>({...l,i})).filter(l=>!l.isle&&l.size>=22);
  if(shores.length!==2||lands.length>shores.length+isles.length)return null;
  const crossings=[];
  for(const [dx,dy] of [[1,0],[0,1]])for(const p of openTiles(grid)) {
    let length=0;while(mask[p.y+dy*(length+1)]?.[p.x+dx*(length+1)]===GAP)length++;
    const q={x:p.x+dx*(length+1),y:p.y+dy*(length+1)},i=piece[p.y][p.x],j=piece[q.y]?.[q.x]??-1;
    if(!length||length>4||j<0||i===j)continue;
    // Water on both sides, and room to step on and off.
    let clear=true;for(let k=1;k<=length;k++)if(mask[p.y+dy*k+dx]?.[p.x+dx*k+dy]!==GAP||mask[p.y+dy*k-dx]?.[p.x+dx*k-dy]!==GAP)clear=false;
    if(clear)crossings.push({x:p.x+dx,y:p.y+dy,length,axis:dx?'x':'y',i,j,score:length+unit(random)*4});
  }
  crossings.sort((a,b)=>a.score-b.score);
  const group=lands.map((_,i)=>i),bridges=[];
  for(const extra of [false,true])for(const c of crossings) {
    const joins=group[c.i]!==group[c.j];
    if(joins===extra||extra&&bridges.length>=lands.length+1)continue;
    if(bridges.some(b=>Math.abs(b.x-c.x)+Math.abs(b.y-c.y)<(extra?6:3)))continue;
    if(joins){const old=group[c.j];for(let k=0;k<group.length;k++)if(group[k]===old)group[k]=group[c.i];}
    for(let k=0;k<c.length;k++){const x=c.x+(c.axis==='x'?k:0),y=c.y+(c.axis==='y'?k:0);grid[y][x]='floor';mask[y][x]=BRIDGE;}
    bridges.push(c);
  }
  if(group.some(g=>g!==group[0]))return null;
  const at=p=>piece[p.y][p.x];
  return {grid,water:mask,bridges:bridges.map(({x,y,length,axis})=>({x,y,length,axis,...((x*7+y*3+length)%5<3&&length<4&&{stones:true})})),
    isle:p=>lands[at(p)].isle,ends:(up,down)=>at(up)!==at(down)&&!lands[at(up)].isle&&!lands[at(down)].isle};
}

// Terraces step down to the bottom of a pit. Stairs cut through each edge.
function funnel(random) {
  const grid=rows('wall'),tiers=rows(0),edge=patches(random,4.2),inward=patches(random,3.6);
  const cx=11.5+(unit(random)-.5)*3.4,cy=7.5+(unit(random)-.5)*.8,low=[3.6+unit(random)*1.5,1.75+unit(random)*.6],middle=[7.2+unit(random)*1.3,4.1+unit(random)*.7];
  const within=(x,y,[w,h],bend)=>{const a=(x-cx)/w,b=(y-cy)/h;return a*a+b*b+bend<1;};
  const spread=(mask,x,y)=>EIGHT.some(([a,b])=>mask[y+b][x+a]);
  const floor=rows(false),ring=rows(false),shelf=rows(false),rim=rows(false);
  for(let y=1;y<ROWS-1;y++)for(let x=1;x<COLS-1;x++)floor[y][x]=within(x,y,low,inward(x,y)*.22);
  for(let y=1;y<ROWS-1;y++)for(let x=1;x<COLS-1;x++)ring[y][x]=!floor[y][x]&&spread(floor,x,y);
  for(let y=2;y<ROWS-2;y++)for(let x=2;x<COLS-2;x++)shelf[y][x]=floor[y][x]||ring[y][x]||within(x,y,middle,inward(x,y)*.20);
  for(let y=1;y<ROWS-1;y++)for(let x=1;x<COLS-1;x++)rim[y][x]=!shelf[y][x]&&spread(shelf,x,y);
  for(let y=1;y<ROWS-1;y++)for(let x=1;x<COLS-1;x++) {
    if(floor[y][x]){tiers[y][x]=2;grid[y][x]='floor';}
    else if(ring[y][x])tiers[y][x]=1.5;
    else if(shelf[y][x]){tiers[y][x]=1;grid[y][x]='floor';}
    else if(rim[y][x])tiers[y][x]=.5;
    else if(within(x,y,[11.2,7.35],edge(x,y)*.30))grid[y][x]='floor';
  }
  // The rim must stay a slope between two terraces, never open into the rock.
  for(let y=1;y<ROWS-1;y++)for(let x=1;x<COLS-1;x++)if(tiers[y][x]===.5&&(y===1||y===ROWS-2||x===1||x===COLS-2))return null;
  const ramps=[],cut=(top,count,far)=>{
    const sites=[];
    for(let y=2;y<ROWS-2;y++)for(let x=2;x<COLS-2;x++)for(const [dx,dy] of AROUND) {
      const good=(p,q)=>tiers[q]?.[p]===top+.5&&tiers[q-dy][p-dx]===top&&grid[q-dy][p-dx]==='floor'&&tiers[q+dy][p+dx]===top+1;
      if(good(x,y)&&good(x+Math.abs(dy),y+Math.abs(dx)))sites.push({x,y,dx,dy,rank:unit(random)});
    }
    sites.sort((a,b)=>a.rank-b.rank);let made=0;
    for(const s of sites) {
      if(made===count||ramps.some(r=>Math.abs(r.x-s.x)+Math.abs(r.y-s.y)<(r.top===top?9:far)))continue;
      for(const k of [0,1]) {
        const x=s.x+k*Math.abs(s.dy),y=s.y+k*Math.abs(s.dx);
        grid[y][x]='floor';ramps.push({x,y,dx:s.dx,dy:s.dy,top});
      }
      made++;
    }
    return made;
  };
  if(cut(0,2,0)<2||cut(1,2,5)<1)return null;
  // Rockfalls close the upper terrace here and there.
  for(let n=0,falls=0;n<30&&falls<2;n++) {
    const x=2+random(COLS-4),y=1+random(ROWS-2);
    if(tiers[y][x]||grid[y][x]!=='floor'||ramps.some(r=>Math.abs(r.x-x)+Math.abs(r.y-y)<4))continue;
    const cells=[];for(let b=-2;b<=2;b++)for(let a=-2;a<=2;a++)if(a*a+b*b<3.6&&inner(x+a,y+b)&&tiers[y+b][x+a]===0&&grid[y+b][x+a]==='floor')cells.push([x+a,y+b]);
    const saved=openTiles(grid).length;for(const [a,b] of cells)grid[b][a]='wall';
    if(flood(grid,ramps[0]).queue.length<saved-cells.length-6)for(const [a,b] of cells)grid[b][a]='floor';else falls++;
  }
  // A pinched terrace would be cut off below the rim.
  const lower=openTiles(grid).filter(p=>tiers[p.y][p.x]).length,kept=keepLargest(grid),count=t=>kept.filter(p=>tiers[p.y][p.x]===t).length;
  if(kept.filter(p=>tiers[p.y][p.x]).length<lower)return null;
  // Boulders rest on the lower terraces where they close nothing.
  const things=[];
  for(let n=0;n<60&&things.length<4;n++) {
    const x=2+random(COLS-4),y=2+random(ROWS-4);
    if(grid[y][x]!=='floor'||tiers[y][x]!==1&&tiers[y][x]!==2||ramps.some(r=>Math.abs(r.x-x)+Math.abs(r.y-y)<3)||!staysConnected(grid,[{x,y}]))continue;
    if(things.some(t=>Math.abs(t.x-x)+Math.abs(t.y-y)<5)||AROUND.filter(([a,b])=>grid[y+b][x+a]==='wall').length!==1)continue;
    grid[y][x]='wall';things.push({x,y,kind:'boulder'});
  }
  if(count(0)<58||count(1)<26||count(2)<16)return null;
  return {grid,tiers,ramps,things,ends:(up,down)=>tiers[up.y][up.x]===0&&tiers[down.y][down.x]===2};
}

// One hall without inner walls. Great dripstones and crystals break the view.
function hollow(random) {
  const grid=rows('wall'),edge=patches(random,4.4),small=patches(random,2.4),things=[];
  for(let y=1;y<ROWS-1;y++)for(let x=1;x<COLS-1;x++) {
    const a=(x-11.5)/11.3,b=(y-7.5)/7.2,p=a*a,q=b*b;
    if(p*p+q*q+edge(x,y)*.42+small(x,y)*.16<.80)grid[y][x]='floor';
  }
  const size=keepLargest(grid).length;
  // Everything stands clear on all sides, so nothing can close the hall.
  const clear=(x,y,w)=>{for(let b=-1;b<=w;b++)for(let a=-1;a<=w;a++)if(grid[y+b]?.[x+a]!=='floor')return false;return true;};
  const stand=(kind,w,count,far)=>{
    for(let n=0,made=0;n<240&&made<count;n++) {
      const first=!things.length,x=first?9+random(5):2+random(COLS-5),y=first?5+random(4):2+random(ROWS-5);
      if(!clear(x,y,w)||things.some(t=>(t.x-x)*(t.x-x)+(t.y-y)*(t.y-y)<far))continue;
      for(let b=0;b<w;b++)for(let a=0;a<w;a++)grid[y+b][x+a]='wall';
      things.push({x,y,kind,...(w>1&&{wide:w})});made++;
    }
  };
  stand('spire',2,4,24);stand('gem',1,4,12);stand('drip',1,5,9);
  if(size<196||things.filter(t=>t.kind==='spire').length<3||things.filter(t=>t.kind==='gem').length<3)return null;
  return {grid,things,ends:(up,down)=>steps(up,down)>=15};
}

// Half of each hall, from the entrance to the middle. The other half mirrors
// it. # wall, . floor, ~ water, C column, G guardian, S the great guardian, o
// a doorway or a wall, r rubble or floor. Time has broken each half differently.
const TEMPLES=[[
  '############','#####...####','#####..r..C.','#..........r','#..C..C..C..','#..~~~~.~~~~','#..~~~~.~~~~','#..C..C..C..',
  '#...........','#..C..C..C..','#..~~~~.~~~~','#..~~~~.~~~~','#..C..C..C..','#..........r','#####..r..C.','############',
],[
  '############','#....#......','#..r.o..C..C','#....#......','##o###r.~~~~','#....#..~~~~','#....o.C~~~~','#....o..~~~S',
  '#....o..~~~S','#....o.C~~~~','#....#..~~~~','##o###r.~~~~','#....#......','#..r.o..C..C','#....#......','############',
],[
  '############','###........#','#...C.C.C.r#','#..........#','#.C.C.C.C..o','#..........o','#.C.C.C.C.G#','#...........',
  '#...........','#.C.C.C.C.G#','#..........o','#.C.C.C.C..o','#..........#','#...C.C.C.r#','###........#','############',
],[
  '############','###....#~~~~','#......#~~~~','#..C.C..C~~~','#......G....','#.~~~~......','#.~~~~.~~~C.','#......~~~..',
  '#......~~~..','#.~~~~.~~~C.','#.~~~~......','#......G....','#..C.C..C~~~','#......#~~~~','###....#~~~~','############',
]];
function temple(random,lot) {
  const half=TEMPLES[lot%TEMPLES.length],grid=rows('wall'),mask=rows(0),things=[];
  const doors=[...'0123456789012345'].map(()=>random(100)<62);
  for(let y=1;y<ROWS-1;y++)for(let x=1;x<COLS-1;x++) {
    const right=x>=COLS/2,sign=half[y][right?COLS-1-x:x];
    if(sign==='~')mask[y][x]=GAP;
    else if(sign==='S'){if(!things.some(t=>t.wide))things.push({x,y,kind:'idol',wide:2});}
    else if(sign==='C'||sign==='G'){if(sign==='G'||random(100)<82)things.push({x,y,kind:sign==='C'?'column':'idol'});else grid[y][x]='floor';}
    else if(sign==='r'){if(random(100)<55)things.push({x,y,kind:'rubble'});else grid[y][x]='floor';}
    else if(sign==='.'||sign==='o'&&doors[Math.min(y,ROWS-1-y)+(right?8:0)])grid[y][x]='floor';
  }
  // Part of a wall has come down, or a stretch of floor is buried.
  for(let n=0,falls=0;n<60&&falls<4;n++) {
    const x=2+random(COLS-4),y=2+random(ROWS-4),across=grid[y][x-1]==='floor'&&grid[y][x+1]==='floor',along=grid[y-1][x]==='floor'&&grid[y+1][x]==='floor';
    const bare=grid[y][x]==='wall'&&!mask[y][x]&&!things.some(t=>t.x===x&&t.y===y);
    if(bare&&(across||along)){grid[y][x]='floor';falls++;}
    else if(grid[y][x]==='floor'&&EIGHT.every(([a,b])=>grid[y+b][x+a]==='floor')){grid[y][x]='wall';things.push({x,y,kind:'rubble'});falls++;}
  }
  // Fires burn in place of a few columns, far enough apart to light each hall.
  for(let n=0,fires=0;n<80&&fires<4;n++) {
    const t=things[random(things.length)];
    if(t.kind!=='column'||things.some(o=>o.kind==='flame'&&Math.abs(o.x-t.x)+Math.abs(o.y-t.y)<7))continue;
    t.kind='flame';fires++;
  }
  const size=keepLargest(grid).length;
  if(size<96||openTiles(grid).length<size)return null;
  return {grid,things,water:mask,bridges:[],ends:(up,down)=>up.x<=5&&down.x>=COLS-6||down.x<=5&&up.x>=COLS-6};
}

// Ten floors make one stretch. It opens in a natural cave, shows five other
// forms before any returns, and ends at a temple. Three floors in a row are
// always three different forms.
export function formAt(seed,floor) {
  const place=(floor-1)%10;
  if(place===0)return 'cave';
  if(place===9)return 'temple';
  const random=numberGenerator(seed^Math.imul((floor-1-place)/10+1,0x1b873593)^0x5bf03635),order=[];
  let left=FORMS.filter(f=>f!=='cave'&&f!=='temple');
  while(order.length<place) {
    if(!left.length)left=FORMS.filter(f=>f!=='temple');
    // The ninth floor is no cave: the eleventh opens with one again.
    const next=left.filter(f=>!order.slice(-2).includes(f)&&!(order.length===7&&f==='cave')),form=next[random(next.length)];
    order.push(form);left=left.filter(f=>f!==form);
  }
  return order[place-1];
}

// Returns null when no attempt fits. The caller then lays the plain rooms.
const plans={cave,nest,chasm,lake,funnel,hollow,temple};
export function makePlan(form,seed,floor) {
  const salt=(FORMS.indexOf(form)+1)*0x3c6ef372,lot=numberGenerator(seed^Math.imul(floor,0x2545f491)^salt)(4096);
  for(let attempt=0;attempt<200;attempt++) {
    const random=numberGenerator(seed^Math.imul(floor,0x9e3779b1)^Math.imul(attempt+1,0x85ebca6b)^salt);
    const plan=plans[form](random,lot),dungeon=plan&&furnish(plan,random);
    if(dungeon)return {...dungeon,form,attempt};
  }
  return null;
}
