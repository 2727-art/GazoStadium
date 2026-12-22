"use strict";

// Stable species IDs from design/phase-1/species.csv. Numeric IDs belong to
// the model/animation catalogue. A saved individual must match both IDs.
const sky=require("./quest-lake-sky");
const regions=["葦の入江","灯りの浅瀬","白砂の浜","沈み木の淵","島間の瀬","青の深み","滝下の瀬","大渦","竜の淵"];
const species=[
  // id, name, level, min/max cm, body, companion XP, [school, season, time, weather, bait]
  ["lake-petal-crucian","花びらブナ",1,12,24,0,12],
  ["lake-jade-trout","翡翠マス",1,23,39,1,18],
  ["lake-moon-ayu","月白アユ",1,14,28,2,14],
  ["lake-star-char","星読みイワナ",3,27,46,3,21],
  ["lake-golden-nishiki","黄金ニシキ",8,35,60,4,26],
  ["lake-leviathan","リヴァイアサン",90,2200,2200,-1,0],
  ["lake-lily-bitterling","睡蓮タナゴ",1,13,23,0,12],
  ["lake-leaf-carp","若葉ゴイ",5,36,54,4,24],
  ["lake-lantern-minnow","灯火メダカ",1,10,17,2,10],
  ["lake-sunset-crucian","夕焼けブナ",2,27,41,0,19],
  ["lake-glass-whiting","玻璃キス",1,17,26,2,15],
  ["lake-coral-bream","珊瑚ダイ",10,32,52,0,24],
  ["lake-echo-yamame","木霊ヤマメ",1,19,31,1,18],
  ["lake-moss-catfish","苔岩ナマズ",18,44,63,3,27],
  ["lake-rapid-dace","早瀬ハヤ",1,16,27,2,16],
  ["lake-brocade-yamame","錦ヤマメ",12,31,48,1,23],
  ["lake-azure-smelt","蒼星ワカサギ",1,14,24,2,16],
  ["lake-lapis-salmon","瑠璃サクラマス",25,41,62,1,27],
  ["lake-rainbow-ayu","虹ひれアユ",1,20,33,2,18],
  ["lake-silver-char","白銀イワナ",15,39,59,3,26],
  ["lake-eddy-mackerel","渦紋サバ",1,22,36,1,20],
  ["lake-gold-ring-sturgeon","金環チョウザメ",35,48,68,3,31],
  ["lake-moon-dace","月影ウグイ",1,21,34,1,20],
  ["lake-scale-carp","竜鱗ゴイ",45,46,66,4,30],
  ["lake-haze-bitterling","花霞タナゴ",30,21,30,0,32,1,0,0,0,1],
  ["lake-starlit-nishiki","星灯ニシキ",50,52,78,4,40,0,1,3,0,4],
  ["lake-pearl-bream","真珠ダイ",55,40,63,0,40,0,1,0,0,2],
  ["lake-mist-catfish","霧隠れナマズ",65,57,82,3,40,0,2,0,1,4],
  ["lake-maple-yamame","紅葉ヤマメ",40,28,43,1,32,1,2,2,0,2],
  ["lake-ice-salmon","氷晶サクラマス",70,54,74,1,40,0,3,1,3,3],
  ["lake-sky-ayu","天虹アユ",60,24,36,2,32,1,0,1,0,1],
  ["lake-thunder-sturgeon","雷紋チョウザメ",80,72,96,3,40,0,1,2,2,3],
  ["lake-dawn-carp","暁竜ゴイ",85,55,79,4,40,0,3,0,1,4],
].map(([speciesId,name,level,lo,hi,body,exp,school,season,time,weather,bait],id)=>{
  const rare=id>=24;
  const region=rare?id-24:id>=6?Math.floor((id-6)/2):id===5?8:null;
  return {id,speciesId,name,level,lo,hi,body,exp,region,rare,season,time,weather,bait,
    school:rare?Boolean(school):id>=6?id%2===0:id===0||id===2};
});
// Never reuse a river key: the two journals are counted independently by
// progressV2. Append only, since specimens and casts store numeric IDs.
const migrations=[
  ["perch","スズキ",2,1,27,72,1,21,false],
  ["bream","マダイ",3,2,22,85,0,23,false],
  ["amberjack","ブリ",4,4,53,120,1,26,false],
  ["koi","ニシキゴイ",5,0,28,82,4,25,false],
  ["marlin","カジキ",6,5,110,320,2,28,false],
  ["pale-chub","オイカワ",7,1,7.5,19.5,2,12,true],
  ["ayu","アユ",10,6,10,32,2,15,true],
  ["sculpin","カジカ",15,4,6.5,23.5,3,14,true],
  ["char","イワナ",20,6,18,63,3,22,false],
  ["arowana","紅龍アロワナ",25,0,38,94,4,26,false],
  ["cherry-salmon","サクラマス",30,6,32,89.5,1,26,false],
  ["giant-eel","オオウナギ",40,3,65,190,3,28,false],
  ["dorado","黄金ドラド",45,2,45,135,1,27,false],
  ["taimen","イトウ",50,3,70,180,1,28,false],
  ["arapaima","ピラルク",55,0,130,345,4,30,false],
  ["sturgeon","チョウザメ",60,7,125,330,3,30,false],
  ["giant-catfish","巨大ナマズ",70,3,100,300,3,31,false],
  ["storm-flyer","雷鳴のトビウオ",75,4,48,165,2,28,false],
  ["bluefin","クロマグロ",80,5,135,318,1,30,false],
  ["moon-ray","月影のエイ",85,8,160,415,0,31,false],
  ["oarfish","リュウグウノツカイ",90,7,350,735,3,31,false],
  ["star-sovereign","星冠のヌシ",99,8,560,940,4,32,false],
];
for(const [riverId,name,level,region,lo,hi,body,exp,school] of migrations){
  species.push({id:species.length,speciesId:"lake-"+riverId,riverId,name,level,region,
    lo,hi,body,exp,school,migrant:true,rare:false});
}
const byId=new Map(species.map(type=>[type.speciesId,type]));
const validLakeSpecies=speciesId=>byId.has(speciesId);

