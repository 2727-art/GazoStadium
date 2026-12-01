"use strict";

// Mobile UI regression against the local demo emulators. Fixtures replace rare
// rolls and lengthy damage phases; all player decisions use the real callable.
const assert=require("node:assert/strict");
const path=require("node:path");
const {randomBytes,randomInt}=require("node:crypto");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
const {getDatabase}=require("firebase-admin/database");
const {openPlayer,probeSdk,origin}=require("./qa-quest-town.cjs");
const {createEncounter}=require("../quest-engine/dungeon-battle.mjs");

async function run() {
  for(const key of ["FIRESTORE_EMULATOR_HOST","FIREBASE_DATABASE_EMULATOR_HOST"])
    assert.match(process.env[key] || "",/^127\.0\.0\.1:\d+$/);
  const app=initializeApp({projectId:"demo-gazostadium",databaseURL:"https://demo-gazostadium-default-rtdb.firebaseio.com"});
  const db=getFirestore(app),town=getDatabase(app).ref("questTown");
  const browser=await chromium.launch({channel:"chrome",headless:true});
  const channel=randomInt(800,980000),id=()=>randomBytes(16).toString("hex");
  const entry=origin+"/quest/?firebaseEmulators=1";
  const shore={x:5,y:12,facing:"right"};
  const shop=(page,uid,order)=>page.evaluate(async({uid,order})=>
    (await import("/quest/shop-network.mjs")).requestShop(uid,order),{uid,order});
  const textIncludes=(page,selector,part)=>page.waitForFunction(([s,t])=>
    document.querySelector(s)?.textContent.includes(t),[selector,part]);
  const enter=async({page})=>{
    await page.goto(entry);
    await textIncludes(page,"[data-town-channel]","Ch."+channel);
  };
  async function traveler(name) {
    const player=await openPlayer(browser,name,true,origin+"/robots.txt?firebaseEmulators=1");
    player.page.setDefaultTimeout(20000);
    await player.context.addInitScript(n=>sessionStorage.setItem("hariai.quest.return-channel",String(n)),channel);
    player.uid=await probeSdk(player.page);
    await shop(player.page,player.uid,{action:"state"});
    await town.child("lastChannels/"+player.uid).set({channel,sequence:0,at:Date.now()});
    return player;
  }
  try {
    const owner=await traveler("川辺の旅人"),observer=await traveler("対岸の旅人");
    const {page,uid}=owner,inventory=db.collection("questInventories").doc(uid);
    const shot=async(selector,file)=>{
      if(process.env.QUEST_QA_SCREENSHOTS)await page.locator(selector).screenshot({
        path:path.join(process.env.QUEST_QA_SCREENSHOTS,file)});
    };
    const data=async()=>(await inventory.get()).data();
    const peer=observer.page.locator("#town-peers button").filter({hasText:"川辺の旅人"});
    // Use the normal cast and reel path. Only the rare independent boss roll is
    // supplied between attempts, with the same id as the genuine caught fish.
    await inventory.update({"fishing.xp":54000});
    await enter(observer);
    const cast=await shop(page,uid,{action:"castLine",requestId:id(),shore});
    await enter(owner);
    const correct=cast.fishing.cast.direction==="left"?"right":"left";
    await page.locator('[data-cue="true"][data-reel="'+correct+'"]').click();
    await page.locator("#catch-result:not([hidden])").waitFor();
    const fish=(await data()).fishing.fish.at(-1);
    assert.ok(fish);
    const seedOffer=async(overrides={})=>{
      const {leviathan}=await data();
      const enc={phase:"offer",id:id(),revision:0,startedAt:Date.now(),shore};
      const nextFish={...fish,id:enc.id};
      await inventory.update({leviathan:{wins:leviathan?.wins || 0,encounter:enc},
        "fishing.fish":[nextFish],...overrides});
      await page.reload();await page.locator("#leviathan-offer:not([hidden])").waitFor();
      assert.ok(await page.locator("#catch-title").textContent().then(t=>t.includes(fish.name)));
      assert.ok(await page.locator("#cast-line").isHidden());
      return enc;
    };
    const challenge=async()=>{
      await page.locator("#leviathan-challenge").click();
      await page.locator('#battle-dialog[open] [data-waterside="true"]').waitFor();
      await page.waitForFunction(()=>document.querySelector("#battle-monster")?.naturalWidth>0);
    };
    const battleButton=action=>page.locator('[data-battle="'+action+'"]');
    const assertMobile=async selector=>assert.ok(await page.locator(selector).evaluate(el=>
      el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=innerWidth+1));
    await seedOffer({"adventure.hp":1});
    await assertMobile("#fishing-dialog");
    assert.match(await page.locator("#leviathan-risk").textContent(),/現在HP 1。.*2点/);
    await shot("#fishing-dialog","leviathan-offer.png");
    await page.locator("#leviathan-release").click();
    await page.locator("#leviathan-offer").waitFor({state:"hidden"});
    const kit=(await data()).gear;
    assert.equal((await data()).leviathan.encounter,null);
    await seedOffer();await challenge();await assertMobile("#battle-dialog");
    await textIncludes(observer.page,"#town-peers","リヴァイアサンと交戦中");
    assert.ok(await peer.isDisabled());
    await battleButton("guard").click();
    await textIncludes(page,"#battle-intent","踏みとどまりは使用済み");
    await page.reload();await textIncludes(page,"#battle-intent","踏みとどまりは使用済み");
    await battleButton("flee").click();
    await page.locator("#battle-dialog").waitFor({state:"hidden"});
    assert.deepEqual((await data()).gear,kit);
    assert.equal((await data()).adventure.hp,1);
    await observer.page.waitForFunction(()=>[...document.querySelectorAll("#town-peers button")]
      .some(b=>b.textContent.includes("川辺の旅人") && !b.disabled));
    // Move directly to the wave forecast and leave one point of boss health.
    await seedOffer({"adventure.grade":5,"adventure.hp":999});await challenge();
    await shot("#battle-dialog","leviathan-battle.png");
    await inventory.update({"leviathan.encounter.battle.turn":2,"leviathan.encounter.battle.intent":"wave",
      "leviathan.encounter.battle.hp":1});
    await page.reload();await textIncludes(page,"#battle-intent","次は大波");
    await battleButton("guard").click();await textIncludes(page,"#battle-intent","鱗が開いている");
    await battleButton("attack").click();await textIncludes(page,"#battle-log","海竜の真珠");
    assert.equal((await data()).accessories["leviathan-pearl"],1);
    await page.locator("#battle-continue").click();
    await page.locator('[data-place="guild"]').click();
    await page.locator('[data-guild-tab="companions"]').click();
    await page.locator("#claim-leviathan").click();
    await textIncludes(page,"#companion-following","リヴァイアサン");
    assert.match(await page.locator("#companion-count").textContent(),/1 \/ 13/);
    await shot("#guild-companions","leviathan-companion.png");
    await page.locator("#guild-dialog .close").click();
    await page.locator("#bag-button").click();
    const pearl=page.locator('#bag-accessories [data-accessory="leviathan-pearl"]');
    await pearl.getByRole("button").click();
    await textIncludes(page,'#bag-accessories [data-accessory="leviathan-pearl"]',"装備中");
    await page.locator("#bag-dialog .close").click();
    await seedOffer();await challenge();
    await inventory.update({"leviathan.encounter.battle.hp":1});
    await page.reload();await textIncludes(page,"#battle-enemy-hp","1 /");
    await battleButton("attack").click();await textIncludes(page,"#battle-log","LR");
    assert.equal((await data()).leviathan.wins,2);
    assert.equal((await data()).gear.filter(g=>g.origin==="leviathan").length,1);
    await page.locator("#battle-continue").click();
    // Exercise the dungeon button in an ordinary, server-validated expedition.
    await shop(page,uid,{action:"startRun",requestId:id()});
    const target={...createEncounter(1,()=>0),hp:10000,maxHp:10000,attack:1};
    await inventory.update({"run.snapshot.battle":target,"run.snapshot.encounterSerial":1,
      "adventure.hp":15,"run.snapshot.hp":15});
    await page.reload();await page.locator("#battle-tide-call").click();
    await textIncludes(page,"#battle-tide-call","使用済み");
    await page.reload();await textIncludes(page,"#battle-tide-call","使用済み");
    assert.ok(await page.locator("#battle-tide-call").isDisabled());
    assert.ok((await data()).run.snapshot.tideCallUsed);
    await inventory.update({run:null});
    await seedOffer({"adventure.hp":1});await challenge();
    await battleButton("guard").click();await textIncludes(page,"#battle-intent","使用済み");
    await battleButton("guard").click();await textIncludes(page,"#battle-turn","敗北");
    const lost=await data();
    assert.equal(lost.adventure.hp,1);assert.equal(lost.gear.length,0);
    assert.equal(lost.accessories["leviathan-pearl"],1);
    assert.ok(lost.companions.members.leviathan);
    assert.equal(lost.fishing.fish.length,1);
    await page.locator("#battle-continue").click();
    await seedOffer();
    assert.ok(await page.locator("#leviathan-challenge").isDisabled());
    await page.locator("#leviathan-release").click();
    await page.locator("#leviathan-offer").waitFor({state:"hidden"});
    assert.deepEqual([...owner.errors,...observer.errors],[]);
    console.log("Mobile river catch, offer/release, peer duel status, persisted endure, wave opening, two victories, guild claim, dungeon tide call and loss verified.");
  } finally {
    await browser.close();await db.terminate();await deleteApp(app);
  }
}
run().then(()=>process.exit(0),error=>{console.error(error);process.exit(1);});
