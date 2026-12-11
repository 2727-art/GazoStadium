"use strict";

// Two independent browsers against the loopback demo only. Seed their published
// book in a fresh channel, then read the real map pixels and RTDB client writes.
const assert=require("node:assert/strict");
const {randomInt}=require("node:crypto");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
const {getDatabase}=require("firebase-admin/database");
const {origin,probeSdk}=require("./qa-quest-town.cjs");
const project="demo-gazostadium";
const channel=randomInt(800,980000);

async function until(check,label) {
  for(let n=0;n<200;n++) {
    const result=await check();
    if(result)return result;
    await new Promise(resolve=>setTimeout(resolve,150));
  }
  throw Error("Timed out: "+label);
}
async function run() {
  for(const key of ["FIRESTORE_EMULATOR_HOST","FIREBASE_DATABASE_EMULATOR_HOST"])
    assert.match(process.env[key] || "",/^127\.0\.0\.1:\d+$/);
  const admin=initializeApp({projectId:project,databaseURL:"https://"+project+"-default-rtdb.firebaseio.com"});
  const town=getDatabase(admin).ref("questTown"),firestore=getFirestore(admin);
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try {
    async function traveler(name,book) {
      const context=await browser.newContext({viewport:book?{width:390,height:844}:{width:1280,height:900}});
      await context.route("**/*",route=>{
        const {hostname,protocol}=new URL(route.request().url());
        return hostname==="127.0.0.1" || ["blob:","data:"].includes(protocol)?route.continue():route.abort();
      });
      await context.addInitScript(({name,channel})=>{
        sessionStorage.setItem("hariai.quest.return-channel",String(channel));
        localStorage.setItem("hariai-stadium-online-name-v1",name);
        const paint=CanvasRenderingContext2D.prototype.drawImage;
        window.companionPaints=[];
        CanvasRenderingContext2D.prototype.drawImage=function(image,...args) {
          if(this.canvas.id==="field" && image.currentSrc?.includes("/companions.png")) {
            const samples=window.companionPaints;
            samples.push({sx:args[0],sy:args[1],x:args[4],y:args[5],at:performance.now()});
            if(samples.length>200)samples.shift();
          }
          return paint.call(this,image,...args);
        };
      },{name,channel});
      const page=await context.newPage(),poses=[],changes=[];
      page.on("pageerror",err=>console.error("Browser:",err.message));
      page.on("response",async r=>{
        if(r.url().endsWith("/questLobbyAction") && r.request().postDataJSON()?.data?.action==="companion")
          changes.push({status:r.status(),reply:await r.json()});
      });
      page.on("websocket",socket=>socket.on("framesent",frame=>{
        try {
          const packet=JSON.parse(frame.payload)?.d;
          if(["m","p"].includes(packet?.a) && /\/presence$/.test(packet.b?.p) && Object.hasOwn(packet.b.d,"x"))
            poses.push(packet.b.d);
        } catch { /* protocol acknowledgements */ }
      }));
      await page.goto(origin+"/quest/assets/actors/companions.png?firebaseEmulators=1");
      const uid=await probeSdk(page);
      if(book)await firestore.collection("questInventories").doc(uid).set({companions:book},{merge:true});
      await town.child("lastChannels/"+uid).set({channel,sequence:0,at:Date.now()});
      await page.goto(origin+"/quest/?firebaseEmulators=1");
      await page.waitForFunction(n=>document.querySelector("[data-town-channel]")?.textContent.includes("Ch."+n),channel,{timeout:60000});
      return {context,uid,page,poses,changes};
    }
    const owner=await traveler("同行者の旅人",{members:{gel:{wins:0,colors:[0]},dragon:{wins:0,colors:[0,2]},bat:{wins:0,colors:[0]}},
      active:{kind:"gel",variant:0},support:{kind:"bat",variant:0},pending:null,firstWins:10});
    const observed=(p,row,variant)=>p.waitForFunction(([row,variant])=>window.companionPaints.some(sample=>
      performance.now()-sample.at<300 && sample.sy===row*32 && Math.floor(sample.sx/128)===variant),[row,variant]);
    await observed(owner.page,0,0);
    await observed(owner.page,1,0);
    const entry=Object.entries((await town.child("sessions").get()).val()).find(([,s])=>s.uid===owner.uid);
    const presence=town.child("sessions/"+entry[0]+"/presence");
    const before=(await presence.get()).val();
    assert.equal(before.sharing,false);
    const seen=owner.poses.length;
    await owner.page.locator("#field").focus();
    async function step(direction) {
      await owner.page.keyboard.press(direction);
      await owner.page.waitForTimeout(230);
    }
    for(const key of ["ArrowRight","ArrowRight","ArrowDown","ArrowLeft"])await step(key);
    const quiet=(await presence.get()).val();
    assert.deepEqual([quiet.sharing,quiet.x,quiet.y,quiet.walk],[false,before.x,before.y,before.walk]);
    assert.equal(owner.poses.length-seen,0);
    console.log("Solo: 4 steps, 0 position writes, 0 companion movement writes.");
    const guest=await traveler("同行者を見る旅人");
    await observed(guest.page,0,0);
    await observed(guest.page,1,0);
    const admission=await until(async()=>{
      const p=(await presence.get()).val();
      return p.sharing && p.x===before.x+1 && p.y===before.y+1 && p;
    },"fresh position on first neighbor");
    await until(()=>owner.poses.length>seen,"wake packet observation");
    assert.equal(admission.companion,"gel:0:bat:0");
    assert.ok(owner.poses.slice(seen).every(p=>!("companion" in p)));
    await step("ArrowRight");
    await step("ArrowUp");
    await observed(guest.page,0,0);
    await until(()=>guest.page.evaluate(()=>new Set(window.companionPaints.map(s=>s.x+","+s.y)).size>4),"remote walking sprites");
    await owner.page.locator('[data-place="guild"]').click();
    await owner.page.locator('[data-guild-tab="companions"]').click();
    await owner.page.locator('#companion-species button').filter({hasText:"古竜"}).click();
    await owner.page.locator('#companion-colors button').nth(2).click();
    await owner.page.locator('#companion-select').click();
    try {await Promise.all([observed(guest.page,11,2),observed(owner.page,11,2)]);}
    catch(error) {
      console.error("Selection",await owner.page.locator("#companion-following").textContent(),
        (await firestore.collection("questInventories").doc(owner.uid).get()).get("companions.active"),
        (await presence.get()).val(),owner.changes,await Promise.all([owner,guest].map(t=>t.page.evaluate(()=>window.companionPaints.at(-1)))));
      throw error;
    }
    assert.equal((await presence.get()).val().companion,"dragon:2:bat:0");
    await owner.page.locator('#companion-species button').filter({hasText:"しずくスライム"}).click();
    await owner.page.locator('#companion-select-support').click();
    await until(async()=>(await presence.get()).val().companion==="dragon:2:gel:0","replace support");
    await observed(guest.page,0,0);
    await owner.page.reload();
    await observed(owner.page,11,2);
    await observed(owner.page,0,0);
    await owner.page.locator('[data-place="guild"]').click();
    await owner.page.locator('[data-guild-tab="companions"]').click();
    await owner.page.locator('#companion-rest-support').click();
    const refreshed=await until(async()=>Object.entries((await town.child("sessions").get()).val() || {})
      .find(([,s])=>s.uid===owner.uid && s.presence?.companion==="dragon:2"),"rest only support");
    await owner.page.locator('#companion-rest').click();
    await until(async()=>!(await town.child("sessions/"+refreshed[0]+"/presence/companion").get()).exists(),"retire companion in town");
    await guest.page.waitForFunction(()=>performance.now()-(window.companionPaints.at(-1)?.at || 0)>600);
    console.log("Two browsers: both followers visible on late join; both slots updated and restored after reload, retired separately. No follower movement writes.");
  } finally {
    await browser.close();
    await deleteApp(admin);
  }
}
run().then(()=>process.exit(0),error=>{console.error(error);process.exit(1);});
