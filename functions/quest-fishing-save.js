"use strict";

// No client-supplied snapshot is accepted. All inputs to conversion come from
// the same inventory snapshot that is locked by the shop transaction.
const {isDeepStrictEqual}=require("node:util");
const {FieldValue,FieldPath}=require("firebase-admin/firestore");
const {convertProgress,validateProgress}=require("./quest-fishing-progress");
const {riverSpeciesName,FISHING_ACTIONS,isRiverFish,validRiverCast}=require("./quest-fishing");
const {catForm,validLakeFish,validLakeCast,validLakeSpecies}=require("./quest-lake");
const {cleanCatName}=require("./quest-harbor");
const {species:lakeSpecies}=require("./quest-lake-species");
const {validPayDay}=require("./quest-lake-buyback");
const {RODS,UPGRADES,MAX_UPGRADE,BAITS}=require("./quest-engine/tackle.mjs");
const {ACCESSORIES,ACCESSORY_SLOTS}=require("./quest-engine/accessories.mjs");

const PROJECT="demo-gazostadium";
const controlPath="questControls/fishingV2";
const fields=["schemaVersion","progressV2","lake"];
const ranks=new Set(["R","SR","SSR","LR"]);
const idPattern=/^[A-Za-z0-9_-]{16,64}$/;
const natural=n=>Number.isSafeInteger(n)&&n>=0;
const map=v=>v!==null&&typeof v==="object"&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
const has=(v,k)=>Object.hasOwn(v,k);
const keysOnly=(obj,allowed)=>map(obj)&&Object.keys(obj).every(k=>allowed.includes(k));

function isLocal(env=process.env){
  const host=env.FIRESTORE_EMULATOR_HOST;
  return env.GCLOUD_PROJECT===PROJECT&&typeof host==="string"&&
    /^(127\.0\.0\.1|localhost):[1-9]\d{0,4}$/.test(host)&&Number(host.split(":")[1])<=65535;
}
function hasMigrationFields(f){return map(f)&&fields.some(key=>has(f,key));}
function fail(ErrorType,reason){
  throw new ErrorType("failed-precondition","釣りの記録を保護するため処理を保留しました。",{reason});
}
const commandKeys={
  lakeStatus:[],
  state:["legacyLoadout","legacyIron","stateIfCurrent","stateAsOf","facilityRevision","facilityView"],
  fishJournal:[],buyBait:["quantity","expectedCost"],castLine:["shore","rod","specialBait","spot"],
  reelLine:["direction","castId"],landFish:["castId","abandon","inputs","elapsedMs"],
  sellFish:["fishId","expectedPrice"],sellFishBatch:["fishIds","expectedPrice"],
  eatFish:["fishId"],cookFish:["fishId"],cookFishBatch:["fishIds"],eatMeal:["rank","runId","revision"],
  setFishingTarget:["speciesId"],setFishReserved:["fishId","reserved"],
  exchangeTackle:["kind","item","expectedRank","expectedCost"],
};
function checkClient(data,uid,ErrorType){
  if(!has(data,"fishingVersion"))return;
  if(data.fishingVersion!==2||data.expectedUid!==uid)fail(ErrorType,"client-version-or-owner");
  if(!has(commandKeys,data.action))return;
  const allowed=["action","fishingVersion","expectedUid","riverVersion","bestiary","gearVersion",
    "baseSequence","fullView","reuseBalance","replyVersion",...commandKeys[data.action]];
  if(FISHING_ACTIONS.has(data.action))allowed.push("requestId");
  if(!keysOnly(data,allowed)||(data.shore!==undefined&&!keysOnly(data.shore,["x","y","facing"]))||
     (has(data,"legacyIron")&&typeof data.legacyIron!=="boolean")||
     (has(data,"legacyLoadout")&&(!keysOnly(data.legacyLoadout,["weapon","shield"])||
       !Object.values(data.legacyLoadout).every(material=>["wood","iron"].includes(material)))))
    throw new ErrorType("invalid-argument","釣りの操作に指定できない項目があります。");
}

