'use strict';
// Local progression is deliberately separate from kittenGrowth and the town account.
window.lakeProgress=(()=>{
 const rodLevels=Object.freeze([1,10,20,50,99]);
 const rodNames=['竹','樫','翡翠','龍鱗','太公望'];
 // Keep original indices stable. New migrants carry their own level.
 const fishLevels=Object.freeze([
   1,1,1,3,8,90,
   1,5, 1,2, 1,10, 1,18, 1,12, 1,25, 1,15, 1,35, 1,45,
   30,50,55,65,40,70,60,80,85,
   ...lakeSpecies.filter(f=>f?.migrant).map(f=>f.level)
 ]);
 const goals=[[1,0],[2,6],[3,14],[5,36],[10,120],[20,450],[30,1100],[40,2000],
   [50,3300],[60,5100],[70,7500],[80,10900],[90,15300],[99,20000]];
 const cap=goals.at(-1)[1], thresholds=[0,0];
 for(let i=1;i<goals.length;i++){
   const [l,x]=goals[i-1],[end,y]=goals[i];
   for(let n=l+1;n<=end;n++)thresholds[n]=Math.round(x+(y-x)*(n-l)/(end-l));
 }
 function progress(points){
   const xp=Math.max(0,Math.min(Number.isSafeInteger(points)?points:0,cap));
   const level=thresholds.findLastIndex(n=>xp>=n),base=thresholds[level],next=thresholds[level+1]??null;
   return {xp,level,base,next,progress:next===null?1:(xp-base)/(next-base)};
 }
 function stars(r){
   if(r.species===5)return 5;
   const {lo,hi,school}=lakeSpecies[r.species];
   return hi<=30||school&&r.cm<24?1:lo>=46||r.cm>=61?4:lo>=35||r.cm>=41?3:2;
 }
 // Only use the former award to reconstruct saves that predate fishingXP.
 function legacyReward(r){return [0,6,12,24,40,70][stars(r)]+(lakeSpecies[r.species]?.rare?8:0);}
 function reward(r){return [0,1,2,4,6,8][stars(r)]+(lakeSpecies[r.species]?.rare?1:0);}
 // Compress only the cast-lane model in the narrow space by the boat.
 // The atlas, catch record and replayed fight all use the full length.
 function nearLength(m){
   return m<=1.05?m:1.05+.28*(1-Math.exp(-(m-1.05)/.28));
 }
 function list(level,seen,kept){
   const names=[];
   rodLevels.forEach((l,i)=>{if(l===level&&!kept.includes(i))names.push(rodNames[i]+'の釣竿');});
   fishLevels.forEach((l,i)=>{if(l===level&&!seen.has(i))names.push(lakeSpecies[i]?.name??'リヴァイアサン');});
   return names;
 }
 // Offline subset of quest/gear-catalog.mjs. Keep file:// launches self-contained.
 const gear=[
   ["wood-sword","木の剣","weapon",2,null],
   ["iron-sword","鉄の剣","weapon",4,null],
   ["wood-shield","木の盾","shield",0,null],
   ["iron-shield","鉄の盾","shield",1,null],
   ["bronze-edge","青銅の短剣","weapon",3,"R"],
   ["hunting-saber","山刀","weapon",3,"R"],
   ["oak-round","樫の丸盾","shield",1,"R"],
   ["rim-buckler","鉄縁の小盾","shield",1,"R"],
   ["crystal-rapier","水晶の細剣","weapon",4,"SR"],
   ["crescent-saber","三日月の曲剣","weapon",4,"SR"],
   ["silver-wing","銀翼の盾","shield",2,"SR"],
   ["ore-kite","鉱石の角盾","shield",2,"SR"],
   ["ember-brand","炎紋の大剣","weapon",5,"SSR"],
   ["frost-fang","氷牙の双刃剣","weapon",5,"SSR"],
   ["drake-scale","竜鱗の盾","shield",3,"SSR"],
   ["mirror-ice","氷鏡の盾","shield",3,"SSR"],
   ["star-ring","星環の剣","weapon",6,"LR"],
   ["dawn-brand","暁光の聖剣","weapon",6,"LR"],
   ["astral-crown","星冠の盾","shield",4,"LR"],
   ["sun-disc","日輪の大盾","shield",4,"LR"],
   ["marlin-sword","カジキの剣","weapon",5,"SSR"],
   ["pearl-shield","真珠貝の盾","shield",2,"SR"]
 ].map(([id,name,slot,base,rank])=>({id,name,slot,base,rank}));
 const designs=new Map(gear.map(g=>[g.id,g]));
 const canBane=id=>{
   const g=designs.get(id);
   return g?.slot==='weapon'&&id!=='marlin-sword'&&['SSR','LR'].includes(g.rank);
 };
 function gearSet(raw){
   function equipped(slot){
     const item=raw?.[slot],g=designs.get(item?.id);
     if(g?.slot!==slot)return {id:'',level:0};
     const n=item.level;
     return {id:g.id,level:Number.isInteger(n)&&n>=0&&n<=3?n:0};
   }
   const weapon=equipped('weapon'),shield=equipped('shield');
   return {weapon,shield,dragonBane:raw?.dragonBane===true&&canBane(weapon.id)};
 }
 function bonus(raw){
   const {weapon,shield,dragonBane}=window.lakeCloud&&raw?.weapon?.power!==undefined?raw:gearSet(raw);
   const power=item=>item.power??((designs.get(item.id)?.base||0)+item.level);
   const percent=(p,ceiling)=>Math.min(5,Math.round(50*p/ceiling)/10);
   return {reel:percent(power(weapon),9),large:weapon.id==='marlin-sword'?10:0,
     load:Math.round((percent(power(shield),7)+(shield.id==='pearl-shield'?10:0))*10)/10,
     dragon:dragonBane?10:0};
 }
 return {rodLevels,fishLevels,cap,thresholds,progress,stars,reward,legacyReward,nearLength,list,gear,gearSet,canBane,bonus};
})();
