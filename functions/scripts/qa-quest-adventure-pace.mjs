// Reproduce the paced dungeon-training scenario without a wallet or network calls.
// Seeds affect terrain, encounters, enemy attacks and the gear actually found.
import assert from 'node:assert/strict';
import {adventureProgress,applyQuestItem,beginExpedition,createGame,getInteraction,interact,maxHp,
  replayCommand,setGearLoadout,step,tickPath,walkToLandmark} from '../quest-engine/game-core.mjs';
import {GEAR_CATALOG,gearPower} from '../quest-engine/gear-catalog.mjs';
import {MAX_ADVENTURE_XP} from '../quest-engine/dungeon-battle.mjs';

const kit={weapon:{id:'wood-sword',gearId:'wood-sword',level:0},shield:{id:'wood-shield',gearId:'wood-shield',level:0}};
const opposite={up:'down',down:'up',left:'right',right:'left'};

function patrolRoute(game) {
  assert.ok(walkToLandmark(game,'down'));
  // Train just off the entrance, so a wounded character can really walk out.
  const [first,second]=game.path;
  assert.ok(opposite[first] && opposite[second]);
  game.path.length=0;
  return [first,second,opposite[second]];
}

function simulate(seed,legacy,walkHome,grade=0,previous=null,returnToGuild=false) {
  const game=createGame({seed,grade});
  setGearLoadout(game,previous?.gear ?? kit);
  // 105 Pay buys seven scrolls in advance. At a zero balance the inn is
  // free and a wipe allows the starter kit to be earned again at the smith.
  let scrolls=walkHome?0:grade?2:7;
  const counts={steps:0,commands:0,harvested:0,wins:0,retreats:0,deaths:0,pushes:0};
  const milestones={};
  const entrance=previous?.checkpoint ?? 1;
  const goalFor=level=>grade?entrance+10*Math.floor(level/35):Math.max(1,Math.floor(level*.8/10)*10);
  let checkpoint=entrance,run=previous?.run ?? 0,patrol,patrolIndex,goal,leaving=false,reachedGoal=false;
  while(true) {
    const level=adventureProgress(game.xp,grade).level;
    if(level===99 && (!returnToGuild || game.zone==='town'))break;
    if(game.zone==='town') {
      game.hp=maxHp(game);
      goal=goalFor(level);
      beginExpedition(game,(seed+Math.imul(++run,0x9e3779b1))>>>0,checkpoint);
      patrol=patrolRoute(game);patrolIndex=0;leaving=false;reachedGoal=false;
    }
    // A newly eligible checkpoint is attempted after the current training run.
    if(!game.battle && game.floor===checkpoint && goal===checkpoint && game.hp<maxHp(game)*.65)leaving=true;
    if(level===99)leaving=true;
    let event;
    if(game.battle) {
      // Fight while training, and avoid combat on a checkpoint expedition.
      const action=goal>checkpoint || leaving?'flee':'attack';
      counts.commands++;
      event=replayCommand(game,{type:'battle',action});
    } else if(leaving) {
      if(getInteraction(game)?.id==='up')event=interact(game);
      else {
        if(!game.path.length)assert.ok(walkToLandmark(game,'up'));
        event=tickPath(game);counts.steps++;
      }
    } else if(goal>checkpoint) {
      if(!game.path.length)assert.ok(walkToLandmark(game,'down'));
      event=tickPath(game);counts.steps++;
      if(game.floor===goal) {
        reachedGoal=true;
        if(walkHome)leaving=true;
        else {
          assert.ok(scrolls>0);
          event=applyQuestItem(game,'scroll');scrolls--;
        }
      }
    } else {
      event=step(game,patrol[patrolIndex]);
      patrolIndex=patrolIndex===2?1:patrolIndex+1;counts.steps++;
    }
    if(event?.outcome==='victory') {
      counts.wins++;
      if(legacy) {
        // Compare the preceding release with identical maps, AI and timing.
        const legacyXp=Math.min(MAX_ADVENTURE_XP,game.xp-event.xpGain+8+2*(game.floor-1));
        const extraLevels=adventureProgress(legacyXp).level-adventureProgress(game.xp).level;
        game.xp=legacyXp;
        game.hp=Math.min(maxHp(game),game.hp+2*extraLevels);
      }
      if(event.loot) {
        const {gearId,abilities}=event.loot,slot=GEAR_CATALOG[gearId].slot;
        const worn=game.gearLoadout[slot];
        const power=gearPower(gearId),current=gearPower(worn.gearId,worn.level);
        if(power>current || (power===current && (abilities?.length || 0)>(worn.abilities?.length || 0))) {
          setGearLoadout(game,{...game.gearLoadout,[slot]:{id:gearId,gearId,level:0,abilities}});
          counts.harvested++;
        }
      }
      const after=adventureProgress(game.xp,grade).level;
      if(after>level)milestones[after]={...counts};
      if(goalFor(after)>goal)leaving=true;
    } else if(event?.type==='return') {
      if(event.reason==='exhausted') {counts.deaths++;setGearLoadout(game,kit);}
      else if(reachedGoal) {checkpoint=goal;counts.pushes++;}
      counts.retreats++;
    }
    if(run>200000 || counts.steps>3000000)throw Error('Training route did not converge at Lv.'+level+', B'+checkpoint);
  }
  assert.equal(counts.pushes,grade?2:7);
  return {counts,milestones,checkpoint,run,gear:game.gearLoadout};
}

