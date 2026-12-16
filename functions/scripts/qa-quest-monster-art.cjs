"use strict";

// node functions/scripts/qa-quest-monster-art.cjs
// Use the actual dialogs and stylesheet, without booting the networked game.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const quest = path.resolve(__dirname,"../../quest");
const origin = "http://quest.test";
const html = fs.readFileSync(path.join(quest,"index.html"),"utf8")
  .replace(/<script type="module" src="\.\/game\.mjs[^"]*"><\/script>/,"");
assert.doesNotMatch(html,/<script(?! type="importmap")/);

async function exercise(browser,mode) {
  const mobile = mode==="phone", pixel = mode==="pixel";
  const missing = mode==="fallback" ? ["gel","leviathan","star-stag","viper","fairy"] : [];
  const page = await browser.newPage({
    viewport:mobile ? {width:390,height:844} : {width:1280,height:900},
    isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?3:2,reducedMotion:"reduce",
  });
  const errors = [], requested = new Set();
  page.on("pageerror",error=>errors.push(error.message));
  try {
    await page.route("**/*",route=>{
      const url = new URL(route.request().url());
      if(url.origin!==origin || !url.pathname.startsWith("/quest/"))return route.abort();
      if(url.pathname==="/quest/")return route.fulfill({contentType:"text/html",body:html});
      const match = url.pathname.match(/^\/quest\/assets\/illustrations\/([\w-]+)\.webp$/);
      if(match) {
        requested.add(match[1]);
        if(missing.includes(match[1]))return route.fulfill({status:404});
      }
      const file = path.resolve(quest,decodeURIComponent(url.pathname.slice(7)));
      if(!file.startsWith(quest+path.sep) || !fs.existsSync(file))return route.fulfill({status:404});
      return route.fulfill({path:file,...(file.endsWith(".mjs") && {contentType:"text/javascript"})});
    });
    await page.goto(origin+"/quest/"+(pixel?"?graphics=pixel":""));
    await page.evaluate(checkArt,{pixel,missing});
    assert.deepEqual(errors,[]);
    assert.equal(requested.size,pixel?0:18,"illustrations requested");
    console.log("PASS",mode,"18 battles, portraits, previews, variants and gold");
  } finally {await page.close();}
}

