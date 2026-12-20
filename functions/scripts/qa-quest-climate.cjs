"use strict";
// Playwright rendering check. All requests are local files or an in-memory
// angler. The clock, save and wallet of the running emulator are untouched.
const assert=require("node:assert/strict");
const path=require("node:path");
const fs=require("node:fs/promises");
const {build}=require("./stage-quest-lake.cjs");
const sky=require("../quest-lake-sky");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const packaged=process.argv.includes("--public");

async function main(){
  const root=packaged?path.resolve(__dirname,"../.."):await build();
  if(packaged)await fs.mkdir(path.join(root,"tmp"),{recursive:true});
  const output=await fs.mkdtemp(path.join(root,packaged?"tmp/quest-lake-web-qa-":"screens-"));
  await fs.writeFile(path.join(output,".gitignore"),"*\n");
  console.log(output);
  const browser=await chromium.launch({executablePath:process.env.QUEST_QA_CHROME,headless:true,
    args:["--disable-background-networking","--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
  try{
    const page=await browser.newPage({viewport:{width:1060,height:710},timezoneId:"America/Los_Angeles"});
    page.setDefaultTimeout(65000);
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    // No DNS or Firebase access. Exercise the HTTPS branch using built assets.
    const origin=packaged?"https://lake-preview.invalid":"http://127.0.0.1:4188";
    await page.route("**/*",async route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin)return route.abort();
      let file=url.pathname;
      if(file==="/quest/shop-network.mjs"){
        return route.fulfill({contentType:"text/javascript",body:`
          export const shopOwner=()=>"climate-fixture";
          export function requestShop(uid,{action}){
            if(action==="lakeStatus")return {ownerUid:uid,lakeAccess:"open"};
            if(action!=="state")throw Error(action);
            return {ownerUid:uid,gear:[],equipped:{weapon:null,shield:null},balance:0,inventory:{},adventure:{hp:20},
              sequence:1,fishing:{schemaVersion:2,lakeAccess:"open",xp:20000,carryNum:0,carryDen:1,lifetimeCatches:800,lakeFish:[],
                journal:{},serverNow:window.testInstant,lake:{boat:true,away:true,rod:"bamboo",upgrades:{},
                  coins:0,baits:{glow:5},companion:{name:"きなこ",exp:0,coatId:0,selectedForm:0,auto:true}}}};
          }`});
      }
      if(file.endsWith("/"))file+="index.html";
      const local=path.resolve(root,"."+decodeURIComponent(file));
      if(!local.startsWith(root+path.sep)||packaged&&!file.startsWith("/quest/")&&file!=="/anju-pay-format.mjs"){
        errors.push("Unexpected path "+file);
        return route.abort();
      }
      return route.fulfill({path:local,...(file.endsWith(".mjs")?{contentType:"text/javascript"}:{})});
    });
    // Find two consecutive slots in summer, after 18 JST, ending in clear skies.
    let at=Date.UTC(2026,6,1,9,30);
    while(sky.current(at).weather!==0||sky.current(at-1).weather===0)at+=86400000;
    await page.addInitScript(t=>{window.testInstant=t;},at-120000);
    await page.goto(origin+"/quest/lake/"+(packaged?"":"?firebaseEmulators&debug"));
    if(packaged){
      await page.waitForFunction(()=>document.querySelector("#loading")?.style.display==="none"||
        document.querySelector("#lakeSync.ready[open]"),null,{timeout:75000});
      assert.deepEqual(errors,[]);
      assert.equal(await page.locator("#lakeSync.ready[open]").count(),0,await page.locator("#lakeSync p").textContent());
      await page.locator("#lake[data-coat]").waitFor();
      assert.equal(await page.evaluate(()=>typeof window.lakeTest),"undefined");
    }else await page.waitForFunction(()=>window.lakeTest?.frames>1);
    const move=async t=>{
      await page.evaluate(ms=>{Object.defineProperty(lakeCloud,"now",{get:()=>ms,configurable:true});},t);
      await page.waitForFunction(label=>document.getElementById("lakeStamp").textContent.startsWith(label),sky.label(t));
      console.log(await page.locator("#skyReport").innerText());
    };
    const click=selector=>page.locator(selector).click();
    const snap=name=>page.screenshot({path:path.join(output,name+".png")});
    await click("#angle");
    await click("#calendarOpen");
    await move(at-60000);
    assert.match(await page.locator("#guestOdds").innerText(),/12%/);
    await move(at+60000);
    assert.match(await page.locator("#guestOdds").innerText(),/45%/);
    await click("#chooseBait");
    await click("#baitRow button[value='4']");
    await click("#calendarOpen");
    assert.match(await page.locator("#guestOdds").innerText(),/80%/);
    assert.match(await page.locator("#calendarNow").innerText(),/星灯ニシキ/);
    await snap("summer-night");
    let winter=Date.UTC(2026,11,1,3,2);
    while(sky.current(winter).weather!==3)winter+=86400000;
    await move(winter);
    assert.match(await page.locator("#guestOdds").innerText(),/6%/);
    await snap("winter-noon");
    await page.setViewportSize({width:390,height:844});
    await snap("mobile");
    await click("#calendarDone");
    assert.deepEqual(errors,[]);
    await page.goto("about:blank");
    console.log("PASS: JST in a non-Japanese timezone, weather rollover, bait change, year-round chance");
  }finally{
    // Avoid waiting on the last software-rendered WebGL frame at shutdown.
    await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,10000).unref())]);
  }
}
main().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
