'use strict';
// All visitors live in lake coordinates. Both the reflected scene and the
// photograph use the same rig and the same pose as the player's camera.
window.createLakesideVisitors=function(env,group,onChange){
 const {kit,post,life,creel,cat}=env,T=THREE;
 const {sin,cos,max,min,atan2,PI}=Math;
 const clamp=x=>min(1,max(0,x)),ease=x=>clamp(x)**2*(3-2*clamp(x));
 const table={
   king:['カワセミ','青い羽に、首をこてん','手すりに舞い降りたカワセミ。猫がそっと首をかしげた。'],
   tit:['シマエナガ','白い羽と、ちいさな耳','白い綿毛のような小鳥が跳ねるたびに、となりの耳もぴくり。'],
   duck:['マガモの親子','いち、に、さん……','一列に進むひなたちを、猫のまなざしが追いかけた。'],
   otter:['カワウソ','水辺でごあいさつ','水に浮かぶカワウソと、椅子の上からそっと前足を出した猫。']
 };
 const ledger=env.memories.ledger;
 const names=Object.keys(table),models={},point=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
 let kind=null,previous='',model,phase='',age=0,wait=0,arrive=0,stay=0,away=0,serial=0;
 let identity=null,meeting=null,answered=false;
 let shot=false,bird=false,gaze=0,pose=null,worldTime=0;
 let morning=null,previewGuest='';
 // The first arrival follows the lake at dawn. Familiarity affects which
 // individual comes back, never which species belongs to this morning.
 const seasonal=['king','duck','otter','tit'];
 const weatherGuests=[null,'otter','duck','tit','king'];
 function clear(){
   if(model)model.root.visible=false;
   life.visitor(null,'',0,0);
   kind=model=pose=identity=meeting=null;phase='';age=gaze=0;
 }
 function start(which,demo=false){
   clear();identity=which;kind=previous=which.split('.')[0];answered=false;
   const variant=which.endsWith('.1')?1:0;
   bird=kind==='king'||kind==='tit';
   if(!models[which]){
     models[which]=bird?createVisitorBird(kit,kind,variant):createVisitorWater(kit,kind,post,variant);
     group.add(models[which].root);
   }
   model=models[which];model.root.visible=true;
   arrive=bird?2.65:4.15;stay=arrive+(demo?8:21);away=stay+(bird?2.46:5.6);
   age=demo?.72:0;shot=false;serial++;phase='arrive';
   onChange();
 }
 function confirm(){
   if(kind&&!meeting){meeting=ledger.meet(identity);onChange();}
   return meeting;
 }
 function pick(season,weather){
   const favorite=seasonal[season],preferred=morning.time===3?'otter':weatherGuests[weather]||favorite;
   let species=preferred;
   if(previous){
     const pool=[preferred,preferred,favorite,...names].filter(k=>k!==previous);
     const known=pool.filter(k=>ledger.known(k)||ledger.known(k+'.1'));
     const choices=known.length&&Math.random()<.62?known:pool;
     species=choices[Math.floor(Math.random()*choices.length)];
   }
   // Familiar markings are more likely, but the other individual can still visit.
   const sibling=species+'.1',first=ledger.known(species),other=ledger.known(sibling);
   if(!first&&!other)return species;
   const secondChance=first&&other?.5:other?.8:.2;
   return Math.random()<secondChance?sibling:species;
 }
 function begin(climate,watch=false){
   clear();morning=climate;previous=previewGuest='';wait=creel.morningDemo?10:7;
   if(watch||creel.visitorDemo){
     // The short preview shows the same animal leaving and returning.
     // Both encounters use the normal animation and temporary demo ledger.
     previewGuest=pick(climate.season,climate.weather);
     start(previewGuest,true);
   }else onChange();
 }
 function advance(t,dt,season,weather,held,watch){
   if(!kind){
     if(held||(wait-=dt)>0)return;
     start(previewGuest||pick(season,weather));
     previewGuest='';
   }
   if(!held)age+=dt;
   if(age>=away){
     clear();wait=previewGuest||watch?1.4:10+Math.random()*8;
     onChange();return;
   }
   const since=age-arrive,entry=1-ease(age/arrive),out=ease((age-stay)/(away-stay));
   if(since>=0&&!meeting)confirm();
   const returning=meeting?.number>1;
   const local=(since+9.1)%9.1;
   const greeting=returning&&local<5.17&&(since<5.17||!shot);
   const notice=since>=0&&local>.67&&local<(greeting?5.17:4.48)&&age<stay;
   phase=age<.016||since<0?'arrive':out>0?'leave':notice?'notice':'stay';
   gaze=ease((age-.5)/(arrive-.55))*(1-ease((age-stay)/1.65));
   const alert=gaze*ease((local-.63)/.58)*(1-ease((local-(greeting?4.32:3.61))/.69));
   const answer=greeting?ease((local-1.19)/.91)*(1-ease((local-3.3)/1.02)):0;
   const r=model.root,sign=kind==='tit'?-1:1;
   if(!held)worldTime=t;
   const k=worldTime;
   if(bird){
     const hop=kind==='tit'?Math.sin(PI*clamp((local-1.13)/.4)):0;
     const snow=season===3?.054:0;
     const base=-7.712+(kind==='tit'?.056*ease((local-1.13)/.4)-.056*ease((local-5.8)/.62):0);
     r.position.set(base+entry*sign*1.86+out*sign*2.65,1.247+snow+.062*hop+entry*1.68+out*2.3+.26*sin(PI*(entry+out)),1.053-6.2*entry-7.4*out);
     r.rotation.y=-.65-.32*alert-.18*sin(1.26*k)+.38*entry+3.43*ease((age-stay+.35)/.68);
     model.update(k,clamp(6*(entry+out)),alert,answer,morning,local);
     point.set(0,kind==='tit'?.165:.18,.055);
   }else{
     const duck=kind==='duck';
     r.position.set(-9.52+sin(.36*since)*.46+entry*(duck?2.15:-2.35)+out*(duck?-2.65:1.65),0,-3.08-.22*cos(.52*since)-entry*5.25-out*6.3);
     // Keep the last duckling to the left of the landing in the wide view.
     r.position.x-=duck?.64:.34;
     r.rotation.y=(duck?-1.1+.61*entry:.31)+.32*sin(.5*since+.27)-.18*alert+(duck?-1.55:2.42)*ease((age-stay+.9)/1.7);
     model.update(k,.18+.11*sin(k*1.3)+.7*clamp(3*(entry+out)),alert,answer,morning,local);
     point.set(0,duck?.324:.32,.207);
   }
   point.applyQuaternion(r.quaternion).add(r.position);
   const u=clamp((local-.67)/(greeting?4.5:3.81));
   pose=notice?{phase:u,visitor:kind,climate:morning,calm:env.settings.calm,kind:greeting?'greet':kind==='otter'?'follow':kind==='duck'?'watch':'listen',weight:alert,x:.16*cos(k*1.8),y:.18}:null;
   if(held)life.visitor(null,'',0,0);
   else{
     life.visitor(kind,phase,1-.88*max(entry,out),min(.83,max(-.83,(point.x+7.4)*.49)),greeting&&!answered);
     if(greeting&&notice)answered=true;
   }
 }
 function aim(camera,tall,ageScale){
   // Keep the line of sight between the cat and the visitor in the frame.
   let target,fov;
   if(bird){
     camera.position.set(-7.073+.08*ageScale+.072*tall,1.702+.067*ageScale+.68*tall,2.24+.25*tall);
     target=a.set(-7.918,1.403+.069*ageScale,1.357);
     fov=38.5+4*ageScale+40*tall;
   }else{
     camera.position.set(-7.454-.38*tall,2.137+.36*tall+.13*ageScale,2.455+.12*tall);
     target=a.set(-8.238-.083*tall,1.286+.04*ageScale,.835);
     // Ease behind the cat as swimmers approach, keeping the higher
     // composition on a narrow upright screen.
     const side=ease((camera.aspect-.97)/.58)*(env.settings.calm?1:.72+.28*gaze);
     camera.position.lerp(b.set(-7.04,2.04+.097*ageScale,2.08+.08*ageScale),side);
     target.lerp(b.set(-8.407,1.246+.123*ageScale,.78),side);
     fov=42+4*ageScale+36*tall+side*(kind==='duck'?5:2);
   }
   if(camera.aspect<1.65&&camera.aspect>.52)fov+=sin((camera.aspect-.52)/1.13*PI)*11;
   b.copy(target).sub(camera.position);
   return {yaw:atan2(b.x,-b.z),pitch:atan2(b.y,Math.hypot(b.x,b.z)),fov};
 }
 function visible(camera,subject,radius){
   a.copy(subject).applyMatrix4(camera.matrixWorldInverse);
   if(a.z>=-.08)return false;
   const margin=radius*camera.projectionMatrix.elements[5]/-a.z;
   a.applyMatrix4(camera.projectionMatrix);
   return Math.abs(a.x)+margin/camera.aspect<1&&Math.abs(a.y)+margin<1;
 }
 function frame(camera){
   const seen=kind&&visible(camera,point,bird?.071:.125);
   const together=seen&&visible(camera,cat.head.getWorldPosition(b),.094);
   return {seen:!!seen,together:!!together,auto:!!(together&&!shot&&pose&&pose.phase>(pose.kind==='greet'?.47:.405)&&pose.phase<.588)};
 }
 return {begin,clear,advance,aim,frame,table,point,confirm,
   mark(){shot=true;},get kind(){return kind;},get meeting(){return meeting;},
   get bird(){return bird;},get gaze(){return gaze;},get pose(){return pose;},get serial(){return serial;}};
};
