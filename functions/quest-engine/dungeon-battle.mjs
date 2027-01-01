import {loadoutEffects,equippedPower} from './gear-catalog.mjs?v=quest-cavern-1';
import {isHpInPeril} from './health-state.mjs';
import {companionAssist,companionCounter,companionFang,companionGuard,companionHeal,companionPrayer,
  hasCompanionPair,poisonBonus,poisonTickPercent,rememberBellGuard,resolveCompanionPair,swordSkill}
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
  viper:{name:'猛毒ヘビ',maxHp:10,attack:6,armor:1,pattern:['venom','attack','attack']},
  fairy:{name:'癒しの妖精',maxHp:9,attack:6,armor:0,pattern:['attack','heal','magic'],repeat:['attack','magic']},
};
const families=Object.keys(MONSTERS), colors=['','蒼紋の','紅蓮の','宵闇の'];
export function monsterIntentAt({pattern,repeat},turn) {
  if(repeat && turn>=pattern.length)return repeat[(turn-pattern.length)%repeat.length];
  return pattern[turn%pattern.length];
}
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
export function herbRecovery(game,item='herb') {
  const amount=(game.challengeGrace?12:10)*(item==='highHerb'?3:1);
  return game.gearLoadout?.weapon?.gearId==='weapon-blood'?amount/2:amount;
}
export function maxHp(game,shield=loadoutEffects(game.gearLoadout)) {
  const base=baseMaxHp(adventureProgress(game.xp,game.grade).level,game.grade);
  const equipped=base+shield.maxHp+Math.floor(base*shield.maxHpPercent/100);
  return equipped+Math.floor(equipped*3*(game.blessings?.vitality ?? 0)/200);
}
// The caller resolves the active daily draw. It is never saved in a run.
export const newYearGrants=(rank,bonus)=>rank==='super' || rank===bonus;
const newYearPower=game=>newYearGrants(game.newYearRank,'power')?1.1:1;
function attackPower(game,effects) {
  const gear=game.gearLoadout?.weapon;
  const blade=gear?equippedPower(gear):game.weapon==='iron'?4:game.weapon==='wood'?2:0;
  const equipped=blade+baseStats(adventureProgress(game.xp,game.grade).level,game.grade).attack+effects.attack;
  const power=equipped*(100+(game.blessings?.attack ?? 0))/100;
  return (effects.gold?Math.floor(power*.9):power)*newYearPower(game);
}
function defensePower(game,effects) {
  const gear=game.gearLoadout?.shield;
  const armor=gear?equippedPower(gear):(game.shield==='iron'?1:0)+(game.shieldLevels?.[game.shield] || 0);
  const equipped=armor+baseStats(adventureProgress(game.xp,game.grade).level,game.grade).defense+effects.defense;
  return equipped*(100+(game.blessings?.defense ?? 0))/100*newYearPower(game);
}
export function combatStats(game) {
  const effects=loadoutEffects(game.gearLoadout);
  const hp=maxHp(game,effects);
  const rage=effects.rage && isHpInPeril(game.hp,hp);
  return {hp,attack:attackPower(game,effects)*(rage?1.8:1),defense:defensePower(game,effects)};
}

