"use strict";

// Requires the demo-gazostadium emulators, their demo wallet marker, and the
// local app on port 4178. Only this test's fresh guest receives the fixtures.
const assert=require("node:assert/strict");
const fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {provision,bag,close,questView,actionView}=require("./qa-quest-shop.cjs");
const {touchRiver,waitPopulation}=require("./qa-quest-fishing.cjs");
const {windToLand}=require("./qa-quest-river-seasons.cjs");
const outlines=require("../quest-fish-silhouettes");
const ids=["fisher-band","bounty-earring","koi-necklace","seeker-compass","whale-ring",
  "ocean-band","dragon-jewel","abyss-orb","taikobo-inro","sea-crown"];

async function seed(uid) {
  const doc=new URL("http://127.0.0.1:8080/v1/projects/demo-gazostadium/databases/(default)/documents/questInventories/"+encodeURIComponent(uid));
  const integer=n=>({integerValue:String(n)});
  const fishing={xp:integer(150),bait:integer(5),crownCount:integer(20),abyssCount:integer(10)};
  const accessories=Object.fromEntries(ids.map(id=>[id,integer(1)]));
  doc.searchParams.set("currentDocument.exists","true");
  for(const key of ["accessories",...Object.keys(fishing).map(k=>"fishing."+k)])doc.searchParams.append("updateMask.fieldPaths",key);
  const fields={accessories:{mapValue:{fields:accessories}},fishing:{mapValue:{fields:fishing}}};
  const response=await fetch(doc,{method:"PATCH",headers:{Authorization:"Bearer owner","Content-Type":"application/json"},
    body:JSON.stringify({fields})});
  assert.ok(response.ok,await response.text());
}

// Both casts remain at Lv.5. Verify the actual fish without assuming which
// species was drawn or trying to influence the server's random numbers.
function checkLength({speciesId,lengthMm},spot) {
  const ranges={minnow:[18,61],goby:[54,244],perch:[270,914],bream:[220,1003],
    amberjack:[530,1308],koi:[280,820]};
  if(spot!==1)assert.notEqual(speciesId,"koi");
  const [min,max]=ranges[speciesId];
  assert.ok(lengthMm>=min+Math.floor((max-min)*.9) && lengthMm<=max,speciesId+" outside upper decile: "+lengthMm);
}

