// Turns the ordinary 24x16 dungeon grid into cave terrain. One tile is one
// unit; X runs east, Y up and Z south. Nothing here changes the grid, and the
// presence of an undiscovered chest is never read. Plans from layouts.mjs may
// add a chasm: a mask of tiles without ground, and the bridges over it.
import {COLS,ROWS} from '../game-core.mjs?v=quest-altar-1';
import {GAP} from './layouts.mjs';

export const MARGIN=3, FINE=8;
export const WIDE=(COLS+MARGIN*2)*FINE, DEEP=(ROWS+MARGIN*2)*FINE;
export const LAMPS=8;
const FLOOR_Y=-.375, LAYERS=23, STEP=1/FINE;
export const DEPTH=3.1;
// Ground of each form: how much old paving survives, how readily water
// gathers, the colour of its rock, its ground and how dark the shade is.
const MOODS={
  rooms:{paved:-.16,pool:0,tint:[1,1,1],ground:'rubble',shade:1},
  cave:{paved:9,pool:-.036,tint:[1.05,1.06,1.06],ground:'bedrock',shade:1.5,clear:1,drips:44,pillars:9},
  nest:{paved:9,pool:-.09,tint:[1.24,.93,.68],ground:'rubble',shade:1.45},
  chasm:{paved:.10,pool:-.03,tint:[.94,.98,1.04],ground:'rubble',shade:1.25},
};
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v;
const ramp=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};

export function generator(seed) {
  let n=seed>>>0;
  return ()=>{n=(n+0x6d2b79f5)>>>0;let t=Math.imul(n^(n>>>15),1|n);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};
}
function lattice(x,y,z,salt) {
  let n=Math.imul(x,0x1f123bb5)^Math.imul(y,0x5f356495)^Math.imul(z,0x27d4eb2d)^salt;
  n=Math.imul(n^(n>>>15),0x2c1b3c6d);n=Math.imul(n^(n>>>12),0x297a2d39);
  return ((n^(n>>>15))>>>0)/4294967296;
}
// One shared 64-cubed table. A salt moves the reading position inside it.
const CUBE=Float32Array.from({length:64*64*64},(_,i)=>lattice(i&63,(i>>6)&63,i>>12,0x5bd1)-.5);
// Smooth 3D value noise from -.5 to .5.
export function noise(x,y,z,salt) {
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
  let a=x-i,b=y-j,c=z-k;a=a*a*(3-2*a);b=b*b*(3-2*b);c=c*c*(3-2*c);
  let h=Math.imul(salt^(salt>>>15),0x2c1b3c6d);h^=h>>>13;
  const x0=(i+h)&63,x1=(x0+1)&63,y0=((j+(h>>>6))&63)<<6,y1=(y0+64)&4095,z0=((k+(h>>>12))&63)<<12,z1=(z0+4096)&262143;
  const p=CUBE[x0|y0|z0],q=CUBE[x0|y1|z0],r=CUBE[x0|y0|z1],s=CUBE[x0|y1|z1];
  const l=p+(CUBE[x1|y0|z0]-p)*a,m=q+(CUBE[x1|y1|z0]-q)*a,n=r+(CUBE[x1|y0|z1]-r)*a,o=s+(CUBE[x1|y1|z1]-s)*a;
  const near=l+(m-l)*b;return near+(n+(o-n)*b-near)*c;
}
const rough=(x,z,salt)=>.6*noise(x,0,z,salt)+.28*noise(x*2.1,0,z*2.1,salt+1)+.12*noise(x*4.3,0,z*4.3,salt+2);

