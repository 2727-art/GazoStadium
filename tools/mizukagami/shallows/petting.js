'use strict';
// A single seated rig moves from the bow (or the bank) to the angler.
// The float, rod and fishing clock remain in the world throughout the visit.
window.createPetting=function(scene,kit,cat,skiff,line,life,settings,trial){
 const T=THREE,$=id=>document.getElementById(id);
 const {sin,cos,PI,exp,min,max,atan2}=Math;
 const unit=x=>min(1,max(0,x)),smooth=x=>x*x*(3-2*x);
 const step=(x,to,d)=>x<to?min(to,x+d):max(to,x-d);
 const arc=a=>atan2(sin(a),cos(a));
 const ui=$('angling'),lapButton=$('lap'),stroke=$('stroke'),canvas=$('lake');
 const root=cat.root,bow=root.position.clone(),normal=root.rotation.y;
 const home=new T.Vector3(),side=new T.Vector3(),lap=new T.Vector3(),near=new T.Vector3();
 const contact=new T.Vector3(),head=new T.Vector3(),proj=new T.Vector3(),hips=new T.Vector3();
 const shaft=new T.Quaternion(),vertical=new T.Vector3(0,1,0);
 // Keep the light count constant so touching the cat never recompiles the lake.
 const fill=new T.PointLight(0xffdfb4,0,1.42,1.45);scene.add(fill);
 let hand,stool,rug,spare,fingers=0;
 let focus=0,onKnee=0,here=false,wantLap=false,queued=false;
 let hold=null,cycle=0,reaching=0,strokeTime=0,purring=0,restTime=0,watch=0;
 let lateral=0,along=0,dragX=0,dragY=0,dragTo=0,sweep=0;
 let stage='idle',before=null;
 // A quiet visit borrows the same hands and seat without spending the
 // one-per-cast extra wait, or changing the player's original position.
 function visit(on){
   if(on){
     prepare();before={here,wantLap};
     if(!here)wantLap=true;
     here=true;restTime=0;
   }else if(before){
     up();queued=false;
     ({here,wantLap}=before);before=null;
   }
   state();
 }
 function beside(){
   if(here||line.alert||line.quiet)return;
   prepare();here=true;wantLap=false;restTime=0;state();
 }
 const canTouch=()=>line.quiet||['wait','casting'].includes(line.stage)&&!line.alert;
 if(trial)ui.dataset.demo='';
 function prepare(){
   if(hand)return;
   hand=createStrokingHand(kit);hand.root.visible=false;
   const pair=createAnglerLap(kit);stool=pair.seat;rug=pair.lap;
   // Leave the indigo cushion behind when the cat climbs onto the blanket.
   spare=cat.pad.clone();spare.visible=false;
   scene.add(hand.root,stool,rug,spare);
 }
 function state(){
   if(here)ui.dataset.close=wantLap?'lap':'side';
   else delete ui.dataset.close;
   lapButton.setAttribute('aria-pressed',String(wantLap));
   lapButton.querySelector('span').textContent=wantLap?'隣に降ろす':'膝に乗せる';
 }
 function call(){
   if(!canTouch())return false;
   prepare();
   if(!here){
     if(!trial)line.linger();here=true;state();
   }
   restTime=0;return true;
 }
 function lapCall(){
   if(!call())return;
   wantLap=!wantLap;state();
 }
 function pet(id){
   if(!call())return;
   if(id!==undefined)hold=id;
   if(!queued||!reaching||strokeTime>1)strokeTime=0;
   queued=true;
 }
 function up(id){
   if(id===undefined||hold===id){
     hold=null;dragTo=sweep=0;
   }
 }
 function withdraw(){
   up();queued=false;here=wantLap=false;state();
 }
 function refocus(){
   if(line.stage!=='wait'||(!here&&!trial))return;
   withdraw();line.refocus();
 }
 function reset(){
   withdraw();stage='idle';before=null;
   line.focus=watch=focus=onKnee=cycle=reaching=strokeTime=purring=0;
   delete stroke.dataset.active;
   lateral=along=0;
   cat.pad.visible=true;cat.press.value.w=0;
   if(hand){
     hand.root.visible=stool.visible=rug.visible=spare.visible=false;
     fill.intensity=0;life.purr(0);
   }
 }
 function keys(e){
   if(!canTouch())return false;
   switch(e.code){
     case 'KeyP':if(!e.repeat)pet('key');break;
     case 'KeyL':if(!e.repeat)lapCall();break;
     case 'Space':if(!e.repeat)refocus();break;
     default:return false;
   }
   e.preventDefault();return true;
 }
 stroke.onpointerdown=e=>{
   if(e.button!==0)return;
   e.preventDefault();stroke.setPointerCapture(e.pointerId);pet(e.pointerId);
 };
 stroke.onlostpointercapture=e=>up(e.pointerId);
 stroke.onclick=e=>{if(e.detail===0)pet();};
 lapButton.onclick=lapCall;$('focusFloat').onclick=refocus;
 function hit(e,camera){
   if(!canTouch()||!root.visible)return false;
   // Project the skull and the haunches, not a fixed corner of the HUD.
   cat.head.getWorldPosition(head);
   root.getWorldPosition(hips);hips.y+=.085;
   const w=canvas.clientWidth,h=canvas.clientHeight;
   const d=-proj.copy(head).applyMatrix4(camera.matrixWorldInverse).z;
   if(d<=.09)return false;
   head.project(camera);hips.project(camera);
   const radius=max(28,.073*h*camera.projectionMatrix.elements[5]/d);
   const x=e.clientX-(1+head.x)*w/2,y=e.clientY-(1-head.y)*h/2;
   const a=(hips.x-head.x)*w*.5,b=(head.y-hips.y)*h*.5;
   const u=unit((x*a+y*b)/(a*a+b*b+.1));
   return (x-u*a)**2+(y-u*b)**2<radius**2;
 }
 function touch(e,camera){
   if(!hit(e,camera))return false;
   pet(e.pointerId);
   dragX=e.clientX;dragY=e.clientY;
   return true;
 }
 function drag(e){
   if(hold!==e.pointerId)return;
   const span=max(76,canvas.clientHeight*.21);
   dragTo=unit(.5+(e.clientX-dragX)/span)*2-1;
   sweep=unit(.5+(e.clientY-dragY)/span)*2-1;
 }
 function draw(t,dt,camera,aspect,paused){
   const waiting=line.stage==='wait',bite=line.stage==='bite';
   const listening=waiting&&!!line.alert;
   if(listening!==ui.hasAttribute('data-listening')){
     ui.toggleAttribute('data-listening',listening);
     if(listening){queued=false;up();}
   }
   if(!line.quiet&&stage!==line.stage){
     stage=line.stage;
     if(bite){queued=false;up();}
     else if(waiting&&here&&!trial)line.linger();
     else if(!waiting&&stage!=='casting')withdraw();
   }
   if(line.stage==='casting')return false;
   if(paused)dt=0;
   if(!here&&!focus)return false;
   const alert=line.alert||bite;
   watch=step(watch,+alert,dt*4.2);
   const calm=settings.calm;
   focus=step(focus,+here,dt*(calm?6:here?1.36:2.12));
   const f=line.focus=smooth(focus);
   onKnee=step(onKnee,+wantLap,dt*(calm?6:1.54));
   const knee=smooth(onKnee);
   if(!focus){if(!here)reset();return false;}
   if(root.parent!==scene)scene.add(root);
   root.visible=true;
   const g=cat.form*.5;
   const narrow=unit((1.18-aspect)*1.18);
   const inv=1/camera.projectionMatrix.elements[5],width=inv*aspect;
   function location(out,x,y,d){
     const depth=d*.545/inv;
     out.set(x*width*depth,y*inv*depth,-depth).applyQuaternion(camera.quaternion).add(camera.position);
   }
   // Keep the vertical sightline from the eyes to the float clear. The
   // angler's knees are nearer than the side seat, also on portrait phones.
   location(side,-min(.50,1.04/aspect)+.18*narrow,-.72+.086*narrow,.84+.074*g+.243*narrow);
   location(lap,-min(.324,.678/aspect)+.16*narrow,-.65+.117*narrow,.651+.067*g+.35*narrow);
   const heading=camera.rotation.y;
   const quiet=line.still;
   if(quiet){
     const slide=.07+.063*knee+.023*(calm?0:sin(line.drift*.27));
     location(near,-min(.324,.678/aspect)+.16*narrow+slide*(1-.67*narrow),-.61+.104*narrow,.626+.069*g+.34*narrow);
     lap.lerp(near,quiet);
     location(near,-min(.5,1.04/aspect)+.18*narrow+slide*1.65,-.68+.12*narrow,.747+.072*g+.268*narrow);
     side.lerp(near,quiet);
   }
   shaft.setFromAxisAngle(vertical,heading);
   stool.position.copy(side);stool.position.y-=.38*(1-f+.99*knee*f);
   stool.quaternion.copy(shaft);
   stool.visible=(knee<1||focus<1)&&f>.08;
   rug.position.copy(lap);rug.position.y-=.42*(1-knee*f);
   rug.quaternion.copy(shaft);
   rug.visible=knee*f>.04;
   const seat=line.seat,boat=line.spot.kind==='boat';
   if(boat)skiff.root.localToWorld(home.copy(bow));
   else if(seat)home.set(seat.x,seat.y+.009,seat.z);
   else location(home,-1.42,-1.16,.894);
   const original=boat?normal+skiff.root.rotation.y:PI-line.spot.yaw-1.29;
   // If the original seat is behind the player, come in from their left.
   if(proj.copy(home).applyMatrix4(camera.matrixWorldInverse).z>-.24)
     location(home,-1.42,-1.12,.898);
   const spring=calm?0:sin(PI*f)*.087+.08*sin(PI*knee)*f;
   near.lerpVectors(side,lap,knee);near.y-=.024*knee;
   root.position.lerpVectors(home,near,f);root.position.y+=spring;
   const facing=.99-.54*knee-.20*narrow+.51*watch;
   root.rotation.set(0,original+arc(heading+facing-original)*f,0);
   cat.pad.visible=false;
   spare.visible=stool.visible;spare.position.copy(stool.position);spare.quaternion.copy(shaft);
   spare.scale.copy(cat.pad.scale).multiplyScalar(.01);
   const settled=f>.93;
   if(settled)restTime+=dt;
   if(settled&&queued&&!alert){
     strokeTime+=dt;
     if(strokeTime>=1.82){
       if(hold!==null)strokeTime%=1.82;
       else queued=false;
     }
   }
   cycle=strokeTime/1.82;
   const active=settled&&queued&&!alert;
   reaching=step(reaching,+active,dt*(active?2.75:alert?4.6:3.15));
   const reach=smooth(reaching);
   lateral+=(dragTo-lateral)*(1-exp(-10*dt));
   along+=(sweep-along)*(1-exp(-10*dt));
   const sweepArc=unit(.50-.48*cos(2*PI*(cycle-.145))+.24*along);
   const touch=smooth(unit((reach-.67)/.33))*(.95-.09*cos(cycle*2*PI));
   const rest=line.gesture||line.quiet?0:unit((restTime-1.4)*.9)*knee*(.5+.5*cos(1.26*restTime))**3;
   // Turn towards the water immediately on the first warning, even with
   // the pointer still down. No hook is generated by letting go.
   const face=.49-.18*knee-.18*narrow-.068*line.still;
   const look=face+(1.18-face)*watch+.075*sin(t*1.9)*(1-reach);
   const lift=.425+.1*knee+.13*narrow-.11*g;
   // Allow the hand to slide clear of the ears before the full response.
   // Keep the cast's clock intact as the cat returns from the angler's lap.
   const cue=line.quiet?null:line.assist;
   const assist=cue&&reach?{...cue,weight:cue.weight*(1-reach)}:cue;
   cat.update(t,settings.quality?1:2,{
     yaw:look-facing+watch*.88,lift:lift*(1-watch)+.045*watch,
     lake:!calm,angling:true,busy:alert,alert,gesture:line.gesture,assist,
     close:{lap:knee*f,contact:touch,stroke:sweepArc,side:lateral,leap:spring*9,rest}
   });
   cat.head.updateWorldMatrix(true,false);
   // A fingertip follows a section of the ellipsoidal forehead in the
   // animated head frame. This includes tilt, growth and the bow's heave.
   const z=6.6-5.15*sweepArc,x=.72+1.35*lateral;
   const y=8.4*Math.sqrt(max(.1,1-(x/9.47)**2-(z/8.27)**2));
   contact.set(x,y-.26,z).applyMatrix4(cat.head.matrixWorld);
   fill.position.copy(contact).add(proj.set(.12,.15,.32).applyQuaternion(shaft));
   fill.intensity=f*.34;
   cat.press.value.set(contact.x,contact.y,contact.z,touch);
   hand.root.visible=reach>0;
   if(hand.root.visible){
     const fly=1-reach;
     hand.root.position.copy(contact).add(proj.set(-fly*(.58+width*.59),
       .095*sin(PI*reach)-.15*fly,.12*fly).applyQuaternion(shaft));
     hand.root.rotation.set(-.19+.08*sweepArc,heading+.80+.10*sweepArc,
       .35+.095*fly+.047*cos(cycle*2*PI),'YXZ');
     hand.pose(fingers=.27+reach*.52+.09*sweepArc);
   }
   purring+=((alert?0:max(.23*knee,touch,line.gesture?.kind==='doze'?.44*line.gesture.weight:0))-purring)*(1-exp(-dt*(alert?11:3)));
   life.purr(paused?0:purring*f);
   stroke.toggleAttribute('data-active',active||queued&&!alert);
   return true;
 }
 return {keys,up,drag,touch,draw,reset,hit,visit,beside,
   props(prepareSeat=false){
     if(prepareSeat)prepare();
     return {fill,hand,fingers,items:hand?[stool,rug,spare,hand.root]:[]};
   },
   get lap(){return onKnee===1&&focus===1;},
   get touching(){return queued||reaching>.01||focus>0&&focus<1||onKnee>0&&onKnee<1;}};
};
