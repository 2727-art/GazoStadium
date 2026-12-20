"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {setImmediate:tick}=require("node:timers/promises");
const {convertProgress,progressView}=require("../../../functions/quest-fishing-progress");
const {applyLake,parseLake}=require("../../../functions/quest-lake");
const noop=()=>{};
const read=file=>readFileSync(join(__dirname,file),"utf8");
function harness({path="/quest/lake/",query="?firebaseEmulators",hostname="127.0.0.1",protocol="http:",away=true,coatId=4,xp=801}={}){
 const uid="demo-owner",orders=[],redirects=[],nodes=new Map(),storage=new Map();
 const events={};
 const state={sequence:0,gear:[{id:"old-weapon",gearId:"wood-sword",level:2}],equipped:{weapon:"old-weapon",shield:null},
   inventory:{},adventure:{hp:17},balance:23,run:null,fishing:{xp,progressV2:convertProgress(xp,{remainder:0,catches:xp}),schemaVersion:2,
     lakeAccess:"open",journal:{},fish:[],lake:{boat:true,away,rod:"bamboo",coins:0,baits:{},upgrades:{},
       companion:{name:"まり",coatId,selectedForm:0,auto:true,exp:0}}}};
 let now=1600000000000;
 const get=id=>{
   if(!nodes.has(id))nodes.set(id,{id,hidden:false,style:{},nextSibling:{},classList:{add:noop,remove:noop,toggle:noop},
     setAttribute:noop,toggleAttribute:noop,removeAttribute:noop,after:noop,append:noop,dataset:{},
     querySelector:k=>get(id+" "+k),focus:noop,showModal(){this.open=true;},close(){this.open=false;}});
   return nodes.get(id);
 };
 const server={shopOwner:()=>uid,async requestShop(owner,order){
   assert.equal(owner,uid);orders.push(structuredClone(order));
   const f=state.fishing;
   let event=null;
   if(order.action==="lakeStatus")return {ownerUid:uid,lakeAccess:f.lakeAccess};
   if(order.action==="returnTown")f.lake.away=false;
   else if(order.action!=="state"){
     const parsed=parseLake(order,()=>assert.fail("Unexpected payload "+order.action));
     event=applyLake(state,parsed,{requestId:order.requestId,receivedAt:now,now,roll:limit=>Math.floor(limit/2),
       skyAt:()=>({season:1,time:1,weather:0,run:6})},
       (ok,why)=>assert.ok(ok,why)).event;
     state.sequence++;
   }
   return structuredClone({...state,ownerUid:uid,event,fishing:{...progressView(f),lakeAccess:f.lakeAccess,tackle:f.tackle,
     fish:f.fish.filter(item=>item.origin!=="lake-v2"),lakeFish:f.fish.filter(item=>item.origin==="lake-v2"),
     journal:f.journal,serverNow:now}});
 }};
 const context=vm.createContext({document:{createElement:get,getElementById:get,body:get("body"),querySelector:get,
     addEventListener:(event,fn)=>events[event]=fn},
   setInterval(fn,ms){events.poll=fn;events.interval=ms;},
   location:{protocol,hostname,pathname:path,search:query,replace:url=>redirects.push(url),reload:()=>redirects.push("reload")},
   addEventListener:noop,crypto,URLSearchParams,Event,EventTarget,performance:{now:()=>now},
   localStorage:{getItem(){assert.fail("read a prototype save");},setItem(){assert.fail("wrote a prototype save");}},
   sessionStorage:{setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k),removeItem:k=>storage.delete(k)},
   server,equipment:require("../../../quest/lake-equipment.mjs"),console:{warn:noop,log:noop,error:noop}});
 context.window=context;
 const load=file=>vm.runInContext(read(file).replace("import('../shop-network.mjs?v=angler-save-v2')","server")
   .replace("import('../lake-equipment.mjs')","globalThis.equipment"),context,{filename:file});
 load("../../../functions/quest-lake-sky.js");
 load("lake-cloud.js");
 function inventory(){
   for(const f of ["species","growth","fishing-levels","quest-link","creel"])load(f+".js");
   return context.createCreel({},noop,noop,noop);
 }
 function lineFor(creel,target,habitat="灯りの浅瀬"){
   for(const f of ["vendor/three.min.js","fishing-calendar.js","fish-fight.js","dragon-line.js","angling.js"])load(f);
   const T=context.THREE;
   const camera=new T.PerspectiveCamera();
   context.lakeWorld={ground:()=>-2,area:()=>habitat};
   context.createTackle=()=>({root:new T.Group(),setRod:noop,update:noop});
   context.createDragonSpray=()=>({clear:noop,update:noop});
   context.createPrizeFish=()=>({root:new T.Group(),update:noop,dispose:noop});
   const shoals={zones:{find:()=>({kind:"boat",habitat,x:24,y:1,z:-57,yaw:0,distance:7,label:"船上",dragon:habitat==="竜の淵"})},
     lock:target,calendar:{conditions:()=>({season:1,time:1,weather:0,bait:0})},reset:noop,refresh:noop,ready:noop};
   const line=context.createAngling(new T.Scene(),{},{ripple:noop},{splash:noop,cue:noop},{},{},creel,noop,noop,shoals);
   line.equip({index:0,level:0,name:"竹",power:100,strength:100,window:1.5});
   line.start();
   function advance(){now+=50;line.draw(now/1000,.05,camera,1,0,{calm:false},false);}
   function reach(stage){
     for(let i=0;i<600&&line.stage!==stage;i++)advance();
     assert.equal(line.stage,stage);
   }
   return {line,advance,reach};
 }
 return {cloud:context.lakeCloud,context,storage,server,nodes,orders,state,redirects,inventory,lineFor,events};
}

