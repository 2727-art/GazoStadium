import {abilityValues,gearPower} from './gear-catalog.mjs?v=doll-relic-v1';
import {isHpInPeril} from './health-state.mjs';
import {companionAssist,companionCounter,companionGuard,companionHeal,hasCompanionPair,poisonBonus,resolveCompanionPair,swordSkill}
  from './companion-skills.mjs?v=companion-duo-v1';
import {GRADES,MAX_GRADE,baseStats,gradeAt} from './grades.mjs?v=grades-v1';
import {RARE_MONSTERS,rareEncounterKind} from './rare-monsters.mjs?v=rare-cave-v1';

// Saved accounts store raw XP. Keep these original level thresholds stable
// and tune future victory rewards independently.
const WIN_TARGETS=[[1,0],[2,3],[10,60],[30,360],[50,900],[70,1560],[90,2340],[99,2700]];
function victoryExperience(floor,level,grade) {
  const base=8+Math.round((floor-1)*.93);
  if(grade)return Math.round(3.5*base);
  const fullRewardThroughLevel=2*floor+10;
  return Math.max(1,Math.round(base*Math.min(1,fullRewardThroughLevel/level)*(level===1?1:3.5)));
}
const xpTable=[0];
for(let i=1;i<WIN_TARGETS.length;i++) {
  const [start,wins]=WIN_TARGETS[i-1], [end,goal]=WIN_TARGETS[i];
  const winsAt=level=>wins+Math.round((goal-wins)*(level-start)/(end-start));
  for(let level=start;level<end;level++)
    xpTable.push(xpTable.at(-1)+(winsAt(level+1)-winsAt(level))*(8+2*(level-1)));
}
export const MAX_ADVENTURE_XP=xpTable.at(-1);
const gradeXpTables=GRADES.map(stage=>stage.xpCap
  ? Array.from({length:99},(_,i)=>Math.ceil(stage.xpCap*i*(45*98+55*i)/(100*98*98)))
  : xpTable);
export function maxAdventureXp(grade) {
  return gradeXpTables[gradeAt(grade).id].at(-1);
}
export const MAX_HP=baseStats(1,0).hp;
export function baseMaxHp(level,grade=0) {
  return baseStats(level,grade).hp;
}
export function adventureProgress(value=0,grade=0) {
  const stage=gradeAt(grade), table=gradeXpTables[stage.id],cap=table.at(-1);
  const xp=stage.id===MAX_GRADE?cap:Number.isSafeInteger(value)?Math.max(0,Math.min(cap,value)):0;
  const index=table.findLastIndex(n=>n<=xp);
  return {xp,level:index+1,maxLevel:99,levelStartXp:table[index],nextLevelXp:table[index+1]??null};
}

// The family determines its attack pattern. Depth and its visible color tier
// determine power; old families return as stronger variants in later bands.
export const MONSTERS={
  gel:{name:'しずくスライム',maxHp:4,attack:5,armor:0,pattern:['attack']},
  bat:{name:'洞窟コウモリ',maxHp:5,attack:4,armor:0,pattern:['attack','attack','heavy']},
  rat:{name:'大ネズミ',maxHp:6,attack:4,armor:0,pattern:['attack','poison']},
  toadstool:{name:'毒キノコ',maxHp:8,attack:3,armor:1,pattern:['poison','attack']},
  spider:{name:'洞窟グモ',maxHp:7,attack:5,armor:0,pattern:['attack','poison','heavy']},
  beetle:{name:'鉄殻甲虫',maxHp:8,attack:5,armor:3,pattern:['attack','heavy']},
  wolf:{name:'灰色オオカミ',maxHp:9,attack:6,armor:0,pattern:['attack','heavy','attack']},
  skeleton:{name:'骸骨兵',maxHp:9,attack:6,armor:2,pattern:['attack','attack','heavy']},
  golem:{name:'石のゴーレム',maxHp:12,attack:7,armor:3,pattern:['attack','heavy']},
  mage:{name:'洞窟魔導士',maxHp:7,attack:6,armor:0,pattern:['magic','attack','magic']},
  wyvern:{name:'飛竜',maxHp:11,attack:7,armor:1,pattern:['attack','heavy','magic'],dragon:true},
  dragon:{name:'古竜',maxHp:14,attack:8,armor:2,pattern:['heavy','magic','attack'],dragon:true},
};
const families=Object.keys(MONSTERS), colors=['','蒼紋の','紅蓮の','宵闇の'];
// This river encounter has a fixed rotation and never participates in the cave family pool.
export const LEVIATHAN=Object.freeze({name:'リヴァイアサン',maxHp:1180,attack:172,armor:102,
  pattern:Object.freeze(['attack','magic','wave','attack']),dragon:true});
