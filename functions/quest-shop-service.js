"use strict";

const {randomBytes,randomInt} = require("node:crypto");
const {isDeepStrictEqual}=require("node:util");
const {COMPANION_ACTIONS,activeCompanion}=require("./quest-companions");
const {RARE_MONSTERS}=require("./quest-engine/rare-monsters.mjs");
const {replayableBattleRoll}=require("./quest-leviathan");
const {GODDESS_ACTIONS,activeGoddess,createGoddessService,stageGoddessSeals}=require("./quest-goddess");
const {NAMELESS_ACTIONS,isNameless,storedGear,showGear,altarView}=require("./quest-nameless");
const {FieldPath,FieldValue} = require("firebase-admin/firestore");
const {createQuestRules, fingerprint} = require("./quest-expedition");
const saves=require("./quest-fishing-save");
const release=require("./quest-lake-release");
const {HARBOR_ACTIONS,parseHarbor,applyHarbor}=require("./quest-harbor");
const {LAKE_ACTIONS,parseLake,applyLake}=require("./quest-lake");
const {species:lakeSpecies}=require("./quest-lake-species");
const {WARDROBE_ACTIONS}=require("./quest-wardrobe");
const {FISHING_ACTIONS,initialFishing,initializeFishingJournal,recordJournalFish,catchMilestone,
  fishingView,fishingActivityView,fishingLakeReply,fishWithRecipe,expireCast,refundCast,lakeOnlyBait} = require("./quest-fishing");
const {stageQuestRecords,updateQuestZone,publishTownGrade,publishTownLeviathan}=require("./quest-civic");
const {DAILY_ACTIONS,recordDailyActivity,dailyView,jstDay,proofMatchCount}=require("./quest-guild-daily");
const {STORAGE_ACTIONS,storageView}=require("./quest-guild-storage");
const {BLESSING_ACTIONS}=require("./quest-blessings");
const {readRankRewards,readRankClaim,stageRankClaims}=require("./quest-marks");
const {activeShrinePrayer,applyWorship}=require("./quest-shrine");
const {newYearView}=require("./quest-new-year");
const {DOLLMASTER_ACHIEVEMENT_ID}=require("./achievement-code");
const ARMORY_CUTOVER = Date.parse("2026-11-29T12:40:00Z");
const JOURNAL_PAGE_SIZE = 400;
const ACTIVITY_ACTIONS=new Set(["startRun","runTurn","castLine","reelLine","landFish","leviathanAction"]);
const LAKE_WITHOUT_PAY=new Set(["castLake","reelLake","buyLakeBait","moveLakeFish","feedCat","equipRod","upgradeRod"]);
// These operations neither change Pay nor use its balance to decide eligibility.
// Guild views include the zero-balance starter grant, even after a free guild action.
const WALLET_INDEPENDENT_ACTIONS=new Set([...ACTIVITY_ACTIONS,"state","fishJournal","relics","pullRelic","worship","newYear","recruitCompanion",
  "use","eatMeal","cookFish","cookFishBatch","setFishReserved","setFishingTarget","equipGear","unequipShield","unequipGear",...WARDROBE_ACTIONS,
  "equipAccessory","unequipAccessory","reserveGear","discardGear",...NAMELESS_ACTIONS]);

function expeditionDelta(previous,run) {
  const delta={id:run.id,baseRevision:previous.revision,revision:run.revision,snapshot:{}};
  for(const [key,value] of Object.entries(run)) {
    if(key!=="snapshot" && !isDeepStrictEqual(previous[key],value))delta[key]=value;
  }
  for(const [key,value] of Object.entries(run.snapshot)) {
    if(!isDeepStrictEqual(previous.snapshot[key],value))delta.snapshot[key]=value;
  }
  // Optional fields disappear, e.g. after opening the last discovered chest.
  const removed=Object.keys(previous.snapshot).filter(key=>!Object.hasOwn(run.snapshot,key));
  if(removed.length)delta.removedSnapshot=removed;
  return delta;
}

function saveInventory(tx,ref,snapshot,fields) {
  if (!fields.fishing || !snapshot.exists) {
    tx.set(ref,fields,{mergeFields:Object.keys(fields)});
    return;
  }
  // The engine mutates its loaded copy. Compare against the same transaction's
  // immutable snapshot; get(field) decodes a value locally without a DB read.
  const updates={};
  for (const [field,value] of Object.entries(fields)) {
    const saved=snapshot.get(field);
    if (field==="fishing" && saved) {
      for (const key of new Set([...Object.keys(saved),...Object.keys(value)])) {
        if (!isDeepStrictEqual(saved[key],value[key])) {
          updates["fishing."+key]=Object.hasOwn(value,key)?value[key]:FieldValue.delete();
        }
      }
    } else if (!isDeepStrictEqual(saved,value)) {
      updates[field]=value;
    }
  }
  if (Object.keys(updates).length)tx.update(ref,updates);
}

