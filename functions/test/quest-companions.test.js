"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {initialCompanions,activeCompanion,applyCompanionOrder,recordCompanionVictory}=require("../quest-companions");
const {createQuestRules}=require("../quest-expedition");
const core=require("../quest-engine/game-core.mjs");
const battle=require("../quest-engine/dungeon-battle.mjs");
const catalog=require("../quest-engine/gear-catalog.mjs");
const {COMPANIONS,companionProgress,companionRankBonus,rollCompanionRank}=require("../quest-engine/companions.mjs");
const rules=createQuestRules(core,catalog,Error);
const offerId="a".repeat(32), requestId="test-monster-companion";
const requireState=(ok,message)=>assert.ok(ok,message);
function victory(book,kind="gel",variant=0,roll=99,rankRoll=0,golden=false) {
  const event={messages:[]};
  recordCompanionVictory(book,{kind,variant,golden},event,offerId,roll,rankRoll);
  return event;
}
function recruit(state,accept=true) {
  return applyCompanionOrder(state,{action:"recruitCompanion",offerId,accept},requireState);
}
function select(state,kind,variant=0) {
  return applyCompanionOrder(state,{action:"selectCompanion",kind,variant},requireState);
}

test("all fourteen monster families have the agreed recruitment thresholds, independent of color",()=>{
  const caveSpecies=Object.entries(COMPANIONS).filter(([,row])=>!row.source);
  assert.deepEqual(caveSpecies.map(([kind])=>kind),Object.keys(battle.MONSTERS));
  const chances=caveSpecies.map(([,row])=>row.chance);
  assert.deepEqual(chances,[3,3,3,3,2,2,2,2,1,1,1,1,2,1]);
  for(const [kind,{chance,name}] of caveSpecies) {
    assert.equal(name,battle.MONSTERS[kind].name);
    for(const variant of [0,1,2,3]) {
      const book=initialCompanions();
      victory(book,kind,variant,chance);
      assert.equal(book.pending,null);
      victory(book,kind,variant,chance-1);
      assert.deepEqual(book.pending,{id:offerId,kind,variant,rank:"C"});
    }
  }
});
test("first offer is guaranteed on the tenth eligible victory and declining spends the guarantee",()=>{
  const book=initialCompanions(), state={companions:book};
  for(let i=1;i<10;i++) {
    victory(book);
    assert.equal(book.pending,null);assert.equal(book.firstWins,i);
  }
  victory(book);
  assert.equal(book.pending.id,offerId);
  for(let i=0;i<15;i++)victory(book,"dragon",2,0);
  assert.deepEqual(book.pending,{id:offerId,kind:"gel",variant:0,rank:"C"});
  recruit(state,false);
  assert.throws(()=>recruit(state));
  for(let i=0;i<15;i++)victory(book);
  assert.equal(book.pending,null);
  assert.equal(book.firstWins,10);
  assert.deepEqual(book.members,{});
  victory(book,"dragon",3,0);
  const enrolled=recruit(state).event;
  assert.match(enrolled.messages.join(" "),/宵闇の古竜.*＋0% → ＋5%.*あと2色/);
  assert.deepEqual(activeCompanion(book),{kind:"dragon",variant:3,wins:0,level:1,colors:[3],rank:"C"});
});
test("individual ranks use independent 100-way draws, including the first golden offer and queued recruits",()=>{
  const counts=golden=>{
    const result={};
    for(let roll=0;roll<100;roll++) {
      const rank=rollCompanionRank(roll,golden);
      result[rank]=(result[rank] ?? 0)+1;
    }
    return result;
  };
  assert.deepEqual(counts(false),{C:50,B:30,A:15,S:4,SS:1});
  assert.deepEqual(counts(true),{A:75,S:20,SS:5});
  assert.deepEqual([undefined,"C","B","A","S","SS"].map(companionRankBonus),[0,0,3,6,10,15]);
  const book=initialCompanions(),state={companions:book};
  victory(book,"viper",2,1,75,true);
  assert.equal(book.pending.rank,"S");
  victory(book,"bell-crab",0,0,99);
  assert.equal(book.queuedOffers[0].rank,"SS");
  const order=rules.parse({action:"recruitCompanion",requestId,offerId,accept:true,rank:"SS",bond:50});
  const accepted=applyCompanionOrder(state,order,requireState);
  assert.equal(accepted.event.rank,"S");
  assert.deepEqual(book.members.viper,{wins:0,colors:[2],rank:"S",bond:0});
  assert.equal(book.pending.rank,"SS");
  recruit(state);
  assert.equal(book.members["bell-crab"].rank,"SS");
});
test("pre-rank companions and waiting offers receive B without changing team, colors or banked growth",()=>{
  const companions={active:{kind:"dragon",variant:3},support:{kind:"rat",variant:0},firstWins:10,
    members:{dragon:{wins:2400,colors:[1,2,3]},rat:{wins:220,colors:[0],supportHalf:true},
      gel:{wins:1,rank:"S",bond:49,colors:[1]}},
    pending:{id:offerId,kind:"bat",variant:0},queuedOffers:[{id:"c".repeat(32),kind:"mirror-moth",variant:0}]};
  const state=rules.load({companions},false,null,1);
  const book=state.companions;
  assert.deepEqual(activeCompanion(book),{kind:"dragon",variant:3,rank:"B",wins:2400,level:99,colors:[1,2,3]});
  assert.equal(activeCompanion(book,"support").rank,"B");
  assert.deepEqual(book.members.rat,{wins:220,colors:[0],rank:"B",bond:0,supportHalf:true});
  assert.equal(book.members.gel.bond,49);
  assert.equal(book.members.gel.rank,"S");
  assert.equal(book.pending.rank,"B");
  recruit(state);
  assert.equal(book.members.bat.rank,"B");
  assert.equal(book.pending.rank,"B");
});
test("duplicates preserve training and team, register new colors and upgrade only on a better draw",()=>{
  const book=initialCompanions(),state={companions:book};
  victory(book,"gel",0,2);recruit(state);
  victory(book,"fairy",1,0,50);recruit(state);
  const member=book.members.fairy;
  member.wins=220;
  member.supportHalf=true;
  assert.equal(victory(book,"fairy",2,10,99).companionRank,undefined);
  assert.equal(victory(book,"fairy",1,50,99,true).companionRank,undefined);
  assert.deepEqual(member,{wins:220,colors:[1,2],rank:"B",bond:0,supportHalf:true});
  const lower=victory(book,"fairy",2,9,49);
  assert.deepEqual(lower.companionRank,{kind:"fairy",previousRank:"B",rolledRank:"C",rank:"B",bond:1});
  const better=victory(book,"fairy",3,49,75,true);
  assert.deepEqual(better.companionColor,{kind:"fairy",variant:3});
  assert.deepEqual(better.companionRank,{kind:"fairy",previousRank:"B",rolledRank:"S",rank:"S",bond:0});
  assert.deepEqual(member,{wins:220,colors:[1,2,3],rank:"S",bond:0,supportHalf:true});
  assert.equal(book.active.kind,"gel");
  assert.equal(book.pending,null);
  book.support={kind:"fairy",variant:1};
  victory(book,"fairy",1,0,99);
  assert.deepEqual(activeCompanion(book,"support"),{kind:"fairy",variant:1,wins:221,level:30,colors:[1,2,3],rank:"SS"});
});
test("equal or lower rolls build a species' bond through each threshold and stop at SS",()=>{
  const book=initialCompanions(),state={companions:book};
  victory(book,"dragon",0,0);recruit(state);
  const member=book.members.dragon;
  for(const [threshold,previousRank,rank] of [[5,"C","B"],[10,"B","A"],[20,"A","S"],[50,"S","SS"]]) {
    for(let n=1;n<threshold;n++) {
      victory(book,"dragon",0,0,0);
      assert.equal(member.rank,previousRank);
      assert.equal(member.bond,n);
    }
    const event=victory(book,"dragon",0,0,0);
    assert.match(event.messages.join(" "),/絆の力で昇格/);
    assert.equal(member.rank,rank);
    assert.equal(member.bond,0);
  }
  const max=victory(book,"dragon",2,0,99);
  assert.deepEqual(member,{wins:86,colors:[0,2],rank:"SS",bond:0});
  assert.equal(max.companionRank,undefined);
});
test("rare cave species have independent 25% offers and a permanent guarantee from kill five",()=>{
  const kinds=Object.keys(COMPANIONS).filter(kind=>COMPANIONS[kind].source==="rareCave");
  assert.deepEqual(kinds,["bell-crab","mirror-moth","star-stag"]);
  assert.equal(Object.keys(COMPANIONS).length,18);
  for(const kind of kinds) {
    const book=initialCompanions(),state={companions:book};
    victory(book,kind,1,0);
    assert.equal(book.pending,null);
    assert.equal(book.rareWins,undefined);
    for(let n=1;n<=4;n++) {
      victory(book,kind,0,25);
      assert.equal(book.pending,null);
      assert.equal(book.rareWins[kind],n);
    }
    victory(book,kind,0,99);
    assert.equal(book.pending.kind,kind);
    recruit(state,false);
    victory(book,kind,0,99);
    recruit(state);
    assert.deepEqual(activeCompanion(book),{kind,variant:0,level:1,wins:0,colors:[0],rank:"C"});
    assert.throws(()=>select(state,kind,1));
    victory(book,kind,0,99,99);
    assert.equal(book.members[kind].rank,"SS");
    assert.equal(book.members[kind].wins,1);
    assert.equal(book.pending,null);
    assert.equal(book.firstWins,0);
    const lucky=initialCompanions();
    victory(lucky,kind,0,24);
    assert.equal(lucky.pending.kind,kind);
    assert.equal(lucky.rareWins[kind],1);
  }
});
test("rare and ordinary offers wait for each other without losing the first-ten guarantee or changing followers",()=>{
  const book=initialCompanions(),state={companions:book};
  let id=0;
  function win(kind,roll) {
    recordCompanionVictory(book,{kind,variant:0},{messages:[]},String(++id).padStart(32,"0"),roll);
  }
  function answer(accept) {
    applyCompanionOrder(state,{action:"recruitCompanion",offerId:book.pending.id,accept},requireState);
  }
  win("star-stag",0);
  const first=book.pending;
  for(let i=0;i<10;i++)win("gel",99);
  for(let i=0;i<6;i++)win("mirror-moth",99);
  for(let i=0;i<4;i++)win("bell-crab",99);
  assert.deepEqual(book.rareWins,{"star-stag":1,"mirror-moth":5,"bell-crab":4});
  assert.equal(book.pending,first);
  assert.deepEqual(book.queuedOffers.map(row=>row.kind),["gel","mirror-moth"]);
  answer(true);
  assert.equal(book.active.kind,"star-stag");
  win("bell-crab",99);
  answer(false);
  assert.equal(book.pending.kind,"mirror-moth");
  answer(true);
  assert.equal(book.pending.kind,"bell-crab");
  answer(true);
  assert.equal(book.pending,null);
  assert.equal(book.queuedOffers,undefined);
  assert.equal(book.active.kind,"star-stag");
  assert.equal(book.members["star-stag"].wins,1);
  win("gel",99);
  assert.equal(book.pending,null);
});

