'use strict';
window.createGallery=function({kit,renderer,post,prints,creel,stroll:s,visit,life,toggle,release,settings,boat}){
 const T=THREE,{PI,sin,cos,min,max,abs,atan2,hypot,exp}=Math;
 const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),clip=(n,a=0,b=1)=>max(a,min(b,n));
 const mix=(a,b,x)=>a+(b-a)*x,ease=x=>x*x*(3-2*x),angle=a=>atan2(sin(a),cos(a));
 const $=id=>document.getElementById(id),dialog=$('gallery'),glass=$('gaGlass');
 const buttons=[...$('gaDest').children],keys=new Set(),touch={x:0,y:0,id:null};
 const cam=new T.PerspectiveCamera(58,1,.03,55),ray=new T.Raycaster();
 const point=V(),eye=V(),aim=V(),floor=new T.Plane(V(0,1,0),0);
 const {hero,cat,actors}=s;
 let scene,hall,wall,stops,shoals,tanks,area,pet,roomState,here=0,mode='walk',pending=null;
 let clock=0,age=0,tilt=.04,zoom=1,focal=58,heading=0,pitch=.04,snap=false,tracked=null;
 let transition=0,leaving=false,bare=false,toastTimer,drag=null,dirty=false,still=0,gaze=0;
 let lastAngle=0,stamp='',petTime=0;
 const manager=createGalleryStock(creel,{go,follow,announce,release:()=>{if(pending!==null)walk();else clear();}});
 const isOpen=()=>dialog.open;
 function stopInputs(){
   keys.clear();touch.x=touch.y=0;touch.id=null;drag=null;
   $('gaStick').firstChild.style.transform='';
 }
 function clear(){stopInputs();s.stop();pending=null;release();}
 function announce(text){
   clearTimeout(toastTimer);
   $('gaNotice').textContent=text;$('gaNotice').hidden=!text;
   if(text)toastTimer=setTimeout(()=>{$('gaNotice').hidden=true;},2300);
 }
 function prepare(){
   if(scene)return;
   scene=new T.Scene();scene.background=new T.Color(0x092235);
   const hemi=new T.HemisphereLight(0xc7e4fb,0xcbb79b,1.09);
   const sun=new T.DirectionalLight(0xffd5a4,1.03);
   sun.position.set(4,6,3);
   const rim=new T.DirectionalLight(0x6af5ff,1.5);
   rim.position.set(-2,3,-5);
   scene.add(hemi,sun,rim);
   function lamp(x,y,z,c,power,reach){
     const l=new T.PointLight(c,power,reach,1.7);l.position.set(x,y,z);scene.add(l);
   }
   for(const sign of [-1,1]){
     lamp(sign*6.98,2.68,-4.42,0xffac4b,4.36,4.75);
     lamp(sign*6.94,2.68,3.7,0xffb051,4.45,4.7);
   }
   lamp(0,3,5.48,0xffb357,5.5,5.5);
   lamp(0,3,-4.86,0x54e8ff,9,8);
   hall=createGalleryHall(kit,scene,renderer);
   shoals=createGalleryTanks(kit,scene,creel);tanks=shoals.tanks;
   wall=createGalleryPrints(kit,scene,prints,creel);
   stops=[...tanks,...wall.bays];
   area=s.paths.gallery();area.exhibit=signal;
   pet=createKitten(kit);
   pet.root.scale.setScalar(.0119);pet.pad.visible=false;pet.root.visible=false;scene.add(pet.root);
   // Feather the contact under the seated cat into the polished floor.
   const shade=kit.paint(96,96,c=>{
     const g=c.createRadialGradient(48,48,0,48,48,48);
     g.addColorStop(0,'#fff');g.addColorStop(.52,'#ffffffaa');g.addColorStop(1,'#ffffff00');
     c.fillStyle=g;c.fillRect(0,0,96,96);
   });
   const contact=new T.Mesh(new T.PlaneGeometry(35,40),new T.MeshBasicMaterial({
     color:0x050b18,map:shade,transparent:true,opacity:.86,depthWrite:false
   }));
   contact.rotation.x=-PI/2;contact.position.z=1.4;pet.root.add(contact);
 }
 function open(startAtPrints=false){
   if(isOpen()||!visit.inside||visit.watching||visit.amount||visit.welcoming||visit.transition||s.mode!=='walk')return;
   clear();visit.clear();s.lead(null);prepare();shoals.sync();pet.setForm(creel.form);
   roomState={area:s.room,player:[hero.x,hero.z],kitten:[cat.x,cat.z],heading:hero.heading,
     cam:{yaw:s.yaw,pitch:s.pitch,zoom:s.zoom,close:s.close,near:s.near}};
   wall.sync();
   const bay=startAtPrints&&stops[4];
   if(bay){
     s.relocate(scene,area,[bay.station.x,bay.station.z],[bay.seat.x,bay.seat.z],bay.yaw);
     s.catTarget=bay.seat;
   }else s.relocate(scene,area,[-.26,.1],[.48,.18],0);
   gaze=bay?bay.yaw:0;portrait=false;petTime=0;
   s.pitch=.23;here=bay?4:0;mode=bay?'cat':'walk';zoom=1;tilt=-.088;tracked=null;age=0;still=0;
   snap=true;bare=false;leaving=false;transition=0;stamp='';
   $('gaShade').style.opacity=1;
   document.body.classList.add('inGallery');dialog.showModal();
   glass.focus({preventScroll:true});updateHUD();life.gallery(true,clock);
 }
 function exit(){
   if(leaving)return;
   clear();leaving=true;transition=0;announce('');
 }
 function restore(){
   const a=roomState;
   pet.root.visible=false;friend=null;portrait=false;shoals.recall(false);s.lead(null);
   s.relocate(visit.room.scene,a.area,a.player,a.kitten,a.heading);Object.assign(s,a.cam);
   s.update(clock,.01,0,0,settings.quality,settings.calm);
   roomState=null;life.gallery(false);dialog.close();
   document.body.classList.remove('inGallery');
   creel.syncTank();$('enterGallery').focus({preventScroll:true});
 }
 const sightline=new T.Ray();
 function nearest(){
   // At the far end of the long front pane the side viewing spot can
   // be closer, even with the player looking straight into the main tank.
   sightline.origin.set(hero.x,1.51,hero.z);
   sightline.direction.set(sin(s.yaw),0,-cos(s.yaw));
   let best=0,d=Infinity;
   for(const a of stops){
     if(a.pick(sightline))return a.index;
     const x=hero.x-a.station.x,z=hero.z-a.station.z;
     const score=hypot(x,z)-.74*cos(s.yaw-a.yaw);
     if(score<d){best=a.index;d=score;}
   }
   return best;
 }
 function stand(){
   s.catTarget=null;pet.root.visible=false;tracked=null;still=0;portrait=false;petTime=0;
   zoom=1;tilt=-.088;
   if(mode!=='first')mode='walk';
 }
 function walk(){
   clear();stand();mode='walk';
 }
 function go(i){
   walk();here=i;
   const a=stops[i];
   if(i!==0)shoals.recall(false);
   pending=i;age=0;
   s.walkTo(a.station.x,a.station.z);
   s.catTarget=a.seat;
   if(!s.goal&&hypot(hero.x-a.station.x,hero.z-a.station.z)>.4){pending=null;s.catTarget=null;}
 }
 function faceExhibit(a){
   const k=1-exp(-age*7);
   hero.heading+=angle(a.yaw-hero.heading)*k;
   actors.h.rotation.y=-hero.heading;
 }
 function follow(i,id){
   const f=tanks[i].display.get(id);
   if(!f)return;
   walk();here=i;mode='fish';tracked=id;age=0;
   if(i!==0)shoals.recall(false);
   s.walkTo(tanks[i].station.x,tanks[i].station.z);
   s.catTarget=tanks[i].seat;
 }
 function cycle(dir){
   const a=stops[here],ids=[...a.display.keys()];
   if(ids.length){
     tracked=ids[(ids.indexOf(tracked)+dir+ids.length)%ids.length];
     zoom=1;
   }
 }
 function view(){
   if(mode==='cat'){
     const id=[...stops[here].display.keys()].at(-1);
     if(id){follow(here,id);return;}
   }
   const first=mode==='first';
   walk();
   if(!first){mode='first';tilt=.092;}
 }
 function look(){
   if(portrait){closeView();return;}
   if(mode==='cat'||pending!==null){walk();return;}
   go(here);
 }
 function recall(){
   if(!creel.legends.length)return;
   const show=!shoals.dragon;
   shoals.recall(show);
   if(show){
     walk();here=0;age=0;mode='legend';life.cue('return');
     s.walkTo(-.46,.63);s.catTarget={x:.42,z:.58};
   }else if(mode==='legend')walk();
 }
 function hide(on){
   bare=on;dialog.classList.toggle('gaBare',bare);
   if(bare){glass.focus({preventScroll:true});announce('');}
 }
 function updateHUD(){
   const a=stops[here],r=a.display.get(tracked)?.r;
   const id=[here,mode,pending,portrait,r?.id,shoals.dragon,settings.audio,bare,age>6,!!s.goal,creel.temp,a.caption].join('/');
   if(stamp===id)return;
   stamp=id;hide(bare);
   $('gaTitle').textContent=a.name;
   $('gaTag').textContent=creel.demo?'水族館の体験　·　保存なし':creel.temp?'今回のプレイのみ':'';
   $('gaAudio').setAttribute('aria-pressed',settings.audio);
   $('gaLook').querySelector('span').textContent=pending!==null?'案内を止める':portrait?'展示に戻る':mode==='cat'?'散策に戻る':'猫と眺める';
   $('gaView').hidden=mode==='cat'&&!a.display.size;
   $('gaStock').hidden=here>=3;
   $('gaView').querySelector('span').textContent=mode==='cat'?'魚に寄る':mode==='walk'?'一人称':'散策に戻る';
   $('gaCount').textContent=a.caption??('展示中　'+a.display.size+' / '+creel.galleryLimits[here]+' 匹');
   for(const b of buttons)b.setAttribute('aria-pressed',+b.dataset.go===here);
   $('gaCaption').hidden=portrait||pending===null&&mode!=='legend';
   $('gaCaption').textContent=pending!==null?'猫と'+a.name+'へ向かっています':mode==='legend'?'竜の追憶　·　湖に帰したリヴァイアサンの縮小再現':'';
   $('gaRecall').hidden=!creel.legends.length||here!==0||!!r;
   $('gaRecall').setAttribute('aria-pressed',shoals.dragon);
   $('gaRecall').querySelector('span').textContent=shoals.dragon?'追憶を終える':'竜の追憶';
   $('gaSubject').hidden=!r;
   if(r){
     $('gaSubject').querySelector('strong').textContent=creel.name(r)+'　'+r.cm.toFixed(1)+' cm';
     $('gaSubject').querySelector('span').textContent=r.spot+'　·　'+lakeCycle.catchStamp(r.at,'gallery')+'の釣果';
     $('gaNext').disabled=$('gaPrev').disabled=a.display.size<2;
   }
   $('gaStick').hidden=!['walk','first'].includes(mode);
   $('gaHint').classList.toggle('gaTouchHint',mode==='cat'&&!portrait);
   $('gaHint').hidden=age>6||pending!==null||(mode!=='walk'&&!canLook());
   $('gaHint').textContent=canLook()?(portrait?'P で展示に戻る':'猫をタップ ／ P で近くから見る'):'W A S D で歩く　／　ドラッグで見回す';
 }
 function numbers(code){return keys.has(code)?1:0;}
 function advance(dt){
   if(manager.visible||leaving)return;
   const dx=touch.x+numbers('KeyD')+numbers('ArrowRight')-numbers('KeyA')-numbers('ArrowLeft');
   const dz=touch.y+numbers('KeyW')+numbers('ArrowUp')-numbers('KeyS')-numbers('ArrowDown');
   const moving=hypot(dx,dz)>.04;
   if(moving){
     if(pending!==null||mode==='cat'||mode==='fish'||mode==='legend'){
       stand();pending=null;
     }
     age=9;
   }
   if(pending!==null||mode==='fish'||mode==='legend'){
     const a=stops[here];
     s.yaw+=angle(a.yaw-s.yaw)*(settings.calm?1:1-exp(-dt*2.81));
   }
   s.update(clock,dt,dx,dz,settings.quality,settings.calm);
   if(pending!==null&&!s.goal){
     mode='cat';pending=null;age=0;
   }
   if((mode==='first'||mode==='walk')&&pending===null){
     if(hero.speed>.05||abs(angle(lastAngle-s.yaw))>.08){
       const n=nearest();lastAngle=s.yaw;
       if(n!==here){here=n;if(n!==0)shoals.recall(false);}
     }
   }
   if((mode==='cat'||mode==='fish'||mode==='legend')&&!s.goal)faceExhibit(stops[here]);
   if(moving&&abs(hero.x)<1.12&&hero.z>4.54&&cos(hero.heading)<-.62)exit();
   still=cat.speed>.04||hero.speed>.05?0:still+dt;
 }
 // A shared sightline for the walking and seated rigs. Use a resident
 // minnow when the player hasn't placed any of their catches in a tank.
 const focus=V(),signal={kind:'tank',x:0,y:0,weight:0,yaw:0,glow:0,calm:false};
 const gesture={kind:'exhibit',phase:0,weight:0,exhibit:'tank',x:0,y:0};
 let friend=null,lift=.36,portrait=false;
 function exhibit(a,dt){
   const paper=a.index>=3,dragon=shoals.dragon&&a.index===0;
   if(paper){
     const list=a.subjects;
     const item=list[Math.floor(petTime/3.2)%max(1,list.length)];
     // Scan the actual impressions from the tail towards the mouth.
     if(item)focus.copy(item);
     else focus.set(a.x,2.35,5.12);
     focus.x-=(a.index===4?1.27:.45)*sin(petTime*.96);
   }else if(dragon)focus.copy(shoals.dragonHead);
   else{
     // Avoid switching targets every frame as two fish cross paths.
     let best=Infinity,next=null;
     for(const f of a.display.values()){
       const p=f.point,d=hypot(p.x-cat.x,p.z-cat.z,.55*p.y)*(f===friend?.85:1);
       if(d<best){best=d;next=f;}
     }
     friend=next;focus.copy(next?.point||a.minnow);
   }
   const direction=atan2(focus.x-cat.x,cat.z-focus.z);
   const height=atan2(focus.y-.3-.066*pet.form,hypot(focus.x-cat.x,focus.z-cat.z));
   const rel=angle(direction-cat.heading),k=1-exp(-dt*(pet.signature==='follow'?6.7:3.65));
   gaze+=angle(direction-gaze)*k;lift=mix(lift,clip(height,.04,.9),k);
   signal.kind=dragon?'memory':a.index===4&&a.subjects.length?'dragon':paper?'print':'tank';
   signal.calm=settings.calm;signal.yaw=a.yaw;
   signal.x=mix(signal.x,-sin(rel),k);
   signal.y=mix(signal.y,clip(height*1.23),k);
   signal.weight=mix(signal.weight,ease(clip(.45+cos(rel)))*(settings.calm?1:.77+.23*cos(clock*1.28)),k);
   // Share the light falling on this spot between the two rigs. The cool
   // front and side panes give way to the warm gallery lamps by the stair.
   const turn=ease(clip((cat.z-.42)/2.36)),wave=settings.calm?0:sin(clock*1.84+cat.x+cat.z*.4);
   const intensity=.74+.16*clip((abs(cat.x)-2)/4)+.11*clip(-cat.z/3.6)+.053*wave;
   signal.glow=mix(intensity,-.87,turn);
   const left=clip((-cat.x-2)*.24),right=clip((cat.x-2)*.24);
   pet.light.set(mix(.49-.09*right,1.08,turn),mix(.88+.18*left-.18*right,.73,turn),
     mix(1.05-.21*left,.4,turn)).multiplyScalar(intensity+(dragon?.12:0));
   s.catLight.copy(pet.light);
 }
 function gazeAt(tank,dt){
   const sitting=still>.48&&(mode==='cat'||mode==='legend'||mode==='walk'&&!s.goal&&
       hypot(hero.x-tank.station.x,hero.z-tank.station.z)<1.37);
   if(!sitting){petTime=0;pet.root.visible=false;actors.k.visible=true;return;}
   const q=petTime+=dt;
   const duration=3.54+.2*pet.form,beat=q%(8.6+.31*pet.coatId),phase=beat/duration;
   const u=clip(phase),weight=ease(clip(u*6))*ease(clip(5-5*u));
   // Briefly turn towards the angler, then find the fish again. Most of
   // the time both companions are looking at the same exhibit.
   const back=portrait?ease(clip(beat*1.58))*ease(clip((3.5-beat)/1.13)):
      ease(clip((phase-1.37)*3.58))*ease(clip((2.13-phase)*3.6));
   const side=clip(angle(gaze-tank.yaw),-1.13,1.13);
   const watch=mix(-side,portrait?2.28:1.77,back);
   actors.k.visible=false;pet.root.visible=true;
   pet.root.position.set(cat.x,.002,cat.z);
   pet.root.rotation.set(0,PI-tank.yaw+.44*watch,0);
   gesture.exhibit=signal.kind;gesture.calm=settings.calm;
   gesture.phase=u;gesture.weight=weight;
   gesture.x=clip(-side,-1,1)*(1-back);
   gesture.y=clip(lift*1.76-.77,-1,1)*(1-back);
   pet.update(clock,settings.quality?1:2,{
     lake:true,busy:true,exhibit:signal,gesture,
     yaw:.56*watch,lift:mix(lift,portrait?-.06:.38,back),
     close:{leap:.19*max(0,1-q*2)}
   });
   if(pet.signature==='call'&&phase>=.327&&phase-dt/duration<.327)life.cue('reply');
 }
 function closeView(){
   if(!canLook()||pending!==null||s.goal)return;
   portrait=!portrait;zoom=1;
   if(portrait){petTime=0;gesture.phase=0;}
 }
 function canLook(){return mode==='cat'||mode==='legend';}
 function camera(dt,aspect){
   const a=stops[here],f=a.display.get(tracked),tall=aspect<.91;
   const sway=settings.calm?0:sin(clock*.34);
   const speed=snap||settings.calm?1:1-exp(-dt*5.1);
   let fov=tall?70:57;
   if(portrait){
     // Move to the angler's side of the cat, maintaining the original
     // heading of the pane and a little room for ears at all three ages.
     const g=pet.form*.5,x=cos(a.yaw),z=sin(a.yaw),distance=.65+.064*g,back=.566+.052*g;
     eye.set(cat.x-distance*x-back*z,.181+.051*g,cat.z-distance*z+back*x);
     aim.set(cat.x+.02*x+.056*z,.249+.065*g,cat.z+.02*z-.056*x);
     fov=47+4.5*g+18*clip((1.12-aspect)/.64);
   }else if(mode==='fish'&&f){
     const p=point.copy(f.root.position);
     const x=clip(p.x,-a.width*.5+.78,a.width*.5-.78);
     const d=max(.55,2.55*f.scale*max(1,.86/aspect)+p.z);
     eye.copy(a.at(x+.16*sway,p.y+.16,d));aim.copy(f.point);fov=36;
   }else if(mode==='cat'&&here>=3){
     // Allow space under the mount for the seated cat, including on tall phones.
     const back=max(4.86,min(8.9,3.47/aspect));
     eye.set(a.x+.055*sway,tall?.91:.13,5.12-back);
     aim.set(a.x,tall?1.78:1.57,5.12);
     fov=max(innerHeight<=540||innerWidth<=825?56:49,Math.atan(2.54/(back*aspect))*360/PI);

   }else if(mode==='cat'){
     const offset=.09*sway;
     eye.copy(a.at(-.24+offset,tall?.12:.04,tall?3.61:3.49));
     aim.copy(a.at(tall?1.65:.12,.37+.033*sway,-.93));fov=tall?73:55;
   }else if(mode==='legend'){
     eye.set(.47*sway,1.48,4.91);
     aim.set(tall?1.23:0,1.33,-5.45);fov=tall?86:58;
   }else{
     const dx=sin(s.yaw),dz=-cos(s.yaw);
     // Shorten the boom before it reaches the glass, railings or corner lamps.
     const limit=(p,v,b)=>abs(v)<.0001?100:(b+Math.sign(v)*p)/abs(v);
     let boom=mode==='first'?0:max(0,min(4.38,limit(hero.x,dx,7.31),limit(hero.z,dz,4.95)));
     const corner=max(abs(hero.x-dx*boom)-6.39,0)*max(abs(hero.z-dz*boom)-3.52,0);
     if(corner>0)boom=max(0,min(boom,limit(hero.x,dx,6.39),limit(hero.z,dz,3.52)));
     const lift=clip((-tilt-.09)*3)*.84;
     eye.set(hero.x-dx*boom,(mode==='first'?1.53:1.78)+lift*boom,hero.z-dz*boom);
     const rise=tilt+(mode==='first'?.03:.014);
     aim.set(eye.x+dx*7,eye.y+rise*7,eye.z+dz*7);
   }
   // Interpolate the bearing rather than cutting the view through a side wall.
   const next=atan2(aim.x-eye.x,eye.z-aim.z);
   heading+=angle(next-heading)*speed;
   pitch=mix(pitch,atan2(aim.y-eye.y,hypot(aim.x-eye.x,aim.z-eye.z)),speed);
   focal=mix(focal,clip(fov/zoom,22,89),speed);
   cam.position.lerp(eye,speed);
   cam.rotation.set(pitch,-heading,0,'YXZ');
   cam.aspect=aspect;cam.fov=focal;cam.updateProjectionMatrix();cam.updateMatrixWorld();
   const near=hypot(hero.x-cam.position.x,hero.z-cam.position.z)<1.14;
   actors.h.visible=actors.humanShadow.visible=!(near||portrait||mode==='first'||mode==='fish'||mode==='cat');
   if(mode==='fish')actors.catShadow.visible=actors.k.visible=pet.root.visible=false;
   snap=false;
 }
 function draw(dt,aspect){
   if(document.hidden)return;
   clock+=dt;age+=dt;
   if(dirty){dirty=false;shoals.sync();}
   if(mode==='fish'&&!stops[here].display.has(tracked)||mode==='legend'&&!shoals.dragon)walk();
   shoals.update(clock,dt,settings.quality);
   exhibit(stops[here],dt);advance(dt);
   gazeAt(stops[here],dt);camera(dt,aspect);
   hall.update(clock,dt,settings.quality,cam);
   wall.update(settings.calm?0:clock);
   post.interior(scene,cam);
   life.gallery(true,clock,manager.visible?0:hero.speed,s.yaw);
   updateHUD();
   transition=min(1,transition+dt/(settings.calm?.09:leaving?.36:.77));
   $('gaShade').style.opacity=leaving?transition:1-ease(transition);
   if(leaving&&transition===1)restore();
 }
 function trigger(x,y){
   if(bare){hide(false);return;}
   ray.setFromCamera({x:x/innerWidth*2-1,y:1-y/innerHeight*2},cam);
   if(portrait){closeView();return;}
   if(canLook()&&pet.root.visible){
     // Intercept a tap on the cat before testing the glass behind it.
     pet.head.getWorldPosition(point);
     if(ray.ray.distanceSqToPoint(point)<.039||
        ray.ray.distanceSqToPoint(point.set(cat.x,.147,cat.z))<.039){closeView();return;}
   }
   if(mode==='fish'){go(here);return;}
   for(const a of stops){
     if(!a.pick(ray.ray))continue;
     // Only catch fish actually behind the chosen pane.
     if(mode!=='legend'){
       let best,depth=Infinity;
       for(const f of a.display.values()){
         const p=ray.intersectObject(f.root,false)[0];
         if(p&&p.distance<depth){best=f;depth=p.distance;}
       }
       if(best){follow(a.index,best.r.id);return;}
     }
     if(mode==='cat'&&a.index===here)walk();else go(a.index);
     return;
   }
   if(ray.ray.intersectBox(stairs,point)){exit();return;}
   if(ray.ray.intersectPlane(floor,point)&&abs(point.x)<7.6&&abs(point.z)<5.25){
     const q=area.nearest(point.x,point.z,.86);
     if(q){stand();pending=null;s.walkTo(q.x,q.z);}
   }
 }
 const stairs=new T.Box3(V(-1.27,0,5.04),V(1.27,3.8,6.1));
 glass.onpointerdown=e=>{
   if(leaving||drag)return;
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,d:0};
   glass.setPointerCapture(e.pointerId);
 };
 glass.onpointermove=e=>{
   if(e.pointerId!==drag?.id)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   drag.x=e.clientX;drag.y=e.clientY;drag.d+=hypot(dx,dy);
   if(drag.d<5||mode==='fish')return;
   if(mode==='cat'||mode==='legend'||pending!==null){stand();pending=null;s.stop();}
   s.yaw+=dx*.0051/zoom;tilt=clip(tilt-dy*.003/zoom,-.51,.82);age=9;
 };
 glass.onpointerup=e=>{
   if(drag?.id!==e.pointerId)return;
   if(drag.d<6)trigger(e.clientX,e.clientY);drag=null;
 };
 glass.onlostpointercapture=()=>{drag=null;};
 glass.onwheel=e=>{e.preventDefault();zoom=clip(zoom*exp(-.0012*e.deltaY),.82,2.3);};
 glass.oncontextmenu=e=>e.preventDefault();
 const joystick=$('gaStick');
 function push(e){
   if(touch.id!==e.pointerId)return;
   const r=joystick.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;
   const l=max(.32*r.width,hypot(dx,dy));
   touch.x=dx/l;touch.y=-dy/l;
   joystick.firstChild.style.transform='translate('+touch.x*.32*r.width+'px,'+(-touch.y*.32*r.width)+'px)';
 }
 joystick.onpointerdown=e=>{joystick.setPointerCapture(e.pointerId);touch.id=e.pointerId;push(e);};
 joystick.onpointermove=push;joystick.onlostpointercapture=stopInputs;
 function audio(){toggle('audio');}
 $('gaAudio').append($('audio').querySelector('svg').cloneNode(true));$('gaAudio').onclick=audio;
 $('gaLook').onclick=look;$('gaStock').onclick=()=>{if(here<3)manager.open(here);};
 $('gaView').onclick=view;$('gaExit').onclick=exit;$('gaHide').onclick=()=>hide(true);
 $('gaPrev').onclick=()=>cycle(-1);$('gaNext').onclick=()=>cycle(1);
 $('gaRecall').onclick=recall;
 for(const b of buttons)b.onclick=()=>go(+b.dataset.go);
 function back(){
   if(manager.visible)manager.close();
   else if(bare)hide(false);
   else if(portrait)closeView();
   else if(mode!=='walk'||pending!==null||s.goal)walk();
   else exit();
 }
 dialog.oncancel=e=>{e.preventDefault();back();};
 window.addEventListener('keydown',e=>{
   if(!dialog.open)return;
   e.stopImmediatePropagation();if(leaving||e.altKey||e.metaKey||e.ctrlKey)return;
   if(manager.visible){manager.key(e);return;}
   const k=e.code;
   if(k==='Escape'){e.preventDefault();if(!e.repeat)back();return;}
   if(mode==='fish'&&(k==='ArrowLeft'||k==='ArrowRight')){
     e.preventDefault();if(!e.repeat)cycle(k==='ArrowLeft'?-1:1);return;
   }
   if(/^Key[WASD]$|^Arrow/.test(k)){e.preventDefault();keys.add(k);return;}
   if(e.repeat)return;
   if(k==='KeyM')audio();
   if(k==='KeyH')hide(!bare);
   if(k==='KeyR')go(3);
   if(k==='KeyB'&&here<3)manager.open(here);
   if(k==='KeyV')view();
   if(k==='KeyF')look();
   if(k==='KeyP')closeView();
   if(k==='KeyE'||k==='KeyQ')exit();
   if(/^Digit[12345]$/.test(k))go(+k.at(-1)-1);
   if(k==='Space'&&e.target===glass){e.preventDefault();walk();}
 },true);
 window.addEventListener('keyup',e=>keys.delete(e.code));
 window.addEventListener('blur',stopInputs);
 creel.changes.addEventListener('change',()=>{
   if(!scene)return;
   stamp='';pet.setForm(creel.form);
   if(dialog.open){shoals.sync();wall.sync();manager.refresh();}
   else dirty=true;
 });
 return {open,draw,get active(){return dialog.open;},get mode(){return mode;},get index(){return here;},
  get pet(){return pet;},get portrait(){return portrait;},get tanks(){return tanks;},get dragon(){return !!shoals?.dragon;},get camera(){return cam;}};
};
