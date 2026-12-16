"use strict";

// Uses a fresh guest, the local quest app and demo-gazostadium emulators only.
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {provision,go,close,questView,actionView}=require("./qa-quest-shop.cjs");
const {touchRiver,waitPopulation}=require("./qa-quest-fishing.cjs");
const {windToLand}=require("./qa-quest-river-seasons.cjs");

async function run() {
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try {
    const {page,uid,errors}=await provision(browser,10,"太公望の旅人");
    page.setDefaultTimeout(18000);
    const shot=async name=>{
      if(process.env.TACKLE_SHOTS)await page.locator("dialog[open]").screenshot({path:process.env.TACKLE_SHOTS+"/"+name+".png",scale:"css"});
    };
    const response=action=>page.waitForResponse(r=>r.url().endsWith("/questShopAction") &&
      r.request().method()==="POST" && r.request().postDataJSON().data?.action===action);
    const press=selector=>page.locator(selector).tap();
    await waitPopulation(page);
    const before=await questView(page);
    assert.equal(before.fishing.tackle.rod,0);
    const url=new URL("http://127.0.0.1:8080/v1/projects/demo-gazostadium/databases/(default)/documents/questInventories/"+encodeURIComponent(uid));
    for(const key of ["marks","fishing.xp","fishing.bait"])url.searchParams.append("updateMask.fieldPaths",key);
    url.searchParams.set("currentDocument.exists","true");
    const seeded=await fetch(url,{method:"PATCH",headers:{Authorization:"Bearer owner","Content-Type":"application/json"},
      body:JSON.stringify({fields:{marks:{integerValue:"53"},fishing:{mapValue:{fields:{xp:{integerValue:"54000"},bait:{integerValue:"0"}}}}}})});
    assert.ok(seeded.ok,await seeded.text());
    await page.reload();
    await waitPopulation(page);
    await go(page,"guild","guild-dialog");
    await press('[data-guild-tab="tackle"]');
    await page.locator("#tackle-balance").filter({hasText:"53枚"}).waitFor();
    let balance=53;
    async function exchange(kind,item,cost) {
      await press('[data-tackle-kind="'+kind+'"]');
      await press('[data-tackle-'+kind+'="'+item+'"]');
      await press("#tackle-review");
      if(item===4)await shot("lr-order");
      const [reply]=await Promise.all([response("exchangeTackle"),press("#tackle-confirm")]);
      const view=await actionView(reply);
      assert.equal(view.event.type,"tackleExchange");
      assert.equal(view.guildBlessings.balance,balance-=cost);
      assert.equal(view.balance,before.balance);
      await page.locator("#tackle-balance").filter({hasText:balance+"枚"}).waitFor();
    }
    await press("#tackle-review");await press("#tackle-cancel");
    for(const [idx,cost] of [2,6,12,22].entries())await exchange("rod",idx+1,cost);
    for(const item of ["power","relief","quick","time"])await exchange("upgrade",item,1);
    await shot("lr-upgrades");
    for(const [id,cost] of Object.entries({giant:1,rare:1,gold:2,dragon:3}))await exchange("bait",id,cost);
    assert.equal(balance,0);
    assert.ok(await page.locator("#tackle-review").isDisabled());
    await shot("lr-baits");
    console.log("PASS 12 exchanges, confirmation, marks, unchanged Pay");
    await close(page,"guild-dialog");
    await page.reload();await waitPopulation(page);
    await touchRiver(page);
    await page.locator("#river-rod-name").filter({hasText:"太公望の釣竿"}).waitFor();
    assert.ok(await page.locator("#cast-line").isDisabled());
    const open=async()=>{await press("#river-gear");await page.locator("#river-kit").waitFor();};
    await open();
    assert.match(await page.locator("#kit-stats").innerText(),/31%.*15.5%.*5ms.*0.1秒/);
    await shot("lr-kit");
    for(const [width,item] of [[320,"dragon"],[390,"rare"],[1280,"giant"],[390,"gold"]]) {
      await page.setViewportSize({width,height:844});
      await press('[data-bait-type="'+item+'"]');
      await page.locator("#river-kit").waitFor({state:"hidden"});
      assert.equal(await page.locator("#river-special-count").innerText(),"10");
      assert.ok(await page.locator("#cast-line").isEnabled());
      assert.ok(await page.locator("#fishing-dialog").evaluate(d=>d.scrollWidth<=d.clientWidth+1));
      await shot("lr-"+item);
      if(item!=="gold")await open();
    }
    const [throwReply]=await Promise.all([response("castLine"),press("#cast-line")]);
    const cast=await actionView(throwReply);
    assert.equal(cast.fishing.cast.specialBait,"gold");
    assert.equal(cast.fishing.tackle.bait.gold,9);
    assert.equal(cast.fishing.bait,0);
    assert.ok(await page.locator("#river-gear").isDisabled());
    const [hook]=await Promise.all([response("reelLine"),press("#river-hook.is-biting")]);
    const {fight}=(await actionView(hook)).fishing.cast;
    assert.equal(fight.quick,5);assert.equal(fight.relief,15.5);assert.equal(fight.durationMs,10100);
    await page.locator("#river-fight").waitFor();await shot("lr-winding");
    assert.ok(!Object.hasOwn(fight,"fish"));
    const outline=await page.locator("#river-fight .river-silhouette path").getAttribute("d");
    assert.equal(outline,fight.silhouette);
    const [landing]=await Promise.all([response("landFish"),windToLand(page,0)]);
    const landed=await actionView(landing);
    assert.equal(landed.event.type,"catch");
    assert.equal(outline,require("../quest-fish-silhouettes")[landed.event.fish.speciesId]);
    assert.equal(landed.fishing.tackle.bait.gold,9);
    assert.equal(landed.fishing.fish.length,1);
    await close(page,"fishing-dialog");await touchRiver(page);
    await open();
    assert.equal(await page.locator('[data-bait-type="ordinary"]').getAttribute("aria-pressed"),"true");
    assert.equal(await page.locator('[data-bait-type="gold"] b').innerText(),"9個");
    assert.deepEqual(errors,[]);
    console.log("PASS saved LR, special bait only, touch catch, stats, automatic reset");
  } finally {await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,6000))]);}
}
run().then(()=>process.exit(0),error=>{console.error(error);process.exit(1);});
