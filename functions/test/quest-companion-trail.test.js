"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const core=import("../../quest/companion-trail.mjs");
const motion=import("../../quest/peer-walk.mjs");
const open=()=>true;

test("local follower retraces a corner and resets to a free tile after changing floors",async()=>{
  const {localCompanionTrail,companionStep}=await core;
  const pose=(x,y,facing)=>({x,y,facing});
  let t=localCompanionTrail(null,pose(2,3,"right"),"town",open);
  assert.deepEqual(t.to,{x:1,y:3});
  t=localCompanionTrail(t,pose(3,3,"right"),"town",open);
  assert.deepEqual(t.to,{x:2,y:3});
  t=localCompanionTrail(t,pose(3,4,"down"),"town",open);
  assert.deepEqual(companionStep(t.from,t.to,.5,"down",true),{x:2.5,y:3,facing:"right",moving:true});
  assert.equal(localCompanionTrail(t,pose(3,4,"up"),"town",open),t);
  const spawn=localCompanionTrail(t,pose(3,4,"down"),"cave:2",(x,y)=>x===4 && y===4);
  assert.deepEqual(spawn.to,{x:4,y:4});
  assert.deepEqual(spawn.from,spawn.to);
});
test("remote party follows the exact previous segment through a batched corner, pauses and teleports",async()=>{
  const {receivePeerWalk,samplePeerCompanion}=await motion;
  const p=(x,y,facing,walk)=>({x,y,facing,walk});
  const start=receivePeerWalk(null,p(5,5,"right"),0);
  const turn=receivePeerWalk(start,p(7,6,"down","1:rrd"),20);
  for(const [i,x,y] of [[0,4.5,5],[1,5.5,5],[2,6.5,5]]) {
    const {start,end}=turn.segments[i];
    assert.deepEqual(samplePeerCompanion(turn,(start+end)/2,open),{x,y,facing:"right",moving:true});
  }
  assert.deepEqual(samplePeerCompanion(turn,2000,open),{x:7,y:5,facing:"down",moving:false});
  const next=receivePeerWalk(turn,p(6,6,"left","2:l"),2100);
  const {start:s,end:e}=next.segments[0];
  assert.deepEqual(samplePeerCompanion(next,(s+e)/2,open),{x:7,y:5.5,facing:"down",moving:true});
  const fresh=receivePeerWalk(next,p(12,9,"up"),2200);
  assert.deepEqual(samplePeerCompanion(fresh,2200,(x,y)=>x===13 && y===9),{x:13,y:9,facing:"up",moving:false});
  const still=receivePeerWalk(start,p(7,6,"down","1:rrd"),20,true);
  assert.deepEqual(samplePeerCompanion(still,20,open),{x:7,y:5,facing:"down",moving:false});
});
test("every monster and encounter color has four map-facing atlas frames",async()=>{
  const {companionFrame}=await core,{MONSTERS}=await import("../../quest/dungeon-battle.mjs");
  const cells=new Set();
  for(const kind of Object.keys(MONSTERS))for(let variant=0;variant<4;variant++)for(const facing of ["down","left","right","up"]) {
    const {sheet="companions",sx,sy}=companionFrame({kind,variant},{facing});
    const groveRow=["viper","fairy"].indexOf(kind);
    assert.equal(sheet,groveRow<0?"companions":"grove-companions");
    assert.ok(sx>=0 && sx<512 && sy>=0 && sy<(groveRow<0?384:64));
    if(groveRow>=0)assert.equal(sy,groveRow*32);
    cells.add(sheet+","+sx+","+sy);
  }
  assert.equal(cells.size,224);
  const png=require("node:fs").readFileSync(require("node:path").join(__dirname,"../../quest/assets/actors/companions.png"));
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[512,384]);
  const groveSheet=require("node:fs").readFileSync(require("node:path").join(__dirname,"../../quest/assets/actors/grove-companions.png"));
  assert.deepEqual([groveSheet.readUInt32BE(16),groveSheet.readUInt32BE(20)],[512,64]);
  const bossSheet=require("node:fs").readFileSync(require("node:path").join(__dirname,"../../quest/assets/actors/leviathan.png"));
  assert.deepEqual([bossSheet.readUInt32BE(16),bossSheet.readUInt32BE(20)],[128,32]);
  for(const [i,facing] of ["down","left","right","up"].entries())
    assert.deepEqual(companionFrame({kind:"leviathan",variant:0},{facing}),{sheet:"leviathan",sx:i*32,sy:0});
  assert.equal(companionFrame({kind:"leviathan",variant:1},{facing:"left"}),null);
  const rareSheet=require("node:fs").readFileSync(require("node:path").join(__dirname,"../../quest/assets/actors/rare-companions.png"));
  assert.deepEqual([rareSheet.readUInt32BE(16),rareSheet.readUInt32BE(20)],[128,96]);
  for(const [row,kind] of ["bell-crab","mirror-moth","star-stag"].entries()){
    for(const [column,facing] of ["down","left","right","up"].entries()) {
      assert.deepEqual(companionFrame({kind,variant:0},{facing}),{sheet:"rare-companions",sx:column*32,sy:row*32});
    }
    assert.equal(companionFrame({kind,variant:1},{facing:"down"}),null);
  }
});

test("both followers round a corner from the same batched owner path, including a late arrival",async()=>{
  const {localCompanionTrail}=await core;
  const {receivePeerWalk,samplePeerCompanion}=await motion;
  const origin={x:5,y:5,facing:'right'};
  let trail=localCompanionTrail(null,origin,'town',open);
  const walk=receivePeerWalk(receivePeerWalk(null,origin,0),{x:7,y:6,facing:'down',walk:'1:rrd'},20);
  for(const [i,owner] of [[6,5],[7,5],[7,6]].entries()) {
    trail=localCompanionTrail(trail,{x:owner[0],y:owner[1],facing:i===2?'down':'right'},'town',open);
    const segment=walk.segments[i];
    const pose=samplePeerCompanion(walk,(segment.start+segment.end)/2,open,1);
    assert.equal(pose.x,(trail.supportFrom.x+trail.supportTo.x)/2);
    assert.equal(pose.y,(trail.supportFrom.y+trail.supportTo.y)/2);
  }
  const stopped=samplePeerCompanion(walk,3000,open,1);
  assert.deepEqual([stopped.x,stopped.y],[6,5]);
  const join=receivePeerWalk(null,origin,0);
  const late=samplePeerCompanion(join,0,open,1);
  assert.deepEqual([late.x,late.y],[3,5]);
});

test("the pair uses the existing protected appearance field and preserves the legacy lead prefix",async()=>{
  const {companionAppearance}=await import('../../quest/companions.mjs');
  const a={kind:'skeleton',variant:1}, b={kind:'dragon',variant:3};
  assert.equal(companionAppearance(), '');
  assert.equal(companionAppearance(a), 'skeleton:1');
  assert.equal(companionAppearance(a,a), 'skeleton:1');
  assert.equal(companionAppearance(a,b),'skeleton:1:dragon:3');
});
