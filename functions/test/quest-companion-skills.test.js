"use strict";

const assert=require("node:assert/strict");
const test=require("node:test");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const core=require("../quest-engine/game-core.mjs");
const {COMPANIONS}=require("../quest-engine/companions.mjs");
const {companionSkill}=require("../quest-engine/companion-skills.mjs");
const {battleTurn,combatStats,createEncounter,createLeviathanBattle,leviathanTurn}=require("../quest-engine/dungeon-battle.mjs");

const high=()=>99,low=()=>0;
const turn=(game,action="attack",roll=high,assist=high)=>battleTurn(game,action,roll,30,assist);
const percent=game=>companionSkill(game.activeCompanion).percent;
function fight(kind,grade=5) {
  const game=core.createGame({grade,seed:18});
  core.beginExpedition(game,18);
  game.battle={...createEncounter(1,low),hp:4000,maxHp:4000,attack:combatStats(game).defense+20};
  game.activeCompanion={kind,level:99,variant:0,colors:[0,1,2,3]};
  return game;
}
function blade(game,...ids) {
  game.gearLoadout={weapon:{gearId:"dawn-brand",level:3,abilities:ids.map(id=>({id,value:25}))}};
}

test("all 18 skills grow in four stages; displayed color and duplicate colors never stack bonuses",()=>{
  for(const file of ["companion-skills.mjs","dungeon-battle.mjs"]) {
    assert.deepEqual(readFileSync(join(__dirname,"../../quest",file)),readFileSync(join(__dirname,"../quest-engine",file)));
  }
  const names=new Set();
  for(const [kind,species] of Object.entries(COMPANIONS)) {
    const skill=(level,colors=[0],variant=0)=>companionSkill({kind,level,colors,variant});
    names.add(skill(1).name);
    let prior=0;
    for(const [index,level] of [1,30,60,99].entries()) {
      const {percent,nextLevel,stage}=skill(level);
      assert.equal(stage,index+1);
      assert.deepEqual(skill(nextLevel?nextLevel-1:99),skill(level));
      assert.ok(percent>prior);
      prior=percent;
      for(let count=0;count<4;count++) {
        const colors=[0,1,2,3].slice(0,count+1);
        const value=skill(level,colors);
        assert.equal(value.colorBonus,species.source?0:count*5);
        assert.equal(value.percent,percent*(100+value.colorBonus)/100);
        assert.deepEqual(skill(level,[...colors,...colors],count),value);
      }
    }
  }
  assert.equal(names.size,18);
  assert.equal(companionSkill(null),null);
});

test("rank adds to registered color power and single-form power without multiplying either bonus",()=>{
  for(const kind of ["fairy","viper","skeleton","leviathan","star-stag"]) {
    const ally={kind,level:99,colors:[0,1,2,3]};
    const base=companionSkill(ally);
    assert.equal(base.rankBonus,0);
    for(const [rank,bonus] of Object.entries({C:0,B:3,A:6,S:10,SS:15})) {
      const skill=companionSkill({...ally,rank});
      assert.equal(skill.rankBonus,bonus);
      assert.equal(skill.colorBonus,base.colorBonus);
      assert.ok(Math.abs(skill.percent-base.percent*(115+bonus)/115)<1e-8);
    }
  }
});

