"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const {randomUUID}=require("node:crypto");
const {parseLake,applyLake,validLakeCast,validLakeFish,validLakeSpecies,catForm}=require("../quest-lake");
const {convertProgress,progressView}=require("../quest-fishing-progress");
const {species,catLevel,regions,forecast,reward,value}=require("../quest-lake-species");
const {landed,rods}=require("../quest-lake-fight");
const {initialFishing}=require("../quest-fishing");
const {invalidReason}=require("../quest-fishing-save");

const root=path.resolve(__dirname,"../../tools/mizukagami");
const script=file=>readFileSync(path.join(root,"shallows",file+".js"),"utf8");
const inert=()=>{};
const element={querySelector:()=>element,dataset:{},style:{},removeAttribute:inert};
const web={document:{getElementById:()=>element},createDragonSpray:()=>({clear:inert})};
web.window=web;
web.lakeSky=require("../quest-lake-sky");
vm.createContext(web);
for(const file of ["species","fishing-levels","fishing-calendar","growth","fish-fight","dragon-line"]){
  vm.runInContext(script(file),web,{filename:file+".js"});
}

const fixture=(xp=801,exp=0)=>{
  const progressV2=convertProgress(xp,{remainder:0,catches:xp});
  const lake={away:true,boat:true,companion:{coatId:4,name:"ミケ",exp,selectedForm:catForm(exp),auto:true},
    rod:"bamboo",upgrades:{},coins:0,baits:{}};
  const fishing={...initialFishing(),schemaVersion:2,xp,progressV2,lake,
    journal:xp?{minnow:{maxLengthMm:31,count:xp}}:{}};
  const gear=[{id:"first-wood-sword",gearId:"wood-sword",level:0},{id:"first-wood-shield",gearId:"wood-shield",level:0}];
  return {equipmentVersion:1,gear,equipped:{weapon:gear[0].id,shield:gear[1].id},fishing,sequence:0,run:null};
};
const parse=data=>parseLake(data,()=>{throw Error("invalid");});
const cast={action:"castLake",habitat:"灯りの浅瀬",kind:"boat",season:1,time:1,weather:0,bait:0,target:8};
const dragon={...cast,habitat:"竜の淵",target:5};
const opposite=c=>c.direction==="left"?"right":"left";
function play(state,data,at=1000,roll=n=>n-1){
  // Replay a fixed set of historical skies independent of today's date.
  const context={requestId:randomUUID(),now:at,receivedAt:at,roll,
    skyAt:()=>({season:data.season,time:data.time,weather:data.weather,run:6})};
  const {event}=applyLake(state,parse(data),context,(ok,message)=>{if(!ok)throw Error(message);});
  return event;
}
function deny(state,data,pattern){
  const before=structuredClone(state);
  assert.throws(()=>play(state,data),pattern);
  assert.deepEqual(state,before,"rejected input changed the inventory");
}
function begin(state,data=cast,at=1000,roll){
  const e=play(state,data,at,roll);
  const c=state.fishing.lake.cast;
  assert.equal(e.type,"lakeCast");
  assert.equal(c.id,e.castId);
  assert.equal(validLakeCast(c),true);
  return c;
}
function finish(state,trace=[],elapsed=40000,direction){
  const c=state.fishing.lake.cast;
  return play(state,{action:"reelLake",castId:c.id,direction:direction??opposite(c),trace},c.startedAt+elapsed);
}
function small(state){
  begin(state);
  const event=finish(state);
  assert.equal(event.type,"lakeCatch");
  assert.ok(validLakeFish(event.fish));
  return event.fish;
}

