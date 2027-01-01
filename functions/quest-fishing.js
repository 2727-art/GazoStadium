"use strict";

const {randomInt} = require("node:crypto");
const {progressView,creditRiverCatch}=require("./quest-fishing-progress");
const {validLakeFish}=require("./quest-lake");
const {species:lakeSpecies,regions}=require("./quest-lake-species");
const {buybackView}=require("./quest-lake-buyback");
const silhouettes=require("./quest-fish-silhouettes");
const {isGoldenWater}=require("./quest-engine/river-event.mjs");
const {makeFight,simulateFight,MAX_INPUTS}=require("./quest-engine/river-fight.mjs");
const {RODS,BAITS,rodStats}=require("./quest-engine/tackle.mjs");
const {tackleView,parseExchange,checkBaitLevel,applyExchange}=require("./quest-tackle");
const {activeShrinePrayer}=require("./quest-shrine");
const {newYearView}=require("./quest-new-year");
const {rollAccessory,campfireBatchLimit,GRILL_CHARM_BATCH_LIMIT}=require("./quest-engine/accessories.mjs");
const {addAccessory}=require("./quest-accessory-inventory");
const FISHING_ACTIONS = new Set(["exchangeTackle","setFishingTarget","buyBait","castLine","reelLine","landFish","sellFish","sellFishBatch","setFishReserved","cookFish","cookFishBatch","eatMeal","eatFish"]);
const baitUnit=1, baitPack=5, baitBulkPack=50;
const baitPrices={baitUnit,baitPack,bait:baitUnit*baitPack,baitBulkPack,baitBulk:baitUnit*baitBulkPack};
const STARTING_THRESHOLDS = [0,5,20,60,150,350,800];
const MAX_LEVEL = 99;
const MASTERY_XP = 600 * 90;
function buildLevelThresholds() {
  const thresholds=[...STARTING_THRESHOLDS];
  const start=thresholds.at(-1), steps=MAX_LEVEL-thresholds.length;
  const initialGap=start-thresholds.at(-2);
  const extra=MASTERY_XP-start-initialGap*steps;
  // Continue with the old Lv.6 → 7 cost, then increase the cost of each level linearly.
  for(let step=1;step<=steps;step++) {
    const increase=Math.round(extra*step*(step-1)/(steps*(steps-1)));
    thresholds.push(start+initialGap*step+increase);
  }
  return thresholds;
}
const XP_THRESHOLDS = buildLevelThresholds();
const BASKET_CAPACITY = 200;
const BITE_WINDOW = 1500;
const HARVEST_WINDOW_BONUS = 200;
// Account for the one-way trip from a player's visible decision to the callable.
const NETWORK_GRACE = 300;
const WIND_START_GRACE = 5000;
// Use the species' unlock level, so the same catch always makes the same meal.
const cookingTiers = [
  {rank:"R",level:1,healHp:6},
  {rank:"SR",level:20,healHp:15},
  {rank:"SSR",level:50,healHp:35},
  {rank:"LR",level:80,healHp:70},
];
const byRank=new Map(cookingTiers.map(tier=>[tier.rank,tier]));
const species = [
  {id:"minnow",name:"メダカ",level:1,weight:52,min:18,max:45},
  {id:"goby",name:"ハゼ",level:1,weight:42,min:54,max:180},
  {id:"perch",name:"スズキ",level:2,weight:14,min:270,max:720,trophyMm:900,trophyPrice:2},
  {id:"bream",name:"マダイ",level:3,weight:10,min:220,max:850,trophyMm:980,trophyPrice:3},
  {id:"amberjack",name:"ブリ",level:4,weight:7,min:530,max:1200,trophyMm:1300,trophyPrice:5},
  {id:"koi",name:"ニシキゴイ",exclusiveSpot:1,level:5,weight:8,min:280,max:820,trophyMm:800,trophyPrice:4},
  {id:"marlin",name:"カジキ",level:6,weight:3,min:1100,max:3200,basePrice:3,trophyMm:2500,trophyPrice:12},
  {id:"pale-chub",name:"オイカワ",exclusiveSpot:2,level:7,weight:8,min:75,max:195,trophyMm:180,trophyPrice:3},
  {id:"ayu",name:"アユ",level:10,weight:8,min:100,max:320,trophyMm:300,trophyPrice:4},
  {id:"sculpin",name:"カジカ",exclusiveSpot:2,level:15,weight:5,min:65,max:235,trophyMm:220,trophyPrice:5},
  {id:"char",name:"イワナ",level:20,weight:7,min:180,max:630,trophyMm:600,trophyPrice:6},
  {id:"arowana",name:"紅龍アロワナ",exclusiveSpot:1,level:25,weight:5,min:380,max:940,basePrice:2,trophyMm:900,trophyPrice:8},
  {id:"cherry-salmon",name:"サクラマス",level:30,weight:5,min:320,max:895,basePrice:2,trophyMm:850,trophyPrice:10},
  {id:"giant-eel",name:"オオウナギ",level:40,weight:4,min:650,max:1900,basePrice:2,trophyMm:1800,trophyPrice:18},
  {id:"dorado",name:"黄金ドラド",exclusiveSpot:2,level:45,weight:2,min:450,max:1350,basePrice:3,trophyMm:1280,trophyPrice:22},
  {id:"taimen",name:"イトウ",level:50,weight:3,min:700,max:1800,basePrice:3,trophyMm:1700,trophyPrice:28},
  {id:"arapaima",name:"ピラルク",exclusiveSpot:1,level:55,weight:2,min:1300,max:3450,basePrice:4,trophyMm:3300,trophyPrice:36},
  {id:"sturgeon",name:"チョウザメ",level:60,weight:2,min:1250,max:3300,basePrice:4,trophyMm:3100,trophyPrice:45},
  {id:"giant-catfish",name:"巨大ナマズ",level:70,weight:2,min:1000,max:3000,basePrice:5,trophyMm:2800,trophyPrice:70},
  {id:"storm-flyer",name:"雷鳴のトビウオ",exclusiveSpot:2,level:75,weight:1,min:480,max:1650,basePrice:6,trophyMm:1580,trophyPrice:90},
  {id:"bluefin",name:"クロマグロ",level:80,weight:1,min:1350,max:3180,basePrice:8,trophyMm:3000,trophyPrice:120},
  {id:"moon-ray",name:"月影のエイ",exclusiveSpot:1,level:85,weight:1,min:1600,max:4150,basePrice:10,trophyMm:4000,trophyPrice:150},
  {id:"oarfish",name:"リュウグウノツカイ",level:90,weight:1,min:3500,max:7350,basePrice:12,trophyMm:7000,trophyPrice:220},
  {id:"star-sovereign",name:"星冠のヌシ",level:99,weight:1,min:5600,max:9400,basePrice:20,trophyMm:9000,trophyPrice:400},
];
// Keep the original catalogue for legacy saves, outstanding casts and
// reappraising old trophies. The new town pool never mutates that catalogue.
const goldMinnow={id:"gold-minnow",name:"黄金メダカ",level:1,min:24,max:45,basePrice:3};
const bySpecies=new Map([...species,goldMinnow].map(fish=>[fish.id,fish]));
const commonTownFish=species.filter(f=>f.id==="minnow"||f.id==="goby");
const isCommonTownFish=id=>commonTownFish.some(f=>f.id===id);
const riverSpeciesName=id=>bySpecies.get(id)?.name;
const inBag=fish=>fish.location===undefined||fish.location==="bag";
function isRiverFish(fish){
  return bySpecies.has(fish.speciesId)&&inBag(fish)&&
    (fish.habitatId===undefined||fish.habitatId==="river")&&
    (fish.origin===undefined?fish.ruleset===undefined:fish.origin==="river-v1"?
      (fish.ruleset===undefined||fish.ruleset==="river-v1"):
      fish.origin==="river-v2"&&fish.ruleset==="river-v2"&&fish.location==="bag"&&fish.habitatId==="river");
}
function validRiverCast(fishing){
  const c=fishing.cast;
  if(!c)return false;
  if(c.townPool!==undefined&&(c.townPool!==true||fishing.schemaVersion!==2))return false;
  if(c.spot!==undefined && (!Number.isInteger(c.spot)||c.spot<0||c.spot>2))return false;
  if(c.specialBait!==undefined && (!Object.hasOwn(BAITS,c.specialBait)||
      !Number.isSafeInteger(fishing.tackle?.bait?.[c.specialBait])))return false;
  if(c.fight){
    const fight=c.fight,fish=fight.fish;
    if(!fish||!bySpecies.has(fish.speciesId)||!Number.isSafeInteger(fish.lengthMm)||fish.lengthMm<1||
      !Array.isArray(fight.runs)||!fight.runs.every(Number.isSafeInteger)||!Number.isFinite(fight.power)||
      !Number.isSafeInteger(fight.durationMs)||fight.durationMs<=0||!Number.isSafeInteger(fight.startedAt)||
      c.spot===undefined||fight.spot!==c.spot||fight.expiresAt!==c.endsAt)return false;
  }
  return fishing.schemaVersion===2 ?
    c.kind==="river"&&c.ruleset==="river-v2"&&c.spot!==undefined&&c.baitId===(c.specialBait??"basic")&&c.baitCount===1:
    fishing.schemaVersion===undefined&&c.kind===undefined&&c.ruleset===undefined&&c.baitId===undefined&&c.baitCount===undefined;
}
const speciesGuide=species.map(({id:speciesId,name,level,exclusiveSpot,basePrice=1,trophyMm=null,trophyPrice=null})=>({
  speciesId,name,level,basePrice,trophyMm,trophyPrice,...(exclusiveSpot!==undefined?{exclusiveSpot}:{}),
}));
const townGuide=[
  ...speciesGuide.map(f=>{
    const migrant=lakeSpecies.find(t=>t.riverId===f.speciesId);
    return migrant?{...f,town:false,lakeRegion:regions[migrant.region]}:{...f,town:true};
  }),
  {speciesId:goldMinnow.id,name:goldMinnow.name,level:1,town:true,basePrice:goldMinnow.basePrice,trophyMm:null,trophyPrice:null},
];
// Also reappraise old, unsold catches when they are shown or sold.
function appraise(fish) {
  if(fish.origin==="lake-v2")return fish;
  const type=bySpecies.get(fish.speciesId);
  const price=type?.trophyMm && fish.lengthMm>=type.trophyMm ? type.trophyPrice : type?.basePrice ?? 1;
  return fish.price===price ? fish : {...fish,price};
}
function cookingTier(fish) {
  const speciesLevel=bySpecies.get(fish.speciesId)?.level ?? 1;
  // Older baskets can contain a rare healing catch. Keep at least its former value.
  const level=Math.max(speciesLevel,byRank.get(fish.healingRank)?.level ?? 1);
  return cookingTiers.findLast(tier=>tier.level<=level);
}
function fishWithRecipe(fish) {
  const {rank,healHp}=cookingTier(fish);
  return {...appraise(fish),cookRank:rank,cookHp:healHp};
}
const requestPattern = /^[A-Za-z0-9_-]{16,64}$/;
const initialFishing = () => ({bait:3,xp:0,fish:[],best:null,cast:null,nextCastAt:0,journal:{}});
const levelFor = xp => XP_THRESHOLDS.findLastIndex(threshold=>xp>=threshold)+1;

