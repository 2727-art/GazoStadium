"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {setImmediate:tick}=require("node:timers/promises");
const {convertProgress,progressView}=require("../../../functions/quest-fishing-progress");
const {applyLake,parseLake}=require("../../../functions/quest-lake");
const {fishingLakeReply}=require("../../../functions/quest-fishing");
const {buybackView}=require("../../../functions/quest-lake-buyback");
const noop=()=>{};
const read=file=>readFileSync(join(__dirname,file),"utf8");
function harness({path="/quest/lake/",query="?firebaseEmulators",hostname="127.0.0.1",protocol="http:",away=true,coatId=4,xp=801,run=6,roll=limit=>Math.floor(limit/2),compact=false}={}){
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
     const {replyVersion,baseSequence,reuseBalance,...payload}=order;
     const parsed=parseLake(payload,()=>assert.fail("Unexpected payload "+order.action));
     const result=applyLake(state,parsed,{requestId:order.requestId,receivedAt:now,now,roll,
       skyAt:()=>({season:1,time:1,weather:0,run})},
       (ok,why)=>assert.ok(ok,why));
     event=result.event;
     if(result.payment)state.balance+=result.payment.delta;
     state.sequence++;
     if(compact && replyVersion===2 && baseSequence===state.sequence-1 && ["castLake","reelLake"].includes(order.action)){
       return structuredClone({ownerUid:uid,replyVersion,baseSequence,sequence:state.sequence,event,replayed:false,
         ...(event.gearId?{gear:state.gear}:{}),
         fishing:{...fishingLakeReply(f,event,now),serverNow:now,lakeAccess:f.lakeAccess}});
     }
   }
   const result=structuredClone({...state,ownerUid:uid,event,replayed:false,fishing:{...progressView(f),lakeAccess:f.lakeAccess,tackle:f.tackle,
     fish:f.fish.filter(item=>item.origin!=="lake-v2"),lakeFish:f.fish.filter(item=>item.origin==="lake-v2"),
     journalReady:compact,journal:f.journal,serverNow:now,lakeBuyback:buybackView(f,now)}});
   if(compact&&order.reuseBalance===true&&order.currency!=="pay")delete result.balance;
   return result;
 }};
 const context=vm.createContext({document:{createElement:tag=>get(tag==="button"?tag+nodes.size:tag),getElementById:get,body:get("body"),querySelector:get,
     addEventListener:(event,fn)=>events[event]=fn},
   setInterval(fn,ms){events.poll=fn;events.interval=ms;return 1;},clearInterval:noop,
   location:{protocol,hostname,pathname:path,search:query,replace:url=>redirects.push(url),reload:()=>redirects.push("reload")},
   addEventListener:noop,crypto,URLSearchParams,Event,EventTarget,performance:{now:()=>now},
   localStorage:{getItem(){assert.fail("read a prototype save");},setItem(){assert.fail("wrote a prototype save");}},
   sessionStorage:{setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k),removeItem:k=>storage.delete(k)},
   server,equipment:require("../../../quest/lake-equipment.mjs"),buyback:require("../../../quest/lake-buyback.mjs"),
   console:{warn:noop,log:noop,error:noop}});
 context.window=context;
 const load=file=>vm.runInContext(read(file).replace("import('../shop-network.mjs?v=angler-save-v2')","server")
   .replace("import('../lake-equipment.mjs')","globalThis.equipment")
   .replace("import('../lake-buyback.mjs?v=lake-daily-1')","globalThis.buyback"),context,{filename:file});
 load("../../../functions/quest-lake-sky.js");
 load("lake-reply.js");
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
   const options={};
   get("specialRow").append=button=>{options[button.dataset.special]=button;};
   get("fishingCalendar").addEventListener=noop;
   get("fishingCalendar").querySelectorAll=()=>[];
   const calendar=context.createFishingCalendar({state:{time:1},settings:{},setTime:noop,pressed:noop,release:noop,creel});
   const shoals={zones:{find:()=>({kind:"boat",habitat,x:24,y:1,z:-57,yaw:0,distance:7,label:"船上",dragon:habitat==="竜の淵"})},
     lock:target,calendar,reset(){this.lock=null;},refresh:noop,ready:noop,caption:noop};
   const line=context.createAngling(new T.Scene(),{},{ripple:noop},{splash:noop,cue:noop},{},{},creel,noop,noop,shoals);
   calendar.bind(line,shoals);
   line.equip({index:0,level:0,name:"竹",power:100,strength:100,window:1.5});
   line.start();
   function advance(){now+=50;line.draw(now/1000,.05,camera,1,0,{calm:false},false);}
   function reach(stage){
     for(let i=0;i<600&&line.stage!==stage;i++)advance();
     assert.equal(line.stage,stage);
   }
   return {line,advance,reach,calendar,options};
 }
 return {cloud:context.lakeCloud,context,storage,server,nodes,orders,state,redirects,inventory,lineFor,events,
   nextDay(){now+=86400000;}};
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
 const game=harness({compact:true});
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
 for(let i=0;i<1600&&line.stage==="fight";i++){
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
 const game=harness({compact:true}),{cloud,orders,state}=game;
 state.fishing.lake.coins=100;
 state.fishing.fish=Array.from({length:199},(_,i)=>({id:"river-"+i,speciesId:"minnow"}));
 assert.ok(await cloud.connect());
 const bag=game.bag=game.inventory();
 assert.equal(cloud.inBag,199);
 const first=await play(game,8);
 assert.equal(cloud.inBag,cloud.capacity);
 assert.equal(bag.records[0].id,first);
 assert.equal(bag.records[0].species,8);
 assert.deepEqual(orders.slice(-2).map(o=>[o.replyVersion,o.baseSequence,o.reuseBalance]),[[2,0,true],[2,1,true]]);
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
 assert.equal(bag.coins,100+amount);
 assert.equal(bag.records.length,0);
 assert.equal(bag.catalog[0].at,0);
 assert.ok(await bag.buy(1,1));
 assert.equal(bag.baitCount(1),1);
 assert.equal(bag.rodCost(0,0),100);
 assert.equal(await bag.upgradeRod(0,0,6),false);
 assert.ok(await bag.upgradeRod(0,0,100));
 assert.equal(bag.rods.levels[0],1);
 assert.equal(bag.coins,amount-6);
 assert.equal(orders.at(-1).expectedCost,100);
 assert.equal(progressView(state.fishing).lifetimeCatches,802);
 assert.ok(await bag.goTown("pier"));
 assert.deepEqual(game.redirects,["/quest/?firebaseEmulators&fromLake=1"]);
});

