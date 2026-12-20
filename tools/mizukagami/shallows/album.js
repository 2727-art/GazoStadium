'use strict';
window.createAlbum=function(store,canvas,release,wake,onPhotos,ledger){
 const $=id=>document.getElementById(id);
 const dialog=$('album'),button=$('openAlbum'),card=$('keepsake'),image=$('memoryImage');
 const pref=window.lakeCloud?.own('autophoto.v1')??'mizukagami.shallows.autophoto.v1',demo=store.mode==='demo';
 let auto=true,ready=false,failed=false,rows=[],shown=[],filter='all',grid=false;
 let selected='',revision=0,loading=0,original='',preview='',timeout,editing=false;
 const thumbs=new Map(),wall=$('photoWall');
 let slots=[],frameNote=0;
 if(!demo)try{auto=localStorage.getItem(pref)!=='off';}catch{}
 function info(){
   clearTimeout(frameNote);frameNote=0;
   $('autoPhoto').setAttribute('aria-checked',String(auto));
   $('albumCount').textContent=rows.length+' / '+store.limit+' 枚';
   const storage={loading:'読み込み中…',demo:'体験版　·　再読み込みで消えます',memory:'一時保存　·　再読み込みで消えます',local:'このブラウザに保存'};
   $('albumState').textContent=failed?'自動撮影を停止しました。空き容量をご確認ください。':
     rows.length>=store.limit?'満杯です。写真を削除すると撮影を再開できます。':storage[store.mode];
 }
 $('autoPhoto').onclick=()=>{
   auto=!auto;failed=false;
   if(!demo)try{localStorage.setItem(pref,auto?'on':'off');}catch{}
   info();
   if(!shown.length)render();
 };
 if(!demo)addEventListener('storage',e=>{
   if(e.key===pref){auto=e.newValue!=='off';info();if(dialog.open&&!shown.length)render();}
 });
 function dismiss(){
   clearTimeout(timeout);card.hidden=true;
   card.querySelector('img').removeAttribute('src');
   if(preview)URL.revokeObjectURL(preview);
   preview='';
 }
 function saved(meta,thumb,show){
   if(!dialog.open){
     button.classList.add('unread');
     if(show){
       dismiss();
       if(meta.manual)wake();
       preview=URL.createObjectURL(thumb);
       card.querySelector('img').src=preview;
       card.querySelector('small').textContent=meta.manual?'自由撮影':'何気ない思い出';
       card.querySelector('strong').textContent=meta.title;
       card.hidden=false;
       timeout=setTimeout(dismiss,3050);
     }
   }
   return refresh();
 }
 async function refresh(){
   const job=++revision;
   const next=await store.list();
   if(job!==revision)return;
   rows=next;ready=true;ledger.sync(rows);slots=store.placements(rows);
   info();onPhotos(slots);
   if(dialog.open)render();
 }
 store.changes.addEventListener('change',refresh);
 refresh();
 function revoke(){
   for(const url of thumbs.values())URL.revokeObjectURL(url);
   thumbs.clear();
 }
 function unload(){
   loading++;
   if(original)URL.revokeObjectURL(original);
   original='';
   image.removeAttribute('src');
   $('downloadPhoto').removeAttribute('href');
 }
 function enlarge(value){
   dialog.classList.toggle('lightbox',value);
   const label=value?'アルバムに戻る':'写真を大きく見る';
   $('largePhoto').setAttribute('aria-label',label);$('largePhoto').title=label;
 }
 const mounted=item=>slots.includes(item);
 const shutter=item=>item.manual?'自由撮影':'何気ない思い出';
 function terraceSky({season,time=0,rain,weather=rain?2:0}){
   const sky=time===0&&weather===1?'朝霧':lakeCycle.weather[weather];
   return lakeCycle.seasons[season]+'の'+lakeCycle.times[time]+'　·　'+sky;
 }
 function confirm(on){
   $('forget').hidden=!on;
   for(const node of dialog.querySelectorAll('.albumTools,#albumRoll,.printBack,.paperTop,.paperEnd,#autoPhoto'))node.inert=on;
   if(on){
     const entry=rows.find(x=>x.id===selected);
     $('forget').querySelector('small').textContent=mounted(entry)?'小屋の額縁からも外れます。削除すると元に戻せません。':'アルバムから消すと元に戻せません。';
     $('keepPhoto').focus();
   }
 }
 function changeFilter(value){
   filter=value;
   for(const tab of $('albumFilter').children)tab.setAttribute('aria-pressed',String(tab.dataset.scene===filter));
 }
 function open(itemId='',initialFilter='all'){
   const atCamp=$('campView').open;
   if(dialog.open||button.disabled&&!document.body.classList.contains('onDeck')&&!atCamp)return;
   release();if(!atCamp)wake();dismiss();button.classList.remove('unread');
   selected=itemId;grid=false;
   changeFilter(initialFilter);enlarge(false);confirm(false);
   dialog.showModal();dialog.scrollTop=0;$('closeAlbum').focus();
   render();
   if(!demo)refresh();
 }
 button.onclick=card.onclick=()=>open();
 dialog.onclose=()=>{
   // A fast reopen can precede delivery of the previous modal's close event.
   if(dialog.open)return;
   if(wall.open)wall.close();
   $('wallSlots').replaceChildren();$('wallChoice').querySelector('img').removeAttribute('src');
   unload();revoke();$('albumGrid').replaceChildren();$('film').replaceChildren();
   // A camp has its own modal. Let the browser restore its active control.
   if(!$('campView').open){wake();canvas.focus({preventScroll:true});}
 };
 $('closeAlbum').onclick=()=>dialog.close();
 dialog.oncancel=e=>{
   if(!$('forget').hidden){e.preventDefault();confirm(false);$('deletePhoto').focus();}
   else if(dialog.classList.contains('lightbox')){e.preventDefault();enlarge(false);}
 };
 function previewURL(item){
   if(!thumbs.has(item.id))thumbs.set(item.id,URL.createObjectURL(item.thumb));
   return thumbs.get(item.id);
 }
 function tile(item){
   const b=document.createElement('button'),img=document.createElement('img');
   b.type='button';b.dataset.id=item.id;b.title=item.spot+'　'+shutter(item)+'　'+item.title;
   if(mounted(item)){b.classList.add('mounted');b.title+='　小屋に展示中';}
   b.setAttribute('aria-label',b.title+(item.starred?'　お気に入り':''));
   img.alt='';img.draggable=false;img.src=previewURL(item);
   b.append(img);
   if(item.starred)b.classList.add('loved');
   if(grid){
     const label=document.createElement('span');
     label.textContent=item.title;
     b.append(label);
   }
   b.onclick=()=>{
     if(grid){grid=false;selected=item.id;render();}
     else select(item);
   };
   return b;
 }
 const fmt=new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',year:'numeric',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
 // Each physical frame can hold any photograph, including an old print.
 const frames=[['一枚',1],['二連',2],['四連',4]];
 function chooseSlots(item){
   $('wallChoice').querySelector('img').src=thumbs.get(item.id);
   $('wallChoice').querySelector('strong').textContent=item.title;
   const holder=$('wallSlots');holder.replaceChildren();
   let index=0;
   for(const [name,count] of frames){
     const group=document.createElement('div'),title=document.createElement('strong');
     title.textContent=name;group.append(title);
     for(let n=1;n<=count;n++){
       const i=index++,old=slots[i],same=old===item;
       const b=document.createElement('button');
       b.setAttribute('aria-pressed',String(same));
       b.title=name+'の額縁 '+n+'　'+(same?'外す':old?'「'+old.title+'」と入れ替える':'飾る');
       b.setAttribute('aria-label',b.title);
       if(old){
         const img=document.createElement('img');
         img.alt='';img.src=previewURL(old);b.append(img);
       }else b.textContent='＋';
       b.onclick=()=>edit('mount',i,old?.id??null);
       group.append(b);
     }
     holder.append(group);
   }
 }
 $('hangPhoto').onclick=()=>{
   const item=shown.find(x=>x.id===selected);
   if(item){chooseSlots(item);wall.showModal();}
 };
 $('closeWall').onclick=()=>wall.close();
 function centerPrint(){
   const roll=$('film'),current=roll.querySelector('[aria-current=true]');
   if(current)roll.scrollLeft=current.offsetLeft+(current.clientWidth-roll.clientWidth)/2;
 }
 // Keep the chosen print in view when the phone is turned.
 new ResizeObserver(centerPrint).observe($('film'));
 async function select(item){
   if(!item)return;
   if(frameNote)info();
   selected=item.id;
   for(const b of $('film').children){
     const current=b.dataset.id===selected;
     b.setAttribute('aria-current',String(current));
   }
   centerPrint();
   const terrace=item.scene==='terrace',camp=item.scene==='camp';
   $('hangPhoto').querySelector('small').textContent=mounted(item)?'展示中':'';
   $('memoryTitle').textContent=item.title;
   const sceneLabel=$('memoryScene');
   sceneLabel.classList.toggle('wildCaption',terrace||camp);
   const source=shutter(item);
   sceneLabel.textContent=camp?'焚き火　·　'+source:terrace?source:item.scene==='quiet'?'ふたりだけの時間':'釣りの待ち時間';
   if(terrace&&item.visitorName){
     const species=document.createElement('b');
     species.textContent='· '+item.visitorName;sceneLabel.append(species);
   }
   $('memoryText').textContent=item.caption;
   // Photos taken before the pier encounter always depict the original ginger.
   const coat=lakeLink.coats[item.coat]??lakeLink.coats[0];
   $('memoryCat').textContent=coat+'（'+kittenGrowth.forms[item.form].name+'）　Lv.'+item.level;
   $('memoryDate').textContent=fmt.format(item.at);
   $('memoryDate').dateTime=new Date(item.at).toISOString();
   $('memorySpot').textContent=terrace?'テラス　·　'+terraceSky(item):item.spot+'　·　'+lakeCycle.photo(item);
   const fire=$('memoryFire');
   fire.hidden=!item.fireMorning;
   if(item.fireMorning)fire.querySelector('span').textContent=item.fireMorning.habitat+'から帰った翌朝';

   const dish=$('memoryDish');
   dish.hidden=!camp||!item.fishName;
   dish.querySelector('use').setAttribute('href',!Number.isFinite(item.cm)?'#i-embers':'#i-fish');
   dish.querySelector('span').textContent=camp?item.fishName+(Number.isFinite(item.cm)?' '+item.cm.toFixed(1)+' cm':''):'';
   $('starPhoto').setAttribute('aria-pressed',String(item.starred));
   unload();
   const job=loading;
   image.alt=item.title;image.src=thumbs.get(item.id);
   const blob=await store.photo(item.id);
   if(job!==loading||!dialog.open)return;
   if(!blob){$('albumState').textContent='写真を読み込めませんでした。';return;}
   original=URL.createObjectURL(blob);image.src=original;
   $('downloadPhoto').href=original;
   const area=terrace?'テラス':camp?item.spot:item.spot?.endsWith('・船上')?item.spot.replace(/・船上$/,''):'灯りの浅瀬';
   $('downloadPhoto').download=area+'_'+item.title+'_'+item.at+'.jpg';
 }
 function render(){
   info();unload();revoke();
   const old=Math.max(0,shown.findIndex(x=>x.id===selected));
   shown=rows.filter(item=>filter==='all'||(filter==='starred'?item.starred:item.scene===filter));
   const current=shown.find(x=>x.id===selected)||shown[Math.min(old,shown.length-1)];
   if(!current||current.id!==selected){
     confirm(false);enlarge(false);
     if(wall.open)wall.close();
   }
   selected=current?.id||'';
   $('albumGrid').replaceChildren();$('film').replaceChildren();
   $('albumView').setAttribute('aria-pressed',String(grid));
   $('albumGrid').hidden=!grid||!current;
   $('spread').hidden=$('albumRoll').hidden=grid||!current;
   const empty=$('emptyBook');
   empty.hidden=!!current;
   if(!current){
     empty.querySelector('h3').textContent=filter==='starred'?'お気に入りの写真':ready?'まだ写真がありません':'アルバムを開いています…';
     empty.querySelector('p').textContent=filter==='starred'?'写真のハートを押すと、ここに並びます。':
       filter==='terrace'?'テラスで、猫と訪問者を撮ってみましょう。':
       filter==='camp'?'焚き火で食事や休憩をしているときに撮影できます。':
       '釣りの待ち時間にカメラ（Z）で撮影できます。'+(auto?'猫の仕草は自動でも残ります。':'自動撮影はお休み中です。');
     return;
   }
   const list=grid?$('albumGrid'):$('film');
   list.append(...shown.map(tile));
   $('prevPhoto').disabled=$('nextPhoto').disabled=shown.length<2;
   if(!grid)select(current);
   if(wall.open)chooseSlots(current);
 }

 $('albumView').onclick=()=>{grid=!grid;render();};
 for(const tab of $('albumFilter').children)tab.onclick=()=>{changeFilter(tab.dataset.scene);selected='';render();};
 $('largePhoto').onclick=()=>enlarge(!dialog.classList.contains('lightbox'));
 function turn(step){
   if(shown.length<2||grid||!$('forget').hidden)return;
   const index=shown.findIndex(x=>x.id===selected);
   select(shown[(index+step+shown.length)%shown.length]);
 }
 $('prevPhoto').onclick=()=>turn(-1);
 $('nextPhoto').onclick=()=>turn(1);
 let start;
 image.parentNode.ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null;};
 image.parentNode.ontouchend=e=>{
   if(!start)return;
   const end=e.changedTouches[0],dx=end.clientX-start.clientX;
   if(Math.abs(dx)>45&&Math.abs(dx)>1.4*Math.abs(end.clientY-start.clientY)){
     e.preventDefault();turn(dx>0?-1:1);
   }
   start=null;
 };
 // Switching pages can remove the focused thumbnail. Keep navigation
 // available even when the browser temporarily returns focus to body.
 document.addEventListener('keydown',e=>{
   if(!dialog.open||wall.open)return;
   if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return;
   e.stopPropagation();
   if(e.code==='KeyI'){e.preventDefault();if(!e.repeat)dialog.close();}
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
     e.preventDefault();turn(e.key==='ArrowLeft'?-1:1);
   }
 });
 async function edit(action,index,previous){
   const item=shown.find(x=>x.id===selected);
   if(editing||!item)return;
   editing=true;
   const detach=previous===item.id;
   const ok=await (action==='mount'?store.mount(index,detach?null:item.id,previous):
     action==='remove'?store.remove(item.id):store.star(item.id,!item.starred));
   if(action==='mount')wall.close();
   if(action==='remove'){confirm(false);if(ok)failed=false;}
   await refresh();
   editing=false;
   if(!ok)$('albumState').textContent='変更できませんでした。もう一度お試しください。';
   else if(action==='mount'&&selected===item.id){
     $('albumState').textContent=detach?'額縁から外しました。写真はアルバムに残ります。':'釣り小屋の額縁に飾りました。';
     frameNote=setTimeout(info,2600);
   }
 }
 $('starPhoto').onclick=()=>edit('star');
 $('deletePhoto').onclick=()=>confirm(true);
 $('keepPhoto').onclick=()=>{confirm(false);$('deletePhoto').focus();};
 $('forgetPhoto').onclick=()=>edit('remove');
 return {saved,refresh,openAt:open,
   failed(){auto=false;failed=true;button.classList.add('unread');info();},
   get full(){return rows.length>=store.limit;},
   get enabled(){return ready&&auto&&!failed&&rows.length<store.limit;},
   get open(){return dialog.open;},
   recent(signature,at){return rows.some(x=>x.signature===signature&&Math.abs(at-x.at)<store.cooldown);}
 };
};
