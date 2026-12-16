"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {ACCESSORIES,rollAccessory}=require("../quest-engine/accessories.mjs");
const {createQuestRules}=require("../quest-expedition");
const {initialFishing,fishingView,fishingActivityView,refundCast}=require("../quest-fishing");
const {landingOrder}=require("./quest-landing-fixture");
const {storageView}=require("../quest-guild-storage");

async function traveler() {
  const [core,catalog]=await Promise.all([import("../quest-engine/game-core.mjs"),import("../quest-engine/gear-catalog.mjs")]);
  const rules=createQuestRules(core,catalog,Error);
  const state=rules.load({},false,{});
  state.fishing=initialFishing();
  function act(action,data={},context={}) {
    const requestId=randomUUID();
    return rules.apply(state,rules.parse({action,requestId,...data}),{requestId,now:0,receivedAt:0,seed:15,balance:500,...context});
  }
  return {rules,state,act};
}

test("successful catches draw at most one design with exact rank odds in each spot",()=>{
  for(const spot of [0,1,2])for(const golden of [false,true]){
    const counts={},lr=spot===2 && golden?6:2;
    for(let ticket=0;ticket<100000;ticket++) {
      const id=rollAccessory(n=>n===100000?ticket:0,spot,golden);
      const rank=id===null?"none":ACCESSORIES[id].rank;
      counts[rank]=(counts[rank] ?? 0)+1;
    }
    assert.deepEqual(counts,{R:500,SR:100,SSR:20,LR:lr,none:100000-620-lr});
    for(const [rank,ticket] of [["R",0],["SR",500],["SSR",600],["LR",620]]){
      const allowed=Object.values(ACCESSORIES).filter(d=>d.rank===rank && (d.spot===undefined || d.spot===spot));
      const drawn=allowed.map((_,i)=>rollAccessory(n=>{
        if(n===100000)return ticket;
        assert.equal(n,allowed.length);
        return i;
      },spot,golden));
      assert.deepEqual(drawn,allowed.map(d=>d.id));
    }
  }
});

test("a level-one catch can award an SSR; the trophy pin reserves only trophy fish and the weapon roll is independent",async()=>{
  const {state,act}=await traveler();
  function catchWith(choose) {
    state.fishing.bait=1;
    state.fishing.nextCastAt=0;
    act("castLine",{},{roll:()=>0});
    const cast=state.fishing.cast;
    let draw=0;
    return act("reelLine",{castId:cast.id,direction:"right"},
      {receivedAt:cast.biteAt,now:cast.biteAt,bossTicket:11999,roll:bound=>choose(bound,draw++)}).event;
  }
  const first=catchWith(bound=>bound===100000?600:bound===2?1:0);
  assert.equal(first.accessoryId,"ebb-bracelet");assert.equal(first.gearId,null);
  assert.equal(state.accessories["ebb-bracelet"],1);assert.equal(state.fishing.fish.length,1);
  assert.equal(state.fishing.journal[first.fish.speciesId].count,1);
  state.fishing.xp=54000;
  state.accessories["trophy-pin"]=1;
  act("equipAccessory",{accessoryId:"trophy-pin"});
  const draw=(bound,i,large)=>i===0?94:i===1 && large?bound-1:bound===100000?600:0;
  const trophy=catchWith((bound,i)=>draw(bound,i,true));
  assert.equal(trophy.fish.speciesId,"perch");assert.ok(trophy.fish.lengthMm>=900);assert.equal(trophy.fish.reserved,true);
  assert.equal(trophy.gearId,"pearl-shield");assert.equal(trophy.accessoryId,"skewer-brooch");
  assert.throws(()=>act("sellFish",{fishId:trophy.fish.id,expectedPrice:trophy.fish.price}),/failed-precondition/);
  assert.equal(catchWith((bound,i)=>draw(bound,i,false)).fish.reserved,undefined);
  act("unequipAccessory",{accessoryId:"trophy-pin"});
  assert.equal(catchWith((bound,i)=>draw(bound,i,true)).fish.reserved,undefined);
});

