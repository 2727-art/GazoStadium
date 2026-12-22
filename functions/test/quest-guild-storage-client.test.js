"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {registerHooks}=require("node:module");
const {createGame}=require("../../quest/game-core.mjs");

// Run the actual tab listeners, request queue and retry handler without Firebase or a canvas.
const mocks={
  "shop-network":"export const shopOwner=()=> 'guest',requestShop=(uid,data)=>window.requestShop(data);",
  "fishing":"export const createFishing=()=>({receive(){}}),fishLabel=()=>'';",
};
const hooks=registerHooks({resolve(specifier,context,next){
  const code=mocks[specifier.match(/^\.\/(.+)\.mjs\?/)?.[1]];
  if(code)return {url:"data:text/javascript,"+encodeURIComponent(code),shortCircuit:true};
  return next(specifier,context);
}});
test.after(()=>hooks.deregister());
const {createQuestShop}=require("../../quest/quest-shop.mjs");
const tick=()=>new Promise(resolve=>setImmediate(resolve));

class Element extends EventTarget {
  dataset={};
  fields=new Map();
  querySelector(selector){
    if(!this.fields.has(selector))this.fields.set(selector,new Element());
    return this.fields.get(selector);
  }
  querySelectorAll(){return [];}
  click(){this.dispatchEvent(new Event("click"));}
  append(){} prepend(){} replaceChildren(){} setAttribute(){} toggleAttribute(){}
}
function fixture(t) {
  const ids=new Map(),tabs={};
  const $=id=>{if(!ids.has(id))ids.set(id,Object.assign(new Element(),{id}));return ids.get(id);};
  for(const name of ["daily","storage","companions","blessings"]) {
    tabs[name]=new Element();
    tabs[name].dataset.guildTab=name;
  }
  const dialog=$("guild-dialog"),retry=new Element();
  const cards={};
  $("guild-quests").append=row=>{cards[row.dataset.quest]=row;};
  const species=[];
  $("companion-species").append=button=>species.push(button);
  $("companion-detail").scrollIntoView=()=>{};
  dialog.querySelectorAll=()=>Object.values(tabs);
  const document=Object.assign(new Element(),{
    hidden:true,documentElement:new Element(),getElementById:$,
    createElement:()=>new Element(),createTextNode:t=>t,
    querySelector:s=>s.startsWith("dialog[open]") && dialog.open?dialog:null,
    querySelectorAll:s=>s==="[data-trade-retry]"?[retry]:[],
  });
  const sent=[],replies=[],orders=[];
  const window=new Element();
  window.requestShop=order=>{
    sent.push(order.action);orders.push(order);
    const reply=Promise.withResolvers();
    replies.push(reply);
    return reply.promise;
  };
  const prev=globalThis.BroadcastChannel;
  Object.assign(globalThis,{window,document,BroadcastChannel:undefined});
  t.after(()=>{delete globalThis.window;delete globalThis.document;globalThis.BroadcastChannel=prev;});
  const shop=createQuestShop({game:createGame(),legacyInfo:()=>({}),onSnapshot(){},updateShrines(){},onProblem(){}});
  const open=()=>{dialog.open=true;return shop.openGuild();};
  const close=()=>{dialog.open=false;dialog.dispatchEvent(new Event("close"));};
  const snapshot={ownerUid:"guest",gear:[],equipped:{},balance:500,sequence:0,fishing:{serverNow:0},
    guildDaily:{quests:{fishing:{},dungeon:{}},serverNow:0,resetsAt:1e7},guildBlessings:{balance:0,ranks:{}}};
  const storage={...snapshot,guildStorage:{capacity:10,maxCapacity:100,gear:[],nextCost:500}};
  return {$,shop,open,close,sent,replies,retry,tabs,snapshot,storage,species,cards,orders};
}

