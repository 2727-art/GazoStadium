"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {clips}=require("../../quest/river-clips.mjs");
const {createRiverSfx}=require("../../quest/river-sfx.mjs");

test("river clips fit inside their 24 kHz mono PCM banks with quiet guard intervals",()=>{
  const banks=new Map(),last=new Map();
  assert.equal(Object.keys(clips).length,22);
  for(const [name,[bank,offset,duration]] of Object.entries(clips)) {
    if(!banks.has(bank)){
      const wave=fs.readFileSync(path.join(__dirname,"../../quest/assets/sfx/river",bank+".wav"));
      assert.equal(wave.toString("ascii",0,4),"RIFF");
      assert.equal(wave.readUInt16LE(20),1);
      assert.equal(wave.readUInt16LE(22),1);
      assert.equal(wave.readUInt32LE(24),24000);
      assert.equal(wave.readUInt16LE(34),16);
      banks.set(bank,wave.subarray(wave.indexOf("data")+8));
    }
    const pcm=banks.get(bank),start=offset*48,end=(offset+duration)*48;
    assert.ok(start>=(last.get(bank)??0) && end<=pcm.length,name);
    let peak=0;
    for(let p=start;p<end;p+=2)peak=Math.max(peak,Math.abs(pcm.readInt16LE(p)));
    assert.ok(peak>1000 && peak<30000,name);
    assert.ok(pcm.subarray(end,end+480).every(n=>n===0),name);
    last.set(bank,end);
  }
  assert.equal(banks.size,3);
});

function player(t,fetchBank=async()=>new Response(new Uint8Array(8))){
  const nodes=[],requests=[];
  const context={
    currentTime:12,state:"running",
    async decodeAudioData(){return {};},
    createBufferSource(){
      return {context,connect(gain){return gain;},
        start(when,offset,length){nodes.push(Object.assign(this,{when,offset,length}));},
        stop(){this.stopped=true;}};
    },
    createGain(){return {gain:{setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){},cancelScheduledValues(){}},connect(){}};},
  };
  t.mock.method(globalThis,"fetch",url=>{requests.push(url.pathname);return fetchBank(url);});
  const state={enabled:true,fallback:0};
  const sound=createRiverSfx({getContext:()=>context,isEnabled:()=>state.enabled,
    fallback:{catchFish(){state.fallback++;},stopCatch(){}}});
  return {sound,nodes,requests,state};
}

test("river mute, pending loads and the next cast cannot leak reward sounds",async t=>{
  const pending=Promise.withResolvers();
  const {sound,nodes,requests,state}=player(t,()=>pending.promise);
  const caught={type:"catch",fish:{golden:true}};
  state.enabled=false;
  await sound.prepare();await sound.play(caught);
  assert.deepEqual(requests,[]);
  state.enabled=true;
  const result=sound.play(caught);
  sound.stop();
  pending.resolve(new Response(new Uint8Array(8)));
  await result;
  assert.equal(nodes.length,0);
  await sound.play(caught);
  assert.deepEqual(nodes.map(n=>n.offset),[clips.land[1],clips.rare[1]].map(n=>n/1000));
  assert.equal(nodes[1].when,nodes[0].when+nodes[0].length);
  sound.stop();
  assert.ok(nodes.every(n=>n.stopped));
  assert.equal(requests.length,1);
});

test("held winding keeps one loop, releases stop it and a run only splashes once",async t=>{
  const {sound,nodes}=player(t);
  await sound.prepare();
  const frame=async(phase,held,stress=10)=>{
    sound.fight({phase,held,stress,dashIndex:1});
    await new Promise(resolve=>setImmediate(resolve));
  };
  await frame("reel",false);await frame("reel",true);await frame("reel",true);
  assert.equal(nodes.length,2);
  assert.equal(nodes[1].loop,true);
  assert.equal(nodes[1].loopEnd,(clips.reel[1]+clips.reel[2])/1000);
  await frame("reel",false);
  assert.ok(nodes.every(n=>n.stopped));
  await frame("dash",true);await frame("rest",false);
  assert.equal(nodes.length,4);
  assert.equal(nodes[3].loopStart,clips.drag[1]/1000);
  await frame("dash",true,72);await frame("dash",true,86);
  assert.equal(nodes.length,6);
  assert.equal(nodes[5].offset,clips.alarm[1]/1000);
  await frame("miss",false,100);
  assert.ok(nodes.every(n=>n.stopped));
  await sound.play({type:"miss",reason:"snap"});
  assert.deepEqual(nodes.slice(-2).map(n=>n.offset),[0,clips.escape[1]/1000]);
});

test("a missing result bank falls back only for a confirmed catch and retries next time",async t=>{
  let failed=true;
  const {sound,nodes,requests,state}=player(t,async()=>new Response("",{status:failed?503:200}));
  await sound.play({type:"miss",reason:"late"});
  assert.equal(state.fallback,0);
  await sound.play({type:"catch",fish:{}});
  assert.equal(state.fallback,1);
  failed=false;
  await sound.play({type:"catch",fish:{}});
  assert.equal(requests.length,3);
  assert.equal(nodes.at(-1).offset,clips.success[1]/1000);
});
