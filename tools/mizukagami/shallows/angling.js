'use strict';
window.createAngling=function(scene,kit,post,life,boat,s,creel,notify,seekDragon,shoals){
 const T=THREE,$=id=>document.getElementById(id);
 const {sin,cos,min,max,PI,atan2,abs,exp}=Math;
 const clamp=(u,a=0,b=1)=>min(b,max(a,u)),ease=u=>u*u*(3-2*u);
 const zones=shoals.zones,rig=createTackle(scene,kit);
 const target=new T.Vector3(),temp=new T.Vector3(),mouth=new T.Vector3();
 const ui=$('angling'),press=$('cast'),reticle=$('aimReticle');
 const state={active:false,stage:'idle',legend:false,yaw:0,phase:0,progress:0,spot:null,target,zoom:1,tension:0};
 const cloud=window.lakeCloud;
 let cast=null,trace=[],hooked=null,settling=false;
 function abandon(){
   if(!cast||settling)return;
   const castId=cast.id;
   cast=null;trace=[];
   void cloud.send('reelLake',{castId,direction:'miss'});
 }
 async function settle(){
   if(settling||!cast)return;
   settling=true;
   const before=creel.angler;
   // The server replays actual button states and simulation timesteps. We
   // never submit a creature, its size, currency, EXP or a claimed victory.
   const view=await cloud.send('reelLake',{castId:cast.id,direction:hooked,trace});
   settling=false;cast=null;trace=[];
   if(!state.active)return;
   if(!view||!['lakeCatch','lakeLegend'].includes(view.event?.type)){
     drop();stage('miss');return;
   }
   creel.confirmCredit(before,state.legend);
   stage('catch');
 }
 const dragon=createDragonLine(scene,kit,life,post,state,seekDragon,creel);
 function canChallenge(){
   if(creel.canFish(5))return true;
   if(state.legend)dragon.bait(false);
   notify('リヴァイアサンは釣りLv.'+lakeProgress.fishLevels[5]+'で解放されます');
   return false;
 }
 function bait(on){
   if(state.spot?.dragon&&['ready','miss'].includes(state.stage)){
     if(shoals.calendar.special)return shoals.calendar.show(2);
     if((on??!state.legend)&&!canChallenge())return;
     shoals.reset();dragon.bait(on);
   }
 }
 $('dragonBait').onclick=()=>bait();
 $('dragonLog').onclick=()=>{$('creel').click();if(creel.modal.open)$('inLegends').click();};
 const strike=$('strike'),fishRun=$('fishRun'),clock=strike.querySelector('i'),meter=$('dragonMeter');
 const haul=meter.querySelector('.haul i'),dragFill=meter.querySelector('.dragGauge i');
 const label=press.querySelector('span'),hint=$('castText'),rodButton=$('rodOpen');
 const set=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
 let seconds=0,duration=0,elapsed=0,ringDue=0,lastTick=0,pressing=false;
 let equipped,duel,side=0;
 // A cast keeps its equipment until the result, even if another tab changes gear.
 function equip(rod){
   equipped=rod;
   if(state.active&&!['ready','catch','miss'].includes(state.stage))return;
   if(state.rod?.index===rod.index&&state.rod.level===rod.level)return;
   state.rod=rod;rig.setRod(rod.index,rod.level);
   const plus=rod.level?' ＋'+rod.level:'';
   rodButton.querySelector('b').textContent=rod.name.replace('の釣竿','')+plus;
   rodButton.title=rod.name+plus+'　装備・強化（U）';
 }
 let castPan=0,conditions=null,preferred=false;
 let record=null,prize=null,turn=0,actualZoom=1;
 let level=1,rescued=false,signalLeft=0,signalSpan=0;
 // Ease the approach of the fish already on this cast. Do not change its
 // identity, the hook window, the warning, or the pace of an ordinary cast.
 let leisure=0,visited=false,rollTime=0,returning=false;
 // The same draw sets the delay in each tempo. Never roll a second fish.
 const waitSeconds=pace=>((pace===0?2+rollTime:pace===2?18+12*rollTime:2.65+rollTime*2.65)*(level>=25?.8:1)*(preferred&&pace!==2?.78:1));
 function tempo(index){
   if(![0,1,2].includes(index)||state.alert||state.quiet)return;
   if(state.stage==='wait'&&!returning){
     const part=seconds/duration;
     // Preserve the amount of line already approached and leave enough
     // real time for the full ear signal after a late change to fast mode.
     duration=max(waitSeconds(index),level>=2?1.15/max(.0001,1-part):0);
     seconds=duration*part;
   }
   state.pace=index;
 }
 state.pace=1;state.quiet=false;state.still=0;state.drift=0;state.pan=0;state.tilt=0;
 function linger(){
   if(state.stage!=='wait'||visited||state.alert||state.quiet||returning)return;
   visited=true;
   leisure=12;
 }
 function refocus(){
   leisure=0;
   if(state.stage==='wait'){returning=true;seconds=max(seconds,duration-1.65);}
 }
 const signal=$('skillNote');
 function assist(index,detail,time=1.4){
   const skill=kittenGrowth.skills[index];
   signal.querySelector('use').setAttribute('href','#i-'+skill.icon);
   $('skillName').textContent=skill.name;
   $('skillEffect').textContent=detail;
   signal.hidden=false;signal.dataset.kind=skill.icon;signalLeft=signalSpan=time;
   state.assist={kind:'assist',index,phase:0,weight:0,calm:false};
   if(index===0||index===6)life.cue(index===6?'rescue':'signal');
 }
 function resetSignal(){
   state.alert=false;state.assist=null;signalLeft=0;signal.hidden=true;
 }
 // The final skill keeps this very fish and all reel progress. The second
 // timeout ends the encounter, whether it was a missed hook or a loose line.
 function timeout(reason='合わせるのが遅く、魚が離れました'){
   if(level>=99&&!rescued&&state.stage!=='wait'){
     rescued=true;pressing=false;
     if(state.stage==='bite')stage('bite',9);
     else if(state.legend)dragon.rescue();
     else{duel.rescue();state.rush=false;showPull();}
     assist(6,'あと9秒、大丈夫。',2.6);state.alert=true;
     return;
   }
   abandon();drop();stage('miss');pressing=false;
   if(reason)hint.textContent=reason;
 }
 function syncCatch(){
   if(state.stage!=='catch'||state.legend||!record)return;
   const live=creel.records.find(r=>r.id===record.id);
   if(!live){
     drop();shoals.ready(state.spot);state.yaw=state.spot.yaw;state.zoom=1;
     state.progress=state.tension=0;stage('ready');return;
   }
   $('giveCatch').hidden=live.display||creel.level>=99;
   const loot=lakeLink.describe(live);
   $('catchStatus').classList.toggle('hasLoot',!live.display&&!!loot);
   $('catchStatus').textContent=live.display?'水槽で泳いでいます':creel.temp?'魚籠に入りました（今回のみ）':loot||'魚籠に入れました';
 }
 function drop(){
   if(prize)prize.dispose();
   record=prize=duel=null;state.stars=0;
 }
 function close(){
   if(!state.active)return;
   shoals.calendar.clearSpecial();
   abandon();
   drop();resetSignal();dragon.clear();shoals.reset();pressing=false;
   rig.root.visible=false;state.active=false;state.seat=null;state.stage='idle';
   $('anglerPrize').hidden=ui.hidden=true;document.body.classList.remove('fishing');
   document.querySelector('h1').textContent=lakeWorld.area(boat.x,boat.z);
   document.querySelector('#place .kicker').textContent='水鏡の大水域';
   if(s.mode==='walk')for(const obj of Object.values(s.actors))obj.visible=true;
 }
 function stage(name,time=0){
   if(name!=='catch')$('anglerPrize').hidden=true;
   resetSignal();
   seconds=state.phase=0;duration=time;state.stage=name;
   visited=returning=false;leisure=name==='wait'&&creel.petDemo?28:0;
   const words={
     ready:['投げる','ドラッグで釣る方向を調整'],
     casting:['投げています',''],
     wait:['アタリ待ち','ウキが沈むまで、静かに待つ'],
     bite:['合わせる！','ウキが沈んだ！'],
     fight:['巻く','長押しで巻き取る'],
     lift:['釣り上げ中',''],
     catch:['もう一投',''],
     release:['湖へ帰しています',''],
     miss:['もう一投','魚が離れました。次の一投へ']
   };
   ui.dataset.stage=name;
   const [title,text]=words[name];
   label.textContent=title;hint.textContent=text;hint.hidden=!text;
   strike.hidden=name!=='bite';
   if(name==='bite')clock.style.transform='scaleX(1)';
   if(['ready','catch','miss'].includes(name))equip(equipped);
   if(name!=='fight')state.rush=false;
   reticle.hidden=name!=='ready';
   press.disabled=['casting','wait','lift','release'].includes(name);
   $('catchInfo').hidden=$('toTank').hidden=$('giveCatch').hidden=name!=='catch';
   if(name==='bite'||name==='catch'||name==='miss')document.body.classList.remove('clean');
   dragon.enter(name);
   if(name==='bite'){
     hint.textContent=state.direction===1?'魚が右へ走った！　逆へ合わせる':'魚が左へ走った！　逆へ合わせる';
     fishRun.toggleAttribute('data-left',state.direction<0);
   }
   if(name==='fight'){
     meter.hidden=false;
     meter.querySelector('strong').textContent=state.legend?'リヴァイアサン':creel.name(record);
     if(!state.legend)showPull();
   }
   ui.toggleAttribute('data-rare',!state.legend&&!!lakeSpecies[shoals.lock]?.rare);
   if(shoals.ray&&(name==='miss'||name==='catch'))press.querySelector('span').textContent='魚影を探す';
   if(name==='catch'&&state.legend){
     record=creel.landDragon(state.spot,dragon.seconds);
     $('catchSpecies').textContent='リヴァイアサン';
     $('catchSize').textContent=(record.cm/100).toFixed(1);
     $('catchSize').nextSibling.textContent=' m';
     $('catchPlace').textContent='伝説の釣果　／　'+record.spot;
     const loot=lakeLink.describe(record);
     $('catchStatus').classList.toggle('hasLoot',!!loot);
     $('catchStatus').textContent=loot||'猫と釣り上げました　·　'+record.seconds.toFixed(1)+'秒';
   }else if(name==='catch'){
     $('catchSize').nextSibling.textContent=' cm';
     creel.keep(record);
     $('catchSpecies').textContent=creel.name(record);
     $('catchSize').textContent=record.cm.toFixed(1);
     const species=lakeSpecies[record.species];
     $('catchPlace').textContent=(species.rare?'希少魚　／　':species.migrant?'回遊魚　／　':'釣り上げました　／　')+record.spot;
     syncCatch();
   }
   if(['casting','bite','catch','miss'].includes(name))life.cue(name);
 }
 // The seated kitten needs a flat patch within the connected walking area.
 // Leave it beside the angler (off camera) on a narrow or steep bank.
 function findSeat(p){
   if(p.kind==='boat')return null;
   const a=p.yaw,area=s.spot.area;
   for(const side of [-.72,-.44,.52,-.23]){
     for(const along of [1.73,1.51,1.98,1.31]){
       const x=p.x+along*sin(a)+side*cos(a),z=p.z-along*cos(a)+side*sin(a);
       const q=area.nearest(x,z,.17);
       if(!q||!area.clear(s.hero,q))continue;
       if(![[.17,0],[-.17,0],[0,.17],[0,-.17]].every(([u,v])=>
         abs(s.paths.height(q.x+u,q.z+v)-q.y)<.041))continue;
       if(p.kind==='pier'&&q.z< -3.66&&q.x<(q.x<0?-4:11))continue;
       return q;
     }
   }
   return null;
 }
 function start(preferred){
   const p=zones.find(boat,s,preferred);
   if(!p){notify('水面が開けた岸辺や桟橋へ移動してください');return false;}
   shoals.ready(p,state);state.spot=p;state.yaw=p.yaw;state.seat=findSeat(p);
   state.zoom=actualZoom=1;elapsed=state.progress=state.tension=turn=0;pressing=false;
   state.active=true;rig.root.visible=true;
   if(s.mode==='walk')for(const obj of Object.values(s.actors))obj.visible=false;
   ui.hidden=false;document.body.classList.remove('clean');document.body.classList.add('fishing');
   document.querySelector('h1').textContent=p.label;
   stage('ready');return true;
 }
 function hook(dir){
   if(!state.active||state.quiet||cloud?.busy||abs(dir)!==1)return;
   if(state.stage==='wait'){timeout('早合わせです。ウキが沈んでから引こう');return;}
   if(state.stage!=='bite')return;
   if(dir===state.direction){timeout('魚と同じ方向でした。次は逆へ引こう');return;}
   hooked=dir===1?'right':'left';
   life.cue('hook');pressing=false;lastTick=0;
   state.progress=state.legend?(level>=5?.20:.04):duel.progress;
   if(state.progress===1){stage('lift',1.08);return;}
   stage('fight');
   if(level>=5)assist(1,'巻き取り 20％から',level>=75?.85:1.5);
 }
 function showPull(){
   const {mode,rush,run,runs,progress,strain,grace}=duel;
   if(ui.dataset.pull!==mode)ui.dataset.pull=mode;
   set(label,rush?(pressing?'離す！':'そのまま待つ'):'巻く');
   set(hint,grace?'糸を立て直した！　もう一度巻こう':
     mode==='danger'?'糸が切れそう！　すぐ離す':mode==='slack'?'糸が緩んでいる！　長押しで巻く':
     mode==='warning'?'突進が来る！　指を離す':rush?'糸を送る　·　押さずに待つ':
     runs?'長押しで巻く　·　突進したら離す':'長押しで巻き取る');
   set($('dragonRun'),rush?'突進　'+run+' / '+runs:grace?'あと '+Math.ceil(grace)+' 秒':'巻き取り');
   set($('dragonPct'),Math.floor(100*progress)+'%');
   set($('dragState'),mode==='danger'?'限界':mode==='slack'?'緩み':rush?'突進':'巻き時');
   haul.style.transform='scaleX('+progress+')';dragFill.style.transform='scaleX('+strain+')';
 }
 async function down(){
   if(!state.active||state.quiet||cloud?.busy)return;
   if((state.stage==='catch'||state.stage==='miss')&&shoals.ray){
     drop();shoals.ready(state.spot);state.yaw=state.spot.yaw;state.zoom=1;
     stage('ready');return;
   }
   switch(state.stage){
     case 'catch':
       if(state.legend){drop();stage('release',3.25);break;}
       // fall through for another ordinary cast
     case 'miss':case 'ready':
       if(state.legend&&!canChallenge())return;
       shoals.refresh();
       conditions=shoals.calendar.conditions();
       if(!cloud)conditions.run=shoals.calendar.run;

       if(!state.legend&&!creel.useBait(conditions.bait)){
         if(state.stage!=='ready'){
           drop();shoals.ready(state.spot);state.yaw=state.spot.yaw;state.zoom=1;stage('ready');
         }
         shoals.calendar.shop(conditions.bait);return;
       }
       if(cloud){
         if(cloud.cast&&!await cloud.endPrevious())return;
         const {kind,habitat}=state.spot;
         const target=state.legend?5:shoals.lock??null;
         const special=shoals.calendar.special;
         // A pending order is retried by request ID in lake-cloud. Never
         // repeat a guild portion on a recast, miss or new fishing visit.
         if(special&&(target!==null||conditions.bait!==0||!cloud.specialCount(special)||
           special==='dragon'&&cloud.dragonPending))return shoals.calendar.show(2);
         const start=await cloud.send('castLake',{kind,habitat,target,...conditions,bait:state.legend?0:conditions.bait,
           ...(special?{specialBait:special}:{})});
         if(special)shoals.calendar.clearSpecial();
         if(!start||!cloud.cast)return;
         cast=cloud.cast;trace=[];hooked=null;
         conditions={season:cast.season,time:cast.time,weather:cast.weather,bait:cast.bait};
         if(!state.active){abandon();return;}
       }
       castPan=shoals.ray?state.yaw-shoals.ray.yaw:0;
       if(shoals.ray)state.yaw=shoals.ray.yaw;
       state.direction=cast?(cast.direction==='right'?1:-1):Math.random()<.5?-1:1;
       state.support=cast?.support??lakeProgress.bonus(creel.support);
       state.rush=false;side=0;pressing=false;
       level=cast?.catLevel??creel.level;rescued=false;
       drop();state.progress=turn=0;state.zoom=1;stage('casting',.95);break;
     case 'fight':pressing=true;break;
   }
 }
 function up(){pressing=false;}
 function drag(dx){
   const p=state.spot;
   if(state.stage==='ready'&&!state.legend){
     shoals.reset();state.yaw=clamp(state.yaw-dx,p.minYaw,p.maxYaw);dragon.caption();
   }
   else if(state.stage==='catch')turn+=dx;
 }
 function zoom(f){
   if(state.stage!=='catch'&&(!state.legend||['ready','casting','wait'].includes(state.stage)))state.zoom=clamp(state.zoom*f,.88,1.65);
 }
 function draw(t,dt,camera,aspect,night,settings,paused){
   // The action clock can rest without stopping the camera or the lake.
   const lensDt=paused?0:dt;
   if(paused||state.quiet||cloud?.busy)dt=0;
   if(cast&&!settling&&!cloud.busy&&dt>0&&cloud.now>cast.endsAt){
     abandon();drop();stage('miss');pressing=false;
     hint.textContent='一投の時間が過ぎました。もう一度投げてください。';
   }
   if(cast&&state.stage==='fight'&&dt>0)trace.push(pressing?dt:-dt);
   elapsed+=dt;
   // Stretch only the time before the ear signal. For cats with this skill the final 1.15 s always
   // play in real time. Stopping a stroke never triggers a hook or a recast.
   const free=max(0,duration-seconds-(level>=2?1.15:0));
   const slow=leisure>0&&free>0?min(leisure,dt*leisure/(leisure+free)):0;
   leisure-=slow;seconds+=dt-slow;
   if(signalLeft>0&&(signalLeft-=dt)<=0)resetSignal();
   const p=state.spot,a=state.yaw;
   state.phase=duration?clamp(seconds/duration):0;
   let action=state.stage;
   const kick=stage=>{post.ripple(target.x,target.z,t,stage);life.splash(target.x,target.z,t);};
   if(action==='casting'&&state.phase===1){
     if(!state.legend){
       record=cast?cloud.specimen(cast):creel.roll(p,level,shoals.lock,conditions);
       duel=createFishFight(record,state.rod,level,state.support);state.stars=duel.stars;
       state.fishLength=lakeProgress.nearLength(record.cm*.01);
       prize=createPrizeFish(kit,record);scene.add(prize.root);
     }
     rollTime=Math.random();
     preferred=!state.legend&&lakeFishery.preferred(record.species)===conditions.bait;
     kick(1.13);stage('wait',waitSeconds(state.pace));ringDue=t+1;
     if(record?.goldenBonus)assist(4,'金色の魚影を見つけた',.94);
     else if(level>=25)assist(3,'魚が早く寄ってくる',.94);
   }else if(action==='wait'){
     if(state.phase===1){
       stage('bite',state.rod.window+(level>=12?.5:0));kick(.95);
     }else if(level>=2&&duration-seconds<=1.15&&!state.alert){
       state.alert=true;assist(0,'もうすぐ、アタリ',1.2);
     }
   }else if(action==='bite'&&state.phase===1){
     timeout();
   }else if(action==='bite'&&level>=12&&!rescued&&seconds>=state.rod.window&&seconds-dt<state.rod.window){
     assist(2,'合わせる時間 ＋0.5秒',.5);

   }else if(action==='fight'&&state.legend){
     if(!dragon.fight(dt,pressing,level))timeout(null);
     else if(state.progress>=1){pressing=false;stage('lift',4.45);}
     else if(level>=75&&seconds>=.87&&seconds-dt<.87)assist(5,'巻き取り速度 ＋20％',1);
   }else if(action==='release'&&state.phase===1){
     state.tension=state.progress=0;stage('ready');
   }else if(action==='fight'){
     const was=duel.mode;
     duel.step(dt,pressing);
     state.progress=duel.progress;state.tension=duel.tension;state.rush=duel.rush;
     if(duel.mode==='snap'||duel.mode==='loose'){
       life.cue('snap');
       timeout(duel.mode==='snap'?'糸が切れました。突進の前に指を離そう':'糸が緩みました。魚が止まったら巻こう');
     }else if(duel.mode==='done'){
       pressing=false;kick(1.38);stage('lift',1.08);
     }else{
       if(was!==duel.mode){
         if(duel.mode==='warning')life.cue('warning');
         if(was==='warning'){life.cue('rise');kick(1.24);}
         if(duel.mode==='reel'&&was!=='slack')life.cue('signal');
       }
       if(pressing&&!duel.rush&&seconds-lastTick>.12){lastTick=seconds;life.cue('reel');}
       if(level>=75&&seconds>=.87&&seconds-dt<.87)assist(5,'巻き取り速度 ＋20％',1);
       showPull();
     }
   }else if(action==='lift'&&state.phase===1){
     if(cloud)void settle();else stage('catch');
   }
   // The companion follows the active skill's own clock. A new cue can
   // replace the last one immediately, even during a rescue or a fast cast.
   const cue=state.assist;
   if(cue){
     const u=cue.phase=clamp(1-signalLeft/signalSpan);
     cue.calm=settings.calm;
     cue.weight=ease(clamp(min(u*6,(1-u)*4)))*(cue.calm?.32:1);
   }
   action=state.stage;
   state.celebrating=action==='catch'&&lakeSpecies[record?.species]?.rare?clamp(seconds/2.4):0;
   const phase=state.phase,wait=action==='wait',bite=action==='bite',fight=action==='fight',lift=action==='lift',caught=action==='catch';
   if(bite)clock.style.transform='scaleX('+(1-phase)+')';
   if(!fight)state.tension+=((lift?.87:bite?.43:0)-state.tension)*(1-exp(-13*dt));
   const sway=settings.calm?0:1;
   const bob=p.kind==='boat'?.025*sin(t*2.07)+.013*cos(t*3.04):.004*sin(t*2.17);
   // Leave space for the ears below the catch card as the cat grows.
   const rise=p.kind==='boat'&&creel.form?(caught?1:lift?ease(phase):0)*.07*creel.form:0;
   const focus=state.focus||0,still=state.still;
   const swaySide=.064*still*sway*sin(state.drift*.27);
   camera.position.set(p.x+cos(a)*swaySide,p.y+bob*sway*(1-.7*still)+rise-.055*focus+.022*still,p.z+sin(a)*swaySide);
   const pull=fight?.138*state.progress:lift?.138:0;
   const reach=shoals.ray?.distance??p.distance;
   const depth=reach*(1-pull);
   // Reel alignments, spray and the model share the actual position of the hook.
   const force=fight&&!state.legend?duel.force:0;
   const offset=bite?state.direction*(.5+.06*sin(11*seconds)):
     fight?sin(seconds*6)*.25*(1-state.progress)+force*state.direction*(duel?.run%2?1:-1)*.84:0;
   side+=(offset-side)*(1-exp(-8*dt));
   const dart=side;
   let y=.012+.012*sin(t*3.1);
   if(wait&&!state.quiet&&phase>.71&&duration-seconds+leisure<1.55)y-=.037*(1+cos(16*t));
   if(bite)y-=.139+.073*sin(16*seconds);
   if(fight)y-=.053+.044*cos(21*seconds);
   target.set(p.x+sin(a)*depth+cos(a)*dart,y,p.z-cos(a)*depth+sin(a)*dart);
   if(action==='ready'&&shoals.ray){target.x=shoals.ray.x;target.z=shoals.ray.z;}
   // A tethered float trails downstream, then swings back to its line
   // when the tension takes up. Keep the hook, fish and ripple in sync.
   if(p.strait&&(wait||bite)&&!state.quiet){
     const flow=wait?ease(min(1,seconds/.92)):max(0,1-seconds*3);
     target.x+=flow*.045*sin(t*2.08);
     target.z+=flow*(.11+.085*sin(1.43*t+.55*sin(3.54*t)));
     target.y+=flow*.013*sin(8.5*t);
   }
   if(p.eddy&&(wait||bite||fight)){
     const radius=lakeWorld.eddyRadius(target.x,target.z);
     const drag=min(1,seconds*1.6)*min(1,9/radius);
     const drift=drag*(.17+.09*sin(2.5*t)+.025*sin(t*6.3))/radius;
     const dx=target.x+24,dz=target.z+107;
     target.x-=dz*drift;target.z+=dx*drift;
     target.y+=drag*.019*sin(t*5.4);
   }
   if((wait||bite||fight)&&t>ringDue){
     ringDue=t+(wait?1.01:fight?.235:.33);
     post.ripple(target.x,target.z,t,wait?.34:.87);
     if(fight&&(pressing||force>.32)&&sin(t*10)>.12)life.splash(target.x,target.z,t);
   }
   const reelShake=fight?sway*(.0036+.009*force)*sin(seconds*14):0;
   const swing=action==='casting'?.047*sin(PI*phase*2):lift?.044*sin(phase*PI):0;
   // Ease back over the bow as the fish comes out, keeping the kitten
   // beside the catch even when the selected run was well off to one side.
   const display=shoals.ray?(caught?1:lift?ease(phase):0):0;
   const rake=action==='ready'?0:action==='casting'?ease(phase):1-display;
   const pitch=-atan2(p.y,p.distance+(reach-p.distance)*rake)-.044+sway*(swing+reelShake+.003*sin(t*1.97))-.024*pull;
   const pan=castPan*(action==='casting'?1-rake:display)+still*(state.pan+.062*sway*sin(.17*state.drift));
   const tilt=still*(state.tilt+.066+.023*sway*sin(.31*state.drift));
   // Keep the lip, bow and float in the same shot when facing upriver.
   const vista=(p.eddy?.58:p.blue?.93:p.strait?.78:p.hollow?.4:p.beach?.28:p.cove?.38:(p.rapids?1:p.dragon?.77:0)*max(0,cos(a))**3)*(1-focus)*(1-still*.4);
   camera.rotation.set(pitch-.136*focus+tilt+.141*vista,-a-pan,sway*reelShake,'YXZ');
   actualZoom+=((caught||lift||state.legend&&(bite||fight)?1:state.zoom+(1-state.zoom)*focus)-actualZoom)*(1-exp(-8*lensDt));
   camera.fov=((aspect<.74?76:aspect<1.1?66:57)+(aspect<.74?4:14)*vista)/actualZoom;
   camera.aspect=aspect;camera.updateProjectionMatrix();camera.updateMatrixWorld();
   if(!reticle.hidden){
     temp.copy(target).project(camera);
     reticle.style.left=(50+50*temp.x)+'%';reticle.style.top=(50-50*temp.y)+'%';
   }
   if(prize&&(wait||bite||fight)){
     // Follow the very same fish from beneath the float to the landing pose.
     const o=prize.root, length=state.fishLength;
     const approach=wait?1-ease(phase):0;
     const twist=.22*sin(t*(fight?13:5))+(fight?.33:0);
     const run=length*.46+approach*.79;
     const x=target.x-run*cos(a+twist),z=target.z-run*sin(a+twist);
     const h=fight?-.044+.048*sin(t*15):-.108-approach*.42+.036*cos(t*7);
     const ground=lakeWorld.ground(x,z);
     o.visible=ground<-.09&&(!shoals.ray||fight);
     o.position.set(x,max(ground+.061,h),z);
     o.rotation.set(.09*sin(9*t),-a-twist,(fight?.73:.18)+.095*sin(10*t),'YXZ');
     o.scale.setScalar(length);
     prize.update(t);
   }else if(prize){
     const o=prize.root;
     o.visible=true;
     const u=caught?1:ease(phase),arc=sin(PI*u);
     const scale=.81*min(1,aspect);
     const distance=1.35;
     // Frame the catch above the XP card, leaving the cat visible below.
     temp.set(0,(aspect<.8?.58:.505)*distance/camera.projectionMatrix.elements[5],-distance).applyQuaternion(camera.quaternion).add(camera.position);
     o.position.copy(target).lerp(temp,u);o.position.y+=arc*.79+.014*sin(t*2.4)*u;
     o.scale.setScalar((1-u)*state.fishLength+u*scale);
     o.quaternion.copy(camera.quaternion);
     o.rotateY(turn+.16*sin(t*1.86));
     o.rotateZ((1-u)*1.23+.055*sin(t*3.31));
     prize.update(t);
     mouth.set(.48,0,0).multiplyScalar(o.scale.x).applyQuaternion(o.quaternion);
     target.copy(o.position).add(mouth);
   }
   dragon.animate(dt,t,seconds,camera,aspect,night,settings);
   if(bite){
     temp.copy(target).project(camera);
     fishRun.style.left=clamp(50+50*temp.x,14,86)+'%';
     fishRun.style.top='calc('+clamp(50-50*temp.y,36,61)+'% - 17px)';
   }
   rig.root.visible=action!=='miss'&&action!=='release';
   rig.update(t,dt,camera,{target,still,focus,dragon:state.legend,reeling:state.legend?dragon.reeling:pressing&&!state.rush,stage:action,phase,tension:state.tension,night,aspect,lightweight:settings.quality});
 }
 Object.assign(state,{rig,bait,equip,hook,prizeRoot:()=>prize?.root,start,close,draw,down,up,drag,tempo,linger,refocus,syncCatch,zoomBy:zoom,eligible:()=>zones.eligible(s),
   specimenId:()=>state.stage==='catch'?record?.id:null,
   catchId:()=>!state.legend&&state.stage==='catch'?record?.id:null});
 return state;
};
