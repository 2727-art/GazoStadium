// node quest/art/cavern-native/check-winding.mjs — faces must agree with normals.
import {readFileSync} from 'node:fs';
import {createGame} from '../../game-core.mjs';
import {FORMS,makeLayout} from '../cavern-preview-src/layouts.mjs';
import {buildLand} from '../../cavern/land.mjs';
function score(p,n,index) {
  let good=0;
  for(let t=0;t<index.length;t+=3) {
    const [a,b,c]=[index[t]*3,index[t+1]*3,index[t+2]*3];
    const u=[0,1,2].map(k=>p[b+k]-p[a+k]),v=[0,1,2].map(k=>p[c+k]-p[a+k]);
    const w=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    if([0,1,2].reduce((s,k)=>s+w[k]*(n[a+k]+n[b+k]+n[c+k]),0)>0)good++;
  }
  return (100*good/(index.length/3)).toFixed(1)+'%';
}
const up=m=>{let s=0;for(let i=1;i<m.normal.length;i+=3)s+=m.normal[i]>0?1:0;return (300*s/m.normal.length).toFixed(1)+'%';};
// Directional edges, tested against a signed plan distance that falls outward.
function outward({position:p,index:q},field,missing) {
  const dirs={x:[0,0],y:[0,0],z:[0,0]};
  for(let t=0;t<q.length;t+=3) {
  const [a,b,c]=[q[t]*3,q[t+1]*3,q[t+2]*3],u=[0,1,2].map(k=>p[b+k]-p[a+k]),v=[0,1,2].map(k=>p[c+k]-p[a+k]);
  const w=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],m=w.map(Math.abs),axis=m[0]>m[1]&&m[0]>m[2]?'x':m[1]>m[2]?'y':'z',k='xyz'.indexOf(axis);
  const at=(x,z)=>{const i=Math.floor((x+3)*8),j=Math.floor((z+3)*8);return field[j*240+i]??missing;};
  const cx=(p[a]+p[b]+p[c])/3,cz=(p[a+2]+p[b+2]+p[c+2])/3,s=Math.sign(w[k])*.4;
  const out=axis==='y'?w[1]>0:axis==='x'?at(cx+s,cz)<at(cx-s,cz):at(cx,cz+s)<at(cx,cz-s);
    dirs[axis][out?0:1]++;
  }
  return JSON.stringify(dirs);
}
for(const {id} of FORMS) {
  const game=createGame({seed:4});game.floor=5;game.dungeon=makeLayout(id,4,5);const land=buildLand(game);
  console.log(id.padEnd(6),'floor up',up(land.floor),'rock outward/inward',outward(land.rock,land.inside,3),
    land.pool?(land.pool.cliff?'cliff '+outward(land.pool.cliff,land.pit.map(v=>-v),3)+' ':'')+'water up '+up(land.pool.surface):'',
    land.faces.map((face,k)=>'terrace '+outward(face,land.edges[k].map(v=>-v),3)).join(' '));
}
const file=readFileSync('quest/assets/cavern/models.bin');let at=8;
for(let left=file.readUInt32LE(4);left--;) {
  const name=file.toString('latin1',at,at+12).replace(/\0+$/,''),nv=file.readUInt32LE(at+12),ni=file.readUInt32LE(at+16);at+=24;
  const v=[],n=[],index=[];for(let i=0;i<nv;i++,at+=12)for(let k=0;k<3;k++){v.push(file.readInt16LE(at+k*2));n.push(file.readInt8(at+6+k));}
  for(let i=0;i<ni;i++,at+=2)index.push(file.readUInt16LE(at));at=(at+3)&~3;
  console.log(name.padEnd(11),score(v,n,index));
}
