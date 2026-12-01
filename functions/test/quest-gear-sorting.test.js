"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {createQuestRules}=require("../quest-expedition");
const requestId="gear-sorting-request";
const now=Date.parse("2026-12-01T09:00:00+09:00");
const item=(id,gearId,foundFloor=1)=>({id,gearId,level:0,foundFloor});

async function fixture() {
  const core=await import("../quest-engine/game-core.mjs");
  const catalog=await import("../quest-engine/gear-catalog.mjs");
  const {previewGearSale}=await import("../../quest/forge-sort.mjs");
  const rules=createQuestRules(core,catalog,Error);
  const state=rules.load({},false,{},now);
  while(core.adventureProgress(state.adventure.xp).level<90)state.adventure.xp=core.adventureProgress(state.adventure.xp).nextLevelXp;
  state.adventure.checkpointFloor=90;
  const preview=ranks=>previewGearSale({...state,gearSale:rules.gearSale(state,now)},new Set(ranks));
  const act=(action,extras)=>rules.apply(state,rules.parse({action,requestId,expectedSequence:state.sequence,...extras}),{receivedAt:now});
  return {state,rules,preview,act};
}

test("rank selection quotes both slots, skips unaffordable ordinary items and still pays deep finds",async()=>{
  const {state,rules,preview,act}=await fixture();
  const [large,small,deep,held,fish,unselected]=[item("large","star-ring"),item("small","bronze-edge"),
    item("deep","astral-crown",90),{...item("held","bronze-edge"),reserved:true},item("fish","marlin-sword"),item("unselected","silver-wing")];
  state.gear.push(large,small,deep,held,fish,unselected);
  const original=structuredClone(state.gear),resetsAt=rules.gearSale(state,now).resetsAt;
  state.adventure.ordinaryGearSales={resetsAt,paid:14};
  const reviewed=preview(["R","LR","SSR"]);
  assert.deepEqual(reviewed,{items:[small,deep],price:17,overLimit:1,lastInSlot:0});
  const order={itemIds:reviewed.items.map(i=>i.id),expectedPrice:reviewed.price};
  assert.throws(()=>act("sellGearBatch",{...order,itemIds:[small.id,deep.id,large.id],expectedPrice:20}));
  assert.throws(()=>act("sellGearBatch",{...order,expectedPrice:18}));
  assert.deepEqual(state.gear,original);
  const {event,payment}=act("sellGearBatch",order);
  assert.deepEqual(event,{type:"gearBatchSale",count:2,price:17});
  assert.equal(payment.delta,17);
  assert.deepEqual(state.adventure.ordinaryGearSales,{resetsAt,paid:15});
  assert.deepEqual(state.gear,original.filter(i=>![small.id,deep.id].includes(i.id)));
});

test("stored spares allow sorting the last carried item; protected and stale selections stay intact",async()=>{
  const {state,preview,act}=await fixture();
  const spare=item("spare","silver-wing"),sword=state.gear.find(i=>i.id===state.equipped.weapon);
  const relic={id:"doll-liberator-sword",gearId:"doll-liberator-sword",level:0};
  state.gear=[sword,spare,relic];state.equipped.shield=null;
  assert.equal(preview(["SR"]).lastInSlot,1);
  assert.throws(()=>act("discardGear",{itemId:spare.id}));
  assert.throws(()=>act("discardGear",{itemId:sword.id}));
  assert.throws(()=>act("discardGear",{itemId:relic.id}));
  state.guildStorage.gear=[item("in-storage","wood-shield")];
  assert.throws(()=>act("discardGear",{itemId:"in-storage"}));
  assert.equal(preview(["SR"]).items[0].id,spare.id);
  act("reserveGear",{itemId:spare.id,reserved:true});state.sequence++;
  assert.equal(preview(["SR"]).items.length,0);
  assert.throws(()=>act("sellGear",{itemId:spare.id,expectedPrice:1}));
  assert.throws(()=>act("discardGear",{itemId:spare.id}));
  act("reserveGear",{itemId:spare.id,reserved:false});
  assert.throws(()=>act("discardGear",{itemId:spare.id,expectedSequence:0}));
  const {event,payment}=act("discardGear",{itemId:spare.id});
  assert.equal(event.type,"gearDiscard");assert.equal(payment,null);
  assert.deepEqual(state.gear,[sword,relic]);
  assert.equal(state.guildStorage.gear[0].id,"in-storage");
});

test("single sale keeps the final sword or shield unless a spare is in the guild",async()=>{
  const {isLastOwnedInSlot}=await import("../../quest/forge-sort.mjs");
  for(const [slot,drop,starter] of [["shield","oak-round","wood-shield"],["weapon","bronze-edge","wood-sword"]]) {
    const {state,rules,act}=await fixture();
    const found=item("last-"+slot,drop),view=()=>({...state,gearSale:rules.gearSale(state,now)});
    state.gear.push(found);
    act("equipGear",{itemId:found.id});
    act("discardGear",{itemId:"first-"+starter});
    if(slot==="shield")act("unequipShield",{itemId:found.id});
    else {
      act("depositGear",{itemId:found.id});
      act("withdrawGear",{itemId:found.id});
    }
    const sell=()=>act("sellGear",{itemId:found.id,expectedPrice:1});
    const before=structuredClone(state);
    assert.equal(isLastOwnedInSlot(view(),found),true);
    assert.throws(sell);
    assert.deepEqual(state,before);
    state.guildStorage.gear.push(item("stored-"+slot,starter));
    assert.equal(isLastOwnedInSlot(view(),found),false);
    assert.equal(sell().payment.delta,1);
    assert.equal(state.gear.some(g=>g.id===found.id),false);
    assert.equal(state.guildStorage.gear[0].gearId,starter);
  }
});