export function createLeviathanBattle() {
  const {name,maxHp,attack,armor,pattern}=LEVIATHAN;
  return {kind:'leviathan',variant:0,name,hp:maxHp,maxHp,attack,armor,intent:pattern[0],turn:0,
    enemyPoison:0,playerPoison:0,riposte:false,opening:false};
}
export function createEncounter(floor,roll,rareTicket,golden=false) {
  const rareKind=!golden && rareEncounterKind(floor,rareTicket);
  if(rareKind) {
    const {name,maxHp,attack,pattern}=RARE_MONSTERS[rareKind];
    return {kind:rareKind,variant:0,name,hp:maxHp,maxHp,attack,armor:0,intent:pattern[0],turn:0,
      enemyPoison:0,playerPoison:0,riposte:false};
  }
  const available=Math.min(families.length,2+Math.floor((floor-1)/2));
  const index=roll(available), kind=families[index], family=MONSTERS[kind];
  const firstFloor=1+2*Math.max(0,index-1);
  const top=Math.min(3,Math.floor((floor-firstFloor)/9));
  const variant=top>0 && roll(4)===0?top-1:top;
  const depth=floor-1, maxHp=Math.ceil((family.maxHp+2.3*depth)*(1+.09*variant));
  const name=(golden?'金色の':colors[variant])+family.name;
  return {kind,variant,name,...(golden && {golden:true}),hp:maxHp,maxHp,
    attack:family.attack+Math.floor(.72*depth)+2*variant,armor:family.armor+Math.floor(.21*depth)+variant,
    intent:family.pattern[0],turn:0,enemyPoison:0,playerPoison:0,riposte:false};
}
export function herbRecovery(game) {
  return game.challengeGrace?12:10;
}
export function maxHp(game) {
  const shield=abilityValues(game.gearLoadout?.shield);
  const base=baseMaxHp(adventureProgress(game.xp,game.grade).level,game.grade);
  const equipped=base+shield.maxHp+Math.floor(base*shield.maxHpPercent/100);
  return equipped+Math.floor(equipped*3*(game.blessings?.vitality ?? 0)/200);
}
function attackPower(game,effects) {
  const gear=game.gearLoadout?.weapon;
  const blade=gear?gearPower(gear.gearId,gear.level):game.weapon==='iron'?4:game.weapon==='wood'?2:0;
  const equipped=blade+baseStats(adventureProgress(game.xp,game.grade).level,game.grade).attack+effects.attack;
  return equipped*(100+(game.blessings?.attack ?? 0))/100;
}
function defensePower(game,effects) {
  const gear=game.gearLoadout?.shield;
  const armor=gear?gearPower(gear.gearId,gear.level):(game.shield==='iron'?1:0)+(game.shieldLevels?.[game.shield] || 0);
  const equipped=armor+baseStats(adventureProgress(game.xp,game.grade).level,game.grade).defense+effects.defense;
  return equipped*(100+(game.blessings?.defense ?? 0))/100;
}
export function combatStats(game) {
  return {hp:maxHp(game),attack:attackPower(game,abilityValues(game.gearLoadout?.weapon)),
    defense:defensePower(game,abilityValues(game.gearLoadout?.shield))};
}
export function surviveHit(game,damage) {
  if(!damage)return false;
  game.hp=Math.max(0,game.hp-damage);
  if(game.hp || game.endureUsed || (game.battle?.kind!=='leviathan' && !abilityValues(game.gearLoadout?.shield).endure))return false;
  game.endureUsed=true;game.hp=1;return true;
}
function swordBase(game,battle,effects,armorBreak=0) {
  if(RARE_MONSTERS[battle.kind])return 1;
  const armor=battle.opening?0:battle.armor*(1-effects.pierce/100)*(1-armorBreak/100);
  return Math.max(1,attackPower(game,effects)-armor);
}
function strikeEnemy(game,battle,roll,messages) {
  const gear=game.gearLoadout?.weapon, effects=abilityValues(gear);
  const grade=gradeAt(game.grade);
  const rare=RARE_MONSTERS[battle.kind];
  const {armorBreak,spore}=swordSkill(battle,game.activeCompanion,messages);
  const base=swordBase(game,battle,effects,armorBreak);
  let bonus=100;
  if(isHpInPeril(game.hp,maxHp(game)))bonus+=effects.lastStandAttack;
  if(battle.kind==='leviathan' || MONSTERS[battle.kind]?.dragon)bonus+=effects.dragonBane;
  if(battle.riposte && !rare) {
    bonus+=effects.riposte;
    if(gear?.gearId==='doll-liberator-sword')messages.push('盾受けに応えて、剣の紫水晶が輝いた！');
  }
  battle.riposte=false;
  const [firstChance=0,secondChance=0]=(gear?.abilities || [])
    .filter(ability=>ability.id==='multiHit').map(ability=>ability.value);
  // Keep the first roll even at 0% so older saved battles replay the same turn.
  let hits=1;
  if(roll(100)<firstChance)hits++;
  if(secondChance && roll(100)<secondChance)hits++;
  if(hits===2)messages.push('連撃！');
  if(hits===3)messages.push('連撃！ 2枠とも発動。');
  const hpBeforeStrikes=battle.hp;
  const weaponId=gear?.gearId ?? (game.weapon ? game.weapon+'-sword' : null);
  const attack={weaponId,hits:[]};
  for(let i=0;i<hits && battle.hp>0;i++) {
    const critical=roll(100)<5+effects.critRate+grade.critical;
    const multiplier=critical?1.5+effects.critDamage/100:1;
    const poisonBane=poisonBonus(battle.enemyPoison,effects.poisonBane,spore);
    let damage=Math.max(1,Math.round(base*(bonus+poisonBane)/100*multiplier));
    if(rare)damage=critical?Math.min(4,Math.round(2*multiplier)):1;
    attack.hits.push({critical,damage:Math.min(battle.hp,damage)});
    battle.hp=Math.max(0,battle.hp-damage);
    messages.push((critical?'会心！ ':'')+damage+'ダメージ。');
    if(battle.hp && effects.poisonStrike && roll(100)<effects.poisonStrike) {
      if(!battle.enemyPoison)messages.push('魔物に毒が回った。');
      battle.enemyPoison=3;
    }
  }
  if(effects.lifeSteal) {
    const actualDamage=hpBeforeStrikes-battle.hp;
    const recovery=Math.min(maxHp(game)-game.hp,Math.floor(actualDamage*effects.lifeSteal/100));
    if(recovery>0) {
      game.hp+=recovery;
      messages.push('ダメージ吸収でHPが'+recovery+'回復。');
    }
  }
  return attack;
}
function enemyAttack(game,battle,action,roll,messages) {
  const item=game.gearLoadout?.shield, effects=abilityValues(item);
  const grade=gradeAt(game.grade);
  const wave=battle.intent==='wave', magic=battle.intent==='magic', heavy=battle.intent==='heavy' || wave;
  const defense=defensePower(game,effects);
  const cap=maxHp(game),inPeril=isHpInPeril(game.hp,cap);
  const guard=action==='guard',hasShield=Boolean(item || game.shield);
  const protection=companionGuard(battle,game.activeCompanion,{guard,hasShield,inPeril,failedFlee:action==='flee'},messages);
  const blocked=hasShield && (roll(100)<5+effects.blockRate+grade.block || protection.block);
  const force=battle.attack*(heavy?1.7:1)*(wave && !guard?2:1);
  let damage=Math.max(1,force-defense*(magic?0.5:1));
  if(guard)damage*=.45;
  if(heavy)damage*=1-effects.heavyResist/100;
  if(magic)damage*=1-effects.magicResist/100;
  if(blocked)damage*=Math.max(.1,.65-effects.blockPower/100);
  if(inPeril)damage*=1-effects.lastStandDefense/100;
  damage*=1-protection.resist/100;
  damage=Math.max(1,Math.round(damage*(1-grade.directResist/100)));
  const attackName={attack:'攻撃',heavy:'強打',magic:'魔法',poison:'毒攻撃',wave:'大波'}[battle.intent];
  messages.push((blocked?'盾受け！ ':'')+battle.name+'の'+attackName+'。'+damage+'ダメージ。');
  const beforeHit=game.hp;
  const endured=surviveHit(game,damage);
  const hit={damage,blocked,taken:beforeHit-game.hp,defense,timedGuard:protection.timedGuard};
  if(endured) {
    if(battle.kind==='leviathan') {
      messages.push('HP1で耐えた！ 今なら安全にリリースできる。');
      return hit;
    }
    messages.push('踏みとどまってHP1で耐えた！');
  }
  if(!game.hp)return hit;
  if(blocked) {
    battle.riposte=true;
    if(effects.blockHeal) {
      const before=game.hp;
      game.hp=Math.min(cap,game.hp+Math.max(1,Math.round(cap*effects.blockHeal/100)));
      messages.push('盾受けでHPが'+(game.hp-before)+'回復。');
    }
  }
  if(battle.intent==='poison' && roll(100)<65*(1-effects.poisonResist/100)*(1-grade.poisonResist/100)) {
    battle.playerPoison=3;messages.push('毒を受けた。');
  }
  if(battle.playerPoison && !endured) {
    const resist=game.activeCompanion?.kind==='bat'?protection.resist:0;
    const tick=Math.max(1,Math.round(Math.ceil(cap*.035)*(1-resist/100)));
    messages.push('毒で'+tick+'ダメージ。');
    if(surviveHit(game,tick))messages.push('踏みとどまってHP1で耐えた！');
    battle.playerPoison--;
  }
  return hit;
}

