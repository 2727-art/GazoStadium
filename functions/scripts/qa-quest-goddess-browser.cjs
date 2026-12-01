"use strict";

// Two independent emulator guests in the same town. Only the promotion and wounds
// are fixtures; the portal, ten turns, resume, result and boards use real callables.
const assert=require("node:assert/strict");
const {createHash,randomInt}=require("node:crypto");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
const {getDatabase}=require("firebase-admin/database");
const {openPlayer,probeSdk,origin}=require("./qa-quest-town.cjs");

async function run() {
  for(const key of ["FIRESTORE_EMULATOR_HOST","FIREBASE_DATABASE_EMULATOR_HOST"])
    assert.match(process.env[key] || "",/^127\.0\.0\.1:\d+$/);
  const project="demo-gazostadium",channel=randomInt(10000,900000);
  const app=initializeApp({projectId:project,databaseURL:"https://"+project+"-default-rtdb.firebaseio.com"});
  const db=getFirestore(app),town=getDatabase(app).ref("questTown");
  const browser=await chromium.launch({channel:"chrome",headless:true});
  const entry=origin+"/quest/?firebaseEmulators=1";
  const contains=(page,selector,text)=>page.waitForFunction(([s,t])=>document.querySelector(s)?.textContent.includes(t),[selector,text]);
  const action=(page,id)=>page.locator('[data-goddess-action="'+id+'"]');
  async function visitor(name,touch,grade) {
    const visitor=await openPlayer(browser,name,touch,origin+"/robots.txt?firebaseEmulators=1");
    const {page}=visitor;page.setDefaultTimeout(35000);
    const uid=await probeSdk(page);
    await page.evaluate(async uid=>(await import("/quest/shop-network.mjs")).requestShop(uid,{action:"state"}),uid);
    const inventory=db.collection("questInventories").doc(uid);
    if(grade)await inventory.update({"adventure.grade":grade,"adventure.hp":13});
    await town.child("lastChannels/"+uid).set({channel,sequence:0,at:Date.now()});
    await visitor.context.addInitScript(channel=>sessionStorage.setItem("hariai.quest.return-channel",String(channel)),channel);
    await page.goto(entry);await contains(page,"[data-town-channel]","Ch."+channel);
    return {...visitor,uid,inventory};
  }
  try {
    const name="女神勇者"+channel;
    const fighter=await visitor(name,true,5),guest=await visitor("女神見学"+channel,false,0);
    const {page,inventory}=fighter,observer=guest.page;
    const raw=async()=>(await inventory.get()).data();
    const actor=createHash("sha256").update("quest-occupancy:"+fighter.uid).digest("hex").slice(0,32);
    async function checkAttendance(zone) {
      const rows=await town.child("occupancy").orderByChild("actor").equalTo(actor).get();
      const leases=Object.values(rows.val() || {});
      assert.ok(leases.length>0 && leases.every(row=>row.zone===zone));
    }
    await contains(observer,"#town-peers",name);
    await observer.locator('[data-place="goddess"]').click();
    await contains(observer,"#goddess-dialog","昇級");
    assert.equal(await action(observer,"start").count(),0);
    await action(observer,"close").click();
    const tracks=[];
    page.on("request",request=>{if(request.url().includes("goddess") && request.url().includes(".mp3"))tracks.push(request.url());});
    await page.locator('[data-place="goddess"]').click();
    await action(page,"start").waitFor();assert.equal(tracks.length,0);
    const gear=(await raw()).gear;
    await action(page,"start").click();
    await action(page,"attack").waitFor();await action(page,"attack").click();
    await contains(page,"#goddess-dialog .gd-eyebrow","第2");
    await observer.waitForFunction(n=>!document.querySelector("#town-peers")?.textContent.includes(n),name);
    await checkAttendance("dungeon");
    const stored=(await raw()).goddess.active;
    await page.reload();await contains(page,"#goddess-dialog[open] .gd-eyebrow","第2");
    assert.deepEqual((await raw()).goddess.active,stored);
    for(let turn=2;turn<=10;turn++){
      await contains(page,"#goddess-dialog .gd-eyebrow","第"+turn);
      if(turn===5 || turn===9)await contains(page,".gd-tell","1.5");
      await action(page,turn===4 || turn===8?"guard":"attack").click();
      await page.waitForFunction(t=>document.querySelector(".gd-score") || !document.querySelector(".gd-eyebrow")?.textContent.includes("第"+t+" /"),turn);
      if(await page.locator(".gd-score").isVisible())break;
    }
    const score=Number((await page.locator(".gd-score").innerText()).replaceAll(",",""));
    assert.ok(score>0);
    const after=await raw();assert.equal(after.goddess.lastResult.score,score);
    assert.equal(after.adventure.hp,13);assert.deepEqual(after.gear,gear);
    assert.equal(await action(page,"practice").count(),0);
    await page.locator(".gd-actions [data-goddess-action=close]").click();
    await contains(observer,"#town-peers",name);
    await checkAttendance("town");
    for(const p of [page,observer]){
      await p.locator('[data-place="board"]').click();
      await contains(p,"#goddess-ranking",name);
      await contains(p,"#goddess-ranking",score.toLocaleString("ja-JP"));
    }
    assert.equal(tracks.length,1);
    assert.deepEqual(fighter.errors,[]);assert.deepEqual(guest.errors,[]);
    console.log(JSON.stringify({score,outcome:after.goddess.lastResult.status,turn:after.goddess.lastResult.combat.turn,
      resumed:true,peerRemovedAndRestored:true,bothBoards:true,townHp:13,mp3Downloads:tracks.length}));
  } finally {await browser.close();await deleteApp(app);}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
