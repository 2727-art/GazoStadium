"use strict";

// Set QUEST_QA_PORT, PLAYWRIGHT_MODULE and the two Firebase emulator hosts.
const assert=require("node:assert/strict");
const {randomInt}=require("node:crypto");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
const {getDatabase}=require("firebase-admin/database");
const {origin,probeSdk}=require("./qa-quest-town.cjs");
const {GRADES,baseStats}=require("../quest-engine/grades.mjs");
const {maxAdventureXp}=require("../quest-engine/dungeon-battle.mjs");

async function run() {
  for(const key of ["FIRESTORE_EMULATOR_HOST","FIREBASE_DATABASE_EMULATOR_HOST"])
    assert.match(process.env[key] || "",/^127\.0\.0\.1:\d+$/);
  const project="demo-gazostadium",channel=randomInt(800,980000);
  const app=initializeApp({projectId:project,databaseURL:"https://"+project+"-default-rtdb.firebaseio.com"});
  const db=getFirestore(app),town=getDatabase(app).ref("questTown");
  const browser=await chromium.launch({channel:"chrome",headless:true});
  const errors=[];
  try {
    async function traveler(name) {
      const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
      await context.route("**/*",route=>{
        const {hostname,protocol}=new URL(route.request().url());
        return hostname==="127.0.0.1" || ["blob:","data:"].includes(protocol)?route.continue():route.abort();
      });
      await context.addInitScript(({name,channel})=>{
        sessionStorage.setItem("hariai.quest.return-channel",String(channel));
        localStorage.setItem("hariai-stadium-online-name-v1",name);
        const draw=CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage=function(image,...args) {
          if(this.canvas.id==="field" && image.currentSrc?.includes("/grade-travelers.png")) {
            const row=Math.floor(args[1]/40);
            window.lastPromoted={grade:1+Math.floor(row/8),female:row%8>=4,at:performance.now()};
          }
          if(this.canvas.id==="field" && image.currentSrc?.includes("-finishes.png")) {
            const slot=image.currentSrc.includes("shield-finishes")?"shield":"weapon";
            (window.lastFinishes??={})[slot]=1+Math.floor(args[1]/320);
          }
          return draw.call(this,image,...args);
        };
      },{name,channel});
      const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
      await page.goto(origin+"/quest/assets/actors/grade-travelers.png?firebaseEmulators=1");
      const uid=await probeSdk(page);
      await page.evaluate(async uid=>(await import("/quest/shop-network.mjs")).requestShop(uid,{action:"state"}),uid);
      await town.child("lastChannels/"+uid).set({channel,sequence:0,at:Date.now()});
      return {page,uid};
    }
    const enter=async({page})=>{
      await page.goto(origin+"/quest/?firebaseEmulators=1");
      await page.waitForFunction(n=>document.querySelector("[data-town-channel]")?.textContent.includes("Ch."+n),channel);
    };
    const guild=async page=>{
      await page.locator('[data-place="guild"]').click();
      await page.locator('[data-guild-tab="grade"]').click();
      await page.locator("#guild-grade").waitFor();
    };
    const saw=(page,grade,female)=>page.waitForFunction(([grade,female])=>{
      const sample=window.lastPromoted;
      return sample?.grade===grade && sample.female===female && performance.now()-sample.at<400;
    },[grade,female]);
    const owner=await traveler("昇級する旅人"),guest=await traveler("称号を見る旅人");
    const inventory=db.collection("questInventories").doc(owner.uid);
    const gear=(await inventory.get()).get("gear").map(item=>({...item,level:item.gearId==="wood-shield"?1:2}));
    await inventory.update({"adventure.xp":maxAdventureXp(0),"adventure.hp":7,gear});
    await enter(owner);await enter(guest);
    await owner.page.locator("#character-button").click();
    await owner.page.locator('[data-avatar="heroine"]').click();
    await owner.page.locator("#character-apply").click();
    // Move the observer to the guild too: a phone camera crops the northern street.
    await guild(guest.page);
    await guest.page.locator("#guild-dialog .close").click();
    await guild(owner.page);
    await owner.page.locator("#grade-promote").click();await owner.page.locator("#grade-cancel").click();
    assert.equal((await inventory.get()).get("adventure.grade") || 0,0);
    for(let grade=1;grade<=5;grade++) {
      if(grade>1) {
        await inventory.update({"adventure.xp":maxAdventureXp(grade-1)});
        await owner.page.locator("#guild-dialog .close").click();
        await guild(owner.page);
      }
      await owner.page.locator("#grade-promote").click();
      await owner.page.locator("#grade-confirm").click();
      const level=grade===5?99:1;
      await owner.page.waitForFunction(text=>document.querySelector("#grade-current").textContent===text,GRADES[grade].name+" Lv."+level);
      const base=baseStats(level,grade);
      const firstRow=await owner.page.locator("#grade-stats-body tr").first().locator("td").allTextContents();
      assert.deepEqual(firstRow.map(Number),[base.hp,base.attack,base.defense]);
      assert.equal((await inventory.get()).get("adventure.hp"),7);
      try {
        await Promise.all([saw(owner.page,grade,true),saw(guest.page,grade,true)]);
      } catch(error) {
        for(const traveler of [owner,guest]) {
          console.error(await traveler.page.evaluate(()=>({appearance:window.lastPromoted,clock:performance.now(),
            roster:[...document.querySelectorAll("#town-peers [data-peer]")].map(b=>b.dataset.appearance),
            channel:document.querySelector("[data-town-channel]").textContent})));
        }
        const sessions=(await town.child("sessions").get()).val() || {};
        console.error(Object.values(sessions).filter(s=>s.channel===channel).map(s=>({owner:s.uid===owner.uid,grade:s.presence?.grade,avatar:s.presence?.avatar})));
        throw error;
      }
      assert.ok(await owner.page.locator("#guild-grade").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      for(const page of [owner.page,guest.page])
        assert.deepEqual(await page.evaluate(()=>window.lastFinishes),{shield:1,weapon:2});
      if(grade<5)assert.ok(await owner.page.locator("#grade-promote").isDisabled());
      else assert.ok(await owner.page.locator("#grade-promote").isHidden());
    }
    await owner.page.reload();await saw(owner.page,5,true);
    await guild(owner.page);await saw(guest.page,5,true);
    await owner.page.locator("#guild-dialog .close").click();
    await owner.page.locator("#character-button").click();
    await owner.page.locator('[data-avatar="hero"]').click();await owner.page.locator("#character-apply").click();
    await Promise.all([saw(owner.page,5,false),saw(guest.page,5,false)]);
    assert.deepEqual(errors,[]);
    console.log("All five guild promotions, HP preservation, mobile stat table, both travelers' earned costumes on two browsers and persistence after reload passed.");
  } finally {
    await browser.close();await db.terminate();await deleteApp(app);
  }
}
run().then(()=>process.exit(0),error=>{console.error(error);process.exit(1);});
