'use strict';
// The shutter samples the WebGL canvas at the end of this frame. The glass,
// controls, viewfinder and print are DOM elements and never enter the image.
window.createCampPhotos=function(memories,skies){
 const $=id=>document.getElementById(id);
 const view=$('campView'),lens=$('campLens'),glass=$('campPan'),print=$('campPrint');
 const frames=[...$('campViews').querySelectorAll('button')];
 const pointer=new Map(),taken=new Set();
 const viewTitles={
   '葦の入江':'睡蓮のそばで','灯りの浅瀬':'小屋の見える席','白砂の浜':'白い岩のアーチ',
   '沈み木の淵':'森を映す水面','島間の瀬':'松の島を眺めて','青の深み':'青の向こうの峰',
   '滝下の瀬':'滝音に耳を澄ませて','大渦':'めぐる水の輪','竜の淵':'古代の環を見上げて'
 };
 const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
 const pose={lens:'now',zoom:1,x:0,y:0};
 let requested=false,paused=false,active=false,meal,entry=0,latest='',objectURL='',timer;
 let ageOfView=0,stamp='',lastManual=-Infinity,albumSource=null;
 const editing=()=>!lens.hidden;
 function discard(){
   clearTimeout(timer);print.hidden=true;latest='';
   print.querySelector('img').removeAttribute('src');
   if(objectURL)URL.revokeObjectURL(objectURL);
   objectURL='';
 }
 function proof(label,title,id,thumb){
   discard();latest=id||'';
   const image=print.querySelector('img');
   image.hidden=!thumb;
   if(thumb){objectURL=URL.createObjectURL(thumb);image.src=objectURL;}
   print.querySelector('small').textContent=label;
   print.querySelector('strong').textContent=title;
   print.hidden=false;timer=setTimeout(discard,3900);
 }
 function openBook(id=''){
   if(memories.open||skies.open)return;
   pointer.clear();
   albumSource=editing()?$('campLensAlbum'):$('campAlbum');
   $('campAlbum').classList.remove('unread');
   view.classList.remove('clearCamp');discard();memories.openCamp(id);
 }
 $('album').addEventListener('close',event=>{
   if(!event.target.open&&active&&albumSource&&view.open){
     albumSource.focus({preventScroll:true});albumSource=null;
   }
 });
 function start(info){
   meal=info;entry++;active=true;stamp='';ageOfView=0;lastManual=-Infinity;
   requested=false;taken.clear();discard();
   $('campAlbum').classList.remove('unread');
 }
 function setCat(form,level){
   meal.form=form;meal.level=level;
 }
 function end(){
   active=requested=false;meal=null;entry++;albumSource=null;
   toggle(false);discard();
 }
 function freeze(on){
   paused=on;
   const b=$('campFreeze');
   b.setAttribute('aria-pressed',on);
   b.querySelector('use').setAttribute('href',on?'#i-playseason':'#i-pauseseason');
   b.querySelector('span').textContent=on?'動かす':'止める';
   b.setAttribute('aria-label',on?'動きを再開する':'動きを止める');
 }
 function place(x,y,z){
   pose.x=clamp(x,-1,1);pose.y=clamp(y,-1,1);
   pose.zoom=clamp(z,1,1.6);
   $('campMagnification').textContent=pose.zoom.toFixed(1)+'×';
   $('campLess').disabled=pose.zoom<=1.001;$('campMore').disabled=pose.zoom>=1.599;
 }
 function compose(name){
   pointer.clear();pose.lens=name;place(0,0,1);
   for(const b of frames)b.setAttribute('aria-pressed',b.dataset.frame===name);
 }
 function toggle(on){
   if(on===editing())return;
   requested=false;discard();pointer.clear();
   lens.hidden=!on;view.classList.toggle('campShooting',on);
   view.classList.remove('clearCamp');
   freeze(on);
   if(on){
     compose('now');
     $('campPhotoSpot').textContent=$('campLocation').textContent;
     $('campSnap').focus({preventScroll:true});
   }else if(active)$('campCamera').focus({preventScroll:true});
 }
 function zoom(amount){place(pose.x,pose.y,pose.zoom+amount);}
 function grid(){
   const lines=$('campGrid');lines.hidden=!lines.hidden;
   $('campGridBtn').setAttribute('aria-pressed',!lines.hidden);
 }
 function shutter(){
   if(!active||requested||skies.open||memories.open)return;
   if(memories.busy){proof('写真を保存中です','少し待ってから、もう一枚');return;}
   requested=true;
 }
 function adjust(dx,dy){
   place(pose.x+dx,pose.y+dy,pose.zoom);
 }
 glass.onpointerdown=e=>{
   if(e.button!==0||pointer.size>=2)return;
   glass.setPointerCapture(e.pointerId);pointer.set(e.pointerId,[e.clientX,e.clientY]);
 };
 glass.onlostpointercapture=glass.onpointerup=glass.onpointercancel=e=>pointer.delete(e.pointerId);
 glass.onpointermove=e=>{
   const p=pointer.get(e.pointerId);
   if(!p)return;
   const x=e.clientX,y=e.clientY;
   if(pointer.size===2){
     const [a,b]=pointer.values(),q=p===a?b:a;
     const d=Math.hypot(p[0]-q[0],p[1]-q[1]);
     if(d>8)zoom(pose.zoom*(Math.hypot(x-q[0],y-q[1])/d-1));
   }else{
     adjust(4*(p[0]-x)/glass.clientWidth/pose.zoom,4*(y-p[1])/glass.clientHeight/pose.zoom);
   }
   p[0]=x;p[1]=y;
 };
 glass.addEventListener('wheel',e=>{e.preventDefault();zoom(-.0015*clamp(e.deltaY,-100,100));},{passive:false});
 glass.ondblclick=()=>compose(pose.lens);
 for(const b of frames)b.onclick=()=>compose(b.dataset.frame);
 $('campCamera').onclick=()=>toggle(true);
 $('campLensClose').onclick=()=>toggle(false);
 $('campSnap').onclick=shutter;
 $('campGridBtn').onclick=grid;
 $('campLess').onclick=()=>zoom(-.1);
 $('campMore').onclick=()=>zoom(.1);
 $('campMagnification').onclick=()=>compose(pose.lens);
 $('campFreeze').onclick=()=>freeze(!paused);
 $('campAlbum').onclick=$('campLensAlbum').onclick=()=>openBook();
 print.onclick=()=>openBook(latest);
 function keys(e){
   if(memories.open)return true;
   if(skies.open||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return false;
   const k=e.code,photo=editing(),n=Number(k.replace(/^(Digit|Numpad)/,''));
   let act,repeat=false;
   if(k==='KeyZ')act=()=>toggle(!photo);
   else if(k==='KeyF')act=shutter;
   else if(k==='KeyI')act=()=>openBook();
   else if(!photo||k==='KeyM')return false;
   else if(k==='Escape')act=()=>toggle(false);
   else if(k==='Space')act=()=>freeze(!paused);
   else if(k==='KeyG')act=grid;
   else if(n>=1&&n<=frames.length)act=()=>frames[n-1].click();
   else if(k==='Digit0')act=()=>compose(pose.lens);
   else if(k==='Equal'||k==='NumpadAdd')act=()=>zoom(.1);
   else if(k==='Minus'||k==='NumpadSubtract')act=()=>zoom(-.1);
   else if(k.startsWith('Arrow')){
     const x=+(k==='ArrowRight')-+(k==='ArrowLeft'),y=+(k==='ArrowUp')-+(k==='ArrowDown');
     repeat=true;act=()=>adjust(x*.085,y*.085);
   }else return true;
   e.preventDefault();if(!e.repeat||repeat)act();
   return true;
 }
 function metadata(kind,manual,env){
   const {habitat:spot,season,time,weather}=env;
   const {fishName,cm,form,level}=meal;
   const phrases={
     grill:['焼けるまで、あと少し','串を返すたび、猫の耳がぴくりと動く。'],
     dining:['ふたりで、いただきます。','ほぐした'+fishName+'をひと口ずつ。となりからも小さな食事の音がする。'],
     rest:['ごちそうさまのあと','空になった器の向こうで、猫がゆっくり目を細めた。'],
     view:[viewTitles[spot]||'火のそばで、ふたり','猫と過ごした'+lakeCycle.seasons[season]+'の'+lakeCycle.times[time]+'。薪のはぜる音と、'+spot+'の水音。']
   };
   const [title,caption]=phrases[kind];
   return {kind,manual,title,caption,season,time,weather,spot,fishName,cm,form,level};
 }
 function expose(dt,clock,age,env){
   if(!active||document.hidden||memories.open||skies.open||!dt&&!requested)return;
   // A visit without a meal is recorded only when the player takes a photo.
   if(meal.restOnly&&!requested)return;
   const manual=requested;requested=false;
   const panoramic=editing()?pose.lens==='wide'||pose.lens==='now'&&skies.scenic:skies.scenic;
   const current=[env.habitat,env.season,env.time,env.weather,+panoramic].join('|');
   if(current!==stamp){ageOfView=0;stamp=current;}
   ageOfView+=dt;
   let kind;
   if(manual){
     if(memories.full){proof('アルバムがいっぱいです','アルバムを開いて整理する');return;}
     kind=meal.restOnly||panoramic?'view':age<7?'grill':age<12.2?'dining':'rest';
   }else{
     if(editing()||!memories.available||clock-lastManual<1.8||pointer.size)return;
     // Prefer the moment the cat lowers its head and the player's meal
     // is visible. A skipped cut must never count as a bite.
     if([9.18,10.09,11].some(t=>age>=t&&age<t+.21)&&ageOfView>.18)kind='dining';
     else if(ageOfView>1.35&&(panoramic&&(age<5.55||age>14.5)||age>=17.25))kind='view';
     else return;
   }
   const key=env.habitat+'|'+kind;
   if(!manual&&taken.has(key))return;
   const meta=metadata(kind,manual,env),ticket=entry;
   const save=memories.camp(meta);
   if(!save){
     // A known duplicate can otherwise be retried every frame while resting.
     if(!manual)taken.add(key);
     return;
   }
   if(manual){
     lastManual=clock;
     $('campFlash').animate([{opacity:.33},{opacity:0}],{duration:250});
   }else taken.add(key);
   save.then(r=>{
     if(entry!==ticket||!active||memories.open)return;
     if(r.saved){
       $('campAlbum').classList.add('unread');
       if(!view.classList.contains('clearCamp')&&!skies.open)
         proof(manual?'自由撮影':'何気ない思い出',meta.title,r.id,r.thumb);
     }else if(r.reason!=='duplicate')proof(r.reason==='full'?'アルバムがいっぱいです':'保存できませんでした','アルバムを開く');
   });
 }
 return {start,end,keys,expose,setCat,get frozen(){return paused||memories.open;},get frame(){return editing()?pose:null;}};
};
