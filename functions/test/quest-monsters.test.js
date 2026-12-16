"use strict";

const assert=require("node:assert/strict");
const test=require("node:test");
const core=import("../../quest/game-core.mjs");
const combat=import("../../quest/dungeon-battle.mjs");
const levelOne={weapon:{id:"w",gearId:"wood-sword",level:0},shield:{id:"s",gearId:"wood-shield",level:0}};
const command=(q,game,action)=>q.replayCommand(game,{type:"battle",action});

function start(q,seed,gear=levelOne) {
  const game=q.createGame({seed});
  q.setGearLoadout(game,gear);
  q.beginExpedition(game,seed);
  return game;
}
function fight(q,make,{weapon=[],shield=[],enemy={},hp}={}) {
  const item=(slot,gearId,modifiers)=>({id:slot,gearId,level:0,
    abilities:Array.isArray(modifiers)?modifiers:Object.entries(modifiers).map(([id,value])=>({id,value}))});
  const game=start(q,42,{weapon:item("w","dawn-brand",weapon),shield:item("s","sun-disc",shield)});
  game.hp=hp??q.maxHp(game);
  game.battle={...make(1,()=>0),hp:500,maxHp:500,attack:10,...enemy};
  return game;
}
const rolls=(...values)=>()=>values.shift()??99;

test("only real dungeon steps consume the encounter counter, including auto-walking; actions lock until escape",async()=>{
  const q=await core,game=start(q,501);
  // Pick an ordinary tile at the entrance, then alternate two safe tiles.
  assert.ok(q.walkToLandmark(game,"down"));
  const route=game.path.filter(step=>step!=="interact");
  const first=route[0],second=route[1];
  q.step(game,first);
  const reverse={right:"left",left:"right",up:"down",down:"up"}[second];
  const remaining=game.stepsToEncounter;
  assert.ok(remaining>=6 && remaining<=22);
  assert.equal(q.replayCommand(game,{type:"battle",action:"attack"}),null);
  assert.equal(q.replayCommand(game,{type:"step",direction:"wrong"}),null);
  assert.equal(game.stepsToEncounter,remaining);
  for(let i=0;i<remaining;i++) {
    const event=q.step(game,i%2===0?second:reverse);
    assert.equal(event.type,i===remaining-1?"encounter":"move");
  }
  const position={...game.player},stepBudget=game.stepsToEncounter;
  assert.equal(game.encounterSerial,1);
  assert.equal(q.step(game,first),null);assert.equal(q.interact(game),null);
  assert.equal(q.replayCommand(game,{type:"battle",action:"herb"}),null);
  assert.equal(q.walkToLandmark(game,"down"),false);
  assert.equal(q.applyQuestItem(game,"scroll"),null);
  assert.deepEqual(game.player,position);assert.equal(game.stepsToEncounter,stepBudget);
  game.hp=1;
  assert.equal(q.applyQuestItem(game,"herb").action,"herb");
  assert.equal(game.battle.turn,1);
  do {command(q,game,"flee");} while(game.battle);
  assert.equal(game.zone,"dungeon");assert.equal(game.xp,0);assert.equal(game.stepsToEncounter,stepBudget);
});

test("guarding with an empty shield slot cannot trigger a shield block",async()=>{
  const q=await core,{battleTurn,createEncounter}=await combat;
  const game=start(q,42);
  q.setGearLoadout(game,{weapon:levelOne.weapon,shield:null});
  game.battle=createEncounter(1,()=>0);
  const {messages}=battleTurn(game,"guard",()=>0);
  assert.match(messages[0],/身を守った/);
  assert.ok(messages.every(message=>!message.includes("盾")));
  assert.equal(game.battle.riposte,false);
});

test("all fourteen families have four visible tiers; deep monster power keeps growing",async()=>{
  const q=await core,{createEncounter}=await combat;
  const families=Object.keys(q.MONSTERS);assert.equal(families.length,14);
  const observed=new Set();
  for(let floor=1;floor<=60;floor++)for(let family=0;family<families.length;family++)for(const tint of [0,1]) {
    let draws=0;
    const enemy=createEncounter(floor,max=>(draws++===0?family:tint)%max);
    observed.add(enemy.kind+":"+enemy.variant);
    assert.ok(enemy.name.includes(q.MONSTERS[enemy.kind].name));
    assert.ok(enemy.hp>0 && enemy.intent);
  }
  assert.equal(observed.size,56);
  const shallow=createEncounter(50,()=>1),deep=createEncounter(500,()=>1);
  assert.ok(deep.hp>shallow.hp && deep.attack>shallow.attack);
});

