// Floor plans for the 2.5D trial: a natural cave, a nest of tunnels and a
// great chasm, all on the ordinary 24x16 grid. The live game does not import
// this file.
//
// A server would have to replay every step on the same plan, so only integer
// hashing, + - * / and comparisons are used. Math.sin, atan2, hypot and pow may
// differ in the last digit between browsers and Node.
import {COLS,ROWS,generateDungeon} from '../game-core.mjs?v=quest-altar-1';

export const FORMS=[
  {id:'rooms',name:'今の形'},
  {id:'cave',name:'自然の洞窟'},
  {id:'nest',name:'蟻の巣'},
  {id:'chasm',name:'大きな裂け目'},
];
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

// Choose stairs about as far apart as in the present dungeon. Encounters are
// counted in steps, so the walk to the next floor sets the number of fights.
function furnish(plan,random) {
  const {grid,chasm,side}=plan,open=(x,y)=>grid[y][x]!=='wall';
  const roomy=openTiles(grid).filter(({x,y})=>!chasm?.[y][x]&&AROUND.every(([a,b])=>open(x+a,y+b))
    &&EIGHT.filter(([a,b])=>open(x+a,y+b)).length>=7&&!EIGHT.some(([a,b])=>chasm?.[y+b][x+a]));
  if(roomy.length<2)return null;
  const want=16+random(9),pairs=[];
  for(let n=0;n<16;n++) {
    const up=roomy[random(roomy.length)],{distance}=flood(grid,up);
    for(const down of roomy) {
      if(side&&side(up)===side(down))continue;
      pairs.push({up,down,score:Math.abs(distance.get(keyOf(down))-want)+unit(random)*2});
    }
  }
  const pair=pairs.sort((a,b)=>a.score-b.score).slice(0,12).find(p=>p.score<4&&staysConnected(grid,[p.up,p.down]));
  if(!pair)return null;
  const {up,down}=pair,{from}=flood(grid,up),path=[];
  for(let p=down;p;p=from.get(keyOf(p)))path.push(p);
  // The chest stands against rock, away from the direct way, and is opened
  // from the tile in front of it.
  const corners=openTiles(grid).filter(p=>!chasm?.[p.y][p.x]&&!open(p.x,p.y-1)&&!chasm?.[p.y-1][p.x]&&open(p.x,p.y+1)
    &&!chasm?.[p.y+1][p.x]&&steps(p,up)>2&&steps(p,down)>2)
    .map(p=>({p,score:Math.min(9,...path.map(q=>steps(p,q)))+AROUND.filter(([a,b])=>!open(p.x+a,p.y+b)).length*1.6+unit(random)*2.5}))
    .sort((a,b)=>b.score-a.score);
  const chest=corners.find(({p})=>staysConnected(grid,[up,down,p]))?.p;
  if(!chest)return null;
  grid[up.y][up.x]='up';grid[down.y][down.x]='down';
  return {grid,up:{...up},down:{...down},monsters:[],chest:{...chest,opened:false},...(chasm&&{chasm,bridges:plan.bridges})};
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
  return {grid,chasm:mask,bridges:bridges.map(({x,y,length,axis})=>({x,y,length,axis})),side};
}

const plans={cave,nest,chasm};
export function makeLayout(form,seed,floor) {
  if(!plans[form])return generateDungeon(seed,floor,false,0,1);
  const salt=FORMS.findIndex(f=>f.id===form)*0x3c6ef372;
  for(let attempt=0;attempt<200;attempt++) {
    const random=numberGenerator(seed^Math.imul(floor,0x9e3779b1)^Math.imul(attempt+1,0x85ebca6b)^salt);
    const plan=plans[form](random),dungeon=plan&&furnish(plan,random);
    if(dungeon)return {...dungeon,form,attempt};
  }
  return {...generateDungeon(seed,floor,false,0,1),form:'rooms',attempt:-1};
}