// The expedition owns the one-use revival charge. Isolated boss encounters
// store their charge on the encounter itself, never on a fresh town object.
export function reviveWithGear(owner,cap,effects,chance,messages) {
  if(effects.survival && chance(effects.survival)) {
    messages.push('生存の力でHP1で耐えた！');
    return 1;
  }
  if(!effects.phoenix || owner.phoenixUsed)return 0;
  owner.phoenixUsed=true;
  const hp=Math.max(1,Math.floor(cap/2));
  messages.push('不死鳥の鎧で復活！ HPが'+hp+'回復。');
  return hp;
}
export function surviveHit(game,damage,roll,messages=[],effects=loadoutEffects(game.gearLoadout)) {
  if(!damage)return false;
  game.hp=Math.max(0,game.hp-damage);
  if(game.hp)return false;
  const boss=game.battle?.kind==='leviathan';
  if(!game.endureUsed && (boss || effects.endure)) {
    game.endureUsed=true;
    game.hp=1;
    messages.push(boss?'HP1で耐えた！ 今なら安全にリリースできる。':'踏みとどまってHP1で耐えた！');
  } else {
    game.hp=reviveWithGear(boss?game.battle:game,maxHp(game,effects),effects,p=>roll?.(100)<p,messages);
  }
  return game.hp>0;
}
function swordBase(game,battle,effects,armorBreak=0) {
  if(RARE_MONSTERS[battle.kind])return 1;
  const armor=battle.opening?0:battle.armor*(1-effects.pierce/100)*(1-armorBreak/100);
  const rage=effects.rage && isHpInPeril(game.hp,maxHp(game,effects));
  return Math.max(1,attackPower(game,effects)*(rage?1.8:1)-armor);
}
function strikeEnemy(game,battle,roll,messages,effects) {
  const gear=game.gearLoadout?.weapon;
  const grade=gradeAt(game.grade);
  const rare=RARE_MONSTERS[battle.kind];
  const {armorBreak,spore}=swordSkill(battle,game.activeCompanion,messages);
  const base=swordBase(game,battle,effects,armorBreak);
  let bonus=100;
  if(isHpInPeril(game.hp,maxHp(game,effects)))bonus+=effects.lastStandAttack;
  if(battle.kind==='leviathan' || MONSTERS[battle.kind]?.dragon)bonus+=effects.dragonBane;
  if(battle.riposte && !rare) {
    bonus+=effects.riposte;
    if(gear?.gearId==='doll-liberator-sword')messages.push('盾受けに応えて、剣の紫水晶が輝いた！');
  }
  battle.riposte=false;
  // Keep the first roll even at 0% so older saved battles replay the same turn.
  const rates=effects.multiHitRates;
  let hits=effects.twin?2:1;
  if(roll(100)<(rates[0] ?? 0))hits++;
  for(let n=1;n<rates.length;n++)if(roll(100)<rates[n])hits++;
  if(hits===2)messages.push('連撃！');
  if(hits>2)messages.push(hits+'連撃！');
  const hpBeforeStrikes=battle.hp;
  const weaponId=gear?.gearId ?? (game.weapon ? game.weapon+'-sword' : null);
  const attack={weaponId,hits:[]};
  for(let i=0;i<hits && battle.hp>0;i++) {
    if(i && effects.asura) {
      battle.asuraCrit=Math.min(100,(battle.asuraCrit ?? 0)+5);
      messages.push('修羅の籠手で会心率が上昇！ ＋'+battle.asuraCrit+'ポイント。');
    }
    const critical=roll(100)<5+effects.critRate+grade.critical+(battle.asuraCrit ?? 0);
    const multiplier=critical?1.5+effects.critDamage/100:1;
    const poisonBane=poisonBonus(battle.enemyPoison || battle.fangTurns,effects.poisonBane,spore);
    const finish=isHpInPeril(battle.hp,battle.maxHp)?effects.finisher:0;
    let damage=Math.max(1,Math.round(base*(bonus+poisonBane+finish)/100*multiplier*(effects.twin?.65:1)));
    if(rare)damage=critical?Math.min(4,Math.round(2*multiplier)):1;
    attack.hits.push({critical,damage:Math.min(battle.hp,damage)});
    battle.hp=Math.max(0,battle.hp-damage);
    messages.push((critical?'会心！ ':'')+damage+'ダメージ。');
    if(critical && effects.criticalHeal) {
      const hp=Math.min(maxHp(game,effects)-game.hp,effects.criticalHeal);
      if(hp>0) {game.hp+=hp;messages.push('会心でHPが'+hp+'回復。');}
    }
    if(battle.hp && effects.poisonStrike && roll(100)<effects.poisonStrike) {
      if(!battle.enemyPoison)messages.push('魔物に毒が回った。');
      battle.enemyPoison=3;
    }
  }
  if(effects.lifeSteal) {
    const actualDamage=hpBeforeStrikes-battle.hp;
    const recovery=Math.min(maxHp(game,effects)-game.hp,Math.floor(actualDamage*effects.lifeSteal/100));
    if(recovery>0) {
      game.hp+=recovery;
      messages.push('ダメージ吸収でHPが'+recovery+'回復。');
    }
  }
  return attack;
}
// A sequence of sword blows, including the one possible extra action, consumes
// a single step. Never append the bonus to hits: it cannot trigger another skill.
export function triggerJudgment(owner,effect,hits,messages,remaining=Infinity) {
  if(!effect || !hits?.length || !remaining)return 0;
  owner.judgmentCount=((owner.judgmentCount ?? 0)+1)%effect.interval;
  if(owner.judgmentCount)return 0;
  const base=hits.reduce((total,hit)=>total+hit.damage,0);
  const damage=Math.min(remaining,Math.max(1,Math.round(base*effect.percent/100)));
  messages.push(effect.title+'！ '+damage+'ダメージ。');
  return damage;
}
function enemyAttack(game,battle,action,roll,messages,effects) {
  const item=game.gearLoadout?.shield;
  const grade=gradeAt(game.grade);
  const wave=battle.intent==='wave', magic=battle.intent==='magic', heavy=battle.intent==='heavy' || wave;
  const defense=defensePower(game,effects);
  const cap=maxHp(game,effects),inPeril=isHpInPeril(game.hp,cap);
  const guard=action==='guard' || action==='antidote',hasShield=Boolean(item || game.shield);
  const protection=companionGuard(battle,game.activeCompanion,{guard,hasShield,inPeril,failedFlee:action==='flee'},messages);
  const dodged=effects.dodge && roll(100)<effects.dodge;
  const blocked=!dodged && hasShield && (roll(100)<5+effects.blockRate+grade.block || protection.block);
  const force=battle.attack*(heavy?1.7:1)*(wave && !guard?2:1);
  let damage=Math.max(1,force-defense*(magic?0.5:1));
  if(guard)damage*=.45;
  if(heavy)damage*=1-effects.heavyResist/100;
  if(magic)damage*=1-effects.magicResist/100;
  if(blocked)damage*=Math.max(.1,.65-effects.blockPower/100);
  if(inPeril)damage*=1-effects.lastStandDefense/100;
  damage*=1-protection.resist/100;
  damage=Math.max(1,Math.round(damage*(1-grade.directResist/100)));
  const attackName={attack:'攻撃',heavy:'強打',magic:'魔法',poison:'毒攻撃',venom:'猛毒攻撃',wave:'大波'}[battle.intent];
  if(dodged) {
    damage=0;
    messages.push(battle.name+'の'+attackName+'を回避！');
  } else messages.push((blocked?'盾受け！ ':'')+battle.name+'の'+attackName+'。'+damage+'ダメージ。');
  const beforeHit=game.hp;
  const endured=surviveHit(game,damage,roll,messages,effects);
  const taken=game.hp===1 && endured?beforeHit-1:Math.min(beforeHit,damage);
  const hit={damage,blocked,taken,defense,timedGuard:protection.timedGuard};
  if(endured && battle.kind==='leviathan')return hit;
  if(!game.hp)return hit;
  if(blocked) {
    battle.riposte=true;
    if(effects.blockHeal) {
      const before=game.hp;
      game.hp=Math.min(cap,game.hp+Math.max(1,Math.round(cap*effects.blockHeal/100)));
      messages.push('盾受けでHPが'+(game.hp-before)+'回復。');
    }
  }
  const venom=battle.intent==='venom';
  if(!dodged && action!=='antidote' && (venom || battle.intent==='poison') &&
      roll(100)<65*(1-effects.poisonResist/100)*(1-grade.poisonResist/100)) {
    battle.venom=venom || Boolean(battle.playerPoison && battle.venom);
    battle.playerPoison=3;
    messages.push(battle.venom?'猛毒を受けた。':'毒を受けた。');
  }
  if(battle.playerPoison && !endured) {
    const resist=game.activeCompanion?.kind==='bat'?protection.resist:0;
    const baseTick=battle.venom?Math.ceil(cap*7/100):Math.ceil(cap*.035);
    const tick=Math.max(1,Math.round(baseTick*(1-resist/100)));
    messages.push((battle.venom?'猛毒':'毒')+'で'+tick+'ダメージ。');
    surviveHit(game,tick,roll,messages,effects);
    battle.playerPoison--;
    if(!battle.playerPoison)battle.venom=false;
  }
  return hit;
}

