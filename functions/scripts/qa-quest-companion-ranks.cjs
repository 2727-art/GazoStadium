"use strict";

// Run with the local quest site and demo-gazostadium emulators. Only the new
// guest's starting state and the other device's saved progress are seeded.
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getFirestore,FieldValue}=require("firebase-admin/firestore");
const {provision,go,close,enter,questView,ready}=require("./qa-quest-shop.cjs");
const {createEncounter}=require("../quest-engine/dungeon-battle.mjs");

async function run() {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,"127.0.0.1:8080");
  const app=initializeApp({projectId:"demo-gazostadium"});
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try {
    const {page,uid,errors}=await provision(browser,0,"絆の旅人");
    page.setDefaultTimeout(20000);
    await questView(page);
    const inventory=getFirestore(app).collection("questInventories").doc(uid);
    const members={gel:{wins:30,colors:[0],rank:"B",bond:9},"bell-crab":{wins:220,colors:[0],rank:"S",bond:49}};
    const companions={members,active:{kind:"gel",variant:0},support:{kind:"bell-crab",variant:0},firstWins:10,pending:null};
    await inventory.update({companions,"fishing.bait":0,sequence:FieldValue.increment(1)});
    await page.reload();
    await go(page,"guild","guild-dialog");
    await ready(page,"#guild-get-bait");
    const journal=page.locator('[data-guild-tab="companions"]');
    const bond=page.locator("#companion-bond");
    await journal.tap();
    await bond.filter({hasText:"9 / 10"}).waitFor();
    await page.locator('[data-guild-tab="daily"]').tap();
    // Another device promoted the lead while this tab still had the old book.
    await inventory.update({"companions.members.gel.rank":"A","companions.members.gel.bond":0,sequence:FieldValue.increment(1)});
    await page.locator("#guild-get-bait").tap();
    await page.locator("#guild-get-bait").filter({hasText:"配布済み"}).waitFor({state:"attached"});
    await journal.tap();
    await bond.filter({hasText:"0 / 20"}).waitFor();
    assert.equal(await page.locator("#companion-rank-badge").innerText(),"A");
    assert.match(await page.locator("#companion-following").innerText(),/主力.* A Lv/);
    await close(page,"guild-dialog");

    await enter(page);
    const battle={...createEncounter(10,()=>0,0),hp:1};
    await inventory.update({"run.snapshot.battle":battle,"run.snapshot.encounterSerial":1});
    await page.reload();
    await ready(page,'[data-battle="attack"]');
    const endpoint="http://127.0.0.1:5001/demo-gazostadium/us-central1/questShopAction";
    const isBattle=req=>req.method()==="POST" && req.postDataJSON()?.data?.command?.type==="battle";
    let committed;
    await page.route(endpoint,async route=>{
      if(committed || !isBattle(route.request()))return route.fallback();
      const response=await route.fetch();
      committed=(await response.json()).result;
      return route.abort("connectionreset");
    });
    await page.locator('[data-battle="attack"]').tap();
    const message=page.locator("#message");
    await message.filter({hasText:"通信が中断"}).waitFor({state:"attached"});
    assert.equal(committed.event.companionRank.rank,"SS");
    const replay=page.waitForResponse(r=>r.url()===endpoint && isBattle(r.request()));
    await page.reload();
    const retry=(await (await replay).json()).result;
    assert.equal(retry.replayed,true);
    assert.deepEqual(retry.event.companionRank,committed.event.companionRank);
    await message.filter({hasText:/鈴殻ヤドカリ.*S → SS/}).waitFor();
    assert.equal(await page.locator("#battle-dialog").isVisible(),false);
    assert.equal(retry.activeCompanion.wins,31);
    await page.reload();
    await page.locator("#location").filter({hasText:"地下1階"}).waitFor();
    assert.doesNotMatch(await message.innerText(),/S → SS/);
    assert.equal((await questView(page)).supportCompanion.rank,"SS");
    assert.deepEqual(errors,[]);
    console.log("PASS companion journal refresh and one-time victory notice after lost response");
  } finally {
    await browser.close();
    await deleteApp(app);
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
