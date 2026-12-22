"use strict";
// Exercise the real network adapter, fish journal and market with synthetic
// views. The renderer and Firebase transport stay outside this unit test.
const test=require("node:test");
const assert=require("node:assert/strict");
const {registerHooks}=require("node:module");
const {species}=require("../quest-lake-species");
const {convertProgress}=require("../quest-fishing-progress");
const {initialFishing,fishingView}=require("../quest-fishing");

const adapters={
  "firebase-session-services":'export const functions={}; export let useFirebaseEmulators=true; globalThis.local=b=>useFirebaseEmulators=b;',
  "auth-session":'export const ensureHariaiUser=()=>({uid:"one"}),assertHariaiUser=ensureHariaiUser;',
  "firebase-functions":'export function httpsCallable(){return data=>globalThis.shopReply(data);}',
  "river-fishing":'export const createRiverFishing=()=>({reset(){},sync({state}){window.creel=state?.fish;}});',
  "river-kit":'export const createRiverKit=()=>({reset(){},paint(){return {available:true};}});',
  "accessory-ui":'export const createAccessoryGuide=()=>()=>{},accessoryCard=()=>{};',
  "campfire-skewer":'export const createSkewerCooking=()=>()=>{};',
  "species":'export const models=[];'
};
const hooks=registerHooks({resolve(specifier,ctx,next){
  const key=specifier.split("/").at(-1).split(".")[0];
  const code=adapters[key.startsWith("firebase-functions-")?"firebase-functions":key];
  if(code)return {url:"data:text/javascript,"+encodeURIComponent(code),shortCircuit:true};
  return next(specifier,ctx);
}});
test.after(()=>{hooks.deregister();delete globalThis.shopReply;delete globalThis.local;});
const {requestShop}=require("../../quest/shop-network.mjs");
const {createFishing}=require("../../quest/fishing.mjs");
const {lakeSaleNotice}=require("../../quest/town-lake-market.mjs");
const {requestActionView}=require("../../quest/action-reply.mjs");

test("production and emulator declare V2, only open access retries one migration state read without stale cache conditions",async()=>{
  const sent=[];
  let lakeAccess;
  globalThis.shopReply=async order=>{
    sent.push(order);
    return {data:{ownerUid:"one",fishing:{needsMigration:true,lakeAccess}}};
  };
  local(false);
  const legacy=await requestShop("one",{action:"state"});
  assert.equal(sent.length,1);
  assert.equal(legacy.fishing.lakeAccess,"closed");
  lakeAccess="open";
  local(true);
  await requestShop("one",{action:"state",stateIfCurrent:true,baseSequence:42,facilityRevision:5});
  assert.equal(sent.length,3);
  assert.equal(sent[1].facilityRevision,5);
  assert.deepEqual(sent[2],{action:"state",expectedUid:"one",fishingVersion:2,bestiary:3,gearVersion:3,riverVersion:2,facilityView:1});
  await requestShop("one",{action:"buyBoat",requestId:"same-operation"});
  assert.equal(sent.length,4);
  assert.equal(sent[3].requestId,"same-operation");
  assert.ok(sent.every(s=>s.fishingVersion===2&&s.expectedUid==="one"));
  await assert.rejects(requestShop("other",{action:"state"}));
  assert.equal(sent.length,4);
  globalThis.shopReply=async()=>({data:{ownerUid:"other",fishing:{needsMigration:true}}});
  await assert.rejects(requestShop("one",{action:"state"}));
  globalThis.shopReply=async()=>({data:{ownerUid:"one",fishing:{schemaVersion:3}}});
  await assert.rejects(requestShop("one",{action:"state"}));
  local(false);
  globalThis.shopReply=async order=>{sent.push(order);throw Error("offline");};
  await assert.rejects(requestShop("one",{action:"buyBoat",requestId:"no-retry"}),/offline/);
  assert.equal(sent.length,5);
  assert.equal(sent.at(-1).fishingVersion,2);
});

