"use strict";

const assert=require("node:assert/strict");
const test=require("node:test");
const core=require("../quest-engine/game-core.mjs");
const {MONSTERS,battleTurn,combatStats,createEncounter,createLeviathanBattle,herbRecovery,
  leviathanTurn,monsterIntentAt}=require("../quest-engine/dungeon-battle.mjs");

const high=()=>99,low=()=>0;
const last=max=>max-1;
function encounter(floor) {
  const game=core.createGame({grade:5,seed:15});
  core.beginExpedition(game,15,floor);
  game.battle=createEncounter(floor,last);
  return game;
}

test("the two new families unlock at B23 and B25, preserving the older floors and four colors",()=>{
  for(const [floor,kind] of [[22,"dragon"],[23,"viper"],[24,"viper"],[25,"fairy"]]) {
    assert.equal(createEncounter(floor,last).kind,kind);
  }
  for(const [index,kind] of [[12,"viper"],[13,"fairy"]]) {
    for(let color=0;color<4;color++) {
      const monster=createEncounter(2*index-1+9*color,max=>max===4?1:index);
      assert.equal(monster.kind,kind);
      assert.equal(monster.variant,color);
    }
  }
});

test("venom deals three immediate 7% ticks, respects resistance and never stacks with normal poison",()=>{
  const game=encounter(23),cap=game.hp,tick=Math.ceil(cap*7/100);
  game.battle.playerPoison=1;
  for(let i=0;i<3;i++) {
    const result=battleTurn(game,"guard",low);
    assert.equal(result.enemyStrike.intent,i?"attack":"venom");
    assert.equal(game.battle.playerPoison,2-i);
    assert.equal(game.battle.venom,i<2);
    assert.equal(game.hp,cap-(tick+1)*(i+1));
    if(i===0)core.restoreExpedition(game,JSON.parse(JSON.stringify(core.serializeExpedition(game))));
  }
  assert.equal(game.battle.intent,"venom");
  for(const [resist,roll,poisoned] of [[0,55,true],[0,56,false],[60,22,true],[60,23,false]]) {
    const hero=encounter(23);
    core.setGearLoadout(hero,{shield:{gearId:"sun-disc",level:3,abilities:[{id:"poisonResist",value:resist}]}});
    battleTurn(hero,"guard",()=>roll);
    assert.equal(hero.battle.playerPoison>0,poisoned);
  }
});

test("antidotes clear both poisons, guard the turn and prevent instant reinfection only that turn",()=>{
  for(const intent of ["venom","poison"]) {
    const game=encounter(23);
    assert.equal(battleTurn(game,"antidote",low),null);
    assert.equal(game.battle.turn,0);
    Object.assign(game.battle,{attack:combatStats(game).defense+25,intent,playerPoison:2,venom:intent==="venom"});
    const control=structuredClone(game);
    Object.assign(control.battle,{playerPoison:0,venom:false,intent:"attack"});
    battleTurn(control,"guard",low);
    const result=battleTurn(game,"antidote",low);
    assert.match(result.messages.join(""),/毒消し草/);
    assert.equal(game.hp,control.hp);
    assert.equal(game.battle.playerPoison,0);
    assert.equal(game.battle.venom,false);
    game.battle.intent=intent;
    battleTurn(game,"guard",low);
    assert.equal(game.battle.playerPoison,2);
  }
});

test("the fairy spends its second action on a capped 20% heal, then alternates magic and attacks",()=>{
  const game=encounter(25);
  const maxHp=game.battle.maxHp;
  game.battle.hp=20;
  const intents=["attack","heal","magic","attack","magic","attack","magic"];
  for(const [turn,intent] of intents.entries()) {
    assert.equal(monsterIntentAt(MONSTERS.fairy,turn),intent);
    assert.equal(game.battle.intent,intent);
    const before=game.hp;
    const result=battleTurn(game,"guard",high);
    if(intent==="heal") {
      assert.equal(result.enemyStrike,undefined);
      assert.equal(result.enemyHeal,Math.round(maxHp*.2));
      assert.equal(game.battle.hp,20+result.enemyHeal);
      assert.equal(game.hp,before);
      core.restoreExpedition(game,JSON.parse(JSON.stringify(core.serializeExpedition(game))));
    } else {
      assert.equal(result.enemyStrike.intent,intent);
      assert.equal(result.enemyHeal,undefined);
    }
  }
  const nearFull=encounter(25);
  battleTurn(nearFull,"guard",high);
  nearFull.battle.hp-=2;
  assert.equal(battleTurn(nearFull,"guard",high).enemyHeal,2);
  assert.equal(nearFull.battle.hp,maxHp);
});

test("high herbs honor the shrine, blood blade, slime bonus and missing HP in both types of battle",()=>{
  const game=encounter(25);
  for(const [grace,normal,strong] of [[false,10,30],[true,12,36]]) {
    game.challengeGrace=grace;
    assert.equal(herbRecovery(game),normal);
    assert.equal(herbRecovery(game,"highHerb"),strong);
    const cursed={...game,gearLoadout:{weapon:{gearId:"weapon-blood"}}};
    assert.equal(herbRecovery(cursed,"highHerb"),strong/2);
  }
  for(const play of [battleTurn,leviathanTurn]) {
    const hero=encounter(23);
    if(play===leviathanTurn)hero.battle=createLeviathanBattle();
    hero.battle.attack=1;
    hero.activeCompanion={kind:"gel",level:99,colors:[0]};
    hero.hp=1;
    assert.match(play(hero,"highHerb",high).messages.join(""),/上薬草でHPを45回復/);
    assert.equal(hero.hp,45);
    hero.hp=core.maxHp(hero)-2;
    assert.match(play(hero,"highHerb",high).messages.join(""),/上薬草でHPを2回復/);
    assert.equal(hero.hp,core.maxHp(hero)-1);
    hero.battle.playerPoison=2;
    play(hero,"antidote",high);
    assert.equal(hero.battle.playerPoison,0);
  }
});
