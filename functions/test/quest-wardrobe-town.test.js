"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {publicOutfit}=require("../quest-lobby");
const {equippedLook,readTownLook,legacyHand}=require("../../quest/wardrobe-look.mjs");
const {copyableOutfit}=require("../../quest/town-outfit.mjs");
const {WardrobeActor}=require("../../quest/wardrobe-actors.mjs");
const {WARDROBE_GEARS}=require("../quest-engine/gear-catalog.mjs");

test("town appearance publishes equipped designs and valid unlocked skins only",()=>{
  const gear=[
    {id:"private-sword",gearId:"dawn-brand",level:3,abilities:[{id:"crit",value:9}]},
    {id:"private-shield",gearId:"wood-shield",level:1},
    {id:"private-head",gearId:"head-king",level:0},
    {id:"private-legs",gearId:"legs-ghost",level:0},
    {id:"private-spare",gearId:"arms-gold",level:0},
  ];
  const equipped={weapon:gear[0].id,shield:gear[1].id,head:gear[2].id,legs:gear[3].id};
  const wardrobe={unlocked:["weapon-blood","head-frost","body-dragon","legs-beast"],
    skins:{weapon:"weapon-blood",head:"head-frost",body:"body-dragon",arms:"arms-asura",legs:"head-frost"},
    hideHead:true,effects:false,styles:[{skins:{legs:"legs-beast"}}]};
  const raw={gear,equipped,wardrobe};
  const wire=publicOutfit({get:key=>raw[key]});
  assert.doesNotMatch(wire,/private|crit|legs-beast|arms-asura|arms-gold/);
  const look=readTownLook(wire);
  assert.equal(look.weapon,"weapon-blood");
  assert.equal(look.worn.weapon,"dawn-brand");
  assert.equal(look.weaponLevel,0);
  assert.equal(look.levels.weapon,3);
  assert.equal(look.shieldLevel,1);
  assert.equal(look.head,"head-frost");
  assert.equal(look.legs,"legs-ghost");
  assert.equal(look.body,"body-dragon");
  assert.equal(look.hideHead,true);
  assert.equal(look.effects,false);
  assert.equal(legacyHand(look.shield),"wood");
  assert.equal(legacyHand(look.weapon),"iron");
  const loadout=Object.fromEntries(Object.entries(equipped).map(([s,id])=>[s,gear.find(g=>g.id===id)]));
  assert.deepEqual(equippedLook(loadout,{...wardrobe,skins:look.skins}),look);
  assert.equal(publicOutfit({get:()=>undefined}),null);
  for(const bad of [null,"bad","{}",wire.replace("head-frost","weapon-frost")])assert.equal(readTownLook(bad),null);
});

test("copying respects hidden headgear, viewer unlocks, effects and unrelated overrides",()=>{
  const peer=equippedLook({weapon:{gearId:"weapon-blood"},legs:{gearId:"legs-wind"}},
    {skins:{head:"head-king",body:"body-dragon"},hideHead:true,effects:true});
  const own={skins:{arms:"arms-asura"},unlocked:["head-king","arms-asura","legs-wind"],hideHead:false,effects:false};
  const {changed,order}=copyableOutfit(peer,own);
  assert.deepEqual(changed,["legs"]);
  assert.deepEqual(order,{action:"setWardrobe",skins:{arms:"arms-asura",legs:"legs-wind"},hideHead:false,effects:false});
  assert.equal(copyableOutfit(peer,{...own,skins:order.skins}),null);
  assert.deepEqual(own.skins,{arms:"arms-asura"});
});

function context() {
  const c={saves:0,layers:[],globalAlpha:1,save(){this.saves++;},restore(){this.saves--;},
    clearRect(){this.layers=[];},translate(){},scale(){},
    fillRect(x,y,w,h){assert.ok([x,y,w,h].every(Number.isInteger));assert.ok(this.fillStyle);},
    drawImage(sheet){this.layers.push(sheet.name ?? "composite");}};
  return c;
}

test("all wardrobe sprites can face four ways during either stride for both travelers",()=>{
  for(const design of WARDROBE_GEARS)for(const avatar of ["hero","heroine"])
    for(const facing of ["down","left","right","up"])for(const frame of [0,1,2]){
      const ctx=context();
      WardrobeActor.draw(ctx,{avatar,facing,frame,[design.slot]:design.style,effects:true,t:1.23},
        {grades:{},traveler:{}});
      assert.equal(ctx.saves,0);
    }
});

test("preview keeps legacy and upgraded hand layers when mixing new clothes with starter gear and relics",async t=>{
  const {paintAvatarPreview}=await import("../../quest/field.mjs");
  const original=globalThis.document;
  const makeCanvas=()=>{const ctx=context();return {width:192,height:208,getContext:()=>ctx};};
  globalThis.document={createElement:makeCanvas};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  const images=Object.fromEntries(["traveler","grade-travelers","smithy-shields","shield-finishes","blade-wood",
    "weapons","sword-finishes","shields","doll-liberator-sword-walk","doll-liberator-shield-walk"].map(name=>[name,{name}]));
  const canvas=makeCanvas(),ctx=canvas.getContext();
  const show=outfit=>{paintAvatarPreview(canvas,images,{head:"head-king",...outfit});return ctx.layers;};
  assert.deepEqual(show({weapon:"wood-sword",shield:"iron-shield",shieldLevel:3}),
    ["composite","smithy-shields","shield-finishes","blade-wood"]);
  assert.deepEqual(show({grade:3,weapon:"dawn-brand",weaponLevel:2,shield:"shield-fudo"}),
    ["composite","weapons","sword-finishes"]);
  assert.deepEqual(show({weapon:"weapon-blood",shield:"pearl-shield"}),["composite","shields"]);
  assert.deepEqual(show({grade:5,hideHead:true,weapon:"doll-liberator-sword",shield:"doll-liberator-shield"}),
    ["composite","doll-liberator-shield-walk","doll-liberator-sword-walk"]);
});
