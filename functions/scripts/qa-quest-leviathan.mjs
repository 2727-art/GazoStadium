// node functions/scripts/qa-quest-leviathan.mjs [trial count]
// Compare the same starting HP, loadouts and per-turn rolls as the turn service,
// with no consumables, companion or blessings. The player continues after enduring.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {createGame,createLeviathanBattle,leviathanTurn,maxAdventureXp,maxHp,setGearLoadout} from '../quest-engine/game-core.mjs';
import {loadout} from './qa-quest-depth.mjs';

const defense=['heavyResist','defense','lastStandDefense'];
const builds={
  critical:loadout(['multiHit','critRate','critDamage'],defense),
  multiDrain:loadout(['multiHit','multiHit','lifeSteal'],defense),
  doubleDrain:loadout(['lastStandAttack','lifeSteal','lifeSteal'],defense),
  plain:{weapon:{id:'w',gearId:'dawn-brand',level:3},shield:{id:'s',gearId:'sun-disc',level:3}},
};
function turnRoll(trial,turn) {
  let state=(Math.imul(trial+1,0x9e3779b1)^Math.imul(turn+1,0x85ebca6b))>>>0;
  return bound=>{
    state=(state+0x6d2b79f5)>>>0;
    let value=Math.imul(state^(state>>>15),state|1);
    value^=value+Math.imul(value^(value>>>7),value|61);
    return Math.floor(((value^(value>>>14))>>>0)*bound/0x100000000);
  };
}
export function evaluateLeviathan({grade,gear,guardWaves,trials,boss=createLeviathanBattle()}) {
  const base=createGame({grade,xp:maxAdventureXp(grade)});
  setGearLoadout(base,gear);base.hp=maxHp(base);
  let wins=0,turns=0,firstSafetyNets=0;
  for(let i=0;i<trials;i++){
    const game={...base,battle:{...boss}};
    while(game.battle){
      const {turn,intent}=game.battle;
      assert.ok(turn<500,'fight must resolve');
      const action=guardWaves && intent==='wave'?'guard':'attack';
      const event=leviathanTurn(game,action,turnRoll(i,turn));
      turns++;
      if(event.outcome==='victory')wins++;
    }
    if(game.endureUsed)firstSafetyNets++;
  }
  return {grade,guardWaves,trials,wins,winPercent:+(100*wins/trials).toFixed(1),meanTurns:+(turns/trials).toFixed(1),firstSafetyNets};
}
if(import.meta.url===pathToFileURL(process.argv[1] || '').href) {
  const trials=Number(process.argv[2] || 4096);
  assert.ok(Number.isSafeInteger(trials) && trials>0);
  for(const grade of [0,5])for(const [name,gear] of Object.entries(builds)){
    for(const guardWaves of [false,true])console.log(JSON.stringify({name,...evaluateLeviathan({grade,gear,guardWaves,trials})}));
  }
}