class Element extends EventTarget {
  constructor(id=""){super();this.id=id;this.children=[];this.dataset={};this.parts=new Map();this.hidden=false;}
  querySelector(key){
    if(!this.parts.has(key))this.parts.set(key,new Element());
    return this.parts.get(key);
  }
  querySelectorAll(){return this.children.filter(v=>typeof v==="object");}
  append(...items){this.children.push(...items);}
  get lastElementChild(){return this.children.at(-1);}
  focus(){}
  replaceChildren(...items){this.children=items;}
  before(){}
  setAttribute(key,value){this[key]=value;}
  click(){if(!this.disabled)this.dispatchEvent(new Event("click"));}
  cloneNode(){return new Element();}
}
function fixture(t){
  const elements=new Map(),orders=[];
  const $=id=>{
    if(!elements.has(id))elements.set(id,new Element(id));
    return elements.get(id);
  };
  $("fish-journal-entry").content={firstElementChild:new Element()};
  globalThis.window=new Element();
  globalThis.document=Object.assign(new EventTarget(),{getElementById:$,createElement:()=>new Element(),querySelectorAll:()=>[]});
  const ui=createFishing({trade:cmd=>orders.push(cmd),locked:()=>false,audio:{stop(){}},waterAtShore:()=>0});
  t.after(()=>{
    $("fishing-dialog").dispatchEvent(new Event("close"));
    delete globalThis.document;delete globalThis.window;
  });
  const fish={species:8,speciesId:"lake-lantern-minnow",id:"lake-one",location:"bag",origin:"lake-v2",
    name:"灯火メダカ",lengthMm:124,price:23,healingRank:"SR"};
  const fishing={...fishingView(initialFishing(),0),schemaVersion:2,level:99,levelStartXp:20000,xp:20000,nextLevelXp:null,lifetimeCatches:99,
    lakeAccess:"open",lake:{coins:16},lakeFish:[fish,{...fish,id:"in-tank",location:"tank"}],
    fish:[{id:"first",speciesId:"minnow",name:"メダカ",price:1,lengthMm:33},
      {id:"reserved",speciesId:"koi",name:"ニシキゴイ",price:4,lengthMm:914,reserved:true}],
    journal:{"lake-lantern-minnow":{count:2,maxLengthMm:155},"lake-leviathan":{count:1,maxLengthMm:22000}},
    lakeGuide:species.filter(v=>v.id!==5).map(({id,name,level,speciesId})=>({name,level,speciesId,species:id}))};
  const view={ownerUid:"one",sequence:43,prices:{},balance:50,equippedAccessories:["taikobo-inro"],fishing};
  return {$,view,ui,orders};
}

test("all 24 river entries stay targetable, the 32 lake records and legendary release never target the river",t=>{
  const {ui,$,view}=fixture(t);
  $("fishing-dialog").open=$("fish-unlocks").open=true;
  ui.receive(view);
  const list=$("fish-species-list");
  assert.equal(list.children.length,57);
  assert.equal($("fish-unlocks-count").textContent,"登録 1 / 56種");
  assert.equal(list.children.filter(row=>row.children.some(button=>button.dataset.targetSpecies)).length,24);
  const lake=list.children.find(row=>row.dataset.species==="lake-lantern-minnow");
  assert.equal(lake.querySelector("[data-fish-count]").textContent,"2匹");
  assert.equal(lake.querySelector("[data-fish-max]").textContent,"15.5 cm");
  assert.match(lake.querySelector("[data-fish-price]").textContent,/G/);
  assert.equal(list.children.at(-1).querySelector("[data-fish-price]").textContent,"放流記録");
  view.ownerUid="other";view.fishing=fishingView(initialFishing(),0);
  ui.receive(view);
  assert.equal(list.children.length,24);
  assert.equal($("fish-unlocks-count").textContent,"登録 0 / 24種");
});