// Exercise the unmodified browser mechanics. The tests supply only a simple
// player policy and the input samples which cross the actual callable boundary.
function traceFor(c,{rescue=false,dt=1/60}={}){
  const {power,strength}=rods[c.rod];
  const rod={power:power+c.rodLevel*5,strength:strength+c.rodLevel*5};
  const trace=[];
  let retried=false;
  if(c.species===5){
    const line={rod,support:c.support,legend:true,progress:c.catLevel>=5?.20:.04,stage:"fight"};
    const duel=web.createDragonLine(null,null,{cue:inert},null,line,null,{changes:{addEventListener:inert}});
    duel.enter("casting");
    while(line.progress<1&&trace.length<13000){
      const hold=!line.rush||rescue&&!retried;
      trace.push(hold?dt:-dt);
      if(!duel.fight(dt,hold,c.catLevel)){
        assert.ok(rescue&&!retried);
        duel.rescue();retried=true;
      }
    }
    assert.equal(line.progress,1);
    return trace;
  }
  const duel=web.createFishFight({species:c.species,cm:c.lengthMm/10,seed:c.seed},rod,c.catLevel,c.support);
  while(duel.mode!=="done"&&trace.length<13000){
    const hold=!duel.rush||rescue&&!retried;
    trace.push(hold?dt:-dt);
    duel.step(dt,hold);
    if(duel.mode==="loose"||duel.mode==="snap"){
      assert.ok(rescue&&!retried);
      duel.rescue();retried=true;
    }
  }
  assert.equal(duel.mode,"done");
  return trace;
}

test("catalogue, unlocks, forecasts, rarity, rewards and cat growth match the nominated designs",()=>{
  const rows=readFileSync(path.join(root,"design/phase-1/species.csv"),"utf8").trim().split(/\r?\n/).slice(17);
  assert.equal(rows.length,species.length);
  for(const t of species){
    const [,speciesId,index,name,level]=rows[t.id].split(",");
    assert.ok(validLakeSpecies(speciesId));
    assert.deepEqual([t.speciesId,t.id,t.name,t.level],[speciesId,Number(index),name,Number(level)]);
    assert.equal(t.level,web.lakeProgress.fishLevels[t.id]);
    if(t.id===5)continue;
    const f=web.lakeSpecies[t.id];
    assert.deepEqual([t.name,t.lo,t.hi,t.body,t.school],[f.name,f.lo,f.hi,f.body,f.school]);
    if(t.rare)assert.deepEqual([t.season,t.time,t.weather,t.bait],[f.season,f.time,f.weather,f.bait]);
    for(let mm=t.lo*10;mm<=t.hi*10;mm++){
      const record={species:t.id,cm:mm/10};
      assert.equal(reward(t.id,mm),web.lakeProgress.reward(record));
      assert.equal(value(t.id,mm),Math.round((10+1.2*record.cm)*(f.rare?3:t.id>=6?1.25:1)));
      assert.equal(t.exp+Math.min(5,Math.floor(mm/100)),web.kittenGrowth.preview(0,record).gain);
    }
  }
  assert.equal(validLakeSpecies("minnow"),false);
  for(let exp=0;exp<=3000;exp++){
    const view=web.kittenGrowth.progress(exp);
    assert.equal(catLevel(exp),view.level);
    assert.equal(catForm(exp),view.form);
  }
  for(const region of regions.keys())for(const level of [1,3,5,12,18,30,50,75,99]){
    const unlocked=i=>level>=web.lakeProgress.fishLevels[i];
    for(let k=0;k<80;k++){
      const climate={season:k%4,time:(k>>2)%4,weather:k>>4,bait:k%5,run:k+level};
      const live=web.lakeFishery.forecast(regions[region],climate,unlocked);
      assert.deepEqual(forecast(region,climate,unlocked),Array.from(live.ids));
    }
  }
});

test("all nine regions accept browser fights, consume rare bait once and retain journal records",()=>{
  const state=fixture(54000,2856),f=state.fishing;
  f.lake.rod="master";f.lake.upgrades.master=3;
  f.lake.baits={flower:20,shrimp:20,silver:20,glow:20};
  for(const t of species.slice(6)){
    const habitat=regions[t.region];
    const climate=t.rare?{season:t.season,time:t.time,weather:t.weather,bait:t.bait}:{};
    const c=begin(state,{...cast,habitat,...climate,target:t.id});
    const trace=traceFor(c,{dt:t.school?.016:.037});
    const result=finish(state,trace);
    assert.equal(result.type,"lakeCatch",t.name);
    assert.equal(result.fish.speciesId,t.speciesId);
    assert.equal(result.fish.name,t.name);
    assert.equal(result.fish.lengthMm,t.hi*10);
    assert.equal(result.fish.habitatId,habitat);
    assert.equal(result.fish.seed,c.seed);
    assert.equal(result.fish.price,value(t.id,c.lengthMm));
    assert.deepEqual(f.journal[t.speciesId],{species:t.id,count:1,maxLengthMm:c.lengthMm});
    assert.equal(invalidReason(state),null);
    deny(state,{action:"reelLake",castId:c.id,direction:opposite(c),trace});
  }
  assert.equal(f.fish.length,27);
  assert.equal(progressView(f).lifetimeCatches,54027);
  assert.equal(progressView(f).xp,20000);
  assert.equal(Object.values(f.lake.baits).reduce((n,v)=>n+v,0),71);
});

