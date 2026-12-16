'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const {createGoddessFight:start,playGoddessTurn:act,GODDESS_TURNS} = require('../../quest/goddess-combat.mjs');
const {combatStats} = require('../../quest/dungeon-battle.mjs');
const {GODDESS_SKILLS_START,GODDESS_REPEATING_SKILLS_START,GODDESS_RANKS_START,companionSkill} = require('../../quest/companion-skills.mjs');

function hero(weaponAbilities=[],shieldAbilities=[]) {
  return {
    grade:5,hp:11,xp:0,blessings:{attack:2,vitality:3},
    gearLoadout:{
      weapon:{gearId:'star-ring',level:3,abilities:weaponAbilities},
      shield:{gearId:'sun-disc',level:3,abilities:shieldAbilities},
    },
    activeCompanion:{kind:'star-stag',variant:0,level:95},
    equippedAccessories:['scale-monocle','leviathan-pearl'],
  };
}

test('fight snapshots real combat stats, gear, companion and accessories while preserving town HP',()=>{
  const game = hero([{id:'critRate',value:6}],[{id:'maxHpPercent',value:15}]);
  const savedGame = structuredClone(game);
  const fight = start(game,0);
  assert.equal(fight.hp,combatStats(game).hp);
  assert.equal(fight.loadout.attack,combatStats(game).attack);
  assert.equal(fight.hp,fight.maxHp);
  assert.equal(fight.canForecast,true);
  assert.equal(fight.pearlReady,true);
  assert.equal(fight.intent,'light');
  assert.equal(fight.nextIntent,'magic');
  const after = act(fight,'tideCall');
  assert.deepEqual(game,savedGame);
  assert.equal(fight.hp,fight.maxHp);
  assert.equal(after.last.assist.kind,'star-stag');
  assert.equal(after.pearlReady,false);
  assert.equal(act(after,'tideCall'),after);
  game.activeCompanion.level = 1;
  game.gearLoadout.weapon.abilities[0].value = 0;
  assert.equal(fight.loadout.companion.level,95);
  assert.equal(fight.loadout.weapon.critRate,6);
});

test('a JSON round trip replays the same turn and never consumes or rerolls a rejected command',()=>{
  const first = start(hero([{id:'multiHit',value:25},{id:'critRate',value:6}]),0);
  const saved = JSON.stringify(first);
  const next = act(first,'attack');
  assert.deepEqual(next,act(JSON.parse(saved),'attack'));
  assert.equal(JSON.stringify(first),saved);
  assert.equal(act(first,'herb'),first);
  const retreat = act(next,'retreat');
  assert.equal(retreat.score,next.score);
  assert.equal(retreat.status,'retreated');
  assert.equal(act(retreat,'attack'),retreat);
});

test('the first eligible week enables skills, preserves legacy turns and snapshots the registered colors',()=>{
  const game = hero();
  game.activeCompanion = {kind:'rat',level:99,variant:0,colors:[0,1,2]};
  const old = start(game,0,GODDESS_SKILLS_START-1);
  const fight = start(game,0,GODDESS_SKILLS_START);
  game.activeCompanion.colors.push(3);
  assert.equal(old.loadout.companion.colors,undefined);
  assert.deepEqual(fight.loadout.companion.colors,[0,1,2]);
  const legacy = act(JSON.parse(JSON.stringify(old)),'attack');
  assert.equal(legacy.last.assist,null);
  assert.equal(legacy.score,148);
  assert.equal(legacy.seed,3519870697);
  const next = act(fight,'attack');
  assert.equal(next.seed,legacy.seed);
  assert.equal(next.score,legacy.score+next.last.assist.damage);
  assert.match(next.messages.join(''),/先駆け/);
  assert.deepEqual(act(JSON.parse(JSON.stringify(fight)),'attack'),next);
  assert.equal(fight.allyUsed,undefined);
  assert.equal(next.allyUsed,true);
});