// Commands have already been checked against inventory and run revision by the
// service. A turn cannot continue after a kill or escape.
export function battleTurn(game,action,roll,mealHp=0,assistRoll) {
  const battle=game.battle;
  if(!battle || battle.kind==='leviathan' || !['attack','guard','herb','flee','meal','tideCall'].includes(action))return null;
  if(action==='tideCall' && (game.zone!=='dungeon' || game.tideCallUsed || !game.activeCompanion ||
      !game.equippedAccessories?.includes('leviathan-pearl') || !(game.gearLoadout?.weapon || game.weapon)))return null;
  return resolvePartyTurn(game,action,roll,mealHp,assistRoll,false);
}
export function leviathanTurn(game,action,roll,assistRoll=roll) {
  if(game.battle?.kind!=='leviathan' || !['attack','guard','herb','release'].includes(action))return null;
  return resolvePartyTurn(game,action,roll,0,assistRoll,true);
}
// The fishing boss supplies a transaction-local die and the dungeon supplies
// seeded dice. Replay an identical draw if a lower-priority skill is tested.
function replayTurnDie(source) {
  if(!source)return ()=>undefined;
  if(source.checkpoint) {
    const start=source.checkpoint();
    return ()=>{source.restore(start);return source;};
  }
  const draws=[];
  return ()=>{
    let index=0;
    return limit=>{
      if(index===draws.length)draws.push(source(limit));
      return draws[index++];
    };
  };
}