function initialLake(){
  return {boat:false,companion:null,rod:"bamboo",upgrades:{},coins:0,baits:{}};
}
function validLake(lake){
  if(!map(lake)||typeof lake.boat!=="boolean"||!natural(lake.coins))return false;
  // Absence means zero. Keep initialLake unchanged for existing migration audits.
  if(has(lake,"payRemainder")&&(!natural(lake.payRemainder)||lake.payRemainder>99))return false;
  if(has(lake,"payDaily")&&(!keysOnly(lake.payDaily,["day","sold"])||
    !validPayDay(lake.payDaily.day)||!natural(lake.payDaily.sold)))return false;
  const rods=["bamboo","oak","crystal","dragon","master"];
  if(!rods.includes(lake.rod)||!keysOnly(lake.upgrades,rods)||
    !Object.values(lake.upgrades).every(n=>natural(n)&&n<=3)||
    !keysOnly(lake.baits,["flower","shrimp","silver","glow"])||
    !Object.values(lake.baits).every(n=>natural(n)&&n<=999))return false;
  const c=lake.companion;
  if(has(lake,"dragonOffer")&&(!lake.away||typeof lake.dragonOffer!=="string"||!idPattern.test(lake.dragonOffer)))return false;
  if(has(lake,"legendInvited")&&(lake.legendInvited!==true||!lake.legendCount))return false;
  if((has(lake,"away")&&typeof lake.away!=="boolean")||
     (lake.away&&(!lake.boat||!c))||(lake.cast!=null&&(!lake.away||!validLakeCast(lake.cast)))||
     (has(lake,"meals")&&!natural(lake.meals)))return false;
  const legend=lake.legend;
  if(legend!=null||has(lake,"legendCount")){
    if(!map(legend)||!natural(lake.legendCount)||!lake.legendCount||legend.speciesId!=="lake-leviathan"||
       typeof legend.id!=="string"||!idPattern.test(legend.id)||legend.lengthMm!==22000||
       !natural(legend.caughtAt)||!Number.isFinite(legend.seconds)||legend.seconds<0)return false;
  }
  return c===null||(map(c)&&natural(c.coatId)&&c.coatId<6&&natural(c.exp)&&c.exp<=3000&&
    typeof c.name==="string"&&cleanCatName(c.name)===c.name&&natural(c.selectedForm)&&
    c.selectedForm<=catForm(c.exp)&&(!has(c,"auto")||typeof c.auto==="boolean"));
}
function validFish(fish,v2){
  if(v2&&fish?.origin==="lake-v2")return validLakeFish(fish);
  if(!map(fish)||typeof fish.id!=="string"||!idPattern.test(fish.id)||
     !riverSpeciesName(fish.speciesId)||!natural(fish.lengthMm)||fish.lengthMm===0||
     typeof fish.name!=="string"||!fish.name||(has(fish,"price")&&!natural(fish.price))||
     (has(fish,"reserved")&&typeof fish.reserved!=="boolean")||(has(fish,"golden")&&typeof fish.golden!=="boolean")||
     (has(fish,"healingRank")&&!ranks.has(fish.healingRank)))return false;
  // Never appraise an unrecognised origin as a river catch in Pay.
  if(has(fish,"location")&&fish.location!=="bag")return false;
  return isRiverFish(fish)&&(fish.origin!=="river-v2"||(v2&&natural(fish.caughtAt)&&natural(fish.seed)));
}
function validJournalPage(page,sequence){
  if(!map(page)||!natural(sequence)||!natural(page.throughSequence)||page.throughSequence>sequence||
    !Array.isArray(page.knownIds)||!page.knownIds.every(x=>typeof x==="string"&&idPattern.test(x))||
    new Set(page.knownIds).size!==page.knownIds.length)return false;
  if(has(page,"lastCountedId")&&(typeof page.lastCountedId!=="string"||!idPattern.test(page.lastCountedId)))return false;
  return !has(page,"after")||(map(page.after)&&typeof page.after.fishId==="string"&&idPattern.test(page.after.fishId)&&
    typeof page.after.documentId==="string"&&idPattern.test(page.after.documentId));
}
function validJournalReceipt(event,sequence){
  const fish=event?.fish;
  return natural(sequence)&&map(fish)&&typeof fish.id==="string"&&idPattern.test(fish.id)&&
    Boolean(riverSpeciesName(fish.speciesId))&&natural(fish.lengthMm)&&fish.lengthMm>0;
}
function validRiverDetails(f){
  const bounded=(n,limit)=>natural(n)&&n<=limit;
  if(has(f,"tackle")){
    if(!keysOnly(f.tackle,["rod","bait","upgrades"]))return false;
    const {rod=0,bait={},upgrades={}}=f.tackle;
    if(!bounded(rod,RODS.length-1)||!keysOnly(bait,Object.keys(BAITS))||!Object.values(bait).every(natural)||
       !keysOnly(upgrades,Object.keys(UPGRADES))||!Object.values(upgrades).every(n=>bounded(n,MAX_UPGRADE)))return false;
  }
  if(has(f,"meals")&&(!keysOnly(f.meals,[...ranks])||!Object.values(f.meals).every(natural)))return false;
  if(f.targetSpeciesId!=null&&!riverSpeciesName(f.targetSpeciesId))return false;
  for(const [key,cap] of [["crownCount",20],["abyssCount",10],["bonusSpot",2]])if(has(f,key)&&!bounded(f[key],cap))return false;
  const a=f.cast?.accessories;
  return a===undefined||Array.isArray(a)&&a.length<=ACCESSORY_SLOTS&&
    new Set(a).size===a.length&&a.every(id=>typeof id==="string"&&has(ACCESSORIES,id));
}
function invalidReason(raw){
  if(!map(raw))return "inventory";
  if(raw.equipmentVersion==null&&["gear","equipped","run"].some(k=>raw[k]!=null))return "partial-equipment";
  if(raw.equipmentVersion!=null&&(raw.equipmentVersion!==1||!Array.isArray(raw.gear)||
    raw.gear.some(item=>typeof item?.gearId!=="string")||!natural(raw.sequence)))return "equipment";
  if(!has(raw,"fishing"))return raw.questRecords?.lengthMm?"missing-fishing":null;
  const f=raw.fishing;
  if(!map(f)||!natural(f.xp)||!natural(f.bait)||!natural(f.nextCastAt)||
    !Array.isArray(f.fish)||!has(f,"best")||!has(f,"cast"))return "incomplete-fishing";
  const v2=f.schemaVersion===2;
  if(!validRiverDetails(f))return "river-details";
  if(has(f,"xpRemainder")&&(!natural(f.xpRemainder)||f.xpRemainder>99))return "experience-remainder";
  if(hasMigrationFields(f)&&!v2)return "unsupported-version";
  if(v2&&raw.equipmentVersion!==1)return "partial-equipment";
  if(v2&&(!map(f.progressV2)||!validateProgress(f.progressV2,f.xp,f.xpRemainder)||!validLake(f.lake)))return "inconsistent-v2";
  if(v2&&f.lake.away&&(f.cast||raw.run||raw.leviathan?.encounter))return "overlapping-visit";
  if(v2&&(f.lake.cast?.guildRod??0)>(f.tackle?.rod??0))return "inconsistent-rod";
  if(v2&&f.lake.cast?.specialBait&&!natural(f.tackle?.bait?.[f.lake.cast.specialBait]))return "inconsistent-bait";
  if(!f.fish.every(item=>validFish(item,v2))||new Set(f.fish.map(i=>i.id)).size!==f.fish.length||
      (f.best!==null&&!validFish(f.best,v2)))return "fish";
  if(f.cast!==null){
    const c=f.cast;
    if(!map(c)||typeof c.id!=="string"||!idPattern.test(c.id)||
      !natural(c.startedAt)||!natural(c.biteAt)||!natural(c.endsAt)||c.startedAt>c.biteAt||
      c.biteAt>c.endsAt||!["left","right"].includes(c.direction)||
      !validRiverCast(f))return "cast";
  }
  if(has(f,"journal")&&(!map(f.journal)||Object.entries(f.journal).some(([id,r])=>
    !map(r)||!natural(r.count)||!natural(r.maxLengthMm)||
    !(riverSpeciesName(id)||(v2&&validLakeSpecies(id)&&natural(r.species)&&lakeSpecies[r.species]?.speciesId===id)))))return "journal";
  if(v2&&(!has(f,"journal")||has(f,"journalMigration")))return "incomplete-journal";
  if(v2){
    const p=f.progressV2;
    const entries=Object.entries(f.journal);
    const river=entries.reduce((n,[id,r])=>n+(riverSpeciesName(id)?r.count:0),0);
    if(river!==p.baseCatchCount+(p.riverCatches??0)||journalTotal(f)!==river+(p.lakeCatches??0))return "journal-total";
    if((f.lake.legendCount??0)!==(f.journal["lake-leviathan"]?.count??0))return "legend-total";
  }
  if(has(f,"journalMigration")&&(!has(f,"journal")||!validJournalPage(f.journalMigration,raw.sequence)))return "journal-cursor";
  return null;
}
function migrationFields(xp,source){
  return {schemaVersion:2,progressV2:convertProgress(xp,source),lake:initialLake()};
}
function matchesOriginal(after){
  const p=after?.progressV2;
  if(!natural(p?.baseCatchCount))return false;
  return natural(p.baseOldXp)&&natural(p.baseRemainder)&&p.baseRemainder<=99&&
    isDeepStrictEqual(after,migrationFields(p.baseOldXp,{remainder:p.baseRemainder,catches:p.baseCatchCount}));
}
function journalTotal(f){
  return Object.values(f.journal).reduce((n,entry)=>n+entry.count,0);
}
function addedValues(f){return Object.fromEntries(fields.map(k=>[k,f[k]]));}
function fieldPatch(values){
  return Object.fromEntries(fields.map(k=>["fishing."+k,values?values[k]:FieldValue.delete()]));
}
function auditRef(ref){return ref.collection("fishingMigrations").doc("v2");}
function inspectSnapshot(snapshot,audit,paused=false){
  const data=snapshot.data()||{},f=data.fishing,log=audit.data();
  const hold=reason=>({status:"hold",reason});
  const defer=reason=>({status:"deferred",reason});
  const reason=invalidReason(data);
  if(reason)return hold(reason);
  if(log&&(log.uid!==snapshot.id||!natural(log.generation)||log.generation===0||
    !natural(log.sourceSequence)||log.sourceSequence>data.sequence||
    !log.sourceUpdateTime?.isEqual||!log.at?.isEqual||!isDeepStrictEqual(log.absentBefore,fields)||
    !["applied","rolled-back"].includes(log.state)||!matchesOriginal(log.after)))return hold("audit-invalid");
  if(f?.schemaVersion===2){
    if(log?.state!=="applied"||["baseCatchCount","baseOldXp","baseRemainder"].some(k=>log.after.progressV2[k]!==f.progressV2[k]))
      return hold("audit-mismatch");
    // Both documents were committed together. A write to either, even a
    // write outside the fishing map that leaves sequence unchanged, blocks undo.
    const canRollback=snapshot.updateTime.isEqual(audit.updateTime)&&
      isDeepStrictEqual(addedValues(f),log.after)&&data.sequence===log.sourceSequence;
    return {status:"applied",generation:log.generation,canRollback};
  }
  if(log?.state==="applied"||(!f&&log))return hold("audit-mismatch");
  if(paused)return defer("paused");
  if(!f)return defer("initialize");
  if(data.equipmentVersion!==1)return defer("equipment");
  if(data.run)return defer("run");
  if(data.leviathan?.encounter)return defer("leviathan");
  if(f.cast)return defer("cast");
  if(!f.journal||f.journalMigration)return defer("journal");
  const n=journalTotal(f);
  if(!natural(n)||n>f.xp||f.xp>0&&!n)return hold("journal-total");
  if(log?.state==="rolled-back")return {status:"rolled-back",generation:log.generation};
  return {status:"ready"};
}