function catchMilestone(lengthMm,previousLengthMm) {
  if (!previousLengthMm) return {type:"first"};
  if (lengthMm>previousLengthMm) return {type:"record",previousLengthMm};
  return null;
}

function recordJournalFish(journal,fish) {
  if (!fish || typeof fish.id!=="string" || !fish.id || !bySpecies.has(fish.speciesId) ||
      !Number.isSafeInteger(fish.lengthMm) || fish.lengthMm<1) return false;
  const previous=journal[fish.speciesId];
  journal[fish.speciesId]={
    count:(previous?.count ?? 0)+1,
    maxLengthMm:Math.max(previous?.maxLengthMm ?? 0,fish.lengthMm),
  };
  return true;
}

function initializeFishingJournal(fishing,sequence) {
  if (fishing.journal) return false;
  fishing.journal={};
  const knownIds=new Set();
  for (const fish of [...fishing.fish,fishing.best]) {
    if (fish && !knownIds.has(fish.id) && recordJournalFish(fishing.journal,fish)) knownIds.add(fish.id);
  }
  if (fishing.xp>0 || knownIds.size>0) {
    // Keep the original IDs until the old catch/sale receipts have been reconciled.
    fishing.journalMigration={throughSequence:sequence,knownIds:[...knownIds]};
  }
  return true;
}