const last=n=>n-1;
async function fishingTrip(ids,xp=0) {
  const {state,act}=await traveler(),f=state.fishing;
  f.xp=xp;f.bait=50;
  for(const accessoryId of ids) {
    state.accessories[accessoryId]=1;
    act("equipAccessory",{accessoryId});
  }
  function cast(spot=0,specialBait) {
    if(specialBait)f.tackle={bait:{[specialBait]:1}};
    const now=f.nextCastAt;
    act("castLine",{spot,specialBait},{now,receivedAt:now,roll:last});
  }
  function hook(roll=last) {
    const now=f.cast.biteAt;
    act("reelLine",{castId:f.cast.id,direction:"left"},{now,receivedAt:now,roll});
    return f.cast.fight.fish;
  }
  function land(roll=last) {
    const order=landingOrder(f.cast),now=f.cast.biteAt+order.elapsedMs;
    return act("landFish",order,{now,receivedAt:now,roll,bossTicket:11999}).event;
  }
  return {state,f,act,cast,hook,land};
}

test("inro and compass stack with bait after level, discovery and spot gates",async()=>{
  const {f,state,act,cast,hook}=await fishingTrip(["taikobo-inro","seeker-compass"],150);
  const select=speciesId=>act("setFishingTarget",{speciesId});
  for(const invalid of ["missing","__proto__",["koi"],undefined])assert.throws(()=>select(invalid),/invalid-argument/);
  assert.throws(()=>select("pale-chub"),/failed-precondition/);
  select("koi");
  assert.equal(fishingView(f,0).targetSpeciesId,"koi");
  const draw=(spot,rare=false)=>{
    cast(spot,rare?"rare":undefined);
    assert.throws(()=>select(null),/failed-precondition/);
    let tickets;
    const fish=hook(n=>{tickets??=n;return last(n);});
    assert.ok(refundCast(f,f.cast.biteAt+50));
    return [tickets,fish.speciesId];
  };
  // Already registered fish keep their natural weight. The only unregistered
  // species at this level is the deep-water koi (16 of 156 original tickets).
  for(const id of ["minnow","goby","perch","bream","amberjack"])f.journal[id]={count:1,maxLengthMm:10};
  assert.deepEqual(draw(1),[140+16*4*10,"koi"]);
  assert.deepEqual(draw(1,true),[186+32*4*10,"koi"]);
  assert.equal(draw(0)[1],"amberjack");
  assert.equal(draw(2)[1],"amberjack");
  f.journalMigration={throughSequence:1};
  assert.equal(draw(1)[0],140+16*10);
  delete f.journalMigration;
  f.journal.koi={count:1,maxLengthMm:500};
  assert.equal(draw(1)[0],140+16*10);
  select(null);
  assert.equal(draw(1)[0],156);
  select("koi");
  act("unequipAccessory",{accessoryId:"taikobo-inro"});
  assert.equal(draw(1)[0],156);
  assert.throws(()=>select("perch"),/failed-precondition/);
  assert.equal(state.fishing.targetSpeciesId,"koi");
});

test("the whale ring adds the fourth bounded size draw and the cast locks equipment",async()=>{
  const {cast,hook,land,act,f}=await fishingTrip(["whale-ring","fisher-band","bounty-earring"]);
  cast(1,"giant");
  for(const accessoryId of ["whale-ring","fisher-band","bounty-earring"])act("unequipAccessory",{accessoryId});
  let sizes=0;
  const fish=hook(n=>n===28 && ++sizes===4?n-1:0);
  assert.equal(sizes,4);assert.equal(fish.lengthMm,45);
  assert.ok(!Object.hasOwn(fishingView(f,0).cast,"accessories"));
  const rolls=[99,14]; // ordinary scales, then one bait
  const caught=land(n=>n===100?rolls.shift():last(n));
  assert.equal(caught.baitBonus,1);
  assert.equal(caught.xpGained,1.2);
  assert.equal(f.bait,51);
  assert.equal(f.tackle.bait.giant,0);
  const patch=fishingActivityView(f,{action:"landFish"},caught);
  assert.equal(patch.bait,51);assert.equal(patch.xpRemainder,20);
});

