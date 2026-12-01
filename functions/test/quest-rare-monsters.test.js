"use strict";

const assert=require("node:assert/strict");
const test=require("node:test");
const core=require("../quest-engine/game-core.mjs");
const {battleTurn,createEncounter}=require("../quest-engine/dungeon-battle.mjs");
const {rareEncounterKind}=require("../quest-engine/rare-monsters.mjs");
const high=()=>99;
function expedition(floor,grade=0,seed=1) {
  const game=core.createGame({grade,seed});
  core.beginExpedition(game,seed,floor);
  game.battle=createEncounter(floor,high,0);
  return game;
}
const command=(game,action)=>core.replayCommand(game,{type:"battle",action});
const draws=(...values)=>()=>values.shift() ?? 99;

test("each floor band replaces exactly its stated share of encounters with one distinct species",()=>{
  for(const [floor,kind,winningTickets] of [[1,null,0],[4,null,0],[5,"bell-crab",100],[29,"bell-crab",100],
    [30,"mirror-moth",75],[79,"mirror-moth",75],[80,"star-stag",50],[800,"star-stag",50]]) {
    let rareCount=0;
    for(let ticket=0;ticket<10000;ticket++) {
      const selected=rareEncounterKind(floor,ticket);
      if(selected){rareCount++;assert.equal(selected,kind);}
    }
    assert.equal(rareCount,winningTickets);
    assert.deepEqual(createEncounter(floor,()=>1,winningTickets),createEncounter(floor,()=>1));
    if(kind) {
      const rare=createEncounter(floor,()=>assert.fail("no ordinary selection on replacement"),winningTickets-1);
      assert.equal(rare.kind,kind);assert.equal(rare.variant,0);
    }
  }
});

test("walking into a rare fight and the subsequent turn replay identically across browsers and saves",async()=>{
  const client=await import("../../quest/game-core.mjs");
  for(const [floor,seed,direction,kind] of [[5,50,"up","bell-crab"],[30,39,"down","mirror-moth"],[80,315,"down","star-stag"]]) {
    const game=core.createGame({seed});
    core.beginExpedition(game,seed,floor);
    game.stepsToEncounter=1;
    const restored=client.restoreExpedition(client.createGame(),core.serializeExpedition(game));
    assert.equal(core.step(game,direction).kind,kind);
    assert.equal(client.step(restored,direction).kind,kind);
    assert.deepEqual(restored.battle,game.battle);
    assert.equal(command(game,"guard").outcome,"ongoing");
    client.restoreExpedition(restored,core.serializeExpedition(game));
    assert.deepEqual(client.replayCommand(restored,{type:"battle",action:"attack"}),command(game,"attack"));
    assert.deepEqual(client.serializeExpedition(restored),core.serializeExpedition(game));
  }
});

test("the enemy gets no escape roll on turn one, then only escapes below its threshold without dealing damage",()=>{
  for(const floor of [5,30,80]) {
    const game=expedition(floor);
    const chance=core.RARE_MONSTERS[game.battle.kind].escapePercent;
    assert.ok(battleTurn(game,"guard",()=>0).enemyStrike);
    const snapshot=core.serializeExpedition(game),hp=game.hp;
    assert.ok(battleTurn(game,"guard",()=>chance).enemyStrike);
    core.restoreExpedition(game,snapshot);
    const escape=battleTurn(game,"guard",()=>chance-1);
    assert.equal(escape.outcome,"enemyFled");assert.equal(escape.enemyStrike,undefined);
    assert.equal(escape.xpGain,0);assert.equal(game.xp,0);assert.equal(game.hp,hp);assert.equal(game.battle,null);
    assert.equal(game.zone,"dungeon");assert.equal(command(game,"attack"),null);
    game.battle=createEncounter(floor,high,0);
    assert.equal(battleTurn(game,"flee",()=>0).outcome,"escaped");
  }
});

test("rare shells cap each blade hit and aid, including consecutive criticals, absorption and poison before escape",()=>{
  const game=expedition(80,5);
  const blade=(...abilities)=>core.setGearLoadout(game,{weapon:{gearId:"dawn-brand",level:3,abilities},shield:null});
  const affix=(id,value)=>({id,value});
  const multi=affix("multiHit",25),critical=affix("critDamage",50);
  blade(multi,multi,affix("attack",7));
  let hit=battleTurn(game,"attack",draws(0,0,99,99,99));
  assert.deepEqual(hit.attack.hits.map(h=>h.damage),[1,1,1]);
  game.battle=createEncounter(80,high,0);
  blade(multi,affix("critRate",7),critical);
  hit=battleTurn(game,"attack",draws(0,13,13));
  assert.deepEqual(hit.attack.hits,[{critical:true,damage:4},{critical:true,damage:3}]);
  assert.equal(hit.outcome,"victory");

  game.battle=createEncounter(80,high,0);game.battle.hp=1;
  game.activeCompanion={kind:"gel",variant:0,level:99};
  game.equippedAccessories=["leviathan-pearl"];
  blade(affix("lifeSteal",12),affix("lifeSteal",12),critical);game.hp=20;
  hit=battleTurn(game,"tideCall",draws(99,0),()=>0);
  assert.equal(hit.outcome,"victory");assert.equal(game.hp,22); // Grade recovery only for a one-HP finish.
  assert.equal(hit.assist,undefined);assert.equal(game.tideCallUsed,false);
  game.battle=createEncounter(80,high,0);game.battle.turn=1;game.battle.hp=3;
  blade(affix("poisonStrike",36));
  hit=battleTurn(game,"tideCall",draws(99,99,0,0),()=>0);
  assert.equal(hit.outcome,"victory");assert.equal(hit.attack.hits[0].damage,1);assert.equal(hit.assist.damage,1);
  assert.match(hit.messages.join(" "),/毒で魔物に1ダメージ/);
  assert.equal(hit.enemyStrike,undefined);assert.equal(game.tideCallUsed,true);
});

test("rare victory multiplies floor XP before blessings, never drops gear, and respects each grade cap",()=>{
  for(const [floor,base] of [[10,336],[40,1540],[100,5600]]) {
    const game=expedition(floor,1);
    game.blessings={adventure:1,loot:1e12};game.challengeGrace=true;
    game.xpRemainder=49;game.battle.hp=1;game.battle.turn=1;
    const event=command(game,"attack");
    assert.equal(event.outcome,"victory");assert.equal(event.loot,undefined);
    assert.equal(event.xpGain,base+Math.floor((base*7+49)/100));assert.equal(game.xpRemainder,(base*7+49)%100);
  }
  for(const grade of [0,1,5]) {
    const game=expedition(80,grade);game.xp=core.maxAdventureXp(grade);game.battle.hp=1;
    const event=command(game,"attack");
    assert.equal(event.outcome,"victory");assert.equal(event.xpGain,0);assert.equal(game.xpRemainder,0);
  }
});
