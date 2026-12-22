'use strict';
// Shared by the lake and the offline copy of Komorebi. The fish array is the
// only stock: a town meal is a view of a particular fish, never a second item.
window.lakeLink=(()=>{
 const demo=new URLSearchParams(location.search).get('demo');
 const walkTrial=demo==='walk',trial=walkTrial||demo==='link';
 const demoQuery=walkTrial?'demo=walk':'demo=link';
 const key=walkTrial?'mizukagami.shallows.walk-demo.v1':trial?'mizukagami.shallows.link-demo.v1':'mizukagami.shallows.save.v2';
 // Kept apart from the fish/gear snapshot and the town presence message.
 const catNameKey=key+'.cat-name';
 const coatKey=key+'.companion';
 // In the walking trial the town selector writes a preview coat, even
 // before the first visit to the pier. Only the pier can confirm it.
 const choiceKey=walkTrial?key+'.pier-choice':coatKey;
 const coats=['茶トラ','白猫','黒猫','サバトラ','三毛猫','ハチワレ'];
 // An older save has no companion key. Keep the original ginger until its
 // owner makes a first explicit choice. New arrivals start without a cat.
 function prepareCompanion(){
   if(localStorage.getItem(coatKey)===null && localStorage.getItem(key)===null &&
      !localStorage.getItem(catNameKey) && (trial||!localStorage.getItem('mizukagami.shallows.catch.v1'))){
     localStorage.setItem(coatKey,walkTrial?(location.hostname==='localhost'?'5':'0'):'-1');
   }
 }
 function coat(){
   if(window.lakeCloud)return lakeCloud.cat.coatId;
   // The unsaved water preview can show any companion without changing the pier choice.
   if(demo==='water'){
     const preview=new URLSearchParams(location.search).get('coat');
     if(/^[0-5]$/.test(preview))return Number(preview);
   }
   try{
     const code=localStorage.getItem(coatKey);
     return code===null?0:/^[0-5]$/.test(code)?Number(code):-1;
   }catch{return -1;}
 }
 const coatName=()=>coats[Math.max(0,coat())];
 function canChoose(){
   const code=localStorage.getItem(coatKey);
   return !/^[0-5]$/.test(code)||(walkTrial&&localStorage.getItem(choiceKey)!==code);
 }
 function adopt(index){
   const write=()=>{
     if(!Number.isInteger(index)||!coats[index]||!canChoose())return false;
     localStorage.setItem(coatKey,String(index));
     if(walkTrial)localStorage.setItem(choiceKey,String(index));
     return true;
   };
   return navigator.locks?navigator.locks.request(key,write):write();
 }
 function catName(value=window.lakeCloud?lakeCloud.cat.name:localStorage.getItem(catNameKey)){
   const text=(value||'').normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim();
   return Array.from(text).length<=12?text:'';
 }
 const tiers=[
   {rank:'R',level:1,hp:6,chance:.08},{rank:'SR',level:20,hp:12,chance:.03},
   {rank:'SSR',level:50,hp:24,chance:.01},{rank:'LR',level:80,hp:40,chance:.005}
 ];
 const kit={weapon:'first-wood-sword',shield:'first-wood-shield'};
 function start(){
   return {equipmentVersion:1,boat:false,gear:[{id:kit.weapon,gearId:'wood-sword',level:0},
     {id:kit.shield,gearId:'wood-shield',level:0}],equipped:{...kit},
     inventory:{herb:2,scroll:1},balance:trial?500:120,sequence:0,run:null,recovery:null,
     adventure:{xp:0,checkpointFloor:1,hp:trial?5:20,startedAt:Date.now()},baseHp:20,landings:0};
 }
 function read(){
   const raw=localStorage.getItem(key);
   if(raw!==null){
     const data=JSON.parse(raw);
     if(!Array.isArray(data?.fish)||data.archivedFish!==undefined&&!Array.isArray(data.archivedFish))throw Error('魚籠を読み込めません');
     return data;
   }
   if(trial)return {fish:[],fishingXP:lakeProgress.thresholds[20],exp:walkTrial?kittenGrowth.forms[2].exp:150,choice:walkTrial&&location.hostname==='localhost'?2:0,purse:{coins:500}};
   return {fish:JSON.parse(localStorage.getItem('mizukagami.shallows.catch.v1')||'[]')};
 }
 const item=(q,id)=>q.gear.find(g=>g.id===id);
 function loadout(q,pair=q.equipped){
   if(window.lakeCloud)return lakeCloud.equipment.preview(q,pair);
   const source=slot=>{
     const g=item(q,pair[slot]);return g?{id:g.gearId,level:g.level}:null;
   };
   return lakeProgress.gearSet({weapon:source('weapon'),shield:source('shield'),
     dragonBane:item(q,pair.weapon)?.abilities?.some(a=>a.id==='dragonBane'&&a.value>0)});
 }
 function maxHp(q){
   if(window.lakeCloud)return lakeCloud.equipment.hpLimit(q);
   const abilities=item(q,q.equipped.shield)?.abilities||[],base=q.baseHp??20;
   const bonus=id=>abilities.reduce((n,a)=>n+(a.id===id?a.value:0),0);
   return base+bonus('maxHp')+Math.floor(base*bonus('maxHpPercent')/100);
 }
 function equip(q,pair){
   if(q.run||!pair)return false;
   for(const slot of ['weapon','shield']){
     if(pair[slot]===null&&(slot==='shield'||q.equipped.weapon===null))continue;
     const g=item(q,pair[slot]);
     if(!g||!lakeProgress.gear.some(d=>d.id===g.gearId&&d.slot===slot))return false;
   }
   q.equipped={weapon:pair.weapon,shield:pair.shield};
   q.adventure.hp=Math.min(q.adventure.hp,maxHp(q));q.sequence++;
   return true;
 }
 const shield='pearl-shield',sword='marlin-sword';
 function trophy(q,fish,level,random){
   const owns=id=>q.gear.some(g=>g.gearId===id);
   if(trial&&q.landings<2)return [shield,sword][q.landings];
   if(level>=10&&!owns(shield)&&(fish.species===11||fish.species===26||fish.species===5))return shield;
   if(level>=20&&!owns(sword)&&(fish.species===17||fish.species===29||fish.species===5))return sword;
   const stars=lakeProgress.stars(fish);
   if(level>=20&&stars>=3&&!owns(sword)&&random()<.01)return sword;
   if(level>=10&&stars>=2&&!owns(shield)&&random()<.02)return shield;
   return null;
 }
 function healRank(q,fish,level,random){
   if(fish.species===5)return null;
   if(!q.landings)return 'R';
   if(trial&&q.landings===1)return 'SR';
   // One draw for the highest available rank. A rare guest is always edible.
   let ticket=random();
   for(let i=tiers.length-1;i>=0;i--){
     const t=tiers[i];
     if(level>=t.level&&(ticket-=t.chance)<0)return t.rank;
   }
   return lakeSpecies[fish.species].rare?'R':null;
 }
 function reward(q,fish,level,random=Math.random){
   const gearId=trophy(q,fish,level,random),rank=healRank(q,fish,level,random);
   if(gearId&&!q.gear.some(g=>g.gearId===gearId)){
     const id='angler-'+gearId+'-'+q.landings;
     q.gear.push({id,gearId,level:0});fish.gearId=gearId;
   }
   if(rank)fish.healingRank=rank;
   q.landings++;q.sequence++;
 }
 const tier=f=>tiers.find(t=>t.rank===f.healingRank);
 const design=f=>lakeProgress.gear.find(g=>g.id===f.gearId);
 function describe(f){
   const gear=design(f),t=tier(f);
   return [gear&&gear.name+' 入手',f.accessoryName&&f.accessoryName+' 入手',t&&t.rank+' 回復魚　HP＋'+t.hp,
     f.rareBaitGift&&'幻魚の餌 ×'+f.rareBaitGift,
     f.dragonOffer&&'海竜の気配…街に戻ると挑戦できます'].filter(Boolean).join('　');
 }
 function meals(fish){
   const list=[];
   for(const f of fish){
     const t=tier(f),species=lakeSpecies[f.species];
     if(!t||!species||f.display||f.gallery!==undefined)continue;
     list.push({id:'lake-'+f.id.padStart(13,'0'),speciesId:['bream','cherry-salmon','ayu','char','perch'][species.body],
       name:species.name,lengthMm:Math.round(f.cm*10),healingRank:t.rank,healHp:t.hp});
   }
   return list;
 }
 // Ownership survives town equipment changes. A departure belongs to this tab.
 const passage=key+'.voyage';
 function canSail(){
   const q=read().quest;
   return q?.boat===true&&!q.run&&!q.fishing?.cast&&!canChoose();
 }
 function embark(){
   if(!canSail()){dock();return false;}
   sessionStorage.setItem(passage,'afloat');return true;
 }
 function dock(){sessionStorage.removeItem(passage);}
 function afloat(){
   if(sessionStorage.getItem(passage)!=='afloat')return false;
   if(canSail())return true;
   dock();return false;
 }
 return {key,catNameKey,catName,coatKey,choiceKey,coats,coatName,coat,prepareCompanion,canChoose,adopt,trial,walkTrial,demoQuery,boatPrice:60,embark,dock,afloat,tiers,read,start,loadout,equip,maxHp,reward,describe,meals,tier,design};
})();
