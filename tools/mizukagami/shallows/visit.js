'use strict';
window.createCabinVisit=function(outside,kit,post,s,boat,goal,notify,release,onChange){
 const T=THREE,{PI,sin,cos,abs,max,min,hypot,atan2,exp}=Math;
 const clamp=(n,a=0,b=1)=>min(b,max(a,n)),blend=(a,b,u)=>a+(b-a)*u,ease=t=>t*t*(3-2*t);
 const delta=n=>atan2(sin(n),cos(n));
 const {hero,cat,actors}=s;
 const fade=document.getElementById('doorFade');
 const v={inside:false,watching:false,closeup:false,open:0,amount:0,pending:'',transition:'',auto:false,pan:0,tilt:0,zoom:1};
 let form=0,room,area,clock=0,progress=0,perch=0,close=0,doorYaw=0;
 const cushion={x:.75,z:.375,y:0};
 function clear(){
   v.pending='';v.auto=false;s.catTarget=null;
 }
 function reset(){
   endWelcome();
   clear();s.stop();
   if(v.inside){s.relocate(outside,null,[-4,2],[-3.5,2],0);outside.add(goal);}
   v.inside=v.watching=v.closeup=false;v.transition='';
   v.amount=progress=close=perch=v.open=0;fade.style.opacity=0;
 }
 function prepare(){
   if(room)return;
   room=buildRetreat(kit,post,s);room.setForm(form);
   area=s.paths.room(room.boxes);
   v.room=room;
 }
 function approach(what){
   if(v.welcoming||v.transition||s.mode!=='walk'||v.watching||v.amount>0)return;
   if(!v.inside&&s.spot.area.id!==0)return;
   release();clear();
   if(what==='exit')s.walkTo(2,-2.375);
   else if(what==='tank')s.walkTo(-.375,-.125);
   else s.walkTo(-4,2.125);
   if(s.goal)v.pending=what;
 }
 function interact(){
   if(v.watching)return leaveView();
   if(v.pending){clear();s.stop();return;}
   approach(v.inside?'tank':'enter');
 }
 function leaveView(){
   if(!v.watching)return;
   release();v.watching=false;v.closeup=false;onChange();
 }
 function details(enabled){
   v.closeup=enabled;v.zoom=1;v.pan=v.tilt=0;
 }
 function orbit(dx,dy){
   v.pan=clamp(v.pan+dx*.006/v.zoom,-1.52,1.52);
   v.tilt=clamp(v.tilt+dy*.003/v.zoom,-.77,.77);
 }
 function swap(inward){
   v.inside=inward;clear();
   if(inward){
     prepare();
     s.relocate(room.scene,area,[2,-2.42],[1.5,-2.51],PI+.33);
     room.scene.add(goal);s.walkTo(1,-1.25);
   }else{
     s.relocate(outside,null,[-4,2.25],[-3.5,2.125],0);
     outside.add(goal);s.walkTo(-4,1.25);
   }
   onChange();
 }
 function door(dt,calm){
   const inward=v.transition==='enter',duration=calm?.69:1.83;
   const old=clock;
   clock=clamp(clock+dt/duration);
   v.open=ease(clamp(clock/.31))*(1-ease(clamp((clock-.62)/.38)));
   fade.style.opacity=ease(clamp((.22-abs(clock-.5))/.15));
   if(clock<.5){
     const f=ease(clamp((clock-.11)/.38));
     const target=inward?PI:0;
     s.yaw=doorYaw+delta(target-doorYaw)*ease(clamp(clock/.4));
     hero.heading=target;
     actors.h.rotation.y=-target;
     actors.h.position.z=hero.z+(inward?1:-1)*f*.76;
     actors.humanShadow.position.z=actors.h.position.z;
   }else if(old<.5)swap(inward);
   if(clock===1){
     v.transition='';v.open=0;fade.style.opacity=0;
     release();onChange();
   }
 }
 // On the way home, let the cat run to the daybed at the west wall.
 // The seated cat belongs to the aquarium and its poses are restored
 // before the player can stop to look at the glass or a photograph.
 const duration=7.8,landing={x:-2.375,z:-.625};
 const daybed={x:-3.111,z:-.608,y:.575};
 const corner=new T.Vector3(),glance=new T.Vector3();
 let sitter,shade,home=null;
 v.welcoming=false;v.welcomeProgress=0;
 // The sitting pose is shared with bedtime. Hold here while the player
 // decides, then let the angler stand without making the cat jump twice.
 function settledTogether(){
   return !!home&&home.time>=5.65&&home.time<6.16&&home.settled&&!s.goal;
 }
 function stayOnBed(){
   if(!settledTogether())return false;
   home.sleeping=true;return true;
 }
 const ramp=(t,x,y)=>ease(clamp((t-x)/(y-x)));
 function welcome(){
   if(!v.inside||v.watching||v.transition||v.pending||v.welcoming||v.amount>0||s.mode!=='walk')return false;
   if(!sitter){
     sitter=createWalker(kit);sitter.root.visible=false;
     shade=new T.Mesh(new T.PlaneGeometry(.71,.54),new T.MeshBasicMaterial({
       map:kit.halo,color:0x220e00,transparent:true,depthWrite:false,opacity:.85
     }));
     shade.rotation.x=-PI/2;shade.position.set(daybed.x,.583,daybed.z);shade.visible=false;
     room.scene.add(sitter.root,shade);
   }
   const {root,pad}=room.seated;
   home={time:0,air:0,settled:false,position:root.position.clone(),rotation:root.quaternion.clone(),
     scale:root.scale.clone(),pad:pad.visible};
   s.close=true;s.zoom=1;s.stop();s.lead(null);
   s.catTarget=landing;
   v.welcoming=true;v.welcomeProgress=0;
   return true;
 }
 function endWelcome(){
   if(!home)return;
   const {root,pad}=room.seated;
   root.visible=false;root.position.copy(home.position);
   root.quaternion.copy(home.rotation);root.scale.copy(home.scale);pad.visible=home.pad;
   shade.visible=sitter.root.visible=false;
   s.stop();s.lead(null);
   actors.h.visible=actors.k.visible=actors.humanShadow.visible=actors.catShadow.visible=true;
   actors.k.position.set(cat.x,0,cat.z);actors.k.rotation.set(0,-cat.heading,0,'YXZ');
   actors.h.position.set(hero.x,0,hero.z);actors.h.rotation.set(0,-hero.heading,0,'YXZ');
   actors.catShadow.position.set(cat.x,.016,cat.z);actors.humanShadow.position.set(hero.x,.016,hero.z);
   v.welcoming=false;v.welcomeProgress=1;home=null;
 }
 function homecoming(t,dt,settings){
   const a=home;
   a.time+=dt;a.calm=settings.calm;
   const q=a.time;
   v.welcomeProgress=clamp(q/duration);
   if(q>=.21&&!a.walk){
     a.walk=true;s.walkTo(-2.5,.25);
   }
   s.catTarget=landing;
   s.update(t,dt,0,0,settings.quality,settings.calm);
   if(a.walk&&!s.goal){
     hero.heading+=delta(PI/2-hero.heading)*(1-exp(-dt*9));
     actors.h.rotation.y=-hero.heading;
   }
   if(!a.lift&&q>1.47&&hypot(cat.x-landing.x,cat.z-landing.z)<.057)a.lift=q;
   const flight=clamp((q-(a.lift||q))/.55),down=a.sleeping?0:clamp((q-6.48)/.59);
   a.air=down?1-down:flight;
   a.settled=flight===1&&!down;
   if(a.air>0){
     const u=a.air,arc=4*u*(1-u);
     actors.k.visible=!a.settled;
     actors.catShadow.visible=u<.21;
     if(!a.settled){
       const heading=down?PI/2:-PI/2+PI*ramp(u,.35,1);
       s.poseCat(blend(landing.x,daybed.x,u),daybed.y*u+.298*arc,
         blend(landing.z,daybed.z,u),heading,arc,t,settings.quality,dt);
     }
   }else if(down){
     cat.heading+=delta(PI/2-cat.heading)*(1-exp(-dt*12));actors.k.rotation.y=-cat.heading;
   }
   if(q>=2.72&&q<=6.95&&!s.goal){
     actors.h.visible=actors.humanShadow.visible=false;
     const rise=1-ramp(q,2.72,3.35)+ramp(q,6.16,6.95);
     const look=(1-rise)*(.83+.08*sin(q*4));
     sitter.root.position.set(daybed.x+.611*rise,.575*(1-rise),.25);
     sitter.root.rotation.y=PI/2;sitter.root.visible=true;
     sitter.rest(t,'bench',look,settings.calm,rise);
   }else sitter.root.visible=false;
   if(q>4.8){
     s.yaw+=delta(-1.91-s.yaw)*(1-exp(-dt*4));
     s.pitch=.35;
   }
   if(q>=duration)endWelcome();
 }
 function nest(t,light){
   const a=home,pet=room.seated;
   shade.visible=pet.root.visible=a.settled;
   if(!a.settled)return;
   const q=a.time,age=pet.form*.5;
   const settle=1-ramp(q-a.lift,.55,.88);
   const fond=ramp(q,3.72,4.68)*(1-ramp(q,5.98,6.43));
   const sleepy=ramp(q,3.21,3.57)*(1-ramp(q,3.82,4.07));
   const tilt=ramp(q,2.2,2.48)*(1-ramp(q,3.1,3.39));
   pet.pad.visible=false;
   pet.root.scale.setScalar(.0119);
   pet.root.position.set(daybed.x,daybed.y-.004*settle,daybed.z);
   pet.root.rotation.y=PI/2+.12-.37*fond;
   pet.update(t,light?1:2,{
     yaw:.12-.88*fond,lift:.12+.34*fond-.13*sleepy-.06*age,
     close:{rest:sleepy,leap:.51*settle},
     gesture:tilt?{kind:'tilt',weight:tilt,phase:clamp((q-2.2)/1.52)}:null
   });
 }
 function welcomeCamera(cam,aspect,height){
   const q=home.time,age=room.seated.form*.5;
   const into=ramp(q,0,1.75)*(1-ramp(q,6.08,7.8));
   const face=home.calm?0:ramp(q,1.57,2.73)*(1-ramp(q,3.91,4.96));
   const near=home.calm?1:ramp(q,1.18,5.2),slide=.15*sin(.88*q);
   const frame=max(1,.805/aspect);
   corner.set(-.07+.28*near,1.45-.058*near,-1.56+.80*near);
   glance.set(-3.12,.91-.056*(1-near),-.173-.197*near*clamp((aspect-1)*1.29));
   corner.lerp(look.set(-1.93,1.093+.128*age,-1.01+slide),face);
   glance.lerp(look.set(daybed.x,.829+.077*age,daybed.z),face);
   cam.position.lerp(corner,into);target.lerp(glance,into);
   return blend(height,frame*blend(1.16+.184*near,.435+.133*age,face),into);
 }
 function tick(t,dt,right,forward,settings){
   if(home){homecoming(t,dt,settings);return;}
   const calm=settings.calm;
   if(v.auto&&s.mode==='walk')approach('enter');
   if(v.transition||v.amount>0||v.watching)right=forward=0;
   if(hypot(right,forward)>.04&&v.pending)clear();
   if(v.watching||v.amount>0)s.catTarget=cushion;
   s.update(t,dt,right,forward,settings.quality,calm);
   if(v.pending==='tank'&&s.goal)s.yaw+=delta(PI-s.yaw)*(1-exp(-4*dt));
   if(v.pending&&!s.goal){
     const kind=v.pending;
     if(kind==='tank'){
       s.catTarget=cushion;
       s.yaw+=delta(PI-s.yaw)*(1-exp(-5*dt));
       hero.heading+=delta(PI-hero.heading)*(1-exp(-9*dt));
       if(hypot(cat.x-cushion.x,cat.z-cushion.z)<.09){
         v.pending='';v.watching=true;details(false);
         s.yaw=PI;s.pitch=.35;s.close=true;
         release();onChange();
       }
     }else if(hypot(hero.x-cat.x,hero.z-cat.z)<1.29){
       v.pending='';v.transition=kind;clock=0;doorYaw=s.yaw;
       release();onChange();
     }
   }
   if(v.transition)door(dt,calm);
   if(!v.inside)return;
   progress=clamp(progress+(v.watching?1:-1)*dt/(calm?.29:1.18));
   v.amount=ease(progress);
   close=clamp(close+(v.closeup?1:-1)*dt/(calm?.17:.84));
   perch=clamp((progress-.09)/.51);
   if(progress>0){
     const a=sin(PI*perch),u=ease(perch);
     actors.h.visible=actors.humanShadow.visible=progress<.35;
     actors.k.visible=perch<1;actors.catShadow.visible=perch<.13;
     if(perch<1){
       s.poseCat(blend(cushion.x,1.05,u),.658*u+.342*a,blend(cushion.z,1.11,u),PI-.35+.88*u,a,t,settings.quality);
     }
   }else if(!v.pending)s.catTarget=null;
 }
 const target=new T.Vector3(),look=new T.Vector3(),fishEye=new T.Vector3();
 function camera(cam,aspect,dt){
   const isTall=aspect<.89;
   const c=ease(s.near),w=v.amount,q=ease(close);
   const yaw=s.yaw,dirX=sin(yaw),dirZ=-cos(yaw);
   const frame=s.frame,lens=frame.lens(aspect),tilt=blend(1.1,s.pitch,c),r=blend(12.6,4.29,c)/lens;
   const focus=blend(blend(.18,.88,c),1,frame.weight);
   target.set(frame.x*focus,blend(blend(.27,.96,c),frame.y+.78,frame.weight),frame.z*focus);
   const height=(isTall?1.33:1)*blend(4.36,2.115,c)/lens;
   cam.position.set(target.x-dirX*r*cos(tilt),target.y+r*sin(tilt),target.z-dirZ*r*cos(tilt));
   // Dolly from third person to a shared view, then closer to the glass.
   const zoom=v.zoom;
   const span=blend(isTall?1.63:1.36,isTall?1.04:.76,q)/zoom;
   fishEye.set(blend(isTall?1.14:-.29,.03,q)+v.pan*.68,blend(1.14,1.46,q)+v.tilt*.53,blend(-1.49,-.49,q));
   look.set(v.pan+(isTall?.54*(1-q):0),blend(1.27,1.46,q)+v.tilt,2.14);
   cam.position.lerp(fishEye,w);target.lerp(look,w);
   const spanY=home?welcomeCamera(cam,aspect,height):room.bedtime.camera(cam,target,aspect,height);
   cam.lookAt(target);
   const dist=cam.position.distanceTo(target);
   const h=blend(spanY,span,w),p=blend(c,1,w);
   const A=p/dist,B=1-p,near=.035,far=55;
   const C=(A*(far+near)+2*B)/(far-near),D=-(C+A)*near-B;
   cam.projectionMatrix.set(1/(h*aspect),0,0,0,0,1/h,0,0,0,0,-C,D,0,0,-A,B);
   cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
   const {x,y,z}=cam.position;
   const [west,east,north,south]=room.walls;
   west.visible=x> -3.79;east.visible=x<3.79;
   north.visible=z> -2.82;south.visible=z<2.83;
   room.cutaway(cam,frame.weight>.35?cat:hero,w>.15);
   room.ceiling.visible=y<3.26;
   return atan2(target.x-x,z-target.z);
 }
 function draw(cam,t,dt,night,settings,hour){
   room.update(t,dt,night,settings.quality,v.open,perch===1,hour,settings.calm,v.bedPose?null:outside.userData.skyBlend);
   if(home){
     goal.visible=false;nest(t,settings.quality);
     if(settledTogether())sitter.rest(t,'bench',.83+.08*sin(home.time*4),settings.calm,0);
   }
   if(v.bedPose)v.bedPose(t,settings.quality);
   const strolling=!home&&!v.bedPose&&!v.watching&&!v.amount&&!v.transition&&!v.pending;
   const restore=room.photos.watch(t,strolling?s:null,settings);
   try{room.draw(cam,boat,v.amount<.95);}finally{restore?.();}
 }
 function pick(ray){
   if(v.welcoming||v.transition||v.amount>0||v.watching)return;
   const hit=new T.Vector3();
   if(!v.inside){
     if(s.spot.area.id===0&&ray.intersectBox(outerDoor,hit)){approach('enter');return;}
     return false;
   }
   if(room.walls[2].visible&&ray.intersectBox(exitDoor,hit)){approach('exit');return;}
   if(room.tank.root.visible&&camFacesTank(ray)&&ray.intersectBox(glass,hit)){approach('tank');return;}
   if(room.props.pieces[2].visible&&ray.intersectBox(bed,hit)&&v.onBed?.())return;
   if(ray.intersectPlane(floor,hit)){clear();s.walkTo(hit.x,hit.z);}
 }
 const box=(...a)=>new T.Box3(new T.Vector3(...a.slice(0,3)),new T.Vector3(...a.slice(3)));
 const outerDoor=box(-4.71,.56,2.66,-3.29,2.83,3.02),exitDoor=box(1.34,0,-3.07,2.66,2.32,-2.9);
 const glass=box(-1.835,.05,1.64,1.835,2.47,2.8);
 const bed=box(-3.87,.14,-1.32,-2.85,1,1.08);
 const floor=new T.Plane(new T.Vector3(0,1,0),0);
 const camFacesTank=ray=>ray.origin.z<1.65||ray.direction.y<-.76;
 function setForm(index){
   form=index;
   room?.setForm(index);
 }
 Object.assign(v,{daybed,landing,welcome,endWelcome,settledTogether,stayOnBed,prepare,setForm,tick,approach,interact,clear,reset,camera,draw,pick,orbit,details,leaveView});
 return v;
};
