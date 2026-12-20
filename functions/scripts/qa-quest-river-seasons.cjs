"use strict";

// node functions/scripts/qa-quest-river-seasons.cjs
// Serve only local files to Chrome. The dialog uses the real client with a
// deterministic trade stub so no account, bait or network service is needed.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const gobySilhouette = require("../quest-fish-silhouettes").goby;
const root = path.resolve(__dirname,"../..");
const origin = "http://quest.test";
const html = fs.readFileSync(path.join(root,"quest/index.html"),"utf8")
  .replace(/<script type="module" src="\.\/game\.mjs[^"]*"><\/script>/,"");
assert.doesNotMatch(html,/<script(?! type="importmap")/);

async function openFishing({direction,goldenWater,bait=3,resume,legacy=false,silhouette}) {
  const {createFishing} = await import("./fishing.mjs?v=wallet-reads-v1");
  const {makeFight,simulateFight,MAX_INPUTS} = await import("./river-fight.mjs");
  const dialog = document.querySelector("#fishing-dialog");
  // game.mjs normally wires the shared close button on all dialogs.
  dialog.querySelector(".close").addEventListener("click",()=>dialog.close());
  const log = window.riverOrders = resume?.orders ?? [];
  const sounds = window.riverAudioLog = [];
  let busy=false, rejectNext=false;
  const state = resume?.state ?? {
    level:1, maxLevel:99, xp:0, levelStartXp:0, nextLevelXp:5, capacity:200,
    fish:[], best:null, bait, nextCastAt:0, cast:null, journal:{}, journalReady:true,
    speciesGuide:[{speciesId:"goby",name:"ハゼ",basePrice:1,level:1}],
  };
  window.riverView=()=>structuredClone(state);
  const fishing = createFishing({
    locked:()=>busy, waterAtShore:()=>null,
    audio:{
      prepare(){},stop(){sounds.push("stop");},
      cast(){sounds.push("cast");},entry(){sounds.push("entry");},
      nibble(){sounds.push("nibble");},hit(special){sounds.push(special?"special-hit":"hit");},pull(){sounds.push("pull");},
      fight(state){
        if(!state)return;
        const cue=state.phase==="reel" && state.held?"winding":state.phase;
        if(["winding","dash","rest"].includes(cue) && sounds.at(-1)!==cue)sounds.push(cue);
      },
      play(event,reason){sounds.push(event.type==="miss"?"miss-"+(reason||event.reason):event.type);},
    },
    trade(command) {
      if(busy)throw Error("duplicate trade while locked");
      if(rejectNext){rejectNext=false;return false;}
      log.push(command);
      busy=true;
      setTimeout(()=>{
        const now = Date.now();
        let event;
        if(command.action==="castLine") {
          if(state.cast || !state.bait || ![0,1,2].includes(command.spot))throw Error("unexpected cast");
          state.bait--;
          state.cast={id:"river-session-"+log.length,spot:command.spot,biteAt:now+1300,endsAt:now+2800,direction,goldenWater};
          state.nextCastAt=state.cast.endsAt;
          event={type:"cast"};
        } else if(command.action==="reelLine") {
          const cast=state.cast;
          if(!cast || cast.fight || command.castId!==cast.id)throw Error("stale cast");
          if(!["left","right","timeout"].includes(command.direction))throw Error("invalid reel");
          if(command.direction==="timeout" && now<cast.endsAt)throw Error("early timeout");
          const miss=command.direction==="timeout" || now>cast.endsAt+300?"late":
            now<cast.biteAt?"early":command.direction===cast.direction?"wrong":null;
          if(miss) {
            state.cast=null;
            event={type:"miss",reason:miss};
          } else {
            const fight=makeFight({spot:cast.spot,level:state.level,fishLevel:1,size:.75,roll:n=>Math.floor(n/2)});
            cast.endsAt=now+5000+fight.durationMs;
            cast.fight={...fight,startedAt:now,expiresAt:cast.endsAt};
            if(!legacy)cast.fight.silhouette=silhouette;
            event={type:"hook"};
          }
        } else if(command.action==="landFish"){
          const cast=state.cast;
          if(!cast?.fight || command.castId!==cast.id)throw Error("stale fight");
          const {inputs,elapsedMs}=command;
          if(!command.abandon && (!Number.isSafeInteger(elapsedMs) || elapsedMs<0 ||
            elapsedMs>cast.fight.durationMs || elapsedMs>now-cast.fight.startedAt+300 ||
            !Array.isArray(inputs) || inputs.length>MAX_INPUTS || inputs.length && inputs[0]!==0 ||
            inputs.some((t,i)=>!Number.isSafeInteger(t) || t>elapsedMs || t<(inputs[i-1]??0))))
            throw Error("invalid wind timing");
          const replay=command.abandon?{phase:"miss",reason:"abandon"}:
            simulateFight(cast.fight,inputs,elapsedMs);
          if(!["catch","miss"].includes(replay.phase))throw Error("unfinished fight");
          state.cast=null;
          if(replay.phase==="miss"){
            event={type:"miss",reason:replay.reason};
          } else {
            const fish={id:cast.id,speciesId:"goby",name:"ハゼ",price:1,lengthMm:150,cookRank:"R",cookHp:6};
            state.fish.push(fish);
            state.best=fish;
            state.xp++;
            state.journal.goby={count:state.fish.length,maxLengthMm:fish.lengthMm};
            event={type:"catch",fish,xpGained:1,journalMilestone:state.fish.length===1?{type:"first"}:null};
          }
        } else throw Error("unexpected trade "+command.action);
        window.riverEvent=event;
        busy=false;
        update(command,event);
      },25);
      return true;
    },
  });
  function update(command,event) {
    const fishingView={...structuredClone(state),serverNow:Date.now()};
    // The new controls must ignore fish details from an older server as well.
    if(legacy && fishingView.cast?.fight)
      fishingView.cast.fight.fish={speciesId:"goby",name:"ハゼ",level:1,lengthMm:150};
    fishing.receive({ownerUid:"local",sequence:log.length,balance:0,prices:{},event,fishing:fishingView},command);
    fishing.paint();
  }
  window.rejectNextCast=()=>{rejectNext=true;};
  window.refreshFishing=()=>update(null,null);
  // A confirmed town match closes the dialog and the server refunds an active cast.
  window.interruptCast=async()=>{
    if(busy || !state.cast)throw Error("expected an active cast");
    const closed=new Promise(resolve=>dialog.addEventListener("close",resolve,{once:true}));
    dialog.close();
    await closed;
    state.cast=null;
    state.nextCastAt=0;
    state.bait++;
    update(null,null);
    dialog.showModal();
    fishing.paint();
  };
  window.seaDragonOffer=()=>{
    const encounter={id:state.fish[0].id,phase:"offer",revision:0};
    fishing.receive({ownerUid:"local",sequence:log.length+1,balance:0,prices:{},
      adventure:{hp:19},equipped:{weapon:true,shield:true},leviathan:{lossCount:2,encounter},
      fishing:{...structuredClone(state),serverNow:Date.now()}},null);
    fishing.paint();
  };
  dialog.showModal();
  fishing.paint();
  if(!document.querySelector("#river-creel").disabled)throw Error("empty state must not open the creel");
  update(null,null);
}