test("the victory reward rebalance preserves saved XP, existing levels and the cap",async()=>{
  const q=await core,{MAX_ADVENTURE_XP}=await combat;
  for(const [level,xp] of [[1,0],[2,24],[10,992],[30,14492],[50,60392],[70,142892],[90,271592],[98,333352],[99,341432]]) {
    assert.equal(q.adventureProgress(xp).level,level);
    if(xp)assert.equal(q.adventureProgress(xp-1).level,level-1);
  }
  assert.equal(MAX_ADVENTURE_XP,341432);
  assert.equal(q.adventureProgress(MAX_ADVENTURE_XP).nextLevelXp,null);
});

test("victories give full XP at training depth, taper on trivial floors and stop at Lv.99",async()=>{
  const q=await core,{battleTurn,createEncounter,MAX_ADVENTURE_XP}=await combat;
  const game=start(q,42);
  const win=floor=>{
    const before=game.xp;
    game.floor=floor;
    game.battle={...createEncounter(floor,()=>0),hp:1};
    const result=battleTurn(game,"attack",rolls(99));
    assert.equal(result.outcome,"victory");
    assert.equal(result.xpGain,game.xp-before);
    return result.xpGain;
  };
  for(let i=0;i<3;i++)assert.equal(win(1),8);
  assert.equal(q.adventureProgress(game.xp).level,2);
  game.xp=14492; // Lv.30 is the last level with full B10 rewards.
  assert.equal(win(10),56);
  game.xp=q.adventureProgress(game.xp).nextLevelXp;
  assert.equal(win(10),54);
  game.xp=60392;
  assert.equal(win(1),7);
  assert.equal(win(50),189);
  game.xp=333352;
  assert.equal(win(1),3);
  game.xp=MAX_ADVENTURE_XP-3;
  assert.equal(win(98),3);
  assert.equal(win(98),0);
});

test("peril tracks the equipped maximum and includes exactly thirty percent of living HP",async()=>{
  const q=await core,{isHpInPeril}=await import("../../quest/health-state.mjs");
  const game=start(q,42);
  for(const [hp,expected] of [[0,false],[1,true],[6,true],[7,false],[20,false]]) {
    assert.equal(isHpInPeril(hp,q.maxHp(game)),expected);
  }
  game.hp=7;
  const shield={id:"s",gearId:"ore-kite",level:0,abilities:[{id:"maxHp",value:5}]};
  q.setGearLoadout(game,{weapon:levelOne.weapon,shield});
  assert.equal(q.maxHp(game),25);
  assert.equal(isHpInPeril(game.hp,q.maxHp(game)),true);
  assert.equal(isHpInPeril(8,q.maxHp(game)),false);
  q.setGearLoadout(game,levelOne);
  assert.equal(game.hp,7);
  assert.equal(isHpInPeril(game.hp,q.maxHp(game)),false);
});

test("a shield's percentage HP scales with level while a victory grants only the usual level-up healing",async()=>{
  const q=await core,{battleTurn,createEncounter}=await combat;
  const shield={id:"s",gearId:"drake-scale",level:0,abilities:[{id:"maxHp",value:12},{id:"maxHpPercent",value:9}]};
  const game=start(q,42,{weapon:levelOne.weapon,shield});
  game.hp=5;
  game.battle={...createEncounter(1,()=>0),hp:1};
  const levelTwo=q.adventureProgress(0).nextLevelXp;
  game.xp=q.adventureProgress(levelTwo).nextLevelXp-1;
  assert.equal(q.maxHp(game),35); // floor(22 * .09) = 1.
  assert.equal(battleTurn(game,"attack",rolls(99)).outcome,"victory");
  assert.equal(q.adventureProgress(game.xp).level,3);
  assert.equal(q.maxHp(game),38); // floor(24 * .09) = 2.
  assert.equal(game.hp,7);
  const worn=game.gearLoadout;
  q.setGearLoadout(game,{weapon:worn.weapon,shield:null});
  assert.equal(q.maxHp(game),24);
  assert.equal(game.hp,7);
  q.setGearLoadout(game,worn);
  assert.equal(q.maxHp(game),38);
  assert.equal(game.hp,7);
});

test("each hit rolls its own crit, the multiplier applies twice and no further attacks can chain",async()=>{
  const q=await core,{battleTurn,createEncounter}=await combat;
  const build={weapon:{multiHit:25,critRate:7,critDamage:50}};
  for(const [secondCrit,expected] of [[10,24],[12,18]]) {
    const game=fight(q,createEncounter,build);
    const event=battleTurn(game,"attack",rolls(24,10,secondCrit,99));
    assert.equal(500-game.battle.hp,expected);
    assert.deepEqual(event.attack,{weaponId:"dawn-brand",hits:[
      {critical:true,damage:12},{critical:secondCrit===10,damage:expected-12},
    ]});
    assert.ok(event.messages.some(m=>m.includes("連撃")));
  }
  const control=fight(q,createEncounter);battleTurn(control,"attack",rolls(24,10));
  assert.equal(500-control.battle.hp,6);
});

