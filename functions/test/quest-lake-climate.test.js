"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const sky=require("../quest-lake-sky");
const {species,regions,choose}=require("../quest-lake-species");
const {parseLake,applyLake,validLakeFish}=require("../quest-lake");
const {initialFishing}=require("../quest-fishing");
const {convertProgress}=require("../quest-fishing-progress");
const jst=(month,hour=0,minute=0)=>Date.UTC(2026,month-1,1,hour-9,minute);
const minute=60000;

test("Japan calendar, period boundaries, and centred lighting are independent of the host time zone",()=>{
  for(const [i,season] of [3,3,0,0,0,1,1,1,2,2,2,3].entries()){
    const at=jst(i+1);
    assert.equal(sky.current(at).season,season);
    assert.equal(sky.label(at-1).slice(-5),"23:59");
    assert.equal(sky.label(at),(i+1)+"月1日 00:00");
    for(const [time,hour] of [5,10,16,18].entries()){
      const t=jst(i+1,hour);
      assert.equal(sky.current(t-1).time,(time+3)%4);
      assert.equal(sky.current(t).time,time);
      for(const d of [-5,-3,0,3,5]){
        const s=sky.blend(t+d*minute),x=(d+5)/10;
        const expected=(time+3)%4+(time-(time+3)%4)*x*x*(3-2*x);
        assert.ok(Math.abs(s.fromTime+(s.time-s.fromTime)*s.timeMix-expected)<1e-10);
      }
    }
  }
});

test("shared weather is redrawn on the half hour, with a one minute fade and snow only in winter",()=>{
  const weights=[[55,10,15,0,20],[60,5,20,0,15],[55,10,15,0,20],[45,10,5,20,20]];
  for(const [season,row] of weights.entries()){
    const outcomes=row.map(()=>0);
    for(let i=0;i<100;i++)outcomes[sky.draw(season,(i+.5)/100)]++;
    assert.deepEqual(outcomes,row);
  }
  let now=jst(1);
  const client=sky.clock(()=>now);
  for(let slot=0;slot<365*48;slot++){
    now=jst(1)+slot*30*minute;
    const s=client.current(),old=sky.current(now-1),end=sky.current(now+30*minute-1);
    assert.deepEqual(s,sky.clock(()=>now).current());
    assert.equal(s.slot,old.slot+1);
    assert.equal(s.weather,end.weather);
    assert.equal(s.slot,end.slot);
    assert.equal(s.run+5,end.run);
    if(s.weather===3)assert.equal(s.season,3);
    if(old.weather!==s.weather){
      assert.equal(client.blend().fromWeather,old.weather);
      assert.equal(client.blend().weatherMix,0);
      assert.equal(sky.blend(now+30000).weatherMix,.5);
      assert.equal(sky.blend(now+60000).weatherMix,1);
    }
  }
});

test("all nine guests have a year-round chance after unlock, boosted by preferred bait and each matching condition",()=>{
  const requireState=(ok,msg)=>assert.ok(ok,msg);
  for(const fish of species.filter(t=>t.rare)){
    const {region,season,time,weather,bait}=fish;
    const base={habitat:regions[region],kind:"boat",target:null,season,time,weather,bait,run:6};
    const view=(cfg,level)=>sky.forecast(region,fish,cfg,id=>species[id].level<=level);
    assert.equal(view(base,fish.level-1).chance,0);
    assert.equal(view(base,fish.level-1).visiting,false);
    assert.ok(view(base,fish.level).ids.includes(fish.id));
    for(const preferred of [false,true])for(let matches=0;matches<=3;matches++){
      const order={...base,bait:preferred?bait:0,season:matches>=1?season:(season+1)%4,
        time:matches>=2?time:(time+1)%4,weather:matches===3?weather:4};
      const chance=(preferred?[6,14,30,80]:[1,4,12,45])[matches];
      assert.equal(view(order,99).chance,chance);
      const get=(level,ticket)=>choose(order,level,1,{},n=>Math.min(n-1,ticket),requireState).species;
      assert.notEqual(get(fish.level-1,0),fish.id);
      assert.equal(get(fish.level,chance-1),fish.id);
      assert.notEqual(get(fish.level,chance),fish.id);
    }
    // A sighting with plain bait may be targeted without changing bait.
    const plain={...base,bait:0};
    while(!view(plain,99).visiting&&plain.run<100)plain.run++;
    assert.equal(choose({...plain,target:fish.id},99,1,{},()=>0,requireState).species,fish.id);
  }
});