test("fang poison deals two ticks, enables poison bane and shares one damage tick with sword poison",()=>{
  const game=fight("viper");
  game.activeCompanion.rank="SS";
  game.battle.attack=1;
  blade(game,"poisonBane");
  const first=turn(game,"attack",high,low);
  const hit=first.attack.hits[0].damage;
  const tick=Math.ceil(game.battle.maxHp*9.1/100);
  assert.equal(game.battle.hp,4000-hit-first.assist.damage-tick);
  assert.equal(game.battle.fangTurns,1);
  assert.match(first.messages.join(""),/猛毒の牙/);
  core.restoreExpedition(game,JSON.parse(JSON.stringify(core.serializeExpedition(game))));
  const before=game.battle.hp;
  const second=turn(game);
  assert.equal(second.attack.hits[0].damage,Math.round(hit*1.25));
  assert.equal(game.battle.hp,before-second.attack.hits[0].damage-tick);
  assert.equal(game.battle.fangTurns,0);
  assert.equal(turn(game).attack.hits[0].damage,hit);
  game.battle.enemyPoison=3;
  const both=turn(game,"attack",high,low);
  assert.equal(both.messages.filter(line=>line.startsWith("毒で魔物に")).length,1);
  const prior=game.battle.hp;
  turn(game,"guard");
  assert.equal(prior-game.battle.hp,tick);
  turn(game,"guard");
  assert.equal(prior-game.battle.hp,tick+Math.ceil(.07*4000));
  const rare=fight("viper");
  rare.battle=createEncounter(80,high,0);
  assert.equal(turn(rare,"attack",high,low).assist.damage,1);
  assert.equal(rare.battle.hp,rare.battle.maxHp-3); // One point each for sword, aid and poison.
});

test("fang rounds up only fractional damage, retaining the old sword poison rounding",()=>{
  for(const [maxHp,tick] of [[749,33],[750,33],[751,34]]) {
    const game=fight("viper");
    Object.assign(game.activeCompanion,{level:1,rank:"S",colors:[0]});
    assert.equal(percent(game),4.4);
    Object.assign(game.battle,{hp:maxHp,maxHp,attack:1});
    const first=turn(game,"attack",high,low);
    const remaining=maxHp-first.attack.hits[0].damage-first.assist.damage;
    assert.equal(game.battle.hp,remaining-tick);
    turn(game,"guard");
    assert.equal(game.battle.hp,remaining-2*tick);
  }
  const sword=fight("viper");
  Object.assign(sword.battle,{hp:100,maxHp:100,enemyPoison:1});
  turn(sword,"guard");
  assert.equal(sword.battle.hp,100-Math.ceil(.07*100));
});

test("prayer uses starting HP, works on a killing sword attack, and waits three turns across saves",()=>{
  const game=fight("fairy");
  game.battle.attack=1;
  const half=game.hp/2,amount=Math.round(game.hp*percent(game)/100);
  game.hp=half+1;
  assert.equal(turn(game).companionHeal,undefined);
  assert.equal(game.hp,half);
  assert.equal(turn(game).companionHeal,amount);
  assert.equal(game.hp,half+amount-1);
  game.hp=30;
  core.restoreExpedition(game,JSON.parse(JSON.stringify(core.serializeExpedition(game))));
  assert.equal(turn(game).companionHeal,undefined);
  assert.equal(turn(game).companionHeal,undefined);
  assert.equal(turn(game).companionHeal,amount);
  const finishing=fight("fairy");
  finishing.hp=1;
  assert.equal(turn(finishing,"guard").companionHeal,undefined);
  assert.equal(finishing.hp,0);
  const win=fight("fairy");
  win.hp=1;
  win.battle.hp=1;
  assert.equal(turn(win).companionHeal,amount);
  assert.equal(win.battle,null);
  assert.equal(win.hp,1+amount+2);
});

test("lethal Wind openers apply prayer once for sword commands without a second strike",()=>{
  const actions=[["attack",true],["tideCall",true],["guard",false],["flee",false],["herb",false]];
  for(const support of [false,true])for(const [action,prays] of actions) {
    const game=support?withSupport(fight("gel"),"fairy"):fight("fairy");
    game.equippedAccessories=["leviathan-pearl"];
    game.gearLoadout={legs:{gearId:"legs-wind"}};
    const amount=Math.round(game.hp*companionSkill(game.supportCompanion ?? game.activeCompanion).percent/100);
    game.hp=1;
    game.battle.hp=1;
    let draws=0;
    const event=turn(game,action,()=>draws++===0?0:99);
    assert.equal(event.outcome,"victory",action);
    assert.equal(event.attack.hits.length,1);
    assert.equal(draws,3); // Wind, multi-hit and critical. No second swing or escape check.
    assert.equal(event.companionHeal,prays?amount:undefined,action);
    if(prays)assert.equal(game.hp,1+amount+2); // Includes grade victory healing.
  }
});