// Signed distance to the chasm in tiles, positive over the drop. A small blur
// turns the staircase of the grid into one natural line.
function pitField(chasm) {
  const over=(x,y)=>x>=0&&y>=0&&x<COLS&&y<ROWS&&chasm[y][x]>0,raw=new Float32Array(WIDE*DEEP),across=new Float32Array(WIDE*DEEP),out=new Float32Array(WIDE*DEEP);
  for(let j=0;j<DEEP;j++)for(let i=0;i<WIDE;i++) {
    const x=(i+.5)*STEP-MARGIN,z=(j+.5)*STEP-MARGIN,cx=Math.floor(x),cz=Math.floor(z),inside=over(cx,cz);let best=2.4;
    for(let b=-2;b<=2;b++)for(let a=-2;a<=2;a++) {
      if(over(cx+a,cz+b)===inside)continue;
      best=Math.min(best,Math.hypot(Math.max(cx+a-x,0,x-cx-a-1),Math.max(cz+b-z,0,z-cz-b-1)));
    }
    raw[j*WIDE+i]=inside?best:-best;
  }
  const kernel=[-4,-3,-2,-1,0,1,2,3,4].map(k=>Math.exp(-k*k/7)),sum=kernel.reduce((a,b)=>a+b);
  for(const [from,to,along] of [[raw,across,1],[across,out,WIDE]])for(let j=0;j<DEEP;j++)for(let i=0;i<WIDE;i++) {
    let v=0;for(let k=-4;k<=4;k++){const p=along===1?j*WIDE+clamp(i+k,0,WIDE-1):clamp(j+k,0,DEEP-1)*WIDE+i;v+=from[p]*kernel[k+4];}
    to[j*WIDE+i]=v/sum;
  }
  return out;
}
function terrainFields({grid,chasm},seed) {
  const open=(x,y)=>x>=0&&y>=0&&x<COLS&&y<ROWS&&(grid[y][x]!=='wall'||chasm?.[y][x]>0);
  // Positive inside rock, negative over the walkable floor.
  const inside=new Float32Array(WIDE*DEEP),crown=new Float32Array(WIDE*DEEP);
  for(let j=0;j<DEEP;j++)for(let i=0;i<WIDE;i++) {
    const x=(i+.5)*STEP-MARGIN,z=(j+.5)*STEP-MARGIN,cx=Math.floor(x),cz=Math.floor(z),floor=open(cx,cz);
    let best=3.2;
    for(let b=-3;b<=3;b++)for(let a=-3;a<=3;a++) {
      if(open(cx+a,cz+b)===floor)continue;
      const dx=Math.max(cx+a-x,0,x-cx-a-1),dz=Math.max(cz+b-z,0,z-cz-b-1);
      best=Math.min(best,Math.hypot(dx,dz));
    }
    inside[j*WIDE+i]=floor?-best:best;
  }
  // The camera looks north. Rock standing in front of a passage may only rise
  // as fast as the sight line, so no wall can hide the floor behind it.
  for(let i=0;i<WIDE;i++) {
    let behind=9;
    for(let j=0;j<DEEP;j++) {
      const n=j*WIDE+i,x=i*STEP,z=j*STEP;
      behind=inside[n]<0?0:Math.min(9,behind+STEP);
      const full=Math.min(2.02,1.42+.8*rough(x*.55,z*.55,seed^0x51)+.36*Math.min(inside[n],2.2));
      crown[n]=Math.min(full,.13+behind*.98);
    }
  }
  const soft=new Float32Array(crown.length);
  for(let j=0;j<DEEP;j++)for(let i=0;i<WIDE;i++) {
    let sum=0,weight=0;
    for(let b=-2;b<=2;b++)for(let a=-3;a<=3;a++) {
      const p=i+a,q=j+b;if(p<0||q<0||p>=WIDE||q>=DEEP)continue;
      const k=Math.exp(-(a*a/5+b*b/3));sum+=crown[q*WIDE+p]*k;weight+=k;
    }
    soft[j*WIDE+i]=Math.min(sum/weight,crown[j*WIDE+i]+.22);
  }
  return {inside,crown:soft,pit:chasm?pitField(chasm):null};
}
export function sampler(data) {
  return (x,z)=>{
    const fx=clamp((x+MARGIN)*FINE-.5,0,WIDE-1.001),fz=clamp((z+MARGIN)*FINE-.5,0,DEEP-1.001);
    const i=Math.floor(fx),j=Math.floor(fz),a=fx-i,b=fz-j,n=j*WIDE+i;
    return (data[n]*(1-a)+data[n+1]*a)*(1-b)+(data[n+WIDE]*(1-a)+data[n+WIDE+1]*a)*b;
  };
}

