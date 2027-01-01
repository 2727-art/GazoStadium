"use strict";

const {randomInt}=require("node:crypto");
const {creditLakeCatch,progressView}=require("./quest-fishing-progress");
const {newYearView}=require("./quest-new-year");
const {species,regions,validLakeSpecies,catLevel,catForm,choose,reward,legacyReward,feedPoints,value}=require("./quest-lake-species");
const sky=require("./quest-lake-sky");
const {supportFor,rods,landed}=require("./quest-lake-fight");
const {ACCESSORIES,rollAccessory,rollLakeAccessory}=require("./quest-engine/accessories.mjs");
const {BAITS,BAIT_PACK}=require("./quest-engine/tackle.mjs");
const {checkBaitLevel}=require("./quest-tackle");
const {addAccessory}=require("./quest-accessory-inventory");
const {paySale,validPayDay}=require("./quest-lake-buyback");

const baits=[null,"flower","shrimp","silver","glow"];
const guildBait=key=>typeof key==="string"&&Object.hasOwn(BAITS,key);
const baitName=c=>c.specialBait?"guild-"+c.specialBait:c.species===5?"dragon":baits[c.bait]??"paste";
const prices=[0,6,10,14,18];
const locations={bag:200,tank:6,gallery0:12,gallery1:6,gallery2:6};
const kinds=["boat","pier","shore","island"];
const directions=["left","right"];
const castLifetime=180000;
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{16,64}$/.test(v);
const int=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const rod=v=>typeof v==="string"&&Object.hasOwn(rods,v);
// The guild sells cumulative ranks. Lake level unlocks never revoke a purchase.
const ranks=Object.keys(rods);
const usableRod=(key,level,rank)=>rod(key)&&int(rank,0,ranks.length-1)&&
  (rods[key].level<=level||ranks.indexOf(key)<=rank);
const location=v=>typeof v==="string"&&Object.hasOwn(locations,v);
const climate=v=>int(v.season,0,3)&&int(v.time,0,3)&&int(v.weather,0,4)&&
  (v.weather!==3||v.season===3)&&int(v.bait,0,4);

const fields={
  castLake:["habitat","kind","season","time","weather","bait","target"],
  reelLake:["castId","direction","trace"],
  buyLakeBait:["bait","quantity","expectedCost"],
  sellLakeFish:["fishIds","expectedPrice"],
  feedCat:["fishId","shared"],
  moveLakeFish:["fishId","source","destination"],
  equipRod:["rod"],
  upgradeRod:["rod","expectedCost","level"],
};
const LAKE_ACTIONS=new Set(Object.keys(fields));
function parseLake(data,invalid){
  const action=data.action;
  if(!LAKE_ACTIONS.has(action))invalid();
  // Keep historical G orders byte-for-byte identical for receipt replay.
  const pay=action==="sellLakeFish"&&data.currency==="pay";
  const special=action==="castLake"&&Object.hasOwn(data,"specialBait");
  const keys=pay?[...fields[action],"currency","expectedRate","expectedRemainder"]:
    special?[...fields[action],"specialBait"]:fields[action];
  const daily=pay&&(Object.hasOwn(data,"expectedDay")||Object.hasOwn(data,"expectedSold"));
  if(daily)keys.push("expectedDay","expectedSold");
  if(Object.keys(data).some(k=>!["action","requestId","expectedUid","fishingVersion",...keys].includes(k)))invalid();
  const order={action};
  for(const key of keys)order[key]=data[key];
  switch(action){
    case "castLake":
      if(special&&(!guildBait(order.specialBait)||order.bait!==0||order.target!==null))invalid();
      if(!climate(order)||!regions.includes(order.habitat)||!kinds.includes(order.kind)||
         !(order.target===null||int(order.target,0,species.length-1)))invalid();
      break;
    case "reelLake":
      if(!id(order.castId)||!(directions.includes(order.direction)||order.direction==="miss"))invalid();
      if(order.trace===undefined)order.trace=[];
      if(!Array.isArray(order.trace)||order.trace.length>16000||
        (order.direction==="miss"&&order.trace.length>0))invalid();
      for(const dt of order.trace)if(!Number.isFinite(dt)||dt===0||Math.abs(dt)>.125)invalid();
      break;
    case "buyLakeBait":
      if(!int(order.bait,1,4)||!int(order.quantity,1,999)||!int(order.expectedCost,1))invalid();
      break;
    case "sellLakeFish":
      if(!Array.isArray(order.fishIds)||!int(order.fishIds.length,1,locations.bag)||
         !order.fishIds.every(id)||new Set(order.fishIds).size!==order.fishIds.length||
         !int(order.expectedPrice,pay?0:1))invalid();
      if(pay&&(!int(order.expectedRate,1,100)||!int(order.expectedRemainder,0,99)))invalid();
      if(daily&&(!validPayDay(order.expectedDay)||!int(order.expectedSold)))invalid();
      break;
    case "feedCat":
      if(!id(order.fishId)||typeof order.shared!=="boolean")invalid();
      break;
    case "moveLakeFish":
      if(!id(order.fishId)||!location(order.source)||!location(order.destination)||order.destination===order.source)invalid();
      break;
    case "upgradeRod":
      if(!int(order.expectedCost,1)||!int(order.level,0,2)||!rod(order.rod))invalid();
      break;
    case "equipRod":
      if(!rod(order.rod))invalid();
      break;
  }
  return order;
}

