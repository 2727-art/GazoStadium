"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {makeFight,simulateFight,MAX_INPUTS}=require("../quest-engine/river-fight.mjs");

const build=(spot,extra={})=>makeFight({spot,level:8,fishLevel:4,size:.7,roll:()=>4,...extra});
const example={spot:0,durationMs:10000,power:50,runs:[50]};
const play=(inputs,ms)=>simulateFight(example,inputs,ms);

test("the browser and Functions replay the same river fight",()=>{
  const source=name=>fs.readFileSync(path.join(__dirname,name));
  assert.deepEqual(source("../../quest/river-fight.mjs"),source("../quest-engine/river-fight.mjs"));
});

test("spots differ in duration and run count, and size and levels affect winding power",()=>{
  for(const [spot,duration] of [10000,16000,18000].entries()) {
    const base=build(spot);
    assert.equal(base.durationMs,duration);
    assert.equal(base.runs.length,spot+1);
    assert.ok(build(spot,{size:1}).power<base.power);
    assert.ok(build(spot,{level:99}).power>base.power);
    assert.ok(build(spot,{fishLevel:8}).power<base.power);
    assert.ok(build(spot,{fishLevel:1}).power>base.power);
    const early=build(spot,{roll:n=>n-1}),late=build(spot,{roll:()=>0});
    for(let i=0;i<base.runs.length;i++) {
      assert.ok(early.runs[i]>late.runs[i]);
      assert.ok(late.runs[i]>(early.runs[i+1]??0));
    }
  }
});

test("the first 220 ms of a press cannot wind, and short taps break the line",()=>{
  assert.equal(play([],0).held,false);
  assert.equal(play([0],220).hp,100);
  assert.equal(play([0],221).hp,99.95);
  const tap=play([0,85],100);
  assert.equal(tap.warning,true);
  assert.equal(tap.hp,100);
  assert.equal(play([0,85],1200).warning,false);
  for(const inputs of [[0,50,100,150,200,250],[0,0,0,0,0,0]]) {
    const result=play(inputs,1000);
    assert.equal(result.reason,"spam");
    assert.equal(result.stress,100);
    assert.equal(result.hp,100);
    assert.equal(result.phase,"miss");
  }
});

test("a held button crosses each dash boundary and cannot skip past the snap",()=>{
  const dash=play([0],1220);
  assert.equal(dash.phase,"dash");
  assert.equal(dash.hp,50);
  assert.equal(dash.dashIndex,1);
  assert.equal(play([0],1460).stress,dash.stress);
  assert.equal(play([0],1560).stress,dash.stress+13.2);
  for(const spot of [0,1,2]) {
    const fight=build(spot);
    const broken=simulateFight(fight,[0],fight.durationMs);
    assert.equal(broken.reason,"snap");
    assert.equal(broken.hp,fight.runs[0]);
    assert.equal(broken.stress,100);
    assert.equal(broken.held,false);
    assert.deepEqual(simulateFight(fight,[0,8000,8100],fight.durationMs),broken);
  }
});

test("perfect releases grant 1.3x power, while restarting during rest strains the line",()=>{
  const perfect=[0,1660],late=[0,1661];
  assert.equal(play(perfect,2579).phase,"rest");
  assert.equal(play(perfect,2579).perfect,true);
  assert.equal(play(late,2579).perfect,false);
  assert.equal(play(perfect,2580).phase,"reel");
  assert.equal(play(perfect,2580).bonus,true);
  assert.equal(play([...perfect,2580],2900).hp,43.5);
  assert.equal(play([...late,2580],2900).hp,45);
  const restarted=play([...perfect,2200],2200);
  assert.equal(restarted.phase,"dash");
  assert.equal(restarted.stress,42);
  assert.equal(play([...perfect,2200,2210],2580).bonus,false);
  assert.equal(play([...perfect,2200,2210,2220,2230,2240],2250).reason,"spam");
  assert.equal(play([...perfect,2200],4500).reason,"snap");
});

test("time expires without progress, and exceeding the input budget resolves a stuck fight",()=>{
  for(const inputs of [[],[0,300]]) {
    assert.equal(play(inputs,9999).phase,"reel");
    assert.equal(play(inputs,10000).reason,"timeout");
  }
  const fight=build(2);
  const presses=Array.from({length:MAX_INPUTS},(_,i)=>i*220);
  assert.equal(simulateFight(fight,presses,presses.at(-1)-1).phase,"reel");
  assert.equal(simulateFight(fight,presses,presses.at(-1)).reason,"spam");
});

test("steady play can land both a novice's largest and a veteran's smallest fish in every spot",()=>{
  for(const spot of [0,1,2])for(const size of [0,1])for(const level of [1,99])for(const roll of [()=>0,n=>n-1]) {
    const fight=build(spot,{level,fishLevel:1,size,roll});
    const inputs=[0];
    for(let ms=100;ms<fight.durationMs;ms+=100) {
      const state=simulateFight(fight,inputs,ms);
      if(state.phase==="catch")break;
      if(state.phase==="dash" || state.phase==="reel" && !state.held)inputs.push(ms);
    }
    assert.equal(inputs.length,1+fight.runs.length*2);
    const result=simulateFight(JSON.parse(JSON.stringify(fight)),inputs,fight.durationMs);
    assert.equal(result.phase,"catch");
    assert.equal(result.reason,null);
    assert.equal(result.hp,0);
    assert.equal(result.dashIndex,fight.runs.length);
  }
});