async function assertMystery(page,expectedPath=gobySilhouette) {
  const opponent=page.locator("#river-fight .river-opponent");
  assert.ok(await opponent.locator("svg.river-silhouette").isVisible(),"missing mystery silhouette");
  const outline=opponent.locator("svg.river-silhouette path");
  assert.equal(await outline.getAttribute("d"),expectedPath,"wrong hooked fish outline");
  assert.ok(await outline.evaluate(p=>p.getTotalLength()>0),"empty hooked fish outline");
  assert.match(await opponent.innerText(),/？？？/);
  assert.doesNotMatch(await opponent.innerHTML(),/ハゼ|goby|Lv\.|\d\s*cm|<img\b/);
  assert.ok(await opponent.locator("#river-time-left").isVisible());
  assert.ok(await page.locator("#river-trophy").isHidden());
  assert.ok(await page.locator("#catch-result").isHidden());
}

// Share the same hands-on controls with the local Firebase browser suites.
// Release as soon as the fish runs, then wait through the slack line phase.
async function windToLand(page,spot=0,method="touch") {
  const wind=page.locator("#river-wind");
  const touch=method==="touch"?await page.context().newCDPSession(page):null;
  const waitFor=state=>page.waitForFunction(state=>{
    const button=document.querySelector("#river-wind");
    return !button.hidden && !button.disabled && button.dataset.state===state;
  },state,{polling:16});
  try {
    await wind.waitFor();
    assert.ok(await page.locator("#river-fight").isVisible());
    assert.ok(await page.locator("#catch-result").isHidden(),"reward before landing");
    for(let i=0;i<spot+2;i++){
      await waitFor("reel");
      await wind.scrollIntoViewIfNeeded();
      const {x,y,width,height}=await wind.boundingBox(),point={x:x+width/2,y:y+height/2};
      if(touch)await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
      else if(method==="key"){await wind.focus();await page.keyboard.down("Space");}
      else {await page.mouse.move(point.x,point.y);await page.mouse.down();}
      try {
        if(i<=spot)await waitFor("dash");
        else await page.locator("#catch-result").waitFor();
      } finally {
        if(touch)await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
        else if(method==="key")await page.keyboard.up("Space");
        else await page.mouse.up();
      }
      if(i<=spot)await waitFor("rest");
    }
  } finally {if(touch)await touch.detach();}
}

