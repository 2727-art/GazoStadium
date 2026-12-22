'use strict';
// Both scenes share the same controls. Opening them must leave saved positions intact.
window.createSeatPicker=function(root,fire,change){
 const seats=fire?{cushion:'座布団',rug:'敷物',basket:'猫かご'}:{bench:'長椅子',rug:'敷物'};
 const props={tea:'茶卓',flowers:'花かご',book:fire?'手帳':'本',yarn:'毛糸玉',lamp:'ランタン',...(fire?{shell:'貝飾り'}:{basket:'猫かご'})};
 const sets={
   tea:[fire?'cushion':'bench','tea','flowers','book'],
   cat:fire?['basket','yarn','flowers']:['rug','basket','yarn'],
   dusk:[fire?'rug':'bench','lamp','tea',fire?'shell':'book']
 };
 const glyph={cushion:'lap',shell:'glimmer'},buttons=[];
 let seat,extras;
 function group(label,items,kind,choose){
   const row=document.createElement('div'),caption=document.createElement('span');
   row.setAttribute('role','group');row.setAttribute('aria-label',label);
   row.append(caption);caption.textContent=label;root.append(row);
   for(const [id,title] of Object.entries(items)){
     const b=document.createElement('button');
     b.type='button';b.dataset[kind]=id;
     if(kind!=='preset')b.innerHTML='<svg aria-hidden="true"><use href="#i-'+(glyph[id]||id)+'"/></svg>';
     b.append(title);row.append(b);buttons.push(b);
     b.onclick=()=>{
       if(kind!=='prop'&&b.getAttribute('aria-pressed')==='true')return;
       choose(id);paint();change(seat,extras);
     };
   }
   return caption;
 }
 group('セット',{tea:'お茶',cat:'猫あそび',dusk:'夕涼み'},'preset',id=>{[seat,...extras]=sets[id];});
 group('座具',seats,'seat',id=>seat=id);
 const count=group('小物',props,'prop',id=>{
   extras=extras.includes(id)?extras.filter(x=>x!==id):[...extras,id];
 });
 function paint(){
   count.textContent='小物 '+extras.length+'/4';
   for(const b of buttons){
     const d=b.dataset,set=sets[d.preset];
     const active=set?set[0]===seat&&set.length===extras.length+1&&extras.every(id=>set.includes(id)):
       d.seat?seat===d.seat:extras.includes(d.prop);
     b.setAttribute('aria-pressed',active);
     b.disabled=!!d.prop&&!active&&extras.length>=4;
   }
 }
 return (id,ids)=>{seat=id;extras=ids;paint();};
};

