import {combatStats,reviveWithGear,triggerJudgment} from './dungeon-battle.mjs?v=quest-cavern-1';
import {loadoutEffects} from './gear-catalog.mjs?v=quest-cavern-1';
import {gradeAt} from './grades.mjs?v=grades-v1';
import {isHpInPeril} from './health-state.mjs';
import {COMPANIONS} from './companions.mjs?v=rare-cave-v1';
import {GODDESS_SKILLS_START,GODDESS_REPEATING_SKILLS_START,GODDESS_RANKS_START,
  companionAssist,companionCounter,companionFang,companionGuard,companionPrayer,hasCompanionPair,
  poisonBonus,poisonTickPercent,resolveCompanionPair,swordSkill}
  from './companion-skills.mjs?v=companion-duo-v1';

// The goddess does not have a killable HP pool. Every player's challenge uses the
// same ten attacks; the town's weekly seal counts the damage after the fight.
const pattern = [
  ['light',68], ['magic',70], ['light',78], ['judgment',162], ['light',85],
  ['magic',97], ['light',103], ['judgment',191], ['magic',114], ['light',124],
];
const attackNames = {light:'金の光矢',magic:'紫炎',judgment:'黄昏の審判'};
export const GODDESS_TURNS = pattern.length;
const armor = 48;

function freezeCompanion(ally,weekStart) {
  if(!ally || !Object.hasOwn(COMPANIONS,ally.kind))return null;
  const companion={kind:ally.kind,variant:ally.variant ?? 0,level:ally.level ?? 1};
  if(weekStart>=GODDESS_SKILLS_START)companion.colors=[...(ally.colors ?? [companion.variant])];
  if(weekStart>=GODDESS_RANKS_START && ally.rank)companion.rank=ally.rank;
  return companion;
}

