import {COMPANIONS,companionRankBonus} from './companions.mjs?v=rare-cave-v1';

// Start with a new ranking week. Earlier raids keep their original combat rules.
export const GODDESS_SKILLS_START=Date.parse('2026-12-07T00:00:00+09:00');
export const GODDESS_REPEATING_SKILLS_START=Date.parse('2026-12-14T00:00:00+09:00');
export const GODDESS_RANKS_START=Date.parse('2026-12-21T00:00:00+09:00');
const levels=[1,30,60,99];
const timedCounterMultiplier=2;
const strike=percent=>'剣の基礎ダメージの'+percent+'%で追撃。';
const reduce=percent=>'その一撃のダメージを'+percent+'%軽減。';
const skills={
  gel:{name:'癒しのしずく',condition:'戦闘中に薬草・上薬草・焼き魚を使う',values:[20,30,40,50],
    effect:p=>'道具の回復量を'+p+'%上乗せ。'},
  bat:{name:'目くらまし',condition:'「逃げる」に失敗する',values:[50,54,58,62],
    effect:p=>'そのターンに受けるダメージを'+p+'%軽減。'},
  rat:{name:'先駆け',condition:'1ターン目に剣で攻撃する',values:[18,24,30,36],effect:strike},
  toadstool:{name:'毒胞子',condition:'剣攻撃を援護する',values:[100,110,120,130],
    effect:p=>'次の剣攻撃に毒特効が効く。特効の追加ダメージは通常の'+p+'%（特効のない剣は8%を基準に計算）。'},
  spider:{name:'絡め糸',condition:'敵が強打・大波・審判を放つ',values:[18,22,26,30],effect:reduce},
  beetle:{name:'鉄殻の構え',condition:'盾を装備して「防御」する',values:[6,10,14,18],
    effect:p=>'盾受けが確定し、受けるダメージをさらに'+p+'%軽減。'},
  wolf:{name:'狩りの牙',condition:'主人公が会心を出す',values:[42,50,58,66],effect:strike},
  skeleton:{name:'連携反撃',condition:'主人公が盾受けに成功する',values:[50,60,70,80],
    effect:p=>'冒険者の守備力の'+p+'%で反撃。強打に「防御」を合わせると盾受けが必ず成功し、反撃の威力が'+timedCounterMultiplier+'倍。'},
  golem:{name:'身代わり',condition:'HPが30%以下で敵の一撃を受ける',values:[24,32,40,48],effect:reduce},
  mage:{name:'鎧砕きの呪文',condition:'剣攻撃を援護する',values:[14,16,18,20],
    effect:p=>'次の剣攻撃で、敵の守備力をさらに'+p+'%無視。'},
  wyvern:{name:'急降下',condition:'主人公が連撃を出す',values:[36,44,52,60],
    effect:p=>strike(p)+'3連撃なら追撃の威力がさらに1.25倍。'},
  dragon:{name:'灼熱の息',condition:'4ターン目を迎える',values:[32,38,44,50],
    effect:p=>'剣の基礎ダメージの'+p+'%のブレスを放つ。'},
  viper:{name:'猛毒の牙',condition:'剣攻撃に通常援護が出る',values:[4,5,6,7],
    effect:p=>'2ターン、敵の最大HPの'+p+'%ずつ毒ダメージ。剣の毒特効も効く。'},
  fairy:{name:'癒しの祈り',condition:'HPが半分以下で剣攻撃する',values:[4,5,6,7],
    effect:p=>'最大HPの'+p+'%を回復。3ターン後から再び使える。'},
  'bell-crab':{name:'鈴の余韻',condition:'「防御」した次のターンに攻撃を受ける',values:[28,32,36,40],effect:reduce},
  'mirror-moth':{name:'魔法返し',condition:'敵の魔法を受ける',values:[38,44,50,56],
    effect:p=>'魔法で失ったHPの'+p+'%をダメージとして返す。'},
  'star-stag':{name:'星の導き',condition:'剣で3回続けて援護が出ず、再び剣で攻撃する',values:[46,54,62,70],effect:strike},
  leviathan:{name:'逆巻く潮',condition:'「防御」で潮をため、次に剣で攻撃する',values:[42,48,54,60],
    effect:p=>'剣の基礎ダメージの'+p+'%の大波で追撃。'},
};

