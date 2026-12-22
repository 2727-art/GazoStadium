'use strict';
// Fishing is the only source of growth. Thresholds, not separate flags,
// determine unlocks, so a single catch can grant several levels at once.
window.kittenGrowth=(()=>{
 const cap=3000,maxLevel=99;
 const levels=Array.from({length:maxLevel},(_,n)=>Math.round(10*n+(cap-980)*(n/98)**2));
 const forms=[
   {at:1,name:'子猫',description:'ふわふわの頬とまんまるな瞳。'},
   {at:10,name:'若猫',description:'なめらかな毛並みとすらりと伸びた脚。'},
   {at:30,name:'成猫',description:'豊かな胸毛と深みを増した瞳。'}
 ].map(f=>({...f,exp:levels[f.at-1]}));
 function unlocked(exp){
   return forms.reduce((last,f,i)=>exp>=f.exp?i:last,0);
 }
 const skills=[
   {at:2,name:'耳ぴくサイン',detail:'ウキが沈む約1秒前に、猫が耳を立てて知らせる。',icon:'ear'},
   {at:5,name:'猫の手',detail:'合わせた瞬間に、巻き取りが20％まで進む。',icon:'paw'},
   {at:12,name:'ゆっくり、ゆっくり',detail:'装備中の釣竿の合わせ猶予が0.5秒延びる。',icon:'time'},
   {at:25,name:'魚寄せの鈴',detail:'魚が餌に近づくまでの待ち時間が20％短くなる。',icon:'bell'},
   {at:50,name:'金色の瞳',detail:'魚影を選ばずに投げると、解放済みの黄金ニシキをもう一度だけ抽選する。',icon:'eye'},
   {at:75,name:'しっぽの応援',detail:'リールを巻く速さが20％上がる。',icon:'wave'},
   {at:99,name:'九つの命',detail:'アタリ後の合わせ失敗や糸切れ、針外れを一投に一度だけ救い、9秒間やり直せる。',icon:'star'}
 ];
 function progress(exp){
   exp=Math.max(0,Math.min(cap,Number.isSafeInteger(exp)?exp:0));
   const level=exp===cap?maxLevel:levels.findIndex(n=>n>exp);
   const base=levels[level-1],next=levels[level]??cap;
   return {exp,level,base,next,form:unlocked(exp),max:exp===cap,ratio:exp===cap?1:(exp-base)/(next-base),
     learned:skills.filter(s=>s.at<=level),upcoming:skills.find(s=>s.at>level)};
 }
 function change(from,to){
   const before=progress(from),after=progress(to);
   const unlock=after.form>before.form?forms[after.form]:null;
   return {before,after,unlock,gain:after.exp-before.exp,learned:after.learned.slice(before.learned.length)};
 }
 const thresholdForFirstSkill=levels[skills[0].at-1];
 function preview(exp,fish){
   // Old inventory keeps its full value, including the first meal.
   const base=[12,18,14,21,26][fish.species]??lakeSpecies[fish.species].exp;
   const points=base+Math.min(5,Math.floor(fish.cm/10));
   const gain=fish.rewardVersion!==2?points:exp===0?thresholdForFirstSkill:Math.max(2,Math.round(points/7));
   return change(exp,exp+gain);
 }
 return {cap,maxLevel,forms,unlocked,skills,progress,change,preview,threshold:level=>levels[level-1]};
})();
