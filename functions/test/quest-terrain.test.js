"use strict";
// The natural forms: cave, ant nest, chasm, lake, pit, hollow and temple. A run
// keeps the terrain it started with, so an expedition under way never changes shape.
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const engine=import("../quest-engine/game-core.mjs");
const plans=import("../quest-engine/floor-plans.mjs");
const catalogue=import("../quest-engine/gear-catalog.mjs");
const seeds=Array.from({length:60},(_,i)=>(Math.imul(i+1,0x9e3779b1)>>>0)||1);
const plain=value=>JSON.parse(JSON.stringify(value));

test("client and server draw the same floor plans",()=>{
  const read=dir=>fs.readFileSync(path.join(__dirname,dir,"floor-plans.mjs"),"utf8").replaceAll("\r\n","\n");
  assert.equal(read("../quest-engine"),read("../../quest"));
});

test("ten floors open with a cave, show every form early and close with a temple",async()=>{
  const {FORMS,formAt}=await plans,orders=new Set();
  for(const seed of seeds) {
    const order=Array.from({length:40},(_,i)=>formAt(seed,i+1));
    orders.add(order.slice(0,10).join());
    order.forEach((form,i)=>{
      assert.ok(FORMS.includes(form));
      assert.ok(!order.slice(Math.max(0,i-2),i).includes(form),`seed ${seed} floor ${i+1}: ${order.slice(0,i+1)}`);
      assert.equal(form==="temple",(i+1)%10===0);
      if(i%10===0)assert.equal(form,"cave");
    });
    // Six floors down every form except the temple has been seen once.
    for(let first=0;first<40;first+=10)assert.equal(new Set(order.slice(first,first+6)).size,FORMS.length-1);
  }
  assert.ok(orders.size>50,"the order differs from run to run");
});

test("every natural floor connects both stairs, its chest and its crossings on foot",async()=>{
  const [q,{GAP,FORMS,bareTiles}]=await Promise.all([engine,plans]);
  let chests=0,bridges=0,ramps=0,things=0;const seen=new Set();
  for(const seed of seeds)for(let floor=1;floor<=10;floor++) {
    const game=q.createGame();q.beginExpedition(game,seed,1,q.TERRAIN);
    const dungeon=q.generateFloor(seed,floor,q.TERRAIN);
    assert.deepEqual(dungeon,q.generateFloor(seed,floor,q.TERRAIN));
    Object.assign(game,{floor,dungeon});game.player={...dungeon.up,facing:"down"};
    const reach=new Set([dungeon.up.y*q.COLS+dungeon.up.x]);
    for(const key of reach)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const x=key%q.COLS+dx,y=Math.floor(key/q.COLS)+dy;
      if(q.isWalkable(game,x,y))reach.add(y*q.COLS+x);
    }
    const on=(x,y)=>reach.has(y*q.COLS+x),name=`${dungeon.form} seed ${seed} floor ${floor}`;
    assert.ok(on(dungeon.down.x,dungeon.down.y),name);
    if(dungeon.chest) {
      chests++;const {x,y}=dungeon.chest;
      assert.ok([[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>on(x+a,y+b)),name+" chest");
    }
    seen.add(dungeon.form);
    const bare=bareTiles(dungeon);
    dungeon.grid.forEach((row,y)=>row.forEach((tile,x)=>{if(tile!=="wall"){assert.ok(on(x,y)||!q.isWalkable(game,x,y)&&dungeon.chest?.x===x&&dungeon.chest.y===y,name+" cut off");assert.ok(bare[y][x]);}}));
    // A step never spans more than half a terrace, and a ramp joins two of them.
    dungeon.tiers?.forEach((row,y)=>row.forEach((tier,x)=>{
      if(q.isWalkable(game,x,y))for(const [a,b] of [[1,0],[0,1]])if(q.isWalkable(game,x+a,y+b))assert.ok(Math.abs(tier-dungeon.tiers[y+b][x+a])<=.5,name+" drop");
    }));
    for(const {x,y,dx,dy,top} of dungeon.ramps??[]) {
      ramps++;assert.deepEqual([-1,0,1].map(k=>dungeon.tiers[y+dy*k][x+dx*k]),[top,top+.5,top+1],name+" ramp");assert.ok(on(x,y));
    }
    for(const {x,y,wide=1} of dungeon.things??[])for(let b=0;b<wide;b++)for(let a=0;a<wide;a++){things++;assert.ok(!q.isWalkable(game,x+a,y+b)&&bare[y+b][x+a],name+" column");}
    (dungeon.chasm??dungeon.water)?.forEach((row,y)=>row.forEach((tile,x)=>{
      if(tile===GAP)assert.ok(!q.isWalkable(game,x,y),name+" drop");
      else if(tile){bridges++;assert.ok(on(x,y),name+" bridge");}
    }));
  }
  assert.ok(chests>0 && bridges>0 && ramps>0 && things>0);
  assert.deepEqual([...seen].sort(),FORMS.slice().sort());
});

