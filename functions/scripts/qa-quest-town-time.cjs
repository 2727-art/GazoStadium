"use strict";

// Run against the local quest and Firebase emulators. --screenshots saves a map comparison.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {openPlayer,probeSdk,origin} = require("./qa-quest-town.cjs");

const jstDate = new Date(Date.now()+9*3600000).toISOString().slice(0,10);
const instant = time => new Date(jstDate+"T"+time+"+09:00");

async function showPeriod(page,time,label) {
  await page.clock.setFixedTime(instant(time));
  await page.locator("#town-period").filter({hasText:label}).waitFor();
}

async function mapSample(page) {
  return page.locator("#field").evaluate(field=>{
    const sample=document.createElement("canvas");
    sample.width=32;sample.height=24;
    const ctx=sample.getContext("2d");
    ctx.drawImage(field,0,0,sample.width,sample.height);
    return Array.from(ctx.getImageData(0,0,sample.width,sample.height).data);
  });
}

async function saveComparison(page,shots) {
  const preview=await page.evaluate(async shots=>{
    const canvas=document.createElement("canvas");
    const width=480,height=320,gap=12;
    canvas.width=width*3+gap*4;canvas.height=height+52+gap;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="#1e2937";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.imageSmoothingEnabled=false;ctx.font='bold 20px "Yu Gothic",sans-serif';ctx.fillStyle="#fff5d7";
    for(const [i,{label,range,src}] of shots.entries()) {
      const image=new Image();image.src=src;await image.decode();
      const x=gap+(width+gap)*i;
      ctx.fillText(label+"　"+range,x,34);ctx.drawImage(image,x,52,width,height);
    }
    return canvas.toDataURL("image/png").split(",")[1];
  },shots);
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),"hariai-town-periods-"));
  const file=path.join(directory,"town-morning-day-night.png");
  await fs.writeFile(file,Buffer.from(preview,"base64"));console.log("Map comparison:",file);
}

async function verify(browser,mobile) {
  const {page,errors,context}=await openPlayer(browser,"時刻を調べる旅人",mobile,origin+"/robots.txt?firebaseEmulators");
  try {
    await probeSdk(page);
    const client=await context.newCDPSession(page);
    const timezoneId=mobile?"Asia/Tokyo":"America/Los_Angeles";
    await client.send("Emulation.setTimezoneOverride",{timezoneId});
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.clock.setFixedTime(instant("04:59:59"));
    await page.goto(origin+"/quest/?firebaseEmulators=");
    await page.locator("#loading").waitFor({state:"hidden"});
    await page.locator("#town-period").filter({hasText:"夜"}).waitFor();

    const shots=[],samples=[];
    for(const [time,label,range] of [["05:00:00","朝","05:00–09:59"],["10:00:00","昼","10:00–17:59"],["18:00:00","夜","18:00–04:59"]]) {
      await showPeriod(page,time,label);
      samples.push(await mapSample(page));
      if(!mobile && process.argv.includes("--screenshots")) {
        shots.push({label,range,src:await page.locator("#field").evaluate(field=>field.toDataURL())});
      }
    }
    for(const [i,j] of [[0,1],[1,2],[2,0]]) {
      const same=samples[i].filter((channel,n)=>channel===samples[j][n]).length;
      assert.ok(same<samples[i].length*.85,"each period must change the visible map");
    }
    if(shots.length)await saveComparison(page,shots);
    if(mobile) {
      await page.locator('[data-place="gate"]').tap();
      await page.locator("#location").filter({hasText:"地下1階"}).waitFor();
      await page.locator("#town-period").waitFor({state:"hidden"});
      // Let the dungeon entry fade finish before comparing the stationary map.
      await page.waitForTimeout(450);
      const before=await mapSample(page);
      await page.clock.setFixedTime(instant("06:00:00"));
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.deepEqual(await mapSample(page),before,"the same dungeon must render identically by day and night");
      assert.equal(await page.locator("#town-period").isVisible(),false);
      await page.locator('[data-place="up"]').tap();
      await page.locator("#town-period").filter({hasText:"朝"}).waitFor();
    }
    assert.deepEqual(errors,[]);
    console.log("PASS",timezoneId,mobile?"phone including dungeon return":"desktop","JST 05:00, 10:00 and 18:00 on an open page");
  } finally {await context.close();}
}

(async()=>{
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try {await verify(browser,false);await verify(browser,true);}
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
