"use strict";

// Requires the local quest at :4178 and demo Firebase emulators. --screenshots saves the four upgrade stages.
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const os=require("node:os");
const path=require("node:path");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {provision,go,close,balance,bag,selectGear}=require("./qa-quest-shop.cjs");

async function desktop(page) {
  await page.setViewportSize({width:1280,height:900});
  await page.clock.setFixedTime(new Date());
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.waitForFunction(()=>document.querySelector("#field").width===768);
}

async function portraits(owner,observer,peerId,previous) {
  const portrait=owner.locator("#portrait");
  if(previous)await owner.waitForFunction(last=>document.querySelector("#portrait").toDataURL()!==last,previous);
  const image=await portrait.evaluate(canvas=>canvas.toDataURL());
  await observer.waitForFunction(({image,peerId})=>{
    const row=document.querySelector('[data-peer="'+peerId+'"] canvas');
    const talk=document.querySelector("#town-talk-portrait");
    return row?.toDataURL()===image && (!document.querySelector("#town-talk").open || talk.toDataURL()===image);
  },{image,peerId});
  return image;
}

async function fieldSprite(page) {
  // Capture only the actor at the forge entry. Nameplates, the idle marker and ambient effects lie outside this crop.
  return page.locator("#field").evaluate(async field=>{
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    const crop=document.createElement("canvas");crop.width=42;crop.height=40;
    crop.getContext("2d").drawImage(field,155,208,42,40,0,0,42,40);
    return crop.toDataURL();
  });
}

async function saveComparison(page,portraits) {
  const png=await page.evaluate(async shots=>{
    const c=document.createElement("canvas");c.width=592;c.height=185;
    const ctx=c.getContext("2d");ctx.imageSmoothingEnabled=false;
    ctx.fillStyle="#202d35";ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle="#f6e8bf";ctx.font='bold 17px "Yu Gothic",sans-serif';
    ctx.fillText("木の剣・木の盾",14,24);
    for(const [i,url] of shots.entries()){
      const image=new Image();image.src=url;await image.decode();
      ctx.drawImage(image,14+146*i,29,120,124);
      ctx.textAlign="center";ctx.fillText("+"+i,74+146*i,174);
    }
    return c.toDataURL().split(",")[1];
  },portraits);
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),"hariai-appearance-qa-"));
  const output=path.join(folder,"wood-equipment-upgrades.png");
  await fs.writeFile(output,Buffer.from(png,"base64"));console.log(output);
}

async function run() {
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try {
    const name="磨き職人"+Date.now().toString(36).slice(-4);
    const a=await provision(browser,320,name),b=await provision(browser,0,"街の見習い");
    const owner=a.page,observer=b.page;
    await Promise.all([desktop(owner),desktop(observer)]);
    await go(owner,"forge","forge-dialog");await balance(owner,320);
    const row=observer.locator("#town-peers [data-peer]").filter({hasText:name});
    await row.waitFor({timeout:30000});
    const peerId=await row.getAttribute("data-peer");
    await row.tap();await observer.locator("#town-talk[open]").waitFor();
    let image=await portraits(owner,observer,peerId);
    let sprites=await Promise.all([fieldSprite(owner),fieldSprite(observer)]);
    const levels=[image],unique=new Set([image]);
    let funds=320;
    for(let level=1;level<=3;level++) {
      for(const slot of ["shield","weapon"]) {
        await selectGear(owner,slot,"wood");
        await owner.locator("#upgrade-shield").focus();await owner.keyboard.press("Enter");
        await balance(owner,funds-=level*20);
        image=await portraits(owner,observer,peerId,image);
        const description=await observer.locator("#town-talk-gear").textContent();
        assert.equal(description.includes("木の盾 +"+level),true,description);
        assert.equal(description.includes("木の剣 +"+level),slot==="weapon",description);
        assert.ok(!unique.has(image),slot+" +"+level+" must update the actual portrait");unique.add(image);
        const next=await Promise.all([fieldSprite(owner),fieldSprite(observer)]);
        next.forEach((sprite,i)=>assert.notEqual(sprite,sprites[i],slot+" +"+level+" on "+(i?"peer":"self")+" map"));
        sprites=next;
      }
      levels.push(image);
    }
    if(process.argv.includes("--screenshots"))await saveComparison(owner,levels);
    await close(owner,"forge-dialog");
    await bag(owner);
    const wood=owner.locator('#bag-gear [data-gear-id="wood-shield"]');
    await wood.click();await owner.locator("#shield-name").filter({hasText:"装備なし"}).waitFor();
    const bare=await portraits(owner,observer,peerId,image);
    await wood.click();await owner.locator("#shield-name").filter({hasText:"+3"}).waitFor();
    assert.equal(await portraits(owner,observer,peerId,bare),levels[3],"re-equipped shield restores its +3 artwork");
    await close(owner,"bag-dialog");
    await go(owner,"forge","forge-dialog");await selectGear(owner,"shield","iron");
    await owner.locator("#buy-gear").tap();await balance(owner,funds-=40);await owner.locator("#equip").tap();
    const iron=await portraits(owner,observer,peerId,levels[3]);
    await owner.locator("#shield-name").filter({hasText:"鉄の盾"}).waitFor();
    await owner.reload();await owner.locator("#loading").waitFor({state:"hidden"});
    await owner.waitForFunction(expected=>document.querySelector("#portrait").toDataURL()===expected,iron);
    await observer.waitForFunction(expected=>Array.from(document.querySelectorAll("#town-peers canvas")).some(canvas=>canvas.toDataURL()===expected),iron);
    assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
    console.log("PASS both equipment slots, three live forge upgrades, both maps and portraits, open conversation, unequip, swap and reload");
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
