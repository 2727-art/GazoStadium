"use strict";

// Only uses fresh local demo accounts on the quest/emulators at 127.0.0.1.
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {provision,go,close,balance,bag,enter,questView,actionView}=require("./qa-quest-shop.cjs");
const {windToLand}=require("./qa-quest-river-seasons.cjs");
const fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path");
const visible=(page,selector)=>page.locator(selector).filter({visible:true});
const speciesCount=24;
const journalCount=count=>new RegExp("登録\\s*"+count+"\\s*/\\s*"+speciesCount+"種");
async function tapWorldTile(page,x,y) {
  const viewport=page.viewportSize();
  // Show the entire map to tap the same world tile even when the mobile camera
  // started at a distant shop. Check the dialog itself at the original size.
  await page.setViewportSize({width:1280,height:900});
  try {
    await page.locator("#loading").waitFor({state:"hidden"});
    await page.waitForFunction(()=>{
      const {width,height}=document.querySelector("#field");
      return (width===768 || width===1536) && height*3===width*2;
    });
    const field=page.locator("#field");
    const point=await field.evaluate(async(canvas,{x,y})=>{
      const {COLS,ROWS}=await import("/quest/game-core.mjs");
      const rect=canvas.getBoundingClientRect();
      return {x:(x+.5)*rect.width/COLS,y:(y+.5)*rect.height/ROWS};
    },{x,y});
    await field.tap({position:point});
  } finally {await page.setViewportSize(viewport);}
}
async function touchRiver(page,x=3,y=10) {
  await tapWorldTile(page,x,y);
  await page.locator("#fishing-dialog[open]").waitFor();
}
async function waitPopulation(page) {
  try {await page.waitForFunction(()=>/^\d+$/.test(document.querySelector("#population [data-pop-town]").textContent));}
  catch(error) {
    console.error("Population unavailable",await page.locator("#population,#town-status,#sync-notice,#loading").allInnerTexts());throw error;
  }
}
async function anglerPosition(uid,fishing,at) {
  const sessions="http://127.0.0.1:9000/questTown/sessions.json?ns=demo-gazostadium-default-rtdb";
  for(let attempt=0;attempt<60;attempt++) {
    const reply=await fetch(sessions,{headers:{Authorization:"Bearer owner"}});
    assert.ok(reply.ok);
    const latest=Object.values(await reply.json() || {}).filter(row=>row.uid===uid && row.presence)
      .sort((a,b)=>b.presence.at-a.presence.at)[0]?.presence;
    if(latest?.fishing===fishing && (!at || latest.x===at.x && latest.y===at.y)) {
      const {x,y,facing}=latest;
      return {x,y,facing};
    }
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.fail("Expected river fishing presence to become "+fishing);
}
async function riverPeriods(browser,files) {
  const {page,uid,errors}=await provision(browser,0,"川景色を見る旅人");
  await page.locator('#town-count').filter({hasText:"オンライン"}).waitFor();
  await tapWorldTile(page,5,10);
  await anglerPosition(uid,false,{x:5,y:10});
  assert.ok(await page.evaluate(()=>performance.getEntriesByType("resource")
    .every(resource=>!new URL(resource.name).pathname.endsWith("/town/pier.png"))),"removed pier artwork is no longer loaded");
  if(files)await page.locator("#map-window").screenshot({path:path.join(files,"river-crossing.png")});
  for(const [key,ys] of [["ArrowDown",[11,12,13,14]],["ArrowUp",[13,12]]]) {
    for(const y of ys) {
      await page.keyboard.press(key);
      await anglerPosition(uid,false,{x:5,y});
    }
  }
  await touchRiver(page,6,12);
  assert.deepEqual(await anglerPosition(uid,true),{x:5,y:12,facing:"right"});
  const scene=page.locator("#river-scene"),samples={};
  const shots=[];
  const client=await page.context().newCDPSession(page);
  await client.send("Emulation.setTimezoneOverride",{timezoneId:"America/Los_Angeles"});
  const date=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  const phases=[
    ["04:59:59","night"],["05:00:00","morning"],["09:59:59","morning"],
    ["10:00:00","day"],["17:59:59","day"],["18:00:00","night"],
  ];
  for(const [time,period] of phases) {
    await page.clock.setFixedTime(new Date(date+"T"+time+"+09:00"));
    await page.locator('#fishing-dialog[open] #river-scene[data-period="'+period+'"]').waitFor();
    const sample=await scene.evaluate(async element=>{
      const css=getComputedStyle(element).backgroundImage;
      const url=css.match(/^url\("?(.*?)"?\)$/)[1],img=new Image();
      img.src=url;await img.decode();
      const canvas=document.createElement("canvas");canvas.width=32;canvas.height=10;
      const ctx=canvas.getContext("2d");
      ctx.drawImage(img,0,0,32,10);
      return {file:new URL(url).pathname.split("/").pop(),size:[img.naturalWidth,img.naturalHeight],
        pixels:Array.from(ctx.getImageData(0,0,32,10).data)};
    });
    assert.equal(sample.file,period==="day"?"river.png":"river-"+period+".png");
    assert.deepEqual(sample.size,[320,104]);
    if(!samples[period] && files) {
      const image=await scene.screenshot();
      shots.push({period,src:"data:image/png;base64,"+image.toString("base64")});
    }
    samples[period]=sample.pixels;
  }
  for(const [first,second] of [["morning","day"],["day","night"],["night","morning"]]) {
    const different=samples[first].filter((channel,i)=>Math.abs(channel-samples[second][i])>=8).length;
    assert.ok(different>samples[first].length*.25,"the river visibly changes between "+first+" and "+second);
  }
  assert.deepEqual(errors,[]);
  if(files) {
    const preview=await page.evaluate(async shots=>{
      const labels=[["morning","朝　05:00–09:59"],["day","昼　10:00–17:59"],["night","夜　18:00–04:59"]];
      const canvas=document.createElement("canvas"),width=388,height=126,gap=14;
      canvas.width=3*width+4*gap;canvas.height=height+60;
      const ctx=canvas.getContext("2d");
      ctx.fillStyle="#22313e";ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.imageSmoothingEnabled=false;ctx.fillStyle="#fff1d1";ctx.font='bold 19px "Yu Gothic",sans-serif';
      for(const [i,[id,label]] of labels.entries()) {
        const x=gap+(width+gap)*i,img=new Image();
        img.src=shots.find(shot=>shot.period===id).src;await img.decode();
        ctx.fillText(label,x,30);ctx.drawImage(img,x,44,width,height);
      }
      return canvas.toDataURL().split(",")[1];
    },shots);
    const file=path.join(files,"river-morning-day-night.png");
    await fs.writeFile(file,Buffer.from(preview,"base64"));console.log("River comparison:",file);
  }
  console.log("PASS bridge crossing, fishing in the removed pier tile, three decoded river scenes and all JST boundaries while fishing");
}
async function riverBanks(browser) {
  const north=await provision(browser,0,"上流の釣り人");
  const south=await provision(browser,0,"下流の釣り人");
  const {page}=north;
  await page.locator('[data-place="shop"]').waitFor();
  assert.equal(await page.locator('[data-place="fishing"]').count(),0);
  assert.doesNotMatch(await page.locator("#destinations").innerText(),/桟橋/);
  const bait=(await questView(page)).fishing.bait;
  await touchRiver(page,3,10);
  await touchRiver(south.page,10,15);
  const upstream=await anglerPosition(north.uid,true),downstream=await anglerPosition(south.uid,true);
  const core=await import("../quest-engine/game-core.mjs"),town=core.createGame();
  const offsets={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
  for(const shore of [upstream,downstream]) {
    const [dx,dy]=offsets[shore.facing];
    assert.ok(core.isWalkable(town,shore.x,shore.y));
    assert.equal(core.tileAt(town,shore.x+dx,shore.y+dy),"water");
  }
  assert.ok(Math.abs(upstream.x-downstream.x)+Math.abs(upstream.y-downstream.y)>5);
  assert.equal((await questView(page)).fishing.bait,bait);
  await close(page,"fishing-dialog");
  await anglerPosition(north.uid,false);
  const key="Arrow"+upstream.facing[0].toUpperCase()+upstream.facing.slice(1);
  await page.keyboard.down(key);
  try {
    await page.locator("#fishing-dialog[open]").waitFor();
    await close(page,"fishing-dialog");
    // Keep the same key held for longer than a second movement step.
    await page.waitForTimeout(400);
    assert.equal(await page.locator("#fishing-dialog").isVisible(),false);
  } finally {await page.keyboard.up(key);}
  await page.locator('[data-dir="'+upstream.facing+'"]').tap();
  await page.locator("#fishing-dialog[open]").waitFor();
  const caught=await fish(page,"catch");
  assert.equal(caught.fishing.xp,caught.event.fish.golden?5:1);
  assert.equal(caught.fishing.bait,bait-1);
  await close(page,"fishing-dialog");
  await go(page,"shop","shop-dialog");
  await close(page,"shop-dialog");
  const cast=south.page.waitForResponse(reply=>reply.url().includes("/questShopAction") &&
    reply.request().method()==="POST" && reply.request().postDataJSON()?.data?.action==="castLine");
  await south.page.locator("#cast-line").tap();
  assert.deepEqual((await (await cast).json()).result.fishing.cast.shore,downstream);
  await south.page.reload();
  await south.page.locator("#fishing-dialog[open]").waitFor();
  assert.deepEqual(await anglerPosition(south.uid,true),downstream);
  assert.deepEqual(north.errors,[]);assert.deepEqual(south.errors,[]);
  console.log("PASS two distant anglers stay at their own banks, map touch, keyboard and mobile contact, cast and reload",upstream,downstream);
}
async function fish(page,outcome,spot) {
  const response=action=>page.waitForResponse(r=>r.url().includes("/questShopAction") &&
    r.request().method()==="POST" && r.request().postDataJSON()?.data?.action===action);
  const reply=response("reelLine");
  await page.locator(spot===undefined?"#cast-line":'[data-river-spot="'+spot+'"]').tap();
  await page.locator('#river-scene[data-phase="waiting"]').waitFor();
  await page.locator("#catch-result").waitFor({state:"hidden"});
  const hook=page.locator("#river-hook.is-biting");
  if(outcome==="early")await page.locator("#river-hook").tap();
  else if(outcome==="rapid")await hook.dblclick();
  else if(outcome==="catch")await hook.tap();
  let data=await actionView(await reply);
  if(outcome==="catch"){
    assert.equal(data.event?.type,"hook",JSON.stringify(data.event));
    const cast=data.fishing.cast;
    if(spot!==undefined)assert.equal(cast.spot,spot);
    assert.ok(cast.fight && !data.fishing.fish.some(f=>f.id===cast.id));
    // Lifting the last hold over the result must never spend another bait.
    const recasts=[];
    const watch=request=>{
      if(request.url().includes("/questShopAction") && request.method()==="POST" &&
          request.postDataJSON()?.data?.action==="castLine")recasts.push(request);
    };
    page.on("request",watch);
    const [landing]=await Promise.all([response("landFish"),windToLand(page,cast.spot)]);
    await page.waitForTimeout(350);
    page.off("request",watch);
    assert.equal(recasts.length,0,"releasing the wind button cast another line");
    data=await actionView(landing);
    assert.equal(data.event?.fish?.id,cast.id);
    assert.equal(cast.fight.silhouette,require("../quest-fish-silhouettes")[data.event.fish.speciesId]);
  }
  assert.ok(data?.event,JSON.stringify(data));
  assert.equal(data.event.type,outcome==="catch"?"catch":"miss",JSON.stringify(data.event));
  if(outcome==="rapid") {
    assert.equal(data.event.reason,"wrong");
    await page.locator("#catch-title").filter({hasText:"連打"}).waitFor();
  } else if(outcome!=="catch")assert.equal(data.event.reason,outcome);
  console.log("Rod",outcome,"XP",data.fishing.xp);
  return data;
}
async function seedFishingFields(uid,fields,removed=[]) {
  const fixture=new URL("http://127.0.0.1:8080/v1/projects/demo-gazostadium/databases/(default)/documents/questInventories/"+encodeURIComponent(uid));
  for(const field of [...Object.keys(fields),...removed])fixture.searchParams.append("updateMask.fieldPaths","fishing."+field);
  fixture.searchParams.set("currentDocument.exists","true");
  const seeded=await fetch(fixture,{method:"PATCH",headers:{Authorization:"Bearer owner","Content-Type":"application/json"},
    body:JSON.stringify({fields:{fishing:{mapValue:{fields}}}})});
  assert.ok(seeded.ok,await seeded.text());
}
async function healingMeal(browser) {
  const {page,uid,errors}=await provision(browser,0,"焚き火に集う旅人");
  await touchRiver(page);
  const caught=await fish(page,"catch"),specimen=caught.event.fish;
  await page.locator("#fish-unlocks summary").tap();
  assert.match(await page.locator("#cooking-fish-guide").innerText(),/SSR.*35/);
  await close(page,"fishing-dialog");

  assert.equal(specimen.healingRank,undefined);
  const url="http://127.0.0.1:8080/v1/projects/demo-gazostadium/databases/(default)/documents/questInventories/"+uid;
  const patch=await fetch(url+"?updateMask.fieldPaths=adventure.hp",{method:"PATCH",
    headers:{Authorization:"Bearer owner","Content-Type":"application/json"},
    body:JSON.stringify({fields:{adventure:{mapValue:{fields:{hp:{integerValue:"16"}}}}}})});
  assert.ok(patch.ok,await patch.text());
  await page.reload();
  await go(page,"campfire","campfire-dialog");
  const cookRow=page.locator('#campfire-dialog [data-cook-fish="'+specimen.id+'"]');
  await cookRow.getByRole("button").tap();
  await page.locator('#campfire-dialog [data-meal="R"]').waitFor();
  assert.equal((await questView(page)).adventure.hp,16);
  await close(page,"campfire-dialog");await bag(page);
  const row=page.locator('#bag-dialog [data-meal="R"]'),bagHp=page.locator("#bag-dialog [data-hp]");
  await bagHp.filter({hasText:"16 / 20"}).waitFor();
  assert.match(await row.innerText(),/6/);
  await row.getByRole("button").tap();
  await bagHp.filter({hasText:"20 / 20"}).waitFor();
  await page.locator("#bag-dialog [data-trade-status]").filter({hasText:/HP.*4.*回復/}).waitFor();
  assert.equal(await row.count(),0);
  await page.reload();
  const after=await questView(page);
  assert.equal(after.adventure.hp,20);assert.equal(after.balance,0);
  assert.deepEqual(after.fishing.fish,[]);
  assert.deepEqual(after.fishing.journal,caught.fishing.journal);
  assert.deepEqual(errors,[]);
  console.log("PASS mobile angler catches, cooks, eats and restores only missing HP, with the journal intact after reload");
}
async function catchResults(browser,files) {
  const newcomer=await provision(browser,0,"図鑑を開く旅人");
  await touchRiver(newcomer.page);
  const sizeText=mm=>(mm/10).toLocaleString("ja-JP")+" cm";
  const first=await fish(newcomer.page,"catch"),firstResult=newcomer.page.locator("#catch-result");
  await firstResult.locator("#catch-journal").filter({hasText:"図鑑に初登録！"}).waitFor();
  assert.equal(await firstResult.locator("[data-previous-size]").isVisible(),false);
  assert.match(await firstResult.innerText(),/道具屋の買取額/);
  if(files)await newcomer.page.screenshot({path:path.join(files,"catch-first-mobile.png")});
  assert.deepEqual(newcomer.errors,[]);
  await newcomer.page.close();

  const {page,uid,errors}=await provision(browser,0,"記録を追う旅人");
  await touchRiver(page);await questView(page);
  const result=page.locator("#catch-result"),notice=result.locator("#catch-journal");
  async function seedRecords(records,extra) {
    const fields=Object.fromEntries(Object.entries(records).map(([species,max])=>[species,{mapValue:{fields:{
      count:{integerValue:"2"},maxLengthMm:{integerValue:String(max)},
    }}}]));
    await seedFishingFields(uid,{journal:{mapValue:{fields}},...extra});
  }
  // Two sold fish of each beginner species, all at their actual minimum size.
  // Replay the Lv.2 boundary on the rare roll that lands an exact tie.
  const oldSizes={minnow:18,goby:54};
  const best={mapValue:{fields:{id:{stringValue:"qa-past-goby-record"},speciesId:{stringValue:"goby"},
    name:{stringValue:"ハゼ"},lengthMm:{integerValue:"54"},price:{integerValue:"1"}}}};
  let caught;
  for(let attempt=0;attempt<8;attempt++) {
    await seedRecords(oldSizes,{xp:{integerValue:"4"},bait:{integerValue:"3"},best,fish:{arrayValue:{values:[]}}});
    caught=(await fish(page,"catch")).event.fish;
    if(caught.lengthMm>oldSizes[caught.speciesId])break;
    await result.waitFor();await notice.waitFor({state:"hidden"});
  }
  assert.ok(caught.lengthMm>oldSizes[caught.speciesId]);
  await notice.filter({hasText:"最大サイズ更新！"}).waitFor();
  const previous=notice.locator("[data-previous-size]"),current=notice.locator("[data-current-size]");
  assert.equal(await previous.innerText(),sizeText(oldSizes[caught.speciesId]));
  assert.equal(await current.innerText(),sizeText(caught.lengthMm));
  await result.locator("#catch-unlock").filter({hasText:"スズキ"}).waitFor();
  assert.match(await result.innerText(),/道具屋の買取額/);
  const viewport=page.viewportSize();
  for(const width of [viewport.width,320]) {
    await page.setViewportSize({...viewport,width});
    const [left,right]=await Promise.all([previous.boundingBox(),current.boundingBox()]);
    assert.ok(left && right && right.x>=left.x+left.width-1 && right.x+right.width<=width && Math.abs(left.y-right.y)<6,"both sizes on one row at "+width+"px");
    if(files)await page.screenshot({path:path.join(files,width===320?"catch-record-320.png":"catch-record-mobile.png")});
  }

  // All three available species have their Lv.2 ceiling recorded. A tie or
  // smaller catch must clear the previous record notice and the level unlock.
  const ceilings={minnow:49,goby:196,perch:720};
  await seedRecords(ceilings,{});
  const ordinary=await fish(page,"catch");
  assert.ok(ordinary.event.fish.lengthMm<=ceilings[ordinary.event.fish.speciesId]);
  await result.waitFor();await notice.waitFor({state:"hidden"});
  assert.equal(await result.locator("#catch-unlock").isVisible(),false);
  assert.match(await result.innerText(),/道具屋の買取額/);
  await fish(page,"rapid");await result.waitFor();
  await notice.waitFor({state:"hidden"});
  assert.deepEqual(errors,[]);
  console.log("PASS: first discovery, both record sizes together, simultaneous species unlock, ordinary catch and miss.",
    first.event.fish.name,caught.name,sizeText(oldSizes[caught.speciesId]),sizeText(caught.lengthMm),files || "");
}
async function nextUnlock(page,hasText) {
  const log=page.locator("#fishing-dialog .river-log");
  if(!await log.evaluate(el=>el.open))await log.locator("summary").tap();
  await log.locator("#next-fish").filter({hasText}).waitFor();
}
async function openJournal(page) {
  const panel=page.locator("#fish-unlocks");
  await panel.locator("summary").waitFor();
  if(!await panel.evaluate(el=>el.open))await panel.locator("summary").tap();
  await panel.locator("[data-species]").first().waitFor();
}
async function checkJournal(page,catches) {
  const expected=new Map();
  for(const fish of catches) {
    const entry=expected.get(fish.speciesId) || {count:0,best:0};
    entry.count++;entry.best=Math.max(entry.best,fish.lengthMm);expected.set(fish.speciesId,entry);
  }
  await openJournal(page);
  const rows=page.locator("#fish-unlocks [data-species]");
  await page.locator("#fish-unlocks-count").filter({hasText:journalCount(expected.size)}).waitFor();
  assert.equal(await rows.count(),speciesCount);
  assert.equal(await page.locator('#fish-unlocks [data-species][data-discovered="true"]').count(),expected.size);
  assert.equal(await page.locator('#fish-unlocks [data-species][data-discovered="false"]').count(),speciesCount-expected.size);
  for(const [species,{count,best}] of expected) {
    const row=page.locator('#fish-unlocks [data-species="'+species+'"][data-discovered="true"]');
    assert.match(await row.innerText(),/釣獲済み/);
    await row.locator("[data-fish-count]").filter({hasText:new RegExp("^"+count+"\\s*匹$")}).waitFor();
    assert.equal(await row.locator("[data-fish-max]").innerText(),(best/10).toLocaleString("ja-JP")+" cm","personal best size for "+species);
  }
}
async function fishJournal(browser,files) {
  const guest=await provision(browser,1,"図鑑の釣り人"),{page}=guest;
  page.setDefaultTimeout(15000);
  await go(page,"shop","shop-dialog");await page.locator("#buy-bait").tap();await balance(page,0);
  await close(page,"shop-dialog");await page.reload();await touchRiver(page);
  await checkJournal(page,[]);
  await nextUnlock(page,"スズキ");
  await page.locator('[data-journal-filter="caught"]').tap();
  await page.locator("#journal-status").filter({hasText:"まだ魚を釣っていません"}).waitFor();
  assert.equal(await visible(page,"#fish-unlocks [data-species]").count(),0);
  await page.locator('[data-journal-filter="all"]').tap();
  for(const id of ["minnow","goby"]) {
    const row=page.locator('#fish-unlocks [data-species="'+id+'"][data-discovered="false"]');
    assert.match(await row.innerText(),/未発見/);
    assert.equal(await row.getAttribute("data-available"),"true");
  }
  await fish(page,"rapid");await checkJournal(page,[]);
  const catches=[];
  for(let i=0;i<3;i++) {
    catches.push((await fish(page,"catch")).event.fish);
    await checkJournal(page,catches);
  }
  const trophy=page.locator('#fish-unlocks [data-species="star-sovereign"][data-discovered="false"]');
  assert.match(await trophy.innerText(),/400\s*Pay/);
  assert.equal(await trophy.getAttribute("data-available"),"false");
  const discovered=new Set(catches.map(fish=>fish.speciesId)).size;
  for(const [filter,total] of [["caught",discovered],["missing",speciesCount-discovered],["all",speciesCount]]) {
    await page.locator('[data-journal-filter="'+filter+'"]').tap();
    assert.equal(await visible(page,"#fish-unlocks [data-species]").count(),total);
  }
  await close(page,"fishing-dialog");await go(page,"shop","shop-dialog");await balance(page,0);
  let paid=0;
  for(const saved of catches) {
    const marketRow=page.locator('[data-fish="'+saved.id+'"]');
    await marketRow.locator("button").tap();paid+=saved.price;
    await balance(page,paid);await marketRow.waitFor({state:"detached"});
  }
  await page.reload();await touchRiver(page);
  await checkJournal(page,catches);
  const saved=await questView(page);
  assert.equal(saved.fishing.fish.length,0);assert.equal(saved.fishing.xp,catches.reduce((xp,fish)=>xp+(fish.golden?5:1),0));assert.equal(saved.balance,paid);
  // Restore the pre-journal shape on this guest. All fish are already sold,
  // so at most one of the three catches can be recovered from fishing.best.
  await seedFishingFields(guest.uid,{},["journal"]);
  await page.reload();await touchRiver(page);
  await checkJournal(page,catches);
  assert.deepEqual((await questView(page)).fishing.journal,saved.fishing.journal);
  if(files) {
    await waitPopulation(page);
    await page.locator("#fish-unlocks summary").evaluate(summary=>summary.scrollIntoView({block:"start"}));
    await page.screenshot({path:path.join(files,"fish-journal-mobile.png")});
  }
  assert.deepEqual(guest.errors,[]);
  console.log("PASS:",speciesCount,"journal entries and filters, three real catches sold, counts and personal best sizes retained after reload and recovered from a legacy save.",catches.map(fish=>[fish.speciesId,fish.lengthMm]),files || "");
}
async function checkJournalArt(page) {
  await openJournal(page);
  const entries=page.locator("#fish-unlocks [data-species]");
  assert.equal(await entries.count(),speciesCount);
  // Decode what the journal loaded, including the illustrations behind undiscovered silhouettes.
  const distinctSprites=await entries.evaluateAll(async rows=>{
    const sprites=await Promise.all(rows.map(async row=>{
      const id=row.dataset.species,image=row.querySelector("img");
      await image.decode();
      if(!image.currentSrc.endsWith("/fishing/catches/"+id+".webp"))throw new Error("Wrong illustration: "+id);
      const canvas=document.createElement("canvas");canvas.width=64;canvas.height=40;
      canvas.getContext("2d").drawImage(image,0,0,64,40);return canvas.toDataURL();
    }));
    return new Set(sprites).size;
  });
  assert.equal(distinctSprites,speciesCount);
}
async function habitats(browser,files) {
  const {page,uid,errors}=await provision(browser,0,"川の図鑑を集める旅人");
  await waitPopulation(page);await questView(page);
  // One catch short of each first area unlock. Verify both the hint and the actual unlock.
  for(const [spot,xp,hint] of [[1,149,/ニシキゴイ.*深み限定/],[2,799,/オイカワ.*急流限定/]]) {
    await seedFishingFields(uid,{xp:{integerValue:String(xp)}});
    await page.reload();await touchRiver(page);
    await nextUnlock(page,hint);
    await fish(page,"catch",spot);
    await page.locator("#catch-unlock").filter({hasText:hint}).waitFor();
  }
  // Use fixed records to exercise both discovery states without relying on a rare draw.
  const catches=[{speciesId:"koi",lengthMm:680},{speciesId:"pale-chub",lengthMm:160}];
  const fields=Object.fromEntries(catches.map(fish=>[fish.speciesId,{mapValue:{fields:{
    count:{integerValue:"1"},maxLengthMm:{integerValue:String(fish.lengthMm)},
  }}}]));
  await seedFishingFields(uid,{xp:{integerValue:"1250"},journal:{mapValue:{fields}}});
  await page.reload();await touchRiver(page);
  await checkJournal(page,catches);
  await checkJournalArt(page);
  const journal=page.locator("#fish-unlocks");
  const ids=()=>journal.locator("[data-species]").evaluateAll(rows=>rows.map(row=>row.dataset.species));
  assert.equal(await journal.locator("[data-fish-spot]").count(),8);
  for(const [spot,label,expected,width] of [
    [1,"深み限定",["koi","arowana","arapaima","moon-ray"],390],
    [2,"急流限定",["pale-chub","sculpin","dorado","storm-flyer"],320],
  ]) {
    await page.setViewportSize({width,height:844});
    const button=journal.locator('[data-journal-spot="'+spot+'"]');
    await button.tap();
    assert.equal(await button.getAttribute("aria-pressed"),"true");
    assert.deepEqual(await ids(),expected);
    assert.deepEqual(await journal.locator('[data-fish-spot="'+spot+'"]').allInnerTexts(),expected.map(()=>label));
    assert.ok(await page.locator("#fishing-dialog").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    if(files) {
      await journal.locator("summary").evaluate(el=>el.scrollIntoView({block:"start"}));
      await page.screenshot({path:path.join(files,"fish-spot-"+spot+".png")});
    }
    await journal.locator('[data-journal-filter="caught"]').tap();
    assert.deepEqual(await ids(),expected.slice(0,1));
    await journal.locator('[data-journal-filter="missing"]').tap();
    assert.deepEqual(await ids(),expected.slice(1));
    await journal.locator('[data-journal-filter="all"]').tap();
    assert.deepEqual(await ids(),expected);
  }
  await journal.locator('[data-journal-spot="all"]').tap();
  await checkJournal(page,catches);
  assert.deepEqual(errors,[]);
  console.log("PASS deep and rapid catches, habitat hints, unlocks, all",speciesCount,"images, location badges and combined filters.",files || "");
}
async function checkFishGuideAndSale(guest,cap,files) {
  const {page,uid,wallet}=guest;
  await checkJournalArt(page);
  const legendary=page.locator("#fish-unlocks [data-species]").filter({hasText:"星冠のヌシ"});
  assert.match(await legendary.innerText(),/900\s*cm/);
  assert.match(await legendary.innerText(),/400\s*Pay/);
  if(files){await legendary.scrollIntoViewIfNeeded();await page.screenshot({path:path.join(files,"late-fish-guide-mobile.png")});}
  // Guarantee a trophy exactly at the 9 m threshold on this fresh emulator UID.
  // A stale saved price must be reappraised by the real shop before being credited.
  const trophy={id:"qa-star-fish-"+uid,speciesId:"star-sovereign",name:"星冠のヌシ",lengthMm:9000,price:1};
  const values=[...cap.fishing.fish,trophy].map(({id,speciesId,name,lengthMm,price,golden})=>({mapValue:{fields:{
    id:{stringValue:id},speciesId:{stringValue:speciesId},name:{stringValue:name},
    lengthMm:{integerValue:String(lengthMm)},price:{integerValue:String(price)},...(golden?{golden:{booleanValue:true}}:{}),
  }}}));
  await seedFishingFields(uid,{fish:{arrayValue:{values}}});
  // Refresh the short-lived facility snapshot after the emulator-only edit.
  await page.reload();await go(page,"shop","shop-dialog");await balance(page,0);
  const quote=page.locator('[data-fish="'+trophy.id+'"]');
  await quote.waitFor();
  assert.match(await quote.innerText(),/900\s*cm/);
  assert.match(await quote.locator("button").innerText(),/400\s*Pay/);
  await quote.locator("img").evaluate(img=>img.decode());
  if(files){await quote.scrollIntoViewIfNeeded();await page.screenshot({path:path.join(files,"late-fish-quote-mobile.png")});}
  await quote.locator("button").tap();await balance(page,400);await quote.waitFor({state:"detached"});
  await page.reload();
  const final=await questView(page);
  assert.equal(final.balance,400);assert.deepEqual(final.fishing.fish,cap.fishing.fish);
  const result=await fetch(wallet+"/anjuPayEntries?pageSize=50",{headers:{Authorization:"Bearer owner"}});
  assert.ok(result.ok);
  const entriesPaid=(await result.json()).documents.map(doc=>doc.fields).filter(row=>row.kind.stringValue==="quest_fish_sale");
  assert.equal(entriesPaid.length,1);
  assert.equal(entriesPaid[0].delta.integerValue,"400");
  assert.equal(entriesPaid[0].details.mapValue.fields.questItem.stringValue,"star-sovereign");
}
async function levelCap(browser,files,checkSpecies=false) {
  const guest=await provision(browser,0,"釣り九九の旅人"),{page,uid}=guest;
  page.setDefaultTimeout(15000);
  await touchRiver(page);
  if(checkSpecies) {
    await nextUnlock(page,"スズキ");
    assert.match(await page.locator("#fish-unlocks-count").innerText(),journalCount(0));
  }
  const first=await fish(page,"catch");
  assert.equal(first.fishing.xp,first.event.fish.golden?5:1);
  // A legacy save stores cumulative successful catches. Edit only that field on
  // this fresh local guest, preserving its real catch, record, bait and wallet.
  await seedFishingFields(uid,{xp:{integerValue:"53999"}});
  await page.reload();await touchRiver(page);
  const prior=await questView(page);
  assert.equal(prior.fishing.level,98);assert.equal(prior.fishing.nextLevelXp,54000);
  assert.deepEqual(prior.fishing.fish,first.fishing.fish);assert.deepEqual(prior.fishing.best,first.fishing.best);
  assert.equal(prior.fishing.bait,first.fishing.bait);assert.equal(prior.balance,0);
  await page.waitForFunction(()=>document.getElementById("angler-level").textContent==="98" && /1\s*釣りEXP/.test(document.getElementById("angler-progress-text").textContent));
  const almostFull=await page.locator("#angler-meter").evaluate(el=>[el.value,el.max]);
  assert.deepEqual(almostFull,[53999-prior.fishing.levelStartXp,54000-prior.fishing.levelStartXp]);
  if(checkSpecies) {
    await nextUnlock(page,"星冠のヌシ");
    assert.match(await page.locator("#fish-unlocks-count").innerText(),journalCount(1));
  }
  const cap=await fish(page,"catch");
  assert.equal(cap.fishing.xp,53999+cap.event.xpGained);assert.equal(cap.fishing.level,99);assert.equal(cap.fishing.nextLevelXp,null);
  const waitForCap=count=>page.waitForFunction(count=>{
    const meter=document.getElementById("angler-meter");
    const summary=document.getElementById("angler-progress-text").textContent;
    return document.getElementById("angler-level").textContent==="99" && meter.value===meter.max && summary.includes("最高レベル") && summary.includes(count.toLocaleString("ja-JP"));
  },count);
  await waitForCap(cap.fishing.xp);
  if(checkSpecies) {
    await page.locator("#catch-unlock").filter({hasText:"星冠のヌシ"}).waitFor();
    const discoveries=new Set(cap.fishing.fish.map(fish=>fish.speciesId)).size;
    assert.match(await page.locator("#fish-unlocks-count").innerText(),journalCount(discoveries));
  }
  if(files)await page.screenshot({path:path.join(files,"fishing-lv99-mobile.png")});
  await page.reload();await touchRiver(page);await waitForCap(cap.fishing.xp);
  const extra=await fish(page,"catch");await waitForCap(extra.fishing.xp);
  assert.equal(extra.fishing.xp,cap.fishing.xp+extra.event.xpGained);assert.equal(extra.fishing.level,99);assert.equal(extra.fishing.fish.length,3);
  assert.equal(extra.fishing.bait,0);assert.equal(extra.balance,0);
  if(checkSpecies){
    await checkFishGuideAndSale(guest,extra,files);
    console.log("PASS: next unlock at Lv.1 and Lv.98, all",speciesCount,"fish at Lv.99, distinct served illustrations, 9 m trophy sold for 400 Pay in one wallet entry.");
  }
  assert.deepEqual(guest.errors,[]);
  console.log("PASS: Lv.98 → Lv.99, earned mastery retained after reload and another catch.",files || "");
}
async function run() {
  const browser=await chromium.launch({channel:"chrome",headless:true});
  const files=process.argv.includes("--screenshots")?await fs.mkdtemp(path.join(os.tmpdir(),"hariai-fishing-qa-")):null;
  try {
    if(process.argv.includes("--river-periods")){await riverPeriods(browser,files);return;}
    if(process.argv.includes("--river")){await riverBanks(browser);return;}
    if(process.argv.includes("--healing")){await healingMeal(browser);return;}
    if(process.argv.includes("--catch-result")){await catchResults(browser,files);return;}
    if(process.argv.includes("--journal")){await fishJournal(browser,files);return;}
    if(process.argv.includes("--habitats")){await habitats(browser,files);return;}
    const checkSpecies=process.argv.includes("--species");
    if(checkSpecies || process.argv.includes("--lv99")){await levelCap(browser,files,checkSpecies);return;}
    const a=await provision(browser,12,"川辺の釣り人"),{page}=a;
    page.setDefaultTimeout(15000);
    page.on("pageerror",error=>console.error("Browser",error.message));
    page.on("console",msg=>{if(msg.type()==="error" || msg.type()==="warning")console.error("Console",msg.text().slice(0,260));});
    let boardCalls=0;
    page.on("request",r=>{if(r.url().includes("/questLobbyAction") && r.method()==="POST" && r.postDataJSON()?.data?.action==="board")boardCalls++;});
    await page.reload();await waitPopulation(page);console.log("Population connected");
    await go(page,"shop","shop-dialog");await balance(page,12);
    await page.locator("#buy-bait-pack").tap();await balance(page,7);
    await close(page,"shop-dialog");
    console.log("Bait bought");
    await touchRiver(page);
    assert.equal(await visible(page,"[data-bait]").innerText(),"8");
    await fish(page,"early");await fish(page,"rapid");await fish(page,"late");
    let caught;
    for(let i=0;i<5;i++)caught=await fish(page,"catch");
    assert.equal(caught.fishing.level,caught.fishing.xp>=20?3:2);assert.equal(caught.fishing.bait,0);assert.equal(caught.fishing.fish.length,5);
    await page.locator("#angler-level").filter({hasText:String(caught.fishing.level)}).waitFor();
    if(files)await page.screenshot({path:path.join(files,"fishing-mobile.png")});
    await close(page,"fishing-dialog");assert.equal(boardCalls,0);
    await go(page,"shop","shop-dialog");await balance(page,7);
    const sold=caught.event.fish;
    await page.locator('[data-fish="'+sold.id+'"] button').tap();await balance(page,7+sold.price);
    await page.locator("#buy-bait").tap();await balance(page,6+sold.price);
    await close(page,"shop-dialog");await page.reload();await waitPopulation(page);
    const saved=await questView(page);assert.equal(saved.fishing.fish.length,4);assert.equal(saved.fishing.bait,1);
    assert.equal(saved.fishing.best.lengthMm,caught.fishing.best.lengthMm);assert.equal(boardCalls,0);
    await enter(page);
    await page.waitForFunction(()=>Number(document.querySelector("#population [data-pop-dungeon]").textContent)>=1);
    assert.equal(await page.locator("#town-panel").isVisible(),false);assert.equal(boardCalls,0);
    await page.locator('[data-place="up"]').tap();await page.locator('[data-place="board"]').waitFor();
    await go(page,"board","board-dialog");await page.locator("#board-records").waitFor();
    assert.equal(boardCalls,1);
    for(const list of ["fish-ranking","dungeon-ranking"]) {
      const entries=page.locator("#"+list+" .record-row");
      assert.ok(await entries.count()>=1 && await entries.count()<=10);
    }
    if(files)await page.screenshot({path:path.join(files,"board-mobile.png")});
    await close(page,"board-dialog");
    const b=await provision(browser,0,"川辺の挑戦者");
    await touchRiver(page);
    await b.page.locator(".town-peer").filter({hasText:"川辺の釣り人"}).first().tap();
    await b.page.locator("#town-talk[open]").waitFor();
    await page.locator("#cast-line").tap();await page.locator('#river-scene[data-phase="waiting"]').waitFor();
    await b.page.locator("#town-invite").tap();
    await page.locator("#fishing-dialog #town-accept").tap();
    await page.waitForURL(/questDuel=/);await b.page.waitForURL(/questDuel=/);
    const duel=await questView(page);
    assert.equal(duel.fishing.cast,null);assert.equal(duel.fishing.bait,1);assert.equal(duel.fishing.fish.length,4);
    assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
    console.log("PASS early/rapid/timeout, 5 catches and level up, bait purchase, fish sale and saved record, population, on-demand boards, 1on1 and cast refund.",files || "");
  } finally {await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,6000))]);}
}
module.exports={touchRiver,waitPopulation};
if(require.main===module)run().then(()=>process.exit(0),error=>{console.error(error);process.exit(1);});