test("unlocked fish alone are not enough: reject forged choices, conditions, bait and extra fields",()=>{
  const starter=fixture(0);
  deny(starter,dragon);
  deny(starter,{...cast,target:9});
  deny(starter,{...cast,bait:3});
  deny(starter,{...cast,target:22});
  deny(starter,{...cast,kind:"dragon"});
  deny(starter,{...cast,habitat:"水鏡の大水域"});
  deny(starter,{...cast,time:4});
  deny(starter,{...cast,weather:3});
  const state=fixture(54000),visitor={...cast,target:25,time:3,bait:4};
  deny(state,{...dragon,kind:"pier"});
  deny(state,{...dragon,habitat:"大渦"});
  state.fishing.lake.baits.glow=1;
  deny(state,{...visitor,weather:1});
  deny(state,{...visitor,time:1});
  deny(state,{...visitor,bait:0});
  deny(state,{...visitor,habitat:"白砂の浜"});
  const c=begin(state,visitor);
  assert.equal(state.fishing.lake.baits.glow,0);
  deny(state,cast);
  deny(state,{action:"equipRod",rod:"oak"});
  const reel={action:"reelLake",castId:c.id,direction:opposite(c)};
  for(const extra of ["gearId","coins","fish","rank","xp","seed","caughtAt","cost","success","duration"]){
    deny(state,{...cast,[extra]:77},/invalid/);
    deny(state,{...reel,[extra]:77},/invalid/);
  }
  for(const trace of [new Array(16001).fill(.016),[0],[.5],[-.5],[NaN],[Infinity],[".03"],{},null]){
    deny(state,{...reel,trace},/invalid/);
  }
  deny(state,{...reel,castId:randomUUID()});
  assert.equal(finish(state,[],30,"miss").type,"lakeMiss");
  assert.equal(state.fishing.lake.baits.glow,0);
  deny(state,visitor);
});

test("common species, fishing and companion skills use the real equipment snapshot",()=>{
  const state=fixture(22981,1500);
  state.gear=[{id:"one",gearId:"marlin-sword",level:3},{id:"two",gearId:"pearl-shield",level:2}];
  state.equipped={weapon:"one",shield:"two"};
  const expected=web.lakeProgress.bonus({weapon:{id:"marlin-sword",level:3},shield:{id:"pearl-shield",level:2}});
  const tickets=[0,12,44,62,87];
  for(const i of tickets.keys()){
    const draw=[99,tickets[i],99,99];
    const c=begin(state,{...cast,target:null},1000,n=>draw.shift()??n-1);
    // A ticket below 32 in the second draw would choose a local resident.
    assert.equal(c.species,i);
    assert.equal(c.speciesId,species[i].speciesId);
    assert.equal(c.weaponId,state.equipped.weapon);
    assert.equal(c.shieldId,state.equipped.shield);
    assert.deepEqual(c.support,{...expected});
    const event=finish(state,traceFor(c));
    assert.equal(event.type,"lakeCatch");
    assert.equal(event.exp,web.lakeProgress.reward({species:i,cm:c.lengthMm/10}));
  }
  const current=progressView(state.fishing);
  assert.equal(current.lifetimeCatches,22986);
  const draw=[99,12,99,0];
  const rare=begin(state,{...cast,target:null},1000,n=>draw.shift()??n-1);
  assert.equal(rare.goldenBonus,true);
  assert.equal(rare.species,4);
  assert.equal(finish(state,traceFor(rare)).type,"lakeCatch");
  const noSupport=fixture(22981,0);
  const another=[99,12,99,0];
  assert.equal(begin(noSupport,{...cast,target:null},1000,n=>another.shift()??n-1).species,1);
});

