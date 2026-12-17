"use strict";
// Real localhost callables with demo-only funding and a prepared late-game outfit.
const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
const {openPlayer,probeSdk,origin}=require("./qa-quest-town.cjs");
const {GEAR_SLOTS}=require("../quest-engine/gear-catalog.mjs");
const out=process.env.QUEST_QA_ART;
async function check() {
  for(const host of ["FIRESTORE_EMULATOR_HOST","FIREBASE_DATABASE_EMULATOR_HOST"])assert.match(process.env[host]||"",/^127\.0\.0\.1:\d+$/);
  const app=initializeApp({projectId:"demo-gazostadium"});
  const db=getFirestore(app);
  const browser=await chromium.launch({channel:"chrome",headless:true});
  let current;
  try {
    for(const touch of [true,false]) {
      const {page,context,errors}=await openPlayer(browser,touch?"ソラ":"ナギ",touch,origin+"/robots.txt?firebaseEmulators");
      current=page;page.setDefaultTimeout(15000);
      const uid=await probeSdk(page),ref=db.collection("questInventories").doc(uid);
      const snapshot=await page.evaluate(async uid=>(await import("/quest/shop-network.mjs")).requestShop(uid,{action:"state"}),uid);
      const pieces=GEAR_SLOTS.map(slot=>({id:slot+"-nameless",gearId:slot+"-nameless",level:slot==="weapon"?9:10}));
      const late={gear:snapshot.gear.concat(pieces),equipped:Object.fromEntries(GEAR_SLOTS.map((s,i)=>[s,pieces[i].id]))};
      await ref.update({"adventure.grade":5,namelessShards:touch?7000:40000,...(touch?{}:late)});
      if(!touch)await page.evaluate(()=>localStorage.setItem("hariai.quest.v1",JSON.stringify({avatar:"heroine"})));
      const assets=new Set();
      page.on("response",r=>{if(r.url().includes("/assets/relics/")){if(!r.ok())errors.push(r.status()+" "+r.url());assets.add(r.url());}});
      const click=action=>page.locator('[data-goddess-action="'+action+'"]').click();
      const shot=async name=>{if(out)await page.screenshot({path:path.join(out,name+".png"),animations:"disabled"});};
      const dialog=page.locator("#goddess-dialog");
      const result=async text=>dialog.locator(".gd-reveal").filter({hasText:text}).waitFor();
      await page.goto(origin+"/quest/?firebaseEmulators=1");
      await page.locator('[data-place="goddess"]').click();
      await dialog.locator(".gd-shards").waitFor();await shot(touch?"entry":"desktop");
      await click("altar");
      await dialog.locator(".gd-offers").waitFor();await shot(touch?"offers":"offersequipped");
      assert.equal(await dialog.locator(".gd-piece").count(),6);
      assert.equal(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
      if(touch)assert.equal(assets.size,0);
      await click("select-weapon");
      await click("confirm");await click("commit");
      if(touch){
        await result("+0");
        await click("confirm");await click("commit");await result("+1");
        await click("wear");await result("装備しました");
        assert.equal(await dialog.locator(".gd-price").innerText(),"必要な欠片　1,500 個");
        assert.equal(await dialog.locator("input").count(),0);
      } else {
        await result("+10");
        await dialog.locator("input").fill("暁月");await shot("voice");
        await click("confirm");await click("commit");await result("暁月");
        assert.match(await dialog.innerText(),/100％/);
      }
      const after=(await ref.get()).data();
      assert.equal(after.namelessShards,0);assert.equal(after.equipped.weapon,"weapon-nameless");
      assert.equal(after.gear.find(g=>g.id==="weapon-nameless").level,touch?1:10);
      await click("list");await click("portal");
      await dialog.locator(".gd-shards").waitFor();
      assert.equal(await dialog.locator(".gd-shards strong").textContent(),"0");
      await click("close");
      await page.locator("#wardrobe-button").click();
      await page.locator("#wr-room").waitFor();
      await page.locator('[data-wr-slot="weapon"]').click();
      await page.waitForFunction(()=>document.querySelector("#wr-room")?.textContent.includes("無名"));
      await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(600);
      await shot(touch?"mobile-gear":"ascended-gear");
      assert(assets.size>0);
      assert.deepEqual(errors,[]);
      console.log(JSON.stringify({touch,charged:true,equipped:true,assets:assets.size,errors}));
      await context.close();
    }
  } catch(e) {
    if(current && !current.isClosed()){
      if(out)await current.screenshot({path:path.join(out,"failed.png")});
      console.error(await current.locator("body").innerText().then(t=>t.slice(-520)));
    }
    throw e;
  } finally{await browser.close();await deleteApp(app);}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