test("all nine waters rotate eligible migrants without displacing seasonal sightings or inflating free-cast odds",()=>{
  const check=(ok,msg)=>assert.ok(ok,msg);
  const earned=new Set();
  for(const [region,habitat] of regions.entries()){
    const guest=species[24+region],level=99;
    const visitors=species.filter(f=>f.migrant&&f.region===region);
    assert.ok(visitors.length>=2);
    const base={season:guest.season,time:guest.time,weather:guest.weather,bait:guest.bait,kind:"boat",habitat,target:null,run:1};
    // A matching bait has an 80% first draw. Exactly 20% of the remaining
    // casts are migrants, independent of whether a silhouette is visible.
    const seen=sky.forecast(region,guest,base,()=>true,species);
    assert.ok(seen.ids.includes(guest.id));
    assert.deepEqual(seen.migrants,visitors.map(t=>t.id));
    for(let i=0;i<100;i++){
      const rolls=[80,i];
      const result=choose(base,level,99,{},n=>rolls.shift()??n-1,check);
      assert.equal(seen.migrants.includes(result.species),i<20);
    }
    for(let i=0;i<visitors.length;i++){
      const conditions={...base,bait:0,weather:4,time:(guest.time+1)%4,run:3*i+1};
      const t=visitors[i];
      for(let tries=0;tries<100;tries++,conditions.run+=3*visitors.length){
        if(sky.forecast(region,guest,conditions,()=>true,species).visiting)continue;
        const query={...conditions,target:t.id};
        const found=choose(query,99,1,{},()=>0,check);
        assert.equal(found.species,t.id);
        earned.add(found.species);
        assert.throws(()=>choose(query,t.level-1,1,{},()=>0,check));
        assert.throws(()=>choose({...query,habitat:regions[(region+1)%9]},99,1,{},()=>0,check));
        break;
      }
    }
  }
  assert.equal(earned.size,22);
});

test("a server-timed cast ignores a forged client climate and keeps its original weather across a season change",()=>{
  const xp=54000;
  const lake={boat:true,away:true,rod:"bamboo",upgrades:{},baits:{},coins:0,
    companion:{coatId:3,name:"ゆき",exp:0,selectedForm:0,auto:true}};
  const state={gear:[],equipped:{weapon:null,shield:null},fishing:{...initialFishing(),xp,schemaVersion:2,
    lake,progressV2:convertProgress(xp,{remainder:0,catches:xp})}};
  const play=(payload,now)=>applyLake(state,parseLake(payload,()=>assert.fail("invalid")),
    {requestId:randomUUID(),receivedAt:now,now,roll:()=>0},(ok,msg)=>assert.ok(ok,msg)).event;
  const at=jst(3)-500,actual=sky.current(at);
  play({action:"castLake",kind:"boat",habitat:regions[0],season:0,time:0,weather:0,bait:0,target:null},at);
  const c=lake.cast;
  assert.equal(c.species,24);
  const e=play({action:"reelLake",castId:c.id,direction:c.direction==="left"?"right":"left",trace:[]},at+2000);
  assert.equal(e.type,"lakeCatch");
  assert.ok(validLakeFish(e.fish));
  assert.notEqual(actual.season,sky.current(e.fish.caughtAt).season);
  for(const key of ["time","weather","season"]){
    assert.equal(c[key],actual[key]);
    assert.equal(e.fish[key],actual[key]);
  }
});