test("dragon follows the three real runs without bag, resale, meal or record effects",()=>{
  const state=fixture(47743,1000),f=state.fishing;
  state.gear[0]={id:state.equipped.weapon,gearId:"star-ring",level:3,abilities:[{id:"dragonBane",value:45}]};
  f.lake.rod="dragon";
  const best={...small(state)};
  for(const dt of [.016,.042]){
    const c=begin(state,dragon);
    assert.equal(c.support.dragon,10);
    assert.equal(c.lengthMm,22000);
    const trace=traceFor(c,{dt});
    assert.ok(!landed(c,trace.map(Math.abs)),"holding the reel must break the line");
    assert.ok(!landed(c,trace.slice(0,-1)),"final reeling step missing");
    const result=finish(state,trace);
    assert.equal(result.type,"lakeLegend");
    assert.equal(result.exp,70);
    assert.equal(result.legend.id,c.id);
    assert.equal(result.legend.lengthMm,22000);
    assert.equal(result.legend.seconds,Math.round(trace.length*dt*10)/10);
    assert.equal(f.lake.legend.id,c.id);
    assert.equal(f.fish.length,1);
    assert.deepEqual(f.best,best);
    deny(state,{action:"feedCat",shared:true,fishId:c.id});
    deny(state,{action:"sellLakeFish",fishIds:[c.id],expectedPrice:5000});
    assert.equal(invalidReason(state),null);
  }
  assert.equal(f.lake.legendCount,2);
  assert.equal(f.journal["lake-leviathan"].count,2);
  assert.equal(progressView(f).lifetimeCatches,47746);
});

test("a single Lv.99 rescue is replayed for an ordinary rush or dragon",()=>{
  for(const request of [dragon,{...cast,habitat:"大渦",target:21}]){
    const state=fixture(54000,3000);
    const c=begin(state,request);
    const trace=traceFor(c,{rescue:true});
    assert.ok(landed(c,trace));
    assert.ok(!landed({...c,catLevel:98},trace));
    assert.ok(!landed(c,trace.map(Math.abs)));
    assert.equal(finish(state,trace).type,c.species===5?"lakeLegend":"lakeCatch");
  }
});

test("fast forwarding, the wrong hook, abandoned line, missing input and expiration never grant rewards",()=>{
  const state=fixture(22981),f=state.fishing;
  const heavy={...cast,habitat:"大渦",target:21};
  for(const expected of ["early","wrong","late","escaped","released"]){
    const c=begin(state,heavy);
    const trace=traceFor(c);
    const event=expected==="early"?finish(state,trace,2000):
      expected==="wrong"?finish(state,trace,40000,c.direction):
      expected==="late"?finish(state,trace,180001):
      expected==="released"?finish(state,[],1,"miss"):finish(state,[]);
    assert.deepEqual(event,{type:"lakeMiss",reason:expected});
    assert.equal(f.lake.cast,undefined);
    assert.equal(f.xp,22981);
    assert.equal(f.fish.length,0);
    assert.deepEqual(f.journal,{minnow:{maxLengthMm:31,count:22981}});
  }
  f.lake.baits.silver=2;
  const first=begin(state,{...heavy,bait:3});
  const second=begin(state,{...heavy,bait:3},first.endsAt+1);
  assert.notEqual(first.id,second.id);
  assert.equal(f.lake.baits.silver,0);
  deny(state,{action:"reelLake",castId:first.id,direction:"miss"});
  assert.equal(f.lake.cast.id,second.id);
});

test("paid bait, locked rods, stale upgrade quotes and overflows cannot create money",()=>{
  const state=fixture(0),lake=state.fishing.lake;
  const buy={action:"buyLakeBait",bait:4,quantity:1,expectedCost:18};
  deny(state,buy);
  lake.coins=100000;
  deny(state,{...buy,expectedCost:1});
  deny(state,{...buy,bait:0});
  deny(state,{...buy,quantity:1.2});
  play(state,{...buy,quantity:999,expectedCost:17982});
  assert.equal(lake.baits.glow,999);
  assert.equal(lake.coins,82018);
  deny(state,buy);
  const improve={action:"upgradeRod",rod:"bamboo",level:0,expectedCost:6};
  deny(state,{...improve,rod:"oak",expectedCost:9});
  deny(state,{action:"equipRod",rod:"oak"});
  for(const rod of ["toString","__proto__","prototype","silver",null,["oak"]])deny(state,{action:"equipRod",rod});
  play(state,improve);
  assert.equal(lake.coins,82012);
  deny(state,improve);
  const max=fixture(54000);
  max.fishing.lake.coins=1000;
  for(const [rod,{cost}] of Object.entries(rods)){
    play(max,{action:"equipRod",rod});
    for(let level=0;level<3;level++)play(max,{...improve,rod,level,expectedCost:cost*(level+1)});
    assert.equal(max.fishing.lake.upgrades[rod],3);
    deny(max,{...improve,rod,level:3,expectedCost:cost*4});
  }
  assert.equal(max.fishing.lake.coins,622);
});