test("gold odds, bait savings and additive XP respect exact boundaries",async()=>{
  for(const [water,bait,chance] of [[false,undefined,6],[true,undefined,30],[false,"gold",16],[true,"gold",40]]) {
    const {cast,hook,land,f}=await fishingTrip(["koi-necklace","dragon-jewel","bounty-earring"]);
    for(const hit of [true,false]){
      cast(2,bait);
      if(water)f.cast.goldenWater=true;
      hook();
      const rolls=[hit?chance-1:chance,hit?14:15];
      const event=land(n=>n===100?rolls.shift():last(n));
      assert.equal(!!event.fish.golden,hit);assert.equal(!!event.baitBonus,hit);
      assert.equal(event.xpGained,hit?10:1);
    }
  }
  const {cast,hook,land,f}=await fishingTrip(["fisher-band","ocean-band","dragon-jewel"]);
  cast();hook();assert.equal(land(n=>n===100?0:last(n)).xpGained,17);
  for(let i=0;i<2;i++){cast();hook();assert.equal(land().xpGained,1.7);}
  assert.equal(f.xp,20);assert.equal(f.xpRemainder,40);
});

test("charged catches carry over through failed casts, then release once each in priority order",async()=>{
  const {f,cast,hook,act,land}=await fishingTrip(["sea-crown","abyss-orb"]);
  for(let i=1;i<=20;i++) {
    cast(1);hook();
    const event=land();
    assert.equal(event.blessing,i===11?"abyss":undefined);
    assert.equal(f.crownCount,i);
    assert.equal(f.abyssCount,(i-1)%10+1);
  }
  cast(1);
  assert.equal(f.cast.blessing,"crown");
  assert.ok(refundCast(f,f.cast.startedAt+50));
  cast(1);hook();
  act("landFish",{castId:f.cast.id,abandon:true},{now:f.cast.biteAt,receivedAt:f.cast.biteAt});
  assert.deepEqual([f.crownCount,f.abyssCount],[20,10]);
  for(const blessing of ["crown","abyss"]) {
    cast(1);
    assert.equal(fishingView(f,0).cast.blessing,blessing);
    const fish=hook(()=>0);
    assert.ok(fish.lengthMm>=18+Math.ceil(.9*(45-18)));
    const event=land();
    assert.equal(event.blessing,blessing);assert.equal(!!event.fish.golden,blessing==="crown");
    const patch=fishingActivityView(f,{action:"landFish"},event);
    assert.deepEqual([patch.crownCount,patch.abyssCount],blessing==="crown"?[1,10]:[2,1]);
  }
});