test('both ranks freeze on admission and new skills first apply on the December 21 ranking week',()=>{
  const game=hero();
  game.activeCompanion={kind:'viper',level:99,variant:0,colors:[0],rank:'SS'};
  game.supportCompanion={kind:'fairy',level:99,variant:0,colors:[0],rank:'S'};
  const old=start(game,0,GODDESS_REPEATING_SKILLS_START);
  const fight=start(game,0,GODDESS_RANKS_START);
  game.activeCompanion.rank='C';
  game.supportCompanion.rank='SS';
  assert.equal(old.loadout.companion.rank,undefined);
  assert.equal(old.loadout.supportCompanion.rank,undefined);
  assert.equal(fight.loadout.companion.rank,'SS');
  assert.equal(fight.loadout.supportCompanion.rank,'S');
  const legacy=act({...old,hp:75},'tideCall');
  assert.equal(legacy.last.assist.kind,'viper');
  assert.equal(legacy.last.poison,0);
  assert.equal(legacy.last.companionHeal,undefined);
  const first=act({...fight,hp:75},'tideCall');
  assert.equal(first.allySkillKind,'viper');
  const tick=Math.round((fight.loadout.attack-48)*.25*1.15);
  assert.equal(first.last.poison,tick);
  assert.equal(first.last.companionHeal,undefined);
  assert.equal(first.score,first.last.attack[0].damage+first.last.assist.damage+tick);
  const second=act(JSON.parse(JSON.stringify(first)),'guard');
  assert.equal(second.last.poison,tick);
  assert.equal(second.score,first.score+tick);
  assert.equal(act(second,'guard').last.poison,0);
  const prayer=act({...fight,hp:75},'attack');
  assert.equal(prayer.allySkillKind,'fairy');
  assert.equal(prayer.last.companionHeal,Math.round(fight.maxHp*.077));
  assert.equal(prayer.hp,75+prayer.last.companionHeal-prayer.last.taken);
  assert.equal(act(prayer,'attack').last.companionHeal,undefined);
  assert.deepEqual(prayer,act(JSON.parse(JSON.stringify({...fight,hp:75})),'attack'));
});

test('both judgments can be restrained in the new week while old saved fights retain the first use only',()=>{
  const game=hero();
  game.activeCompanion={kind:'spider',level:99,variant:0,colors:[0,1,2,3]};
  for(const [week,expected] of [[GODDESS_SKILLS_START,[4]],[GODDESS_REPEATING_SKILLS_START,[4,8]]]) {
    let fight=start(game,0,week);
    if(week===GODDESS_SKILLS_START)delete fight.singleUseCompanion; // An already-admitted attempt.
    const triggered=[];
    while(fight.status==='active') {
      const previous=JSON.parse(JSON.stringify(fight));
      fight=act(previous,'guard');
      assert.deepEqual(act(previous,'guard'),fight);
      if(fight.messages.some(message=>message.includes('絡め糸')))triggered.push(previous.turn);
    }
    assert.deepEqual(triggered,expected);
  }
});

test('a shield counter replaces the pearl assist without extra score or life steal',()=>{
  const game = hero([{id:'lifeSteal',value:12}]);
  game.activeCompanion = {kind:'skeleton',level:99,variant:1,colors:[0,1,2,3]};
  const fight = start(game,8,GODDESS_SKILLS_START);
  fight.hp = 100;
  const next = act(fight,'tideCall');
  const {attack,assist,taken} = next.last;
  // Lv.99 with three registered colors had an 80% × 1.15 counter in the December 7 week.
  const counter = Math.round((fight.loadout.attack-48)*.92);
  assert.equal(assist.counter,true);
  assert.equal(assist.damage,counter);
  assert.equal(next.score,attack[0].damage+counter);
  assert.equal(next.hp,100+Math.floor(attack[0].damage*.12)-taken);
  assert.equal(next.pearlReady,false);
});