// Surface nets over an implicit rock body: strata ledges, undercuts and a
// battered foot. Only cells near the surface evaluate any noise.
function rockMesh({inside,crown},seed) {
  const plane=WIDE*DEEP,field=new Float32Array(plane*LAYERS);
  const ledges=Array.from({length:40},(_,i)=>lattice(i,3,7,seed)-.5);
  for(let j=0;j<DEEP;j++)for(let i=0;i<WIDE;i++) {
    const n=j*WIDE+i,w=inside[n],h=crown[n],x=i*STEP,z=j*STEP;
    for(let k=0;k<LAYERS;k++) {
      const y=FLOOR_Y+k*STEP;
      let face=-w,top=y-h,d=Math.max(face,top);
      if(face<.32&&top<.36&&d>-.36) {
        const course=y*3.1+.9*noise(x*.7,0,z*.7,seed^0x77)+8,band=Math.floor(course);
        const part=ramp(.62,1,course-band),shelf=ledges[band]*(1-part)+ledges[band+1]*part;
        const flute=.10*Math.abs(noise(x*3.6,y*.35,z*3.6,seed^0x61))*(1+2*noise(x*.5,0,z*.5,seed^0x67));
        const bulk=flute*1.4-.05+.27*noise(x*1.35,y*1.1,z*1.35,seed^0x13)+.13*noise(x*3.1,y*2.3,z*3.1,seed^0x29)+.05*noise(x*6.3,y*5,z*6.3,seed^0x31);
        face+=Math.max(-.12,Math.min(.17,.12*shelf+bulk))-.07*Math.exp(-Math.max(0,y)*3.4);
        top=Math.max(top+.34*noise(x*1.7,1,z*1.7,seed^0x43)+.17*noise(x*4.2,2,z*4.2,seed^0x47),y-2.24);
        const mixing=Math.max(.13-Math.abs(face-top),0)/.13;
        d=Math.max(face,top)+mixing*mixing*.13*.25;
      }
      field[k*plane+n]=d;
    }
  }
  return surfaceNet(field,LAYERS,FLOOR_Y);
}
// Broken lips, ledges and a battered face from the floor down to the river.
function cliffMesh({pit},seed) {
  const plane=WIDE*DEEP,layers=Math.ceil((DEPTH+.55)*FINE),low=-DEPTH-.3,field=new Float32Array(plane*layers),near=new Uint8Array(plane);
  const ledges=Array.from({length:40},(_,i)=>lattice(i,5,2,seed)-.5);
  for(let n=0;n<plane;n++) {
    const p=pit[n],x=(n%WIDE)*STEP,z=Math.floor(n/WIDE)*STEP;near[n]=p>-.62?1:0;
    const lip=p>-1&&p<.6?.028+.10*noise(x*2.3,4,z*2.3,seed^0x35)+.05*noise(x*6.1,4,z*6.1,seed^0x37)-.12*ramp(-.30,-.52,p):-.09;
    for(let k=0;k<layers;k++) {
      const y=low+k*STEP;let face=p,top=y-lip;
      if(p>-.7&&p<1.3) {
        const drop=Math.max(0,-y),course=drop*2.3+.9*noise(x*.7,3,z*.7,seed^0x73)+2,band=Math.floor(course),part=ramp(.6,1,course-band);
        const shelf=ledges[band]*(1-part)+ledges[band+1]*part;
        face-=.075*drop+ramp(.05,.7,drop)*(.46*shelf+.34*noise(x*1.1,y*.8,z*1.1,seed^0x19)+.17*noise(x*2.7,y*1.9,z*2.7,seed^0x23))+.07*noise(x*5.7,y*4.6,z*5.7,seed^0x2f)-.05;
      }
      const mixing=Math.max(.10-Math.abs(face-top),0)/.10;
      field[k*plane+n]=Math.max(face,top)+mixing*mixing*.025;
    }
  }
  return surfaceNet(field,layers,low,near);
}
function surfaceNet(field,LAYERS,FLOOR_Y,near) {
  const plane=WIDE*DEEP,cell=new Int32Array(plane*LAYERS).fill(-1),position=[],index=[];
  const edges=[[0,1],[0,WIDE],[1,WIDE+1],[WIDE,WIDE+1]];
  for(let k=0;k<LAYERS-1;k++)for(let j=0;j<DEEP-1;j++)for(let i=0;i<WIDE-1;i++) {
    const n=(k*DEEP+j)*WIDE+i;if(near&&!near[j*WIDE+i])continue;
    const s=field[n]<0;
    if(s===(field[n+1]<0)&&s===(field[n+WIDE]<0)&&s===(field[n+WIDE+1]<0)&&s===(field[n+plane]<0)&&
      s===(field[n+plane+1]<0)&&s===(field[n+plane+WIDE]<0)&&s===(field[n+plane+WIDE+1]<0))continue;
    let sx=0,sy=0,sz=0,hits=0;
    const cross=(p,q,ax,ay,az,ux,uy,uz)=>{
      const a=field[n+p],b=field[n+q];if((a<0)===(b<0))return;
      const t=a/(a-b);sx+=ax+ux*t;sy+=ay+uy*t;sz+=az+uz*t;hits++;
    };
    for(const up of [0,1]) {
      const o=up*plane;
      cross(o+edges[0][0],o+edges[0][1],0,up,0,1,0,0);cross(o+edges[3][0],o+edges[3][1],0,up,1,1,0,0);
      cross(o+edges[1][0],o+edges[1][1],0,up,0,0,0,1);cross(o+edges[2][0],o+edges[2][1],1,up,0,0,0,1);
    }
    for(const a of [0,1])for(const b of [0,1]){const o=b*WIDE+a;cross(o,o+plane,a,0,b,0,1,0);}
    cell[n]=position.length/3;
    position.push((i+.5+sx/hits)*STEP-MARGIN,FLOOR_Y+(k+sy/hits)*STEP,(j+.5+sz/hits)*STEP-MARGIN);
  }
  const quad=(a,b,c,d,flip)=>{if(a<0||b<0||c<0||d<0)return;if(flip)index.push(a,d,c,a,c,b);else index.push(a,b,c,a,c,d);};
  for(let k=1;k<LAYERS-1;k++)for(let j=1;j<DEEP-1;j++)for(let i=1;i<WIDE-1;i++) {
    const n=(k*DEEP+j)*WIDE+i,s=field[n]<0;
    if(s!==(field[n+1]<0))quad(cell[n-plane-WIDE],cell[n-WIDE],cell[n],cell[n-plane],!s);
    if(s!==(field[n+plane]<0))quad(cell[n-WIDE-1],cell[n-1],cell[n],cell[n-WIDE],!s);
    if(s!==(field[n+WIDE]<0))quad(cell[n-plane-1],cell[n-1],cell[n],cell[n-plane],s);
  }
  return finish(position,index);
}
function finish(position,index) {
  const p=new Float32Array(position),n=new Float32Array(p.length);
  for(let t=0;t<index.length;t+=3) {
    const a=index[t]*3,b=index[t+1]*3,c=index[t+2]*3;
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
    for(const k of [a,b,c]){n[k]+=x;n[k+1]+=y;n[k+2]+=z;}
  }
  for(let i=0;i<n.length;i+=3){const l=Math.hypot(n[i],n[i+1],n[i+2])||1;n[i]/=l;n[i+1]/=l;n[i+2]/=l;}
  return {position:p,normal:n,index:new Uint32Array(index)};
}
function floorMesh({inside,pit},dungeon,seed) {
  const position=[],index=[],columns=(COLS+1)*FINE+1,rows=(ROWS+1)*FINE+1,ids=new Int32Array(columns*rows).fill(-1);
  const at=sampler(inside),drop=pit&&sampler(pit),{down}=dungeon;
  const point=(i,j)=>{
    const n=j*columns+i;
    if(ids[n]<0) {
      const x=i*STEP-.5,z=j*STEP-.5,w=at(x,z);
      ids[n]=position.length/3;
      position.push(x,.055*rough(x*1.3,z*1.3,seed^0x91)*ramp(0,-.5,w)+.05*ramp(-.3,.1,w),z);
    }
    return ids[n];
  };
  for(let j=0;j<rows-1;j++)for(let i=0;i<columns-1;i++) {
    const x=(i+.5)*STEP-.5,z=(j+.5)*STEP-.5;
    if(at(x,z)>.45||drop&&drop(x,z)>-.16)continue;
    if(x>down.x+.06&&x<down.x+.94&&z>down.y+.0&&z<down.y+.8)continue;
    const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);
    index.push(a,d,c,a,c,b);
  }
  return finish(position,index);
}