test("only the follower grows; caught colors share a level and the guild can rest the follower",()=>{
  const book=initialCompanions(), state={companions:book};
  victory(book,"gel",1,0);recruit(state);
  victory(book,"dragon",0,0);recruit(state);
  assert.equal(book.active.kind,"gel");
  const event=victory(book,"dragon",2);
  assert.deepEqual(event.companionColor,{kind:"dragon",variant:2});
  assert.deepEqual(book.members,{gel:{wins:2,colors:[1],rank:"C",bond:0},dragon:{wins:0,colors:[0,2],rank:"C",bond:0}});
  assert.equal(victory(book,"gel",1).companionLevel.level,2);
  assert.equal(victory(book,"dragon",2).companionColor,undefined);
  assert.throws(()=>select(state,"dragon",1));
  state.run={revision:7};
  assert.throws(()=>select(state,"dragon",2));
  state.run=null;
  select(state,"dragon",2);victory(book);select(state,null);victory(book);
  assert.equal(book.members.dragon.wins,1);assert.equal(book.active,null);
  victory(book,"wolf",1,0);recruit(state);
  assert.equal(book.active,null,"a rested party is preserved on later recruits");
  select(state,"dragon",0);
  assert.deepEqual(activeCompanion(book),{kind:"dragon",variant:0,wins:1,level:1,colors:[0,2],rank:"C"});
  assert.match(victory(book,"dragon",1).messages.join(" "),/＋5% → ＋10%.*宵闇/);
  assert.match(victory(book,"dragon",3).messages.join(" "),/＋10% → ＋15%.*最大強化/);
  assert.equal(victory(book,"dragon",3).companionColor,undefined);
  assert.deepEqual(activeCompanion(book).colors,[0,1,2,3]);
  book.members.dragon.wins=219;
  assert.match(victory(book).messages.join(" "),/Lv.30.*固有特技.*強くなった/);
});
test("level anchors use cumulative wins, thresholds are strictly increasing and cap at 99",()=>{
  for(const [level,wins] of [[1,0],[10,30],[30,220],[50,650],[75,1400],[99,2400]]) {
    assert.equal(companionProgress(wins).level,level);
    if(wins)assert.equal(companionProgress(wins-1).level,level-1);
  }
  let progress=companionProgress(0);
  while(progress.nextWins!==null) {
    assert.ok(progress.nextWins>progress.wins);
    const next=companionProgress(progress.nextWins);
    assert.equal(next.level,progress.level+1);
    progress=next;
  }
  assert.deepEqual(companionProgress(9999),{level:99,wins:2400,nextWins:null});
});
test("guild edits both slots atomically, accepting legacy selections without losing a compatible support",()=>{
  const members=Object.fromEntries(["skeleton","rat","gel"].map(kind=>[kind,{wins:0,colors:[0,2]}]));
  const state={companions:{members,active:{kind:"skeleton",variant:2}},sequence:7};
  const support={kind:"gel",variant:0};
  const change=(kind,second,extra={})=>applyCompanionOrder(state,
    rules.parse({action:"selectCompanion",requestId,kind,variant:2,support:second,...extra}),requireState);
  assert.equal(activeCompanion(state.companions,"support"),null);
  change("skeleton",support,{expectedSequence:7});
  assert.deepEqual(activeCompanion(state.companions,"support"),{...support,level:1,wins:0,colors:[0,2],rank:"B"});
  const baseline=structuredClone(state);
  for(const args of [["skeleton",{kind:"skeleton",variant:0}],["rat",{kind:"gel",variant:1}],
    ["rat",{kind:"dragon",variant:0}],["rat",support,{expectedSequence:6}],[null,support]]) {
    assert.throws(()=>change(...args));
    assert.deepEqual(state,baseline);
  }
  select(state,"rat",0);
  assert.deepEqual(state.companions.support,support);
  change("gel",{kind:"rat",variant:2});
  assert.equal(state.companions.active.kind,"gel");assert.equal(state.companions.support.kind,"rat");
  select(state,"rat",2);
  assert.equal(state.companions.support,null);
  change("rat",support);
  select(state,null);
  assert.equal(state.companions.active,null);assert.equal(state.companions.support,null);
});
test("support training banks half victories per species across swaps, level ups, and old saves",()=>{
  const book={active:{kind:"rat",variant:0},support:{kind:"gel",variant:0},
    members:{rat:{wins:1,colors:[0]},gel:{wins:2,colors:[0]},bat:{wins:0,colors:[0]}}};
  const win=()=>victory(book,"rat");
  win();assert.deepEqual(book.members.gel,{wins:2,colors:[0],supportHalf:true});
  book.support={kind:"bat",variant:0};win();
  assert.equal(book.members.gel.wins,2);assert.equal(book.members.bat.supportHalf,true);
  book.support={kind:"gel",variant:0};
  const event=win();
  assert.deepEqual(event.supportCompanionLevel,{level:2,kind:"gel"});
  assert.deepEqual(book.members.gel,{wins:3,colors:[0]});
  assert.equal(book.members.rat.wins,4);
  book.members.rat.wins=2;book.members.gel={wins:2,colors:[0],supportHalf:true};
  const both=win();
  assert.deepEqual([both.companionLevel,both.supportCompanionLevel],[{kind:"rat",level:2},{kind:"gel",level:2}]);
  assert.match(both.messages.join(" "),/大ネズミ.*しずくスライム/);
  book.members.gel.wins=2399;
  win();win();win();
  assert.deepEqual(book.members.gel,{wins:2400,colors:[0]});
});
test("recruitment orders accept only offer decisions or catalogued family and color",()=>{
  for(const invalid of [
    {action:"recruitCompanion",offerId:"f",accept:true},
    {action:"recruitCompanion",offerId,accept:"false"},
    {action:"selectCompanion",kind:"__proto__",variant:0},
    {action:"selectCompanion",kind:"gel",variant:4},
    {action:"selectCompanion",kind:"unknown-boss",variant:0},
    {action:"selectCompanion",kind:"gel",variant:0,support:{kind:"rat",variant:4}},
    {action:"selectCompanion",kind:"gel",variant:0,support:{kind:"bell-crab",variant:1}},
    {action:"selectCompanion",kind:"gel",variant:0,support:"rat"},
    {action:"selectCompanion",kind:"gel",variant:0,support:{kind:"__proto__",variant:0}},
  ])assert.throws(()=>rules.parse({...invalid,requestId}));
  assert.deepEqual(rules.parse({action:"selectCompanion",kind:"leviathan",variant:0,requestId}),
    {action:"selectCompanion",kind:"leviathan",variant:0});
  assert.deepEqual(rules.parse({action:"recruitCompanion",offerId,accept:false,requestId}),
    {action:"recruitCompanion",offerId,accept:false});
});