test("lake sales use a frozen Pay quote, carry fractions across G sales and never pay both currencies",async()=>{
 const game=harness({compact:true}),{state,cloud,orders,context}=game;
 state.fishing.lake.payRemainder=98;
 assert.ok(await cloud.connect());
 const bag=game.bag=game.inventory();
 const first=await play(game,8);
 const offer=bag.buyback;
 assert.equal(offer.tier,"見習い");
 assert.equal(offer.catches,1);
 assert.equal(offer.species,1);
 assert.equal(offer.next.tier,"初級");
 const quote=context.lakeBuybackQuote(offer,1);
 assert.deepEqual(quote,{units:1,price:0,remainder:99});
 assert.equal(await bag.sell([first,first],0,offer),false);
 assert.equal(await bag.sell([first],1,offer),false);
 const posted=await bag.sell([first],quote.price,offer);
 assert.equal(posted.event.type,"lakePaySale");
 assert.equal(orders.at(-1).currency,"pay");
 assert.equal(orders.at(-1).reuseBalance,undefined);
 assert.equal(orders.at(-1).expectedRemainder,98);
 assert.equal(orders.at(-1).expectedRate,1);
 assert.equal(orders.at(-1).expectedDay,"2020-09-13");
 assert.equal(orders.at(-1).expectedSold,0);
 assert.equal(bag.buyback.sold,1);
 assert.equal(orders.at(-1).expectedPrice,0);
 assert.deepEqual([bag.coins,bag.quest.balance,bag.buyback.remainder],[0,23,99]);
 assert.equal(await bag.sell([first],10),false);
 const second=await play(game,8);
 const gold=bag.value(bag.records[0]);
 assert.ok(await bag.sell([second],gold));
 assert.equal(orders.at(-1).currency,undefined);
 assert.equal(orders.at(-1).reuseBalance,true);
 assert.equal(orders.at(-1).expectedSold,undefined);
 assert.equal(bag.buyback.sold,1);
 assert.deepEqual([bag.coins,bag.quest.balance,bag.buyback.remainder],[gold,23,99]);
 const third=await play(game,8),count=orders.length;
 assert.equal(await bag.sell([third],0,offer),false);
 assert.equal(await bag.sell([third],1,{...bag.buyback,rate:4}),false);
 assert.equal(await bag.sell([third],1,{...bag.buyback,sold:0}),false);
 assert.equal(await bag.sell([third],1,{...bag.buyback,day:"2020-09-12"}),false);
 assert.equal(orders.length,count);
 const next=bag.buyback;
 const result=await bag.sell([third],context.lakeBuybackQuote(next,1).price,next);
 assert.equal(result.event.price,1);
 assert.deepEqual([bag.coins,bag.quest.balance,bag.buyback.remainder],[gold,24,0]);
 assert.equal(bag.buyback.catches,3);
 assert.equal(bag.buyback.species,1);
 assert.equal(bag.records.length,0);
 assert.equal(state.fishing.journal["lake-lantern-minnow"].count,3);
});