async function run() {
  const shots=process.env.RELIC_SHOTS || (process.argv.includes("--screenshots")?
    await fs.mkdtemp(path.join(os.tmpdir(),"hariai-relics-")):null);
  if(shots){await fs.mkdir(shots,{recursive:true});console.log("Screenshots",shots);}
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try {
    const {page,uid,errors}=await provision(browser,0,"水辺の収集家");
    page.setDefaultTimeout(20000);
    const el=selector=>page.locator(selector);
    const tap=selector=>el(selector).tap();
    const shot=async name=>{
      if(shots)await el("dialog[open]").screenshot({path:path.join(shots,name+".png"),scale:"css"});
    };
    const fits=async()=>assert.ok(await el("dialog[open]").evaluate(d=>d.scrollWidth<=d.clientWidth+1),"dialog overflows");
    async function act(action,gesture) {
      const [reply]=await Promise.all([page.waitForResponse(r=>r.url().endsWith("/questShopAction") &&
        r.request().method()==="POST" && r.request().postDataJSON()?.data?.action===action),gesture()]);
      assert.ok(reply.ok(),action+" HTTP "+reply.status());
      return actionView(reply);
    }
    const reload=async()=>{await page.reload();await waitPopulation(page);};
    const meter=async (name,current,max)=>{
      const selector="#river-"+name;
      await el(selector+'[data-ready="'+(current===max)+'"]').waitFor();
      assert.deepEqual(await el(selector+" meter").evaluate(m=>[m.value,m.max]),[current,max]);
    };
    await waitPopulation(page);
    const before=await questView(page);
    assert.equal(before.ownerUid,uid);
    await seed(uid);
    await reload();
    await bag(page);
    const worn=["taikobo-inro","sea-crown","abyss-orb"];
    for(const [i,id] of worn.entries()) {
      const card='#bag-accessories [data-accessory="'+id+'"]';
      const result=await act("equipAccessory",()=>tap(card+" button"));
      assert.deepEqual(new Set(result.equippedAccessories),new Set(worn.slice(0,i+1)));
      await el(card+" .accessory-count").filter({hasText:"装備中"}).waitFor();
    }
    assert.match(await el("[data-equipped-count]").innerText(),/3\s*\/\s*3/);
    assert.ok(await el('#bag-accessories [data-accessory="fisher-band"] button').isDisabled());
    await fits();
    await close(page,"bag-dialog");
    await reload();
    await touchRiver(page);
    await meter("crown",20,20);await meter("abyss",10,10);
    await tap("#accessory-guide summary");
    const list=el("#accessory-guide-list");
    await list.locator("[data-accessory]").first().waitFor();
    assert.equal(await list.locator("[data-accessory]").count(),17);
    const rates=await el(".accessory-rates dd").evaluateAll(nodes=>nodes.map(x=>parseFloat(x.innerText)));
    assert.deepEqual(rates,[.5,.1,.02,.002]);
    const permanent=await list.locator(".accessory-meta").filter({hasText:"永久装備"}).count();
    assert.equal(permanent,7,"the two existing SSRs, three new SSRs and both LRs must persist");
    const icons=new Set();
    for(const id of ids) {
      const card=list.locator('[data-accessory="'+id+'"]');
      await card.scrollIntoViewIfNeeded();
      const pixels=await card.locator("img").evaluate(async img=>{
        await img.decode();
        const canvas=document.createElement("canvas");canvas.width=canvas.height=40;
        canvas.getContext("2d").drawImage(img,0,0,40,40);
        return canvas.toDataURL();
      });
      icons.add(pixels);
    }
    assert.equal(icons.size,10);
    const local=[["fisher-band","bounty-earring","ocean-band"],["whale-ring","abyss-orb"],
      ["koi-necklace","seeker-compass","dragon-jewel"]];
    for(const [spot,expected] of local.entries()) {
      await tap('[data-accessory-spot="'+spot+'"]');
      const displayed=await list.locator("[data-accessory]").evaluateAll(cards=>cards.map(c=>c.dataset.accessory));
      assert.deepEqual(new Set(displayed.filter(id=>ids.includes(id))),new Set([...expected,"taikobo-inro","sea-crown"]));
    }
    await tap('[data-accessory-spot="all"]');
    for(const width of [320,1280,390]){await page.setViewportSize({width,height:844});await fits();}
    await el("#accessory-guide summary").evaluate(node=>node.scrollIntoView({block:"start"}));
    await shot("guide");
    await tap("#accessory-guide summary");
    await tap("#river-target");
    await tap('[data-journal-spot="1"]');
    const koi='[data-target-species="koi"]';
    const locked=el('[data-target-species="moon-ray"]');
    assert.ok(!await locked.isVisible() || await locked.isDisabled(),"Lv.85 selection at Lv.5");
    for(const id of ["koi",null,"koi"]) {
      if(!await el("#fish-unlocks").evaluate(p=>p.open))await tap("#river-target");
      const result=await act("setFishingTarget",()=>tap(koi));
      assert.equal(result.fishing.targetSpeciesId ?? null,id);
      await el(koi+'[aria-pressed="'+Boolean(id)+'"]').waitFor({state:"attached"});
    }
    await fits();await shot("target");
    await reload();await touchRiver(page);
    await el("#river-target").filter({hasText:"ニシキゴイ"}).waitFor();
    await meter("crown",20,20);await meter("abyss",10,10);
    await el('#river-scene[data-blessing="crown"]').waitFor();
    await shot("charged");
    console.log("PASS three slots, ten distinct icons, guide rates, unlocks, target selection/clear/reload");

    const cast=spot=>act("castLine",()=>tap('[data-river-spot="'+spot+'"]'));
    await cast(1);
    const miss=await act("reelLine",()=>tap("#river-hook"));
    assert.equal(miss.event.type,"miss");
    assert.equal(miss.fishing.bait,4);
    assert.deepEqual([miss.fishing.crownCount,miss.fishing.abyssCount],[20,10]);
    let xp=150;
    for(const [spot,blessing] of [[1,"crown"],[2,"abyss"]]) {
      await tap("#river-again");
      const start=await cast(spot);
      assert.equal(start.fishing.cast.blessing,blessing);
      const hook=await act("reelLine",()=>tap("#river-hook.is-biting"));
      const fight=hook.fishing.cast.fight;
      assert.ok(!["fish","speciesId","name","lengthMm"].some(k=>Object.hasOwn(fight,k)));
      await el("#river-fight").waitFor();
      assert.ok(await el("#river-target").isHidden());
      await fits();await shot(blessing+"-fight");
      const result=await act("landFish",()=>windToLand(page,spot));
      const {event,fishing}=result;
      assert.equal(event.type,"catch");
      assert.equal(event.blessing,blessing);
      if(blessing==="crown")assert.equal(event.fish.golden,true);
      assert.equal(outlines[event.fish.speciesId],fight.silhouette);
      checkLength(event.fish,spot);
      assert.equal(event.xpGained,event.fish.golden?5:1);
      xp+=event.xpGained;
      assert.equal(fishing.xp,xp);
      assert.equal(fishing.bait,4-spot);
      assert.equal(fishing.fish.length,spot);
      assert.deepEqual([fishing.crownCount,fishing.abyssCount],spot===1?[1,10]:[2,1]);
      await el('#river-scene[data-blessing="'+blessing+'"]').waitFor();
      await el("#catch-relics").filter({hasText:blessing==="crown"?"海王の祝福":"深淵の宝玉"}).waitFor();
      await el("#river-trophy img").evaluate(img=>img.decode());
      await fits();await shot(blessing+"-catch");
    }
    await reload();await touchRiver(page);
    await meter("crown",2,20);await meter("abyss",1,10);
    const saved=await questView(page);
    assert.equal(saved.fishing.targetSpeciesId,"koi");
    assert.equal(saved.fishing.xp,xp);
    assert.equal(saved.fishing.bait,2);
    assert.equal(saved.balance,before.balance);
    assert.deepEqual(errors,[]);
    console.log("PASS charges survive miss, crown before abyss, hidden opponents, touch catches, top sizes, gold, XP, saved progress");
  } finally {await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,6000))]);}
}
run().then(()=>process.exit(0),error=>{console.error(error);process.exit(1);});
