"use strict";

const assert=require("node:assert/strict");
const test=require("node:test");
const motion=import("../../quest/peer-walk.mjs");
const peer=(x,y,facing,walk)=>({id:"visitor",x,y,facing,walk});

test("a batched loop visits every corner and adopts the last stationary facing", async()=>{
  const {receivePeerWalk,samplePeerWalk}=await motion;
  let tracker=receivePeerWalk(null,peer(9,8,"up"),0);
  tracker=receivePeerWalk(tracker,peer(9,9,"down","1:rld"),10);
  for(const [i,expected] of [[0,[9.5,8,"right"]],[1,[9.5,8,"left"]],[2,[9,8.5,"down"]]]) {
    const {start,end}=tracker.segments[i];
    const p=samplePeerWalk(tracker,(start+end)/2);
    assert.deepEqual([p.x,p.y,p.facing],expected);
    assert.equal(p.moving,true);
  }
  const end=tracker.segments.at(-1).end;
  const updated=receivePeerWalk(tracker,{...tracker.peer,facing:"left",shield:"iron"},100);
  assert.equal(updated.segments,tracker.segments);
  assert.deepEqual(samplePeerWalk(updated,end),{x:9,y:9,facing:"left",moving:false});
  assert.equal(updated.peer.shield,"iron");

  const circle=receivePeerWalk(updated,peer(9,9,"up","2:ud"),end+100);
  assert.equal(circle.segments.length,2,"a return to the same tile is still a walk");
  assert.equal(samplePeerWalk(circle,circle.segments[0].end).y,8);
});

test("steady input with jitter keeps moving across packets, then catches up to the real stop",async()=>{
  const {receivePeerWalk,samplePeerWalk}=await motion;
  const tiles=[[0,1],[305,2],[762,3],[1197,3],[1668,3],[2102,3]];
  let tracker=receivePeerWalk(null,peer(2,10,"down"),-100),x=2,now=0;
  let worstGap=0,firstVisible=Infinity,lastX=2;
  for(const [i,[arrival,steps]] of tiles.entries()){
    const priorEnd=tracker.segments.at(-1)?.end;
    if(priorEnd!==undefined)worstGap=Math.max(worstGap,arrival-priorEnd);
    x+=steps;
    tracker=receivePeerWalk(tracker,peer(x,10,"right",(i+1)+":"+"r".repeat(steps)),arrival);
    const nextArrival=tiles[i+1]?.[0] ?? tracker.segments.at(-1).end;
    for(now=arrival;now<nextArrival;now+=8){
      const p=samplePeerWalk(tracker,now);
      if(p.x>2)firstVisible=Math.min(firstVisible,now);
      assert.ok(p.x>=lastX && p.x<=x);
      assert.equal(p.y,10);
      lastX=p.x;
    }
  }
  assert.ok(firstVisible<=40);
  assert.ok(worstGap<=16,"continuous walking should not pause between packets");
  const stop=tracker.segments.at(-1).end;
  assert.ok(stop-tiles.at(-1)[0]<550);
  assert.deepEqual(samplePeerWalk(tracker,stop),{x,y:10,facing:"right",moving:false});
});

test("joining mid-walk, missing data, reduced motion and suspended tabs use the authoritative endpoint",async()=>{
  const {receivePeerWalk,samplePeerWalk}=await motion;
  const initial=peer(8,8,"right","42:rrr");
  let tracker=receivePeerWalk(null,initial,10);
  assert.deepEqual(samplePeerWalk(tracker,10),{x:8,y:8,facing:"right",moving:false});
  tracker=receivePeerWalk(tracker,{...initial,name:"new name"},15);
  assert.equal(tracker.segments.length,0);
  const missing=receivePeerWalk(tracker,peer(12,8,"right","44:rrr"),20);
  assert.deepEqual(samplePeerWalk(missing,20),{x:12,y:8,facing:"right",moving:false});
  assert.equal(receivePeerWalk(missing,initial,21),missing);
  const teleport=receivePeerWalk(missing,peer(3,4,"up","45:ur"),30);
  assert.deepEqual(samplePeerWalk(teleport,30),{x:3,y:4,facing:"up",moving:false});
  const still=receivePeerWalk(teleport,peer(4,4,"right","46:r"),35,true);
  assert.deepEqual(samplePeerWalk(still,35),{x:4,y:4,facing:"right",moving:false});
  // Multiple packets arriving at once after a pause must not leave seconds of old movement.
  tracker=receivePeerWalk(null,peer(2,7,"right"),0);
  for(let i=1;i<=5;i++){
    const route=i%2 ? "rrr":"lll";
    tracker=receivePeerWalk(tracker,peer(i%2?5:2,7,i%2?"right":"left",i+":"+route),20+i);
    assert.ok(tracker.segments.length<=7);
  }
  assert.deepEqual(samplePeerWalk(tracker,1200),{x:5,y:7,facing:"right",moving:false});
});

test("clearing a batched route or replacing its endpoint stops the old animation immediately",async()=>{
  const {receivePeerWalk,samplePeerWalk}=await motion;
  const start=receivePeerWalk(null,peer(5,5,"right"),0);
  const walking=receivePeerWalk(start,peer(7,5,"right","1:rr"),30);
  assert.equal(samplePeerWalk(walking,100).moving,true);
  for(const replacement of [peer(7,5,"up"),peer(7,6,"down"),peer(7,6,"down","1:rr")]){
    const reset=receivePeerWalk(walking,replacement,100);
    assert.equal(reset.segments.length,0);
    assert.deepEqual(samplePeerWalk(reset,100),{
      x:replacement.x,y:replacement.y,facing:replacement.facing,moving:false,
    });
  }
});

test("a legacy neighboring pose animates one tile and a distant snapshot snaps without cutting diagonally",async()=>{
  const {receivePeerWalk,samplePeerWalk}=await motion;
  let tracker=receivePeerWalk(null,peer(6,7,"up"),0);
  tracker=receivePeerWalk(tracker,peer(6,6,"up"),10);
  assert.deepEqual(samplePeerWalk(tracker,85),{x:6,y:6.5,facing:"up",moving:true});
  tracker=receivePeerWalk(tracker,peer(8,8,"right"),90);
  assert.deepEqual(samplePeerWalk(tracker,90),{x:8,y:8,facing:"right",moving:false});
});