test("a batch crossing a daily price step is requoted after JST midnight even if the whole Pay amount matches",async()=>{
 const game=harness({xp:54000}),{state,cloud,context,server,nodes,orders}=game;
 const f=state.fishing;
 Object.assign(f.progressV2,{lakeXp:6000,lakeCatches:6000});
 for(const item of require("../../../functions/quest-lake-species").species.filter(t=>t.id!==5).slice(0,25)){
   f.journal[item.speciesId]={species:item.id,count:item.id===0?5976:1,maxLengthMm:item.hi*10};
 }
 f.lake.payRemainder=79;
 f.lake.payDaily={day:"2020-09-13",sold:59};
 assert.ok(await cloud.connect());
 const bag=game.bag=game.inventory();
 const ids=[await play(game,8),await play(game,8)];
 const previous=bag.buyback;
 assert.deepEqual(context.lakeBuybackQuote(previous,2),{units:30,price:1,remainder:9});
 game.nextDay();
 const request=server.requestShop;
 server.requestShop=async(...args)=>{
   try{return await request(...args);}
   catch(error){throw Object.assign(error,{code:"functions/failed-precondition"});}
 };
 const pending=bag.sell(ids,1,previous);
 await tick();
 assert.match(nodes.get("lakeSync p").textContent,/買取条件/);
 nodes.get("lakeSync button").onclick();
 assert.equal(await pending,null);
 assert.equal(orders.at(-1).action,"state");
 assert.equal(game.storage.size,0);
 assert.equal(bag.records.length,2);
 assert.deepEqual([bag.buyback.day,bag.buyback.sold,bag.buyback.remainder,bag.quest.balance],
   ["2020-09-14",0,79,23]);
 assert.deepEqual(context.lakeBuybackQuote(bag.buyback,2),{units:80,price:1,remainder:59});
 const paid=await bag.sell(ids,1,bag.buyback);
 assert.equal(paid.event.price,1);
 assert.deepEqual([bag.buyback.sold,bag.buyback.remainder,bag.quest.balance],[2,59,24]);
});

test("a G-only server cannot be made to accept a Pay quote from the client",async()=>{
 const game=harness(),request=game.server.requestShop;
 game.server.requestShop=async(...args)=>{
   const view=await request(...args);
   delete view.fishing.lakeBuyback;
   return view;
 };
 assert.ok(await game.cloud.connect());
 const bag=game.bag=game.inventory(),fish=await play(game,8);
 assert.equal(bag.buyback,undefined);
 assert.equal(await bag.sell([fish],0,{rate:1,remainder:0}),false);
 assert.equal(bag.records.length,1);
 assert.ok(await bag.sell([fish],bag.value(bag.records[0])));
 assert.ok(bag.coins>0);
 assert.equal(bag.quest.balance,23);
});

