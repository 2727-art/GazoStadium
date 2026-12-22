'use strict';
(async () => {
 const $=id=>document.getElementById(id);
 const canvas=$('lake'),panel=$('panel');
 let params=new URLSearchParams(),debug=false;
 // @preview-only
 params=new URLSearchParams(location.search);debug=params.has('debug');
 // @end-preview
 function fail(error){
   console.error(error);
   $('loading').style.display='flex';
   $('loading').querySelector('small').textContent='描画を開始できませんでした。WebGL 2 が使えるブラウザで再読み込みしてください。';
 }
 // @preview-only
 // The ordinary lake and the linked trial both start at the town pier.
 // The older self-contained showcases have no access to either inventory.
 function checkPassage(){
   if(createCreel.preview)return true;
   const note=$('loading').querySelector('small');
   if(location.protocol==='file:'){
     note.textContent='街から出航するには、展開したフォルダの '+(lakeLink.trial?'link-demo.cmd':'start.cmd')+' を開いてください。';
     return false;
   }
   try{
     if(lakeLink.afloat())return true;
     if(lakeLink.canChoose()&&lakeLink.read().quest?.boat){
       location.replace('./quest/?meet'+(lakeLink.trial?'&'+lakeLink.demoQuery:''));
       return false;
     }
   }catch{
     note.textContent='保存先が開けません。ブラウザの保存設定をご確認ください。';return false;
   }
   location.replace('./quest/'+(lakeLink.trial?'?'+lakeLink.demoQuery:''));return false;
 }
 // @end-preview
 if(window.lakeCloud){
   if(!await lakeCloud.connect())return;
   window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
 }else{
   let offline=false;
   // @preview-only
   offline=!/^\/quest\/lake\//.test(location.pathname)&&checkPassage();
   window.addEventListener('pageshow',e=>{if(e.persisted)checkPassage();});
   if(!createCreel.preview)window.addEventListener('storage',e=>{
     if(e.key===lakeLink.coatKey||e.key===lakeLink.choiceKey||e.key===null)checkPassage();
   });
   // @end-preview
   if(!offline)return;
 }
 try{init();}catch(error){fail(error);}
 function init(){
 const T=THREE,{PI,abs,sin,cos,min,max,exp,hypot,tan,atan2}=Math;
 const clamp=(x,a,b)=>min(b,max(x,a));
 const ease=x=>x*x*(3-2*x);
 const angle=x=>atan2(sin(x),cos(x));
 const kit=makeKit();
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
 if(!gl)throw Error('WebGL 2 unavailable');
 const renderer=new T.WebGLRenderer({canvas,context:gl});
 lakeDetail.init(renderer);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(64,1,.044,300);
 const post=createLakeRenderer(renderer,scene,kit);
 const landscape=lakeWorld.build(scene,kit),village=createVillage(scene,kit),flora=createFlora(scene,kit,lakeWorld.ground);
 const skiff=createSkiff(kit),tender=createSkiff(kit,true),cat=createKitten(kit);
 skiff.root.add(cat.root);scene.add(skiff.root,tender.root);
 const life=createLakeLife(scene,kit,post,cat);
 const wake=createSkiffWake(scene,kit,post);
 const hollow=createHollow(scene,kit,lakeWorld,post,life);
 const strait=createStrait(scene,kit,lakeWorld);
 const eddy={walls:createEddyWalls(scene,kit,lakeWorld),spray:createEddySpray(scene,kit,lakeWorld),giant:createEddyGiant(scene,kit,lakeWorld)};
 const blue=createBlue(scene,kit,lakeWorld,post,life);
 const chart=createChart($('mini'),$('scale'),lakeWorld);
 const pilot=createPilot(lakeWorld,notify),boat=pilot.boat;
 const stroll=createStroll(scene,kit,pilot,notify,changeMode);
 const onTouch=matchMedia('(pointer:coarse)').matches;
 const settings={rain:false,audio:false,quality:onTouch,calm:matchMedia('(prefers-reduced-motion:reduce)').matches};
 const receiver=createBoatRadio(skiff,kit);
 const radio=createLakeRadio(receiver,()=>{if(!settings.audio)toggle('audio');});
 const mixer=createLakeMixer(radio,()=>toggle('audio'));
 function setSound(on,temporary=false){
   const output=life.sound(on);
   mixer.sound(output);
   radio.sound(output,temporary);
 }
 const beach=createBeach(scene,kit,lakeWorld,post,life);
 const cove=createReedCove(scene,kit,lakeWorld,post,life);
 function land(t,night,wet,focus,passage,pose,season=1,tip=null,viewYaw=yaw){
   landscape(t,night,wet,focus,passage,pose);
   const head=scene.userData.serpent;
   if(head&&passage>0&&!pose)life.waterContact('shadow.mp3',head.x,head.z,head.power);
   cove.update(t,focus,night,settings.quality,season,tip,wet);
   beach.update(t,focus,night,settings.quality,season,tip);
   eddy.walls.update(t,focus,night,settings.quality,season);
   eddy.giant.update(t,focus,night,settings.quality,season,viewYaw);
   const giant=eddy.giant.gazeTarget;
   if(giant)life.waterContact('pass.mp3',giant.point.x,giant.point.z);
   eddy.spray.update(t,focus,night,settings.quality,season);
   blue.update(t,focus,night,settings.quality,season,viewYaw);
   strait.update(t,focus,night,settings.quality,season);
   hollow.update(t,focus,night,settings.quality,season,tip);
 }
 const timeLabels=['朝','昼','夕暮れ','夜'];
 const state={time:2,fp:false,progress:0,yaw:0,pitch:-.12,mapYaw:3.03,mapPitch: .89,zoom:1,fovZoom:1};
 let aspect=1,t=0,yaw=0,lastUI=-1,toast,resetLights=false,clearance=0;
 const speedKeys=new Set(),stick={x:0,y:0,id:null};
 const rays=new T.Raycaster(),surface=new T.Plane(new T.Vector3(0,1,0),0);
 const point=new T.Vector3();
 const goal=new T.Group();
 for(let i=0;i<2;i++){
   const ring=new T.Mesh(new T.RingGeometry(.41,.45,48),new T.MeshBasicMaterial({color:0xffde89,side:T.DoubleSide,transparent:true,depthWrite:false}));
   ring.rotation.x=-PI/2;goal.add(ring);
 }
 scene.add(goal);
 const visit=createCabinVisit(scene,kit,post,stroll,boat,goal,notify,release,changeMode);
 const creel=createCreel(visit,notify,toAquarium,id=>friend.offer(id));
 const calendar=createFishingCalendar({state,settings,setTime,release,creel,pressed:(k,v)=>pressed(k,v)});
 const shoals=createFishingShoals(scene,kit,lakeWorld,boat,stroll,calendar,cat);
 const line=createAngling(scene,kit,post,life,boat,stroll,creel,notify,seekDragon,shoals);
 installTownReturn(creel,line);
 const rods=createRodRack({kit,renderer,creel,life,onChange:line.equip});
 line.equip(rods.current);
 creel.changes.addEventListener('change',()=>{line.equip(rods.current);line.syncCatch();});
 function openRods(){
   if(!line.active||line.quiet||!['ready','miss','catch'].includes(line.stage)||document.querySelector('dialog[open]'))return;
   release();rods.open();
 }
 $('rodOpen').onclick=openRods;
 $('hookLeft').onclick=()=>line.hook(-1);
 $('hookRight').onclick=()=>line.hook(1);
 calendar.bind(line,shoals);
 const friend=createFriend(kit,renderer,post,creel,line,life,release,notify,cat,settings);
 const petting=createPetting(scene,kit,cat,skiff,line,life,settings,creel.petDemo);
 const quiet=createLakesideTime(scene,kit,line,boat,cat,petting,life,settings,creel,release);
 const story=createCatStory(cat,creel,settings);
 let allSeasons;
 const getSeasons=()=>allSeasons??=createSeasons(scene,kit);
 const memories=createMemories(canvas,line,cat,petting,creel,release,quiet,calendar,visit,notify);
 // Prepare a walkable sample through the same landing and cabin doorway.
 function demoCabin(){
   preset(9);
   const quick={...settings,calm:true,quality:true};
   for(let i=0;i<340&&(!visit.inside||visit.transition||stroll.goal);i++)
     visit.tick(t,.06,0,0,quick);
   lastUI=-1;
 }
 let trip='',reeling=null;
 const landings=createCampLandings();
 const journey=createPlaceJourney({scene,kit,pilot,stroll,visit,settings,view,notify,release,state,landings});
 const homeward=createHomecoming({boat,pilot,skiff,cat,stroll,visit,line,settings,life,state,notify,view,release,toggle,
   instant:home,changed:changeMode,prepare(){if(line.active)fishing(false);halt();},
   atFire:prepareCampReturn,leaveFire:restoreCalendar,
   sleep:fire=>goodnight.sleep(fire)});
 const morning=createTerraceMorning({scene,kit,post,quiet,land,flora,calendar,village,stroll,skiff,boat,cat,tender,life,settings,
   getSeasons,toggle,canvas,goal,creel,memories,restoreLight:()=>{resetLights=true;lastUI=-1;}});
 const goodnight=createGoodnight({morning,visit,stroll,life,settings,release,halt,changed:changeMode,notify,toggle,setTime,state,
   calendar,restoreCalendar,sail:()=>departFor('lower',{x:clamp(boat.x,-6,6),z:-15,heading:0}),
   available:()=>!homeward.active&&!journey.active&&!line.active&&!trip&&!rest.active&&!memories.open&&!friend.busy&&!document.querySelector('dialog[open]')});
 const campPlaces=createCampPlaces(creel.demo);
 const voyage=createCampVoyage({scene,kit,journey,landings,stroll,boat,creel,campPlaces,settings,life,
   arrive:(site,greet)=>market.visitCamp(site,false,greet)});
 const rest=createRestTime({campPlaces,landings,visitCamp:site=>market.visitCamp(site),departCamp:voyage.travel,
   depart:journey.start,returnHome:homeward.open,boat,stroll,visit,settings,creel,state,canvas,kit,scene,skiff,tender,cat,petting,
   quiet,life,post,goal,land,village,flora,halt,toggle,getSeasons,restoreLight:()=>{resetLights=true;lastUI=-1;},
   available:()=>!goodnight.active&&!homeward.active&&!journey.active&&!line.active&&!visit.transition&&!visit.pending&&!visit.amount&&!visit.watching&&!trip&&
     (stroll.mode==='boat'||stroll.mode==='walk')});
 function reflectForm(){
   const form=creel.form;
   cat.setForm(form);
   stroll.setForm(form);
   visit.setForm(form);
   canvas.dataset.cat=kittenGrowth.forms[form].name;
   canvas.dataset.coat=lakeLink.coats[cat.coatId];
 }
 reflectForm();
 creel.changes.addEventListener('change',reflectForm);
 const cushion=cat.root.position.clone(),restAngle=cat.root.rotation.y;
 let glance=-1.16;
 function companion(sailing,dt,paused){
   post.companionLight(cat.light);
   if(!visit.inside)stroll.catLight.copy(cat.light);
   const idlePose=life.idlePose(t,dt,sailing&&!paused&&!settings.calm&&!calendar.open&&(!line.active||line.stage==='ready'&&!line.quiet)&&
     !homeward.active&&!journey.active&&abs(boat.speed)<.08&&abs(boat.turn)<.05);
   if(line.active&&petting.draw(t,dt,camera,aspect,paused))return;
   const seat=line.seat,root=cat.root;
   if(seat){
     if(root.parent!==scene)scene.add(root);
     root.position.set(seat.x,seat.y+.009,seat.z);
     root.rotation.y=PI-line.spot.yaw-1.29;
   }else if(root.parent!==skiff.root){
     skiff.root.add(root);root.position.copy(cushion);root.rotation.y=restAngle;
   }
   root.visible=sailing||!!seat||!stroll.hideCat;
   if(!root.visible)return;
   if(homeward.active&&sailing){
     cat.update(t,settings.quality?1:2,homeward.watch());return;
   }
   const hooked=line.alert||['bite','fight','lift'].includes(line.stage);
   const look=hooked?1.29:line.stage==='catch'?-1.23:
     -.17-1.04*cos(1.07*t);
   glance+=(look-glance)*(1-exp(-dt*4.5));
   const g=line.gesture||idlePose;
   const glanceAtPlayer=glance+(-1.15-glance)*(g?.weight||0);
   let watch=line.active?{yaw:glanceAtPlayer,alert:line.alert,gesture:g,assist:line.quiet?null:line.assist,
     lift:line.stage==='catch'?.43:hooked?.11:.045+.33*(g?.weight||0)}:null;
   const shadow=scene.userData.serpent;
   const prey=line.dragonPose;
   if(sailing&&line.stage==='catch'&&prey?.salute>0&&prey.salute<1){
     watch.gesture={kind:'landed',phase:prey.salute};
   }
   if(line.active&&line.stage==='catch'&&line.celebrating>0&&line.celebrating<1){
     watch.gesture={kind:'landed',phase:line.celebrating};
   }
   if(sailing&&prey&&(hooked||line.stage==='release')){
     const bearing=angle(atan2(prey.x-boat.x,boat.z-prey.z)-boat.heading);
     watch={...watch,follow:.94,bearing:clamp(PI-restAngle-bearing,-1.2,1.39),
       trackHeight:clamp((prey.y-.4)*.14,0,.53),alert:line.alert||line.rush||line.stage==='lift'};
   }
   if(sailing&&shadow?.power>0&&!hooked&&line.stage!=='catch'&&line.stage!=='release'){
     const dx=shadow.x-boat.x,dz=boat.z-shadow.z;
     const toward=angle(atan2(dx,dz)-boat.heading);
     const follow=shadow.power*ease(clamp((16-hypot(dx,dz))/9,0,1))*(1-(g?.weight||0));
     if(follow>.001)watch={...watch,follow,bearing:clamp(PI-restAngle-toward,-1.22,1.36)};
   }
   const leap=sailing&&(!line.active||line.stage==='wait'||line.stage==='ready')&&!hooked&&(shoals.gaze||blue.leap.gazeTarget()||eddy.giant.gazeTarget);
   if(leap){
     const trout=leap.point;
     const toward=angle(atan2(trout.x-boat.x,boat.z-trout.z)-boat.heading);
     const follow=leap.weight*(1-(g?.weight||0))*ease(clamp((2.13-abs(toward))/.52,0,1));
     if(follow>.001)watch={...watch,follow,bearing:clamp(PI-restAngle-.35-toward,-1.22,1.5),
       trackHeight:.07+.132*max(-.75,trout.y)};
   }
   if((line.active||sailing)&&!settings.calm){
     watch={...watch,lake:true,angling:line.active,busy:hooked};
     if(idlePose)watch.gesture=idlePose;
   }
   const overhead=!line.active&&state.progress<.44;
   cat.update(t,overhead?(settings.quality?0:1):settings.quality?1:2,watch);
 }
 function anglerTitle(){
   if(!line.active)return;
   const prefix=document.createElement('span');
   prefix.textContent='水鏡の大水域　／　';
   $('place').querySelector('.kicker').replaceChildren(prefix,'釣り Lv.'+creel.angler.level);
 }
 creel.changes.addEventListener('change',anglerTitle);
 function fishing(on){
   release();trip='';
   if(!on){
     quiet.reset();petting.reset();line.close();lastUI=-1;
     canvas.style.cursor=stroll.mode==='boat'&&state.fp?'grab':'crosshair';
     return;
   }
   if(visit.inside||visit.transition||visit.pending||!line.eligible()){
     notify('船上、桟橋、湖岸、小島の水辺で釣れます');return;
   }
   halt();
   const heading=stroll.mode==='boat'?boat.heading+(state.fp?state.yaw:0):stroll.yaw;
   if(line.start(heading)){
     if(craftPreview)hint("K で手元・ウキを拡大　·　J で船釣りを見下ろす　·　U で釣竿を変更",4200);
     anglerTitle();
     stroll.clearSight();canvas.style.cursor='grab';
     $('notice').classList.remove('show');
   }
 }
 function toAquarium(){
   if(visit.transition||visit.amount>0&&!visit.watching||!['boat','walk'].includes(stroll.mode)){
     notify('移動が終わってからもう一度お試しください');return;
   }
   if(visit.watching){creel.open();return;}
   if(!visit.inside){
     const hour=state.time,rain=settings.rain;
     preset(9);settings.rain=rain;pressed('rain',rain);setTime(hour);
   }else halt();
   trip='arriving';
 }
 function routeToTank(){
   if(trip==='arriving'&&visit.inside&&!visit.transition&&!stroll.goal){
     visit.approach('tank');trip='viewing';
   }
   if(trip==='viewing'&&visit.amount===1){
     trip='';creel.open();
   }
 }
 function showCreel(){
   if(panel.open||creel.modal.open||friend.busy||visit.transition||trip)return;
   release();creel.open();
 }
 const pressed=(id,v)=>$(id).setAttribute('aria-pressed',String(v));
 function notify(text){
   clearTimeout(toast);$('notice').textContent=text;$('notice').classList.add('show');
   toast=setTimeout(()=>$('notice').classList.remove('show'),2050);
 }
 function resize(){
   const w=max(2,canvas.clientWidth),h=max(2,canvas.clientHeight);
   aspect=w/h;
   const dpr=min(devicePixelRatio,2,Math.sqrt((settings.quality?1024000:3200000)/(w*h)))*(settings.quality?.84:1);
   const x=max(8,Math.round(w*dpr)),y=max(8,Math.round(h*dpr));
   renderer.setSize(x,y,false);post.resize(x,y,!settings.quality);
 }
 function setTime(idx){
   if(idx!==0)morning.beginDay(null);
   state.time=idx;
   displayHour(idx);
 }
 function restoreCalendar(){displayHour(state.time);resetLights=true;lastUI=-1;}
 function displayHour(idx){
   if(window.lakeClimate)return;
   $('time').querySelector('span').textContent=timeLabels[idx];
   $('time').querySelector('use').setAttribute('href',idx===3?'#i-moon':'#i-sun');
   $('time').setAttribute('aria-label',timeLabels[idx]+'・時間帯を変える');
 }
 function toggle(key){
   if(key==='rain'&&window.lakeClimate)return;
   if(key==='rain'){calendar.wet(settings.rain?0:2);return;}
   settings[key]=!settings[key];pressed(key,settings[key]);
   if(key==='quality')resize();
   if(key==='audio')setSound(settings.audio);
 }
 function resetLook(){watchHeading=null;state.yaw=0;state.pitch=-.121;state.fovZoom=1;state.portrait=false;}
 let hintTimer;
 function hint(text,ms){
   clearTimeout(hintTimer);
   $('tip').textContent=text;$('tip').style.opacity=1;
   hintTimer=setTimeout(()=>$('tip').style.opacity=0,ms);
 }
 function walkingView(close){
   stroll.close=close;
   pressed('above',!close);pressed('aboard',close&&(!anglerPreview||visit.inside||eyes));
   document.body.classList.toggle('aboard',close);
   hint(close?'地面を押して歩く　·　立ち止まって拡大すると猫のそばへ':'地面を押して歩く　·　ドラッグで見回す',4800);
   canvas.style.cursor='crosshair';
 }
 function visitHUD(){
   const inside=visit.inside,watch=visit.watching;
   $('home').disabled=!!visit.transition||!!trip||!['boat','walk'].includes(stroll.mode);
   const homeLabel=$('home').querySelector('span'),label=inside?'桟橋へ':'帰港';
   if(homeLabel.textContent!==label)homeLabel.textContent=label;
   $('home').setAttribute('aria-label',inside?'出航点に戻る':'ふたりの帰り道');
   $('home').title=inside?'出航点に戻る（R）':'帰港方法を選ぶ（R）';
   const outside=stroll.mode==='walk'&&stroll.spot?.area.id===0&&!stroll.returning;
   const enabled=(inside||outside)&&!watch&&!visit.transition&&visit.amount===0;
   const camp=stroll.mode==='walk'&&!stroll.returning&&stroll.spot?.camp;
   $('visit').hidden=!enabled&&!(camp&&campPlaces.find(camp.habitat));
   $('enterGallery').hidden=!inside||!enabled||!!trip||!!visit.pending||!!visit.welcoming;
   goodnight.updateRoom(enabled&&!trip&&!visit.pending);
   const intent=camp?'焚き火へ':visit.pending?'移動を中止':inside?'水槽を眺める':'小屋に入る';
   if($('visit').querySelector('span').textContent!==intent)$('visit').querySelector('span').textContent=intent;
   $('visit').querySelector('use').setAttribute('href',camp?'#i-embers':inside?'#i-fish':'#i-door');
   pressed('fish',visit.closeup);pressed('together',!visit.closeup);
 }
 function changeMode(){
   portraitLens=eyes=false;
   document.body.classList.toggle('room',visit.inside);
   document.body.classList.toggle('watching',visit.watching);
   document.querySelector('.fishControls').hidden=!visit.watching;
   document.querySelector('h1').textContent=visit.watching?'観賞水槽':visit.inside?'釣り小屋':stroll.spot?.camp?.habitat||'灯りの浅瀬';
   document.querySelector('#place .kicker').textContent=visit.inside?'灯りの浅瀬':'水鏡の大水域';
   visitHUD();
   const onFoot=stroll.mode==='walk',sailing=stroll.mode==='boat';
   $('aboard').querySelector('span').textContent=sailing||anglerPreview&&!visit.inside?'一人称':'追従';
   $('stop').querySelector('span').textContent=sailing?'停船':'停止';
   $('stop').title=sailing?'停船（スペース）':'停止（スペース）';
   $('stop').setAttribute('aria-label',$('stop').title);
   $('stick').setAttribute('aria-label',sailing?'前後に漕ぐ・左右に旋回':'歩く');
   $('land').querySelector('use').setAttribute('href',sailing?'#i-walk':visit.inside?'#i-door':'#i-sail');

   $('land').disabled=!!visit.transition||(!sailing&&!onFoot);
   $('above').disabled=$('aboard').disabled=$('land').disabled;
   if(visit.watching){
     hint('ドラッグで見回す　·　拡大して観察',3900);
   }else if(onFoot)walkingView(true);
   else if(sailing)view(state.fp,true);
   else $('tip').style.opacity=0;
   lastUI=-1;
 }
 function view(fp,immediate=false){
   if(visit.transition||line.active)return;
   if(!fp)watchHeading=null;
   if(visit.watching)return visit.details(!visit.closeup);
   if(stroll.mode==='walk'){
     if(anglerPreview&&!visit.inside){
       portraitLens=false;eyes=fp;stroll.pitch=.24;stroll.zoom=1.53;
       walkingView(fp);
       hint(fp?'ドラッグで見回す　·　V で見下ろす':'地面を押して歩く　·　V で一人称',3800);
       return;
     }
     return walkingView(fp);
   }
   if(stroll.mode!=='boat')return;
   // Unwrap once per transition. Crossing due south must not cause a camera spin.
   state.mapYaw=boat.heading+state.yaw-angle(boat.heading+state.yaw-state.mapYaw);
   state.fp=fp;
   if(immediate||settings.calm)state.progress=+fp;
   pressed('above',!fp);pressed('aboard',fp);
   hint(fp?'ドラッグで見回す　·　ダブルタップで正面へ':'水面を押して移動　·　広域マップから自動航行',5300);
   canvas.style.cursor=fp?'grab':'crosshair';
   document.body.classList.toggle('aboard',fp);
   lastUI=-1;
 }
 function releaseStick(){
   stick.x=stick.y=0;stick.id=null;
   $('stick').firstElementChild.style.transform='';
 }
 function release(){speedKeys.clear();releaseStick();line.up();reeling=null;petting.up();life.purr(0);}
 function halt(){journey.cancel('');trip='';release();pilot.stop();stroll.stop();visit.clear();}
 function landing(){
   trip='';release();
   if(stroll.mode==='boat'&&voyage.nearby())return voyage.travel(voyage.nearby());
   if(visit.transition)return;
   if(visit.watching)return visit.leaveView();
   if(visit.pending==='exit'){halt();return;}
   if(visit.inside)return visit.approach('exit');
   visit.clear();stroll.action();lastUI=-1;
 }
 function backToBoat(){
   voyage.leave();fishing(false);halt();visit.reset();stroll.reset();changeMode();resetLook();post.clearRipples();
 }
 function prepareCampReturn(site){
   // A seat opened from the album of places or the fishing counter may have
   // no physical pier yet. Only materialize its berth once the trip is chosen.
   if(stroll.mode==='walk'&&stroll.spot?.camp?.habitat===site.habitat){
     stroll.spot.camp=site;
   }else{
     backToBoat();
     const {x,z,heading}=site.mooring;
     pilot.place(x,z,heading);state.mapYaw=heading;view(true,true);
     stroll.startAtCamp(landings.landing(site),site);
   }
   stroll.yaw=site.dock.heading+PI+.33;stroll.pitch=.38;stroll.zoom=1.05;
   displayHour(site.time);resetLights=true;lastUI=-1;
   clearTimeout(hintTimer);$('tip').style.opacity=0;
 }
 // Inspection bookmarks only set the boat and cameras. All casting,
 // collisions, selected rods, weather and rowing still use the live game.
 const anglerPreview=params.get('demo')==='angler';
 const craftPreview=anglerPreview||params.get('demo')==='craft';
 const craftViews=[
   // x,z,heading, map orbit/elevation/zoom, head yaw/pitch/lens, time, weather, season
   ['deck', -1,-11,PI, 1.06,.92,6.45, .062,-.597,1.32,2,0,2],
   ['oar', 43,-10,.89, -.83,1.02,5.3, 1.345,-.51,1.08,0,0,1],
   ['pier',-1,-9,PI, -.53,.87,4.46, .144,-.147,1.04,1,0,0],
   ['night', -1,-16,PI, .71,.84,5.35, .14,-.389,1.22,3,0,1],
   ['dragon',24,-59,0, .36,.93,4.37, .02,-.245,1.12,2,0,1]
 ];
 let inspection=0,gearMix=0;
 const glass=craftPreview?new T.PerspectiveCamera():null,detailPoint=new T.Vector3();
 // These bookmarks use a real landing and the regular walk mesh. None of
 // the equipment, views or catches in this preview change the town save.
 const anglerScenes=['face','walk','above','row','rod','dragon'];
 let portraitLens=false,eyes=false,bookmark=0;
 function anglerView(n){
   const face=n===0;
   if(n<3){
     preset(1);landing();
     const quick={...settings,quality:true,calm:true};
     for(let i=0;i<48&&stroll.mode!=='walk';i++)visit.tick(t,.06,0,0,quick);
     if(stroll.mode!=='walk')return;
     calendar.dawn({season:0,weather:0});setTime(face?1:2);
     stroll.relocate(scene,null,[-4,-3.85],[-4.57,-3.51],face?-.10:PI);
     stroll.yaw=face?PI+.21:PI;stroll.pitch=.24;
     stroll.zoom=face?1:n===1?1.64:1.51;
     walkingView(n!==2);stroll.near=+stroll.close;
     portraitLens=face;
   }else{
     craftView(n===3?1:n===4?2:4,n>3);
     if(n===3)Object.assign(state,{mapYaw:boat.heading+PI-.77,mapPitch:.77,zoom:6.95*min(1,aspect/1.1)});
   }
   bookmark=n;
   const badge=$('demoBadge');
   badge.textContent=['顔','散策','見下ろし','舟','釣り','竜の淵'][n]+'　·　保存なし　›';
   badge.title='次の場面に進む（1〜6 で選択）';
   hint(face?'ドラッグで見回す　·　2 で散策　·　4 で舟へ　·　5 で釣り場へ':
     n<3?'WASD で歩く　·　V で見下ろしと一人称　·　4 で舟へ':
     n===3?'W で漕ぐ　·　V で船上へ　·　5 で釣り場へ':
     'G で釣りを始める　·　K で手元を拡大　·　J で見下ろす',6400);
 }
 function canBookmark(){
   return !line.active&&!trip&&!journey.active&&!homeward.active&&!visit.transition&&!visit.inside&&
     !goodnight.active&&!rest.active&&!stroll.returning&&['walk','boat'].includes(stroll.mode);
 }
 function anglerCamera(){
   const h=stroll.hero;
   if(!(portraitLens||eyes)||!canBookmark()||stroll.mode!=='walk')return false;
   if(portraitLens&&(h.speed>.02||stroll.goal)){
     portraitLens=false;stroll.pitch=.265;stroll.zoom=1.61;return false;
   }
   stroll.clearSight();yaw=stroll.yaw;
   const pitch=eyes?stroll.pitch:clamp(stroll.pitch-.16,-.13,.64);
   const dist=eyes?0:1.55*max(1,.90/aspect)/clamp(stroll.zoom,.65,1.54);
   const {actors}=stroll;
   const sway=eyes&&!settings.calm?(actors.chest.position.y-.752)*.38:0;
   if(eyes){
     // The eye is just beyond the scarf. Keep the real sleeves, stride
     // and boots in view when looking down, including during side steps.
     actors.head.visible=false;
     actors.h.rotation.y=-yaw;
   }
   const offset=eyes?-.301:cos(pitch)*dist;
   camera.position.set(h.x-sin(yaw)*offset,h.y+(eyes?1.413:1.35)+sway+sin(pitch)*max(0,dist),
     h.z+cos(yaw)*offset);
   camera.rotation.set(-pitch,-yaw,0,'YXZ');
   camera.aspect=aspect;camera.fov=eyes?(aspect<.81?81:67)/clamp(stroll.zoom/1.53,.82,2.18):36;
   camera.updateProjectionMatrix();camera.updateMatrixWorld();
   return true;
 }
 function craftView(index,aboard){
   const [id,x,z,h,az,tilt,zoom,pan,pitch,lens,hour,weather,season]=craftViews[index];
   backToBoat();clearance=0;resetLights=true;
   pilot.place(x,z,h);calendar.dawn({season,weather});setTime(hour);
   Object.assign(state,{mapPitch:tilt,mapYaw:h+az,pitch,yaw:pan,serpentTime:id==='dragon'?4.15:0,
      fovZoom:aspect<.81?max(.81,lens*.76):lens,zoom:zoom*min(1,aspect/1.18)});
   view(aboard,true);
   $('demoBadge').textContent='舟と釣り具　·　保存なし';
   hint('1〜5 で場所を変更　·　V で視点切替　·　G で釣り　·　釣り中は K で拡大',6300);
 }
 // Off-axis projection keeps the full drawing resolution. The aiming,
 // line and camera-relative rod still use the original camera.
 function gearView(next){
   if(!line.active||line.quiet||!['ready','wait'].includes(line.stage))return;
   if(next===2&&line.spot?.kind!=='boat')return;
   inspection=next===inspection?0:next;
   if(inspection)gearMix=0;
 }
 const gearButton=$('gearLens');
 if(craftPreview)gearButton.onclick=()=>gearView(inspection===1&&line.spot?.kind!=='boat'?0:(inspection+1)%3);
 function inspectGear(dt){
   const rig=line.rig;
   const usable=line.active&&!line.quiet&&!(line.focus>.05)&&['ready','wait','casting'].includes(line.stage);
   if(!usable)inspection=gearMix=0;
   const overhead=inspection===2;
   const hideButton=!usable||line.stage==='casting';
   if(gearButton.hidden!==hideButton)gearButton.hidden=hideButton;
   const mode=overhead?'見下ろし':inspection?'拡大':'一人称';
   if(gearButton.dataset.lens!==mode){
     gearButton.dataset.lens=mode;
     gearButton.title='釣り具の視点を切り替え　·　現在は'+mode+'（K 拡大 / J 見下ろし）';
     gearButton.setAttribute('aria-label',gearButton.title);
     gearButton.setAttribute('aria-pressed',String(!!inspection));
   }
   if(overhead){
     // Keep the grasp, cast and landing in frame. Face down the actual
     // cast lane even when the angler has turned away from the bow.
     const a=line.yaw,dist=shoals.ray?.distance??line.spot.distance;
     const yaw=a+(aspect<.82?.23:1.03),rake=aspect<.82?1.09:.873;
     const centre=dist*.406;
     const range=max((dist+2.84)*.92,(dist+2.83)/aspect)*(aspect<.82?1.04:1.24);
     const offset=cos(rake)*range;
     glass.aspect=aspect;glass.fov=42;glass.near=.06;glass.far=300;
     glass.position.set(boat.x+sin(a)*centre-sin(yaw)*offset,.35+sin(rake)*range,boat.z-cos(a)*centre+cos(yaw)*offset);
     glass.rotation.set(-rake,-yaw,0,'YXZ');
     glass.clearViewOffset();glass.updateMatrixWorld();
     detailPoint.copy(line.target).project(glass);
     $('aimReticle').style.left=(50+50*detailPoint.x)+'%';
     $('aimReticle').style.top=(50-50*detailPoint.y)+'%';
     return glass;
   }
   if(!usable||line.stage==='casting'){gearMix=0;return camera;}
   gearMix=clamp(gearMix+(inspection===1?1:-1)*(settings.calm?1:dt*3.36),0,1);
   if(!gearMix)return camera;
   const afloat=line.stage==='wait';
   if(afloat)detailPoint.copy(rig.float.position).y+=.064;
   else rig.hand.localToWorld(detailPoint.set(0,-.03,.20));
   detailPoint.project(camera);
   const fraction=ease(gearMix),k=1+fraction*(afloat?(aspect<.83?3.1:5.22):min(1.48,aspect*1.63));
   glass.copy(camera);
   glass.setViewOffset(aspect,1,aspect*.5*(1-1/k+detailPoint.x*fraction),.5*(1-1/k-detailPoint.y*fraction),aspect/k,1/k);
   glass.updateMatrixWorld();
   return glass;
 }
 // Camera bookmarks for the isolated landscape preview only. The bow,
 // oars and keel clear the same obstacles as a manually piloted boat.
 // Isolated fish-watching bookmarks. All animal positions, sizes, cast
 // lanes and water depth still come from the live simulation.
 const fishPreview=params.get('demo')==='fish';
 const fishViews=[
   // mooring, pitch, lens, overhead zoom, time, weather, season
   ['beach',-.365,1.94,3.18,0,0,1],
   ['strait',-.36,1.95,3.20,2,0,2],
   ['cove',-.347,1.96,3.23,0,0,0],
   ['blue',.012,2.36,1.62,1,0,1],
   ['eddy',-.355,1.65,2.06,1,0,1],
   ['dragon',-.314,1.58,2.32,2,0,1],
   ['lower',-.316,1.82,3.19,3,0,1],
   ['falls',-.34,1.91,3.15,1,0,0],
   ['hollow',-.359,1.92,3.1,0,1,2]
 ];
 let closeFish=0,watchHeading=null;
 function fishView(index,aboard){
   const [area,pitch,lens,zoom,hour,weather,season]=fishViews[index];
   backToBoat();clearance=0;resetLights=true;closeFish=0;
   const {x,z,heading}=reaches[area];
   pilot.place(x,area==='dragon'?-59:z,area==='lower'?heading-.25:heading);
   calendar.dawn({season,weather});setTime(hour);
   const portrait=aspect<.81;
   Object.assign(state,{mapPitch:1.04,mapYaw:boat.heading,pitch,yaw:0,serpentTime:area==='dragon'?4.18:0,
     fovZoom:portrait?Math.max(.82,lens*.49):lens,zoom:portrait?zoom*.79:zoom});
   view(aboard,true);
   $('demoBadge').textContent='湖の魚たち　·　保存なし';
   hint('1〜9 で場所を変更　·　V で視点切替　·　Q で魚に寄る',5500);
 }
 function watchFish(){
   if(!shoals.groups.length||abs(boat.speed)>.48){hint('停船すると魚を観察できます',2400);return;}
   const group=shoals.groups[closeFish];
   closeFish=1-closeFish;
   const ray=group.ray;
   watchHeading??=state.fp?state.yaw:0;
   state.yaw=angle(ray.yaw-boat.heading);
   state.pitch=-Math.atan2(1.62,hypot(ray.x-boat.x,ray.z-boat.z)-.18);
   state.fovZoom=(aspect<.81?.66:1)*(group.count>1?3.13:4.1);
   view(true);hint(lakeSpecies[group.species].name+'　·　Q でもう一方の魚を見る',2500);
 }
 const lightPreview=params.get('demo')==='light';
 const lightViews=[
   // key, caption, x, z, heading, pitch, lens, map zoom, hour, weather, season
   ['mist','春の朝霧',-40,-9.2,-.53,-.097,1,1.36,0,1,0],
   ['grove','夏の木漏れ日',-55,-44.3,0,-.138,1.06,1.52,1,0,1],
   ['sunset','秋の夕照',-1,-9,Math.PI,-.109,1,1.14,2,0,2],
   ['moon','月夜の灯り',-1,-16,Math.PI,-.062,1,.76,3,0,1],
   ['rain','夕暮れの雨',-2,-4.4,-2.66,.025,1,1.39,2,2,1],
   ['snow','雪の朝',-7,-5,3,.016,1,1.49,0,3,3]
 ];
 function lightView(index,aboard){
   const [key,label,x,z,heading,pitch,lens,zoom,hour,weather,season]=lightViews[index];
   backToBoat();clearance=0;resetLights=true;
   pilot.place(x,z,heading);calendar.dawn({season,weather});setTime(hour);
   const portrait=aspect<.81;
   Object.assign(state,{mapPitch:.795,mapYaw:key==='sunset'?3.03:heading,pitch,
     yaw:key==='sunset'?.124:0,fovZoom:portrait?.83:lens,zoom:portrait?zoom*.76:zoom});
   view(aboard,true);
   $('demoBadge').textContent='光と影の体験　·　保存なし';
   hint(label+'　·　1〜6 で景色を変更　·　V で視点切替　·　T で時間変更',5600);
 }
 const landPreview=params.get('demo')==='land';
 const landViews=[
   ['hut','釣り小屋',-2,-4.4,-2.66,.045,1.02,1.41],
   ['trees','湖岸の木々',-13.34,-2.3,3,.028,1.16,1.8],
   ['cliff','白砂の岩門',48,-21,.415,.13,1,1.21],
   ['lilies','睡蓮と柳',-41,-11.4,-.60,-.113,1.12,2.09]
 ];
 function landView(index,aboard,light=1){
   const [,label,x,z,heading,pitch,fovZoom,zoom]=landViews[index];
   backToBoat();clearance=0;resetLights=true;
   pilot.place(x,z,heading);setTime(light);
   const portrait=aspect<.81;
   Object.assign(state,{mapPitch:.795,mapYaw:heading,pitch,fovZoom:portrait?.83:fovZoom,zoom:portrait?zoom*.76:zoom});
   view(aboard,true);
   $('demoBadge').textContent='湖岸の体験　·　保存なし';
   hint(label+'　·　1〜4 で場所を変更　·　V で視点切替',5700);
 }
 function preset(n){
   if(n===9){preset(1);landing();visit.auto=true;return;}
   backToBoat();
   clearTimeout(toast);$('notice').classList.remove('show');
   const [x,z,h,idx,pitch]=[
     [-1,-6.8,PI,2,-.12],[-2.08,-2,0,1,-.105],[-1,-9,PI,2,-.012],
     [-1,-16,PI,3,.01],[.5,-12.5,PI+.135,3,-.064],
     [9.02,-3,0,1,-.105],[2,-1.62,PI,2,-.105],[5,-19.5,0,1,-.105]
   ][n-1];
   pilot.place(x,z,h);
   Object.assign(state,{pitch,mapYaw:aspect<.7?3.36:3.03,mapPitch:.795,zoom:1});
   if(n>=6){state.mapYaw=n===8?0:PI;state.zoom=1.75;}
   if(n===3)state.yaw=aspect<.8?.056:.124;
   if(n===4&&aspect<.8)state.yaw=-.08;
   if((n===3||n===4)&&aspect<.8)state.fovZoom=.9;
   if(n===5){
     state.portrait=true;
     state.yaw=aspect<.8?-.18:.042;
     state.fovZoom=aspect<.8?1.32:1.58;
   }
   if(!window.lakeClimate){
     settings.rain=n===5;pressed('rain',settings.rain);
     setTime(idx);
   }
   view(n>=2&&n<=5,true);resetLights=true;clearance=0;
 }
 function home(){
   backToBoat();motion=0;pilot.place(-2.08,-2,0);
   state.mapYaw=0;state.zoom=1;view(state.fp,true);
   notify('釣り小屋の桟橋に戻りました');
 }
 function zoom(f){
   if(line.quiet)return;
   if(line.active)return line.zoomBy(f);
   if(visit.watching)visit.zoom=clamp(visit.zoom*f,.81,2.55);
   else if(stroll.mode==='walk')stroll.zoom=clamp(stroll.zoom*f,.65,stroll.close?4:1.72);
   else if(state.fp)state.fovZoom=clamp(state.fovZoom*f,.8,fishPreview?4.6:2.45);
   else state.zoom=clamp(state.zoom*f,.67,craftPreview?8.7:3.3);
 }
 function cameraPose(dt){
   if(anglerPreview){
     stroll.actors.head.visible=true;
     if(anglerCamera())return;
   }
   if(visit.inside){yaw=visit.camera(camera,aspect,dt);return;}
   // Blend a parallel projection into a perspective frustum about a moving
   // focal plane, preserving the apparent size of the boat at the start.
   state.progress=clamp(state.progress+(state.fp?1:-1)*dt*1.17,0,1);
   const p=ease(state.progress),u=1-p;
   // When pines or a ridge are immediately behind the boat, lift the map
   // viewpoint over the obstruction while preserving the player's choice.
   let raise=0;
   for(let i=1;i<=7;i++){
     const x=boat.x-i*sin(state.mapYaw),z=boat.z+i*cos(state.mapYaw);
     if(lakeWorld.ground(x,z)>.12){
       raise=max(raise,(8-i)/7);
       break;
     }
   }
   clearance+=(raise-clearance)*(1-exp(-7*dt));
   const swirl=lakeWorld.eddyMix(boat.x,boat.z);
   const tilt=max(state.mapPitch,.61+.87*clearance,1.32*swirl);
   // In the basin, leave space above the waterline for the full
   // height of the falls. Orbiting or approaching the lip recentres the hull.
   const north=ease(clamp((-boat.z-36)/12,0,1))*ease(clamp((-boat.x-4)/8,0,1));
   const pool=lakeWorld.twilight(boat.x,boat.z)*ease(clamp((boat.z+73)/14,0,1));
   const vista=max(pool,north*ease(clamp((boat.z+63)/12,0,1)))*max(0,cos(state.mapYaw))**3;
   const base=clamp(44/aspect,21.5,33);
   // Pull back gradually as the cove opens so the two capes and the
   // deep trough remain legible together on the overhead chart.
   const openWater=lakeWorld.blueMix(boat.x,boat.z)*ease(clamp((-lakeWorld.blueBed(boat.x,boat.z)-2)/11,0,1));
   const span=(base+(39-base)*vista+(44-base)*openWater+(35-base)*swirl)/state.zoom;
   const nearVillage=clamp((boat.z+18)/10,0,1)*clamp(-cos(state.mapYaw),0,1);
   // A little head room in the parallel view keeps the school ahead of
   // the bow in frame. The waterfall and islands have their own framing.
   const viewing=fishPreview&&!line.active&&stroll.mode==='boat'&&!journey.active&&!homeward.active&&!trip;
   const lift=viewing?ease(clamp((state.fovZoom-.96)/.69,0,1)):0;
   const lead=viewing?1.86*(1.-min(1,vista+swirl+openWater+nearVillage)):0;
   const shift=craftPreview&&stroll.mode==='boat'&&!journey.active&&!homeward.active?0:lead*u+span*(.038+(.257-max(0,1-aspect)*.23)*nearVillage+.277*vista+.091*openWater+.183*swirl*max(0,cos(state.mapYaw-atan2(-24-boat.x,boat.z+107))))*u;
   const look=boat.heading+state.yaw;
   yaw=state.mapYaw+angle(look-state.mapYaw)*p;
   // Follow the shortest continuous arc even if the player is steering.
   if(state.progress>0&&state.progress<1)yaw=state.mapYaw+(look-state.mapYaw)*p;
   const sway=settings.calm?0:1;
   const pitch=max(-1.53,-tilt+(tilt+state.pitch+sway*.005*sin(t*1.92))*p*p-.29*sin(PI*p));
   const range=35*u*u;
   const offset=cos(pitch)*range;
   const eye=(state.portrait?.242:aspect<.80?.52:.423)-.56*lift;
   const eyeHeight=state.portrait?.765+cat.form*.044:1.044+.031*cat.form+.404*lift;
   camera.position.set(
      boat.x-sin(yaw)*offset-sin(boat.heading)*eye*p+sin(state.mapYaw)*shift,
      (eyeHeight+skiff.root.position.y*sway)*p-sin(pitch)*range,
      boat.z+cos(yaw)*offset+cos(boat.heading)*eye*p-cos(state.mapYaw)*shift);
   camera.rotation.set(pitch,-yaw,-boat.turn*.015*p*sway,'YXZ');
   const f=tan((aspect>1.23?64:aspect> .8?69:81)*PI/360)/state.fovZoom;
   // clip.w = u + p * depth / focus. Solve near and far planes in this space.
   let focus=range+1.3, halfSpan=span*.5*u+f*focus*p, perspective=p;
   if(stroll.mix>0){
     // Orbit a shared focus during the transition. This keeps the crossing
     // in frame even when the player is looking back over the stern.
     const w=stroll.mix,c=ease(stroll.near),a=voyage.lookAt(stroll.frame);
     const zoom=stroll.frame.lens(aspect),follow=stroll.aim(dt,zoom),close=voyage.focus;
     const dist=follow.dist*(1-.26*close),slope=follow.slope-.055*close;
     const size=(5.35*(1-c)+2.26*c)/zoom*max(1,min(1.51,.88/aspect))*(1-.28*close);
     const cam=camera.position;
     cam.x+=sin(yaw)*cos(pitch)*focus;
     cam.z-=cos(yaw)*cos(pitch)*focus;
     cam.y+=sin(pitch)*focus;
     cam.x+=(a.x-cam.x)*w;cam.z+=(a.z-cam.z)*w;
     cam.y+=(a.y+.78-cam.y)*w;
     yaw+=angle(stroll.yaw-yaw)*w;
     const ang=pitch*(1-w)-slope*w;
     focus+=(dist-focus)*w;
     cam.x-=sin(yaw)*cos(ang)*focus;
     cam.z+=cos(yaw)*cos(ang)*focus;
     cam.y-=sin(ang)*focus;
     camera.rotation.set(ang,-yaw,0,'YXZ');
     halfSpan+=(size-halfSpan)*w;
     perspective+=(c-perspective)*w;
   }
   const A=perspective/focus,B=1-perspective,near=camera.near,far=camera.far;
   const C=(A*(far+near)+2*B)/(far-near),D=-(C+A)*near-B;
   camera.projectionMatrix.set(1/(halfSpan*aspect),0,0,0, 0,1/halfSpan,0,0, 0,0,-C,D, 0,0,-A,B);
   camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
 }
 function showPanel(){
   release();document.body.classList.remove('clean');panel.showModal();panel.scrollTop=0;
 }
 panel.onkeydown=e=>{
   if(e.code==='KeyM'&&!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.isComposing)toggle('audio');
   e.stopPropagation();
 };
 $('close').onclick=()=>panel.close();
 $('guide').onclick=showPanel;
 function showRadio(){
   if(panel.open)panel.close();
   if(document.querySelector('dialog[open]'))return;
   release();radio.show();
 }
 $('openRadio').onclick=$('guideRadio').onclick=showRadio;
 $('above').onclick=()=>view(false);
 $('aboard').onclick=()=>view(true);
 $('stop').onclick=halt;
 $('land').onclick=landing;
 $('visit').onclick=()=>{trip='';if(stroll.spot?.camp)voyage.revisit();else visit.interact();};
 $('angle').onclick=()=>fishing(true);
 $('creel').onclick=$('stock').onclick=showCreel;
 $('buddy').onclick=()=>{
   if(visit.transition||trip||panel.open)return;
   friend.open();
 };
 $('rodAway').onclick=()=>fishing(false);
 $('toTank').onclick=toAquarium;
 const castButton=$('cast');
 // The catch panel replaces the reel under the same finger. The entire
 // gesture is handled by pointer events, including the release. Don't let
 // a compatibility click activate the newly revealed aquarium/feed buttons.
 castButton.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
 castButton.onpointerdown=e=>{
   if(e.button!==0)return;
   e.preventDefault();castButton.setPointerCapture(e.pointerId);reeling=e.pointerId;line.down();
 };
 function endReel(e){
   if(reeling===e.pointerId){line.up();reeling=null;}
 }
 castButton.onlostpointercapture=endReel;
 castButton.onclick=e=>{if(e.detail===0){line.down();line.up();}};
 addEventListener('pointerup',endReel);
 addEventListener('pointercancel',endReel);
 $('together').onclick=()=>visit.details(false);
 $('fish').onclick=()=>visit.details(true);
 $('leave').onclick=()=>visit.leaveView();
 $('time').onclick=()=>{
   if(window.lakeClimate){notify($('time').title+'　・　天候は毎時00分と30分に更新');return;}
   const site=homeward.origin;
   if(site){site.time=(site.time+1)%4;displayHour(site.time);}
   else setTime((state.time+1)%4);
 };
 const reaches={
   lower:{x:-1,z:-9,heading:PI},
   eddy:{x:-20,z:-96,heading:-.349},
   blue:{x:78,z:-42,heading:.94},
   strait:{x:-1.68,z:-24.84,heading:.158},
   straitPortrait:{x:.2,z:-24.5,heading:-.135},
   hollow:{x:-55,z:-44.3,heading:0},
   hollowPortrait:{x:-56.6,z:-43.1,heading:-.46},
   beach:{x:43,z:-10,heading:.89},
   beachPortrait:{x:43.35,z:-9.5,heading:.535},
   // Stand back on a portrait display to frame both banks of the casting lane.
   cove:{x:-40,z:-9.2,heading:-.53},
   covePortrait:{x:-37.67,z:-5.23,heading:-.488},
   falls:{x:-19.4,z:-49.7,heading:-.03},
   dragon:{x:24,z:-57.5,heading:0}
 };
 const destinations={
   cove:()=>aspect<.72?reaches.covePortrait:reaches.cove,lower:()=>reaches.lower,
   beach:()=>aspect<.74?reaches.beachPortrait:reaches.beach,
   hollow:()=>aspect<.74?reaches.hollowPortrait:reaches.hollow,
   strait:()=>aspect<.74?reaches.straitPortrait:reaches.strait,blue:()=>reaches.blue,
   falls:()=>reaches.falls,eddy:()=>reaches.eddy,dragon:()=>reaches.dragon
 };
 function departFor(key,mooring){
   clearTimeout(hintTimer);$('tip').style.opacity=0;
   journey.start({kind:'boat',reach:true,reachKey:key,[key]:true,name:lakeWorld.area(mooring.x,mooring.z),mooring});
 }
 const lakeMap=createLakeMap({world:lakeWorld,pilot,stroll,visit,creel,journey,release,destinations,departFor,
   canOpen:()=>!homeward.active&&!goodnight.active&&!rest.active&&!line.active&&!trip&&
     !visit.transition&&!visit.watching&&!visit.pending&&!friend.busy&&!memories.open&&
     !document.querySelector('dialog[open]')&&(stroll.mode==='boat'||stroll.mode==='walk')&&
     (!journey.active||journey.step==='sail'&&journey.site.reach)
 });
 $('places').onclick=lakeMap.show;
 function seekDragon(){
   fishing(false);
   journey.start({kind:'boat',reach:true,dragon:true,challenge:true,name:'竜の釣り場',mooring:reaches.dragon});
 }
 function askHome(){
   if(trip||homeward.active)return;
   if(visit.inside&&!visit.transition)return home();
   const berth=stroll.spot?.camp||voyage.nearby();
   homeward.open(null,berth?landings.destination({...berth,...calendar.conditions()}):null);
 }
 $('home').onclick=askHome;
 $('hide').onclick=()=>document.body.classList.toggle('clean');
 $('plus').onclick=()=>zoom(1.25);
 $('minus').onclick=()=>zoom(.8);
 for(const key of Object.keys(settings)){
   pressed(key,settings[key]);$(key).onclick=()=>toggle(key);
 }
 const prints=createPrintStudio({kit,renderer,creel,visit,life,settings,state,release,boat,stroll,goal,toggle});
 const atlas=createFishAtlas({kit,renderer,post,creel,settings,life,release});
 const gallery=createGallery({kit,renderer,post,prints,creel,stroll,visit,life,toggle,release,settings,boat});
 $('enterGallery').onclick=()=>{
   if(!trip&&!memories.open&&!friend.busy&&!rest.active&&!homeward.active&&!goodnight.active)gallery.open();
 };
 function browse(workshop=false){
   if(!trip&&!friend.busy&&!memories.open&&!journey.active&&!homeward.active&&!goodnight.active&&!rest.active&&!visit.transition){
     if(workshop)prints.open(line.specimenId(),line.specimenId()?'edit':'book');
     else atlas.open(line.specimenId());
   }
 }
 $('openAtlas').onclick=$('atlasCaught').onclick=()=>browse();
 $('openPrint').onclick=$('printCaught').onclick=()=>browse(true);
 $('printAtlas').onclick=()=>prints.open(atlas.selected?.id);
 $('atlasBag').onclick=()=>atlas.open(line.specimenId());
 const makeShore=()=>createCampLake({
   renderer,post,land,flora,village,tender,settings,life,now:()=>t,
   seasons(season,t,cam,weather){
     if(season!==1)getSeasons().apply(season,t,cam,settings.quality,settings.calm,weather,true);
     else allSeasons?.clear();
   },
   foreground(){
     const props=petting.props();
     return [skiff.root,cat.root,line.rig.root,line.prizeRoot(),quiet.glimmer,shoals.root,
       goal,stroll.ramp,voyage.root,props.fill,...props.items,...Object.values(stroll.actors)];
   },
   restore(){allSeasons?.clear();resetLights=true;lastUI=-1;}
 });
 const market=createFishingMarket({line,creel,calendar,campPlaces,memories,kit,makeShore,post,atlas,life,settings,release,toggle,notify,
   returnHome:(commit,site)=>homeward.open(commit,landings.destination(site))});
 const input={KeyW:'up',KeyS:'down',KeyA:'left',KeyD:'right',ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'};
 addEventListener('keydown',e=>{
   if(radio.open)return;
   if(rods.active||lakeMap.open||calendar.open||market.keys(e))return;
   if((e.code==='KeyO'||e.code==='KeyX')&&!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.isComposing&&
      !e.target.closest?.('input,textarea,select,[contenteditable]')&&
      !panel.open&&!quiet.menu&&!homeward.choosing&&!rest.openDialog){
     e.preventDefault();browse(e.code==='KeyX');return;
   }
   if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing||homeward.choosing||rest.openDialog||memories.open||panel.open||quiet.menu||creel.modal.open||friend.key(e)||friend.busy)return;
   if(e.code==='Digit0'||e.code==='Numpad0'){if(!e.repeat)lakeMap.show();return;}
   if(morning.active){morning.keys(e);return;}
   if(goodnight.active){goodnight.keys(e);return;}
   if(e.code==='KeyC'&&!line.active&&!$('toTerrace').hidden){if(!e.repeat)goodnight.tea();return;}
   if(e.code==='KeyQ'&&visit.inside&&!$('enterGallery').hidden){if(!e.repeat)$('enterGallery').click();return;}
   if(e.code==='KeyY'&&visit.inside&&!homeward.active&&!journey.active){if(!e.repeat)goodnight.open();return;}
   if(homeward.active){
     const k=e.code;
     homeward.wake();
     if(k==='KeyY'&&!$('nightStart').hidden){if(!e.repeat)$('nightStart').click();return;}
     if(k==='Space'&&e.target.closest('#homeControls button'))return;
     if(k in input){
       homeward.cancel();e.preventDefault();speedKeys.add(k);return;
     }
     if(k==='Space'||k==='Escape'||k==='KeyV'){
       e.preventDefault();
       if(!e.repeat){
         if(k==='Space')homeward.pause();
         else if(k==='KeyV')homeward.switchLens();
         else homeward.cancel();
       }
       return;
     }
     if(!['KeyM','KeyH','KeyT'].includes(k))return;
   }
   if(journey.active){
     const key=e.code;
     if(key==='Escape'||key==='Space'){
       e.preventDefault();
       if(!e.repeat){if(key==='Space')journey.toggle();else journey.cancel();}
       return;
     }
     if(key in input||key==='KeyJ'||key==='KeyR'||debug&&/^Digit[1-9]$/.test(key))journey.cancel('');
     else if(!['KeyV','KeyT','KeyM','KeyH','Equal','Minus','NumpadAdd','NumpadSubtract'].includes(key))return;
   }
   if(e.code==='KeyJ'&&!line.active){if(!e.repeat)rest.open();return;}
   if(e.code==='KeyI'){if(!e.repeat)$('openAlbum').click();return;}
   if(e.code==='KeyR'){if(!e.repeat)askHome();return;}
   if(e.code==='KeyZ'&&line.active){if(!e.repeat)memories.shoot();return;}
   if(quiet.keys(e))return;
   const k=e.code;
   if(craftPreview&&line.active&&(k==='KeyK'||k==='KeyJ')&&!line.quiet){
     e.preventDefault();
     if(!e.repeat)gearView(k==='KeyK'?1:2);
     return;
   }
   if(k==='KeyN'){if(!e.repeat)$('buddy').click();return;}
   if(k==='KeyG'||k==='KeyB'){
     if(!e.repeat){
       if(k==='KeyG')fishing(!line.active);else showCreel();
     }
     e.preventDefault();return;
   }
   if(line.active){
     if(k==='KeyU'){e.preventDefault();if(!e.repeat)openRods();return;}
     if(!line.quiet&&['wait','bite'].includes(line.stage)&&['ArrowLeft','ArrowRight','KeyA','KeyD'].includes(k)){
       e.preventDefault();
       if(!e.repeat)line.hook(k==='ArrowLeft'||k==='KeyA'?-1:1);
       return;
     }
     if(k==='KeyV'){e.preventDefault();if(!e.repeat)market.open('buy');return;}
     if((k==='KeyY'||k==='KeyE')&&line.stage==='ready'&&!line.legend){
       if(!e.repeat)calendar.show(k==='KeyE'?1:0);
       e.preventDefault();return;
     }
     if(/^(Digit|Numpad)[12]$/.test(k)&&line.stage==='ready'){
       if(!e.repeat)shoals.select(Number(k.slice(-1))-1);
       e.preventDefault();return;
     }
     if(petting.keys(e))return;
     if(k==='KeyF'){e.preventDefault();if(!e.repeat)line.bait();return;}
     if(k==='Space'){
       e.preventDefault();
       if(!e.repeat){reeling='key';line.down();}
       return;
     }
     if(k==='Escape'&&!document.body.classList.contains('clean')){fishing(false);return;}
     if(k in input||k==='KeyE'||k==='KeyF'||k==='KeyV'){e.preventDefault();return;}
   }
   if(k in input){trip='';speedKeys.add(k);e.preventDefault();return;}
   if(k==='Space'){e.preventDefault();halt();return;}
   if(e.repeat)return;
   if(anglerPreview&&/^(Digit|Numpad)[1-6]$/.test(k)&&canBookmark()){
     anglerView(+k.slice(-1)-1);return;
   }
   if(!anglerPreview&&craftPreview&&/^(Digit|Numpad)[1-5]$/.test(k)&&!line.active&&stroll.mode==='boat'&&!trip&&!journey.active&&!homeward.active&&!visit.transition){
     craftView(+k.slice(-1)-1,state.fp);return;
   }
   if(fishPreview&&(k==='KeyQ'||/^(Digit|Numpad)[1-9]$/.test(k))){
     if(!line.active&&stroll.mode==='boat'&&!visit.transition&&!trip&&!journey.active&&!homeward.active){
       if(k==='KeyQ')watchFish();else fishView(+k.slice(-1)-1,state.fp);
     }
     return;
   }
   if(lightPreview&&/^(Digit|Numpad)[1-6]$/.test(k)){
     if(!line.active&&stroll.mode==='boat'&&!visit.transition&&!trip&&!journey.active&&!homeward.active)
       lightView(+k.slice(-1)-1,state.fp);
     return;
   }
   if(landPreview&&/^(Digit|Numpad)[1-4]$/.test(k)){
     if(stroll.mode==='boat'&&!visit.transition&&!trip&&!journey.active&&!homeward.active)
       landView(+k.slice(-1)-1,state.fp,state.time);
     return;
   }
   if(debug&&/^Digit[1-9]$/.test(k))preset(+k.slice(-1));
   if(k==='KeyV')view(stroll.mode==='walk'?!stroll.close:!state.fp);
   if(k==='KeyE')landing();
   if(k==='KeyF'){trip='';if(stroll.spot?.camp)voyage.revisit();else visit.interact();}
   if(k==='KeyM')toggle('audio');
   if(k==='KeyT')$('time').click();
   if(k==='KeyH')$('hide').click();
   if(k==='Escape'){
     if(document.body.classList.contains('clean'))document.body.classList.remove('clean');
     else if(visit.watching)visit.leaveView();
     else halt();
   }
   if(k==='Slash')showPanel();
   if(k==='Equal'||k==='NumpadAdd')zoom(1.25);
   if(k==='Minus'||k==='NumpadSubtract')zoom(.8);
 });
 addEventListener('keyup',e=>{
   speedKeys.delete(e.code);if(e.code==='Space'&&reeling==='key'){line.up();reeling=null;}
   if(e.code==='KeyP')petting.up('key');
 });
 function held(key){
   for(const code of speedKeys)if(input[code]===key)return 1;
   return 0;
 }
 const pad=$('stick');
 function moveStick(e){
   if(stick.id!==e.pointerId)return;
   const r=pad.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
   const m=max(r.width*.32,hypot(x,y));
   stick.x=abs(x/m)<.13?0:x/m;stick.y=abs(y/m)<.13?0:-y/m;
   pad.firstElementChild.style.transform='translate('+stick.x*r.width*.32+'px,'+(-stick.y*r.height*.32)+'px)';
 }
 pad.onpointerdown=e=>{trip='';stick.id=e.pointerId;pad.setPointerCapture(e.pointerId);moveStick(e);};
 pad.onpointermove=moveStick;
 pad.onlostpointercapture=e=>{if(stick.id===e.pointerId)releaseStick();};
 const touches=new Map();
 let dragged=false,lastTap=-1000;
 const separation=()=>{
   const [a,b]=touches.values();
   return max(3,hypot(a.x-b.x,a.y-b.y));
 };
 for(const ev of ['pointerdown','pointermove','focusin'])addEventListener(ev,quiet.wake);
 for(const ev of ['pointerdown','pointermove','focusin'])addEventListener(ev,()=>{if(homeward.active)homeward.wake();if(goodnight.active&&!morning.active)goodnight.wakeUI();});
 // Wait for click: Android can retarget the synthetic tap to a newly opened dialog.
 let radioTap=false;
 canvas.onclick=()=>{if(radioTap){radioTap=false;showRadio();}};
 canvas.onpointerdown=e=>{
   radioTap=false;
   if(e.button!==0||goodnight.active)return;
   canvas.setPointerCapture(e.pointerId);
   if(!touches.size&&line.active&&line.stage==='bite'){
     // Consume this entire gesture, including after a miss. Lifting must not recast.
     line.hook(e.clientX<innerWidth/2?-1:1);return;
   }
   if(!touches.size&&petting.touch(e,camera))return;
   touches.set(e.pointerId,{x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY});
   dragged=touches.size>1;
   if(line.active&&!dragged&&line.stage==='fight'){
     reeling=e.pointerId;line.down();
   }
 };
 canvas.onpointermove=e=>{
   const pt=touches.get(e.pointerId);
   if(goodnight.active||homeward.cinematic||homeward.phase==='home')return;
   if(!pt){
     if(line.quiet||line.stage==='wait'){
       petting.drag(e);
       canvas.style.cursor=petting.hit(e,camera)?'pointer':'grab';
     }
     return;
   }
   const multi=touches.size>=2,d=multi?separation():0;
   const dx=e.clientX-pt.x,dy=e.clientY-pt.y;
   pt.x=e.clientX;pt.y=e.clientY;
   if(multi){zoom(separation()/d);return;}
   if(hypot(pt.x-pt.startX,pt.y-pt.startY)>5)dragged=true;
   if(!dragged||(!line.active&&state.progress!==+state.fp))return;
   const factor=3.4/max(550,canvas.clientWidth);
   if(line.quiet){quiet.drag(dx*factor*.51,dy*factor*.36);return;}
   if(line.active){line.drag(dx*factor);return;}
   if(visit.transition)return;
   if(visit.watching){visit.orbit(dx,dy);return;}
   if(homeward.active)homeward.drag();
   if(journey.active)journey.look();
   if(stroll.mode==='walk'){
     stroll.yaw-=dx*factor;
     stroll.pitch=clamp(stroll.pitch-dy*.003,eyes?-.72:portraitLens?.03:.125,eyes?1.48:1.22);
   }else if(stroll.mode!=='boat')return;
   else if(state.fp){
     watchHeading=null;state.yaw-=dx*factor/state.fovZoom;
     state.pitch=clamp(state.pitch+dy*factor/state.fovZoom,-1.28,.87);
   }else{
     state.mapYaw-=dx*factor;state.mapPitch=clamp(state.mapPitch-dy*.003,.64,1.39);
   }
 };
 canvas.onpointerup=e=>{
   if(!touches.delete(e.pointerId)||dragged||(!line.active&&state.progress!==+state.fp))return;
   if(document.body.classList.contains('clean')){document.body.classList.remove('clean');return;}
   if(line.quiet||journey.active||homeward.active||goodnight.active)return;
   if(stroll.mode==='boat'&&(!line.active||['ready','wait','miss'].includes(line.stage))&&
     receiver.hit(camera,2*e.clientX/canvas.clientWidth-1,1-2*e.clientY/canvas.clientHeight)){
     radioTap=true;return;
   }
   if(line.active){
     // Hooks and reels belong to the press that began after the bite.
     // Releasing an earlier gesture must never start reeling on its own.
     if(line.stage==='ready'||line.stage==='miss')line.down();
     return;
   }
   trip='';
   if(stroll.mode!=='walk'&&stroll.mode!=='boat')return;
   if(state.fp&&stroll.mode==='boat'){
     const now=performance.now();if(now-lastTap<380)resetLook();lastTap=now;
   }else{
     // Unproject both endpoints, since the same camera has a parallel
     // projection in this view.
     const x=e.clientX/canvas.clientWidth*2-1,y=1-e.clientY/canvas.clientHeight*2;
     rays.ray.origin.set(x,y,-1).unproject(camera);
     rays.ray.direction.set(x,y,1).unproject(camera).sub(rays.ray.origin).normalize();
     if(stroll.mode==='walk'){
       if(prints.pick(rays.ray)||memories.pick(rays.ray)||visit.pick(rays.ray)!==false)return;
       visit.clear();
       // Find the first ground contact, taking the raised decking into account.
       for(let d=0;d<64;d+=.09){
         rays.ray.at(d,point);
         if(point.y<=stroll.floorAt(point.x,point.z)){
           stroll.walkTo(point.x,point.z);return;
         }
       }
     }else if(rays.ray.intersectPlane(surface,point))pilot.go(point.x,point.z);
   }
 };
 canvas.onlostpointercapture=e=>{touches.delete(e.pointerId);petting.up(e.pointerId);endReel(e);};
 canvas.onwheel=e=>{e.preventDefault();if(goodnight.active||homeward.cinematic||homeward.phase==='home')return;zoom(exp(-clamp(e.deltaY,-180,180)*.0015));};
 addEventListener('blur',()=>{release();touches.clear();});
 addEventListener('resize',resize);
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden)story.clear();
   if(settings.audio)setSound(!document.hidden,true);
   if(document.hidden){if(goodnight.active||homeward.active||homeward.choosing||journey.active)release();else halt();}
 });

 // Start the first pass behind the western sill, with time for the boat
 // to finish turning before the dragon reaches the centre of the pool.
 state.serpentTime=0;
 let previous=0,motion=0,frames=0;
 let trim=0,trimRate=0,heel=0,heelRate=0;
 function simulate(dt){
   const drive=clamp(held('up')-held('down')+stick.y,-1,1);
   const rudder=clamp(held('right')-held('left')+stick.x,-1,1);
   const paused=document.hidden||radio.open||rods.active||market.opened||lakeMap.hold||homeward.choosing||rest.openDialog||memories.open||panel.open||quiet.menu||creel.modal.open||friend.busy;
   if(!line.active&&!paused){
     if(goodnight.active){if(!document.hidden)goodnight.advance(t,dt);}
     else if(homeward.active){if(!document.hidden)homeward.advance(t,dt);}
     else if(journey.active){if(!document.hidden)journey.advance(t,dt);}
     else if(stroll.mode==='boat')pilot.update(dt,drive,rudder,voyage.guard);
     else visit.tick(t,dt,rudder,drive,settings);
     if(morning.active)return;
     if(trip)routeToTank();
   }
   const walking=stroll.mode==='walk',sailing=stroll.mode==='boat';
   const {x,z,heading,target}=boat;
   const speed=journey.paused?0:boat.speed,turn=journey.paused?0:boat.turn;
   if(abs(speed)>.48||!state.fp||line.active)watchHeading=null;
   if(resetLights)motion=heel=trim=trimRate=heelRate=0;
   if(!lakeWorld.inDragon(x,z)){
     state.serpentTime=journey.site?.dragon?-4.6:0;
   }else if(!paused&&!document.hidden&&!journey.paused&&!line.dragonPose)state.serpentTime+=dt;
   const origin=homeward.origin||goodnight.climate;
   const weather=origin?.weather??calendar.weather,season=origin?.season??calendar.season;
   const hour=origin?.time??state.time,wet=weather===2;
   life.waterfront(stroll.room||goodnight.active?null:walking?stroll.hero:boat,hour,weather,season,yaw);
   const skyEffect=weather===1||weather===3||weather===4?weather:undefined;
   const night=post.lighting(t,resetLights?4:dt,hour,wet,undefined,skyEffect,boat,season,!!goodnight.climate);
   resetLights=false;
   village(t,night,visit.open);flora(t,night);
   // Damped trim under thrust and heel into a turn. Keep navigation and
   // collision coordinates on the water plane, even under sudden braking.
   const push=clamp(speed-motion,-1,1);
   const pitchGoal=.009*speed+.02*push;
   const rollGoal=.029*turn*min(1.7,abs(speed));
   trimRate+=(pitchGoal-trim)*dt*39;
   heelRate+=(rollGoal-heel)*dt*51;
   trimRate*=exp(-dt*6.3);heelRate*=exp(-dt*6.1);
   trim+=trimRate*dt;heel+=heelRate*dt;
   const bob=.028*sin(2.07*t)+.014*cos(t*3.04);
   tender.root.position.set(12.94,bob*.85,-2.34);
   tender.root.rotation.set(.014*sin(t*1.5),.019*cos(t),-.026*cos(t*1.74),'YXZ');
   tender.update(t,0,0,night,true,1);
   const sway=settings.calm?.12:1;
   skiff.root.position.set(x,(bob+.014*min(1,abs(speed))*(.36+sin(t*4.47)))*sway,z);
   const departing=origin&&['board','boarding','sail'].includes(homeward.phase);
   voyage.draw(t,paused?0:dt,night,!line.active&&(!homeward.active||departing)&&!trip);
   if(line.active){
     quiet.camera(dt,paused);
     if(craftPreview)line.rig.deck=inspection===2&&!line.quiet&&!(line.focus>.05)?skiff.root:null;
     line.draw(t,dt,camera,aspect,night,settings,paused);
     quiet.animate(dt,paused);
     yaw=line.yaw;
   }else cameraPose(dt);
   if(homeward.cinematic){
     homeward.camera(camera,t,dt,aspect);
     camera.getWorldDirection(point);yaw=atan2(point.x,-point.z);
   }
   if(line.dragonPose?.blend===1)state.serpentTime=0;
   land(t,night,wet,boat,state.serpentTime,line.dragonPose,season,line.active?line.target:null);
   skiff.root.rotation.set((.014*sin(t*1.9)+trim)*sway,-heading,(.024*sin(t*1.33)+heel+(line.dragonPose?.roll||0))*sway,'YXZ');
   const lens=craftPreview?inspectGear(dt):camera;
   const holding=inspection===2?line.rig:null;
   if(lens!==camera)line.rig.faceThread(lens,settings.quality);
   shoals.update(t,dt,night,settings.quality,holding?lens:camera,line,
     sailing&&!trip&&!journey.active&&!homeward.active&&!rest.active&&!goodnight.active&&abs(speed)<.48,
     boat.heading+(state.fp?(watchHeading??state.yaw):0));
   calendar.sync();
   companion(sailing,dt,paused);
   const still=sailing&&abs(speed)<.08&&abs(turn)<.05;
   const reading=!paused&&!calendar.open&&!homeward.active&&!journey.active&&!goodnight.active&&!trip&&!$('notice').classList.contains('show');
   let moment=still&&'boat';
   if(line.active){
     const waiting=line.stage==='wait'||line.stage==='ready';
     moment=!line.alert&&!line.assist&&(line.quiet?'quiet':waiting&&line.stage);
   }
   const voice=life.observeCat(moment&&!paused&&!calendar.open&&!journey.active&&!homeward.active&&!goodnight.active);
   story.update(dt,reading&&moment,voice);
   friend.showFace(dt,paused);
   const hideRower=homeward.cinematic?!homeward.rower:line.active||stroll.hideRower||(state.progress>.81&&stroll.mix<.38);
   skiff.update(t,speed,turn,night,hideRower&&!holding,sailing&&!line.active?pilot.tuck():1,holding);
   if(line.active)quiet.flight(camera,aspect);
   if(wake(t,dt,skiff,boat,night,settings.quality,sailing&&!line.active))life.dip(speed);
   motion+=(speed-motion)*(1-exp(-3.1*dt));
   life.update(t,dt,boat,night,wet,stroll,visit.watching,yaw);
   const destination=walking?stroll.goal:target;
   journey.draw(t,night);
   goal.visible=!goodnight.active&&!homeward.active&&!journey.active&&!!destination&&(walking||!state.fp)&&!document.body.classList.contains('clean');
   if(goal.visible){
     goal.position.set(destination.x,(destination.y||0)+.055,destination.z);
     goal.scale.setScalar(walking?.48:1);
     goal.children.forEach((m,i)=>{
       const p=(t+i*.5)%1;
       m.scale.setScalar(.52+p);m.material.opacity=1-p;
     });
   }
   if(visit.inside){
     creel.syncTank();prints.syncWall();visit.draw(camera,t,dt,night,settings,hour);
   }
   else{
     if(season!==1)getSeasons().apply(season,t,lens,settings.quality,settings.calm,weather,true);
     else allSeasons?.clear();
     post.draw(lens,boat,motion,null,line.still);
   }
   if(line.active&&!paused&&!market.opened&&!document.hidden)memories.frame(t,camera);
   if(t-lastUI>.066){
     lastUI=t;
     const spot=sailing&&voyage.nearby()?{label:'焚き火の桟橋'}:stroll.where();
     chart(walking?stroll.hero:boat,yaw,sailing&&state.fp,destination,walking?boat:null,rest.list,homeward.active?homeward.points:journey.points);
     visitHUD();memories.syncRoom();rest.hud();
     if(sailing&&!line.active){
       const name=lakeWorld.area(x,z),title=document.querySelector('h1');
       if(title.textContent!==name)title.textContent=name;
     }
     $('land').hidden=sailing&&!spot;
     $('angle').hidden=visit.inside||!!visit.transition||!!visit.pending||!line.eligible();
     $('openPrint').disabled=$('openAtlas').disabled=$('buddy').disabled=$('openAlbum').disabled=$('creel').disabled=!!trip||!!visit.transition;
     $('stock').disabled=!!trip;
     if(visit.inside)roomMap();
     const status={landing:'上陸中',boarding:'乗船中',walk:stroll.returning?'船へ移動中':stroll.spot?.area.id?spot.label:stroll.hero.z<1?'桟橋':'湖岸'};
     const label=visit.inside?(visit.pending==='exit'?'中止':'外に出る'):sailing?'上陸':walking?stroll.returning?'中止':'船に戻る':status[stroll.mode];
     $('land').classList.toggle('ready',!!spot);
     if($('land').querySelector('span').textContent!==label)$('land').querySelector('span').textContent=label;
     $('land').title=(sailing&&spot?spot.label+'に上陸':label)+'（E）';
     Object.assign(canvas.dataset,{stage:line.stage,mode:line.quiet?'quiet':line.active?'fishing':visit.watching?'aquarium':visit.inside?'room':stroll.mode,land:spot?.label||'',walkX:stroll.hero.x.toFixed(3),walkZ:stroll.hero.z.toFixed(3)});
     $('knots').textContent=visit.inside?'釣り小屋':!sailing?status[stroll.mode]:abs(speed)<.05?(abs(turn)>.04?'旋回中':'停船中'):(speed<0?'後退 ':'')+(abs(speed)*1.94384).toFixed(1)+' kn';
     Object.assign(canvas.dataset,{x:x.toFixed(3),z:z.toFixed(3),heading:angle(heading).toFixed(3),view:line.active?'fishing':visit.watching?(visit.closeup?'fish':'together'):walking?(eyes?'eyes':portraitLens?'face':stroll.close?'follow':'above'):state.fp?'aboard':'above',yaw:angle(yaw).toFixed(3),progress:state.progress.toFixed(2)});
   }
 }
 function roomMap(){
   const ctx=$('mini').getContext('2d'),a=stroll.hero;
   ctx.save();ctx.fillStyle='#122e34';ctx.fillRect(0,0,300,300);ctx.translate(150,150);ctx.rotate(-yaw);
   ctx.fillStyle='#754e36';ctx.strokeStyle='#efc68b';ctx.lineWidth=5;
   ctx.fillRect(-113,-85,226,170);ctx.strokeRect(-113,-85,226,170);
   ctx.fillStyle='#123038';ctx.fillRect(38,-90,37,12);
   for(const [l,r,n,b] of visit.room.boxes){
     ctx.fillStyle=n===1.63?'#6adbd4':'#c68c5d';ctx.fillRect(l*28,n*28,(r-l)*28,(b-n)*28);
   }
   const dot=(x,z,r,c)=>{ctx.fillStyle=c;ctx.beginPath();ctx.arc(x*28,z*28,r,0,Math.PI*2);ctx.fill();};
   dot(2,-3,7,'#ffc354');dot(a.x,a.z,13,'#332514');dot(a.x,a.z,9,'#fffad2');
   dot(stroll.cat.x,stroll.cat.z,6,'#ff9f46');ctx.restore();
 }
 function frame(now){
   const dt=previous?clamp((now-previous)/1000,.001,.084):.016;
   previous=now;if(!atlas.active&&!prints.active&&!gallery.active&&!(market.camping&&(document.hidden||market.frozen)))t+=dt;
   try{
     calendar.tick();
     radio.mix(boat.speed,line.active?line.stage:'',market.camping,petting.touching,life.catSpeaking);
     if(market.camping||prints.active||atlas.active||gallery.active||
        friend.eating||friend.previewing){
       story.clear();life.observeCat(false);
       if(!market.camping)life.waterfront(null);
     }
     if(market.camping){
       canvas.dataset.mode='camp';market.draw(document.hidden?0:dt,aspect);frames++;
       requestAnimationFrame(frame);return;
     }
     if(prints.active||atlas.active||gallery.active){
       if(prints.active){prints.draw(dt,aspect);canvas.dataset.mode='prints';}
       else if(gallery.active){gallery.draw(dt,aspect);canvas.dataset.mode='gallery';}
       else{atlas.draw(dt);canvas.dataset.mode='atlas';}
       frames++;
       if(frames===1)$('loading').style.display='none';
       requestAnimationFrame(frame);return;
     }
     const reached=journey.finish();
     if(reached?.kind==='camp'){
       voyage.finish(reached);
       if(market.camping){
         story.clear();
         canvas.dataset.mode='camp';market.draw(0,aspect);frames++;
         requestAnimationFrame(frame);return;
       }
     }
     if(reached?.reach){
       if(state.fp){state.mapYaw=reached.mooring.heading;state.mapPitch=.83;state.zoom=1;}
       if(reached.challenge){state.yaw=0;fishing(true);line.bait(true);}
       else notify(reached.name+'に到着しました　·　G で釣りをする');
       lastUI=-1;
     }else if(reached&&reached.kind!=='camp')rest.arrive(reached);
     if(lakeMap.open)lakeMap.update(t);
     if(morning.active){
       morning.draw(t,document.hidden?0:dt,aspect);
       const voice=life.observeCat(morning.active&&!memories.open);
       story.update(dt,morning.active&&morning.watchingCat&&!memories.open&&'terrace',voice);
     }else if(rest.active){
       rest.draw(t,dt,aspect);
       story.update(dt,rest.active&&rest.watchingCat&&'rest',life.observeCat(rest.active&&rest.watchingCat));
     }else if(friend.eating||friend.previewing){
       canvas.dataset.mode=friend.eating?'meal':'appearance';
       friend.draw(t,dt,aspect,settings.quality);
     }else simulate(dt);
     frames++;
     if(frames===1){
       $('loading').style.display='none';
       // @preview-only
       if(returnDemo&&!terraceDemo){
         const area=params.get('area');
         market.visitCamp(campPlaces.list[Object.keys(destinations).indexOf(area)]||campPlaces.find('滝下の瀬'));
       }else if(voyageDemo){
         const area=params.get('depart');
         const site=campPlaces.list[Object.keys(destinations).indexOf(area)];
         if(site)voyage.travel(site);else rest.open();
       }else if(creel.campDemo&&!terraceDemo)market.sample();
       // @end-preview
     }
     requestAnimationFrame(frame);
   }catch(err){fail(err);}
 }
 // @preview-only
 if(debug)window.lakeTest={rods,market,calendar,shoals,lakeMap,eddy,blue,strait,hollow,beach,cove,gallery,prints,atlas,morning,goodnight,homeward,journey,rest,line,creel,friend,cat,visit,stroll,pilot,state,settings,scene,camera,renderer,get frames(){return frames;}};
 // @end-preview
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail(Error('WebGL context lost'));});
 canvas.addEventListener('webglcontextrestored',()=>location.reload());
 resize();preset(1);
 // @preview-only
 const voyageDemo=creel.campDemo&&params.has('journey');
 const returnDemo=creel.campDemo&&params.has('return');
 const terraceDemo=creel.campDemo&&params.has('terrace');
 function terraceSeat(watch=false){
   landing();
   const quick={...settings,quality:true,calm:true};
   for(let i=0;i<40&&stroll.mode!=='walk';i++)visit.tick(t,.06,0,0,quick);
   goodnight.tea(watch);
   for(let i=0;i<180&&!morning.active&&goodnight.active;i++)goodnight.advance(t,.06);
 }
 if(creel.demo){
   $('demoBadge').hidden=false;
   if(creel.linkDemo){
     $('demoBadge').textContent='街との連携体験　·　別保存';
     preset(2);
     const {x,z,heading}=destinations.lower();
     pilot.place(x,z,heading);state.pitch=-.156;state.mapYaw=heading;
     fishing(true);shoals.select(0);
   }else if(terraceDemo){
     $('demoBadge').textContent='焚き火の翌朝　·　見本9席　·　保存なし';
     voyage.sample();
     const key=params.get('area');
     const fire=campPlaces.list[Object.keys(destinations).indexOf(key)]||campPlaces.find('滝下の瀬');
     const dawn={season:fire.season,weather:fire.weather,habitat:fire.habitat,time:0};
     pilot.place(-4,-6.8,PI);
     calendar.dawn(dawn);morning.beginDay(dawn);
     terraceSeat(params.has('wildlife'));
   }else if(voyageDemo||returnDemo){
     $('demoBadge').textContent=(returnDemo?'ふたりの帰り道':'焚き火の道案内')+'　·　見本9席　·　保存なし';
     preset(2);voyage.sample();
   }else if(creel.shoalDemo){
     $('demoBadge').textContent=creel.progressDemo?'釣りの成長　·　保存なし':creel.rodDemo?'釣竿の体験　·　保存なし':creel.marketDemo?'売店と焚き火　·　見本3匹　·　保存なし':creel.rareDemo?'希少魚の体験　·　保存なし':'魚影を探す体験　·　保存なし';
     const area=params.get('area')||(creel.progressDemo?'lower':creel.rodDemo?'eddy':creel.campDemo?'falls':null);
     preset(2);
     const {x,z,heading}=Object.hasOwn(destinations,area)?destinations[area]():creel.rareDemo?reaches.lower:destinations.beach();
     if(creel.rareDemo)calendar.sample(lakeWorld.area(x,z));
     pilot.place(x,z,heading);state.pitch=-.156;state.mapYaw=heading;
     fishing(true);
     if(creel.progressDemo)shoals.select(0);
     if(creel.rodDemo){
       const rare=shoals.groups.findIndex(g=>lakeSpecies[g.species].rare);
       if(rare>=0){calendar.equip(lakeSpecies[shoals.groups[rare].species].bait);shoals.select(rare);}
     }
   }else if(anglerPreview){
     const badge=$('demoBadge');
     badge.setAttribute('role','button');badge.tabIndex=0;
     badge.style.pointerEvents='auto';badge.style.cursor='pointer';
     badge.onclick=()=>{badge.blur();if(canBookmark())anglerView((bookmark+1)%anglerScenes.length);};
     badge.onkeydown=e=>{
       if(!canBookmark())return;
       if(e.code==='Enter'||e.code==='Space'){e.preventDefault();e.stopPropagation();badge.click();}
     };
     anglerView(max(0,anglerScenes.indexOf(params.get('scene'))));
   }else if(craftPreview){
     const index=craftViews.findIndex(([id])=>id===params.get('scene'));
     craftView(index<0?0:index,params.get('view')==='aboard');
   }else if(fishPreview){
     const index=fishViews.findIndex(([key])=>key===params.get('area'));
     fishView(index<0?5:index,params.get('view')==='aboard');
   }else if(lightPreview){
     const index=lightViews.findIndex(([key])=>key===params.get('scene'));
     lightView(max(0,index),params.get('view')==='aboard');
   }else if(landPreview){
     const index=landViews.findIndex(([key])=>key===params.get('spot'));
     landView(max(0,index),params.get('view')==='aboard');
   }else if(params.get('demo')==='water'){
     // Isolated preview. Use the same moorings, camera controls, weather
     // and renderer as actual play. No extra buttons in the live HUD.
     const requested=params.get('area');
     const key=Object.hasOwn(destinations,requested)?requested:'lower';
     const {x,z,heading}=destinations[key]();
     const port=key==='lower';
     preset(port?3:2);
     if(params.get('radio')==='live')setTime(lakeSky.current(Date.now()).time);
     pilot.place(x,z,heading);
     state.mapYaw=port?3.03:heading;
     state.pitch=({lower:-.125,beach:-.28,falls:-.035,blue:-.06,eddy:-.23})[key]??-.145;
     state.zoom=key==='beach'?1.65:port?1.37:1;
     view(params.get('view')==='aboard',true);
     $('demoBadge').textContent='水面の体験　·　保存なし';
   }else if(creel.chartDemo){
     $('demoBadge').textContent='広域マップの体験　·　保存なし';
     preset(3);
     if(!params.has('depart'))requestAnimationFrame(lakeMap.show);
   }else if(creel.eddyDemo||creel.blueDemo||creel.hollowDemo||creel.straitDemo||creel.coveDemo||creel.beachDemo){
     const key=params.get('demo'),depart=params.has('depart');
     const [from,approach,pitch]={
       eddy:['strait',-.083,-.178],blue:['beach',-.136,-.052],hollow:['cove',-.073,-.105],
       strait:[null,0,-.066],beach:[null,0,-.136],cove:[null,0,-.073]
     }[key];
     const port=destinations[key](),name=lakeWorld.area(port.x,port.z);
     $('demoBadge').textContent=name+'の体験　·　保存なし';
     preset(2);
     if(!depart||from){
       const {x,z,heading}=depart?destinations[from]():port;
       pilot.place(x,z,heading);state.pitch=depart?approach:pitch;state.mapYaw=heading;
     }else state.mapYaw=0;
     if(depart)lakeMap.suggest(key);
     hint(depart?'広域マップ（0）から「'+name+'」へ':'「釣りをする」 または G で釣りを始めます',6900);
   }else if(creel.galleryDemo){
     $('demoBadge').textContent=creel.corridorDemo?'水族館の魚拓　·　保存なし':'水族館の体験　·　保存なし';
     demoCabin();stroll.yaw=PI;stroll.pitch=.21;stroll.close=true;stroll.zoom=.89;
     gallery.open(creel.corridorDemo);
   }else if(creel.printDemo){
     $('demoBadge').textContent='魚拓の体験　·　保存なし';
     demoCabin();stroll.yaw=PI;stroll.pitch=.21;stroll.close=true;stroll.zoom=.89;
     prints.open();
   }else if(creel.atlasDemo){
     $('demoBadge').textContent='図鑑の体験　·　保存なし';atlas.open();
   }else if(creel.fallsDemo||creel.dragonDemo){
     $('demoBadge').textContent='滝の体験　·　保存なし';
     preset(2);state.mapYaw=0;
     if(creel.leviathanDemo){
       $('demoBadge').textContent='竜釣りの体験　·　保存なし';
       const {x,z,heading}=reaches.dragon;
       pilot.place(x,z,heading);state.pitch=-.055;state.serpentTime=2.8;setTime(2);
       fishing(true);line.bait(true);
     }else if(creel.dragonDemo){
       $('demoBadge').textContent='竜の淵の体験　·　保存なし';
       const {x,z,heading}=reaches.falls;pilot.place(x,z,heading);
       state.pitch=-.025;
     }
     if(!creel.leviathanDemo){
       lakeMap.suggest(creel.dragonDemo?'dragon':'falls');
       hint('広域マップ（0）から「'+(creel.dragonDemo?'竜の淵':'滝下の瀬')+'」へ',9000);
     }
   }else if(creel.strollDemo){
     $('demoBadge').textContent='なかまと散策　·　保存なし';
     const area=params.get('area'),island=area==='island';
     if(area==='cabin'){
       demoCabin();stroll.yaw=3.27;stroll.pitch=.29;
       stroll.walkTo(-1.49,-.18);
     }else{
       preset(island?8:7);landing();
       stroll.yaw=island?2.04:.165;
       stroll.pitch=.27;
     }
     stroll.zoom=aspect<.89?1.18:1.49;
   }else if(creel.morningDemo){
     $('demoBadge').textContent=creel.visitorDemo?'訪問者の体験　·　保存なし':'朝の体験　·　保存なし';
     setTime(0);terraceSeat();
   }else if(creel.nightDemo){
     $('demoBadge').textContent='おやすみ体験　·　保存なし';
     demoCabin();setTime(3);stroll.yaw=-1.93;stroll.pitch=.32;
     goodnight.open();
   }else if(creel.homeDemo){
     $('demoBadge').textContent='帰港体験　·　保存なし';
     preset(3);pilot.place(-9,-18,2.79);state.yaw=0;state.pitch=-.116;
     homeward.open();
   }else if(creel.journeyDemo){
     $('demoBadge').textContent='道案内体験　·　保存なし';
     preset(3);pilot.place(-4,-18.5,PI);state.yaw=0;state.pitch=-.125;
     rest.sampleJourney();voyage.sample();rest.open();
   }else if(creel.placeDemo){
     $('demoBadge').textContent='いつもの場所　·　保存なし';
     preset(3);rest.open();
   }else if(creel.quietDemo){
     $('demoBadge').textContent=creel.albumDemo?'思い出体験　·　保存なし':'釣りのひととき　·　保存なし';
     preset(3);fishing(true);line.down();
   }else if(params.get('demo')==='looks'){
     $('demoBadge').textContent='姿の体験　·　保存なし';
     preset(2);friend.preview();
   }else if(creel.petDemo){
     $('demoBadge').textContent='ふれあい体験　·　保存なし';
     fishing(true);line.down();
   }else creel.open(true);
 }
 // @end-preview
 requestAnimationFrame(frame);
 }
})();