function activityReply(view,order,raw,gearChanged,previousRun,previousSupport) {
  const {ownerUid,sequence,event,fishing}=view;
  const lakeTurn=order.action==="castLake" || order.action==="reelLake";
  const patch={replyVersion:lakeTurn?2:1,baseSequence:raw.sequence,ownerUid,sequence,event,replayed:false,fishing};
  if(Object.hasOwn(view,"balance"))patch.balance=view.balance;
  const lost=event?.outcome==="lost" || (event?.type==="return" && event.reason==="exhausted");
  const expedition=order.action==="startRun" || Boolean(order.runId);
  if(previousRun && previousRun.id===view.run?.id)patch.runDelta=expeditionDelta(previousRun,view.run);
  else if(expedition)patch.run=view.run;
  if(!isDeepStrictEqual(raw.adventure,view.adventure))patch.adventure=view.adventure;
  if(!isDeepStrictEqual(raw.inventory,view.inventory))patch.inventory=view.inventory;
  if(gearChanged)Object.assign(patch,{gear:view.gear,owned:view.owned,levels:view.levels});
  if((gearChanged || lakeTurn) && view.nameless)patch.nameless=view.nameless;
  if(lost || order.action==="equipGear" || order.action==="unequipShield" || order.action==="unequipGear")patch.equipped=view.equipped;
  if(!isDeepStrictEqual(raw.wardrobe,view.wardrobe))patch.wardrobe=view.wardrobe;
  if(lost || event?.accessoryId)patch.accessories=view.accessories ?? {};
  if(lost || order.action==="equipAccessory" || order.action==="unequipAccessory")patch.equippedAccessories=view.equippedAccessories ?? [];
  if(lost || event?.type==="return")Object.assign(patch,{lastOutcome:view.lastOutcome,recovery:view.recovery});
  if(event?.outcome==="victory") {
    Object.assign(patch,{activeCompanion:view.activeCompanion ?? null,companionOffer:view.companionOffer ?? null});
    if(view.supportCompanion && !isDeepStrictEqual(previousSupport,view.supportCompanion))patch.supportCompanion=view.supportCompanion;
  }
  if(order.action==="startRun" || event?.type==="return" || order.action==="leviathanAction" || (event?.type==="catch" && view.leviathan?.encounter)) {
    patch.leviathan=view.leviathan ?? null;
  }
  if(view.gearSale)patch.gearSale=view.gearSale;
  // These effects can expire independently of the inventory sequence.
  if(raw.shrinePrayer)patch.shrinePrayer=view.shrinePrayer ?? null;
  if(raw.goddess)patch.goddessActive=view.goddessActive ?? null;
  if(event?.type==="catch")patch.event={...event,fish:fishWithRecipe(event.fish)};
  return patch;
}

async function restoreJournalPage(tx,questDoc,fishing,validationError) {
  const migration=fishing.journalMigration;
  // Only fish-bearing receipts are indexed here. A catch and its eventual sale
  // sort together, so the cursor needs just one ID to deduplicate page boundaries.
  let query=questDoc.collection("operations").orderBy("event.fish.id").orderBy(FieldPath.documentId())
    .select("event.type","event.fish.id","event.fish.speciesId","event.fish.lengthMm","sequence").limit(JOURNAL_PAGE_SIZE);
  if (migration.after) query=query.startAfter(migration.after.fishId,migration.after.documentId);
  const page=await tx.get(query);
  const knownIds=new Set(migration.knownIds);
  for (const receipt of page.docs) {
    const {event,sequence}=receipt.data();
    if (sequence>migration.throughSequence || !["catch","fishSale"].includes(event?.type)) continue;
    if(validationError&&!saves.validJournalReceipt(event,sequence))saves.fail(validationError,"journal-receipt");
    const fish=event.fish;
    if (knownIds.has(fish.id) || migration.lastCountedId===fish.id) continue;
    if (recordJournalFish(fishing.journal,fish)) migration.lastCountedId=fish.id;
  }
  if (page.size<JOURNAL_PAGE_SIZE) {
    delete fishing.journalMigration;
  } else {
    const last=page.docs.at(-1);
    migration.after={fishId:last.get("event.fish.id"),documentId:last.id};
  }
}

async function reconcileCatchMilestone(tx,questDoc,event) {
  // During backfill the journal may still be missing this species' largest sold fish.
  // The current catch receipt is written only after this read.
  const largest=await tx.get(questDoc.collection("operations")
    .where("event.type","in",["catch","fishSale"])
    .where("event.fish.speciesId","==",event.fish.speciesId)
    .orderBy("event.fish.lengthMm","desc").limit(1).select("event.fish.lengthMm"));
  const previousLengthMm=Math.max(event.journalMilestone.previousLengthMm ?? 0,
    largest.docs[0]?.get("event.fish.lengthMm") ?? 0);
  return catchMilestone(event.fish.lengthMm,previousLengthMm);
}