function parseFishing(order,data,invalid,getFishingWater) {
  switch (order.action) {
    case "exchangeTackle":
      parseExchange(order,data,invalid);
      break;
    case "setFishingTarget":
      if(data.speciesId!==null && !bySpecies.has(data.speciesId))invalid();
      order.speciesId=data.speciesId;
      break;
    case "castLine":
      if(data.rod!==undefined) {
        if(!Number.isInteger(data.rod) || data.rod<0 || data.rod>=RODS.length)invalid();
        order.rod=data.rod;
      }
      if(data.specialBait!==undefined) {
        if(typeof data.specialBait!=="string" || !Object.hasOwn(BAITS,data.specialBait))invalid();
        order.specialBait=data.specialBait;
      }
      if (data.spot!==undefined) {
        if (!Number.isInteger(data.spot) || data.spot<0 || data.spot>2)invalid();
        order.spot=data.spot;
      }
      if (data.shore!==undefined) {
        if (!getFishingWater(data.shore))invalid();
        const {x,y,facing}=data.shore;
        order.shore={x,y,facing};
      }
      break;
    case "buyBait":
      order.quantity=data.quantity===undefined?baitPack:data.quantity;
      if (![1,baitPack,baitBulkPack].includes(order.quantity) || !Number.isSafeInteger(data.expectedCost))invalid();
      order.expectedCost=data.expectedCost;
      break;
    case "reelLine":
      if (typeof data.castId!=="string" || !requestPattern.test(data.castId) ||
          !["left","right","timeout"].includes(data.direction))invalid();
      order.castId=data.castId;order.direction=data.direction;
      break;
    case "landFish": {
      if (typeof data.castId!=="string" || !requestPattern.test(data.castId) ||
          (data.abandon!==undefined && typeof data.abandon!=="boolean"))invalid();
      order.castId=data.castId;
      if (data.abandon) {order.abandon=true;break;}
      const {inputs,elapsedMs}=data;
      if (!Number.isSafeInteger(elapsedMs) || elapsedMs<0 ||
          !Array.isArray(inputs) || inputs.length>MAX_INPUTS || (inputs.length && inputs[0]!==0))invalid();
      let previous=0;
      for (const ms of inputs) {
        if (!Number.isSafeInteger(ms) || ms<previous || ms>elapsedMs)invalid();
        previous=ms;
      }
      order.inputs=inputs;order.elapsedMs=elapsedMs;
      break;
    }
    case "cookFishBatch":
    case "sellFishBatch": {
      const ids=data.fishIds;
      const cooking=order.action==="cookFishBatch";
      if (!Array.isArray(ids) || ids.length<(cooking?2:1) || ids.length>(cooking?GRILL_CHARM_BATCH_LIMIT:BASKET_CAPACITY) ||
          ids.some(id=>typeof id!=="string" || !requestPattern.test(id)) || new Set(ids).size!==ids.length)invalid();
      order.fishIds=[...ids].sort();
      if(!cooking) {
        if(!Number.isSafeInteger(data.expectedPrice) || data.expectedPrice<1)invalid();
        order.expectedPrice=data.expectedPrice;
      }
      break;
    }
    case "eatMeal":
      if (!byRank.has(data.rank))invalid();
      order.rank=data.rank;
      break;
    case "cookFish":
    case "eatFish":
    case "sellFish":
    case "setFishReserved":
      if (typeof data.fishId!=="string" || !requestPattern.test(data.fishId))invalid();
      order.fishId=data.fishId;
      if (order.action==="setFishReserved") {
        if (typeof data.reserved!=="boolean")invalid();
        order.reserved=data.reserved;
      }
      if (order.action==="sellFish") {
        if (!Number.isSafeInteger(data.expectedPrice) || data.expectedPrice<1)invalid();
        order.expectedPrice=data.expectedPrice;
      }
      break;
  }
}

