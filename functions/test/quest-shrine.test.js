"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {parseWorship,activeShrinePrayer,readShrineView,applyWorship}=require("../quest-shrine");
const {LIMITS}=require("../tribute-rules");
const january=Date.parse("2027-01-01T00:00:00+09:00");
const now=january+LIMITS.monthCloseGraceMs;
const midnight=january+86400000;
const first=(managerUid,personaName)=>({managerUid,personaName,rank:1});
const haru=first("owner-1","春"),aki=first("owner-2","秋");
const hall={monthKey:"2026-12",closedAt:now,score:[haru],gross:[aki]};
const inspect=(record,time=now)=>readShrineView(null,"guest",record,time,async()=>false);
const order={action:"worship",kind:"challenge",month:"2026-12",day:"2027-01-01",expectedName:"春"};

test("only last month's frozen first-place identities get inscribed, with one statue for a double champion",async()=>{
  const two=await inspect(hall);
  assert.deepEqual(two.statues,[{kind:"challenge",name:"春"},{kind:"harvest",name:"秋"}]);
  assert.equal(two.month,"2026-12");
  assert.equal(two.expiresAt,midnight);
  assert.deepEqual((await inspect({...hall,gross:[{...aki,personaName:"春"}]})).statues,
    [{kind:"challenge",name:"春"},{kind:"harvest",name:"春"}]);
  assert.deepEqual((await inspect({...hall,gross:[haru]})).statues,[{kind:"dual",name:"春"}]);
  assert.deepEqual((await inspect({...hall,gross:[]})).statues,[{kind:"challenge",name:"春"}]);
  assert.deepEqual((await inspect({...hall,score:[],gross:[]})).statues,[]);
  for(const pending of [null,{...hall,monthKey:"2026-11"}]) {
    const waiting=await inspect(pending,january);
    assert.equal(waiting.ready,false);
    assert.deepEqual(waiting.statues,[]);
    assert.equal(waiting.retryAt,now);
  }
});

test("blocking a leader hides the name and prevents worship without promoting another player",async()=>{
  const tx={};
  const blocked=async (guest,champion,transaction)=>{
    assert.equal(guest,"guest");assert.equal(transaction,tx);return champion===haru.managerUid;
  };
  const visible=await readShrineView(tx,"guest",{...hall,score:[haru,{...aki,rank:2}]},now,blocked);
  assert.deepEqual(visible.statues,[{kind:"harvest",name:"秋"}]);
  assert.throws(()=>applyWorship({},order,visible,now,now,assert.ok),/参拝できません/);
  assert.deepEqual((await readShrineView(tx,"guest",{...hall,gross:[haru]},now,blocked)).statues,[]);
  const self=await readShrineView(tx,haru.managerUid,{...hall,gross:[haru]},now,assert.fail);
  assert.deepEqual(self.statues,[{kind:"dual",name:"春"}]);
});

test("prayer checks the displayed inscription, choice and JST day, and a committed blessing survives until midnight",async()=>{
  const state={},view=await inspect(hall),worship=(command,at=now)=>applyWorship(state,command,view,now,at,assert.ok);
  assert.deepEqual(parseWorship(order,assert.fail),order);
  for(const data of [{...order,expectedName:""},{...order,kind:"all"},{...order,revision:0}])assert.throws(()=>parseWorship(data,assert.fail));
  assert.throws(()=>worship({...order,expectedName:"秋"}),/参拝できません/);
  assert.throws(()=>worship({...order,kind:"dual"}),/参拝できません/);
  assert.throws(()=>worship(order,midnight),/日付/);
  assert.deepEqual(state,{});
  assert.equal(worship(order).event.kind,"challenge");
  const saved=structuredClone(state.shrinePrayer);
  assert.deepEqual(activeShrinePrayer(saved,midnight-1),{day:order.day,kind:order.kind,expiresAt:midnight});
  assert.equal(activeShrinePrayer(saved,midnight),null);
  assert.throws(()=>worship({...order,kind:"harvest",expectedName:"秋"}),/すでに/);
  const next=await inspect({...hall,gross:[haru]},midnight);
  assert.equal(applyWorship(state,{...order,kind:"dual",day:next.day},next,midnight,midnight,assert.ok).event.kind,"dual");
  assert.equal(state.shrinePrayer.day,"2027-01-02");
});
