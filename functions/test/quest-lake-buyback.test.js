"use strict";

const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const path=require("node:path");
const {randomUUID}=require("node:crypto");
const {buybackView}=require("../quest-lake-buyback");
const {lakeBuybackQuote,lakePayBands}=require("../quest-engine/lake-buyback.mjs");
const {applyLake,parseLake}=require("../quest-lake");
const {species,value}=require("../quest-lake-species");
const {initialFishing,fishingView,fishingActivityView}=require("../quest-fishing");
const {convertProgress}=require("../quest-fishing-progress");
const {invalidReason}=require("../quest-fishing-save");
const root=path.resolve(__dirname,"../..");
const levels=readFileSync(path.join(root,"tools/mizukagami/design/phase-1/levels.csv"),"utf8").split(/\r?\n/);
const goals=[
  ["見習い",1,0,0,1],["初級",10,100,5,4],["中級",30,500,10,10],
  ["上級",50,1500,15,20],["名人",75,3000,20,30],["太公望",99,6000,25,40],
];
function setup(tier,{levelShort=false,catchShort=false,fishShort=false}={}){
  const [,level,count,types]=goals[tier];
  const lakeCatches=count-Number(catchShort),number=types-Number(fishShort);
  const lakeXp=Number(levels[level].split(",")[3])-Number(levelShort);
  const progressV2={...convertProgress(0,{remainder:0,catches:0}),wholeXp:lakeXp,lakeXp,lakeCatches};
  if(lakeXp===20000)progressV2.carryDen=1;
  const journal={};
  const pool=species.filter(t=>t.id!==5).sort((a,b)=>a.level-b.level);
  for(const [i,t] of pool.slice(0,number).entries()){
    journal[t.speciesId]={species:t.id,count:i?1:lakeCatches-number+1,maxLengthMm:t.hi*10};
  }
  const lake={boat:true,away:true,rod:"bamboo",upgrades:{bamboo:2},coins:217,baits:{glow:9},
    companion:{name:"みかん",coatId:2,exp:1700,auto:false,selectedForm:0}};
  const state={equipmentVersion:1,sequence:0,gear:[],run:null,
    fishing:{...initialFishing(),schemaVersion:2,progressV2,lake,journal}};
  assert.equal(invalidReason(state),null);
  return state;
}
const now=Date.parse("2027-01-15T23:59:59.999+09:00");
const sell=(state,params,at=now,receivedAt=at)=>applyLake(state,parseLake({action:"sellLakeFish",...params},
  ()=>{throw Error("invalid");}),{now:at,receivedAt},(ok,msg)=>{if(!ok)throw Error(msg);});
function fish(){
  const t=species[0];
  return {id:randomUUID(),origin:"lake-v2",ruleset:"lake-v2",species:t.id,speciesId:t.speciesId,name:t.name,
    lengthMm:156,habitatId:"灯りの浅瀬",kind:"boat",season:1,time:2,weather:0,bait:0,
    location:"bag",caughtAt:1,seed:5,price:value(t.id,156)};
}
function quote(state,ids,at=now){
  const info=buybackView(state.fishing,at);
  return {currency:"pay",expectedPrice:lakeBuybackQuote(info,ids.length).price,
    expectedDay:info.day,expectedSold:info.sold,
    expectedRate:info.rate,expectedRemainder:info.remainder,fishIds:ids};
}

test("both browser counters and the packaged server use the same integer quote",()=>{
  const read=folder=>readFileSync(path.join(root,folder,"lake-buyback.mjs"),"utf8").replaceAll("\r\n","\n");
  assert.equal(read("quest"),read("functions/quest-engine"));
  for(const [,,,,rate] of goals){
    for(let r=0;r<100;r++){
      for(const n of [0,1,2,7,99,100,199,200]){
        const {price,units,remainder}=lakeBuybackQuote({rate,remainder:r},n);
        assert.equal(price*100+remainder,r+n*rate);
        assert.equal(units,n*rate);
        assert.ok(Number.isSafeInteger(price)&&remainder>=0&&remainder<100);
      }
    }
  }
});