test("the attack event identifies legacy weapons and empty hands, including on a lethal counterattack",async()=>{
  const q=await core,{battleTurn,createEncounter}=await combat;
  for(const material of ["wood","iron",null]) {
    const game=q.createGame({weapon:material});
    if(!material)q.setGearLoadout(game,{});
    game.hp=1;
    game.battle={...createEncounter(1,()=>0),hp:100,attack:100};
    const result=battleTurn(game,"attack",rolls());
    assert.equal(result.reason,"exhausted");
    assert.equal(result.attack.weaponId,material ? material+"-sword" : null);
    assert.deepEqual(result.attack.hits,[{critical:false,damage:100-game.battle.hp}]);
  }
  for(const action of ["guard","herb","flee"]) {
    const game=fight(q,createEncounter,{hp:10});
    assert.equal(battleTurn(game,action,rolls()).attack,undefined);
  }
});

test("two multi-hit slots have independent boundaries; each landed hit contributes actual damage to one drain",async()=>{
  const q=await core,{battleTurn,createEncounter}=await combat;
  const weapon=[{id:"multiHit",value:20},{id:"multiHit",value:25},{id:"lifeSteal",value:12}];
  for(const {triggers,critRolls,damage,recovery} of [
    {triggers:[20,25],critRolls:[99],damage:6,recovery:0},
    {triggers:[19,25],critRolls:[99,99],damage:12,recovery:1},
    {triggers:[20,24],critRolls:[99,99],damage:12,recovery:1},
    {triggers:[19,24],critRolls:[99,0,99],damage:21,recovery:2},
  ]) {
    const game=fight(q,createEncounter,{weapon,hp:10,enemy:{attack:5}});
    const result=battleTurn(game,"attack",rolls(...triggers,...critRolls,99));
    assert.equal(500-game.battle.hp,damage);
    assert.equal(game.hp,10+recovery-1);
    assert.equal(result.messages.filter(line=>line.includes("ダメージ吸収")).length,recovery?1:0);
    if(recovery)assert.ok(result.messages.includes("ダメージ吸収でHPが"+recovery+"回復。"));
  }
});

test("two drain slots add their rates before rounding; healing precedes counterattacks and is limited to missing HP",async()=>{
  const q=await core,{battleTurn,createEncounter}=await combat;
  const weapon=[{id:"multiHit",value:25},{id:"lifeSteal",value:8},{id:"lifeSteal",value:12}];
  for(const [initialHp,heal,finalHp] of [[1,2,1],[19,1,18],[20,0,18]]) {
    const game=fight(q,createEncounter,{weapon,hp:initialHp,enemy:{attack:6}});
    const result=battleTurn(game,"attack",rolls(0,99,99,99));
    assert.equal(result.outcome,"ongoing");
    assert.equal(game.hp,finalHp);
    assert.equal(game.battle.hp,488);
    const index=result.messages.findIndex(line=>line.includes("ダメージ吸収"));
    if(heal) {
      assert.equal(result.messages[index],"ダメージ吸収でHPが"+heal+"回復。");
      assert.ok(index<result.messages.findIndex(line=>line.includes("の攻撃")));
    } else assert.equal(index,-1);
  }
});

test("drain includes a finishing blow up to remaining HP and excludes overkill and poison damage",async()=>{
  const q=await core,{battleTurn,createEncounter}=await combat;
  const weapon=[{id:"multiHit",value:25},{id:"lifeSteal",value:8},{id:"lifeSteal",value:12}];
  // A regular hit followed by a critical is 6 + 9 nominal damage; only 9 HP can be taken.
  const finishing=fight(q,createEncounter,{weapon,hp:1,enemy:{hp:9}});
  assert.equal(battleTurn(finishing,"attack",rolls(0,99,0)).outcome,"victory");
  assert.equal(finishing.hp,2);
  const short=fight(q,createEncounter,{weapon,hp:1,enemy:{hp:4}});
  const earlyKill=battleTurn(short,"attack",rolls(0,0,0));
  assert.equal(earlyKill.outcome,"victory");
  assert.deepEqual(earlyKill.attack.hits,[{critical:true,damage:4}]);
  assert.equal(earlyKill.messages.filter(m=>m.includes("会心")).length,1);
  assert.equal(short.hp,1);
  for(const [action,finalHp] of [["attack",2],["guard",1]]) {
    const game=fight(q,createEncounter,{weapon,hp:1,enemy:{hp:14,enemyPoison:2}});
    const result=battleTurn(game,action,rolls(99,99));
    assert.equal(result.outcome,"victory");
    assert.deepEqual(result.attack?.hits,action==="attack"?[{critical:false,damage:6}]:undefined);
    assert.ok(result.messages.some(m=>m.includes("毒で魔物に")));
    assert.equal(game.hp,finalHp);
  }
});

