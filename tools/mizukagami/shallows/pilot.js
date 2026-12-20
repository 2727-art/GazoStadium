'use strict';
// All positions are in metres. A heading of zero points up the lake (-Z).
window.createPilot = function(world,notify){
 const {sin,cos,hypot,min,max,abs,atan2,exp}=Math;
 const boat={x:0,z:0,heading:0,speed:0,turn:0,target:null};
 const hull=[[-1.27,.32],[-.83,.56],[0,.685],[.83,.56],[1.27,.32]];
 function obstructed(x,z,h){
   const dx=sin(h),dz=-cos(h);
   for(const [offset,r] of hull)if(world.blocked(x+dx*offset,z+dz*offset,r))return true;
   return false;
 }
 function stop(){boat.speed=boat.turn=0;boat.target=null;blocked=false;}
 function place(x,z,h){stop();Object.assign(boat,{x,z,heading:h});}
 function go(x,z){
   if(world.blocked(x,z,.42)){notify(world.eddyRadius(x,z)<8.85?'渦の外側の水面を選んでください':'水面を選んでください');return;}
   boat.target={x,z};
 }
 function rotate(angle,blockedAt){
   if(abs(angle)<1e-6)return;
   const h=boat.heading+angle;
   if(!blockedAt(boat.x,boat.z,h)){boat.heading=h;return;}
   // Pivot against the bank, allowing only the tiny displacement of the bow.
   const radius=1.41*abs(angle);
   for(let i=0;i<12;i++){
     const a=h+i*Math.PI/6;
     const x=boat.x+sin(a)*radius,z=boat.z-cos(a)*radius;
     if(!blockedAt(x,z,h)){Object.assign(boat,{x,z,heading:h});return;}
   }
   boat.turn=0;
   if(boat.target){stop();notify('旋回できません。少し後退してください');}
 }
 let blocked=false;
 function advance(dt,throttle,steer,blockedAt){
   if(steer||throttle)boat.target=null;
   let desired=throttle*(throttle>0?3.7:2.15),turn=steer*1.68;
   if(boat.target){
     const dx=boat.target.x-boat.x,dz=boat.target.z-boat.z;
     const r=hypot(dx,dz),delta=atan2(dx,-dz)-boat.heading;
     if(r<.17){stop();return;}
     const angle=atan2(sin(delta),cos(delta));
     turn=max(-1.76,min(1.76,angle*3.4));
     desired=min(3.7,r*2.1)*max(0,1-abs(angle)*1.27);
   }
   boat.turn+=(turn-boat.turn)*(1-exp(-dt*10));
   if(abs(boat.turn)<.002)boat.turn=0;
   rotate(boat.turn*dt,blockedAt);
   boat.speed+=(desired-boat.speed)*(1-exp(-dt*(desired===0?2.9:3.6)));
   if(abs(boat.speed)<.012)boat.speed=0;
   const x=boat.x+sin(boat.heading)*boat.speed*dt,z=boat.z-cos(boat.heading)*boat.speed*dt;
   if(boat.speed&&blockedAt(x,z,boat.heading)){
     if(!blocked)notify(world.eddyRadius(x,z)<10.1?'急流の手前で停船しました　·　少し下がると向きを変えられます':'岸や障害物に近づいたため停船しました');
     if(!blocked)blocked={x:boat.x,z:boat.z};
     boat.speed=0;boat.target=null;
   }else{
     if(blocked&&(!desired||hypot(x-blocked.x,z-blocked.z)>.16))blocked=false;
     boat.x=x;boat.z=z;
   }
 }
 function update(dt,throttle,steer,blockedAt=obstructed){
   const n=Math.ceil(dt*75);
   for(let i=0;i<n;i++)advance(dt/n,throttle,steer,blockedAt);
 }
 function tuck(){
   let d=3;
   for(const [a,b,c,f] of world.solids)d=min(d,hypot(max(a-boat.x,0,boat.x-b),max(c-boat.z,0,boat.z-f)));
   return max(0,min(1,(2.42-d)*1.2),min(1,(world.ground(boat.x,boat.z)+.68)*3.2));
 }
 return {boat,place,stop,go,update,tuck,obstructed};
};