test("sales are atomic and earned G cannot include a river catch or displayed fish",()=>{
  const state=fixture(),f=state.fishing,lake=f.lake;
  const a=small(state),b=small(state),best={...f.best};
  const river={id:randomUUID(),speciesId:"minnow",name:"メダカ",lengthMm:40,price:1};
  f.fish.push(river);
  const sale={action:"sellLakeFish",fishIds:[a.id,b.id],expectedPrice:a.price+b.price};
  deny(state,{...sale,fishIds:[a.id,a.id]});
  deny(state,{...sale,fishIds:[a.id,river.id],expectedPrice:a.price+1});
  deny(state,{...sale,expectedPrice:1});
  deny(state,{action:"feedCat",fishId:river.id,shared:false});
  const move={action:"moveLakeFish",fishId:a.id,source:"bag",destination:"tank"};
  play(state,move);
  assert.deepEqual(f.best,best);
  deny(state,move);
  deny(state,sale);
  deny(state,{action:"feedCat",fishId:a.id,shared:true});
  play(state,{...move,source:"tank",destination:"bag"});
  lake.coins=Number.MAX_SAFE_INTEGER;
  deny(state,sale);
  lake.away=false;
  lake.coins=0;
  deny(state,cast);
  deny(state,{action:"feedCat",shared:true,fishId:b.id});
  const event=play(state,sale);
  assert.equal(event.price,sale.expectedPrice);
  assert.equal(lake.coins,event.price);
  assert.deepEqual(f.fish,[river]);
  assert.equal(progressView(f).lifetimeCatches,803);
  assert.equal(f.journal[a.speciesId].count,2);
  deny(state,sale);
});

test("tank limits, source checks and the active cast's last bag slot protect each individual",()=>{
  const state=fixture(),f=state.fishing;
  const sample=small(state);
  const move={action:"moveLakeFish",fishId:sample.id,source:"bag",destination:"tank"};
  for(const [destination,max] of Object.entries({tank:6,gallery0:12,gallery1:6,gallery2:6})){
    for(let i=0;i<max;i++){
      const fish={...sample,id:randomUUID()};
      f.fish.push(fish);
      play(state,{...move,destination,fishId:fish.id});
    }
    deny(state,{...move,destination});
  }
  deny(state,{...move,destination:"pond"});
  deny(state,{...move,source:"tank",destination:"bag"});
  const fromTank={...move,source:"tank",destination:"bag",fishId:f.fish[1].id};
  for(let i=1;i<199;i++)f.fish.push({...sample,id:randomUUID()});
  begin(state);
  deny(state,fromTank);
  assert.equal(finish(state).type,"lakeCatch");
  deny(state,fromTank);
  deny(state,cast);
  play(state,{action:"feedCat",shared:true,fishId:sample.id});
  play(state,fromTank);
  assert.equal(f.fish.filter(x=>x.location==="bag").length,200);
});

test("feeding uses one fish, unlocks looks, remembers a chosen form and permits sharing at cap",()=>{
  const state=fixture(801,web.kittenGrowth.threshold(10)-1),f=state.fishing,lake=f.lake,cat=lake.companion;
  const eat=(fish,shared=false)=>({action:"feedCat",fishId:fish.id,shared});
  const first=small(state);
  const growth=web.kittenGrowth.preview(cat.exp,{species:first.species,cm:first.lengthMm/10});
  deny(state,{...eat(first),exp:3000});
  assert.equal(play(state,eat(first)).gain,growth.gain);
  assert.equal(cat.exp,growth.after.exp);
  assert.equal(cat.selectedForm,1);
  deny(state,eat(first));
  cat.exp=web.kittenGrowth.threshold(30)-1;
  cat.auto=false;
  cat.selectedForm=0;
  play(state,eat(small(state),true));
  assert.equal(catForm(cat.exp),2);
  assert.equal(cat.selectedForm,0);
  cat.exp=2999;
  assert.equal(play(state,eat(small(state))).gain,1);
  const final=small(state);
  deny(state,eat(final));
  const meal=play(state,eat(final,true));
  assert.equal(meal.gain,0);
  assert.equal(cat.exp,3000);
  assert.equal(lake.meals,4);
  assert.equal(f.fish.length,0);
  assert.equal(progressView(f).lifetimeCatches,805);
  assert.equal(invalidReason(state),null);
});

