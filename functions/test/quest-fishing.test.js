"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {initialFishing,applyFishing,expireCast,refundCast,fishingView}=require("../quest-fishing");
const id="fishing-test-cast-00001";
const check=(ok,message)=>{if(!ok)throw new Error(message);};
const tierFish=[
  ["ayu",10,1,300,4,100,320],["char",20,1,600,6,180,630],["cherry-salmon",30,2,850,10,320,895],
  ["giant-eel",40,2,1800,18,650,1900],["taimen",50,3,1700,28,700,1800],
  ["sturgeon",60,4,3100,45,1250,3300],["giant-catfish",70,5,2800,70,1000,3000],
  ["bluefin",80,8,3000,120,1350,3180],["oarfish",90,12,7000,220,3500,7350],
  ["star-sovereign",99,20,9000,400,5600,9400],
];
function trip() {
  const state={run:null,gear:[],fishing:initialFishing()};
  function apply(action,at,more={},roll=()=>0) {
    return applyFishing(state,{action,...more},{requestId:id,receivedAt:at,now:at,roll},check);
  }
  const cast=()=>apply("castLine",10000);
  const pull=(at,direction,roll)=>apply("reelLine",at,{castId:id,direction},roll);
  return {state,apply,cast,pull};
}

test("bait is sold at the quoted unit price in packs of 1, 5 and 50",async()=>{
  const {createQuestRules}=require("../quest-expedition");
  const [core,catalog]=await Promise.all([import("../quest-engine/game-core.mjs"),import("../quest-engine/gear-catalog.mjs")]);
  const rules=createQuestRules(core,catalog,Error), work=trip();
  const request={action:"buyBait",requestId:id,expectedCost:5};
  assert.equal(rules.parse(request).quantity,5);
  const {baitUnit,baitPack,bait,baitBulkPack,baitBulk}=rules.prices;
  assert.deepEqual([baitUnit,baitPack,bait,baitBulkPack,baitBulk],[1,5,5,50,50]);
  for(const quantity of [1,baitPack,baitBulkPack]){
    const order=rules.parse({...request,quantity,expectedCost:quantity*baitUnit});
    const before=work.state.fishing.bait;
    assert.equal(work.apply("buyBait",0,order).payment.delta,-quantity);
    assert.equal(work.state.fishing.bait,before+quantity);
  }
  for(const quantity of [0,2,49,51,"50",null]){
    assert.throws(()=>rules.parse({...request,quantity}),/invalid-argument/);
  }
  work.state.fishing.bait=Number.MAX_SAFE_INTEGER-49;
  assert.throws(()=>work.apply("buyBait",0,{quantity:50,expectedCost:50}),/これ以上は餌を持てません/);
  assert.throws(()=>work.apply("buyBait",0,{quantity:50,expectedCost:5}),/餌の価格が変わりました/);
  assert.equal(work.state.fishing.bait,Number.MAX_SAFE_INTEGER-49);
});

test("a cast resumes at its bank, with the same catch at every bank and for an older cast",async()=>{
  const {createQuestRules}=require("../quest-expedition");
  const [core,catalog]=await Promise.all([import("../quest-engine/game-core.mjs"),import("../quest-engine/gear-catalog.mjs")]);
  const rules=createQuestRules(core,catalog,Error);
  const bankA={x:4,y:10,facing:"left"},bankB={x:10,y:14,facing:"left"};
  const request={action:"castLine",requestId:id};
  for(const shore of [null,{x:4.5,y:10,facing:"left"},{...bankA,facing:"up"},{x:3,y:10,facing:"left"},
    {x:11,y:9,facing:"up"},{x:100,y:14,facing:"left"}]) {
    assert.throws(()=>rules.parse({...request,shore}),/invalid-argument/);
  }
  const catches=[];
  for(const shore of [bankA,bankB,undefined]) {
    const order=rules.parse(shore?{...request,shore:{...shore,extra:"ignore"}}:request);
    assert.deepEqual(order,shore?{action:"castLine",shore}:{action:"castLine"});
    const state=rules.load({},false,{});
    state.fishing=initialFishing();state.fishing.xp=54000;
    const roll=limit=>limit===300000?2:limit-1;
    const context={now:10000,receivedAt:10000,requestId:id,roll};
    rules.apply(state,order,context);
    state.fishing=JSON.parse(JSON.stringify(state.fishing));
    const cast=fishingView(state.fishing,10100).cast;
    assert.deepEqual(cast.shore,shore);
    if(!shore)assert.ok(!Object.hasOwn(cast,"shore"));
    const {event}=rules.apply(state,{action:"reelLine",castId:id,direction:"left"},
      {...context,receivedAt:cast.biteAt+100});
    assert.equal(event.fish.speciesId,"star-sovereign");
    assert.equal(event.gearId,"marlin-sword");
    assert.ok(!Object.hasOwn(event.fish,"healingRank"));
    catches.push(event);
  }
  assert.deepEqual(catches[0],catches[1]);
  assert.deepEqual(catches[0],catches[2]);
});