test("all three inclusive gates are necessary at each of the six rates, with the next goal in both views",()=>{
  for(const [i,[tier,level,catches,kinds,rate]] of goals.entries()){
    const state=setup(i),f=state.fishing,before=structuredClone(f);
    const next=goals[i+1];
    const expected={tier,level,catches,species:kinds,rate,remainder:0,sold:0,day:"2027-01-15",
      next:next?{tier:next[0],level:next[1],catches:next[2],species:next[3],rate:next[4]}:null};
    assert.deepEqual(buybackView(f,now),expected);
    assert.deepEqual(fishingView(f,now).lakeBuyback,expected);
    assert.deepEqual(f,before);
    if(!i)continue;
    for(const missing of ["levelShort","catchShort","fishShort"]){
      const below=setup(i,{[missing]:true});
      assert.equal(buybackView(below.fishing).tier,goals[i-1][0],tier+" "+missing);
    }
  }
  assert.equal(fishingView(initialFishing(),1).lakeBuyback,undefined);
});

test("river trophies cannot inflate the lake gates, and the released legend counts once",()=>{
  const state=setup(5,{fishShort:true}),f=state.fishing;
  f.xp=7000;
  f.progressV2.riverCatches=7000;
  f.journal.perch={count:7000,maxLengthMm:390};
  assert.equal(invalidReason(state),null);
  const patch=fishingActivityView(f,{action:"landFish"},{type:"catch",fish:{speciesId:"perch",id:randomUUID()}});
  assert.equal(patch.lakeBuyback.catches,6000);
  assert.equal(patch.lakeBuyback.species,24);
  assert.equal(patch.lakeBuyback.tier,"名人");
  f.journal["lake-leviathan"]={count:2,species:5,maxLengthMm:22000};
  f.lake.legendCount=2;
  f.lake.legend={id:randomUUID(),speciesId:"lake-leviathan",lengthMm:22000,caughtAt:1,seconds:35};
  f.progressV2.lakeCatches+=2;
  assert.equal(invalidReason(state),null);
  assert.equal(buybackView(f).species,25);
  assert.equal(buybackView(f).tier,"太公望");
  assert.throws(()=>sell(state,quote(state,[f.lake.legend.id])));
});

test("splitting, carrying across an upgrade and interleaving G never creates or destroys credit",()=>{
  for(const [i,[,,,,rate]] of goals.entries()){
    const state=setup(i),f=state.fishing;
    f.fish=Array.from({length:101},fish);
    f.lake.payRemainder=97;
    const original=structuredClone(state);
    const batch=sell(original,quote(original,original.fishing.fish.slice(0,100).map(v=>v.id)));
    const units=30*rate+30*Math.max(1,Math.floor(rate/2))+40*Math.max(1,Math.floor(rate/4));
    assert.equal(batch.payment.delta,Math.floor((97+units)/100));
    assert.equal(batch.event.remainder,(97+units)%100);
    let paid=0;
    for(const n of [1,1,7,14,77]){
      const result=sell(state,quote(state,f.fish.slice(0,n).map(v=>v.id)));
      assert.equal(result.event.price,result.payment?.delta??0);
      if(result.payment)assert.ok(result.payment.delta>0);
      paid+=result.event.price;
    }
    assert.equal(paid,batch.payment.delta);
    assert.deepEqual(state,original);
    const last=f.fish[0];
    const g=sell(state,{expectedPrice:last.price,fishIds:[last.id]});
    assert.equal(g.payment,undefined);
    assert.equal(f.lake.coins,217+last.price);
    assert.equal(f.lake.payRemainder,(97+units)%100);
    assert.deepEqual(f.lake.payDaily,{day:"2027-01-15",sold:100});
  }
  const state=setup(1,{fishShort:true}),f=state.fishing;
  f.lake.payRemainder=98;f.fish=[fish(),fish()];
  sell(state,quote(state,[f.fish[0].id]));
  const stale=quote(state,[f.fish[0].id]);
  Object.assign(f,{journal:setup(1).fishing.journal});
  assert.throws(()=>sell(state,stale));
  assert.equal(f.lake.payRemainder,99);
  const fresh=sell(state,quote(state,stale.fishIds));
  assert.equal(fresh.payment.delta,1);
  assert.equal(f.lake.payRemainder,3);
});