test("the new town pool keeps old and lake catches on one journal row, with distinct quotes and two legal targets",t=>{
  const {ui,$,view,orders}=fixture(t);
  $("fishing-dialog").open=$("fish-unlocks").open=true;
  const original=view.fishing.speciesGuide;
  const f={...initialFishing(),schemaVersion:2,lake:{},progressV2:convertProgress(0,{remainder:0,catches:0})};
  view.fishing.speciesGuide=fishingView(f,0).speciesGuide;
  view.fishing.targetSpeciesId="koi";
  view.fishing.journal={
    koi:{count:3,maxLengthMm:914},"lake-koi":{count:2,maxLengthMm:651},
    marlin:{count:1,maxLengthMm:1900},"gold-minnow":{count:1,maxLengthMm:30},
  };
  const copy=structuredClone(view.fishing.journal);
  const migrant=species.find(s=>s.speciesId==="lake-koi");
  view.fishing.lakeFish.push({...view.fishing.lakeFish[0],species:migrant.id,speciesId:migrant.speciesId,
    name:migrant.name,id:"lake-new",price:69});
  ui.receive(view);ui.receive(view);
  assert.equal($("fish-unlocks-count").textContent,"登録 3 / 57種");
  const rows=$("fish-species-list").children;
  assert.equal(rows.length,57);
  assert.deepEqual(rows.flatMap(row=>row.children.map(button=>button.dataset.targetSpecies)),["minnow","goby"]);
  assert.equal($("river-target").querySelector("strong").textContent,"太公望の印籠で魚を指定");
  const koi=rows.find(r=>r.dataset.species==="lake-koi");
  assert.equal(koi.querySelector("[data-fish-count]").textContent,"5匹");
  assert.equal(koi.querySelector("[data-fish-max]").textContent,"91.4 cm");
  assert.equal(koi.querySelector(".journal-spot").textContent,"葦の入江");
  assert.match(koi.querySelector("[data-fish-price]").textContent,/G/);
  assert.match(koi.querySelector("[data-fish-trophy]").textContent,/旧・街釣り3匹/);
  assert.match(koi.querySelector("img").src,/\/koi\.webp$/);
  assert.match(rows.find(r=>r.dataset.species==="gold-minnow").querySelector("[data-fish-price]").textContent,/3 Pay/);
  assert.match($("next-fish").textContent,/黄金メダカ/);
  assert.deepEqual(view.fishing.journal,copy);
  ui.market(false);
  const items=$("fish-market").children;
  const reserved=items.find(r=>r.dataset.fish==="reserved").children.at(-1);
  assert.equal(reserved.textContent,"4 Payで売る");assert.equal(reserved.disabled,true);
  items.find(r=>r.dataset.lakeFish==="lake-new").children.at(-1).click();
  assert.deepEqual(orders.pop(),{action:"sellLakeFish",fishIds:["lake-new"],expectedPrice:69});
  view.fishing.speciesGuide=original;
  view.fishing.targetSpeciesId=null;
  ui.receive(view);
  assert.doesNotMatch($("next-fish").textContent,/黄金メダカ/);
});

test("lake sales use G, river bulk sales exclude lake and reserved specimens, and only unequipped bag fish can heal in town",t=>{
  const {ui,$,view,orders}=fixture(t);
  ui.receive(view);
  ui.market(false);
  const lakes=$("fish-market").children.filter(v=>v.dataset.lakeFish);
  assert.deepEqual(lakes.map(v=>v.dataset.lakeFish),["lake-one"]);
  const sell=lakes[0].children.at(-1);
  assert.equal(sell.textContent,"23 Gで売る");sell.click();
  assert.deepEqual(orders.pop(),{action:"sellLakeFish",fishIds:["lake-one"],expectedPrice:23});
  $("fish-bulk-open").focus=$("fish-bulk-cancel").focus=()=>{};
  $("fish-bulk-open").click();$("fish-bulk-confirm").click();
  assert.deepEqual(orders.pop(),{action:"sellFishBatch",fishIds:["first"],expectedPrice:1});
  const meals=$("fish-meals");
  ui.meals(meals,false,20);
  assert.equal(meals.children.at(-1).dataset.lakeMeal,"lake-one");
  meals.children.at(-1).children.at(-1).click();
  assert.deepEqual(orders.pop(),{action:"eatFish",fishId:"lake-one"});
  ui.meals(meals,false,0);
  assert.equal(meals.children.at(-1).children.at(-1).disabled,true);
  view.fishing.lakeAccess="paused";
  ui.receive(view);ui.market(false);ui.meals(meals,false,20);
  const rows=$("fish-market").children;
  assert.equal(rows.find(row=>row.dataset.lakeFish).children.at(-1).disabled,true);
  assert.equal(meals.children.at(-1).children.at(-1).disabled,true);
  rows.find(row=>row.dataset.fish==="first").children.at(-1).click();
  assert.deepEqual(orders.pop(),{action:"sellFish",fishId:"first",expectedPrice:1});
  ui.receive({...view,run:{id:"run"}});
  ui.meals(meals,false,20);
  assert.equal(meals.children.length,0);
});