test("each cast judges the first input once, including early, wrong and late attempts",()=>{
  for (const [time,direction,reason] of [[10500,"right","early"],[11500,"left","wrong"],[13000,"right","late"],[12550,"timeout","late"]]) {
    const {state,apply,cast,pull}=trip();cast();
    assert.equal(state.fishing.bait,2);
    assert.equal(state.fishing.cast.endsAt,12500);
    const missed=pull(time,direction).event;
    assert.equal(missed.reason,reason);
    assert.ok(!missed.journalMilestone);
    assert.throws(()=>pull(11501,"right"));assert.equal(state.fishing.xp,0);
    assert.throws(()=>apply("castLine",12499));assert.equal(state.fishing.bait,2);
  }
  const {cast,pull,state}=trip();cast();
  assert.throws(()=>pull(11000,"timeout"));
  assert.equal(pull(12620,"right",limit=>limit-1).event.type,"catch");
  assert.equal(state.fishing.xp,1);
});

test("a catch announces each species once and compares against its previous record, even after sale",()=>{
  const state={run:null,gear:[],fishing:initialFishing()};
  const casts=[
    {ticket:0,sizeRoll:8,species:"minnow",lengthMm:26,milestone:{type:"first"}},
    {ticket:52,sizeRoll:90,species:"goby",lengthMm:144,milestone:{type:"first"}},
    {ticket:0,sizeRoll:8,species:"minnow",lengthMm:26,milestone:null},
    {ticket:0,sizeRoll:7,species:"minnow",lengthMm:25,milestone:null},
    {ticket:0,sizeRoll:9,species:"minnow",lengthMm:27,milestone:{type:"record",previousLengthMm:26}},
  ];
  state.fishing.bait=casts.length;
  for(const [i,{ticket,sizeRoll,species,lengthMm,milestone}] of casts.entries()) {
    const requestId=id+i,now=10000+3000*i;
    applyFishing(state,{action:"castLine"},{requestId,now,receivedAt:now,roll:()=>0},check);
    let draw=0;
    const roll=limit=>[ticket,sizeRoll][draw++] ?? limit-1;
    const {event}=applyFishing(state,{action:"reelLine",castId:requestId,direction:"right"},
      {requestId:"pull-"+requestId,now:now+1100,receivedAt:now+1100,roll},check);
    assert.equal(event.fish.speciesId,species);
    assert.equal(event.fish.lengthMm,lengthMm);
    assert.deepEqual(event.journalMilestone,milestone);
    applyFishing(state,{action:"sellFish",fishId:event.fish.id,expectedPrice:event.fish.price},
      {requestId:"sale-"+requestId,now:now+1200,receivedAt:now+1200},check);
  }
  const expected={minnow:{count:4,maxLengthMm:27},goby:{count:1,maxLengthMm:144}};
  assert.deepEqual(fishingView(state.fishing,24000).journal,expected);
});

test("a duel interrupts only a still-open cast existing at acceptance and refunds one bait",()=>{
  const {cast,pull,state}=trip();cast();
  assert.equal(refundCast(state.fishing,9000),false);
  assert.equal(refundCast(state.fishing,11200),true);
  assert.equal(refundCast(state.fishing,11201),false);
  assert.equal(state.fishing.bait,3);
  assert.throws(()=>pull(11500,"right"));
  const finished=trip();finished.cast();finished.pull(11100,"right");
  assert.equal(refundCast(finished.state.fishing,11150),false);
  assert.equal(finished.state.fishing.fish.length,1);
  const idle=trip();idle.cast();
  assert.equal(expireCast(idle.state.fishing,12505),false);
  assert.equal(expireCast(idle.state.fishing,12900),true);
  assert.equal(idle.state.fishing.bait,2);
});