test("the primary chooses between prayer and fang; a waiting support can act on a later turn",()=>{
  for(const [primary,support] of [["fairy","viper"],["viper","fairy"]]) {
    const game=withSupport(fight(primary),support);
    game.battle.attack=1;
    game.hp=50;
    const first=turn(game,"attack",high,low);
    assert.equal(game.battle.allySkillKind,primary);
    assert.equal(Boolean(first.companionHeal),primary==="fairy");
    assert.equal(Boolean(game.battle.fangTurns),primary==="viper");
    const second=turn(game,"attack",high,support==="viper"?low:high);
    assert.equal(game.battle.allySkillKind,support);
    assert.equal(Boolean(second.companionHeal),support==="fairy");
    assert.equal(Boolean(game.battle.fangTurns),support==="viper");
  }
});

test("healing and failed retreat protection do not change healing caps or escape odds",()=>{
  const gel=fight("gel"),cap=gel.hp;
  gel.battle.attack=1;
  gel.hp=cap-4;
  turn(gel,"herb");
  assert.equal(gel.hp,cap-1);
  assert.equal(gel.battle.allySkillTurn,undefined);
  gel.hp=cap-100;
  turn(gel,"meal");
  assert.equal(gel.hp,cap-100+30+Math.round(30*percent(gel)/100)-1);
  const damaged=gel.hp;
  turn(gel,"herb");
  assert.equal(gel.hp,damaged+10+Math.round(10*percent(gel)/100)-1);
  const bat=fight("bat");
  bat.battle.playerPoison=2;
  turn(bat,"flee");
  const first=cap-bat.hp;
  turn(bat,"flee");
  assert.ok(first>0);
  assert.equal(cap-bat.hp,2*first);
  assert.equal(turn(bat,"flee",low).outcome,"escaped");
});

test("opening and fourth-turn strikes keep their timing; each new critical or combo can trigger one follow-up",()=>{
  const rat=fight("rat");
  rat.activeCompanion.colors=[0];
  assert.equal(turn(rat,"attack",high,low).assist.damage,Math.round(combatStats(rat).attack*Math.max(.4,percent(rat)/100)));
  assert.equal(turn(rat).assist,undefined);
  turn(rat,"guard");
  assert.equal(turn(rat).assist,undefined);
  const wolf=fight("wolf");
  assert.equal(turn(wolf).assist,undefined);
  const bite=Math.round(combatStats(wolf).attack*percent(wolf)/100);
  assert.equal(turn(wolf,"attack",low,low).assist.damage,bite);
  assert.equal(turn(wolf,"attack",low).assist.damage,bite);
  const wyvern=fight("wyvern");
  blade(wyvern,"multiHit","multiHit");
  assert.equal(turn(wyvern).assist,undefined);
  const combo=turn(wyvern,"attack",low);
  assert.equal(combo.attack.hits.length,3);
  assert.equal(combo.assist.damage,Math.round(combatStats(wyvern).attack*percent(wyvern)/100*1.25));
  assert.equal(turn(wyvern,"attack",low,low).assist.damage,combo.assist.damage);
  const dragon=fight("dragon");
  dragon.battle.attack=1;
  for(let i=0;i<3;i++)assert.equal(turn(dragon,"guard").assist,undefined);
  assert.ok(turn(dragon,"guard").assist.damage>0);
  for(let turnNumber=5;turnNumber<=8;turnNumber++)assert.equal(turn(dragon,"guard").assist,undefined);
});