test("a run started by an older tab keeps its rooms on every floor and after reloading",async()=>{
  const q=await engine;
  for(const seed of seeds.slice(0,20)) {
    const game=q.createGame();q.beginExpedition(game,seed);
    const saved=plain(q.serializeExpedition(game));
    assert.equal("terrain" in saved,false);
    const again=q.restoreExpedition(q.createGame(),saved);
    assert.deepEqual(again.dungeon,game.dungeon);assert.equal(again.dungeon.form,undefined);
    again.player={...again.dungeon.down,facing:"down"};assert.equal(q.interact(again).type,"descend");
    assert.equal(again.dungeon.form,undefined);
    assert.deepEqual(again.dungeon.grid,q.generateDungeon(seed,2).grid);
    assert.equal("terrain" in q.serializeExpedition(again),false);
  }
});

test("a natural run resumes on the same tiles and carries its terrain down and back up",async()=>{
  const [q,{formAt}]=await Promise.all([engine,plans]);
  for(const seed of seeds.slice(0,20)) {
    let game=q.createGame();q.beginExpedition(game,seed,1,q.TERRAIN);
    for(let floor=2;floor<=5;floor++) {
      game.player={...game.dungeon.down,facing:"down"};assert.equal(q.interact(game).type,"descend");
      const saved=plain(q.serializeExpedition(game));
      assert.equal(saved.terrain,q.TERRAIN);assert.equal("dungeon" in saved,false);
      const again=q.restoreExpedition(q.createGame(),saved);
      assert.deepEqual(again.dungeon,game.dungeon);assert.deepEqual(again.player,game.player);
      assert.equal(again.dungeon.form,formAt(seed,floor));game=again;
    }
    assert.equal(q.interact(game).type,"ascend");
    assert.equal(game.floor,4);assert.equal(game.dungeon.form,formAt(seed,4));
    assert.equal(game.player.x,game.dungeon.down.x);assert.equal(game.player.y,game.dungeon.down.y);
  }
});

test("unknown terrain is refused instead of placing the traveler inside rock",async()=>{
  const q=await engine,game=q.createGame();q.beginExpedition(game,7,1,q.TERRAIN);
  const saved=plain(q.serializeExpedition(game));
  for(const terrain of [q.TERRAIN+1,-1,1.5,"1"])
    assert.throws(()=>q.restoreExpedition(q.createGame(),{...saved,terrain}),/探索の記録/);
});

test("the server accepts terrain from new tabs, tolerates newer ones and rejects malformed numbers",async()=>{
  const [q,c]=await Promise.all([engine,catalogue]);
  const rules=require("../quest-expedition").createQuestRules(q,c,Error);
  const order=data=>rules.parse({action:"startRun",requestId:"terrain-start-request",...data});
  assert.equal("terrain" in order({}),false);
  assert.equal(order({terrain:1}).terrain,1);
  assert.equal(order({terrain:99}).terrain,q.TERRAIN);
  for(const terrain of [0,-1,1.5,"1",null,Infinity,{}])assert.throws(()=>order({terrain}),/invalid-argument/);
  for(const [data,form] of [[{},undefined],[{terrain:1},"cave"]]) {
    const state=rules.load({},false,{});
    rules.apply(state,order(data),{requestId:"terrain-start-request",seed:11});
    const game=q.restoreExpedition(q.createGame(),plain(state.run.snapshot));
    assert.equal(game.dungeon.form,form);
  }
});
