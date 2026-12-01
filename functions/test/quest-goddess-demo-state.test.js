"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {createGoddessDemoPlayer, createGoddessDemoStore} = require("../../quest/goddess-demo-state.mjs");
const {validGearAbilities} = require("../../quest/gear-catalog.mjs");

const adventurer = createGoddessDemoPlayer();
const hero = createGoddessDemoPlayer("hero");
const minute = 60_000;
function localDemo(at = "2026-12-01T20:00:00+09:00") {
  let time = Date.parse(at);
  const entries = new Map();
  const storage = {getItem:key => entries.get(key) ?? null, setItem:(key,value) => entries.set(key,value)};
  const open = () => createGoddessDemoStore({storage, now:() => time});
  return {store:open(), open, entries, advance:ms => {time += ms;}};
}
async function action(store, player, command) {
  const {active} = store.view(player);
  return store.act(player,active.id,active.revision,command);
}
async function rankedScore(store, player) {
  await store.start(player);
  await action(store,player,"attack");
  return (await action(store,player,"retreat")).lastResult.score;
}

test("the two demo loadouts are full promoted characters with independently owned gear", () => {
  for (const player of [adventurer,hero]) {
    assert.ok(player.grade >= 1 && player.activeCompanion.kind);
    for (const item of Object.values(player.gearLoadout)) assert.ok(validGearAbilities(item.gearId,item.abilities));
  }
  assert.notEqual(adventurer.id,hero.id);
  assert.notEqual(adventurer.gearLoadout.weapon,createGoddessDemoPlayer().gearLoadout.weapon);
});

test("view and a locked encounter consume nothing; only the daily start claims the account's slot", async () => {
  const {store,entries} = localDemo();
  assert.equal(store.view(adventurer).available,true);
  const beginner = {...adventurer,grade:0};
  assert.equal(store.view(beginner).unlocked,false);
  await assert.rejects(store.start(beginner),/昇級/);
  assert.equal(entries.size,0);
  const first = await store.start(adventurer);
  assert.equal(first.active.revision,0);
  assert.equal(first.available,false);
  assert.equal((await store.start(adventurer)).active.id,first.active.id);
  assert.equal((await store.startPractice(adventurer)).active.id,first.active.id);
  assert.deepEqual(first.board,[]);
});

test("reload and duplicate or out-of-order commands retain the last committed turn and frozen gear", async () => {
  const {store,open} = localDemo();
  const player = {...adventurer,hp:3};
  const first = (await store.start(player)).active;
  const next = await store.act(player,first.id,0,"attack");
  assert.equal(next.active.revision,1);
  assert.ok(next.active.score > 0);
  const changed = {...player,gearLoadout:hero.gearLoadout};
  assert.deepEqual(open().view(changed).active,next.active);
  assert.deepEqual((await open().act(changed,first.id,0,"guard")).active,next.active);
  await assert.rejects(open().act(hero,first.id,1,"guard"),/開き直し/);
  const done = await open().act(changed,first.id,1,"retreat");
  assert.equal(done.todayResult.score,next.active.score);
  assert.equal(done.community.damage,next.active.score);
  assert.equal(done.best.rank,1);
  assert.deepEqual((await open().act(changed,first.id,1,"retreat")).community,done.community);
  assert.equal((await store.start(player)).active,null);
  assert.equal(player.hp,3);
});

test("practice before or after daily play has no effect on scores and can be played repeatedly", async () => {
  const {store} = localDemo();
  assert.equal((await store.startPractice(hero)).available,true);
  await action(store,hero,"attack");
  const practice = await action(store,hero,"retreat");
  assert.equal(practice.lastResult.mode,"practice");
  assert.equal(practice.todayResult,null);
  assert.equal(practice.community.damage,0);
  const score = await rankedScore(store,hero);
  await store.startPractice(hero);
  await action(store,hero,"attack");
  const final = await action(store,hero,"retreat");
  assert.equal(final.best.score,score);
  assert.equal(final.todayResult.mode,"ranked");
  assert.equal((await store.startPractice(hero)).active.mode,"practice");
});