test("miss streaks, charged spells and consumed skills survive save/reload",()=>{
  const stag=fight("star-stag");
  turn(stag);
  turn(stag,"attack",high,low);
  for(let i=0;i<3;i++)assert.equal(turn(stag).assist,undefined);
  turn(stag,"guard");
  core.restoreExpedition(stag,core.serializeExpedition(stag));
  assert.equal(stag.battle.allyMisses,3);
  assert.ok(turn(stag).assist.damage>0);
  for(let i=0;i<3;i++)assert.equal(turn(stag).assist,undefined);
  assert.ok(turn(stag).assist.damage>0);
  for(const [kind,affix] of [["mage","pierce"],["toadstool","poisonBane"],["toadstool",null]]) {
    const game=fight(kind);
    if(affix)blade(game,affix);
    game.battle.armor=80;
    const first=turn(game,"attack",high,low);
    const damage=first.attack.hits[0].damage;
    assert.ok(game.battle.allyPrimed);
    turn(game,"guard");
    core.restoreExpedition(game,core.serializeExpedition(game));
    const second=turn(game,"attack",high,low);
    const added=kind==="mage"?80*.75:damage*(affix?25:8)/100;
    assert.equal(second.attack.hits[0].damage,Math.round(damage+added*percent(game)/100));
    assert.equal(second.assist.damage,first.assist.damage);
    assert.equal(game.battle.enemyPoison,0);
    assert.equal(game.battle.allySkillTurn,game.battle.turn);
    assert.equal(game.battle.allyPrimed,true);
    core.restoreExpedition(game,core.serializeExpedition(game));
    assert.equal(turn(game).attack.hits[0].damage,second.attack.hits[0].damage);
    assert.ok(!game.battle.allyPrimed);
    assert.equal(turn(game).attack.hits[0].damage,damage);
  }
});

test("four defensive species distinguish block, low health, heavy attacks and the turn after guard",()=>{
  for(const kind of ["beetle","golem","spider","bell-crab"]) {
    const game=fight(kind);
    turn(game,kind==="bell-crab"?"guard":"attack");
    assert.equal(game.battle.allySkillTurn,undefined);
    if(kind==="spider")game.battle.intent="heavy";
    if(kind==="golem")game.hp=Math.floor(combatStats(game).hp*.3);
    const action=kind==="beetle"?"guard":"attack";
    const reference=structuredClone(game);
    reference.activeCompanion=null;
    turn(reference,action);
    turn(game,action);
    assert.equal(game.battle.allySkillTurn,game.battle.turn,kind);
    assert.ok(game.hp>reference.hp,kind);
    assert.equal(game.battle.riposte,kind==="beetle");
    if(kind==="spider")game.battle.intent="heavy";
    if(kind==="bell-crab") {
      turn(game,"guard");
      turn(game,"guard");
      assert.equal(game.battle.allyPrimed,true);
    }
    turn(game,action);
    assert.equal(game.battle.allySkillTurn,game.battle.turn,kind);
    if(kind==="bell-crab")assert.ok(!game.battle.allyPrimed);
  }
  const beetle=fight("beetle");
  beetle.shield=null;
  turn(beetle,"guard");
  assert.equal(beetle.battle.allySkillTurn,undefined);
});

test("a healing enemy expires the crab's previous guard and remembers only this turn's guard",()=>{
  const actions=["guard","attack","antidote"];
  for(const support of [false,true])for(const opening of ["guard","attack"])for(const action of actions) {
    const game=support?withSupport(fight("fairy"),"bell-crab"):fight("bell-crab");
    game.battle={...createEncounter(25,n=>n-1),hp:4000,maxHp:4000,attack:combatStats(game).defense+20};
    turn(game,opening);
    assert.equal(game.battle.intent,"heal");
    game.hp=Math.floor(combatStats(game).hp/2);
    if(action==="antidote")game.battle.playerPoison=1;
    const guarded=action==="guard" || action==="antidote";
    const healing=turn(game,action);
    assert.ok(healing.enemyHeal>=0); // Guarding twice leaves the enemy at full HP.
    assert.doesNotMatch(healing.messages.join(""),/軽減/);
    if(support && action==="attack")assert.ok(healing.companionHeal);
    core.restoreExpedition(game,JSON.parse(JSON.stringify(core.serializeExpedition(game))));
    const flag=support?"supportPrimed":"allyPrimed";
    assert.equal(Boolean(game.battle[flag]),guarded);
    game.hp=combatStats(game).hp; // Let the crab respond without another prayer taking priority.
    const control=structuredClone(game);
    control.activeCompanion=control.supportCompanion=null;
    turn(control);
    const magic=turn(game);
    assert.equal(magic.enemyStrike.intent,"magic");
    assert.equal(game.hp>control.hp,guarded);
    assert.equal(game.battle[flag],undefined);
  }
});

