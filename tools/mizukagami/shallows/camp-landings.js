'use strict';
// The guided pier is local to one journey. Bearings point along the
// gangway towards the view; coordinates are boat centres, in lake metres.
window.createCampLandings=function(){
 const {sin,cos,min,max,hypot}=Math;
 const berths=[
   ['葦の入江',-36,-12,-1.25],['灯りの浅瀬',8,-20,-2.67],['白砂の浜',38,-8,.66],
   ['沈み木の淵',-47.5,-33.5,-.68],['島間の瀬',-6,-23.2,.90],['青の深み',68.5,-32,.72],
   ['滝下の瀬',-14.5,-47,-.30],['大渦',-9,-92,-.80],['竜の淵',19,-54.5,.22]
 ];
 const height=()=>.53;
 const gap=2.1;
 // u is right of the centreline, v runs from the gate to the outer rail.
 function frame(origin){
   const {x,z,heading}=origin,a=sin(heading),b=cos(heading);
   return {
     point:(u,v)=>({x:x+u*b+v*a,z:z+u*a-v*b,y:height()}),
     local:(px,pz)=>[(px-x)*b+(pz-z)*a,(px-x)*a-(pz-z)*b]
   };
 }
 function destination(record){
   const index=berths.findIndex(([name])=>name===record?.habitat);
   if(index<0)return null;
   const [,x,z,heading]=berths[index],mooring={x,z,heading};
   const dock={x:x+sin(heading)*gap,z:z-cos(heading)*gap,heading};
   const {point}=frame(dock);
   return {...record,kind:'camp',region:100+index,mooring,dock,
     target:point(0,5.84),seat:point(-.66,6.86)};
 }
 function landing(site){
   const {point,local}=frame(site.dock),heading=site.dock.heading;
   // Shoulders narrow around the flower boxes, fire bowl and ornaments.
   // All five bands can see the same waypoint if a corner blocks the path.
   const bands=[
     [-.72,.72,.25,4.72],[-1.05,1.05,4.72,5.09],[-1.86,1.86,5.09,5.6],
     [-1.05,1.05,5.6,5.93],[-1.04,-.25,5.93,7.01]
   ];
   const eps=1e-7,hub=point(-.65,5.34);
   function valid(x,z){
     const [u,v]=local(x,z);
     return bands.some(([l,r,a,b])=>u>=l-eps&&u<=r+eps&&v>=a-eps&&v<=b+eps);
   }
   function nearest(x,z,radius=Infinity){
     const [u,v]=local(x,z);
     let best=null,d=radius+eps;
     for(const [l,r,a,b] of bands){
       const i=max(l,min(r,u)),j=max(a,min(b,v)),distance=hypot(u-i,v-j);
       if(distance<d){best=point(i,j);d=distance;}
     }
     return best;
   }
   function clear(from,to){
     if(!to||!valid(from.x,from.z)||!valid(to.x,to.z))return false;
     const [x,v]=local(from.x,from.z),[y,w]=local(to.x,to.z);
     if(Math.abs(w-v)<eps)return true;
     // Inside each band a straight segment is bounded by its two ends.
     for(const [l,r,a,b] of bands){
       const p=max(min(v,w),a),q=min(max(v,w),b);
       if(q-p<=eps)continue;
       const left=x+(y-x)*(p-v)/(w-v),right=x+(y-x)*(q-v)/(w-v);
       if(min(left,right)<l-eps||max(left,right)>r+eps)return false;
     }
     return true;
   }
   function route(a,b){
     if(!b||!valid(a.x,a.z)||!valid(b.x,b.z))return [];
     return clear(a,b)?[b]:[hub,b];
   }
   const label=site.habitat+'・焚き火の桟橋';
   const area={id:site.region,label,valid,nearest,clear,route,height,center:point(0,4.1),radius:4.8};
   return {area,label,pier:true,p:point(0,.25),end:point(0,1.13),heading,
     dx:sin(heading),dz:-cos(heading),edge:1.31,d:gap+.25};
 }
 function pierWorld(site){
   const {local}=frame(site.dock);
   function meetsPier(x,z,r){
     const [u,v]=local(x,z),w=Math.abs(u);
     return (max(0,w-1.03)**2+max(0,-v,v-4.6)**2<r*r||
       max(0,w-2.4)**2+max(0,4.35-v,v-8.26)**2<r*r);
   }
   // A local copy keeps the fixed lake and other routes' navigation grids
   // intact. The checked hull uses the same bow and stern as free sailing.
   return {...lakeWorld,meetsPier,blocked:(x,z,r)=>meetsPier(x,z,r)||lakeWorld.blocked(x,z,r)};
 }
 function water(site,pilot){
   const world=pierWorld(site),{local}=frame(site.dock),{obstructed}=createPilot(world);
   let route=createWaterRoute(world,{...pilot,obstructed}),visible=true;
   function plan(goal){
     if(route.plan(goal))return true;
     // A new floating berth may overlap the departure point. Give the boat
     // time to leave the future footprint before bringing the pier into view.
     visible=false;route=createWaterRoute(lakeWorld,pilot);
     const {point}=frame(goal);
     return route.plan(goal,[point(0,-3.6)])||route.plan(goal,[point(0,-2)])||route.plan(goal);
   }
   return {plan,stop:()=>route.stop(),update(dt){
     const done=route.update(dt);
     // All remaining segments must lie on the boat side of the gate.
     if(!visible)visible=done||route.points.every(p=>local(p.x,p.z)[1]<-1.79);
     return done;
   },get visible(){return visible;},get points(){return route.points;},
   get remaining(){return route.remaining;},get seconds(){return route.seconds;}};
 }
 return {destination,landing,water,pierWorld,guard:site=>createPilot(pierWorld(site)).obstructed};
};