test("malformed quotes, repeated fish, river or displayed stock cannot alter a lake sale",()=>{
  const state=setup(1),f=state.fishing;
  const a=fish(),b={...fish(),location:"gallery1"},c={...fish(),location:"tank"};
  const d={id:randomUUID(),speciesId:"minnow",name:"メダカ",lengthMm:32,price:1};
  const e={...fish(),reserved:true};
  f.fish=[a,b,c,d,e];
  const q=quote(state,[a.id]),before=structuredClone(state);
  for(const bad of [{currency:"G"},{currency:"Pay"},{currency:null},{expectedRate:40},{expectedRate:0},
    {expectedDay:"2027-02-29"},{expectedDay:undefined},{expectedSold:undefined},{expectedSold:"0"},
    {expectedSold:1},{expectedSold:-1},{expectedDay:"2027-01-14"},{expectedDay:null},{sold:0},
    {expectedPrice:.01},{expectedPrice:1},{expectedRemainder:-1},{expectedRemainder:1},{expectedRemainder:100},
    {expectedRate:undefined},{expectedRemainder:undefined},{rate:100},{payRemainder:1},{tier:"太公望"},
    {fishIds:[]},{fishIds:[a.id,a.id]},...[b,c,d,e].map(v=>({fishIds:[a.id,v.id]}))]){
    assert.throws(()=>sell(state,{...q,...bad}));
    assert.deepEqual(state,before);
  }
  for(const invalid of [null,-1,0.12,100,"1"]){
    f.lake.payRemainder=invalid;
    assert.equal(invalidReason(state),"inconsistent-v2");
  }
  f.lake.payRemainder=99;
  for(const invalid of [null,[],{day:"2027-02-29",sold:1},{day:"2027-01-15",sold:-1},
    {day:"2027-01-15",sold:0.2},{day:"2027-01-15",sold:1,extra:1},{sold:5}]){
    f.lake.payDaily=invalid;
    assert.equal(invalidReason(state),"inconsistent-v2");
  }
});

test("all daily bands use integer marginal prices, also across multi-band batches",()=>{
  const rates=[[1,1,1,1],[4,2,1,1],[10,5,2,1],[20,10,5,2],[30,15,7,3],[40,20,10,4]];
  for(const row of rates){
    const rate=row[0];
    assert.deepEqual(lakePayBands(rate).map(b=>b.rate),row);
    for(const sold of [0,29,30,31,59,60,61,99,100,101,199,6000]){
      for(const remainder of [0,1,45,99]){
        let units=0;
        for(let n=1;n<=200;n++){
          const position=sold+n;
          units+=row[position<=30?0:position<=60?1:position<=100?2:3];
          const result=lakeBuybackQuote({rate,sold,remainder},n);
          assert.equal(result.units,units);
          assert.equal(result.price*100+result.remainder,units+remainder);
        }
      }
    }
  }
});

test("new day resets only the counter and rejects stale or retried quotes before changing a save",()=>{
  const s=setup(5),f=s.fishing;
  f.lake.payRemainder=98;
  f.fish=[fish(),fish(),fish()];
  const old=structuredClone(f);
  assert.equal(invalidReason(s),null);
  const first=quote(s,[f.fish[0].id]);
  assert.deepEqual(old,f);
  const {expectedDay,expectedSold,...legacy}=first;
  sell(s,legacy);
  assert.equal(f.lake.payRemainder,38);
  const next=quote(s,[f.fish[0].id]);
  const saved=structuredClone(f);
  const fresh=quote(s,next.fishIds,now+1);
  assert.deepEqual([next.expectedSold,fresh.expectedSold,fresh.expectedDay],[1,0,"2027-01-16"]);
  assert.equal(fishingActivityView(f,{}, {type:"catch",fish:{id:"1",speciesId:"x"}},now+1).lakeBuyback.sold,0);
  assert.throws(()=>sell(s,next,now+1));
  assert.throws(()=>sell(s,fresh,now+1,now));
  assert.deepEqual(saved,f);
  sell(s,fresh,now+1);
  assert.deepEqual(f.lake.payDaily,{day:"2027-01-16",sold:1});
  assert.equal(f.lake.payRemainder,78);
  assert.throws(()=>sell(s,quote(s,[f.fish[0].id],now),now));
  assert.deepEqual(f,{...old,fish:old.fish.slice(2),lake:{...old.lake,payRemainder:78,payDaily:{day:"2027-01-16",sold:1}}});
  assert.equal(invalidReason(s),null);
});

test("a sale without a whole Pay counts, stale legacy fractions cannot silently change, and ranks do not reset a day",()=>{
  const s=setup(1,{fishShort:true}),f=s.fishing;
  f.lake.payDaily={day:"2027-01-15",sold:29};
  f.fish=[fish(),fish()];
  assert.equal(sell(s,quote(s,[f.fish[0].id])).payment,undefined);
  f.journal=setup(1).fishing.journal;
  const {expectedDay,expectedSold,...old}=quote(s,[f.fish[0].id]);
  assert.equal(expectedSold,30);
  const before=structuredClone(f);
  assert.throws(()=>sell(s,old));
  assert.deepEqual(f,before);
  const {event}=sell(s,{...old,expectedDay,expectedSold});
  assert.deepEqual([event.units,event.sold,event.remainder,event.price],[2,31,3,0]);
});
