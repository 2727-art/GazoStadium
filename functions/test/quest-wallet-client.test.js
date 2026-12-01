"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const protocol=import("../../quest/action-reply.mjs");
const baseline={ownerUid:"angler",sequence:4,balance:27,prices:{},fishing:{
  fish:[],speciesGuide:[],cookingTiers:[],journalReady:true,
}};

test("a wallet-free cast keeps the known Pay amount without an extra request",async()=>{
  const {requestActionView}=await protocol;
  const calls=[];
  const result=await requestActionView(baseline,{action:"castLine",requestId:"cast"},async data=>{
    calls.push(data);
    return {ownerUid:"angler",sequence:5,baseSequence:4,replyVersion:1,event:{type:"cast"},
      replayed:false,fishing:{bait:2,serverNow:1}};
  });
  assert.deepEqual(calls,[{action:"castLine",requestId:"cast",replyVersion:1,expectedUid:"angler",baseSequence:4,reuseBalance:true}]);
  assert.equal(result.balance,27);
  assert.equal(result.fishing.bait,2);
});

test("a fishing or bag refresh keeps only the same account's cached wallet in a full reply",async()=>{
  const {requestActionView,mergeActionView}=await protocol;
  const full={ownerUid:"angler",sequence:4,gear:[]};
  const read=async data=>{
    assert.equal(data.reuseBalance,true);
    assert.equal(data.expectedUid,baseline.ownerUid);
    assert.equal(data.baseSequence,baseline.sequence);
    return full;
  };
  assert.deepEqual(await requestActionView(baseline,{action:"state"},read,true),{...full,balance:27});
  assert.deepEqual(mergeActionView({...baseline,balance:0},full),{...full,balance:0});
  assert.equal(mergeActionView({...baseline,ownerUid:"other"},full),null);
  assert.equal(mergeActionView({...baseline,balance:undefined},full),null);
});

test("facility entry, missing balances and account changes request a fresh wallet",async()=>{
  const {requestActionView}=await protocol;
  const full={ownerUid:"angler",balance:0};
  const read=async data=>{
    assert.equal(data.reuseBalance,undefined);
    return full;
  };
  const state={action:"state"};
  assert.equal(await requestActionView(baseline,state,read),full);
  for(const view of [null,{...baseline,balance:undefined},{...baseline,ownerUid:"other"}]) {
    assert.equal(await requestActionView(view,{...state,expectedUid:"angler"},read,true),full);
  }
  const fresh=await requestActionView(baseline,{action:"use",item:"herb"},read,false);
  assert.equal(fresh.balance,0);
});

test("a full response during journal migration can reuse the wallet before compact turns are available",async()=>{
  const {requestActionView}=await protocol;
  const oldBook={...baseline,fishing:{...baseline.fishing,journalReady:false}};
  const calls=[];
  const restored=await requestActionView(oldBook,{action:"castLine",requestId:"cast"},async request=>{
    calls.push(request);
    return {ownerUid:"angler",sequence:5,gear:[],fishing:{journalReady:false,bait:1}};
  });
  assert.equal(calls.length,1);
  assert.equal(calls[0].reuseBalance,true);
  assert.equal(calls[0].fullView,true);
  assert.equal(restored.balance,27);
  assert.equal(restored.fishing.bait,1);
  const attempts=[];
  const oldReply=await requestActionView(oldBook,{action:"castLine",requestId:"cast"},async request=>{
    attempts.push(request);
    return attempts.length===1
      ? {replyVersion:1,ownerUid:"angler",sequence:5,baseSequence:4,balance:0}
      : {ownerUid:"angler",sequence:5,balance:0,replayed:true};
  });
  assert.equal(attempts.length,2);
  assert.equal(attempts[1].baseSequence,undefined);
  assert.equal(attempts[1].reuseBalance,undefined);
  assert.equal(attempts[1].requestId,"cast");
  assert.equal(oldReply.balance,0);
});

test("legacy servers and authoritative replay responses replace the cached amount",async()=>{
  const {requestActionView}=await protocol;
  const request={action:"runTurn",requestId:"walk",runId:"r"};
  const fresh={ownerUid:"angler",sequence:6,balance:0,replayed:true};
  assert.equal(await requestActionView(baseline,request,async()=>fresh),fresh);
  const calls=[];
  const result=await requestActionView(baseline,request,async data=>{
    calls.push(data);
    return calls.length===1?{replyVersion:1,ownerUid:"angler",baseSequence:2}:fresh;
  });
  assert.equal(calls.length,2);
  assert.equal(calls[1].requestId,request.requestId);
  assert.equal(calls[1].reuseBalance,undefined);
  assert.equal(calls[1].baseSequence,undefined);
  assert.equal(result.balance,0);
});
