"use strict";

// Run with the local demo-gazostadium Firebase emulators and the app on port 4178.
// PLAYWRIGHT_MODULE can point to a separately installed Playwright package.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const origin = "http://127.0.0.1:" + Number(process.env.QUEST_QA_PORT || 4178);
const demoURL = origin + "/quest/?firebaseEmulators";
const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

async function openPlayer(browser, name, touch=false, entryURL=demoURL) {
  const context = await browser.newContext({
    viewport: touch ? {width:390,height:844} : {width:1280,height:900},
    isMobile:touch,hasTouch:touch,
  });
  const errors = [];
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.hostname === "127.0.0.1" || url.hostname === "localhost"
        || url.origin === "https://www.gstatic.com" && url.pathname.startsWith("/firebasejs/12.16.0/")
        || ["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.hostname !== "fonts.googleapis.com" && /firebase|googleapis/.test(url.hostname))
      errors.push("Unexpected service " + url.hostname);
    return route.abort();
  });
  await context.addInitScript(nickname => {
    localStorage.setItem("hariai-stadium-online-name-v1", nickname);
    // Observe the screen coordinates of the actual rendered peer nameplate. A
    // camera on a phone crops the map and offsets overlapping visitors.
    const paintText = CanvasRenderingContext2D.prototype.fillText;
    window.questQaLabels = {};
    CanvasRenderingContext2D.prototype.fillText = function(text,x,y,...args) {
      if(this.canvas.id==="field" && (text==="アオの旅人" || text==="ミドリの旅人")) {
        const pos = new DOMPoint(x,y).matrixTransform(this.getTransform());
        window.questQaLabels[text] = {x:pos.x,y:pos.y,at:performance.now()};
      }
      return paintText.call(this,text,x,y,...args);
    };
  }, name);
  if (process.argv.includes("--avatar")) {
    await context.addInitScript(() => {
      // Observe the sprite sheet actually painted in each canvas, including other players in town.
      const paintImage=CanvasRenderingContext2D.prototype.drawImage;
      window.questQaSprites={};
      CanvasRenderingContext2D.prototype.drawImage=function(image,...args) {
        const file=image.currentSrc?.split("/").pop()?.split("?")[0];
        if (this.canvas.id && /^(hero|heroine)-(wood|iron)\.png$/.test(file)) {
          const sprites=window.questQaSprites[this.canvas.id] ||= {};
          const sample=sprites[file] ||= {directions:[]};
          sample.time=performance.now();
          if (args[0]>0 && args.length===8 && !sample.directions.includes(args[1])) {
            sample.directions.push(args[1]);
          }
        }
        return paintImage.call(this,image,...args);
      };
    });
  }
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  page.on("dialog", dialog => dialog.accept());
  await page.goto(entryURL);
  return { context, page, errors };
}

async function probeSdk(page) {
  const result = await page.evaluate(async () => {
    const services = await import("/firebase-services.js?v=app-check-v3-remove-royale-v1-retire-team-v1-ai-text-training-v1-roulette-training-v1-lazy-loading-v1-mobile-loading-v1");
    const auth = await import("/auth-session.js?v=auth-session-v1-lazy-loading-v1-mobile-loading-v1");
    const user = await auth.ensureHariaiUser();
    return { emulator:services.useFirebaseEmulators, project:services.auth.app.options.projectId, uid:user.uid };
  });
  assert.equal(result.emulator, true);
  assert.equal(result.project, "demo-gazostadium");
  assert.ok(result.uid);
  return result.uid;
}

async function approach(page, name) {
  await page.locator("#town-peers button[data-peer]").filter({hasText:name}).click();
  await page.locator("#town-talk[open]").waitFor();
}

async function setupMatch(page) {
  await page.locator("#onlinePlayerName").waitFor();
  await page.locator("#onlineFillSample").click();
  await page.waitForFunction(()=>document.querySelector("#onlineFillSample")?.disabled);
  await page.locator(".image-preference-card").first().click();
  await page.locator("#findOpponent").click();
  await page.locator('#sampleHandicapDialog[open] [value="confirm"]').click();
}