// Commands have already been checked against inventory and run revision by the
// service. A turn cannot continue after a kill or escape.
export function battleTurn(game,action,roll,mealHp=0,assistRoll) {
  const battle=game.battle;
  if(!battle || battle.kind==='leviathan' || !['attack','guard','herb','highHerb','antidote','flee','meal','tideCall'].includes(action))return null;
  if(action==='antidote' && !battle.playerPoison)return null;
  if(action==='tideCall' && (game.zone!=='dungeon' || game.tideCallUsed || !game.activeCompanion ||
      !game.equippedAccessories?.includes('leviathan-pearl') || !(game.gearLoadout?.weapon || game.weapon)))return null;
  const event=resolvePartyTurn(game,action,roll,mealHp,assistRoll,false);
  if(!game.battle)return event;
  // A guard lasts exactly one turn. Healing skips the enemy strike, and a
  // primary skill can skip the support's entire turn, including its guard check.
  const guard=action==='guard' || action==='antidote';
  const healed=event.enemyHeal!==undefined;
  const primaryUsed=battle.allySkillTurn===battle.turn && battle.allySkillKind===game.activeCompanion?.kind;
  if(healed)rememberBellGuard(battle,game.activeCompanion,guard,event.messages);
  if(healed || primaryUsed) {
    rememberBellGuard(battle,game.supportCompanion,guard,event.messages,'supportPrimed');
  }
  return event;
}
export function leviathanTurn(game,action,roll,assistRoll=roll) {
  if(game.battle?.kind!=='leviathan' || !['attack','guard','herb','highHerb','antidote','release'].includes(action))return null;
  if(action==='antidote' && !game.battle.playerPoison)return null;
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
  const effects=loadoutEffects(game.gearLoadout);
  const allyBoost=1+effects.allyPower/100;
  function attack() {
    const strike=strikeEnemy(game,battle,roll,messages,effects);
    if(event.attack)event.attack.hits.push(...strike.hits);
    else event.attack=strike;
  }
  const healing=action==='herb' || action==='highHerb' || action==='meal';
  const guard=action==='guard' || action==='antidote';
  const hpBeforeAttack=game.hp;
  battle.turn++;
  if(battle.turn===1 && effects.wind && action!=='release' && roll(100)<20) {
    messages.push('疾風の脚甲で先制攻撃！');
    attack();
    // A lethal opener still resolves committed items and sword-triggered prayer.
    if(!battle.hp && (action==='guard' || action==='flee'))return victory(game,event,boss,effects);
  }
  if(action==='release') {
    game.battle=null;event.outcome='released';messages.push('竿をゆるめ、リヴァイアサンを川へ返した。');return event;
  } else if(action==='flee') {
    if(roll(100)<70+effects.escape) {
      game.battle=null;event.outcome='escaped';messages.push('魔物から逃げ切った。');return event;
    }
    messages.push('回り込まれた！');
  } else if(guard) {
    if(action==='antidote') {
      messages.push('毒消し草で'+(battle.venom?'猛毒':'毒')+'を消した。このターンは毒を防ぐ。');
      battle.playerPoison=0;
      battle.venom=false;
    }
    messages.push(game.shield?'盾を構えた。':'身を守った。');
  } else if(healing) {
    const name={herb:'薬草',highHerb:'上薬草',meal:'焼き魚'}[action];
    const amount=companionHeal(battle,ally,action==='meal'?mealHp:herbRecovery(game,action),maxHp(game)-game.hp,messages);
    game.hp+=amount;messages.push(name+'でHPを'+amount+'回復。');
  } else {
    if(battle.hp)attack();
    if(battle.hp && effects.extraAction && roll(100)<effects.extraAction) {
      messages.push('再行動！ もう一度剣を振った。');
      attack();
    }
    const judgment=triggerJudgment(battle,effects.judgment,event.attack?.hits,messages,battle.hp);
    if(judgment) {
      battle.hp-=judgment;
      event.judgment=judgment;
    }
    if(ally?.kind==='fairy' && event.attack.weaponId) {
      const restored=companionPrayer(battle,ally,hpBeforeAttack,game.hp,maxHp(game,effects),messages);
      if(restored) {
        game.hp+=restored;
        event.companionHeal=restored;
      }
    }
  }
  const base=ally && swordBase(game,battle,effects)*allyBoost;
  if(battle.hp && ally) {
    const call=action==='tideCall';
    if(call) {
      game.tideCallUsed=true;
      messages.push('海竜の真珠に呼応し、なかまが駆けつけた！');
    }
    const assist=companionAssist(battle,ally,{
      hits:event.attack?.hits ?? [],regular:call || (event.attack && assistRoll?.(100)<25+effects.assistRate),
      base,guard,limit:rare?1:battle.hp,rare,regularAlly,
    },messages);
    if(assist) {
      battle.hp-=assist.damage;
      event.assist=assist;
      if(battle.hp)companionFang(battle,ally,messages);
    }
  }
  if(battle.hp && (battle.enemyPoison || battle.fangTurns)) {
    const swordPoison=battle.enemyPoison;
    const percent=poisonTickPercent(battle,'enemyPoison');
    // Fang percentages have two decimal places. Scale to whole basis points
    // before multiplying so that exact hits stay exact. Preserve sword rounding.
    const raw=swordPoison && percent===7 ? .07*battle.maxHp : battle.maxHp*Math.round(percent*100)/10000;
    const damage=rare?1:Math.max(1,Math.ceil(raw));
    battle.hp=Math.max(0,battle.hp-damage);messages.push('毒で魔物に'+damage+'ダメージ。');
  }
  if(!battle.hp)return victory(game,event,boss,effects);
  if(rare && battle.turn>=2 && roll(100)<rare.escapePercent) {
    game.battle=null;
    event.outcome='enemyFled';
    messages.push(battle.name+'は逃げ出した！');
    return event;
  }
  const nextIntent=monsterIntentAt(boss?LEVIATHAN:(rare ?? MONSTERS[battle.kind]),battle.turn);
  if(battle.intent==='heal') {
    event.enemyHeal=Math.min(battle.maxHp-battle.hp,Math.round(battle.maxHp*.2));
    battle.hp+=event.enemyHeal;
    messages.push(battle.name+'は回復を唱えた。HPが'+event.enemyHeal+'回復。');
    battle.intent=nextIntent;
    return event;
  }
  event.enemyStrike={kind:battle.kind,variant:battle.variant,intent:battle.intent};
  const {damage,blocked,taken,defense,timedGuard}=enemyAttack(game,battle,action,roll,messages,effects);
  if(game.hp && ally) {
    const dealt=event.assist?.damage ?? 0;
    const counter=companionCounter(battle,ally,{base,defense:defense*allyBoost,timedGuard,blocked,taken:taken*allyBoost,assist:event.assist,limit:rare?1:battle.hp+dealt},messages);
    if(counter) {
      battle.hp-=counter.damage-dealt;
      event.assist=counter;
      if(!battle.hp)return victory(game,event,boss,effects);
    }
  }
  const reflect=effects.reflect+(effects.fudo && guard?200:0);
  if(game.hp && reflect && taken) {
    const dealt=Math.min(battle.hp,rare?1:Math.max(1,Math.round(taken*reflect/100)));
    battle.hp-=dealt;
    messages.push('装備の反射で'+dealt+'ダメージ。');
    if(!battle.hp)return victory(game,event,boss,effects);
  }
  if(boss){
    if(!game.hp){
      game.battle=null;event.outcome='lost';return event;
    }
    battle.opening=battle.intent==='wave' && guard;
    if(battle.opening)messages.push('大波をしのいだ！ 次の一手は開いた鱗を狙える。');
  }
  if(!game.hp)return {type:'return',reason:'exhausted',kind:battle.kind,name:battle.name,damage,messages,
    enemyStrike:event.enemyStrike,...(event.attack?{attack:event.attack}:{}),...(event.assist?{assist:event.assist}:{})};
  battle.intent=nextIntent;
  return event;
}

function victory(game,event,boss,effects) {
  const golden=game.battle.golden;
  game.battle=null;event.outcome='victory';
  if(boss)event.messages.push(event.name+'を討伐した！');
  else awardDungeonExperience(game,event,golden?3:RARE_MONSTERS[event.kind]?.xpMultiplier ?? 1);
  const recovery=Math.min(maxHp(game,effects)-game.hp,gradeAt(game.grade).victoryHeal+effects.victoryHeal);
  if(recovery>0) {
    game.hp+=recovery;
    event.messages.push((effects.victoryHeal?'戦闘後に':'昇級能力で')+'HPが'+recovery+'回復。');
  }
  return event;
}

function awardDungeonExperience(game,event,multiplier) {
  const before=adventureProgress(game.xp,game.grade);
  const earned=victoryExperience(game.floor,before.level,game.grade)*multiplier;
  const bonusPercent=2*(game.blessings?.adventure ?? 0)+(game.challengeGrace?5:0)
    +(newYearGrants(game.newYearRank,'great')?30:0);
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
