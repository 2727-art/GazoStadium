"use strict";
const assert=require("node:assert/strict");
const test=require("node:test");
const q=require("../quest-engine/game-core.mjs");
const combat=require("../quest-engine/dungeon-battle.mjs");
const {initialFishing,applyFishing}=require("../quest-fishing");
const {applyLake}=require("../quest-lake");
const {convertProgress,validateProgress}=require("../quest-fishing-progress");
const {invalidReason}=require("../quest-fishing-save");

const end=Date.parse("2027-01-08T00:00:00+09:00");
const draw=rank=>({day:"2027-01-07",rank,expiresAt:end});

test("武運長久 multiplies attack and defense after equipment and blessings without affecting HP",()=>{
  const g=q.createGame({xp:combat.MAX_ADVENTURE_XP,blessings:{attack:10,defense:10,vitality:10}});
  q.setGearLoadout(g,{weapon:{id:"s",gearId:"iron-sword",level:0},shield:{id:"h",gearId:"iron-shield",level:0}});
  const normal=q.combatStats(g);
  for(const rank of ["power","super"]){
    g.newYearRank=rank;
    assert.deepEqual(q.combatStats(g),{hp:normal.hp,attack:normal.attack*1.1,defense:normal.defense*1.1});
    g.hp=80;
    g.battle={...combat.createEncounter(1,()=>0),hp:1000,maxHp:1000,attack:100,armor:10};
    const event=combat.battleTurn(g,"attack",()=>99);
    assert.equal(event.attack.hits[0].damage,Math.round(normal.attack*1.1-10));
    assert.equal(g.hp,80-Math.round(100-normal.defense*1.1));
  }
  g.newYearRank=null;
  assert.deepEqual(q.combatStats(g),normal);
});

test("初日の出 stacks with adventure and shrine bonuses, retaining fractional XP and the cap",()=>{
  for(const rank of ["great","super","power"]){
    const g=q.createGame({blessings:{adventure:2}});
    g.newYearRank=rank;
    g.challengeGrace=true;
    g.floor=1;
    g.battle={...combat.createEncounter(1,()=>0),hp:1};
    const event=combat.battleTurn(g,"attack",()=>99);
    assert.equal(event.outcome,"victory");
    assert.equal(g.xp*100+g.xpRemainder,8*(rank==="power"?109:139));
    g.xp=combat.MAX_ADVENTURE_XP-1;
    g.battle={...combat.createEncounter(1,()=>0),hp:1};
    assert.equal(combat.battleTurn(g,"attack",()=>99).xpGain,1);
    assert.equal(g.xpRemainder,0);
  }
});

function stairs(g,direction){
  g.stepsToEncounter=1000;
  assert.ok(q.walkToLandmark(g,direction));
  while(g.path.length)q.tickPath(g);
}
test("宝船 adds 15 points to new rolls only, respecting checkpoints, reloads, claims and expiry",()=>{
  for(const rank of ["treasure","super"]){
    const g=q.createGame();
    g.newYearRank=rank;
    q.setGearLoadout(g,{weapon:{id:"s",gearId:"wood-sword",level:0},shield:{id:"h",gearId:"wood-shield",level:0},
      legs:{id:"l",gearId:"legs-star",level:0,abilities:[{id:"chestChance",value:8}]}});
    q.beginExpedition(g,13,30);
    assert.equal(g.chestBonus,23);
    assert.equal(g.dungeon.chest,null);
    stairs(g,"down");
    assert.equal(g.floor,31);
    assert.equal(q.generateDungeon(g.seed,g.floor).chest,null);
    const chest=g.dungeon.chest;
    assert.ok(chest);
    const snapshot=q.serializeExpedition(g);
    assert.equal(snapshot.newYearRank,undefined);
    g.newYearRank=null;
    q.restoreExpedition(g,snapshot);
    assert.deepEqual(g.dungeon.chest,chest);
    g.lootedSources.add("31:chest");
    stairs(g,"up");
    assert.equal(g.floor,30);
    assert.equal(g.dungeon.chest,null);
    assert.equal(g.chestBonus,8);
    stairs(g,"down");
    assert.equal(g.dungeon.chest.opened,true);
    assert.equal(q.replayCommand(g,{type:"chest",x:chest.x,y:chest.y}),null);
  }
});