function fishingProgress(fishing) {
  if(fishing.schemaVersion===2){
    const view=progressView(fishing);
    return {...view,xpRemainder:Math.floor(view.carryNum*100/view.carryDen)};
  }
  const level=levelFor(fishing.xp);
  return {xp:fishing.xp,level,levelStartXp:XP_THRESHOLDS[level-1],nextLevelXp:XP_THRESHOLDS[level]??null};
}
// Only expose a normalized outline alongside the replay parameters. The
// species, name and measured length stay with the server until landing.
function publicFight({spot,durationMs,power,runs,relief=0,quick=0,startedAt,expiresAt,fish}) {
  const silhouette=silhouettes[fish.speciesId===goldMinnow.id?"minnow":fish.speciesId];
  return {spot,durationMs,power,runs,relief,quick,startedAt,expiresAt,silhouette};
}
function publicCast(cast) {
  return cast?{id:cast.id,biteAt:cast.biteAt,endsAt:cast.endsAt,direction:cast.direction,
    ...(cast.spot!==undefined?{spot:cast.spot}:{}),...(cast.fight?{fight:publicFight(cast.fight)}:{}),
    ...(cast.blessing?{blessing:cast.blessing}:{}),
    ...(cast.bonus?{bonus:true}:{}),...(cast.specialBait?{specialBait:cast.specialBait}:{}),
    ...(cast.goldenWater?{goldenWater:true}:{}),...(cast.shore?{shore:cast.shore}:{})}:null;
}
function mealCounts(fishing) {
  return Object.fromEntries(cookingTiers.map(({rank})=>[rank,fishing.meals?.[rank] ?? 0]));
}
function fishingCharms(fishing) {
  return {targetSpeciesId:fishing.targetSpeciesId ?? null,abyssCount:fishing.abyssCount ?? 0,crownCount:fishing.crownCount ?? 0};
}
function fishingView(fishing,now,includeGuide=true) {
  return {bait:fishing.bait,tackle:tackleView(fishing),...fishingCharms(fishing),...(fishing.xpRemainder?{xpRemainder:fishing.xpRemainder}:{}),...fishingProgress(fishing),maxLevel:MAX_LEVEL,
    ...(fishing.schemaVersion===2?{lakeBuyback:buybackView(fishing,now)}:{}),
    journal:fishing.journal,journalReady:Boolean(fishing.journal && !fishing.journalMigration),
    ...(includeGuide?{speciesGuide:fishing.schemaVersion===2?townGuide:speciesGuide,cookingTiers}:{}),meals:mealCounts(fishing),
    fish:fishing.fish.filter(isRiverFish).map(includeGuide?fishWithRecipe:appraise),best:fishing.best?appraise(fishing.best):null,capacity:BASKET_CAPACITY,nextCastAt:fishing.nextCastAt,serverNow:now,
    cast:publicCast(fishing.cast),bonusSpot:fishing.cast?null:fishing.bonusSpot ?? null};
}

// Replace the entire lake branch so that a completed cast is also cleared.
// Only a successful landing can advance a journal row or replace the record.
function fishingLakeReply(fishing,event,now=Date.now()) {
  const patch={...fishingProgress(fishing),tackle:tackleView(fishing),lakeBuyback:buybackView(fishing,now)};
  const landed=event.fish ?? event.legend;
  if(landed) {
    const key=landed.speciesId;
    patch.journal={[key]:fishing.journal[key]};
    if(event.fish && fishing.best?.id===landed.id)patch.best=appraise(fishing.best);
  }
  return patch;
}

