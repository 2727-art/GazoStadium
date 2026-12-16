"use strict";

// Only fresh Auth guests and the loopback demo database are used in this check.
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const path=require("node:path");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {provision,questView,actionView}=require("./qa-quest-shop.cjs");
const {gearDrop}=require("../quest-engine/game-core.mjs");
const {GEAR_SLOTS}=require("../quest-engine/gear-catalog.mjs");
const output=path.resolve(process.env.QUEST_QA_OUTPUT || path.join(__dirname,"../../tmp/diorama/wardrobe"));
const projectId="demo-gazostadium";
const waitReady=page=>page.locator("#wardrobe-button:enabled").waitFor();

async function fixture({page,uid},visitor=false) {
  const view=await questView(page);
  assert.equal(view.ownerUid,uid);
  process.env.FIRESTORE_EMULATOR_HOST="127.0.0.1:8080";
  const app=require("firebase-admin/app").initializeApp({projectId});
  const db=require("firebase-admin/firestore").getFirestore(app);
  const gear=[...view.gear],equipped={...view.equipped};
  const wanted=new Set([...GEAR_SLOTS.map(slot=>slot+"-holy"),"head-dragon","arms-asura","body-phoenix"]);
  const unlocked=[...wanted];
  for(let seed=1;seed<50000 && wanted.size;seed++) {
    const {gearId,abilities}=gearDrop(seed,300,"chest");
    if(!wanted.delete(gearId))continue;
    const id="test-"+gearId;
    gear.push({id,gearId,level:0,foundFloor:300,abilities});
    if(gearId.endsWith("-holy"))equipped[gearId.split("-")[0]]=id;
  }
  assert.equal(wanted.size,0);
  await db.collection("questInventories").doc(uid).update(visitor ?
    {wardrobe:{...view.wardrobe,unlocked:["head-dragon"]},sequence:view.sequence+1} :
    {gear,equipped,wardrobe:{...view.wardrobe,unlocked},sequence:view.sequence+1});
  await require("firebase-admin/app").deleteApp(app);
  await page.reload();
  await waitReady(page);
}

async function change(page,selector,action) {
  const pending=page.waitForResponse(r=>r.url().endsWith("/questShopAction") &&
    r.request().method()==="POST" && r.request().postDataJSON()?.data?.action===action);
  await page.locator(selector).click();
  const response=await pending;
  if(!response.ok())throw Error(await response.text());
  const view=await actionView(response);
  if(await page.locator("#wardrobe-dialog[open]").count())await page.locator("#wr-outfits:enabled").waitFor();
  return view;
}