test('the new-week skeleton counters with the defense frozen on admission; judgment is not a physical heavy attack',()=>{
  const game=hero();
  game.activeCompanion={kind:'skeleton',level:99,variant:0,colors:[0,1,2,3]};
  // This seed makes the shield block the first hit on a guard action.
  const first=start(game,1972,GODDESS_REPEATING_SKILLS_START);
  const baseline=act(first,'guard').last.assist;
  assert.ok(baseline?.counter);
  game.blessings.attack=100;
  assert.deepEqual(act(start(game,1972,GODDESS_REPEATING_SKILLS_START),'guard').last.assist,baseline);
  game.blessings.defense=100;
  const doubled=act(start(game,1972,GODDESS_REPEATING_SKILLS_START),'guard').last.assist;
  assert.ok(Math.abs(doubled.damage-2*baseline.damage)<=1);
  assert.deepEqual(act(JSON.parse(JSON.stringify(first)),'guard').last.assist,baseline);
  const opening=act({...first,opening:true},'guard').last.assist;
  assert.ok(Math.abs(opening.damage-baseline.damage*1.5)<=1);
  const judgment={...first,turn:4,intent:'judgment',nextIntent:'light',seed:0};
  const guarded=act(judgment,'guard');
  assert.ok(guarded.opening);
  assert.equal(guarded.last.assist,null);
  game.gearLoadout.shield=null;
  assert.equal(act(start(game,1972,GODDESS_REPEATING_SKILLS_START),'guard').last.assist,null);
});

test('magic reflection requires actual HP loss and a surviving player',()=>{
  const game = hero([],[{id:'endure',value:1}]);
  game.activeCompanion = {kind:'mirror-moth',level:99,variant:0,colors:[0]};
  const magic = act(start(game,0,GODDESS_SKILLS_START),'guard');
  assert.equal(magic.intent,'magic');
  assert.ok(act(magic,'guard').last.assist.counter);
  const endured = act({...magic,hp:1},'guard');
  assert.ok(endured.endureUsed);
  assert.equal(endured.last.assist,null);
  const defeated = act({...magic,hp:1,endureUsed:true},'guard');
  assert.equal(defeated.status,'defeated');
  assert.equal(defeated.last.assist,null);
});

test('judgment guard triggers skills and the next opening boosts a charged wave only once',()=>{
  function judgment(kind,week=GODDESS_SKILLS_START) {
    const game = hero();
    game.activeCompanion = {kind,level:99,variant:0,colors:[0]};
    let fight = start(game,0,week);
    for(let i=0;i<3;i++)fight=act(fight,'attack');
    return act(fight,'guard');
  }
  const guarded = judgment('beetle');
  assert.ok(guarded.riposte && guarded.last.taken<judgment('beetle',0).last.taken);
  const dragon = judgment('dragon');
  assert.equal(dragon.last.damage,dragon.last.assist.damage);
  const wave = judgment('leviathan');
  assert.ok(wave.opening && wave.allyPrimed);
  const next = act(JSON.parse(JSON.stringify(wave)),'tideCall');
  const percent = companionSkill(wave.loadout.companion).percent;
  const expected = Math.round((wave.loadout.attack-48)*1.5*percent/100);
  assert.equal(next.last.assist.damage,expected);
  assert.equal(next.score-wave.score,next.last.attack[0].damage+expected);
  assert.equal(next.pearlReady,false);
  assert.equal(next.allyUsed,true);
  assert.ok(!act(next,'guard').allyPrimed);
});

test('the announced judgment grants exactly one 1.5x opening on turns five and nine when actively guarded',()=>{
  let fight = start(hero(),81);
  let defended = [];
  while(fight.status==='active') {
    if(fight.intent==='judgment') {
      assert.match(fight.messages.join(' '),/天秤/);
      const offense = act(fight,'attack');
      assert.equal(offense.opening,false);
      const defense = act(fight,'guard');
      assert.equal(defense.opening,true);
      defended.push(defense.turn);
      const opened = act(defense,'attack');
      const closed = act({...defense,opening:false},'attack');
      const hit = opened.last.attack[0], normal = closed.last.attack[0];
      assert.equal(hit.critical,normal.critical);
      assert.ok(Math.abs(hit.damage-normal.damage*1.5)<=1);
      assert.equal(opened.opening,false);
      fight = opened;
    } else {
      fight = act(fight,'attack');
    }
  }
  assert.deepEqual(defended,[5,9]);
  assert.equal(fight.turn,GODDESS_TURNS);
  assert.equal(fight.status,'complete');
  assert.equal(act(fight,'attack'),fight);
});

