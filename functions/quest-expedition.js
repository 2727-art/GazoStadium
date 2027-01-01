"use strict";

const {createHash} = require("node:crypto");
const {COMPANION_ACTIONS,loadCompanions,activeCompanion,parseCompanionOrder,applyCompanionOrder,recordCompanionVictory}=require("./quest-companions");
const {parseLeviathan,applyLeviathan}=require("./quest-leviathan");
const {FISHING_ACTIONS,baitPrices,parseFishing,applyFishing,cookingTiers} = require("./quest-fishing");
const {DAILY_ACTIONS,parseDaily,applyDaily}=require("./quest-guild-daily");
const {BLESSING_ACTIONS,parseRankPage,parseBlessingOrder,applyUpgrade,loadBlessingRanks}=require("./quest-blessings");
const {activeShrinePrayer,parseWorship}=require("./quest-shrine");
const {newYearView,applyNewYear}=require("./quest-new-year");
const {STORAGE_ACTIONS,loadStorage,applyStorage} = require("./quest-guild-storage");
const {ACCESSORIES,ACCESSORY_SLOTS}=require("./quest-engine/accessories.mjs");
const {MAX_GRADE}=require("./quest-engine/grades.mjs");
const {loadAccessories}=require("./quest-accessory-inventory");
const {WARDROBE_ACTIONS,wardrobeRules}=require("./quest-wardrobe");
const {NAMELESS_ACTIONS,isNameless,parseNameless,validPiece,restorePiece,actualLoadout,applyNameless}=require("./quest-nameless");
// Only these two are required for entry, purchased at the smith or restored by a starter kit.
const slots = ["weapon", "shield"];
const materials = ["wood", "iron"];
const items = ["herb", "highHerb", "antidote", "scroll"];
const relicGear={sword:"doll-liberator-sword",shield:"doll-liberator-shield"};
const directions = ["up", "down", "left", "right"];
// An encounter takes at most 23 traversable steps. Allow a final turn into a wall.
const maxWalkDirections = 24;
const herbPrice = 5;
const dayMs = 24 * 60 * 60 * 1000;
const japanOffsetMs = 9 * 60 * 60 * 1000;
const ordinarySaleLimit = 15;
const ordinarySalePrices = {R:1, SR:1, SSR:2, LR:3};
const gearSaleBands = [
  {floor:50, prices:{R:1, SR:2, SSR:4, LR:8}},
  {floor:70, prices:{R:1, SR:3, SSR:6, LR:12}},
  {floor:90, prices:{R:2, SR:4, SSR:8, LR:16}},
];
const requestPattern = /^[A-Za-z0-9_-]{16,64}$/;
const instancePattern = /^[A-Za-z0-9_-]{1,112}$/;
const baseId = (slot, material) => material + (slot === "weapon" ? "-sword" : "-shield");
const makeInstance = (prefix, gearId, level = 0) => ({id: prefix + "-" + gearId, gearId, level});
const baseTarget = (slot, material) => slot === "weapon" ? material + "Sword" : material;