// No initialization, backfill or wallet provisioning during inspection.
async function readPlan(tx,snapshot,{verifyHistory=false,checkPause=true}={}){
  const ref=snapshot.ref, raw=snapshot.data()||{};
  const [audit,control]=await Promise.all([tx.get(auditRef(ref)),checkPause&&tx.get(ref.firestore.doc(controlPath))]);
  const paused=checkPause&&control.exists&&control.get("paused")!==false;
  const result=inspectSnapshot(snapshot,audit,paused);
  if(verifyHistory&&result.canRollback){
    // Compare document commit versions. serverTimestamp() is an event time
    // for operators and need not be identical to the Firestore updateTime.
    const history=await tx.get(audit.ref.collection("events").doc(result.generation+"-applied"));
    if(!history.exists||!history.updateTime.isEqual(snapshot.updateTime)||
      !isDeepStrictEqual(history.data(),audit.data()))return {status:"hold",reason:"audit-mismatch"};
  }
  if(result.status!=="hold"&&!has(raw,"fishing")){
    const [history,board]=await Promise.all([
      tx.get(ref.collection("operations").where("event.type","in",
        ["catch","fishSale","fishMeal","cast","miss","bait","cookFish","cookFishBatch","fishBatchSale","hook","tackleExchange"]).limit(1)),
      tx.get(ref.firestore.collection("questFishRecords").doc(ref.id)),
    ]);
    if(!history.empty||board.exists)return {status:"hold",reason:"missing-fishing"};
  }
  return {...result,paused};
}
function logTransition(tx,snapshot,entry){
  const ref=auditRef(snapshot.ref);
  const data={...entry,uid:snapshot.id,sourceUpdateTime:snapshot.updateTime,
    sourceSequence:snapshot.get("sequence"),absentBefore:fields,at:FieldValue.serverTimestamp()};
  tx.set(ref,data);
  tx.create(ref.collection("events").doc(entry.generation+"-"+entry.state),data);
}
function stageUpgrade(tx,snapshot,plan){
  const f=snapshot.get("fishing");
  const after=migrationFields(f.xp,{remainder:f.xpRemainder??0,catches:journalTotal(f)});
  tx.update(snapshot.ref,fieldPatch(after));
  logTransition(tx,snapshot,{state:"applied",generation:(plan.generation||0)+1,after});
  return after;
}