test("guild shows and requests the capped fishing reimbursement for an existing angler",async t=>{
  const {dailyView}=require("../quest-guild-daily");
  const {open,replies,cards,snapshot,orders}=fixture(t);
  const day="2026-12-22";
  const state={fishing:{schemaVersion:2},guildDaily:{day,starterClaimed:false,
    fishing:{progress:10,spent:30,claimed:false},dungeon:{progress:3,spent:20,claimed:false}}};
  const quote=()=>({...snapshot,guildDaily:dailyView(state,500,Date.parse(day+"T12:00:00+09:00"))});
  const initial=open();await tick();
  replies.shift().resolve(quote());await initial;
  const button=cards.fishing.querySelector("[data-claim]");
  assert.match(cards.fishing.querySelector("[data-budget]").textContent,/最大5 Pay/);
  assert.match(cards.dungeon.querySelector("[data-budget]").textContent,/最大20 Pay/);
  assert.equal(button.textContent,"5 Payを受け取る");
  assert.equal(button.disabled,false);
  button.click();await tick();
  assert.equal(orders.at(-1).action,"claimDaily");
  assert.equal(orders.at(-1).expectedReward,5);
  state.guildDaily.fishing.claimed=true;
  replies.shift().resolve({...quote(),balance:505,sequence:1});await tick();
  assert.equal(button.disabled,true);
  assert.equal(button.textContent,"本日分は受取済み");
});

test("only opening storage requests its contents, including when the first guild read is still in flight",async t=>{
  const {open,close,replies,sent,tabs,$,snapshot,storage}=fixture(t);
  const initial=open();await tick();
  assert.deepEqual(sent,["guild"]);
  tabs.companions.click();
  tabs.storage.click();tabs.storage.click();
  replies.shift().resolve(snapshot);
  await initial;await tick();
  assert.deepEqual(sent,["guild","guildStorage"]);
  assert.equal($("guild-expand").disabled,true);
  replies.shift().resolve(storage);
  await tick();
  assert.equal($("guild-capacity").textContent,"0 / 10 枠");
  assert.equal($("guild-expand").disabled,false);
  tabs.storage.click();tabs.daily.click();
  close();const reopened=open();await tick();
  replies.shift().resolve(snapshot);await reopened;
  assert.deepEqual(sent,["guild","guildStorage","guild"]);
});

test("leaving a pending storage tab cancels its queued read, and a failed read retries on the current tab",async t=>{
  const {open,replies,sent,tabs,$,retry,snapshot,storage}=fixture(t);
  const initial=open();await tick();
  tabs.storage.click();tabs.daily.click();
  replies.shift().resolve(snapshot);await initial;await tick();
  assert.deepEqual(sent,["guild"]);
  tabs.storage.click();await tick();
  replies.shift().reject(new Error("offline"));await tick();
  assert.equal(retry.hidden,false);
  retry.click();await tick();
  // A partial response must not start an endless stream of retries.
  replies.shift().resolve(snapshot);await tick();
  assert.equal(retry.hidden,false);
  assert.equal(replies.length,0);
  retry.click();await tick();
  replies.shift().resolve(storage);await tick();
  assert.equal(retry.hidden,true);
  assert.equal($("guild-expand").disabled,false);
  assert.deepEqual(sent,["guild","guildStorage","guildStorage","guildStorage"]);
});

test("a late ranking response cannot hide storage and a storage transaction needs no follow-up read",async t=>{
  const {open,replies,sent,tabs,$,shop,snapshot,storage}=fixture(t);
  const initial=open();await tick();
  replies.shift().resolve(snapshot);await initial;
  tabs.blessings.click();await tick();
  assert.deepEqual(sent,["guild","rankRewards"]);
  tabs.storage.click();
  replies.shift().resolve({...snapshot,guildBlessings:{...snapshot.guildBlessings,rewards:[]}});
  await tick();
  assert.deepEqual(sent,["guild","rankRewards","guildStorage"]);
  replies.shift().resolve(storage);await tick();
  assert.ok(shop.send({action:"expandStorage",expectedCost:500}));
  await tick();
  replies.shift().resolve({...storage,balance:0,sequence:1,event:{type:"storageExpansion",capacity:11},
    guildStorage:{...storage.guildStorage,capacity:11,nextCost:1000}});
  await tick();
  assert.equal($("guild-capacity").textContent,"0 / 11 枠");
  assert.deepEqual(sent,["guild","rankRewards","guildStorage","expandStorage"]);
});

