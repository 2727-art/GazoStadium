// Offline balance check against the same movement, battle, and item rules used by the server.
// node functions/scripts/qa-quest-depth.mjs 1024 [80,90,100,110,120 | escape-shield]
// node functions/scripts/qa-quest-depth.mjs 512 direct
// node functions/scripts/qa-quest-depth.mjs 4096 companions
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {applyQuestItem,beginExpedition,createGame,gearDrop,maxHp,replayCommand,setGearLoadout,tickPath,walkToLandmark} from '../quest-engine/game-core.mjs';
import {MAX_ADVENTURE_XP} from '../quest-engine/dungeon-battle.mjs';
import {GEAR_ABILITIES,validGearAbilities} from '../quest-engine/gear-catalog.mjs';

function maxRollItem(gearId,ids) {
  const abilities=ids.map(id=>({id,value:GEAR_ABILITIES[id].ranges[3][1]}));
  assert.ok(validGearAbilities(gearId,abilities),gearId+' '+ids.join(','));
  return {id:gearId,gearId,level:3,abilities};
}

export function loadout(weapon,shield) {
  return {weapon:maxRollItem('dawn-brand',weapon),shield:maxRollItem('sun-disc',shield)};
}

// A different seed per trial; identical dungeons and turn rolls across configurations.
function trialSeed(index,startFloor) {
  return (Math.imul(index+1,0x9e3779b1)^Math.imul(startFloor,0x85ebca6b))>>>0;
}

export function dive({seed,startFloor,targetFloor,gear,herbs=20,tactic='attack',healTo=1,grade=0}) {
  const game=createGame({xp:MAX_ADVENTURE_XP,grade,seed});
  setGearLoadout(game,gear);
  const cap=maxHp(game);
  game.hp=cap; // Inn before departure, wearing the very same shield.
  assert.equal(beginExpedition(game,seed,startFloor).type,'enter');
  let peak=startFloor,encounters=0,usedHerbs=0,firstWon=null;
  while(game.floor<targetFloor) {
    if(!game.path.length)assert.ok(walkToLandmark(game,'down'),'unreachable stairs at '+seed+'/'+game.floor);
    const event=tickPath(game);
    assert.ok(event && !event.damage,'unexpected event on safe stair path');
    peak=Math.max(peak,game.floor);
    if(!game.battle)continue;
    encounters++;
    let turn;
    while(game.battle)turn=replayCommand(game,{type:'battle',action:tactic});
    if(firstWon===null)firstWon=turn.outcome==='victory';
    if(game.zone==='town')return {cleared:false,peak,encounters,firstWon,usedHerbs};
    while(usedHerbs<herbs && Math.floor(cap*healTo)-game.hp>=10) {
      assert.equal(applyQuestItem(game,'herb').type,'heal');
      usedHerbs++;
    }
  }
  assert.equal(applyQuestItem(game,'scroll').reason,'scroll');
  return {cleared:true,peak,encounters,firstWon,usedHerbs};
}

export function evaluate(startFloor,trials,gear,{seedOffset=65536,...options}={}) {
  let cleared=0,fights=0,firstWins=0,firstFights=0;
  const peaks=[];
  for(let i=0;i<trials;i++) {
    const run=dive({seed:trialSeed(i+seedOffset,startFloor),startFloor,targetFloor:startFloor+10,gear,...options});
    if(run.cleared)cleared++;
    if(run.firstWon!==null) {
      firstFights++;
      if(run.firstWon)firstWins++;
    }
    fights+=run.encounters;
    peaks.push(run.peak);
  }
  peaks.sort((a,b)=>a-b);
  return {startFloor,targetFloor:startFloor+10,trials,cleared,firstWins,firstFights,
    medianPeak:peaks[Math.floor((trials-1)*.5)],avgEncounters:+(fights/trials).toFixed(2)};
}

// A character who dies loses the gear. Do not give them another free attempt.
export function wholeJourney(trials,gear,options) {
  const peaks=[];
  const banked={};
  const testHorizon=300;
  for(let i=0;i<trials;i++) {
    let startFloor=1,targetFloor=10;
    for(;;) {
      const run=dive({seed:trialSeed(i+65536,startFloor),startFloor,targetFloor,gear,...options});
      if(!run.cleared) {peaks.push(run.peak);break;}
      banked[targetFloor]=(banked[targetFloor] || 0)+1;
      if(targetFloor===testHorizon) {peaks.push(run.peak);break;}
      startFloor=targetFloor;
      targetFloor+=10;
    }
  }
  peaks.sort((a,b)=>a-b);
  const percentile=fraction=>peaks[Math.floor((peaks.length-1)*fraction)];
  return {trials,testHorizon,banked,lowest:peaks[0],p10:percentile(.1),median:percentile(.5),p90:percentile(.9),highest:peaks.at(-1)};
}