test("福招き multiplies the final regular drop rate, keeps previous finds and caps at 100%",()=>{
  for(const rank of ["loot","super"]){
    assert.equal(q.monsterDropChance(0,false,rank),.12);
    assert.equal(q.monsterDropChance(0,true,rank),.18);
    assert.equal(q.monsterDropChance(5000,false,rank),1);
  }
  assert.equal(q.monsterDropChance(0,false,"treasure"),.08);
  function victory(seed,rank) {
    const g=q.createGame({seed});
    g.floor=10;g.zone="dungeon";g.newYearRank=rank;
    g.battle={...combat.createEncounter(10,()=>0),hp:1};
    return q.replayCommand(g,{type:"battle",action:"attack"}).loot;
  }
  let retained=0,extra=0;
  for(let seed=1;seed<=512;seed++){
    const normal=victory(seed,null),boosted=victory(seed,"loot");
    if(normal){assert.deepEqual(normal,boosted);retained++;}
    else if(boosted)extra++;
  }
  assert.ok(retained && extra);
});

test("大漁祈願 stacks with river mastery and stops on the settlement at midnight",()=>{
  for(const rank of ["fish","super"]){
    const state={blessings:{fishing:10},fishing:initialFishing(),gear:[],newYear:draw(rank)};
    for(const [i,now] of [end-500,end-100,end].entries()){
      const castId="new-year-river-cast-"+i;
      state.fishing.cast={id:castId,biteAt:now-100,endsAt:now+100,direction:"left"};
      const event=applyFishing(state,{action:"reelLine",direction:"right",castId},
        {now,receivedAt:now,roll:limit=>limit===100?99:0},assert.ok).event;
      assert.equal(event.xpGained,now<end?1.7:1.2);
    }
    assert.equal(state.fishing.xp,4);
    assert.equal(state.fishing.xpRemainder,60);
    assert.equal(state.fishing.journal.minnow.count,3);
  }
});

test("lake half points carry between eligible catches without changing river, journal or cat XP",()=>{
  const lake={boat:true,away:true,companion:{coatId:0,name:"ミケ",exp:0,selectedForm:0,auto:true},
    rod:"bamboo",upgrades:{},coins:0,baits:{}};
  const fishing={...initialFishing(),schemaVersion:2,lake,progressV2:convertProgress(0,{remainder:0,catches:0})};
  const gear=[{id:"first-wood-sword",gearId:"wood-sword",level:0},{id:"first-wood-shield",gearId:"wood-shield",level:0}];
  const state={gear,equipped:{weapon:gear[0].id,shield:gear[1].id},sequence:0,equipmentVersion:1,fishing,newYear:draw("fish")};
  function act(order,at,id){
    return applyLake(state,order,{now:at,receivedAt:at,requestId:id,roll:n=>n-1,
      skyAt:()=>({season:1,time:1,weather:0,run:6})},assert.ok).event;
  }
  for(let i=0;i<3;i++){
    const now=end-100000+i*50000;
    const id="new-year-lake-cast-"+i;
    act({action:"castLake",habitat:"灯りの浅瀬",kind:"boat",season:1,time:1,weather:0,bait:0,target:8},now-40000,id);
    const event=act({action:"reelLake",castId:id,direction:lake.cast.direction==="left"?"right":"left",trace:[]},now);
    assert.equal(event.type,"lakeCatch");
    assert.equal(event.exp,[1,2,1][i]);
    assert.ok(validateProgress(fishing.progressV2,0));
    assert.equal(invalidReason(state),null);
  }
  assert.equal(fishing.progressV2.lakeXp,4);
  assert.equal(fishing.progressV2.lakeCatches,3);
  assert.equal(fishing.xp,0);
  assert.equal(lake.companion.exp,0);
});