function placeLamps({grid,chasm,bridges=[]},dungeon,random) {
  const sites=[];
  for(let y=0;y<ROWS-1;y++)for(let x=1;x<COLS-1;x++) {
    if(grid[y][x]!=='wall'||grid[y+1][x]!=='floor'||chasm?.[y][x]||chasm?.[y+1][x])continue;
    // A pocket at least two tiles wide shows a lamp better than a dead end.
    const room=[[-1,1],[1,1],[0,2],[-1,2],[1,2]].filter(([a,b])=>grid[y+b]?.[x+a]!=='wall').length;
    sites.push({x:x+.5,z:y+1,room,rank:random()});
  }
  const apart=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),lamps=[];
  const add=(site,kind)=>lamps.push({...site,kind});
  for(const [stair,kind] of [[dungeon.up,'crystal'],[dungeon.down,'fire']]) {
    const near=sites.map(s=>({s,d:Math.hypot(s.x-stair.x-.5,s.z-stair.y-.5)-s.room*.12})).filter(({s,d})=>d<5.2&&d>1&&lamps.every(l=>apart(l,s)>3)).sort((a,b)=>a.d-b.d)[0];
    if(near)add(near.s,kind);
  }
  // A torch burns on one post of each bridge.
  for(const b of bridges) {
    const side=random()<.5?-.445:.445,near=random()<.5?-.06:b.length+.06,across=b.axis==='x';
    lamps.push({x:across?b.x+near:b.x+.5+side,z:across?b.y+.5+side:b.y+near,room:0,rank:random(),kind:'fire',torch:true});
  }
  sites.sort((a,b)=>b.room-a.room||a.rank-b.rank);
  for(const spacing of [4.6,3.5]) for(const site of sites) {
    if(lamps.length>=LAMPS)break;
    if(lamps.some(l=>apart(l,site)<spacing))continue;
    const fires=lamps.filter(l=>l.kind==='fire').length;
    const closest=lamps.slice().sort((a,b)=>apart(a,site)-apart(b,site))[0];
    add(site,fires>=LAMPS/2?'crystal':lamps.length-fires>=LAMPS/2?'fire':closest?.kind==='fire'?'crystal':'fire');
  }
  for(const lamp of lamps) {
    lamp.phase=lamp.rank*40;
    if(!lamp.torch)lamp.z+=.20;
    lamp.y=lamp.torch?.86:lamp.kind==='fire'?.98:.55;
  }
  return lamps;
}

