"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");

const storage=()=>{
  const values=new Map();
  return {getItem:key=>values.get(key) ?? null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
};
const run={id:"expedition",revision:5};
const walk=(...directions)=>({type:"walk",directions});

test("idle movement stays in this tab and reload recovers the whole route once",async()=>{
  const {createShopOrders}=await import("../../quest/shop-orders.mjs");
  const stores={sessionStorage:storage(),localStorage:storage()};
  const other=createShopOrders({...stores,sessionStorage:storage()});
  const tab=createShopOrders(stores);
  tab.stageWalk("one",run,walk("up"));
  tab.stageWalk("one",run,walk("up","left"));
  assert.equal(tab.pendingOrder("one"),null);
  assert.equal(other.pendingOrder("one",true),null);
  assert.equal(tab.pendingOrder("other-user",true),null);
  const recovered=createShopOrders(stores).pendingOrder("one",true);
  assert.equal(recovered.data.runId,run.id);
  assert.equal(recovered.data.revision,run.revision);
  assert.deepEqual(recovered.data.command,walk("up","left"));
  assert.deepEqual(tab.pendingOrder("one"),recovered);
  assert.deepEqual(other.pendingOrder("one",true),recovered);
  tab.clearOrder(recovered);
  assert.equal(tab.pendingOrder("one",true),null);
});

test("a closed tab's submitted route retains its request ID; another tab's acknowledgement preserves a newer route",async()=>{
  const {createShopOrders}=await import("../../quest/shop-orders.mjs");
  const stores={sessionStorage:storage(),localStorage:storage()};
  const tab=createShopOrders(stores);
  const nextTab=()=>createShopOrders({...stores,sessionStorage:storage()});
  tab.stageWalk("user",run,walk("up"));
  const first=tab.saveOrder("user",{action:"runTurn",runId:run.id,revision:5,command:walk("up")});
  const secondTab=nextTab();
  assert.deepEqual(secondTab.pendingOrder("user",true),first);
  secondTab.clearOrder(first);
  const second=secondTab.saveOrder("user",{...first.data,requestId:undefined,revision:6,command:walk("down")});
  assert.notEqual(first.data.requestId,second.data.requestId);
  tab.clearOrder(first);
  assert.deepEqual(nextTab().pendingOrder("user",true),second);
  secondTab.clearOrder(second);
  assert.equal(nextTab().pendingOrder("user",true),null);
});

test("a cancelled wall turn clears its draft and non-walk orders remain private to the initiating tab",async()=>{
  const {createShopOrders}=await import("../../quest/shop-orders.mjs");
  const stores={sessionStorage:storage(),localStorage:storage()};
  const tab=createShopOrders(stores);
  tab.stageWalk("user",run,walk("up"));
  tab.stageWalk("user",run,null);
  assert.equal(tab.pendingOrder("user",true),null);
  const trade=tab.saveOrder("user",{action:"buy",item:"herb"});
  assert.deepEqual(tab.pendingOrder("user"),trade);
  assert.equal(createShopOrders({...stores,sessionStorage:storage()}).pendingOrder("user",true),null);
});
