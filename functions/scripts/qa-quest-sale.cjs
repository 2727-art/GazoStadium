"use strict";

// Only the new emulator guest's adventure progression is seeded. Both shallow
// and deep equipment are earned through actual chest and return commands.
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const os=require("node:os");
const path=require("node:path");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {provision,go,close,balance,bag,ready,questView,enterTerrainScenario}=require("./qa-quest-shop.cjs");
const {enterChestScenario,openChestByHand,checkEmptyFloor}=require("./qa-quest-chests.cjs");
const endpoint="http://127.0.0.1:5001/demo-gazostadium/us-central1/questShopAction";
const gearRow=(page,list,id)=>page.locator("#"+list+' [data-instance="'+id+'"]');

async function stairs(page,direction,location) {
  await page.locator('[data-place="'+direction+'"]').tap();
  await page.locator("#location").filter({hasText:location}).waitFor();
}
async function chooseForgeItem(page,slot,id) {
  await page.locator('[data-forge-slot="'+slot+'"]').tap();
  await gearRow(page,"forge-stock",id).tap();
}
async function cannotSell(page) {
  const button=page.locator("#sell-gear");
  assert.ok(!await button.isVisible() || await button.isDisabled(),"the selected equipment cannot be sold");
}
async function setAdventure(guest,changes) {
  const ref=new URL("http://127.0.0.1:8080/v1/projects/demo-gazostadium/databases/(default)/documents/questInventories/"+encodeURIComponent(guest.uid));
  ref.searchParams.set("currentDocument.exists","true");
  const fields={};
  for(const [key,value] of Object.entries(changes)) {
    ref.searchParams.append("updateMask.fieldPaths","adventure."+key);
    fields[key]={integerValue:String(value)};
  }
  const result=await fetch(ref,{method:"PATCH",headers:{Authorization:"Bearer owner","Content-Type":"application/json"},
    body:JSON.stringify({fields:{adventure:{mapValue:{fields}}}})});
  assert.ok(result.ok,await result.text());
  await guest.page.reload();
  await guest.page.locator("#loading").waitFor({state:"hidden"});
  await ready(guest.page,'[data-place="gate"]');
}
async function runSale(guest,files) {
  const {page,wallet}=guest;
  const {GEAR_CATALOG}=await import("../quest-engine/gear-catalog.mjs");
  const {adventureProgress}=await import("../quest-engine/game-core.mjs");
  await enterChestScenario(page);
  const initial=await questView(page);
  assert.equal(initial.balance,0);
  const {item:shallow}=await openChestByHand(page);
  assert.equal(shallow.foundFloor,1);
  await bag(page);
  const row=gearRow(page,"bag-gear",shallow.id);
  await row.locator(".shield-status").filter({hasText:"未帰還"}).waitFor();
  assert.equal(await page.locator("#sell-gear").isVisible(),false);
  assert.equal(await page.locator('[data-place="forge"]').count(),0);
  await row.tap();
  await row.locator(".shield-status").filter({hasText:"装備中"}).waitFor();
  await close(page,"bag-dialog");
  await stairs(page,"down","地下2階");
  const {item:kept}=await openChestByHand(page,"sprite");
  assert.notEqual(kept.id,shallow.id);
  assert.equal(kept.foundFloor,2);
  await stairs(page,"down","地下3階");
  await checkEmptyFloor(page);
  const viewport=page.viewportSize();
  await page.setViewportSize({width:1280,height:900});
  await stairs(page,"up","地下2階");
  await page.waitForFunction(()=>window.qaChestPaint.chest?.open===true);
  await page.setViewportSize(viewport);
  await stairs(page,"up","地下1階");
  await stairs(page,"up","こもれびの街");
  const safe=await questView(page);
  const shallowSlot=GEAR_CATALOG[shallow.gearId].slot;
  assert.equal(safe.equipped[shallowSlot],shallow.id);
  assert.equal(safe.gearSale.quotes[shallow.id],1);
  await go(page,"forge","forge-dialog");
  await balance(page,0);
  await page.locator("#forge-sale-rules").filter({hasText:"15 Pay"}).waitFor();
  await chooseForgeItem(page,shallowSlot,shallow.id);
  await cannotSell(page);
  await page.locator('[data-'+shallowSlot+'="iron"]').tap();
  await cannotSell(page); // Offered for purchase, but unowned.
  await gearRow(page,"forge-stock",initial.equipped[shallowSlot]).tap();
  await cannotSell(page); // Owned and unequipped wood.
  await page.locator("#equip").tap();
  await page.locator("#forge-dialog").waitFor({state:"hidden"});
  await go(page,"forge","forge-dialog");
  await chooseForgeItem(page,shallowSlot,shallow.id);
  await ready(page,"#sell-gear");
  await page.locator("#sell-gear").tap();
  await page.locator("#sale-confirm").tap();
  await balance(page,1);
  const ordinary=await questView(page);
  assert.equal(ordinary.gearSale.remaining,14);
  assert.ok(!ordinary.gear.some(item=>item.id===shallow.id));
  console.log("PASS an unequipped B1 find on the very first visit sold for 1 Pay, leaving 14 Pay in the ordinary budget");

  let xp=0;
  while(adventureProgress(xp).level<90)xp=adventureProgress(xp).nextLevelXp;
  await setAdventure(guest,{xp,checkpointFloor:90});
  await enterTerrainScenario(page,115,90); // Seed 115 contains an LR sword on B91.
  await checkEmptyFloor(page);
  await stairs(page,"down","地下91階");
  const {item:sold}=await openChestByHand(page);
  assert.equal(sold.foundFloor,91);
  await stairs(page,"up","地下90階");
  await checkEmptyFloor(page);
  await stairs(page,"up","こもれびの街");
  const elite=await questView(page),slot=GEAR_CATALOG[sold.gearId].slot;
  assert.equal(elite.gearSale.level,90);
  assert.equal(elite.gearSale.checkpointFloor,90);
  assert.equal(elite.gearSale.remaining,14);
  assert.equal(elite.gearSale.quotes[sold.id],16);
  await go(page,"forge","forge-dialog");
  await chooseForgeItem(page,GEAR_CATALOG[kept.gearId].slot,kept.id);
  assert.equal(await page.locator("#sale-price").innerText(),"1 Pay");
  await chooseForgeItem(page,slot,sold.id);
  const selected=gearRow(page,"forge-stock",sold.id);
  const rank=await selected.locator(".gear-rank").innerText();
  const name=await selected.locator("strong").innerText();
  assert.equal(rank,"LR");
  const price=16;
  assert.equal(await page.locator("#sale-price").innerText(),price+" Pay");
  // A qualifying item still cannot be sold while equipped.
  await page.locator("#equip").tap();
  await page.locator("#forge-dialog").waitFor({state:"hidden"});
  await go(page,"forge","forge-dialog");
  await chooseForgeItem(page,slot,sold.id);
  await cannotSell(page);
  await gearRow(page,"forge-stock",initial.equipped[slot]).tap();
  await page.locator("#equip").tap();
  await page.locator("#forge-dialog").waitFor({state:"hidden"});
  await go(page,"forge","forge-dialog");
  await chooseForgeItem(page,slot,sold.id);
  await ready(page,"#sell-gear");
  const baseline=await questView(page);
  assert.equal(baseline.gear.length,4);
  assert.equal(baseline.gearSale.remaining,14);
  assert.equal(baseline.gearSale.quotes[kept.id],1);
  assert.equal(baseline.gearSale.quotes[sold.id],price);
  const saleRequests=[];
  page.on("request",request=>{
    if(request.method()==="POST" && request.url()===endpoint) {
      const order=request.postDataJSON()?.data;
      if(order?.action==="sellGear")saleRequests.push(order);
    }
  });
  await page.locator("#sell-gear").tap();
  await page.locator("#sale-confirm").waitFor();
  const confirm=await page.locator("#sale-review").innerText();
  assert.ok(confirm.includes(name) && confirm.includes(price+" Pay"),"confirm identifies the item and its rank price");
  assert.doesNotMatch(await page.locator("#forge-dialog [data-trade-status]").innerText(),/強化|不足|ミッション/);
  if(files)await page.screenshot({path:path.join(files,"sale-confirm-mobile.png")});
  await page.locator("#sale-cancel").tap();
  await page.locator("#sale-confirm").waitFor({state:"hidden"});
  assert.equal(saleRequests.length,0);
  const canceled=await questView(page);
  assert.equal(canceled.balance,baseline.balance);assert.deepEqual(canceled.gear,baseline.gear);
  console.log("PASS eligible guest can sell B91 loot for 16 Pay; B1/B2 loot uses ordinary prices and cancellation keeps the full inventory");

  // Lose only the first reply, after the real callable has credited the wallet.
  let dropped=false;
  await page.route(endpoint,async route=>{
    const request=route.request();
    if(!dropped && request.method()==="POST" && request.postDataJSON()?.data?.action==="sellGear") {
      const response=await route.fetch();
      assert.ok(response.ok(),"the server committed the sale");
      dropped=true;
      return route.abort("connectionreset");
    }
    return route.fallback();
  });
  await page.locator("#sell-gear").tap();
  await page.locator("#sale-confirm").tap();
  await page.locator("#forge-dialog [data-trade-retry]").tap();
  await balance(page,price+1);
  assert.ok(dropped);
  assert.equal(saleRequests.length,2);
  assert.equal(saleRequests[0].itemId,sold.id);
  assert.equal(saleRequests[0].expectedPrice,price);
  assert.equal(saleRequests[0].requestId,saleRequests[1].requestId);
  await page.unroute(endpoint);
  await gearRow(page,"forge-stock",sold.id).waitFor({state:"detached"});
  const receipt=await page.locator("#forge-dialog [data-trade-status]").innerText();
  assert.equal(receipt,name+"を売却し、"+price+" Payを受け取りました。","receipt shows only the item sold and its payout");
  if(files)await page.screenshot({path:path.join(files,"sale-receipt-mobile.png")});
  await page.reload();
  await go(page,"forge","forge-dialog");
  await balance(page,price+1);
  await close(page,"forge-dialog");
  await bag(page);
  await gearRow(page,"bag-gear",kept.id).waitFor();
  assert.equal(await gearRow(page,"bag-gear",sold.id).count(),0);
  const final=await questView(page);
  assert.deepEqual(final.gear,baseline.gear.filter(it=>it.id!==sold.id));
  assert.deepEqual(final.equipped,baseline.equipped);
  assert.equal(final.balance,price+1);
  assert.equal(final.gearSale.remaining,14);
  const response=await fetch(wallet+"/anjuPayEntries?pageSize=50",{headers:{Authorization:"Bearer owner"}});
  assert.equal(response.ok,true);
  const entries=(await response.json()).documents.map(doc=>doc.fields);
  const credits=entries.filter(e=>Number(e.delta.integerValue)>0);
  assert.equal(credits.length,2,"one entry per sold item, including the retried deep sale");
  assert.ok(credits.every(entry=>entry.kind.stringValue==="quest_gear_sale"));
  assert.deepEqual(credits.map(entry=>Number(entry.delta.integerValue)).sort((a,b)=>a-b),[1,price]);
  assert.deepEqual(guest.errors,[]);
  console.log("PASS "+rank+" "+name+" sold for "+price+" Pay exactly once after a lost reply; three other items and the wallet survived reload");
}
async function run() {
  const files=process.argv.includes("--screenshots")?await fs.mkdtemp(path.join(os.tmpdir(),"hariai-sale-qa-")):null;
  if(files)console.log("Sale screenshots",files);
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try {
    const guest=await provision(browser,0,"買い取りの旅人");
    await runSale(guest,files);
  } finally {
    await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,6000))]);
  }
}
run().then(()=>process.exit(0),error=>{console.error(error);process.exit(1);});