test("the fish market bounds and validates bulk selections and each reservation",async()=>{
  const {createQuestRules}=require("../quest-expedition");
  const core=await import("../quest-engine/game-core.mjs"),catalog=await import("../quest-engine/gear-catalog.mjs");
  const rules=createQuestRules(core,catalog,Error);
  const parse=(action,data)=>rules.parse({requestId:id,action,...data});
  const order={fishIds:Array.from({length:200},(_,i)=>id+i),expectedPrice:200};
  assert.equal(parse("sellFishBatch",order).fishIds.length,200);
  for(const invalid of [[],[id,id],[null],["short"],[...order.fishIds,id]]) {
    assert.throws(()=>parse("sellFishBatch",{...order,fishIds:invalid}),/invalid-argument/);
  }
  for(const price of [0,"1",1.5])assert.throws(()=>parse("sellFishBatch",{...order,expectedPrice:price}),/invalid-argument/);
  assert.throws(()=>parse("setFishReserved",{fishId:id,reserved:"false"}),/invalid-argument/);
  assert.deepEqual(parse("setFishReserved",{fishId:id,reserved:false}),{action:"setFishReserved",fishId:id,reserved:false});
});

function catchWith(xp,roll) {
  const work=trip();
  work.state.fishing.xp=xp;work.cast();
  const {event}=work.pull(11200,"right",roll);
  return {event,view:fishingView(work.state.fishing,11300),gear:work.state.gear};
}

test("a golden water cast keeps its 25 tickets on reload and across the end of the event",()=>{
  const core=require("../quest-engine/game-core.mjs");
  const {getRiverEvent}=require("../quest-engine/river-event.mjs");
  const {fishingActivityView}=require("../quest-fishing");
  const {createQuestRules}=require("../quest-expedition");
  const rules=createQuestRules(core,require("../quest-engine/gear-catalog.mjs"),Error);
  const day=Date.parse("2026-12-12T00:00:00+09:00");
  let visit;
  for(let minute=0;minute<1440 && !visit;minute++)visit=getRiverEvent(day+minute*60000);
  assert.ok(visit);
  const shores=[];
  for(let y=0;y<core.ROWS;y++)for(let x=0;x<core.COLS;x++)for(const facing of ["up","down","left","right"]) {
    const shore={x,y,facing},water=core.getFishingWater(shore);
    if(water)shores.push({shore,water});
  }
  const matches=({water})=>water.x===visit.water.x && water.y===visit.water.y;
  const here=shores.find(matches).shore,elsewhere=shores.find(entry=>!matches(entry)).shore;
  for(const [shore,receivedAt,count] of [
    [here,visit.endsAt-1,25],[elsewhere,visit.endsAt-1,1],[here,visit.startsAt-1,1],
    [here,visit.endsAt,1],[undefined,visit.startsAt,1],
  ]) {
    for(let ticket=0;ticket<100;ticket++) {
      const state=rules.load({},false,{});
      state.fishing=initialFishing();
      const context={requestId:id,receivedAt,now:receivedAt+1000,roll:limit=>limit-1};
      const castOrder=rules.parse({action:"castLine",requestId:id,shore,goldenWater:true});
      rules.apply(state,castOrder,context);
      state.fishing=structuredClone(state.fishing);
      const {cast}=fishingView(state.fishing,context.now);
      assert.equal(Boolean(cast.goldenWater),count===25);
      assert.deepEqual(fishingActivityView(state.fishing,castOrder).cast,cast);
      const order={action:"reelLine",castId:id,direction:"left"};
      const {event}=rules.apply(state,order,{...context,receivedAt:cast.biteAt,now:cast.biteAt,roll:limit=>limit===100?ticket:limit-1});
      const golden=ticket<count;
      assert.equal(Boolean(event.fish.golden),golden);
      assert.equal(event.fish.name,"ハゼ");
      assert.equal(event.xpGained,golden?5:1);
      assert.equal(state.fishing.xp,event.xpGained);
      assert.equal(state.fishing.journal.goby.count,1);
      assert.equal(state.fishing.fish.length,1);
      assert.equal(event.fish.price,1);
      assert.throws(()=>rules.apply(state,order,context));
    }
  }
});

