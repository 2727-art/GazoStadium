"use strict";

// Requires the local demo-gazostadium emulators and the quest on port 4178.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {openPlayer,probeSdk,origin} = require("./qa-quest-town.cjs");
const town = origin + "/quest/?firebaseEmulators=";
const project = "demo-gazostadium";
const documents = "http://127.0.0.1:8080/v1/projects/"+project+"/databases/(default)/documents";
const owner = {Authorization:"Bearer owner"};

async function provision(browser, opening, name) {
  // Opening a static page lets us populate only this new guest's legacy balance
  // before its first economic operation initializes the real wallet and ledger.
  const player=await openPlayer(browser,name,true,origin+"/robots.txt?firebaseEmulators");
  const uid=await probeSdk(player.page);
  const wallet=documents+"/wallets/"+encodeURIComponent(uid);
  assert.equal((await fetch(wallet,{headers:owner})).status,404,"fresh emulator wallet");
  const legacy=new URL("http://127.0.0.1:9000/online/economy/"+encodeURIComponent(uid)+"/points.json");
  legacy.searchParams.set("ns",project+"-default-rtdb");
  assert.equal(await (await fetch(legacy,{headers:owner})).json(),null,"fresh demo guest");
  if(opening) {
    const result=await fetch(legacy,{method:"PUT",headers:{...owner,"Content-Type":"application/json"},body:JSON.stringify(opening)});
    assert.equal(result.ok,true);
  }
  await player.page.goto(town);
  return {...player,wallet,uid};
}

