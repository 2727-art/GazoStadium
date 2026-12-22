'use strict';
// The clock for the lake and the cat continues independently of the cast.
window.createLakesideTime=function(scene,kit,line,boat,cat,petting,life,settings,creel,release){
 const T=THREE,$=id=>document.getElementById(id);
 const {PI,min,max,sin,cos}=Math;
 const clamp=(x,a=0,b=1)=>max(a,min(b,x)),ease=u=>u*u*(3-2*u);
 const body=document.body.classList,ui=$('angling'),dialog=$('tempo'),choices=[...dialog.querySelectorAll('[data-pace]')];
 const key=window.lakeCloud?.own('tempo.v1')??'mizukagami.shallows.tempo.v1',labels=choices.map(o=>o.querySelector('strong').textContent);
 const canChoose=()=>line.active&&!line.alert&&!line.quiet&&['ready','casting','wait','miss'].includes(line.stage);
 let pending=false,amount=0,idle=0,pan=0,tilt=0,lastStage='idle';
 function select(index,save=true){
   line.tempo(index);
   ui.dataset.tempo=String(line.pace);
   $('pace').querySelector('span').textContent=labels[line.pace];
   $('pace').setAttribute('aria-label','釣りのテンポ　'+labels[line.pace]);
   choices.forEach((o,i)=>o.setAttribute('aria-pressed',String(line.pace===i)));
   if(save&&!creel.demo){
     try{localStorage.setItem(key,String(line.pace));}catch{/* Private browsing: retain the session choice. */}
   }
   if(save&&line.stage==='wait')seat();
 }
 let saved=creel.quietDemo?2:1;
 if(!creel.demo){
   try{const old=localStorage.getItem(key);if(old!==null&&/^[012]$/.test(old))saved=+old;}catch{}
 }
 select(saved,false);
 $('pace').onclick=()=>{
   if(!canChoose())return;
   release();dialog.showModal();choices[line.pace].focus();
 };
 for(const button of choices)button.onclick=()=>{
   select(+button.dataset.pace);dialog.close();
 };
 dialog.onclick=e=>{
   if(e.target!==dialog)return;
   const r=dialog.getBoundingClientRect();
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
 };
 function wake(){
   idle=0;
   if(line.quiet)body.remove('dim');
 }
 function toggle(){
   if(line.stage==='casting'){
     pending=!pending;$('quiet').setAttribute('aria-pressed',String(pending));return;
   }
   if(!line.quiet&&!canChoose())return;
   release();pending=false;
   line.quiet=!line.quiet;
   body.remove('clean','dim');
   body.toggle('quiet',line.quiet);
   $('quiet').setAttribute('aria-pressed',String(line.quiet));
   petting.visit(line.quiet);
   if(line.quiet){
     line.drift=idle=0;pan=tilt=0;quietIndex=0;
     $('notice').classList.remove('show');
   }
   delay=line.quiet?.88:1.25;
   if(pose)pose.retiring=true;
   $('lake').focus({preventScroll:true});
 }
 $('quiet').onclick=$('resumeFishing').onclick=toggle;
 function keys(e){
   if(!line.active)return false;
   const k=e.code;
   if(k==='KeyC'&&canChoose()){
     e.preventDefault();if(!e.repeat)select((line.pace+1)%3);return true;
   }
   if(k==='KeyQ'||line.quiet&&['Escape','Space','KeyG'].includes(k)){
     e.preventDefault();if(!e.repeat)toggle();return true;
   }
   if(line.quiet){
     wake();
     if(!['KeyL','KeyP','KeyN','KeyM','KeyT','KeyH','Tab','Enter'].includes(k)){
       e.preventDefault();return true;
     }
   }
   return false;
 }
 function drag(dx,dy){
   pan=clamp(pan-dx,-.47,.47);tilt=clamp(tilt+dy,-.18,.24);
 }
 function reset(){
   pending=false;amount=idle=pan=tilt=0;lastStage='idle';
   line.quiet=false;line.pan=line.tilt=line.drift=line.still=0;
   $('quiet').setAttribute('aria-pressed','false');body.remove('quiet','dim');
   life.quiet(0);clearPose();
 }
 function camera(dt,paused){
   if(paused)dt=0;
   const on=line.quiet;
   if(on){
     line.drift+=dt;idle+=dt;
     if(idle>4.8&&!body.contains('dim')&&$('keepsake').hidden)body.add('dim');
   }
   amount=clamp(amount+(on?dt:-dt)*(settings.calm?4.8:on?.78:1.33));
   line.still=ease(amount);
   const blend=settings.calm?1:1-Math.exp(-dt*7);
   line.pan+=(pan-line.pan)*blend;line.tilt+=(tilt-line.tilt)*blend;
   life.quiet(line.still);
 }
 function seat(){
   // On narrow banks and when casting over the stern, the original perch
   // can be behind the player. Offer the near seat during a leisurely cast.
   if(line.pace===2&&(line.spot.kind!=='boat'||cos(line.yaw-boat.heading)<.88||creel.quietDemo))
     petting.beside();
 }
 // A separate stream of variation keeps the cat out of fish RNG.
 const rand=kit.rng(9783),length={nuzzle:3.51,pat:4.39,call:2.88,tilt:2.9,groom:4.8,yawn:3.55,follow:5.7,doze:7.1};
 const favorite=cat.signature;
 const ordinary=['follow','yawn','doze','groom','tilt'];
 const quietSequence=settings.calm?ordinary:[favorite,...ordinary.filter(k=>k!==favorite)];
 let delay=.45,index=0,quietIndex=0,previous='',pose=null;
 function clearPose(){
   line.gesture=pose=null;
   delete ui.dataset.gesture;
   glimmer.visible=false;
 }
 function begin(){
   let kind;
   if(line.quiet&&!settings.calm&&line.drift>28&&previous!=='call'&&life.replyDue())kind='call';
   else if(line.quiet&&quietIndex<quietSequence.length)kind=quietSequence[quietIndex++];
   else if(!settings.calm&&!line.quiet&&index%3===0)kind=favorite;
   else if(!line.quiet&&line.pace<2&&!(line.focus>.5))kind='tilt';
   else if(!index)kind='groom';
   else{
     const pool=quietSequence.filter(k=>k!==previous&&(k!=='doze'||line.quiet||line.pace===2));
     kind=pool[Math.floor(rand()*pool.length)];
   }
   if(!line.quiet)index++;
   previous=kind;
   const short=!line.quiet&&line.pace!==2&&(kind==='tilt'||kind===favorite);
   pose={kind,phase:0,weight:0,x:0,y:0,seconds:short?(line.pace===0?1.32:1.86):length[kind]*(.94+rand()*.13)};
   ui.dataset.gesture=kind;
 }
 function animate(dt,paused){
   if(paused)dt=0;
   if(line.stage!==lastStage){
     lastStage=line.stage;
     if(line.stage==='wait'){
       seat();
       delay=line.pace===2?.75:.29;
       if(pending)toggle();
     }else if(!line.quiet)clearPose();
   }
   if((!line.quiet&&line.stage!=='wait')||line.alert){
     if(pose)clearPose();return;
   }
   if(petting.touching||pose?.retiring){
     delay=1.2;
     if(pose){
       pose.retiring=true;pose.weight=max(0,pose.weight-dt*6);
       if(!pose.weight)clearPose();
     }
     return;
   }
   if(!pose){
     delay-=dt;
     if(delay>0)return;
     begin();
   }
   const p=pose;
   p.phase=clamp(p.phase+dt/p.seconds);
   p.weight=ease(clamp(min(p.phase,1-p.phase)*p.seconds/.46));
   if(p.kind==='follow'){
     p.x=.83*cos(PI*(1.62*p.phase-.42));
     p.y=.12+.74*cos(3.2*PI*p.phase-.87);
   }
   line.gesture=p;
   if(p.phase>=1){clearPose();delay=(line.quiet?1.48:1.04)+rand()*1.15;}
 }
 // A winged point of light circles a paw. Its flight also drives the eyes
 // and head above. It is a 3D object occluded by the animal and rod.
 const glimmer=new T.Group(),pos=new T.Vector3(),offset=new T.Vector3();
 glimmer.name='湖の灯り虫';glimmer.visible=false;scene.add(glimmer);
 const halo=kit.glow(0xffc44c,.167,.88);
 const dot=new T.Mesh(new T.SphereGeometry(.0054,12,8),new T.MeshBasicMaterial({color:0xfff7b3}));
 const film=new T.MeshBasicMaterial({color:0xffdf80,transparent:true,opacity:.7,depthWrite:false});
 const wings=[-1,1].map(sign=>{
   const wing=new T.Mesh(new T.SphereGeometry(1,10,6),film);
   wing.scale.set(.008,.003,.002);wing.position.x=.007*sign;glimmer.add(wing);return wing;
 });
 glimmer.add(halo,dot);
 function flight(cam,aspect,action=pose){
   glimmer.visible=!!(action?.kind==='follow'&&cat.root.visible&&action.weight>.005);
   if(!glimmer.visible)return;
   const {x,y,phase,weight}=action;
   cat.head.getWorldPosition(pos);
   const d=clamp(pos.distanceTo(cam.position),.45,1.5);
   const width=min(.285,d*aspect*.48);
   offset.set(x*width+.025,y*.143+.046,.13+.02*sin(phase*14)).applyQuaternion(cam.quaternion);
   glimmer.position.copy(pos).add(offset);
   glimmer.quaternion.copy(cam.quaternion);
   glimmer.scale.setScalar(weight*(1+.13*sin(phase*35)));
   halo.material.opacity=.94+.29*cos(phase*24);
   wings.forEach((wing,i)=>wing.rotation.z=(i?1:-1)*(.5+.7*sin(phase*166)));
 }
 return {glimmer,camera,animate,flight,drag,wake,keys,reset,toggle,get menu(){return dialog.open;}};
};