async function finishMatch(page, score) {
  const stop = Date.now() + 145000;
  let lastControl = "";
  while (Date.now() < stop) {
    if (await page.locator("#onlineGameoverHome:visible").count()) return;
    if (await page.locator("#onlineNoContestHome:visible, #onlineErrorHome:visible").count())
      throw new Error("Unexpected match exit: " + (await page.locator("#app").innerText()).slice(0,700));
    const available = page.locator([
      "#onlineLockSelection:enabled", "[data-online-card]:enabled", "#onlineBeginScoring",
      "#onlineLockScore:enabled", '[data-online-score="' + score + '"]', "#onlineContinue"
    ].join(",")).filter({visible:true});
    const controls = await available.evaluateAll(buttons => buttons.map(b => ({
      tag:b.id || (b.dataset.onlineCard ? "card" : "score"),
      selector:b.id ? "#" + b.id : b.dataset.onlineCard ? '[data-online-card]:enabled' : '[data-online-score="' + b.dataset.onlineScore + '"]',
    })));
    // A selected card or score enables its confirm button; confirm before selecting again.
    const control = controls.find(control => /Lock/.test(control.tag)) || controls[0];
    if (control) {
      lastControl = control.tag;
      await page.locator(control.selector).first().click({timeout:1500}).catch(()=>{});
    }
    await pause(180);
  }
  throw new Error("Timed out after "+lastControl+" on "+(await page.locator("#app").innerText()).slice(0,950));
}

async function touchCheck(pa,pb) {
  const peer = pa.locator("#town-peers button[data-peer]").filter({hasText:"ミドリの旅人"});
  await peer.waitFor({timeout:35000});
  const visitor = pb.locator("#town-peers button[data-peer]").filter({hasText:"アオの旅人"});
  await visitor.waitFor();
  const previousX = await visitor.getAttribute("data-x");
  await pa.locator("#field").focus();
  await pa.keyboard.press("ArrowRight");
  await pb.waitForFunction(oldX=>[...document.querySelectorAll("#town-peers [data-peer]")].some(
    p=>p.textContent.includes("アオの旅人") && p.dataset.x!==oldX
  ),previousX);
  await pause(400);
  await pb.bringToFront();
  await pb.waitForFunction(()=>performance.now()-window.questQaLabels["アオの旅人"]?.at<300);
  const mobileField = pb.locator("#field");
  const touchPoint = await mobileField.evaluate(canvas=>{
    const rect=canvas.getBoundingClientRect();
    const painted=window.questQaLabels["アオの旅人"];
    return {
      x:rect.width*painted.x/canvas.width,
      y:rect.height*(painted.y+23)/canvas.height,
    };
  });
  await mobileField.tap({position:touchPoint});
  const talk = pb.locator("#town-talk[open]");
  await talk.waitFor();
  assert.match(await talk.locator("#town-talk-name").innerText(),/アオの旅人/);
  await talk.locator(".close").tap();
  console.log("PASS tapping the actual visitor sprite in the phone viewport opens the selected player's dialogue");
  await visitor.tap();
  await talk.waitFor();
  assert.match(await talk.locator("#town-talk-name").innerText(),/アオの旅人/);
  await talk.locator(".close").tap();
  console.log("PASS tapping the same visitor in the phone roster opens dialogue too");
  await pb.locator('[data-place="gate"]').tap();
  await pb.waitForFunction(()=>document.querySelector("#location").textContent.includes("地下1階"));
  await peer.waitFor({state:"hidden"});
  await pb.locator('[data-place="up"]').tap();
  await peer.waitFor();
  console.log("PASS entering a dungeon removes the visitor, return shows them in town again");
  const position = {x:Number(await peer.getAttribute("data-x")), y:Number(await peer.getAttribute("data-y"))};
  const field = pa.locator("#field");
  const target = await field.evaluate((canvas,pos)=>{
    const r=canvas.getBoundingClientRect();
    return {x:r.width*(pos.x+.5)*32/canvas.width, y:r.height*((pos.y+.86)*32-22)/canvas.height};
  },position);
  await field.click({position:target});
  await pa.locator("#town-talk[open]").waitFor();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),"hariai-lobby-qa-"));
  await pa.screenshot({path:path.join(dir,"talk-desktop.png")});
  await pa.locator("#town-invite").click();
  await pb.locator("#town-accept").scrollIntoViewIfNeeded();
  await pb.screenshot({path:path.join(dir,"incoming-mobile.png")});
  assert.equal(await pb.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await pb.locator("#town-accept").tap();
  await Promise.all([pa,pb].map(page=>page.locator("#onlineBackHome").waitFor()));
  console.log("PASS world sprite click and phone-width touch acceptance opened normal match setup; screenshots in "+dir);
  await pb.locator("#onlineBackHome").tap();
  await pb.waitForURL(url=>url.pathname==="/quest/");
  await pa.locator("#onlineBackHome:visible,#onlineErrorHome:visible,#onlineNoContestHome:visible").first().click();
  await pa.waitForURL(url=>url.pathname==="/quest/");
  await peer.waitFor();
  console.log("PASS cancellation from match setup brings both players back to town");
}