export function companionSkill(ally) {
  if(!ally || !Object.hasOwn(skills,ally.kind))return null;
  const {name,condition,values,effect}=skills[ally.kind];
  const stage=levels.findLastIndex(level=>level<=Math.max(1,ally.level ?? 1))+1;
  const colors=ally.colors ?? [ally.variant];
  const singleForm=Boolean(COMPANIONS[ally.kind].source);
  const colorBonus=singleForm?0:5*[1,2,3].filter(color=>colors.includes(color)).length;
  const rankBonus=companionRankBonus(ally.rank);
  const percent=values[stage-1]*(100+(singleForm?15:colorBonus)+rankBonus)/100;
  return {name,condition,percent,effect:effect(percent),colorBonus,rankBonus,stage,nextLevel:levels[stage] ?? null};
}

function announce(ally,messages,action) {
  messages.push(COMPANIONS[ally.kind].name+'の「'+skills[ally.kind].name+'」！ '+action);
}

// Earlier goddess challenges retain their once-per-battle limit.
function skillSpent(battle) {
  return battle.singleUseCompanion ? battle.allyUsed : battle.allySkillTurn===battle.turn;
}

function useSkill(battle) {
  if(battle.singleUseCompanion)battle.allyUsed=true;
  else {
    battle.allySkillTurn=battle.turn;
    delete battle.allyUsed;
  }
  delete battle.allyPrimed;
  delete battle.allyMisses;
}

// Charges belong to a particular companion. The main slot keeps the original
// save fields so that existing expeditions can resume in the middle of a turn.
function copyCharge(to, slot, from, source) {
  for(const key of ['Primed','Misses']) {
    if(from[source+key]===undefined)delete to[slot+key];
    else to[slot+key]=from[source+key];
  }
}

export function hasCompanionPair(primary,support) {
  return Boolean(primary && support && primary.kind!==support.kind && Object.hasOwn(skills,support.kind));
}

// Evaluate the primary against the actual turn, including the enemy attack.
// An early support attack must never pre-empt a later primary shield counter.
// Each candidate uses an isolated fight and the same dice. Only the winning
// branch commits HP, score, gear effects, logs and RNG position.
export function resolveCompanionPair(initial,turn,primary,support,play) {
  const main=play({...initial},primary);
  if(main.battle.allySkillTurn===turn) {
    main.battle.allySkillKind=primary.kind;
    return main;
  }

  const initialSupport={...initial};
  copyCharge(initialSupport,'ally',initial,'support');
  const other=play(initialSupport,support);
  const used=other.battle.allySkillTurn===turn;
  const chosen=used?other:main;
  copyCharge(chosen.battle,'support',other.battle,'ally');
  if(used) {
    copyCharge(chosen.battle,'ally',main.battle,'ally');
    chosen.battle.allySkillKind=support.kind;
  }
  // Include newly prepared skills in the log even when the other companion
  // took the visible action. A preparation never inflicts a second hit.
  const waiting=used?main:other, waitingAlly=used?primary:support;
  if(waiting.battle.allyPrimed && !(used?initial.allyPrimed:initial.supportPrimed)) {
    const prefix=COMPANIONS[waitingAlly.kind].name+'の「';
    const message=waiting.messages.find(line=>line.startsWith(prefix));
    if(message && !chosen.messages.includes(message))chosen.messages.push(message);
  }
  return chosen;
}