function placeProps(land,dungeon,lamps,random,mood) {
  const list=[],width=sampler(land.inside),height=sampler(land.crown),pit=land.pit?sampler(land.pit):()=>-9;
  const clearOf=(x,z,far)=>pit(x,z)<-.22&&lamps.every(l=>Math.hypot(l.x-x,l.z-z)>far)&&
    [dungeon.up,dungeon.down].every(s=>Math.hypot(s.x+.5-x,s.y+.5-z)>1.05);
  const add=(name,x,y,z,scale,extra={})=>list.push({name,x,y,z,scale,turn:random()*6.283,lean:(random()-.5)*.22,stretch:.88+random()*.26,...extra});
  const taken=[];
  const spaced=(x,z,far)=>taken.every(p=>Math.hypot(p.x-x,p.z-z)>far);
  // Boulders shore up the foot of every wall and break its silhouette.
  for(let n=0;n<5200;n++) {
    const x=random()*(COLS+1)-.5,z=random()*(ROWS+1)-.5,w=width(x,z);
    if(w<-.03||w>.24||!clearOf(x,z,.58)||!spaced(x,z,.42))continue;
    taken.push({x,z});
    const top=height(x,z),south=width(x,z+.35)<w,size=Math.min(.36+Math.pow(random(),1.5)*.56,.28+top*.6);
    add('rock'+Math.floor(random()*5),x,-.03,z,size*(south?1:.86));
    if(top>.95&&random()<.5)add('rock'+Math.floor(random()*5),x+(random()-.5)*.24,top-.30,z-.24,.34+random()*.34);
  }
  // Broken crowns and dripstone fill the unlit mass between the passages.
  const crowns=[];
  for(let n=0;n<2600;n++) {
    const x=random()*(COLS+4)-2,z=random()*(ROWS+4)-2,w=width(x,z),top=height(x,z);
    if(w<.45||top<.75||crowns.some(p=>Math.hypot(p.x-x,p.z-z)<.78))continue;
    crowns.push({x,z});
    const limit=clamp((top-.6)*.75,.3,1);
    if(random()<.34)add('drip'+Math.floor(random()*3),x,top-.24,z,(.52+random()*.5)*limit,{lean:0});
    else add('rock'+Math.floor(random()*5),x,top-.36,z,(.55+random()*.5)*limit);
  }
  // Dripstone at the edge of the walkway stands only where nobody can step.
  let standing=0,pillars=0;const circles=[],drips=mood.drips??26,columns=mood.pillars??5;
  for(let n=0;n<4000&&(standing<drips||pillars<columns);n++) {
    const x=random()*COLS,z=random()*ROWS,w=width(x,z);
    if(w<-.15||w>.02||!clearOf(x,z,.95)||circles.some(c=>Math.hypot(c.x-x,c.z-z)<1.35))continue;
    const corner=[[-.6,0],[.6,0],[0,-.6],[0,.6]].filter(([a,b])=>width(x+a,z+b)>.1).length;
    if(corner<2)continue;
    const top=height(x,z+.05),behind=width(x,z-.7)<0;
    if(pillars<columns&&!behind&&top>.95&&n%3===0){add('pillar',x,-.04,z,.62+random()*.16,{lean:0});circles.push({x,z,r:.16});pillars++;}
    else if(standing<drips){const s=(.34+random()*.3)*(behind?.66:1);add('drip'+Math.floor(random()*3),x,-.03,z,s,{lean:0});circles.push({x,z,r:.10});standing++;}
  }
  for(let n=0,small=0;n<3000&&small<34;n++) {
    const x=random()*COLS,z=random()*ROWS,w=width(x,z);
    if(w<-.22||w>-.06||!clearOf(x,z,.5))continue;
    add('rock5',x,-.02,z,.16+random()*.2);small++;
  }
  // Unlit seams of the same mineral lead the eye between the big clusters.
  for(let n=0,small=0;n<3000&&small<6;n++) {
    const x=random()*COLS,z=random()*ROWS,w=width(x,z);
    if(w<-.27||w>-.15||width(x,z-.42)<.1||!clearOf(x,z,1.5)||circles.some(c=>Math.hypot(c.x-x,c.z-z)<1))continue;
    add('crystal1',x,-.02,z,.50+random()*.26,{glow:.62});circles.push({x,z,r:0});small++;
  }
  // Loose stone gathers along the lip of a chasm, never on a walking line.
  if(land.pit)for(let n=0,small=0;n<5000&&small<70;n++) {
    const x=random()*COLS,z=random()*ROWS,p=pit(x,z);
    if(p<-.26||p>-.05||width(x,z)>-.1||dungeon.bridges.some(b=>Math.abs(x-b.x-(b.axis==='x'?b.length/2:.5))<(b.axis==='x'?b.length/2+.5:.7)&&Math.abs(z-b.y-(b.axis==='y'?b.length/2:.5))<(b.axis==='y'?b.length/2+.5:.7)))continue;
    if(!spaced(x,z,.34))continue;
    taken.push({x,z});add('rock5',x,-.05,z,.20+random()*.30);small++;
  }
  // Mineral seams break out of the far wall and show how deep it goes.
  if(land.pit)for(let n=0,small=0;n<4000&&small<11;n++) {
    const x=random()*COLS,z=random()*ROWS,p=pit(x,z),y=-.35-random()*1.5;
    if(p<.02||p>.10||pit(x,z-.4)>-.1||!spaced(x,z,1.5))continue;
    taken.push({x,z});add('crystal'+Math.floor(random()*3),x,y,z-.06+.05*-y,.42+random()*.40,{glow:.75,lean:.42});small++;
  }
  for(const b of dungeon.bridges??[]) {
    const along=b.axis==='x',turn=along?0:Math.PI/2;
    for(let i=0;i<b.length;i++)add('bridge',b.x+.5+(along?i:0),0,b.y+.5+(along?0:i),1,{turn:turn+(i&1?Math.PI:0),lean:0,stretch:1});
    for(const end of [-.06,b.length+.06])for(const side of [-.445,.445])
      add('bridge-post',along?b.x+end:b.x+.5+side,-.02,along?b.y+.5+side:b.y+end,1,{turn:(along?(end<0?Math.PI:0):(end<0?Math.PI/2:-Math.PI/2))+(random()-.5)*.5,lean:(random()-.5)*.07,stretch:.94+random()*.16});
  }
  for(const lamp of lamps) {
    if(lamp.torch)continue;
    if(lamp.kind==='fire')add('brazier',lamp.x,0,lamp.z,1,{turn:lamp.rank*2,lean:0,stretch:1});
    else {
      add('crystal'+(lamp.rank<.5?0:2),lamp.x,-.02,lamp.z-.05,1.22,{glow:1,stretch:1.1,lean:0});
      add('crystal1',lamp.x+(lamp.rank<.5?.40:-.40),-.02,lamp.z-.02,.74,{glow:.9});
    }
  }
  add('stair-up',dungeon.up.x+.5,0,dungeon.up.y+.5,1,{turn:0,lean:0,stretch:1});
  add('stair-down',dungeon.down.x+.5,0,dungeon.down.y+.5,1,{turn:0,lean:0,stretch:1});
  return {list,circles};
}