window.createRestTime=function(env){
 const {boat,stroll,visit,settings,creel,state,canvas,campPlaces,landings}=env;
 const $=id=>document.getElementById(id),book=$('restBook'),desk=$('restDesk'),note=$('restNote');
 const store=createRestPlaces(lakeWorld,stroll,boat,creel.demo),options=$('restOptions');
 const name=$('placeName'),add=$('placeAdd'),rows=$('placeRows'),message=$('placeMessage');
 const views=[...$('restViews').children],clone=structuredClone;
 if(window.lakeClimate)$('restTime').hidden=$('restTime').disabled=true;
 let manager,location,current,items,hour,editing=false,discard=null,gesture=null;
 let idle=0,dirty=false;
 function el(tag,txt,cls){
   const obj=document.createElement(tag);
   if(txt)obj.textContent=txt;
   if(cls)obj.className=cls;
   return obj;
 }
 function icon(id){
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   const use=document.createElementNS(svg.namespaceURI,'use');use.setAttribute('href','#i-'+id);
   svg.append(use);return svg;
 }
 function button(id,title,fn,label){
   const b=el('button');b.type='button';b.title=title;b.setAttribute('aria-label',title);
   if(id)b.append(icon(id));
   if(label)b.append(label);b.onclick=fn;
   return b;
 }
 // The book and mini-map share the same entries. Resolve fire moorings
 // on a list change, never inside the per-frame map drawing loop.
 let sites,waterSnapshot;
 function list(){
   if(waterSnapshot!==store.list){
     waterSnapshot=store.list;
     sites=[...waterSnapshot,...campPlaces.list.map(site=>({...site,...landings.destination(site).mooring}))];
   }
   return sites;
 }
 const onCampPier=()=>stroll.spot?.camp;
 function renderList(){
   const scroll=rows.scrollTop;
   store.refresh();campPlaces.refresh();rows.replaceChildren();
   const entries=list(),water=store.list,near=store.nearby(location);
   const mode=[store.mode,campPlaces.mode].includes('memory')?'memory':store.mode;
   $('placeCount').textContent='水辺 '+water.length+'/'+store.limit+'　 焚き火 '+(entries.length-water.length)+'/'+campPlaces.limit;
   $('placeStatus').textContent={demo:'体験版　·　再読み込みで元に戻ります',memory:'一時保存　·　再読み込みで消える場所があります',local:'このブラウザに保存'}[mode];
   $('placeForm').hidden=!location||!!near;
   $('placeCurrent').textContent=location?.label||'';
   add.disabled=water.length>=store.limit;
   add.querySelector('span').textContent=add.disabled?'水辺の登録は9か所まで':'ここを登録して飾る';
   message.textContent=location||onCampPier()?'':visit.inside?'屋外で新しい場所を登録できます。':'デッキを広げられる水辺や沖に移動してください。';
   $('routeIntro').hidden=!entries.length;
   if(!entries.length){
     const empty=el('div',null,'restEmpty');
     empty.append(icon('bench'),el('p','好きな水辺や焚き火のそばで、\n猫と並んで座れる席を作りましょう。'));
     rows.append(empty);return;
   }
   for(const site of entries){
     const fire=!!site.layout,source=fire?campPlaces:store;
     const row=el('div',null,'restEntry');row.dataset.kind=fire?'camp':'water';
     const here=site===near||fire&&onCampPier()?.habitat===site.habitat;
     if(here)rows.prepend(row);else rows.append(row);
     function visitSite(travel){
       source.refresh();
       const chosen=source.find(fire?site.habitat:site.id);
       if(!chosen){renderList();message.textContent='登録した場所が変更されました。';return;}
       if(!fire&&!travel)return begin(chosen,false);
       close();
       if(travel)(fire?env.departCamp:env.depart)(chosen);
       else env.visitCamp(chosen);
     }
     const primary=button('',site.name+'ですぐ休む',()=>visitSite(false));
     const desc=el('div'),label=fire?'焚き火 · '+site.habitat+(window.lakeClimate?'':'　'+lakeCycle.describe(site)):'水辺 · '+site.label;
     desc.append(el('strong',site.name),el('small',(here?'現在地　':'')+label));
     primary.append(icon(fire?'embers':'place'),desc,el('span','すぐ休む'));
     const go=button('sail',site.name+'へ向かう',()=>visitSite(true),'向かう');
     go.className='goPlace';
     row.append(primary,go);manage(row,site,source);
   }
   rows.scrollTop=scroll;
 }
 function manage(row,site,source){
     const modify=next=>{
       const ok=source.save(site,next);renderList();
       if(!ok)message.textContent=source.error==='storage'?'保存できませんでした。ブラウザの空き容量をご確認ください。':'ほかの画面で変更されました。もう一度お試しください。';
     };
     const rename=button('editRest','名前を変える',()=>{
       const box=el('input');box.value=site.name;box.maxLength=18;box.setAttribute('aria-label','新しい名前');
       const apply=()=>{
         const value=box.value.trim();if(!value){box.focus();return;}
         modify({...site,name:value});
       };
       const save=button('','変更',apply,'変更');
       row.replaceChildren(box,save,button('','戻る',renderList,'戻る'));
       box.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)apply();};box.focus();box.select();
     });
     const drop=button('bin','登録を解除',()=>{
       row.replaceChildren(el('span','「'+site.name+'」と配置を削除しますか？'),
        button('','削除する',()=>modify(null),'削除'),button('','やめる',renderList,'やめる'));
     });
     row.append(rename,drop);
 }
 function open(){
   if(book.open||desk.open||!env.available())return;
   env.halt();
   location=onCampPier()?null:store.locate();
   document.body.classList.add('choosingRest');
   name.placeholder=location?.kind==='boat'?'夕凪の特等席':(location?.label||'湖畔')+'のひと休み';
   name.value='';renderList();book.showModal();$('placeClose').focus({preventScroll:true});
   book.querySelector('.restPaper').scrollTop=rows.scrollTop=0;
 }
 function close(){
   document.body.classList.remove('choosingRest');book.close();canvas.focus({preventScroll:true});
 }
 $('openPlaces').onclick=open;$('placeClose').onclick=close;
 book.oncancel=e=>{e.preventDefault();close();};
 book.onkeydown=e=>{
   e.stopPropagation();
   if(e.code==='KeyJ'&&e.target.tagName!=='INPUT'&&!e.repeat)close();
 };
 book.onclick=e=>{if(e.target===book)close();};
 $('placeForm').onsubmit=e=>{
   e.preventDefault();if(!location||add.disabled)return;
   store.refresh();const near=store.nearby(location);
   if(near)return begin(near,false);
   const site=store.register(location,name.value||name.placeholder);
   if(!site){renderList();message.textContent='登録件数と場所をご確認ください。';return;}
   begin(site,true);
 };
 // Never replace a pending rename or confirmation during a cross-tab update.
 function refreshBook(){
   if(book.open&&!rows.querySelector('input,.restEntry>span'))renderList();
 }
 if(!creel.demo)window.addEventListener('storage',e=>{
   if(e.key!==store.key&&e.key!==null)return;
   store.refresh();refreshBook();
 });
 campPlaces.changes.addEventListener('change',()=>{waterSnapshot=null;refreshBook();});
 function timeSound(){
   $('restTime').querySelector('span').textContent=['朝','昼','夕暮れ','夜'][hour];
   $('restTime').querySelector('use').setAttribute('href',hour===3?'#i-moon':'#i-sun');
   $('restSound').setAttribute('aria-pressed',String(settings.audio));
   $('restSound').querySelector('use').setAttribute('href',settings.audio?'#i-onseason':'#i-offseason');
 }
 function wake(){idle=0;desk.classList.remove('restQuiet');}
 $('restTime').onclick=()=>{
   if(window.lakeClimate)return;
   hour=(hour+1)%4;timeSound();wake();
 };
 $('restSound').onclick=()=>{env.toggle('audio');timeSound();wake();};
 function begin(site,edit,arrival=false){
   manager??=createRestScene(env,store);
   current=site;items=clone(site.items);hour=state.time;dirty=false;
   const here=arrival?{...site,mooring:{x:boat.x,z:boat.z,heading:boat.heading}}:site;
   $('restHome').hidden=visit.inside||(!arrival&&store.nearby(store.locate())?.id!==site.id);
   manager.open(here,items,edit);
   close();document.body.classList.add('visitingRest');desk.showModal();
   timeSound();mode(edit);
   if(arrival){manager.arrive();arrivalHUD();}
 }
 function arrivalHUD(){
   const beat=manager.beat;
   if((desk.dataset.arrival||'')===beat)return;
   if(beat)desk.dataset.arrival=beat;else delete desk.dataset.arrival;
   $('reserved').hidden=!beat;
   $('sitBeside').disabled=beat!=='waiting';
   if(!beat)wake();
 }
 $('sitBeside').onclick=()=>{manager.join();arrivalHUD();desk.focus({preventScroll:true});};
 function finish(list){
   manager.end();arrivalHUD();desk.close();
   document.body.classList.remove('visitingRest');
   current=null;gesture=null;env.restoreLight();canvas.focus({preventScroll:true});
   if(list)open();
 }
 function guard(fn){
   if(discard)return;
   if(!editing||!dirty)return fn();
   discard=fn;$('restDiscard').hidden=false;
   desk.classList.add('discarding');$('restKeep').focus();
 }
 function resolve(drop){
   const action=discard;discard=null;desk.classList.remove('discarding');$('restDiscard').hidden=true;
   if(drop)action();
 }
 $('restKeep').onclick=()=>resolve(false);$('restDrop').onclick=()=>resolve(true);
 $('restClose').onclick=()=>guard(()=>finish(false));
 $('restHome').onclick=()=>{
   if(!editing&&!manager.arriving&&!$('restHome').hidden)env.returnHome(()=>finish(false));
 };
 $('restMenu').onclick=()=>guard(()=>finish(true));
 desk.oncancel=e=>{
   e.preventDefault();
   if(discard)resolve(false);else if(editing)$('restCancel').click();else finish(false);
 };
 const picker=createSeatPicker(options,false,(seat,extras)=>{
   items=store.arrange(seat,extras);
   dirty=JSON.stringify(current.items)!==JSON.stringify(items);
   manager.updateItems(items);
 });
 function mode(edit){
   editing=edit;gesture=null;wake();dirty=false;
   $('restEditBar').hidden=!edit;$('restPlayBar').hidden=edit;
   desk.dataset.mode=edit?'edit':'rest';
   $('restName').textContent=current.name;
   $('restLabel').textContent=(edit?'模様替え':'いつもの場所')+'　／　'+current.label+(store.mode==='local'?'':store.mode==='demo'?'　·　体験版':'　·　一時保存');
   items=clone(current.items);manager.updateItems(items);manager.edit(edit);
   if(edit){
     note.textContent='選んだ小物はもう一度押すと外せます';
     picker(items.bench?'bench':'rug',Object.keys(items).filter(id=>!store.isSeat(id)));
   }else{
     $('restBed').hidden=!items.basket;view(0);syncBed();
   }
   desk.focus({preventScroll:true});
 }
 $('restDecorate').onclick=()=>mode(true);
 $('restCancel').onclick=()=>guard(()=>mode(false));
 $('restSave').onclick=()=>{
   const next={...current,items:clone(items)};
   if(!store.save(current,next)){
     note.textContent='保存できませんでした。一覧から開き直してください。';return;
   }
   current=next;mode(false);
 };
 function syncBed(){
   $('restBed').querySelector('span').textContent=manager.bed?'隣に呼ぶ':'猫かごへ';
   $('restBed').setAttribute('aria-pressed',String(manager.bed));
 }
 function view(i){
   manager.view(i);
   desk.dataset.view=i;
   views.forEach((btn,k)=>btn.setAttribute('aria-pressed',String(i===k)));
   wake();
 }
 views.forEach((b,i)=>b.onclick=()=>view(i));
 $('restBed').onclick=()=>{manager.hop();syncBed();wake();};
 $('restPlay').onclick=()=>{manager.play();wake();};
 function stroke(){
   if(manager.cam!==1)view(1);
   manager.pet();wake();
 }
 $('restPet').onpointerdown=e=>{
   if(e.button!==0)return;
   e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);stroke();
 };
 $('restPet').onlostpointercapture=()=>manager.release();
 $('restPet').onclick=e=>{if(e.detail===0){stroke();manager.release();}};
 desk.onpointerdown=e=>{
   wake();if(editing||manager.arriving||discard||e.target!==desk||gesture||e.button!==0)return;
   const x=e.clientX,y=e.clientY;
   desk.setPointerCapture(e.pointerId);
   gesture={id:e.pointerId,x,y,sx:x,cat:manager.catHit(x,y)};
   if(gesture.cat)stroke();
 };
 desk.onpointermove=e=>{
   if(e.movementX||e.movementY||gesture)wake();
   const a=gesture;if(a?.id!==e.pointerId)return;
   const x=e.clientX,y=e.clientY;
   if(a.cat)manager.stroke((x-a.sx)/90);
   else manager.orbit(x-a.x,y-a.y);
   a.x=x;a.y=y;
 };
 function release(){
   gesture=null;manager.release();
 }
 desk.onlostpointercapture=release;
 window.addEventListener('blur',()=>{if(desk.open)release();});
 desk.onwheel=e=>{
   if(editing)return;
   e.preventDefault();
   if(!manager.arriving){wake();manager.zoomBy(Math.exp(-Math.min(180,Math.max(-180,e.deltaY))*.00155));}
 };
 desk.onkeydown=e=>{
   e.stopPropagation();
   if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing||discard)return;
   wake();
   const k=e.code;
   if(manager.arriving){
     if(e.repeat)return;
     if(k==='KeyM')$('restSound').click();
     if(k==='KeyT'&&!window.lakeClimate)$('restTime').click();
     if(k==='KeyJ')$('restMenu').click();
     if((k==='Enter'||k==='Space')&&e.target.tagName!=='BUTTON'){e.preventDefault();$('sitBeside').click();}
     return;
   }
   if(!editing&&k.startsWith('Arrow')){
     e.preventDefault();
     const dx=+(k==='ArrowRight')-(k==='ArrowLeft'),dz=+(k==='ArrowDown')-(k==='ArrowUp');
     manager.orbit(13*dx,10*dz);
     return;
   }
   if(e.repeat)return;
   if(k==='KeyM')$('restSound').click();
   if(k==='KeyT'&&!window.lakeClimate)$('restTime').click();
   if(k==='KeyJ')$('restMenu').click();
   if(!editing){
     if(k==='KeyR')$('restHome').click();
     if(k==='KeyP')stroke();
     if(k==='KeyF')manager.play();
     if(k==='KeyC')mode(true);
     if(k==='KeyL'&&items.basket)$('restBed').click();
     if(k==='KeyV')view((manager.cam+1)%3);
     if(/^Digit[1-3]$/.test(k))view(+k.slice(-1)-1);
   }
 };
 desk.onkeyup=e=>{if(e.code==='KeyP')manager.release();};
 window.addEventListener('resize',()=>manager?.resize());
 function draw(t,dt,aspect){
   manager.draw(t,dt,aspect,hour);
   arrivalHUD();if(manager.arriving)return;
   if(desk.dataset.gesture!==manager.gesture)desk.dataset.gesture=manager.gesture;
   if(!editing&&!gesture&&!discard){
     idle+=dt;
     if(idle>5.6&&!desk.classList.contains('restQuiet'))desk.classList.add('restQuiet');
   }
 }
 function hud(){
   $('openPlaces').hidden=!env.available();
 }
 function sampleJourney(){
   if(!creel.journeyDemo||store.list.length)return;
   function sample(name,x,z,heading,region,px,pz,extras){
     const area=stroll.paths.regions[region];
     const point=area?.nearest(px,pz,.55);
     const site=store.describe({x,z,heading},point,area);
     const saved=store.register(site,name);
     if(!saved)return;
     const items=store.arrange(extras.includes('rug')?'rug':'bench',['tea','lamp',...extras.filter(id=>!store.isSeat(id))]);
     store.save(saved,{...saved,items});
   }
   sample('滝を望む水の上',-1,-9,Math.PI,-1,0,0,['basket','yarn']);
   sample('一本松の木陰',5,-19.5,0,1,4.65,-22.7,['rug','basket','book']);
   sample('小屋が見える湖岸',-4,-6.8,Math.PI,0,2,2,['basket','flowers']);
 }
 return {open,draw,hud,sampleJourney,arrive:site=>begin(site,false,true),get list(){return list();},get openDialog(){return book.open||desk.open;},
   get watchingCat(){return !editing&&!discard&&!manager.arriving&&desk.dataset.view!=='2';},
   get active(){return desk.open;},get current(){return current;},get manager(){return manager;}};
};
