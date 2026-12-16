"use strict";

// Two fresh emulator guests. Only seeds, starting floor and four prior wins
// are fixtures; walking, fighting, recruitment and following use the game UI.
const assert=require("node:assert/strict");
const {randomInt,randomUUID}=require("node:crypto");
const path=require("node:path");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
const {getDatabase}=require("firebase-admin/database");
const {openPlayer,probeSdk,origin}=require("./qa-quest-town.cjs");
const core=require("../quest-engine/game-core.mjs");

async function run() {
  for(const key of ["FIRESTORE_EMULATOR_HOST","FIREBASE_DATABASE_EMULATOR_HOST"])
    assert.match(process.env[key] || "",/^127\.0\.0\.1:\d+$/);
  const app=initializeApp({projectId:"demo-gazostadium",databaseURL:"https://demo-gazostadium-default-rtdb.firebaseio.com"});
  const db=getFirestore(app),town=getDatabase(app).ref("questTown");
  const browser=await chromium.launch({channel:"chrome",headless:true});
  const channel=randomInt(800,900000),entry=origin+"/quest/?firebaseEmulators=1";
  const contains=(page,s,t)=>page.waitForFunction(([selector,text])=>document.querySelector(selector)?.textContent.includes(text),[s,t]);
  async function traveler(name,touch=true) {
    const player=await openPlayer(browser,name,touch,origin+"/robots.txt?firebaseEmulators=1");
    const {page}=player;
    page.setDefaultTimeout(25000);
    await player.context.addInitScript(n=>{
      sessionStorage.setItem("hariai.quest.return-channel",String(n));
      const draw=CanvasRenderingContext2D.prototype.drawImage;
      window.mothPainted=false;
      CanvasRenderingContext2D.prototype.drawImage=function(image,...args) {
        if(this.canvas.id==="field" && image.currentSrc?.includes("/actors/rare-companions.png") && args[1]===32)
          window.mothPainted=true;
        return draw.call(this,image,...args);
      };
    },channel);
    const uid=await probeSdk(page);
    await page.evaluate(async uid=>(await import("/quest/shop-network.mjs")).requestShop(uid,{action:"state"}),uid);
    await town.child("lastChannels/"+uid).set({channel,sequence:0,at:Date.now()});
    return {...player,uid,inventory:db.collection("questInventories").doc(uid)};
  }
  try {
    const owner=await traveler("希少種の旅人"),{page,inventory}=owner;
    const data=async()=>(await inventory.get()).data();
    const first={kind:"gel",variant:0};
    await inventory.update({"adventure.grade":1,"adventure.xp":0,
      companions:{members:{gel:{wins:0,colors:[0]}},firstWins:10,active:first,pending:null,
        rareWins:{"bell-crab":4,"mirror-moth":4}}});
    const gear=(await data()).gear;
    for(const example of [
      {floor:5,seed:50,arrow:"ArrowUp",kind:"bell-crab",xp:252,recruit:false},
      {floor:30,seed:39,arrow:"ArrowDown",kind:"mirror-moth",xp:1230,recruit:true},
      {floor:80,seed:315,arrow:"ArrowDown",kind:"star-stag",xp:0},
    ]) {
      const {floor,seed,arrow,kind,xp,recruit}=example,old=await data();
      const g=core.createGame({seed,grade:1,xp:old.adventure.xp});
      core.beginExpedition(g,seed,floor);g.stepsToEncounter=1;
      await inventory.update({run:{id:randomUUID(),revision:0,snapshot:core.serializeExpedition(g),finds:[],peakFloor:floor}});
      await page.goto(entry);await contains(page,"#location","地下"+floor+"階");
      await page.waitForFunction(()=>document.querySelector("#loading").hidden);
      await page.locator("#field").focus();await page.keyboard.press(arrow);
      await contains(page,"#battle-name",core.RARE_MONSTERS[kind].name);
      await page.waitForFunction(kind=>{
        const img=document.querySelector("#battle-monster");
        return img?.currentSrc.includes("/illustrations/"+kind+".webp") && img.naturalWidth===512;
      },kind);
      assert.equal((await data()).run.snapshot.battle.kind,kind);
      assert.ok(await page.locator("#battle-dialog").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      if(process.env.QUEST_QA_SCREENSHOTS)await page.locator("#battle-dialog").screenshot({
        path:path.join(process.env.QUEST_QA_SCREENSHOTS,kind+".png")});
      for(let turn=0;turn<8;turn++) {
        const label=await page.locator("#battle-turn").textContent();
        await page.locator('[data-battle="attack"]').click();
        await page.waitForFunction(last=>document.querySelector("#battle-turn").textContent!==last,label);
        if(!(await data()).run.snapshot.battle)break;
        if(turn===0) {
          const prior=(await data()).run.snapshot.battle;
          await page.reload();await contains(page,"#battle-turn","2");
          assert.deepEqual((await data()).run.snapshot.battle,prior);
        }
      }
      const end=await data();
      assert.equal(end.run.snapshot.battle,null);assert.deepEqual(end.gear,gear);assert.equal(end.run.finds.length,0);
      assert.equal(end.adventure.xp-old.adventure.xp,xp);
      if(xp) {
        assert.equal(end.companions.rareWins[kind],5);assert.equal(end.companions.pending.kind,kind);
        await page.locator(recruit?"#companion-accept":"#companion-decline").click();
        await contains(page,"#battle-log",recruit?"なかまになった":"見送った");
        assert.deepEqual((await data()).companions.active,first);
      } else {
        await contains(page,"#battle-turn","逃げた");
        assert.equal(end.companions.pending,null);assert.equal(end.companions.rareWins[kind],undefined);
        assert.equal(end.companions.members.gel.wins,old.companions.members.gel.wins);
      }
      await page.locator("#battle-continue").click();
      await page.locator("#battle-dialog").waitFor({state:"hidden"});
      console.log(kind,xp?"defeated":"escaped","XP +"+xp);
    }
    // The stag's real encounter was one step down from the entrance stairs.
    await page.locator('[data-place="up"]').click();
    await contains(page,"#location","こもれびの街");await contains(page,"[data-town-channel]","Ch."+channel);
    await page.locator('[data-place="guild"]').click();
    await page.locator('[data-guild-tab="companions"]').click();
    await contains(page,"#companion-count","2 / 18");
    await page.locator("#companion-species button").filter({hasText:"鏡羽の蛾"}).click();
    await page.locator("#companion-select").click();await contains(page,"#companion-following","鏡羽の蛾");
    await page.locator("#guild-dialog .close").click();
    await page.waitForFunction(()=>window.mothPainted);
    const visitor=await traveler("図鑑を見る旅人",false);
    await visitor.page.goto(entry);await contains(visitor.page,"#town-peers","希少種の旅人");
    const sessions=await town.child("sessions").orderByChild("uid").equalTo(owner.uid).get();
    const remote=Object.values(sessions.val() || {}).filter(session=>session.channel===channel);
    assert.ok(remote.some(session=>session.presence.companion==="mirror-moth:0"),"town session publishes the selected species");
    await visitor.page.waitForFunction(()=>window.mothPainted);
    assert.deepEqual((await data()).companions.active,{kind:"mirror-moth",variant:0});
    assert.deepEqual([...owner.errors,...visitor.errors],[]);
    console.log("Fifth-kill offers, assistance growth, single-form recruitment, guild selection and late-join town sprite verified.");
  } finally {await browser.close();await db.terminate();await deleteApp(app);}
}
run().then(()=>process.exit(0),error=>{console.error(error);process.exit(1);});