async function avatarCheck(desktop,phone,uid) {
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),"hariai-avatar-qa-"));
  const saveKey="hariai.quest.v1";
  const legacy={shield:"iron",seed:2468,sound:false,forge:true,cave:true};
  const painted=(page,canvas,file,recent=false)=>page.waitForFunction(({canvas,file,recent})=>{
    const sprite=window.questQaSprites[canvas]?.[file];
    return sprite && (!recent || performance.now()-sprite.time<600);
  },{canvas,file,recent});
  const readSave=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),saveKey);
  // This previous-version player bought the iron shield and selected it on this device.
  // Only create a fixture for the fresh emulator UID before its first armory visit.
  const oldInventory="http://127.0.0.1:8080/v1/projects/demo-gazostadium/databases/(default)/documents/questInventories/"+encodeURIComponent(uid);
  const shield={mapValue:{fields:{iron:{booleanValue:true}}}};
  const owned={mapValue:{fields:{shield}}};
  const created=await fetch(oldInventory+"?currentDocument.exists=false",{method:"PATCH",
    headers:{Authorization:"Bearer owner","Content-Type":"application/json"},
    body:JSON.stringify({fields:{owned}})});
  assert.equal(created.ok,true,"create a previous-version iron-shield purchase for a fresh guest");
  await desktop.evaluate(({key,legacy})=>localStorage.setItem(key,JSON.stringify(legacy)),{key:saveKey,legacy});
  await desktop.goto(demoURL);
  await desktop.waitForFunction(({key,uid})=>JSON.parse(localStorage.getItem(key))?.armoryOwner===uid,{key:saveKey,uid});
  await painted(desktop,"field","hero-iron.png",true);
  for (const [property,value] of Object.entries(legacy)) assert.equal((await readSave(desktop))[property],value);
  console.log("PASS old saves retain the original adventurer, equipped iron shield and progress");

  const character=desktop.locator("#character-button");
  await character.focus();
  await desktop.keyboard.press("Enter");
  await desktop.locator("#character-dialog[open] [data-avatar=heroine]").focus();
  await desktop.keyboard.press("Enter");
  await desktop.locator("#character-apply").focus();
  await desktop.keyboard.press("Enter");
  await painted(desktop,"field","heroine-iron.png",true);
  await painted(desktop,"portrait","heroine-iron.png");
  assert.equal((await readSave(desktop)).avatar,"heroine");
  await painted(phone,"field","heroine-iron.png",true);
  const peer=phone.locator("#town-peers [data-peer]").filter({hasText:"アオの旅人"});
  await peer.tap();
  await phone.locator("#town-talk[open]").waitFor();
  await painted(phone,"town-talk-portrait","heroine-iron.png");
  await phone.screenshot({path:path.join(dir,"heroine-conversation-mobile.png")});
  await phone.locator("#town-talk .close").tap();
  console.log("PASS keyboard choice changes the hero's field sprite and portrait, and the peer's field and talk portrait");

  await desktop.reload();
  await painted(desktop,"field","heroine-iron.png",true);
  await desktop.locator("#field").focus();
  for (const key of ["ArrowRight","ArrowUp","ArrowLeft","ArrowDown"]) {
    await desktop.keyboard.down(key);
    await pause(105);
    await desktop.keyboard.up(key);
    await pause(160);
  }
  await desktop.waitForFunction(()=>window.questQaSprites.field["heroine-iron.png"].directions.length===4);
  await desktop.locator('[data-place="forge"]').click();
  await desktop.locator('#forge-dialog[open] [data-shield="wood"]').click();
  await desktop.locator("#equip").click();
  await painted(desktop,"field","heroine-wood.png",true);
  await painted(phone,"field","heroine-wood.png",true);
  await desktop.locator('[data-place="gate"]').click();
  await desktop.waitForFunction(()=>document.querySelector("#location").textContent.includes("地下1階"));
  await painted(desktop,"field","heroine-wood.png",true);
  await desktop.screenshot({path:path.join(dir,"heroine-dungeon-desktop.png")});
  await peer.waitFor({state:"hidden"});
  await desktop.locator('[data-place="up"]').click();
  await peer.waitFor();
  console.log("PASS choice persists on reload, walks in four directions, equips wood, and enters and leaves the dungeon");

  await phone.locator("#character-button").tap();
  await phone.locator("#character-dialog[open] [data-avatar=heroine]").tap();
  assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await phone.locator("#character-dialog").screenshot({path:path.join(dir,"heroine-choice-mobile.png")});
  await phone.locator("#character-apply").tap();
  await painted(phone,"portrait","heroine-wood.png");
  assert.equal((await readSave(phone)).avatar,"heroine");
  await phone.locator("#character-button").tap();
  await phone.locator("#character-dialog[open] [data-avatar=hero]").tap();
  await phone.locator("#character-apply").tap();
  assert.equal((await readSave(phone)).avatar,"hero");
  await painted(phone,"portrait","hero-wood.png");
  console.log("PASS phone-width touch can select either adventurer; screenshots in "+dir);
}