test("batch cooking uses the equipped limit and preserves individual grades, reservations and journal records",async()=>{
  const {state,act}=await traveler(),ids=Array.from({length:8},()=>randomUUID());
  const fish=ids.map(id=>({id,speciesId:"minnow",name:"メダカ",lengthMm:30}));
  fish[1].healingRank="SR";fish[2].healingRank="SSR";fish[6].reserved=true;fish[7].speciesId="goby";
  state.fishing.fish=fish;
  const journal={minnow:{count:7,maxLengthMm:30},goby:{count:1,maxLengthMm:30}};
  state.fishing.journal=structuredClone(journal);
  const cook=(...fishIds)=>act("cookFishBatch",{fishIds});
  state.accessories["grill-charm"]=1;
  assert.throws(()=>cook(...ids.slice(0,3)),/failed-precondition/);
  assert.deepEqual(cook(ids[0],ids[1]).event,{type:"cookFishBatch",count:2,meals:{R:1,SR:1}});
  act("equipAccessory",{accessoryId:"grill-charm"});
  for(const group of [[ids[2]],[ids[2],ids[2]],ids.slice(2,8)])assert.throws(()=>cook(...group),/invalid-argument/);
  for(const group of [ids.slice(2,7),[ids[2],ids[7]],[ids[2],randomUUID()]])assert.throws(()=>cook(...group),/failed-precondition/);
  act("setFishReserved",{fishId:ids[6],reserved:false});
  act("unequipAccessory",{accessoryId:"grill-charm"});
  assert.throws(()=>cook(...ids.slice(2,7)),/failed-precondition/);
  assert.deepEqual(state.fishing.fish.map(f=>f.id),ids.slice(2));
  assert.deepEqual(state.fishing.meals,{R:1,SR:1});
  act("equipAccessory",{accessoryId:"grill-charm"});
  assert.deepEqual(cook(...ids.slice(2,7)).event,{type:"cookFishBatch",count:5,meals:{R:4,SSR:1}});
  assert.throws(()=>cook(...ids.slice(2,7)),/failed-precondition/);
  assert.deepEqual(state.fishing.meals,{R:5,SR:1,SSR:1});assert.deepEqual(state.fishing.fish.map(f=>f.id),[ids[7]]);
  assert.deepEqual(state.fishing.journal,journal);
});

test("three unique designs can be worn; spare copies share guild capacity with gear and survive a wipe",async()=>{
  const {rules,state,act}=await traveler();
  const ids=Object.keys(ACCESSORIES).slice(0,4);
  state.accessories=Object.fromEntries(ids.map(id=>[id,1]));state.accessories[ids[0]]=2;
  const equip=accessoryId=>act("equipAccessory",{accessoryId});
  ids.slice(0,3).forEach(equip);
  assert.throws(()=>equip(ids[0]),/failed-precondition/);
  assert.throws(()=>equip(ids[3]),/failed-precondition/);
  assert.throws(()=>equip("toString"),/invalid-argument/);
  for(const invalid of [{accessories:{bad:1}},{accessories:{[ids[0]]:-1}},{equippedAccessories:[ids[0],ids[0]]}])
    assert.throws(()=>rules.load({...state,equipmentVersion:1,...invalid},false,{}),/failed-precondition/);
  act("depositAccessory",{accessoryId:ids[0]});
  assert.equal(state.accessories[ids[0]],1);assert.ok(state.equippedAccessories.includes(ids[0]));
  act("depositAccessory",{accessoryId:ids[3]});
  assert.equal(storageView(state.guildStorage).used,2);
  for(let i=0;i<8;i++) {
    const itemId="reserve-"+i;
    state.gear.push({id:itemId,gearId:"wood-sword",level:0});
    act("depositGear",{itemId});
  }
  assert.equal(storageView(state.guildStorage).used,10);
  assert.throws(()=>act("depositGear",{itemId:state.gear[0].id}),/failed-precondition/);
  assert.throws(()=>act("depositAccessory",{accessoryId:ids[0]}),/failed-precondition/);
  const reloaded=rules.load({...state,equipmentVersion:1},false,{});
  assert.deepEqual(reloaded.guildStorage,state.guildStorage);
  act("startRun");
  const {createEncounter}=await import("../quest-engine/dungeon-battle.mjs");
  state.run.snapshot.hp=1;state.run.snapshot.battle=createEncounter(100,()=>0);
  assert.throws(()=>act("unequipAccessory",{accessoryId:ids[0],runId:state.run.id,revision:0}),/failed-precondition/);
  act("runTurn",{runId:state.run.id,revision:0,command:{type:"battle",action:"guard"}});
  assert.equal(state.lastOutcome.count,5);assert.deepEqual(state.accessories,{});assert.deepEqual(state.equippedAccessories,[]);
  act("withdrawAccessory",{accessoryId:ids[0]});equip(ids[0]);
  act("depositAccessory",{accessoryId:ids[0]});
  assert.deepEqual(state.equippedAccessories,[]);assert.deepEqual(state.guildStorage.accessories,{[ids[0]]:1,[ids[3]]:1});
});