function fight(level,enemyHp=800) {
  const game=core.createGame({seed:137,xp:battle.MAX_ADVENTURE_XP});
  core.setGearLoadout(game,{
    weapon:{id:"lr",gearId:"dawn-brand",level:3,abilities:[{id:"multiHit",value:25},{id:"critRate",value:7},{id:"lifeSteal",value:15}]},
    shield:null,
  });
  game.hp=60;
  game.battle={...battle.createEncounter(1,()=>0),hp:enemyHp,maxHp:enemyHp,attack:1,armor:0};
  if(level)game.activeCompanion={kind:"dragon",variant:3,level};
  return game;
}
test("one support roll per surviving target; support uses a single normal hit and grants no extra drain",()=>{
  const normal=fight(0), normalHit=battle.battleTurn(normal,"attack",()=>99).attack.hits[0].damage;
  for(const [level,part] of [[1,.25],[99,.4]]) {
    const base=fight(0), withFriend=fight(level);
    const ref=battle.battleTurn(base,"attack",()=>0);
    let calls=0;
    const result=battle.battleTurn(withFriend,"attack",()=>0,0,()=>{calls++;return 24;});
    assert.equal(calls,1);
    assert.equal(result.attack.hits.length,2);
    assert.ok(result.attack.hits.every(hit=>hit.critical));
    assert.deepEqual(result.attack,ref.attack);
    assert.deepEqual(result.assist,{kind:"dragon",variant:3,damage:Math.round(normalHit*part)});
    assert.equal(base.battle.hp-withFriend.battle.hp,result.assist.damage);
    assert.equal(base.hp,withFriend.hp);
    assert.deepEqual(result.enemyStrike,{kind:"gel",variant:0,intent:"attack"});
    assert.equal(battle.battleTurn(fight(level),"attack",()=>99,0,()=>25).assist,undefined);
  }
  const kill=fight(99,normalHit+1);
  const killEvent=battle.battleTurn(kill,"attack",()=>99,0,()=>0);
  assert.equal(killEvent.outcome,"victory");assert.equal(killEvent.assist.damage,1);
  assert.equal(killEvent.enemyStrike,undefined);
  assert.equal(battle.battleTurn(kill,"attack",()=>99),null);
  const never=()=>assert.fail("no support roll expected");
  for(const action of ["guard","herb","meal","flee"])assert.equal(battle.battleTurn(fight(99),action,()=>99,10,never).assist,undefined);
  assert.equal(battle.battleTurn(fight(99,1),"attack",()=>99,0,never).assist,undefined);
});