async function repeatCasts(page) {
  const scene=page.locator("#river-scene");
  const cast=page.locator("#cast-line");
  const bait=page.locator("#fishing-dialog [data-bait]");
  await cast.click();
  await page.locator('#river-scene[data-phase="waiting"]').waitFor();
  assert.ok(await page.locator("#river-hook").isEnabled());
  assert.ok(await page.locator("#river-cue").isHidden());
  await page.locator("#catch-result").waitFor();
  assert.match(await page.locator("#catch-title").textContent(),/逃げ/);
  assert.equal(await bait.textContent(),"1");
  assert.ok(await page.locator("#river-trophy").isHidden(),"old trophy after timeout");
  await page.evaluate(()=>window.rejectNextCast());
  await cast.click();
  assert.equal(await page.evaluate(()=>window.riverOrders.length),5,"rejected trade was sent");
  assert.equal(await page.evaluate(()=>window.riverAudioLog.filter(s=>s==="cast").length),2,"rejected cast made a sound");
  await cast.click();
  await page.locator('#river-scene[data-phase="waiting"]').waitFor();
  await page.evaluate(()=>window.interruptCast());
  assert.equal(await bait.textContent(),"1");
  assert.ok(await page.locator("#rod-controls").isHidden(),"stale controls after a match");
  await page.locator('button[data-river-spot="0"]').click();
  await page.locator('#river-scene[data-phase="bite"]').waitFor();
  await scene.click();
  await windToLand(page,0,"mouse");
  assert.equal(await page.locator("#river-count").textContent(),"2");
  assert.equal(await bait.textContent(),"0");
  const orders=await page.evaluate(()=>window.riverOrders);
  assert.deepEqual(orders.map(cmd=>cmd.direction||cmd.action),
    ["castLine","right","landFish","castLine","timeout","castLine","castLine","right","landFish"]);
  assert.equal(orders.at(-1).castId,"river-session-7");
  assert.ok(await cast.isDisabled(),"no bait left");
  console.log("PASS repeat cast, timeout, rejected order, match interruption, recovery");
}