test("family, armor, poison, low-HP and counter builds alter offensive damage",async()=>{
  const q=await core,{battleTurn,createEncounter}=await combat;
  const attack=(options,sequence=[])=>{
    const game=fight(q,createEncounter,options);
    battleTurn(game,"attack",rolls(...sequence));return 500-game.battle.hp;
  };
  assert.equal(attack({weapon:{attack:5}}),11);
  assert.ok(attack({weapon:{pierce:40},enemy:{armor:6}})>attack({enemy:{armor:6}}));
  assert.equal(attack({weapon:{dragonBane:50},enemy:{kind:"dragon"}}),9);
  assert.equal(attack({weapon:{dragonBane:50}}),6);
  assert.equal(attack({weapon:{lastStandAttack:50},hp:6}),9);
  assert.equal(attack({weapon:{riposte:45},enemy:{riposte:true}}),9);
  const poisoned=fight(q,createEncounter,{weapon:{poisonStrike:36,poisonBane:45}});
  battleTurn(poisoned,"attack",rolls(99,99,0));
  assert.equal(poisoned.battle.enemyPoison,2);
  const previous=poisoned.battle.hp;battleTurn(poisoned,"attack",rolls());
  assert.equal(previous-poisoned.battle.hp,9+35);
});

test("the full multi-hit critical build pushes further at level 99 with the same shield and floor seeds",async()=>{
  const q=await core;
  function wins(abilities) {
    let count=0;
    for(let seed=1;seed<=120;seed++) {
      const game=q.createGame({xp:q.adventureProgress(Number.MAX_SAFE_INTEGER).xp,seed});
      q.setGearLoadout(game,{weapon:{id:"sword",gearId:"dawn-brand",level:3,abilities},shield:{id:"shield",gearId:"sun-disc",level:3}});
      q.beginExpedition(game,seed,125);
      game.stepsToEncounter=1;
      q.walkToLandmark(game,"down");assert.equal(q.tickPath(game).type,"encounter");
      while(game.battle)command(q,game,"attack");
      if(game.zone==="dungeon")count++;
    }
    return count;
  }
  const plain=wins([]),combined=wins([{id:"multiHit",value:25},{id:"critRate",value:7},{id:"critDamage",value:50}]);
  assert.ok(combined>plain+15,`same 120 deep encounters: ${plain} plain vs ${combined} synergistic wins`);
});

test("all shield effects influence their specified event, and endurance lasts once per expedition",async()=>{
  const q=await core,{battleTurn,createEncounter}=await combat;
  const defend=(shield,enemy={},sequence=[],hp)=>{
    const game=fight(q,createEncounter,{shield,enemy,hp});
    const before=game.hp;
    const event=battleTurn(game,"attack",rolls(99,99,...sequence));
    return {game,loss:before-game.hp,event};
  };
  assert.ok(defend({defense:5}).loss<defend({}).loss);
  assert.equal(q.maxHp(fight(q,createEncounter,{shield:{maxHp:18}})),38);
  assert.equal(q.maxHp(fight(q,createEncounter,{shield:{maxHpPercent:15}})),23);
  assert.ok(defend({blockRate:14},{},[18]).loss<defend({},{},[18]).loss);
  assert.ok(defend({blockPower:35},{},[0]).loss<defend({},{},[0]).loss);
  assert.ok(defend({blockHeal:6},{},[0]).loss<defend({},{},[0]).loss);
  assert.equal(defend({},{intent:"poison"},[99,50]).game.battle.playerPoison,2);
  assert.equal(defend({poisonResist:60},{intent:"poison"},[99,50]).game.battle.playerPoison,0);
  for(const [intent,ability] of [["heavy","heavyResist"],["magic","magicResist"]])
    assert.ok(defend({[ability]:35},{intent}).loss<defend({},{intent}).loss);
  assert.ok(defend({lastStandDefense:35},{},[],6).loss<defend({},{},[],6).loss);
  const game=defend({endure:1},{attack:150},[],3).game;
  assert.equal(game.hp,1);assert.equal(game.endureUsed,true);
  const resumed=q.createGame();q.setGearLoadout(resumed,game.gearLoadout);q.restoreExpedition(resumed,q.serializeExpedition(game));
  assert.equal(command(q,resumed,"guard").reason,"exhausted");assert.equal(resumed.zone,"town");
});
