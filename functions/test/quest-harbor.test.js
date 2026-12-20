"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {registerHooks}=require("node:module");
const {setTimeout:delay}=require("node:timers/promises");
const {publicCompanion}=require("../quest-lobby");
const {harborFiles}=require("../../quest/stage-harbor.cjs");

test("public town cat appearances discard names, levels, EXP and ownership",()=>{
  for(let coatId=0;coatId<6;coatId++)for(let selectedForm=0;selectedForm<3;selectedForm++){
    const look={coatId,selectedForm};
    assert.deepEqual(publicCompanion({...look,uid:"owner",name:"secret",level:42,exp:1200,auto:true}),look);
  }
  for(const invalid of [null,{}, {coatId:-1,selectedForm:0},{coatId:0,selectedForm:3},
    {coatId:6,selectedForm:1},{coatId:"2",selectedForm:0},{coatId:1,selectedForm:1.5}])
    assert.equal(publicCompanion(invalid),null);
});

test("staged pier chooses a single kitten without WebGL, supports a zero Pay start and recovers an interrupted departure",async t=>{
  const files=await harborFiles();
  for(const code of files.values())assert.doesNotMatch(code,/localStorage|quest-link\.js|shop-network\.mjs/);
  assert.match(files.get("dialogs.mjs"),/6匹の子猫/);
  const renders=[];
  const sceneError=new Error("WebGL unavailable");
  // Replace the GPU and canvas painters. Use the real harbor, meeting
  // controller, fallback, companion, scene ordering and pathfinding code.
  files.set("meeting-scene.mjs","export async function meetingScene(){ throw globalThis.sceneError; }");
  files.set("harbor-art.mjs","export function paintBoat(){} export function drawHarbor(){} export function harborHit(){}");
  files.set("town-tabby.mjs","export function drawTabby(ctx,cat){globalThis.renders.push(cat.coat)}");
  const hook=registerHooks({
    resolve(spec,context,next){
      if(context.parentURL&&spec.startsWith(".")){
        const url=new URL(spec,context.parentURL);
        if(url.pathname.endsWith("/quest/lake/growth.js"))return next("../../tools/mizukagami/shallows/growth.js",{...context,parentURL:require("node:url").pathToFileURL(__filename).href});
        if(url.pathname.includes("/quest/lake/town/"))return {url:url.href,shortCircuit:true};
      }
      return next(spec,context);
    },
    load(url,context,next){
      if(!url.includes("/quest/lake/town/"))return next(url,context);
      const source=files.get(url.split("/").at(-1));
      assert.ok(source,url);
      return {source,format:"module",shortCircuit:true};
    }
  });
  t.after(()=>hook.deregister());
  const log=[];
  const canvas={setTransform(){},clearRect(){},save(){},translate(){},scale(){},restore(){}};
  const elements=new Map();
  function node(){
    const listeners=new Map(),children=[],selectors=new Map();
    return {children,dataset:{},style:{},setAttribute(){},toggleAttribute(){},animate(){},focus(){},select(){},
      append(...items){children.push(...items);},replaceChildren(...items){children.splice(0,children.length,...items);},
      getContext:()=>canvas,getBoundingClientRect:()=>({width:800,height:480}),insertAdjacentHTML(){},after(){},remove(){},
      querySelector(k){if(!selectors.has(k))selectors.set(k,node());return selectors.get(k);},
      addEventListener(k,f){listeners.set(k,f);},click(){if(!this.disabled)return this.onclick?.();},
      close(){this.open=false;listeners.get("close")?.();}};
  }
  function $(id){if(!elements.has(id))elements.set(id,node());return elements.get(id);}
  const globals={document:{body:node(),head:node(),createElement:node,getElementById:$,
    querySelector:q=>q==="dialog[open]"?[...elements.values()].find(n=>n.open):$(q),
    querySelectorAll:()=>[...elements.values()].filter(n=>n.open)},
    location:{href:"http://127.0.0.1/quest/?firebaseEmulators",replace:url=>log.push(url)},
    history:{replaceState(){}},window:node(),innerWidth:800,innerHeight:480,devicePixelRatio:1,
    matchMedia:()=>({matches:true}),requestAnimationFrame(){},cancelAnimationFrame(){},renders,sceneError};
  for(const [k,v] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{value:v,configurable:true});
    t.after(()=>{if(old)Object.defineProperty(globalThis,k,old);else delete globalThis[k];});
  }
  t.mock.method(console,"warn",(_message,error)=>assert.equal(error,sceneError));
  const {createGame,tickPath}=await import("../../quest/game-core.mjs");
  const {createHarbor}=await import("../../quest/harbor.mjs");
  const game=createGame(),dock=createHarbor({game,openDialog:d=>d.open=true,message(){},chime(){},updateAction(){},stopWalking(){game.path=[];}});
  const view={balance:0,fishing:{schemaVersion:2,bait:0,lifetimeCatches:0,lake:{boat:false,companion:null}}};
  const lake=view.fishing.lake;
  const commerce={refresh:async()=>view,refreshFacility:async()=>view,fishingNow:()=>Date.UTC(2026,11,19,16),current:()=>view,locked:()=>false,async harborOrder(cmd){
    log.push(cmd);
    const prior=structuredClone(view);
    if(cmd.action==="guildBait")view.fishing.bait=3;
    if(cmd.action==="adoptCat")lake.companion={...cmd,selectedForm:0,auto:true,exp:0};
    if(cmd.action==="buyBoat")lake.boat=true;
    if(cmd.action==="departLake")lake.away=true;
    if(cmd.action==="returnTown")lake.away=false;
    dock.receive(view,prior,cmd);
    return view;
  }};
  assert.equal(dock.visible(),false,"hide the pier until an authenticated state arrives");
  dock.connect({commerce,lobby:{syncCompanion(){},syncZone(){},publish(){}},field:{resize(){}}});
  // Save version alone grants no access. Closed accounts retain the normal
  // map, even when another player's lobby presence contains a cat.
  for(const access of [undefined,"closed"]){
    view.fishing.lakeAccess=access;dock.receive(view);await delay(5);
    assert.equal(dock.visible(),false);
    assert.equal(dock.walk(game),false);
    assert.equal(dock.hit(dock.sign.x,dock.sign.y),false);
    assert.equal(dock.interaction({zone:"town",player:dock.target}),null);
    assert.equal($("my-tabby").hidden,true);
    assert.equal($("town-zoom").hidden,true);
    $("town-zoom").click();
    assert.equal(dock.zoom(),false);
    const ordered=[];
    dock.walkers({game,ordered,visitors:new Map([[1,{peer:{cat:{coatId:2,selectedForm:0}}}]])});
    assert.deepEqual(ordered,[]);
    await dock.enter();
    assert.ok(!$("harbor-dialog").open);
  }
  view.fishing.lakeAccess="paused";dock.receive(view);await delay(5);
  assert.equal(dock.visible(),true);
  assert.equal(dock.hit(dock.sign.x,dock.sign.y),true);
  assert.equal(dock.walk(game),true);
  while(game.path.length>1)tickPath(game);
  assert.equal(game.path[0],"harbor");
  assert.equal(dock.interaction(game)?.id,"harbor");
  await dock.enter();
  assert.equal($("pier-meet").hidden,true);
  assert.equal($("my-tabby").hidden,true);
  assert.match(dock.place.detail,/休止中/);
  await $("pier-action").click();
  assert.deepEqual(log,[]);
  $("harbor-dialog").close();
  $("town-zoom").click();assert.equal(dock.zoom(),true);
  await dock.enter();
  view.fishing.lakeAccess="closed";dock.receive(view);await delay(5);
  assert.equal(dock.visible(),false);
  assert.equal(dock.zoom(),false);
  assert.equal($("harbor-dialog").open,false);
  await dock.enter();assert.equal($("harbor-dialog").open,false);
  view.fishing.lakeAccess="open";dock.receive(view);await delay(5);
  assert.equal(dock.visible(),true);
  await dock.enter();
  for(let i=0;i<30&&$("meet-overview").hidden;i++)await delay(5);
  assert.deepEqual(renders,[0,1,2,3,4,5]);
  $("meet-line").children[3].click();$("meet-pet").click();
  assert.equal(log.length,0);
  $("meet-adopt").click();
  await $("meet-yes").click();
  assert.deepEqual(log[0],{action:"adoptCat",coatId:3,name:"サバトラ"});
  $("meet-walk").click();await delay(5);
  $("my-tabby").click();assert.equal($("my-tabby-dialog").open,true);$("my-tabby-dialog").close();
  await dock.enter();
  assert.ok($("pier-action").disabled);
  await $("practice-bait").click();
  assert.deepEqual(log.at(-1),{action:"guildBait",day:"2026-12-20"});
  assert.equal(view.fishing.bait,3);
  view.fishing.lifetimeCatches=60;dock.receive(view);await delay(5);
  await $("pier-action").click();await $("pier-action").click();
  assert.deepEqual(log.at(-1),{action:"buyBoat",expectedCost:0});
  await $("pier-action").click();
  assert.equal(log.at(-1),"/quest/lake/?firebaseEmulators");
  $("harbor-dialog").close();
  dock.receive(view);await delay(5);
  assert.equal($("harbor-dialog").open,true);
  assert.equal($("pier-action").textContent,"湖の続きへ");
  view.fishing.lakeAccess="paused";dock.receive(view);await delay(5);
  assert.match($("pier-message").textContent,/休止中/);
  const before=log.length;
  await $("pier-action").click();
  assert.equal(log.length,before);
  view.fishing.lakeAccess="closed";dock.receive(view);await delay(5);
  assert.equal(dock.visible(),true);
  assert.equal($("harbor-dialog").open,true);
  await $("pier-back").click();
  assert.equal(log.at(-1).action,"returnTown");
  assert.equal(lake.away,false);
  await delay(5);
  assert.equal(dock.visible(),true,"keep an existing cat after access is withdrawn");
  $("my-tabby").click();
  assert.equal($("my-tabby-dialog").open,true);
  assert.equal($("tabby-edit").disabled,true);
  $("my-tabby-dialog").close();
  view.fishing.lakeAccess="open";dock.receive(view);await delay(5);
  location.href="https://example.test/quest/?firebaseEmulators&debug";
  await dock.enter();await $("pier-action").click();
  assert.equal(log.at(-1),"/quest/lake/");
  await delay(5);
});