export function swordSkill(battle,ally,messages) {
  const bonus={armorBreak:0,spore:0};
  if(!battle.allyPrimed || !ally || skillSpent(battle))return bonus;
  if(ally.kind==='mage') {
    bonus.armorBreak=companionSkill(ally).percent;
    messages.push('鎧砕きの呪文で、剣が守りの隙間を突いた！');
  } else if(ally.kind==='toadstool') {
    bonus.spore=companionSkill(ally).percent;
    messages.push('毒胞子に剣の毒特効が効いた！');
  } else return bonus;
  useSkill(battle);
  return bonus;
}

export function poisonBonus(poisoned,bane,spore) {
  if(spore)return (bane || 8)*spore/100;
  return poisoned?bane:0;
}

export function companionFang(battle,ally,messages) {
  if(ally?.kind!=='viper' || skillSpent(battle))return;
  battle.fangTurns=2;
  battle.fangPercent=companionSkill(ally).percent;
  useSkill(battle);
  announce(ally,messages,'2ターン、毒が回る。');
}

// Sword and fang poisons expire independently. Only the stronger one deals
// damage on a shared turn, and renewing either never extends the other.
export function poisonTickPercent(battle,swordTurns) {
  let percent=0;
  if(battle[swordTurns]) {
    battle[swordTurns]--;
    percent=7;
  }
  if(battle.fangTurns) {
    percent=Math.max(percent,battle.fangPercent);
    battle.fangTurns--;
    if(!battle.fangTurns)delete battle.fangPercent;
  }
  return percent;
}

export function companionPrayer(battle,ally,hpBeforeAttack,hp,cap,messages) {
  if(ally?.kind!=='fairy' || hpBeforeAttack*2>cap || hp>=cap ||
      battle.turn<(battle.nextPrayerTurn ?? 0) || skillSpent(battle))return 0;
  const amount=Math.min(cap-hp,Math.max(1,Math.round(cap*companionSkill(ally).percent/100)));
  useSkill(battle);
  battle.nextPrayerTurn=battle.turn+3;
  announce(ally,messages,'HPが'+amount+'回復。');
  return amount;
}

export function companionHeal(battle,ally,amount,missing,messages) {
  if(ally?.kind!=='gel' || skillSpent(battle) || missing<=amount)return Math.min(missing,amount);
  const extra=Math.min(missing-amount,Math.round(amount*companionSkill(ally).percent/100));
  if(extra) {
    useSkill(battle);
    announce(ally,messages,'回復量が'+extra+'増えた。');
  }
  return amount+extra;
}

function strikeTrigger(battle,kind,hits) {
  if(kind==='dragon' && battle.turn===4)return '4ターン目に灼熱の息を放った';
  if(!hits.length)return '';
  if(kind==='rat' && battle.turn===1)return '最初の一撃に続いた';
  if(kind==='wolf' && hits.some(hit=>hit.critical))return '会心に合わせて飛びかかった';
  if(kind==='wyvern' && hits.length>1)return hits.length+'連撃に合わせて急降下した';
  if(kind==='leviathan' && battle.allyPrimed)return 'ためた潮が大波になった';
  if(kind==='star-stag' && battle.allyMisses===3)return '3回分の力を集めて駆け出した';
  return '';
}

