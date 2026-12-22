'use strict';
// The terrace uses the two existing seats facing north on the cabin deck.
// The actual boat remains tied up where the angler last went ashore.
window.createTerraceMorning=function(env){
 const {scene,kit,post,land,flora,village,stroll,skiff,boat,cat,tender,life,settings,goal,creel}=env;
 const $=id=>document.getElementById(id),body=document.body;
 const panel=$('teaView'),glass=$('teaTouch'),veil=$('teaVeil');
 const T=THREE,cam=new T.PerspectiveCamera(60,1,.028,300);
 const {max,min,hypot,PI,sin,cos,exp,atan2}=Math;
 const clamp=(a,l=0,h=1)=>min(max(a,l),h),smooth=t=>clamp(t)**2*(3-2*clamp(t));
 const v=(...p)=>new T.Vector3(...p),head=v();
 const actor={mode:'walk',hero:{x:-7.3,z:1.76,speed:0},hideRower:false,paths:stroll.paths};
 const drinks=['珈琲','ミルクティー','緑茶','柚子はちみつ'];
 let group,cup,scenery,restore,leave,next,reset;
 let season=0,weather=0,drink=0,lens=0,sip=0,seconds=0,quiet=0,menu=false,change=null;
 let motion=0,dx=0,dy=0,x=0,y=0,zoom=1,scale=1,pointer=null,respond=0,turn=1.08;
 const timings={tilt:3.2,follow:4.8,groom:4.3,doze:6,yawn:3.9,nuzzle:3.32,pat:3.56,call:2.78};
 const seasonal=[['tilt','follow','groom','doze'],['follow','groom','tilt','yawn'],
    ['follow','tilt','doze','groom'],['tilt','doze','yawn','groom']];
 let action=null,lastAction=0,wait=0;
 let habitat,climate,shore,overlook=0,resting=0,dawn=false;
 function morningDrink({season,weather}){
   return weather===3?3:weather===2?1:weather===1?0:[2,0,1,3][season];
 }
 function setup(){
   if(group)return;
   group=new T.Group();group.name='朝のひととき';scene.add(group);
   scenery=env.getSeasons();
   shore=createTerraceShore(kit,group);
   visitors=createLakesideVisitors(env,group,wildInfo);
   // A tufted cushion brings even the kitten high enough to see over the rail.
   const stitch=kit.paint(1024,128,(c,w,h)=>{
     c.fillStyle='#9d3d31';c.fillRect(0,0,w,h);
     for(let i=0;i<h;i+=2){c.fillStyle=i%4?'#75332260':'#cb7a5444';c.fillRect(0,i,w,1);}
     for(let i=0;i<w;i+=3){c.fillStyle='#38130830';c.fillRect(i,0,1,h);}
     c.strokeStyle='#f0bc68';c.lineWidth=2;
     for(let i=0;i<w;i+=64){
       c.beginPath();c.moveTo(i,64);c.lineTo(i+32,34);c.lineTo(i+64,64);c.lineTo(i+32,94);c.closePath();c.stroke();
       c.beginPath();c.arc(i+32,64,5,0,2*PI);c.fillStyle='#efbb6e';c.fill();
     }
     for(const y of [18,24,103,109])c.fillRect(0,y,w,2);
   });
   const lining=new T.MeshStandardMaterial({map:stitch,roughness:.88});
   const pillow=new T.Group();pillow.position.set(-8.24,.962,1.693);
   const round=new T.Mesh(new T.LatheGeometry([[0,0],[.173,.001],[.209,.008],[.225,.023],[.231,.05],[.232,.071],[.225,.095],[.212,.112],[.187,.118],[.09,.119],[0,.118]].map(pt=>new T.Vector2(...pt)),64),lining);
   pillow.add(round);
   const cord=new T.MeshStandardMaterial({color:0xe0a64d});
   for(const h of [.024,.096]){
     const seam=new T.Mesh(new T.TorusGeometry(.226,.003,6,60),cord);seam.rotation.x=-PI/2;seam.position.y=h;pillow.add(seam);
   }
   kit.batch(pillow);group.add(pillow);
   cup=createMorningCup(kit);group.add(cup.root);
   const shade=new T.Mesh(new T.PlaneGeometry(.69,.57),new T.MeshBasicMaterial({
     transparent:true,depthWrite:false,map:kit.halo,color:0x311200,opacity:.75}));
   shade.position.set(-8.24,1.083,1.693);shade.rotation.x=-PI/2;group.add(shade);
   // Lacquered tea tray with a turned rim, gilt inlay and braided coaster.
   const tray=new T.Group();tray.position.set(-6.566,1.075,1.725);
   const gold=new T.MeshStandardMaterial({color:0xffcb78,metalness:.47,roughness:.38});
   const lacquer=kit.wood(0x71351c);
   function put(geo,material,x,y,z){
     const o=new T.Mesh(geo,material);o.position.set(x,y,z);tray.add(o);return o;
   }
   put(new T.CylinderGeometry(.259,.241,.021,72),lacquer,0,.011,0);
   for(const r of [.256,.233,.184])put(new T.TorusGeometry(r,.0037,8,72),gold,0,.023,0).rotation.x=PI/2;
   for(let i=0;i<24;i++){
     const a=i*PI/12;
     put(new T.OctahedronGeometry(.011),gold,.208*cos(a),.022,.208*sin(a)).scale.y=.19;
   }
   const mat=new T.MeshStandardMaterial({color:0x176569,roughness:.82});
   put(new T.CylinderGeometry(.095,.098,.008,50),mat,-.089,.026,-.029);
   put(new T.TorusGeometry(.086,.002,6,54),gold,-.089,.031,-.029).rotation.x=-PI/2;
   // A small bottle with a few sprays of field flowers.
   const glaze=new T.MeshStandardMaterial({color:0x277d80,roughness:.27});
   const vase=new T.LatheGeometry([[0,0],[.042,0],[.066,.035],[.06,.073],[.022,.113],[.02,.145],[.025,.149],[.017,.15],[.014,.144],[.016,.116]].map(p=>new T.Vector2(...p)),32);
   put(vase,glaze,.107,.024,.068);put(new T.TorusGeometry(.021,.003,6,32),gold,.107,.171,.068).rotation.x=PI/2;
   const stem=new T.MeshStandardMaterial({color:0x547532});
   const petal=[0xffe098,0xffac91,0xfff3db].map(color=>new T.MeshStandardMaterial({color}));
   for(let i=0;i<9;i++){
     const a=i*2.39,u=.108+.107*sin(a),w=.068+.086*cos(a),h=.294+.048*sin(i*3.47);
     put(new T.TubeGeometry(new T.CatmullRomCurve3([v(.107,.153,.068),v(.108,.183,.069),v(u,h,w)]),7,.002,5),stem,0,0,0);
     for(let k=0;k<5;k++){
       const q=2*PI*k/5;
       const leaf=put(new T.SphereGeometry(.011,9,6),petal[i%3],u+.013*sin(q),h+.004*cos(a+q),w+.013*cos(q));
       leaf.rotation.set(.58,q,.25,'YXZ');leaf.scale.set(.81,.48,1.4);
     }
     put(new T.SphereGeometry(.007,8,6),gold,u,h+.006,w);
   }
   kit.batch(tray);group.add(tray);
 }
 // Remember the journey, but always serve a drink for the current lake.
 function beginDay(today){habitat=today?.habitat;}
 function syncSky(){
   const sky=window.lakeClimate?.current()??env.calendar;
   const time=dawn?0:sky.time;
   if(climate&&season===sky.season&&weather===sky.weather&&climate.time===time)return;
   ({season,weather}=sky);
   // The visitors share this object. Keep an animal already on the rail
   // in its current pose while its plumage and the water change with the sky.
   climate??={habitat,dawn};
   Object.assign(climate,{season,weather,time});
   const title=time===0?'朝のひととき':'テラスでひと休み';
   panel.querySelector('h2').textContent=title;panel.setAttribute('aria-label',title);
   $('teaClimate').textContent=lakeCycle.describe(climate);
 }
 function open(callback,watch=false,afterSleep=null){
   if(leave)return;
   setup();leave=callback;
   const root=cat.root,mount=root.parent,visible=root.visible,pad=cat.pad.visible;
   const position=root.position.clone(),rotation=root.quaternion.clone(),scale=root.scale.clone();
   const hide=[goal,stroll.ramp,...Object.values(stroll.actors),scene.getObjectByName('テラスの湯呑み')].filter(o=>o?.visible);
   restore=()=>{
     mount.add(root);root.position.copy(position);root.quaternion.copy(rotation);root.scale.copy(scale);
     root.visible=visible;cat.pad.visible=pad;
     for(const item of hide)item.visible=true;
   };
   for(const item of hide)item.visible=false;
   stroll.clearSight();
   group.visible=true;group.add(root);
   root.visible=true;root.position.set(-8.24,1.084,1.693);
   root.scale.setScalar(.0126);cat.pad.visible=true;
   motion=1;reset=true;change=null;next=null;seconds=quiet=sip=0;
   turn=1.19;action=null;lastAction=0;wait=1.26;respond=2.14;
   dawn=!!afterSleep||!window.lakeClimate;
   if(window.lakeClimate)habitat=afterSleep?.habitat;
   climate=null;syncSky();
   drink=morningDrink(climate);
   $('teaOrigin').textContent=habitat?habitat+'から帰った翌朝':'釣り小屋のテラス';
   token++;sceneTime=0;called=0;request=false;kept.clear();
   const watching=watch||creel.visitorDemo;
   switchLens(watching?2:0);
   visitors.begin(climate,watching);
   body.classList.add('onDeck');panel.hidden=false;
   veil.style.opacity=1;reveal();paint();focus();
 }
 function end(){
   const callback=leave;leave=null;
   visitors.clear();env.quiet.glimmer.visible=false;emptyPrint();token++;flipCamera(false);
   restore();restore=null;group.visible=false;
   scenery.clear();life.morning(-1);life.purr(0);env.restoreLight();
   panel.hidden=true;body.classList.remove('onDeck');pointer=null;
   callback(next);
 }
 function switchLens(which){
   lens=which;dx=x=dy=y=0;scale=zoom=1;
   resting=0;overlook=lens===2?1:0;
 }
 function look(t,dt,aspect){
   cam.aspect=aspect;
   const tall=smooth((1.25-aspect)/.76),age=cat.form*.5;
   const a=1-exp(-dt*9);
   dx+=(x-dx)*a;dy+=(y-dy)*a;scale+=(zoom-scale)*a;
   let yaw=0,pitch=0,fov;
   if(lens===1){
     cam.position.set(-7.37+.094*age,1.638+.054*age,1.423);
     yaw=-1.893;pitch=-.36+.12*age;
     fov=44+10*age+22*tall;
   }else{
     // The two seated views share an eye line. Lower the cup to look
     // over the lake, and ease into a wider composition as a guest arrives.
     const gaze=visitors.gaze*tall,k=smooth(overlook);
     cam.position.set(-7.189+.14*gaze,1.814+.12*tall+.12*gaze,2.328+.125*gaze);
     cam.position.lerp(head.set(-7.29-.35*tall,1.819+.09*age,2.337),k);
     yaw=-.472-.385*tall+.142*gaze;pitch=-.215-.027*tall-.065*gaze;
     fov=60+tall*16+12*gaze;
     yaw+=(-.34-.247*tall-yaw)*k;pitch+=(-.121-.035*tall-pitch)*k;
     fov+=(58+16*tall-fov)*k;
     const blend=k*visitors.gaze;
     if(blend>0){
       head.copy(cam.position);
       const wide=visitors.aim(cam,tall,age);
       cam.position.lerp(head,1-blend);
       yaw+=(wide.yaw-yaw)*blend;pitch+=(wide.pitch-pitch)*blend;fov+=(wide.fov-fov)*blend;
     }
   }
   const sway=settings.calm?0:1;
   cam.position.y+=.004*sin(t*1.93)*sway;
   cam.rotation.set(pitch+dy+.003*sin(t*.87)*sway,-yaw-dx,0,'YXZ');
   cam.fov=fov/scale;
   cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
 }
 function gesture(kind,answer=false){
   const duration=timings[kind];
   action={kind,time:0,duration:answer?min(3.05,duration):duration,weight:0,phase:0};
 }
 function pose(t,dt){
   if(cat.form!==creel.form)cat.setForm(creel.form);
   called=max(0,called-dt);
   // Finish the reply to a tap before turning back towards a guest.
   const watch=visitors.gaze*(1-smooth(called/.62));
   if(watch>.38){action=null;wait=1.42;}else if(action){
     const u=action.phase=clamp((action.time+=dt)/action.duration);
     action.weight=smooth(u/.2)*smooth((1-u)/.23)*(1-smooth(watch/.38));
     action.x=.74*sin(u*5.1);action.y=.49*cos(u*3.1);
     if(u===1){action=null;wait=2.3;}
   }else if(!watch&&(wait-=dt)<=0){
     const order=seasonal[season],i=lastAction++%(order.length+1);
     gesture(i?order[i-1]:cat.signature);
   }
   respond=max(0,respond-dt);
   const curiosity=max(smooth(respond),sip?sin(PI*sip):0);
   const attention=max(curiosity,lens===1?.91:(.5+.45*cos(seconds*.82))*(1-.95*smooth(overlook)));
   // From the left chair, look out over the water, then back to the angler.
   const bearing=lens===1?1.86:1.08;
   const normal=2.91+(bearing-2.91)*attention,point=visitors.point;
   const sight=clamp(PI-atan2(point.x+8.24,1.693-point.z),1.44,3.65);
   const face=normal+(sight-normal)*watch;
   turn+=(face-turn)*(1-exp(-dt*3.5));
   const close=action?.kind==='doze'?action.weight:0;
   cat.root.rotation.y=2.105+(.08+watch*.55+overlook*.36*(1-watch))*(turn-2.1);
   cat.update(t,settings.quality?1:2,{
     lake:!settings.calm,busy:watch>.001,
     yaw:turn-cat.root.rotation.y+.043*sin(1.07*t),lift:(.013+.29*attention+.17*curiosity-.09*cat.form)*(1-watch)+watch*(visitors.bird?.078-.095*cat.form:-.238),
     gesture:watch>.38?visitors.pose:action,close:{rest:close}
   });
   env.quiet.flight(cam,cam.aspect,action);
   life.purr(max(.56*close,.51*curiosity,action?.kind==='nuzzle'?.69*action.weight:0,visitors.pose?.kind==='greet'?.6*visitors.pose.weight:0));
 }
 function draw(t,dt,aspect){
   if(env.memories.open||document.hidden)return;
   if(!sceneTime)sceneTime=t;
   const lensDelta=dt;
   if(frozen)dt=0;
   sceneTime+=dt;t=sceneTime;
   seconds+=dt;quiet+=dt;
   if(next){
     motion=clamp(motion+dt*2.02);if(motion===1){end();return;}
   }else if(change){
     motion=clamp(motion+lensDelta*5.2);
     if(motion===1){change();change=null;paint();}
   }else motion=max(0,motion-lensDelta*(seconds<1?1.48:3.7));
   veil.style.opacity=smooth(motion);
   if(sip>0){
     sip+=dt/3.8;
     if(sip>=1){
       sip=0;paint();
       if(lens===0&&!settings.calm&&!shooting&&!menu&&panel.classList.contains('dim'))resting=9;
     }
   }
   if(!shooting){
     resting=max(0,resting-dt);
     const out=!sip&&(lens===2||resting>0);
     overlook=settings.calm?+out:clamp(overlook+(out?dt/(lens===2?1.44:2.45):-dt/(sip?.85:1.6)));
   }
   if(!menu&&!shooting&&!panel.querySelector(':focus-visible')&&quiet>4.9)panel.classList.add('dim');
   // Pausing a pose does not pause the shared lake clock.
   syncSky();
   const wet=weather===2;
   life.waterfront(actor.hero,climate.time,weather,season);
   const night=post.lighting(t,reset?4:dt,climate.time,wet,season,weather,undefined,undefined,dawn);reset=false;
   post.companionLight(cat.light);
   land(t,night,wet,actor.hero,0,null,season);flora(t,night);village(t,night,0);
   const bob=.023*sin(t*2.07)+.012*cos(t*3.04);
   tender.root.position.set(12.94,bob*.85,-2.34);tender.update(t,0,0,night,true,1);
   skiff.root.position.set(boat.x,bob,boat.z);skiff.root.rotation.set(.01*sin(t*1.9),-boat.heading,.018*sin(t*1.33),'YXZ');
   skiff.update(t,0,0,night,true,1);
   visitors.advance(t,dt,season,weather,frozen,lens===2);
   look(t,lensDelta,aspect);pose(t,dt);
   if(lens!==1){
     const lower=visitors.gaze*(visitors.bird?.043:.086)+.6*smooth(overlook);
     cup.update(t,cam,drink,sip,settings.calm,overlook<.995,lower,climate);
   }
   else{
     cup.place(t,drink,settings.calm,climate);
     cup.root.position.set(-6.655,1.106,1.696);cup.root.rotation.y=PI+.27;
   }
   scenery.apply(season,t,cam,settings.quality,settings.calm,weather);
   shore.update(t,dt,cam,climate,settings);
   life.update(t,dt,boat,night,wet,actor);
   life.morning(season,weather,drink,sip,climate.time);
   post.draw(cam,boat,0,null,lens===1?.55:0);
   expose(t);
 }
 // The visitor, photo and album controls share one camera. Freezing a pose
 // leaves the lens live, so a player can still reframe and zoom.
 let visitors,shooting=false,frozen=false,request=false,sceneTime=0,token=0;
 const kept=new Set();
 let notified=0;
 let latest='',printTimer,printUrl='',called=0;
 function wildInfo(){
   const label=$('wildMark'),kind=visitors.kind;
   label.hidden=!kind;
   if(!kind)return;
   label.querySelector('span').textContent=visitors.table[kind][0];
   label.querySelector('strong').hidden=!(visitors.meeting?.number>1);
   if(notified!==visitors.serial&&!menu&&!shooting&&seconds>1&&!sip&&!resting)reveal();
   notified=visitors.serial;
 }
 function emptyPrint(){
   clearTimeout(printTimer);latest='';$('wildPrint').hidden=true;
   if(printUrl)URL.revokeObjectURL(printUrl);
   printUrl='';
 }
 function print(message,id='',thumb){
   emptyPrint();latest=id;
   const button=$('wildPrint'),img=button.querySelector('img');
   img.hidden=!thumb;
   if(thumb)img.src=printUrl=URL.createObjectURL(thumb);
   button.querySelector('span').textContent=message;
   button.hidden=false;printTimer=setTimeout(emptyPrint,3300);
 }
 function flipCamera(on){
   tray();emptyPrint();shooting=on;
   panel.classList.toggle('photograph',on);$('fieldCamera').hidden=!on;
   $('fieldGrid').hidden=!on||$('fieldGridBtn').getAttribute('aria-pressed')!=='true';
   if(!on){freeze(false);zoom=1;}
 }
 function freeze(on){
   frozen=on;press($('fieldFreeze'),on);
   $('fieldFreeze').querySelector('use').setAttribute('href',on?'#i-playseason':'#i-pauseseason');
   $('fieldFreeze').querySelector('span').textContent=on?'再生':'止める';
   $('fieldFreeze').title=on?'動きを再開（Space）':'動きを止める（Space）';
   focus();
 }
 function book(id=''){
   if(next)return;
   emptyPrint();tray();
   env.memories.openTerrace(id);
 }
 function shutter(){
   if(next||change||request)return;
   tray();request=true;
 }
 function expose(t){
   const m=env.memories,manual=request;
   if(!manual&&(!visitors.pose||!m.available||menu||shooting||sip||called>0))return;
   if(motion>0||change||next||document.hidden||m.open||m.busy)return;
   const frame=visitors.frame(cam);
   if(!manual&&!frame.auto)return;
   request=false;
   if(m.full){if(!manual)visitors.mark();print('アルバムがいっぱいです');return;}
   const kind=frame.seen?visitors.kind:null;
   const [name,title,caption]=visitors.table[kind]||['','',''];
   const meet=kind?visitors.confirm():null;
   const time=climate.time,period=lakeCycle.times[time];
   const key=[meet?.id,meet?.number>1?'again':'first',season,weather,time].join('|');
   if(!manual&&kept.has(key))return;
   const result=m.terrace({manual,kind:'visitor',visitor:kind,visitorName:name,season,weather,time,
     fireMorning:climate.habitat?{habitat:climate.habitat}:null,
     wildId:meet?.id,visitNumber:meet?.number,
     title:manual?(name||'テラス')+'の'+period:title,
     caption:manual?(frame.together?'となりの猫と、'+name+'を眺めた'+period+'。':name?'湖畔で出会った'+name+'を、一枚。':lakeCycle.seasons[season]+'の'+period+'。テラスから眺めた、いつもの景色。'):caption},t);
   if(!result)return;
   if(!manual)visitors.mark();
   else $('wildFlash').animate([{opacity:.35},{opacity:0}],{duration:300});
   const current=token;
   result.then(r=>{
     if(token!==current||!leave)return;
     if(!manual&&r.saved)kept.add(key);
     if(m.open)return;
     if(r.saved)print((manual?'自由撮影':'何気ない思い出')+'　'+r.title,r.id,r.thumb);
     else if(r.reason!=='duplicate')print(r.reason==='full'?'アルバムがいっぱいです':'写真を保存できませんでした');
   });
 }
 $('wildCamera').onclick=()=>flipCamera(true);
 $('fieldClose').onclick=()=>flipCamera(false);
 $('wildAlbum').onclick=$('fieldAlbum').onclick=()=>book();
 $('wildPrint').onclick=()=>book(latest);
 $('fieldFreeze').onclick=()=>freeze(!frozen);
 $('fieldSnap').onclick=shutter;
 $('fieldGridBtn').onclick=()=>{
   const grid=$('fieldGrid');grid.hidden=!grid.hidden;
   press($('fieldGridBtn'),!grid.hidden);focus();
 };
 $('fieldZoomIn').onclick=()=>{zoom=min(3.25,zoom*1.2);focus();};
 $('fieldZoomOut').onclick=()=>{zoom=max(.83,zoom/1.2);focus();};
 $('album').addEventListener('close',()=>{if(leave){reveal();focus();}});
 const press=(b,on)=>b.setAttribute('aria-pressed',String(on));
 function focus(){panel.focus({preventScroll:true});}
 let sceneryOnly=false;
 function reveal(){quiet=0;resting=0;sceneryOnly=false;panel.classList.remove('dim');}
 function tray(open=false){
   menu=open;reveal();
   $('teaDest').hidden=!menu;
   $('teaLeave').setAttribute('aria-expanded',String(menu));
   if(menu)$('teaDest').querySelector('button').focus({preventScroll:true});else focus();
 }
 function paint(){
   for(const b of $('teaLenses').children)press(b,+b.dataset.lens===lens);
   press($('teaSound'),settings.audio);
   $('teaSound').querySelector('use').setAttribute('href',settings.audio?'#i-onseason':'#i-offseason');
   $('teaSip').disabled=!!sip;
   $('teaSip').querySelector('span').textContent=sip?'ひと休み…':drinks[drink]+'を飲む';
 }
 function cut(fn){
   emptyPrint();tray();if(next)return;
   change=fn;motion=0;
 }
 function chooseView(which){
   if(lens!==1&&which!==1&&!change&&!next){
     tray();lens=which;x=y=0;zoom=1;paint();return;
   }
   cut(()=>{switchLens(which);sip=0;if(which===1)respond=3;});
 }
 function taste(){
   if(next||sip||change)return;
   tray();
   const start=()=>{sip=.00001;respond=2.43;panel.classList.add('dim');paint();};
   if(lens!==1){x=y=0;zoom=1;start();}
   else cut(()=>{switchLens(0);start();});
 }
 function sound(){env.toggle('audio');reveal();paint();focus();}
 function hide(){
   const was=panel.classList.contains('dim');tray();panel.classList.toggle('dim',!was);
   sceneryOnly=!was;
 }
 $('teaLeave').onclick=()=>tray(!menu);
 for(const b of panel.querySelectorAll('[data-lens]'))b.onclick=()=>chooseView(+b.dataset.lens);
 for(const b of panel.querySelectorAll('[data-way]'))b.onclick=()=>{
   tray();next=b.dataset.way;change=null;panel.classList.add('dim');
 };
 $('teaSound').onclick=sound;$('teaHide').onclick=hide;$('teaSip').onclick=taste;
 function call(){
   gesture(cat.signature,true);called=action.duration+.16;respond=called+.8;reveal();
 }
 function keys(e){
   if(e.code==='Tab'){reveal();return;}
   if(e.target.closest?.('button')&&['Enter','Space'].includes(e.code))return;
   e.preventDefault();if(e.repeat||next)return;
   const k=e.code;
   if(k==='KeyI'){book();return;}
   if(k==='KeyF'){shutter();return;}
   if(k==='KeyZ'){flipCamera(!shooting);return;}
   if(shooting){
     if(k==='Escape')flipCamera(false);
     if(k==='Space')freeze(!frozen);
     if(k==='KeyM')sound();
     if(k==='Equal')$('fieldZoomIn').click();
     if(k==='Minus')$('fieldZoomOut').click();
     return;
   }
   if(k==='KeyH'){hide();return;}
   reveal();
   if(k==='Escape')tray(!menu);
   else if(k==='KeyM')sound();
   else if(k==='Space')taste();
   else if(k==='KeyP')call();
   else if(/^Digit[1-3]$/.test(k))chooseView(+k.slice(-1)-1);
   else if(k==='KeyV')chooseView((lens+1)%3);
 }
 panel.addEventListener('pointermove',()=>{if(!sip&&!next)reveal();});
 panel.addEventListener('focusin',reveal);
 glass.onpointerdown=e=>{
   if(pointer||e.button!==0||next)return;
   const blocked=!!menu||panel.classList.contains('dim');
   tray();glass.setPointerCapture(e.pointerId);
   pointer={id:e.pointerId,x:e.clientX,y:e.clientY,pan:x,tilt:y,blocked};
 };
 glass.onpointermove=e=>{
   if(e.pointerId!==pointer?.id)return;
   const u=(e.clientX-pointer.x)/innerWidth,w=(e.clientY-pointer.y)/innerHeight;
   if(hypot(u,w)<.008)return;
   pointer.blocked=true;
   const span=shooting?1.52:[.49,.21,1.29][lens];
   x=clamp(pointer.pan-u*1.45,-span,span);y=clamp(pointer.tilt+w*.85,shooting?-.64:-.21,shooting?.63:.21);
 };
 glass.onpointerup=e=>{
   if(pointer?.id!==e.pointerId)return;
   if(!pointer.blocked&&!shooting){
     cat.head.getWorldPosition(head);head.project(cam);
     if(head.z<1&&hypot((head.x+1)*innerWidth/2-e.clientX,(1-head.y)*innerHeight/2-e.clientY)<max(53,innerHeight*(lens===1?.36:.16)))call();
     else if(lens===0&&e.clientX>.57*innerWidth&&e.clientY>.52*innerHeight)taste();
   }
   pointer=null;
 };
 glass.onlostpointercapture=()=>{pointer=null;};
 glass.ondblclick=()=>{x=y=0;zoom=1;};
 glass.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*exp(-e.deltaY*.001),.83,shooting?3.25:1.54);};
 return {open,beginDay,draw,keys,get visitors(){return visitors;},get active(){return !!leave;},get season(){return season;},get weather(){return weather;},
   get habitat(){return habitat;},get overlook(){return overlook;},
   get watchingCat(){return !sceneryOnly&&!shooting&&!menu&&!change&&!next&&!sip&&!motion&&lens!==2&&overlook<.3&&!visitors.gaze;},
   get drink(){return drink;},get sip(){return sip;},get lens(){return lens;},get camera(){return cam;}};
};