test("a guard on the fairy's heal turn expires even when a primary skill wins the next turn",()=>{
  const game=withSupport(fight("fairy"),"bell-crab");
  game.battle={...createEncounter(25,n=>n-1),hp:3000,maxHp:4000,attack:1};
  turn(game,"attack");
  assert.ok(turn(game,"guard").enemyHeal>0);
  assert.equal(game.battle.supportPrimed,true);
  game.hp=Math.floor(combatStats(game).hp/2);
  const magic=turn(game,"attack");
  assert.ok(magic.companionHeal);
  assert.doesNotMatch(magic.messages.join(""),/鈴の余韻/);
  assert.equal(game.battle.supportPrimed,undefined);
  assert.doesNotMatch(turn(game,"attack").messages.join(""),/鈴の余韻/);
});

test("counters resolve after the enemy, override assistance by the difference, and can end a battle once",()=>{
  const guard=fight("skeleton",1);
  const expected=Math.round(combatStats(guard).defense*percent(guard)/100);
  const result=turn(guard,"attack",low,low);
  assert.ok(result.assist.counter);
  assert.equal(result.assist.damage,expected);
  assert.equal(guard.battle.hp,4000-result.attack.hits[0].damage-expected);
  assert.equal(turn(guard,"attack",low,low).assist.damage,expected);
  const moth=fight("mirror-moth",1);
  moth.battle.intent="magic";
  moth.battle.hp=1;
  const victory=turn(moth,"guard");
  assert.ok(victory.enemyStrike && victory.assist.counter);
  assert.equal(victory.outcome,"victory");
  assert.equal(victory.assist.damage,1);
  assert.ok(victory.xpGain>0);
  assert.equal(turn(moth),null);
  const lost=fight("mirror-moth",1);
  lost.hp=1;
  lost.battle.intent="magic";
  assert.equal(turn(lost,"guard").assist,undefined);
  assert.equal(lost.hp,0);
  const dual=fight("mirror-moth");
  for(let i=0;i<2;i++) {
    dual.battle.intent="magic";
    assert.equal(turn(dual,"guard").assist.counter,true);
  }
});

test("skeleton's shield counter scales with equipped defense and its training; heavy guard guarantees it",()=>{
  const game=fight("skeleton");
  game.battle.attack=1;
  const shield={gearId:"sun-disc",level:3,abilities:[{id:"defense",value:7}]};
  core.setGearLoadout(game,{shield});
  assert.equal(game.weapon,null);
  const counter=(action,roll)=>{
    game.battle.intent="heavy";
    return turn(game,action,roll);
  };
  const ordinary=()=>Math.round(combatStats(game).defense*percent(game)/100);
  const timed=()=>Math.round(combatStats(game).defense*percent(game)/100*2);
  assert.equal(counter("attack",high).assist,undefined);
  assert.equal(counter("attack",low).assist.damage,ordinary());
  const heavy=counter("guard",high);
  assert.equal(heavy.assist.damage,timed());
  assert.ok(heavy.assist.counter && game.battle.riposte);
  assert.match(heavy.messages.join(" "),/盾受け！.*強打.*連携反撃/u);
  // A stronger sword affects its own attacks, not the companion's strike.
  core.setGearLoadout(game,{shield,weapon:{gearId:"dawn-brand",level:3,abilities:[{id:"attack",value:7}]}});
  assert.equal(counter("guard",high).assist.damage,heavy.assist.damage);
  game.blessings={defense:30};
  const blessed=counter("guard",high);
  assert.equal(blessed.assist.damage,timed());
  assert.ok(blessed.assist.damage>heavy.assist.damage);
  game.activeCompanion={kind:"skeleton",level:1,colors:[0],variant:0};
  assert.equal(counter("guard",high).assist.damage,timed());
  assert.ok(timed()<blessed.assist.damage);
  core.setGearLoadout(game,{});
  assert.equal(counter("guard",low).assist,undefined);
});