test("all fifteen lake forge quotes settle at the displayed G cost and do not debit Pay",async()=>{
 const game=harness({xp:54000}),{lake}=game.state.fishing;
 lake.coins=41400;
 assert.ok(await game.cloud.connect());
 const bag=game.bag=game.inventory();
 for(const [index,base] of [100,300,700,1800,4000].entries()){
   for(let step=0;step<3;step++){
     const cost=bag.rodCost(index,step),before=bag.coins;
     assert.equal(cost,base*(step+1));
     assert.ok(await bag.upgradeRod(index,step,cost));
     assert.equal(bag.coins,before-cost);
     assert.equal(bag.rods.levels[index],step+1);
   }
   assert.equal(bag.rodCost(index,3),0);
 }
 assert.equal(lake.coins,0);
 assert.equal(game.state.balance,23);
});

test("a sustained reel is replayed by the actual engine before keeping the catch; a meal consumes once",async()=>{
 const game=harness();
 assert.ok(await game.cloud.connect());
 const bag=game.bag=game.inventory();
 const first=await play(game,9);
 assert.ok(game.orders.at(-1).trace.length>10);
 assert.equal(bag.records[0].rewardVersion,2);
 const meal=await bag.feed(first,0,true);
 assert.equal(meal.gain,10);
 assert.equal(meal.learned[0].icon,"ear");
 assert.equal(meal.gain,bag.exp);
 assert.equal(bag.records.length,0);
 assert.equal(bag.catalog.length,1);
 assert.equal(await bag.feed(first,bag.exp,true),null);
 assert.equal(game.storage.size,0);
});

