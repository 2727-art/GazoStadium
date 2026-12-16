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
  querySelector(){return new Element();}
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
  dialog.querySelectorAll=()=>Object.values(tabs);
  const document=Object.assign(new Element(),{
    hidden:true,documentElement:new Element(),getElementById:$,
    createElement:()=>new Element(),createTextNode:t=>t,
    querySelector:s=>s.startsWith("dialog[open]") && dialog.open?dialog:null,
    querySelectorAll:s=>s==="[data-trade-retry]"?[retry]:[],
  });
  const sent=[],replies=[];
  const window=new Element();
  window.requestShop=({action})=>{
    sent.push(action);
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
  return {$,shop,open,close,sent,replies,retry,tabs,snapshot,storage};
}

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