const catThresholds=Array.from({length:99},(_,i)=>Math.round(10*i+2020*(i/98)**2));
const catLevel=exp=>catThresholds.findLastIndex(t=>exp>=t)+1;
const catForm=exp=>exp>=catThresholds[29]?2:exp>=catThresholds[9]?1:0;

function stars(index,lengthMm){
  if(index===5)return 5;
  const {lo,hi,school}=species[index];
  return hi<=30||school&&lengthMm<240?1:lo>=46||lengthMm>=610?4:lo>=35||lengthMm>=410?3:2;
}
// Keep the original settlement for a line already in the water at cutover.
function legacyReward(index,lengthMm){
  return [0,6,12,24,40,70][stars(index,lengthMm)]+(species[index].rare?8:0);
}
function reward(index,lengthMm){
  return [0,1,2,4,6,8][stars(index,lengthMm)]+Number(species[index].rare);
}
function feedPoints(index,lengthMm,exp,version){
  const points=species[index].exp+Math.min(5,Math.floor(lengthMm/100));
  // Already caught fish keep their feeding value, including tank residents.
  if(version===undefined)return points;
  // Preserve the first meal's ear-signal tutorial. EXP never resets with form.
  return exp===0?catThresholds[1]:Math.max(2,Math.round(points/7));
}
function value(index,lengthMm){
  if(species[index].migrant)return Math.round(20+Math.min(180,(lengthMm/10)*.6));
  // Keep the same rounding as the displayed quote in creel.js.
  return index===5?0:Math.round((10+1.2*(lengthMm/10))*(species[index].rare?3:index>=6?1.25:1));
}

function forecast(region,conditions,canFish){
  return sky.forecast(region,species[24+region],conditions,canFish,species).ids;
}

const fromLand={pier:[35,20,31,10,4],shore:[36,13,35,12,4],island:[9,24,18,31,18]};
const fromBoat=[
  [34,19,23,11,13],[12,32,18,25,13],[12,24,37,10,17],
  [9,34,10,36,11],[5,29,42,15,9],[4,34,8,30,24],
  [4,37,16,30,13],[3,32,11,17,37],[12,32,18,25,13],
];
function choose(order,level,catLv,journal,roll,requireState,worn=[]){
  const region=regions.indexOf(order.habitat);
  const canFish=id=>level>=species[id].level||journal[species[id].speciesId]?.count>0;
  const {target,kind}=order;
  if(target===5){
    requireState(order.habitat===regions[8]&&kind==="boat"&&level>=90,"竜の淵の船上で、釣りLv.90から挑戦できます。");
    return {species:5,goldenBonus:false};
  }
  const {ids:visible,guest,chance,migrants}=sky.forecast(region,species[24+region],order,canFish,species);
  if(target!==null){
    requireState(visible.includes(target)&&canFish(target),"この魚影は現在の釣り場にいません。");
    return {species:target,goldenBonus:false};
  }
  // Special bait replaces paste for this blind cast. It never changes the
  // shared sightings, unlocks a fish, or stacks with a shop bait.
  const lure=order.specialBait;
  if(lure==="rare")requireState(chance>0,guest.name+"は釣りLv."+guest.level+"から狙えます。");
  const guestChance=lure==="rare"?Math.min(60,chance+15):chance;
  if(guestChance&&roll(100)<guestChance)return {species:guest.id,goldenBonus:false};
  if(migrants.length&&roll(100)<20){
    const pool=worn.includes("seeker-compass")?
      migrants.flatMap(id=>journal[species[id].speciesId]?.count?[id]:[id,id,id,id]):migrants;
    return {species:pool[roll(pool.length)],goldenBonus:false};
  }
  const weights=(fromLand[kind]||fromBoat[region]).map((w,i)=>canFish(i)?w:0);
  const total=weights.reduce((a,b)=>a+b,0);
  let ticket=roll(total);
  let index=weights.findIndex(w=>(ticket-=w)<0);
  const residents=visible.filter(i=>i>=6&&!species[i].rare&&!species[i].migrant);
  if(residents.length&&roll(100)<32)index=residents[roll(100)<64?0:residents.length-1];
  const goldenBonus=catLv>=50&&index!==4&&weights[4]>0&&roll(total)<weights[4];
  const extra=(lure==="gold"?10:0)+(worn.includes("koi-necklace")?5:0);
  // Only the cat's own intervention can boost the LR accessory rate.
  if(goldenBonus||(extra&&weights[4]>0&&index!==4&&roll(100)<extra))index=4;
  return {species:index,goldenBonus};
}
module.exports={regions,species,validLakeSpecies,catLevel,catForm,stars,reward,legacyReward,feedPoints,value,forecast,choose};
