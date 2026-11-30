"use strict";

// Requires the local quest and demo-gazostadium Firebase emulators.
const assert=require("node:assert/strict");
const {randomBytes}=require("node:crypto");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {provision,enter,questView}=require("./qa-quest-shop.cjs");
const stampId="stamp_god_photo";

async function call(page,name,data) {
  return page.evaluate(async({name,data})=>{
    const {functions,useFirebaseEmulators}=await import("/firebase-services.js?v=app-check-v3-remove-royale-v1-retire-team-v1-ai-text-training-v1-roulette-training-v1-lazy-loading-v1-mobile-loading-v1");
    if(!useFirebaseEmulators || functions.app.options.projectId!=="demo-gazostadium")throw new Error("Local demo required");
    const {httpsCallable}=await import("/assets/firebase/firebase-functions-TFNFZUKR.js");
    try {return (await httpsCallable(functions,name)(data)).data;}
    catch(error){return {error:String(error.code)};}
  },{name,data});
}

async function openPicker(page) {
  await page.locator("#town-stamps").tap();
  const dialog=page.locator("#town-stamp-dialog[open]");
  await dialog.waitFor();
  return dialog;
}

async function checkSeparateBubbles(page,senders) {
  const stamps=[
    {sender:senders[0],id:"stamp_god_photo",label:"神写真！"},
    {sender:senders[1],id:"stamp_partner",label:"相方ナイス！"},
  ];
  const bubbles=stamps.map(s=>page.locator('.town-stamp-bubble[data-sender="'+s.sender+'"][data-stamp-id="'+s.id+'"]'));
  await Promise.all(bubbles.map(bubble=>bubble.waitFor({timeout:3500})));
  const rectangles=await Promise.all(bubbles.map(async(bubble,i)=>{
    const label=bubble.locator("span");
    assert.equal(await label.isVisible(),true);
    assert.equal(await label.innerText(),stamps[i].label);
    return bubble.boundingBox();
  }));
  const [a,b]=rectangles;
  assert.ok(a && b && a.width>0 && b.width>0);
  assert.ok(a.x+a.width<=b.x || b.x+b.width<=a.x || a.y+a.height<=b.y || b.y+b.height<=a.y,
    "Overlapping stamp labels: "+JSON.stringify(rectangles));
}

async function run() {
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try {
    const suffix=randomBytes(2).toString("hex");
    const firstName="あお"+suffix,secondName="みどり"+suffix;
    const [a,b]=await Promise.all([provision(browser,205,firstName),provision(browser,180,secondName)]);
    const sender=a.page,observer=b.page;
    const senderInRoster=observer.locator("#town-peers [data-peer]").filter({hasText:firstName});
    await senderInRoster.waitFor({timeout:35000});
    const sid=await senderInRoster.getAttribute("data-peer");
    assert.match(sid,/^[a-f0-9]{32}$/);
    const observerInRoster=sender.locator("#town-peers [data-peer]").filter({hasText:secondName});
    await observerInRoster.waitFor();
    const observerSid=await observerInRoster.getAttribute("data-peer");
    const purchased=await call(sender,"economyAction",{action:"purchase",productId:stampId});
    assert.equal(purchased.outcome,"purchased",JSON.stringify(purchased));
    assert.equal(purchased.balance,25);

    const empty=await openPicker(observer);
    await empty.locator("#town-stamp-status").filter({hasText:/購入.*(?:ありません|持っていません|まだ)/}).waitFor();
    assert.equal(await empty.locator("[data-town-stamp]").count(),0);
    await empty.locator(".close").tap();
    const picker=await openPicker(sender);
    const own=picker.locator('[data-town-stamp="'+stampId+'"]');
    await own.waitFor();
    assert.equal(await picker.locator("[data-town-stamp]").count(),1);
    assert.match(await own.innerText(),/神写真/);
    await own.tap();
    const selfSelector='.town-stamp-bubble[data-sender="self"][data-stamp-id="'+stampId+'"]';
    const otherSelector='.town-stamp-bubble[data-sender="'+sid+'"][data-stamp-id="'+stampId+'"]';
    const self=sender.locator(selfSelector),other=observer.locator(otherSelector);
    await Promise.all([self.waitFor({timeout:5000}),other.waitFor({timeout:5000})]);
    const repeated=await call(sender,"questLobbyAction",{action:"sendStamp",sid,stampId,id:randomBytes(16).toString("hex")});
    assert.equal(repeated.error,"functions/resource-exhausted",JSON.stringify(repeated));
    for(const bubble of [self,other]){
      await bubble.evaluate(async el=>{
        const img=el.matches("img")?el:el.querySelector("img");
        if(!img || !img.src.includes("stamp_god_photo.webp"))throw new Error("Missing stamp artwork");
        await img.decode();
        if(!img.naturalWidth)throw new Error("Stamp artwork failed to render");
      });
    }
    const before=await other.boundingBox();
    await sender.locator("#field").focus();
    await sender.keyboard.press("ArrowRight");
    await observer.waitForFunction(({selector,x})=>{
      const rect=document.querySelector(selector)?.getBoundingClientRect();
      return rect && Math.abs(rect.x-x)>4;
    },{selector:otherSelector,x:before.x},{timeout:2500});
    await Promise.all([self.waitFor({state:"hidden",timeout:6000}),other.waitFor({state:"hidden",timeout:6000})]);
    assert.equal((await questView(sender)).balance,25,"Sending has no Pay cost");
    const replyPurchase=await call(observer,"economyAction",{action:"purchase",productId:"stamp_partner"});
    assert.equal(replyPurchase.outcome,"purchased");
    await sender.locator("#field").focus();
    await sender.keyboard.press("ArrowLeft");
    const peerPose=await observerInRoster.evaluate(el=>({x:el.dataset.x,y:el.dataset.y}));
    await observer.waitForFunction(({id,x,y})=>{
      const peer=document.querySelector('[data-peer="'+id+'"]');
      return peer?.dataset.x===x && peer.dataset.y===y;
    },{id:sid,...peerPose});
    const [again,reply]=await Promise.all([openPicker(sender),openPicker(observer)]);
    await Promise.all([again.locator('[data-town-stamp="'+stampId+'"]').tap(),reply.locator('[data-town-stamp="stamp_partner"]').tap()]);
    await Promise.all([checkSeparateBubbles(sender,["self",observerSid]),checkSeparateBubbles(observer,[sid,"self"])]);

    await enter(sender);
    await senderInRoster.waitFor({state:"hidden"});
    assert.equal(await sender.locator("#town-stamps").isVisible(),false);
    await sender.locator('[data-place="up"]').tap();
    await sender.locator("#location").filter({hasText:"こもれびの街"}).waitFor();
    await senderInRoster.waitFor({timeout:35000});
    await (await openPicker(sender)).locator('[data-town-stamp="'+stampId+'"]').tap();
    await self.waitFor();
    assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
    console.log("PASS purchases, empty picker, two-way stamps, readable non-overlapping labels on a shared tile, moving artwork, cooldown, expiry, unchanged Pay, dungeon exit and return");
  } finally {await browser.close();}
}

run().catch(error=>{console.error(error);process.exitCode=1;});