function resolvePartyTurn(game,action,roll,mealHp,assistRoll,boss) {
  const primary=game.activeCompanion, support=game.supportCompanion;
  if(!hasCompanionPair(primary,support))return resolveTurn(game,action,roll,mealHp,assistRoll,boss,primary);
  const initial=game.battle, mainDie=replayTurnDie(roll);
  const assistDie=assistRoll===roll?null:replayTurnDie(assistRoll);
  const chosen=resolveCompanionPair(initial,initial.turn+1,primary,support,(battle,ally)=>{
    const random=mainDie(), aid=assistDie?assistDie():random;
    const candidate={...game,battle,activeCompanion:ally};
    const event=resolveTurn(candidate,action,random,mealHp,aid,boss,primary);
    return {battle,game:candidate,event,messages:event.messages,diceEnd:random.checkpoint?.()};
  });
  if(roll.restore)roll.restore(chosen.diceEnd);
  // Keep the original enemy object for callers retaining the encounter. A
  // consumed charge must disappear from it, including on victory or escape.
  for(const key of Object.keys(initial))if(!(key in chosen.battle))delete initial[key];
  Object.assign(initial,chosen.battle);
  Object.assign(game,chosen.game,{activeCompanion:primary,battle:chosen.game.battle?initial:null});
  return chosen.event;
}