function guildView(snapshot) {
  return {...snapshot,gearSale:{resetsAt:1e7},fishing:{serverNow:0,journalReady:true,speciesGuide:[],fish:[]},
    activeCompanion:{kind:"gel",variant:0,level:10,rank:"B"},
    supportCompanion:{kind:"bat",variant:0,level:10,rank:"B"},
    companionBook:{members:{
      gel:{wins:30,colors:[0],rank:"B",bond:9},
      bat:{wins:30,colors:[0],rank:"B",bond:3},
      rat:{wins:30,colors:[0],rank:"S",bond:17},
    }}};
}

test("a newer guild reward without a book cannot mix a promoted lead with an older rank, bond or bench",async t=>{
  const {open,replies,sent,tabs,$,shop,snapshot,species}=fixture(t);
  const first=guildView(snapshot);
  const initial=open();await tick();
  replies.shift().resolve(first);await initial;
  tabs.companions.click();await tick();
  assert.deepEqual(sent,["guild"]);
  assert.equal($("companion-rank-badge").textContent,"B");
  assert.match($("companion-bond").textContent,/9 \/ 10/);
  tabs.daily.click();
  assert.ok(shop.send({action:"guildBait"}));await tick();
  const latest={...snapshot,sequence:9,activeCompanion:{...first.activeCompanion,rank:"A"},supportCompanion:first.supportCompanion};
  replies.shift().resolve(latest);await tick();
  assert.deepEqual(sent,["guild","guildBait"]);
  tabs.companions.click();await tick();
  assert.deepEqual(sent,["guild","guildBait","guild"]);
  assert.equal($("companion-detail").hidden,true);
  assert.ok(species.every(button=>button.disabled));
  const members=structuredClone(first.companionBook.members);
  Object.assign(members.gel,{rank:"A",bond:0});
  members.bat.bond=4;
  members.rat.bond=18;
  replies.shift().resolve({...latest,companionBook:{members}});await tick();
  assert.equal($("companion-detail").hidden,false);
  assert.match($("companion-following").textContent,/主力.* A Lv/);
  assert.equal($("companion-rank-badge").textContent,"A");
  assert.match($("companion-bond").textContent,/0 \/ 20/);
  species[1].click();
  assert.match($("companion-bond").textContent,/4 \/ 10/);
  species[2].click();
  assert.match($("companion-bond").textContent,/18 \/ 50/);
});

test("switching to the journal during a trade refreshes a bond-only change once and a missing book can be retried",async t=>{
  const {open,replies,sent,tabs,$,shop,snapshot,retry}=fixture(t);
  const first=guildView(snapshot);
  first.companionBook.members.gel.bond=8;
  const initial=open();await tick();
  replies.shift().resolve(first);await initial;
  assert.ok(shop.send({action:"guildBait"}));await tick();
  tabs.companions.click();
  const latest={...snapshot,sequence:6,activeCompanion:first.activeCompanion,supportCompanion:first.supportCompanion};
  replies.shift().resolve(latest);await tick();
  assert.deepEqual(sent,["guild","guildBait","guild"]);
  replies.shift().resolve(latest);await tick();
  assert.equal(retry.hidden,false);
  assert.equal(replies.length,0);
  assert.equal($("companion-detail").hidden,true);
  retry.click();await tick();
  const book=structuredClone(first.companionBook);
  book.members.gel.bond=9;
  replies.shift().resolve({...latest,companionBook:book});await tick();
  assert.equal(retry.hidden,true);
  assert.match($("companion-bond").textContent,/9 \/ 10/);
  assert.deepEqual(sent,["guild","guildBait","guild","guild"]);
});

test("returning to an open journal reloads the selected companion after another device played",async t=>{
  const {open,close,replies,sent,tabs,$,snapshot,species}=fixture(t);
  const first=guildView(snapshot);
  const initial=open();await tick();
  replies.shift().resolve(first);await initial;
  tabs.companions.click();species[2].click();
  assert.match($("companion-bond").textContent,/17 \/ 50/);
  document.hidden=false;
  window.dispatchEvent(Object.assign(new Event("pageshow"),{persisted:true}));await tick();
  document.hidden=true;
  assert.deepEqual(sent,["guild","guild"]);
  const latest=structuredClone(first);
  latest.sequence=5;
  latest.companionBook.members.rat.bond=18;
  replies.shift().resolve(latest);await tick();
  assert.match($("companion-bond").textContent,/18 \/ 50/);
  close();
});