test("simultaneous tabs get the same daily battle and only the first of two commands at one revision is applied", async () => {
  const {store,open} = localDemo();
  const secondTab = open();
  const [a,b] = await Promise.all([store.start(hero),secondTab.start(hero)]);
  assert.equal(a.active.id,b.active.id);
  const {id,revision} = a.active;
  await Promise.all([store.act(hero,id,revision,"attack"),secondTab.act(hero,id,revision,"guard")]);
  const settled = store.view(hero).active;
  assert.equal(settled.revision,1);
  await Promise.all([store.act(hero,id,settled.revision,"retreat"),secondTab.act(hero,id,settled.revision,"retreat")]);
  assert.equal(store.view(hero).community.damage,settled.score);
  assert.equal(store.view(hero).board.length,1);
});

test("JST 0:00 resets eligibility; previous day's resumed attempt still belongs to the start date", async () => {
  const {store,advance} = localDemo("2026-12-01T23:59:50+09:00");
  await store.start(adventurer);
  await action(store,adventurer,"attack");
  advance(20_000);
  const done = await action(store,adventurer,"retreat");
  assert.equal(done.lastResult.day,"2026-12-01");
  assert.equal(done.day,"2026-12-02");
  assert.equal(done.todayResult,null);
  assert.equal(done.available,true);
  const newScore = await rankedScore(store,adventurer);
  const next = store.view(adventurer);
  assert.equal(next.community.damage,newScore + done.lastResult.score);
  assert.equal(next.best.score,Math.max(newScore,done.lastResult.score));
  assert.equal(next.board.length,1);
});

test("late Sunday challenge times out with its earned damage; last week locks at Monday 00:10", async () => {
  const {store,advance,open} = localDemo("2026-12-06T23:59:30+09:00");
  const started = (await store.start(adventurer)).active;
  const earned = (await action(store,adventurer,"attack")).active.score;
  advance(9 * minute);
  assert.equal(open().view(hero).previousPending,true);
  assert.deepEqual(open().view(hero).board,[]);
  const mondayScore = await rankedScore(store,hero);
  advance(minute);
  const old = await store.act(adventurer,started.id,1,"attack");
  assert.equal(old.lastResult.status,"expired");
  assert.equal(old.lastResult.score,earned);
  assert.equal(old.active,null);
  assert.equal(old.previousChampion,null);
  advance(30_000);
  const monday = open().view(adventurer);
  assert.equal(monday.previousPending,false);
  assert.equal(monday.previousChampion.score,earned);
  assert.equal(monday.previousChampion.id,adventurer.id);
  assert.equal(monday.community.damage,mondayScore);
  assert.equal(monday.available,true);
});

test("tie order follows time of completion and personal standing remains visible below the top ten", async () => {
  const {store,advance} = localDemo();
  for (let i=0;i<12;i++) {
    const player = {...adventurer,id:"visitor-"+String(30-i),name:"見習い"+i};
    await store.start(player);
    await action(store,player,"retreat");
    advance(20);
    const {board,best} = store.view(player);
    assert.equal(board.length,Math.min(i+1,10));
    assert.equal(best.rank,i+1);
    assert.equal(board[0].id,"visitor-30");
  }
});

test("finishing the communal seal leaves ranked entry open for later players", async () => {
  const {store} = localDemo();
  for (let i=0;store.view(hero).community.rings<3 && i<30;i++) {
    await rankedScore(store,{...hero,id:"hero-"+i});
  }
  const final = store.view(adventurer);
  assert.equal(final.community.rings,3);
  assert.ok(final.community.damage>=final.community.goal);
  assert.equal((await store.start(adventurer)).active.mode,"ranked");
});
