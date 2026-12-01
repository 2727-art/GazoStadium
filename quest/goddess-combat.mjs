import {combatStats} from './dungeon-battle.mjs?v=rare-cave-v1';
import {abilityValues,gearAbilities} from './gear-catalog.mjs?v=doll-relic-v1';
import {gradeAt} from './grades.mjs?v=grades-v1';
import {isHpInPeril} from './health-state.mjs';
import {COMPANIONS} from './companions.mjs?v=rare-cave-v1';

// The goddess does not have a killable HP pool. Every player's challenge uses the
// same ten attacks; the town's weekly seal counts the damage after the fight.
const pattern = [
  ['light',68], ['magic',70], ['light',78], ['judgment',162], ['light',85],
  ['magic',97], ['light',103], ['judgment',191], ['magic',114], ['light',124],
];
const attackNames = {light:'金の光矢',magic:'紫炎',judgment:'黄昏の審判'};
export const GODDESS_TURNS = pattern.length;
const armor = 48;

export function createGoddessFight(game,seed) {
  const weapon = game.gearLoadout?.weapon;
  const shield = game.gearLoadout?.shield;
  const stats = combatStats(game);
  const grade = gradeAt(game.grade);
  const equipped = game.equippedAccessories ?? [];
  const ally = game.activeCompanion;
  const companion = ally && Object.hasOwn(COMPANIONS,ally.kind)
    ? {kind:ally.kind,variant:ally.variant ?? 0,level:ally.level ?? 1} : null;
  // Snapshot just the combat values. Reloads and changes to the town character
  // cannot change an active attempt or transfer healing back to the town.
  const loadout = {
    attack:stats.attack,defense:stats.defense,weapon:abilityValues(weapon),shield:abilityValues(shield),
    multiHit:gearAbilities(weapon).filter(ability=>ability.id==='multiHit').map(ability=>ability.value),
    critical:grade.critical,block:grade.block,resist:grade.directResist,
    hasShield:Boolean(shield || game.shield),companion,
  };
  return {
    turn:1,hp:stats.hp,maxHp:stats.hp,score:0,status:'active',seed:seed >>> 0,loadout,
    intent:pattern[0][0],nextIntent:pattern[1][0],opening:false,
    canForecast:equipped.includes('scale-monocle'),
    pearlReady:Boolean(companion && (weapon || game.weapon) && equipped.includes('leviathan-pearl')),
    poisonTurns:0,riposte:false,endureUsed:false,last:null,messages:[],
  };
}

// The RNG cursor is part of the saved turn, even when the seed is zero.
function chance(fight,percent) {
  fight.seed = (Math.imul(fight.seed,1664525) + 1013904223) >>> 0;
  return fight.seed / 4294967296 * 100 < percent;
}

function playerAttack(fight,call,base,multiplier) {
  const {loadout,last,messages} = fight;
  const {weapon,companion} = loadout;
  const lowHpBonus = isHpInPeril(fight.hp,fight.maxHp) ? weapon.lastStandAttack : 0;
  const riposteBonus = fight.riposte ? weapon.riposte : 0;
  fight.riposte = false;
  const hits = 1 + loadout.multiHit.filter(percent=>chance(fight,percent)).length;
  if(hits>1)messages.push(hits+'連撃！');
  for(let i=0;i<hits;i++) {
    const critical = chance(fight,5 + weapon.critRate + loadout.critical);
    const bonus = lowHpBonus + riposteBonus + (fight.poisonTurns ? weapon.poisonBane : 0);
    const criticalMultiplier = critical ? 1.5 + weapon.critDamage/100 : 1;
    const damage = Math.max(1,Math.round(base*(1+bonus/100)*criticalMultiplier*multiplier));
    last.attack.push({damage,critical});
    last.damage += damage;
    messages.push((critical?'会心！ ':'剣で')+damage+'ダメージ。');
    if(weapon.poisonStrike && chance(fight,weapon.poisonStrike)) {
      if(!fight.poisonTurns)messages.push('毒刃が女神に届いた。');
      fight.poisonTurns = 3;
    }
  }
  // Absorption belongs to the sword. Companion attacks and poison never heal.
  const recovery = Math.min(fight.maxHp-fight.hp,Math.floor(last.damage*weapon.lifeSteal/100));
  if(recovery) {
    fight.hp += recovery;
    messages.push('ダメージ吸収でHPが'+recovery+'回復。');
  }
  if(companion && (call || chance(fight,25))) {
    const {kind,variant,level} = companion;
    const damage = Math.max(1,Math.round(base*(.25+.15*(level-1)/98)*multiplier));
    last.assist = {kind,variant,damage};
    last.damage += damage;
    messages.push(COMPANIONS[kind].name+'の援護！ '+damage+'ダメージ。');
  }
  if(call)fight.pearlReady = false;
}