async function run() {
  const browser=await chromium.launch(process.env.QUEST_QA_CHROMIUM?
    {executablePath:process.env.QUEST_QA_CHROMIUM,headless:true}:{channel:"chrome",headless:true});
  await fs.mkdir(output,{recursive:true});
  const players=[];
  try {
    const local=await provision(browser,0,"アオの旅人");
    players.push(local);
    const {page}=local;
    page.setDefaultTimeout(15000);
    await waitReady(page);
    await page.locator("#wardrobe-button").click();
    await page.locator("#wr-room").waitFor();
    await page.locator("[data-wr-set='leaf']").click();
    assert.ok(await page.locator("#wr-apply").isDisabled());
    await page.locator("#wardrobe-dialog .close").click();
    await fixture(local);
    await page.locator("#bag-button").click();
    const armor="#bag-gear [data-instance='test-body-holy']";
    assert.equal((await change(page,armor,"unequipGear")).equipped.body,undefined);
    assert.equal((await change(page,armor,"equipGear")).equipped.body,"test-body-holy");
    await page.locator("#bag-dialog .close").click();
    await page.locator("#wardrobe-button").click();
    await page.locator("#wr-room").waitFor();
    const dialog=page.locator("#wardrobe-dialog");
    const snapshot=async name=>{
      await dialog.evaluate(d=>{d.scrollTop=0;});
      assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1),"no horizontal overflow");
      await page.screenshot({path:path.join(output,name+".png")});
    };
    assert.equal(await page.locator("[data-wr-slot]").count(),6);
    await snapshot("wardrobe-mobile");
    await page.locator("[data-rotate='1']").click();
    await page.locator("#wr-walk").click();
    assert.equal(await page.locator("#wr-walk").getAttribute("aria-pressed"),"true");
    await page.locator("[data-wr-set='frost']").click();
    assert.equal(await page.locator("#wr-apply").isDisabled(),true);
    await page.locator("#wr-reset").click();
    await page.locator("[data-wr-mode='gear']").click();
    await page.locator("[data-wr-slot='arms']").click();
    await page.locator("[data-wr-pick='test-arms-asura']").click();
    const comparison=page.locator("#wr-info .wr-comparison");
    assert.match(await comparison.innerText(),/最大HP/);
    await comparison.locator("summary").click();
    await comparison.locator("p").last().waitFor();
    await comparison.evaluate(element=>element.scrollIntoView({block:"center"}));
    await page.screenshot({path:path.join(output,"wardrobe-compare.png")});
    let view=await change(page,"#wr-apply","equipGear");
    assert.equal(view.equipped.arms,"test-arms-asura");
    await page.locator("[data-wr-mode='skin']").click();
    await page.locator("[data-wr-slot='head']").click();
    await page.locator("[data-wr-pick='head-dragon']").click();
    const before=view.equipped;
    view=await change(page,"#wr-apply","setWardrobe");
    assert.deepEqual(view.equipped,before);
    assert.equal(view.wardrobe.skins.head,"head-dragon");
    await page.locator("#wr-outfits").click();
    view=await change(page,"[data-wr-save='0']","saveOutfit");
    assert.equal(view.wardrobe.styles[0].skins.head,"head-dragon");
    if(await page.locator("#wr-closet").isVisible())await page.locator("#wr-outfits").click();
    view=await change(page,"#wr-helmet","setWardrobe");
    assert.equal(view.wardrobe.hideHead,true);
    view=await change(page,"#wr-effects","setWardrobe");
    assert.equal(view.wardrobe.effects,false);
    await page.locator("#wr-outfits").click();
    view=await change(page,"[data-wr-load='0']","setWardrobe");
    assert.equal(view.wardrobe.hideHead,false);
    assert.equal(view.wardrobe.effects,false);
    await page.setViewportSize({width:1280,height:900});
    await page.reload();
    await waitReady(page);
    const resumed=await questView(page);
    assert.deepEqual(resumed.wardrobe,view.wardrobe);
    assert.deepEqual(resumed.equipped,before);
    await page.locator("#wardrobe-button").click();
    await page.locator("#wr-room").waitFor();
    await page.locator("[data-wr-slot='arms']").click();
    await snapshot("wardrobe-desktop");
    await page.locator("#wr-info summary").click();
    assert.ok(await page.locator("#wr-info details p").first().isVisible());
    await dialog.locator(".close").click();
    const guest=await provision(browser,0,"ミドリの旅人");
    players.push(guest);
    guest.page.setDefaultTimeout(15000);
    await waitReady(guest.page);
    await guest.page.setViewportSize({width:1280,height:900});
    await fixture(guest,true);
    const guestBefore=await questView(guest.page);
    await guest.page.locator("#town-peers [data-peer]").filter({hasText:"アオの旅人"}).click();
    await guest.page.locator("#town-talk[open]").waitFor();
    const detail=guest.page.locator("#town-talk .town-outfit");
    await detail.locator("summary").click();
    await detail.locator("dd").filter({hasText:"黒竜の角兜"}).waitFor();
    assert.equal(await detail.locator("dd").count(),6);
    assert.match(await detail.innerText(),/聖騎士の翼兜/);
    assert.match(await detail.innerText(),/修羅の籠手/);
    assert.match(await detail.locator("[data-copy]").innerText(),/1部位/);
    await guest.page.screenshot({path:path.join(output,"wardrobe-peer.png")});
    const copied=await change(guest.page,"#town-talk [data-copy]","setWardrobe");
    assert.deepEqual(copied.wardrobe.skins,{head:"head-dragon"});
    assert.deepEqual(copied.equipped,guestBefore.equipped);
    assert.deepEqual(copied.gear,guestBefore.gear);
    await detail.locator("[data-turn='1']").click();
    assert.match(await detail.innerText(),/右向き/);
    await page.locator("#wardrobe-button").click();
    await page.locator("#wr-room").waitFor();
    await change(page,"#wr-helmet","setWardrobe");
    await detail.locator("dd").filter({hasText:"兜を非表示"}).waitFor();
    for(const player of players)assert.deepEqual(player.errors,[]);
    console.log("Wardrobe equipment, preview, saved outfit, reload and two town guests checked.");
  } catch(error) {
    for(const [i,player] of players.entries()) {
      await player.page.screenshot({path:path.join(output,"failed-"+i+".png")}).catch(()=>{});
      console.error(player.errors.slice(0,4),await player.page.locator("dialog[open]").allTextContents().then(s=>s.join("").replace(/\s+/g," ").slice(0,480)));
    }
    throw error;
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
