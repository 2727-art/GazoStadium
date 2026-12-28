"use strict";

// The 2.5D cave in the real game: natural floors, older expeditions, reloads
// and every way back to the flat field. Run like qa-quest-shop.cjs, with the
// local demo-gazostadium emulators and the app on QUEST_QA_PORT.
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {provision,enter,questView,configureTerrainFixture}=require("./qa-quest-shop.cjs");
const corePromise=import("../quest-engine/game-core.mjs");

const shown=(page,value=true)=>page.waitForFunction(
  value=>Boolean(document.querySelector(".cavern-view.is-shown canvas")?.width)===value,value);
const atFloor=(page,floor)=>page.locator("#location").filter({hasText:"地下"+floor+"階"}).waitFor();
const calm={stepsToEncounter:{integerValue:"100000"}};
async function restored(page) {
  const core=await corePromise,{run}=await questView(page);
  return core.restoreExpedition(core.createGame(),run.snapshot);
}

async function naturalFloors(browser) {
  const {page,context,errors}=await provision(browser,0,"洞窟を下る旅人");
  await enter(page);await shown(page);
  assert.equal((await restored(page)).dungeon.form,"cave");
  await configureTerrainFixture(page,await questView(page),calm);await shown(page);
  const forms=["cave"];
  for(let floor=2;floor<=6;floor++) {
    await page.locator('[data-place="down"]').tap();await atFloor(page,floor);await shown(page);
    forms.push((await restored(page)).dungeon.form);assert.equal(new Set(forms).size,floor,"six floors show six forms");
  }
  const before=await restored(page);
  await page.reload();await atFloor(page,6);await shown(page);
  const after=await restored(page);
  assert.deepEqual(after.player,before.player);assert.deepEqual(after.dungeon,before.dungeon);
  await page.locator('[data-place="up"]').tap();await atFloor(page,5);
  assert.equal((await restored(page)).dungeon.form,forms[4]);
  // Three losses in a row mean that the device cannot hold the cave.
  for(let loss=1;loss<=3;loss++) {
    await page.evaluate(()=>{
      const canvas=document.querySelector(".cavern-view canvas");canvas.dataset.lost="1";
      canvas.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext();
    });
    if(loss<3)await page.waitForFunction(()=>document.querySelector(".cavern-view.is-shown canvas:not([data-lost])"));
  }
  await shown(page,false);
  await page.locator('[data-place="up"]').tap();await atFloor(page,4);
  assert.deepEqual(errors,[]);await context.close();
  console.log("PASS natural floors "+forms.join(", ")+" survive stairs and a reload; repeated graphics losses return to the flat field");
}

async function olderExpedition(browser) {
  const {page,context,errors}=await provision(browser,0,"以前からの旅人");
  await page.route("**/questShopAction",route=>{
    const request=route.request(),body=request.method()==="POST"?request.postDataJSON():null;
    if(!body?.data?.terrain)return route.continue();
    delete body.data.terrain;return route.continue({postData:JSON.stringify(body)});
  });
  await enter(page);
  await configureTerrainFixture(page,await questView(page),calm);await shown(page);
  await page.locator('[data-place="down"]').tap();await atFloor(page,2);
  assert.equal((await questView(page)).run.snapshot.terrain,undefined);
  assert.equal((await restored(page)).dungeon.form,undefined);
  assert.deepEqual(errors,[]);await context.close();
  console.log("PASS an expedition without a terrain number keeps its plain rooms on the next floor");
}

async function flatField(browser) {
  const {page,context,errors}=await provision(browser,0,"平面の旅人");
  await page.addInitScript(()=>{
    const context=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args) {return kind==="webgl2"?null:context.call(this,kind,...args);};
  });
  await page.reload();await enter(page);
  await configureTerrainFixture(page,await questView(page),calm);
  await page.locator('[data-place="down"]').tap();await atFloor(page,2);
  assert.equal(await page.locator(".cavern-view").count(),0);
  assert.equal(await page.evaluate(()=>performance.getEntriesByType("resource")
    .filter(({name})=>/\/cavern\/(?:view|vendor)|assets\/cavern\//.test(name)).length),0,"nothing is downloaded for the 2.5D cave");
  assert.deepEqual(errors,[]);await context.close();
  console.log("PASS a device without WebGL 2 plays the same floors on the flat field");
}

async function run() {
  const browser=await chromium.launch({channel:"chrome",headless:true,args:["--ignore-gpu-blocklist"]});
  try {await Promise.all([naturalFloors(browser),olderExpedition(browser),flatField(browser)]);}
  finally {await browser.close();}
}
run().then(()=>process.exit(0),error=>{console.error(error);process.exit(1);});
