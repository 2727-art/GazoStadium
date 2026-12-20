'use strict';
// The daybed is in the walkable room. Reuse the aquarium's close-up rig,
// then give the actor, the room lights and the original mooring back.
window.createGoodnight=function(env){
 const {visit:v,stroll:s,life,settings,release,halt,changed,notify,toggle,setTime,state}=env;
 const {daybed,landing}=v;
 const {actors,cat,hero}=s;
 const {PI,hypot,min,max,sin,cos,atan2,exp}=Math;
 const $=id=>document.getElementById(id),body=document.body;
 const hud=$('nightHud'),caption=$('nightCaption'),veil=$('nightVeil');
 const clamp=x=>min(1,max(x,0)),smooth=x=>x*x*(3-2*x);
 const fade=(x,a,b)=>smooth(clamp((x-a)/(b-a)));
 const turn=(a,b,k)=>a+atan2(sin(b-a),cos(b-a))*k;
 const duration={hop:.58,settle:9,sleep:6.5,dawn:1.2,wake:6.5,rise:1.6};
 const trail={porch:'テラスへ',seat:'朝のひととき',back:'小屋に戻る',walk:'長椅子へ',exit:'小屋を出る'};
 let stage='',seconds=0,p=0,idle=0,held=false,target=null,breath=0,from=1,saved=null;
 let climate=null,roomTime=-1;
 // The bedtime sequence borrows the real season and sky. Its night and
 // dawn belong only to this camera, never to the active fishing calendar.
 function syncSky(){
   if(!climate||!window.lakeClimate)return;
   const {season,weather}=window.lakeClimate.current();
   if(season===climate.season&&weather===climate.weather)return;
   Object.assign(climate,{season,weather});
   if(stage==='morning')showSky();
 }
 function showSky(){
   $('morningSky').textContent=climate?'灯りの浅瀬　／　'+lakeCycle.describe(climate):'';
 }
 function audio(){
   const button=$('nightAudio');
   button.setAttribute('aria-pressed',String(settings.audio));
   button.querySelector('use').setAttribute('href',settings.audio?'#i-onseason':'#i-offseason');
 }
 function sound(){toggle('audio');audio();wakeUI();}
 function focus(){ $('lake').focus({preventScroll:true}); }
 function ready(){
   return !stage&&env.available()&&v.inside&&!v.welcoming&&!v.watching&&
     !v.amount&&!v.transition&&s.mode==='walk';
 }
 function open(){
   if(!ready())return false;
   sleep();return true;
 }
 function wakeUI(){
   idle=0;hud.classList.remove('quietNight');body.classList.remove('clean');
 }
 function setHold(on){
   held=on;
   $('watchSleep').setAttribute('aria-pressed',String(on));
   $('watchSleep').querySelector('span').textContent=on?'自動再生に戻す':'寝顔を眺める';
   wakeUI();
 }
 function enter(next){
   stage=next;seconds=p=0;hud.dataset.stage=next;
   $('nightSteps').hidden=next!=='settle'&&next!=='sleep';
   $('morningChoice').hidden=next!=='morning';
   $('morningTrail').hidden=!trail[next];
   if(trail[next])$('morningTrail').querySelector('span').textContent=trail[next];
   const greeting=next==='sleep'?'今日も、おつかれさま。':next==='wake'?'おはよう。':'';
   if(greeting)caption.textContent=greeting;
   caption.classList.remove('show');
   if(next==='settle'||next==='morning'||next==='exit')wakeUI();
   if(next==='sleep')breath=0;
   if(next==='wake'){
     if(climate){
       climate.time=0;
       if(!window.lakeClimate)env.calendar.dawn(climate);
     }else setTime(0);
     env.morning.beginDay(climate);
   }
   if(next==='morning'){
     showSky();
     focus();
   }
 }
 function begin(){
   halt();s.lead(null);s.close=true;s.zoom=1;
   target=null;breath=0;
   audio();setHold(false);hud.hidden=false;body.classList.add('goodnight');
   $('notice').classList.remove('show');focus();
 }
 // In the cabin we walk to the daybed. After a trip the cat is already
 // there, so let the return animation finish without a second jump.
 function sleep(fire){
   const together=v.stayOnBed();
   const sky=window.lakeClimate?.current()??fire;
   climate=sky?{habitat:fire?.habitat,season:sky.season,weather:sky.weather,time:3}:null;
   if(!climate)setTime(3);
   begin();
   if(together){enter('tuck');return;}
   enter('walk');
   // Stand to the side so the angler leaves the frame as the lens approaches.
   s.walkTo(-2.5,.625);s.catTarget=landing;
   if(!s.goal)stop('長椅子のそばまで移動してみてください');
 }
 function onBed(){
   const {root,pad}=v.room.seated;
   saved={position:root.position.clone(),rotation:root.quaternion.clone(),scale:root.scale.clone(),pad:pad.visible};
   pad.visible=false;root.position.set(daybed.x,daybed.y,daybed.z);
   root.rotation.set(0,PI/2+.20,0);root.scale.setScalar(.0119);
   actors.k.visible=actors.catShadow.visible=false;
   v.bedPose=(t,light)=>{
     const scene=stage==='dawn'?(from<1?'settle':'sleep'):stage;
     root.visible=stage!=='rise'||seconds<.3;
     if(root.visible)v.room.seated.update(t,light?1:2,{
       bedtime:{stage:scene,p:stage==='dawn'?from:p,breath,calm:settings.calm},yaw:.025,lift:.06
     });
   };
 }
 function restore(){
   if(!saved)return;
   const {root,pad}=v.room.seated;
   root.visible=false;root.position.copy(saved.position);root.quaternion.copy(saved.rotation);
   root.scale.copy(saved.scale);pad.visible=saved.pad;saved=null;
   v.room.bedtime.set('');v.bedPose=null;
 }
 function grounded(){
   actors.h.visible=actors.humanShadow.visible=actors.k.visible=actors.catShadow.visible=true;
   actors.k.position.set(cat.x,cat.y,cat.z);actors.k.rotation.set(0,-cat.heading,0,'YXZ');
   actors.catShadow.position.set(cat.x,cat.y+.016,cat.z);
 }
 function stop(message=''){
   if(stage==='tuck')v.endWelcome();
   restore();
   if(v.inside&&s.mode==='walk')grounded();
   s.stop();s.lead(null);v.clear();release();
   stage='';seconds=p=0;life.bedtime('');
   if(climate){climate=null;env.restoreCalendar();}
   hud.hidden=true;veil.style.opacity=0;delete hud.dataset.stage;
   body.classList.remove('goodnight','clean');changed();focus();
   if(message)notify(message);
 }
 function jump(t,q,down,dt){
   const a=down?1-q:q,arc=4*a*(1-a);
   actors.k.visible=true;actors.catShadow.visible=a<.22;
   const heading=down?PI/2+.2*(1-q):-PI/2+PI*fade(q,.3,1)+.2*q;
   s.poseCat(landing.x+(daybed.x-landing.x)*a,daybed.y*a+.31*arc,
     landing.z+(daybed.z-landing.z)*a,heading,arc,t,settings.quality,dt);
 }
 function bedside(t,dt){
   if(stage==='tuck'){
     v.tick(t,dt,0,0,settings);
     if(v.welcoming)return;
     s.catTarget=landing;
     onBed();enter('settle');
   }
   if(stage==='walk'){
     s.catTarget=landing;
     s.update(t,dt,0,0,settings.quality,settings.calm);
     s.yaw=turn(s.yaw,-1.92,1-exp(-dt*2.6));
     s.pitch+=(.35-s.pitch)*(1-exp(-dt*3));
     if(!s.goal&&hypot(cat.x-landing.x,cat.z-landing.z)<.045){
       cat.x=landing.x;cat.z=landing.z;cat.speed=0;enter('hop');
     }
   }
   if(stage==='hop'){
     s.yaw=turn(s.yaw,-1.92,1-exp(-dt*6));
     hero.heading=turn(hero.heading,-PI/2,1-exp(-dt*9));actors.h.rotation.y=-hero.heading;
     jump(t,p,false,dt);
     if(p===1){onBed();enter('settle');}
   }
   if(stage==='settle'&&p===1)enter('sleep');
   if(stage==='sleep'){
     breath+=dt;
     if(seconds<4.92)caption.classList.add('show');else caption.classList.remove('show');
     if(p===1&&!held)morning();
   }
   if(stage==='dawn'){
     breath+=dt;veil.style.opacity=fade(p,0,.89);
     if(p===1)enter('wake');
   }
   if(stage==='wake'){
     veil.style.opacity=1-fade(seconds,.08,1.56);
     caption.classList.toggle('show',seconds>2.7&&seconds<5.66);
     if(p===1)enter('morning');
   }
   if(stage==='rise'){
     if(seconds>=.3){
       const down=clamp((seconds-.3)/.59);
       jump(t,down,true,dt);
       if(down===1)cat.heading=PI/2;
     }
     if(p===1){
       restore();grounded();s.lead(null);life.bedtime('');
        if(target==='tea')depart();
        else if(target==='sail')launch();
        else stop();
       return;
     }
   }
   if(saved){
     const skipping=stage==='dawn'&&from<1;
     const scene=stage==='dawn'?(skipping?'settle':'sleep'):stage;
     const progress=stage==='dawn'?from:p;
     const time=scene==='sleep'?breath:skipping?from*duration.settle:seconds;
     actors.h.visible=actors.humanShadow.visible=(scene==='settle'&&time<1.58)||stage==='rise';
     v.room.bedtime.set(scene,time,progress,settings.calm,climate?climate.weather===2:settings.rain,climate);
     life.bedtime(scene,time,progress,climate,v.room.seated);
   }
 }
 function morning(){
   if(stage==='settle'||stage==='sleep'){
     from=stage==='settle'?p:1;enter('dawn');
   }
 }
 function rise(next){
   if(stage!=='morning')return;
   target=next;enter('rise');focus();
 }
 function launch(){
   if(stage)stop();
   env.sail();
 }
 function tea(watch=false){
   if(stage==='morning')return rise('tea');
   if(stage||(!window.lakeClimate&&state.time!==0)||!env.available()||v.transition||v.watching||v.amount||s.mode!=='walk')return;
   if(!v.inside&&s.spot?.area.id!==0)return;
   begin();target=watch?'wild':'tea';
   if(v.inside)depart();else porch();
 }
 function porch(){
   enter('porch');s.walkTo(-5.625,1.75);
   if(!s.goal)stop('小屋の玄関の近くからお試しください');
 }
 function fromTerrace(next){
   if(window.lakeClimate){climate=null;env.restoreCalendar();}
   enter('seat');target=next;veil.style.opacity=1;
   s.yaw=next==='sail'?1.04:1.95;wakeUI();focus();
 }
 function depart(){
   enter('exit');v.approach('exit');
   if(!v.pending)stop('玄関のそばへ移動してみてください');
 }
 function outside(t,dt){
   v.tick(t,dt,0,0,settings);
   if(stage==='exit'&&!v.inside&&!v.transition)porch();
   if(stage==='porch'&&!s.goal)enter('seat');
   if(stage==='seat'){
     const entering=target==='tea'||target==='wild';
     const opacity=fade(seconds,0,.55);
     veil.style.opacity=entering?opacity:1-opacity;
     if(opacity===1){
       if(entering){enter('tea');env.morning.open(fromTerrace,target==='wild',climate);}
       else if(target==='sail')launch();
       else if(target==='cabin'){enter('back');v.approach('enter');if(!v.pending)stop();}
       else stop();
     }
     return;
   }
   if(stage==='back'&&v.inside&&!v.transition&&!s.goal){stop();return;}
   if(s.mode==='walk'&&!v.transition&&s.course.length){
     const point=s.course[0];
     const a=atan2(point.x-hero.x,hero.z-point.z);
     if(!settings.calm)s.yaw=turn(s.yaw,a-.31,1-exp(-dt*2.65));
   }
 }
 function advance(t,dt){
   syncSky();
   seconds+=dt;idle+=dt;p=duration[stage]?clamp(seconds/duration[stage]):0;
   if(seconds>60&&!['sleep','morning'].includes(stage))return stop('ここから自由に移動できます');
   if(trail[stage]&&stage!=='walk')outside(t,dt);
   else bedside(t,dt);
   if(!stage)return;
   hud.classList.toggle('quietNight',idle>3.7&&!hud.querySelector(':focus-visible'));
 }
 function keys(e){
   const k=e.code;
   if(k==='Tab'){wakeUI();return;}
   if(e.target.closest('button')&&['Space','Enter'].includes(k))return;
   e.preventDefault();if(e.repeat)return;
   if(k==='KeyM')sound();
   else if(k==='KeyC'&&stage==='morning')tea();
   else if(k==='KeyH')body.classList.toggle('clean');
   else if(k==='Escape')stop();
   else if((k==='Space'||k==='Enter')&&stage==='morning')rise('sail');
   else if(k==='Space'&&['settle','sleep'].includes(stage))morning();
   else if(['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(k)&&trail[stage])stop();
   else wakeUI();
 }
 function updateRoom(enabled){
   const show=enabled&&v.inside&&!stage&&!v.welcoming;
   const terrace=$('toTerrace');
   terrace.hidden=!enabled||!!stage||(!window.lakeClimate&&state.time!==0)||(!v.inside&&hypot(hero.x+5,hero.z-1.75)>4.2);
   if(window.lakeClimate&&roomTime!==state.time){
     roomTime=state.time;
     const title=roomTime===0?'朝のひととき':'テラスでひと休み';
     terrace.title=title+'（C）';
     terrace.lastChild.textContent=title;
   }
   $('nightOpen').hidden=!show||state.time===0;
   $('dawnSail').hidden=!show||state.time!==0;
 }
 $('toTerrace').onclick=$('wakeTea').onclick=()=>tea();
 $('nightOpen').onclick=open;v.onBed=open;
 $('nightAudio').onclick=sound;
 $('nightStop').onclick=()=>stop();
 $('watchSleep').onclick=()=>{setHold(!held);focus();};
 $('toMorning').onclick=()=>{morning();focus();};
 $('stayInside').onclick=()=>rise('cabin');
 $('setSail').onclick=()=>rise('sail');
 $('dawnSail').onclick=()=>{if(ready())launch();};
 return {open,sleep,tea,updateRoom,advance,wakeUI,keys,
   get climate(){return climate;},
   get active(){return !!stage;},get stage(){return stage;},get seconds(){return seconds;},
   get progress(){return p;},get held(){return held;}};
};
