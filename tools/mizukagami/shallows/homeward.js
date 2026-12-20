'use strict';
// Return from the actual mooring. Walking, boarding, boat motion and the
// cabin doorway stay in their respective controllers for the whole trip.
window.createHomecoming=function(env){
 const {scene,boat,pilot,skiff,cat,stroll:s,visit,line,settings,life,state,notify,view,release,toggle}=env;
 const {sin,cos,atan2,exp,PI,hypot,min,max}=Math;
 const $=id=>document.getElementById(id),body=document.body;
 const choice=$('homeChoice'),hud=$('homeHud'),pause=$('homePause'),night=$('nightStart');
 const standard=createWaterRoute(lakeWorld,pilot),lens=createHomeLens({boat,skiff,cat,state,settings});
 let water=standard,origin=null,proposed=null,travelLimit=120;
 const views={
   '葦の入江':'睡蓮と水鳥を眺めて、葦の茂る入江を出る',
   '灯りの浅瀬':'小屋の灯りを水面に映す岸辺を巡る',
   '白砂の浜':'白い岩のアーチと透き通る浅瀬を巡る',
   '沈み木の淵':'倒木と水鏡に映る森を眺めて帰る',
   '島間の瀬':'一本松の岩島と白波の間を抜ける',
   '青の深み':'青い湖と遠くの峰を見渡しながら帰る',
   '滝下の瀬':'大瀑布を振り返り、水煙の向こうへ',
   '大渦':'渦を巻く水を眺め、外側の流れをたどる',
   '竜の淵':'古代の石柱と光る環を振り返りながら帰る'
 };
 const pier={x:-4,z:-6.8,heading:PI};
 const labels={board:'船へ戻る',boarding:'乗船中',sail:'釣り小屋へ',dock:'小屋の桟橋',land:'上陸中',walk:'灯りの待つ小屋へ',enter:'釣り小屋',home:'ただいま。'};
 const clamp=n=>min(1,max(0,n)),ease=x=>clamp(x)**2*(3-2*clamp(x));
 const arc=a=>atan2(sin(a),cos(a));
 let phase='',bench='',elapsed=0,progress=0,total=0,scenic=false,paused=false,free=false,manual=false;
 let idle=0,aboard=0,yawned=false,onCommit=null;
 const onWater=()=>phase==='sail'||phase==='dock';
 const cinematic=()=>scenic&&onWater()&&!free;
 const mainland=()=>s.mode==='walk'&&s.spot.area.id===0;
 // A saved camp supplies the berth, not the time and sky of the journey.
 function localSky(site){
   if(!site||!window.lakeClimate)return site;
   const {season,time,weather}=window.lakeClimate.current();
   return {...site,season,time,weather};
 }
 function skyLabel(){
   const prefix=window.lakeClimate?'湖の空模様　':'明朝の湖　';
   $('homeDawn').textContent=origin?prefix+lakeCycle.seasons[origin.season]+'・'+lakeCycle.weather[origin.weather]:'';
 }
 function wake(){
   idle=0;
   body.classList.remove('homeIdle');
 }
 function audioLabel(){
   $('homeMusic').setAttribute('aria-pressed',String(settings.audio));
   $('homeMusic').querySelector('span').textContent='環境音 '+(settings.audio?'オン':'オフ');
   $('homeMusic').querySelector('use').setAttribute('href',settings.audio?'#i-onseason':'#i-offseason');
 }
 function open(commit=null,site=null){
   if(choice.open||phase||visit.transition||visit.watching||visit.inside&&!site||!['boat','walk'].includes(s.mode))return;
   if(line.active&&!['wait','miss','ready','catch'].includes(line.stage))return;
   site=localSky(site);
   onCommit=commit;proposed=site;
   release();document.body.classList.remove('clean');
   choice.querySelector('.homeKicker').textContent=site?site.habitat+'　／　'+lakeCycle.describe(site):'灯りの浅瀬　／　帰港';
   $('instantPier').hidden=!!site;
   $('homeFromCamp').hidden=!site;
   $('homeFromCamp').textContent=line.active?'出発すると竿を納めます':'行き先　釣り小屋';
   $('homeDirectText').textContent=site?'猫と船に乗り、まっすぐ釣り小屋へ':mainland()?'猫と歩いて、まっすぐ小屋へ':'小屋の桟橋に船をつけて、ふたりで帰る';
   $('homeScenic').querySelector('small').textContent=site?views[site.habitat]:'沖をゆっくり巡り、猫と'+['朝の光','湖の景色','夕景','夜景'][state.time]+'を眺める';
   body.classList.add('homeChoosing');audioLabel();choice.showModal();
   $('homeBack').focus({preventScroll:true});
 }
 function close(commit){
   const fn=onCommit,fromFire=!!proposed&&!!fn;
   origin=commit?localSky(proposed):null;proposed=onCommit=null;
   body.classList.remove('homeChoosing');choice.close();
   if(commit){
     fn?.();env.prepare();
     if(fromFire)env.atFire(origin);
   }
   // Move key events off the dismissed dialog immediately, even before repaint.
   $(!commit&&fn?(fromFire?'campHome':'restDesk'):'lake').focus({preventScroll:true});
 }
 $('homeBack').onclick=()=>close(false);
 choice.oncancel=e=>{e.preventDefault();close(false);};
 choice.onclick=e=>{if(e.target===choice)close(false);};
 choice.onkeydown=e=>{
   e.stopPropagation();if(e.repeat)return;
   if(e.code==='KeyM')$('homeMusic').click();
   if(e.code==='KeyR')close(false);
 };
 $('homeMusic').onclick=()=>{toggle('audio');audioLabel();};
 $('instantPier').onclick=()=>{close(true);env.instant();};
 $('homeDirect').onclick=()=>start(false);
 $('homeScenic').onclick=()=>start(true);
 function buttons(){
   body.classList.toggle('homeCinema',cinematic());
   body.classList.toggle('homeInside',phase==='home');
   $('homeKind').textContent=scenic?'ふたりの帰り道':'通常の帰港';
   $('homeStage').textContent=paused?'ひと休み':labels[phase];
   $('homeWaters').hidden=!origin||phase==='home';
   if(origin)$('homeWaters').textContent=origin.habitat+'の焚き火から';
   $('homeStop').textContent=phase==='home'?'小屋で過ごす':'中止';
   $('homeStop').title=phase==='home'?'演出を終える（Esc）':'帰港を中止（Esc）';
   $('homeFast').hidden=!(scenic&&phase==='sail');
   $('homeLens').hidden=!['board','walk','sail'].includes(phase);
   $('homeLens').querySelector('use').setAttribute('href',cinematic()?'#i-eye':scenic&&onWater()?'#i-scenery':(s.mode==='boat'?state.fp:s.close)?'#i-map':'#i-eye');
   $('homeLens').title=cinematic()?'自由に見回す（V）':scenic&&onWater()?'おまかせ視点（V）':'視点を切り替える（V）';
   pause.hidden=!['board','walk','sail','dock'].includes(phase);
   pause.title=paused?'再開（Space）':'一時停止（Space）';
   pause.setAttribute('aria-label',paused?'再開':'一時停止');
   pause.querySelector('use').setAttribute('href',paused?'#i-playseason':'#i-pauseseason');
   hud.dataset.paused=String(paused);
 }
 function stage(next){
   phase=next;elapsed=0;progress=0;
   hud.dataset.stage=next;
   if(!onWater())life.purr(0);
   if(next==='sail'||(next==='home'&&!scenic))wake();
   buttons();
 }
 function end(reason,bedtime=false){
   if(!phase)return;
   const inside=phase==='home';
   if(inside&&!bedtime)visit.endWelcome();
   water.stop();water=standard;visit.clear();s.stop();release();
   if(origin&&!bedtime)env.leaveFire(origin);
   origin=null;
   life.homeward('',false,0);life.purr(0);
   phase=bench='';paused=false;free=false;scenic=false;
   hud.hidden=night.hidden=true;hud.classList.remove('greet','atBench');delete hud.dataset.stage;
   body.classList.remove('returningHome','homeCinema','homeInside','homeIdle','clean');
   $('places').disabled=false;
   env.changed();$('lake').focus({preventScroll:true});
   if(reason&&!inside)notify(reason);
 }
 night.onclick=()=>{
   if(bench!=='choose')return;
   const fire=origin;
   end('',true);env.sleep(fire);
 };
 function cancel(){end('帰り道の案内を終了しました');}
 function fail(){end('小屋までの道が見つかりません。少し移動してからお試しください。');}
 function pauseTrip(){
   if(!phase||pause.hidden)return;
   paused=!paused;
   if(paused){boat.speed=boat.turn=s.hero.speed=s.cat.speed=0;life.purr(0);}
   wake();buttons();
 }
 function resetBow(){
   Object.assign(state,{yaw:0,pitch:-.14,fovZoom:1,portrait:false});
   view(true,true);
 }
 function switchLens(){
   if(!phase||$('homeLens').hidden)return;
   wake();
   if(scenic&&onWater()){free=!free;resetBow();}
   else view(s.mode==='boat'?!state.fp:!s.close);
   buttons();
 }
 function scenicRoute(){
   const east=boat.x>3;
   let route;
   // Give even the nearest anchorage a broad arc out into open water.
   if(boat.z<-20){
     route=[[east?8:-6,-19],[east?1.6:-.3,-13.6]];
   }else if(boat.x<-8||boat.x>7){
     route=[[east?6:-8,-15.2],[east?.3:-3,-18.8],[east?-3.2:-.1,-14.4]];
   }else{
     route=[[east?-6.7:1.9,-12.6],[east?-5:1,-18.2],[east?-.4:-4.8,-16]];
   }
   route.push([-4,-10.45]);
   return route.map(([x,z])=>({x,z})).filter(p=>hypot(p.x-boat.x,p.z-boat.z)>2.1);
 }
 function sail(){
   free=false;stage('sail');
   if(origin){
     if(water===standard)water=createCampReturnRoute(origin,pilot);
     if(!water.plan(pier,scenic))return fail();
   }else{
     const via=scenic?scenicRoute():[];
     if(!water.plan(pier,via,scenic?1.14:3.7)&&!water.plan(pier,[],scenic?1.12:3.7))return fail();
   }
   total=water.remaining;travelLimit=max(120,water.seconds+15);
   lens.reset(total,origin);
   if(scenic||state.fp)resetBow();
   else state.zoom=max(1.46,state.zoom);
 }
 function walk(){
   stage('walk');manual=false;
   visit.approach('enter');
   if(!visit.pending)return fail();
 }
 function start(slow){
   close(true);
   scenic=slow;paused=free=manual=false;aboard=idle=0;yawned=false;
   hud.hidden=false;body.classList.add('returningHome');$('places').disabled=true;
   if(s.mode==='boat')sail();
   else if(mainland()&&!scenic)walk();
   else{stage('board');s.action();if(!s.returning)fail();}
 }
 pause.onclick=pauseTrip;$('homeLens').onclick=switchLens;
 $('homeStop').onclick=()=>{
   if(bench!=='choose'||!visit.welcoming)return cancel();
   // Let the cat hop down before returning control to the walker.
   bench='leave';night.hidden=hud.hidden=true;
 };
 $('homeFast').onclick=()=>{
   if(phase!=='sail'||!scenic)return;
   scenic=paused=false;wake();sail();
 };
 function trackPath(dt){
   if(manual||settings.calm||!s.course.length)return;
   const p=s.course[0],dx=p.x-s.hero.x,dz=p.z-s.hero.z;
   if(hypot(dx,dz)<.25)return;
   const a=atan2(dx,-dz)+(phase==='walk'?-.28:.33);
   s.yaw+=arc(a-s.yaw)*(1-exp(-2.6*dt));
   s.pitch+=(.41-s.pitch)*(1-exp(-dt*3.1));
 }
 function advance(t,dt){
   if(!phase)return;
   if(origin&&window.lakeClimate){
     const {season,time,weather}=window.lakeClimate.current();
     if(season!==origin.season||time!==origin.time||weather!==origin.weather){
       Object.assign(origin,{season,time,weather});
       if(bench==='choose')skyLabel();
     }
   }
   // Hold the shared bench pose. The room and kitten still animate in visit.draw.
   if(bench==='choose')return;
   if(paused){life.homeward(phase,scenic,progress,origin);return;}
   elapsed+=dt;idle+=dt;
   if(elapsed>(phase==='sail'?travelLimit:120))return fail();
   if(onWater())aboard+=dt;
   if(phase==='sail'){
     const done=water.update(dt);
     progress=total>.01?clamp(1-water.remaining/total):1;
     if(done)stage('dock');
   }else if(phase==='dock'){
     progress=clamp(elapsed/(scenic?2.1:.52));
     if(progress===1){
       if(!s.where(true)?.pier)return fail();
       stage('land');s.action();
     }
   }else{
     visit.tick(t,dt,0,0,settings);
     if(phase==='board'||phase==='boarding'){
       if(s.mode==='boat')sail();
       else if(s.mode==='boarding'&&phase!=='boarding')stage('boarding');
       else if(phase==='board')trackPath(dt);
     }else if(phase==='land'){
       if(s.mode==='walk')walk();
     }else if(phase==='walk'){
       if(visit.transition)stage('enter');
       else trackPath(dt);
     }else if(phase==='enter'){
       if(visit.inside&&!visit.transition&&!s.goal){
         stage('home');visit.welcome();
       }
     }else if(phase==='home'){
       progress=visit.welcomeProgress;
       if(bench==='leave'){if(!visit.welcoming)end();return;}
       if(visit.settledTogether()||!visit.welcoming){
         bench='choose';wake();night.hidden=false;hud.classList.add('atBench');
         skyLabel();
       }
     }
   }
   body.classList.toggle('homeIdle',(cinematic()||phase==='home'||scenic&&['land','walk','enter'].includes(phase))&&idle>3.8);
   hud.classList.toggle('greet',phase==='home'&&progress>.25&&!bench);
   $('homeProgress').style.transform='scaleX('+(phase==='sail'?progress:1)+')';
   life.homeward(phase,scenic,progress,origin);
 }
 // The kitten stays planted on its cushion. Let it follow the lake, turn to
 // the angler, blink and perk up as the familiar timber pier comes into view.
 function watch(){
   if(!onWater())return null;
   const p=phase==='dock'?1:progress,wait=phase==='dock'?progress:0;
   const glance=ease((p-.29)/.14)*(1-ease((p-.68)/.14));
   const look=ease((p-.77)/.19)*(1-ease(wait/.8));
   let gesture=null;
   const motion=(kind,a,b)=>{
     if(p<=a||p>=b)return;
     const u=(p-a)/(b-a);
     gesture={kind,phase:u,weight:ease(u/.18)*ease((1-u)/.2)};
   };
   if(scenic){
     motion('groom',.025,.195);
     motion('yawn',.205,.365);
     motion('tilt',.439,.587);
     motion('doze',.593,.756);
     if(p>.264&&!yawned){yawned=true;life.cue('yawn');}
   }else motion('tilt',.19,.71);
   life.purr(paused?0:glance*.66);
   const yaw=-.25+.59*sin(aboard*1.36);
   const toPlayer=max(glance,ease(wait/.8));
   return {yaw:yaw*(1-toPlayer)*(1-look)-1.13*toPlayer+1.17*look,
     lift:.09+.066*cos(aboard*1.73)+.26*toPlayer+.11*look,gesture,alert:look>.72};
 }
 function camera(cam,t,dt,aspect){
   if(cinematic())lens.draw(cam,t,paused?0:dt,aspect,progress,phase);
 }
 function drag(){manual=true;wake();}
 return {open,cancel,wake,advance,watch,camera,drag,pause:pauseTrip,switchLens,
   get origin(){return origin;},
   get active(){return !!phase;},get choosing(){return choice.open;},get phase(){return phase;},
   get scenic(){return scenic;},get paused(){return paused;},get progress(){return progress;},
   get shot(){return cinematic()?lens.shot:'';},get cinematic(){return cinematic();},
   get rower(){return lens.showRower;},get points(){return phase==='sail'?water.points:s.course;}};
};