export function companionAssist(battle,ally,{hits,regular,base,guard,limit=Infinity,rare=false,regularAlly=ally},messages) {
  if(!ally)return null;
  const {kind}=ally;
  const available=!skillSpent(battle);
  const trigger=available && strikeTrigger(battle,kind,hits);
  if(available && kind==='star-stag' && hits.length && !trigger) {
    battle.allyMisses=regular?0:(battle.allyMisses || 0)+1;
  }
  if(kind==='leviathan' && guard && available && !battle.allyPrimed) {
    battle.allyPrimed=true;
    announce(ally,messages,'防御に合わせて潮をためた。');
  }
  if(!regular && !trigger)return null;
  const normal=regular?base*(.25+.15*(regularAlly.level-1)/98):0;
  const power=kind==='wyvern' && hits.length>=3?1.25:1;
  const special=trigger?base*companionSkill(ally).percent/100*power:0;
  const damage=Math.min(limit,Math.max(1,Math.round(Math.max(normal,special))));
  if(trigger) {
    useSkill(battle);
    announce(ally,messages,trigger+'！ '+damage+'ダメージ。');
  } else {
    messages.push(COMPANIONS[regularAlly.kind].name+'の援護！ '+damage+'ダメージ。');
    // A fresh assist can prepare the next sword, even if this swing spent a charge.
    if((!battle.singleUseCompanion || available) && !battle.allyPrimed && !rare && damage<limit) {
      if(kind==='mage' || kind==='toadstool') {
        battle.allyPrimed=true;
        announce(ally,messages,kind==='mage'?'次の剣攻撃で敵の守りを崩す。':'次の剣攻撃に毒特効が効く。');
      }
    }
  }
  const actor=trigger?ally:regularAlly;
  return {kind:actor.kind,variant:actor.variant,damage};
}

export function rememberBellGuard(battle,ally,guard,messages,slot='allyPrimed') {
  if(ally?.kind!=='bell-crab')return;
  if(guard) {
    battle[slot]=true;
    announce(ally,messages,'次の一撃に防御の余韻が残る。');
  } else delete battle[slot];
}

export function companionGuard(battle,ally,{guard,failedFlee,inPeril,hasShield},messages) {
  const protection={block:false,resist:0};
  if(!ally || skillSpent(battle))return protection;
  const {kind}=ally;
  let reason;
  if(kind==='skeleton' && hasShield && guard && battle.intent==='heavy') {
    // Reserve the turn's skill for the counter after the enemy's strike.
    return {block:true,resist:0,timedGuard:true};
  }
  if(kind==='bat' && failedFlee)reason='逃げ道をふさいだ敵を惑わせた';
  if(kind==='spider' && ['heavy','wave','judgment'].includes(battle.intent))reason='大技を糸で押さえた';
  if(kind==='beetle' && hasShield && guard) {
    protection.block=true;
    reason='甲羅で盾を支えた';
  }
  if(kind==='golem' && inPeril)reason='瀕死の冒険者をかばった';
  if(kind==='bell-crab') {
    if(battle.allyPrimed)reason='前のターンの防御が響いた';
    else if(guard)rememberBellGuard(battle,ally,guard,messages);
  }
  if(reason) {
    protection.resist=companionSkill(ally).percent;
    useSkill(battle);
    if(kind==='bell-crab' && guard && !battle.singleUseCompanion)battle.allyPrimed=true;
    announce(ally,messages,reason+'！ '+protection.resist+'%軽減。');
  }
  return protection;
}

// Ordinary assistance may already have landed before the enemy action. Only
// the additional damage of the stronger counter is applied to HP and score.
export function companionCounter(battle,ally,{base,defense,timedGuard=false,blocked,taken,assist,limit=Infinity},messages) {
  if(!ally || skillSpent(battle))return null;
  const {kind,variant}=ally;
  const reflect=kind==='mirror-moth' && battle.intent==='magic' && taken>0;
  if(!reflect && !(kind==='skeleton' && blocked))return null;
  // Older ranked attempts omit defense and keep their original sword-based counter.
  const power=reflect?taken:(defense ?? base);
  const multiplier=timedGuard?timedCounterMultiplier:1;
  const damage=Math.min(limit,Math.max(1,Math.round(power*companionSkill(ally).percent/100*multiplier)));
  if(assist && damage<=assist.damage && !timedGuard)return null;
  const combined=Math.max(damage,assist?.damage ?? 0);
  useSkill(battle);
  let action='盾受けに合わせて反撃した';
  if(reflect)action='魔法を返した';
  if(timedGuard)action='強打を受け止めて反撃した';
  announce(ally,messages,action+'！ '+(assist?'援護を含めて':'')+combined+'ダメージ。');
  return {kind,variant,damage:combined,counter:true};
}
