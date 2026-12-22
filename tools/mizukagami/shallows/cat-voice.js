'use strict';
// One cat voice. Temperament affects the occasion, interval and inflection,
// never pitch. Rows follow lakeLink.coats and the kitten's signature poses.
window.createCatVoice=function(ctx,master,random,cat){
  const profile=[
    {first:'sweet',gap:159,weights:[3,1,6],touch:.86,nap:31}, // 茶トラ
    {first:'sweet',gap:249,weights:[4,1,5],touch:.35,nap:19}, // 白猫
    {first:'reply',gap:166,weights:[3,6,1],touch:.48,nap:39}, // 黒猫
    {first:'call',gap:236,weights:[6,3,1],touch:.31,nap:36}, // サバトラ
    {first:'call',gap:202,weights:[4,3,3],touch:.59,nap:27}, // 三毛猫
    {first:'reply',gap:139,weights:[3,5,2],touch:.78,nap:32}  // ハチワレ
  ][cat.coatId];
  const {clips,missing,load,play,fade,stopAll}=window.createLakeSamples(ctx,master);
  const calls=['call','reply','sweet'],level={call:.17,reply:.56,sweet:.51,trill:.52,yawn:.81};
  const between=(a,b)=>a+random()*(b-a);
  let active=false,voice,throat,last='',nextCall=0,nextTouch=0,nextYawn=0,space=0;
  let lastSlot=-1,gesture,phase=0,touched=false,pose,idle=0,plan,delay;
  function start(){
    if(active)return;
    active=true;missing.clear();
    for(const name of [...calls,'trill','purr','yawn','breath'])load(name+'.wav');
    resetIdle();
  }
  function stop(){
    active=false;stopAll(.025);
    voice=throat=gesture=pose=null;
    touched=false;
  }
  function busy(){return voice&&!voice.ended;}
  function cancel(){
    fade(voice,.03);voice=null;
  }
  function purr(amount){
    if(!active||!clips.has('purr.wav'))return false;
    if(amount<.015){
      fade(throat,.1);throat=null;
    }else{
      if(!throat)throat=play('purr.wav',0,1,0,0,true);
      const quiet=busy()||gesture?.kind==='doze';
      throat.gain.setTargetAtTime(quiet?0:.72*amount,ctx.currentTime,quiet?.07:amount>.4?.24:.1);
    }
    return true;
  }
  function utter(name,volume,rate=1,offset=0,duration=0){
    voice=play(name+'.wav',volume,rate,offset,duration);
    if(!voice)return;
    voice.kind=name;
    throat?.gain.setTargetAtTime(0,ctx.currentTime,.035);
    return name;
  }
  function available(name){return clips.has(name+'.wav');}
  function replyDue(){
    return active&&!busy()&&ctx.currentTime>=Math.max(nextCall,space)&&calls.some(available);
  }
  function choose(){
    if(!last&&available(profile.first))return profile.first;
    const weights=profile.weights.map((w,i)=>calls[i]!==last&&available(calls[i])?w:0);
    let roll=random()*weights.reduce((a,b)=>a+b,0);
    return calls.find((_,i)=>(roll-=weights[i])<0)||calls.find(available);
  }
  // An empty string means intentionally quiet. Only a missing recording
  // returns false so callers can fall back without defeating the cooldown.
  function say(kind,seconds=3.55){
    if(!active||busy())return '';
    const now=ctx.currentTime;
    let name=kind;
    if(kind==='yawn'){
      if(now<nextYawn||now<space)return '';
      if(!available(kind))return false;
      nextYawn=now+between(55,95);
      space=now+4;
    }else if(kind==='trill'){
      if(now<nextTouch||now<space)return '';
      if(!available(kind))return false;
      nextTouch=now+between(26,48);
      space=now+9;
    }else{
      if(!calls.some(available))return false;
      if(kind==='answer'?now<space:!replyDue())return '';
      last=name=choose();
      nextCall=now+profile.gap*between(.88,1.2);
      space=now+(kind==='answer'?14:6);
    }
    return utter(name,level[name]*between(.94,1.02),kind==='yawn'?3.55/seconds:1);
  }
  // Five separately faded exhales from 17A_02. Never loop a sleeping
  // track. A skipped pose or missed frame doesn't build a queue.
  function breathe(volume){
    if(!active||busy()||!available('breath'))return;
    lastSlot=lastSlot<0?Math.floor(random()*5):(lastSlot+1+Math.floor(random()*4))%5;
    return utter('breath',volume,1,lastSlot*1.25,1.25);
  }
  function sleep(s,prev){
    if(!active||!available('breath'))return false;
    const peak=.725+2.9*Math.floor((s-.725)/2.9);
    if(peak>=0&&prev<peak&&s-peak<.23)breathe(1);
    return true;
  }
  function wake(){
    if(voice?.kind==='breath')cancel();
  }
  // The boat has no quiet-scene director. Give the existing poses a turn
  // when still, then leave a long, irregular stretch of lake sounds.
  function resetIdle(){
    idle=0;pose=null;plan='call';delay=between(9,15);
  }
  function idlePose(t,dt,allowed){
    if(!active||!allowed){
      if(idle||pose)resetIdle();
      return null;
    }
    if(pose){
      pose.phase+=dt/pose.seconds;
      pose.weight=Math.min(1,pose.phase*7,(1-pose.phase)*7);
      if(pose.phase>=1)pose=null;
      return pose;
    }
    idle+=dt;
    if(idle<delay||busy())return null;
    if(plan==='call'&&calls.some(available)&&!replyDue())return null;
    if(plan==='call'&&Math.sin(.545*t-1.89)>=-.45)return null;
    const kind=plan;
    if(kind==='call'){plan='yawn';delay=profile.nap*between(.75,1.1);}
    else if(kind==='yawn'){plan='doze';delay=between(5,9);}
    else{plan='call';delay=between(42,65);}
    idle=0;
    pose={kind,phase:0,weight:0,seconds:{call:2.88,yawn:3.55,doze:7.16}[kind]};
    return pose;
  }
  // Observe the very pose which was drawn. Only the first frame crossing
  // an onset can make a sound or select its companion line of narration.
  function observe(watch){
    if(!active)return;
    const contact=watch?.close?.contact>.48;
    const g=!contact&&!watch?.gesture?.retiring?watch?.gesture:null;
    if(gesture&&g!==gesture&&voice?.pose===gesture)cancel();
    const prev=g===gesture?phase:0;
    gesture=g;phase=g?.phase||0;
    const down=contact&&!touched;
    touched=contact;
    if(down){
      const trill=random()<profile.touch&&say('trill');
      return trill||(!busy()&&throat?'purr':null);
    }
    if(!g||!g.weight||phase===prev)return;
    const crossed=x=>prev<x&&phase>=x&&phase-x<.085;
    const seconds=g.seconds||g.duration;
    let sound;
    if(g.kind==='call'&&crossed(.18)){
      sound=say('call');
      if(sound)g.syllable=sound;
    }else if(g.kind==='yawn'&&crossed(.14)){
      sound=say('yawn',seconds);
    }else if(g.kind==='doze'&&seconds>=5){
      // Young cats briefly open one eye to listen on the second dip.
      if(crossed(.22)||(cat.form!==1&&seconds>=6.4&&crossed(.625))){
        // Waves mask the low, airy part of an exhale. Keep the cabin
        // at unity and bring a nearby outdoor nap just above the wash.
        sound=breathe(watch.close?.lap>.6?2.05:1.68);
      }
    }else if(!g.visitor&&g.kind===cat.signature&&crossed(.18)&&
      (g.kind==='nuzzle'||g.kind==='follow'||g.kind==='pat'||g.kind==='tilt')&&
      (g.kind==='nuzzle'||random()<profile.touch)){
      sound=say('trill');
    }
    if(sound)voice.pose=g;
    return sound;
  }
  return {start,stop,say,purr,sleep,wake,observe,idlePose,replyDue,get speaking(){return !!busy();}};
};
