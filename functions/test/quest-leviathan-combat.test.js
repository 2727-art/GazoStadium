"use strict";
const assert=require("node:assert/strict");
const test=require("node:test");
const core=require("../quest-engine/game-core.mjs");
const {battleTurn,createEncounter,MONSTERS}=require("../quest-engine/dungeon-battle.mjs");
const {ACCESSORIES}=require("../quest-engine/accessories.mjs");
const {COMPANIONS}=require("../quest-engine/companions.mjs");
const high=()=>99;
const follower={kind:"leviathan",variant:0,level:99};
function hero(){
  const game=core.createGame({grade:5,seed:18});
  game.battle=core.createLeviathanBattle();
  return game;
}

test("the river boss is a separate opponent with a guarded opening that lasts exactly one player turn",()=>{
  const game=hero();
  assert.equal(COMPANIONS.leviathan.source,"fishingBoss");
  assert.equal(MONSTERS.leviathan,undefined);
  assert.equal(battleTurn(game,"flee",high),null);
  for(const intent of ["attack","magic"]){
    assert.equal(game.battle.intent,intent);
    assert.equal(core.leviathanTurn(game,"guard",high).enemyStrike.intent,intent);
  }
  assert.equal(game.battle.intent,"wave");
  const exposed={...game,battle:{...game.battle}};
  const warning=core.leviathanTurn(exposed,"attack",high);
  assert.equal(warning.enemyStrike.intent,"wave");
  assert.equal(exposed.battle.opening,false);
  const guarded=core.leviathanTurn(game,"guard",high);
  assert.equal(guarded.outcome,"ongoing");assert.equal(game.battle.opening,true);
  assert.ok(game.hp>exposed.hp);
  const before=game.battle.armor;
  const opened=core.leviathanTurn(game,"attack",high);
  assert.equal(game.battle.opening,false);
  const ordinary=core.leviathanTurn(game,"attack",high);
  assert.equal(opened.attack.hits[0].damage-ordinary.attack.hits[0].damage,before);
  const skipped=hero();skipped.battle.opening=true;
  core.leviathanTurn(skipped,"guard",high);assert.equal(skipped.battle.opening,false);
});
test("the first fatal strike ends the enemy turn at HP1 and survives reload; release is always safe",()=>{
  for(const shield of [null,{gearId:"sun-disc",level:3,abilities:[{id:"endure",value:1},{id:"blockHeal",value:25}]}]){
    const game=hero();
    core.setGearLoadout(game,{weapon:{gearId:"iron-sword",level:0},shield});
    game.hp=1;game.battle.intent="wave";game.battle.playerPoison=2;
    const first=core.leviathanTurn(game,"guard",()=>0);
    assert.equal(first.outcome,"ongoing");assert.equal(game.hp,1);assert.equal(game.endureUsed,true);
    assert.match(first.messages.join(" "),/安全にリリース/);
    assert.equal(game.battle.playerPoison,2); // Even shield healing and poison ticks wait.
    const restored=Object.assign(hero(),{hp:game.hp,endureUsed:game.endureUsed,battle:{...game.battle}});
    const released=core.leviathanTurn(restored,"release",()=>assert.fail("release must never roll"));
    assert.equal(released.outcome,"released");assert.equal(restored.hp,1);assert.equal(restored.battle,null);
    const lost=core.leviathanTurn(game,"guard",high);
    assert.equal(lost.outcome,"lost");assert.equal(game.hp,0);assert.equal(game.battle,null);
    assert.ok(lost.enemyStrike);
  }
});
test("a boss victory resolves once with weapon and companion impact, grade healing, and no cave XP or gear",()=>{
  const game=hero();game.activeCompanion=follower;game.hp=42;game.battle.hp=90;
  const xp=game.xp;
  const event=core.leviathanTurn(game,"attack",high,()=>0);
  assert.equal(event.outcome,"victory");assert.equal(event.assist.kind,"leviathan");
  assert.equal(event.enemyStrike,undefined);assert.equal(event.loot,undefined);
  assert.equal(event.xpGain,0);assert.equal(game.xp,xp);assert.equal(game.hp,44);
  assert.equal(core.leviathanTurn(game,"attack",high),null);
});
test("tide call is one charge per expedition; its single assist never spends the charge on an ordinary killing hit",()=>{
  const game=core.createGame({grade:5,seed:18});
  core.beginExpedition(game,18);game.activeCompanion=follower;
  const battle=()=>({...createEncounter(1,()=>0),hp:600,maxHp:600});
  const act=()=>core.replayCommand(game,{type:"battle",action:"tideCall"});
  game.battle=battle();assert.equal(act(),null);assert.equal(game.battle.turn,0);
  assert.equal(ACCESSORIES["leviathan-pearl"].permanent,true);
  game.equippedAccessories=["leviathan-pearl"];game.activeCompanion=null;
  assert.equal(act(),null);assert.equal(game.battle.turn,0);
  game.activeCompanion=follower;game.battle.hp=1;
  assert.equal(act().outcome,"victory");assert.equal(game.tideCallUsed,false);
  game.battle=battle();const old=game.battle.hp;
  const hit=act();assert.equal(hit.assist.kind,"leviathan");assert.equal(game.tideCallUsed,true);
  assert.equal(old-game.battle.hp,hit.attack.hits.reduce((sum,part)=>sum+part.damage,0)+hit.assist.damage);
  assert.equal(act(),null);
  game.equippedAccessories=[];game.equippedAccessories=["leviathan-pearl"];
  assert.equal(act(),null);
  const reloaded=core.restoreExpedition(core.createGame({grade:5}),core.serializeExpedition(game));
  assert.equal(reloaded.tideCallUsed,true);
  reloaded.battle=null;core.applyQuestItem(reloaded,"scroll");
  core.beginExpedition(reloaded,55);assert.equal(reloaded.tideCallUsed,false);
});