// Soft shadows from every lamp, traced once per floor over the plan of the
// rock and the standing dripstone. Four lamps share each RGBA texture.
function lampShadows(inside,circles,lamps) {
  const clear=new Float32Array(inside.length);
  for(let j=0;j<DEEP;j++)for(let i=0;i<WIDE;i++) {
    const n=j*WIDE+i,x=(i+.5)*STEP-MARGIN,z=(j+.5)*STEP-MARGIN;
    let d=-inside[n]+.04;
    if(d>-.2)for(const c of circles)if(c.r)d=Math.min(d,Math.hypot(c.x-x,c.z-z)-c.r);
    clear[n]=d;
  }
  const at=sampler(clear),maps=[new Uint8Array(clear.length*4),new Uint8Array(clear.length*4)];
  lamps.forEach((lamp,l)=>{
    const map=maps[l>>2],channel=l&3,range=lamp.kind==='fire'?7.5:6;
    const left=Math.max(0,Math.floor((lamp.x-range+MARGIN)*FINE)),right=Math.min(WIDE,Math.ceil((lamp.x+range+MARGIN)*FINE));
    const near=Math.max(0,Math.floor((lamp.z-range+MARGIN)*FINE)),far=Math.min(DEEP,Math.ceil((lamp.z+range+MARGIN)*FINE));
    for(let j=near;j<far;j++)for(let i=left;i<right;i++) {
      const n=j*WIDE+i;if(inside[n]>1)continue;
      const x=(i+.5)*STEP-MARGIN,z=(j+.5)*STEP-MARGIN,dx=x-lamp.x,dz=z-lamp.z,distance=Math.hypot(dx,dz);
      if(distance>range)continue;
      let light=1,t=.26;
      while(t<distance-.16&&light>.01) {
        const d=at(lamp.x+dx*t/distance,lamp.z+dz*t/distance);
        light=Math.min(light,.5+d*3.4/Math.min(t,2.2));
        t+=clamp(d,.07,.5);
      }
      map[n*4+channel]=255*ramp(0,1,light);
    }
  });
  return maps;
}

