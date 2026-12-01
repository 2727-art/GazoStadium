"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const policy=import("../../quest/facility-cache.mjs");
const view={ownerUid:"visitor",sequence:9,facilityRevision:"1:000000010",balance:25,gear:[],gearSale:{resetsAt:100000,serverNow:1000},
  fishing:{journalReady:true,fish:[],speciesGuide:[],serverNow:1000}};

test("a town view is reusable only for its own account within 15 seconds of request start",async()=>{
  const {createFacilityCache}=await policy;
  let time=0;
  const cache=createFacilityCache(()=>time),request=cache.begin();
  time=2000;cache.remember(view,request);
  assert.equal(cache.fresh(view,"visitor"),true);
  assert.equal(cache.fresh(view,"other"),false);
  assert.equal(cache.fresh({...view},"visitor"),false);
  time=15000;
  assert.equal(cache.fresh(view,"visitor"),false);
});

test("suspension or a newer tab announcement invalidates even an in-flight snapshot",async()=>{
  const {createFacilityCache}=await policy;
  const cache=createFacilityCache(()=>5),prior=cache.begin();
  cache.remember(view,prior);cache.invalidate();
  cache.remember(view,prior);
  assert.equal(cache.fresh(view,"visitor"),false);
  cache.remember(view,cache.begin());
  assert.equal(cache.fresh(view,"visitor"),true);
});

test("town-day and prayer deadlines and active encounters require a full refresh",async()=>{
  const {createFacilityCache}=await policy;
  let time=0;
  const cache=createFacilityCache(()=>time);
  for(const candidate of [
    {...view,gearSale:{...view.gearSale,resetsAt:1100}},
    {...view,shrinePrayer:{expiresAt:1100}},
  ]) {
    time=0;cache.remember(candidate,cache.begin());
    time=99;assert.equal(cache.fresh(candidate,"visitor"),true);
    time=100;assert.equal(cache.fresh(candidate,"visitor"),false);
  }
  for(const patch of [
    {run:{id:"run"}},{fishing:{...view.fishing,cast:{id:"cast"}}},
    {fishing:{...view.fishing,journalReady:false}},{goddessActive:{id:"raid"}},{leviathan:{encounter:{phase:"offer"}}},
  ]) {
    const candidate={...view,...patch};
    cache.remember(candidate,cache.begin());
    assert.equal(cache.fresh(candidate,"visitor"),false);
  }
});

test("a paid facility applies an authoritative balance with no replacement of unchanged collections",async()=>{
  const {confirmedFacilityView}=await policy;
  const reply={stateUnchanged:true,sequence:9,facilityRevision:view.facilityRevision,ownerUid:"visitor",balance:2,serverNow:1200};
  const refreshed=confirmedFacilityView({...view,guildDaily:{},event:{type:"catch"}},reply);
  assert.equal(refreshed.balance,2);
  assert.equal(refreshed.fishing.fish,view.fishing.fish);
  assert.equal(refreshed.gear,view.gear);
  assert.equal(refreshed.fishing.serverNow,1200);
  assert.equal(refreshed.gearSale.serverNow,1200);
  assert.equal(refreshed.guildDaily,undefined);
  assert.equal(refreshed.event,null);
  for(const patch of [{sequence:10},{facilityRevision:"2:000000003"},{ownerUid:"other"},{balance:-1},{serverNow:100000}]) {
    assert.equal(confirmedFacilityView(view,{...reply,...patch}),null);
  }
  assert.equal(confirmedFacilityView(view,view),view);
});

test("an activity patch invalidates the read-only document revision",async()=>{
  const {mergeActionView}=await import("../../quest/action-reply.mjs");
  const baseline={...view,prices:{},fishing:{...view.fishing,cookingTiers:[]}};
  const next=mergeActionView(baseline,{ownerUid:view.ownerUid,baseSequence:9,sequence:10,
    replyVersion:1,replayed:false,event:null,fishing:{bait:2,serverNow:1300}});
  assert.equal(next.facilityRevision,undefined);
  assert.equal(next.sequence,10);
});