test("only heavy attacks trigger the skeleton's guaranteed block, and a counter cannot avert a fatal hit",()=>{
  for(const intent of ["attack","magic","poison"]) {
    const game=fight("skeleton");
    game.battle.attack=1;game.battle.intent=intent;
    assert.equal(turn(game,"guard",high).assist,undefined,intent);
  }
  const river=fight("skeleton");
  river.battle=createLeviathanBattle();
  river.battle.intent="wave";
  assert.equal(leviathanTurn(river,"guard",high,high).assist,undefined);
  assert.equal(river.battle.opening,true);
  const without=fight("rat");
  without.battle.intent="heavy";
  assert.doesNotMatch(turn(without,"guard",high).messages.join(" "),/盾受け！/u);
  const dying=fight("skeleton");
  dying.battle.intent="heavy";dying.hp=1;
  const lost=turn(dying,"guard",high);
  assert.equal(lost.reason,"exhausted");
  assert.equal(lost.assist,undefined);
  assert.equal(lost.xpGain,undefined);
});

test("shells limit ally damage to one per turn, including counters, and cannot be primed with spores",()=>{
  for(const kind of ["skeleton","toadstool","mage","rat","wolf"]) {
    const game=fight(kind);
    game.battle=createEncounter(80,high,0);
    const hp=game.battle.hp;
    const event=turn(game,"attack",low,low);
    assert.equal(event.assist.damage,1);
    assert.equal(game.battle.hp,hp-event.attack.hits[0].damage-1);
    assert.ok(!game.battle.allyPrimed);
  }
});

test("guarding a boss wave charges a surge; another guard can prime the next sword again",()=>{
  const game=fight("leviathan");
  game.battle=createLeviathanBattle();
  game.battle.attack=1;
  game.battle.intent="wave";
  leviathanTurn(game,"guard",high,high);
  assert.ok(game.battle.allyPrimed && game.battle.opening);
  const result=leviathanTurn(game,"attack",high,low);
  assert.equal(result.assist.damage,Math.round(combatStats(game).attack*percent(game)/100));
  assert.equal(game.battle.allySkillTurn,game.battle.turn);
  assert.equal(leviathanTurn(game,"attack",high,high).assist,undefined);
  leviathanTurn(game,"guard",high,high);
  assert.ok(leviathanTurn(game,"attack",high,high).assist.damage>0);
});

test("an existing dungeon fight with its prior charge spent resumes repeating skills",()=>{
  const game=fight("spider");
  game.battle.allyUsed=true;
  game.battle.turn=1;
  game.battle.intent="heavy";
  core.restoreExpedition(game,core.serializeExpedition(game));
  turn(game,"guard");
  assert.equal(game.battle.allySkillTurn,2);
  assert.equal(game.battle.allyUsed,undefined);
  game.battle=createEncounter(1,low);
  assert.equal(game.battle.allySkillTurn,undefined);
  assert.equal(game.battle.allyPrimed,undefined);
});

function withSupport(game,kind,level=99) {
  game.supportCompanion={kind,level,variant:0,colors:[0,1,2,3]};
  return game;
}

test("a team gets one assist roll; a shared critical combo triggers only the primary or the eligible support",()=>{
  for(const [primary,support] of [["wolf","wyvern"],["wyvern","wolf"]]) {
    const game=withSupport(fight(primary),support);
    blade(game,"multiHit");
    let calls=0;
    const result=turn(game,"attack",low,()=>{calls++;return 0;});
    assert.equal(calls,1);
    assert.equal(result.assist.kind,primary);
    assert.equal(game.battle.allySkillKind,primary);
    assert.equal(result.messages.filter(m=>m.includes("狩りの牙") || m.includes("急降下")).length,1);
  }
  const game=withSupport(fight("wyvern"),"wolf");
  let calls=0;
  const result=turn(game,"attack",low,()=>{calls++;return 99;});
  assert.equal(result.assist.kind,"wolf");
  assert.equal(calls,1);
  assert.equal(game.battle.allySkillKind,"wolf");
  assert.equal(result.assist.damage,Math.round(combatStats(game).attack*companionSkill(game.supportCompanion).percent/100));
  const lowLevel=withSupport(fight("wyvern"),"wolf",1);
  const ordinary=turn(lowLevel,"attack",high,low).assist;
  assert.deepEqual(ordinary,{kind:"wyvern",variant:0,damage:Math.round(combatStats(lowLevel).attack*.4)});
});

