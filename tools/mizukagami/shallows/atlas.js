'use strict';
window.createFishAtlas=function({kit,renderer,post,creel,settings,life,release}){
 const $=id=>document.getElementById(id),dialog=$('atlas'),plot=$('atlasPlot'),view=$('atlasView');
 const list=$('atlasList'),drawer=$('atlasDrawer'),rows=$('atlasCatches');
 const lenses=[...$('atlasLens').querySelectorAll('button')];
 const mode={paused:false,spinning:false,compare:false,clean:false,form:0,get calm(){return settings.calm;}};
 let stage,selected=null,species=[],prior=new Map(),pan=false,homeFocus=null;
 const captions=[
   '花びらのような斑点が、ひれの付け根まで続く。',
   '翡翠色の背を縁取る、紅い帯と黒い斑点。',
   '光を受けるたび、銀の鱗に細い月が浮かぶ。',
   '夜空を映す背に、青白い星がまたたく。',
   '長いひげと、光を透かす扇のような尾びれ。',
   '金の角をいただき、深い藍の鱗に青い光を宿す。'
 ];
 const size=r=>(r.species===5?(r.cm/100).toFixed(1)+' m':r.cm.toFixed(1)+' cm');
 const num=n=>String(n).padStart(2,'0');
 const date=r=>lakeCycle.catchStamp(r.at,'atlas');
 const caughtCount=group=>group.length&&(window.lakeCloud?.count(group[0].species)||group.length);
 const maxCatch=group=>group.reduce((m,r)=>m.cm>=r.cm?m:r);
 const press=(id,v)=>$(id).setAttribute('aria-pressed',String(v));
 const text=(node,words)=>node.textContent=words;
 const sound=()=>life.cue('content');
 const ic=name=>'<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>';
 const thumbs=new Map();
 const local=i=>i>=6?window.lakeSpecies?.[i]:null;
 const habitat=i=>local(i)?.habitat||(i===5?'竜の淵':'湖全域');
 function sign(i){
   const info=local(i);
   if(!info)return i===5?'伝説':'共通種';
   if(info.rare)return info.school?'希少な魚群':'希少な魚影';
   if(info.migrant)return info.school?'回遊する魚群':'回遊する魚影';
   return info.school?'魚群':'単独の魚影';
 }
 const conditions=document.createElement('small');
 conditions.id='atlasConditions';
 $('atlasDate').after(conditions);
 const filter=document.createElement('select');
 filter.id='atlasRegion';
 filter.setAttribute('aria-label','図鑑を希少魚・回遊魚・発見状況・生息地で絞り込む');
 filter.setAttribute('aria-controls','atlasList');
 list.before(filter);
 const emptyNote=$('atlasEmpty').querySelector('p'),intro=emptyNote.innerHTML;
 function applyRegion(){
   const value=filter.value;
   for(const entry of list.children){
     const i=+entry.dataset.species;
     entry.hidden=value==='caught'?entry.disabled:value==='rare'||value==='migrant'?!local(i)?.[value]:!!value&&habitat(i)!==value;
   }
   if(!creel.catalog.length){
     if(value==='rare')emptyNote.innerHTML='季節、時間帯、天候を手がかりに<br>希少な魚を探そう。<br>金色の文字は好みの餌です。';
     else if(value==='migrant')emptyNote.innerHTML='生息地で回遊魚を探そう。<br>魚影が見えなくても、解放済みなら<br>自由投げで出会えます。';
     else if(value==='湖全域')emptyNote.innerHTML='各地で出会える五種の魚。<br>魚影を選ばず、好きな場所に投げてみよう。';
     else if(value)emptyNote.replaceChildren(value+'でボートを止めよう。',document.createElement('br'),'「魚群」と「魚影」で違う魚に出会えます。');
     else emptyNote.innerHTML=intro;
   }
   // Browsing an unvisited habitat must not replace the specimen on the stage.
   list.scrollTop=list.scrollLeft=0;
   list.querySelector('[aria-pressed=true]:not([hidden])')?.scrollIntoView({block:'nearest',inline:'nearest'});
 }
 filter.onchange=()=>{applyRegion();sound();};
 function regions(){
   const old=filter.value,areas=new Map();
   let count=0,rareCount=0,rareTotal=0,migrantCount=0,migrantTotal=0;
   for(const [i,group] of species.entries()){
     const area=habitat(i);
     if(!areas.has(area))areas.set(area,{found:0,total:0});
     const stats=areas.get(area);
     stats.total++;
     if(group.length){count++;stats.found++;}
     if(local(i)?.rare){rareTotal++;if(group.length)rareCount++;}
     if(local(i)?.migrant){migrantTotal++;if(group.length)migrantCount++;}
   }
   filter.replaceChildren(new Option('全種 '+count+'/'+species.length,''),new Option('発見済み '+count,'caught'));
   filter.options[1].disabled=!count;
   if(rareTotal)filter.append(new Option('希少魚 '+rareCount+'/'+rareTotal,'rare'));
   if(migrantTotal)filter.append(new Option('回遊魚 '+migrantCount+'/'+migrantTotal,'migrant'));
   const places=document.createElement('optgroup');
   places.label='エリア固有の魚';
   for(const area of new Set(['湖全域',...species.map((_,i)=>local(i)?.habitat),'竜の淵'])){
     const stats=areas.get(area);if(!stats)continue;
     const common=area==='湖全域';
     (common?filter:places).append(new Option((common?'共通種':area)+' '+stats.found+'/'+stats.total,area));
   }
   filter.append(places);
   filter.value=old==='caught'&&!count?'':old;
   applyRegion();
   text($('atlasCount'),count);
 }
 function showGuide(entry,guide){
   entry.classList.add('atRare');
   const clue=document.createElement('span'),bait=document.createElement('b');
   clue.className='atClue';
   // Keep the bait together on narrow cards, under the weather when needed.
   const split=guide.lastIndexOf('・'),divider=document.createElement('span');
   text(bait,guide.slice(split+1));text(divider,'・');
   clue.append(guide.slice(0,split),divider,bait);
   entry.append(clue);
 }
 // A coloured silhouette gives away the kind of ripple to look for, not the name.
 function trace(art,info){
   const shape=info.body===0||info.body===4
     ?'M1 5 Q7 7 10 10 Q18 3 23 4 L22 1 Q28 1 32 5 Q41 6 46 12 Q41 20 26 20 L22 23 L21 19 Q15 18 10 14 L1 20 Q5 12 1 5Z'
     :'M1 6 L10 11 Q17 8 24 8 L21 4 Q28 4 31 8 Q41 8 46 12 Q40 17 28 17 L23 20 L23 16 L10 13 L1 19 L4 12Z';
   const fish=(pos,opacity)=>'<path d="'+shape+'" transform="'+pos+'" opacity="'+opacity+'"/>';
   art.innerHTML='<svg class="atTrace" aria-hidden="true" viewBox="0 0 96 48">'+
     (info.school?fish('translate(8 3) scale(.76)',.48)+fish('translate(21 25) scale(.69)',.63)+fish('translate(45 9)',.96):fish('translate(8 3) scale(1.7)',.9))+'</svg>';
   art.style.setProperty('--tint',info.color);
   art.style.setProperty('--edge',info.accent);
 }
 // Build each high-resolution thumbnail only when its card enters the rail.
 function illustrate(entry){
   const i=+entry.dataset.species,r=maxCatch(species[i]);
   let drawing=thumbs.get(i);
   if(!drawing||drawing.id!==r.id){
     const image=document.createElement('canvas');
     stage.icon(image,r);drawing={image,id:r.id};thumbs.set(i,drawing);
   }
   entry.firstChild.append(drawing.image);
 }
 const observer=new IntersectionObserver(changes=>{
   for(const item of changes)if(item.isIntersecting&&dialog.open&&list.contains(item.target)){
     observer.unobserve(item.target);illustrate(item.target);
   }
 },{root:list});
 function build(){
   species=creel.speciesNames.map(()=>[]);
   for(const r of creel.catalog)species[r.species].push(r);
   observer.disconnect();
   list.replaceChildren();
   for(const [i,group] of species.entries()){
     const entry=document.createElement('button');
     entry.className='atItem';entry.dataset.species=i;
     const caught=group.length>0;
     entry.disabled=!caught;
     entry.innerHTML='<span class="atArt"></span><span><small><i>No. '+num(i+1)+'</i> '+habitat(i)+'</small><strong></strong></span>';
     const name=caught?creel.speciesNames[i]:'未発見';
     const requirement=creel.canFish(i)?'':'釣りLv.'+lakeProgress.fishLevels[i];
     entry.classList.toggle('atLocked',!!requirement);
     text(entry.querySelector('strong'),requirement||(caught?name:local(i)?sign(i):i===5?'伝説の主':name));
     const guide=local(i)?.rare?local(i).guide:'';
     if(guide)showGuide(entry,guide);
     const label=[habitat(i),sign(i),name,requirement,guide,caught?caughtCount(group)+'匹':i===5?'竜の餌':local(i)?'船上から狙おう':'各地で釣れる'].filter(Boolean).join('　');
     entry.setAttribute('aria-label',label);
     entry.title=label;
     const art=entry.firstChild;
     if(caught){
       observer.observe(entry);
       entry.onclick=()=>{
         const r=group.find(o=>o.id===prior.get(i))||group.at(-1);
         if(r!==selected){select(r);sound();}
       };
     }else if(local(i))trace(art,local(i));
     else art.innerHTML=ic('lock');
     list.append(entry);
   }
   regions();
   text($('atlasFoot'),creel.demo?'体験版　·　保存なし':creel.temp?'今回のプレイのみ':window.lakeCloud?'湖の累計　'+species.reduce((n,group)=>n+caughtCount(group),0)+' 匹':'記録した個体　'+creel.catalog.length+' 匹');
 }
 function toggleClean(v){
   mode.clean=v;dialog.classList.toggle('atClean',v);
   $('atlasHide').title=v?'操作を表示（H）':'画面いっぱいに見る（H）';
   if(v)view.focus({preventScroll:true});
 }
 function lens(index){
   stage.focus(index);
   lenses.forEach((b,i)=>b.setAttribute('aria-pressed',i===index));
   spin(false);
 }
 function spin(v){
   mode.spinning=!!v&&!mode.compare;
   press('atlasSpin',mode.spinning);
 }
 function freeze(v){
   mode.paused=v;press('atlasSwim',!v);
   $('atlasSwim').innerHTML=ic(v?'playseason':'pauseseason');
   $('atlasSwim').title=v?'動きを再開（Space）':'動きを止める（Space）';
   $('atlasSwim').setAttribute('aria-label',$('atlasSwim').title);
 }
 function present(){
   const r=selected;
   const pair=stage.choose(r,mode.compare,mode.form);
   dialog.classList.toggle('atCompare',mode.compare);
   dialog.classList.toggle('atNone',!r);$('atlasEmpty').hidden=!!r;
   if(!r){text($('atlasBack'),creel.modal.open?'魚籠に戻る':'湖に戻る');return;}
   const group=species[r.species],best=maxCatch(group),dragon=r.species===5;
   press('atlasObserve',!mode.compare);press('atlasCompare',mode.compare);
   text($('atlasNumber'),'No. '+num(r.species+1)+(dragon?'　◇　伝説':local(r.species)?'　'+habitat(r.species)+'・'+sign(r.species):''));
   text($('atlasName'),creel.speciesNames[r.species]);
   const [length,unit]=size(r).split(' ');
   text($('atlasSize'),length);text($('atlasUnit'),unit);
   text($('atlasBest'),dragon?'所要時間　'+r.seconds.toFixed(1)+' 秒':best.cm===r.cm?'最大記録':'最大　'+size(best));
   if(mode.compare){
     const human='プレイヤー（帽子込み）'+(pair.player.height*100).toFixed(1)+' cm';
     const cat=document.createElement('span');
     cat.textContent=lakeLink.coatName()+'（'+kittenGrowth.forms[mode.form].name+'・座高）'+(pair.cat.height*100).toFixed(1)+' cm';
     $('atlasText').replaceChildren(human,cat);
   }else text($('atlasText'),local(r.species)?.note||captions[r.species]);
   text($('atlasSpot'),r.spot);text($('atlasDate'),date(r));
   conditions.hidden=!r.conditions;text(conditions,r.conditions||'');
   text($('atlasHistory').querySelector('span'),'釣果　'+caughtCount(group)+' 匹');
   const labels=mode.compare?['全体','プレイヤー',lakeLink.coatName()]:['全体','頭部','尾びれ'];
   lenses.forEach((b,i)=>text(b,labels[i]));lens(0);
   $('atlasSpin').hidden=mode.compare;
   text($('atlasHints'),mode.compare?'同じ縮尺で比較　·　ドラッグで移動':'ドラッグで回転　·　ホイールで拡大');
 }
 function select(r){
   selected=r;
   if(r)prior.set(r.species,r.id);
   for(const entry of list.children){
     const on=+entry.dataset.species===r?.species;
     entry.setAttribute('aria-pressed',on);
     if(on&&!entry.hidden)entry.scrollIntoView({block:'nearest',inline:'nearest'});
   }
   present();
 }
 function dismiss(){
   drawer.hidden=true;
   $('atlasHistory').focus({preventScroll:true});
 }
 function history(){
   if(!selected)return;
   const group=species[selected.species],best=maxCatch(group),first=group[0],dragon=selected.species===5;
   text($('atlasSpecies'),creel.speciesNames[selected.species]);
   const detail=dragon?(window.lakeCloud?'直近 ':'最短 ')+Math.min(...group.map(r=>r.seconds)).toFixed(1)+' 秒':'最大 '+size(best);
   const historyNote=window.lakeCloud?(dragon?'直近の一尾を表示':'所持個体と最大記録を表示'):'初記録 '+date(first).split('　')[0];
   text($('atlasStats'),'累計 '+caughtCount(group)+' 匹　·　'+detail+'　·　'+historyNote);
   rows.replaceChildren();
   for(const r of group.slice().reverse()){
     const b=document.createElement('button');
     b.setAttribute('aria-pressed',r.id===selected.id);
     b.innerHTML='<span><strong></strong><small></small></span><em></em><b></b>'+ic('arrow');
     text(b.querySelector('strong'),r.spot);text(b.querySelector('small'),date(r));
     if(r.conditions){
       const note=document.createElement('small');
       note.className='atClimate';text(note,r.conditions);b.firstChild.append(note);
     }
     text(b.querySelector('em'),dragon?r.seconds.toFixed(1)+' 秒':r===best?'最大':r===first?'初記録':'');
     text(b.querySelector('b'),size(r));
     b.onclick=()=>{dismiss();select(r);sound();};
     rows.append(b);
   }
   drawer.hidden=false;
   rows.querySelector('[aria-pressed=true]').focus({preventScroll:true});
   rows.querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest'});
 }
 function open(id){
   if(dialog.open)return;
   release();homeFocus=document.activeElement;
   stage??=createAtlasStage(renderer,post,kit);
   mode.form=creel.form;mode.compare=false;drawer.hidden=true;
   freeze(false);spin(false);toggleClean(false);
   dialog.showModal();document.body.classList.add('atOpen');
   filter.value='';
   build();
   select(creel.catalog.find(f=>f.id===id)||creel.catalog.at(-1)||null);
   view.focus({preventScroll:true});
 }
 function close(){
   if(!dialog.open)return;
   pointers.clear();observer.disconnect();dialog.close();
   document.body.classList.remove('atOpen');
   stage.choose(null,false,mode.form);
   homeFocus?.focus({preventScroll:true});homeFocus=null;
 }
 function change(compare){
   if(!selected||mode.compare===compare)return;
   mode.compare=compare;present();sound();
 }
 creel.observe=open;
 creel.changes.addEventListener('change',()=>{
   if(!dialog.open)return;
   mode.form=creel.form;build();select(creel.catalog.find(r=>r.id===selected?.id)||creel.catalog.at(-1)||null);
   if(!drawer.hidden){if(selected)history();else drawer.hidden=true;}
 });
 $('atlasHistory').onclick=history;
 $('atlasHide').onclick=()=>toggleClean(!mode.clean);
 $('atlasClose').onclick=$('atlasBack').onclick=close;
 $('atlasObserve').onclick=()=>change(false);
 $('atlasCompare').onclick=()=>change(true);
 $('atlasSpin').onclick=()=>spin(!mode.spinning);
 $('atlasSwim').onclick=()=>freeze(!mode.paused);
 $('atlasReset').onclick=()=>lens(0);
 $('atlasMinus').onclick=()=>stage.magnify(.76);
 $('atlasPlus').onclick=()=>stage.magnify(1/.76);
 $('atlasDismiss').onclick=dismiss;
 drawer.onclick=e=>{if(e.target===drawer)dismiss();};
 lenses.forEach((b,i)=>b.onclick=()=>lens(i));
 function back(){
   if(!drawer.hidden)dismiss();
   else if(mode.clean)toggleClean(false);
   else close();
 }
 dialog.oncancel=e=>{e.preventDefault();back();};
 const pointers=new Map();
 let moved=0;
 const pinch=()=>{
   const [a,b]=pointers.values();
   return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(3,Math.hypot(a.x-b.x,a.y-b.y))};
 };
 view.oncontextmenu=e=>e.preventDefault();
 view.onpointerdown=e=>{
   view.setPointerCapture(e.pointerId);
   if(!pointers.size){moved=0;pan=e.button!==0||e.shiftKey;}
   pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   spin(false);
 };
 view.onpointermove=e=>{
   const p=pointers.get(e.pointerId);if(!p)return;
   const dual=pointers.size===2?pinch():null,dx=e.clientX-p.x,dy=e.clientY-p.y;
   moved+=Math.abs(dx)+Math.abs(dy);
   p.x=e.clientX;p.y=e.clientY;
   if(dual){
     const q=pinch();stage.magnify(q.d/dual.d,q.x,q.y);stage.shift(q.x-dual.x,q.y-dual.y);
     moved=10;
   }else if(pan)stage.shift(dx,dy);
   else stage.rotate(dx,dy);
 };
 view.onpointerup=e=>{
   if(pointers.delete(e.pointerId)&&!pointers.size&&mode.clean&&moved<6)toggleClean(false);
 };
 view.onlostpointercapture=e=>pointers.delete(e.pointerId);
 view.ondblclick=()=>lens(0);
 view.onwheel=e=>{e.preventDefault();stage.magnify(Math.exp(-.0016*Math.max(-250,Math.min(250,e.deltaY))),e.clientX,e.clientY);};
 // Intercept before the game's own keyboard controls, even above the creel.
 window.addEventListener('keydown',e=>{
   if(!dialog.open)return;
   e.stopImmediatePropagation();
   if(e.altKey||e.ctrlKey||e.metaKey)return;
   if(e.target===filter&&e.code!=='KeyO')return;
   const k=e.code;
   if(k==='Escape'||k==='KeyO'){
     e.preventDefault();if(!e.repeat)back();return;
   }
   if(!drawer.hidden){
     if(k==='Tab'){
       const all=[...drawer.querySelectorAll('button')],n=all.indexOf(document.activeElement);
       e.preventDefault();all[(n+(e.shiftKey?-1:1)+all.length)%all.length].focus();
     }
     return;
   }
   if(!selected)return;
   if(k==='Space'&&e.target.tagName==='BUTTON')return;
   if(k==='Space'){e.preventDefault();if(!e.repeat)freeze(!mode.paused);}
   if(k==='KeyX'&&!e.repeat)$('printAtlas').click();
   if(k==='KeyR')lens(0);
   if(k==='KeyH'&&!e.repeat)toggleClean(!mode.clean);
   if(k==='KeyV'&&!e.repeat)change(!mode.compare);
   if(k==='Equal'||k==='NumpadAdd')stage.magnify(1.2);
   if(k==='Minus'||k==='NumpadSubtract')stage.magnify(1/1.2);
   if(/^Digit[1-9]$/.test(k))list.querySelectorAll('.atItem:not([hidden])')[+k.at(-1)-1]?.click();
   if(k.startsWith('Arrow')){
     e.preventDefault();spin(false);
     const dx=k==='ArrowLeft'?-29:k==='ArrowRight'?29:0;
     const dy=k==='ArrowUp'?-24:k==='ArrowDown'?24:0;
     if(e.shiftKey)stage.shift(dx,dy);else stage.rotate(dx,dy);
   }
 },true);
 return {open,close,illustrateCatch(canvas,r){
     stage??=createAtlasStage(renderer,post,kit);stage.icon(canvas,r);
   },get active(){return dialog.open;},get selected(){return selected;},
   get metrics(){return stage?.metrics;},get comparing(){return mode.compare;},
   draw(dt){
     const box=mode.clean?{x:0,y:0,width:innerWidth,height:innerHeight}:plot.getBoundingClientRect();
     stage.render(document.hidden||!drawer.hidden?0:dt,box,mode);
   }};
};