const offer={tier:"初級",level:11,catches:152,species:7,rate:4,remainder:94,
  next:{tier:"中級",level:30,catches:500,species:10,rate:10}};

test("town quotes both currencies for lake bag fish only, including carry, cancellation and confirmation",t=>{
  const {ui,$,view,orders}=fixture(t);
  view.fishing.lakeBuyback=offer;
  const base=view.fishing.lakeFish[0];
  view.fishing.lakeFish.push({...base,id:"second",price:25},{...base,id:"held",reserved:true});
  ui.receive(view);ui.market(false);
  assert.equal($("lake-market").hidden,false);
  assert.match($("lake-market-wallet").textContent,/16 G.*0\.94 Pay/);
  assert.match($("lake-market-rate").textContent,/初級.*0\.04 Pay/);
  assert.match($("lake-market-progress").textContent,/Lv.11.*152匹.*7種/);
  assert.match($("lake-market-next").textContent,/中級.*Lv.30.*500匹.*10種/);
  assert.equal($("lake-sell-pay").disabled,true);
  const rows=$("lake-stock").children;
  assert.deepEqual(rows.map(r=>r.dataset.lakeFish),["lake-one","second"]);
  rows[0].lastElementChild.click();
  $("lake-sell-pay").click();
  assert.match($("lake-sale-outcome").textContent,/入金 0 Pay.*繰越 0\.98 Pay/);
  $("lake-sale-cancel").click();
  rows[1].lastElementChild.click();
  $("lake-sell-g").click();
  assert.match($("lake-sale-question").textContent,/2匹.*48 G/);
  $("lake-sale-cancel").click();
  $("lake-sell-pay").click();
  assert.match($("lake-sale-outcome").textContent,/入金 1 Pay.*繰越 0\.02 Pay/);
  assert.equal(orders.length,0);
  $("lake-sale-confirm").click();$("lake-sale-confirm").click();
  assert.deepEqual(orders,[{action:"sellLakeFish",currency:"pay",expectedRate:4,expectedRemainder:94,
    expectedPrice:1,fishIds:["lake-one","second"]}]);
  assert.match(lakeSaleNotice({type:"lakePaySale",price:1,remainder:2}),/1 Pay.*0\.02 Pay/);
  assert.match(lakeSaleNotice({type:"lakePaySale",price:0,remainder:98}),/繰越 0\.98 Pay/);
  ui.receive(view);ui.market(false);
  $("lake-market-all").click();
  $("lake-sell-g").click();$("lake-sale-confirm").click();
  assert.deepEqual(orders.at(-1),{action:"sellLakeFish",expectedPrice:48,fishIds:["lake-one","second"]});
});

test("town itemizes daily lake prices, freezes sold count and day, and requotes after JST midnight",t=>{
  const {ui,$,view,orders}=fixture(t);
  const day="2027-01-02";
  view.fishing.lakeBuyback={...offer,day,sold:29};
  view.fishing.lakeFish.push({...view.fishing.lakeFish[0],id:"second"});
  ui.receive(view);ui.market(false);
  assert.match($("lake-market-today").textContent,/29匹.*日本時間0時/);
  assert.match($("lake-market-rate").textContent,/次の1匹 0\.04 Pay/);
  assert.deepEqual($("lake-market-bands").children.map(el=>el.textContent),
    ["1〜30匹目　0.04 Pay","31〜60匹目　0.02 Pay","61〜100匹目　0.01 Pay","101匹目以降　0.01 Pay"]);
  $("lake-market-all").click();
  assert.equal($("lake-sell-pay").textContent,"0.06 Payで売る");
  $("lake-sell-pay").click();
  assert.match($("lake-sale-question").textContent,/2匹.*0\.06 Pay/);
  assert.match($("lake-sale-outcome").textContent,/入金 1 Pay.*繰越 0\.00 Pay/);
  $("lake-sale-confirm").click();
  assert.deepEqual(orders.pop(),{action:"sellLakeFish",fishIds:["lake-one","second"],currency:"pay",
    expectedPrice:1,expectedRate:4,expectedRemainder:94,expectedDay:day,expectedSold:29});
  view.fishing.lakeBuyback={...offer,day:"2027-01-03",sold:0};
  ui.receive(view);ui.market(false);
  $("lake-market-all").click();
  assert.equal($("lake-sell-pay").textContent,"0.08 Payで売る");
  $("lake-sell-g").click();$("lake-sale-confirm").click();
  assert.deepEqual(orders.pop(),{action:"sellLakeFish",expectedPrice:46,fishIds:["lake-one","second"]});
});

