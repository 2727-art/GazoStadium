// node quest/art/cavern-native/check-sight.mjs [phone|pc] [rooms|cave|nest|chasm|lake|funnel|hollow|temple]
// Stand on every walkable tile of several floors with the follow camera and
// cast rays to the traveler's feet, waist and head. Rock must not hide them.
import {readFileSync} from 'node:fs';
import {COLS,ROWS,createGame} from '../../game-core.mjs';
import {makeLayout} from '../cavern-preview-src/layouts.mjs';
import {buildLand,sampler} from '../../cavern/land.mjs';
const PITCH=50*Math.PI/180,FOV=27*Math.PI/180;
// Sculpted props join the terrain so boulders and dripstone count as well.
const file=readFileSync(new URL('../../assets/cavern/models.bin',import.meta.url)),models=new Map();
for(let at=8,left=file.readUInt32LE(4);left--;) {
  const name=file.toString('latin1',at,at+12).replace(/\0+$/,''),nv=file.readUInt32LE(at+12),ni=file.readUInt32LE(at+16),scale=file.readFloatLE(at+20);at+=24;
  const v=[],q=[];for(let i=0;i<nv;i++,at+=12)v.push([0,1,2].map(k=>file.readInt16LE(at+k*2)/32767*scale));
  for(let i=0;i<ni;i++,at+=2)q.push(file.readUInt16LE(at));at=(at+3)&~3;models.set(name,{v,q});
}
function withProps(land) {
  const position=[],index=[];
  for(const mesh of [land.rock,...land.faces]){const base=position.length/3;for(const v of mesh.position)position.push(v);for(const k of mesh.index)index.push(base+k);}
  for(const p of land.props) {
    if(/stair|brazier|crystal|column|stump/.test(p.name))continue;
    const base=position.length/3,{v,q}=models.get(p.name),c=Math.cos(p.turn),s=Math.sin(p.turn);
    for(const [x,y,z] of v)position.push(p.x+(x*c+z*s)*p.scale,p.y+y*p.scale*p.stretch,p.z+(z*c-x*s)*p.scale);
    for(const k of q)index.push(base+k);
  }
  return {position,index};
}
function blocked(rock,o,t) {
  const {position:p,index:q}=rock,d=[t[0]-o[0],t[1]-o[1],t[2]-o[2]];
  const lowX=Math.min(o[0],t[0])-.2,highX=Math.max(o[0],t[0])+.2,low=t[2]-.05;
  for(let i=0;i<q.length;i+=3) {
    const a=q[i]*3;if(p[a]<lowX||p[a]>highX||p[a+2]<low||p[a+2]>t[2]+4)continue;
    const b=q[i+1]*3,c=q[i+2]*3;
    const e=[p[b]-p[a],p[b+1]-p[a+1],p[b+2]-p[a+2]],f=[p[c]-p[a],p[c+1]-p[a+1],p[c+2]-p[a+2]];
    const h=[d[1]*f[2]-d[2]*f[1],d[2]*f[0]-d[0]*f[2],d[0]*f[1]-d[1]*f[0]],det=e[0]*h[0]+e[1]*h[1]+e[2]*h[2];
    if(Math.abs(det)<1e-9)continue;
    const s=[o[0]-p[a],o[1]-p[a+1],o[2]-p[a+2]],u=(s[0]*h[0]+s[1]*h[1]+s[2]*h[2])/det;if(u<0||u>1)continue;
    const k=[s[1]*e[2]-s[2]*e[1],s[2]*e[0]-s[0]*e[2],s[0]*e[1]-s[1]*e[0]],v=(d[0]*k[0]+d[1]*k[1]+d[2]*k[2])/det;if(v<0||u+v>1)continue;
    const w=(f[0]*k[0]+f[1]*k[1]+f[2]*k[2])/det;if(w>.001&&w<.996)return true;
  }
  return false;
}
const [span,aspect]=process.argv[2]==='phone'?[9.5,1.36]:[15,1.5];
let tiles=0;const hidden={feet:0,waist:0,head:0},worst=[];
for(const [seed,floor] of [[4,5],[77,5],[12,3],[901,8],[33,6],[5021,14]]) {
  const game=createGame({seed});game.floor=floor;game.dungeon=makeLayout(process.argv[3]||'rooms',seed,floor);
  const land=buildLand(game),rock=withProps(land),rise=land.base?sampler(land.base):()=>0;
  for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++) {
    if(game.dungeon.grid[y][x]==='wall')continue;
    // The clamped follow camera: 15 tiles at 3:2 on a PC, 9.5 at 1.36 on a phone.
    const distance=span/2/(Math.tan(FOV/2)*aspect),fx=x+.5,fz=y+.86,deep=span/aspect/Math.sin(PITCH)/2;
    const rx=COLS/2-span/2+.6,rz=Math.max(0,ROWS/2-deep+.1),clip=(v,a,b)=>Math.min(b,Math.max(a,v));
    const cx=COLS/2+clip(fx-COLS/2,-rx,rx),cz=ROWS/2+clip(fz-.55-ROWS/2,-rz-.9,rz);
    const ground=rise(fx,fz),eye=[cx,ground*.85+Math.sin(PITCH)*distance,cz+Math.cos(PITCH)*distance];tiles++;
    for(const [part,h] of [['feet',.06],['waist',.75],['head',1.6]])if(blocked(rock,eye,[fx,ground+h,fz])){hidden[part]++;if(part!=='feet')worst.push([seed,x,y,part]);}
  }
}
console.log(process.argv[3]||'rooms',process.argv[2]||'pc','tiles',tiles,'hidden',JSON.stringify(hidden),worst.slice(0,8).join(' / '));
process.exitCode=hidden.waist||hidden.head?1:0;