async function run() {
  const browser = await chromium.launch({channel:"chrome", headless:true});
  const players = [];
  try {
    const avatar = process.argv.includes("--avatar");
    const a = await openPlayer(browser,"アオの旅人",false,avatar?origin+"/robots.txt?firebaseEmulators":demoURL);
    players.push(a);
    const firstUid = await probeSdk(a.page);
    console.log("PASS browser loaded the official SDK and authenticated against the local demo project");
    if (process.argv.includes("--sdk")) return;
    if (process.argv.includes("--baseline")) {
      await a.page.goto(origin+"/?firebaseEmulators");
      await a.page.locator("#soloBoardButton").click();
      await a.page.locator("#onlinePlayerName").waitFor();
      assert.equal(new URL(a.page.url()).searchParams.has("questDuel"),false);
      await a.page.locator("#onlineFillSample").click();
      await a.page.waitForFunction(()=>document.querySelector("#onlineFillSample")?.disabled);
      await a.page.locator(".image-preference-card").first().click();
      await a.page.waitForFunction(()=>document.querySelector("#findOpponent")?.disabled===false);
      console.log("PASS ordinary open matchmaking remains accessible");
      return;
    }
    const touch = process.argv.includes("--touch");
    const b = await openPlayer(browser,"ミドリの旅人",touch || avatar);
    players.push(b);
    assert.notEqual(firstUid, await probeSdk(b.page));
    const pa = a.page, pb = b.page;
    if (avatar) return await avatarCheck(pa,pb,firstUid);
    if (touch) return await touchCheck(pa,pb);
    const peer = pa.locator("#town-peers button[data-peer]").filter({hasText:"ミドリの旅人"});
    await peer.waitFor({timeout:35000});
    const before = await peer.getAttribute("data-x");
    await pb.locator("#field").focus();
    await pb.keyboard.press("ArrowRight");
    await pa.waitForFunction(({name,x}) => [...document.querySelectorAll("#town-peers [data-peer]")].some(
      button => button.textContent.includes(name) && button.dataset.x !== x
    ), {name:"ミドリの旅人",x:before}, {timeout:15000});
    console.log("PASS distinct players share town and see each other walk");
    await approach(pa,"ミドリの旅人");
    await pa.locator("#town-invite").click();
    await pb.locator("#town-decline").click();
    await pa.locator("#town-cancel").waitFor({state:"hidden"});
    assert.equal(new URL(pa.url()).pathname,"/quest/");
    assert.equal(new URL(pb.url()).pathname,"/quest/");
    console.log("PASS decline keeps both players in town");
    await approach(pa,"ミドリの旅人");
    await pa.locator("#town-invite").click();
    await pb.locator("#town-accept").click();
    await Promise.all([pa,pb].map(page=>page.waitForURL(url=>url.pathname==="/" && url.searchParams.has("questDuel") && url.searchParams.has("firebaseEmulators"))));
    assert.equal(new URL(pa.url()).searchParams.get("questDuel"), new URL(pb.url()).searchParams.get("questDuel"));
    console.log("PASS mutual acceptance opens the same private challenge");
    await Promise.all([pa,pb].map(setupMatch));
    await Promise.all([finishMatch(pa,10), finishMatch(pb,1)]);
    console.log("PASS actual normal 1on1 reached its result for both players");
    await Promise.all([pa,pb].map(page=>page.locator("#onlineGameoverHome").click()));
    await Promise.all([pa,pb].map(page=>page.waitForURL(url=>url.pathname==="/quest/" && url.searchParams.has("firebaseEmulators"))));
    await peer.waitFor();
    console.log("PASS both returned to the town roster");
    await b.context.close();
    await peer.waitFor({state:"hidden",timeout:45000});
    console.log("PASS disconnected player disappears");
  } finally {
    // Chromium may already have closed a WebRTC tab's transport when closing its
    // context. Bound shutdown so a completed CLI check cannot linger on that IPC.
    await Promise.race([browser.close(),pause(10000)]);
    for (const player of players) if (player.errors.length) console.error("Page errors", player.errors);
    if (players.some(player=>player.errors.length)) process.exitCode=1;
  }
}
module.exports={openPlayer,probeSdk,setupMatch,finishMatch,origin};
if(require.main===module) run().then(()=>process.exit(process.exitCode || 0),error=>{console.error(error);process.exit(1);});
