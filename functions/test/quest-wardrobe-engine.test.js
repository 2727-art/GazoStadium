"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const core=require("../quest-engine/game-core.mjs");
const battle=require("../quest-engine/dungeon-battle.mjs");
const goddess=require("../quest-engine/goddess-combat.mjs");
const {GEAR_SLOTS,GEAR_CATALOG,LOOT_GEARS,WARDROBE_GEARS,gearPower,gearUpgradeCost,gearDropRates,
  rollGearAbilities,validGearAbilities,abilityText}=require("../quest-engine/gear-catalog.mjs");

const dice=(...values)=>()=>values.shift() ?? 99;
const gear=(gearId,ops={})=>({id:"item-"+gearId,gearId,level:0,abilities:Object.entries(ops).map(([id,value])=>({id,value}))});
function equipment(...items) {
  const kit={weapon:gear("weapon-holy"),shield:gear("shield-holy")};
  for(const item of items)kit[GEAR_CATALOG[item.gearId].slot]=item;
  return kit;
}
function fight(...items) {
  const game=core.createGame();
  core.setGearLoadout(game,equipment(...items));
  game.hp=core.maxHp(game);
  core.beginExpedition(game,1);
  game.battle={...battle.createEncounter(1,()=>0),hp:500,maxHp:500,attack:8};
  return game;
}
const turn=(game,action,...values)=>battle.battleTurn(game,action,dice(...values));
const hpAfter=game=>core.maxHp(game)-game.hp;

test("six slots contain eight series and ten distinct unforgeable unique designs",()=>{
  assert.equal(LOOT_GEARS.length,16);
  assert.equal(new Set(WARDROBE_GEARS.map(d=>d.id)).size,58);
  assert.equal(WARDROBE_GEARS.filter(d=>d.unique).length,10);
  for(const slot of GEAR_SLOTS) {
    const designs=WARDROBE_GEARS.filter(d=>d.slot===slot);
    assert.equal(designs.filter(d=>!d.unique).length,8);
    for(const design of designs) {
      assert.equal(design.id,slot+"-"+design.style);
      assert.equal(design.origin,"wardrobe");
      assert.equal(Boolean(design.description),design.unique);
      assert.equal(gearUpgradeCost(design.id,0),null);
      assert.equal(gearPower(design.id,3),design.base);
    }
  }
});

test("new rolls leave shallow finds alone, use every style and replay the same reward in both engines",()=>{
  const client=require("../../quest/game-core.mjs");
  const seen=new Set();
  for(const [floor,lr,op,maxOps] of [[19,9,25,3],[20,10,35,3],[50,12,50,3],[80,15,65,4],
    [100,18,80,4],[150,20,90,5],[200,25,100,5],[300,30,100,6]]) {
    assert.deepEqual(gearDropRates(floor),{lr,op,maxOps});
    let added=0,classic=0,unique=0;
    for(let seed=0;seed<5000;seed++) {
      const reward=core.gearDrop(seed,floor,"chest");
      const design=GEAR_CATALOG[reward.gearId];
      if(design.origin!=="wardrobe") {
        if(design.rank==="LR")classic++;
        continue;
      }
      assert.ok(floor>=20);
      assert.deepEqual(client.gearDrop(seed,floor,"chest"),reward);
      seen.add(design.id);
      added++;
      const abilities=reward.abilities ?? [];
      assert.ok(validGearAbilities(design.id,abilities,floor));
      if(design.unique) {
        unique++;
        assert.ok(abilities.length===1 || abilities.length===2);
      } else {
        assert.ok((!abilities.length && op<100) || (abilities.length>=3 && abilities.length<=maxOps));
      }
      assert.equal(new Set(abilities.map(a=>a.id)).size,abilities.length);
      for(const ability of abilities)assert.ok(abilityText(ability).length);
    }
    assert.ok(Math.abs(classic-450)<100);
    assert.ok(Math.abs(added-(lr-9)*50)<100);
    assert.ok(Math.abs(unique-.15*added)<60);
  }
  assert.equal(seen.size,58);
});