function fishingActivityView(fishing,order,event,now=Date.now()) {
  // A state read in another tab can expire a cast without advancing the sequence.
  const patch={cast:publicCast(fishing.cast),bonusSpot:fishing.cast?null:fishing.bonusSpot ?? null};
  if(order.action==="castLine")Object.assign(patch,{bait:fishing.bait,tackle:tackleView(fishing),nextCastAt:fishing.nextCastAt});
  if(event?.type==="catch") {
    const speciesId=event.fish.speciesId;
    Object.assign(patch,fishingCharms(fishing));
    if(event.baitBonus)patch.bait=fishing.bait;
    Object.assign(patch,{xpRemainder:fishing.xpRemainder ?? 0,journal:{[speciesId]:fishing.journal[speciesId]}},fishingProgress(fishing));
    if(fishing.schemaVersion===2)patch.lakeBuyback=buybackView(fishing,now);
    if(fishing.best?.id===event.fish.id)patch.best=appraise(fishing.best);
  }
  if(order.action==="eatMeal" || order.command?.action==="meal")patch.meals=mealCounts(fishing);
  return patch;
}

function lastReelTime(cast) {
  const deadline=cast.endsAt+NETWORK_GRACE;
  if(!cast.harvestExpiresAt)return deadline;
  // Once the prayer expires, only the ordinary input window and its network grace apply.
  return Math.max(cast.biteAt+BITE_WINDOW+NETWORK_GRACE,Math.min(deadline,cast.harvestExpiresAt-1));
}
function expireCast(fishing,now) {
  if (!fishing.cast || now<=lastReelTime(fishing.cast))return false;
  fishing.cast=null;
  delete fishing.bonusSpot;
  return true;
}

function fishingWeight(fish,spot) {
  if (spot===0 && fish.max<=320)return fish.weight*2;
  if (spot===1 && fish.max>=720)return fish.weight*2;
  if (spot===2 && fish.weight<=14)return fish.weight*(fish.weight<=4?4:2);
  return fish.weight;
}

function makeCatch(level,roll,cast,fishing) {
  const {spot,specialBait,accessories=[]}=cast;
  // Roll the 3 Pay fish separately. The compass and the chosen species can
  // change which ordinary fish bites, never multiply the 1% payout chance.
  const rareTown=cast.townPool&&roll(100)===0;
  const seek=accessories.includes("seeker-compass") && !fishing.journalMigration;
  const target=accessories.includes("taikobo-inro")?fishing.targetSpeciesId:null;
  const available=cast.townPool?commonTownFish:
    species.filter(fish=>fish.level<=level && (fish.exclusiveSpot===undefined || fish.exclusiveSpot===spot));
  // Fund habitat tickets from the two common species so the odds of each
  // existing rare catch stay the same, even with rare bait.
  let habitatTickets=0;
  const weights=available.map(fish=>{
    const tickets=fishingWeight(fish,spot)*(specialBait==="rare" && fish.weight<=14?2:1);
    if(fish.exclusiveSpot!==undefined)habitatTickets+=tickets;
    return tickets;
  });
  // Apply boosts after the location budget. Locked or non-native species
  // cannot enter the pool even when they are the player's selected target.
  const tickets=weights.map((weight,i)=>{
    const fish=available[i];
    if(fish.level===1)weight=Math.max(1,weight-Math.floor(habitatTickets/2));
    if(seek && !fishing.journal?.[fish.id]?.count)weight*=4;
    if(target===fish.id)weight*=10;
    return weight;
  });
  let pick=roll(tickets.reduce((sum,n)=>sum+n,0));
  const fish=rareTown?goldMinnow:available.find((_,i)=>(pick-=tickets[i])<0);
  const oldCap=STARTING_THRESHOLDS.length;
  const earlyLevels=Math.max(0,Math.min(level,oldCap)-fish.level);
  const baseMax=fish.max*(1+earlyLevels*0.09);
  const advancedProgress=Math.max(0,level-Math.max(oldCap,fish.level))/(MAX_LEVEL-oldCap);
  const largest=cast.townPool?fish.max:Math.floor(baseMax*(1+advancedProgress*0.24));
  const range=largest-fish.min;
  // Each extra draw stays within this species' current level cap.
  const lower=cast.blessing?Math.ceil(range*.9):0;
  const draws=1+Number(spot===1)+Number(specialBait==="giant")+Number(accessories.includes("whale-ring"));
  let offset=lower;
  for(let i=0;i<draws;i++)offset=Math.max(offset,lower+roll(range-lower+1));
  return {speciesId:fish.id,name:fish.name,level:fish.level,lengthMm:fish.min+offset,size:offset/range};
}

function cookCatches(fishing,fishIds,requireState) {
  const ids=new Set(fishIds),selected=fishing.fish.filter(fish=>ids.has(fish.id));
  requireState(selected.length===ids.size&&selected.every(isRiverFish),"焼く魚が魚籠に見当たりません。");
  requireState(selected.every(fish=>!fish.reserved),"取り置きを解除してから焼いてください。");
  requireState(selected.every(fish=>fish.speciesId===selected[0].speciesId),"同じ種類の魚を選んでください。");
  const meals={},stock={...fishing.meals};
  for(const fish of selected) {
    const {rank}=cookingTier(fish),count=stock[rank] ?? 0;
    requireState(Number.isSafeInteger(count) && count>=0 && count<Number.MAX_SAFE_INTEGER,"これ以上は焼き魚を持てません。");
    stock[rank]=count+1;
    meals[rank]=(meals[rank] ?? 0)+1;
  }
  fishing.meals=stock;
  fishing.fish=fishing.fish.filter(fish=>!ids.has(fish.id));
  if(selected.length===1) {
    const fish=appraise(selected[0]),{rank,healHp}=cookingTier(fish);
    return {event:{type:"cookFish",fish,rank,healHp}};
  }
  return {event:{type:"cookFishBatch",count:selected.length,meals}};
}