async function go(page,where,dialog) {
  await page.locator("#loading").waitFor({state:"hidden"});
  await page.locator('[data-place="'+where+'"]').tap();
  await page.locator("#"+dialog+"[open]").waitFor();
}
async function close(page,id) {
  await page.locator("#"+id+" .close").tap();
  await page.locator("#"+id).waitFor({state:"hidden"});
}
async function waitNumber(page,selector,expected) {
  await page.waitForFunction(({selector,expected})=>Array.from(document.querySelectorAll(selector)).some(el=>{
    const text=el.textContent.replaceAll(",","");
    return el.getClientRects().length && Number(text.match(/\d+/)?.[0])===expected;
  }),{selector,expected},{timeout:20000});
}
async function balance(page,value) {
  try {await waitNumber(page,"[data-shop-balance]",value);}
  catch(error) {
    const dialog=page.locator("dialog[open]");
    console.error("Expected "+value+" Pay; current shop:",await dialog.innerText());
    throw error;
  }
}
const count=(page,item,value)=>waitNumber(page,'[data-count="'+item+'"]',value);
async function bag(page) {
  await page.locator("#bag-button").tap();
  await page.locator("#bag-dialog[open]").waitFor();
}
async function ready(page,selector) {
  await page.waitForFunction(selector=>document.querySelector(selector)?.disabled===false,selector);
}
async function insufficient(player) {
  const {page}=player;
  await go(page,"forge","forge-dialog");
  await balance(page,0);
  await page.locator("#forge-dialog [data-trade-status]").filter({hasText:"ミッション"}).waitFor();
  assert.equal(await page.locator("#upgrade-shield").isDisabled(),true);
  assert.match(await page.locator("#shield-name").innerText(),/木の盾/);
  assert.match(await page.locator("#weapon-name").innerText(),/木の剣/);
  for(const [slot,price] of [["weapon",35],["shield",40]]) {
    await selectGear(page,slot,"iron");
    assert.match(await page.locator("#buy-gear").innerText(),new RegExp(price+" Pay"));
    assert.equal(await page.locator("#buy-gear").isDisabled(),true);
    assert.equal(await page.locator("#equip").isVisible(),false);
    assert.equal(await page.locator("#upgrade-shield").isVisible(),false);
  }
  await close(page,"forge-dialog");
  await page.setViewportSize({width:1280,height:900});
  await page.waitForFunction(()=>document.querySelector("#field").width===768);
  const field=page.locator("#field");
  const point=await field.evaluate(async canvas=>{
    const {TOWN_OBJECTS,TILE}=await import("/quest/game-core.mjs");
    const shop=TOWN_OBJECTS.find(object=>object.id==="shop");
    const rect=canvas.getBoundingClientRect();
    return {x:rect.width*shop.x*TILE/canvas.width,y:rect.height*(shop.y*TILE-32)/canvas.height};
  });
  await field.tap({position:point});
  await page.locator("#shop-dialog[open]").waitFor();
  await balance(page,0);
  await page.locator("#shop-dialog [data-trade-status]").filter({hasText:"ミッション"}).waitFor();
  for(const id of ["herb","scroll"]) assert.equal(await page.locator('[data-buy="'+id+'"]').isDisabled(),true);
  const record=await (await fetch(player.wallet,{headers:owner})).json();
  assert.equal(Number(record.fields.balance.integerValue),0);
  await close(page,"shop-dialog");
  console.log("PASS a fresh wallet starts at zero and insufficient funds cannot buy or upgrade");
}
async function selectGear(page,slot,material) {
  await page.locator('[data-forge-slot="'+slot+'"]').tap();
  await page.locator('[data-'+slot+'="'+material+'"]').tap();
}
async function enter(page) {
  await page.locator('[data-place="gate"]').tap();
  await page.waitForFunction(()=>document.querySelector("#location").textContent.includes("地下1階"));
}
// Keep terrain, trade and item-use tests deterministic. Random encounters and
// individual battle commands are exercised separately by qa-quest-monsters.
async function enterTerrainScenario(page,seed,floor=1) {
  if(floor===1)await enter(page);
  else {
    await go(page,"gate","entry-dialog");
    await page.locator("#checkpoint-floor").fill(String(floor));
    await page.locator('#checkpoint-form button[type="submit"]').tap();
    await page.locator("#location").filter({hasText:"地下"+floor+"階"}).waitFor();
  }
  const view=await questView(page);
  assert.equal(view.run.snapshot.floor,floor);
  const ref=new URL(documents+"/questInventories/"+encodeURIComponent(view.ownerUid));
  ref.searchParams.set("currentDocument.exists","true");
  const fields={stepsToEncounter:{integerValue:"1000"}};
  if(seed!==undefined) {
    assert.equal(view.run.revision,0,"only seed a newly entered test expedition");
    const {generateDungeon}=await import("../quest-engine/game-core.mjs");
    const {x,y}=generateDungeon(seed,floor).up;
    fields.seed={integerValue:String(seed)};
    fields.player={mapValue:{fields:{x:{integerValue:String(x)},y:{integerValue:String(y)},facing:{stringValue:"down"}}}};
  }
  for(const key of Object.keys(fields))ref.searchParams.append("updateMask.fieldPaths","run.snapshot."+key);
  const snapshot={mapValue:{fields}};
  const run={mapValue:{fields:{snapshot}}};
  const response=await fetch(ref,{method:"PATCH",headers:{...owner,"Content-Type":"application/json"},
    body:JSON.stringify({fields:{run}})});
  assert.ok(response.ok,await response.text());
  // Local movement prediction also needs the fixture's updated encounter distance.
  await page.reload();
  await page.locator("#location").filter({hasText:"地下"+floor+"階"}).waitFor();
}
async function questView(page) {
  return page.evaluate(async()=>{
    const {requestShop,shopOwner}=await import("/quest/shop-network.mjs?v=expedition-v1");
    return requestShop(await shopOwner(),{action:"state"});
  });
}
async function nearestTile(page,kind) {
  const snapshot=(await questView(page)).run.snapshot;
  return page.locator("#field").evaluate(async (field,{snapshot,kind})=>{
    const {createGame,restoreExpedition,walkTo,TILE}=await import("/quest/game-core.mjs");
    const game=restoreExpedition(createGame(),snapshot);
    let target;
    game.dungeon.grid.forEach((row,y)=>row.forEach((tile,x)=>{
      if(tile===kind && walkTo(game,x,y) && (!target || game.path.length<target.length))
        target={x,y,length:game.path.length};
    }));
    if(!target)throw new Error("No reachable "+kind+" on current floor");
    const rect=field.getBoundingClientRect();
    return {x:(target.x+0.5)*TILE*rect.width/field.width,y:(target.y+0.5)*TILE*rect.height/field.height};
  },{snapshot,kind});
}
async function breakWall(page,wood) {
  await page.setViewportSize({width:1280,height:900});
  await page.waitForFunction(()=>document.querySelector("#field").width===768);
  await enterTerrainScenario(page);
  const canvas=page.locator("#field");
  const position=await nearestTile(page,"vein");
  await canvas.tap({position});
  if(wood) {
    await page.locator("#message").filter({hasText:"木の剣の一撃で結晶壁にひび"}).waitFor();
    await canvas.tap({position});
  }
  await page.locator("#message").filter({hasText:(wood?"木の剣":"鉄の剣")+"で結晶壁を砕いた"}).waitFor();
  await page.locator('[data-place="up"]').tap();
  await page.waitForFunction(()=>document.querySelector("#location").textContent.includes("こもれびの街"));
  await page.setViewportSize({width:390,height:844});
  console.log("PASS breaking a fresh crystal wall took "+(wood?"two wooden sword strikes":"one iron sword strike"));
}
async function portrait(observer,name,appearance) {
  const peer=observer.locator('#town-peers [data-appearance^="'+appearance+'"]').filter({hasText:name});
  await peer.waitFor({timeout:25000});
  return peer.locator("canvas").evaluate(canvas=>canvas.toDataURL());
}
async function reachShards(page) {
  await page.setViewportSize({width:1280,height:900});
  await page.waitForFunction(()=>document.querySelector("#field").width===768);
  await page.locator("#field").tap({position:await nearestTile(page,"shards")});
  await page.locator("#message").filter({hasText:"結晶床"}).waitFor();
  await page.setViewportSize({width:390,height:844});
}