function createQuestShopService({
  firestore, realtime, HttpsError, ensureWallet, walletRef, readWallet, debitPoints, creditPoints,
  anjuPayLedgerConfigRef, stageAnjuPayOpening, appendAnjuPayEntry,
  anjuPayWalletMetadataPatch, anjuPayEntryId, mirrorWallet, bestEffort, accountCreatedAt, crownCircuitRunRef,
  prepareShrineHall,readShrineView,
}) {
  let rules;
  async function getRules() {
    if (!rules) {
      const [core,catalog] = await Promise.all([
        import("./quest-engine/game-core.mjs"), import("./quest-engine/gear-catalog.mjs"),
      ]);
      rules=createQuestRules(core,catalog,HttpsError);
    }
    return rules;
  }
  const goddess=createGoddessService({firestore,realtime,HttpsError,getRules});
  function settlePayment(transaction, ref, wallet, config, payment, requestId, time) {
    const {kind,delta,target,name,level,rank}=payment;
    const amount=Math.abs(delta);
    const labelKey = "anju_pay_" + kind;
    const groupId = anjuPayEntryId("quest-shop:" + requestId);
    const before = wallet.balance;
    stageAnjuPayOpening(transaction, ref, wallet, config, time);
    if (delta>0) creditPoints(wallet,amount);
    else debitPoints(wallet,amount);
    appendAnjuPayEntry(transaction, ref, wallet, config, {
      entryId: groupId, groupId, kind, category: delta>0 ? "earn" : "spend", labelKey, status: "posted",
      delta, nominalAmount: amount, balanceBefore: before, balanceAfter: wallet.balance,
      components: [{kind, labelKey, delta, nominalAmount: amount, status: "posted"}],
      details: {mode:"quest",questItem:target,...(name?{questGearName:name}:{}),
        ...(rank?{questGearRank:rank}:{}),...(level?{shieldLevel:level}:{})},
      occurredAt: time,
    });
    transaction.update(ref, {balance: wallet.balance, ...anjuPayWalletMetadataPatch(wallet), updatedAt: time});
  }

  async function performAction(uid, data) {
    if(GODDESS_ACTIONS.has(data?.action))return goddess.perform(uid,data);
    const receivedAt=Date.now();
    const harbor=HARBOR_ACTIONS.has(data?.action),lake=LAKE_ACTIONS.has(data?.action),extended=harbor||lake;
    // The client version indicates protocol support only. Eligibility comes
    // from the server-side document and the authenticated account.
    const v2=data?.fishingVersion===2;
    const requireState=(ok,message)=>{if(!ok)throw new HttpsError("failed-precondition",message||"釣りの記録を確認してください。");};
    if(data)saves.checkClient(data,uid,HttpsError);
    if(data?.action==="lakeStatus"){
      requireState(v2,"新しい画面で開き直してください。");
      const config=await firestore.doc(release.controlPath).get();
      return {ownerUid:uid,lakeAccess:release.access(config.data(),uid)};
    }
    const engine=await getRules();
    let order;
    if(extended){
      requireState(v2&&data.expectedUid===uid,"この環境ではまだ湖に出航できません。");
      const invalid=()=>{throw new HttpsError("invalid-argument","船着き場または湖の操作内容を確認してください。");};
      if(typeof data.requestId!=="string"||!/^[a-zA-Z0-9_-]{16,64}$/.test(data.requestId))invalid();
      const {bestiary,gearVersion,riverVersion,reuseBalance,baseSequence,fullView,replyVersion,...payload}=data;
      order=harbor?parseHarbor(payload,invalid):parseLake(payload,invalid);
    }else order=engine.parse(data);
    const activityRequest=data.replyVersion===1 && (ACTIVITY_ACTIONS.has(order.action) || Boolean(order.runId));
    const relicRequest=order.action==="relics" || order.action==="pullRelic";
    const rankPageRequest=order.action==="rankRewards";
    const markAction=BLESSING_ACTIONS.has(order.action) || order.action==="exchangeTackle";
    const shrineRequest=order.action==="shrines" || order.action==="worship";
    const newYearRequest=order.action==="newYear";
    const companionAction=COMPANION_ACTIONS.has(order.action);
    const promotion=order.action==="promote";
    const namelessAction=NAMELESS_ACTIONS.has(order.action);
    const bossAction=order.action==="leviathanAction";
    if ((namelessAction || relicRequest || rankPageRequest || markAction || shrineRequest || newYearRequest || companionAction || promotion || bossAction || WARDROBE_ACTIONS.has(order.action) || order.action==="claimProofSupplies" || data.expectedUid !== undefined) && data.expectedUid !== uid) {
      throw new HttpsError("failed-precondition", "アカウントが切り替わりました。お店を開き直してください。");
    }
    const walletDoc=walletRef(uid);
    const questDoc=firestore.collection("questInventories").doc(uid);
    const hall=shrineRequest?await prepareShrineHall(receivedAt):null;
    if(order.action==="shrines") {
      return firestore.runTransaction(async tx=>{
        const [inventory]=await tx.getAll(questDoc,{fieldMask:["run.id","shrinePrayer","sequence"]});
        const raw=inventory.data();
        if(raw?.run)throw new HttpsError("failed-precondition","街に戻ってから銅像を調べてください。");
        const serverNow=Date.now();
        const shrines=await readShrineView(tx,uid,hall,serverNow);
        return {ownerUid:uid,sequence:raw?.sequence ?? 0,shrines,shrinePrayer:activeShrinePrayer(raw?.shrinePrayer,serverNow),serverNow};
      });
    }
    const stateRequest=order.action==="state", journalRequest=order.action==="fishJournal", turn=order.action==="runTurn";
    const storageRequest=order.action==="guildStorage";
    const storageAction=STORAGE_ACTIONS.has(order.action);
    const includeStorage=storageRequest || storageAction;
    const storageDoc=questDoc.collection("storage").doc("guild");
    const guildRequest=order.action==="guild" || storageRequest;
    const proofRequest=guildRequest || order.action==="claimProofSupplies";
    const proofDay=jstDay(receivedAt);
    const bookRequest=guildRequest || order.action==="selectCompanion" || order.action==="claimLeviathanCompanion";
    const guildResponse=bookRequest || promotion || rankPageRequest || markAction || DAILY_ACTIONS.has(order.action) || storageAction;
    const readOnly=stateRequest || journalRequest || guildRequest || rankPageRequest || order.action==="relics";
    const receipt=readOnly || turn ? null : questDoc.collection("operations").doc(data.requestId);
    const signature=fingerprint(order);
    const seed=order.action==="startRun"?randomBytes(4).readUInt32LE():0;
    const recruitRoll=(order.command?.type==="battle" || order.action==="use")?randomInt(100):undefined;
    // The rank must be independent of the successful recruitment roll and stable across retries.
    const rankRoll=recruitRoll!==undefined?randomInt(100):undefined;
    const newYearRoll=newYearRequest?randomInt(100):undefined;
    const canLand=order.action==="landFish" || order.action==="reelLine";
    const bossTicket=canLand||order.action==="reelLake"?randomInt(12000):undefined;
    // Re-use each draw when Firestore retries this turn's transaction.
    const bossDraws=[];
    const maySettlePayment=(order.action==="sellLakeFish"&&order.currency==="pay")||
      ["buyBoat","buyGear","buyKit","upgradeGear","upgrade","buy","sellGear","sellGearBatch","sellFish","sellFishBatch","buyBait","restInn","expandStorage","claimDaily"].includes(order.action);
    const lakeHints=lake && data.replyVersion===2 && data.fullView!==true && !maySettlePayment &&
      (LAKE_WITHOUT_PAY.has(order.action) || (order.action==="sellLakeFish" && order.currency===undefined));
    const mayReuseBalance=data.reuseBalance===true && data.expectedUid===uid && Number.isSafeInteger(data.baseSequence) &&
      data.baseSequence>=0 && (WALLET_INDEPENDENT_ACTIONS.has(order.action) || lakeHints);
    let authCreatedAt;

    async function transact(tx) {
      // Read the release document in the same transaction as the order.
      // A concurrent pause or audience change invalidates an in-flight write.
      const [requiredWallet,questSnapshot,receiptSnapshot,config,achievement,proofRun,releaseDoc]=await Promise.all([
        mayReuseBalance ? null : tx.get(walletDoc),tx.get(questDoc),receipt && tx.get(receipt),maySettlePayment && tx.get(anjuPayLedgerConfigRef()),
        relicRequest && tx.get(firestore.collection("achievementProfiles").doc(uid)),
        proofRequest && tx.get(crownCircuitRunRef(uid,proofDay)),
        v2 && (stateRequest||extended) && tx.get(firestore.doc(release.controlPath)),
      ]);
      const raw=questSnapshot.data() || {};
      if(newYearRequest)requireState(order.day===newYearView(null,receivedAt)?.day && order.day===newYearView(null,Date.now())?.day,
        "日本時間の日付が変わったか、お正月の催しが終了しました。");
      const migrated=saves.hasMigrationFields(raw.fishing);
      // Shared equipment commands are lake writes only when the player is afloat.
      const aboardGear=raw.fishing?.lake?.away&&["equipGear","unequipShield","unequipGear"].includes(order.action);
      // eatFish is the town bag's lake-only healing action. River meals use eatMeal.
      const lakeBaitExchange=migrated&&order.action==="exchangeTackle"&&order.kind==="bait"&&lakeOnlyBait(raw.fishing,order.item);
      const sharedLakeAction=aboardGear||(migrated&&(order.action==="eatFish"||lakeBaitExchange));
      const control=releaseDoc||(sharedLakeAction&&await tx.get(firestore.doc(release.controlPath)));
      const lakeAccess=control?release.access(control.data(),uid):undefined;
      // No opt-in, upgrade or extra migration reads for pre-release saves.
      // Existing V2 saves remain usable even after access is withdrawn.
      const canUpgrade=stateRequest&&lakeAccess==="open";
      const plan=migrated||canUpgrade?await saves.readPlan(tx,questSnapshot,{
        checkPause:canUpgrade||extended||FISHING_ACTIONS.has(order.action),
      }):null;
      if(plan?.status==="hold")saves.fail(HttpsError,plan.reason);
      const moveStorage=raw.guildStorage!==undefined;
      const separateStorage=raw.guildStorageSummary!==undefined;
      if(moveStorage && separateStorage)throw new HttpsError("failed-precondition","倉庫の保存先を確認できません。");
      if(storageRequest && raw.run)throw new HttpsError("failed-precondition","倉庫は街のギルドで利用できます。");
      const unlockedAt=relicRequest && achievement.get("unlocked."+DOLLMASTER_ACHIEVEMENT_ID);
      const relicUnlocked=Number.isSafeInteger(unlockedAt) && unlockedAt>0;
      const proofProgress=proofRequest?proofMatchCount(proofRun.data(),proofDay):undefined;
      const migrating=raw.equipmentVersion==null;
      let legacyIron=false;
      // A first sword can now be in storage, even after losing the carried kit.
      // Keep the historical iron-shield migration available only until the first wipe.
      const hasFirstSword=items=>Array.isArray(items) && items.some(g=>g.id==="first-wood-sword");
      const originalKit=migrating || (!raw.originalKitLost && raw.lastOutcome?.kind!=="lost" && !raw.run &&
        (hasFirstSword(raw.gear) || hasFirstSword(raw.guildStorage?.gear) || raw.guildStorageSummary?.firstSword));
      const checkLegacyIron=originalKit && !raw.leviathan?.encounter && !raw.legacyIronRetired && stateRequest && data.legacyIron===true && !raw.owned?.shield?.iron;
      const prior=!readOnly && (receiptSnapshot?.data() || (!migrating && raw.lastTurn?.requestId===data.requestId ? raw.lastTurn : null));
      if(!prior){
        if((extended||sharedLakeAction)&&lakeAccess!=="open"&&!["reelLake","returnTown"].includes(order.action)){
          const paused=lakeAccess==="paused";
          throw new HttpsError("failed-precondition",paused?"水鏡の大水域は一時休止中です。":"水鏡の大水域は現在ご利用いただけません。",
            {reason:paused?"lake-paused":"lake-closed"});
        }
        if(extended)requireState(plan?.status==="applied"&&!raw.run,"船着き場で釣りの記録を確認してください。");
        if(migrated&&!v2&&!readOnly)throw new HttpsError("failed-precondition",
          "釣りの記録が更新されました。ページを再読み込みしてから続けてください。",{reason:"client-version"});
        if(raw.fishing?.lake?.away&&!readOnly&&!extended){
          requireState(aboardGear&&!raw.fishing.lake.cast,
            "街に戻ってから操作してください。");
        }
        if(plan?.paused&&(extended||FISHING_ACTIONS.has(order.action))&&
          !["reelLake","returnTown","reelLine","landFish"].includes(order.action))saves.fail(HttpsError,"paused");
      }
      // A reply may omit balance only for an established same-revision account.
      // Replays, new inventories, old equipment and stale tabs need a fresh balance.
      // A fishing journal backfill is independent of both the wallet and equipment.
      const sameLake=lakeHints && data.baseSequence===raw.sequence && Number.isSafeInteger(data.baseSequence) &&
        data.baseSequence>=0 && !prior && !migrating && !moveStorage && !raw.run && raw.adventure?.startedAt!=null &&
        plan?.status==="applied" && raw.fishing?.lake?.away===true && !!raw.fishing.journal && !raw.fishing.journalMigration;
      const reuseBalance=mayReuseBalance && data.baseSequence===raw.sequence && !prior && !migrating && !checkLegacyIron &&
        raw.adventure?.startedAt!=null && (!lake || sameLake);
      const walletSnapshot=reuseBalance ? null : requiredWallet || await tx.get(walletDoc);
      if (walletSnapshot && !walletSnapshot.exists) return null;
      const wallet=walletSnapshot ? readWallet(walletSnapshot) : null;
      if((rankPageRequest || markAction) && raw.run)throw new HttpsError("failed-precondition","街に戻ってからギルドを利用してください。");
      if(relicRequest && raw.run)throw new HttpsError("failed-precondition","街に戻ってから石座を調べてください。");
      if (checkLegacyIron) {
        const createdAt=walletSnapshot.createTime.toMillis();
        if (createdAt>0 && createdAt<ARMORY_CUTOVER) legacyIron=true;
        else {
          authCreatedAt ??= await accountCreatedAt(uid);
          legacyIron=authCreatedAt>0 && authCreatedAt<ARMORY_CUTOVER;
        }
      }
      // First quest use, including older town visitors, is independent of wallet and account age.
      const initialStartedAt=Math.floor(questSnapshot.createTime?.toMillis() ?? receivedAt);
      // The summary also marks a migrated inventory. Never fall back to a free
      // empty warehouse if a previously saved document is missing.
      const stored=includeStorage && separateStorage && !raw.run ? await tx.get(storageDoc) : null;
      if(stored && !stored.exists)throw new HttpsError("failed-precondition","倉庫の保存状態を確認できません。");
      const seals=(stateRequest || namelessAction) && !prior ? await stageGoddessSeals(tx,firestore,uid,raw,receivedAt) : null;
      const state=engine.load(stored?{...raw,guildStorage:stored.data()}:raw,legacyIron,data.legacyLoadout,initialStartedAt);
      state.namelessShards=seals?.namelessShards ?? raw.namelessShards ?? 0;
      if(seals && stateRequest)state.sequence++;
      state.shrinePrayer=raw.shrinePrayer;
      state.newYear=raw.newYear ?? null;
      state.marks=raw.marks ?? 0;
      const rankPage=rankPageRequest?await readRankRewards(tx,firestore,questDoc,uid,order.cursor):null;
      state.guildDaily=raw.guildDaily;
      state.fishing=raw.fishing ?? initialFishing();
      const initializedJournal=initializeFishingJournal(state.fishing,state.sequence);
      const restoringJournal=journalRequest && Boolean(state.fishing.journalMigration);
      if (restoringJournal) await restoreJournalPage(tx,questDoc,state.fishing,v2&&HttpsError);
      const grantLateLegacy=!migrating && legacyIron && !state.gear.some(g=>g.gearId==="iron-shield") &&
        !engine.storageSummary(state).ironShield;
      if (grantLateLegacy) {
        state.gear.push({id:"first-iron-shield",gearId:"iron-shield",level:0});
        state.sequence++;
      }
      // The previous view must describe this exact revision. A retry, migration
      // or another tab's command receives an authoritative full snapshot.
      const lakeCompact=sameLake && (order.action==="castLake" || order.action==="reelLake") && data.baseSequence===state.sequence;
      const compact=(activityRequest || lakeCompact) && data.fullView!==true && Number.isSafeInteger(data.baseSequence) && data.baseSequence===state.sequence &&
        !prior && !migrating && !grantLateLegacy && !initializedJournal && !state.fishing.journalMigration;
      const previousGearCount=state.gear.length;
      // saveTurn updates the loaded run and appends finds in place.
      const previousRun=compact && order.runId && state.run?structuredClone(state.run):null;
      const previousSupport=compact?activeCompanion(state.companions,"support"):null;
      if(!prior && realtime && (newYearRequest || order.action==="departLake" || order.action==="leviathanAction" && order.command==="challenge")) {
        const duels=realtime.ref("questTown/duels");
        const id=(await duels.child("players/"+uid).get()).val();
        if(id) {
          const invite=(await duels.child("requests/"+id).get()).val();
          if(invite?.state==="accepted" && invite.expiresAt>receivedAt)
            throw new HttpsError("failed-precondition","貼り合いの対戦準備に入っています。");
        }
      }
      const finishExpired=(stateRequest || guildRequest || (newYearRequest && !prior) || order.action==="startRun") && expireCast(state.fishing,receivedAt);
      let event=null, balanceChanged=false;
      if (prior) {
        if (prior.fingerprint ? prior.fingerprint!==signature : !engine.matchesLegacy(prior,order)) {
          throw new HttpsError("already-exists","この操作番号は別の取引に使用されています。");
        }
        if (extended || prior.sequence===state.sequence || (canLand && prior.event?.type==="catch")) event=prior.event ?? null;
        // A pre-upgrade receipt includes the old free allowance.
        if (event?.type==="storageExpansion") event={...event,capacity:state.guildStorage.capacity};
      } else if (!readOnly) {
        // Replays of old casts still resolve above, but never start a new one without a fight.
        if(order.action==="castLine" && order.spot===undefined)
          throw new HttpsError("failed-precondition","川釣りが新しくなりました。ページを再読み込みしてください。");
        if(activeGoddess(raw,Date.now()))throw new HttpsError("failed-precondition","女神戦を終えて街に戻ってから操作してください。");
        if(state.leviathan?.encounter && !bossAction)throw new HttpsError("failed-precondition","リヴァイアサンをリリースするか、戦闘を終えてください。");
        let result;
        if(extended){
          const context={requestId:data.requestId,receivedAt,balance:wallet?.balance,now:Date.now(),roll:randomInt,bossTicket};
          result=harbor?applyHarbor(state,order,context,requireState):applyLake(state,order,context,requireState);
          if(result.event.type==="lakeLegend")tx.create(questDoc.collection("lakeLegends").doc(result.event.legend.id),result.event.legend);
        }else if(order.action==="worship") {
          if(state.run)throw new HttpsError("failed-precondition","街に戻ってから参拝してください。");
          const shrines=await readShrineView(tx,uid,hall,Date.now());
          result=applyWorship(state,order,shrines,receivedAt,Date.now(),(ok,message)=>{
            if(!ok)throw new HttpsError("failed-precondition",message);
          });
        } else if(order.action==="claimRankMarks") {
          const rewards=await readRankClaim(tx,firestore,uid,order.awardIds);
          if(rewards.length!==order.awardIds.length)throw new HttpsError("failed-precondition","受取状況が変わりました。確定済みの順位報酬をもう一度確認してください。");
          const amount=rewards.reduce((sum,reward)=>sum+reward.amount,0);
          if(!Number.isSafeInteger(state.marks) || state.marks<0 || !Number.isSafeInteger(state.marks+amount))throw new HttpsError("out-of-range","証の残高を確認できません。");
          stageRankClaims(tx,firestore,uid,rewards,receivedAt);
          state.marks+=amount;
          result={event:{type:"rankMarks",amount,awardIds:order.awardIds}};
        } else {
          result=engine.apply(state,order,{requestId:data.requestId,seed,balance:wallet?.balance,receivedAt,now:Date.now(),
            relicUnlocked,proofProgress,recruitRoll,rankRoll,newYearRoll,bossTicket,...(bossAction?{battleRoll:replayableBattleRoll(bossDraws)}:{})});
        }
        recordDailyActivity(state,order,result,receivedAt);
        event=result.event;
        if (event?.journalMilestone && state.fishing.journalMigration) {
          event.journalMilestone=await reconcileCatchMilestone(tx,questDoc,event);
        }
        if (result.payment) {
          if (result.payment.delta<0 && data.expectedCost!==undefined && -result.payment.delta!==data.expectedCost) {
            throw new HttpsError("failed-precondition","表示時の価格と異なります。最新の価格を確認してください。");
          }
          settlePayment(tx,walletDoc,wallet,config,result.payment,data.requestId,Date.now());
          balanceChanged=true;
        }
        state.sequence++;
        const completed={fingerprint:signature,sequence:state.sequence,event};
        if (receipt) tx.create(receipt,{...completed,at:Date.now()});
        else state.lastTurn={...completed,requestId:data.requestId};
      }
      // Older screens dereference fight.fish. Abort before a new cast can spend
      // bait or an old tab can receive a fight that it cannot render.
      if(((!prior && order.action==="castLine") || state.fishing.cast?.fight) &&
          !(Number.isSafeInteger(data.riverVersion) && data.riverVersion>=2)) {
        throw new HttpsError("failed-precondition","川釣りが新しくなりました。ページを再読み込みしてください。");
      }
      const {gear,equipped,inventory,adventure,run,recovery,lastOutcome,sequence,lastTurn}=state;
      const hasSeries=gear.some(isNameless) || engine.storageSummary(state).relics.some(id=>isNameless({gearId:id}));
      if(hasSeries && !(Number.isSafeInteger(data.gearVersion) && data.gearVersion>=3))
        throw new HttpsError("failed-precondition","新しい装備に対応するため、ページを再読み込みしてください。");
      if(hasSeries)engine.loadout(state);
      // Roll back a first deep drop for stale clients. Retrying the same turn
      // after a refresh uses the same seed, chest or encounter serial.
      if(!(Number.isSafeInteger(data.gearVersion) && data.gearVersion>=2) && engine.needsWardrobe(state)) {
        throw new HttpsError("failed-precondition","深層の装備に対応した画面が必要です。ページを再読み込みして冒険を続けてください。");
      }
      const floor=run?.snapshot.floor || 0;
      const fish=!prior && ["catch","lakeCatch"].includes(event?.type)?event.fish:null;
      const records=raw.questRecords || {};
      const recordImproved=floor>(records.floor || 0) || fish && fish.lengthMm>(records.lengthMm || 0);
      const {owned,levels}=engine.projection(state);
      const hasAccessories=Object.keys(state.accessories).length>0;
      const battleMeal=turn && order.command.type==="battle" && order.command.action==="meal";
      const fishingChanged=!raw.fishing || initializedJournal || restoringJournal || finishExpired ||
        (!prior && (extended || FISHING_ACTIONS.has(order.action) || battleMeal || order.action==="guildBait" || order.action==="claimProofSupplies"));
      const persistState=migrating || moveStorage || Boolean(seals) || raw.adventure?.startedAt==null || raw.adventure?.hp!==adventure.hp ||
        grantLateLegacy || fishingChanged || recordImproved || (!readOnly && !prior);
      if (persistState) {
        const fields={equipmentVersion:1,gear:hasSeries?storedGear(gear):gear,equipped,wardrobe:state.wardrobe,inventory,adventure,run,recovery,lastOutcome,sequence,lastTurn,
          owned,levels,updatedAt:Date.now()};
        if(seals)fields.namelessSeals=seals.namelessSeals;
        if(seals || namelessAction)fields.namelessShards=state.namelessShards;
        if (lastOutcome?.kind==="lost" && !raw.originalKitLost)fields.originalKitLost=true;
        if(!prior && event?.type==="gearDiscard" && event.gearId==="iron-shield")fields.legacyIronRetired=true;
        if (fishingChanged)fields.fishing=state.fishing;
        if(!prior && (bossAction || (event?.type==="catch"||event?.type==="returned") && state.leviathan?.encounter))fields.leviathan=state.leviathan;
        if(!prior && (companionAction || event?.outcome==="victory"))fields.companions=state.companions;
        if(hasAccessories || raw.accessories!==undefined)fields.accessories=state.accessories;
        if(state.equippedAccessories.length || raw.equippedAccessories!==undefined)fields.equippedAccessories=state.equippedAccessories;
        if (state.guildDaily!==raw.guildDaily)fields.guildDaily=state.guildDaily;
        if (!prior && markAction)fields.marks=state.marks;
        if (!prior && order.action==="upgradeBlessing")fields.blessings=state.blessings;
        if (!prior && order.action==="worship")fields.shrinePrayer=state.shrinePrayer;
        if (!prior && newYearRequest && event.drawn)fields.newYear=state.newYear;
        // The first successful load of an inline warehouse moves it atomically.
        // Subsequent transfers update both documents in the same payment transaction.
        if(moveStorage || (!prior && storageAction)) {
          if(moveStorage)fields.guildStorage=FieldValue.delete();
          const summary=engine.storageSummary(state);
          if(!isDeepStrictEqual(summary,raw.guildStorageSummary))fields.guildStorageSummary=summary;
          const savedStorage={...state.guildStorage,gear:storedGear(state.guildStorage.gear)};
          if(separateStorage)tx.set(storageDoc,savedStorage);
          else tx.create(storageDoc,savedStorage);
        }
        if (recordImproved) {
          fields.questRecords=stageQuestRecords(tx,firestore,uid,{records,name:raw.questDisplayName,floor,
            fish:fish?{fishName:fish.name,lengthMm:fish.lengthMm}:null,at:Date.now()});
        }
        saveInventory(tx,questDoc,questSnapshot,fields);
      }
      // A migration gets its own commit, separate from equipment repairs,
      // journal backfill, goddess rewards and the one-time warehouse split.
      const upgrade=canUpgrade&&plan.status==="ready"&&!persistState&&!activeGoddess(raw,receivedAt);
      if(upgrade)Object.assign(state.fishing,saves.stageUpgrade(tx,questSnapshot,plan));
      const includeFishingGuide=activityRequest || (!turn && !(bossAction && state.leviathan?.encounter?.phase==="battle"));
      const gearChanged=gear.length!==previousGearCount || (hasSeries && ["equipGear","unequipGear","unequipShield"].includes(order.action));
      const refreshSale=!compact || lakeCompact || gearChanged || order.action==="startRun" || event?.type==="return";
      const view={ownerUid:uid,...(wallet?{balance:wallet.balance}:{}),gear,equipped,wardrobe:state.wardrobe,inventory,adventure,run,recovery,lastOutcome,
        ...(refreshSale?{gearSale:engine.gearSale(state,receivedAt)}:{}),
        sequence,owned,levels,prices:engine.prices,event,replayed:Boolean(prior),
        fishing:lakeCompact?fishingLakeReply(state.fishing,event):
          compact?fishingActivityView(state.fishing,order,event):fishingView(state.fishing,Date.now(),includeFishingGuide)};
      const follower=activeCompanion(state.companions);
      if(lakeCompact)view.fishing.lakeAccess=lakeAccess;
      if(v2&&!compact){
        if(lakeAccess!==undefined)view.fishing.lakeAccess=lakeAccess;
        if(upgrade&&state.fishing.xp>0)view.fishing.migrated=true;
        if(canUpgrade&&!state.fishing.schemaVersion&&!plan.paused&&!state.run&&!state.fishing.cast&&
            !state.leviathan?.encounter&&!state.fishing.journalMigration&&plan.status!=="rolled-back"&&!activeGoddess(raw,receivedAt))
          view.fishing.needsMigration=true;
        if(state.fishing.schemaVersion===2){
          view.fishing.lakeFish=state.fishing.fish.filter(item=>item.origin==="lake-v2");
          view.fishing.lakeGuide=lakeSpecies.filter(item=>item&&item.id!==5).map(({speciesId,name,level,id})=>
            ({speciesId,name,level,species:id}));
        }
      }
      if(!compact || gearChanged || (lakeCompact && hasSeries)) {
        if(hasSeries)view.gear=showGear(gear);
        if(hasSeries || stateRequest || namelessAction)view.nameless=altarView(state,engine.storageSummary(state));
      }
      const support=activeCompanion(state.companions,"support");
      if(follower)view.activeCompanion=follower;
      if(support)view.supportCompanion=support;
      const raid=activeGoddess(raw,Date.now());
      if(raid)view.goddessActive={id:raid.id,expiresAt:raid.expiresAt};
      if(!run && state.leviathan && (state.leviathan.wins || state.leviathan.encounter || bossAction)) {
        view.leviathan={...state.leviathan,...(state.leviathan.encounter?{lossCount:engine.lossCount(state)}:{})};
      }
      if(state.companions.pending)view.companionOffer=state.companions.pending;
      if(!run && bookRequest)view.companionBook={members:state.companions.members,
        ...(state.leviathan?.wins>0 && !state.companions.members.leviathan
          ?{leviathanClaimable:true,leviathanRank:state.companions.leviathanRank ?? "B"}:{})};
      if(hasAccessories)view.accessories=state.accessories;
      if(state.equippedAccessories.length)view.equippedAccessories=state.equippedAccessories;
      if(Object.keys(state.blessings).length)view.blessings=state.blessings;
      const prayer=activeShrinePrayer(state.shrinePrayer,Date.now());
      if(prayer)view.shrinePrayer=prayer;
      const claims=engine.relicClaims(state);
      if(claims.sword || claims.shield)view.relicClaims=claims;
      if(relicRequest)view.relics={unlocked:relicUnlocked,claimed:{sword:!!claims.sword,shield:!!claims.shield}};
      if (guildResponse && !run) {
        const now=Date.now();
        view.guildDaily=dailyView(state,wallet.balance,now,proofRequest && jstDay(now)!==proofDay?0:proofProgress);
        if(includeStorage)view.guildStorage=storageView({...state.guildStorage,gear:showGear(state.guildStorage.gear)});
        view.guildBlessings={balance:state.marks,ranks:state.blessings,...rankPage};
      }
      // Older tabs cannot render a species that is missing from their bestiary.
      // Abort the transaction so a reload resumes at the same step or offer.
      const bestiary=Number.isSafeInteger(data.bestiary)?data.bestiary:0;
      if(bestiary<3) {
        const visibleKinds=[run?.snapshot.battle?.kind,view.companionOffer?.kind,follower?.kind,support?.kind,event?.kind,
          ...Object.keys(view.companionBook?.members ?? {})];
        if(visibleKinds.some(kind=>kind==="viper" || kind==="fairy"))
          throw new HttpsError("failed-precondition","新しい魔物に対応した画面が必要です。ページを再読み込みして冒険を続けてください。");
        if(bestiary<2 && visibleKinds.some(kind=>Object.hasOwn(RARE_MONSTERS,kind)))
          throw new HttpsError("failed-precondition","希少な魔物に対応した画面が必要です。ページを再読み込みして冒険を続けてください。");
      }
      // A paid facility verifies the wallet even when a recently viewed inventory is unchanged.
      // The document timestamp also covers repairs and other writes that keep the same sequence.
      const revisionTime=questSnapshot.updateTime;
      if(stateRequest && data.facilityView===1 && !persistState && !upgrade && revisionTime) {
        view.facilityRevision=revisionTime.seconds+":"+revisionTime.nanoseconds+(v2?":"+lakeAccess:"");
      }
      const sameFacilityState=stateRequest && data.stateIfCurrent===true && data.expectedUid===uid && Boolean(wallet) &&
        Number.isSafeInteger(data.baseSequence) && data.baseSequence===sequence && !persistState &&
        !run && !view.goddessActive && !view.leviathan?.encounter && !view.fishing.cast && view.fishing.journalReady &&
        Number.isSafeInteger(data.stateAsOf) && data.stateAsOf>0 && data.stateAsOf<=receivedAt &&
        Boolean(view.facilityRevision) && view.facilityRevision===data.facilityRevision;
      return {view:compact?activityReply(view,order,raw,gearChanged,previousRun,previousSupport):view,newYear:state.newYear,inDungeon:Boolean(run),balanceChanged,sameFacilityState,repairGoddess:Boolean(raw.goddess?.active && !raid) ||
        (realtime && raw.goddess?.zoneSequence>(raw.goddessZonePublished || 0))};
    }

    let result=await firestore.runTransaction(transact);
    if (!result) {
      await ensureWallet(uid);
      result=await firestore.runTransaction(transact);
      if (!result) throw new HttpsError("unavailable","AnjuPay残高を確認できません。");
    }
    if (result.balanceChanged) await bestEffort("quest shop wallet",[mirrorWallet(uid,result.view.balance)]);
    if(result.repairGoddess)await goddess.repair(uid);
    // Complete publication for every live tab. A retry with the same receipt
    // can repair RTDB after a committed Firestore transaction.
    if(realtime && promotion)await publishTownGrade(realtime,uid,result.view.adventure.grade);
    if(realtime && order.action==="leviathanAction" &&
        (order.command==="challenge" || !result.view.leviathan?.encounter)) {
      await publishTownLeviathan(realtime,uid,result.view.leviathan?.encounter?.phase==="battle",result.view.sequence);
    }
    if (realtime && (["startRun","departLake","returnTown"].includes(order.action) || (order.runId && ["runTurn","use"].includes(order.action) && !result.inDungeon))) {
      const zone=result.inDungeon?"dungeon":result.view.fishing.lake?.away?"lake":"town";
      await bestEffort("quest attendance",[updateQuestZone(realtime,uid,zone,result.view.sequence)]);
    }
    const serverNow=Date.now();
    if(result.sameFacilityState && !result.repairGoddess && serverNow>=data.stateAsOf &&
        serverNow-data.stateAsOf<=15000 && jstDay(data.stateAsOf)===jstDay(serverNow)) {
      return {stateUnchanged:true,ownerUid:uid,sequence:result.view.sequence,balance:result.view.balance,facilityRevision:result.view.facilityRevision,serverNow};
    }
    result.view.fishing.serverNow=serverNow;
    const newYear=newYearView(result.newYear,serverNow);
    if(newYear)result.view.newYear=newYear;
    return result.view;
  }
  async function interruptForDuel(uids,{id,acceptedAt}) {
    const refs=uids.map(uid=>firestore.collection("questInventories").doc(uid));
    await firestore.runTransaction(async tx=>{
      const snapshots=await tx.getAll(...refs);
      for(const snap of snapshots) {
        const raw=snap.data(),encounter=raw?.leviathan?.encounter;
        if(raw?.fishing?.lake?.away)throw new HttpsError("failed-precondition","湖から街に戻ってください。");
        if(activeGoddess(raw,Date.now()))throw new HttpsError("failed-precondition","無名の女神との交戦中です。");
        if(encounter?.phase==="battle")throw new HttpsError("failed-precondition","リヴァイアサンとの交戦中です。");
        const patch={};
        // After bindRoom the RTDB pointer is cleared. Fence an overlapping raid start
        // with this Firestore write and remember which accepted room to check on entry.
        if(id && raw?.adventure?.grade>=1 && (!raw.goddessDuel || acceptedAt>raw.goddessDuel.acceptedAt ||
          (acceptedAt===raw.goddessDuel.acceptedAt && id!==raw.goddessDuel.id)))patch.goddessDuel={id,acceptedAt};
        if(encounter?.phase==="offer" && encounter.startedAt<=acceptedAt)patch["leviathan.encounter"]=null;
        if(raw?.fishing && refundCast(raw.fishing,acceptedAt))patch.fishing=raw.fishing;
        if(Object.keys(patch).length)tx.update(snap.ref,{...patch,sequence:raw.sequence+1,updatedAt:Date.now()});
      }
    });
  }
  return {performAction,interruptForDuel};
}

module.exports = {createQuestShopService};