function resolveTurn(game,action,roll,mealHp,assistRoll,boss,regularAlly) {
  const battle=game.battle;
  const rare=RARE_MONSTERS[battle.kind];
  const ally=game.activeCompanion;
  const messages=[];
  const event={type:'battle',action,kind:battle.kind,name:battle.name,outcome:'ongoing',messages,xpGain:0};
  battle.turn++;
  if(action==='release') {
    game.battle=null;event.outcome='released';messages.push('竿をゆるめ、リヴァイアサンを川へ返した。');return event;
  } else if(action==='flee') {
    if(roll(100)<70) {
      game.battle=null;event.outcome='escaped';messages.push('魔物から逃げ切った。');return event;
    }
    messages.push('回り込まれた！');
  } else if(action==='guard')messages.push(game.shield?'盾を構えた。':'身を守った。');
  else if(action==='herb' || action==='meal') {
    const amount=companionHeal(battle,ally,action==='herb'?herbRecovery(game):mealHp,maxHp(game)-game.hp,messages);
    game.hp+=amount;messages.push((action==='herb'?'薬草':'焼き魚')+'でHPを'+amount+'回復。');
  } else event.attack=strikeEnemy(game,battle,roll,messages);
  const base=ally && swordBase(game,battle,abilityValues(game.gearLoadout?.weapon));
  if(battle.hp && ally) {
    const call=action==='tideCall';
    if(call) {
      game.tideCallUsed=true;
      messages.push('海竜の真珠に呼応し、なかまが駆けつけた！');
    }
    const assist=companionAssist(battle,ally,{
      hits:event.attack?.hits ?? [],regular:call || (event.attack && assistRoll?.(100)<25),
      base,guard:action==='guard',limit:rare?1:battle.hp,rare,regularAlly,
    },messages);
    if(assist) {
      battle.hp-=assist.damage;
      event.assist=assist;
    }
  }
  if(battle.hp && battle.enemyPoison) {
    const damage=rare?1:Math.max(1,Math.ceil(.07*battle.maxHp));
    battle.enemyPoison--;battle.hp=Math.max(0,battle.hp-damage);messages.push('毒で魔物に'+damage+'ダメージ。');
  }
  if(!battle.hp)return victory(game,event,boss);
  if(rare && battle.turn>=2 && roll(100)<rare.escapePercent) {
    game.battle=null;
    event.outcome='enemyFled';
    messages.push(battle.name+'は逃げ出した！');
    return event;
  }
  event.enemyStrike={kind:battle.kind,variant:battle.variant,intent:battle.intent};
  const {damage,blocked,taken,defense,timedGuard}=enemyAttack(game,battle,action,roll,messages);
  if(game.hp && ally) {
    const dealt=event.assist?.damage ?? 0;
    const counter=companionCounter(battle,ally,{base,defense,timedGuard,blocked,taken,assist:event.assist,limit:rare?1:battle.hp+dealt},messages);
    if(counter) {
      battle.hp-=counter.damage-dealt;
      event.assist=counter;
      if(!battle.hp)return victory(game,event,boss);
    }
  }
  if(boss){
    if(!game.hp){
      game.battle=null;event.outcome='lost';return event;
    }
    battle.opening=battle.intent==='wave' && action==='guard';
    if(battle.opening)messages.push('大波をしのいだ！ 次の一手は開いた鱗を狙える。');
  }
  if(!game.hp)return {type:'return',reason:'exhausted',kind:battle.kind,name:battle.name,damage,messages,
    enemyStrike:event.enemyStrike,...(event.attack?{attack:event.attack}:{}),...(event.assist?{assist:event.assist}:{})};
  const pattern=boss?LEVIATHAN.pattern:(rare ?? MONSTERS[battle.kind]).pattern;
  battle.intent=pattern[battle.turn%pattern.length];
  return event;
}

function victory(game,event,boss) {
  const golden=game.battle.golden;
  game.battle=null;event.outcome='victory';
  if(boss)event.messages.push(event.name+'を討伐した！');
  else awardDungeonExperience(game,event,golden?3:RARE_MONSTERS[event.kind]?.xpMultiplier ?? 1);
  const recovery=Math.min(maxHp(game)-game.hp,gradeAt(game.grade).victoryHeal);
  if(recovery>0) {
    game.hp+=recovery;
    event.messages.push('昇級能力でHPが'+recovery+'回復。');
  }
  return event;
}

function awardDungeonExperience(game,event,multiplier) {
  const before=adventureProgress(game.xp,game.grade);
  const earned=victoryExperience(game.floor,before.level,game.grade)*multiplier;
  const bonusPercent=2*(game.blessings?.adventure ?? 0)+(game.challengeGrace?5:0);
  const bonus=earned*bonusPercent+(game.xpRemainder ?? 0);
  const cap=maxAdventureXp(game.grade);
  game.xp=Math.min(cap,before.xp+earned+Math.floor(bonus/100));
  game.xpRemainder=game.xp===cap?0:bonus%100;
  event.xpGain=game.xp-before.xp;
  const after=adventureProgress(game.xp,game.grade);
  event.messages.push(event.name+'を倒した！ 経験値＋'+event.xpGain+'。');
  if(after.level>before.level) {
    const gainedHp=baseMaxHp(after.level,game.grade)-baseMaxHp(before.level,game.grade);
    game.hp=Math.min(maxHp(game),game.hp+gainedHp);
    event.messages.push('冒険者Lv.'+after.level+'に上がった！');
  }
}