async function shopping(player,observer,screenshots) {
  const {page,wallet}=player;
  await go(page,"forge","forge-dialog");
  let funds=435;
  await balance(page,funds);
  for(const [material,prices] of [["wood",[20,40,60]],["iron",[30,60,90]]]) {
    await selectGear(page,"shield",material);
    if(material==="iron") {
      assert.equal(await page.locator("#equip").isVisible(),false);
      await page.locator("#buy-gear").tap();
      await balance(page,funds-=40);
      assert.match(await page.locator("#shield-name").innerText(),/木/);
    }
    for(const cost of prices) {
      await ready(page,"#upgrade-shield");
      assert.match(await page.locator("#upgrade-shield").innerText(),new RegExp(cost+" Pay"));
      // Explicit purchases across successive prices, independent of the double-tap guard.
      await page.locator("#upgrade-shield").focus();
      await page.keyboard.press("Enter");
      await balance(page,funds-=cost);
    }
    assert.equal(await page.locator("#upgrade-shield").isDisabled(),true);
    assert.match(await page.locator("#upgrade-shield").innerText(),/最高/);
  }
  await page.locator("#equip").tap();
  await page.locator("#forge-dialog").waitFor({state:"hidden"});
  assert.match(await page.locator("#shield-name").innerText(),/鉄.*3/);
  const oldPortrait=await portrait(observer,"鍛冶屋の旅人","hero-iron-wood");
  await go(page,"forge","forge-dialog");
  await selectGear(page,"weapon","iron");
  await ready(page,"#buy-gear");
  assert.match(await page.locator("#buy-gear").innerText(),/35 Pay/);
  if(screenshots)await page.screenshot({path:path.join(screenshots,"iron-sword-forge-mobile.png")});
  await page.locator("#buy-gear").tap();
  await balance(page,funds-=35);
  assert.match(await page.locator("#weapon-name").innerText(),/木/);
  await page.locator("#equip").tap();
  await page.locator("#forge-dialog").waitFor({state:"hidden"});
  assert.match(await page.locator("#weapon-name").innerText(),/鉄の剣/);
  const newPortrait=await portrait(observer,"鍛冶屋の旅人","hero-iron-iron");
  assert.notEqual(oldPortrait,newPortrait,"the other guest's painted portrait switches sword overlays");
  console.log("PASS iron shield and sword purchases precede equip, six shield upgrade prices match, and the peer sees the sword change");
  await breakWall(page,false);
  await go(page,"shop","shop-dialog");
  await balance(page,60);
  await ready(page,'[data-buy="herb"]');
  if(screenshots) {
    await page.setViewportSize({width:1280,height:900});
    await page.waitForFunction(()=>{
      const field=document.querySelector("#field");
      const pixel=field.getContext("2d").getImageData(80,80,1,1).data;
      return field.width===768 && pixel[1]>0;
    });
    await page.screenshot({path:path.join(screenshots,"item-shop-desktop.png")});
    await page.setViewportSize({width:390,height:844});
    await page.locator("#shop-dialog").screenshot({path:path.join(screenshots,"item-shop.png")});
  }
  // Lose one response after the emulator commits the order, then retry from the actual UI.
  const endpoint="http://127.0.0.1:5001/demo-gazostadium/us-central1/questShopAction";
  let responseDropped=false;
  await page.route(endpoint,async route=>{
    const request=route.request();
    if(!responseDropped && request.method()==="POST" && request.postDataJSON()?.data?.action==="buy") {
      const result=await route.fetch();
      assert.equal(result.ok(),true);
      responseDropped=true;
      return route.abort("connectionreset");
    }
    return route.fallback();
  });
  await page.locator('[data-buy="herb"]').tap();
  await page.locator("#shop-dialog [data-trade-retry]").tap();
  assert.equal(responseDropped,true);
  await balance(page,55);
  await count(page,"herb",1);
  console.log("PASS lost purchase response recovered via the retry button with a single charge and item");
  await page.unroute(endpoint);
  await page.locator('[data-buy="scroll"]').tap();
  await balance(page,40);
  await close(page,"shop-dialog");
  await page.reload();
  await bag(page);
  await count(page,"herb",1);await count(page,"scroll",1);
  assert.equal(await page.locator('[data-use="herb"]').isDisabled(),true);
  assert.equal(await page.locator('[data-use="scroll"]').isDisabled(),true);
  await close(page,"bag-dialog");
  assert.match(await page.locator("#shield-name").innerText(),/鉄.*3/);
  assert.match(await page.locator("#weapon-name").innerText(),/鉄の剣/);
  await go(page,"forge","forge-dialog");
  assert.match(await page.locator('[data-shield="wood"] strong').innerText(),/木.*3/);
  assert.match(await page.locator('[data-shield="iron"] strong').innerText(),/鉄.*3/);
  await close(page,"forge-dialog");

  await enterTerrainScenario(page);
  await bag(page);
  await count(page,"herb",1);
  assert.equal(await page.locator('[data-use="herb"]').isDisabled(),true,"a healthy adventurer keeps the herb");
  await close(page,"bag-dialog");
  await reachShards(page);
  await waitNumber(page,"#quest-hp",19);
  await bag(page);
  await ready(page,'[data-use="herb"]');
  if(screenshots) {
    await page.locator("#bag-dialog").screenshot({path:path.join(screenshots,"bag.png")});
    await page.screenshot({path:path.join(screenshots,"bag-mobile.png")});
  }
  await page.locator('[data-use="herb"]').tap();
  await waitNumber(page,"#quest-hp",20);
  if(await page.locator("#bag-dialog").isVisible())await close(page,"bag-dialog");
  await page.locator('[data-place="down"]').tap();
  await page.waitForFunction(()=>document.querySelector("#location").textContent.includes("地下2階"));
  await bag(page);
  await page.locator('[data-use="scroll"]').tap();
  await page.waitForFunction(()=>document.querySelector("#location").textContent.includes("こもれびの街"));
  if(!await page.locator("#bag-dialog").isVisible())await bag(page);
  await count(page,"herb",0);await count(page,"scroll",0);
  await close(page,"bag-dialog");
  await page.reload();
  await bag(page);
  await count(page,"herb",0);await count(page,"scroll",0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const ledger=await (await fetch(wallet+"/anjuPayEntries?pageSize=50",{headers:owner})).json();
  const entries=ledger.documents.map(doc=>doc.fields);
  const charges=entries.filter(row=>["quest_shield_upgrade","quest_gear_purchase","quest_item_purchase"].includes(row.kind.stringValue));
  assert.deepEqual(charges.map(row=>Number(row.delta.integerValue)).sort((a,b)=>a-b),[-90,-60,-60,-40,-40,-35,-30,-20,-15,-5]);
  const inventory=await (await fetch(documents+"/questInventories/"+player.uid,{headers:owner})).json();
  for(const slot of ["shield","weapon"])assert.equal(inventory.fields.owned.mapValue.fields[slot].mapValue.fields.iron.booleanValue,true);
  const record=await (await fetch(wallet,{headers:owner})).json();
  assert.equal(Number(record.fields.balance.integerValue),40);
  console.log("PASS ten wallet charges total 395 Pay, both +3 shields and iron sword persist, herb heals and scroll returns from floor 2 on 390px touch screen");
}
async function townRecovery(browser) {
  const guest=await provision(browser,25,"宿屋を訪れる旅人");
  const {page}=guest;
  await go(page,"shop","shop-dialog");
  await ready(page,'[data-buy="herb"]');await page.locator('[data-buy="herb"]').tap();
  await balance(page,20);await close(page,"shop-dialog");
  async function returnHurt(startHp) {
    await enterTerrainScenario(page,72);
    await waitNumber(page,"#quest-hp",startHp);await reachShards(page);
    await page.locator('[data-place="up"]').tap();
    await page.locator("#location").filter({hasText:"こもれびの街"}).waitFor();
    await waitNumber(page,"#quest-hp",startHp-5);
  }
  await returnHurt(20);
  await page.reload();await waitNumber(page,"#quest-hp",15);
  await returnHurt(15);await bag(page);
  await ready(page,'[data-use="herb"]');await page.locator('[data-use="herb"]').tap();
  await waitNumber(page,"#bag-dialog [data-hp]",20);await count(page,"herb",0);
  await close(page,"bag-dialog");await go(page,"inn","inn-dialog");
  await balance(page,20);assert.equal(await page.locator("#inn-rest").isDisabled(),true);
  await close(page,"inn-dialog");await returnHurt(20);

  // Raise this local test guest to Lv.14 so its 15 remaining HP are 31 below full.
  const {adventureProgress}=await import("../quest-engine/game-core.mjs");
  let xp=0;
  while(adventureProgress(xp).level<14)xp=adventureProgress(xp).nextLevelXp;
  const ref=new URL(documents+"/questInventories/"+guest.uid);
  ref.searchParams.set("updateMask.fieldPaths","adventure.xp");
  ref.searchParams.set("currentDocument.exists","true");
  const seeded=await fetch(ref,{method:"PATCH",headers:{...owner,"Content-Type":"application/json"},
    body:JSON.stringify({fields:{adventure:{mapValue:{fields:{xp:{integerValue:String(xp)}}}}}})});
  assert.ok(seeded.ok,await seeded.text());await page.reload();
  await go(page,"inn","inn-dialog");await ready(page,"#inn-rest");
  assert.equal(await page.locator("#inn-dialog [data-hp]").innerText(),"15 / 46");
  assert.match(await page.locator("#inn-rate").innerText(),/薬草3個分.*HP31.*4個で20 Pay/);
  assert.match(await page.locator("#inn-rest").innerText(),/15 Pay/);
  await page.locator("#inn-rest").tap();await balance(page,5);
  await waitNumber(page,"#inn-dialog [data-hp]",46);
  assert.equal(await page.locator("#inn-rest").isDisabled(),true);
  await close(page,"inn-dialog");await page.reload();
  const final=await questView(page);
  assert.equal(final.adventure.hp,46);assert.equal(final.balance,5);
  assert.equal(Math.ceil(31/10)*final.prices.herb,20);
  assert.deepEqual(guest.errors,[]);await guest.context.close();
  console.log("PASS HP survives stairs, reload and re-entry; a town herb heals 10 and the inn heals 31 HP for 15 Pay versus 20 Pay in herbs");
}
async function run() {
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try {
    if(process.argv.includes("--inn"))return await townRecovery(browser);
    const noFunds=await provision(browser,0,"壁を砕く旅人");
    await insufficient(noFunds);
    await breakWall(noFunds.page,true);
    const funded=await provision(browser,435,"鍛冶屋の旅人");
    const screenshots=process.argv.includes("--screenshots")?await fs.mkdtemp(path.join(os.tmpdir(),"hariai-shop-qa-")):null;
    if(screenshots)console.log("Shop screenshots",screenshots);
    await shopping(funded,noFunds.page,screenshots);
    await noFunds.context.close();assert.deepEqual(noFunds.errors,[]);
    await funded.context.close();assert.deepEqual(funded.errors,[]);
  } finally {await browser.close();}
}
module.exports={provision,go,close,waitNumber,balance,bag,ready,selectGear,enter,enterTerrainScenario,questView};
if(require.main===module)run().then(()=>process.exit(0),error=>{console.error(error);process.exit(1);});