test("production returns on the same origin, and preview and emulator URLs cannot open a live session",async()=>{
 const production={hostname:"game.example",protocol:"https:",query:""};
 const game=harness(production);
 assert.equal(await game.cloud.connect(),true);
 await game.cloud.send("returnTown");
 assert.deepEqual(game.redirects,["/quest/?fromLake=1"]);
 for(const bad of [{query:""},{query:"?firebaseEmulators&demo=link"},{...production,protocol:"http:"},
   ...["?demo=walk","?debug","?places","?firebaseEmulators"].map(query=>({...production,query}))]){
   const blocked=harness(bad);
   const task=blocked.cloud.connect();
   blocked.nodes.get("lakeSync button").onclick();
   assert.equal(await task,false);
   assert.equal(blocked.orders.length,0);
 }
});

test("an absent or invalid server grant blocks startup; an active grant allows reentry",async()=>{
 for(const access of [undefined,"unknown","closed","paused"]){
   const game=harness();
   game.state.fishing.lakeAccess=access;
   assert.equal(await game.cloud.connect(),false);
   assert.ok(game.nodes.get("lakeSync").open);
   assert.equal(await game.cloud.send("buyLakeBait"),null);
   assert.deepEqual(game.orders,[{action:"state"}]);
   game.state.fishing.lakeAccess="open";
   await game.events.visibilitychange();
   assert.deepEqual(game.redirects,["reload"]);
 }
});

test("a visible lake polls only the lightweight grant, resumes in place or returns to town when withdrawn",async()=>{
 const {cloud,events,nodes,orders,state,context,redirects}=harness();
 assert.equal(await cloud.connect(),true);
 assert.equal(events.interval,60_000);
 state.fishing.lakeAccess="paused";
 context.document.hidden=true;
 await events.poll();await events.visibilitychange();
 assert.deepEqual(orders,[{action:"state"}]);
 context.document.hidden=false;
 await events.visibilitychange();
 assert.equal(nodes.get("lakeSync").open,true);
 assert.match(nodes.get("lakeSync p").textContent,/一時休止中/);
 assert.equal(await cloud.send("castLake"),null);
 assert.deepEqual(orders,[{action:"state"},{action:"lakeStatus"}]);
 state.fishing.lakeAccess="open";
 await events.poll();
 assert.equal(nodes.get("lakeSync").open,false);
 assert.equal(redirects.length,0);
 state.fishing.lakeAccess="closed";
 await events.poll();
 assert.equal(nodes.get("lakeSync button").textContent,"街に戻る");
 await nodes.get("lakeSync button").onclick();
 assert.equal(orders.at(-1).action,"returnTown");
 assert.deepEqual(redirects,["/quest/?firebaseEmulators&fromLake=1"]);
});

test("a pause between cast and reel leaves the rod playable; the last catch is preserved",async()=>{
 const game=harness();
 assert.ok(await game.cloud.connect());
 game.bag=game.inventory();
 const id=await play(game,8,"灯りの浅瀬",async()=>{
   game.state.fishing.lakeAccess="paused";await game.events.poll();
   assert.equal(game.nodes.get("lakeSync").open,false);
   assert.equal(game.nodes.get("p").hidden,false);
   assert.equal(await game.cloud.send("buyLakeBait"),null);
 });
 assert.equal(game.bag.records[0].id,id);
 assert.equal(game.nodes.get("lakeSync").open,true);
 assert.equal(game.nodes.get("p").hidden,true);
 await game.nodes.get("lakeSync button").onclick();
 assert.deepEqual(game.orders.map(o=>o.action),["state","castLake","lakeStatus","reelLake","returnTown"]);
});