test('poison is a fraction of normal hit damage, counts on guard and refreshes without stacking',()=>{
  const game = hero([{id:'poisonStrike',value:36},{id:'poisonBane',value:40},{id:'pierce',value:35}]);
  let pair;
  for(let seed=1;seed<200 && !pair;seed++) {
    const first = act(start(game,seed),'attack');
    const second = act(first,'attack');
    if(first.poisonTurns===2 && second.poisonTurns===2)pair = [first,second];
  }
  assert.ok(pair);
  const [first,second] = pair;
  const poison = Math.round((combatStats(game).attack-48*.65)*.25);
  assert.equal(first.last.poison,poison);
  assert.equal(second.last.poison,poison);
  let current = second;
  for(const ticksLeft of [1,0]) {
    const guard = act(current,'guard');
    assert.equal(guard.poisonTurns,ticksLeft);
    assert.equal(guard.score-current.score,poison);
    current = guard;
  }
  assert.equal(act(current,'guard').last.poison,0);
});

test('multi-hit, critical, sword absorption and assist contribute once to score with independent hit rolls',()=>{
  const game = hero([{id:'multiHit',value:25},{id:'multiHit',value:25},{id:'lifeSteal',value:12}]);
  let triple;
  for(let seed=1;seed<=9000 && !triple;seed++) {
    const fight = start(game,seed);
    fight.hp = 100;
    const next = act(fight,'tideCall');
    if(next.last.attack.length===3 && next.last.attack.some(hit=>hit.critical) &&
        next.last.attack.some(hit=>!hit.critical))triple = next;
  }
  assert.ok(triple);
  const sword = triple.last.attack.reduce((sum,hit)=>sum+hit.damage,0);
  assert.equal(triple.score,sword+triple.last.assist.damage);
  assert.equal(triple.hp,100 + Math.floor(sword*.12) - triple.last.taken);
});

test('an early knockout still awards that turn and an endurance shield can prevent just one lethal blow',()=>{
  const game = hero([], [{id:'endure',value:1}]);
  const fight = start(game,34);
  fight.hp = 1;
  const endured = act(fight,'attack');
  assert.equal(endured.hp,1);
  assert.equal(endured.endureUsed,true);
  const lost = act(JSON.parse(JSON.stringify(endured)),'attack');
  assert.equal(lost.status,'defeated');
  assert.equal(lost.score,endured.last.damage+lost.last.damage);
  assert.equal(act(lost,'retreat'),lost);
  assert.equal(game.hp,11);
  assert.equal(game.gearLoadout.shield.gearId,'sun-disc');
});

test('duo skills are frozen on admission from the new week and never double count weekly points',()=>{
  const game=hero();
  game.activeCompanion={kind:'spider',level:99,variant:0,colors:[0,1,2]};
  game.supportCompanion={kind:'dragon',level:60,variant:1,colors:[0,1]};
  const old=start(game,123,GODDESS_REPEATING_SKILLS_START-1);
  const initial=start(game,123,GODDESS_REPEATING_SKILLS_START);
  assert.equal(old.loadout.supportCompanion,undefined);
  game.supportCompanion.colors.push(2);
  assert.deepEqual(initial.loadout.supportCompanion.colors,[0,1]);
  const fourth={...initial,turn:4,intent:'judgment'};
  const blocked=act(fourth,'guard');
  assert.equal(blocked.allySkillKind,'spider');
  assert.match(blocked.messages.join(''),/絡め糸/);
  assert.doesNotMatch(blocked.messages.join(''),/灼熱の息/);
  assert.equal(blocked.last.assist,null);
  const opening={...fourth,loadout:{...fourth.loadout,companion:fourth.loadout.supportCompanion,
    supportCompanion:fourth.loadout.companion}};
  const saved=JSON.stringify(opening);
  const flame=act(opening,'guard');
  assert.equal(flame.last.assist.kind,'dragon');
  assert.equal(flame.score,opening.score+flame.last.assist.damage);
  assert.doesNotMatch(flame.messages.join(''),/絡め糸/);
  assert.deepEqual(act(JSON.parse(saved),'guard'),flame);
  assert.equal(JSON.stringify(opening),saved);
});
