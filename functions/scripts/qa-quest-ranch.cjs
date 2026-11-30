"use strict";

// Exercise the local quest and stadium together, with a fresh emulator visitor.
const assert = require("node:assert/strict");
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {openPlayer,probeSdk,origin} = require("./qa-quest-town.cjs");

const town = origin + "/quest/?firebaseEmulators";

async function observeRanchArt(page) {
  // Use the rendered position so the test also exercises the phone camera's offset.
  await page.addInitScript(() => {
    window.ranchMarks = {};
    const context = CanvasRenderingContext2D.prototype;
    const fillText = context.fillText;
    const drawImage = context.drawImage;
    context.fillText = function(text,x,y,...rest) {
      if (this.canvas.id === "field" && text === "お貢ぎ牧場")
        window.ranchMarks.sign = new DOMPoint(x,y).matrixTransform(this.getTransform());
      return fillText.call(this,text,x,y,...rest);
    };
    context.drawImage = function(image,...args) {
      if (this.canvas.id === "field" && image.currentSrc?.endsWith("/ranch-gate.png") && args.length === 4) {
        const [x,y,width,height] = args;
        window.ranchMarks.gate = new DOMPoint(x+width*.28,y+height*.6).matrixTransform(this.getTransform());
      }
      return drawImage.call(this,image,...args);
    };
  });
}

async function tapRanchArt(page,mark) {
  const canvas = page.locator("#field");
  await page.waitForFunction(key => Boolean(window.ranchMarks[key]),mark);
  const point = await canvas.evaluate((field,key) => {
    const {x,y} = window.ranchMarks[key];
    const rect = field.getBoundingClientRect();
    return {x:x*rect.width/field.width,y:y*rect.height/field.height};
  },mark);
  await canvas.tap({position:point});
}

async function navigate(page,action,path,param) {
  const [request] = await Promise.all([
    page.waitForRequest(req => {
      if (!req.isNavigationRequest() || req.frame() !== page.mainFrame()) return false;
      const url = new URL(req.url());
      return url.origin === origin && url.pathname === path && url.searchParams.get(param) === "1";
    }),
    action(),
  ]);
  assert.ok(new URL(request.url()).searchParams.has("firebaseEmulators"));
}

async function run() {
  const browser = await chromium.launch({channel:"chrome",headless:true});
  try {
    const player = await openPlayer(browser,"牧場を訪ねる旅人",true,origin+"/robots.txt?firebaseEmulators");
    const {page} = player;
    const uid = await probeSdk(page);
    await observeRanchArt(page);
    await page.goto(town);

    const enter = async action => {
      await navigate(page,action,"/","questRanch");
      const age = page.locator('.tribute-age-form');
      await age.waitFor();
      assert.equal(await age.locator('[name="adult"]').isChecked(),false);
      assert.equal(await age.locator('[name="premise"]').isChecked(),false);
    };
    const comeBack = async () => {
      await navigate(page,() => page.getByRole("button",{name:"街に戻る",exact:true}).tap(),"/quest/","fromRanch");
      await page.locator("#loading").waitFor({state:"hidden"});
      assert.equal(await page.locator("#location").innerText(),"こもれびの街");
      assert.equal(await page.locator("#interact").innerText(),"お貢ぎ牧場に入る");
      assert.equal(await probeSdk(page),uid);
      assert.equal(page.context().pages().length,1);
    };

    await enter(() => page.locator('[data-place="ranch"]').tap());
    await comeBack();
    await enter(async () => {await page.locator("#field").focus();await page.keyboard.press("Enter");});
    await comeBack();
    for (const mark of ["sign","gate"]) {
      await enter(() => tapRanchArt(page,mark));
      await comeBack();
    }
    console.log("PASS the town guide, Enter, sign and gate open the ranch age screen; each exit returns the same guest to the gate");

    // Only this synthetic, emulator-authenticated guest completes the ranch form.
    await enter(() => page.locator('[data-place="ranch"]').tap());
    await page.locator('.tribute-age-form [name="adult"]').check();
    await page.locator('.tribute-age-form [name="premise"]').check();
    await page.locator('.tribute-age-form button[type="submit"]').tap();
    await page.locator(".tribute-hub").waitFor();
    await page.reload();
    await page.locator(".tribute-hub").waitFor();
    await comeBack();
    console.log("PASS the existing ranch hub keeps the town return after consent and a reload");

    await page.goto(origin+"/?firebaseEmulators");
    await page.locator("#tributeButton").click();
    await page.locator(".tribute-hub").waitFor();
    await page.getByRole("button",{name:"トップへ",exact:true}).click();
    await page.locator("#tributeButton").waitFor();
    assert.equal(new URL(page.url()).pathname,"/");
    assert.deepEqual(player.errors,[]);
    console.log("PASS opening the ranch from the stadium still returns to the stadium");
  } finally {
    await browser.close();
  }
}

run().catch(error=>{console.error(error);process.exitCode=1;});
