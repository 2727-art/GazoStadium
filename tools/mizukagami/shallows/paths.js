'use strict';
// One connected walk mesh per land mass, sampled at 12.5 cm. The two
// wooden piers meet the lakeside path through the plank terraces.
window.makePaths=function(world) {
 const {sin,cos,hypot,abs,round,floor,ceil,min,max,PI}=Math;
 const decks=[[-10,-2,1,3],[8,14,1,4]];
 const docks=[-4,11];
 const houses=[[-10.29,-1.75,2.48,9.28],[7.72,14.27,3.55,9.28]];
 const boxes=[...houses,[-9.29,-6.01,1.17,2.4],[-10,-5.04,.86,1.32],[-2.98,-2,.86,1.59],
  [-1.67,-.52,4.72,6.53],[8.85,13.17,2.29,4.04],[12.54,13.98,1.05,3.68]];
 const trunks=[[-13.15,4.8,.59],[-15.6,8.6,.63],[-11.3,9.7,.74],[.16,8,.63],[6.3,7.8,.65],
  [16.8,4.4,.62],[16.8,9.1,.65],[6.94,3.46,.64]];
 const solid=[...trunks,[-10.54,3.43,.55],[7.78,4.4,.57],[7.23,5.2,.82],[10.34,.39,.47],
  [3,4.8,1.29],[-2.78,1.37,.46],[-2.255,1.36,.44],[8.51,3.38,.68],[8.57,2.71,.35],[7.67,3.35,.61],[-9.6,2.2,.49],
  [-11.3,6.7,.76],[-15.6,4,.76],[.65,9.4,.93],[1.94,9.8,.79],[4.6,9,.97],
  [6.5,8.9,.9],[6.8,6,.62],[15.7,5,.65],[6.33,3.26,.61],[7.46,3.22,.64]];
 for(let i=0;i<4;i++){
   const a=PI/2+(i-1.5)*1.19;
   for(const d of [-.48,0,.48])solid.push([3+2*cos(a)-d*sin(a),4.8+2*sin(a)+d*cos(a),.425]);
 }
 const pines=[[5,-24,.56],[-13.8,-18.4,.42],null,[12,-31,.56],[-10,-35,.56]];
 function inside(x,z,[a,b,c,d]){return x>=a&&x<=b&&z>=c&&z<=d;}
 const circle=(x,z,c)=>(c[0]-x)**2+(c[1]-z)**2<c[2]**2;
 function deck(x,z){
   return (z>=-5&&z<=1.1&&docks.some(d=>abs(d-x)<1.01))||decks.some(r=>inside(x,z,r));
 }
 function height(x,z){
   if(deck(x,z))return .55;
   const y=world.ground(x,z);
   if(z>=1&&z<3.13){
     const gap=min(abs(x+2),abs(x-8),abs(x+10),abs(x-14));
     if(gap<.54)return y+(.55-y)*(1-gap/.54);
   }
   return y;
 }
 function region(id,x0,x1,z0,z1,cx,cz,r,label,furniture=null){
   const step=.125, width=ceil((x1-x0)/step)+1,rows=ceil((z1-z0)/step)+1;
   const mask=new Uint8Array(width*rows);
   const heights=new Float32Array(mask.length),queue=new Int32Array(mask.length),prev=new Int32Array(mask.length);
   const blockers=world.landRocks.filter(([x,z])=>x>x0-1&&x<x1+1&&z>z0-1&&z<z1+1).map(([x,z,s])=>[x,z,s+.12]);
   const X=i=>x0+(i%width)*step,Z=i=>z0+floor(i/width)*step;
   function node(x,z){
     const u=round((x-x0)/step),v=round((z-z0)/step);
     return u<0||v<0||u>=width||v>=rows?-1:v*width+u;
   }
   const point=i=>({x:X(i),z:Z(i),y:heights[i]});
   function allowed(x,z){
     if(furniture){
       if(x<x0+.27||x>x1-.27||z<z0+.27||z>z1-.27)return false;
       return !furniture.some(([l,r,n,b])=>hypot(max(l-x,x-r,0),max(n-z,z-b,0))<.255);
     }
     if(id){
       if(hypot(x-cx,z-cz)>r-.24||height(x,z)<.078)return false;
       const tr=pines[id-1];if(tr&&circle(x,z,tr))return false;
     }else{
       if(abs(x)>17.12||z>11.44||z< -4.54)return false;
       if(z<1.19){
         if(!docks.some(d=>abs(d-x)<.571))return false;
       }else if(!deck(x,z)&&height(x,z)<.12)return false;
       if(boxes.some(b=>inside(x,z,b))||solid.some(c=>circle(x,z,c)))return false;
       if(deck(x,z))return true;
       if(z>1.85)return true;
     }
     for(const c of blockers)if(circle(x,z,c))return false;
     return true;
   }
   for(let i=0;i<mask.length;i++){
     const x=X(i),z=Z(i);
     if(allowed(x,z)){mask[i]=1;heights[i]=furniture?0:height(x,z);}
   }
   const dirs=[1,-1,width,-width];
   // Keep only the largest connected surface. Isolated spots between
   // rocks can never become landing points or destinations.
   let best=[];
   for(let i=0;i<mask.length;i++){
     if(mask[i]!==1)continue;
     let end=1;queue[0]=i;mask[i]=2;
     for(let j=0;j<end;j++)for(const dir of dirs){
       const a=queue[j],b=a+dir;
       if(mask[b]!==1||abs(heights[b]-heights[a])>.205)continue;
       mask[b]=2;queue[end++]=b;
     }
     if(end>best.length)best=queue.slice(0,end);
   }
   mask.fill(0);for(const i of best)mask[i]=1;
   const valid=(x,z)=>mask[node(x,z)]===1;
   function nearest(x,z,range=1){
     let out=-1,score=range*range;
     for(let j=max(0,floor((z-z0-range)/step));j<=min(rows-1,ceil((z-z0+range)/step));j++){
       for(let u=max(0,floor((x-x0-range)/step));u<=min(width-1,ceil((x-x0+range)/step));u++){
         const i=j*width+u;if(!mask[i])continue;
         const sq=(X(i)-x)**2+(Z(i)-z)**2;
         if(sq<score){out=i;score=sq;}
       }
     }
     return out>=0?point(out):null;
   }
   function clear(a,b){
     // Trace every grid crossing. A sampled shortcut can clip a corner and
     // leave the kitten outside the walk mesh when it replans its chase.
     let i=node(a.x,a.z);
     const end=node(b.x,b.z);
     if(!mask[i]||!mask[end])return false;
     if(i===end)return true;
     const dx=b.x-a.x,dz=b.z-a.z,sx=dx>0?1:-1,sz=dz>0?1:-1;
     let nx=abs(i%width-end%width),nz=abs(floor(i/width)-floor(end/width));
     const deltaX=nx?step/abs(dx):Infinity,deltaZ=nz?step/abs(dz):Infinity;
     let tx=nx?(X(i)+sx*step/2-a.x)/dx:Infinity;
     let tz=nz?(Z(i)+sz*step/2-a.z)/dz:Infinity;
     while(nx||nz){
       if(nx&&nz&&abs(tx-tz)<1e-9){
         // At a corner both orthogonal neighbours must be walkable.
         if(!mask[i+sx]||!mask[i+sz*width])return false;
         i+=sx+sz*width;tx+=deltaX;tz+=deltaZ;nx--;nz--;
       }else if(!nz||(nx&&tx<tz)){
         i+=sx;tx+=deltaX;nx--;
       }else{
         i+=sz*width;tz+=deltaZ;nz--;
       }
       if(!mask[i])return false;
     }
     return true;
   }
   function route(a,b){
     if(!b)return [];
     const begin=node(a.x,a.z),end=node(b.x,b.z);
     if(!mask[begin]||!mask[end])return [];
     if(clear(a,b))return [b];
     prev.fill(-1);prev[begin]=begin;queue[0]=begin;
     let tail=1;
     for(let k=0;k<tail&&prev[end]===-1;k++){
       const i=queue[k];
       for(const dir of dirs){
         const v=i+dir;
         if(!mask[v]||prev[v]!==-1)continue;
         prev[v]=i;queue[tail++]=v;
       }
     }
     if(prev[end]===-1)return [];
     const chain=[b];
     for(let i=prev[end];i!==begin;i=prev[i])chain.push(point(i));
     chain.push(point(begin));chain.reverse();
     const path=[];let cursor=a;
     for(let i=0;i<chain.length;i++){
       let j=i;
       while(j+1<chain.length&&clear(cursor,chain[j+1]))j++;
       cursor=chain[j];path.push(cursor);i=j;
     }
     return path;
   }
   const fringe=[];
   if(!furniture)for(const i of best){
     const x=X(i),z=Z(i);
     if(id){
       if(hypot(x-cx,z-cz)>r-.63)fringe.push(point(i));
     }else if(z<=.81&&z>=-4.39&&docks.some(d=>abs(d-x)<.45)){
       if(abs(x-11)<1&&z>-.3)continue;
       fringe.push(point(i));
     }else if(z>=1.25&&z<1.94&&!deck(x,z)&&height(x,z)<.405&&
       (abs(x-3)<2.94||x< -10.65||x>14.66))fringe.push(point(i));
   }
   return {id,label,valid,nearest,route,clear,fringe,count:best.length,center:{x:cx,z:cz},radius:r};
 }
 const names=['一本松の島','西の小島','白砂の小島','北東の島','北西の島'];
 const regions=[region(0,-17.5,17.5,-5,11.8,3,4,20,'湖岸')];
 world.islands.forEach(([x,z,r],i)=>regions.push(region(i+1,x-r-.4,x+r+.4,z-r-.4,z+r+.4,x,z,r,names[i])));
 function find(boat){
   const fx=sin(boat.heading),fz=-cos(boat.heading);
   let score=Infinity,best=null;
   for(const area of regions){
     if(area.id&&hypot(boat.x-area.center.x,boat.z-area.center.z)>area.radius+3.2)continue;
     for(const p of area.fringe){
       const dx=p.x-boat.x,dz=p.z-boat.z,d=hypot(dx,dz);
       const pier=!area.id&&p.z<1;
       if(d>(pier?3.73:3.12)||d<.86)continue;
       const side=(dx*fz-dz*fx)/d,axial=(dx*fx+dz*fz)/d;
       const edge=1/Math.sqrt((side/.56)**2+(axial/1.31)**2);
       if(d-edge>(pier?2.91:2.06))continue;
       // A gangway cannot pass through the other moored boat or a pier.
       let cut=false;
       for(let s=.16;s<d-.48;s+=.24){
         const x=boat.x+dx*s/d,z=boat.z+dz*s/d;
         if(inside(x,z,world.solids[2])||(!pier&&world.solids.slice(0,2).some(rect=>inside(x,z,rect)))){cut=true;break;}
       }
       if(cut)continue;
       let penalty=0;
       if(pier){
         const center=p.x<0?-4:11;
         // Penalise approaches over a bollard or the lantern. The middle
         // gap on the roped side is open to boats approaching broadside.
         for(const side of [-1,1])for(const z of [side>0?-4.02:-4.85,-2.96,-1.06,.84]){
           const ox=center+side*.91-boat.x,oz=z-boat.z;
           const u=max(0,min(1,(dx*ox+dz*oz)/(d*d)));
           const gap=hypot(ox-dx*u,oz-dz*u);
           if(z===-4.85&&gap<.32){cut=true;break;}
           penalty+=max(0,.47-gap)*5;
         }
         if(cut)continue;
         if(boat.x<center-.9){
           const z=boat.z+dz*(center-.91-boat.x)/dx;
           if(z>=-4.85&&z<.84&&(z< -2.96||z> -1.06))penalty+=.75;
         }
       }
       const rank=d+penalty+(pier?-.24:0)+.14*max(0,-axial);
       if(rank>=score)continue;
       const heading=pier?PI:area.id?Math.atan2(area.center.x-p.x,p.z-area.center.z):PI;
       const n=area.nearest(p.x+sin(heading)*.76,p.z-cos(heading)*.76,.7);
       const end=n&&area.clear(p,n)&&hypot(n.x-p.x,n.z-p.z)>.42?n:p;
       const label=pier?(p.x<0?'小屋の桟橋':'店の桟橋'):area.label;
       best={p,end,heading,area,label,pier,edge,d,dx:dx/d,dz:dz/d};
       score=rank;
     }
   }
   return best;
 }
 const room=boxes=>region(-1,-4,4,-3,3,0,0,4,'釣り小屋',boxes);
 const gallery=()=>region(-2,-7.5,7.5,-5,5,0,0,8,'地下水族館',
   [[-8,-6.32,-5.5,-3.55],[6.32,8,-5.5,-3.55],[-8,-6.32,3.19,5.5],[6.32,8,3.19,5.5]]);
 return {regions,find,height,deck,houses,room,gallery};
};