test("the primary's timed shield counter reserves its whole turn against a fourth-turn attack or a guaranteed block",()=>{
  for(const support of ["beetle","dragon"]) {
    const game=withSupport(fight("skeleton"),support);
    game.battle.turn=3;
    game.battle.intent="heavy";
    const guarded=turn(game,"guard");
    assert.equal(guarded.assist.kind,"skeleton");
    assert.equal(guarded.assist.counter,true);
    assert.equal(guarded.assist.damage,Math.round(combatStats(game).defense*percent(game)/100*2));
    assert.doesNotMatch(guarded.messages.join(""),/灼熱の息|鉄殻の構え/);
  }
  const reversed=withSupport(fight("beetle"),"skeleton");
  reversed.battle.intent="heavy";
  const result=turn(reversed,"guard");
  assert.match(result.messages.join(""),/鉄殻の構え/);
  assert.equal(result.assist,undefined);
  const normal=withSupport(fight("skeleton"),"beetle");
  normal.battle.intent="attack";
  const aided=turn(normal,"guard");
  assert.match(aided.messages.join(""),/鉄殻の構え/);
  assert.equal(aided.assist,undefined);
  const replacement=withSupport(fight("gel"),"skeleton");
  replacement.battle.intent="heavy";
  assert.ok(turn(replacement,"guard").assist.counter);
});

test("support charging, its missed aid streak, and a primed main are independent across save/reload",()=>{
  const game=withSupport(fight("mage"),"leviathan");
  game.battle.attack=1;
  turn(game,"guard");
  assert.equal(game.battle.supportPrimed,true);
  assert.equal(game.battle.allyPrimed,undefined);
  // Shared regular aid primes the mage; the support spends its earlier guard.
  const next=turn(game,"attack",high,low);
  assert.equal(next.assist.kind,"leviathan");
  assert.equal(game.battle.supportPrimed,undefined);
  assert.equal(game.battle.allyPrimed,true);
  const restored=withSupport(fight("mage"),"leviathan");
  core.restoreExpedition(restored,JSON.parse(JSON.stringify(core.serializeExpedition(game))));
  assert.deepEqual(turn(game),turn(restored));
  assert.equal(game.battle.allySkillKind,"mage");
  assert.equal(game.battle.allyPrimed,undefined);
  const stag=withSupport(fight("spider"),"star-stag");
  stag.battle.attack=1;
  for(let i=0;i<3;i++) {
    turn(stag);
    assert.equal(stag.battle.supportMisses,i+1);
    assert.equal(stag.battle.allyMisses,undefined);
  }
  assert.equal(turn(stag).assist.kind,"star-stag");
  assert.equal(stag.battle.supportMisses,undefined);
});

test("early sword aid cannot steal a later primary counter; support heal and fishing-boss turns use the same budget",()=>{
  const game=withSupport(fight("skeleton"),"rat");
  const first=turn(game,"attack",low);
  assert.ok(first.assist.counter);
  assert.doesNotMatch(first.messages.join(""),/先駆け/);
  game.supportCompanion={kind:"gel",level:99,variant:0,colors:[0]};
  game.hp-=150;
  const heal=turn(game,"herb",high);
  assert.match(heal.messages.join(""),/癒しのしずく/);
  game.battle=createLeviathanBattle();
  game.activeCompanion.kind="spider";
  game.supportCompanion.kind="dragon";
  game.battle.turn=3;game.battle.intent="wave";
  const river=leviathanTurn(game,"guard",high);
  assert.match(river.messages.join(""),/絡め糸/);
  assert.doesNotMatch(river.messages.join(""),/灼熱の息/);
  assert.equal(river.assist,undefined);
});