test("roll gates, depth-exclusive options and per-slot ranges are checked when loading a find",()=>{
  const first=(value)=>{let next=value;return n=>{const r=next;next=undefined;return r ?? n-1;};};
  for(const floor of [20,49,50,79,80,99,100,149,150,199,200,299,300]) {
    const {op,maxOps}=gearDropRates(floor);
    const gearId="arms-frost";
    if(op<100)assert.deepEqual(rollGearAbilities(gearId,first(op),floor),[]);
    const abilities=rollGearAbilities(gearId,first(op-1),floor);
    assert.equal(abilities.length,maxOps);
    assert.ok(validGearAbilities(gearId,abilities,floor));
    assert.ok(!validGearAbilities(gearId,[abilities[0],abilities[0],...abilities.slice(2)],floor));
    assert.ok(!validGearAbilities(gearId,[...abilities.slice(1),{...abilities[0],value:999}],floor));
    assert.ok(!validGearAbilities("weapon-blood",[],floor));
    assert.equal(rollGearAbilities("weapon-blood",n=>n-1,floor).length,2);
  }
  for(const [floor,id,value] of [[100,"assistRate",3],[100,"criticalHeal",8],[200,"survival",2],
    [200,"finisher",25],[300,"reflect",12],[300,"extraAction",5]]) {
    assert.ok(!validGearAbilities("legs-wind",[{id,value}],floor-1));
    assert.ok(validGearAbilities("legs-wind",[{id,value}],floor));
  }
  assert.ok(!validGearAbilities("head-king",[{id:"escape",value:12}],300));
});

test("all six slots and their actual options contribute stats, with no free healing on equip",()=>{
  const game=core.createGame();
  core.setGearLoadout(game,equipment(gear("head-moon",{maxHp:8}),gear("body-leaf",{defense:5}),
    gear("arms-star",{attack:7}),gear("legs-holy",{maxHp:18})));
  assert.deepEqual(core.combatStats(game),{hp:60,attack:19,defense:17});
  assert.equal(game.hp,20);
  game.hp=60;
  core.setGearLoadout(game,equipment());
  assert.equal(game.hp,20);
  assert.deepEqual(core.combatStats(game),{hp:20,attack:9,defense:7});
});

test("the blood blade drains only lost HP and halves either herb strength",()=>{
  const game=fight(gear("weapon-blood"));
  game.hp=5;
  assert.equal(core.herbRecovery(game),5);
  game.challengeGrace=true;
  assert.equal(core.herbRecovery(game),6);
  game.battle.hp=7;
  const event=turn(game,"attack");
  assert.equal(event.outcome,"victory");
  assert.equal(game.hp,7);
  assert.equal(core.applyQuestItem(game,"herb").amount,6);
});

test("twin strikes ramp Asura crit on the extra hit, persist through a save, and reset next battle",()=>{
  const game=fight(gear("weapon-twin"),gear("arms-asura"));
  const result=turn(game,"attack",99,6,6);
  assert.deepEqual(result.attack.hits,[{critical:false,damage:8},{critical:true,damage:12}]);
  assert.equal(game.battle.asuraCrit,5);
  const restored=core.createGame();
  core.restoreExpedition(restored,JSON.parse(JSON.stringify(core.serializeExpedition(game))));
  core.setGearLoadout(restored,game.gearLoadout);
  assert.deepEqual(turn(game,"attack",99,8,12),turn(restored,"attack",99,8,12));
  assert.equal(restored.battle.asuraCrit,10);
  restored.battle={...battle.createEncounter(1,()=>0),hp:20};
  assert.equal(turn(restored,"attack",99,8,12).attack.hits[0].critical,false);
});

test("Fudo reflects guarded damage, stacks with reflection and cannot award a second victory",()=>{
  const game=fight(gear("shield-fudo",{reflect:12}));
  game.battle.attack=29;
  game.battle.hp=21;
  assert.equal(turn(game,"guard").outcome,"victory");
  assert.equal(hpAfter(game),10);
  assert.equal(game.xp,8);
  assert.equal(turn(game,"guard"),null);
  const control=fight(gear("shield-fudo"));
  turn(control,"attack");
  assert.equal(control.battle.hp,491);
});

test("the king crown and assistance options improve a companion's chance and strength",()=>{
  for(const [die,damage] of [[56,6],[57,undefined]]) {
    const game=fight(gear("head-king",{assistRate:7,allyPower:20}),gear("arms-holy"));
    game.activeCompanion={kind:"gel",variant:0,level:99};
    const event=battle.battleTurn(game,"attack",dice(),0,()=>die);
    assert.equal(event.assist?.damage,damage);
  }
});

test("rage is conditional, gold affects only monster drops and wind only strikes on turn one",()=>{
  const game=fight(gear("head-rage"),gear("arms-gold"));
  assert.equal(core.combatStats(game).attack,10);
  game.hp=7;
  assert.equal(core.combatStats(game).attack,18);
  assert.equal(turn(game,"attack").attack.hits[0].damage,18);
  assert.equal(core.monsterDropChance(0,true),.12);
  assert.equal(core.monsterDropChance(0),.08);
  const wind=fight(gear("legs-wind"));
  assert.equal(turn(wind,"attack",19).attack.hits.length,2);
  assert.equal(turn(wind,"attack",0).attack.hits.length,1);
  assert.equal(turn(fight(gear("legs-wind")),"attack",20).attack.hits.length,1);
});

