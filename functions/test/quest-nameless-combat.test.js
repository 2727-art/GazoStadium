"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {makeNamelessGear,applyNamelessSet}=require("../quest-nameless-effects");
const core=require("../quest-engine/game-core.mjs");
const client=require("../../quest/game-core.mjs");
const {GEAR_CATALOG,GEAR_SLOTS,WARDROBE_GEARS,LOOT_GEARS,equippedPower,gearUpgradeCost,
  loadoutEffects,rollGearAbilities}=require("../quest-engine/gear-catalog.mjs");
const {createEncounter,battleTurn,createLeviathanBattle,leviathanTurn}=require("../quest-engine/dungeon-battle.mjs");
const {createGoddessFight,playGoddessTurn}=require("../quest-engine/goddess-combat.mjs");

function kit(level,...others) {
  const levels=others.length?[level,...others]:Array(6).fill(level);
  return applyNamelessSet(Object.fromEntries(levels.map((n,i)=>[GEAR_SLOTS[i],makeNamelessGear(GEAR_SLOTS[i],n)])));
}
function adventurer(equipment,grade=0,engine=core) {
  const game=engine.createGame({grade});
  engine.setGearLoadout(game,equipment);
  game.hp=engine.maxHp(game);
  return game;
}
const quiet=()=>99;
const total=hits=>hits.reduce((n,h)=>n+h.damage,0);

test("raid pieces have fixed, owned-only values outside the loot, unique, trial and forge pools",()=>{
  const powers=[
    [1,0,0,0,0,0],[2,1,2,1,1,1],[3,2,3,2,2,2],[4,3,5,3,3,3],[5,4,7,4,4,5],
    [7,5,9,5,5,7],[8,7,12,6,6,9],[10,9,16,8,7,12],[15,12,23,11,10,17],
    [22,17,34,16,14,26],[35,26,50,24,20,40],
  ];
  for(const [level,values] of powers.entries()) {
    const pieces=kit(level);
    assert.deepEqual(GEAR_SLOTS.map(slot=>equippedPower(pieces[slot])),values);
    assert.equal(core.weaponAttack(pieces.weapon),values[0]);
    for(const item of Object.values(pieces)) {
      const design=GEAR_CATALOG[item.gearId];
      assert.ok(design.permanent && !design.unique);
      assert.ok(![...LOOT_GEARS,...WARDROBE_GEARS].some(d=>d.id===item.gearId));
      assert.equal(gearUpgradeCost(item.gearId,level),null);
      assert.deepEqual(rollGearAbilities(item.gearId,()=>0,300),[]);
      assert.equal(item.abilities.length>0,level>=5);
      if(level<5)assert.deepEqual(item.nameless,{power:equippedPower(item)});
    }
    const game=adventurer(pieces);
    assert.equal(game.gearLoadout.shield.level,level);
    assert.deepEqual(core.combatStats(game),client.combatStats(adventurer(structuredClone(pieces),0,client)));
  }
  for(const [slot,level] of [["weapon",-1],["shield",11],["head",3.5],["__proto__",1]])
    assert.throws(()=>makeNamelessGear(slot,level),RangeError);
  assert.equal(makeNamelessGear("weapon",10,"星月").nameless.inscription,"星月");
});

test("abilities are absolute by level and each ring takes only its best independently satisfied threshold",()=>{
  const names=["pierce","critRate","multiHit","blockRate","blockHeal","assistRate","allyPower",
    "heavyResist","magicResist","poisonResist","critDamage","extraAction","dodge","victoryHeal"];
  const levels=[
    [5,0,0,4,0,3,0,5,5,0,10,0,1,0],
    [7,0,0,6,0,5,0,7,7,0,15,0,2,0],
    [10,0,0,8,1,7,5,10,10,15,20,3,3,2],
    [15,0,0,11,2,10,12,15,15,25,30,6,5,4],
    [20,10,0,15,3,14,25,22,22,40,45,10,8,7],
    [30,15,20,20,5,20,40,30,30,60,60,18,12,12],
  ];
  for(const [i,row] of levels.entries()) {
    const effects=loadoutEffects(kit(i+5));
    assert.deepEqual(names.map(key=>effects[key]),row);
    assert.equal(effects.judgment.percent,[25,25,25,60,60,100][i]);
  }
  const mixed=kit(10,5,8,10,5,9);
  assert.deepEqual(core.combatStats(adventurer(mixed)),{hp:20+23+26+30,attack:35+5+8,defense:5+24+8});
  assert.equal(loadoutEffects(mixed).judgment.percent,25);
  mixed.legs={gearId:"legs-ghost"};
  mixed.shield={gearId:"shield-fudo"};
  applyNamelessSet(mixed);
  const reduced=loadoutEffects(mixed);
  assert.ok(reduced.fudo && reduced.ghost);
  assert.equal(reduced.judgment,undefined);
  assert.equal(reduced.maxHp,23+30+8);
  assert.equal(reduced.attack,5+4);
  delete mixed.body;delete mixed.head;delete mixed.arms;
  applyNamelessSet(mixed);
  assert.equal(mixed.weapon.nameless.rings,undefined);
  assert.deepEqual(core.combatStats(adventurer(mixed)),{hp:28,attack:35,defense:7});
});