test("only valid stored lake specimens are spendable, and only valid casts can settle",()=>{
  const state=fixture(),f=state.fishing;
  const fish=small(state);
  for(const patch of [{speciesId:"minnow"},{species:5},{name:"メダカ"},{origin:"river-v1"},
    {ruleset:"river-v2"},{lengthMm:22000},{seed:-1},{location:"gallery9"},{price:99999},
    {gearId:"star-ring"},{healingRank:"EX"},{habitatId:"大渦"},{capturedAt:1,caughtAt:null}]){
    const changed={...fish,...patch};
    assert.equal(validLakeFish(changed),false);
    f.fish[0]=changed;
    deny(state,{action:"sellLakeFish",fishIds:[fish.id],expectedPrice:fish.price});
  }
  f.fish[0]=fish;
  const c=begin(state);
  for(const patch of [{id:""},{species:99},{support:null},{support:{...c.support,reel:99}},
    {rod:"master"},{rodLevel:4},{catLevel:100},{kind:"duel"},{startedAt:1},
    {endsAt:c.endsAt+1},{baitCount:1},{baitId:"shrimp"},{speciesId:"goby"},{direction:"up"},
    {weaponId:1},{shieldId:"/other"},{goldenBonus:1},{goldenBonus:true}]){
    assert.equal(validLakeCast({...c,...patch}),false);
  }
  assert.equal(invalidReason(state),null);
});

test("star tiers advance exact fractional fishing progress, with no second credit for a meal or sale",()=>{
  const state=fixture(801),f=state.fishing;
  const fish=small(state);
  assert.deepEqual([f.xp,f.progressV2.wholeXp,f.progressV2.carryNum,f.progressV2.carryDen],[801,76,1600,45000]);
  play(state,{action:"sellLakeFish",fishIds:[fish.id],expectedPrice:fish.price});
  assert.equal(progressView(f).lifetimeCatches,802);
  play(state,{action:"feedCat",fishId:small(state).id,shared:true});
  assert.deepEqual([f.xp,f.progressV2.wholeXp,f.progressV2.carryNum,f.progressV2.carryDen],[801,82,1600,45000]);
  const high=fixture(53999);
  small(high);
  assert.equal(progressView(high.fishing).xp,20000);
  assert.equal(high.fishing.progressV2.carryNum,0);
  assert.equal(high.fishing.progressV2.carryDen,1);
  small(high);
  assert.equal(progressView(high.fishing).lifetimeCatches,54001);
  assert.equal(progressView(high.fishing).level,99);
});

test("no trial freebies, real gear tickets and recovery ranks are server-only rolls",()=>{
  const novice=fixture(0);
  const ordinary=small(novice);
  assert.equal(ordinary.healingRank,undefined);
  assert.equal(ordinary.gearId,undefined);
  const cases=[
    [0,0,20,null,null],[60,2,0,null,"R"],[150,0,19,"pearl-shield","R"],
    [54100,1,20,"pearl-shield","SR"],[54100,2,27,"marlin-sword","SSR"],
    [54100,3,29,null,"LR"],[54100,3,30,null,null],
  ];
  for(const [xp,gearTicket,healTicket,gear,rank] of cases){
    const state=fixture(xp),c=begin(state);
    const roll=n=>n===300000?gearTicket:healTicket;
    const event=play(state,{action:"reelLake",castId:c.id,direction:opposite(c)},3000,roll);
    assert.equal(event.gearId,gear);
    assert.equal(event.fish.gearId??null,gear);
    assert.equal(event.fish.healingRank??null,rank);
    assert.equal(state.gear.length,gear?3:2);
    if(gear)assert.deepEqual(state.gear[2],{id:"angler-"+c.id,gearId:gear,level:0});
  }
});