test("an interrupted cast remains pending when paused until its owner explicitly settles and returns",async()=>{
 const game=harness();
 assert.ok(await game.cloud.connect());
 const {line}=game.lineFor(game.inventory(),8);
 await line.down();
 const restart=harness();
 restart.state.fishing=structuredClone(game.state.fishing);
 restart.state.fishing.lakeAccess="paused";
 assert.equal(await restart.cloud.connect(),false);
 const button=restart.nodes.get("lakeSync button");
 assert.match(button.textContent,/前の一投/);
 assert.deepEqual(restart.orders.map(o=>o.action),["state"]);
 await button.onclick();
 assert.deepEqual(restart.orders.map(o=>o.action),["state","reelLake","returnTown"]);
 assert.equal(restart.orders[1].castId,game.state.fishing.lake.cast.id);
 assert.equal(restart.orders[1].direction,"miss");
 assert.equal(restart.state.fishing.lake.away,false);
});

test("a slow earlier poll cannot lift a later server pause and visibility does not duplicate polling",async()=>{
 const game=harness();
 assert.ok(await game.cloud.connect());
 let respond,calls=0;
 game.server.requestShop=(uid,order)=>{
   if(order.action==="lakeStatus"){
     calls++;
     return new Promise(resolve=>respond=()=>resolve({ownerUid:uid,lakeAccess:"open"}));
   }
   throw Object.assign(Error("paused"),{code:"functions/failed-precondition",details:{reason:"lake-paused"}});
 };
 const pending=game.events.poll();
 await game.events.visibilitychange();
 assert.equal(calls,1);
 await game.cloud.send("castLake");
 respond();await pending;
 assert.equal(game.nodes.get("lakeSync").open,true);
 assert.match(game.nodes.get("lakeSync p").textContent,/一時休止中/);
});

test("a rejected order immediately reveals the return button without replaying or downgrading",async()=>{
 for(const reason of ["lake-paused","lake-closed"]){
   const game=harness();
   assert.ok(await game.cloud.connect());
   const request=game.server.requestShop;
   let attempts=0;
   game.server.requestShop=(uid,order)=>{
     if(order.action==="returnTown")return request(uid,order);
     attempts++;
     throw Object.assign(Error("closed"),{code:"functions/failed-precondition",details:{reason}});
   };
   assert.equal(await game.cloud.send("castLake"),null);
   assert.equal(game.storage.size,0);
   assert.ok(game.nodes.get("lakeSync").open);
   assert.equal(await game.cloud.send("castLake"),null);
   assert.equal(attempts,1);
   await game.nodes.get("lakeSync button").onclick();
   assert.equal(game.state.fishing.lake.away,false);
 }
});

test("recorded fish keep their JST catch date across time zones, month boundaries and New Year",async()=>{
 const game=harness();
 const caughtAt=Date.UTC(2026,1,28,15,2);
 const record={id:"spring",origin:"lake-v2",species:8,lengthMm:137,seed:17,caughtAt,location:"bag",habitatId:"灯りの浅瀬",
   season:3,time:3,weather:3,bait:0};
 game.state.fishing.fish.push(record);
 const before=structuredClone(game.state);
 assert.ok(await game.cloud.connect());
 const fish=game.inventory().records[0];
 assert.equal(game.cloud.inBag,1);
 assert.equal(fish.at,caughtAt);
 // A winter cast can land at 00:02 JST on the first day of spring.
 assert.match(fish.conditions,/冬・夜・雪/);
 const {catchStamp}=game.context.lakeCycle;
 const oldZone=process.env.TZ;
 try{
   for(const zone of ["America/Los_Angeles","Asia/Tokyo","Pacific/Auckland"]){
     process.env.TZ=zone;
     assert.equal(catchStamp(fish.at),"3/1 00:02");
     assert.equal(catchStamp(fish.at,"atlas"),"2026.03.01　00:02");
     assert.equal(catchStamp(fish.at,"legend"),"2026/03/01 00:02");
     assert.equal(catchStamp(fish.at,"gallery"),"3月1日");
     assert.equal(catchStamp(fish.at,"print"),"2026年03月01日");
     assert.equal(catchStamp(fish.at,"printList"),"2026年03月01日 00:02");
     const midnight=Date.UTC(2026,11,31,15);
     assert.equal(catchStamp(midnight-1,"atlas"),"2026.12.31　23:59");
     assert.equal(catchStamp(midnight,"atlas"),"2027.01.01　00:00");
   }
 }finally{
   if(oldZone===undefined)delete process.env.TZ;
   else process.env.TZ=oldZone;
 }
 assert.equal(catchStamp(0,"atlas"),"日時の記録なし");
 assert.equal(catchStamp(0,"printList"),"記録日不明");
 assert.deepEqual(game.state,before);
});