test("authoritative victory saves an offer, poison victory credits the follower and death preserves the journal",()=>{
  const state=rules.load({},false,null,1);
  state.adventure.xp=battle.MAX_ADVENTURE_XP;
  rules.apply(state,{action:"startRun"},{requestId,seed:1234,balance:0});
  const command=action=>rules.apply(state,{action:"runTurn",runId:requestId,revision:state.run.revision,command:{type:"battle",action}},
    {requestId,seed:0,balance:0,recruitRoll:0,rankRoll:95}).event;
  const enemy=()=>({...battle.createEncounter(1,()=>0),hp:1});
  state.run.snapshot.battle=enemy();
  assert.equal(command("attack").outcome,"victory");
  const offer=state.companions.pending;
  assert.equal(offer.kind,"gel");
  const before=state.run.revision;
  rules.apply(state,{action:"recruitCompanion",offerId:offer.id,accept:true},{requestId,balance:0});
  assert.equal(state.run.revision,before+1);
  state.run.snapshot.battle={...enemy(),variant:2,enemyPoison:2};
  const poison=command("guard");
  assert.equal(poison.outcome,"victory");assert.equal(poison.xpGain,0);
  assert.deepEqual(poison.companionColor,{kind:"gel",variant:2});
  assert.equal(state.companions.members.gel.wins,1);
  state.run.snapshot.hp=1;
  state.run.snapshot.battle={...enemy(),attack:99};
  assert.equal(command("guard").reason,"exhausted");
  assert.equal(state.run,null);assert.equal(state.gear.length,0);
  assert.deepEqual(activeCompanion(state.companions),{kind:"gel",variant:0,wins:1,level:1,colors:[0,2],rank:"S"});
  assert.equal(state.companions.members.gel.bond,1);
  assert.deepEqual(state.companions.members.gel.colors,[0,2]);
});