test("feeding after another tab's first meal animates only the confirmed gain",async()=>{
 const game=harness();
 assert.ok(await game.cloud.connect());
 const bag=game.bag=game.inventory();
 const first=await play(game,8);
 assert.equal(game.context.kittenGrowth.preview(0,bag.records[0]).gain,10);
 game.state.fishing.lake.companion.exp=10;
 const result=await bag.feed(first,0);
 assert.equal(result.before.exp,10);
 assert.equal(result.gain,2);
 assert.equal(result.learned.length,0);
 assert.equal(result.after.exp,12);
 assert.equal(bag.exp,12);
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

test("guild bait remains optional, respects target, stock and unlocks, and can be cancelled without spending",async()=>{
 const game=harness(),{state,cloud,nodes,orders}=game;
 state.fishing.tackle={bait:{giant:2,rare:2,gold:2,dragon:2}};
 assert.ok(await cloud.connect());
 const {line,calendar,options}=game.lineFor(game.inventory(),8);
 calendar.show(2);
 assert.ok(options.giant.disabled);
 nodes.get("specialReset").onclick();
 assert.equal(options.giant.disabled,false);
 assert.ok(options.rare.disabled && options.gold.disabled && options.dragon.disabled);
 assert.match(options.rare.querySelector("em").textContent,/Lv.50/);
 assert.match(options.gold.querySelector("em").textContent,/Lv.8/);
 options.giant.onclick();
 assert.equal(calendar.special,"giant");
 assert.equal(nodes.get("baitReadout").textContent,"巨魚の餌");
 calendar.show(2);
 nodes.get("specialReset").onclick();
 assert.equal(calendar.special,null);
 options.giant.onclick();
 line.close();
 assert.equal(calendar.special,null);
 assert.equal(cloud.specialCount("giant"),2);
 assert.equal(orders.length,1);
 const pending=harness({xp:54000});
 pending.state.fishing.tackle={bait:{dragon:1}};
 pending.state.fishing.lake.dragonOffer="pending-battle-id";
 assert.ok(await pending.cloud.connect());
 const visit=pending.lineFor(pending.inventory(),null);
 visit.calendar.show(2);
 assert.ok(visit.options.giant.disabled&&visit.options.dragon.disabled);
 assert.equal(visit.options.dragon.querySelector("em").textContent,"海竜戦が待機中");
});

test("each guild bait replaces G bait for exactly one blind cast; a miss never arms a second portion",async()=>{
 for(const [key,name] of Object.entries({giant:"巨魚の餌",rare:"幻魚の餌",gold:"黄金の餌",dragon:"海竜の餌"})){
   const game=harness({xp:54000}),{state,cloud,orders}=game;
   state.fishing.tackle={bait:{[key]:2}};
   state.fishing.lake.baits.flower=1;
   assert.ok(await cloud.connect());
   const bag=game.inventory();
   const {line,calendar,options,reach}=game.lineFor(bag,null);
   assert.ok(calendar.equip(1));
   calendar.show(2);
   assert.equal(options[key].disabled,false);
   options[key].onclick();
   assert.equal(calendar.bait,0);
   assert.equal(cloud.specialCount(key),2);
   await line.down();
   const order=orders.at(-1);
   assert.equal(order.action,"castLake");
   assert.equal(order.target,null);
   assert.equal(order.bait,0);
   assert.equal(order.specialBait,key);
   assert.equal(calendar.special,null);
   assert.equal(cloud.specialCount(key),1);
   assert.equal(bag.baitCount(1),1);
   assert.ok(cloud.specimen(cloud.cast).conditions.endsWith(name));
   reach("wait");line.hook(1);await tick();
   assert.equal(line.stage,"miss");
   await line.down();
   assert.equal(orders.at(-1).action,"castLake");
   assert.equal(Object.hasOwn(orders.at(-1),"specialBait"),false);
   assert.equal(orders.at(-1).bait,0);
   assert.equal(cloud.specialCount(key),1);
 }
});

test("a stale portion refreshes the bait box without falling back to a paid or free cast",async()=>{
 const game=harness(),{state,cloud,nodes,orders}=game;
 state.fishing.tackle={bait:{giant:1}};
 assert.ok(await cloud.connect());
 const {line,calendar,options}=game.lineFor(game.inventory(),null);
 calendar.show(2);options.giant.onclick();
 state.fishing.tackle.bait.giant=0;
 const request=game.server.requestShop;
 game.server.requestShop=async(uid,order)=>{
   if(order.action==="castLake")throw Object.assign(Error("所持数が変わりました"),{code:"functions/failed-precondition"});
   return request(uid,order);
 };
 const pending=line.down();
 await tick();
 assert.equal(nodes.get("lakeSync p").textContent,"所持数が変わりました");
 nodes.get("lakeSync button").onclick();
 await pending;
 assert.equal(calendar.special,null);
 assert.equal(line.stage,"ready");
 calendar.show(2);
 assert.ok(options.giant.disabled);
 assert.equal(cloud.specialCount("giant"),0);
 assert.deepEqual(orders.map(o=>o.action),["state","state"]);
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

test("migrants survive a full cast, display, sale and atlas refresh without replacing river records",async()=>{
 const {species,regions,forecast,value}=require("../../../functions/quest-lake-species");
 const migrants=species.filter(f=>f.migrant);
 assert.equal(migrants.length,22);
 for(const t of migrants){
   const habitat=regions[t.region],sky={season:1,time:1,weather:0,bait:0};
   const run=Array.from({length:60},(_,i)=>3*i+1).find(run=>forecast(t.region,{...sky,run},()=>true).includes(t.id));
   assert.ok(run,t.name);
   const game=harness({xp:54000,run}),{state,cloud,context}=game;
   const legacy={count:2,maxLengthMm:t.hi*10};
   state.fishing.journal[t.riverId]=structuredClone(legacy);
   assert.ok(await cloud.connect());
   const bag=game.bag=game.inventory();
   assert.equal(bag.catalog.length,0);
   assert.equal(bag.speciesNames[t.id],t.name);
   assert.equal(context.lakeProgress.fishLevels[t.id],t.level);
   const id=await play(game,t.id,habitat);
   const view=context.lakeFishery.forecast(habitat,{...sky,run},bag.canFish);
   assert.equal(view.ids[t.school?0:1],t.id);
   const fish=bag.records[0],cm=state.fishing.fish[0].lengthMm/10;
   assert.deepEqual([fish.id,fish.species,fish.cm],[id,t.id,cm]);
   assert.ok(context.lakeProgress.nearLength(cm/100)<=1.33);
   assert.ok(await bag.moveFish(id,"room","bag"));
   assert.equal(bag.roomStock()[0].id,id);
   assert.ok(await bag.moveFish(id,"bag","room"));
   const quote=value(t.id,Math.round(cm*10));
   assert.equal(bag.value(fish),quote);
   assert.ok(await bag.sell([id],quote));
   assert.equal(bag.records.length,0);
   assert.deepEqual([bag.catalog[0].species,bag.catalog[0].cm,bag.catalog[0].at],[t.id,cm,0]);
   assert.equal(cloud.count(t.id),1);
   assert.equal(bag.coins,quote);
   assert.equal(state.balance,23);
   assert.deepEqual(state.fishing.journal[t.riverId],legacy);
 }
});

test("the standalone growth and progression demos remain one meal or catch before the promised unlock",()=>{
 const demo=query=>harness({path:"/shallows/",query:"?demo="+query}).inventory();
 const first=demo("growth&skill=ear");
 assert.equal(first.exp,0);
 assert.equal(first.feed("growth-sample",0).gain,10);
 assert.equal(first.level,2);
 const last=demo("growth&skill=star");
 assert.equal(last.feed("growth-sample",last.exp).gain,3);
 assert.equal(last.level,99);
 const next=demo("progress&level=9");
 assert.equal(next.angler.level,9);
 next.keep({species:8,id:"sample",cm:14});
 assert.equal(next.angler.level,10);
 assert.equal(next.canRod(1),true);
});

test("a pre-XP prototype save retains past credit, fish meal values, unlocked rods and upgrades",()=>{
 const game=harness({path:"/shallows/",query:""}),{context}=game;
 const fish={id:"kept",species:1,cm:30,seed:1,spot:"ボート",at:100};
 let saved={fish:[fish],archivedFish:[{...fish,id:"sold",species:0,cm:17}],
   legends:[{id:"released",cm:2200,seconds:60,spot:"竜の淵",at:120}],
   rods:{equipped:4,levels:[0,0,0,0,2]},exp:600,choice:0,meals:25,purse:{coins:12000}};
 context.localStorage={getItem:()=>JSON.stringify(saved),setItem:(_,s)=>{saved=JSON.parse(s);}};
 const bag=game.inventory();
 assert.equal(saved.fishingXP,undefined);
 assert.equal(bag.angler.xp,12+6+70);
 assert.equal(bag.rods.equipped,4);
 assert.equal(bag.rods.levels[4],2);
 assert.equal(bag.rodCost(4,2),12000);
 assert.equal(bag.form,0);
 assert.equal(bag.meals,25);
 assert.equal(bag.feed("kept",600).gain,21);
 bag.keep({...fish,id:"new"});
 assert.equal(bag.angler.xp,88+2);
 const restored=game.inventory();
 assert.equal(restored.exp,621);
 assert.equal(restored.angler.xp,90);
 assert.equal(restored.records[0].rewardVersion,2);
 assert.equal(restored.feed("new",621).gain,3);
 assert.equal(restored.upgradeRod(4,2,60),false);
 assert.equal(restored.coins,12000);
 assert.ok(restored.upgradeRod(4,2,12000));
 const final=game.inventory();
 assert.equal(final.coins,0);
 assert.equal(final.rods.levels[4],3);
 assert.equal(final.angler.xp,90);
 assert.equal(final.exp,624);
 assert.equal(final.catalog.length,4);
});

test("standalone throws respect migrant levels, local waters, 20% share and the independent G quote",()=>{
 const game=harness({path:"/shallows/",query:""}),{context}=game;
 let saved={fish:[],fishingXP:0};
 context.localStorage={getItem:()=>JSON.stringify(saved),setItem:(_,s)=>{saved=JSON.parse(s);}};
 const bag=game.inventory();
 vm.runInContext(read("fishing-calendar.js"),context);
 const cfg={season:1,time:1,weather:0,bait:0,run:6};
 const spot={habitat:"竜の淵",kind:"boat",label:"ボート"};
 const rolls=[];
 context.Math=Object.create(Math,{random:{value:()=>rolls.shift()??.5}});
 assert.equal(bag.canFish(54),false);
 assert.equal(context.lakeFishery.forecast(spot.habitat,cfg,bag.canFish).migrants.length,0);
 saved.fishingXP=20000;
 const skilled=game.inventory();
 const visible=context.lakeFishery.forecast(spot.habitat,cfg,skilled.canFish);
 assert.deepEqual(Array.from(visible.migrants),[52,54]);
 for(const [chance,choose,expected] of [[.199,0,52],[.199,.999,54],[.20,.999,null]]){
   rolls.push(.5,.99,chance,choose);
   const result=skilled.roll(spot,99,null,cfg);
   assert.equal(context.lakeSpecies[result.species].migrant?result.species:null,expected);
 }
 const fish=skilled.roll(spot,1,54,{...cfg,run:4});
 assert.equal(fish.species,54);
 assert.equal(skilled.value(fish),200);
 skilled.keep(fish);
 const restored=game.inventory();
 assert.equal(restored.records[0].cm,fish.cm);
 assert.equal(restored.catalog[0].species,54);
});

test("Leviathan's three runs replay in the server engine and only the released specimen enters the atlas",async()=>{
 const game=harness({compact:true,xp:54000,roll:limit=>limit===10000||limit===100000?0:Math.floor(limit/2)});
 assert.ok(await game.cloud.connect());
 game.bag=game.inventory();
 await play(game,5,"竜の淵");
 assert.equal(game.bag.records.length,0);
 assert.equal(game.bag.legends.length,1);
 const legend=game.bag.legends[0],status=game.nodes.get("catchStatus").textContent;
 assert.equal(legend.gearId,"pearl-shield");
 assert.ok(legend.accessoryName&&status.includes(legend.accessoryName));
 assert.ok(legend.dragonOffer);
 assert.match(status,/真珠貝の盾.*幻魚の餌 ×10.*海竜の気配/);
 assert.equal(game.cloud.specialCount("rare"),10);
 assert.equal(game.bag.catalog[0].cm,2200);
 assert.equal(progressView(game.state.fishing).lifetimeCatches,54001);
 assert.equal(game.orders.at(-1).trace.filter((dt,i,a)=>dt<0&&a[i-1]>0).length,3);
});

test("a mismatched delta recovers one full receipt without rerolling or charging bait twice",async()=>{
 const game=harness({compact:true});
 game.state.balance=0;
 game.state.fishing.lake.baits.flower=2;
 assert.ok(await game.cloud.connect());
 const original=game.server.requestShop;
 let request,attempts=0;
 game.server.requestShop=async(uid,order)=>{
   if(order.action!=="castLake")return original(uid,order);
   attempts++;
   if(!request){
     request=order;
     assert.equal(order.replyVersion,2);
     const reply=await original(uid,order);
     reply.baseSequence++;
     return reply;
   }
   assert.equal(order.requestId,request.requestId);
   assert.equal(order.replyVersion,undefined);
   assert.equal(order.reuseBalance,undefined);
   assert.equal(order.baseSequence,undefined);
   return {...await original(uid,{action:"state"}),replayed:true,event:{type:"lakeCast",castId:order.requestId}};
 };
 const result=await game.cloud.send("castLake",{kind:"boat",habitat:"灯りの浅瀬",target:8,season:1,time:1,weather:0,bait:1});
 assert.equal(attempts,2);
 assert.equal(result.balance,0);
 assert.equal(result.fishing.lake.baits.flower,1);
 assert.equal(game.cloud.cast.id,request.requestId);
 assert.equal(game.storage.size,0);
 assert.equal(game.state.sequence,1);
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