test("a golden fish keeps its species, recipe and appraisal and stacks both mastery bonuses",()=>{
  const work=trip(),f=work.state.fishing;
  f.xp=54000;f.xpRemainder=95;
  work.state.blessings={fishing:1};
  work.state.shrinePrayer={kind:"harvest",day:"1970-01-01"};
  work.cast();
  const {event}=work.pull(11200,"right",limit=>limit===100?0:limit-1);
  assert.equal(event.fish.speciesId,"star-sovereign");
  assert.equal(event.fish.golden,true);
  assert.equal(event.fish.price,400);
  assert.equal(event.xpGained,5.35);
  assert.equal(f.xp,54006);
  assert.equal(f.xpRemainder,30);
  assert.equal(f.journal["star-sovereign"].count,1);
  assert.equal(work.apply("cookFish",12000,{fishId:id}).event.rank,"LR");
});

test("catches are raw and recipes use species rarity or the better healing rank on a legacy fish",()=>{
  const {event,view}=catchWith(54000,limit=>{
    assert.notEqual(limit,1000,"new catches no longer roll for a healing effect");
    return limit-1;
  });
  assert.ok(!Object.hasOwn(event.fish,"healingRank"));
  assert.deepEqual(view.cookingTiers.map(t=>[t.rank,t.level,t.healHp]),[
    ["R",1,6],["SR",20,15],["SSR",50,35],["LR",80,70],
  ]);
  const state=initialFishing();
  for(const [speciesId,healingRank,rank,hp] of [
    ["minnow",null,"R",6],["ayu",null,"R",6],["char",null,"SR",15],
    ["taimen",null,"SSR",35],["bluefin",null,"LR",70],["minnow","SSR","SSR",35],["bluefin","R","LR",70],
  ]) {
    const fish={id,speciesId,lengthMm:30,...(healingRank?{healingRank}:{})};
    const work=trip(),f=work.state.fishing;
    f.fish=[fish];f.best=fish;f.journal={[speciesId]:{count:1,maxLengthMm:30}};
    const quoted=fishingView(f,0).fish[0];
    assert.deepEqual([quoted.cookRank,quoted.cookHp],[rank,hp]);
    assert.ok(!Object.hasOwn(fishingView(f,0,false).fish[0],"cookRank")); // Omit recipes in walk responses.
    assert.throws(()=>work.apply("eatFish",1,{fishId:id}),/焚き火/);
    work.apply("setFishReserved",1,{fishId:id,reserved:true});
    assert.throws(()=>work.apply("cookFish",1,{fishId:id}),/取り置き/);
    work.apply("setFishReserved",1,{fishId:id,reserved:false});
    const {event:cooked,payment}=work.apply("cookFish",1,{fishId:id,rank:"LR",healHp:999});
    assert.deepEqual([cooked.type,cooked.rank,cooked.healHp],["cookFish",rank,hp]);
    assert.equal(payment,undefined);
    assert.deepEqual(f.fish,[]);assert.equal(f.meals[rank],1);
    assert.equal(f.best.id,fish.id);assert.deepEqual(f.journal,{[speciesId]:{count:1,maxLengthMm:30}});
    assert.throws(()=>work.apply("cookFish",1,{fishId:id}));
    assert.throws(()=>work.apply("sellFish",1,{fishId:id,expectedPrice:1}));
    assert.equal(f.meals[rank],1);
  }
  assert.deepEqual(fishingView(state,0).meals,{R:0,SR:0,SSR:0,LR:0});
});

