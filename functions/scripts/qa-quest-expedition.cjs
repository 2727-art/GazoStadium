"use strict";

// Expedition actions use the real game UI on fresh local demo guests.
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const os=require("node:os");
const path=require("node:path");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {provision,go,close,balance,bag,ready,enterTerrainScenario:enter,questView}=require("./qa-quest-shop.cjs");
const {enterChestScenario,openChestByHand}=require("./qa-quest-chests.cjs");
const desktop={width:1280,height:900},mobile={width:390,height:844};
// Chromium can keep a closed guest waiting on its emulator websocket at exit.
function closeChrome(resource) {
  return Promise.race([resource.close(),new Promise(resolve=>setTimeout(resolve,6000))]);
}
async function after(page,act,accept) {
  const reply=page.waitForResponse(async r=>{
    if(!r.ok() || r.request().method()!=="POST" || !r.url().endsWith("/questShopAction"))return false;
    return accept((await r.json()).result);
  },{timeout:60000});
  const [response]=await Promise.all([reply,act()]);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  return (await response.json()).result;
}
const atTown=page=>page.waitForFunction(()=>document.querySelector("#location").textContent.includes("こもれび"));
async function size(page,v) {
  await page.setViewportSize(v);
  await page.waitForFunction(w=>w===1280?document.querySelector("#field").width===768:document.querySelector("#field").width<540,v.width);
}
async function screenshot(page,dir,file) {
  if(dir)await page.screenshot({path:path.join(dir,file+".png")});
}
async function tapsForShards(page) {
  const {run}=await questView(page);
  return page.evaluate(async snapshot=>{
    const {createGame,restoreExpedition,walkTo}=await import("/quest/game-core.mjs");
    const g=restoreExpedition(createGame(),snapshot), offsets={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
    let best=null;
    for(let y=1;y<g.dungeon.grid.length-1;y++)for(let x=1;x<g.dungeon.grid[y].length-1;x++) {
      if(g.dungeon.grid[y][x]!=="shards" || !walkTo(g,x,y) || !g.path.length)continue;
      const [dx,dy]=offsets[g.path.at(-1)],off={x:x-dx,y:y-dy};
      if(g.dungeon.grid[off.y][off.x]!=="floor")continue;
      if(!best || g.path.length<best.length)best={on:{x,y},off,length:g.path.length};
    }
    if(!best)throw new Error("No reachable shard with a safe adjoining tile");
    return best;
  },run.snapshot);
}
async function tapTile(page,tile) {
  const c=page.locator("#field");
  const point=await c.evaluate((field,p)=>{
    const box=field.getBoundingClientRect();
    return {x:(p.x+.5)*32*box.width/field.width,y:(p.y+.5)*32*box.height/field.height};
  },tile);
  return after(page,()=>c.tap({position:point}),v=>v && (!v.run && v.lastOutcome?.kind==="lost" ||
    v.event?.type==="move" && v.run?.snapshot.player.x===tile.x && v.run?.snapshot.player.y===tile.y));
}
async function die(page) {
  await size(page,desktop);
  const {on,off}=await tapsForShards(page);
  for(let i=0;i<21;i++) {
    const v=await tapTile(page,on);
    if(!v.run) {await atTown(page);return v;}
    await tapTile(page,off);
  }
  throw new Error("Repeated crystal floor damage did not end the expedition");
}
async function confirmEmpty(page) {
  await page.reload();
  await page.locator("#weapon-name").filter({hasText:"装備なし"}).waitFor();
  assert.equal(await page.locator("#shield-name").innerText(),"装備なし");
  await bag(page);
  await page.locator("#bag-gear-hint").filter({hasText:"ありません"}).waitFor();
  assert.equal(await page.locator("#bag-gear [data-instance]").count(),0);
  await close(page,"bag-dialog");
  await go(page,"forge","forge-dialog");await page.locator("#forge-restart").waitFor();
}
async function paid(browser,files) {
  const player=await provision(browser,150,"宝箱の旅人"), {page}=player;
  await go(page,"shop","shop-dialog");await ready(page,'[data-buy="herb"]');
  await page.locator('[data-buy="herb"]').tap();await balance(page,145);await close(page,"shop-dialog");
  await enterChestScenario(page);
  const initial=await questView(page);
  assert.equal(initial.gear.length,2);
  const {item}=await openChestByHand(page);
  const def=await page.evaluate(async id=>(await import("/quest/gear-catalog.mjs")).GEAR_CATALOG[id],item.gearId);
  const portrait=()=>page.locator("#portrait").evaluate(c=>c.toDataURL());
  const before=await portrait();
  await bag(page);
  const found=page.locator('#bag-gear [data-instance="'+item.id+'"]');
  await ready(page,'#bag-gear [data-instance="'+item.id+'"]');
  assert.equal(await found.locator(".gear-rank").innerText(),def.rank);
  assert.ok(await found.locator("img").evaluate(img=>img.complete && img.naturalWidth>0));
  await after(page,()=>found.tap(),v=>v?.equipped?.[def.slot]===item.id && v?.event==null);
  await found.locator(".shield-status").filter({hasText:"装備中"}).waitFor();
  await screenshot(page,files,"ranked-equipment-mobile");
  await close(page,"bag-dialog");
  assert.equal(await page.locator("#"+def.slot+"-name").innerText(),def.name);
  assert.notEqual(await portrait(),before,"ranked equipment changes the character portrait");
  await size(page,desktop);
  const {on}=await tapsForShards(page);
  const paused=await tapTile(page,on);
  assert.ok(paused.run.snapshot.hp>0 && paused.run.snapshot.hp<20);
  await page.addInitScript(()=>{
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(image,...args) {
      if(this.canvas.id==="field" && /\/(?:actors\/hero-(?:wood|iron)|gear\/traveler)\.png/.test(image.currentSrc || "") && args.length===8 && args[6]===44) {
        window.expeditionQaTile={x:Math.floor((args[4]+args[6]/2)/32),y:Math.floor((args[5]+args[7])/32)};
      }
      return draw.call(this,image,...args);
    };
  });
  await page.reload();await page.locator("#location").filter({hasText:"地下1階"}).waitFor();
  const resumed=await questView(page);
  assert.deepEqual(resumed.run,paused.run,"same id, seed, position, HP, finds, and opened sources after refresh");
  assert.deepEqual(resumed.gear,paused.gear);assert.equal(resumed.equipped[def.slot],item.id);
  await page.waitForFunction(p=>window.expeditionQaTile?.x===p.x && window.expeditionQaTile?.y===p.y,paused.run.snapshot.player);
  const {maxHp}=await import("../quest-engine/game-core.mjs");
  const shield=resumed.gear.find(gear=>gear.id===resumed.equipped.shield);
  const cap=maxHp({xp:resumed.adventure.xp,gearLoadout:{shield}});
  assert.equal(await page.locator("#quest-hp").textContent(),resumed.run.snapshot.hp+" / "+cap);
  assert.equal(await page.locator('[data-place="chest"]').count(),0);
  console.log("PASS ranked chest item equipped in the bag and exact hurt expedition restored after reload");
  const safe=await after(page,()=>page.locator('[data-place="up"]').tap(),v=>!v?.run && v?.lastOutcome?.kind==="safe");
  assert.ok(safe.gear.some(i=>i.id===item.id));await atTown(page);
  await go(page,"forge","forge-dialog");
  await page.locator('[data-forge-slot="'+def.slot+'"]').tap();
  await page.locator('#forge-stock [data-instance="'+item.id+'"]').tap();
  await ready(page,"#upgrade-shield");
  const cost=safe.prices.instanceUpgrade[item.gearId][0];
  await after(page,()=>page.locator("#upgrade-shield").tap(),v=>v?.gear.some(i=>i.id===item.id && i.level===1));
  await balance(page,145-cost);await close(page,"forge-dialog");
  await enterChestScenario(page);
  const next=await questView(page);
  assert.notEqual(next.run.id,resumed.run.id);assert.equal(next.equipped[def.slot],item.id);
  assert.equal(next.gear.find(i=>i.id===item.id).level,1);
  await openChestByHand(page,"sprite");
  const lost=await die(page);
  assert.equal(lost.lastOutcome.count,4);assert.deepEqual(lost.gear,[]);
  assert.deepEqual(lost.equipped,{shield:null,weapon:null});
  assert.equal(lost.inventory.herb,1);assert.equal(lost.balance,145-cost);
  await confirmEmpty(page);await ready(page,"#kit-buy");
  const again=await after(page,()=>page.locator("#kit-buy").tap(),v=>v && !v.recovery && v.gear.length===2);
  assert.equal(again.balance,lost.balance-10);assert.equal(again.inventory.herb,1);
  assert.ok(again.gear.every(i=>i.id!==item.id && i.level===0));
  await close(page,"forge-dialog");await enter(page);
  console.log("PASS extracted copy upgraded, then wipe erased all four items; herb/balance survived; a 10 Pay kit reopened the gate");
  assert.deepEqual(player.errors,[]);await closeChrome(player.context);
}
async function recovery(browser,opening) {
  const guest=await provision(browser,opening,"再出発の旅人"+opening),{page}=guest;
  try {
    await page.waitForFunction(()=>document.querySelector("#loading").hidden && document.querySelector("#weapon-name").textContent==="木の剣");
  } catch(error) {
    const screen=await page.evaluate(()=>["loading","weapon-name","message","sync-text"].map(id=>[id,document.getElementById(id)?.textContent]));
    console.error("Fresh "+opening+" Pay guest:",screen,guest.errors);
    throw error;
  }
  await enter(page);const lost=await die(page);assert.equal(lost.balance,opening);
  await confirmEmpty(page);await balance(page,opening);
  if(opening>0) {
    assert.equal(await page.locator("#kit-help").isVisible(),false);
    assert.equal(await page.locator("#kit-buy").isDisabled(),true);
    console.log("PASS a 5 Pay wallet cannot receive a free or underfunded kit");
  } else {
    for(let step=1;step<=3;step++){
      await ready(page,"#kit-help");
      assert.ok((await page.locator("#kit-help").innerText()).includes(step+"/3"));
      await after(page,()=>page.locator("#kit-help").tap(),v=>step===3?v && !v.recovery && v.gear.length===2:v?.recovery?.work===step);
    }
    await close(page,"forge-dialog");await enter(page);const v=await questView(page);
    assert.equal(v.balance,0);assert.equal(v.gear.length,2);assert.ok(v.equipped.shield && v.equipped.weapon);
    console.log("PASS zero Pay blacksmith tasks 1, 2, 3 provided a fresh equipped kit and a new expedition");
  }
  assert.deepEqual(guest.errors,[]);await closeChrome(guest.context);
}
async function run() {
  const browser=await chromium.launch({channel:"chrome",headless:true});
  const files=process.argv.includes("--screenshots")?await fs.mkdtemp(path.join(os.tmpdir(),"hariai-expedition-qa-")):null;
  if(files)console.log("Expedition screenshots",files);
  try {
    if(process.argv.includes("--help-case"))await recovery(browser,0);
    else {
      await paid(browser,files);
      await recovery(browser,0);
      await recovery(browser,5);
    }
  } finally {await closeChrome(browser);}
}
run().then(()=>process.exit(0),error=>{console.error(error);process.exit(1);});
