"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {baseStats}=require("../quest-engine/grades.mjs");
const {adventureProgress,beginExpedition,combatStats,createGame,maxAdventureXp,maxHp,restoreExpedition,
  serializeExpedition,setGearLoadout}=require("../quest-engine/game-core.mjs");
const {battleTurn,createEncounter}=require("../quest-engine/dungeon-battle.mjs");

test("each promotion preserves Lv.99 base power and grows only that grade's bonus",()=>{
  const stats=(level,grade)=>Object.values(baseStats(level,grade));
  assert.deepEqual(stats(1,0),[20,0,0]);
  assert.deepEqual(stats(99,0),[216,83,46]);
  const atEntry=[[221,88,51],[236,113,76],[256,138,101],[276,163,126]];
  const atCap=[[231,108,71],[251,133,96],[271,158,121],[281,168,131]];
  for(let grade=1;grade<=4;grade++) {
    assert.deepEqual(stats(1,grade),atEntry[grade-1]);
    assert.deepEqual(stats(99,grade),atCap[grade-1]);
    const cap=maxAdventureXp(grade);
    assert.equal(cap,[870000,1140000,1390000,1440000][grade-1]);
    let xp=0;
    for(let level=1;level<99;level++) {
      const {nextLevelXp}=adventureProgress(xp,grade);
      assert.equal(adventureProgress(nextLevelXp-1,grade).level,level);
      assert.equal(adventureProgress(nextLevelXp,grade).level,level+1);
      assert.equal(createGame({xp:nextLevelXp,grade}).hp,baseStats(level+1,grade).hp);
      xp=nextLevelXp;
    }
    assert.equal(xp,cap);
  }
  const hero=createGame({grade:5});
  setGearLoadout(hero,{});
  assert.equal(adventureProgress(hero.xp,5).level,99);
  assert.deepEqual(combatStats(hero),{hp:296,attack:183,defense:146});
});

test("promoted XP is not clamped to the old cap on reload and does not bank through a capped victory",()=>{
  const grade=3,seed=314,cap=maxAdventureXp(grade);
  const game=createGame({grade,xp:cap-35,seed,blessings:{adventure:2}});
  beginExpedition(game,seed,100);
  const restored=createGame({grade});
  restoreExpedition(restored,serializeExpedition(game));
  assert.equal(restored.xp,cap-35);
  restored.battle={...createEncounter(100,()=>0),hp:1};
  assert.equal(battleTurn(restored,"attack",()=>99).xpGain,35);
  assert.equal(restored.xp,cap);
  assert.equal(restored.xpRemainder,0);
  assert.equal(adventureProgress(restored.xp,grade).level,99);
});

function encounter(grade,extra={}) {
  const game=createGame({grade,seed:721});
  game.floor=1;
  game.battle={...createEncounter(1,()=>0),hp:500,maxHp:500,attack:combatStats(game).defense+100,...extra};
  return game;
}
test("victory heals while escaping does not, with +2 crit and +3 block available only after their stages",()=>{
  for(const grade of [0,1,2,3]) {
    const game=encounter(grade,{hp:1});
    game.hp=10;
    const hit=battleTurn(game,"attack",()=>6);
    assert.equal(hit.attack.hits[0].critical,grade>=2);
    assert.equal(game.hp,grade?12:10);
    game.battle=createEncounter(1,()=>0);
    assert.equal(battleTurn(game,"flee",()=>0).outcome,"escaped");
    assert.equal(game.hp,grade?12:10);
  }
  for(const grade of [2,3]) {
    const game=encounter(grade);
    battleTurn(game,"attack",()=>7);
    assert.equal(game.battle.riposte,grade===3);
    game.shield=null;
    battleTurn(game,"attack",()=>7);
    assert.equal(game.battle.riposte,false);
  }
});

test("poison resistance multiplies the infliction chance, and Hero's ward reduces the strike but not a poison tick",()=>{
  for(const [grade,roll,inflicted] of [[3,56,true],[4,56,false],[4,55,true]]) {
    const game=encounter(grade,{intent:"poison"});
    battleTurn(game,"attack",()=>roll);
    assert.equal(game.battle.playerPoison>0,inflicted);
  }
  for(const grade of [4,5]) {
    const game=encounter(grade,{playerPoison:1});
    battleTurn(game,"attack",()=>99);
    const expected=(grade===5?90:100)+Math.ceil(maxHp(game)*.035);
    assert.equal(game.hp,maxHp(game)-expected);
  }
});