test("cooked meals heal missing town or field HP once; a full, stale or battling expedition keeps the meal",async()=>{
  const {createQuestRules}=require("../quest-expedition");
  const [core,catalog]=await Promise.all([import("../quest-engine/game-core.mjs"),import("../quest-engine/gear-catalog.mjs")]);
  const rules=createQuestRules(core,catalog,Error);
  const state=rules.load({},false,{});
  state.fishing=initialFishing();
  state.fishing.meals={R:3};
  const cap=state.adventure.hp,context={requestId:id,seed:13};
  function act(action,fields={}) {
    return rules.apply(state,rules.parse({action,...fields,requestId:id}),context);
  }
  assert.throws(()=>act("eatMeal",{rank:"__proto__"}),/invalid-argument/);
  assert.throws(()=>act("cookFish",{fishId:"short"}),/invalid-argument/);
  assert.throws(()=>act("eatMeal",{rank:"R"}),/failed-precondition/);
  assert.equal(state.fishing.meals.R,3);
  state.adventure.hp=cap-3;
  assert.throws(()=>act("eatMeal",{rank:"R",runId:id,revision:0}),/failed-precondition/);
  const meal=act("eatMeal",{rank:"R",healHp:99999}).event;
  assert.deepEqual(meal,{type:"fishMeal",rank:"R",amount:3});
  assert.equal(state.adventure.hp,cap);assert.equal(state.fishing.meals.R,2);
  act("startRun");
  state.run.snapshot.hp=cap-8;
  const field=revision=>({rank:"R",runId:id,revision});
  assert.throws(()=>act("eatMeal",{rank:"R"}),/failed-precondition/);
  assert.throws(()=>act("cookFish",{fishId:id}),/failed-precondition/);
  assert.equal(act("eatMeal",field(0)).event.amount,6);
  assert.equal(state.run.snapshot.hp,cap-2);assert.equal(state.adventure.hp,cap-2);
  assert.equal(state.run.revision,1);assert.equal(state.fishing.meals.R,1);
  assert.throws(()=>act("eatMeal",field(0)),/failed-precondition/);
  state.run.snapshot.battle={kind:"slime",turn:1};
  assert.throws(()=>act("eatMeal",field(1)),/failed-precondition/);
  assert.equal(state.fishing.meals.R,1);assert.equal(state.run.revision,1);
});

test("experienced anglers can catch larger existing species while preserving the early unlocks",()=>{
  const rare=limit=>limit-1;
  const small=catchWith(0,rare),large=catchWith(800,rare);
  assert.equal(small.event.fish.speciesId,"goby");assert.equal(large.event.fish.speciesId,"marlin");
  assert.ok(large.event.fish.lengthMm>small.event.fish.lengthMm);
  const minnowMax=()=>{let i=0;return limit=>i++===0?0:limit-1;};
  assert.ok(catchWith(800,minnowMax()).event.fish.lengthMm>catchWith(0,minnowMax()).event.fish.lengthMm);
  assert.equal(catchWith(4,rare).view.level,2);
});

test("only two shield tickets and one sword ticket win on a single 300000-way equipment roll",()=>{
  for(const xp of [19,20,149,150,54000]) {
    for(const ticket of [0,1,2,3,150000,299999]) {
      let equipmentRolls=0;
      const {event,gear}=catchWith(xp,limit=>{
        if(limit===300000){equipmentRolls++;return ticket;}
        return limit-1;
      });
      assert.equal(equipmentRolls,xp>=20?1:0);
      const expected=xp>=20 && ticket<2?"pearl-shield":xp>=150 && ticket===2?"marlin-sword":null;
      assert.equal(event.gearId,expected);
      assert.deepEqual(gear.map(item=>item.gearId),expected?[expected]:[]);
    }
  }
  const work=trip();work.state.fishing.xp=54000;work.cast();
  const miss=work.pull(11200,"left",()=>assert.fail("a missed catch drew a prize"));
  assert.equal(miss.event.type,"miss");assert.deepEqual(work.state.gear,[]);
});