const lakeOnlyBait=(f,key)=>f?.schemaVersion===2&&(key==="rare"||key==="dragon");

function applyFishing(state,order,{requestId,receivedAt,now,roll=randomInt,bossTicket,healForMeal,getFishingWater},requireState) {
  const f=state.fishing;
  if (order.action==="eatMeal") {
    const tier=byRank.get(order.rank);
    const count=f.meals?.[order.rank];
    requireState(tier && Number.isSafeInteger(count) && count>0,"このランクの焼き魚を持っていません。");
    const amount=healForMeal(tier.healHp);
    f.meals[order.rank]=count-1;
    return {event:{type:"fishMeal",rank:order.rank,amount}};
  }
  // Only individually marked lake catches can be consumed in town.
  // River meals remain tied to the campfire, including old client requests.
  if (order.action==="eatFish"){
    const index=f.fish.findIndex(item=>item.id===order.fishId);
    const item=f.fish[index];
    requireState(!state.run&&f.schemaVersion===2&&item&&validLakeFish(item)&&inBag(item)&&!item.reserved,
      "魚を食べるには、先に街の焚き火で焼いてください。");
    const hp=({R:6,SR:12,SSR:24,LR:40})[item.healingRank];
    requireState(hp,"この魚にはHP回復効果がありません。");
    const amount=healForMeal(hp);
    f.fish.splice(index,1);
    return {event:{type:"fishMeal",fish:item,amount}};
  }
  requireState(!state.run,"釣りと魚の取引は街でできます。");
  if(order.action==="setFishingTarget") {
    expireCast(f,receivedAt);
    requireState(!f.cast,"一投を終えてから狙う魚を選んでください。");
    requireState(state.equippedAccessories?.includes("taikobo-inro"),"太公望の印籠を装備してください。");
    if(order.speciesId===null)delete f.targetSpeciesId;
    else {
      const species=bySpecies.get(order.speciesId);
      requireState(species && species!==goldMinnow && (f.schemaVersion!==2||isCommonTownFish(species.id)) &&
        species.level<=fishingProgress(f).level,"街で狙える魚を選んでください。");
      f.targetSpeciesId=species.id;
    }
    return {event:{type:"fishingTarget",speciesId:order.speciesId}};
  }
  if (order.action==="exchangeTackle") {
    expireCast(f,receivedAt);
    requireState(!f.cast,"釣りを終えてからギルドで交換してください。");
    if(order.kind==="bait"&&lakeOnlyBait(f,order.item))
      requireState(f.lake?.boat,"大水域専用の餌は船着き場でボートを手に入れてから交換できます。");
    return applyExchange(state,order,fishingProgress(f).level,requireState);
  }
  if (order.action==="buyBait") {
    const cost=order.quantity*baitUnit;
    requireState(order.expectedCost===cost,"餌の価格が変わりました。道具屋で確認してください。");
    requireState(Number.isSafeInteger(f.bait+order.quantity),"これ以上は餌を持てません。");
    f.bait+=order.quantity;
    return {event:{type:"bait",quantity:order.quantity},payment:{kind:"quest_item_purchase",target:"bait",name:"基本の餌 ×"+order.quantity,delta:-cost}};
  }
  if (order.action==="sellFishBatch") {
    const ids=new Set(order.fishIds);
    const sold=f.fish.filter(fish=>ids.has(fish.id));
    requireState(sold.length===ids.size && sold.every(fish=>isRiverFish(fish)&&!fish.reserved),
      "魚籠の中身や取り置きが変わりました。売る魚をもう一度確認してください。");
    const count=sold.length,price=sold.reduce((total,fish)=>total+appraise(fish).price,0);
    requireState(price===order.expectedPrice,"買取額をもう一度お確かめください。");
    f.fish=f.fish.filter(fish=>!ids.has(fish.id));
    return {event:{type:"fishBatchSale",count,price},
      payment:{kind:"quest_fish_sale",target:"fish-basket",name:"魚のまとめ売り "+count+"匹",delta:price}};
  }
  if(order.action==="cookFish")return cookCatches(f,[order.fishId],requireState);
  if(order.action==="cookFishBatch") {
    const limit=campfireBatchLimit(state.equippedAccessories);
    requireState(order.fishIds.length<=limit,"現在の装備で一度に焼けるのは"+limit+"匹までです。");
    return cookCatches(f,order.fishIds,requireState);
  }
  if (["sellFish","setFishReserved"].includes(order.action)) {
    const index=f.fish.findIndex(item=>item.id===order.fishId);
    requireState(index>=0&&isRiverFish(f.fish[index]),"この魚は魚籠にいません。");
    if (order.action==="setFishReserved") {
      const item={...f.fish[index]};
      if(order.reserved)item.reserved=true;else delete item.reserved;
      f.fish[index]=item;
      return {event:{type:"fishReservation",fishId:item.id,reserved:order.reserved}};
    }
    const fish=appraise(f.fish[index]);
    requireState(!fish.reserved,"取り置きを解除してから売却してください。");
    requireState(order.expectedPrice===fish.price,"買取額をもう一度お確かめください。");
    f.fish.splice(index,1);
    return {event:{type:"fishSale",fish},payment:{kind:"quest_fish_sale",target:fish.speciesId,name:fish.name,delta:fish.price}};
  }
  if (order.action==="castLine") {
    expireCast(f,receivedAt);
    requireState(!f.cast && receivedAt>=f.nextCastAt,"前の一投が終わるまでお待ちください。");
    const {rod,bait}=tackleView(f),special=order.specialBait;
    requireState((order.rod ?? 0)===rod,"釣竿が変わりました。ページを再読み込みしてください。");
    if(special) {
      requireState(!lakeOnlyBait(f,special),"街ではこの餌を使えません。水鏡の大水域で使いましょう。");
      checkBaitLevel(special,fishingProgress(f).level,requireState);
      requireState(Number.isSafeInteger(bait[special]) && bait[special]>0,"選んだ特殊餌がありません。使う餌を選び直してください。");
    } else requireState(f.bait>0,"餌がありません。道具屋で基本の餌を買えます。");
    requireState(f.fish.filter(inBag).length<BASKET_CAPACITY,"魚籠がいっぱいです。道具屋で魚を売ってください。");
    const biteAt=now+1000+roll(2001);
    const ordinaryEnd=biteAt+BITE_WINDOW;
    const prayer=activeShrinePrayer(state.shrinePrayer,now);
    const harvest=prayer?.kind==="harvest" || prayer?.kind==="dual";
    const extra=harvest?Math.max(0,Math.min(HARVEST_WINDOW_BONUS,prayer.expiresAt-ordinaryEnd)):0;
    f.cast={id:requestId,startedAt:now,biteAt,endsAt:ordinaryEnd+extra,direction:roll(2)?"right":"left"};
    // Only migrated saves use the new rules. A cast already in progress at
    // cutover has no marker and finishes with the original fish and rewards.
    if(f.schemaVersion===2)Object.assign(f.cast,{kind:"river",ruleset:"river-v2",townPool:true,baitId:special??"basic",baitCount:1});
    // Lock all fishing bonuses to the cast, even if a second tab swaps gear.
    const worn=state.equippedAccessories ?? [];
    if(worn.length)f.cast.accessories=[...worn];
    if(worn.includes("sea-crown") && f.crownCount>=20)f.cast.blessing="crown";
    else if(worn.includes("abyss-orb") && f.abyssCount>=10)f.cast.blessing="abyss";
    if (order.spot!==undefined) {
      f.cast.spot=order.spot;
      // Hide the marker during a cast and consume it only on settlement, so a
      // duel refund restores it together with the bait.
      if(order.spot===f.bonusSpot)f.cast.bonus=true;
    }
    if(extra)f.cast.harvestExpiresAt=prayer.expiresAt;
    if (order.shore) {
      f.cast.shore=order.shore;
      if(isGoldenWater(getFishingWater(order.shore),receivedAt))f.cast.goldenWater=true;
    }
    if(special) {
      f.cast.specialBait=special;
      bait[special]--;
    } else f.bait--;
    f.nextCastAt=ordinaryEnd;
    return {event:{type:"cast"}};
  }
  const cast=f.cast;
  requireState(cast && cast.id===order.castId,"この一投はすでに終了しています。");
  const level=fishingProgress(f).level;
  let candidate;
  if (order.action==="landFish") {
    const {fight}=cast;
    requireState(fight,"まだ魚が掛かっていません。");
    let miss;
    if (receivedAt>lastReelTime(cast))miss="timeout";
    else if (order.abandon)miss="abandon";
    else {
      const {inputs,elapsedMs}=order;
      requireState(elapsedMs<=fight.durationMs && elapsedMs<=receivedAt-fight.startedAt+NETWORK_GRACE,
        "巻き取り時間を確認してください。");
      const result=simulateFight(fight,inputs,elapsedMs);
      requireState(result.phase==="miss" || result.phase==="catch","まだ巻き取りが終わっていません。");
      miss=result.reason;
    }
    f.cast=null;
    delete f.bonusSpot;
    if (miss)return {event:{type:"miss",reason:miss}};
    candidate=fight.fish;
    f.bonusSpot=(cast.spot+1+roll(2))%3;
  } else {
    requireState(!cast.fight,"すでに魚が掛かっています。");
    if (order.direction==="timeout")requireState(receivedAt>=cast.endsAt,"まだ竿を合わせられます。");
    const late=receivedAt>lastReelTime(cast) || order.direction==="timeout";
    const miss=late?"late":receivedAt<cast.biteAt?"early":order.direction===cast.direction?"wrong":null;
    if (miss) {f.cast=null;delete f.bonusSpot;return {event:{type:"miss",reason:miss}};}
    const {size,...target}=makeCatch(level,roll,cast,f);
    if (cast.spot!==undefined) {
      const fight=makeFight({spot:cast.spot,level,fishLevel:target.level,size,roll,stats:rodStats(f.tackle)});
      if(cast.bonus)fight.power=Math.round(fight.power*125)/100;
      const expiresAt=now+WIND_START_GRACE+fight.durationMs;
      // Keep the existing expiry and duel refund logic valid through the fight.
      f.cast={...cast,endsAt:expiresAt,fight:{...fight,fish:target,startedAt:now,expiresAt}};
      delete f.cast.harvestExpiresAt;
      return {event:{type:"hook"}};
    }
    // Only a line already cast before the update can lack a spot.
    f.cast=null;
    candidate=target;
  }
  const {speciesId,name,lengthMm}=candidate;
  const fish=appraise({id:cast.id,speciesId,name,lengthMm});
  if(f.schemaVersion===2)Object.assign(fish,{origin:"river-v2",ruleset:"river-v2",habitatId:"river",location:"bag",
    caughtAt:now,seed:randomInt(2147483648)});
  const trophyMm=bySpecies.get(fish.speciesId).trophyMm;
  const worn=cast.accessories ?? [];
  if(trophyMm && fish.lengthMm>=trophyMm && worn.includes("trophy-pin"))fish.reserved=true;
  const journalMilestone=catchMilestone(fish.lengthMm,f.journal[fish.speciesId]?.maxLengthMm);
  let gearId=null;
  if (!cast.townPool && level>=3) {
    // Two shield tickets and one sword ticket in a separate draw for a successful catch.
    const ticket=roll(300000);
    if (ticket<2)gearId="pearl-shield";
    else if (ticket===2 && level>=5)gearId="marlin-sword";
  }
  if (gearId)state.gear.push({id:"angler-"+cast.id,gearId,level:0});
  const accessoryId=cast.townPool?null:rollAccessory(roll,cast.spot,cast.goldenWater);
  if(accessoryId)addAccessory(state.accessories ??= {},accessoryId,1,requireState);
  const prayer=activeShrinePrayer(state.shrinePrayer,receivedAt);
  const harvest=prayer?.kind==="harvest" || prayer?.kind==="dual";
  const golden=cast.blessing==="crown" || roll(100)<(cast.goldenWater?25:1)+(cast.specialBait==="gold"?10:0)+(worn.includes("koi-necklace")?5:0);
  if(golden)fish.golden=true;
  const baseXp=golden?(worn.includes("dragon-jewel")?10:5):1;
  const boost=(worn.includes("fisher-band")?20:0)+(worn.includes("ocean-band")?50:0);
  const fortune=newYearView(state.newYear,now??receivedAt)?.rank;
  const newYearBonus=fortune==="fish" || fortune==="super" ? 50 : 0;
  const earnedHundredths=baseXp*(100+boost+2*(state.blessings?.fishing ?? 0)+(harvest?5:0)+newYearBonus);
  creditRiverCatch(f,earnedHundredths);
  // A blessed catch starts the next cycle. Keep an unused charge at the cap
  // when both are ready, and never consume it on a miss, refund or timeout.
  if(worn.includes("sea-crown"))f.crownCount=cast.blessing==="crown"?1:Math.min(20,(f.crownCount ?? 0)+1);
  if(worn.includes("abyss-orb"))f.abyssCount=cast.blessing==="abyss"?1:Math.min(10,(f.abyssCount ?? 0)+1);
  const baitBonus=worn.includes("bounty-earring") && Number.isSafeInteger(f.bait+1) && roll(100)<15;
  if(baitBonus)f.bait++;
  f.fish.push(fish);
  recordJournalFish(f.journal,fish);
  if (!f.best || fish.lengthMm>f.best.lengthMm)f.best=fish;
  // The shadow follows a successful catch. It never replaces its fish, XP or equipment.
  const tickets=(state.leviathan?.wins?1:4)*(cast.specialBait==="dragon"?3:1);
  if(!cast.townPool && level>=50 && (bossTicket ?? roll(12000))<tickets) {
    state.leviathan={wins:state.leviathan?.wins ?? 0,encounter:{
      id:cast.id,phase:"offer",revision:0,startedAt:now,...(cast.shore?{shore:cast.shore}:{})
    }};
  }
  return {event:{type:"catch",fish,xpGained:earnedHundredths/100,gearId,...(accessoryId?{accessoryId}:{}),journalMilestone,
    ...(cast.blessing?{blessing:cast.blessing}:{}),...(baitBonus?{baitBonus:1}:{})}};
}

// Invoked only from the verified town duel acceptance, for both participants.
function refundCast(fishing,acceptedAt) {
  const cast=fishing.cast;
  if (!cast || acceptedAt<cast.startedAt || acceptedAt>lastReelTime(cast))return false;
  if(cast.specialBait)fishing.tackle.bait[cast.specialBait]++;
  else fishing.bait++;
  fishing.cast=null;
  return true;
}

module.exports={FISHING_ACTIONS,baitPrices,cookingTiers,initialFishing,initializeFishingJournal,recordJournalFish,catchMilestone,
  riverSpeciesName,isRiverFish,validRiverCast,
  parseFishing,applyFishing,lakeOnlyBait,fishingView,fishingActivityView,fishingLakeReply,fishWithRecipe,expireCast,refundCast};