function createQuestRules(core, catalog, HttpsError) {
  const {GEAR_CATALOG, GEAR_SLOTS, gearUpgradeCost} = catalog;
  const wardrobeOps=wardrobeRules(catalog,requireState,invalid);
  const priceRows = Object.fromEntries(Object.keys(GEAR_CATALOG).filter(id=>!["wardrobe","nameless"].includes(GEAR_CATALOG[id].origin)).map(id =>
    [id, [0, 1, 2].map(level => gearUpgradeCost(id, level))]));
  const prices = {
    upgrade: priceRows["iron-shield"], shieldUpgrade: {wood: priceRows["wood-shield"], iron: priceRows["iron-shield"]},
    gear: {shield: {wood: 0, iron: 40}, weapon: {wood: 0, iron: 35}},
    instanceUpgrade: priceRows, kit: 10, herb: herbPrice, highHerb: 15, antidote: 5,
    scroll: 15, inn: 3 * herbPrice, ...baitPrices,
  };
  function requireState(value, message) {
    if (!value) throw new HttpsError("failed-precondition", message);
  }
  function invalid() { throw new HttpsError("invalid-argument", "クエストの操作内容を確認してください。"); }
  function command(value) {
    if(value?.type==="recall")return {type:"recall"};
    if(value?.type==="battle" && value.action==="meal" && cookingTiers.some(tier=>tier.rank===value.rank)) {
      return {type:"battle",action:"meal",rank:value.rank};
    }
    if (value?.type === "battle" && ["attack","guard","flee","tideCall"].includes(value.action)) {
      return {type:"battle",action:value.action};
    }
    if (value?.type === "step" && directions.includes(value.direction)) {
      return {type:"step", direction:value.direction};
    }
    if (value?.type === "walk" && Array.isArray(value.directions) && value.directions.length >= 1 && value.directions.length <= maxWalkDirections) {
      const steps = [...value.directions];
      // One bit per step keeps manually interrupted stair routes in the same walk packet.
      const guidedSteps=value.guidedSteps===undefined?0:value.guidedSteps;
      if (steps.every(direction => directions.includes(direction)) && Number.isInteger(guidedSteps)
          && guidedSteps>=0 && guidedSteps<2**steps.length) {
        return {type:"walk",directions:steps,...(guidedSteps?{guidedSteps}:{})};
      }
    }
    if (value?.type === "interact") return {type:"interact"};
    if (["combat","chest"].includes(value?.type)
        && Number.isInteger(value.x) && value.x >= 0 && value.x < core.COLS
        && Number.isInteger(value.y) && value.y >= 0 && value.y < core.ROWS) {
      return {type:value.type, x:value.x, y:value.y};
    }
    return invalid();
  }
  function parse(data) {
    if(data?.action==="rankRewards")return parseRankPage(data,invalid);
    if (["state","fishJournal","guild","guildStorage","relics","shrines"].includes(data?.action)) return {action:data.action};
    if (typeof data?.requestId !== "string" || !requestPattern.test(data.requestId)) invalid();
    const action=data.action;
    if(NAMELESS_ACTIONS.has(action))return parseNameless(data,invalid);
    if(WARDROBE_ACTIONS.has(action))return wardrobeOps.parse(data);
    if(action==="leviathanAction")return parseLeviathan(data,requestPattern,invalid);
    if(COMPANION_ACTIONS.has(action))return parseCompanionOrder(data,invalid);
    if(action==="worship")return parseWorship(data,invalid);
    const order={action};
    if (action==="promote") {
      if(!Number.isInteger(data.expectedGrade) || data.expectedGrade<0 || data.expectedGrade>=MAX_GRADE)invalid();
      order.expectedGrade=data.expectedGrade;
    } else if (["sellGearBatch","discardGear","reserveGear"].includes(action)) {
      if(!Number.isSafeInteger(data.expectedSequence) || data.expectedSequence<0)invalid();
      order.expectedSequence=data.expectedSequence;
      if(action==="sellGearBatch") {
        if(!Array.isArray(data.itemIds) || !data.itemIds.length ||
          !data.itemIds.every(id=>typeof id==="string" && instancePattern.test(id)) ||
          new Set(data.itemIds).size!==data.itemIds.length || !Number.isSafeInteger(data.expectedPrice) || data.expectedPrice<1)invalid();
        order.itemIds=data.itemIds;order.expectedPrice=data.expectedPrice;
      } else {
        if(typeof data.itemId!=="string" || !instancePattern.test(data.itemId))invalid();
        order.itemId=data.itemId;
        if(action==="reserveGear") {
          if(typeof data.reserved!=="boolean")invalid();
          order.reserved=data.reserved;
        }
      }
    } else if (["equipAccessory","unequipAccessory","depositAccessory","withdrawAccessory"].includes(action)) {
      if(typeof data.accessoryId!=="string" || !Object.hasOwn(ACCESSORIES,data.accessoryId))invalid();
      order.accessoryId=data.accessoryId;
    } else if (BLESSING_ACTIONS.has(action))parseBlessingOrder(order,data,invalid);
    else if (action==="pullRelic") {
      if (typeof data.item!=="string" || !Object.hasOwn(relicGear,data.item))invalid();
      order.item=data.item;
    } else if (DAILY_ACTIONS.has(action))parseDaily(order,data,invalid);
    else if (FISHING_ACTIONS.has(action)) parseFishing(order,data,invalid,core.getFishingWater);
    else if (action==="newYear") {
      if(typeof data.day!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(data.day))invalid();
      order.day=data.day;
    } else if (action==="restInn") {
      if (!Number.isSafeInteger(data.expectedCost) || data.expectedCost<0 || data.expectedCost>prices.inn) invalid();
      order.expectedCost=data.expectedCost;
    }
    else if (["buy","use"].includes(action) && items.includes(data.item)) order.item=data.item;
    else if (action === "buyGear" && slots.includes(data.slot) && materials.includes(data.gear)) {
      order.slot=data.slot;order.gear=data.gear;
    } else if (action === "upgrade" && materials.includes(data.shield)) order.shield=data.shield;
    else if (["upgradeGear","equipGear","unequipShield","unequipGear","sellGear","depositGear","withdrawGear"].includes(action) && typeof data.itemId === "string" && instancePattern.test(data.itemId)) order.itemId=data.itemId;
    else if (action==="expandStorage" && Number.isSafeInteger(data.expectedCost) && data.expectedCost>0) order.expectedCost=data.expectedCost;
    else if (["buyKit","help"].includes(action) && typeof data.lossId === "string" && requestPattern.test(data.lossId)) {
      order.lossId=data.lossId;
      if (action === "help") {
        if (![1,2,3].includes(data.step)) invalid();
        order.step=data.step;
      }
    } else if (action === "runTurn") order.command=command(data.command);
    else if (action === "startRun") {
      if (data.floor!==undefined && data.floor!==1) {
        if (!Number.isSafeInteger(data.floor) || data.floor<10 || data.floor%10!==0) invalid();
        order.floor=data.floor;
      }
      // An older tab does not know the natural forms and sends no terrain.
      if (data.terrain!==undefined) {
        if (!Number.isSafeInteger(data.terrain) || data.terrain<1) invalid();
        order.terrain=Math.min(data.terrain,core.TERRAIN);
      }
    } else invalid();
    if (["upgrade","upgradeGear"].includes(action)) {
      if (![1,2,3].includes(data.level)) invalid();
      order.level=data.level;
    }
    if (action==="sellGear") {
      if (!Number.isSafeInteger(data.expectedPrice) || data.expectedPrice<1) invalid();
      order.expectedPrice=data.expectedPrice;
      if (data.expectedLevel!==undefined) {
        if (![0,1,2,3].includes(data.expectedLevel)) invalid();
        order.expectedLevel=data.expectedLevel;
      }
    }
    if (action === "runTurn" || data.runId != null || data.revision != null) {
      if (!["runTurn","use","eatMeal","equipGear","unequipShield","unequipGear","equipAccessory","unequipAccessory"].includes(action) || typeof data.runId !== "string" || !requestPattern.test(data.runId)
          || !Number.isSafeInteger(data.revision) || data.revision < 0) invalid();
      order.runId=data.runId;order.revision=data.revision;
    }
    return order;
  }
  function readCounts(value, keys, max) {
    return Object.fromEntries(keys.map(key=>{
      const n=value?.[key] ?? 0;
      requireState(Number.isSafeInteger(n) && n>=0 && n<=max,"所持品の保存状態を確認できません。");
      return [key,n];
    }));
  }
  function validGear(g) {
    if(isNameless(g))return validPiece(g);
    return g && typeof g.id === "string" && instancePattern.test(g.id)
      && !Object.hasOwn(g,"nameless")
      && Object.hasOwn(GEAR_CATALOG,g.gearId) && Number.isInteger(g.level) && g.level>=0 && g.level<=3
      && (!GEAR_CATALOG[g.gearId].permanent || (g.level===0 && g.id===g.gearId))
      && (g.reserved===undefined || typeof g.reserved==="boolean")
      && (g.foundFloor===undefined || Number.isSafeInteger(g.foundFloor) && g.foundFloor>=1)
      && (GEAR_CATALOG[g.gearId].origin!=="wardrobe" || (g.level===0 && g.foundFloor>=20))
      && catalog.validGearAbilities(g.gearId,g.abilities,g.foundFloor);
  }
  // Outside the warehouse we only need a bounded set of ownership facts.
  // During transfers derive them from the current gear, including the last edit.
  function storageSummary(state) {
    if(!state.guildStorage)return state.guildStorageSummary;
    const {gear}=state.guildStorage;
    return {
      slots:[...new Set(gear.map(item=>GEAR_CATALOG[item.gearId].slot))],
      relics:gear.filter(item=>GEAR_CATALOG[item.gearId].permanent).map(item=>item.gearId),
      wardrobe:gear.some(item=>GEAR_CATALOG[item.gearId].origin==="wardrobe"),
      firstSword:gear.some(item=>item.id==="first-wood-sword"),
      ironShield:gear.some(item=>item.gearId==="iron-shield"),
    };
  }
  function loadGuildStorage(raw,gear) {
    const summary=raw.guildStorageSummary;
    if(raw.guildStorage!==undefined || summary===undefined) {
      const guildStorage=loadStorage(raw.guildStorage,gear,validGear,requireState);
      guildStorage.gear=guildStorage.gear.map(restorePiece);
      return {guildStorage};
    }
    requireState(Array.isArray(summary?.slots) && summary.slots.every(slot=>GEAR_SLOTS.includes(slot)) &&
      Array.isArray(summary.relics) && summary.relics.every(id=>GEAR_CATALOG[id]?.permanent && !gear.some(item=>item.id===id)) &&
      ["wardrobe","firstSword","ironShield"].every(key=>typeof summary[key]==="boolean"),
      "倉庫の装備記録を確認できません。");
    return {guildStorageSummary:summary};
  }
  function load(raw, hasLegacyIron, preferences, initialStartedAt = Date.now()) {
    const companions=loadCompanions(raw.companions);
    const blessings=loadBlessingRanks(raw.blessings);
    const accessoryState=loadAccessories(raw,requireState);
    const wardrobe=wardrobeOps.load(raw.wardrobe);
    const inventory=readCounts(raw.inventory,items,Number.MAX_SAFE_INTEGER);
    const adventure={grade:raw.adventure?.grade ?? 0,xp:raw.adventure?.xp ?? raw.run?.snapshot?.xp ?? 0,checkpointFloor:raw.adventure?.checkpointFloor ?? 1,
      startedAt:raw.adventure?.startedAt ?? initialStartedAt};
    requireState(Number.isInteger(adventure.grade) && adventure.grade>=0 && adventure.grade<=MAX_GRADE
      && Number.isSafeInteger(adventure.xp) && adventure.xp>=0 && Number.isSafeInteger(adventure.checkpointFloor)
      && Number.isSafeInteger(adventure.startedAt) && adventure.startedAt>=0
      && (adventure.checkpointFloor===1 || adventure.checkpointFloor>=10 && adventure.checkpointFloor%10===0),
      "冒険者の成長記録を確認できません。");
    if(raw.adventure?.xpRemainder!==undefined) {
      const remainder=raw.adventure.xpRemainder;
      requireState(Number.isInteger(remainder) && remainder>=0 && remainder<100,"冒険者の経験値を確認できません。");
      if(remainder)adventure.xpRemainder=remainder;
    }
    const sold=raw.adventure?.ordinaryGearSales;
    if(sold!=null) {
      requireState(Number.isSafeInteger(sold.resetsAt) && sold.resetsAt>0 && Number.isSafeInteger(sold.paid)
        && sold.paid>=0 && sold.paid<=ordinarySaleLimit,"鍛冶屋の買取記録を確認できません。");
      adventure.ordinaryGearSales={resetsAt:sold.resetsAt,paid:sold.paid};
    }
    if (raw.equipmentVersion === 1) {
      const {gear,equipped,run,recovery,lastOutcome,sequence,lastTurn} = raw;
      requireState(Array.isArray(gear) && gear.every(validGear)
        && new Set(gear.map(g=>g.id)).size===gear.length && equipped && slots.every(slot=>Object.hasOwn(equipped,slot))
        && Object.keys(equipped).every(slot=>GEAR_SLOTS.includes(slot) && (equipped[slot]===null ||
          gear.some(g=>g.id===equipped[slot] && GEAR_CATALOG[g.gearId].slot===slot)))
        && Number.isSafeInteger(sequence) && sequence>=0,"装備の保存状態を確認できません。");
      wardrobeOps.checkUniqueLimit(gear,equipped);
      const storage=loadGuildStorage(raw,gear);
      return restoreHealth({gear:gear.map(restorePiece),equipped,wardrobe,...accessoryState,inventory,adventure,blessings,companions,leviathan:raw.leviathan ?? null,run,recovery,lastOutcome,sequence,lastTurn:lastTurn??null,...storage},raw.adventure?.hp);
    }
    requireState(raw.equipmentVersion == null,"新しいクエストの保存形式です。更新してから開いてください。");
    const levels=readCounts(raw.levels,materials,3);
    const gear=[], equipped={};
    for (const slot of slots) {
      const ownsIron=raw.owned?.[slot]?.iron ?? false;
      requireState(typeof ownsIron==="boolean","装備の保存状態を確認できません。");
      gear.push(makeInstance("first",baseId(slot,"wood"),slot==="shield"?levels.wood:0));
      const hasIron=ownsIron || (slot==="shield" && (hasLegacyIron || levels.iron>0 || (!raw.owned && (raw.levels || raw.inventory))));
      if (hasIron) gear.push(makeInstance("first",baseId(slot,"iron"),slot==="shield"?levels.iron:0));
      equipped[slot]="first-"+baseId(slot,hasIron && preferences?.[slot]==="iron"?"iron":"wood");
    }
    const storage=loadGuildStorage(raw,gear);
    return restoreHealth({gear,equipped,wardrobe,...accessoryState,inventory,adventure,blessings,companions,run:null,recovery:null,lastOutcome:null,sequence:0,lastTurn:null,...storage},raw.adventure?.hp);
  }
  function projection(state) {
    const owned={weapon:{wood:false,iron:false},shield:{wood:false,iron:false}}, levels={wood:0,iron:0};
    for (const g of state.gear) {
      const design=GEAR_CATALOG[g.gearId];
      if (design.rank || design.permanent) continue;
      owned[design.slot][design.material]=true;
      if (design.slot==="shield") levels[design.material]=g.level;
    }
    return {owned,levels};
  }
  function loadout(state) {
    return actualLoadout(state,Object.fromEntries(GEAR_SLOTS.filter(slot=>slots.includes(slot)||state.equipped[slot])
      .map(slot=>[slot,state.gear.find(g=>g.id===state.equipped[slot])??null])));
  }
  function townMaxHp(state) {
    return core.maxHp({grade:state.adventure.grade,xp:state.adventure.xp,gearLoadout:loadout(state),blessings:state.blessings});
  }
  function relicClaims(state) {
    const owned={};
    const {relics}=storageSummary(state);
    for(const [item,gearId] of Object.entries(relicGear)) {
      if(state.gear.some(g=>g.gearId===gearId) || relics.includes(gearId))owned[item]=true;
    }
    return owned;
  }
  function hasKit(state) {
    return slots.every(slot=>state.gear.some(item=>GEAR_CATALOG[item.gearId].slot===slot));
  }
  function restoreHealth(state,savedHp) {
    const cap=townMaxHp(state);
    // Before town HP was persisted, only the current expedition recorded injuries.
    const hp=state.run?.snapshot?.hp ?? savedHp ?? cap;
    requireState(Number.isSafeInteger(hp) && hp>=1,"HPの保存状態を確認できません。");
    state.adventure.hp=Math.min(hp,cap);
    return state;
  }
  function healTownHp(state,amount=Infinity) {
    const recovered=Math.min(townMaxHp(state)-state.adventure.hp,amount);
    requireState(!state.run && recovered>0,"街でHPが減っているときに利用できます。");
    state.adventure.hp+=recovered;
    return recovered;
  }
  function healForMeal(state,order,amount) {
    if(state.run || order.runId)requireRun(state,order);
    if(!state.run)return healTownHp(state,amount);
    const game=activeGame(state);
    requireState(!game.battle,"戦闘が終わってから焼き魚を食べてください。");
    const recovered=Math.min(core.maxHp(game)-game.hp,amount);
    requireState(recovered>0,"HPが減っているときに食べられます。");
    game.hp+=recovered;
    saveTurn(state,game,null);
    return recovered;
  }
  function gearSale(state,receivedAt) {
    const {xp,checkpointFloor,ordinaryGearSales}=state.adventure;
    // A promoted adventurer already reached Lv.99. Their verified deep appraisal survives the level reset.
    const level=state.adventure.grade>0?99:core.adventureProgress(xp,state.adventure.grade).level;
    const nextMidnight=(Math.floor((receivedAt+japanOffsetMs)/dayMs)+1)*dayMs-japanOffsetMs;
    // A transaction retried across midnight must not roll a newer paid counter back.
    const resetsAt=Math.max(nextMidnight,ordinaryGearSales?.resetsAt ?? 0);
    const paid=ordinaryGearSales?.resetsAt===resetsAt?ordinaryGearSales.paid:0;
    const remaining=ordinarySaleLimit-paid;
    const quotes={},ordinaryQuotes={};
    if (!state.run) {
      for (const item of state.gear) {
        const design=GEAR_CATALOG[item.gearId];
        if (!design.rank || design.origin==="fishing" || design.origin==="wardrobe" || design.permanent) continue;
        const floor=item.foundFloor ?? gearSaleBands[0].floor;
        const tier=Math.min(level,checkpointFloor,floor);
        const band=item.origin!=="leviathan" && gearSaleBands.findLast(entry=>entry.floor<=tier);
        if(band)quotes[item.id]=band.prices[design.rank];
        else {
          const price=ordinarySalePrices[design.rank];
          ordinaryQuotes[item.id]=price;
          if(price<=remaining)quotes[item.id]=price;
        }
      }
    }
    const storedSlots=storageSummary(state).slots;
    return {serverNow:receivedAt,resetsAt,limit:ordinarySaleLimit,remaining,level,checkpointFloor,...(storedSlots.length?{storedSlots}:{}),
      deepTiers:gearSaleBands.map(band=>band.floor),quotes,ordinaryQuotes};
  }
  function settleGearSale(state,itemsToSell,expectedPrice,time) {
    requireRemovable(state,itemsToSell);
    const sale=gearSale(state,time);
    let price=0,ordinary=0;
    for(const item of itemsToSell) {
      requireState(Object.hasOwn(sale.quotes,item.id),"今日の買取枠または対象が変わりました。装備は手元に残ります。");
      price+=sale.quotes[item.id];
      ordinary+=sale.ordinaryQuotes[item.id] ?? 0;
    }
    requireState(ordinary<=sale.remaining,"今日の通常買取枠を超えます。売却内容を確認してください。");
    requireState(price===expectedPrice,"買取価格が変わりました。最新の価格を確認してください。");
    if(ordinary)state.adventure.ordinaryGearSales={resetsAt:sale.resetsAt,paid:sale.limit-sale.remaining+ordinary};
    const sold=new Set(itemsToSell.map(item=>item.id));
    state.gear=state.gear.filter(item=>!sold.has(item.id));
    return price;
  }
  function requireRemovable(state,selected) {
    const removedIds=new Set(selected.map(item=>item.id));
    requireState(selected.every(item=>!item.reserved && !GEAR_CATALOG[item.gearId].permanent &&
      state.equipped[GEAR_CATALOG[item.gearId].slot]!==item.id),"装備中・取り置き中・永久装備は整理の対象にできません。");
    const remainingSlots=new Set(storageSummary(state).slots);
    for(const item of state.gear)if(!removedIds.has(item.id))remainingSlots.add(GEAR_CATALOG[item.gearId].slot);
    requireState(selected.every(item=>!slots.includes(GEAR_CATALOG[item.gearId].slot) || remainingSlots.has(GEAR_CATALOG[item.gearId].slot)),
      "再出発できるように、剣と盾をそれぞれ1点は手元か倉庫に残してください。");
  }
  function requireRun(state,order) {
    requireState(state.run && state.run.id===order.runId && state.run.revision===order.revision,
      "探索が更新されています。最新の位置と装備を読み込み直してください。");
  }
  function activeGame(state) {
    const game=core.createGame({grade:state.adventure.grade,blessings:state.blessings});
    game.newYearRank=state.newYear?.rank ?? null;
    game.equippedAccessories=state.equippedAccessories ?? [];
    core.restoreExpedition(game,{...state.run.snapshot,xp:state.adventure.xp,xpRemainder:state.adventure.xpRemainder});
    game.activeCompanion=activeCompanion(state.companions);
    game.supportCompanion=activeCompanion(state.companions,"support");
    core.setGearLoadout(game,loadout(state));
    return game;
  }
  function townGame(state,seed) {
    const game=core.createGame({seed,grade:state.adventure.grade,xp:state.adventure.xp,xpRemainder:state.adventure.xpRemainder,blessings:state.blessings});
    game.newYearRank=state.newYear?.rank ?? null;
    game.activeCompanion=activeCompanion(state.companions);
    game.supportCompanion=activeCompanion(state.companions,"support");
    game.equippedAccessories=state.equippedAccessories ?? [];
    core.setGearLoadout(game,loadout(state));
    game.hp=state.adventure.hp;
    return game;
  }
  function protectedGear(item) {
    const design=GEAR_CATALOG[item.gearId];
    return design.permanent || design.unique;
  }
  function lossCount(state) {
    const gear=state.gear.filter(item=>!protectedGear(item)).length;
    return Object.entries(state.accessories).reduce((count,[id,n])=>count+(ACCESSORIES[id].permanent?0:n),gear);
  }
  function wipe(state,lossId) {
    const count=lossCount(state);
    state.gear=state.gear.filter(protectedGear);
    state.accessories=Object.fromEntries(Object.entries(state.accessories).filter(([id])=>ACCESSORIES[id].permanent));
    state.equippedAccessories=state.equippedAccessories.filter(id=>state.accessories[id]);
    for(const slot of Object.keys(state.equipped)) {
      if(state.gear.some(item=>item.id===state.equipped[slot]))continue;
      if(slots.includes(slot))state.equipped[slot]=null;
      else delete state.equipped[slot];
    }
    state.recovery=hasKit(state)?null:{lossId,work:0};
    return count;
  }
  function saveTurn(state, game, event, {recruitRoll,rankRoll}={}) {
    state.adventure.xp=game.xp;
    if(game.xpRemainder)state.adventure.xpRemainder=game.xpRemainder;
    else delete state.adventure.xpRemainder;
    state.adventure.hp=game.hp;
    const run=state.run;
    if(event?.outcome==="victory") {
      const offerId=fingerprint(["companion",run.id,game.encounterSerial]).slice(0,32);
      recordCompanionVictory(state.companions,run.snapshot.battle,event,offerId,recruitRoll,rankRoll);
    }
    run.peakFloor=Math.max(run.peakFloor ?? 1,run.snapshot.floor,game.floor);
    if (event?.loot) {
      const {gearId}=event.loot;
      const sourceId=fingerprint([run.id,game.floor,event.loot.source]).slice(0,32);
      const item=makeInstance("find-"+sourceId,gearId);
      item.foundFloor=game.floor;
      if (event.loot.abilities?.length) item.abilities=event.loot.abilities;
      state.gear.push(item);run.finds.push(item.id);
      event.loot={...event.loot,itemId:item.id};
    }
    if (event?.type === "return") {
      const runId=run.id, lost=event.reason==="exhausted";
      let count=run.finds.length;
      if (lost) {
        count=wipe(state,runId);
      } else {
        wardrobeOps.registerReturn(state,event);
        const checkpoint=Math.floor(run.peakFloor/10)*10;
        state.adventure.checkpointFloor=Math.max(state.adventure.checkpointFloor,checkpoint);
      }
      state.lastOutcome={runId,kind:lost?"lost":"safe",count};
      state.run=null;
    } else {
      run.revision++;
      run.snapshot=core.serializeExpedition(game);
    }
    return event;
  }
  function giveKit(state,prefix) {
    for (const slot of slots) {
      const item=makeInstance(prefix,baseId(slot,"wood"));
      state.gear.push(item);state.equipped[slot]=item.id;
    }
    state.recovery=null;
  }
  function apply(state,order,context) {
    const {requestId,seed,balance}=context;
    const {action}=order;
    // Never restore an expired rank from a saved expedition. Check it again
    // for every action, including a transaction retried after midnight.
    if(action!=="newYear" && state.newYear) {
      const current=newYearView(state.newYear,context.now ?? context.receivedAt);
      state.newYear=current?.rank && current.day===state.newYear.day?current:null;
    }
    if(action==="leviathanAction")return applyLeviathan(state,order,context,{core,catalog,townGame,wipe,requireState});
    requireState(!state.leviathan?.encounter,"川でリヴァイアサンに挑むか、リリースしてから利用してください。");
    if(action==="newYear")return applyNewYear(state,order,context,townMaxHp(state),requireState);
    if(WARDROBE_ACTIONS.has(action))return wardrobeOps.apply(state,order);
    if(NAMELESS_ACTIONS.has(action)) {
      const result=applyNameless(state,order,storageSummary(state),requireState);
      if(state.recovery && hasKit(state))state.recovery=null;
      loadout(state);
      return result;
    }
    if(COMPANION_ACTIONS.has(action))return applyCompanionOrder(state,order,requireState);
    if(action==="upgradeBlessing")return applyUpgrade(state,order,requireState);
    if (DAILY_ACTIONS.has(action))return applyDaily(state,order,context,requireState);
    if (STORAGE_ACTIONS.has(action))return applyStorage(state,order,{balance,requireState,catalog:GEAR_CATALOG,townMaxHp});
    if (FISHING_ACTIONS.has(action))return applyFishing(state,order,{
      ...context,getFishingWater:core.getFishingWater,healForMeal:amount=>healForMeal(state,order,amount),
    },requireState);
    let event=null, payment=null;
    if (action==="runTurn" || action==="use") {
      if (action==="runTurn" || state.run || order.runId)requireRun(state,order);
      const game=state.run?activeGame(state):townGame(state);
      const prayer=activeShrinePrayer(state.shrinePrayer,context.receivedAt);
      game.challengeGrace=prayer?.kind==="challenge" || prayer?.kind==="dual";
      if (action==="use") {
        requireState(state.inventory[order.item]>0,"この道具を持っていません。");
        requireState(core.canUseQuestItem(game,order.item),"今はこの道具を使えません。");
        event=core.applyQuestItem(game,order.item);state.inventory[order.item]--;
      } else {
        requireState(Boolean(game.battle)===(order.command.type==="battle"),"現在の戦闘と探索の状態を確認してください。");
        if(order.command.type==="battle" && order.command.action==="meal") {
          const rank=order.command.rank, count=state.fishing.meals?.[rank];
          requireState(Number.isSafeInteger(count) && count>0,"このランクの焼き魚を持っていません。");
          event=core.useBattleMeal(game,cookingTiers.find(tier=>tier.rank===rank).healHp);
          requireState(event,"銀串のブローチを装備し、HPが減った戦闘中に1探索1回使えます。");
          state.fishing.meals[rank]=count-1;
        } else if(order.command.type==="recall") {
          event=core.replayCommand(game,order.command);
          requireState(event,"引き潮の腕輪は到着地点を離れた戦闘外で、1探索につき1回使えます。");
        } else if (order.command.type === "walk") {
          for (const [i,direction] of order.command.directions.entries()) {
            event=core.replayCommand(game,{type:"step",direction,guided:Boolean(order.command.guidedSteps & (1<<i))});
            if (event?.type !== "move" || event.discoveredChest) break;
          }
        } else {
          event=core.replayCommand(game,order.command);
          if(order.command.action==="tideCall")requireState(event,"海竜の真珠と同行中のなかまが必要です。潮呼びは探索中に1回使えます。");
        }
      }
      if(state.run)event=saveTurn(state,game,event,context);
      else state.adventure.hp=game.hp;
    } else if (action==="equipAccessory" || action==="unequipAccessory") {
      if(state.run || order.runId)requireRun(state,order);
      requireState(!state.run?.snapshot.battle,"戦闘が終わってからアクセサリーを持ち替えてください。");
      const id=order.accessoryId;
      requireState(state.accessories[id]>0,"このアクセサリーは所持していません。");
      const worn=state.equippedAccessories;
      if(action==="equipAccessory") {
        requireState(!worn.includes(id),"同じアクセサリーは1個まで装備できます。");
        requireState(worn.length<ACCESSORY_SLOTS,"アクセサリーは3個までです。先に1個外してください。");
        worn.push(id);
      } else {
        requireState(worn.includes(id),"このアクセサリーは装備していません。");
        state.equippedAccessories=worn.filter(wornId=>wornId!==id);
      }
      if(state.run)state.run.revision++;
      event={type:action,accessoryId:id};
    } else if (action==="equipGear" || action==="unequipShield" || action==="unequipGear") {
      if (state.run || order.runId) requireRun(state,order);
      requireState(!state.run?.snapshot.battle,"戦闘が終わってから装備を持ち替えてください。");
      const item=state.gear.find(g=>g.id===order.itemId);
      requireState(item,"この装備は所持していません。");
      const game=state.run?activeGame(state):null;
      const slot=GEAR_CATALOG[item.gearId].slot;
      if(action==="equipGear") {
        const next={...state.equipped,[slot]:item.id};
        wardrobeOps.checkUniqueLimit(state.gear,next);
        state.equipped=next;
      } else {
        requireState(slot!=="weapon" && (action!=="unequipShield" || slot==="shield") &&
          state.equipped[slot]===item.id,"現在装備している盾または防具を選んでください。");
        if(slot==="shield")state.equipped.shield=null;
        else delete state.equipped[slot];
      }
      delete state.wardrobe.skins[slot];
      if (game) {
        core.setGearLoadout(game,loadout(state));
        saveTurn(state,game,null);
      } else state.adventure.hp=Math.min(state.adventure.hp,townMaxHp(state));
    } else {
      requireState(!state.run,"街に戻ってから利用できます。");
      if (action==="promote") {
        const adventure=state.adventure;
        requireState(adventure.grade===order.expectedGrade && adventure.grade<MAX_GRADE,"昇級の記録が変わりました。ギルドで確認してください。");
        requireState(core.adventureProgress(adventure.xp,adventure.grade).level===99,"冒険者Lv.99で次の段階に昇級できます。");
        adventure.grade++;
        adventure.xp=adventure.grade===MAX_GRADE?core.maxAdventureXp(MAX_GRADE):0;
        delete adventure.xpRemainder;
        adventure.hp=Math.min(adventure.hp,townMaxHp(state));
        event={type:"promotion",grade:adventure.grade};
      } else if (action==="pullRelic") {
        requireState(context.relicUnlocked===true,"実績「DOLLM＠STER」を解除すると引き抜けます。");
        requireState(!relicClaims(state)[order.item],"この装備はすでに引き抜きました。");
        const gearId=relicGear[order.item];
        const item={id:gearId,gearId,level:0};
        state.gear.push(item);
        if(state.recovery && hasKit(state))state.recovery=null;
        event={type:"pullRelic",item:order.item,gearId,itemId:item.id};
      } else if (action==="restInn") {
        const cost=Math.min(prices.inn,balance);
        requireState(order.expectedCost===cost,"宿泊料が変わりました。最新の金額を確認してください。");
        event={type:"inn",amount:healTownHp(state),cost};
        if(cost>0)payment={kind:"quest_inn_stay",target:"inn",delta:-cost};
      } else if (action==="startRun") {
        requireState(!state.fishing?.cast,"釣りが終わってから洞窟へ向かってください。");
        const worn=loadout(state);
        requireState(!state.recovery,"鍛冶屋で剣と盾をそろえてください。");
        requireState(worn.weapon && worn.shield,"道具袋で剣と盾を装備してください。");
        const floor=order.floor ?? 1;
        requireState(floor<=state.adventure.checkpointFloor,"生還して解放した階を選んでください。");
        const game=townGame(state,seed);
        event=core.beginExpedition(game,seed,floor,order.terrain);
        state.run={id:requestId,revision:0,peakFloor:floor,snapshot:core.serializeExpedition(game),finds:[]};
      } else if (action==="buyKit" || action==="help") {
        // A stranded angler may already have earned a fishing-exclusive item.
        requireState(state.recovery?.lossId===order.lossId,"この全ロストからはすでに再出発しています。");
        if (action==="buyKit") {
          payment={kind:"quest_gear_purchase",target:"woodKit",name:"木の剣と木の盾一式",delta:-prices.kit};giveKit(state,requestId);
        } else {
          requireState(balance===0,"Pay残高がある場合は装備を購入してください。");
          requireState(order.step===state.recovery.work+1,"手伝いの進み具合をもう一度確認してください。");
          if (order.step===3)giveKit(state,requestId);else state.recovery.work=order.step;
        }
      } else if (action==="buy") {
        requireState(Number.isSafeInteger(state.inventory[order.item]+1),"これ以上は持てません。");
        state.inventory[order.item]++;
        payment={kind:"quest_item_purchase",target:order.item,delta:-prices[order.item]};
      } else if (action==="buyGear") {
        requireState(!state.recovery,"再出発するには木装備一式を用意してください。");
        const gearId=baseId(order.slot,order.gear);
        requireState(!state.gear.some(g=>g.gearId===gearId),"この装備はすでに持っています。");
        requireState(order.gear!=="wood","木装備は一式で用意できます。");
        state.gear.push(makeInstance(requestId,gearId));
        payment={kind:"quest_gear_purchase",target:baseTarget(order.slot,order.gear),name:GEAR_CATALOG[gearId].name,delta:-prices.gear[order.slot][order.gear]};
      } else if (["sellGearBatch","discardGear","reserveGear"].includes(action)) {
        requireState(!state.recovery && order.expectedSequence===state.sequence,"所持品の状態が変わりました。鍛冶屋で対象を選び直してください。");
        if(action==="sellGearBatch") {
          const requested=new Set(order.itemIds), selected=state.gear.filter(item=>requested.has(item.id));
          requireState(selected.length===order.itemIds.length,"手元の装備を確認してください。");
          const price=settleGearSale(state,selected,order.expectedPrice,context.receivedAt);
          event={type:"gearBatchSale",count:selected.length,price};
          payment={kind:"quest_gear_sale",target:"bulk",name:"装備"+selected.length+"点",delta:price};
        } else {
          const item=state.gear.find(g=>g.id===order.itemId);
          requireState(item,"この装備は手元にありません。");
          if(action==="reserveGear") {
            requireState(!GEAR_CATALOG[item.gearId].permanent,"永久装備は常に保護されます。");
            if(order.reserved)item.reserved=true;else delete item.reserved;
            event={type:"gearReservation",itemId:item.id,reserved:order.reserved};
          } else {
            requireRemovable(state,[item]);
            state.gear=state.gear.filter(g=>g.id!==item.id);
            event={type:"gearDiscard",itemId:item.id,gearId:item.gearId};
          }
        }
      } else if (action==="sellGear") {
        const item=state.gear.find(g=>g.id===order.itemId);
        requireState(item,"この装備はすでに手元にありません。");
        const design=GEAR_CATALOG[item.gearId];
        requireState(design.rank && design.origin!=="fishing" && design.origin!=="wardrobe" && !design.permanent,"鍛冶屋で売却できる剣・盾を選んでください。");
        requireState(state.equipped[design.slot]!==item.id,design.slot==="shield"?"装備中です。先に盾を外すか、別の盾に持ち替えてください。":"装備中です。先に別の剣に持ち替えてください。");
        requireState(order.expectedLevel===undefined || order.expectedLevel===item.level,"強化段階が変わりました。最新の装備を確認してください。");
        const price=settleGearSale(state,[item],order.expectedPrice,context.receivedAt);
        payment={kind:"quest_gear_sale",target:item.gearId,name:design.name,rank:design.rank,delta:price};
        event={type:"sale",itemId:item.id,gearId:item.gearId,level:item.level,price};
      } else {
        const item=action==="upgradeGear"?state.gear.find(g=>g.id===order.itemId):state.gear.find(g=>g.gearId===baseId("shield",order.shield));
        requireState(item,"強化する装備は所持していません。");
        requireState(gearUpgradeCost(item.gearId,item.level)>0,"この装備は鍛冶屋で強化できません。");
        requireState(item.level+1===order.level,"強化段階が変わりました。最新の装備を確認してください。");
        const design=GEAR_CATALOG[item.gearId];
        payment={kind:design.slot==="weapon"?"quest_weapon_upgrade":"quest_shield_upgrade",
          target:design.rank?item.gearId:baseTarget(design.slot,design.material),name:design.name,level:order.level,delta:-gearUpgradeCost(item.gearId,item.level)};
        item.level=order.level;
      }
    }
    return {payment,event:event??null};
  }
  function matchesLegacy(prior,order) {
    let target;
    if (order.action==="buyGear") target=baseTarget(order.slot,order.gear);
    else if (order.action==="upgrade") target=order.shield;
    else if (order.action==="buy" || order.action==="use") target=order.item;
    return target && prior.action===order.action && prior.target===target && prior.level===(order.level||0);
  }
  function needsWardrobe(state) {
    const isDeepGear=item=>GEAR_CATALOG[item.gearId].origin==="wardrobe";
    return state.gear.some(isDeepGear) || storageSummary(state).wardrobe;
  }
  return {prices,parse,load,loadout,townGame,projection,gearSale,relicClaims,storageSummary,apply,matchesLegacy,lossCount,needsWardrobe};
}
const fingerprint=order=>createHash("sha256").update(JSON.stringify(order)).digest("hex");
module.exports={createQuestRules,fingerprint};
