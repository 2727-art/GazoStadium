"use strict";

const assert=require("node:assert/strict");
const {enterTerrainScenario,questView}=require("./qa-quest-shop.cjs");
const corePromise=import("../quest-engine/game-core.mjs");
const directions=[["left",-1,0],["right",1,0],["up",0,-1],["down",0,1]];

// Observe the same sprite frame and camera transform that the player sees.
function observeChests() {
  if(window.qaChestPaint)return;
  window.qaChestPaint={chest:null,frames:0};
  const draw=CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage=function(image,...args) {
    const paint=window.qaChestPaint;
    if(this.canvas.id==="field") {
      if(image instanceof HTMLCanvasElement && image.width===768 && image.height===512 && args.length===2 && args[0]===0 && args[1]===0) {
        paint.chest=null;paint.frames++;
      } else if(image.currentSrc?.includes("/gear/coffer.png") && args.length===8) {
        const point=new DOMPoint(args[4]+16,args[5]+18).matrixTransform(this.getTransform());
        paint.chest={x:point.x,y:point.y,open:args[0]===32,width:this.canvas.width};
      }
    }
    return draw.call(this,image,...args);
  };
}

async function enterChestScenario(page) {
  // Seed 6 has chests on B1/B2 and no chest on B3.
  await page.addInitScript(observeChests);
  await enterTerrainScenario(page,6);
}

async function tapCoffer(page) {
  const canvas=page.locator("#field");
  const pos=await canvas.evaluate(el=>{
    const {x,y}=window.qaChestPaint.chest,box=el.getBoundingClientRect();
    return {x:x*box.width/el.width,y:y*box.height/el.height};
  });
  await canvas.tap({position:pos});
}

async function takeTurn(page,input) {
  const pending=page.waitForResponse(r=>r.url().endsWith("/questShopAction") &&
    r.request().method()==="POST" && r.request().postDataJSON().data?.action==="runTurn");
  const [response]=await Promise.all([pending,input()]);
  const data=await response.json();
  assert.ok(data.result,JSON.stringify(data));
  return data.result;
}

async function checkBoard(page) {
  assert.deepEqual(await page.locator("#destinations [data-place]").evaluateAll(els=>els.map(el=>el.dataset.place).sort()),["down","up"]);
}

async function openChestByHand(page,method="interact") {
  await checkBoard(page);
  const originalViewport=page.viewportSize();
  // Observe the full map at a fixed scale before and after manual discovery.
  await page.setViewportSize({width:1280,height:900});
  const field=page.locator("#field");
  await page.waitForFunction(()=>document.getElementById("field").width===768);
  const before=await page.evaluate(()=>window.qaChestPaint.frames);
  await page.waitForFunction(n=>window.qaChestPaint.frames>n+1,before);
  assert.equal(await page.evaluate(()=>window.qaChestPaint.chest),null,"an undiscovered coffer is not painted");
  assert.equal(await page.locator("#interact").filter({hasText:"宝箱を開ける"}).isVisible(),false);
  const initial=await questView(page),core=await corePromise;
  const game=core.restoreExpedition(core.createGame(),initial.run.snapshot);
  const {x,y}=game.dungeon.chest;
  assert.ok(Math.abs(game.player.x-x)+Math.abs(game.player.y-y)>1,"chest starts beyond reach");
  let route=null;
  for(const [,dx,dy] of directions) {
    if(core.tileAt(game,x+dx,y+dy)!=="floor" || !core.walkTo(game,x+dx,y+dy))continue;
    if(!route || game.path.length<route.length)route=game.path.slice();
  }
  assert.ok(route?.length,"manual route to a tile beside the chest");
  await field.focus();
  const walk=direction=>takeTurn(page,()=>page.keyboard.press("Arrow"+direction[0].toUpperCase()+direction.slice(1)));
  for(const step of route) {
    const expected=core.step(game,step);
    assert.equal(expected?.type,"move");
    const view=await walk(step);
    assert.deepEqual(view.run.snapshot.player,game.player);
  }
  await page.waitForFunction(()=>window.qaChestPaint.chest?.width===768 && !window.qaChestPaint.chest.open);
  const discovered=await questView(page);
  assert.deepEqual(discovered.gear,initial.gear,"approaching reveals the chest without opening it");
  assert.deepEqual(discovered.run.finds,initial.run.finds);
  const facing=directions.find(([,dx,dy])=>game.player.x+dx===x && game.player.y+dy===y)[0];
  if(core.getInteraction(game)?.id!=="chest")await walk(facing);
  await page.locator("#interact").filter({hasText:"宝箱を開ける"}).waitFor();
  const view=await takeTurn(page,()=>method==="sprite"?tapCoffer(page):page.keyboard.press("Enter"));
  assert.equal(view.event?.type,"loot");
  const item=view.gear.find(g=>g.id===view.event.loot.itemId);
  assert.ok(item && view.run.finds.includes(item.id));
  await page.waitForFunction(()=>window.qaChestPaint.chest?.open===true);
  await tapCoffer(page);
  await page.locator("#message").filter({hasText:"この宝箱は空だ。"}).waitFor();
  assert.deepEqual((await questView(page)).run.finds,view.run.finds);
  await page.setViewportSize(originalViewport);
  return {v:view,item};
}

async function checkEmptyFloor(page) {
  const originalViewport=page.viewportSize();
  await page.setViewportSize({width:1280,height:900});
  await page.waitForFunction(()=>document.querySelector("#field").width===768);
  const core=await corePromise;
  for(let i=0;i<2;i++) {
    const {run}=await questView(page),game=core.restoreExpedition(core.createGame(),run.snapshot);
    assert.equal(game.dungeon.chest,null);
    await checkBoard(page);
    const frames=await page.evaluate(()=>window.qaChestPaint.frames);
    await page.waitForFunction(n=>window.qaChestPaint.frames>n+1,frames);
    assert.equal(await page.evaluate(()=>window.qaChestPaint.chest),null,"no sprite on the empty floor");
    if(!i) {
      await page.reload();await page.locator("#location").filter({hasText:"地下"+run.snapshot.floor+"階"}).waitFor();
    }
  }
  await page.setViewportSize(originalViewport);
}
module.exports={enterChestScenario,openChestByHand,checkEmptyFloor};