async function checkArt({pixel,missing}) {
  const {createBattle,placeBattleMonster} = await import("./battle.mjs");
  const {createCompanionJournal} = await import("./companion-journal.mjs");
  const {COMPANIONS} = await import("./companions.mjs");
  const kinds = Object.keys(COMPANIONS);
  const check = (ok,message)=>{if(!ok)throw Error(message);};
  const $ = id=>document.getElementById(id);
  const tint = img=>getComputedStyle(img).filter;
  const colors = kind=>COMPANIONS[kind].source?[0]:[0,1,2,3];
  check(kinds.length===18,"species count");

  async function loaded(img,kind) {
    const legacy = pixel || missing.includes(kind);
    const src = legacy ? "/bestiary/"+kind+".png" : "/illustrations/"+kind+".webp";
    const size = legacy?80:512;
    // A failed WebP may be replaced asynchronously by the original PNG.
    const deadline = performance.now()+3000;
    while(!img.complete || !img.naturalWidth || !img.currentSrc.includes(src)) {
      check(performance.now()<deadline,"expected "+src+" on "+(img.id||img.className)+", got "+img.currentSrc);
      await new Promise(requestAnimationFrame);
    }
    await img.decode();
    check(img.naturalWidth===size && img.naturalHeight===size,src+" dimensions");
    check(img.clientWidth && img.clientHeight,src+" hidden");
    check((getComputedStyle(img).imageRendering==="pixelated")===legacy,src+" scaling");
  }

  const scene = $("battle-scene"), enemy = $("battle-monster");
  // Check the painted silhouette, since the transparent margins may extend offstage.
  const sample = document.createElement("canvas");
  sample.width=sample.height=96;
  const ctx = sample.getContext("2d",{willReadFrequently:true});
  function checkBounds(kind) {
    ctx.clearRect(0,0,96,96);
    ctx.drawImage(enemy,0,0,96,96);
    const {data} = ctx.getImageData(0,0,96,96);
    const stage = scene.getBoundingClientRect(), box = enemy.getBoundingClientRect();
    let visible = 0;
    for(let i=0;i<96*96;i++) {
      if(data[i*4+3]<128)continue;
      visible++;
      const x = box.left+(i%96+.5)*box.width/96;
      const y = box.top+(Math.floor(i/96)+.5)*box.height/96;
      check(x>=stage.left && x<=stage.right && y>=stage.top && y<=stage.bottom,kind+" clipped");
    }
    check(visible>96*96*.05 && visible<96*96*.95,kind+" empty or opaque");
  }
  $("battle-dialog").showModal();
  for(const kind of kinds) {
    const filters = new Set();
    for(const variant of colors(kind)) {
      const impact = placeBattleMonster(scene,enemy,kind,variant);
      if(!variant) {
        await loaded(enemy,kind);
        checkBounds(kind);
      }
      check(impact>0 && impact<1 && enemy.dataset.variant===String(variant),kind+" pose");
      filters.add(tint(enemy));
    }
    check(filters.size===colors(kind).length,kind+" battle tints");
    check($("battle-dialog").scrollWidth<=$("battle-dialog").clientWidth+1,kind+" battle overflow");
  }

  // Enter consecutive encounters through the real controller to catch a leaked gold tint.
  const fight = {kind:"gel",name:COMPANIONS.gel.name,variant:0,turn:0,hp:10,maxHp:10,intent:"attack"};
  const game = {battle:fight,floor:1,hp:8,equippedAccessories:[]};
  const orders=[];
  const battle = createBattle({game,sfx:{stopAttack(){}},open:dialog=>dialog.showModal(),
    trade:order=>orders.push(order),onSelect(){}});
  const run = {id:"local",snapshot:{encounterSerial:1}};
  battle.receive({run});
  await loaded(enemy,"gel");
  const normal = tint(enemy);
  fight.golden=true;
  battle.receive({run});
  check(enemy.dataset.golden==="true" && tint(enemy)!==normal,"golden encounter");
  battle.receive({leviathan:{encounter:{id:"river",phase:"battle",battle:fight}}});
  await loaded(enemy,"leviathan");
  check(!enemy.dataset.golden && tint(enemy)===normal,"gold tint leaked to river");
  const supplies={run,inventory:{herb:0,highHerb:1,antidote:1}};
  game.battle={...fight,kind:"viper",intent:"venom",playerPoison:2,venom:true,name:"金色の猛毒ヘビ"};
  game.floor=23;
  battle.receive(supplies);
  battle.paint(false,supplies);
  check($("battle-hero-status").textContent.includes("猛毒") && $("battle-intent").textContent.includes("猛毒攻撃"),"venom warning");
  for(const id of ["antidote","highHerb"]) {
    document.querySelector('[data-battle="'+id+'"]').click();
    const order=orders.pop();
    check(order?.action==="use" && order.item===id,id+" battle command");
  }
  game.battle=null;
  battle.receive(supplies,{type:"battle",outcome:"victory",messages:[],companionRank:{previousRank:"S",rank:"SS"}});
  check($("battle-turn").textContent.includes("S → SS"),"promotion badges");
  battle.receive({...supplies,companionOffer:{id:"offer",kind:"fairy",variant:0,rank:"A"}});
  check($("companion-recruit-hint").textContent.includes("個体ランク A"),"recruitment rank");
  $("battle-dialog").close();

  $("guild-dialog").showModal();
  $("guild-companions").hidden=false;
  const members = Object.fromEntries(kinds.map(kind=>[kind,{wins:0,colors:colors(kind)}]));
  Object.assign(members.viper,{rank:"SS",bond:0});
  Object.assign(members.fairy,{rank:"S",bond:22});
  const journal = createCompanionJournal(()=>{throw Error("unexpected trade");});
  journal.render({ownerUid:"local",companionBook:{members},sequence:1},false);
  const cards = document.querySelectorAll("#companion-species .companion-portrait");
  const preview = $("companion-preview"), swatches = $("companion-colors").children;
  check(cards.length===kinds.length && preview.matches(".companion-portrait"),"journal portraits");
  for(const [i,kind] of kinds.entries()) {
    const card = cards[i], filters = new Set();
    card.scrollIntoView({block:"center"});
    card.closest("button").click();
    await Promise.all([loaded(card,kind),loaded(preview,kind)]);
    if(kind==="viper")check($("companion-bond-meter").hidden && $("companion-skill-bonus").textContent.includes("＋30%"),"max rank");
    if(kind==="fairy")check($("companion-bond-meter").value===22 && $("companion-bond-meter").max===50,"bond progress");
    for(const variant of colors(kind)) {
      swatches[variant].click();
      check(preview.dataset.variant===String(variant) && tint(card)===tint(preview),kind+" preview mismatch");
      filters.add(tint(preview));
    }
    check(filters.size===colors(kind).length,kind+" journal tints");
  }
}

async function run() {
  const browser = await chromium.launch({channel:"chrome",headless:true});
  try {
    for(const mode of ["pixel","desktop","phone","fallback"])await exercise(browser,mode);
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