test("a lethal Wind opener still applies the committed herb or meal exactly once",()=>{
  for(const action of ["herb","meal"]) {
    const game=fight(gear("legs-wind"));
    game.seed=3; // First encounter opens with a Wind strike.
    game.equippedAccessories=["skewer-brooch"];
    game.hp=1;
    game.battle.hp=1;
    const event=action==="herb"?core.applyQuestItem(game,"herb"):core.useBattleMeal(game,14);
    assert.equal(event.outcome,"victory");
    assert.equal(event.attack.hits.length,1);
    assert.equal(event.enemyStrike,undefined);
    assert.equal(event.messages.filter(line=>line.includes("回復")).length,1);
    assert.equal(game.hp,action==="herb"?11:15);
    assert.equal(Boolean(game.battleMealUsed),action==="meal");
    assert.equal(game.battle,null);
  }
});

test("phoenix is once per expedition, even across reload, equipment swaps and poison",()=>{
  const game=fight(gear("body-phoenix"));
  game.battle.attack=200;
  turn(game,"guard");
  assert.equal(game.hp,10);
  assert.equal(game.phoenixUsed,true);
  const loaded=core.createGame();
  core.restoreExpedition(loaded,core.serializeExpedition(game));
  core.setGearLoadout(loaded,equipment());
  core.setGearLoadout(loaded,game.gearLoadout);
  assert.equal(turn(loaded,"guard").reason,"exhausted");
  loaded.zone="town";
  core.beginExpedition(loaded,42);
  assert.equal(loaded.phoenixUsed,false);
  loaded.hp=2;
  loaded.battle={...battle.createEncounter(1,()=>0),playerPoison:2};
  turn(loaded,"guard");
  assert.equal(loaded.hp,10);
});

test("ghost dodges direct hits only, lethal survival and escape use exact percentage boundaries",()=>{
  const game=fight(gear("legs-ghost",{dodge:5}));
  game.battle.playerPoison=1;
  turn(game,"guard",19);
  assert.equal(hpAfter(game),1);
  turn(game,"guard",20);
  assert.equal(hpAfter(game),2);
  const survivor=fight(gear("legs-moon",{survival:6,escape:15}));
  survivor.battle.attack=200;
  turn(survivor,"guard",99,5);
  assert.equal(survivor.hp,1);
  assert.equal(turn(survivor,"flee",84).outcome,"escaped");
});

test("a critical heal, finishing bonus, one extra action and victory heal all resolve together",()=>{
  const game=fight(gear("legs-frost",{victoryHeal:4,criticalHeal:8,extraAction:5,finisher:25}));
  game.hp=2;
  game.battle.hp=28;
  const event=turn(game,"attack",99,0,4,99,99);
  assert.equal(event.outcome,"victory");
  assert.deepEqual(event.attack.hits.map(h=>h.damage),[17,11]);
  assert.equal(game.hp,14);
});

test("chest bonus is frozen at entry, preserving the solid chest on reload after re-equipping",()=>{
  let seed=1;
  while(seed<1000 && (core.generateDungeon(seed,1).chest || !core.generateDungeon(seed,1,false,8).chest))seed++;
  assert.ok(seed<1000);
  const game=core.createGame();
  core.setGearLoadout(game,equipment(gear("legs-star",{chestChance:8})));
  core.beginExpedition(game,seed);
  assert.ok(game.dungeon.chest);
  core.setGearLoadout(game,equipment());
  const saved=core.serializeExpedition(game);
  const replay=core.restoreExpedition(core.createGame(),saved);
  assert.deepEqual(replay.dungeon.chest,game.dungeon.chest);
});

test("boss combat uses the six equipped pieces and retains gear state between turns",()=>{
  const game=fight(gear("weapon-twin"),gear("body-phoenix"),gear("legs-holy"));
  game.battle=core.createLeviathanBattle();
  game.endureUsed=true;
  const boss=core.leviathanTurn(game,"attack",dice());
  assert.equal(boss.attack.hits.length,2);
  assert.equal(game.battle.phoenixUsed,true);
  assert.equal(game.hp,14);
  assert.equal(core.leviathanTurn(game,"attack",dice()).outcome,"lost");
  const start=goddess.createGoddessFight(game,1);
  const saved=JSON.parse(JSON.stringify(start));
  const next=goddess.playGoddessTurn(saved,"attack");
  assert.deepEqual(next,goddess.playGoddessTurn(start,"attack"));
  assert.equal(next.last.attack.length,2);
  assert.equal(next.hp,14);
  assert.equal(next.phoenixUsed,true);
  assert.equal(goddess.playGoddessTurn(next,"attack").status,"defeated");
});