function zoneMap({inside,pit},seed,dungeon,mood) {
  const map=new Uint8Array(WIDE*DEEP*4);
  for(let j=0;j<DEEP;j++)for(let i=0;i<WIDE;i++) {
    const n=j*WIDE+i,x=(i+.5)*STEP-MARGIN,z=(j+.5)*STEP-MARGIN,w=inside[n];
    const stairs=Math.min(...[dungeon.up,dungeon.down].map(s=>Math.hypot(s.x+.5-x,s.y+.5-z)));
    const paved=ramp(-.05,-.40,w+.85*rough(x*.62,z*.62,seed^0xa1)+mood.paved)*(pit?ramp(-.12,-.75,pit[n]+.5*rough(x*.9,z*.9,seed^0xa7)):1);
    const pool=ramp(.02,.12,rough(x*.42+9,z*.42,seed^0xb7)+mood.pool)*ramp(-.12,-.42,w)*ramp(.8,1.4,stairs)*(pit?ramp(-.45,-.8,pit[n]):1);
    // A wall to the north or west removes more of the sky than one in front.
    const north=j>3?inside[n-3*WIDE]:1;
    const shade=1-.50*ramp(-.5,.02,w)-.26*ramp(-.12,.25,north);
    map[n*4]=255*clamp(w*.25+.5);map[n*4+1]=255*Math.max(paved,ramp(1.1,.7,stairs));
    map[n*4+2]=255*pool;map[n*4+3]=255*clamp(shade);
  }
  return map;
}