async function earlyHooks(page,mobile,press,direction) {
  const cast=page.locator("#cast-line"),bait=page.locator("#fishing-dialog [data-bait]");
  const count=page.locator("#river-count"),orders=()=>page.evaluate(()=>window.riverOrders);
  async function startCast() {
    await press("#cast-line");
    await page.clock.runFor(25);
    assert.equal(await page.locator("#river-scene").getAttribute("data-phase"),"waiting");
  }
  for(const [i,[target,delay]] of [["#river-hook",700],["#river-scene",1290],["#river-hook",1400]].entries()) {
    await startCast();
    // The second attempt is 10 ms early but reaches the server after the bite.
    await page.clock.fastForward(delay);
    const onCue=delay>=1300;
    assert.equal(await page.locator("#river-cue").isVisible(),onCue);
    const {x,y,width,height}=await page.locator(target).boundingBox();
    const pull=()=>mobile?page.touchscreen.tap(x+width/2,y+height/2):page.mouse.click(x+width/2,y+height/2);
    await pull();
    // Double tap on cue, or repeat an early pull while its reply is pending.
    if(onCue)await page.clock.runFor(60);
    await pull();
    await page.clock.runFor(onCue?300:30);
    assert.ok(await page.locator("#catch-result").isVisible(),"repeated pull must resolve as a miss");
    if(onCue)assert.match(await page.locator("#catch-title").textContent(),/連打/);
    assert.ok(await page.locator("#river-trophy").isHidden());
    assert.ok(await cast.isDisabled(),"cooldown after a miss");
    // Keep pressing the same coordinates through the original bite time.
    for(let n=0;n<8;n++) {
      await page.clock.fastForward(100);
      await pull();
    }
    await page.clock.fastForward(1500);
    const log=await orders();
    assert.equal(log.length,2*(i+1),"only one cast and one reel per bait");
    assert.deepEqual(log.at(-1),{action:"reelLine",castId:"river-session-"+(2*i+1),direction});
    assert.equal(await count.textContent(),"0");
    assert.equal(await bait.textContent(),String(3-i));
    assert.ok(await cast.isEnabled(),"next cast after cooldown");
  }
  await startCast();
  // A single press must still work at the very end of the bite window.
  await page.clock.fastForward(mobile?2750:1400);
  assert.ok(await page.locator("#river-cue").isVisible());
  await press("#river-hook");
  await page.clock.runFor(350);
  assert.equal((await orders()).length,8);
  assert.equal(await count.textContent(),"0","a hook alone cannot award a fish");
  assert.equal(await page.evaluate(()=>window.riverAudioLog.includes("catch")),false,"early or repeated pulls played success");
  await page.clock.resume();
  await windToLand(page,0,mobile?"touch":"mouse");
  assert.equal((await orders()).length,9);
  assert.equal(await count.textContent(),"1","one timely pull after failed attempts");
  assert.equal(await bait.textContent(),"0");
  console.log("PASS early hook, water taps, double pull on cue and recovery",mobile?"touch":"mouse");
}

async function windMisses(page,mobile,press) {
  const wind=page.locator("#river-wind"),fight=page.locator("#river-fight");
  const touch=mobile?await page.context().newCDPSession(page):null;
  const down=async()=>{
    const {x,y,width,height}=await wind.boundingBox(),point={x:x+width/2,y:y+height/2};
    if(touch)await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
    else {await page.mouse.move(point.x,point.y);await page.mouse.down();}
  };
  const up=()=>touch?touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]}):page.mouse.up();
  const tick=async ms=>{
    await page.clock.fastForward(ms);
    await page.clock.runFor(50);
  };
  try {
    for(const [i,scenario] of ["spam","snap","slack","timeout","abandon"].entries()){
      const reason=scenario==="slack"?"spam":scenario;
      await press("#cast-line");
      await page.clock.runFor(30);
      await tick(1370);
      await press("#river-hook");
      await tick(230);
      assert.ok(await fight.isVisible(),"expected a hooked fish");
      await assertMystery(page);
      assert.equal(await wind.getAttribute("data-state"),"reel");
      assert.equal(await page.locator("#river-count").textContent(),"0");
      assert.ok(await page.locator("#catch-result").isHidden());
      if(scenario==="slack"){
        await down();await tick(1500);await up();
        await page.clock.runFor(30);
        assert.equal(await wind.getAttribute("data-state"),"rest");
      }
      if(reason==="spam"){
        for(let n=0;n<3;n++){
          await press("#river-wind");
          await page.clock.runFor(60);
          if(!n && scenario==="spam"){
            assert.equal(await page.locator("#river-hp").getAttribute("aria-valuenow"),"100");
            assert.ok(Number(await page.locator("#river-stress").getAttribute("aria-valuenow"))>0);
          }
        }
      }else if(reason==="snap"){
        await down();
        try {
          await tick(1500);
          assert.equal(await wind.getAttribute("data-state"),"dash");
          assert.ok(Number(await page.locator("#river-hp").getAttribute("aria-valuenow"))<100);
          await tick(1100);
        } finally {await up();}
      }else if(reason==="timeout"){
        await down();await tick(440);await up();
        // A refresh while the same fight is active must never award a fish.
        await page.evaluate(()=>window.refreshFishing());
        await assertMystery(page);
        assert.equal(await page.locator("#river-count").textContent(),"0");
        await tick(10000);
      }else{
        await press("#fishing-dialog .close");
        await page.locator("#fishing-dialog").waitFor({state:"hidden"});
      }
      await page.clock.runFor(100);
      const {event,state,orders}=await page.evaluate(()=>({
        event:window.riverEvent,state:window.riverView(),orders:window.riverOrders,
      }));
      assert.deepEqual(event,{type:"miss",reason});
      assert.equal(orders.length,3*(i+1));
      assert.equal(orders.at(-1).action,"landFish");
      assert.equal(state.cast,null);
      assert.equal(state.bait,4-i);
      assert.equal(state.xp,0);
      assert.deepEqual(state.fish,[]);
      assert.deepEqual(state.journal,{});
      assert.ok(await fight.isHidden());
      if(reason!=="abandon"){
        assert.ok(await page.locator("#catch-result").isVisible());
        assert.ok(await page.locator("#river-trophy").isHidden());
        assert.ok(await page.locator("#catch-image").isHidden());
        assert.doesNotMatch(await page.locator("#catch-result").innerText(),/ハゼ|\d\s*cm/);
        const feedback={spam:/連打/,snap:/糸が切れ/,timeout:/時間切れ/};
        assert.match(await page.locator("#catch-title").innerText(),feedback[reason]);
      }
      await tick(2000);
    }
    assert.equal(await page.evaluate(()=>window.riverAudioLog.includes("catch")),false,"failed fight played success");
  } finally {if(touch)await touch.detach();}
  console.log("PASS wind spam, held through dash, tapping while slack, refresh/timeout, abandon",mobile?"touch":"mouse");
}

