'use strict';
window.createRodRack=function({kit,renderer,creel,life,onChange}){
 const rods=[
   ['竹','初期',100,100,1.5,'#dac18a'],
   ['樫','R',110,110,1.6,'#a7dfb9'],
   ['翡翠','SR',120,125,1.7,'#97daff'],
   ['龍鱗','SSR',135,145,1.8,'#ffa393'],
   ['太公望','LR',150,170,2,'#ffdc81']
 ];
 const stats=(index,level=creel.rods.levels[index])=>{
   const [wood,rank,power,strength,seconds]=rods[index];
   return {index,level,name:wood+'の釣竿',rank,power:power+5*level,strength:strength+5*level,window:seconds};
 };
 const current=()=>stats(creel.rods.equipped);
 const progress=window.lakeProgress;
 const slots=['weapon','shield'];
 const linked=!creel.demo||creel.linkDemo;
 const equipment=window.lakeCloud?.equipment;
 const designs=equipment?new Map(Object.entries(equipment.catalog)):new Map(progress.gear.map(item=>[item.id,item]));
 const gearCard=(slot,title)=>`
   <section class="supportSlot">
     <div class="supportIcon" aria-hidden="true"><span>―</span><img alt="" hidden></div>
     <div>
       <label for="forge-${slot}">${title}<b></b></label>
       <select id="forge-${slot}">${linked?'':`
         <option value="">装備なし</option>
         ${progress.gear.filter(item=>item.slot===slot).map(item=>
           `<option value="${item.id}">${item.name}${item.rank?'　'+item.rank:''}</option>`).join('')}
       `}</select>
       ${linked?`<div class="supportGrade"><span></span><em></em></div>`:`
       <div class="supportLevel" role="group" aria-label="${title}の強化段階">
         ${[0,1,2,3].map(n=>`<button>+${n}</button>`).join('')}
       </div>`}
     </div>
   </section>`;
 const dialog=document.createElement('dialog');
 dialog.id='rodRack';dialog.setAttribute('aria-labelledby','rodHeading');
 dialog.innerHTML=`
   <header>
     <div><small>水鏡の鍛冶屋</small><h2 id="rodHeading">釣竿の装備と強化</h2></div>
     <div id="rodCash"><svg aria-hidden="true"><use href="#i-coin"/></svg><span></span></div>
     <button id="rodClose" title="釣りに戻る（Esc）" aria-label="釣りに戻る">×</button>
   </header>
   <div id="forgeTop">
     <div id="forgeTabs" role="tablist" aria-label="装備の種類">
       <button role="tab" id="forgeRods" aria-controls="rodBody">釣竿</button>
       <button role="tab" id="forgeSupport" aria-controls="supportBody">本編装備</button>
     </div>
     <div id="forgeProgress"><strong></strong><span></span><div><i></i></div></div>
   </div>
   <div id="rodBody" role="tabpanel" aria-labelledby="forgeRods">
     <div id="rodChoices" role="group" aria-label="釣竿一覧">
       ${rods.map(([wood,rank,,,,color])=>`
         <button style="--rank:${color}">
           <b>${rank}</b><span>${wood}<i>の釣竿</i><em></em><small></small></span>
           <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12l5 5L20 6"/></svg>
         </button>`).join('')}
     </div>
     <div id="rodDetail">
       <div id="rodPortrait">
         <canvas width="940" height="364" aria-hidden="true"></canvas>
         <h3></h3><span></span>
       </div>
       <table aria-label="釣竿の性能">
         <thead><tr><th>性能</th><th></th><th></th></tr></thead>
         <tbody>${['巻き取り力','糸の強度','合わせ猶予'].map(name=>`<tr><th scope="row">${name}</th><td></td><td></td></tr>`).join('')}</tbody>
       </table>
       <div id="rodMessage" role="status"></div>
       <div id="rodActions">
         <button id="rodEquip"></button>
         <button id="rodForge"></button>
       </div>
     </div>
   </div>
   <div id="supportBody" role="tabpanel" aria-labelledby="forgeSupport" hidden>
     <div id="supportSlots">${gearCard('weapon','武器')}${gearCard('shield','盾')}</div>
     ${linked?'':`<label id="baneToggle"><input type="checkbox"><b>竜特効</b><span></span></label>`}
     <div id="supportBonus" aria-live="polite">
       <div>巻き取り速度<strong></strong></div>
       <div>大物・竜に追加<strong></strong></div>
       <div>竜に追加<strong></strong></div>
       <div>突進時の負荷<strong></strong></div>
     </div>
     <div id="supportFoot">
       <div role="status"></div>
       ${linked?`<button id="townForge">街の鍛冶屋へ</button>`:''}
       <button id="supportApply">${linked?'装備する':'反映する'}</button>
     </div>
   </div>`;
 document.body.append(dialog);
 const get=id=>dialog.querySelector('#'+id);
 const choices=[...get('rodChoices').children],equip=get('rodEquip'),forge=get('rodForge');
 const portrait=get('rodPortrait'),canvas=portrait.querySelector('canvas');
 const table=dialog.querySelector('table');
 const rodPane=get('rodBody'),supportPane=get('supportBody');
 const tabs=[...get('forgeTabs').children],bar=get('forgeProgress'),apply=get('supportApply');
 const bane=get('baneToggle')?.querySelector('input'),townForge=get('townForge');
 const supportNote=get('supportFoot').firstElementChild;
 let index=0,quote=null,committing=false,studio,shown='',draft,selectedIds;
 // Use the same reel, binding and upgrade jewels as the first-person rod.
 // The preview only renders on a selection change, never during a cast.
 function preview(rod){
   const key=rod.index+'/'+rod.level;
   if(shown===key)return;
   const T=THREE,{width:w,height:h}=canvas;
   if(!studio){
     const scene=new T.Scene(),tackle=createTackle(scene,kit);
     tackle.root.visible=true;
     tackle.hand.rotation.z=-.16;
     for(const part of tackle.root.children)part.visible=part===tackle.hand;
     scene.add(new T.HemisphereLight(0xfff5df,0xb0caef,1.36));
     const keyLight=new T.DirectionalLight(0xffebc5,2.11);
     const rim=new T.DirectionalLight(0xb8faff,2.38);
     keyLight.position.set(2,3,-1);rim.position.set(-1,2,2);
     scene.add(keyLight,rim);
     const camera=new T.OrthographicCamera(-.47,.47,.182,-.182,.01,6);
     camera.position.set(1,.53,-.09);camera.lookAt(0,-.044,.43);camera.rotateZ(.064);
     studio={scene,camera,tackle};
   }
   studio.tackle.setRod(rod.index,rod.level);
   const target=new T.WebGLRenderTarget(w,h,{colorSpace:T.SRGBColorSpace});
   const old=renderer.getRenderTarget(),color=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha();
   const pixels=new Uint8Array(w*h*4);
   try{
     renderer.setRenderTarget(target);renderer.setClearColor(0,0);
     renderer.clear();renderer.render(studio.scene,studio.camera);
     renderer.readRenderTargetPixels(target,0,0,w,h,pixels);
   }finally{
     renderer.setRenderTarget(old);renderer.setClearColor(color,alpha);target.dispose();
   }
   const ctx=canvas.getContext('2d'),image=ctx.createImageData(w,h);
   for(let y=0;y<h;y++)image.data.set(pixels.subarray(y*w*4,(y+1)*w*4),(h-1-y)*w*4);
   ctx.putImageData(image,0,0);shown=key;
 }
 const plus=level=>level?' +'+level:'';
 const fmt=(item,field)=>field==='window'?item.window.toFixed(1)+' 秒':item[field];
 function setTab(tab){
   quote=null;
   tabs.forEach((button,i)=>{
     button.setAttribute('aria-selected',tab===i);
     button.tabIndex=tab===i?0:-1;
   });
   rodPane.hidden=tab!==0;supportPane.hidden=tab!==1;
   get('rodHeading').textContent=tab?'武器と盾の効果':'釣竿の装備と強化';
   show();
   dialog.scrollTop=0;
 }
 tabs.forEach((el,i)=>el.onclick=()=>setTab(i));
 function readSupport(){
   if(linked){
     // A gearId describes a design. Only the instance ID identifies a
     // particular upgraded sword or a dungeon find with dragon bane.
     const {gear,equipped}=creel.quest;
     selectedIds={...equipped};
     for(const {slot,select} of controls){
       const options=[],counts=new Map();
       if(slot==='shield'||!equipped.weapon){
         const empty=new Option(slot==='shield'?'盾なし':'武器なし','');
         empty.disabled=slot==='weapon';options.push(empty);
       }
       for(const entry of gear){
         const item=designs.get(entry.gearId);
         if(item?.slot!==slot)continue;
         const effect=entry.abilities?.some(a=>a.id==='dragonBane')?' 竜特効':'';
         const label=(equipment?equipment.displayGear(entry):item.name+plus(entry.level))+effect;
         const n=(counts.get(label)||0)+1;counts.set(label,n);
         options.push(new Option(label+(n>1?' ('+n+')':''),entry.id));
       }
       select.replaceChildren(...options);
     }
   }
   const {weapon,shield,dragonBane}=creel.support;
   draft={weapon:{...weapon},shield:{...shield},dragonBane};
 }
 const controls=slots.map(slot=>{
   const select=get('forge-'+slot),panel=select.closest('section');
   const buttons=[...panel.querySelectorAll('button')],img=panel.querySelector('img');
   select.onchange=()=>{
     if(linked){
       selectedIds[slot]=select.value||null;
       draft=lakeLink.loadout(creel.quest,selectedIds);
     }else draft[slot]={id:select.value,level:0};
     showSupport();
   };
   buttons.forEach((button,level)=>button.onclick=()=>{
     draft[slot].level=level;showSupport();
   });
   return {slot,select,buttons,img,stat:panel.querySelector('b'),grade:panel.querySelector('.supportGrade')};
 });
 if(bane)bane.onchange=()=>{draft.dragonBane=bane.checked;showSupport();};
 if(townForge)townForge.onclick=async()=>{
   if(!await creel.goTown('forge'))supportNote.textContent=location.protocol==='file:'
     ?'街との連携には同梱の「start.cmd」から起動してください。'
     :'街に移動できません。保存先をご確認ください。';
 };
 function showSupport(){
   for(const {slot,select,buttons,img,stat,grade} of controls){
     const {id,level}=draft[slot];
     const item=designs.get(id);
     select.value=linked?selectedIds[slot]??'':id;
     img.hidden=!item;img.previousElementSibling.hidden=!!item;
     if(item){
       const src=equipment?equipment.icon(creel.quest.gear.find(g=>g.id===selectedIds[slot])):'./gear/'+id+'.png';
       if(img.getAttribute('src')!==src)img.src=src;
     }
     stat.textContent=item?(slot==='weapon'?'攻撃力 ':'守備力 ')+(draft[slot].power??item.base+level):'';
     if(linked){
       const current=creel.quest.equipped[slot]===selectedIds[slot];
       select.disabled=!!creel.quest.run||creel.temp||select.options.length<2;
       select.title=select.selectedOptions[0]?.text||'';
       grade.firstElementChild.textContent=item?(item.rank||'基本')+'　強化 ＋'+level:'未装備';
       grade.lastElementChild.textContent=current?(item?'装備中':''):(item?'選択中':'外す');
       grade.classList.toggle('current',current);
     }
     buttons.forEach((button,i)=>{
       button.disabled=!item;
       button.setAttribute('aria-pressed',!!item&&level===i);
     });
   }
   if(linked){
     const {run,equipped,adventure}=creel.quest;
     const dirty=slots.some(s=>selectedIds[s]!==equipped[s]);
     const limit=lakeLink.maxHp({...creel.quest,equipped:selectedIds});
     apply.disabled=!!run||creel.temp||!selectedIds.weapon||!dirty;
     townForge.disabled=creel.temp;
     townForge.textContent=run?'探索に戻る':'街の鍛冶屋へ';
     supportNote.textContent=run?'洞窟から帰還すると装備を変更できます。'
       :!selectedIds.weapon?'街で武器を入手して装備してください。'
       :dirty&&adventure.hp>limit?'盾の変更で現在HPが '+adventure.hp+' から '+limit+' に下がります。'
       :creel.temp?'保存先を確認できないため装備を変更できません。'
       :dirty?'装備すると街にも反映されます。'
       :'こもれびの街と共通の装備です。';
   }else{
     bane.disabled=!progress.canBane(draft.weapon.id);
     if(bane.disabled)draft.dragonBane=false;
     bane.checked=draft.dragonBane;
     get('baneToggle').querySelector('span').textContent=bane.disabled?'カジキの剣を除く SSR・LR 武器で選択可':'リヴァイアサンの巻き取りを助けます';
     supportNote.textContent='本編装備の見本です。変更は今回のプレイ中のみ有効です。';
   }
   const {reel,large,dragon,load}=progress.bonus(draft);
   get('supportBonus').querySelectorAll('strong').forEach((el,i)=>{
     const amount=[reel,large,dragon,load][i];
     el.textContent=(amount?(i===3?'−':'+'):'')+amount+'%';
     el.classList.toggle('active',amount>0);
   });
 }
 apply.onclick=async()=>{
   if(await commit(()=>linked?creel.wear(selectedIds):creel.setSupport(draft))){life.cue('paper');close();}
   else{
     readSupport();showSupport();
     supportNote.textContent='装備の内容をもう一度ご確認ください。';
   }
 };
 function updateHeader(){
   const {level,xp,next,progress:fraction}=creel.angler;
   bar.querySelector('strong').textContent='釣り Lv.'+level;
   bar.querySelector('span').textContent=xp.toLocaleString('ja-JP')+(next?' / '+next.toLocaleString('ja-JP'):'')+' EXP';
   bar.querySelector('i').style.transform='scaleX('+fraction+')';
   get('rodCash').querySelector('span').textContent=creel.coins.toLocaleString('ja-JP')+' G';
 }
 function show(notice=''){
   updateHeader();
   dialog.classList.toggle('forging',!!quote);
   if(!supportPane.hidden){showSupport();return;}
   const active=current(),selected=stats(index),worn=active.index===index;
   const locked=!creel.canRod(index);
   const cost=creel.rodCost(index,selected.level),maxed=selected.level===3;
   const before=(quote||worn)?selected:active;
   const after=(quote||worn&&!maxed)?stats(index,selected.level+1):selected;
   choices.forEach((button,i)=>{
     const rod=stats(i),available=creel.canRod(i),required=progress.rodLevels[i];
     const note=available?(creel.angler.level<required?'引継ぎ':''):'Lv.'+required;
     button.setAttribute('aria-pressed',i===index);
     button.setAttribute('aria-label',rod.name+plus(rod.level)+' '+note+(available?'':'で解放')+(i===active.index?' 装備中':''));
     button.querySelector('em').textContent=plus(rod.level);
     button.querySelector('small').textContent=note;
     button.classList.toggle('locked',!available);
     button.classList.toggle('equipped',i===active.index);
   });
   const view=quote?after:selected;
   portrait.querySelector('h3').textContent=view.name+plus(view.level);
   portrait.querySelector('span').textContent=locked?'Lv.'+progress.rodLevels[index]+' で解放':quote?'強化後':worn?'装備中':selected.rank;
   preview(view);
   const cols=table.rows[0].cells;
   cols[1].textContent=quote?'強化前':worn?'現在':'装備中';
   cols[2].textContent=quote||worn?'強化後':'選択中';
   ['power','strength','window'].forEach((field,i)=>{
     const row=table.rows[i+1].cells;
     row[1].textContent=fmt(before,field);
     row[2].textContent=worn&&maxed?'―':fmt(after,field);
     row[2].className=after[field]>before[field]?'better':after[field]<before[field]?'lower':'';
   });
   const missing=cost-creel.coins;
   const message=locked?'釣り Lv.'+progress.rodLevels[index]+' で装備と強化ができるようになります。'
       :quote?'＋'+after.level+' に強化しますか？　強化後の残金 '+(creel.coins-cost).toLocaleString('ja-JP')+' G'
       :maxed?'強化の上限（＋3）に達しました。'
       :missing>0?'強化にはあと '+missing.toLocaleString('ja-JP')+' G 必要です。'
       :!linked?'体験版のため、変更は今回のみ有効です。'
       :creel.temp?'変更は今回のプレイ中だけ記録されます。':'強化は＋3まで。1段階ごとに巻き取り力と糸の強度が5ずつ上がります。';
   get('rodMessage').textContent=notice||message;
   equip.textContent=locked?'未解放':quote?'やめる':worn?'釣りに戻る':'装備する';
   equip.disabled=locked;
   forge.textContent=maxed?'強化済み':(quote?'強化する　':'強化　')+cost.toLocaleString('ja-JP')+' G';
   forge.disabled=locked||maxed||missing>0;
 }
 function select(i){
   index=i;quote=null;show();choices[i].focus({preventScroll:true});
 }
 choices.forEach((button,i)=>button.onclick=()=>select(i));
 function close(){quote=null;dialog.close();}
 function open(){
   if(dialog.open)return;
   index=current().index;readSupport();
   setTab(0);dialog.showModal();dialog.scrollTop=0;
   choices[index].focus({preventScroll:true});
 }
 // Keep the amount shown in the confirmation. The save also validates it
 // against the latest inventory before charging, including other tabs.
 async function commit(action){
   if(committing)return false;
   committing=true;
   let ok;
   try{ok=await action();}finally{committing=false;}
   quote=null;
   if(!ok){show('所持金と釣竿の状態をご確認ください。');return;}
   onChange(current());
   return true;
 }
 equip.onclick=async()=>{
   if(quote){quote=null;show();forge.focus();return;}
   if(index===current().index){close();return;}
   if(await commit(()=>creel.equipRod(index))){life.cue('paper');close();}
 };
 forge.onclick=async()=>{
   if(!quote){
     const {level}=stats(index);
     quote={level,cost:creel.rodCost(index,level)};show();return;
   }
   if(await commit(()=>creel.upgradeRod(index,quote.level,quote.cost))){
     life.cue('buy');
     const rod=stats(index);
     show(rod.name+'を ＋'+rod.level+' に強化しました。');
     if(forge.disabled)equip.focus();
   }
 };
 creel.changes.addEventListener('change',()=>{
   if(committing||!dialog.open)return;
   const pending=quote;quote=null;
   readSupport();
   show(pending?'記録が更新されました。強化内容をご確認ください。':'');
 });
 get('rodClose').onclick=close;
 dialog.oncancel=e=>{e.preventDefault();if(quote){quote=null;show();}else close();};
 dialog.onclick=e=>{
   if(e.target!==dialog)return;
   const b=dialog.getBoundingClientRect();
   if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close();
 };
 dialog.onkeydown=e=>{
   e.stopPropagation();
   if(e.altKey||e.metaKey||e.ctrlKey||e.isComposing)return;
   if(e.code==='Escape'||e.code==='KeyU'){
     e.preventDefault();if(e.repeat)return;
     if(quote&&e.code==='Escape'){quote=null;show();}else close();
   }else if(tabs.includes(e.target)&&['ArrowLeft','ArrowRight'].includes(e.code)){
     e.preventDefault();
     const i=1-tabs.indexOf(e.target);
     setTab(i);tabs[i].focus();
   }else if(supportPane.hidden&&/^Arrow/.test(e.code)){
     e.preventDefault();
     const step=['ArrowLeft','ArrowUp'].includes(e.code)?-1:1;
     select((index+step+choices.length)%choices.length);
   }else if(e.repeat&&['Enter','Space'].includes(e.code))e.preventDefault();
 };
 return {open,close,get active(){return dialog.open;},get current(){return current();}};
};
