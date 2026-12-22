'use strict';
// Every lake visit uses the same rules. Keep the physical fish, the guide,
// and the record in the creel on the same snapshot until this cast ends.
window.lakeFishery=(()=>{
 const guests=lakeSpecies.filter(f=>f?.rare);
 const native=habitat=>guests.find(f=>f.habitat===habitat);
 function forecast(habitat,cfg,canFish){
   const guest=native(habitat);
   if(!guest)return null;
   const {season,time,weather}=cfg;
   const view=lakeSky.forecast(guests.indexOf(guest),guest,cfg,canFish,lakeSpecies);
   const abundance=[1.12,1,.84,.69][season]*[1.22,1,.91,.72][time]*[1,.9,1.24,.75,1.06][weather];
   const pace=[.97,1,1.04,.76][season]*[1.06,1,.97,.84][time]*[1,.89,1.14,.82,.97][weather];
   const depth=[.01,0,.022,.035][season]+[0,.01,.002,.016][time]+[0,.008,-.011,.025,.004][weather];
   return {...view,abundance,pace,depth};
 }
 function preferred(id){
   const f=lakeSpecies[id];
   if(!f)return 0;
   return f.rare?f.bait:[1,2,1,3,4][f.body];
 }
 return {forecast,native,preferred};
})();

