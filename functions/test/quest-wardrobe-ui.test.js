"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {GEAR_CATALOG,GEAR_SLOTS,WARDROBE_GEARS}=require("../../quest/gear-catalog.mjs");
const {slots,series,seriesSkins,wornItems,choices,gearOrder,appearanceOrder}=require("../../quest/wardrobe-state.mjs");
const {isLastOwnedInSlot,previewGearSale}=require("../../quest/forge-sort.mjs");
const {requestActionView}=require("../../quest/action-reply.mjs");
const {lootText}=require("../../quest/battle.mjs");

const piece=(id,gearId)=>({id,gearId,level:0});
function snapshot(...gear) {
  return {
    ownerUid:"traveler",sequence:18,balance:20,gear:[piece("sword","wood-sword"),piece("shield","wood-shield"),...gear],
    equipped:{weapon:"sword",shield:"shield"},
    wardrobe:{unlocked:[],skins:{},hideHead:false,effects:true,styles:[null,null,null]},
  };
}

test("the six selectors and eight complete series follow the item catalog",()=>{
  assert.deepEqual(new Set(slots),new Set(GEAR_SLOTS));
  const seen=new Set();
  for(const name of Object.keys(series))for(const [slot,id] of Object.entries(seriesSkins(name))) {
    assert.equal(GEAR_CATALOG[id].slot,slot);
    assert.equal(GEAR_CATALOG[id].style,name);
    seen.add(id);
  }
  assert.deepEqual(seen,new Set(WARDROBE_GEARS.filter(g=>!g.unique).map(g=>g.id)));
});

test("physical duplicates remain separate and previews cannot be equipped",()=>{
  const a=piece("first","head-holy"),b=piece("second","head-holy");
  const view=snapshot(a,b);
  const options=choices(view,"head",false);
  assert.deepEqual(options.filter(o=>o.available).map(o=>o.item),[a,b]);
  assert.equal(options.filter(o=>o.gearId===a.gearId).length,2);
  assert.equal(gearOrder(view,"head",options.find(o=>!o.available).item),null);
  assert.equal(gearOrder(view,"head",piece("absent",a.gearId)),null);
  assert.equal(gearOrder(view,"shield",a),null);
  assert.deepEqual(gearOrder(view,"head",b),{action:"equipGear",itemId:"second"});
  view.equipped.head=b.id;
  assert.equal(wornItems(view).head,b);
  assert.equal(gearOrder(view,"head",b),null);
  assert.deepEqual(gearOrder(view,"head",b,true),{action:"unequipGear",itemId:"second"});
  assert.equal(gearOrder(view,"head",a,true),null);
  assert.equal(gearOrder(view,"weapon",view.gear[0],true),null);
  assert.deepEqual(gearOrder(view,"shield",view.gear[1],true),{action:"unequipShield",itemId:"shield"});
  view.run={snapshot:{battle:{}}};
  assert.equal(gearOrder(view,"head",a),null);
  assert.equal(gearOrder(view,"head",b,true),null);
});

test("limit counts physical uniques in other slots, excluding cosmetics and the replaced item",()=>{
  const helm=piece("a","head-king"),chest=piece("b","body-phoenix");
  const next=piece("c","head-rage"),third=piece("d","legs-wind");
  const view=snapshot(helm,chest,next,third);
  view.equipped.head=helm.id;
  view.wardrobe.skins.body=chest.gearId;
  assert.ok(gearOrder(view,"legs",third));
  view.equipped.body=chest.id;
  assert.equal(gearOrder(view,"legs",third),null);
  assert.ok(gearOrder(view,"head",next));
});

test("an appearance requires a registered design for every requested slot and the town owner",()=>{
  const view=snapshot(piece("a","head-rage"));
  const skins=seriesSkins("holy");
  const appearance={skins,hideHead:true,effects:false};
  view.wardrobe.unlocked=Object.values(skins).slice(0,5);
  assert.equal(appearanceOrder(view,appearance),null);
  view.wardrobe.unlocked=Object.values(skins);
  assert.deepEqual(choices(view,"head",true).filter(o=>o.available).map(o=>o.gearId),["head-holy"]);
  assert.deepEqual(appearanceOrder(view,appearance),{action:"setWardrobe",expectedUid:view.ownerUid,...appearance});
  for(const bad of [{head:"shield-holy"},{weapon:"wood-sword"},{head:"head-rage"},{head:"missing"}]) {
    assert.equal(appearanceOrder(view,{...appearance,skins:bad}),null);
  }
  assert.equal(appearanceOrder({...view,ownerUid:null},appearance),null);
  assert.equal(appearanceOrder({...view,run:{snapshot:{}}},appearance),null);
});

test("extra armor is optional and the smith never proposes selling a new item",()=>{
  const body=piece("a","body-holy"),unique=piece("b","head-rage"),blade=piece("c","weapon-frost");
  const classic=piece("d","star-ring"),view=snapshot(body,unique,blade,classic);
  view.gearSale={ordinaryQuotes:{},quotes:{a:1,b:2,c:3,d:3},remaining:15};
  assert.equal(isLastOwnedInSlot(view,body),false);
  assert.equal(isLastOwnedInSlot(view,view.gear[1]),true);
  assert.deepEqual(previewGearSale(view,new Set(["LR"])).items,[classic]);
  assert.match(lootText(body),/生還すると外見を登録/);
  assert.match(lootText(unique),/ユニーク.*死亡時も保持/);
  assert.doesNotMatch(lootText(classic),/外見/);
});

test("removing armor during a run participates in compact action replies",async()=>{
  const view=snapshot();
  view.prices={};
  view.fishing={fish:[],speciesGuide:[],cookingTiers:[],journalReady:true};
  const result=await requestActionView(view,{action:"unequipGear",itemId:"helmet",runId:"cave",revision:7},query=>{
    assert.equal(query.replyVersion,1);
    assert.equal(query.expectedUid,view.ownerUid);
    assert.equal(query.baseSequence,view.sequence);
    return {ownerUid:view.ownerUid,replyVersion:1,baseSequence:view.sequence,sequence:view.sequence+1,
      replayed:false,event:null,fishing:{serverNow:1},equipped:{weapon:"sword"}};
  });
  assert.deepEqual(result.equipped,{weapon:"sword"});
  assert.deepEqual(result.wardrobe,view.wardrobe);
});