// Inputs are elapsed player time, not server measurements. A return includes
// town movement, resting and entering again. A session includes 10 min in the
// lobby outside of these trips. Changing input speed gives sensitivity bounds.
function hours(c,timing) {
  const playing=c.steps*timing.step+c.commands*timing.command+c.wins*timing.result+
    c.retreats*timing.rest+c.deaths*timing.restart+c.harvested*timing.equip;
  return playing/(60*timing.dungeonMinutes);
}
const reference={step:.65,command:3,result:3,rest:45,restart:45,equip:5,dungeonMinutes:50};
const tuningSeeds=[1789,2357,3571,4637,5501];
const holdoutSeeds=Array.from({length:27},(_,i)=>Math.imul(i+1,0x85ebca6b)>>>0);
const legacy=process.argv.includes('--legacy');
const walkHome=process.argv.includes('--walk-home');
const seeds=[...tuningSeeds,...holdoutSeeds];
function summarize(values) {
  const sorted=values.toSorted((a,b)=>a-b);
  function percentile(p) {
    const i=(sorted.length-1)*p, low=Math.floor(i);
    return +(sorted[low]+(sorted[Math.ceil(i)]-sorted[low])*(i-low)).toFixed(1);
  }
  return {min:percentile(0),p10:percentile(.1),median:percentile(.5),p90:percentile(.9),max:percentile(1)};
}
if(process.argv.includes('--promotions')) {
  const results=seeds.map(seed=>{
    let previous=null,total=0;
    const milestones=[];
    for(let grade=0;grade<5;grade++) {
      previous=simulate(seed,false,walkHome,grade,previous,true);
      total+=hours(previous.counts,reference);
      milestones.push(total);
    }
    return milestones;
  });
  console.log(JSON.stringify({seeds:seeds.length,timing:reference,
    hoursToPromotion:Array.from({length:5},(_,index)=>summarize(results.map(row=>row[index])))},null,2));
  process.exit(0);
}
const cases=seeds.map(seed=>simulate(seed,legacy,walkHome));
const totals=cases.map(({counts})=>hours(counts,reference));
const pace=timing=>summarize(cases.map(({counts})=>hours(counts,{...reference,...timing})));
console.log(JSON.stringify({version:legacy?'previous':'current',returnMethod:walkHome?'stairs':'scrolls',seeds:cases.length,timing:reference,
  hoursByLevel:Object.fromEntries([2,10,30,50,70,90,99].map(level=>
    [level,summarize(cases.map(({milestones})=>hours(milestones[level],reference)))])),
  levelByDay:Object.fromEntries([1,30,60,90].map(day=>[day,summarize(cases.map(({milestones})=>
    Math.max(1,...Object.keys(milestones).map(Number).filter(level=>hours(milestones[level],reference)<=day))))])),
  wins:summarize(cases.map(({counts})=>counts.wins)),
  winsPerHour:summarize(cases.map(({counts},i)=>counts.wins/totals[i])),
  deaths:summarize(cases.map(({counts})=>counts.deaths)),
  holdoutHours:summarize(totals.slice(tuningSeeds.length)),
  quickHours:pace({step:.4,command:2,rest:30}),relaxedHours:pace({step:1,command:4,rest:60})},null,2));