test("the shared pool still unlocks an attainable, appraised trophy at each original tier",()=>{
  const state=initialFishing(),guide=fishingView(state,10000).speciesGuide;
  assert.equal(guide.length,24);
  assert.equal(new Set(guide.map(row=>row.speciesId)).size,24);
  let nextXp=0;
  for(const [speciesId,level,basePrice,trophyMm,trophyPrice,minMm,maxMm] of tierFish) {
    let view=fishingView({...state,xp:nextXp},10000);
    while(view.level<level) {
      nextXp=view.nextLevelXp;view=fishingView({...state,xp:nextXp},10000);
    }
    const row=guide.find(fish=>fish.speciesId===speciesId);
    assert.ok(row?.name, speciesId);
    assert.deepEqual([row.level,row.basePrice,row.trophyMm,row.trophyPrice],[level,basePrice,trophyMm,trophyPrice]);
    // The last weighted slot selects the newly unlocked species. Its first
    // ticket remains valid at 99 because later tiers append their fish.
    let first=true,oldWeight=0;
    const previous=catchWith(nextXp-1,limit=>{
      if(first){oldWeight=limit;first=false;}
      return limit-1;
    });
    assert.notEqual(previous.event.fish.speciesId,speciesId);
    const before=new Set();
    for(let pick=0;pick<oldWeight;pick++) {
      first=true;
      const {event}=catchWith(nextXp-1,limit=>{
        if(first){first=false;return pick;}
        return limit-1;
      });
      before.add(event.fish.speciesId);
    }
    assert.deepEqual(before,new Set(guide.filter(fish=>fish.level<level && fish.exclusiveSpot===undefined).map(fish=>fish.speciesId)));
    for(const xp of [nextXp,54000]) {
      for(const large of [false,true]) {
        first=true;
        const {event}=catchWith(xp,limit=>{
          if(first){first=false;assert.ok(oldWeight<limit);return oldWeight;}
          return large?limit-1:0;
        });
        assert.equal(event.fish.speciesId,speciesId);
        assert.ok(event.fish.lengthMm>0 && Number.isSafeInteger(event.fish.lengthMm));
        if(!large)assert.equal(event.fish.lengthMm,minMm);
        else if(xp===nextXp)assert.equal(event.fish.lengthMm,maxMm);
        else assert.ok(event.fish.lengthMm>maxMm && event.fish.lengthMm<=maxMm*1.24);
        assert.equal(event.fish.lengthMm>=trophyMm,large);
        assert.equal(event.fish.price,large?trophyPrice:basePrice);
      }
    }
  }
});

// Enumerate the actual server draw so even a single misplaced ticket fails.
function catchPool(spot,xp,specialBait) {
  const pool=new Map();
  let total;
  for(let ticket=0;ticket<(total ?? 1);ticket++) {
    const {state,apply,pull}=trip();
    state.fishing.xp=xp;
    if(specialBait)state.fishing.tackle={bait:{[specialBait]:1}};
    apply("castLine",10000,{spot,specialBait});
    let first=true;
    const {event}=pull(11200,"right",limit=>{
      if(!first)return 0;
      first=false;total=limit;return ticket;
    });
    const fish=state.fishing.cast?.fight?.fish ?? event.fish;
    pool.set(fish.speciesId,(pool.get(fish.speciesId) ?? 0)+1);
  }
  return pool;
}

test("habitat tickets only replace minnow and goby, including with rare bait",()=>{
  const guide=fishingView(initialFishing(),0).speciesGuide;
  const shared=guide.filter(f=>f.exclusiveSpot===undefined).map(f=>f.speciesId);
  assert.equal(shared.length,16);
  for(const bait of [undefined,"rare"]){
    const multiplier=bait?2:1;
    for(const spot of [undefined,0])assert.deepEqual([...catchPool(spot,54000,bait).keys()],shared);
    for(const [spot,base,extra] of [
      [1,215,{koi:16,arowana:10,arapaima:4,"moon-ray":2}],
      [2,264,{"pale-chub":16,sculpin:10,dorado:8,"storm-flyer":4}],
    ]){
      const pool=catchPool(spot,54000,bait);
      assert.deepEqual(new Set(pool.keys()),new Set([...shared,...Object.keys(extra)]));
      assert.equal([...pool.values()].reduce((a,b)=>a+b),94+(base-94)*multiplier);
      for(const [speciesId,tickets] of Object.entries(extra))assert.equal(pool.get(speciesId),tickets*multiplier);
      assert.equal(pool.get("star-sovereign"),(spot===1?2:4)*multiplier);
    }
  }
});

test("each exclusive fish unlocks at its own spot and can be landed, recorded, cooked or sold",()=>{
  const {landingOrder}=require("./quest-landing-fixture");
  const guide=fishingView(initialFishing(),0).speciesGuide;
  const entries=guide.filter(f=>f.exclusiveSpot!==undefined);
  assert.deepEqual(entries.map(f=>f.level),[5,7,15,25,45,55,75,85]);
  let xp=0;
  for(const {speciesId,level,exclusiveSpot:spot,name,trophyPrice,trophyMm} of entries){
    let view=fishingView({...initialFishing(),xp},0);
    while(view.level<level){
      xp=view.nextLevelXp;
      view=fishingView({...initialFishing(),xp},0);
    }
    assert.ok(!catchPool(spot,xp-1,"rare").has(speciesId));
    for(const action of ["cookFish","sellFish"]){
      const {state,apply,pull}=trip(), f=state.fishing;
      f.xp=xp;
      apply("castLine",10000,{spot});
      // The last ticket at exactly the unlock level is the newly available fish.
      assert.equal(pull(11200,"right",n=>n-1).event.type,"hook");
      const cast=fishingView(f,11200).cast;
      const order=landingOrder(cast),at=11200+order.elapsedMs;
      const {event}=apply("landFish",at,order,n=>n-1);
      assert.equal(event.fish.speciesId,speciesId);
      assert.equal(event.fish.name,name);
      assert.ok(event.fish.lengthMm>=trophyMm);
      assert.equal(event.fish.price,trophyPrice);
      const result=apply(action,at+1,{fishId:id,expectedPrice:trophyPrice});
      if(action==="sellFish")assert.equal(result.payment.delta,trophyPrice);
      else assert.equal(result.event.rank,level>=80?"LR":level>=50?"SSR":level>=20?"SR":"R");
      assert.deepEqual(f.fish,[]);
      assert.deepEqual(f.journal[speciesId],{count:1,maxLengthMm:event.fish.lengthMm});
    }
  }
});

