'use strict';
// The leader, fish and camera share one position for the hook in lake metres.
// The clock advances only with the angling simulation, including during a jump.
window.createDragonLine=function(scene,kit,life,post,line,seekDragon,creel){
 const {PI,sin,cos,min,max,exp,atan2,hypot}=Math;
 const clamp=(v,a=0,b=1)=>min(b,max(a,v));
 const smooth=v=>{v=clamp(v);return v*v*(3-2*v);};
 const lerp=(a,b,w)=>a+(b-a)*w;
 const $=id=>document.getElementById(id);
 const ui=$('angling'),button=$('dragonBait'),meter=$('dragonMeter'),cast=$('cast');
 const label=cast.querySelector('span'),hint=$('castText');
 const bar=meter.querySelector('.haul i'),drag=meter.querySelector('.dragGauge i');
 const marks=[.24,.53,.8],waves=[2.6,3.14,2.78];
 const pose={x:0,y:0,z:0,yaw:0,pitch:0,flex:1,blend:0,jaw:0,time:0,surge:0,burst:0,roll:0};
 let spray,active=false,clock=0,run=-1,elapsed=0,runTime=0,count=0,strain=0,slack=0;
 let pulse=0,breakText='',reeling=false,oldPhase=0,shake=0,last='',reelAt=0;
 let from=null,grace=0,recoveredAt=-1;
 const set=(o,s)=>{if(o.textContent!==s)o.textContent=s;};
 // The fish needs a broad turning circle. A narrow berth can still fish
 // normally, or the angler can paddle back by the same collision-checked route.
 function room(){
   const p=line.spot;
   if(!p?.dragon||p.distance<6||p.distance>8)return false;
   const a=line.yaw,x=p.x+sin(a)*p.distance,z=p.z-cos(a)*p.distance;
   return x>17&&x<31&&z< -56&&z> -69&&hypot(x-24,z+64)<8.2;
 }
 function updateButton(){
   const ready=line.stage==='ready'||line.stage==='miss';
   button.hidden=!ready||!line.spot?.dragon;
   if(button.hidden)return;
   const locked=!creel.canFish(5);
   button.disabled=locked;
   button.title=locked?'釣りLv.'+lakeProgress.fishLevels[5]+'でリヴァイアサンに挑戦できます':'餌の切り替え（F）';
   button.setAttribute('aria-pressed',line.legend);
   set(button.querySelector('span'),locked?'竜はLv.'+lakeProgress.fishLevels[5]+'から':line.legend?'通常の餌へ':room()?'竜を狙う':'竜の釣り場へ');
 }
 creel.changes.addEventListener('change',updateButton);
 function caption(){
   updateButton();
   if(button.hidden)return;
   if(line.stage==='ready'){
     set(label,line.legend?'竜の餌を投げる':'投げる');
     set(hint,line.legend?'ウキが沈んだら、魚と逆へ引こう':'ドラッグで釣る方向を調整');
   }else if(breakText)set(hint,breakText);
 }
 function bait(on=!line.legend){
   if(!line.active||!line.spot?.dragon||line.quiet||!['ready','miss'].includes(line.stage))return;
   if(on&&!room()){seekDragon();return;}
   if(!on){line.dragonPose=null;spray?.clear();}
   line.zoom=1;
   line.legend=on;ui.toggleAttribute('data-legend',on);caption();
 }
 function clear(){
   line.dragonPose=null;line.rush=false;active=false;
   meter.hidden=true;line.legend=false;line.strain=0;
   ui.removeAttribute('data-legend');ui.removeAttribute('data-pull');
   $('dragonLog').hidden=true;spray?.clear();breakText='';
 }
 function enter(name){
   meter.hidden=true;ui.removeAttribute('data-pull');$('dragonLog').hidden=true;
   caption();
   if(!line.legend)return;
   oldPhase=0;
   if(name==='casting'){
     spray??=createDragonSpray(scene,kit);line.dragonPose=null;spray.clear();
     active=false;elapsed=clock=count=pulse=slack=reelAt=shake=grace=0;recoveredAt=-1;
     breakText=last='';run=-1;line.rush=false;line.strain=strain=.24;
     pose.burst=pose.surge=0;
   }
   if(name==='bite'&&!active){active=true;pulse=.86;life.cue('breach');}
   if(name==='fight'){
     meter.hidden=false;
     set(hint,'長押しで巻く　・　突進したら離す');
     pulse=.78;last='';reeling=false;
   }
   if(name==='lift'){
     from={...pose};line.rush=false;reeling=false;life.cue('rise');
   }
   if(name==='catch'){
     set(label,'湖へ帰す');$('dragonLog').hidden=false;
     $('toTank').hidden=$('giveCatch').hidden=true;
     life.cue('landed');
   }
   if(name==='release'){from={...pose};life.cue('return');}
   if(name==='ready'||name==='miss'){
     if(name==='miss'){from={...pose};pulse=.74;}
     else{line.dragonPose=null;spray?.clear();}
     line.rush=false;line.strain=0;active=false;
     if(name==='miss')set(hint,breakText||'竜は深く潜っていった。もう一度、合わせよう');
   }
 }
 function rescue(){
   // Rewind this run to its warning instead of letting it pass during the
   // kitten's rescue. Holding the old input can never complete a run.
   from={...pose};recoveredAt=elapsed;run=-1;runTime=slack=0;grace=9;
   line.rush=reeling=false;line.strain=strain=.22;breakText=last='';
   ui.dataset.pull='reel';
   set(label,'巻く');set(hint,'糸を立て直した！　もう一度巻こう');
   set($('dragState'),'巻き時');set($('dragonRun'),'あと 9 秒');
   drag.style.transform='scaleX('+strain+')';
 }
 // Each run is gated by the line retrieved, so waiting without reeling
 // can never tire the fish out. Holding through a run will part the leader.
 function fight(dt,pressed,level){
   elapsed+=dt;reeling=pressed;
   if(grace>0){
     if(!pressed){
       grace=max(0,grace-dt);
       set($('dragonRun'),'あと '+Math.ceil(grace)+' 秒');
       if(grace>1e-8)return true;
       breakText='糸が緩んだ。竜が止まったら巻き取ろう';
       life.cue('snap');return false;
     }
     grace=0;
   }
   let warning=false,force=0;
   if(run<0){
     if(pressed){
       slack=0;
       const boost=1+(line.support.reel+line.support.large+line.support.dragon)/100;
       const gain=dt*(line.rod.power/100)*boost*(level>=75?1.2:1)*(.10+.012*cos(elapsed*3.2));
       line.progress=min(marks[count]??1,line.progress+gain);
       if(elapsed>=reelAt){life.cue('reel');reelAt=elapsed+.117;}
     }else slack+=dt;
     strain=lerp(strain,pressed?.48+.12*sin(4.16*elapsed):.065,1-exp(-3.6*dt));
     if(count<3&&line.progress>=marks[count]){
       run=count;runTime=0;life.cue('warning');slack=0;strain=max(.30,strain);
     }
   }
   if(run>=0){
     runTime+=dt;
     warning=runTime<.68;
     const u=clamp((runTime-.68)/waves[run]);
     force=sin(PI*u);
     if(!warning){
       if(runTime-dt<.68){life.cue('rise');pulse=1.16;}
       if(pressed)strain+=dt*(.48+.37*force)*(100-line.support.load)/line.rod.strength;
       else strain=lerp(strain,.31+.28*force,1-exp(-5.2*dt));
       if(u>.7&&(runTime-dt-.68)/waves[run]<=.7){pulse=1.79;life.cue('breach');}
       if(strain<1&&u>=1){run=-1;count++;life.cue('signal');}
     }else if(!pressed)strain=max(.17,strain-dt*.65);
   }
   line.rush=run>=0;line.strain=clamp(strain);
   if(strain>=1||slack>=8){
     breakText=strain>=1?'糸が切れた。突進の合図で指を離そう':'糸が緩んだ。竜が止まったら巻き取ろう';
     life.cue('snap');return false;
   }
   const danger=strain>.74,loose=slack>=3.8;
   const mode=danger?'danger':warning?'warning':line.rush?'rush':loose?'slack':'reel';
   if(last!==mode){
     last=mode;ui.dataset.pull=mode;
     set(label,line.rush?(pressed?'離す！':'そのまま待つ'):'巻く');
     set(hint,danger?'糸が切れそう！　すぐ離す':warning?'突進が来る！　指を離す':line.rush?'糸を送る　・　押さずに待つ':loose?'糸が緩む！　長押しで巻く':'長押しで巻く　・　突進したら離す');
     set($('dragState'),danger?'限界':loose?'緩み':line.rush?'突進':'巻き時');
   }
   if(line.rush)set(label,pressed?'離す！':'そのまま待つ');
   set($('dragonRun'),line.rush?'突進　'+(count+1)+' / 3':count===3?'最後のひと巻き':'巻き取り');
   set($('dragonPct'),Math.floor(100*line.progress)+'%');
   bar.style.transform='scaleX('+line.progress+')';drag.style.transform='scaleX('+line.strain+')';
   line.tension=lerp(line.tension,clamp(.18+.64*strain+.23*force+.061*sin(24*elapsed)),1-exp(-14*dt));
   return true;
 }
 function animate(dt,t,seconds,camera,aspect,night,settings){
   if(!line.legend)return;
   const {stage,phase,spot:p,yaw:a,progress,target}=line;
   if(stage==='miss'&&line.dragonPose){
     // A broken line leaves the same animal free to dive under the foam.
     const u=clamp(seconds/1.87),q=smooth(u);
     pose.x=from.x+cos(from.yaw)*3.7*q;pose.z=from.z-sin(from.yaw)*3.7*q;
     pose.y=lerp(from.y,-6.82,q);pose.pitch=lerp(from.pitch,-.39,smooth(u*3));
     pose.time=clock+=dt;pose.blend=1-smooth((u-.68)/.32);pose.jaw=.06;
     pose.surge=.63*(1-q);pose.roll=0;pose.burst=pulse;pulse=0;
     spray.update(dt,pose,night,settings.quality);
     if(u===1){line.dragonPose=null;spray.clear();}
     return;
   }
   if(!['wait','bite','fight','lift','catch','release'].includes(stage))return;
   clock+=dt;
   const sa=sin(a),ca=cos(a),narrow=clamp((1.13-aspect)*1.37);
   let side=0,d=p.distance,y=0,h=-.36,tilt=.17,jaw=.09,swim=1,blend=1,surge=0;
   const wait=stage==='wait',catching=stage==='catch',away=stage==='release';
   const final=stage==='lift'||catching||away;
   if(wait){
     // Blend the existing patrol into a run below the bait, then turn up.
     const u=smooth(phase),strike=smooth((phase-.76)/.24);
     side=-5.3*(1-u);d+=1.36*(1-u);
     blend=smooth(phase/.56);y=-1.62+.68*u+.99*strike;
     h=-.26-.11*sin(phase*PI);tilt=.02+.27*strike;
     jaw=.91*smooth((phase-.65)/.28);surge=.12*strike;
   }else if(stage==='bite'){
     const bite=smooth(seconds/.43);
     jaw=.9-.84*smooth(seconds/.28);
     y=.05+.44*sin(PI*bite)-.43*bite+.087*sin(13*seconds);
     side=line.direction*(.66*bite+.09*sin(6*seconds));d+=.32*bite;
     tilt=.29-.21*bite;surge=.64;
   }else if(stage==='fight'){
     const u=run<0?0:clamp((runTime-.68)/waves[run]);
     const jump=sin(PI*u),rise=smooth(u/.35)*(1-smooth((u-.4)/.38));
     const dart=sin(2*PI*u)*jump,dir=run===1?-1:1;
     const yawBeat=sin(elapsed*1.88);
     const turn=run===1?smooth(u/.32)*(1-smooth((u-.56)/.39)):0;
     side=(1-.53*narrow)*(.24+1.28*yawBeat+dir*2.64*dart);
     d=lerp(p.distance+.32,4.94,progress)+.29*sin(2.41*elapsed)+jump*2.14;
     const crest=run===0?2.33:run===1?4.92:3.59;
     y=-.39+.34*sin(3.8*elapsed)+rise*crest-.69*sin(PI*clamp((u-.74)/.26));
     tilt=.145+.072*cos(3.7*elapsed)+rise*(run===1?.6:.34);
     h=lerp(-.64+.28*cos(1.88*elapsed)-.26*jump,-2.69+.19*dart,turn);
     // Bow wave, then a second spray as the dorsal ridge breaks free.
     if(run>=0&&u>.26&&(runTime-dt-.68)/waves[run]<=.26)pulse=1.52;
     if(turn>0)side=lerp(side,-1.39+.48*narrow,turn);
     jaw=.16+.078*sin(elapsed*4)+rise*.72;
     swim=1.19+.48*jump;surge=.26+.58*jump;
   }else if(stage==='lift'){
     // A last heave out of the deep, followed by a slow return to the bow.
     const rise=smooth((phase-.08)/.35),fall=smooth((phase-.55)/.45);
     const reach=rise*(1-fall);
     side=lerp(1.72,1.39,fall)-.43*narrow;
     d=6.8+1.2*narrow-2.39*fall;
     y=-.94+6.45*rise-3.84*fall;
     h=-.37-.22*reach-.16*fall;tilt=.15+.62*reach;
     jaw=.16+.79*reach;surge=.29+.64*reach;
     if(oldPhase<.17&&phase>=.17){pulse=1.65;life.cue('breach');}
     if(oldPhase<.37&&phase>=.37)pulse=1.91;
     if(oldPhase<.85&&phase>=.85){pulse=1.23;life.cue('breach');}
   }else if(catching){
     side=1.39-.43*narrow+.09*sin(seconds*1.37);d=4.41+1.2*narrow+.1*sin(seconds*1.23);
     y=1.67+.105*sin(seconds*2.18);tilt=.15+.045*sin(seconds*2.18);
     h=-.53-.19*sin(seconds*.96);jaw=.16+.1*sin(seconds*2.18);
     swim=.7;surge=.11;
   }else{
     const dive=smooth((phase-.26)/.66);
     side=1.39+5.35*dive;d=4.41+1.2*narrow+3.15*dive;
     y=1.67+.64*sin(PI*clamp(phase/.49))-7.6*dive;
     tilt=.15+.18*sin(PI*clamp(phase/.4))-.49*sin(PI*dive);
     h=-.53+1.12*dive;jaw=.2+.59*sin(PI*clamp(phase/.45));
     surge=.13+.77*sin(PI*dive);blend=1-smooth((phase-.82)/.18);
     if(oldPhase<.45&&phase>=.45){pulse=1.37;life.cue('breach');}
   }
   oldPhase=phase;
   const k=from&&(away||stage==='lift')?smooth(phase/.16):
     stage==='fight'&&recoveredAt>=0?smooth((elapsed-recoveredAt)/.43):1;
   pose.x=p.x+sa*d+ca*side;pose.z=p.z-ca*d+sa*side;
   pose.y=y;pose.yaw=h-a;pose.pitch=tilt;pose.jaw=jaw;
   if(k<1)for(const key of ['x','y','z','yaw','pitch','jaw'])pose[key]=lerp(from[key],pose[key],k);
   pose.salute=catching?clamp((seconds-.17)/2.92):0;
   pose.time=clock;pose.blend=blend;pose.surge=surge;pose.flex=swim;pose.burst=pulse;
   if(pulse){
     shake=pulse;post.ripple(pose.x,pose.z,t,1.55*pulse);
     life.splash(pose.x,pose.z,t);pulse=0;
   }
   shake*=exp(-4.6*dt);
   pose.roll=.018*surge*sin(clock*7)+.022*shake*sin(clock*19);
   line.dragonPose=pose;
   spray.update(dt,pose,night,settings.quality);
   if(!wait&&!away&&!catching)target.set(pose.x,pose.y,pose.z);
   if(!wait){
     const calm=settings.calm;
     const kick=calm?0:shake*.019;
     const lead=clamp((pose.y-.2)/4.7);
     const close=catching?1:stage==='lift'?smooth((phase-.68)/.32):away?1-smooth(phase/.49):0;
     const tiltUp=atan2(max(0,pose.y-.1),d)*(.48+.16*narrow)-.087*close;
     camera.rotation.x+=tiltUp+kick*sin(clock*26);
     const centre=side-cos(h)*cos(tilt)*1.64;
     camera.rotation.y-=atan2(centre,d)*(.29+.54*narrow)*(away?1-smooth(phase/.65):1);
     // Ease back at the crest so the cat, rod and raised jaw share the frame.
     camera.position.x-=sa*lead*.82;camera.position.z+=ca*lead*.82;
     camera.rotation.z+=calm?0:pose.roll*.87;
     camera.fov+=lead*(10+9*narrow)+surge*2;
     camera.updateProjectionMatrix();camera.updateMatrixWorld();
   }
 }
 return {bait,caption,enter,clear,fight,animate,rescue,get reeling(){return reeling;},get seconds(){return elapsed;}};
};