function validRoll(v){
  if(!v||!int(v.species,0,species.length-1)||!id(v.id)||!int(v.seed,0,2147483647)||
    (v.specialBait!==undefined&&(!guildBait(v.specialBait)||v.species===5||v.bait!==0))||
    (v.rewardVersion!==undefined&&v.rewardVersion!==2)||
    !regions.includes(v.habitatId)||!kinds.includes(v.kind)||!climate(v))return false;
  const t=species[v.species];
  // Weather and bait influence odds, not the validity of a saved catch.
  return int(v.lengthMm,t.lo*10,t.hi*10)&&(t.region===null||regions[t.region]===v.habitatId);
}
function validLakeFish(item){
  if(!validRoll(item)||item.species===5)return false;
  const t=species[item.species];
  return item.origin==="lake-v2"&&item.ruleset==="lake-v2"&&item.speciesId===t.speciesId&&
    item.name===t.name&&int(item.caughtAt)&&location(item.location)&&item.price===value(t.id,item.lengthMm)&&
    (item.healingRank===undefined||["R","SR","SSR","LR"].includes(item.healingRank))&&
    (item.gearId===undefined||["marlin-sword","pearl-shield"].includes(item.gearId));
}
function validLakeCast(c){
  if(!validRoll(c)||c.ruleset!=="lake-v2"||!directions.includes(c.direction)||
     (c.lootVersion!==undefined&&c.lootVersion!==1)||
     (c.specialBait!==undefined&&(c.lootVersion!==1||c.level<BAITS[c.specialBait].minLevel||
       (c.specialBait==="gold"&&c.level<species[4].level)))||
     !int(c.startedAt)||!int(c.endsAt)||c.endsAt!==c.startedAt+castLifetime||
     !int(c.level,1,99)||!int(c.catLevel,1,99)||!usableRod(c.rod,c.level,c.guildRod??0)||!int(c.rodLevel,0,3)||
     c.speciesId!==species[c.species].speciesId||c.baitId!==baitName(c)||c.baitCount!==Number(c.bait!==0||!!c.specialBait)||
     typeof c.goldenBonus!=="boolean"||(c.goldenBonus&&(c.species!==4||c.catLevel<50))||
     (c.species===5&&(c.kind!=="boat"||c.bait!==0||c.level<90)))return false;
  const s=c.support;
  return [c.weaponId,c.shieldId].every(v=>v===null||typeof v==="string"&&/^[A-Za-z0-9_-]{1,112}$/.test(v))&&
    !!s&&Number.isFinite(s.reel)&&s.reel>=0&&s.reel<=5&&Number.isFinite(s.load)&&s.load>=0&&s.load<=15&&
    [0,10].includes(s.large)&&[0,10].includes(s.dragon);
}
const current=(f,place)=>f.fish.reduce((n,item)=>n+Number((item.location??"bag")===place),0);
function castLake(state,order,{requestId,receivedAt,now,roll=randomInt,skyAt=sky.current},requireState){
  const f=state.fishing,lake=f.lake;
  requireState(!lake.cast||receivedAt>lake.cast.endsAt,"前の一投が終わるまでお待ちください。");
  const {level,lifetimeCatches}=progressView(f);
  requireState(int(lifetimeCatches+1),"これ以上は釣果を記録できません。");
  requireState(order.target===5||current(f,"bag")<locations.bag,"魚籠がいっぱいです。");
  const guildRod=f.tackle?.rod??0,catLv=catLevel(lake.companion.exp);
  requireState(usableRod(lake.rod,level,guildRod),"装備中の釣竿を確認してください。");
  // Never accept a client clock. A retry keeps the original receipt and
  // the same server timestamp even if the next half hour has begun.
  const conditions=skyAt(receivedAt);
  const {habitat,kind}=order,{season,time,weather}=conditions;
  // The dragon lure, like plain paste, costs no consumable bait.
  const bait=order.target===5?0:order.bait,key=baits[bait];
  requireState(!key||lake.baits[key]>0,"選択した餌が足りません。");
  const {specialBait}=order,worn=state.equippedAccessories??[];
  if(specialBait!==undefined){
    requireState(guildBait(specialBait)&&order.bait===0&&order.target===null,"特殊餌は魚影を指定しない一投に使えます。");
    checkBaitLevel(specialBait,level,requireState);
    if(specialBait==="gold")requireState(level>=species[4].level,"大水域で黄金の餌を使えるのは釣りLv.8からです。");
    if(specialBait==="dragon")requireState(!lake.dragonOffer,"海竜の気配があります。街に戻ると挑戦できます。");
    requireState(int(f.tackle?.bait?.[specialBait],1),"選んだ特殊餌がありません。街のギルドで交換できます。");
  }
  const choice=choose({...order,...conditions},level,catLv,f.journal,roll,requireState,worn);
  const t=species[choice.species];
  const length=()=>t.lo*10+roll((t.hi-t.lo)*10+1);
  let lengthMm=length();
  if(specialBait==="giant")lengthMm=Math.max(lengthMm,length());
  if(t.id!==5&&worn.includes("whale-ring"))lengthMm=Math.max(lengthMm,length());
  const cast={id:requestId,ruleset:"lake-v2",rewardVersion:2,lootVersion:1,habitatId:habitat,kind,season,time,weather,bait,
    ...(specialBait?{specialBait}:{}),baitId:baitName({species:t.id,bait,specialBait}),
    baitCount:Number(!!key||!!specialBait),speciesId:t.speciesId,
    ...choice,lengthMm,seed:roll(2147483648),direction:directions[roll(2)],
    weaponId:state.equipped.weapon,shieldId:state.equipped.shield,
    startedAt:now,endsAt:now+castLifetime,level,catLevel:catLv,rod:lake.rod,guildRod,
    rodLevel:lake.upgrades[lake.rod]??0,support:supportFor(state)};
  requireState(validLakeCast(cast),"釣りの条件を確認してください。");
  if(key)lake.baits[key]--;
  if(specialBait)f.tackle.bait[specialBait]--;
  lake.cast=cast;
  return {event:{type:"lakeCast",castId:cast.id}};
}