test("town resets a lake quote when the offer refreshes, the account changes or the shop closes",t=>{
  const {ui,$,view,orders}=fixture(t);
  view.fishing.lakeBuyback={...offer,tier:"太公望",level:99,catches:6000,species:25,rate:40,next:null};
  const open=()=>{
    ui.receive(view);ui.market(false);
    $("lake-market-all").click();$("lake-sell-pay").click();
    assert.equal($("lake-sale-review").hidden,false);
  };
  open();
  assert.match($("lake-market-rate").textContent,/最高段階/);
  view.fishing.lakeBuyback=offer;
  ui.receive(view);ui.market(false);
  $("lake-sale-confirm").click();
  assert.equal($("lake-sale-review").hidden,true);
  open();
  $("shop-dialog").dispatchEvent(new Event("close"));
  $("lake-sale-confirm").click();
  open();
  view.ownerUid="other";view.fishing.lakeAccess="paused";
  ui.receive(view);ui.market(false);
  $("lake-sale-confirm").click();
  assert.equal($("lake-market").hidden,true);
  assert.equal(orders.length,0);
  view.fishing.lakeAccess="open";
  open();$("lake-sale-confirm").click();
  assert.deepEqual(orders,[{action:"sellLakeFish",currency:"pay",expectedRate:4,
    expectedRemainder:94,expectedPrice:0,fishIds:["lake-one"]}]);
});

test("shared capacity excludes tanks and uses exact XP fractions instead of floored hundredths",t=>{
  const {ui,$,view}=fixture(t);
  $("fishing-dialog").open=true;
  Object.assign(view.fishing,{capacity:3,xp:11,level:2,levelStartXp:6,nextLevelXp:14,xpRemainder:33,carryNum:1,carryDen:3});
  ui.receive(view);ui.paint();
  assert.equal($("cast-line").disabled,true);
  assert.deepEqual(window.creel.map(f=>f.id),["first","reserved","lake-one"]);
  assert.equal(view.fishing.fish.length,2);
  assert.ok(Math.abs($("angler-meter").value-(5+1/3))<1e-9);
  view.fishing.capacity=4;
  ui.paint();
  assert.equal($("cast-line").disabled,false);
});

test("the town fire distinguishes a basket of lake fish from an empty basket",t=>{
  const {ui,$,view}=fixture(t);
  view.fishing.fish=[];
  ui.receive(view);
  ui.campfire(false,0);
  assert.match($("campfire-fish").textContent,/湖の魚/);
  view.fishing.lakeFish.shift();
  ui.campfire(false,0);
  assert.match($("campfire-fish").textContent,/魚籠は空/);
});

test("a compact river catch preserves the lake inventory and records without replaying the order",async t=>{
  const {ui,$,view}=fixture(t);
  const catchItem={id:"second",speciesId:"minnow",name:"メダカ",lengthMm:47,price:1};
  const sent=[];
  local(true);
  globalThis.shopReply=async data=>{
    sent.push(data);
    return {data:{replyVersion:1,baseSequence:view.sequence,sequence:view.sequence+1,replayed:false,
      ownerUid:view.ownerUid,event:{type:"catch",fish:catchItem},
      fishing:{serverNow:500,journal:{minnow:{count:1,maxLengthMm:47}}}}};
  };
  const updated=await requestActionView(view,{action:"landFish",requestId:"landing"},cmd=>requestShop(view.ownerUid,cmd));
  assert.equal(sent.length,1);
  assert.equal(sent[0].replyVersion,1);
  assert.equal(sent[0].fishingVersion,2);
  assert.equal(sent[0].baseSequence,view.sequence);
  assert.deepEqual(updated.fishing.fish.map(item=>item.id),["first","reserved","second"]);
  assert.deepEqual(updated.fishing.lakeFish,view.fishing.lakeFish);
  $("fishing-dialog").open=$("fish-unlocks").open=true;
  ui.receive(updated);
  assert.equal($("fish-unlocks-count").textContent,"登録 2 / 56種");
});