test("saved lifetime catches determine every level boundary up to 99 after 90 days at 600 catches a day",()=>{
  const saved=initialFishing();
  const view=xp=>fishingView({...saved,xp},9000);
  const oldThresholds=[0,5,20,60,150,350,800];
  let start=0,previousCost=0;
  for(let level=1;level<=99;level++) {
    const current=view(start);
    assert.equal(current.maxLevel,99);
    assert.equal(current.level,level);
    assert.equal(current.levelStartXp,start);
    if(level<=oldThresholds.length)assert.equal(start,oldThresholds[level-1]);
    if(level===99) {
      assert.equal(start,90*600);
      assert.equal(current.nextLevelXp,null);
      break;
    }
    const next=current.nextLevelXp;
    const cost=next-start;
    assert.ok(Number.isSafeInteger(cost) && cost>0);
    if(level>=7)assert.ok(cost>=previousCost,"later levels require at least as many catches per level");
    const justBefore=view(next-1);
    assert.equal(justBefore.level,level);
    assert.equal(justBefore.xp,next-1);
    assert.equal(justBefore.levelStartXp,start);
    assert.equal(justBefore.nextLevelXp,next);
    previousCost=cost;start=next;
  }
  const veteran=view(60000);
  assert.equal(veteran.level,99);
  assert.equal(veteran.xp,60000);
  assert.equal(veteran.levelStartXp,54000);
  assert.equal(veteran.nextLevelXp,null);
});

test("only a confirmed catch advances level 98 to 99, and fish can still be caught and sold after the cap",()=>{
  const missed=trip();
  missed.state.fishing.xp=53999;missed.cast();
  assert.equal(missed.pull(11100,"left").event.type,"miss");
  assert.equal(fishingView(missed.state.fishing,12000).level,98);
  assert.equal(missed.state.fishing.xp,53999);
  for(const [xp,speciesId,price] of [[53999,"oarfish",220],[54000,"star-sovereign",400]]) {
    const work=trip(),saved=work.state.fishing;
    saved.xp=xp;work.cast();
    const {fish}=work.pull(11100,"right",limit=>limit-1).event;
    assert.throws(()=>work.pull(11110,"right"));
    const view=fishingView(saved,12000);
    assert.equal(view.level,99);
    assert.equal(view.xp,xp+1);
    assert.equal(view.nextLevelXp,null);
    assert.equal(fish.speciesId,speciesId);
    assert.equal(fish.price,price);
    assert.equal(work.apply("sellFish",12500,{fishId:fish.id,expectedPrice:price}).payment.delta,price);
    assert.equal(work.apply("buyBait",13000,{quantity:1,expectedCost:1}).payment.delta,-1);
    assert.equal(saved.xp,xp+1);
    assert.equal(saved.best.lengthMm,fish.lengthMm);
  }
});

test("all six existing species retain their old level 7 maximum length and grow within a bounded range by level 99",()=>{
  const species=[
    ["minnow",0,69],["goby",52,277],["perch",94,1044],["bream",108,1156],
    ["amberjack",118,1524],["marlin",125,3488],
  ];
  function largestAt(xp,selection) {
    const work=trip();work.state.fishing.xp=xp;work.cast();
    let first=true;
    return work.pull(11100,"right",limit=>{
      if(first){first=false;return selection;}
      return limit-1;
    }).event.fish;
  }
  for(const [name,selection,oldMax] of species) {
    const legacy=largestAt(800,selection),middle=largestAt(27000,selection),expert=largestAt(54000,selection);
    assert.equal(legacy.speciesId,name);assert.equal(expert.speciesId,name);
    assert.equal(legacy.lengthMm,oldMax);
    assert.ok(middle.lengthMm>legacy.lengthMm && expert.lengthMm>middle.lengthMm);
    assert.ok(expert.lengthMm<=Math.ceil(oldMax*1.25));
  }
});

