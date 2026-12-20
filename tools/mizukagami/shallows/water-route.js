'use strict';
// A journey follows the same hull and waterline as manual steering. Only the
// wide-water grid is shared between trips. Departures, approaches and final
// headings are checked at the saved, unrounded mooring coordinates.
window.createWaterRoute=function(world,pilot){
 const {sin,cos,min,max,abs,round,ceil,hypot,atan2,sqrt,PI}=Math;
 const {boat,obstructed}=pilot;
 const distance=(a,b)=>hypot(b.x-a.x,b.z-a.z);
 const angle=h=>atan2(sin(h),cos(h));
 const bearing=(a,b)=>atan2(b.x-a.x,a.z-b.z);
 const mix=(a,b,k)=>({x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k});
 const pose=p=>({x:p.x,z:p.z,heading:p.heading});
 const valid=p=>p&&[p.x,p.z,p.heading].every(Number.isFinite)&&!obstructed(p.x,p.z,p.heading);
 let legs=[],left=0,destination;
 // Reserve space for a full pivot and the shoulder of a rounded turn.
 function wide(x,z){
   if(!world.limits(x,z,1.311)||world.blocked(x,z,1.65))return false;
   // The deep basin has a steep shelf. Near it, sample the entire turn
   // even when the depth under the centre of the boat looks sufficient.
   if(world.ground(x,z)<(world.inDragon(x,z)?-2:-.722)&&!world.islands.some(([u,v,r])=>(x-u)**2+(z-v)**2<(r+1.94)**2))return true;
   for(let i=0;i<16;i++)if(world.ground(x+1.311*cos(i*PI/8),z+1.311*sin(i*PI/8))>-.234)return false;
   return true;
 }
 function clear(a,b){
   const n=ceil(distance(a,b)/.29);
   for(let i=1;i<n;i++)if(!wide(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n))return false;
   return true;
 }
 // A* over one-metre cells. Endpoints in shallow water join the grid
 // through short, separately verified hull manoeuvres.
 const cells=new Map();
 function cell(x,z){
   const key=x+z*256;
   if(!cells.has(key))cells.set(key,wide(x,z)?{x,z}:null);
   return cells.get(key);
 }
 function anchor(p){
   let pick=null,score=Infinity;
   for(let k=1;k<=3&&!pick;k++)for(let x=round(p.x)-k;x<=round(p.x)+k;x++)
    for(let z=round(p.z)-k;z<=round(p.z)+k;z++){
      const q=cell(x,z);
      if(q&&distance(p,q)<score&&clear(p,q)){pick=q;score=distance(p,q);}
    }
   return pick;
 }
 function passage(a,b){
   if(clear(a,b))return [a,b];
   const first=anchor(a),last=anchor(b);
   if(!first||!last)return null;
   const open=[first],seen=new Map([[first,{cost:0,f:distance(first,last)}]]);
   while(open.length){
     let k=0;
     for(let i=1;i<open.length;i++)if(seen.get(open[i]).f<seen.get(open[k]).f)k=i;
     const p=open.splice(k,1)[0],cur=seen.get(p);
     if(p===last){
       const path=[last,b];
       for(let n=cur.prev;n;n=seen.get(n).prev)path.unshift(n);
       path.unshift(a);
       const result=[a];let i=0;
       while(i<path.length-1){
         let j=path.length-1;
         while(j>i+1&&!clear(path[i],path[j]))j--;
         if(distance(result.at(-1),path[j])>1e-6)result.push(path[j]);
         i=j;
       }
       return result;
     }
     cur.closed=true;
     for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){
       if(!x&&!z)continue;
       const q=cell(p.x+x,p.z+z);if(!q)continue;
       const next=seen.get(q),cost=cur.cost+hypot(x,z);
       if(next&&(next.closed||next.cost<=cost))continue;
       if(x&&z&&!cell(p.x+x,p.z)&&!cell(p.x,p.z+z)||!clear(p,q))continue;
       if(!next)open.push(q);
       seen.set(q,{cost,f:cost+distance(q,last),prev:p});
     }
   }
   return null;
 }
 // Check both rotation and translation, including the bow and stern. The
 // same segment is safe in reverse when played as a docking manoeuvre.
 function safe(a,b){
   const h=angle(b.heading-a.heading),n=max(1,ceil((distance(a,b)+1.27*abs(h))/.035));
   for(let i=1;i<=n;i++){
     const k=i/n;
     if(obstructed(a.x+(b.x-a.x)*k,a.z+(b.z-a.z)*k,a.heading+h*k))return false;
   }
   return true;
 }
 function channel(a,b){
   if(wide(a.x,a.z))return a;
   // Prefer rowing out along the keel, backing out of a tight berth if
   // necessary. Only use a lateral push if the bow cannot pivot here.
   const toward=bearing(a,b),rays=[toward];
   for(let i=0;i<16;i++)rays.push(a.heading+i*PI/8);
   const options=[];
   for(const h of rays){
     const reverse=cos(h-a.heading)<0,heading=reverse?h+PI:h;
     for(let d=.17;d<8.5;d+=.17){
       const x=a.x+sin(h)*d,z=a.z-cos(h)*d;
       if(!wide(x,z))continue;
       const cost=d+distance({x,z},b)+abs(angle(heading-a.heading))*1.8+
         .58*abs(angle(h-toward))+(reverse?.26*d:0);
       options.push({x,z,heading,cost});break;
     }
   }
   options.sort((l,r)=>l.cost-r.cost);
   for(const q of options){
     const start={...a,heading:q.heading};
     if(safe(a,start)&&safe(start,q))return q;
   }
   for(const q of options){
     if(safe(a,q))return {...q,push:true};
     const flat={...q,heading:a.heading,push:true};
     if(safe(a,flat))return flat;
   }
   return null;
 }
 function stop(){
   legs=[];left=0;destination=null;pilot.stop();
 }
 function plan(goal,stops=[],cruise=3.7){
   stop();
   if(!valid(boat)||!valid(goal))return false;
   const a=pose(boat),b=pose(goal),queue=[];
   let cursor=a;
   function spin(h){
     const turn=angle(h-cursor.heading),q={...cursor,heading:h};
     if(abs(turn)>1e-6){
       if(!safe(cursor,q))return false;
       queue.push({turn,from:cursor,to:q});
     }
     cursor=q;return true;
   }
   function run(knots,reverse){
     const first=knots[0];
     if(!spin(first.heading))return false;
     let length=0;
     const points=[{...first,d:0}];
     for(const next of knots.slice(1)){
       const prev=points.at(-1),d=distance(prev,next);
       if(d<1e-7)continue;
       if(!safe(prev,next))return false;
       length+=d;
       points.push({...next,d:length});
     }
     if(length>0)queue.push({points,length,reverse,index:1});
     cursor=points.at(-1);return true;
   }
   function straight(from,to,h){
     return run([{...from,heading:h},{...to,heading:h}],cos(h-bearing(from,to))<0);
   }
   function direct(){
     if(distance(a,b)<1e-7)return spin(b.heading);
     let h=bearing(a,b);
     const cost=q=>abs(angle(q-a.heading))+abs(angle(b.heading-q));
     if(cost(h+PI)+distance(a,b)*.69<cost(h))h+=PI;
     return straight(a,b,h)&&spin(b.heading);
   }
   function detour(){
     const u=channel(a,stops[0]||b),v=channel(b,stops.at(-1)||a);
     if(!u||!v)return false;
     // Scenic waypoints are joined by the same checked water corridors.
     // Feed them into one speed profile so the boat glides through each bend.
     const route=[u];
     for(const p of [...stops,v]){
       if(distance(route.at(-1),p)<1e-6)continue;
       if(p!==v&&!wide(p.x,p.z))return false;
       const via=passage(route.at(-1),p);
       if(!via)return false;
       route.push(...via.slice(1));
     }
     if(u!==a&&!run([{...a,heading:u.push?a.heading:u.heading},u],cos(u.heading-bearing(a,u))<0))return false;
     if(route.length>1){
       // Round wide-water corners with tangent-matched quadratic arcs.
       const knots=[{...u,heading:bearing(u,route[1])}];
       for(let i=1;i<route.length-1;i++){
         const p=route[i],prev=route[i-1],next=route[i+1];
         const d=distance(prev,p),e=distance(p,next),r=min(1.88,d*.45,e*.45);
         const start=mix(p,prev,r/d),end=mix(p,next,r/e);
         const count=ceil(2*r/.15);
         for(let j=0;j<=count;j++){
           const k=j/count,x=mix(start,p,k),y=mix(p,end,k);
           knots.push({...mix(x,y,k),heading:bearing(x,y)});
         }
       }
       knots.push({...v,heading:bearing(route.at(-2),v)});
       if(!run(knots,false)){
         // A sharp bend close to an outcrop may need a stationary pivot.
         while(queue.length&&queue.at(-1).turn)queue.pop();
         cursor=u;
         for(let i=1;i<route.length;i++)if(!straight(route[i-1],route[i],bearing(route[i-1],route[i])))return false;
       }
     }
     if(v!==b&&!run([v,{...b,heading:v.push?b.heading:v.heading}],cos(v.heading-bearing(v,b))<0))return false;
     return spin(b.heading);
   }
   if(stops.length||!direct()){
     queue.length=0;cursor=a;
     if(!detour())return false;
   }
   // Limit yaw rate as well as speed. Look ahead and brake before a sharp
   // bend, keeping row speed continuous through successive arc samples.
   destination=b;
   for(const leg of queue){
     if(leg.turn){
       legs.push({...leg,span:abs(leg.turn),v0:0,v1:0,limit:1.58});continue;
     }
     const start=legs.length,limit=min(cruise,leg.reverse?2.15:3.7);
     let speed=0;
     for(let i=1;i<leg.points.length;i++){
       const from=leg.points[i-1],to=leg.points[i],span=to.d-from.d;
       const yaw=angle(to.heading-from.heading),cap=min(limit,1.58*span/max(abs(yaw),1e-9));
       speed=min(cap,sqrt(speed*speed+2*3.55*span));
       legs.push({from,to,span,limit:cap,yaw,reverse:leg.reverse,v1:speed});
     }
     speed=0;
     for(let i=legs.length-1;i>=start;i--){
       const move=legs[i];
       move.v1=min(speed,move.v1);
       const cap=i>start?min(move.limit,legs[i-1].v1):0;
       speed=move.v0=min(cap,sqrt(move.v1**2+2*3.55*move.span));
     }
     left+=leg.length;
   }
   for(const leg of legs){
     const {span,v0,v1,limit}=leg,accel=leg.turn?5.4:3.55;
     const peak=min(limit,sqrt(span*accel+(v0*v0+v1*v1)*.5));
     const rise=(peak-v0)/accel,fall=(peak-v1)/accel;
     const duration=(span+.5*accel*(rise*rise+fall*fall))/peak;
     Object.assign(leg,{accel,peak,rise,fall,duration,time:0,last:0});
   }
   return true;
 }
 function update(dt){
   if(!destination)return false;
   while(legs.length&&dt>0){
     const leg=legs[0],{duration,rise,fall,peak,accel,span,v0,v1,from,to}=leg;
     const step=min(dt,duration-leg.time);
     dt-=step;leg.time+=step;
     const t=leg.time,tail=duration-t;
     const d=t<rise?t*(v0+.5*accel*t):tail<fall?span-tail*(v1+.5*accel*tail):peak*t-.5*accel*rise*rise;
     const rate=min(peak,v0+accel*t,v1+accel*tail),k=d/span;
     if(leg.turn){
       boat.speed=0;boat.turn=rate*Math.sign(leg.turn);
       boat.heading+=angle(from.heading+leg.turn*k-boat.heading);
     }else{
       boat.x=from.x+(to.x-from.x)*k;boat.z=from.z+(to.z-from.z)*k;
       boat.heading+=angle(from.heading+leg.yaw*k-boat.heading);
       boat.speed=leg.reverse?-rate:rate;
       boat.turn=leg.yaw*rate/span;
       left=max(0,left-(d-leg.last));leg.last=d;
     }
     if(tail<1e-8)legs.shift();
   }
   if(legs.length)return false;
   Object.assign(boat,destination);
   stop();return true;
 }
 function points(){
   if(!destination)return [];
   const out=[{x:boat.x,z:boat.z}];
   for(const {turn,to} of legs)if(!turn)out.push({x:to.x,z:to.z});
   return out;
 }
 return {plan,update,stop,get points(){return points();},get remaining(){return left;},
   get seconds(){return legs.reduce((sum,leg)=>sum+leg.duration-leg.time,0);}};
};
