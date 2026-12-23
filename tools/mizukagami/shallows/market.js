'use strict';
// The rod, boat and active cast stay in place while the counter or the
// sheltered fire is open. Creel owns inventory and commits each transaction.
window.createFishingMarket=function({line,creel,calendar,campPlaces,returnHome,memories,kit,makeShore,post,atlas,life,settings,release,toggle,notify}){
 const $=id=>document.getElementById(id),desk=$('stall'),view=$('campView');
 const list=$('stallStock'),main=$('stallAction'),other=$('stallSecondary');
 const tender=$('stallTender'),methods=tender.querySelectorAll('[data-tender]');
 const names=lakeCycle.baits,qty=$('stallQty'),chosen=new Set(),icons=new Map();
 const hints=['','花びらブナやアユに','マスやヤマメに','イワナや大型魚に','夜に光る餌。星灯ニシキに'];
 const fmt=n=>n.toLocaleString('ja-JP'),gold=n=>fmt(n)+' G';
 const payUnits=units=>(units/100).toFixed(2)+' Pay';
 const basic=()=>!line.legend&&line.stage==='ready';
 const fishInBag=()=>creel.records.filter(f=>!f.display&&(tab!=='sell'||!f.reserved)).reverse();
 const total=fish=>fish.reduce((cost,r)=>cost+creel.value(r),0);
 const description=f=>creel.name(f)+'　'+f.cm.toFixed(1)+' cm';
 const visible=()=>line.active&&['ready','catch','wait','miss'].includes(line.stage);
 let tab='buy',lure=1,amount=1,review=null,changing=false,scene=null,meal=null,age=0,beat=-1;
 let lounging=false,greeting=false,fromPier=false,currency='gold';
 $('stallPayHelp').hidden=!creel.buyback;
 const usable=()=>Math.max(0,Math.min(creel.maxBait-creel.baitCount(lure),Math.floor(creel.coins/creel.prices[lure])));
 const pictures=new IntersectionObserver(entries=>{
   for(const {isIntersecting,target} of entries){
     if(!isIntersecting||!desk.open||!list.contains(target))continue;
     pictures.unobserve(target);
     const r=target.specimen;
     if(!r)continue;
     let image=icons.get(r.id);
     if(!image){
       image=document.createElement('canvas');
       atlas.illustrateCatch(image,r);
       if(icons.size>=40)icons.delete(icons.keys().next().value);
       icons.set(r.id,image);
     }
     target.querySelector('.stallArt').replaceChildren(image);
   }
 },{root:list,rootMargin:'45px'});
 function message(text=''){$('stallMessage').textContent=text;}
 const general=f=>!lakeSpecies[f.species].rare&&!lakeLink.tier(f);
 function showTender(){
   const info=review?.pay||creel.buyback;
   tender.hidden=tab!=='sell'||!info;
   if(tender.hidden)return;
   for(const b of methods){
     b.setAttribute('aria-pressed',b.dataset.tender===currency);
     b.disabled=!!review;
   }
   $('stallPayInfo').hidden=currency!=='pay';
   if(currency!=='pay')return;
   const {tier,rate,remainder,level,catches,species,next,day,sold}=info;
   $('stallTier').textContent=tier+'　次の1匹 '+payUnits(lakeBuybackQuote(info,1).units);
   $('stallBands').hidden=!day;
   if(day){
     $('stallToday').textContent='本日 '+fmt(sold)+'匹　単価表・日本時間0時更新';
     $('stallRates').replaceChildren(...lakePayBands(rate).map(({end,rate},i,bands)=>{
       const start=i?bands[i-1].end+1:1;
       const row=document.createElement('span');
       row.textContent=start+(Number.isFinite(end)?'〜'+end+'匹目':'匹目以降')+'　'+payUnits(rate);
       return row;
     }));
   }
   $('stallBalance').textContent='前回確認した残高 '+fmt(creel.quest.balance)+' Pay';
   $('stallHeading').textContent='繰越 '+payUnits(remainder)+'　1 Payで入金';
   const goal=(label,n,key,unit='')=>{
     const span=document.createElement('span');
     span.textContent=label+fmt(n)+(next?' / '+fmt(next[key]):'')+unit;
     if(next&&n>=next[key]){
       span.className='reached';span.textContent+=' ✓';
     }
     return span;
   };
   const title=document.createElement('span');
   title.textContent=next?'次の'+next.tier+'　基本 '+payUnits(next.rate):'最高段階';
   $('stallTargets').replaceChildren(title,goal('釣りLv.',level,'level'),
     goal('湖の釣果 ',catches,'catches','匹'),goal('図鑑 ',species,'species','種'));
 }
 function update(){
   const buy=tab==='buy',sale=tab==='sell';
   const bag=fishInBag(),fish=bag.filter(r=>chosen.has(r.id));
   const all=bag.filter(general);
   const checking=!!review;
   desk.toggleAttribute('data-review',checking);
   $('stallCoins').textContent=fmt(creel.coins);
   $('stallHeading').textContent=buy?'練り餌はいつでも無料':sale?'魚籠　'+bag.length+' 匹':'一緒に食べる魚を1匹選ぶ';
   showTender();
   $('freeBait').hidden=!buy||!basic()||!calendar.bait;
   $('stallCommon').hidden=!sale||!all.length||checking;
   $('stallCommon').textContent=chosen.size?'選択を解除':'通常魚を選択';
   $('stallLocation').textContent='水鏡の大水域　／　'+(view.open?environment.habitat:line.spot.habitat);
   $('stallTabs').hidden=view.open;
   $('stallLounge').hidden=view.open||checking||tab!=='roast';
   $('stallBack').textContent=view.open?'焚き火に戻る':'釣りに戻る';
   $('stallClose').setAttribute('aria-label',$('stallBack').textContent);
   $('stallTitle').textContent=tab==='roast'?'ふたりの焚き火':'湖畔の売店';
   $('stallStatus').textContent=line.stage==='wait'?'アタリ待ちを一時停止中':creel.demo||creel.temp?'今回だけの記録':'所持金と餌は自動保存';
   for(const b of desk.querySelectorAll('[data-desk]'))b.setAttribute('aria-pressed',b.dataset.desk===tab);
   const offer=sale&&currency==='pay'&&(review?.pay||creel.buyback);
   let position=0;
   for(const b of list.querySelectorAll('button')){
     const selected=buy?+b.value===lure:chosen.has(b.value);
     b.setAttribute('aria-pressed',selected);
     b.disabled=checking;b.hidden=checking&&!selected;
     if(offer){
       // Allocate the marginal prices in displayed order only to checked fish.
       // A single total at the bottom is authoritative for the whole sale.
       const item=offer.day&&selected?{...offer,sold:offer.sold+position++}:offer;
       b.querySelector('em').textContent=selected||!fish.length?payUnits(lakeBuybackQuote(item,1).units):'';
     }
   }
   qty.hidden=!buy;
   main.hidden=other.hidden=$('stallNote').hidden=!buy&&!bag.length;
   main.disabled=buy?amount>usable():!fish.length;
   const note=$('stallNote'),summary=$('stallTotal');
   if(buy){
     const cost=creel.prices[lure]*amount;
     $('portions').textContent=amount;
     $('lessBait').disabled=amount<=1;$('moreBait').disabled=amount>=Math.max(1,usable());
     for(const b of qty.querySelectorAll('[data-amount]'))b.disabled=+b.dataset.amount>usable();
     summary.textContent=names[lure]+'　× '+amount+'　　'+gold(cost);
     note.textContent=cost>creel.coins?'所持金が足りません。魚を売るか、無料の練り餌を使えます。':
       amount>usable()?'所持上限は各'+creel.maxBait+'個です。':'購入後　'+(creel.baitCount(lure)+amount)+'個　／　残金 '+gold(creel.coins-cost);
     other.hidden=!basic();other.textContent='購入のみ';other.disabled=main.disabled;
     main.textContent=basic()?'購入して装着':'購入する';
   }else{
     summary.textContent='';other.hidden=!checking;other.disabled=false;other.textContent='選び直す';
     if(!bag.length)return;
     if(sale&&currency==='pay'){
       const info=review?.pay||creel.buyback;
       if(fish.length){
         const {units,price,remainder}=lakeBuybackQuote(info,fish.length);
         summary.textContent=fish.length+'匹　査定 '+payUnits(units);
         note.textContent='入金 '+(price?'＋':'')+fmt(price)+' Pay　繰越 '+(info.remainder/100).toFixed(2)+' → '+payUnits(remainder);
       }else{
         summary.textContent='売る魚を選んでください';
         note.textContent='魚種を問わず、売却順に査定します。展示中の魚は対象外です。';
       }
       main.textContent=checking?(review.price?'AnjuPayで確定':'繰越のみで確定'):'売却内容を確認';
     }else if(sale){
       summary.textContent=fish.length?fish.length+'匹　　買取額 '+gold(total(fish)):'売る魚を選んでください';
       note.textContent=checking?'魚籠から取り出します。魚類図鑑の記録は残ります。':'希少魚と回復魚は個別に選べます。展示中の魚は対象外です。';
       main.textContent=checking?(creel.buyback?'Gで確定':'売却を確定'):'売却内容を確認';
     }else{
       const r=fish[0],gain=r?kittenGrowth.preview(creel.exp,r).gain:0;
       summary.textContent=r?creel.name(r)+'　　'+(gain?'猫 ＋'+gain+' EXP':'猫と分け合う'):'魚籠から1匹選びましょう';
       note.textContent=checking?'この1匹を焼いて分け合います。図鑑の記録は残ります。':'猫には骨を取り、ほぐした身を。釣り場にはそのまま戻れます。';
       main.textContent=checking?'焼いて一緒に食べる':'この魚にする';
     }
   }
 }
 function drawList(){
   if(!creel.buyback)currency='gold';
   const prev=list.scrollTop;
   pictures.disconnect();list.replaceChildren();
   const bag=fishInBag(),active=tab==='buy';
   for(const id of chosen)if(!bag.some(r=>r.id===id))chosen.delete(id);
   for(const item of active?[1,2,3,4]:bag){
     const b=document.createElement('button');
     b.className='stallRow';b.type='button';
     const art=document.createElement('span');art.className='stallArt';
     const details=document.createElement('span'),label=document.createElement('b'),small=document.createElement('small');
     const price=document.createElement('em'),tick=document.createElement('i');
     details.append(label,small);tick.textContent='✓';b.append(art,details,price,tick);
     if(active){
       b.value=item;art.innerHTML=calendar.icon(item);
       label.textContent=names[item];price.textContent=gold(creel.prices[item]);
       small.textContent='所持 '+creel.baitCount(item)+'個　·　'+hints[item];
     }else{
       const r=item,f=lakeSpecies[r.species];
       b.specimen=r;b.value=r.id;
       art.innerHTML=creel.icon(r);
       label.textContent=(f.rare?'✦ ':'')+creel.name(r);b.classList.toggle('uncommon',!!f.rare);
       const t=lakeLink.tier(r);
       small.textContent=r.cm.toFixed(1)+' cm　·　'+(t?t.rank+' 回復魚　HP＋'+t.hp:r.spot);
       if(line.catchId()===r.id){
         const fresh=document.createElement('small');fresh.textContent='今の釣果';label.append(fresh);
       }
       price.textContent=tab==='sell'?(currency==='pay'?'':gold(creel.value(r))):
         '＋'+kittenGrowth.preview(creel.exp,r).gain+' EXP';
       pictures.observe(b);
     }
     b.onclick=()=>{
       if(review)return;
       message();
       if(active){lure=item;amount=1;}
       else if(tab==='roast'){chosen.clear();chosen.add(item.id);}
       else if(chosen.has(item.id))chosen.delete(item.id);
       else chosen.add(item.id);
       update();
     };
     list.append(b);
   }
   if(!active&&!bag.length){
     const empty=document.createElement('p');empty.className='emptyStall';
     empty.textContent='魚籠は空です。次の一投で、魚を釣ってみましょう。';
     list.append(empty);
   }
   update();list.scrollTop=prev;
 }
 function deskPage(name,bait){
   tab=name;desk.dataset.desk=tab;
   chosen.clear();review=null;amount=1;currency='gold';message();
   if(tab==='buy'){
     const forecast=basic()?calendar.forecast():null;
     lure=bait||(forecast?.visiting?forecast.guest.bait:calendar.bait)||1;
   }else{
     const id=line.catchId();
     if(id&&fishInBag().some(r=>r.id===id))chosen.add(id);
   }
   drawList();list.scrollTop=0;
 }
 function open(name,bait){
   if(!visible()||view.open||desk.open||document.querySelector('dialog[open]'))return;
   release();document.body.classList.remove('clean');deskPage(name,bait);
   desk.showModal();$('stallClose').focus({preventScroll:true});
 }
 async function transact(fn){
   if(changing)return;
   changing=true;
   try{return await fn();}finally{changing=false;}
 }
 async function submit(e){
   if(!desk.open||changing||e.detail>1)return;
   if(tab==='buy'){
     const wear=e.currentTarget===main&&basic();
     if(!await transact(()=>creel.buy(lure,amount))){drawList();message('残金と所持数を確認してください');return;}
     const report=names[lure]+' ×'+amount+' を購入しました';
     life.cue('buy');amount=1;
     if(wear&&calendar.equip(lure)){
       desk.close();notify(report+'　·　装着中');
     }else{drawList();message(report);}
     return;
   }
   if(!review){
     const fish=fishInBag().filter(r=>chosen.has(r.id));
     if(!fish.length||tab==='roast'&&fish.length!==1)return;
     const pay=currency==='pay'?{...creel.buyback}:null;
     review={fish,exp:creel.exp,pay,price:pay?lakeBuybackQuote(pay,fish.length).price:total(fish)};
     update();list.scrollTop=0;
     message(fish.some(lakeLink.tier)?'回復魚を使うと街の道具袋からも消えます':fish.some(r=>lakeSpecies[r.species].rare)?'希少魚が含まれています':'');
     other.focus({preventScroll:true});return;
   }
   if(e.currentTarget===other){review=null;message();update();return;}
   const {fish,price,exp,pay}=review;
   if(tab==='sell'){
     const ok=await transact(()=>creel.sell(fish.map(r=>r.id),price,pay));
     if(ok){
       life.cue('sell');review=null;chosen.clear();drawList();
       const paid=pay?(ok.event.price?'入金 ＋'+fmt(ok.event.price)+' Pay':'入金なし')+'　繰越 '+payUnits(ok.event.remainder):'＋'+gold(price);
       message(fish.length+'匹を売却しました　'+paid);return;
     }
   }else{
     const before=creel.form;
     // Build the scene before committing the meal. Cancelling the review
     // or a failure to prepare the 3D props leaves the fish in inventory.
     scene??=createCampScene(kit,post,makeShore());
     const held=view.open&&scene.snapshot(),oldForm=diningForm;
     prepare(fish[0],before);
     const served=await transact(()=>creel.feed(fish[0].id,exp,true));
     if(served){startMeal(served);return;}
     if(held){
       diningForm=oldForm;
       scene.start(meal?.fish??null,oldForm,environment,held);
     }else scene.end();
   }
   review=null;chosen.clear();drawList();message(pay?'魚籠と査定額を確認し、もう一度選んでください。':'魚籠が変わりました。もう一度選んでください。');
 }
 let environment,clock=0,diningForm=0;
 const skies=createCampCalendar(creel.campDemo,next=>{
   environment=next;scene.weather(next);syncPlace();
 },()=>{
   // Replay is only available in the demonstration. No second meal is booked.
   if(!meal||!creel.campDemo)return;
   age=0;beat=-1;lounging=false;$('campLounge').hidden=$('campHome').hidden=true;
   showCat(meal.beforeForm,meal.before.level);
   scene.callCat(null);
   view.classList.remove('clearCamp');
   $('campSkip').hidden=false;$('campResult').hidden=true;$('campSubtitle').hidden=false;
   $('campHeading').textContent='ふたりの焚き火';$('campSkip').focus({preventScroll:true});
 });
 const photos=createCampPhotos(memories,skies);
 // Keep the pre-meal appearance until the reward is revealed. Changing
 // the sitter must not reset the camera or the list of automatic shots.
 function showCat(form,level){
   diningForm=form;scene.setForm(form);photos.setCat(form,level);
 }
 const arrange=createCampArrange(campPlaces,layout=>scene.decorate(layout),syncPlace);
 function syncPlace(){
   const site=arrange.sync(environment);
   if(lounging)$('campHeading').textContent=site?.name||'火のそばで、ひと休み。';
 }
 campPlaces.changes.addEventListener('change',()=>{
   if(view.open&&!arrange.active&&!memories.open&&!photos.frame)syncPlace();
 });
 function edit(){
   if(!arrange.active&&!skies.open&&!photos.frame&&!desk.open&&!memories.open)arrange.open(environment);
 }
 function showView(){
   release();soundUI();$('hud').hidden=true;
   $('campBack').textContent=$('campLeave').textContent=line.active?'釣りに戻る':fromPier?'桟橋へ戻る':'元の場所へ';
   if(!view.open)view.showModal();
 }
 function lounge(){
   lounging=true;beat=4;age=Math.max(age,18);
   $('campResult').hidden=$('campSubtitle').hidden=$('campSkip').hidden=true;
   $('campLounge').hidden=$('campHome').hidden=false;
   syncPlace();$('campCall').focus({preventScroll:true});
 }
 // A visit has a real scene and clock, but no catch or experience award.
 function visitCamp(site,editing=false,welcome=false){
   if(view.open||memories.open)return;
   greeting=fromPier=welcome;
   if(desk.open)desk.close();
   scene??=createCampScene(kit,post,makeShore());
   const {habitat}=site,{season,time,weather}=window.lakeClimate?.current()??site;
   environment={habitat,season,time,weather};
   meal=null;diningForm=creel.form;age=18;clock=0;
   scene.start(null,diningForm,environment);
   skies.start(environment);
   photos.start({restOnly:true,fishName:'焚き火でひと休み',cm:null,form:diningForm,level:creel.level});
   showView();lounge();
   if(welcome){
     view.classList.add('greeting');
     $('campWelcome').hidden=false;
     $('campJoin').focus({preventScroll:true});
     scene.welcome();
   }else if(editing)edit();
 }
 function join(){
   greeting=false;view.classList.remove('greeting');$('campWelcome').hidden=true;
   scene.callCat(clock);life.cue('content');$('campCall').focus({preventScroll:true});
 }
 $('campJoin').onclick=join;$('campPierBack').onclick=back;
 function fromRod(editing=false){
   visitCamp({...calendar.conditions(),habitat:line.spot.habitat},editing);
 }
 $('stallLounge').onclick=()=>fromRod();
 $('campRest').onclick=lounge;
 function homeFromCamp(){
   if(beat!==4||greeting||arrange.active||skies.open||photos.frame||memories.open||desk.open)return;
   // Resolve the berth from the fire, including an unregistered visit or
   // a climate changed since saving. Do not end the cast on a mere preview.
   view.classList.remove('clearCamp');
   returnHome(back,{...environment});
 }
 $('campHome').onclick=homeFromCamp;
 $('homeChoice').addEventListener('close',()=>{if(view.open)soundUI();});
 $('campPlace').onclick=edit;
 $('campLeave').onclick=back;
 $('campCall').onclick=()=>scene.callCat(clock);
 $('campCook').onclick=()=>{
   if(!lounging||desk.open)return;
   deskPage('roast');desk.showModal();$('stallClose').focus({preventScroll:true});
 };
 function prepare(record,form){
   diningForm=form;
   if(!view.open){
     const {season,time,weather}=calendar.conditions();
     environment={season,time,weather,habitat:line.spot.habitat};
     // @preview-only
     if(creel.campDemo&&new URLSearchParams(location.search).has('embers')){
       Object.assign(environment,{season:2,time:3,weather:0});
     }
     // @end-preview
   }
   scene.start(record,form,environment);
 }
 function sample(){
   if(!creel.campDemo||meal)return;
   if(new URLSearchParams(location.search).has('places')){fromRod(true);return;}
   const fish=creel.records.find(r=>r.id==='picnic-1');
   if(!fish)return;
   scene??=createCampScene(kit,post,makeShore());
   prepare(fish,creel.form);
   const served=creel.feed(fish.id,creel.exp,true);
   if(served)startMeal(served);
 }
 function startMeal(served){
   const {after,before,learned,unlock,gain,fish}=served;
   served.beforeForm=diningForm;
   meal=served;age=0;beat=-1;lounging=false;$('campLounge').hidden=$('campHome').hidden=true;
   desk.close();syncPlace();
   skies.start(environment);clock=0;
   photos.start({fishName:creel.name(fish),cm:fish.cm,form:diningForm,level:before.level});
   $('campHeading').textContent='ふたりの焚き火';
   $('campDish').textContent=description(fish)+'　·　図鑑に記録済み';
   $('campXP').textContent=lakeLink.coatName()+'　Lv.'+before.level+(after.level!==before.level?' → '+after.level:'')+(gain?'　＋'+gain+' EXP':'　最高レベル');
   $('campLearned').textContent=[...learned.map(s=>'「'+s.name+'」を覚えました'),unlock?.name&&unlock.name+'の姿を解放'].filter(Boolean).join('　')||'ふたりで、ごちそうさま。';
   $('campSkip').hidden=false;$('campResult').hidden=true;$('campSubtitle').hidden=false;
   showView();$('campSkip').focus();
 }
 function soundUI(){
   $('campAudio').setAttribute('aria-pressed',settings.audio);
   $('campAudio').querySelector('use').setAttribute('href',settings.audio?'#i-onseason':'#i-offseason');
 }
 function sound(){toggle('audio');soundUI();}
 function finish(){
   if(!meal||beat===4)return;
   beat=4;age=Math.max(age,14.5);
   showCat(creel.form,creel.level);
   $('campSubtitle').hidden=$('campSkip').hidden=true;$('campResult').hidden=$('campHome').hidden=false;
   $('campHeading').textContent='ごちそうさま。';
   if(!photos.frame)$('campBack').focus({preventScroll:true});
   life.cue(meal.before.level===meal.after.level?'content':'level');
 }
 function back(){
   if(!view.open)return;
   fromPier=greeting=false;view.classList.remove('greeting');$('campWelcome').hidden=true;
   photos.end();life.camp(-1);scene.end();meal=null;lounging=false;view.close();$('hud').hidden=false;release();
   $('lake').focus({preventScroll:true});
 }
 function draw(dt,aspect){
   if(memories.open||document.hidden)return;
   skies.tick();
   if(photos.frozen)dt=0;
   clock+=dt;
   if(!arrange.active&&!desk.open&&(!skies.open||beat===4))age+=dt;
   if(age>=14.5)finish();
   else{
     const n=age<3?0:age<6.15?1:age<8.15?2:3;
     if(beat!==n){
       beat=n;
       $('campSubtitle').textContent=[creel.name(meal.fish)+'を焚き火で炙る','じっくり、両面に焼き色を','骨を取って、猫の分も','ふたりで、いただきます。'][n];
     }
   }
   scene.draw(clock,dt,aspect,settings.quality,age,skies.scenic,arrange.active?arrange.frame:photos.frame,meal,settings.calm);
   if(!greeting&&!arrange.active&&!desk.open&&!$('homeChoice').open)photos.expose(dt,clock,age,environment);
   life.camp(age,environment);
 }
 function keys(e){
   if(desk.open){
     if(e.code==='KeyV'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
       e.preventDefault();desk.close();
     }
     return true;
   }
   if(view.open){
     if(greeting){
       const key=e.code;
       if(['KeyM','Escape','Space'].includes(key)){
         e.preventDefault();
         if(!e.repeat){if(key==='KeyM')sound();else if(key==='Escape')back();else join();}
       }
       return true;
     }
     if(arrange.active){arrange.keys(e);return true;}
     if(e.code==='KeyR'&&beat===4&&!photos.frame&&!skies.open&&(!creel.campDemo||lounging)&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
       e.preventDefault();if(!e.repeat)homeFromCamp();return true;
     }
     if(photos.keys(e)||skies.keys(e))return true;
     if(e.code==='KeyJ'&&!e.ctrlKey&&!e.altKey&&!e.metaKey){
       e.preventDefault();if(!e.repeat)edit();return true;
     }
     if(e.code==='Space'&&e.target.closest?.('#campLounge button,#campPlace,#campRest,#campHome'))return true;
     if(e.code==='Escape'||e.code==='Space'||e.code==='KeyM'){
       e.preventDefault();if(!e.repeat){if(e.code==='KeyM')sound();else if(beat===4)back();else finish();}
     }
     return true;
   }
   return false;
 }
 for(const b of desk.querySelectorAll('[data-desk]'))b.onclick=()=>deskPage(b.dataset.desk);
 for(const b of methods)b.onclick=()=>{
   if(changing||review||tab!=='sell'||!creel.buyback||currency===b.dataset.tender)return;
   currency=b.dataset.tender;message();drawList();
 };
 for(const b of qty.querySelectorAll('[data-amount]'))b.onclick=()=>{amount=+b.dataset.amount;message();update();};
 $('lessBait').onclick=()=>{amount=Math.max(1,amount-1);message();update();};
 $('moreBait').onclick=()=>{amount=Math.min(usable(),amount+1);message();update();};
 $('stallCommon').onclick=()=>{
   if(chosen.size)chosen.clear();
   else for(const f of fishInBag())if(general(f))chosen.add(f.id);
   message();update();
 };
 $('freeBait').onclick=()=>{if(calendar.equip(0)){desk.close();notify('練り餌に替えました');}};
 $('stallBuy').onclick=()=>open('buy');$('stallSell').onclick=()=>open('sell');$('stallRoast').onclick=()=>open('roast');
 calendar.attach(i=>open('buy',i));
 main.onclick=other.onclick=submit;
 $('stallBack').onclick=$('stallClose').onclick=()=>desk.close();
 desk.addEventListener('click',e=>{
   if(e.target!==desk)return;
   const r=desk.getBoundingClientRect();
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)desk.close();
 });
 desk.addEventListener('cancel',e=>{if(review){e.preventDefault();review=null;message();update();}});
 desk.addEventListener('close',()=>{if(!desk.open){pictures.disconnect();review=null;chosen.clear();list.replaceChildren();}});
 view.addEventListener('cancel',e=>e.preventDefault());
 $('campAudio').onclick=sound;$('campBack').onclick=back;$('campSkip').onclick=finish;
 creel.changes.addEventListener('change',()=>{
   if(view.open&&!changing&&beat===4)showCat(creel.form,creel.level);
   if(!desk.open||changing)return;
   review=null;chosen.clear();drawList();message('魚籠と所持金を更新しました');
 });
 return {open,draw,keys,sample,visitCamp,get opened(){return desk.open;},get camping(){return view.open;},get frozen(){return photos.frozen;},get elapsed(){return age;}};
};