async function exercise(browser,width,method) {
  const mobile=width<600;
  const page=await browser.newPage({viewport:{width,height:mobile?750:900},isMobile:mobile,hasTouch:mobile,
    timezoneId:"America/Los_Angeles",
    reducedMotion:width===320?"reduce":"no-preference"});
  page.setDefaultTimeout(7000);
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.on("response",response=>{
    if(response.status()>=400)errors.push(response.status()+" "+response.url());
  });
  try {
    await page.route("**/*",route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin)return route.abort();
      if(url.pathname==="/quest/")return route.fulfill({contentType:"text/html",body:html});
      const file=path.resolve(root,"."+decodeURIComponent(url.pathname));
      if(!file.startsWith(root+path.sep) || !fs.existsSync(file))return route.fulfill({status:404});
      return route.fulfill({path:file,...(file.endsWith(".mjs") && {contentType:"text/javascript"})});
    });
    // An open dialog should follow the town's JST clock even outside Japan.
    const jst=(date,time)=>Date.parse("2026-"+date+"T"+time+"+09:00");
    const start=jst(mobile?"08-31":"02-28","23:59:59");
    await page.clock.install({time:new Date(start-60000)});
    await page.goto(origin+"/quest/");
    await page.clock.pauseAt(new Date(start));
    if(width===320)await page.locator(".river-flow").evaluate(canvas=>{canvas.getContext=()=>null;});
    const direction=method===0 || (method==="spam" && mobile)?"right":"left";
    const legacy=method==="key";
    const generic=await page.locator("svg.river-silhouette path").getAttribute("d");
    assert.ok(gobySilhouette && generic && generic!==gobySilhouette,"expected distinct goby and fallback paths");
    await page.evaluate(openFishing,{direction,goldenWater:method===2,legacy,silhouette:gobySilhouette,
      bait:method==="wind-miss"?5:method==="spam"?4:3});
    const dialog=page.locator("#fishing-dialog");
    const press=selector=>mobile?page.locator(selector).tap():page.locator(selector).click();
    assert.deepEqual(await dialog.locator("[data-river-spot] small").allTextContents(),["食材集め","大物狙い","希少種狙い"]);
    assert.equal(await dialog.locator("[data-reel]").count(),0);
    assert.deepEqual(await dialog.locator("#rod-controls button").evaluateAll(buttons=>buttons.map(b=>b.id)),["river-hook"]);
    if(method==="spam" || method==="wind-miss") {
      if(method==="spam")await earlyHooks(page,mobile,press,direction);
      else await windMisses(page,mobile,press);
      assert.deepEqual(errors,[]);
      return;
    }
    async function fits(label) {
      const overflow=await dialog.evaluate(el=>el.scrollWidth-el.clientWidth);
      assert.ok(overflow<=1,width+"px "+label+" dialog overflow "+overflow);
    }
    const seasonName={spring:"春",summer:"夏",autumn:"秋",winter:"冬"};
    const periodName={morning:"朝",day:"昼",dusk:"夕暮れ",night:"夜"};
    assert.equal(await dialog.locator('[data-river-season],[data-river-period],#river-auto,.river-switch').count(),0);
    assert.equal(await dialog.locator("#river-time").evaluate(el=>el.closest('button,select,[role="button"]')===null),true);
    async function view(season,period) {
      const key=season+"-"+period;
      const img=page.locator('#river-scene[data-scene="'+key+'"] img.river-photo');
      await img.waitFor();
      const src=await img.evaluate(async el=>{
        await el.decode();
        if(!el.naturalWidth || !el.naturalHeight)throw Error("empty river image");
        return el.currentSrc;
      });
      assert.equal(path.basename(new URL(src).pathname),(period==="dusk"?season+"-morning":key)+".webp");
      if(period==="dusk")assert.notEqual(await img.evaluate(el=>getComputedStyle(el).filter),"none");
      assert.equal((await dialog.locator("#river-time").textContent()).trim(),seasonName[season]+"・"+periodName[period]);
      await fits(key);
      return src;
    }
    if(!mobile) {
      const urls=new Set([await view("winter","night")]);
      let now=start;
      async function at(date,time,season,period) {
        const next=jst(date,time);
        // Skip long gaps on the wall clock, then let the real minute timer fire.
        if(next-now>60000) {
          now=next-60000;
          await page.clock.setSystemTime(new Date(now));
        }
        await page.clock.fastForward(next-now);
        now=next;
        urls.add(await view(season,period));
      }
      for(const [date,season] of [["03-01","spring"],["06-01","summer"],["09-01","autumn"],["12-01","winter"]]) {
        await at(date,"00:00:00.020",season,"night");
        await at(date,"04:59:59",season,"night");
        const oldBank=await page.locator("#river-scene .river-photo").elementHandle();
        const oldLight=await oldBank.evaluate(el=>getComputedStyle(el).getPropertyValue("--bank-light"));
        await at(date,"05:00:00.020",season,"morning");
        assert.equal(await oldBank.evaluate(el=>el.style.getPropertyValue("--bank-light")),oldLight,
          "dawn must not apply the new exposure to the outgoing night image");
        await oldBank.dispose();
        await at(date,"09:59:59",season,"morning");
        await at(date,"10:00:00.020",season,"day");
        await at(date,"15:59:59",season,"day");
        await at(date,"16:00:00.020",season,"dusk");
        await at(date,"17:59:59",season,"dusk");
        await at(date,"18:00:00.020",season,"night");
      }
      assert.equal(urls.size,12,"distinct seasonal views");
    } else await view("summer","night");
    assert.equal(await page.evaluate(()=>window.riverOrders.length),0,"changing scenery must not spend bait");
    const castWidth=(await dialog.locator("#cast-line").boundingBox()).width;
    await press(method==="key"?"#cast-line":'button[data-river-spot="'+method+'"]');
    if(method===2){
      // Move over the season boundary during a live golden cast. The bait
      // and the server-issued golden flag belong to the cast, not the scene.
      await page.clock.runFor(100);
      await page.locator('#river-scene[data-golden="true"]').waitFor();
      // Run the cast animation through water entry even across the date change.
      await page.clock.runFor(920);
      await view("autumn","night");
      assert.equal(await page.locator("#river-scene").getAttribute("data-phase"),"waiting");
      assert.equal(await page.locator("#river-scene").getAttribute("data-golden"),"true");
      assert.equal(await page.evaluate(()=>window.riverOrders.length),1);
    }
    await page.clock.resume();
    await page.locator('#river-scene[data-phase="bite"]').waitFor();
    const hook=dialog.locator("#river-hook.is-biting");
    assert.equal(await hook.innerText(),"竿を引く！");
    assert.ok(Math.abs((await hook.boundingBox()).width-castWidth)<1,"single rod button fills the action row");
    if(method==="key"){
      await page.keyboard.press("ArrowLeft");
      await page.keyboard.press("ArrowRight");
      assert.ok(await page.locator("#river-cue").isVisible(),"arrow keys should not pull the rod");
      await hook.press("Space");
    } else await press("#river-hook");
    const spot=method==="key"?0:method;
    await page.locator("#river-fight").waitFor();
    await fits("wind");
    await assertMystery(page,legacy?generic:gobySilhouette);
    const cues=await page.evaluate(()=>window.riverAudioLog);
    assert.deepEqual(cues.filter(s=>["cast","entry","hit","special-hit","pull","catch"].includes(s)),
      ["cast","entry",method===2?"special-hit":"hit","pull"]);
    if(method===1) {
      const resume=await page.evaluate(()=>({state:window.riverView(),orders:window.riverOrders}));
      assert.ok(!Object.hasOwn(resume.state.cast.fight,"fish"));
      assert.equal(resume.state.cast.fight.silhouette,gobySilhouette);
      await page.reload();
      await page.evaluate(openFishing,{direction,resume,silhouette:gobySilhouette});
      await assertMystery(page);
    }
    assert.ok(await page.locator("#rod-controls").isHidden());
    assert.ok(await page.locator("#cast-line").isHidden());
    assert.equal(await page.locator("#river-hp").getAttribute("aria-valuenow"),"100");
    assert.equal(await page.locator("#river-stress").getAttribute("aria-valuenow"),"0");
    for(const id of ["river-hp","river-stress"]){
      const track=await page.locator("#"+id+" .river-track").boundingBox();
      assert.ok(track && track.height>=5 && track.width>60,width+"px "+id+" gauge track is missing or clipped");
    }
    assert.equal(await page.locator("#river-count").textContent(),"0");
    await windToLand(page,spot,mobile?"touch":"key");
    await page.locator("#river-trophy img").evaluate(img=>img.decode());
    assert.ok(await page.locator("#river-fight").isHidden());
    assert.match(await page.locator("#river-trophy").innerText(),/ハゼ.*15 cm/);
    assert.match(await page.locator("#catch-image").getAttribute("src"),/goby\.webp$/);
    assert.match(await page.locator("#catch-title").textContent(),/ハゼ.*15 cm/);
    const sounds=await page.evaluate(()=>window.riverAudioLog);
    if(method===1)assert.ok(!sounds.some(s=>["cast","entry","hit","special-hit"].includes(s)),"reloaded fight replayed cast sounds");
    for(const cue of ["winding","dash","rest"])assert.ok(sounds.includes(cue),"missing sound cue "+cue);
    assert.equal(sounds.filter(s=>s==="catch").length,1,"play success once after confirmed landing");
    const orders=await page.evaluate(()=>window.riverOrders);
    assert.deepEqual(orders.map(row=>row.action),["castLine","reelLine","landFish"]);
    assert.equal(orders[0].spot,spot);
    assert.equal(orders[2].castId,orders[1].castId);
    assert.equal(orders[2].inputs.length,2*(spot+1)+1,"release and resume for each run");
    assert.equal(orders[1].direction,direction==="left"?"right":"left");
    assert.equal(orders[1].castId,"river-session-1");
    await fits("catch");
    if(method==="key")await repeatCasts(page);
    const beforeChoosing=await page.evaluate(()=>window.riverOrders.length);
    await press("#river-again");
    await page.locator('button[data-river-spot="0"]').waitFor();
    await press("#river-creel");
    await page.locator("#river-creel-list").waitFor();
    assert.match(await page.locator("#river-creel-list").textContent(),/ハゼ/);
    await fits("creel");
    assert.equal(await page.evaluate(()=>window.riverOrders.length),beforeChoosing,"choosing a new spot must not cast");
    if(method===2) {
      await page.evaluate(()=>window.seaDragonOffer());
      await page.locator("#leviathan-offer").waitFor();
      await page.locator("#river-scene .river-dragon").waitFor();
      assert.ok(await page.locator("#river-creel-list").isHidden());
      assert.ok(await page.locator("#fishing-dialog .close").isDisabled());
      assert.ok(await page.locator("#leviathan-challenge").isEnabled());
      assert.ok(await page.locator("#leviathan-release").isEnabled());
      await fits("leviathan");
    }
    assert.deepEqual(errors,[]);
    console.log("PASS",width+"px",method==="key"?"12 scenes and keyboard":method?"hold and release":"shallow water");
  } finally {await page.close();}
}

async function run() {
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try {
    await exercise(browser,1280,"spam");
    await exercise(browser,390,"spam");
    await exercise(browser,1280,"wind-miss");
    await exercise(browser,390,"wind-miss");
    await exercise(browser,1280,"key");
    await exercise(browser,320,0);
    await exercise(browser,390,1);
    await exercise(browser,375,2);
  } finally {
    // Chrome on Windows can leave its shutdown promise pending after all pages close.
    await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,6000))]);
  }
}
module.exports={windToLand};
if(require.main===module)run().then(()=>process.exit(0),error=>{console.error(error);process.exit(1);});