test("six-slot gear, owned guild rods and nameless equipment use the town catalogue",async()=>{
 const game=harness({xp:0});
 const q=game.state;
 q.fishing.tackle={rod:4};q.fishing.lake.rod="master";
 for(const slot of ["weapon","shield","head","body","arms","legs"]){
   const item={id:"worn-"+slot,gearId:slot+"-holy",level:0};
   if(slot==="weapon")Object.assign(item,{gearId:"weapon-nameless",level:9,nameless:{power:15}});
   q.gear.push(item);q.equipped[slot]=item.id;
 }
 assert.equal(await game.cloud.connect(),true);
 const bag=game.inventory();
 assert.equal(bag.temp,false);
 assert.equal(bag.rods.equipped,4);
 assert.ok([0,1,2,3,4].every(i=>bag.canRod(i)));
 assert.equal(bag.support.weapon.power,15);
 assert.equal(bag.support.shield.id,"shield-holy");
 assert.deepEqual({...game.context.lakeProgress.bonus(bag.support)},require("../../../functions/quest-lake-fight").supportFor(q));
 assert.equal(bag.quest.equipped.head,"worn-head");
});

test("the standalone prototype and the owner-specific cloud session are isolated",async()=>{
 const off=harness({path:"/shallows/"});
 assert.equal(off.cloud,undefined);
 const noBoat=harness({away:false});
 assert.equal(await noBoat.cloud.connect(),false);
 assert.deepEqual(noBoat.redirects,["/quest/?firebaseEmulators&fromLake=1"]);
 for(let coatId=0;coatId<6;coatId++){
   const game=harness({coatId});
   assert.equal(await game.cloud.connect(),true);
   const bag=game.inventory();
   assert.deepEqual({...game.context.lakeClimate.current()},require("../../../functions/quest-lake-sky").current(game.cloud.now));
   assert.equal(bag.angler.level,7);
   assert.equal(bag.angler.progress,1/450);
   assert.equal(game.context.lakeLink.coat(),coatId);
   assert.equal(game.context.lakeLink.catName(),"まり");
   assert.equal(bag.support.weapon.level,2);
   assert.equal(bag.coins,0);
   assert.equal(bag.baitCount(2),0);
   assert.deepEqual([bag.records.length,bag.catalog.length,bag.legends.length],[0,0,0]);
   assert.match(game.cloud.own("memories"),/demo-owner/);
 }
});

async function play(game,target,habitat,afterCast){
 const {line,advance,reach}=game.lineFor(game.bag,target,habitat);
 if(target===5)line.bait(true);
 await line.down();
 if(afterCast)await afterCast();
 reach("bite");
 line.hook(-line.direction);
 for(let i=0;i<1000&&line.stage==="fight";i++){
   if(line.rush)line.up();
   else await line.down();
   advance();
 }
 assert.equal(line.stage,"lift");
 for(let i=0;i<(target===5?91:23);i++)advance();
 await tick();
 assert.equal(line.stage,"catch");
 assert.equal(line.specimenId(),game.orders.at(-1).castId);
 assert.equal(game.orders.at(-1).direction,"left");
 return line.catchId();
}