function goddessAttack(fight,guard) {
  const {loadout,intent,messages} = fight;
  const {shield} = loadout;
  const force = pattern[fight.turn-1][1];
  const judgment = intent==='judgment';
  const magic = intent==='magic';
  const defenseFactor = judgment ? .38 : magic ? .5 : .63;
  let damage = Math.max(8,force-loadout.defense*defenseFactor);
  if(guard)damage *= judgment ? .40 : .45;
  if(judgment)damage *= 1-shield.heavyResist/100;
  if(magic)damage *= 1-shield.magicResist/100;
  const blocked = loadout.hasShield && chance(fight,5+shield.blockRate+loadout.block);
  if(blocked)damage *= Math.max(.1,.65-shield.blockPower/100);
  if(isHpInPeril(fight.hp,fight.maxHp))damage *= 1-shield.lastStandDefense/100;
  damage = Math.max(1,Math.round(damage*(1-loadout.resist/100)));
  fight.last.taken = Math.min(fight.hp,damage);
  fight.hp = Math.max(0,fight.hp-damage);
  messages.push((blocked?'盾受け！ ':'')+attackNames[intent]+'で'+damage+'ダメージ。');
  if(!fight.hp && shield.endure && !fight.endureUsed) {
    fight.endureUsed = true;
    fight.hp = 1;
    messages.push('踏みとどまり、HP1で耐えた！');
  }
  if(blocked && fight.hp) {
    fight.riposte = true;
    const recovery = Math.min(fight.maxHp-fight.hp,Math.round(fight.maxHp*shield.blockHeal/100));
    if(recovery) {
      fight.hp += recovery;
      messages.push('盾受けでHPが'+recovery+'回復。');
    }
  }
}

export function playGoddessTurn(previous,command) {
  if(previous.status!=='active' || !['attack','guard','tideCall','retreat'].includes(command))return previous;
  if(command==='tideCall' && !previous.pearlReady)return previous;
  if(command==='retreat') {
    return {...previous,status:'retreated',last:null,messages:['異空間から帰還した。ここまでのダメージを記録した。']};
  }
  const last = {turn:previous.turn,damage:0,taken:0,attack:[],assist:null,poison:0};
  const fight = {...previous,last,messages:[]};
  const {loadout,messages} = fight;
  const base = Math.max(1,loadout.attack-armor*(1-loadout.weapon.pierce/100));
  const multiplier = fight.opening ? 1.5 : 1;
  if(command==='guard')messages.push('女神の一撃に備えた。');
  else playerAttack(fight,command==='tideCall',base,multiplier);
  if(fight.poisonTurns) {
    last.poison = Math.max(1,Math.round(base*.25*multiplier));
    last.damage += last.poison;
    fight.poisonTurns--;
    messages.push('毒で'+last.poison+'ダメージ。');
  }
  fight.score += last.damage;
  goddessAttack(fight,command==='guard');
  fight.opening = fight.hp>0 && fight.intent==='judgment' && command==='guard';
  if(!fight.hp) {
    fight.status = 'defeated';
    messages.push('女神の幻影が遠のいた。与えたダメージを記録した。');
  } else if(fight.turn===GODDESS_TURNS) {
    fight.status = 'complete';
    messages.push('10ターンを戦い抜いた。異空間が静かに閉じる。');
  } else {
    if(fight.opening)messages.push('審判をしのいだ！ 次のターンは金環が開き、与ダメージ1.5倍。');
    fight.turn++;
    fight.intent = pattern[fight.turn-1][0];
    fight.nextIntent = pattern[fight.turn]?.[0] ?? null;
    if(fight.intent==='judgment')messages.push('女神の天秤が傾いた。次は「黄昏の審判」！');
  }
  return fight;
}
