"use strict";

// node functions/scripts/qa-quest-diorama.cjs
// Set PLAYWRIGHT_MODULE if Playwright is installed outside this checkout.
// All browser requests are fulfilled from local files. No Firebase or server.
const path = require("node:path");
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = path.resolve(__dirname,"../..");
const origin = "http://quest.test";

async function render(browser,mobile) {
  const page = await browser.newPage({
    viewport:mobile ? {width:390,height:844} : {width:1280,height:900},
    isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?3:2,reducedMotion:"reduce",
  });
  try {
    await page.route("**/*",route=>{
      const url = new URL(route.request().url());
      if(url.origin!==origin)return route.abort();
      if(url.pathname==="/")return route.fulfill({contentType:"text/html",body:
        `<!doctype html><meta name="viewport" content="width=device-width">
        <link rel="stylesheet" href="/quest/quest.css">
        <div class="map-window" style="width:${mobile?360:768}px;margin:30px auto">
          <canvas id="field" width="768" height="512"></canvas><div id="town-stamp-layer"></div>
        </div>`});
      const file = path.resolve(root,"."+decodeURIComponent(url.pathname));
      if(!file.startsWith(root+path.sep))return route.abort();
      return route.fulfill({path:file,...(file.endsWith(".mjs") && {contentType:"text/javascript"})});
    });
    await page.goto(origin+"/");
    await page.evaluate(checkField,mobile);
    console.log("PASS",mobile?"phone":"desktop","rift, statues, fire, stadium, seven fishing spots and hidden chest");
  } finally {await page.close();}
}

async function checkField(mobile) {
  const {createGame,beginExpedition,walkTo,tickPath,step,getFishingWater,TILE} = await import("/quest/game-core.mjs");
  const {loadImages,makeField} = await import("/quest/field.mjs");
  const {createGoddessRift} = await import("/quest/goddess-rift.mjs");
  const {getRiverEvent,isGoldenWater} = await import("/quest/river-event.mjs");
  const check = (ok,why)=>{if(!ok)throw Error((mobile?"phone ":"desktop ")+why);};
  const images = await loadImages("summer",{initialPeriod:"day"});
  check(images.limestone && images.village?.day,"missing 2.5D scenery");
  const canvas = document.getElementById("field");
  const field = makeField(canvas,images,{landmark:createGoddessRift(()=>2)});
  const rect = canvas.getBoundingClientRect(), ctx = canvas.getContext("2d");
  const width = mobile?396:768, height = Math.min(512,Math.round(width*rect.height/rect.width));
  const density = canvas.width/width;
  check(density>1 && canvas.height===height*density,"high resolution backing");
  const game = createGame({seed:6});

  // Observe real artwork in addition to checking the tap targets. Walking to
  // an invisible landmark would otherwise be enough to pass the route tests.
  const drawn = new Set(), drawImage = ctx.drawImage;
  ctx.drawImage = function(image,...args) {
    drawn.add(image);
    return drawImage.call(this,image,...args);
  };
  let cameraX,cameraY;
  function draw(view={}) {
    const {x,y} = game.player;
    cameraX=Math.round(Math.max(0,Math.min(768-width,(x+.5)*TILE-width*.5)));
    cameraY=Math.round(Math.max(0,Math.min(512-height,(y+.86)*TILE-height*.53)));
    drawn.clear();
    field.draw(game,{...game.player,townPeriod:"day",townSeason:"summer",frame:0,flash:0,...view},1200);
  }
  function stand(x,y) {game.player={x,y,facing:"down"};draw();}
  function tap(x,y,type,kind) {
    const px=x-cameraX, py=y-cameraY;
    check(px>=0 && px<width && py>=0 && py<height,type+" outside camera");
    const tile=field.toTile(rect.left+px*rect.width/width,rect.top+py*rect.height/height);
    check(walkTo(game,tile.x,tile.y),type+" unreachable "+JSON.stringify(tile));
    let event;
    while(game.path.length)event=tickPath(game);
    check(event?.type===type && (!kind || event.kind===kind),type+" got "+JSON.stringify(event));
  }
  stand(17,5);
  check(drawn.has(images.village.sanctuary),"missing rift");
  tap(656,48,"goddess");
  stand(11,10);
  check(drawn.has(images.village.hearth),"missing campfire");
  tap(272,349,"campfire"); // Flame tip above the solid fire tile.
  // Exit arrows, one flanking post and the sign beyond the road.
  for(const [x,y] of [[176,486],[211,449],[278,495]]) {
    stand(5,12);
    tap(x,y,"stadium");
  }

  const pair=[{kind:"challenge",name:"星の旅人"},{kind:"harvest",name:"川の旅人"}];
  for(const [kind,col] of [["challenge",13],["harvest",19],["dual",13]]) {
    game.statues=kind==="dual"?[{kind,name:"双冠の旅人"}]:pair;
    stand(15,10);
    check(drawn.has(images.village["statue-"+kind]),"missing statue "+kind);
    if(kind==="dual")check(!drawn.has(images.village["statue-harvest"]),"stale second statue");
    tap((col+.5)*TILE,346,"statue",kind);
    stand(15,10);
    tap((col+.5)*TILE+28,384,"statue",kind);
  }
  game.statues=[];
  stand(15,10);
  check(!drawn.has(images.village["statue-dual"]),"expired statue");

  // Use the real schedule. Verify the highlight and the exact water faced by
  // the angler, since tapping the adjacent bank can also open the fishing UI.
  const events=new Map(), start=Date.parse("2026-12-01T00:00:00+09:00");
  for(let t=start;t<start+60*86400000 && events.size<7;t+=300000) {
    const e=getRiverEvent(t);
    if(e)events.set(e.water.x+","+e.water.y,e);
  }
  check(events.size===7,"incomplete river schedule");
  await images.village.request("night","winter");
  check(images.village.view("night","winter"),"missing winter night");
  for(const event of events.values()) {
    const {water,startsAt,endsAt}=event;
    stand(5,10);
    const sample=()=>ctx.getImageData((water.x*TILE-cameraX)*density,(water.y*TILE-cameraY)*density,
      TILE*density,TILE*density).data;
    const view={townPeriod:"night",townSeason:"winter"};
    draw({...view,riverEvent:getRiverEvent(endsAt)});
    const idle=sample();
    draw({...view,riverEvent:event});
    check(sample().some((value,i)=>Math.abs(value-idle[i])>64),"missing golden ripple "+JSON.stringify(water));
    tap((water.x+.5)*TILE,(water.y+.5)*TILE+5,"fishing");
    check(isGoldenWater(getFishingWater(game.player),startsAt),"wrong casting direction "+JSON.stringify(water));
  }

  // Seed 6 places a coffer beside the sixth southward step on B1.
  beginExpedition(game,6);
  game.stepsToEncounter=100;
  for(let i=0;i<=6;i++) {
    if(i)step(game,"down");
    draw();
    check(drawn.has(images.coffer)===(i===6),"coffer visibility after "+i+" steps");
  }
  tap(12.5*TILE,9.5*TILE,"loot");
  check(game.dungeon.chest.opened,"coffer did not open");
}

async function run() {
  const browser = await chromium.launch({channel:"chrome",headless:true});
  try {await render(browser,false);await render(browser,true);}
  finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