// The drop itself: its faces, the river far below, the way the water runs, and
// a mask that keeps shadows from being painted on the empty air.
function abyss(land,dungeon,seed) {
  const {chasm}=dungeon,cells=[],position=[],index=[],mask=new Uint8Array(WIDE*DEEP*4);
  for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++)if(chasm[y][x])cells.push({x:x+.5,z:y+.5});
  const mean=k=>cells.reduce((s,c)=>s+c[k],0)/cells.length,mx=mean('x'),mz=mean('z');
  let xx=0,xz=0,zz=0;for(const c of cells){const a=c.x-mx,b=c.z-mz;xx+=a*a;xz+=a*b;zz+=b*b;}
  const turn=.5*Math.atan2(2*xz,xx-zz);
  for(const c of cells) {
    const n=position.length/3,r=1;
    position.push(c.x-r,-DEPTH,c.z-r,c.x+r,-DEPTH,c.z-r,c.x+r,-DEPTH,c.z+r,c.x-r,-DEPTH,c.z+r);index.push(n,n+3,n+2,n,n+2,n+1);
  }
  for(let j=0;j<DEEP;j++)for(let i=0;i<WIDE;i++) {
    const n=j*WIDE+i,x=(i+.5)*STEP-MARGIN,z=(j+.5)*STEP-MARGIN,cx=Math.floor(x),cz=Math.floor(z),kind=chasm[cz]?.[cx]??0;
    let solid=1-ramp(-.06,.06,land.pit[n]);
    if(kind>GAP){const b=dungeon.bridges.find(b=>cx>=b.x&&cz>=b.y&&(b.axis==='x'?cz===b.y&&cx<b.x+b.length:cx===b.x&&cz<b.y+b.length));
      if(b)solid=Math.max(solid,Math.abs((b.axis==='x'?z:x)-Math.floor(b.axis==='x'?z:x)-.5)<.43?1:0);}
    mask[n*4]=255*solid;
  }
  return {cliff:cliffMesh(land,seed),river:finish(position,index),flow:[Math.cos(turn),Math.sin(turn)],mask,cells};
}

export function buildLand(game) {
  const seed=(game.seed^Math.imul(game.floor,65737))>>>0,random=generator(seed^0x3c6e),{dungeon}=game;
  const mood=MOODS[dungeon.form]??MOODS.rooms,land=terrainFields(dungeon,seed);
  const lamps=placeLamps(dungeon,dungeon,random);
  const {list,circles}=placeProps(land,dungeon,lamps,random,mood);
  // Shafts of daylight fall over the stair to the surface and one open room.
  const wide=[];
  for(let y=1;y<ROWS-1;y++)for(let x=1;x<COLS-1;x++)
    if([-1,0,1].every(b=>[-1,0,1].every(a=>dungeon.grid[y+b][x+a]!=='wall')))wide.push({x:x+.5,z:y+.5,rank:random()});
  const up={x:dungeon.up.x+.5,z:dungeon.up.y+.2};
  const other=wide.filter(p=>Math.hypot(p.x-up.x,p.z-up.z)>6&&Math.hypot(p.x-dungeon.down.x-.5,p.z-dungeon.down.y-.5)>2.5).sort((a,b)=>a.rank-b.rank)[0];
  const shafts=other?[up,other]:[up];
  return {seed,lamps,props:list,shafts,tint:mood.tint,ground:mood.ground,shade:mood.shade,clear:mood.clear??0,inside:land.inside,pit:land.pit,rock:rockMesh(land,seed),
    floor:floorMesh(land,dungeon,seed),shadows:lampShadows(land.inside,circles,lamps),zones:zoneMap(land,seed,dungeon,mood),
    abyss:land.pit?abyss(land,dungeon,seed):null};
}