export function createGoddessFight(game,seed,weekStart=0) {
  const weapon = game.gearLoadout?.weapon;
  const shield = game.gearLoadout?.shield;
  // Raid attempts always start at full HP. Rage responds to raid HP alone.
  const stats = combatStats({...game,hp:0});
  const effects=loadoutEffects(game.gearLoadout);
  const grade = gradeAt(game.grade);
  const equipped = game.equippedAccessories ?? [];
  const companion=freezeCompanion(game.activeCompanion,weekStart);
  const support=weekStart>=GODDESS_REPEATING_SKILLS_START && hasCompanionPair(companion,game.supportCompanion)
    ? freezeCompanion(game.supportCompanion,weekStart) : null;
  // Snapshot just the combat values. Reloads and changes to the town character
  // cannot change an active attempt or transfer healing back to the town.
  const loadout = {
    attack:stats.attack,defense:stats.defense,weapon:effects,shield:effects,multiHit:effects.multiHitRates,
    critical:grade.critical,block:grade.block,resist:grade.directResist,
    hasWeapon:Boolean(weapon || game.weapon),hasShield:Boolean(shield || game.shield),
    companion,...(support?{supportCompanion:support}:{}),
  };
  return {
    turn:1,hp:stats.hp,maxHp:stats.hp,score:0,status:'active',seed:seed >>> 0,loadout,
    singleUseCompanion:weekStart<GODDESS_REPEATING_SKILLS_START,
    rankedCompanions:weekStart>=GODDESS_RANKS_START,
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

function playerAttack(fight,base,multiplier,spore) {
  const {loadout,last,messages} = fight;
  const {weapon} = loadout;
  const lowHpBonus = isHpInPeril(fight.hp,fight.maxHp) ? weapon.lastStandAttack : 0;
  const riposteBonus = fight.riposte ? weapon.riposte : 0;
  fight.riposte = false;
  const hits = (weapon.twin?2:1) + loadout.multiHit.filter(percent=>chance(fight,percent)).length;
  const previousDamage=last.damage;
  if(hits>1)messages.push(hits+'連撃！');
  for(let i=0;i<hits;i++) {
    if(i && weapon.asura) {
      fight.asuraCrit=Math.min(100,(fight.asuraCrit ?? 0)+5);
      messages.push('修羅の籠手で会心率が上昇！ ＋'+fight.asuraCrit+'ポイント。');
    }
    const critical = chance(fight,5 + weapon.critRate + loadout.critical+(fight.asuraCrit ?? 0));
    const poisonBane = poisonBonus(fight.poisonTurns || fight.fangTurns,weapon.poisonBane,spore);
    const bonus = lowHpBonus + riposteBonus + poisonBane;
    const criticalMultiplier = critical ? 1.5 + weapon.critDamage/100 : 1;
    const damage = Math.max(1,Math.round(base*(1+bonus/100)*criticalMultiplier*multiplier*(weapon.twin ? .65 : 1)));
    last.attack.push({damage,critical});
    last.damage += damage;
    messages.push((critical?'会心！ ':'剣で')+damage+'ダメージ。');
    if(critical && weapon.criticalHeal) {
      const heal=Math.min(fight.maxHp-fight.hp,weapon.criticalHeal);
      if(heal>0){fight.hp+=heal;messages.push('会心でHPが'+heal+'回復。');}
    }
    if(weapon.poisonStrike && chance(fight,weapon.poisonStrike)) {
      if(!fight.poisonTurns)messages.push('毒刃が女神に届いた。');
      fight.poisonTurns = 3;
    }
  }
  // Absorption belongs to the sword. Companion attacks and poison never heal.
  const recovery = Math.min(fight.maxHp-fight.hp,Math.floor((last.damage-previousDamage)*weapon.lifeSteal/100));
  if(recovery) {
    fight.hp += recovery;
    messages.push('ダメージ吸収でHPが'+recovery+'回復。');
  }
}

function assist(fight,ally,guard,call,base,multiplier) {
  const {loadout:{companion},last,messages} = fight;
  const weapon=fight.loadout.weapon;
  const regular = !guard && companion && (call || chance(fight,25+(weapon.assistRate ?? 0)));
  if(ally) {
    last.assist = companionAssist(fight,ally,{hits:last.attack,regular,base:base*multiplier,guard,regularAlly:companion},messages);
    if(last.assist && fight.rankedCompanions)companionFang(fight,ally,messages);
  } else if(regular) {
    const {kind,variant,level} = companion;
    const damage = Math.max(1,Math.round(base*(.25+.15*(level-1)/98)*multiplier));
    last.assist = {kind,variant,damage};
    messages.push(COMPANIONS[kind].name+'の援護！ '+damage+'ダメージ。');
  }
  if(call)fight.pearlReady = false;
}

function goddessAttack(fight,guard,ally) {
  const {loadout,intent,messages} = fight;
  const {shield} = loadout;
  if(shield.dodge && chance(fight,shield.dodge)) {
    messages.push(attackNames[intent]+'を回避！');
    return {blocked:false,taken:0};
  }
  const force = pattern[fight.turn-1][1];
  const judgment = intent==='judgment';
  const magic = intent==='magic';
  const defenseFactor = judgment ? .38 : magic ? .5 : .63;
  let damage = Math.max(8,force-loadout.defense*defenseFactor);
  if(guard)damage *= judgment ? .40 : .45;
  if(judgment)damage *= 1-shield.heavyResist/100;
  if(magic)damage *= 1-shield.magicResist/100;
  const inPeril = isHpInPeril(fight.hp,fight.maxHp);
  const protection = companionGuard(fight,ally,{guard,inPeril,hasShield:loadout.hasShield},messages);
  const blocked = loadout.hasShield && (chance(fight,5+shield.blockRate+loadout.block) || protection.block);
  if(blocked)damage *= Math.max(.1,.65-shield.blockPower/100);
  if(inPeril)damage *= 1-shield.lastStandDefense/100;
  damage *= 1-protection.resist/100;
  damage = Math.max(1,Math.round(damage*(1-loadout.resist/100)));
  const beforeHit = fight.hp;
  fight.last.taken = Math.min(fight.hp,damage);
  fight.hp = Math.max(0,fight.hp-damage);
  messages.push((blocked?'盾受け！ ':'')+attackNames[intent]+'で'+damage+'ダメージ。');
  if(!fight.hp && shield.endure && !fight.endureUsed) {
    fight.endureUsed = true;
    fight.hp = 1;
    messages.push('踏みとどまり、HP1で耐えた！');
  }
  const taken = beforeHit-fight.hp;
  if(!fight.hp)fight.hp=reviveWithGear(fight,fight.maxHp,shield,percent=>chance(fight,percent),messages);
  const reflect=(shield.reflect ?? 0)+(guard && shield.fudo?200:0);
  if(reflect && fight.hp && taken) {
    const counter=Math.max(1,Math.round(taken*reflect/100));
    fight.last.damage+=counter;
    messages.push('装備の反射で'+counter+'ダメージ。');
  }
  if(blocked && fight.hp) {
    fight.riposte = true;
    const recovery = Math.min(fight.maxHp-fight.hp,Math.round(fight.maxHp*shield.blockHeal/100));
    if(recovery) {
      fight.hp += recovery;
      messages.push('盾受けでHPが'+recovery+'回復。');
    }
  }
  return {blocked,taken};
}

export function playGoddessTurn(previous,command) {
  if(previous.status!=='active' || !['attack','guard','tideCall','retreat'].includes(command))return previous;
  if(command==='tideCall' && !previous.pearlReady)return previous;
  if(command==='retreat') {
    return {...previous,status:'retreated',last:null,messages:['異空間から帰還した。ここまでのダメージを記録した。']};
  }
  const primary=previous.loadout.companion?.colors ? previous.loadout.companion : null;
  const support=previous.loadout.supportCompanion;
  if(!hasCompanionPair(primary,support))return resolveGoddessTurn(previous,command,primary);
  const result=resolveCompanionPair(previous,previous.turn,primary,support,(initial,ally)=>{
    const battle=resolveGoddessTurn(initial,command,ally);
    return {battle,messages:battle.messages};
  });
  return result.battle;
}

function resolveGoddessTurn(previous,command,ally) {
  const last = {turn:previous.turn,damage:0,taken:0,attack:[],assist:null,poison:0};
  const fight = {...previous,last,messages:[]};
  const {loadout,messages} = fight;
  // Stored attempts created before this rule change have no mode flag.
  if(ally && fight.singleUseCompanion===undefined)fight.singleUseCompanion=true;
  const guard = command==='guard';
  const enemyArmor = armor*(1-loadout.weapon.pierce/100);
  const power=loadout.attack*(loadout.weapon.rage && isHpInPeril(fight.hp,fight.maxHp)?1.8:1);
  const allyBoost=1+(loadout.weapon.allyPower ?? 0)/100;
  const base = Math.max(1,power-enemyArmor);
  const multiplier = fight.opening ? 1.5 : 1;
  if(fight.turn===1 && loadout.weapon.wind && chance(fight,20)) {
    messages.push('疾風の脚甲で先制攻撃！');
    playerAttack(fight,base,multiplier,0);
  }
  if(guard)messages.push('女神の一撃に備えた。');
  else {
    const {armorBreak,spore} = swordSkill(fight,ally,messages);
    const swordBase = Math.max(1,power-enemyArmor*(1-armorBreak/100));
    playerAttack(fight,swordBase,multiplier,spore);
    if(loadout.weapon.extraAction && chance(fight,loadout.weapon.extraAction)) {
      messages.push('再行動！ もう一度剣を振った。');
      playerAttack(fight,base,multiplier,0);
    }
    const judgment=triggerJudgment(fight,loadout.weapon.judgment,last.attack,messages);
    if(judgment) {
      last.damage+=judgment;
      last.judgment=judgment;
    }
    if(fight.rankedCompanions && loadout.hasWeapon && ally?.kind==='fairy') {
      const restored=companionPrayer(fight,ally,previous.hp,fight.hp,fight.maxHp,messages);
      if(restored) {
        fight.hp+=restored;
        last.companionHeal=restored;
      }
    }
  }
  assist(fight,ally,guard,command==='tideCall',base*allyBoost,multiplier);
  if(fight.poisonTurns || fight.fangTurns) {
    // The goddess has no HP pool. A 7% poison deals the existing quarter-strike damage.
    const percent=poisonTickPercent(fight,'poisonTurns');
    last.poison = Math.max(1,Math.round(base*.25*multiplier*(percent/7)));
    last.damage += last.poison;
    messages.push('毒で'+last.poison+'ダメージ。');
  }
  const {blocked,taken} = goddessAttack(fight,guard,ally);
  // A counter can replace an ordinary assist. Add their combined hit to
  // the weekly score once, after sword absorption and any shield recovery.
  if(ally && fight.hp) {
    // Attempts from earlier ranking weeks retain their original sword-based counter.
    const defense = loadout.hasShield && !fight.singleUseCompanion ? loadout.defense*multiplier*allyBoost : undefined;
    const counter = companionCounter(fight,ally,{base:base*multiplier*allyBoost,defense,blocked,taken:taken*allyBoost,assist:last.assist},messages);
    if(counter)last.assist=counter;
  }
  if(last.assist)last.damage+=last.assist.damage;
  fight.score += last.damage;
  fight.opening = fight.hp>0 && fight.intent==='judgment' && guard;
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
