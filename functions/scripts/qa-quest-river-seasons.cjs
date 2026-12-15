"use strict";

// node functions/scripts/qa-quest-river-seasons.cjs
// Serve only local files to Chrome. The dialog uses the real client with a
// deterministic trade stub so no account, bait or network service is needed.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = path.resolve(__dirname,"../..");
const origin = "http://quest.test";
const html = fs.readFileSync(path.join(root,"quest/index.html"),"utf8")
  .replace(/<script type="module" src="\.\/game\.mjs[^"]*"><\/script>/,"");
assert.doesNotMatch(html,/<script(?! type="importmap")/);

async function openFishing({direction,goldenWater,bait=3}) {
  const {createFishing} = await import("./fishing.mjs?v=wallet-reads-v1");
  const dialog = document.querySelector("#fishing-dialog");
  const log = window.riverOrders = [];
  let busy=false, rejectNext=false;
  const state = {
    level:1, maxLevel:99, xp:0, levelStartXp:0, nextLevelXp:5, capacity:200,
    fish:[], best:null, bait, nextCastAt:0, cast:null, journal:{}, journalReady:true,
    speciesGuide:[{speciesId:"goby",name:"ハゼ",basePrice:1,level:1}],
  };
  const fishing = createFishing({
    locked:()=>busy, waterAtShore:()=>null,
    audio:{prepare(){},play(){},stop(){}},
    trade(command) {
      if(busy)throw Error("duplicate trade while locked");
      if(rejectNext){rejectNext=false;return false;}
      log.push(command);
      busy=true;
      setTimeout(()=>{
        const now = Date.now();
        let event;
        if(command.action==="castLine") {
          if(state.cast || !state.bait)throw Error("unexpected cast");
          state.bait--;
          state.cast={id:"river-session-"+log.length,biteAt:now+1300,endsAt:now+2800,direction,goldenWater};
          state.nextCastAt=state.cast.endsAt;
          event={type:"cast"};
        } else if(command.action==="reelLine") {
          const cast=state.cast;
          if(!cast || command.castId!==cast.id)throw Error("stale cast");
          state.cast=null;
          if(!["left","right","timeout"].includes(command.direction))throw Error("invalid reel");
          if(command.direction==="timeout" && now<cast.endsAt)throw Error("early timeout");
          const miss=command.direction==="timeout" || now>cast.endsAt+300?"late":
            now<cast.biteAt?"early":command.direction===cast.direction?"wrong":null;
          if(miss) {
            event={type:"miss",reason:miss};
          } else {
            const fish={id:cast.id,speciesId:"goby",name:"ハゼ",price:1,lengthMm:150,cookRank:"R",cookHp:6};
            state.fish.push(fish);
            state.best=fish;
            state.xp++;
            state.journal.goby={count:state.fish.length,maxLengthMm:fish.lengthMm};
            event={type:"catch",fish,xpGained:1,journalMilestone:state.fish.length===1?{type:"first"}:null};
          }
        } else throw Error("unexpected trade "+command.action);
        busy=false;
        update(command,event);
      },25);
      return true;
    },
  });
  function update(command,event) {
    fishing.receive({ownerUid:"local",sequence:log.length,balance:0,prices:{},event,
      fishing:{...structuredClone(state),serverNow:Date.now()}},command);
    fishing.paint();
  }
  window.rejectNextCast=()=>{rejectNext=true;};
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
  assert.equal(await page.evaluate(()=>window.riverOrders.length),4,"rejected trade was sent");
  await cast.click();
  await page.locator('#river-scene[data-phase="waiting"]').waitFor();
  await page.evaluate(()=>window.interruptCast());
  assert.equal(await bait.textContent(),"1");
  assert.ok(await page.locator("#rod-controls").isHidden(),"stale controls after a match");
  await page.locator('button[data-river-spot="0"]').click();
  await page.locator('#river-scene[data-phase="bite"]').waitFor();
  await scene.click();
  await page.locator("#catch-result").waitFor();
  assert.equal(await page.locator("#river-count").textContent(),"2");
  assert.equal(await bait.textContent(),"0");
  const orders=await page.evaluate(()=>window.riverOrders);
  assert.deepEqual(orders.map(cmd=>cmd.direction||cmd.action),["castLine","right","castLine","timeout","castLine","castLine","right"]);
  assert.equal(orders.at(-1).castId,"river-session-6");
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
  assert.equal(await count.textContent(),"1","one timely pull after failed attempts");
  assert.equal(await bait.textContent(),"0");
  console.log("PASS early hook, water taps, double pull on cue and recovery",mobile?"touch":"mouse");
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
    await page.evaluate(openFishing,{direction,goldenWater:method===2,bait:method==="spam"?4:3});
    const dialog=page.locator("#fishing-dialog");
    const press=selector=>mobile?page.locator(selector).tap():page.locator(selector).click();
    assert.equal(await dialog.locator("[data-reel]").count(),0);
    assert.deepEqual(await dialog.locator("#rod-controls button").evaluateAll(buttons=>buttons.map(b=>b.id)),["river-hook"]);
    if(method==="spam") {
      await earlyHooks(page,mobile,press,direction);
      assert.deepEqual(errors,[]);
      return;
    }
    async function fits(label) {
      const overflow=await dialog.evaluate(el=>el.scrollWidth-el.clientWidth);
      assert.ok(overflow<=1,width+"px "+label+" dialog overflow "+overflow);
    }
    const seasonName={spring:"春",summer:"夏",autumn:"秋",winter:"冬"};
    const periodName={morning:"朝",day:"昼",night:"夜"};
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
      assert.equal(path.basename(new URL(src).pathname),key+".webp");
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
        await at(date,"05:00:00.020",season,"morning");
        await at(date,"09:59:59",season,"morning");
        await at(date,"10:00:00.020",season,"day");
        await at(date,"17:59:59",season,"day");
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
      await page.clock.fastForward(920);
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
    if(method===1||method===2) {
      const touch=await page.context().newCDPSession(page);
      for(const end of [...Array(method).fill('#river-wind[data-state="dash"]'),"#catch-result"]) {
        const wind=page.locator('#river-wind[data-state="reel"]');
        await wind.scrollIntoViewIfNeeded();
        const {x,y,width:w,height:h}=await wind.boundingBox();
        await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:x+w/2,y:y+h/2}]});
        try {await page.locator(end).waitFor();}
        finally {await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});}
      }
      await touch.detach();
    }
    await page.locator("#catch-result").waitFor();
    await page.locator("#river-trophy img").evaluate(img=>img.decode());
    assert.match(await page.locator("#catch-title").textContent(),/ハゼ.*15 cm/);
    const orders=await page.evaluate(()=>window.riverOrders);
    assert.deepEqual(orders.map(row=>row.action),["castLine","reelLine"]);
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
    await exercise(browser,1280,"key");
    await exercise(browser,320,0);
    await exercise(browser,390,1);
    await exercise(browser,375,2);
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