const shield=['heavyResist','defense','lastStandDefense'];
const builds={
  lowHpDrain:loadout(['lastStandAttack','lifeSteal','lifeSteal'],shield),
  multiDrain:loadout(['multiHit','multiHit','lifeSteal'],shield),
  doubleDrain:loadout(['multiHit','lifeSteal','lifeSteal'],shield),
  poisonCombo:loadout(['poisonStrike','multiHit','multiHit'],shield),
  critical:loadout(['multiHit','critRate','critDamage'],shield),
};
const escapeGear=loadout(['lastStandAttack','lifeSteal','lifeSteal'],['endure','heavyResist','maxHpPercent']);

if(import.meta.url===pathToFileURL(process.argv[1] || '').href) {
  const trials=Number(process.argv[2] || 512);
  assert.ok(Number.isSafeInteger(trials) && trials>0);
  if(process.argv[3]==='hero') {
    const gear=builds.lowHpDrain;
    const plain=Object.fromEntries(Object.entries(gear).map(([slot,item])=>[slot,{...item,abilities:[]}]));
    for(const floor of [220,230,240,250])
      console.log(JSON.stringify({grade:5,...evaluate(floor,trials,gear,{grade:5,healTo:.3})}));
    console.log(JSON.stringify({grade:5,affixes:false,...evaluate(240,trials,plain,{grade:5})}));
    process.exit(0);
  }
  if(process.argv[3]==='companions') {
    for(const floor of [50,100,150]) {
      const wins=[0,0,0], levels=[0,1,99];
      for(let i=0;i<trials;i++) {
        const seed=trialSeed(i+65536,floor);
        const game=createGame({seed,xp:MAX_ADVENTURE_XP});
        setGearLoadout(game,builds.lowHpDrain);
        game.hp=maxHp(game);
        beginExpedition(game,seed,floor);
        game.stepsToEncounter=1;
        walkToLandmark(game,'down');
        assert.equal(tickPath(game).type,'encounter');
        for(const [index,level] of levels.entries()) {
          const duel={...game,battle:{...game.battle},activeCompanion:level?{kind:'gel',variant:0,level}:null};
          while(duel.battle)replayCommand(duel,{type:'battle',action:'attack'});
          if(duel.zone==='dungeon')wins[index]++;
        }
      }
      console.log(JSON.stringify({floor,trials,levels,wins}));
    }
    process.exit(0);
  }
  const affixes=item=>item.abilities.map(({id,value})=>id+'='+value).sort();
  for(const [item,seed] of [[builds.lowHpDrain.weapon,2809395481],[builds.lowHpDrain.shield,2816989021],[escapeGear.shield,1045026]]) {
    const drop=gearDrop(seed,20,'chest');
    assert.equal(drop.gearId,item.gearId);
    assert.deepEqual(affixes(drop),affixes(item));
  }
  if(process.argv[3]==='escape-shield') {
    for(const floor of [120,150,170])
      console.log(JSON.stringify({name:'escapeShield',...evaluate(floor,trials,escapeGear,{tactic:'flee'})}));
    console.log(JSON.stringify({name:'escapeShieldJourney',...wholeJourney(trials,escapeGear,{tactic:'flee'})}));
    process.exit(0);
  }
  if(process.argv[3]==='direct') {
    const peaks=[];
    for(let i=0;i<trials;i++) {
      const seed=(Math.imul(500000+i,0x9e3779b1)^0x6281a9ae)>>>0;
      peaks.push(dive({seed,startFloor:1,targetFloor:200,gear:builds.lowHpDrain,healTo:.3}).peak);
    }
    peaks.sort((a,b)=>a-b);
    console.log(JSON.stringify({name:'continuousFromB1',trials,testHorizon:200,lowest:peaks[0],
      median:peaks[Math.floor((trials-1)*.5)],p90:peaks[Math.floor((trials-1)*.9)],highest:peaks.at(-1)}));
    process.exit(0);
  }
  const floors=(process.argv[3] || '80,90,100,110,120').split(',').map(Number);
  assert.ok(floors.every(n=>Number.isSafeInteger(n) && n>=10 && n%10===0));
  // For the low-HP build, save herbs until a full 10-HP dose fits below the 30% bonus threshold.
  // Other attack builds use herbs after combat whenever they recover the full 10 HP.
  const scenarios=[
    ...Object.entries(builds).map(([name,gear])=>({name,gear,options:{healTo:name==='lowHpDrain' ? 0.3 : 1}})),
    {name:'lowHpDrainWithoutHerbs',gear:builds.lowHpDrain,options:{herbs:0}},
    {name:'escape',gear:builds.lowHpDrain,options:{tactic:'flee'}},
  ];
  for(const {name,gear,options} of scenarios)for(const startFloor of floors)
    console.log(JSON.stringify({name,...evaluate(startFloor,trials,gear,options)}));
  console.log(JSON.stringify({name:'lowHpDrainJourney',...wholeJourney(trials,builds.lowHpDrain,{healTo:.3})}));
  console.log(JSON.stringify({name:'escapeJourney',...wholeJourney(trials,builds.lowHpDrain,{tactic:'flee'})}));
}