// A cast retains the loot table in effect when the bait was spent. The
// design IDs are shared with existing items, including enhanced gear.
function prize({level,lootVersion},roll){
  const current=lootVersion===1;
  if(level<(current?20:3))return null;
  const ticket=roll(current?10000:300000);
  if(ticket<2)return "pearl-shield";
  if(level>=(current?40:5)&&ticket===2)return "marlin-sword";
  return null;
}
function healing(level,roll){
  let ticket=roll(1000);
  for(const [threshold,rank,count] of [[1,"R",20],[20,"SR",7],[50,"SSR",2],[80,"LR",1]]){
    if(level<threshold)break;
    if(ticket<count)return rank;
    ticket-=count;
  }
  return null;
}

function reelLake(state,order,{receivedAt,now,roll=randomInt,bossTicket},requireState){
  const f=state.fishing,lake=f.lake,c=lake.cast;
  requireState(validLakeCast(c)&&order.castId===c.id,"この一投はすでに終了しています。");
  const seconds=order.trace.reduce((n,dt)=>n+Math.abs(dt),0);
  let miss;
  if(order.direction==="miss")miss="released";
  else if(receivedAt>c.endsAt)miss="late";
  else if(receivedAt-c.startedAt<1000+seconds*1000)miss="early";
  else if(order.direction===c.direction)miss="wrong";
  else if(!landed(c,order.trace))miss="escaped";
  if(miss){
    delete lake.cast;
    return {event:{type:"lakeMiss",reason:miss}};
  }

  const t=species[c.species],legendary=t.id===5,old=f.journal[t.speciesId];
  const count=(old?.count??0)+1;
  requireState(int(progressView(f).lifetimeCatches+1)&&int(count)&&(!legendary||int((lake.legendCount??0)+1)),"これ以上は釣果を記録できません。");
  requireState(legendary||current(f,"bag")<locations.bag,"魚籠がいっぱいです。");
  requireState(!f.fish.some(item=>item.id===c.id),"この個体はすでに記録されています。");
  const gearId=prize(c,roll);
  const {id,lengthMm,seed,habitatId,kind,season,time,weather,bait}=c;
  const fish={id,species:t.id,speciesId:t.speciesId,name:t.name,lengthMm,seed,habitatId,kind,
    season,time,weather,bait,caughtAt:now,origin:"lake-v2",ruleset:"lake-v2"};
  if(c.specialBait)fish.specialBait=c.specialBait;
  if(gearId){
    requireState(!state.gear.some(g=>g.id==="angler-"+id),"この装備は記録済みです。");
    fish.gearId=gearId;
  }
  if(legendary){
    fish.seconds=Math.round(seconds*10)/10;
  }else{
    if(c.rewardVersion===2)fish.rewardVersion=2;
    fish.location="bag";
    fish.price=value(t.id,lengthMm);
    const rank=healing(c.level,roll);
    if(rank)fish.healingRank=rank;
    requireState(validLakeFish(fish),"釣果を確認してください。");
  }

  // Sheltered banks, deep basins and rapids use the existing three loot
  // tables. An accessory is an inventory reward, not part of a saleable fish.
  const spot=[0,0,0,1,2,1,2,2,1][regions.indexOf(habitatId)];
  const accessoryId=c.lootVersion===1?rollLakeAccessory(roll,spot,c.level,c.goldenBonus):rollAccessory(roll,spot,c.goldenBonus);
  const loot={};
  if(accessoryId){
    addAccessory(state.accessories??={},accessoryId,1,requireState);
    loot.accessoryId=accessoryId;
    loot.accessoryName=ACCESSORIES[accessoryId].name;
  }
  // Never replace a pending offer. Existing record holders also get one
  // invitation from their next eligible landing under the new rules.
  const guaranteed=legendary&&c.lootVersion===1&&!lake.legendInvited;
  const tickets=(state.leviathan?.wins?1:4)*(c.specialBait==="dragon"?3:1);
  if(c.level>=50&&!lake.dragonOffer&&(guaranteed||(bossTicket??roll(12000))<tickets)){
    if(guaranteed){
      // Grant the pack at landing, even if the player declines the battle.
      // Never replace the rod, upgrades or the other guild portions.
      const tackle=f.tackle??={},stock=tackle.bait??={};
      const held=stock.rare??0;
      const gift=Math.min(BAIT_PACK,Number.MAX_SAFE_INTEGER-held);
      if(gift>0){
        stock.rare=held+gift;
        loot.rareBaitGift=gift;
      }
      lake.legendInvited=true;
    }
    lake.dragonOffer=c.id;
    loot.dragonOffer=true;
  }
  const rate=c.rewardVersion===2?reward:legacyReward;
  let xp=rate(t.id,lengthMm);
  const fortune=newYearView(state.newYear,now??receivedAt)?.rank;
  if(fortune==="fish" || fortune==="super"){
    // Lake XP is integral. Carry the half point between odd rewards without
    // modifying the original river ledger, catch count or cat experience.
    const halves=xp+(lake.newYearHalfXp===true?1:0);
    if(halves%2)lake.newYearHalfXp=true;
    else delete lake.newYearHalfXp;
    xp=Math.min(100,xp+Math.floor(halves/2));
  }
  const exp=creditLakeCatch(f,xp);
  delete lake.cast;
  f.journal[t.speciesId]={...old,species:t.id,count,maxLengthMm:Math.max(old?.maxLengthMm??0,lengthMm)};
  if(gearId)state.gear.push({id:"angler-"+id,gearId,level:0});
  if(legendary){
    lake.legendCount=(lake.legendCount??0)+1;
    lake.legend=fish;
    return {event:{type:"lakeLegend",legend:fish,gearId,exp,...loot}};
  }
  if(!f.best||lengthMm>f.best.lengthMm)f.best={...fish};
  f.fish.push(fish);
  return {event:{type:"lakeCatch",fish,gearId,exp,...loot}};
}