test("judgment counts sword actions across a dungeon save, excludes guards, companions and bonus hits",()=>{
  const pieces=kit(10);
  const game=adventurer(pieces);
  core.beginExpedition(game,12);
  game.battle={...createEncounter(1,()=>0),hp:9999,maxHp:9999};
  const always=()=>0;
  const first=battleTurn(game,"attack",always);
  assert.equal(first.attack.hits.length,4);
  assert.ok(first.attack.hits.every(hit=>hit.critical && hit.damage===Math.round(67*2.1)));
  assert.equal(first.judgment,undefined);
  battleTurn(game,"guard",always);
  battleTurn(game,"attack",always);
  const snapshot=core.serializeExpedition(game);
  assert.equal(snapshot.battle.judgmentCount,2);
  const resumed=adventurer(pieces);
  core.restoreExpedition(resumed,structuredClone(snapshot));
  resumed.activeCompanion={kind:"gel",variant:0,level:99};
  const hp=resumed.battle.hp;
  const proc=battleTurn(resumed,"attack",always,0,always);
  assert.equal(proc.attack.hits.length,4);
  assert.equal(proc.judgment,total(proc.attack.hits));
  assert.equal(hp-resumed.battle.hp,proc.judgment*2+proc.assist.damage);
  assert.equal(resumed.battle.judgmentCount,0);
  assert.equal(battleTurn(resumed,"attack",always).judgment,undefined);
});

test("judgment uses actual remaining HP and victory recovery stacks with the adventurer grade",()=>{
  const game=adventurer(kit(10),1);
  core.beginExpedition(game,1);
  const damage=core.combatStats(game).attack;
  game.battle={...createEncounter(1,()=>0),hp:damage+2,maxHp:damage+2,judgmentCount:2};
  game.hp-=25;
  const before=game.hp;
  const event=battleTurn(game,"attack",quiet);
  assert.equal(event.judgment,2);
  assert.equal(event.outcome,"victory");
  assert.equal(game.hp-before,14);
  game.battle=createLeviathanBattle();
  game.battle.judgmentCount=2;
  assert.ok(leviathanTurn(game,"attack",quiet).judgment>0);
});

test("the raid freezes equipped rings, rewards each third attack once, and applies heavy resistance to judgment",()=>{
  const player=adventurer(kit(8),5);
  const start=createGoddessFight(player,598);
  core.setGearLoadout(player,kit(0));
  let fight=structuredClone(start);
  for(const command of ["attack","guard","attack","attack","attack","attack","attack"]) {
    const previous=fight;
    fight=playGoddessTurn(fight,command);
    const expected=[4,7].includes(fight.last.turn)?Math.round(total(fight.last.attack)*.6):0;
    assert.equal(fight.last.judgment ?? 0,expected);
    assert.equal(fight.score-previous.score,total(fight.last.attack)+expected);
    if(fight.last.turn===4) {
      const unprotected=structuredClone(previous);
      unprotected.loadout.shield.heavyResist=0;
      const hit=playGoddessTurn(unprotected,command).last.taken;
      assert.ok(fight.last.taken>0 && fight.last.taken<hit);
    }
  }
  assert.equal(start.judgmentCount,undefined);
  assert.deepEqual(start.messages,[]);
});
