"use strict";

// All purchases, turns and loot below belong to freshly provisioned loopback demo guests.
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const os=require("node:os");
const path=require("node:path");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {provision,go,close,balance,bag,selectGear,enter,enterTerrainScenario,questView}=require("./qa-quest-shop.cjs");
const corePromise=import("../quest-engine/game-core.mjs");
const directions=[["left",-1,0],["right",1,0],["up",0,-1],["down",0,1]];

function reply(page,match) {
  return page.waitForResponse(response=>{
    if(!response.url().endsWith("/questShopAction") || response.request().method()!=="POST")return false;
    return match(response.request().postDataJSON().data);
  },{timeout:18000}).then(async response=>{
    const data=await response.json();assert.ok(data.result,JSON.stringify(data));return data.result;
  });
}
async function pressTurn(page,action) {
  const pending=reply(page,data=>action==="herb"?data.action==="use" && data.item==="herb":
    data.action==="runTurn" && data.command.type==="battle" && data.command.action===action);
  const [view]=await Promise.all([pending,page.locator('[data-battle="'+action+'"]').tap()]);
  return view;
}
function equipped(view) {
  return Object.fromEntries(Object.entries(view.equipped).map(([slot,id])=>[slot,view.gear.find(g=>g.id===id)]));
}
function safeDirection(core,game,previous) {
  const {x,y}=game.player;
  const choices=directions.filter(([,dx,dy])=>core.tileAt(game,x+dx,y+dy)==="floor" && core.isWalkable(game,x+dx,y+dy));
  return (choices.find(([,dx,dy])=>previous?.x===x+dx && previous?.y===y+dy) || choices[0])?.[0];
}
async function encounter(page,start) {
  const core=await corePromise,game=core.createGame({xp:start.adventure.xp});
  core.setGearLoadout(game,equipped(start));core.restoreExpedition(game,start.run.snapshot);
  let previous;
  // Stay on ordinary floor so no stairs or chests interrupt the encounter test.
  for(let n=0;n<30;n++) {
    const direction=safeDirection(core,game,previous);
    assert.ok(direction,"a reachable ordinary floor");
    previous={...game.player};
    const expected=core.step(game,direction);
    const pending=reply(page,data=>data.action==="runTurn" && data.command.type==="walk" &&
      data.command.directions.length===1 && data.command.directions[0]===direction);
    const key="Arrow"+direction[0].toUpperCase()+direction.slice(1);
    const [view]=await Promise.all([pending,page.keyboard.press(key)]).catch(async error=>{
      console.error("Walk failed",n,key,await page.locator("#location,#message,#sync-text,dialog[open] h2").allTextContents());
      throw error;
    });
    assert.equal(view.event?.type,expected.type);
    if(expected.type==="encounter") {
      await page.locator("#battle-dialog[open]").waitFor();
      assert.equal(await page.locator("#battle-name").innerText(),view.run.snapshot.battle.name);
      await page.locator("#battle-monster[data-variant]").evaluate(image=>image.decode());
      return view;
    }
  }
  assert.fail("no encounter after 30 steps");
}
async function screenshot(page,files,name) {
  if(files)await page.screenshot({path:path.join(files,name+".png")});
}
async function batchedWalk(browser) {
  const {page,errors}=await provision(browser,15,"歩行を調べる旅人");
  await go(page,"shop","shop-dialog");
  await page.locator('[data-buy="scroll"]').tap();await balance(page,0);await close(page,"shop-dialog");
  await enterTerrainScenario(page,6);
  await page.setViewportSize({width:1280,height:900});
  await page.waitForFunction(()=>document.querySelector("#field").width===768);

  const start=await questView(page),core=await corePromise;
  const game=core.restoreExpedition(core.createGame(),start.run.snapshot);
  const target={x:4,y:8};
  assert.ok(core.walkTo(game,target.x,target.y));
  const path=game.path.slice();
  assert.equal(path.length,12);
  for(const direction of path)assert.deepEqual(core.step(game,direction),{type:"move"});
  const sent=[];
  page.on("request",request=>{
    if(request.url().endsWith("/questShopAction") && request.method()==="POST")sent.push(request.postDataJSON().data);
  });
  const field=page.locator("#field");
  const position=await field.evaluate((canvas,{x,y})=>{
    const box=canvas.getBoundingClientRect();
    return {x:(x+.5)*32*box.width/canvas.width,y:(y+.5)*32*box.height/canvas.height};
  },target);
  const saved=reply(page,data=>data.action==="runTurn" && data.revision===start.run.revision+2);
  await field.tap({position});
  const last=await saved;
  assert.deepEqual(sent.filter(order=>order.action==="runTurn").map(order=>order.command),[
    {type:"walk",directions:path.slice(0,5)},
    {type:"walk",directions:path.slice(5,10)},
    {type:"walk",directions:path.slice(10)},
  ]);
  assert.deepEqual(last.run.snapshot.player,game.player);
  assert.equal(last.run.snapshot.stepsToEncounter,game.stepsToEncounter);
  await page.reload();
  await page.locator("#location").filter({hasText:"地下1階"}).waitFor();
  assert.deepEqual((await questView(page)).run,last.run);
  console.log("PASS a 12-tile map tap sent 5 + 5 + 2 directions, including the idle flush, and restored the exact saved position");

  const direction=safeDirection(core,game);
  assert.deepEqual(core.step(game,direction),{type:"move"});
  sent.length=0;
  const stepSaved=reply(page,data=>data.action==="runTurn" && data.command.type==="walk");
  await page.keyboard.press("Arrow"+direction[0].toUpperCase()+direction.slice(1));
  await bag(page);
  const used=reply(page,data=>data.action==="use" && data.item==="scroll");
  await page.locator('[data-use="scroll"]').tap();
  const [moved,returned]=await Promise.all([stepSaved,used]);
  assert.deepEqual(moved.run.snapshot.player,game.player);
  assert.deepEqual(sent.filter(order=>order.action!=="state").map(order=>order.action),["runTurn","use"]);
  assert.equal(returned.event.reason,"scroll");assert.equal(returned.run,null);assert.equal(returned.inventory.scroll,0);
  await page.locator("#location").filter({hasText:"こもれびの街"}).waitFor();
  assert.deepEqual(errors,[]);await page.context().close();
  console.log("PASS a pending single step settled before a bag action consumed the scroll and returned to town");
}
async function leaveResult(page) {
  await page.locator("#battle-continue:not([hidden]), #companion-recruit:not([hidden])").first().waitFor();
  if(await page.locator("#companion-recruit").isVisible()) {
    await Promise.all([reply(page,data=>data.action==="recruitCompanion" && !data.accept),page.locator("#companion-decline").tap()]);
  }
  await Promise.all([
    page.locator("#battle-dialog").evaluate(dialog=>new Promise(resolve=>dialog.addEventListener("close",()=>resolve(true),{once:true}))),
    page.locator("#battle-continue").tap(),
  ]);
  await page.locator("#battle-dialog").waitFor({state:"hidden"});
}
async function normalRun(browser,files) {
  const {page,errors}=await provision(browser,60,"坑道の剣士");
  page.setDefaultTimeout(20000);
  page.on("pageerror",error=>console.error("Page error",error.message));
  await go(page,"forge","forge-dialog");await selectGear(page,"weapon","iron");
  await page.locator("#buy-gear").tap();await balance(page,25);
  await page.locator("#equip").tap();await page.locator("#forge-dialog").waitFor({state:"hidden"});
  await go(page,"shop","shop-dialog");await page.locator('[data-buy="herb"]').tap();await balance(page,20);await close(page,"shop-dialog");
  await enter(page);
  assert.equal(await page.locator('[data-place^="monster-"]').count(),0);
  let view=await questView(page);
  for(let wins=0;wins<3;wins++) {
    view=await encounter(page,view);
    if(wins===0) {
      view=await pressTurn(page,"guard");
      const interrupted=structuredClone(view.run.snapshot);
      await page.reload();
      await page.locator("#battle-dialog[open]").waitFor();
      const resumed=await questView(page);
      assert.deepEqual(resumed.run.snapshot,interrupted);
      assert.equal(await page.locator("#battle-name").innerText(),interrupted.battle.name);
      assert.equal(await page.locator("#battle-enemy-hp").innerText(),interrupted.battle.hp+" / "+interrupted.battle.maxHp);
      assert.equal(await page.locator("#quest-hp").textContent(),interrupted.hp+" / 20");
      const before=view.inventory.herb;
      view=await pressTurn(page,"herb");
      assert.equal(view.inventory.herb,before-1);
      await page.locator("#battle-log").filter({hasText:"薬草"}).waitFor();
      await screenshot(page,files,"random-battle-mobile");
    }
    const xp=view.adventure.xp;
    while(view.run?.snapshot.battle)view=await pressTurn(page,"attack");
    assert.equal(view.event.outcome,"victory");
    assert.equal(view.adventure.xp,xp+view.event.xpGain);
    await page.locator("#battle-log").filter({hasText:"経験値"}).waitFor();
    await leaveResult(page);
  }
  const {adventureProgress}=await corePromise;
  assert.equal(adventureProgress(view.adventure.xp).level,2);assert.equal(view.adventure.xp,24);
  await page.locator("[data-adventure-level]").first().filter({hasText:"2"}).waitFor();
  view=await encounter(page,view);
  view=await pressTurn(page,"flee");
  assert.equal(view.adventure.xp,24);
  if(view.event.outcome==="escaped"){await leaveResult(page);view=await encounter(page,view);}
  for(let i=0;i<35 && view.run;i++)view=await pressTurn(page,"guard");
  assert.equal(view.lastOutcome.kind,"lost");assert.equal(view.run,null);
  assert.deepEqual(view.gear,[]);assert.equal(adventureProgress(view.adventure.xp).level,2);assert.equal(view.adventure.xp,24);
  await page.locator("#location").filter({hasText:"こもれびの街"}).waitFor();
  await page.reload();await page.locator("#weapon-name").filter({hasText:"装備なし"}).waitFor();
  assert.equal(await page.locator("[data-adventure-level]").first().innerText(),"2");
  assert.equal(await page.locator("#quest-hp").textContent(),"1 / 22");
  assert.equal((await questView(page)).adventure.xp,24);
  assert.deepEqual(errors,[]);
  console.log("PASS natural walks triggered encounters, guard/herb/reload, three first-floor wins, flee, level 2 and 24 XP after total gear loss");
  await page.context().close();
}
function dbValue(value) {
  if(value===null)return {nullValue:null};
  if(Array.isArray(value))return {arrayValue:{values:value.map(dbValue)}};
  if(typeof value==="number")return {integerValue:String(value)};
  if(typeof value==="boolean")return {booleanValue:value};
  if(typeof value==="string")return {stringValue:value};
  return {mapValue:{fields:Object.fromEntries(Object.entries(value).map(([k,v])=>[k,dbValue(v)]))}};
}
function findDrainSword(core,multiSlots) {
  for(let seed=0;seed<500000;seed++) {
    const loot=core.gearDrop(seed,30,"chest");
    const abilities=loot.abilities || [];
    if(abilities.filter(a=>a.id==="multiHit").length===multiSlots &&
       abilities.filter(a=>a.id==="lifeSteal").length===3-multiSlots) {
      return {id:"qa-deep-drain-"+multiSlots,gearId:loot.gearId,level:3,abilities};
    }
  }
  assert.fail("no matching LR chest drop for the drain fixture");
}
async function deepFixture(browser,files,multiSlots=0) {
  // Use an isolated guest and the real loot/turn generators to exercise rare builds.
  const {page,uid,errors}=await provision(browser,0,"深層の剣士");
  const fresh=await questView(page),core=await corePromise;
  const blade=multiSlots?findDrainSword(core,multiSlots):{id:"qa-deep-star-ring",gearId:"star-ring",level:3,abilities:[
    {id:"multiHit",value:25},{id:"critRate",value:7},{id:"critDamage",value:50}]};
  const gear=[...fresh.gear,blade],slots={...fresh.equipped,weapon:blade.id};
  const loadout=equipped({gear,equipped:slots});
  let xp=0;
  while(core.adventureProgress(xp).level<30)xp=core.adventureProgress(xp).nextLevelXp;
  let snapshot,expected,expectedHp,expectedMaxHp;
  for(let seed=1;seed<=3000 && !snapshot;seed++) {
    const game=core.createGame({xp});core.setGearLoadout(game,loadout);core.beginExpedition(game,seed,30);
    let previous;
    for(let n=0;n<24 && !game.battle;n++) {
      const direction=safeDirection(core,game,previous);if(!direction)break;
      previous={...game.player};core.step(game,direction);
    }
    if(!game.battle || !game.battle.variant)continue;
    if(multiSlots)game.hp=core.maxHp(game)-24;
    const before=core.serializeExpedition(game),event=core.replayCommand(game,{type:"battle",action:"attack"});
    const hits=event.messages.filter(line=>/^(?:会心！ )?\d+ダメージ。$/.test(line)).length;
    const drain=event.messages.some(line=>line.includes("ダメージ吸収でHPが"));
    const showcase=multiSlots?drain && hits===1+multiSlots:
      event.messages.includes("連撃！") && event.messages.filter(line=>line.startsWith("会心！")).length===2;
    if(!showcase)continue;
    const hpAfterAttack=game.hp,maxHpAfterAttack=core.maxHp(game);
    let outcome=event.outcome;
    while(outcome==="ongoing")outcome=core.replayCommand(game,{type:"battle",action:"attack"}).outcome;
    if(outcome==="victory"){snapshot=before;expected=event.messages;expectedHp=hpAfterAttack;expectedMaxHp=maxHpAfterAttack;}
  }
  assert.ok(snapshot,"a reproducible showcase turn");
  const payload={adventure:{...fresh.adventure,xp,checkpointFloor:30},gear,equipped:slots,
    run:{id:"qa-deep-battle-0001",revision:0,peakFloor:30,snapshot,finds:[]}};
  const url=new URL("http://127.0.0.1:8080/v1/projects/demo-gazostadium/databases/(default)/documents/questInventories/"+encodeURIComponent(uid));
  for(const k of Object.keys(payload))url.searchParams.append("updateMask.fieldPaths",k);
  url.searchParams.set("currentDocument.exists","true");
  const seeded=await fetch(url,{method:"PATCH",headers:{Authorization:"Bearer owner","Content-Type":"application/json"},body:JSON.stringify({fields:dbValue(payload).mapValue.fields})});
  assert.ok(seeded.ok,await seeded.text());
  await page.reload();await page.locator("#battle-dialog[open]").waitFor();
  await page.locator("#battle-monster").evaluate(image=>image.decode());
  assert.equal(await page.locator("#battle-monster").getAttribute("data-variant"),String(snapshot.battle.variant));
  const result=await pressTurn(page,"attack");
  assert.deepEqual(result.event.messages,expected);
  const log=page.locator("#battle-log");
  await log.filter({hasText:"連撃！"}).waitFor();
  if(multiSlots) {
    await log.filter({hasText:"ダメージ吸収でHPが"}).waitFor();
    assert.equal((await log.innerText()).split("\n").filter(line=>/^(?:会心！ )?\d+ダメージ。$/.test(line)).length,1+multiSlots);
    assert.equal(result.run.snapshot.hp,expectedHp);
    assert.equal(await page.locator("#battle-dialog [data-hp]").textContent(),expectedHp+" / "+expectedMaxHp);
  } else assert.equal((await log.innerText()).match(/会心！/g)?.length,2);
  const label=multiSlots?"drain-"+multiSlots+"-multi-slots":"deep-double-critical";
  await screenshot(page,files,label+"-mobile");
  let view=result;
  while(view.run?.snapshot.battle)view=await pressTurn(page,"attack");
  assert.equal(view.event.outcome,"victory");await leaveResult(page);
  await bag(page);const card=page.locator('[data-instance="'+blade.id+'"]');
  await card.waitFor();
  assert.deepEqual(await card.locator("[data-ability]").evaluateAll(rows=>rows.map(row=>row.dataset.ability)),blade.abilities.map(a=>a.id));
  if(files){
    await card.evaluate(element=>element.scrollIntoView({block:"center",behavior:"instant"}));
    await screenshot(page,files,multiSlots?label+"-sword-mobile":"three-ability-sword-mobile");
  }
  assert.deepEqual(errors,[]);
  console.log("PASS B30 LR sword",blade.abilities,expected);
  await page.context().close();
}
async function run() {
  const files=process.argv.includes("--screenshots")?await fs.mkdtemp(path.join(os.tmpdir(),"hariai-monsters-qa-")):null;
  if(files)console.log("Combat screenshots",files);
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try {
    if(process.argv.includes("--walk"))return await batchedWalk(browser);
    if(!process.argv.includes("--drain")){await batchedWalk(browser);await normalRun(browser,files);await deepFixture(browser,files);}
    await deepFixture(browser,files,2);await deepFixture(browser,files,1);
  }
  finally {await browser.close();}
}
run().then(()=>process.exit(0),error=>{console.error(error);process.exit(1);});
