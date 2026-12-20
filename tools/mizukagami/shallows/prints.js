'use strict';
window.createPrintStudio=function({kit,renderer,creel,visit,life,settings,state,release,boat,stroll,goal,toggle}){
 const $=id=>document.getElementById(id),dialog=$('prints'),picker=$('printPicker'),sheet=$('printSheet');
 const art=createGyotakuArt(kit,renderer,creel.speciesNames),stamp=$('pressPaw');
 const key=window.lakeCloud?.own('gyotaku.v1')??'mizukagami.shallows.gyotaku.v1';
 const num=n=>String(n).padStart(2,'0');
 const mark=(r,i)=>r.id+'/'+i;
 const title=r=>creel.speciesNames[r.species];
 const view=new THREE.PerspectiveCamera();
 const thumbs=new Map(),drafts=new Map();
 let companion,seal=false;
 let data={pages:[],hung:null},temporary=false,active=null,style=0,sealed=false,book=false,zoom=false;
 let animation=null,paw=null,savedFocus,notice,room=false,wide=false,frameTime=0,clock=0;
 let canvas,shown=null,roomTag='',framed=null;
 function read(){
   if(creel.demo||temporary)return;
   try{
     const raw=JSON.parse(localStorage.getItem(key)||'{"pages":[],"hung":null}');
     if(!Array.isArray(raw.pages))throw Error('invalid prints');
     const ids=new Set();
     for(const item of raw.pages){
       const {r,i,at,paw}=item;
       if(!r||!Number.isInteger(r.species)||!creel.speciesNames[r.species]||!Number.isInteger(i)||!art.stamps[i]||
          typeof r.id!=='string'||!Number.isFinite(r.cm)||r.cm<=0||!Number.isSafeInteger(r.seed)||
          !Number.isSafeInteger(r.at)||typeof r.spot!=='string'||!Number.isSafeInteger(at)||
          r.species===5&&!Number.isFinite(r.seconds)||typeof paw!=='boolean'||ids.has(mark(r,i)))throw Error('invalid recipe');
       ids.add(mark(r,i));
     }
     data={pages:raw.pages,hung:ids.has(raw.hung)?raw.hung:null};
   }catch{temporary=true;}
 }
 const displayed=()=>data.hung&&data.pages.find(p=>mark(p.r,p.i)===data.hung);
 // The former corridor stored only finish preferences. Never rewrite them
 // or the cabin's separate frame when selecting the aquarium display.
 function exhibits(){
   let pins=[];
   if(!creel.demo){
     try{
       const saved=window.lakeCloud?null:JSON.parse(localStorage.getItem('mizukagami.shallows.corridor.v1'));
       if(Array.isArray(saved))pins=saved.slice(0,11);
     }catch{/* A missing or unreadable preference does not affect the book. */}
   }
   function rank(page){
     const code=mark(page.r,page.i);
     if(page.r.species===5)return pins[0]===code?0:Infinity;
     const slot=pins.indexOf(code,1);
     return slot<0?Infinity:slot;
   }
   const chosen=new Map();
   for(const page of data.pages){
     const old=chosen.get(page.r.id);
     if(!old||rank(page)<rank(old)||rank(page)===rank(old)&&page.at>=old.at)
       chosen.set(page.r.id,page);
   }
   const sorted=[...chosen.values()].sort((a,b)=>b.r.cm-a.r.cm||b.at-a.at);
   const regular=sorted.filter(p=>p.r.species!==5);
   let dragon=sorted.find(p=>p.r.species===5);
   if(!dragon&&creel.legends.length){
     const r=creel.catalog.filter(r=>r.species===5).at(-1);
     if(r)dragon={r,i:5,paw:false,preview:true};
   }
   return [dragon??null,...Array.from({length:4},(_,i)=>regular[i]??null)];
 }
 const find=()=>active&&data.pages.find(p=>p.r.id===active.id&&p.i===style);
 function persist(){
   if(creel.demo||temporary)return;
   try{localStorage.setItem(key,JSON.stringify(data));}
   catch{temporary=true;}
 }
 function cue(){life.cue('paper');}
 function say(s){
   clearTimeout(notice);
   $('printNotice').textContent=s;$('printNotice').hidden=!s;
   if(s)notice=setTimeout(()=>{$('printNotice').hidden=true;},2550);
 }
 function syncWall(){
   const wall=visit.room?.print;
   if(!wall)return;
   const p=displayed(),tag=p?data.hung+':'+art.sealKey(art.sealOf(p)):'';
   if(roomTag===tag&&framed===wall)return;
   const current=p&&active&&mark(active,style)===data.hung&&art.sealKey(seal)===art.sealKey(art.sealOf(p));
   wall.show(p?(current?canvas:art.make(p.r,p.i,art.sealOf(p))):null);
   framed=wall;roomTag=tag;
 }
 function renderArt(){
   if(!active)return;
   const hash=mark(active,style)+':'+art.sealKey(seal);
   if(shown===hash)return;
   canvas=art.make(active,style,seal);shown=hash;
   canvas.setAttribute('aria-label',title(active)+' '+art.size(active)+'の'+art.stamps[style]+'の魚拓'+(sealed?'、猫の肉球印入り':''));
   $('printArt').replaceChildren(canvas);
 }
 function toggleZoom(enable){
   zoom=enable;say('');
   dialog.classList.toggle('piZoom',zoom);
   sheet.setAttribute('aria-label',zoom?'操作に戻る':'魚拓を大きく見る');
 }
 function label(){
   $('printTemp').textContent=creel.demo?'体験版　·　保存なし':temporary?'今回のみ保存':'';
   $('printAudio').setAttribute('aria-pressed',settings.audio);
   $('printCount').textContent=data.pages.length;
   $('printEdit').setAttribute('aria-pressed',!book);
   $('printBook').setAttribute('aria-pressed',book);
   $('printHang').hidden=!book;$('printSave').hidden=book;
   $('printFish').hidden=book;
   $('printPress').disabled=sealed;
   $('printPress').querySelector('span').textContent=sealed?'肉球印入り':'肉球印を押す';
   if(!active)return;
   $('printMeta').firstElementChild.textContent=title(active)+'　'+art.size(active);
   $('printMeta').lastElementChild.textContent=active.spot+'　·　'+art.date(active);
   const page=find(),hung=mark(active,style)===data.hung;
   $('printHang').querySelector('span').textContent=hung?'飾った額を見る':data.hung?'小屋の額を替える':'小屋に飾る';
   $('printSave').querySelector('span').textContent=page&&page.paw===sealed?'魚拓帳で見る':'魚拓帳に記す';
   $('printHeading').textContent=book?'第 '+num(data.pages.indexOf(page)+1)+' 葉　·　'+art.stamps[style]+(hung?'　／　小屋に展示中':''):'仕立てを選ぶ';
 }
 function thumbnail(p){
   const id=mark(p.r,p.i)+':'+art.sealKey(art.sealOf(p));
   let c=thumbs.get(id);
   if(!c){
     c=art.make(p.r,p.i,art.sealOf(p),288);
     if(thumbs.size>=40)thumbs.delete(thumbs.keys().next().value);
     thumbs.set(id,c);
   }
   return c;
 }
 // Only materialise the visible prints of a long album.
 const lazy=new IntersectionObserver(entries=>{
   for(const e of entries)if(e.isIntersecting&&e.target.isConnected){
     lazy.unobserve(e.target);
     const item=e.target;
     item.prepend(thumbnail(item.recipe));
   }
 },{root:$('printPages'),rootMargin:'180px'});
 function pages(){
   const rail=$('printPages');
   lazy.disconnect();rail.replaceChildren();
   const list=book?data.pages.slice().reverse():art.stamps.map((_,i)=>({r:active,i,paw:false}));
   let selected;
   for(const p of list){
     const b=document.createElement('button'),txt=document.createElement('span');
     const on=active.id===p.r.id&&style===p.i;
     txt.textContent=book?title(p.r):art.stamps[p.i];
     if(book){
       const finish=document.createElement('small');
       finish.textContent=' · '+art.stamps[p.i];txt.append(finish);
     }
     b.title=title(p.r)+'　'+art.size(p.r)+'　'+art.stamps[p.i];
     b.setAttribute('aria-label',b.title);
     b.setAttribute('aria-pressed',on);b.dataset.finish=p.i;
     b.append(txt);
     if(book){
       b.recipe=p;lazy.observe(b);
       b.classList.toggle('piHung',mark(p.r,p.i)===data.hung);
     }else b.prepend(thumbnail(p));
     if(on)selected=b;
     b.onclick=()=>{
       if(on)return;
       if(book)choose(p.r,p.i,true);
       else choose(active,p.i,false);
       cue();
     };
     rail.append(b);
   }
   selected?.scrollIntoView({block:'nearest',inline:'nearest'});
 }
 function choose(r,i,inBook,keepStamp=false){
   say('');active=r;style=i;book=inBook;
   const empty=book?!data.pages.length:!active;
   seal=art.sealOf(find())||(!book&&active&&(keepStamp&&seal||drafts.get(mark(active,style))))||false;
   sealed=!!seal;
   companion?.inspect();
   dialog.classList.toggle('piBook',book);
   $('printBody').hidden=empty;$('printEmpty').hidden=!empty;
   label();
   if(empty){
     $('printEmpty').querySelector('h3').textContent=book?'まだ白紙の魚拓帳':'最初の一尾を釣ろう';
     $('printEmpty').querySelector('p').textContent=book?'好きな仕立てを選んで、一枚目を残しましょう。':'釣り上げた魚は、図鑑から何度でも魚拓にできます。';
     $('printStart').textContent=book?'魚拓を作る':'戻る';
     return;
   }
   renderArt();pages();
 }
 function open(id,mode='edit',finish){
   if(dialog.open)return;
   release();read();drafts.clear();savedFocus=document.activeElement;
   dialog.showModal();document.body.classList.add('printing');
   const first=creel.catalog.find(r=>r.id===id)||creel.catalog.at(-1);
   const entry=mode==='room'?displayed():data.pages.at(-1);
   if(entry&&mode!=='edit')choose(entry.r,entry.i,true);
   else choose(first,finish??(first?.species===5?5:0),false);
   if(mode==='room'&&entry)wallView(true);
 }
 function close(){
   if(animation)return;
   if(room)wallView(false);
   say('');lazy.disconnect();toggleZoom(false);
   picker.hidden=true;dialog.close();document.body.classList.remove('printing');
   savedFocus?.focus({preventScroll:true});
 }
 function bookView(){
   const p=find()||data.pages.at(-1);
   if(p)choose(p.r,p.i,true);
   else choose(active,style,true,sealed);
 }
 function record(){
   if(find()&&find().paw===sealed){choose(active,style,true);return;}
   read();
   let p=find();
   if(!p){
     // Keep a compact, self-contained catch recipe rather than a large bitmap.
     p={r:{...active},i:style,paw:false,at:Date.now()};
     data.pages.push(p);
   }
   if(!p.paw&&sealed){
     p.paw=true;
     if(seal!==true)p.seal=seal;
   }
   persist();choose(p.r,p.i,true);syncWall();
   say(temporary?'空き容量を確認してください。今回はこの画面でのみ記録します':'魚拓帳に記しました　·　第 '+num(data.pages.indexOf(p)+1)+' 葉');cue();
 }
 function edit(){
   const r=active||creel.catalog.at(-1);
   choose(r,style,false,sealed);
 }
 function pickFish(){
   const holder=$('printChoices');
   holder.replaceChildren();
   for(const r of creel.catalog.slice().reverse()){
     const btn=document.createElement('button');
     btn.setAttribute('aria-pressed',r.id===active?.id);
     const label=document.createElement('strong'),info=document.createElement('small'),cm=document.createElement('b');
     label.textContent=title(r);cm.textContent=art.size(r);
     info.textContent=lakeCycle.catchStamp(r.at,'printList')+'　'+r.spot;
     btn.append(label,info,cm);
     btn.onclick=()=>{dismiss();choose(r,style,false,r.id===active.id&&sealed);cue();};
     holder.append(btn);
   }
   picker.hidden=false;
   const selected=holder.querySelector('[aria-pressed="true"]')||$('printDismiss');
   selected.focus({preventScroll:true});selected.scrollIntoView({block:'nearest'});
 }
 function dismiss(){picker.hidden=true;$('printFish').focus({preventScroll:true});}
 function download(){
   const a=document.createElement('a'),name=title(active)+'_'+art.stamps[style]+'_'+active.at;
   canvas.toBlob(blob=>{
     if(!blob){say('画像を作れませんでした');return;}
     const url=URL.createObjectURL(blob);a.href=url;a.download=name+'.png';a.click();
     setTimeout(()=>URL.revokeObjectURL(url),60000);
   });
 }
 function press(){
   if(!active||sealed||animation)return;
   prepareCat();
   if(!settings.calm){
     paw??=createPrintPaw(kit,renderer,companion.coat);
     paw.draw(stamp,.01,creel.form);stamp.hidden=false;
   }
   $('printStudio').inert=true;
   animation={t:0,form:creel.form};say('');
 }
 // Move from the companion to the paper while the paw reaches in.
 // Keep the full-resolution art untouched, including during a resize.
 function pressView(t){
   const scroll=$('printScroll'),mat=$('printMat'),buddy=$('printCompanion');
   if(t>=1){
     scroll.style.transform='';mat.style.overflow='';buddy.style.opacity='';return;
   }
   const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
   const u=smooth((t-.054)/.203)*smooth((.998-t)/.192);
   const w=scroll.offsetWidth,h=scroll.offsetHeight;
   const scale=Math.min(3.35,Math.max(2.26,.84*mat.clientHeight/Math.max(1,h)*2.2));
   const dx=mat.clientWidth*.56-scroll.offsetLeft-w*(.5+scale*(art.pawX/2160-.5));
   const dy=mat.clientHeight*.56-scroll.offsetTop-h*(.5+scale*(art.pawY/900-.5));
   mat.style.overflow='clip';
   buddy.style.opacity=Math.max(0,1-3*u);
   scroll.style.transform='translate('+dx*u+'px,'+dy*u+'px) scale('+(1+(scale-1)*u)+')';
 }
 function applyStamp(){
   seal={coat:companion.coat,form:animation.form};
   sealed=true;drafts.set(mark(active,style),seal);renderArt();label();life.cue('pawPrint');
   if(book)record();
 }
 function wallView(on){
   room=on;frameTime=0;wide=false;dialog.classList.remove('piBare');
   say('');dialog.classList.toggle('piRoom',on);
   $('printRoom').hidden=!on;$('printStudio').hidden=on;
   if(on){
     visit.prepare();creel.syncTank();syncWall();
     $('printWide').textContent='引いて眺める';
     $('printBack').focus({preventScroll:true});
   }else $('printHang').focus({preventScroll:true});
 }
 function hang(){
   read();
   if(!find()){bookView();return;}
   data.hung=mark(active,style);persist();label();wallView(true);cue();
   if(temporary)say('今回のプレイ中だけ飾ります');
 }
 function takeDown(){
   read();
   if(data.hung===mark(active,style)){data.hung=null;persist();}
   syncWall();wallView(false);bookView();say('額を外しました。魚拓帳からまた飾れます。');
 }
 function back(){
   if(animation)return;
   if(dialog.classList.contains('piBare'))dialog.classList.remove('piBare');
   else if(!picker.hidden)dismiss();
   else if(zoom)toggleZoom(false);
   else if(room)wallView(false);
   else close();
 }
 function prepareCat(){
   return companion??=createPrintCompanion(kit,renderer,$('printCompanion'),settings,life);
 }
 function draw(dt,aspect){
   if(document.hidden)return;
   if(animation){
     const f=animation.t=min1(animation.t+dt/(settings.calm?.16:2.42));
     if(f>=.49&&!sealed)applyStamp();
     if(!stamp.hidden){
       pressView(f);
       paw.draw(stamp,(f-.151)/.692,animation.form);
     }
     if(f>=1){
       animation=null;stamp.hidden=true;$('printStudio').inert=false;
       if(!book)say('猫の肉球印がつきました');
     }
   }
   if(!room){
     if(!zoom&&picker.hidden&&!$('printBody').hidden&&(!animation||animation.t<.18||animation.t>.86))
       prepareCat().draw(dt,animation?.form??creel.form,style,settings.calm?null:animation?.t??null);
     return;
   }
   clock+=dt;frameTime+=dt;
   const u=min1(Math.max(0,frameTime-.64)/1.75);
   const pull=wide?1:settings.calm?0:1-u*u*(3-2*u);
   const cabin=visit.room;
   cabin.print.view(view,aspect,pull);
   cabin.update(clock,dt,state.time===3?1:0,settings.quality,0,true,state.time);
   const hidden=[...Object.values(stroll.actors),goal].filter(o=>o.visible);
   for(const o of hidden)o.visible=false;
   try{cabin.draw(view,boat,false);}
   finally{for(const o of hidden)o.visible=true;}
 }
 const min1=x=>Math.min(1,x);
 function pick(ray){
   if(!visit.inside||visit.watching||visit.transition||visit.amount||!visit.room?.print?.pick(ray))return false;
   open(null,'room');return true;
 }
 $('printAudio').append($('audio').querySelector('svg').cloneNode(true));
 $('printAudio').onclick=()=>{
   toggle('audio');$('printAudio').setAttribute('aria-pressed',settings.audio);
   if(settings.audio)cue();
 };
 $('printEdit').onclick=edit;$('printBook').onclick=bookView;
 $('printClose').onclick=$('printExit').onclick=close;
 $('printFish').onclick=pickFish;$('printExport').onclick=download;
 $('printPress').onclick=press;$('printSave').onclick=record;
 $('printStart').onclick=()=>book?edit():close();
 $('printHang').onclick=hang;$('printRemove').onclick=takeDown;
 $('printBack').onclick=()=>wallView(false);
 $('printRoom').onclick=e=>{if(!e.target.closest('button'))dialog.classList.toggle('piBare');};
 $('printPages').onwheel=e=>{
   if(Math.abs(e.deltaY)>Math.abs(e.deltaX)&&e.currentTarget.scrollWidth>e.currentTarget.clientWidth){
     e.preventDefault();e.currentTarget.scrollLeft+=e.deltaY;
   }
 };
 $('printWide').onclick=()=>{
   wide=!wide;frameTime=3;
   $('printWide').textContent=wide?'額に寄る':'引いて眺める';
 };
 $('printDismiss').onclick=dismiss;picker.onclick=e=>{if(e.target===picker)dismiss();};
 sheet.onclick=()=>toggleZoom(!zoom);
 dialog.oncancel=e=>{e.preventDefault();back();};
 window.addEventListener('keydown',e=>{
   if(!dialog.open)return;
   e.stopImmediatePropagation();
   if(e.ctrlKey||e.altKey||e.metaKey)return;
   const k=e.code;
   if(animation){e.preventDefault();return;}
   if(k==='Escape'||k==='KeyX'){
     e.preventDefault();if(!e.repeat)back();return;
   }
   if(!picker.hidden){
     if(k==='Tab'){
       const all=[...picker.querySelectorAll('button')],n=all.indexOf(document.activeElement);
       e.preventDefault();all[(n+(e.shiftKey?-1:1)+all.length)%all.length].focus();
     }
     return;
   }
   if(k==='KeyM'&&!e.repeat)$('printAudio').click();
   if(room&&k==='KeyH'&&!e.repeat)dialog.classList.toggle('piBare');
   if(room||$('printBody').hidden)return;
   if(k==='KeyH'||(document.activeElement===sheet&&(k==='Enter'||k==='Space'))){
     e.preventDefault();if(!e.repeat)toggleZoom(!zoom);return;
   }
   if(zoom)return;
   if(k==='KeyP'&&!e.repeat)press();
   if(k==='ArrowLeft'||k==='ArrowRight'){
     e.preventDefault();
     const a=[...$('printPages').children],idx=a.findIndex(b=>b.getAttribute('aria-pressed')==='true');
     a[(idx+(k==='ArrowLeft'?-1:1)+a.length)%a.length]?.click();
   }
   if(!book&&/^Digit[1-6]$/.test(k))$('printPages').children[+k.slice(-1)-1].click();
 },true);
 read();
 if(creel.galleryDemo){
   // The demo has its own album. These are the same individual catches as in the atlas.
   const examples=[['sample-8',5],['sample-13',4],['sample-7',2],['sample-9',1],
     ['sample-10',0],['sample-12',3],['sample-14',1],['sample-5',2],['sample-4',0],
     ['sample-11',3],['sample-3',4],['sample-6',5],['sample-dragon',5]];
   data.pages=examples.reverse().map(([id,i],n)=>{
     const r=creel.catalog.find(c=>c.id===id);
     return {r:{...r},i,at:r.at+36000,paw:n%3!==1};
   });
 }
 window.addEventListener('storage',e=>{
   if(creel.demo||temporary||(e.key!==key&&e.key!==null))return;
   read();syncWall();
   if(!dialog.open)return;
   if(room&&data.hung!==mark(active,style))wallView(false);
   if(book&&!animation)bookView();else label();
 });
 return {open,draw,pick,syncWall,art,exhibits,get temporary(){return temporary;},get active(){return dialog.open;},get pages(){return data.pages;},get displayed(){return displayed();}};
};
