// node quest/art/cavern-native/check-layouts.mjs [form] [floors] [--draw]
// Generates many floors of one form and proves each can be finished: every
// tile reachable, no stair in the way, the chest approachable, bridges whole.
import {COLS,ROWS,createGame,isWalkable} from '../../game-core.mjs';
import {FORMS,makeLayout,staysConnected} from '../cavern-preview-src/layouts.mjs';
const form=process.argv[2]||'cave',count=Number(process.argv[3]||3000),faults={},walks=[],sizes=[],seen=new Set();
const gapOf=d=>d.chasm??d.water;
const fault=(name,seed)=>{(faults[name]??=[]).push(seed);};
let again=0,attempts=0,worst=0,slowest=0,total=0;
if(!FORMS.some(f=>f.id===form))throw Error('unknown form '+form);
const game=createGame({seed:1});game.zone='dungeon';
for(let seed=1;seed<=count;seed++) {
  const floor=1+seed%40,start=performance.now(),d=makeLayout(form,seed*7919,floor),took=performance.now()-start;
  total+=took;slowest=Math.max(slowest,took);
  if(form!=='rooms'&&d.form!==form){fault('fell back',seed);continue;}
  attempts+=d.attempt??0;worst=Math.max(worst,d.attempt??0);
  const plan=JSON.stringify(d.grid);if(seen.has(plan))again++;seen.add(plan);
  if(JSON.stringify(makeLayout(form,seed*7919,floor))!==JSON.stringify(d))fault('not repeatable',seed);
  game.dungeon=d;
  for(let x=0;x<COLS;x++)for(const y of [0,ROWS-1])if(d.grid[y][x]!=='wall')fault('open border',seed);
  for(let y=0;y<ROWS;y++)for(const x of [0,COLS-1])if(d.grid[y][x]!=='wall')fault('open border',seed);
  // Walk with the live rules, where the chest and undiscovered chest are solid.
  const queue=[d.up],step=new Map([[d.up.y*COLS+d.up.x,0]]);
  for(const p of queue)for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    const x=p.x+a,y=p.y+b,key=y*COLS+x;if(step.has(key)||!isWalkable(game,x,y))continue;
    step.set(key,step.get(p.y*COLS+p.x)+1);queue.push({x,y});
  }
  let open=0;for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++)if(isWalkable(game,x,y))open++;
  if(queue.length!==open)fault('cut off',seed);
  const walk=step.get(d.down.y*COLS+d.down.x);if(walk===undefined)fault('no way down',seed);else walks.push(walk);
  sizes.push(open);
  if(form!=='rooms') {
    if(!staysConnected(d.grid,[d.up,d.down,d.chest]))fault('plugged',seed);
    if(!isWalkable(game,d.chest.x,d.chest.y+1))fault('chest',seed);
  }
  const gap=d.chasm??d.water;
  if(gap)for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++)if((gap[y][x]===1)!==(gap[y][x]>0&&!isWalkable(game,x,y)))fault('gap',seed);
  if(form==='chasm'&&d.bridges.length!==2)fault('bridges',seed);
  if(d.bridges?.length) {
    // Without its crossings the floor falls into pieces, stairs apart.
    const grid=d.grid.map((row,y)=>row.map((t,x)=>gap[y][x]===2?'wall':t)),reach=[d.up],met=new Set([d.up.y*COLS+d.up.x]);
    for(const p of reach)for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const x=p.x+a,y=p.y+b;if(grid[y][x]!=='wall'&&!met.has(y*COLS+x)){met.add(y*COLS+x);reach.push({x,y});}}
    if(met.has(d.down.y*COLS+d.down.x))fault('crossing not needed',seed);
    for(const b of d.bridges)for(let k=-1;k<=b.length;k++){const x=b.x+(b.axis==='x'?k:0),y=b.y+(b.axis==='y'?k:0);if(gap[y][x]!==(k>=0&&k<b.length?2:0)||d.grid[y][x]==='wall')fault('crossing',seed);}
  }
  for(const t of d.things??[])for(let b=0;b<(t.wide??1);b++)for(let a=0;a<(t.wide??1);a++)if(d.grid[t.y+b][t.x+a]!=='wall'||gap?.[t.y+b][t.x+a])fault('thing',seed);
  if(d.tiers) {
    // No step is higher than half a terrace, and each ramp runs downhill.
    for(let y=1;y<ROWS-1;y++)for(let x=1;x<COLS-1;x++)for(const [a,b] of [[1,0],[0,1]])
      if(d.grid[y][x]!=='wall'&&d.grid[y+b][x+a]!=='wall'&&Math.abs(d.tiers[y][x]-d.tiers[y+b][x+a])>.5)fault('cliff on the way',seed);
    for(const r of d.ramps)if(d.tiers[r.y-r.dy][r.x-r.dx]!==r.top||d.tiers[r.y][r.x]!==r.top+.5||d.tiers[r.y+r.dy][r.x+r.dx]!==r.top+1||d.grid[r.y][r.x]==='wall')fault('ramp',seed);
    if(d.tiers.flat().filter((t,i)=>t%1&&d.grid[Math.floor(i/COLS)][i%COLS]!=='wall').length!==d.ramps.length)fault('stray ramp',seed);
    if(d.tiers[d.up.y][d.up.x]!==0||d.tiers[d.down.y][d.down.x]!==2)fault('stairs on the wrong terrace',seed);
  }
}
// A temple has four halls, so a rare twin among thousands is no fault.
if(again>count*(form==='temple'?.01:0))faults.repeated=Array(again).fill('any');
const at=(list,p)=>list.sort((a,b)=>a-b)[Math.floor((list.length-1)*p)];
console.log(form.padEnd(6),count,'floors  faults',JSON.stringify(Object.fromEntries(Object.entries(faults).map(([k,v])=>[k,v.length+' e.g. '+v.slice(0,3)]))),
  '\n       walk 10/50/90%',at(walks,.1),at(walks,.5),at(walks,.9),' tiles',at(sizes,.1),at(sizes,.5),at(sizes,.9),
  ' retries avg',(attempts/count).toFixed(1),'max',worst,' ms avg',(total/count).toFixed(2),'max',slowest.toFixed(1));
if(process.argv.includes('--draw'))for(let seed=1;seed<=3;seed++) {
  const d=makeLayout(form,seed*7919,1+seed%40);
  console.log(d.grid.map((r,y)=>r.map((t,x)=>d.chest?.x===x&&d.chest.y===y?'$':t==='up'?'<':t==='down'?'>':gapOf(d)?.[y][x]===2?'=':gapOf(d)?.[y][x]?'~':d.things?.some(g=>x>=g.x&&y>=g.y&&x<g.x+(g.wide??1)&&y<g.y+(g.wide??1))?'o':d.tiers?.[y][x]%1?(t==='wall'?'v':'/'):t==='wall'?'#':'.:;'[d.tiers?.[y][x]??0]).join('')).join('\n')+'\n');
}
process.exitCode=form!=='rooms'&&Object.keys(faults).length?1:0;
