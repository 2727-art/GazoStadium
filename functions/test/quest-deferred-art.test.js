"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const field=import("../../quest/field.mjs");

function canvas() {
  const layers=[];
  const context={clearRect(){layers.length=0;},fillRect(){},drawImage(image){layers.push(image.name);}};
  return {width:60,height:60,layers,getContext:()=>context};
}

test("default town skips advanced artwork; portraits share loads and a late layer cannot overwrite a newer outfit",async t=>{
  const {loadImages,paintPortrait}=await field;
  const requested=[];
  const gate=Promise.withResolvers();
  let waitForDecode=false;
  class ImageFixture {
    set src(url){this.name=url.pathname.split("/").pop().split(".")[0];requested.push(this.name);}
    async decode(){if(waitForDecode)await gate.promise;}
  }
  const oldImage=globalThis.Image;
  globalThis.Image=ImageFixture;
  t.after(()=>{if(oldImage)globalThis.Image=oldImage;else delete globalThis.Image;});
  const images=await loadImages("winter");
  const sheetNames=["grade-travelers","sword-finishes","shield-finishes","weapons","shields"];
  for(const sheet of [...sheetNames,"companions","rare-companions","leviathan"])assert.ok(!requested.includes(sheet));
  const stable=canvas(),changed=canvas();
  paintPortrait(stable,images,"wood","hero","wood");
  assert.deepEqual(stable.layers,["hero-wood","blade-wood"]);
  waitForDecode=true;
  const upgraded={grade:3,weaponLevel:2,shieldLevel:1};
  for(const row of [stable,changed])paintPortrait(row,images,"sun-disc","heroine","star-ring",upgraded);
  for(const sheet of sheetNames)assert.equal(requested.filter(s=>s===sheet).length,1);
  assert.deepEqual(stable.layers,["traveler"]);
  paintPortrait(changed,images,"wood","hero","wood");
  gate.resolve();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(stable.layers,["grade-travelers","shields","shield-finishes","weapons","sword-finishes"]);
  assert.deepEqual(changed.layers,["hero-wood","blade-wood"]);
});

test("a failed optional sheet leaves the base sprite playable and retries on subsequent demand",async t=>{
  const {loadImages,paintPortrait}=await field;
  let available=false,requests=0,elapsed=0;
  class ImageFixture {
    set src(url){this.name=url.pathname.split("/").pop().split(".")[0];if(this.name==="grade-travelers")requests++;}
    async decode(){if(this.name==="grade-travelers" && !available)throw Error("offline");}
  }
  const oldImage=globalThis.Image;
  globalThis.Image=ImageFixture;
  t.after(()=>{if(oldImage)globalThis.Image=oldImage;else delete globalThis.Image;});
  t.mock.method(performance,"now",()=>elapsed);
  const images=await loadImages(),portrait=canvas();
  t.mock.timers.enable({apis:["setTimeout"]});
  const draw=()=>paintPortrait(portrait,images,null,"hero",null,{grade:4});
  draw();
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  await settle();
  t.mock.timers.tick(250);await settle();
  assert.equal(requests,2);
  draw();assert.deepEqual(portrait.layers,["traveler"]);assert.equal(requests,2);
  available=true;elapsed+=31000;
  draw();await settle();
  assert.deepEqual(portrait.layers,["grade-travelers"]);
  assert.equal(requests,3);
});