function applyLake(state,order,context,requireState){
  const {action}=order,f=state.fishing,lake=f.lake;
  requireState(f.schemaVersion===2&&lake?.boat&&lake.companion&&!state.run&&
    (lake.away===true||action==="sellLakeFish"),"ボートとなかまの猫をそろえて出航してください。");
  if(action==="castLake")return castLake(state,order,context,requireState);
  if(action==="reelLake")return reelLake(state,order,context,requireState);
  if(action==="buyLakeBait"){
    const {quantity,bait}=order,key=baits[bait],price=prices[bait]*quantity;
    const total=(lake.baits[key]??0)+quantity;
    requireState(price===order.expectedCost&&price<=lake.coins&&total<=999,"餌の価格、所持数、残高を確認してください。");
    lake.baits[key]=total;
    lake.coins-=price;
    return {event:{type:"lakeBait",bait,quantity,price}};
  }
  if(action==="upgradeRod"||action==="equipRod"){
    const key=order.rod,spec=rods[key];
    requireState(!lake.cast,"一投を終えてから釣竿を変更できます。");
    requireState(usableRod(key,progressView(f).level,f.tackle?.rod??0),"まだ使えない釣竿です。");
    if(action==="equipRod"){
      lake.rod=key;
      return {event:{type:"rodEquipped",rod:key}};
    }
    const level=lake.upgrades[key]??0,price=spec.cost*(level+1);
    requireState(order.level===level&&level<3&&order.expectedCost===price&&lake.coins>=price,
      "強化段階、価格、残高を確認してください。");
    lake.upgrades[key]=level+1;
    lake.coins-=price;
    return {event:{type:"rodUpgraded",rod:key,level:level+1,price}};
  }
  if(action==="sellLakeFish"){
    const ids=new Set(order.fishIds),chosen=f.fish.filter(item=>ids.has(item.id));
    requireState(chosen.length===ids.size&&chosen.every(item=>validLakeFish(item)&&item.location==="bag"&&!item.reserved),
      "選んだ湖の魚を魚籠で確認してください。");
    let result;
    if(order.currency==="pay"){
      result=paySale(f,order,requireState,context);
    }else{
      const price=chosen.reduce((sum,fish)=>sum+value(fish.species,fish.lengthMm),0);
      requireState(order.expectedPrice===price&&int(lake.coins+price),"買取金額をもう一度お確かめください。");
      lake.coins+=price;
      result={event:{type:"lakeSale",price,fishIds:order.fishIds}};
    }
    f.fish=f.fish.filter(item=>!ids.has(item.id));
    return result;
  }
  const i=f.fish.findIndex(item=>item.id===order.fishId);
  const fish=f.fish[i];
  requireState(validLakeFish(fish),"この湖の魚が見つかりません。");
  if(action==="moveLakeFish"){
    const {source,destination}=order;
    requireState(fish.location===source,"魚の現在地が変わりました。");
    const reserved=destination==="bag"&&lake.cast&&lake.cast.species!==5?1:0;
    requireState(current(f,destination)+reserved<locations[destination],"移動先に空きがありません。");
    fish.location=destination;
    return {event:{type:"lakeMove",fishId:fish.id,source,destination}};
  }
  requireState(action==="feedCat"&&fish.location==="bag","魚籠の魚を選び直してください。");
  const cat=lake.companion,meals=(lake.meals??0)+1;
  requireState(int(meals)&&(order.shared||cat.exp<3000),"なかまの成長記録を確認してください。");
  const points=feedPoints(fish.species,fish.lengthMm,cat.exp,fish.rewardVersion);
  const gain=Math.min(points,3000-cat.exp);
  f.fish.splice(i,1);
  cat.exp+=gain;
  if(cat.auto!==false)cat.selectedForm=catForm(cat.exp);
  lake.meals=meals;
  return {event:{type:"catMeal",fish,shared:order.shared,gain}};
}

module.exports={LAKE_ACTIONS,parseLake,applyLake,validLakeFish,validLakeCast,validLakeSpecies,catForm};
