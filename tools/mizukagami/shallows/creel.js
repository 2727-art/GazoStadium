'use strict';
(()=>{
 // The optional demo never reads, writes or listens to the player's save.
 let sample=false;
 // @preview-only
 sample=typeof location!=='undefined'&&new URLSearchParams(location.search).get('demo');
 // @end-preview
 const trialSkill=sample==='growth'&&new URLSearchParams(location.search).get('skill');
 const milestone=trialSkill&&kittenGrowth.skills.find(s=>s.icon===trialSkill);
 const tackleDemo=sample==='craft'||sample==='angler';
 const sceneryDemo=sample==='water'||sample==='land'||sample==='light'||sample==='fish'||tackleDemo;
 const strollDemo=sample==='stroll';
 const rodDemo=sample==='rods',progressDemo=sample==='progress';
 const campDemo=sample==='camp',marketDemo=campDemo||sample==='market',rareDemo=rodDemo||marketDemo||sample==='rare',shoalDemo=progressDemo||rareDemo||sample==='shoal',chartDemo=sample==='chart',eddyDemo=sample==='eddy',blueDemo=sample==='blue',straitDemo=sample==='strait',coveDemo=sample==='cove',beachDemo=sample==='beach',hollowDemo=sample==='hollow';
 const corridorDemo=sample==='corridor',galleryDemo=corridorDemo||sample==='gallery',printDemo=sample==='prints',atlasDemo=sample==='atlas'||printDemo,leviathanDemo=sample==='leviathan',dragonDemo=leviathanDemo||sample==='dragon';
 const fallsDemo=sample==='falls',visitorDemo=sample==='visitors',morningDemo=visitorDemo||sample==='morning',nightDemo=sample==='night',homeDemo=sample==='home',journeyDemo=sample==='journey',placeDemo=sample==='place'||journeyDemo||homeDemo||nightDemo||morningDemo,petDemo=sample==='pet',albumDemo=sample==='album',quietDemo=sample==='quiet'||albumDemo,demo=sceneryDemo||strollDemo||shoalDemo||chartDemo||eddyDemo||blueDemo||straitDemo||hollowDemo||beachDemo||coveDemo||galleryDemo||atlasDemo||dragonDemo||fallsDemo||placeDemo||sample==='growth'||sample==='looks'||petDemo||quietDemo;
window.createCreel=function(visit,notify,travel,offer){
 const $=id=>document.getElementById(id);
 const {key,trial:linkDemo}=lakeLink,limit=6;
 const cloud=window.lakeCloud;
 let quest=lakeLink.start();
 const species=lakeSpecies.map(f=>f?[f.name,f.lo,f.hi,f.color,f.accent]:null);
 const speciesNames=Object.freeze(species.map(s=>s?.[0]??'リヴァイアサン'));
 const galleryLimits=Object.freeze([12,6,6]);
 const galleryNames=Object.freeze(['水鏡の大水槽','木漏れ日の浅瀬','星明かりの洞窟']);
 const legendCount=()=>cloud?.count(5)||legends.length;
 const isGallery=i=>Number.isInteger(i)&&i>=0&&i<galleryLimits.length;
 let records=[],legends=[],archivedFish=[],catalog=[],temporary=false,bin='bag',applied=null;
 let justLanded=false;
 let exp=0,meals=0,choice=null;
 // Fishing-only currency and paid portions. Basic paste and dragon bait
 // are renewable, so spending the last coin never blocks a fishing trip.
 const prices=Object.freeze([0,6,10,14,18]),maxBait=999;
 function wallet(data){
   const coins=Number.isSafeInteger(data?.coins)&&data.coins>=0?data.coins:120;
   const bait=prices.map((_,i)=>{
     const n=data?.bait?.[i];
     return !i?0:Number.isSafeInteger(n)&&n>=0&&n<=maxBait?n:2;
   });
   return {coins,bait};
 }
 const forgeBase=[100,300,700,1800,4000];
 const validRod=i=>Number.isInteger(i)&&i>=0&&i<forgeBase.length;
 function loadRods(data){
   return {equipped:validRod(data?.equipped)?data.equipped:0,
     levels:forgeBase.map((_,i)=>{
       const n=data?.levels?.[i];
       return Number.isInteger(n)&&n>=0&&n<=3?n:0;
     })};
 }
 let purse=wallet(),rods=loadRods();
 const rules=lakeProgress;
 let angler=rules.progress(0),support=rules.gearSet(),kept=[],seenBefore=new Set();
 const canRod=i=>validRod(i)&&(angler.level>=rules.rodLevels[i]||kept.includes(i));
 const canFish=i=>Number.isInteger(i)&&(angler.level>=rules.fishLevels[i]||seenBefore.has(i));
 function setSupport(pair){
   if(!demo)return false;
   support=rules.gearSet(pair);save();return true;
 }
 function wear(pair){
   if(demo)return false;
   if(cloud)return wearOnline({...pair});
   read();
   if(temporary||!lakeLink.equip(quest,pair))return false;
   support=lakeLink.loadout(quest);save();return !temporary;
 }
 async function wearOnline(pair){
   for(const slot of ['weapon','shield']){
     const itemId=pair[slot];
     if(quest.equipped[slot]===itemId)continue;
     if(!await (itemId?cloud.send('equipGear',{itemId}):cloud.send('unequipShield',{itemId:quest.equipped.shield})))return false;
   }
   return true;
 }
 function goTown(page){
   if(demo)return false;
   const ui=$('angling');
   if(!ui.hidden&&!['ready','catch','miss'].includes(ui.dataset.stage)){
     $('basketHint').textContent='今の一投を終えてから街へ戻れます。';return false;
   }
   if(cloud)return cloud.send('returnTown');
   // @preview-only
   if(location.protocol==='file:'){
     const hint='街との連携には同梱の「start.cmd」から起動してください。';
     $('basketHint').textContent=hint;notify(hint);return false;
   }
   read();if(!temporary)save();
   if(temporary){$('basketHint').textContent='保存先を確認できないため街に移動できません。';return false;}
   lakeLink.dock();
   const target=page==='forge'?'&forge':page==='bag'?'&bag':'';
   location.replace('./quest/?pier'+target+(linkDemo?'&'+lakeLink.demoQuery:''));
   return true;
   // @end-preview
 }
 function credit(fish,before=angler){
   if(!cloud)angler=rules.progress(before.xp+rules.reward(fish));
   const gain=angler.xp-before.xp;
   const names=[];
   for(let lv=before.level+1;lv<=angler.level;lv++)names.push(...rules.list(lv,seenBefore,kept));
   const prize=$('anglerPrize');
   const text=before.level===angler.level?'釣り Lv.'+angler.level:'釣り Lv.'+before.level+' → '+angler.level;
   prize.textContent=text+(gain?'　＋'+gain+' EXP':'　MAX');
   if(names.length){
     const unlock=document.createElement('em');
     unlock.textContent=names.join('・')+' 解放';
     prize.append('　',unlock);
   }
   prize.classList.toggle('levelUp',before.level!==angler.level);
   prize.hidden=false;
 }
 function rodCost(i,level){
   return validRod(i)&&Number.isInteger(level)&&level>=0&&level<3?forgeBase[i]*(level+1):0;
 }
 function equipRod(i){
   read();if(!canRod(i))return false;
   if(cloud)return cloud.send('equipRod',{rod:cloud.rodKeys[i]});
   rods.equipped=i;save();return true;
 }
 function upgradeRod(i,level,cost){
   // Recheck the quoted level and price after a shop or another tab used the wallet.
   read();
   if(!canRod(i)||rods.levels[i]!==level||!cost||cost!==rodCost(i,level)||purse.coins<cost){
     sync();return false;
   }
   if(cloud)return cloud.send('upgradeRod',{rod:cloud.rodKeys[i],level,expectedCost:cost});
   purse.coins-=cost;rods.levels[i]++;save();return true;
 }
 const validForm=index=>Number.isInteger(index)&&index>=0&&index<=kittenGrowth.unlocked(exp);
 // @preview-only
 if(atlasDemo||galleryDemo){
   // Illustrative catches belong only to this session. The first fish of
   // each species has already been shared with the cat, two are on display.
   exp=kittenGrowth.forms[2].exp;choice=0;
   const caught=(days,hour,minute)=>{
     const d=new Date();d.setDate(d.getDate()-days);return d.setHours(hour,minute,0,0);
   };
   const trips=[
     [0,15.2,20,6,17,'小屋の桟橋'],[2,18.6,20,6,53,'店の桟橋'],
     [1,24.4,18,17,7,'西の小島'],[3,30.9,16,15,14,'ボート'],[4,39.1,14,8,12,'一本松の島'],
     [0,23.7,13,16,16,'湖岸'],[2,25.1,12,7,36,'白砂の小島'],[1,37.8,11,9,27,'滝下の瀬・船上'],
     [4,59.6,10,18,46,'竜の淵・船上'],[3,45.2,8,22,18,'滝下の瀬・船上'],
     [2,27.4,7,6,44,'北東の島'],[0,20.4,6,14,25,'小屋の桟橋'],[1,32.3,5,9,50,'北西の島'],
     [3,41.8,3,19,22,'竜の淵・船上'],[4,54.8,2,17,5,'滝下の瀬・船上']
   ];
   trips.forEach(([species,cm,days,hour,minute,spot],i)=>{
     const r={id:'sample-'+i,species,cm,seed:13691+779*i,spot,at:caught(days,hour,minute)};
     if(i<5)archivedFish.push(r);
     else records.push({...r,display:i===6||i===8});
   });
   meals=archivedFish.length;
   legends.push({id:'sample-dragon',at:caught(1,18,38),spot:'竜の淵・船上',cm:2200,seconds:21.2});
   if(galleryDemo){
     const exhibits=[
       [[4,58.7],[1,36.8],[0,22.3],[3,44.9],[2,26.2],[4,46.9],[1,31.8],[3,36.3]],
       [[0,23.1],[2,27.3],[4,52.6]],[[3,45.7],[1,38.2],[3,33.1]]
     ];
     exhibits.forEach((fish,gallery)=>fish.forEach(([species,cm],i)=>{
       const n=gallery*10+i;
       records.push({id:'gallery-'+n,species,cm,seed:94132+3923*n,at:caught(27-n,7+i,13+2*i),
         spot:['滝下の瀬・船上','小屋の桟橋','竜の淵・船上'][gallery],display:true,gallery});
     }));
   }
 }else if(marketDemo){
   // Unlocked examples at the floating stall are private to this demo.
   choice=0;purse.bait[4]=0;
   records=[[8,14.5,'小屋の桟橋'],[1,32.8,'滝下の瀬・船上'],[9,38.4,'灯りの浅瀬・船上']].map(([species,cm,spot],i)=>({
     id:'picnic-'+i,species,cm,spot,seed:27965+847*i,display:false,at:Date.now()-(3-i)*3600000
   }));
 }else if(sceneryDemo||coveDemo||beachDemo||hollowDemo||straitDemo||blueDemo||eddyDemo||chartDemo||shoalDemo){
   choice=0;
   if(tackleDemo)rods=loadRods({equipped:4,levels:[0,1,2,2,3]});
   if(rodDemo||progressDemo||tackleDemo){purse.coins=forgeBase.reduce((sum,cost)=>sum+cost*6,0);purse.bait.fill(25,1);}
 }else if(sample==='looks'){
   exp=kittenGrowth.forms[2].exp;
 }else if(petDemo||quietDemo||strollDemo){
   exp=kittenGrowth.forms[2].exp;choice=0;
   if(strollDemo)records=[16,29,31,33,45].map((cm,species)=>({
     id:'stroll-'+species,species,cm,seed:2000+species*2471,display:true,spot:'灯りの浅瀬',at:Date.now()
   }));
 }else if(demo&&!dragonDemo&&!fallsDemo&&!placeDemo){
   const sampleFish={id:'growth-sample',species:1,seed:1607,cm:30.4,spot:'ボート',at:Date.now(),display:false,rewardVersion:2};
   const goal=milestone?kittenGrowth.threshold(milestone.at):kittenGrowth.forms[2].exp;
   const first=kittenGrowth.threshold(2);
   exp=goal===first?0:goal-kittenGrowth.preview(first,sampleFish).gain;
   records=[sampleFish];
 }
 if(demo){
   for(const fish of [...records,...archivedFish])fish.rewardVersion=2;
   angler=rules.progress(rules.cap);
 }
 if(progressDemo){
   // Start one small catch short of a landmark without touching the regular save.
   const params=new URLSearchParams(location.search);
   function trial(key,fallback){
     const n=Number(params.get(key));
     return Number.isInteger(n)&&n>0&&n<=99?n:fallback;
   }
   const level=trial('level',9),cat=trial('cat',12);
   angler=rules.progress(level===99?rules.cap:rules.thresholds[level+1]-rules.reward({species:0,cm:15}));
   exp=kittenGrowth.threshold(cat);
 }
 // @end-preview
 const changes=new EventTarget();
 const modal=$('basket');
 const legendTab=document.createElement('button');
 legendTab.id='inLegends';legendTab.textContent='伝説';legendTab.hidden=true;
 $('inTank').after(legendTab);
 // display covers every occupied tank. Only basement residents carry a
 // numeric gallery index, so the original six-slot room stays independent.
 const bag=()=>records.filter(r=>!r.display);
 const tank=()=>records.filter(r=>r.display&&r.gallery===undefined);
 const galleryStock=i=>isGallery(i)?records.filter(r=>r.gallery===i):[];
 // One source of truth per catch. An ordinary fish is either in inventory
 // or archived after feeding, cooking, or selling. Released dragons already have their own log.
 // This also imports old catches without rewriting the save on startup.
 const specimen=({id,species,cm,seed,spot,at,conditions,healingRank,gearId,rewardVersion})=>({id,species,cm,seed,spot,at,conditions,healingRank,gearId,rewardVersion});
 function indexCatches(){
   catalog=[...archivedFish,...records.map(specimen),...legends.map(r=>({...r,species:5,seed:361865}))];
   catalog.sort((a,b)=>a.at-b.at);
   seenBefore=new Set(catalog.map(r=>r.species));
 }
 function read(){
   if(temporary||demo)return;
   try{
     // Import the original array lazily. Preserve it as a v5 backup.
     const saved=cloud?cloud.read():lakeLink.read();
     const list=saved.fish;
     if(!Array.isArray(list)||(saved.archivedFish!==undefined&&!Array.isArray(saved.archivedFish)))throw Error('invalid fish data');
     purse=wallet(saved.purse);rods=loadRods(saved.rods);
     exp=kittenGrowth.progress(saved.exp).exp;
     choice=validForm(saved.choice)?saved.choice:null;
     meals=Number.isSafeInteger(saved.meals)&&saved.meals>0?saved.meals:0;
     const seen=new Set();let n=0;
     function validFish(r){
       if(!r||typeof r.id!=='string'||!r.id||seen.has(r.id)||!Number.isInteger(r.species)||!species[r.species]||
         !Number.isFinite(r.cm)||!Number.isFinite(r.seed)||!Number.isFinite(r.at)||
         Math.abs(r.at)>8640000000000000||typeof r.spot!=='string')return false;
       // Keep accepting older local specimens, including archived records.
       const f=lakeSpecies[r.species];
       if(f.migrant ? r.cm<f.lo||r.cm>f.hi : r.cm<1||r.cm>100)return false;
       if(typeof r.conditions!=='string'||r.conditions.length>48)delete r.conditions;
       seen.add(r.id);return true;
     }
     records=list.filter(validFish);
     const occupancy=galleryLimits.map(()=>0);
     for(const r of records){
       if(r.gallery===undefined)r.display=!!r.display&&n++<limit;
       else if(isGallery(r.gallery)&&occupancy[r.gallery]<galleryLimits[r.gallery]){
         occupancy[r.gallery]++;r.display=true;
       }else{
         // Preserve any fish whose old or invalid slot is unavailable.
         delete r.gallery;r.display=false;
       }
     }
     // A released leviathan leaves a log entry only. It never occupies a
     // tank slot and has no species index or feeding value.
     legends=Array.isArray(saved.legends)?saved.legends.filter(r=>{
       if(!r||typeof r.id!=='string'||!r.id||seen.has(r.id)||r.cm!==2200||
         !Number.isFinite(r.seconds)||r.seconds<0||!Number.isSafeInteger(r.at)||
         r.at<=0||r.at>8640000000000000||typeof r.spot!=='string')return false;
       seen.add(r.id);return true;
     }):[];
     archivedFish=(saved.archivedFish||[]).filter(validFish).map(specimen);
     // Previous hand-picked examples are not owned equipment.
     const nextQuest=saved.quest??lakeLink.start();
     if(nextQuest.equipmentVersion!==1||!Array.isArray(nextQuest.gear)||!nextQuest.equipped||!nextQuest.adventure||
       !Number.isSafeInteger(nextQuest.landings)||nextQuest.landings<0||!Number.isSafeInteger(nextQuest.adventure.hp)||
       !nextQuest.gear.every(g=>g&&typeof g.id==='string'&&(cloud?cloud.equipment.catalog[g.gearId]:rules.gear.some(d=>d.id===g.gearId))))throw Error('invalid quest');
     support=lakeLink.loadout(nextQuest);
     quest=nextQuest;
     // v54 had no angler XP. Count each surviving catch exactly once, including
     // fish sold, eaten, displayed, and released leviathans. Do not charge for old rods.
     const current=Number.isSafeInteger(saved.fishingXP)&&saved.fishingXP>=0;
     if(current){
       angler=rules.progress(saved.fishingXP);
       if(cloud&&angler.next)angler.progress+=saved.carry/(angler.next-angler.base);
       kept=Array.isArray(saved.keptRods)?saved.keptRods.filter(validRod):[];
     }else{
       const old=[...records,...archivedFish];
       angler=rules.progress(old.reduce((sum,r)=>sum+rules.legacyReward(r),legends.length*rules.legacyReward({species:5})));
       kept=rods.levels.flatMap((n,i)=>n||i===rods.equipped?[i]:[]);
     }
     if(!canRod(rods.equipped))rods.equipped=0;
   }catch(e){if(cloud)throw e;temporary=true;}
 }
 function sync(){
   indexCatches();
   const list=bag();$('bagCount').textContent=list.length;
   $('creel').classList.toggle('full',list.length>0);
   $('creel').classList.toggle('hasLegend',legends.length>0);
   $('creel').setAttribute('aria-label','魚籠 '+list.length+'匹'+(legends.length?'、伝説の釣果 '+legendCount()+'回':''));
   $('creel').title=legends.length?'魚籠と伝説の釣果（B）':'魚籠（B）';
   $('stock').textContent=list.length&&tank().length<limit?'魚を入れる':'展示を管理';
   syncTank();
   changes.dispatchEvent(new Event('change'));
 }
 function syncTank(){
   const live=visit.room?.tank;
   if(live&&live!==applied){live.setCatch(tank());applied=live;}
 }
 function save(){
   if(cloud)throw Error('クラウドの記録はサーバーで更新してください');
   // Archive, inventory and cat growth are committed together.
   try{if(!temporary&&!demo)localStorage.setItem(key,JSON.stringify({fish:records,exp,meals,choice,legends,archivedFish,purse,rods,fishingXP:angler.xp,keptRods:kept,quest}));}
   catch(e){temporary=true;}
   applied=null;sync();
   if(temporary)notify('保存できないため、今回のプレイ中だけ記録します');
 }
 function chooseForm(index){
   read();
   if(index!==null&&!validForm(index))return false;
   if(cloud)return cloud.send('setCatForm',{selectedForm:index});
   if(index!==choice){
     choice=index;save();
   }
   return true;
 }
 function roll(spot,level=1,selected=null,cfg={season:1,time:1,weather:0,bait:0}){
   // Keep the original common-fish odds relative to one another.
   const weights={boat:spot.eddy?[3,32,11,17,37]:spot.rapids?[4,37,16,30,13]:spot.blue?[4,34,8,30,24]:spot.strait?[5,29,42,15,9]:spot.hollow?[9,34,10,36,11]:spot.beach?[12,24,37,10,17]:spot.cove?[34,19,23,11,13]:[12,32,18,25,13],pier:[35,20,31,10,4],shore:[36,13,35,12,4],island:[9,24,18,31,18]};
   const chances=weights[spot.kind].map((w,i)=>canFish(i)?w:0);
   const total=chances.reduce((n,w)=>n+w,0);
   let k=Math.random()*total;
   let index=chances.findIndex(w=>(k-=w)<0);
   const view=lakeFishery.forecast(spot.habitat,cfg,canFish),present=view?.ids||[];
   const locked=present.includes(selected);
   const residents=present.filter(id=>id>=6&&!lakeSpecies[id].rare&&!lakeSpecies[id].migrant);
   if(locked)index=selected;
   else if(view?.chance&&Math.random()*100<view.chance)index=view.guest.id;
   else if(view?.migrants.length&&Math.random()<.2)index=view.migrants[Math.floor(Math.random()*view.migrants.length)];
   else if(residents.length&&Math.random()<.32)index=residents[Math.random()<.64?0:residents.length-1];
   const goldenBonus=!locked&&!lakeSpecies[index].rare&&!lakeSpecies[index].migrant&&level>=50&&index!==4&&chances[4]>0&&Math.random()*total<chances[4];
   if(goldenBonus)index=4;
   const [,lo,hi]=species[index];
   const seed=Math.floor(Math.random()*2147483647);
   return {id:Date.now().toString(36)+'-'+seed,species:index,seed,goldenBonus,rewardVersion:2,conditions:lakeCycle.describe(cfg),
     cm:Math.round((lo+(hi-lo)*Math.random())*10)/10,spot:index>=6&&spot.label==='ボート'?spot.habitat+'・船上':spot.label,at:Date.now(),display:false};
 }
 function keep(r){
   if(cloud)return;
   read();
   if(records.some(f=>f.id===r.id)||archivedFish.some(f=>f.id===r.id)||legends.some(f=>f.id===r.id))return;
   r.at=Date.now();r.rewardVersion=2;
   if(!demo)lakeLink.reward(quest,r,angler.level);
   credit(r);records.push(r);justLanded=false;save();
 }
 function landDragon(spot,seconds){
   if(cloud)return legends.at(-1);
   read();
   const at=Date.now();
   const entry={id:'leviathan-'+at.toString(36)+'-'+legends.length,at,spot:spot.label,
     cm:2200,seconds:Number.isFinite(seconds)?Math.round(10*Math.max(0,seconds))/10:0};
   if(!demo){
     const dragon={species:5};lakeLink.reward(quest,dragon,angler.level);
     if(dragon.gearId)entry.gearId=dragon.gearId;
   }
   credit({species:5});legends.push(entry);justLanded=true;save();
   return entry;
 }
 function baitCount(index){return index===0?Infinity:purse.bait[index]??0;}
 function useBait(index){
   if(cloud)return baitCount(index)>0;
   if(index===0)return true;
   read();
   if(!Number.isInteger(index)||!purse.bait[index]){sync();return false;}
   purse.bait[index]--;save();return true;
 }
 function buy(index,quantity){
   read();
   if(!Number.isInteger(index)||!prices[index]||!Number.isInteger(quantity)||quantity<1||
     baitCount(index)+quantity>maxBait||prices[index]*quantity>purse.coins){sync();return false;}
   if(cloud)return cloud.send('buyLakeBait',{bait:index,quantity,expectedCost:prices[index]*quantity});
   purse.coins-=prices[index]*quantity;purse.bait[index]+=quantity;
   save();return true;
 }
 function value(r){
   if(cloud&&Number.isSafeInteger(r.price))return r.price;
   const fish=lakeSpecies[r.species];
   if(fish?.migrant)return Math.round(20+Math.min(180,r.cm*.6));
   return fish?Math.round((10+1.2*r.cm)*(fish.rare?3:r.species>=6?1.25:1)):0;
 }
 function sell(ids,quote,pay=null){
   // Re-read once and commit the entire selection with its payment. Never
   // silently sell a subset if another window moved or ate a specimen.
   read();
   const chosen=new Set(ids);
   const take=bag().filter(f=>chosen.has(f.id)&&!f.reserved);
   if(!ids.length||chosen.size!==ids.length||take.length!==ids.length){sync();return false;}
   if(pay){
     // Keep the original terms through confirmation, even for a zero-Pay
     // transfer. A changed quote must never fall back to a sale for G.
     const live=cloud?.buyback;
     if(!live||live.rate!==pay.rate||live.remainder!==pay.remainder||live.day!==pay.day||live.sold!==pay.sold||
       quote!==lakeBuybackQuote(live,ids.length).price){sync();return false;}
     return cloud.send('sellLakeFish',{fishIds:ids,currency:'pay',expectedPrice:quote,
       ...(pay.day?{expectedDay:pay.day,expectedSold:pay.sold}:{}),
       expectedRate:pay.rate,expectedRemainder:pay.remainder});
   }
   const amount=take.reduce((sum,f)=>sum+value(f),0);
   if(!amount||quote!==amount||!Number.isSafeInteger(purse.coins+amount)){sync();return false;}
   if(cloud)return cloud.send('sellLakeFish',{fishIds:ids,expectedPrice:quote});
   records=records.filter(r=>!chosen.has(r.id));
   for(const r of take)archivedFish.push(specimen(r));
   purse.coins+=amount;save();return true;
 }
 function feed(id,expected,shared=false){
   read();
   const index=records.findIndex(f=>f.id===id&&!f.display);
   if(index<0||exp!==expected||(!shared&&exp>=kittenGrowth.cap)){
     applied=null;sync();if(modal.open)showList();
     return null;
   }
   if(cloud){
     const fish=records[index];
     return cloud.send('feedCat',{fishId:id,shared}).then(view=>{
       if(view?.event?.type!=='catMeal')return null;
       // Another tab may have fed the cat since this preview was shown.
       const after=view.fishing.lake.companion.exp;
       return {...kittenGrowth.change(after-view.event.gain,after),fish};
     });
   }
   const [fish]=records.splice(index,1),result=kittenGrowth.preview(exp,fish);
   archivedFish.push(specimen(fish));
   exp=result.after.exp;meals++;
   save();
   return {...result,fish};
 }
 // A move edits the single catch, never a copy. Re-read before validating
 // against full tanks, feeding, and changes made in another browser tab.
 function moveFish(id,destination,source){
   read();
   const i=records.findIndex(r=>r.id===id);
   const fish=records[i];
   const from=fish&&(fish.gallery??(fish.display?'room':'bag'));
   let available=destination==='bag';
   if(destination==='room')available=tank().length<limit;
   if(isGallery(destination))available=galleryStock(destination).length<galleryLimits[destination];
   if(!fish||from===destination||(source!==undefined&&source!==from)||!available){
     if(modal.open&&destination==='room'&&!available)bin='tank';
     applied=null;sync();if(modal.open)showList();
     return false;
   }
   if(cloud){
     const location=value=>isGallery(value)?'gallery'+value:value==='room'?'tank':'bag';
     return cloud.send('moveLakeFish',{fishId:id,source:location(from),destination:location(destination)});
   }
   if(isGallery(destination))fish.gallery=destination;
   else delete fish.gallery;
   fish.display=destination!=='bag';
   records.splice(i,1);records.push(fish);save();
   return true;
 }
 async function put(id,display){
   if(!visit.watching){showList();return;}
   if(!await moveFish(id,display?'room':'bag',display?'bag':'room'))return;
   const name=species[records.find(f=>f.id===id).species][0];
   if(display){
     modal.close();visit.details(false);notify(name+'を水槽に入れました');
   }else showList(name+'を魚籠に戻しました');
 }
 function icon(r){
   const [,lo,hi,c,d]=species[r.species];
   const h=(hi-lo<14?1.11:.87);
   return `<svg viewBox="0 0 84 50" aria-hidden="true">
     <g transform="translate(0 25) scale(1 ${h})">
      <path fill="${c}" d="M21 -2 3 -15 6 0 3 16 21 3Q30 10 47 12L42 18 58 11Q73 9 79 -1Q68 -13 51 -13L33 -20 30 -9Z"/>
      <path fill="${d}" d="M16 0Q46 4 76 1Q59 17 33 7Z"/>
      <path fill="${c}" d="M57 1 43 11 46 3"/>
      <path fill="none" stroke="#173943" stroke-width="1.3" opacity=".5" d="M63 -10Q57 1 65 7"/>
      <circle cx="69" cy="-3" r="3.1" fill="#14303a"/><circle cx="70" cy="-4" r=".95" fill="white"/>
      ${Array.from({length:8},(_,j)=>'<circle cx="'+(32+j*3.6)+'" cy="'+(-3-4*Math.sin(j+r.seed)**2)+'" r="1.25" fill="'+d+'"/>').join('')}
     </g></svg>`;
 }
 function guideButton(r){
   const button=document.createElement('button');
   button.type='button';button.className='specimenLink';button.textContent='図鑑';
   const name=speciesNames[r.species??5];
   button.setAttribute('aria-label',name+' '+(r.cm===2200?'22.0m':r.cm.toFixed(1)+'cm')+'を図鑑で見る');
   button.onclick=()=>creel.observe?.(r.id);
   return button;
 }
 function showLegends(holder){
   const best=legends.reduce((a,b)=>a.seconds<=b.seconds?a:b);
   holder.innerHTML=`<section class="legendSeal" aria-label="伝説の釣果">
     <svg viewBox="0 0 108 108" aria-hidden="true">
       <circle cx="54" cy="54" r="50" stroke="#c6a56b" fill="#0a2135"/>
       <circle cx="54" cy="54" r="46" stroke="#649ab7" stroke-width=".8" stroke-dasharray="1 4"/>
       <path fill="#4498b7" d="M29 73 13 64 20 62 10 50 19 50 13 36 23 40 22 26 35 31 43 24 45 50Z"/>
       <path fill="#14617f" stroke="#81def4" stroke-width="1.4" d="M52 25C14 22 8 74 46 87 68 95 89 76 81 60Q91 59 97 48L87 51 82 44Q82 52 76 57C88 80 61 89 43 73 32 62 36 43 54 42L67 49 76 46 62 40 79 42 83 35 67 32 58 24Z"/>
       <path fill="#b3edf4" d="M51 37C21 39 25 78 57 82 29 73 35 46 54 42L67 49 76 46 62 40Z"/>
       <path fill="#edc57a" d="M55 28Q45 24 33 11L45 17 46 11 50 20 60 23 64 18 63 28Z"/>
       <path fill="#092e45" d="M52 29 68 34 60 37Z"/>
       <path fill="#ffde8f" d="M55 31 64 34 60 35ZM55 50 58 57 65 60 58 63 55 70 52 63 45 60 52 57Z"/>
       <path stroke="#85d9e9" stroke-width="1.2" d="M76 36Q98 40 85 23T66 19M29 38 34 41M24 44 30 47M22 52 28 54M22 61 29 61M27 71 32 68M34 78 38 74M43 83 45 79"/>
       <path stroke="#e5c681" stroke-width="1.25" d="M76 45Q89 51 75 61T76 76M35 60Q46 82 70 72Q59 88 36 77"/>
     </svg>
     <div><strong>リヴァイアサン</strong>
       <div class="legendStats"><span>全長<b>${(best.cm/100).toFixed(1)}</b> m</span>
       <span>釣果<b>${legendCount()}</b> 回</span><span>${cloud?'直近':'最短'}<b>${best.seconds.toFixed(1)}</b> 秒</span></div>
     </div>
   </section>`;
   const list=document.createElement('ol');
   list.className='legendLog';list.setAttribute('aria-label','釣り上げた記録');
   for(let i=legends.length-1;i>=0;i--){
     const r=legends[i],row=document.createElement('li');
     row.innerHTML='<div><time></time><small></small></div><span></span><b>'+r.seconds.toFixed(1)+' 秒</b>';
     row.querySelector('time').textContent=lakeCycle.catchStamp(r.at,'legend');
     row.querySelector('small').textContent=r.spot;
     row.querySelector('span').textContent=cloud&&legendCount()>1?'直近の一尾':i===0?'初めての一尾':r===best?'最短記録':'';
     row.append(guideButton(r));
     list.append(row);
   }
   holder.append(list);
   $('basketHint').textContent=(demo||temporary?'今回のみの記録です。':'')+'猫と一緒に釣り上げた竜の記録です。';
   $('bring').hidden=true;$('finishStock').hidden=!visit.watching;
 }
 function displayXP(){
   const panel=$('anglerProgress');
   const {level,xp,progress,next}=angler;
   panel.querySelector('strong').textContent='釣り Lv.'+level;
   panel.querySelector('span').textContent=xp.toLocaleString('ja-JP')+' EXP　'+(next?'あと '+(next-xp)+' EXP':'最高レベル');
   panel.querySelector('progress').value=progress;
   let hint='解放済み　全魚種とすべての釣竿';
   for(let n=level+1;n<=99;n++){
     const names=rules.list(n,seenBefore,kept);
     if(names.length){hint='次の解放　Lv.'+n+'　'+names.join('・');break;}
   }
   panel.querySelector('p').textContent=hint;
 }
 function showList(message=''){
   if(!legends.length&&bin==='legend')bin='bag';
   displayXP();
   $('townBag').hidden=demo;
   if(!demo){
     const n=bag().filter(lakeLink.tier).length;
     $('townBag').querySelector('b').textContent=quest.run?'探索中　・　街に戻る':'街の道具袋へ';
     $('townBag').querySelector('span').textContent='HP '+quest.adventure.hp+' / '+lakeLink.maxHp(quest)+'　回復魚 '+n+'尾';
   }
   const viewTank=bin==='tank';
   const managing=visit.watching,list=(viewTank?tank():bag()).sort((a,b)=>b.at-a.at);
   const full=tank().length>=limit;
   legendTab.hidden=!legends.length;
   legendTab.setAttribute('aria-pressed',bin==='legend');
   modal.querySelector('.kicker').textContent=legends.length?'水鏡の大水域　／　釣果':'灯りの浅瀬　／　釣果';
   $('basketName').textContent=bin==='legend'?'伝説の釣果':'魚籠と水槽';
   $('inBag').textContent=(cloud?'湖の魚　':'魚籠　')+bag().length+'匹';
   $('inTank').textContent='小屋　'+tank().length+' / '+limit;
   $('inBag').setAttribute('aria-pressed',bin==='bag');
   $('inTank').setAttribute('aria-pressed',viewTank);
   const holder=$('fishList');holder.replaceChildren();
   const count=records.length-bag().length-tank().length;
   const basement='地下水族館に'+count+'匹展示中。釣り小屋から入館できます。';
   if(bin==='legend'){
     showLegends(holder);
     if(count)$('basketHint').append('　'+basement);
     return;
   }
   if(!list.length){
     const p=document.createElement('p');p.className='empty';
     p.textContent=viewTank?'小屋の水槽にはまだ展示していません。':'魚籠は空です。水辺で釣りをしてみましょう。';holder.append(p);
   }
   for(const r of list){
     const row=document.createElement('article');
     row.innerHTML=icon(r)+'<div><strong>'+species[r.species][0]+'<b>'+r.cm.toFixed(1)+' cm</b></strong><small></small></div>';
     row.querySelector('small').textContent=r.spot+'　'+lakeCycle.catchStamp(r.at);
     const meal=lakeLink.tier(r);
     if(meal){
       const tag=document.createElement('small');tag.className='mealTag';
       tag.textContent=meal.rank+' 回復魚　HP＋'+meal.hp+(r.display?'　展示中':'');
       row.querySelector('div').append(tag);
     }
     if(managing){
       const action=document.createElement('button');
       action.textContent=viewTank?'魚籠に戻す':full?'満員':'水槽に入れる';
       action.disabled=!viewTank&&full;action.onclick=()=>put(r.id,!viewTank);
       row.append(action);
     }
     if(!viewTank&&exp<kittenGrowth.cap){
       const feedBtn=document.createElement('button');
       feedBtn.className='feedFish';feedBtn.textContent='猫にあげる';
       feedBtn.setAttribute('aria-label',species[r.species][0]+' '+r.cm.toFixed(1)+'cmを猫にあげる');
       feedBtn.onclick=()=>offer(r.id);row.append(feedBtn);
       row.querySelector('small').textContent+='　猫 ＋'+kittenGrowth.preview(exp,r).gain+' EXP';
     }
     row.append(guideButton(r));
     holder.append(row);
   }
   const help=managing?(full?'展示中の魚を魚籠に戻すと、別の魚を入れられます。':'常設の魚に加えて、釣った魚を6匹まで展示できます。'):'展示の変更は小屋の水槽の前で。';
   const trial=demo&&records.some(r=>r.id==='growth-sample'&&!r.display)&&!viewTank;
   $('basketHint').textContent=message|| (trial?'猫にあげると'+(milestone?'「'+milestone.name+'」を覚えます。':'Lv.30で成猫になります。')+'通常の記録に影響はありません。':temporary?'保存できないため、今回のプレイ中だけ記録します。':help);
   if(!trial&&!message&&!temporary){
     if(!demo&&bag().some(lakeLink.tier)&&!viewTank)$('basketHint').textContent='回復魚は街で食べられます。猫にあげると街の道具袋からも消えます。';
     else if(!cloud||count)$('basketHint').append('　'+basement);
   }
   if(cloud&&!viewTank)$('basketHint').append('　街と共通の魚籠 '+cloud.inBag+' / '+cloud.capacity+'匹。川の魚は街で管理できます。');
   $('bring').hidden=managing||!records.length;
   $('finishStock').hidden=!managing;
 }
 function open(chooseFish=false){
   read();sync();
   const showLegend=legends.length&&!visit.watching&&(justLanded||!records.length);
   const showTank=tank().length>=limit||(!bag().length&&tank().length>0);
   bin=chooseFish?'bag':showLegend?'legend':showTank?'tank':'bag';
   if(bin==='legend')justLanded=false;
   showList();modal.showModal();$('fishList').scrollTop=0;
 }
 function select(next){
   bin=next;showList();$('fishList').scrollTop=0;
 }
 $('inBag').onclick=()=>select('bag');
 $('inTank').onclick=()=>select('tank');
 legendTab.onclick=()=>select('legend');
 $('townBag').onclick=()=>goTown('bag');
 $('bring').onclick=()=>{modal.close();travel();};
 $('finishStock').onclick=()=>modal.close();
 window.addEventListener('pageshow',e=>{if(!demo&&e.persisted){read();applied=null;sync();if(modal.open)showList();}});
 window.addEventListener('storage',e=>{
   if(cloud||demo||(e.key!==key&&e.key!==null))return;
   read();applied=null;sync();if(modal.open)showList();
 });
 read();sync();
 if(cloud)cloud.subscribe(()=>{read();applied=null;sync();});
 const creel={open,keep,roll,feed,chooseForm,demo:demo||linkDemo,linkDemo,wear,goTown,get quest(){return quest;},strollDemo,petDemo,quietDemo,albumDemo,placeDemo,journeyDemo,homeDemo,nightDemo,morningDemo,visitorDemo,fallsDemo,dragonDemo,
   confirmCredit(before,legend){justLanded=legend;credit(null,before);},
   get angler(){return angler;},get support(){return support;},setSupport,canRod,canFish,progressDemo,
   get rods(){return rods;},equipRod,upgradeRod,rodCost,rodDemo,
   campDemo,marketDemo,prices,maxBait,baitCount,buy,useBait,sell,value,get coins(){return purse.coins;},
   get buyback(){return cloud?.buyback;},
   rareDemo,shoalDemo,chartDemo,eddyDemo,blueDemo,straitDemo,hollowDemo,beachDemo,coveDemo,corridorDemo,galleryDemo,galleryLimits,galleryNames,galleryStock,roomStock:tank,moveFish,
   printDemo,atlasDemo,speciesNames,observe:null,get catalog(){return catalog;},
   landDragon,leviathanDemo,get legends(){return legends;},
   get unlocked(){return kittenGrowth.unlocked(exp);},get choice(){return choice;},get form(){return choice??kittenGrowth.unlocked(exp);},
   syncTank,modal,changes,icon,
   get level(){return kittenGrowth.progress(exp).level;},get exp(){return exp;},get meals(){return meals;},
   name:r=>species[r.species][0],get temp(){return temporary;},get records(){return records;}};
 return creel;
};
window.createCreel.preview=demo;
})();