window.createFishingCalendar=function({state,settings,setTime,pressed,release,creel}){
 const $=id=>document.getElementById(id),cycle=lakeCycle;
 const modal=$('fishingCalendar'),readout=$('calendarReadout'),lure=$('baitReadout');
 const panes=[$('lakeOptions'),$('baitOptions')],tabs=[$('chooseSeason'),$('chooseBait')];
 const live=window.lakeClimate,cloud=window.lakeCloud;
 const specials={
   giant:{icon:3,level:1,hint:'体長をもう一度抽選し、大きい方を採用'},
   rare:{icon:1,level:2,hint:'この水域の希少魚の確率を練り餌から＋15ポイント（最大60%）'},
   gold:{icon:4,level:8,hint:'通常の抽選で、さらに10%の確率で黄金ニシキを引き寄せる'},
   dragon:{icon:2,level:50,hint:'釣り上げると、帰港後の海竜戦の発生率が3倍'},
 };
 let special=null;
 let period=live?undefined:lakeSky.current(Date.now()).run,minute;
 let season=1,weather=0,bait=0,tab=0,shoals,line,stamp='',openShop;
 const conditions=()=>({season,time:state.time,weather:settings.rain?2:weather,bait});
 const key=()=>((season*4+state.time)*5+(settings.rain?2:weather));
 const describe=()=>cycle.describe({...conditions(),bait:undefined});
 const forecast=(habitat=line.spot.habitat)=>lakeFishery.forecast(habitat,{...conditions(),run:period},creel.canFish);
 // Refresh schools on species unlocks. Keep the photo key independent and
 // preserve the chosen target when buying bait or switching rods.
 const access=()=>lakeSpecies.map((_,i)=>+creel.canFish(i)).join('');
 let available=access(),revision=0;
 const shoalKey=()=>[key(),revision,period,bait].join('/');
 function tick(){
   if(!live){
     const run=Math.floor(Date.now()/300000);
     if(run!==period){period=run;shoals?.refresh();if(modal.open)paint();}
     return;
   }
   const next=live.current();
   const now=Math.floor(lakeCloud.now/60000);
   if(now===minute&&next.run===period)return;
   minute=now;
   const changed=next.run!==period;
   period=next.run;
   if(state.time!==next.time)setTime(next.time);
   season=next.season;
   wet(next.weather);
   const time=$('time'),label=live.label()+'　'+describe();
   time.querySelector('span').textContent=live.label().slice(-5)+' '+cycle.weather[next.weather];
   time.title='日本時間　'+label;
   time.setAttribute('aria-label',time.title);
   time.querySelector('use').setAttribute('href',next.time===3?'#i-moon':'#i-sun');
   if(changed)shoals?.refresh();
   if(modal.open)paint();
 }
 const selected=()=>lakeSpecies[shoals?.lock];
 const baitHints=['どの釣り場でも使える基本の餌','フナやアユが好む花の香り','ヤマメやマスを誘う生き餌','イワナや大型魚の好物','暗い水中でも光を放つ餌'];
 const icons=['M5 6q7 5 14 0v10q-7 5-14 0Z','M12 12Q1 0 12 3Q23 0 12 12Q26 5 20 16Q15 24 12 12Q10 25 5 17Q0 7 12 12','M3 12Q8 1 17 7Q24 12 17 18L11 20L14 16Q19 12 14 10Q10 8 8 13L5 15L3 12M6 10L2 7M11 6L13 10M16 7L17 11','M2 7L8 10Q17 3 22 12Q17 21 8 14L2 17L4 12Z M16 11h1','M12 1Q12 12 22 12Q12 12 12 23Q12 12 2 12Q12 12 12 1 M4 3v4 M2 5h4 M19 17v4 M17 19h4'];
 const icon=i=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[i]+'"/></svg>';
 function wet(i){
   settings.rain=i===2;weather=i===2?0:i;
   pressed('rain',settings.rain);
 }
 function shift(s,h,w){
   if(live)return;
   applyClimate(s,h,w);
   sync();paint();
 }
 function applyClimate(s,h,w){
   season=s;wet(w===3&&s!==3?0:w);setTime(h);shoals.refresh();
 }
 function sync(){
   if(!line?.active||line.stage!=='ready'||line.legend){stamp='';return;}
   const next=shoalKey()+'-'+creel.baitCount(bait)+'-'+line.spot.habitat+'-'+shoals.lock+'-'+special;
   if(next===stamp)return;
   stamp=next;
   const f=forecast();
   readout.textContent=describe();
   $('calendarOpen').classList.toggle('inSeason',f.visiting);
   $('calendarOpen').title='湖の暦（Y）　'+f.guest.name+'　釣りLv.'+lakeProgress.fishLevels[f.guest.id]+'　'+f.guest.guide;
   lure.textContent=cycle.specialBaits[special]??cycle.baits[bait]+(bait?' ×'+creel.baitCount(bait):'');
   $('baitTool').innerHTML=icon(specials[special]?.icon??bait);
   $('baitOpen').classList.toggle('needBait',!creel.baitCount(bait));
 }
 function show(n){
   if(!line.active||line.stage!=='ready'||line.legend)return;
   release();tab=n;
   paint();
   if(!modal.open)modal.showModal();
   tabs[n].focus({preventScroll:true});
 }
 function paint(){
   const {guest,unlocked,visiting,ids,chance}=forecast(),cfg=conditions();
   const need=lakeProgress.fishLevels[guest.id],level=creel.angler.level;
   const fish=selected(),target=fish??(visiting?guest:null);
   $('calendarArea').textContent=guest.habitat+' · 釣りLv.'+level;
   $('calendarName').textContent=guest.name;
   $('guestState').textContent='Lv.'+need+(!unlocked?'で解放':visiting?' 出現中':' 希少魚');
   $('guestState').classList.toggle('available',visiting);
   $('rareConditions').textContent='好条件　'+guest.guide;
   $('seasonMatch').hidden=!!live||!unlocked||visiting;
   if(live){
     $('lakeStamp').textContent=live.label()+'　日本時間';
     $('lakeSkyNow').textContent=describe();
     $('guestOdds').hidden=!unlocked;
     const odds=special==='rare'?Math.min(60,chance+15):chance;
     $('guestOdds').textContent=unlocked?'自由投げでの遭遇率　'+odds+'%':'';
   }
   $('calendarNow').textContent=ids.map(id=>lakeSpecies[id].name).join('　·　');
   $('calendarTip').textContent=special?cycle.specialBaits[special]+'は自由投げ専用です。魚影を狙うには特殊餌を解除してください。':
     visiting?'金色の輪を選べば、今の餌でも狙えます。':
     !unlocked?'解放後は、季節を問わずこの場所で出会えます。':
     cfg.bait===guest.bait?'好物の餌で遭遇率が上がっています。自由投げで狙えます。':
     '季節を問わず、自由投げで出会えます。「'+cycle.baits[guest.bait]+'」で確率アップ。';
   $('baitTip').textContent=special?'餌を選び直すと、特殊餌の使用を取り消します。':
     target?target.name+'の好物は「'+cycle.baits[lakeFishery.preferred(target.id)]+'」':'普通の魚は好物を使うと早く寄ってきます';
   if(cloud&&tab===2)paintSpecial(fish,guest,unlocked);
   tabs.forEach((el,i)=>{el.setAttribute('aria-pressed',i===tab);panes[i].hidden=i!==tab;});
   for(const el of modal.querySelectorAll('[data-cycle]')){
     const field=el.dataset.cycle,i=+el.value;
     el.setAttribute('aria-pressed',cfg[field]===i&&!(field==='bait'&&special));
     if(field==='weather'&&i===3)el.disabled=season!==3;
     if(field==='bait'){
       const match=target&&lakeFishery.preferred(target.id)===i;
       el.querySelector('em').textContent=!creel.baitCount(i)?'購入へ':!special&&i===bait?'使用中':match?'好物':'';
       el.querySelector('b').textContent=nameOf(i);
       el.classList.toggle('soldOut',!creel.baitCount(i));
       el.classList.toggle('favored',!!match);
     }
   }
 }
 function nameOf(i){return cycle.baits[i]+(i?'　×'+creel.baitCount(i):'　∞');}
 function equip(i,key=null){
   if(!creel.baitCount(i)||!line.active||line.stage!=='ready'||line.legend)return false;
   bait=i;special=key;shoals.refresh();sync();shoals.caption();return true;
 }
 function paintSpecial(fish,guest,unlocked){
   $('specialTip').textContent=fish?'自由投げ専用です。まず魚影の指定を解除してください。':
     special?'「'+cycle.specialBaits[special]+'」を選択中。魚影や竜を狙うときは解除してください。':
     '次の自由投げで1個使い、練り餌に戻ります。';
   $('specialReset').hidden=!fish&&!special;
   $('specialReset').textContent=fish?'魚影の指定を解除':'解除して練り餌に戻す';
   for(const [key,option] of Object.entries(specials)){
     const n=cloud.specialCount(key),button=option.button;
     const reason=key==='rare'&&!unlocked?'希少魚 Lv.'+lakeProgress.fishLevels[guest.id]+'から':
       creel.angler.level<option.level?'Lv.'+option.level+'から':
       key==='dragon'&&cloud.dragonPending?'海竜戦が待機中':!n?'未所持':'';
     button.disabled=!!reason||!!fish;
     button.setAttribute('aria-pressed',key===special);
     button.querySelector('b').textContent=cycle.specialBaits[key]+'　×'+n;
     button.querySelector('em').textContent=reason||(key===special?'選択中':'');
   }
 }
 if(cloud){
   panes.push($('specialOptions'));tabs.push($('chooseSpecial'));
   $('chooseSpecial').hidden=$('specialHelp').hidden=false;
   for(const [key,option] of Object.entries(specials)){
     const button=option.button=document.createElement('button');
     button.type='button';button.dataset.special=key;
     button.innerHTML=icon(option.icon)+'<span><b></b><small>'+option.hint+'</small></span><em></em>';
     button.onclick=()=>{if(!button.disabled&&equip(0,key))modal.close();};
     $('specialRow').append(button);
   }
   $('specialReset').onclick=()=>{
     if(selected()){shoals.reset();shoals.caption();}
     else equip(0);
     paint();
   };
 }
 function shop(i){
   if(modal.open)modal.close();
   openShop(i);
 }
 $('restock').onclick=()=>shop(lakeFishery.preferred(selected()?.id??(forecast().visiting?forecast().guest.id:null))||bait||1);
 function choice(field,i){
   const cfg=conditions();
   if(field==='bait'){
     if(!creel.baitCount(i))return shop(i);
     equip(i);modal.close();
   }else{
     cfg[field]=i;shift(cfg.season,cfg.time,cfg.weather);
   }
 }
 if(live){
   $('lakeOptions').classList.add('liveSky');
   $('skyReport').hidden=false;
   $('seasonMatch').hidden=true;
   $('rain').hidden=true;
 }
 for(const [field,list] of Object.entries({season:cycle.seasons,time:cycle.times,weather:cycle.weather,bait:cycle.baits})){
   if(live&&field!=='bait')continue;
   list.forEach((name,i)=>{
     const button=document.createElement('button');
     button.type='button';button.value=i;button.dataset.cycle=field;
     if(field==='bait')button.innerHTML=icon(i)+'<span><b>'+name+'</b><small>'+baitHints[i]+'</small></span><em></em>';
     else button.textContent=name;
     button.onclick=()=>choice(field,i);
     $(field+'Row').append(button);
   });
 }
 $('calendarOpen').onclick=()=>show(0);$('baitOpen').onclick=()=>show(1);
 tabs.forEach((b,i)=>b.onclick=()=>show(i));
 $('seasonMatch').onclick=()=>{
   const g=forecast().guest;
   shift(g.season,g.time,g.weather);
   $('calendarDone').focus({preventScroll:true});
 };
 $('calendarDone').onclick=$('calendarClose').onclick=()=>modal.close();
 modal.addEventListener('click',e=>{
   const r=modal.getBoundingClientRect();
   if(e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))modal.close();
 });
 creel.changes.addEventListener('change',()=>{
   const next=access();
   if(next!==available){available=next;revision++;shoals?.refresh();}
   if(modal.open)paint();
 });
 return {tick,equip,icon,shop,attach(fn){openShop=fn;},bind(l,s){line=l;shoals=s;},conditions,key,shoalKey,show,sync,forecast,wet,
   get special(){return special;},clearSpecial(){special=null;},
   get run(){return period;},
   dawn({season,weather}){if(!live)applyClimate(season,0,weather);},
   get open(){return modal.open;},
   sample(habitat){const g=lakeFishery.native(habitat);season=g.season;setTime(g.time);wet(g.weather);},get season(){return season;},get weather(){return settings.rain?2:weather;},get bait(){return bait;}};
};
