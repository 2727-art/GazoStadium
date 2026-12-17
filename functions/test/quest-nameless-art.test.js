"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {namelessArt}=require("../quest-nameless-art");
const {makeNamelessGear,applyNamelessSet}=require("../quest-nameless-effects");
const {showGear,storedGear}=require("../quest-nameless");
const {GEAR_SLOTS}=require("../quest-engine/gear-catalog.mjs");
const {publicOutfit}=require("../quest-lobby");
const {equippedLook,readTownLook,legacyHand}=require("../../quest/wardrobe-look.mjs");
const {choices}=require("../../quest/wardrobe-state.mjs");
const {WardrobeActor}=require("../../quest/wardrobe-actors.mjs");
const {copyableOutfit}=require("../../quest/town-outfit.mjs");
const assets=path.resolve(__dirname,"../../quest/assets/relics");

function traveler(levels,wardrobe={}) {
  const worn=Object.fromEntries(levels.map((level,i)=>[GEAR_SLOTS[i],makeNamelessGear(GEAR_SLOTS[i],level)]));
  const inventory=Object.values(applyNamelessSet(worn));
  const raw={gear:storedGear(inventory),equipped:Object.fromEntries(Object.entries(worn).map(([s,g])=>[s,g.id])),wardrobe};
  const own=Object.fromEntries(showGear(inventory).map((g,i)=>[GEAR_SLOTS[i],g]));
  const outfit=publicOutfit({get:key=>raw[key]});
  assert.ok(outfit.length<=1024);
  assert.doesNotMatch(outfit,/abilities|invitation|inscription|judgment|rings|shards|icon|cost/);
  const look=readTownLook(outfit);
  assert.deepEqual(look,equippedLook(own,wardrobe));
  return look;
}

test("only the earned finish is issued per piece, and no unused art is preloaded",()=>{
  const ids=new Set();
  function asset(id) {
    assert.match(id,/^[0-9a-f]{32}$/);
    const file=fs.readFileSync(path.join(assets,id+".webp"));
    assert.equal(file.toString("ascii",8,12),"WEBP");
    assert.ok(!ids.has(id));
    ids.add(id);
  }
  for(const slot of GEAR_SLOTS) {
    for(const band of [[0,1,2],[3,4],[5,6,7],[8,9],[10]]) {
      const current=namelessArt(slot,band[0]);
      asset(current.look);
      asset(current.icon.split("/").at(-1).split(".")[0]);
      for(const n of band)assert.deepEqual(namelessArt(slot,n),current);
    }
    for(const level of [null,-1,1.2,11,"9"])assert.deepEqual(namelessArt(slot,level),{});
    const view={gear:[],wardrobe:{unlocked:[]}};
    assert.ok(choices(view,slot,false).every(x=>x.gearId!==slot+"-nameless"));
    assert.ok(choices(view,slot,true).every(x=>x.gearId!==slot+"-nameless"));
  }
  for(const n of [5,8,10])asset(traveler(Array(6).fill(n)).art.head.slice(32));
  assert.equal(ids.size,63);
});

test("town wear, earned effects, skin overrides and legacy hands agree with a hydrated local loadout",()=>{
  const mixed=traveler([10,9,10,8,5,7]);
  assert.equal(mixed.levels.weapon,10);
  assert.equal(mixed.art.head.slice(32),traveler(Array(6).fill(5)).art.head.slice(32));
  assert.equal(mixed.weaponLevel,0);
  assert.equal(mixed.shieldLevel,0);
  assert.equal(legacyHand(mixed.weapon),"iron");
  assert.equal(legacyHand(mixed.shield),"iron");
  assert.equal(copyableOutfit(mixed,{unlocked:[],skins:{}}),null);
  assert.equal(traveler([10]).glow,undefined);
  assert.equal(traveler([5,5]).glow,1);
  assert.equal(traveler([5,5,5,5]).glow,2);
  assert.equal(traveler([10,10,10,10,10,4]).art.head.length,32);
  assert.equal(traveler([10,10,10,10,10]).art.head.length,32);
  const hidden=traveler(Array(6).fill(10),{hideHead:true});
  assert.equal(hidden.art.head,undefined);
  const styled=traveler(Array(6).fill(10),{skins:{body:"body-holy"},unlocked:["body-holy"]});
  assert.equal(styled.art.body,undefined);
  assert.equal(styled.art.head.length,32);
  assert.equal(readTownLook(mixed.outfit.replace(mixed.art.arms,"../arbitrary")),null);
  assert.equal(readTownLook(mixed.outfit.replace("weapon-nameless","wood-sword")),null);
});

test("both travelers composite the correct camera row, step and individual equipment textures",()=>{
  for(const avatar of ["hero","heroine"])for(const [index,facing] of ["down","left","right","up"].entries())
    for(const frame of [0,1,2]) {
      const layers=Object.fromEntries(GEAR_SLOTS.map(slot=>[slot,{slot,width:576,height:1664}]));
      layers.aura={slot:"aura",width:192,height:832};
      const seen=new Set();
      const ctx={save(){},restore(){},translate(){},scale(){},drawImage(sheet,x,y,width,height){
        assert.equal(width,192);
        assert.equal(height,208);
        const aura=sheet===layers.aura;
        assert.equal(x,aura?0:frame*192);
        assert.equal(y,(index+(avatar==="heroine"&&!aura?4:0))*208);
        assert.ok(!seen.has(sheet.slot));
        seen.add(sheet.slot);
      }};
      WardrobeActor.draw(ctx,{facing,avatar,frame,effects:false},{layers});
      assert.deepEqual(seen,new Set([...GEAR_SLOTS,"aura"]));
    }
});
