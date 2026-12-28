"use strict";

const assert=require("node:assert/strict");
const {enterTerrainScenario,questView,actionView}=require("./qa-quest-shop.cjs");
const corePromise=import("../quest-engine/game-core.mjs");
const directions=[["left",-1,0],["right",1,0],["up",0,-1],["down",0,1]];

// Observe the same sprite frame and camera transform that the player sees.
function observeChests() {
  if(window.qaChestPaint)return;
  window.qaChestPaint={chest:null,frames:0};
  // The 2.5D cave draws on its own canvas. Without WebGL 2 the flat field stays.
  const context=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(kind,...args) {return kind==="webgl2"?null:context.call(this,kind,...args);};
  const draw=CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage=function(image,...args) {
    const paint=window.qaChestPaint;
    if(this.canvas.id==="field") {
      if(image instanceof HTMLCanvasElement && args.length===2 && args[0]===0 && args[1]===0) {
        paint.camera=this.getTransform();
        paint.fullWidth=image.width*paint.camera.a===this.canvas.width;
        paint.chest=null;paint.frames++;
      } else if(image.currentSrc?.includes("/gear/coffer.png") && args.length===8) {
        const point=new DOMPoint(args[4]+16,args[5]+18).matrixTransform(this.getTransform());
        paint.chest={x:point.x,y:point.y,open:args[0]===32};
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

async function tapField(page,tile) {
  const canvas=page.locator("#field");
  const pos=await canvas.evaluate((el,tile)=>{
    const paint=window.qaChestPaint,box=el.getBoundingClientRect();
    const {x,y}=tile?new DOMPoint(tile.x,tile.y).matrixTransform(paint.camera):paint.chest;
    return {x:x*box.width/el.width,y:y*box.height/el.height};
  },tile);
  await canvas.tap({position:pos});
}

async function takeTurn(page,input) {
  const pending=page.waitForResponse(r=>r.url().endsWith("/questShopAction") &&
    r.request().method()==="POST" && r.request().postDataJSON().data?.action==="runTurn");
  const [response]=await Promise.all([pending,input()]);
  return actionView(response);
}

async function checkBoard(page) {
  assert.deepEqual(await page.locator("#destinations [data-place]").evaluateAll(els=>els.map(el=>el.dataset.place).sort()),["down","up"]);
}

async function openChestByHand(page,method="interact") {
  await checkBoard(page);
  const originalViewport=page.viewportSize();
  // The field can use a double-resolution backing canvas. Use the drawn camera.
  await page.setViewportSize({width:1280,height:900});
  const before=await page.evaluate(()=>window.qaChestPaint.frames);
  await page.waitForFunction(n=>window.qaChestPaint.fullWidth && window.qaChestPaint.frames>n+1,before);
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
  // Manual steps are saved together on discovery, not once for every arrow key.
  for(const step of route) {
    const expected=core.step(game,step);
    assert.equal(expected?.type,"move");
    if(expected.discoveredChest)break;
  }
  assert.ok(core.visibleDungeonChest(game));
  const tile={x:(game.player.x+.5)*core.TILE,y:(game.player.y+.5)*core.TILE};
  const discovered=await takeTurn(page,()=>tapField(page,tile));
  assert.ok(discovered.event?.discoveredChest);
  assert.deepEqual(discovered.run.snapshot.player,game.player);
  await page.waitForFunction(()=>window.qaChestPaint.chest?.open===false);
  assert.deepEqual(discovered.gear,initial.gear,"approaching reveals the chest without opening it");
  assert.deepEqual(discovered.run.finds,initial.run.finds);
  await page.locator("#interact").filter({hasText:"宝箱を開ける"}).waitFor();
  const view=await takeTurn(page,()=>method==="sprite"?tapField(page):page.keyboard.press("Enter"));
  assert.equal(view.event?.type,"loot");
  const item=view.gear.find(g=>g.id===view.event.loot.itemId);
  assert.ok(item && view.run.finds.includes(item.id));
  await page.waitForFunction(()=>window.qaChestPaint.chest?.open===true);
  await tapField(page);
  await page.locator("#message").filter({hasText:"この宝箱は空だ。"}).waitFor();
  assert.deepEqual((await questView(page)).run.finds,view.run.finds);
  await page.setViewportSize(originalViewport);
  return {v:view,item};
}

async function checkEmptyFloor(page) {
  const originalViewport=page.viewportSize();
  await page.setViewportSize({width:1280,height:900});
  const core=await corePromise;
  for(let i=0;i<2;i++) {
    const {run}=await questView(page),game=core.restoreExpedition(core.createGame(),run.snapshot);
    assert.equal(game.dungeon.chest,null);
    await checkBoard(page);
    const frames=await page.evaluate(()=>window.qaChestPaint.frames);
    await page.waitForFunction(n=>window.qaChestPaint.fullWidth && window.qaChestPaint.frames>n+1,frames);
    assert.equal(await page.evaluate(()=>window.qaChestPaint.chest),null,"no sprite on the empty floor");
    if(!i) {
      await page.reload();await page.locator("#location").filter({hasText:"地下"+run.snapshot.floor+"階"}).waitFor();
    }
  }
  await page.setViewportSize(originalViewport);
}
module.exports={enterChestScenario,openChestByHand,checkEmptyFloor};
