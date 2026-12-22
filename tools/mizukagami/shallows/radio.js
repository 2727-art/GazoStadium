'use strict';
// Only the receiver is band-limited. The lake, the player's cat and fishing cues stay separate.
window.createLakeRadio=function(model,enableSound){
 const $=id=>document.getElementById(id),dial=$('receiver'),nav=$('openRadio');
 const {clock,songs,overlap}=lakeRadioSchedule;
 const station=clock(lakeRadioLengths);
 // The six masters have different levels after the AM filter. Keep the
 // same trim throughout a programme, including the overlap between slices.
 const trimDb={morning:3,day:6,evening:6,night:7.5,music:3};
 const wall=()=>(window.lakeClimate?window.lakeCloud.now:Date.now())/1000;
 const storageKey='mizukagami.radio.volume',powerKey='mizukagami.radio.power';
 let power=false,audible=false,volume=30,ctx,input,gain,duck,amount=1,scenery,background=1;
 let interval,epoch=0,origin=0,previous='',restore=false;
 try{
   const saved=localStorage.getItem(storageKey);
   if(saved!==null&&/^\d{1,3}$/.test(saved))volume=Math.min(100,Number(saved));
   const state=localStorage.getItem(powerKey);
   restore=state==='on';
   power=restore||state==='muted';
 }catch{}
 function remember(){
   try{localStorage.setItem(powerKey,power?(audible?'on':'muted'):'off');}catch{}
 }
 const sources=new Map(),effects=new Set(),fxCache=new Map();
 function graph({audio,master,scenery:sceneBus}){
   ctx=audio;
   scenery=sceneBus.gain;
   input=ctx.createGain();input.channelCount=1;input.channelCountMode='explicit';
   function band(type,hz,q,db=0){
     const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=hz;b.Q.value=q;b.gain.value=db;
     return b;
   }
   // Leave 6 dB of input headroom for the shaper. Restore it linearly
   // below the knee and round only loud peaks before mixing with the lake.
   input.gain.value=.5;
   const peaks=ctx.createWaveShaper();
   peaks.curve=Float32Array.from({length:2049},(_,i)=>{
     const x=(i-1024)/512;
     return Math.abs(x)<=.55?x:Math.sign(x)*(.55+.25*Math.tanh((Math.abs(x)-.55)/.25));
   });
   peaks.oversample='2x';
   gain=ctx.createGain();duck=ctx.createGain();
   input.connect(band('highpass',135,.64)).connect(band('peaking',1120,.72,1.35))
     .connect(band('lowpass',4400,.61)).connect(peaks).connect(duck).connect(gain).connect(master);
   gain.gain.value=volume/100;
 }
 // Only an audible broadcast makes room in the scenery. A pending download,
 // a future slice or the tuning click alone should leave the lake untouched.
 function balance(){
   if(!ctx)return;
   const now=ctx.currentTime;
   let target=1;
   if(power&&audible&&volume>0){
     for(const item of sources.values()){
       if(item.source&&item.at<=now+.02&&now<item.until){
         target=1/(1+2*volume/100);
         break;
       }
     }
   }
   if(target===background)return;
   scenery.setTargetAtTime(target,now,target<background?.14:.42);
   background=target;
 }
 async function load(key,signal){
   const res=await fetch('./radio/'+key+'.mp3',{signal});
   if(!res.ok)throw Error(key);
   return ctx.decodeAudioData(await res.arrayBuffer());
 }
 function effect(key,delay=0){
   const id=epoch;
   if(!fxCache.has(key))fxCache.set(key,load(key));
   fxCache.get(key).then(buffer=>{
     if(epoch!==id||!audible)return;
     const s=ctx.createBufferSource();
     s.buffer=buffer;s.connect(input);effects.add(s);
     s.onended=()=>{s.disconnect();effects.delete(s);};
     s.start(ctx.currentTime+delay);
   }).catch(()=>fxCache.delete(key));
 }

 function discard(item){
   sources.delete(item.entry.start);
   item.controller?.abort();
   if(!item.source)return;
   const now=ctx.currentTime;
   // Keep a scheduled fade intact when two adjoining slices overlap.
   if(now>=item.until)return;
   item.fade.gain.cancelScheduledValues(now);
   item.fade.gain.setTargetAtTime(0,now,.013);
   item.source.stop(now+.065);
 }
 function clear(){
   epoch++;clearInterval(interval);
   for(const item of sources.values())discard(item);
   for(const s of effects)s.stop();
   effects.clear();
 }
 // Use a single AudioContext origin for adjoining slices, including the 120 ms of
 // identical audio on both sides of a seam. Network latency never changes the clock.
 function schedule(entry){
   const existing=sources.get(entry.start);
   if(existing&&(!existing.retry||existing.retry>performance.now()))return;
   const controller=new AbortController(),item={entry,controller};
   sources.set(entry.start,item);
   const timeout=setTimeout(()=>controller.abort(),10000);
   load(entry.key,controller.signal).then(buffer=>{
     if(sources.get(entry.start)!==item)return;
     const nominal=entry.start-origin;
     const start=Math.max(ctx.currentTime+.012,nominal),offset=start-nominal;
     const span=entry.end-entry.start;
     if(offset>=span)return;
     const duration=Math.min(span+(entry.tail?overlap:0),buffer.duration)-offset;
     if(duration<.008)return;
     const source=ctx.createBufferSource(),fade=ctx.createGain();
     source.buffer=buffer;
     source.connect(fade).connect(input);
     const rise=Math.min(duration*.33,offset>.04?.19:entry.join?overlap:.018);
     const fall=Math.min(duration*.48,entry.trimmed?4.25:entry.tail?overlap:.032);
     const trim=10**(trimDb[entry.music?'music':entry.show.id]/20);
     fade.gain.setValueAtTime(0,start);
     fade.gain.linearRampToValueAtTime(trim,start+rise);
     fade.gain.setValueAtTime(trim,start+duration-fall);
     fade.gain.linearRampToValueAtTime(0,start+duration);
     source.onended=()=>{source.disconnect();fade.disconnect();};
     source.start(start,offset,duration);
     Object.assign(item,{source,fade,at:start,until:start+duration});
     balance();
   }).catch(()=>{
     if(sources.get(entry.start)===item)item.retry=performance.now()+2500;
   }).finally(()=>clearTimeout(timeout));
 }
 function tick(){
   const now=wall(),{current,next}=station(now);
   // A server correction, sleep or suspended audio clock must not replay old news.
   if(Math.abs(now-ctx.currentTime-origin)>.45){
     for(const item of sources.values())discard(item);
     origin=now-ctx.currentTime;
   }
   for(const item of sources.values()){
     if(item.entry.start!==current.start&&item.entry.start!==next.start&&
        (!item.until||item.until<=ctx.currentTime))discard(item);
   }
   schedule(current);
   if(current.end-now<5)schedule(next);
   balance();
   display();
 }
 function restart(){
   clear();
   if(power&&audible){
     origin=wall()-ctx.currentTime;
     tick();interval=setInterval(tick,250);
   }else{balance();display();}
 }
 function sound(output,temporary=false){
   audible=!!output;
   if(audible&&!ctx)graph(output);
   if(!temporary){
     restore=false;
     if(power)remember();
   }
   if(power)restart();
 }
 function switchPower(){
   restore=false;
   if(power){
     power=false;restart();
     if(audible)effect('off');
   }else{
     if(!audible)enableSound();
     if(!ctx||!audible)return;
     ctx.resume().catch(()=>{});
     power=true;restart();
     effect('on');effect('tune',.11);
   }
   remember();
 }
 // A previous listener may resume on their first interaction with the lake.
 // Explicit mute and a first visit stay silent. Never start on page load.
 if(restore){
   const resume=()=>{
     if(restore&&power&&!document.hidden)enableSound();
   };
   for(const target of [$('lake'),$('stick')])target.addEventListener('pointerup',resume,{once:true});
   function onMovement(e){
     if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||document.querySelector('dialog[open]'))return;
     if(!/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Space)$/.test(e.code))return;
     removeEventListener('keydown',onMovement);resume();
   }
   addEventListener('keydown',onMovement);
 }
 function mix(speed,stage,camping,touch,voice){
   if(!audible||!power)return;
   const target=Math.min(stage==='fight'?.15:stage==='bite'?.2:1,
     voice?.36:touch?.65:1,camping?.9:Math.abs(speed)>.18?.94:1);
   if(target===amount)return;
   duck.gain.setTargetAtTime(target,ctx.currentTime,target<amount?.048:.48);
   amount=target;
 }

 function stamp(seconds){
   return new Date((seconds+9*3600)*1000).toISOString().slice(11,16);
 }
 function display(){
   const now=wall(),{current,chapter,upcoming}=station(now);
   const {show,programme,music}=current;
   const muted=power&&!audible,playing=power&&audible;
   const track=sources.get(current.start);
   const status=!power?'ただいまの放送':muted?'消音中':track?.retry?'再接続中':track?.source?'受信中':'受信準備中';
   const minute=stamp(now),key=[status,current.key,chapter,minute].join('/');
   if(previous===key)return;
   previous=key;
   model.setPower(power);
   dial.classList.toggle('lit',power);
   dial.classList.toggle('receiving',playing&&!!track?.source);
   nav.classList.toggle('lit',playing);
   const title=music?'水鏡放送　音楽の時間':show.title+'　'+show.host;
   nav.title='水鏡放送・AMラジオ'+(muted?'（消音中）':playing?'　'+title:'');
   nav.setAttribute('aria-label',nav.title+'を開く');
   $('radioPower').setAttribute('aria-pressed',String(power));
   $('radioPower').querySelector('span').textContent=power?'電源を切る':'電源を入れる';
   $('radioUnmute').hidden=!muted;
   $('radioState').textContent=status;
   $('radioTime').textContent='日本時間　'+minute;
   $('radioTitle').textContent=title;
   $('radioItem').textContent=music?'♪　'+songs[current.key]:
     '第'+programme.number+'回「'+programme.episode.title+'」'+
     (chapter&&chapter!==programme.episode.title?'　·　'+chapter:'');
   $('radioNext').textContent='このあと　'+stamp(upcoming.start)+'　'+upcoming.show.title+
     (upcoming.show.id==='evening'?'　第'+upcoming.number+'回':'');
 }
 function level(){
   volume=Number($('radioVolume').value);
   $('radioLevel').value=volume+'%';
   if(gain)gain.gain.setTargetAtTime(volume/100,ctx.currentTime,.025);
   balance();
 }
 $('radioVolume').value=volume;level();
 $('radioVolume').oninput=level;
 $('radioVolume').onchange=()=>{try{localStorage.setItem(storageKey,String(volume));}catch{}};
 $('radioPower').onclick=switchPower;
 $('radioUnmute').onclick=enableSound;
 $('radioClose').onclick=()=>dial.close();
 dial.onkeydown=e=>{
   e.stopPropagation();
   if(e.code==='KeyM'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey)$('audio').click();
 };
 dial.onclick=e=>{
   if(e.target!==dial)return;
   const r=dial.getBoundingClientRect();
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dial.close();
 };
 let refresh;
 display();
 dial.onclose=()=>clearInterval(refresh);
 return {sound,mix,get open(){return dial.open;},show(){
   display();dial.showModal();dial.scrollTop=0;
   clearInterval(refresh);refresh=setInterval(display,1000);
 }};
};
