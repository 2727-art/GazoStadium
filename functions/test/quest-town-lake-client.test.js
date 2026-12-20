"use strict";
// Exercise the real network adapter, fish journal and market with synthetic
// views. The renderer and Firebase transport stay outside this unit test.
const test=require("node:test");
const assert=require("node:assert/strict");
const {registerHooks}=require("node:module");
const {species}=require("../quest-lake-species");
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