test("3D cast, timed reel, transfer, sale and departure use authoritative individual IDs",async()=>{
 const game=harness(),{cloud,orders,state}=game;
 state.fishing.fish=Array.from({length:199},(_,i)=>({id:"river-"+i,speciesId:"minnow"}));
 assert.ok(await cloud.connect());
 const bag=game.bag=game.inventory();
 assert.equal(cloud.inBag,199);
 const first=await play(game,8);
 assert.equal(cloud.inBag,cloud.capacity);
 assert.equal(bag.records[0].id,first);
 assert.equal(bag.records[0].species,8);
 assert.equal(orders.at(-1).trace.length,0);
 assert.ok(await bag.moveFish(first,"room","bag"));
 assert.equal(cloud.inBag,199);
 assert.equal(bag.roomStock().length,1);
 assert.ok(await bag.moveFish(first,2,"room"));
 assert.equal(cloud.inBag,199);
 assert.equal(bag.galleryStock(2)[0].id,first);
 assert.ok(await bag.moveFish(first,"bag",2));
 assert.equal(cloud.inBag,200);
 const amount=bag.value(bag.records[0]);
 assert.ok(await bag.sell([first],amount));
 assert.equal(cloud.inBag,199);
 assert.equal(bag.coins,amount);
 assert.equal(bag.records.length,0);
 assert.equal(bag.catalog[0].at,0);
 assert.ok(await bag.buy(1,1));
 assert.equal(bag.baitCount(1),1);
 assert.ok(await bag.upgradeRod(0,0,6));
 assert.equal(bag.rods.levels[0],1);
 assert.equal(progressView(state.fishing).lifetimeCatches,802);
 assert.ok(await bag.goTown("pier"));
 assert.deepEqual(game.redirects,["/quest/?firebaseEmulators&fromLake=1"]);
});

test("a sustained reel is replayed by the actual engine before keeping the catch; a meal consumes once",async()=>{
 const game=harness();
 assert.ok(await game.cloud.connect());
 const bag=game.bag=game.inventory();
 const first=await play(game,9);
 assert.ok(game.orders.at(-1).trace.length>10);
 const meal=await bag.feed(first,0,true);
 assert.equal(meal.gain,bag.exp);
 assert.equal(bag.records.length,0);
 assert.equal(bag.catalog.length,1);
 assert.equal(await bag.feed(first,bag.exp,true),null);
 assert.equal(game.storage.size,0);
});

test("closing an unfinished cast sends one release, never an award",async()=>{
 const game=harness();
 assert.ok(await game.cloud.connect());
 const bag=game.inventory();
 const {line}=game.lineFor(bag,9);
 await line.down();line.close();line.close();
 await tick();
 assert.equal(game.orders.at(-1).direction,"miss");
 assert.equal(game.orders.length,3);
 assert.equal(bag.records.length,0);
 assert.equal(game.state.fishing.xp,801);
});

test("all nine regions round-trip their resident shoals using the shared fishing mechanics",async()=>{
 const habitats=["葦の入江","灯りの浅瀬","白砂の浜","沈み木の淵","島間の瀬","青の深み","滝下の瀬","大渦","竜の淵"];
 for(const [i,habitat] of habitats.entries()){
   const game=harness();
   assert.ok(await game.cloud.connect());
   game.bag=game.inventory();
   await play(game,6+i*2,habitat);
   assert.equal(game.bag.records[0].spot,habitat);
   assert.equal(game.bag.records[0].species,6+i*2);
   assert.equal(game.cloud.count(6+i*2),1);
 }
});

test("Leviathan's three runs replay in the server engine and only the released specimen enters the atlas",async()=>{
 const game=harness({xp:54000});
 assert.ok(await game.cloud.connect());
 game.bag=game.inventory();
 await play(game,5,"竜の淵");
 assert.equal(game.bag.records.length,0);
 assert.equal(game.bag.legends.length,1);
 assert.equal(game.bag.catalog[0].cm,2200);
 assert.equal(progressView(game.state.fishing).lifetimeCatches,54001);
 assert.equal(game.orders.at(-1).trace.filter((dt,i,a)=>dt<0&&a[i-1]>0).length,3);
});

test("a lost response retains just the order and retries against the same account and request id",async()=>{
 const game=harness();
 assert.ok(await game.cloud.connect());
 game.bag=game.inventory();
 const original=game.server.requestShop;
 let request,result;
 game.server.requestShop=async(uid,order)=>{
   if(order.action!=="castLake")return original(uid,order);
   if(request){assert.deepEqual(order,request);return result;}
   request=order;
   result=await original(uid,order);
   throw Error("connection closed");
 };
 const task=game.cloud.send("castLake",{kind:"boat",habitat:"灯りの浅瀬",target:8,season:1,time:1,weather:0,bait:0});
 await tick();
 const first=JSON.parse(game.storage.get(game.cloud.own("action.v1")));
 assert.equal(first.requestId,request.requestId);
 assert.equal(first.fishing,undefined);
 game.nodes.get("lakeSync button").onclick();
 await task;
 const retry=game.cloud.connect();
 await tick();
 game.nodes.get("lakeSync button").onclick();
 assert.ok(await retry);
 assert.equal(game.orders.filter(o=>o.action==="castLake").length,1);
 assert.equal(game.orders.at(-1).direction,"miss");
 assert.equal(game.storage.size,0);
});
