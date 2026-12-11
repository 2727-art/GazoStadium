// node functions/scripts/qa-quest-shield-counter.mjs [trials per row, default 4096]
// Add "duo" to compare the same lead, equipment and policy with/without a support.
// One full-HP, unbuffed Hero Lv.99 and one Lv.99 companion with all colors.
// Compare identical enemies and RNG seeds. No items, healing breaks, or rerolls.
import assert from 'node:assert/strict';
import {createGame,maxHp,replayCommand,setGearLoadout} from '../quest-engine/game-core.mjs';
import {createEncounter,MONSTERS} from '../quest-engine/dungeon-battle.mjs';
import {COMPANIONS} from '../quest-engine/companions.mjs';
import {loadout} from './qa-quest-depth.mjs';

const trials = Number(process.argv[2] ?? 4096);
assert.ok(Number.isSafeInteger(trials) && trials > 0, 'expected a positive trial count');
const familyIndex = new Map(Object.keys(MONSTERS).map((kind,i)=>[kind,i]));
const physical = ['golem','beetle'];
const scenarios = [
  {floor:100,families:physical},
  {floor:260,families:physical},
  {floor:300,families:physical},
  {floor:330,families:physical},
  {floor:300,families:['wolf','skeleton']},
  {floor:300,families:['gel']},
  {floor:300,families:['mage']},
];
const weapons = {critical:['multiHit','critRate','critDamage'],double:['multiHit','multiHit','critRate']};
function buildsFor(scenario) {
  const resist = scenario.families.includes('mage') ? 'magicResist' : 'heavyResist';
  const shields = {resist:['defense',resist,'lastStandDefense'],endure:['maxHpPercent',resist,'endure']};
  const counterSet = loadout(['attack','pierce','riposte'],['defense','blockRate','blockPower']);
  const builds = [{label:'counter',gear:counterSet,kind:'skeleton'}];
  for(const [name,affixes] of Object.entries(weapons))
    for(const [shield,wards] of Object.entries(shields))
      for(const kind of ['wolf','wyvern'])
        builds.push({label:[name,shield,kind].join('/'),gear:loadout(affixes,wards),kind});
  return builds;
}

function makeEnemy({floor,families},i) {
  // Alternate the nominated species, sampling their actual two possible
  // color tiers at the game's 1:3 ratio for each family across eight trials.
  const kind = families[i%families.length];
  const colorRoll = Math.floor(i/families.length)%4;
  return createEncounter(floor,bound=>bound===4 ? colorRoll : familyIndex.get(kind),10000);
}

function evaluate(scenario,build,guardHeavy) {
  let wins=0,turns=0,winTurns=0,damage=0;
  for(let i=0;i<trials;i++) {
    const seed=(Math.imul(i+1,0x9e3779b1)^Math.imul(scenario.floor,0x85ebca6b))>>>0;
    const game=createGame({grade:5,seed});
    setGearLoadout(game,build.gear);
    game.hp=maxHp(game);
    const companion=kind=>({kind,level:99,variant:0,colors:[0,1,2,3]});
    game.activeCompanion=companion(build.kind);
    if(build.support)game.supportCompanion=companion(build.support);
    game.zone='dungeon';
    game.floor=scenario.floor;
    game.encounterSerial=1;
    const enemy=makeEnemy(scenario,i);
    game.battle=enemy;
    while(game.battle) {
      assert.ok(enemy.turn<200,'fight did not finish');
      const action=guardHeavy && enemy.intent==='heavy' ? 'guard' : 'attack';
      const event=replayCommand(game,{type:'battle',action});
      if(event.outcome==='victory') {
        wins++;
        winTurns+=enemy.turn;
      }
    }
    damage+=enemy.maxHp-enemy.hp;
    turns+=enemy.turn;
  }
  const round=n=>Number(n.toFixed(2));
  return {floor:scenario.floor,enemies:scenario.families.join('/'),build:build.label,
    tactic:guardHeavy?'guard heavy':'attack',trials,wins,winPercent:round(100*wins/trials),
    turnsPerWin:wins?round(winTurns/wins):null,damagePerTurn:round(damage/turns)};
}

const comparison=process.argv[3];
if(comparison==='duo' || comparison==='roster') {
  const builds=[
    {label:'shield',kind:'skeleton',support:'dragon',guardHeavy:true,
      gear:loadout(['attack','pierce','riposte'],['defense','blockRate','blockPower'])},
    {label:'sword',kind:'wyvern',support:'wolf',guardHeavy:false,
      gear:loadout(['multiHit','multiHit','critRate'],['maxHpPercent','heavyResist','endure'])},
  ];
  for(const floor of [270,300,330])for(const families of [Object.keys(MONSTERS),physical]) {
    for(const build of builds)for(const support of [null,...(comparison==='roster'
      ? Object.keys(COMPANIONS).filter(kind=>kind!==build.kind) : [build.support])]) {
      const row=evaluate({floor,families},{...build,support},build.guardHeavy);
      console.log(JSON.stringify({...row,lead:build.kind,support}));
    }
  }
} else {
  for(const scenario of scenarios)
    for(const build of buildsFor(scenario))
      for(const guardHeavy of [false,true])
        console.log(JSON.stringify(evaluate(scenario,build,guardHeavy)));
}