async function administer(db,action,uid,generation,source){
  if(!isLocal()||db.projectId!==PROJECT)throw new Error("Local demo Firestore emulator required");
  if(action==="preflight"){
    // Enumerate IDs without downloading inventory contents into the report.
    // Each inspection is a separate consistent read. No state callable or wallet setup.
    const counts={},reasons={};
    let cursor=null,checked=0,undoable=0;
    const query=db.collection("questInventories").orderBy(FieldPath.documentId()).select().limit(100);
    for(;;){
      const page=await (cursor?query.startAfter(cursor):query).get();
      for(const doc of page.docs){
        const check=await administer(db,"inspect",doc.id,undefined,source);
        counts[check.status]=(counts[check.status]||0)+1;
        if(check.reason)reasons[check.reason]=(reasons[check.reason]||0)+1;
        if(check.canRollback)undoable++;
        checked++;
      }
      if(page.size<100)break;
      cursor=page.docs.at(-1);
    }
    return {status:counts.hold?"hold":"inspected",checked,counts,reasons,undoable};
  }
  if(action==="pause"||action==="resume"){
    const paused=action==="pause";
    await db.doc(controlPath).set({paused,at:FieldValue.serverTimestamp()});
    return {paused};
  }
  if(!["inspect","apply","rollback","reapply"].includes(action)||!/^[-_a-zA-Z0-9]{1,128}$/.test(uid||""))
    throw new Error("Expected operation and emulator UID");
  const ref=db.collection("questInventories").doc(uid);
  const {createQuestRules}=require("./quest-expedition");
  const engine=createQuestRules(await import("./quest-engine/game-core.mjs"),await import("./quest-engine/gear-catalog.mjs"),
    require("firebase-functions/v2/https").HttpsError);
  return db.runTransaction(async tx=>{
    const snapshot=await tx.get(ref);
    const plan=await readPlan(tx,snapshot,{verifyHistory:true});
    if(plan.status==="hold")return plan;
    if(snapshot.exists){
      try {engine.load(snapshot.data(),false,{});}
      catch(error){
        if(error.code!=="failed-precondition")throw error;
        return {status:"hold",reason:"equipment"};
      }
    }
    if(action==="inspect")return plan;
    const refuse=reason=>({status:"refused",reason});
    if(action==="rollback"){
      if(plan.status!=="applied"||generation!==plan.generation)return refuse("generation");
      if(!plan.canRollback)return refuse("changed-after-migration");
      const after=addedValues(snapshot.get("fishing"));
      tx.update(ref,fieldPatch(null));
      logTransition(tx,snapshot,{state:"rolled-back",generation,after});
      return {status:"rolled-back",generation};
    }
    if(action==="reapply"){
      if(plan.status!=="rolled-back"||plan.generation!==generation)return refuse("generation");
    } else if(plan.status!=="ready")return plan;
    stageUpgrade(tx,snapshot,plan);
    return {status:"applied",generation:(plan.generation||0)+1};
  });
}

module.exports={PROJECT,isLocal,hasMigrationFields,checkClient,invalidReason,validJournalReceipt,readPlan,fail,stageUpgrade,administer};