test("shop prices have fixed millimetre boundaries regardless of level or a fish's old price",()=>{
  const fixtures=[["perch",900,1,2],["bream",980,1,3],["amberjack",1300,1,5],["marlin",2500,3,12],
    ...tierFish.map(([id,,base,threshold,trophy])=>[id,threshold,base,trophy])];
  for(const [speciesId,limit,base,large] of fixtures) {
    for(const [lengthMm,price] of [[limit-1,base],[limit,large],[limit+1,large]]) {
      for(const xp of [5,800]) {
        const work=trip(),saved={id,speciesId,lengthMm,price:99};
        const f=work.state.fishing;
        f.xp=xp;f.fish.push(saved);f.best=saved;
        assert.equal(fishingView(f,9000).fish[0].price,price);
        assert.throws(()=>work.apply("sellFish",9000,{fishId:id,expectedPrice:99}));
        assert.equal(f.fish[0],saved);
        assert.equal(work.apply("sellFish",9001,{fishId:id,expectedPrice:price}).payment.delta,price);
        assert.equal(fishingView(f,9002).best.price,price);
      }
    }
  }
});

test("even the largest fish in levels 1–4 covers one bait; level 5 first opens trophy sizes",()=>{
  const picks=[0,52,94,108,118]; // First spot in each species' selection interval.
  for(const [xp,largestPrices] of [[0,[1,1]],[5,[1,1,1]],[20,[1,1,1,1]],[149,[1,1,1,1,1]],[150,[1,1,2,3,5]]]) {
    for(const [index,expected] of largestPrices.entries()) {
      const work=trip();work.state.fishing.xp=xp;work.cast();
      let rolls=0;
      const fish=work.pull(11200,"right",limit=>rolls++===0?picks[index]:limit-1).event.fish;
      assert.equal(fish.price,expected);
    }
  }
});

test("post-wipe fishing loot survives the one paid or earned restart kit and reenters the dungeon",async()=>{
  const {createQuestRules}=require("../quest-expedition");
  const [core,catalog]=await Promise.all([import("../quest-engine/game-core.mjs"),import("../quest-engine/gear-catalog.mjs")]);
  const rules=createQuestRules(core,catalog,Error);
  for(const paid of [true,false]) {
    const state=rules.load({},false,{});
    const lossId="lost-expedition-for-fishing";
    state.gear=[];state.equipped={weapon:null,shield:null};state.recovery={work:0,lossId};
    state.fishing=initialFishing();state.fishing.xp=20;
    const context={requestId:id,receivedAt:10000,now:10000,roll:()=>0,balance:paid?10:0,seed:103};
    rules.apply(state,{action:"castLine"},context);
    const catchEvent=rules.apply(state,{action:"reelLine",castId:id,direction:"right"},{...context,receivedAt:11200}).event;
    assert.equal(catchEvent.gearId,"pearl-shield");
    const pearl=state.gear[0];
    assert.throws(()=>rules.apply(state,{action:"sellGear",itemId:pearl.id,expectedPrice:15},context));
    assert.throws(()=>rules.apply(state,{action:"startRun"},context));
    if (paid) {
      assert.equal(rules.apply(state,{action:"buyKit",lossId},context).payment.delta,-10);
    } else {
      for(const step of [1,2,3])rules.apply(state,{action:"help",lossId,step},context);
    }
    assert.deepEqual(state.gear.map(it=>it.gearId),["pearl-shield","wood-sword","wood-shield"]);
    assert.equal(state.recovery,null);
    assert.throws(()=>rules.apply(state,{action:paid?"buyKit":"help",lossId,step:3},context));
    rules.apply(state,{action:"equipGear",itemId:pearl.id},context);
    rules.apply(state,{action:"startRun"},context);
    assert.ok(state.run);assert.equal(state.equipped.shield,pearl.id);
  }
});
