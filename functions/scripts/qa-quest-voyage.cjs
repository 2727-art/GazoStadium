"use strict";
// Use a disposable browser profile, the local SDK bundle and emulated identities.
const assert=require("node:assert/strict");
const {origin}=require("./stage-quest-lake.cjs");
const {isLocal}=require("../quest-fishing-save");
const {join}=require("node:path");
module.exports=async function voyage({trialOnly=false,checkRelease=false}={}){
  assert.ok(isLocal());
  const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
  const env={...process.env};
  for(const [key,value] of Object.entries(env))if(key.startsWith("QA_"))env[key.slice(3)]=value;
  const browser=await chromium.launch({env,headless:true,executablePath:process.env.QUEST_QA_CHROME,
    args:["--disable-background-networking","--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
  const page=await browser.newPage({viewport:{width:1140,height:760},deviceScaleFactor:1});
  const errors=[],lakeTurns=[];
  page.setDefaultTimeout(60000);
  await page.route("**/*",route=>{
    const url=new URL(route.request().url());
    if(url.hostname==="127.0.0.1"||["blob:","data:"].includes(url.protocol))return route.continue();
    errors.push(url.hostname);
    return route.abort();
  });
  page.on("pageerror",e=>{errors.push(e.message);console.error("Browser error",e.stack?.slice(0,500));});
  page.on("console",m=>{if(m.type()==="error")console.warn("Console",m.text().slice(0,240));});
  page.on("response",r=>{if(!r.ok()&&r.status()!==304)console.warn("HTTP",r.status(),new URL(r.url()).pathname);});
  page.on("response",async response=>{
    if(!response.url().endsWith("/questShopAction")||response.request().method()!=="POST")return;
    const reply=(await response.json().catch(()=>null))?.result;
    const event=reply?.event;
    if(["lakeCast","lakeCatch","lakeMiss"].includes(event?.type)){
      lakeTurns.push([event.type,reply.replyVersion,reply.sequence-reply.baseSequence,
        Object.hasOwn(reply,"balance"),Object.hasOwn(reply.fishing,"lakeFish")]);
    }
    if(event)console.log("Receipt",event.type,event.reason||"");
  });
  page.on("dialog",d=>d.accept());
  const snap=async name=>page.screenshot({path:join(process.cwd(),name+".png"),timeout:15000});
  const hit=async selector=>{console.log("UI",selector);await page.locator(selector).first().click();};
  // Only --browser runs this, against its own freshly seeded demo.
  const admin=require("firebase-admin/app");
  const app=checkRelease?admin.initializeApp({projectId:"demo-gazostadium"},"browser-release"):null;
  let revision=1;
  async function change(action){
    const db=require("firebase-admin/firestore").getFirestore(app);
    const result=await require("../quest-lake-release").transact(db,{action,expectedRevision:revision});
    assert.equal(result.mode,"open");
    revision=result.revision;
    console.log("Release",action,revision);
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  }
  const paused=page.locator("#lakeSync[open].ready p").filter({hasText:"一時休止中"});
  try {
    await page.goto(origin+"/");
    await page.waitForURL("**/trial/?firebaseEmulators");
    await page.evaluate(()=>{
      localStorage.setItem("hariai-stadium-online-name-v1","湖の旅人");
    });
    if(trialOnly){
      const state=()=>page.evaluate(async()=>{
        const api=await import("/quest/shop-network.mjs?v=angler-save-v2");
        const v=await api.requestShop(await api.shopOwner(),{action:"state"});
        return [v.balance,v.fishing.lake.boat,v.fishing.lake.companion?.coatId??null];
      });
      await hit('a[href^="/quest/"]');
      await page.waitForURL("**/quest/?firebaseEmulators");
      await page.locator("#my-tabby:enabled").waitFor();
      assert.deepEqual(await state(),[0,false,null]);
      await page.evaluate(async()=>{
        const api=await import("/quest/shop-network.mjs?v=angler-save-v2");
        await api.requestShop(await api.shopOwner(),{action:"adoptCat",coatId:2,name:"くろ",requestId:crypto.randomUUID()});
      });
      for(const [index,expected] of [[80,false,2],[80,false,2],[20,true,2]].entries()){
        await page.goto(origin+"/");
        const response=page.waitForResponse(r=>r.url()===origin+"/trial/start");
        await hit("#start");
        assert.equal((await response).status(),204);
        await page.waitForURL("**/quest/?firebaseEmulators");
        await page.locator("#my-tabby:enabled").waitFor();
        const result=await state();
        assert.deepEqual(result,expected);
        console.log("Trial",result);
        if(index===1){
          await page.evaluate(async()=>{
            const api=await import("/quest/shop-network.mjs?v=angler-save-v2");
            await api.requestShop(await api.shopOwner(),{action:"buyBoat",expectedCost:60,requestId:crypto.randomUUID()});
          });
        }
      }
      assert.deepEqual(errors,[]);
      console.log("PASS: direct start, one trial credit, retained kitten and post-purchase balance");
      const fresh=await browser.newPage();
      await fresh.route("**/*",route=>{
        const url=new URL(route.request().url());
        return url.hostname==="127.0.0.1"||["blob:","data:"].includes(url.protocol)?route.continue():route.abort();
      });
      for(const expected of [204,409]){
        await fresh.goto(origin+"/");
        await fresh.locator("details > summary").click();
        const response=fresh.waitForResponse(r=>r.url()===origin+"/trial/advanced");
        await fresh.locator("#advanced").click();
        assert.equal((await response).status(),expected);
        if(expected===204){
          await fresh.waitForURL("**/quest/?firebaseEmulators");
          await fresh.locator("#my-tabby:enabled").waitFor();
        }else await fresh.locator("#status:has-text('新規')").waitFor();
        const result=await fresh.evaluate(async()=>{
          const api=await import("/quest/shop-network.mjs?v=angler-save-v2");
          const v=await api.requestShop(await api.shopOwner(),{action:"state"});
          return [v.balance,v.fishing.level,v.fishing.tackle.bait,v.fishing.lake.boat];
        });
        assert.deepEqual(result,[80,90,{giant:10,rare:10,gold:10,dragon:10},false]);
      }
      await fresh.close();
      console.log("PASS: advanced guest fixture, no repeat grant or reset");
      return;
    }
    await hit("#start");
    await page.waitForURL("**/quest/?firebaseEmulators");
    const pier='[data-place="harbor"]';
    await page.locator("#my-tabby:enabled").waitFor();
    await snap("town");
    await hit(pier);
    // A first visit opens the meeting automatically after checking access.
    await page.locator("#meeting[open]").waitFor();
    await page.locator("#meet-line button").first().waitFor();
    assert.equal(await page.locator(".kitten-preview").count(),0,"full 3D pier expected on WebGL 2");
    assert.equal(await page.locator("#meet-line button").count(),6);
    await snap("kittens");
    await hit("#meet-line button:nth-child(5)");
    await hit("#meet-pet");await hit("#meet-adopt");await hit("#meet-yes");
    await hit("#meet-walk");
    await hit(pier);
    await hit("#pier-action:has-text('ボートを購入')");
    await hit("#pier-action:has-text('で購入する')");
    if(checkRelease){
      const uid=await page.evaluate(async()=>(await import("/quest/shop-network.mjs?v=angler-save-v2")).shopOwner());
      await require("firebase-admin/firestore").getFirestore(app).doc("questInventories/"+uid)
        .update({"fishing.tackle":{bait:{giant:1}}});
    }
    await hit("#pier-action:has-text('出航する')");
    await page.waitForURL("**/quest/lake/?firebaseEmulators");
    await page.locator("#loading").waitFor({state:"hidden",timeout:75000});
    await page.locator("#lake[data-coat]").waitFor();
    assert.equal(await page.locator("#lake").getAttribute("data-coat"),"三毛猫");
    await snap("lake");
    await hit("#angle");
    await page.locator("#cast").waitFor();
    await snap("first-person");
    await hit("#calendarOpen");
    await page.locator("#skyReport").waitFor();
    const report=await page.locator("#skyReport").innerText();
    console.log("Lake clock",report);
    assert.match(report,/日本時間/);
    assert.match(report,/\d{2}:\d{2}/);
    assert.equal(await page.locator("#lakeOptions .lakeChoice:visible,#seasonMatch:visible,#rain:visible").count(),0);
    await snap("sky");
    if(checkRelease){
      await hit("#chooseSpecial");
      assert.equal(await page.locator("#specialRow button").count(),4);
      await snap("guild-bait");
      await hit('#specialRow [data-special="giant"]');
      assert.match(await page.locator("#baitReadout").innerText(),/巨魚の餌/);
      await hit("#baitOpen");
      await hit("#chooseSpecial");
      await hit("#specialReset");
      assert.match(await page.locator("#baitReadout").innerText(),/練り餌/);
      console.log("PASS: inherited guild bait, explicit one-cast selection and cancellation");
    }
    await hit("#calendarDone");
    if(checkRelease){
      await change("pause");
      await paused.waitFor();
      await snap("paused");
      await change("resume");
      await page.locator("#lakeSync[open]").waitFor({state:"detached"});
      assert.equal(await page.locator("#lake").getAttribute("data-coat"),"三毛猫");
    }
    await hit("#rodOpen");
    assert.match(await page.locator("#rodForge").innerText(),/強化\s*100 G/);
    assert.equal(await page.locator("#rodForge").isDisabled(),true);
    await snap("rod-cost");
    await hit("#forgeSupport");
    await page.locator("#forge-weapon").waitFor();
    assert.match(await page.locator("#forge-weapon option:checked").innerText(),/木の剣/);
    await page.waitForFunction(()=>[...document.querySelectorAll("#supportSlots img:not([hidden])")]
      .every(img=>img.complete&&img.naturalWidth>0));
    await snap("gear");
    await hit("#rodClose");
    await page.setViewportSize({width:760,height:500});
    await page.keyboard.press("Digit1");
    await hit("#cast");
    // The HUD section contains absolutely positioned children. Its own
    // bounding box can have zero height even while the controls are visible.
    await page.locator('#angling[data-stage="bite"]').waitFor({state:"attached",timeout:130000});
    await page.keyboard.press(await page.locator("#fishRun").getAttribute("data-left")!==null?"ArrowRight":"ArrowLeft");
    await page.locator('#angling:is([data-stage="catch"],[data-stage="miss"])').waitFor({state:"attached",timeout:90000});
    assert.equal(await page.locator("#angling").getAttribute("data-stage"),"catch");
    assert.match(await page.locator("#anglerPrize").innerText(),/＋1 EXP/);
    console.log("PASS: school, strike and persisted catch");
    await hit("#stallSell");
    await hit('#stallTender [data-tender="pay"]');
    if(await page.locator("#stallAction").isDisabled())await hit("#stallStock button");
    await hit("#stallAction");
    assert.match(await page.locator("#stallTotal").innerText(),/0\.01/);
    assert.match(await page.locator("#stallNote").innerText(),/繰越/);
    await snap("lake-pay-review");
    await hit("#stallSecondary");
    await hit("#stallClose");
    await page.keyboard.press("Escape");
    await hit("#creel");
    assert.match(await page.locator("#basketHint").innerText(),/街と共通の魚籠 1 \/ 200匹/);
    assert.match(await page.locator("#fishList").innerText(),/猫 ＋10 EXP/);
    await snap("first-meal");
    console.log("PASS: 100 G rod quote, 1 EXP for the first school and 10 EXP meal preview");
    if(checkRelease){
      await change("pause");
      await paused.waitFor();
      await hit("#lakeSync button:has-text('街に戻る')");
    }else await hit("#townBag");
    await page.waitForURL(url=>url.pathname==="/quest/"&&url.searchParams.has("firebaseEmulators"));
    await page.locator("#my-tabby:enabled").waitFor();
    if(checkRelease){
      await change("resume");
      console.log("PASS: pause, resume in place, return while paused, resume in town");
    }
    // The optional trial link must not reset a returning user's balance.
    await page.goto(origin+"/trial/?firebaseEmulators");
    await hit("#start");
    await page.waitForURL("**/quest/?firebaseEmulators");
    await page.locator("#my-tabby:enabled").waitFor();
    const result=await page.evaluate(async()=>{
      const api=await import("/quest/shop-network.mjs?v=angler-save-v2");
      const v=await api.requestShop(await api.shopOwner(),{action:"state"});
      return [v.balance,v.fishing.lake.companion.coatId,v.fishing.lake.away,
        v.fishing.lifetimeCatches,v.fishing.lakeFish.length,v.fishing.lakeFish[0]?.species,
        v.fishing.xp,v.fishing.lakeFish[0]?.rewardVersion];
    });
    assert.deepEqual(result,[20,4,false,1,1,8,1,2]);
    assert.deepEqual(lakeTurns,[["lakeCast",2,1,false,false],["lakeCatch",2,1,false,false]]);
    console.log("PASS: two consecutive lake deltas, no redundant wallet or fish list, full town state after return");
    await page.setViewportSize({width:390,height:844});
    await hit('[data-place="shop"]');
    await hit("#lake-market-all");
    await hit("#lake-sell-pay");
    assert.match(await page.locator("#lake-sale-outcome").innerText(),/0\.01/);
    await page.locator("#lake-sale-confirm").scrollIntoViewIfNeeded();
    await snap("town-pay-review");
    await hit("#lake-sale-confirm");
    await page.waitForFunction(()=>document.getElementById("lake-market-wallet")?.textContent.includes("0.01"));
    const sold=await page.evaluate(async()=>{
      const api=await import("/quest/shop-network.mjs?v=angler-save-v2");
      const v=await api.requestShop(await api.shopOwner(),{action:"state"});
      const f=v.fishing;
      return [v.balance,f.lake.coins,f.lakeBuyback.remainder,f.lakeFish.length,f.xp,
        f.lakeBuyback.catches,f.lakeBuyback.species,f.journal["lake-lantern-minnow"].count];
    });
    assert.deepEqual(sold,[20,0,1,0,1,1,1,1]);
    console.log("PASS: cancelled lake offer, town Pay sale, carried fraction and retained journal");
    assert.deepEqual(errors,[]);
    console.log("PASS: town, kitten, boat, lake, fishing view and return");
  }catch(error){
    console.error("Screen",new URL(page.url()).pathname,(await page.locator("body").innerText({timeout:3000}).catch(()=>"")).slice(0,440));
    await snap("qa-error").catch(()=>{});
    throw error;
  }finally{
    if(app)await admin.deleteApp(app);
    // Leave the active WebGL page before shutting down the temporary browser.
    await page.goto("about:blank",{timeout:6000}).catch(()=>{});
    await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,10000))]);
  }
};
