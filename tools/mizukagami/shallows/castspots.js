'use strict';
// All cast positions are in lake metres. A heading of zero looks north.
window.createCastSpots=function(world){
 const {PI,abs,max,min,hypot,sin,cos,atan2}=Math;
 const angle=a=>atan2(sin(a),cos(a));
 const inDock=(x,z,[l,r,n,s],pad)=>x>=l-pad&&x<=r+pad&&z>=n-pad&&z<=s+pad;
 // Keep the eye clear of the leaning trunks and the lamp hooks above each pier.
 const obstacles=[[5,-24,.46],[-13.8,-18.4,.32],[12,-31,.46],[-10,-35,.46]];
 for(const x of [-4,11]){
   obstacles.push([x-.96,-4.85,.22],[x-.77,-5.30,.28]);
   for(const side of [-1,1])for(const z of [side>0?-4.02:-4.85,-2.96,-1.06,.84]){
     obstacles.push([x+.91*side,z,.18]);
   }
 }
 const pads=[[-12.5,-1.8,2.24],[-16,-4.6,3],[-18.6,-.25,1.8],[-10.4,-6.2,1.4]];
 function eligible(s){
   if(s.mode==='boat')return true;
   if(s.mode!=='walk'||s.room||s.returning||!s.spot||s.spot.camp)return false;
   if(s.spot.area.id)return true;
   const {x,z}=s.hero;
   return z<1.19||(z<=2.95&&!s.paths.deck(x,z));
 }
 function find(boat,s,preferredYaw){
   if(!eligible(s))return null;
   const afloat=s.mode==='boat',h=afloat?boat:s.hero;
   const island=!afloat&&s.spot.area.id>0,pier=!afloat&&!island&&h.z<1.19;
   const kind=afloat?'boat':island?'island':pier?'pier':'shore';
   const eddy=afloat&&world.inEddy(h.x,h.z);
   const blue=afloat&&world.inBlue(h.x,h.z);
   const beach=afloat&&world.inBeach(h.x,h.z);
   const strait=afloat&&world.inStrait(h.x,h.z);
   const hollow=afloat&&world.inHollow(h.x,h.z);
   const cove=afloat&&world.inCove(h.x,h.z);
   const rapids=afloat&&world.inFalls(h.x,h.z);
   const dragon=afloat&&world.inDragon(h.x,h.z);
   const label=afloat?world.boatLabel(h.x,h.z):island?s.spot.area.label:pier?(h.x<0?'小屋の桟橋':'店の桟橋'):'湖岸';
   const x=h.x-(afloat?.46*sin(boat.heading):0),z=h.z+(afloat?.46*cos(boat.heading):0);
   const y=afloat?1.18:pier?1.88:s.paths.height(x,z)+1.26;
   const center=island?s.spot.area.center:null;
   const outward=afloat?boat.heading:island?atan2(x-center.x,center.z-z):0;
   const hint=Number.isFinite(preferredYaw)?angle(preferredYaw-outward):0;
   const aim=outward+(afloat||abs(hint)<1.32?hint:0);
   const blockers=[...obstacles,...world.straitRocks];
   if(eddy)blockers.push(...world.eddyRocks);
   if(h.x>35)blockers.push(...world.blueObstacles);
   if(hollow)blockers.push(...world.hollowObstacles);
   // The player's moored boat and the deployed plank remain in the scene.
   if(!afloat){
     for(const d of [-1,0,1])blockers.push([boat.x+d*sin(boat.heading),boat.z-d*cos(boat.heading),.74]);
     const p=s.spot.p;
     for(let i=.26;i<.94;i+=.14)blockers.push([p.x+(boat.x-p.x)*i,p.z+(boat.z-p.z)*i,.4]);
   }
   const nearby=blockers.filter(([a,b])=>hypot(a-x,b-z)<10);
   const own=pier?(x<0?0:1):-1;
   function clear(yaw,distance){
     const dx=sin(yaw),dz=-cos(yaw);
     const u=x+dx*distance,v=z+dz*distance;
     if(world.blocked(u,v,.78,eddy)||world.ground(u,v)>-.285)return false;
     for(const [a,b,r] of nearby){
       const t=(a-x)*dx+(b-z)*dz;
       if(t>0&&t<distance+1&&abs((a-x)*dz-(b-z)*dx)<r)return false;
     }
     // An elevated cast can pass over the angler's own footing but never
     // over a second section of land, a neighbouring pier or the tender.
     let overWater=afloat;
     for(let t=.12;t<distance;t+=.19){
       const px=x+dx*t,pz=z+dz*t;
       if(pz>-.1&&pz>z+.02&&!island)return false;
       if(pz> -5.35){
         for(let i=0;i<world.solids.length;i++){
           if(inDock(px,pz,world.solids[i],.18)&&(i!==own||t>distance-2.35))return false;
         }
       }
       if(dragon&&world.blocked(px,pz,.12))return false;
       const level=world.ground(px,pz);
       if(level<-.07)overWater=true;
       if(level>-.035&&(overWater||t>min(distance-2,4.3)||level>y-.74))return false;
     }
     return true;
   }
   // Search contiguous sectors, favouring the current look direction but
   // leaving room to adjust the cast. Do not interpolate over a blocked ray.
   const step=PI/90;
   let best=null,cost=Infinity;
   for(const distance of eddy?[6.8,5.75,4.65,3.85,3.25]:strait?[6.8,7.9,5.75,4.65,3.85]:[6.8,7.9,5.75,4.65]){
     let start=null;
     for(let i=-126;i<=127;i++){
       if(i<127&&clear(aim+i*step,distance)){
         if(start===null)start=i;
         continue;
       }
       if(start===null)continue;
       const end=i-1,pad=min(5,(end-start)/2);
       const n=max(start+pad,min(end-pad,0));
       const yaw=aim+n*step;
       const a=x+distance*sin(yaw),b=z-distance*cos(yaw);
       const lilies=(cove&&world.covePlants?.isPad(a,b,.33))||pads.some(([u,v,r])=>hypot(u-a,v-b)<r+.28);
       const score=abs(n*step)+.09*abs(distance-6.8)+.32*abs(angle(yaw-outward))+
         .018*max(0,24-(end-start))+(lilies?1.85:0);
       if(score<cost){
         cost=score;
         best={x,y,z,yaw,distance,kind,label,rapids,dragon,cove,beach,hollow,strait,blue,eddy,
           minYaw:max(yaw-1.24,aim+start*step),maxYaw:min(yaw+1.24,aim+end*step)};
       }
       start=null;
     }
     if(cost<.005)break;
   }
   if(!best)return null;
   best.habitat=world.area(h.x,h.z);
   // Probe two nearby runs using the very same bank, pier and rock tests
   // as a free cast. These are fixed lake coordinates, not screen offsets.
   const spread=innerWidth/innerHeight<.74?.218:.308;
   const rays=[];
   for(const d of [4.15,4.86,3.59,5.6,6.8,best.distance]){
     for(const side of [-1,1,0,-.72,.72,-1.23,1.23,-.39,.39]){
       const a=best.yaw+spread*side;
       if(!clear(a,d))continue;
       const u=x+d*sin(a),v=z-d*cos(a);
       const weed=world.covePlants?.isPad(u,v,.34)||pads.some(([l,r,w])=>hypot(l-u,r-v)<w+.16);
       rays.push({x:u,z:v,yaw:a,distance:d,side,weed});
     }
   }
   function choose(side,other){
     let ray=null,cost=Infinity;
     for(const r of rays){
       const gap=other?hypot(r.x-other.x,r.z-other.z):5;
       const score=abs(side-r.side)+.23*abs(r.distance-(side<0?4.15:4.86))+
         (r.weed?1.3:0)+max(0,1.32-gap)*5;
       if(score<cost){cost=score;ray=r;}
     }
     return ray;
   }
   const left=choose(-1);
   const right=choose(1,left);
   best.rays=[left,right];
   return best;
 }
 return {eligible,find};
};
