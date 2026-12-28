import {setMonsterArt} from './monster-art.mjs?v=ink-v1';
import {canUseQuestItem,maxHp,MONSTERS,RARE_MONSTERS,LEVIATHAN} from './game-core.mjs?v=quest-cavern-1';
import {monsterIntentAt} from './dungeon-battle.mjs?v=quest-cavern-1';
import {GEAR_CATALOG,abilityText} from './gear-catalog.mjs?v=quest-cavern-1';
import {COMPANIONS,COMPANION_COLORS,COMPANION_RANKS} from './companions.mjs?v=rare-cave-v1';
import {companionSkill} from './companion-skills.mjs?v=shield-counter-v1';
import {createBattleEffects} from './battle-effects.mjs?v=quest-cavern-1';

const $=id=>document.getElementById(id);
const intentText={
  attack:'こちらを狙っている。',
  heavy:'力をためている。次の強打に注意！',
  magic:'魔力が集まっている。',
  poison:'毒を使おうとしている。',
  venom:'毒牙が光った。次は猛毒攻撃！ 最大HPの7%ずつ、3回の毒ダメージ。',
  heal:'花に光が集まっている。次はHPを最大20%回復する。',
};
const intentNames={attack:'攻撃',heavy:'強打',magic:'魔法',poison:'毒攻撃',venom:'猛毒攻撃',heal:'回復',wave:'大波'};

function rankBadge(rank) {
  const badge=document.createElement('b');
  badge.className='companion-rank';
  badge.dataset.rank=rank;
  badge.textContent=rank;
  return badge;
}
function showRankGain(change) {
  if(!change || change.rank===change.previousRank)return;
  $('battle-turn').append('　',rankBadge(change.previousRank),' → ',rankBadge(change.rank));
}

// A reload can finish a pending victory without an open battle dialog. Report
// only the matching server result, without replaying the turn or its effects.
export function restoredCompanionNotice({run,event},prior,command) {
  if(prior || !command?.runId || run?.id!==command.runId || run.revision!==command.revision+1)return '';
  if(command.action!=='use' && !(command.action==='runTurn' && command.command?.type==='battle'))return '';
  const change=event?.companionRank;
  if(event?.type!=='battle' || event.outcome!=='victory' || !change || change.kind!==event.kind)return '';
  const {kind,previousRank,rank,bond}=change;
  const name=COMPANIONS[kind].name;
  if(previousRank!==rank)return name+'が昇格！ 個体ランク '+previousRank+' → '+rank;
  const {bond:target,next}=COMPANION_RANKS[rank];
  return name+'の絆＋1！ '+bond+' / '+target+' pt　あと'+(target-bond)+'ptで'+next+'に昇格。';
}

// Foot position in the 80px sprite, contact-shadow width, and impact height on stage.
// Flying monsters keep a gap above their smaller ground shadows.
const poses={
  gel:[71,51,.55],bat:[67,23,.49],rat:[67,39,.65],toadstool:[69,30,.57],
  spider:[71,48,.65],beetle:[68,40,.65],wolf:[70,37,.57],skeleton:[68,27,.54],
  golem:[70,47,.55],mage:[67,25,.52],wyvern:[68,24,.56],dragon:[65,43,.59],leviathan:[74,52,.55],
  'bell-crab':[76,49,.60],'mirror-moth':[68,24,.51],'star-stag':[76,33,.54],
  viper:[73,47,.53],fairy:[68,24,.48],
};
export function placeBattleMonster(scene,image,kind,variant,src) {
  const [foot,shadow,impact]=poses[kind] || poses.gel;
  if(image.dataset.species!==kind) {
    setMonsterArt(image,kind,src);image.dataset.species=kind;
    scene.style.setProperty('--sprite-bottom',(16-82*(1-foot/80))+'%');
    scene.style.setProperty('--shadow-width',shadow+'%');
  }
  image.dataset.variant=String(variant);
  return impact;
}

export function lootText(loot) {
  const gear=GEAR_CATALOG[loot.gearId];
  const abilities=(loot.abilities || []).map(abilityText);
  const rank=gear.unique?'ユニーク':gear.rank;
  const extra=gear.origin==='wardrobe'?(gear.unique?'（死亡時も保持）':'')+'　生還すると外見を登録。':'';
  return '【'+rank+'】'+gear.name+'を入手！'+extra+(abilities.length?'　'+abilities.join(' ／ '):'');
}

export function createBattle({game,trade,open,sfx,onSelect}) {
  const dialog=$('battle-dialog'), commands=$('battle-actions');
  const buttons=[...commands.querySelectorAll('[data-battle]')];
  const mealPanel=$('battle-meal-actions'),mealButtons=[...mealPanel.querySelectorAll('[data-meal-rank]')];
  const scene=$('battle-scene'),image=$('battle-monster'),effects=createBattleEffects($('battle-effect'));
  const recruit=$('companion-recruit'),resume=$('battle-continue'),health=dialog.querySelector('.battle-health');
  let pendingOffer=null;
  let boss=null;
  const flee=commands.querySelector('[data-battle="flee"]'),tideCall=$('battle-tide-call');
  let combatant=null,encounterKey=null,targetY=.57,recipes=[];
  function clearImpact() {
    effects.clear();sfx.stopAttack();
  }
  function showStatus(fight,event) {
    if(!fight && !dialog.open)return;
    const enemyTurns=Math.max(fight?.enemyPoison || 0,fight?.fangTurns || 0);
    $('battle-enemy-status').textContent=enemyTurns?'毒　あと'+enemyTurns+'回':'';
    $('battle-hero-status').textContent=fight?.playerPoison?
      (fight.venom?'猛毒':'毒')+'　あと'+fight.playerPoison+'回':'';
    if(!(event?.enemyHeal || event?.companionHeal) || matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    for(const [id,healed] of [['battle-enemy-meter',event?.enemyHeal],['battle-hero-meter',event?.companionHeal]]) {
      if(healed)$(id).animate([{boxShadow:'0 0 12px 2px #8df9b4'},{boxShadow:'0 0 0 transparent'}],700);
    }
  }
  function showAlly(fight,waterside=false) {
    const panel=$('battle-ally');
    panel.hidden=!fight || !game.activeCompanion;
    if(panel.hidden){panel.open=false;return;}
    const names=[],details=[];
    for(const [slot,ally] of [game.activeCompanion,game.supportCompanion].entries()) {
      const skill=companionSkill(ally);
      if(!skill)continue;
      const {kind}=ally;
      const primed=slot?fight.supportPrimed:fight.allyPrimed;
      const misses=slot?fight.supportMisses:fight.allyMisses;
      const role=game.supportCompanion?(slot?'相棒　':'主力　'):'';
      let status='';
      if(primed || misses===3)status=kind==='bell-crab'?'次の一撃を軽減':'次の剣攻撃で発動';
      else if(kind==='star-stag')status='援護なし '+(misses || 0)+' / 3';
      else if(waterside && kind==='bat' || RARE_MONSTERS[fight.kind] && ['mage','toadstool'].includes(kind))status='この戦闘では発動しません';
      else if(kind==='rat' && fight.turn>=1)status='1ターン目終了';
      else if(kind==='dragon' && fight.turn>=4)status='4ターン目終了';
      else if(kind==='fairy' && fight.nextPrayerTurn>fight.turn+1)status='再発動まであと'+(fight.nextPrayerTurn-fight.turn-1)+'ターン';
      else if(fight.allySkillTurn===fight.turn && fight.turn>0 && (!game.supportCompanion || fight.allySkillKind===kind))status='直前のターンに発動';
      names.push(role+COMPANIONS[kind].name+(ally.rank?'【'+ally.rank+'】':'')+'「'+skill.name+'」'+(status?'　'+status:''));
      details.push(role+skill.condition+'と、'+skill.effect);
    }
    $('battle-ally-name').textContent=names.join('\n');
    $('battle-ally-skill').textContent=details.join('\n');
  }
  function receiveSeaDragon(view,event) {
    const encounter=view.leviathan?.encounter;
    const live=encounter?.phase==='battle'?encounter:null;
    const resolved=event?.type==='leviathan' && ['victory','lost'].includes(event.outcome);
    const previous=boss;
    boss=live;
    if(!live && !resolved) {
      if(previous && dialog.open){clearImpact();dialog.close();}
      return false;
    }
    const firstTurn=live && live.id!==previous?.id;
    showAlly(live?.battle,true);
    showStatus(live?.battle,event);
    if(firstTurn || !dialog.open)clearImpact();
    pendingOffer=null;recruit.hidden=true;
    combatant={kind:'leviathan',finished:!live};
    scene.dataset.waterside='true';scene.dataset.finished=event?.outcome==='victory'?'victory':'';
    $('battle-location').textContent='こもれびの街　川辺';
    $('battle-name').textContent='リヴァイアサン';
    delete image.dataset.golden;
    targetY=placeBattleMonster(scene,image,'leviathan',0);
    flee.textContent='安全にリリース';
    health.hidden=!live;commands.hidden=!live;mealPanel.hidden=true;tideCall.hidden=true;
    resume.hidden=Boolean(live);resume.textContent='川辺に戻る';
    const intent=$('battle-intent');
    intent.hidden=!live;
    if(live) {
      const fight=live.battle;
      $('battle-turn').textContent='第'+(fight.turn+1)+'ターン';
      $('battle-enemy-hp').textContent=fight.hp+' / '+fight.maxHp;
      $('battle-enemy-meter').max=fight.maxHp;$('battle-enemy-meter').value=fight.hp;
      const forecast=fight.intent==='wave'?'川の水が引いていく。次は大波！　防御すると鱗が開く。':intentText[fight.intent] || '';
      const lines=[...(fight.opening?['鱗が開いている。今なら守備を無視して攻撃できる。']:[]),forecast];
      if(game.equippedAccessories.includes('scale-monocle')){
        const next=intentNames[LEVIATHAN.pattern[(fight.turn+1)%LEVIATHAN.pattern.length]];
        lines.push('銀鱗の片眼鏡：その次は'+next+'。');
      }
      if(live.endureUsed)lines.push('踏みとどまりは使用済み。今なら安全にリリースできます。');
      intent.textContent=lines.join('　');
      if(firstTurn)$('battle-log').textContent='リヴァイアサンが水面に身を起こした！';
    } else {
      $('battle-turn').textContent=event.outcome==='victory'?'討伐成功':'敗北';
      showRankGain(event.companionRank);
    }
    if(!dialog.open)open(dialog);
    if(event?.type==='leviathan') {
      const lines=[...(event.messages || [])];
      if(event.loot?.abilities?.length)lines.push(event.loot.abilities.map(abilityText).join(' ／ '));
      if(event.outcome==='lost')lines.push('ユニーク装備、倉庫の品と永久装備は残っている。');
      if(lines.length)$('battle-log').textContent=lines.join('\n');
      effects.playTurn(event,{targetY});
      if(event.attack?.weaponId)sfx.attack(event.attack.hits);
      else sfx.stopAttack();
    }
    if(resolved)resume.focus({preventScroll:true});
    else if(firstTurn || live.endureUsed && !previous?.endureUsed)flee.focus({preventScroll:true});
    return true;
  }
  function receive(view,event,command) {
    if(view.fishing?.cookingTiers)recipes=view.fishing.cookingTiers;
    if(receiveSeaDragon(view,event))return;
    delete scene.dataset.waterside;flee.textContent='逃げる';
    const battle=game.battle;
    showAlly(battle);
    showStatus(battle,event);
    if(!battle && dialog.open && combatant && event?.type==='return' && event.enemyStrike){
      const defeated=combatant;
      defeated.finished=true;
      commands.hidden=true;mealPanel.hidden=true;health.hidden=true;resume.hidden=true;
      $('battle-turn').textContent='力尽きた';$('battle-intent').hidden=true;
      $('battle-log').textContent=(event.messages || []).join('\n');
      effects.playTurn(event,{targetY,onEnd:()=>{if(dialog.open && combatant===defeated)dialog.close();}});
      return;
    }
    const previousOffer=pendingOffer;
    pendingOffer=!battle && !view.leviathan?.encounter && view.companionOffer || null;
    let resolution='';
    if(previousOffer && command?.action==='recruitCompanion' && command.offerId===previousOffer.id) {
      const name=COMPANIONS[previousOffer.kind].name;
      const notice=command.accept?name+'（個体ランク'+(previousOffer.rank ?? 'B')+'）がなかまになった！':name+'を見送った。';
      resolution=[notice,...(view.event?.messages ?? [])].join('\n');
    }
    recruit.hidden=!pendingOffer;
    if(pendingOffer) {
      const {kind,variant,id,rank='B'}=pendingOffer;
      const name=COMPANIONS[kind].name;
      if(!dialog.open || event?.type!=='battle' && previousOffer?.id!==id) {
        clearImpact();
        combatant={kind,finished:true};
        delete image.dataset.golden;
        placeBattleMonster(scene,image,kind,variant);
        $('battle-name').textContent=name+'（'+COMPANION_COLORS[variant]+'）';
        $('battle-location').textContent=view.run?'鉱石の洞窟　地下'+game.floor+'階':'こもれびの街';
        $('battle-turn').textContent='なかまとの出会い';
        $('battle-log').textContent=resolution;
        $('battle-intent').hidden=true;
        commands.hidden=true;mealPanel.hidden=true;health.hidden=true;
      }
      scene.dataset.finished='recruit';resume.hidden=true;
      $('companion-recruit-title').textContent=name+'が起き上がった！';
      const skill=companionSkill({kind,variant,level:1,rank});
      $('companion-recruit-hint').replaceChildren('個体ランク ',rankBadge(rank),'　固有特技 ＋'+skill.rankBonus+'%\n「'+skill.name+'」'+skill.condition+'と、'+skill.effect
        +'\nこちらを見ている。なかまにしますか？');
      if(!dialog.open)open(dialog);
      if(previousOffer?.id!==id)queueMicrotask(()=>{if(pendingOffer?.id===id)$('companion-accept').focus();});
    } else if(previousOffer && !battle && dialog.open && event?.type!=='battle') {
      const text=resolution || 'なかまの記録を更新しました。';
      const log=$('battle-log');
      log.textContent=[log.textContent,text].filter(Boolean).join('\n');
      resume.hidden=false;resume.textContent=view.run?'探索に戻る':'街に戻る';
      resume.focus();
      return;
    }
    if(!battle && (!dialog.open || event?.type!=='battle')) {
      if(!pendingOffer && dialog.open && (!view.run || combatant && !combatant.finished)){clearImpact();dialog.close();}
      return;
    }
    if(battle) {
      health.hidden=false;resume.textContent='探索に戻る';
      const key=view.run.id+'/'+view.run.snapshot.encounterSerial;
      const fresh=!dialog.open || key!==encounterKey || combatant?.finished || event?.type==='encounter';
      if(fresh)clearImpact();
      encounterKey=key;
      combatant={...battle};
      $('battle-name').textContent=battle.name;
      $('battle-location').textContent='鉱石の洞窟　地下'+game.floor+'階'+(battle.golden?'　経験値3倍・個体A以上':'');
      $('battle-turn').textContent='第'+(battle.turn+1)+'ターン';
      targetY=placeBattleMonster(scene,image,battle.kind,battle.variant);
      image.dataset.golden=String(battle.golden===true);
      scene.dataset.finished='';
      $('battle-enemy-hp').textContent=battle.hp+' / '+battle.maxHp;
      $('battle-enemy-meter').max=battle.maxHp;$('battle-enemy-meter').value=battle.hp;
      const rare=RARE_MONSTERS[battle.kind];
      $('battle-intent').textContent=rare ? (battle.turn===0?'まだ逃げる様子はない。':'逃走の気配。敵が行動すると'+rare.escapePercent+'%で逃げる。') : intentText[battle.intent] || '';
      if(battle.intent==='heavy' && game.activeCompanion?.kind==='skeleton' && (game.gearLoadout?.shield || game.shield)) {
        $('battle-intent').textContent='次は強打！ 「防御」で盾受けし、骸骨兵が連携反撃する。';
      } else if(battle.intent==='heavy' && game.supportCompanion?.kind==='skeleton' && (game.gearLoadout?.shield || game.shield)) {
        $('battle-intent').textContent='次は強打！ 「防御」で、主力の特技が発動しなければ相棒の骸骨兵が盾受けと連携反撃を狙う。';
      }
      if(game.equippedAccessories.includes('scale-monocle')) {
        const next=intentNames[monsterIntentAt(rare ?? MONSTERS[battle.kind],battle.turn+1)];
        $('battle-intent').textContent+='　銀鱗の片眼鏡：その次は'+(rare?'逃げるか、'+next:next)+'。';
      }
      $('battle-intent').hidden=false;
      if(fresh)$('battle-log').textContent=rare?'希少な'+battle.name+'が現れた！ 通常打は1ダメージ。会心と連撃が有効だ。':battle.name+'が現れた！';
      commands.hidden=false;$('battle-continue').hidden=true;
      if(!dialog.open)open(dialog);
    }
    if(event?.type!=='battle')return;
    if(event.attack?.weaponId)sfx.attack(event.attack.hits);
    else sfx.stopAttack();
    const lines=[...(event.messages || [])];
    if(event.loot)lines.push(lootText(event.loot));
    if(!battle && combatant) {
      combatant.finished=true;
      commands.hidden=true;resume.hidden=Boolean(pendingOffer);
      $('battle-turn').textContent=event.outcome==='victory'?'勝利':event.outcome==='enemyFled'?'魔物が逃げた':'離脱';
      showRankGain(event.companionRank);
      $('battle-intent').hidden=true;
      scene.dataset.finished=pendingOffer?'recruit':event.outcome==='enemyFled'?'retreating':event.outcome;
      if(event.outcome==='enemyFled')health.hidden=true;
      if(event.outcome==='victory') {
        $('battle-enemy-meter').value=0;$('battle-enemy-hp').textContent='0 / '+combatant.maxHp;
      }
      if(!pendingOffer)resume.focus({preventScroll:true});
    }
    $('battle-log').textContent=lines.join('\n');
    const departing=event.outcome==='enemyFled'?combatant:null;
    effects.playTurn(event,{targetY,onEnd:departing?()=>{
      if(dialog.open && combatant===departing)scene.dataset.finished='enemyFled';
    }:undefined});
  }
  function paint(disabled,view) {
    if(!dialog.open)return;
    $('companion-accept').disabled=$('companion-decline').disabled=disabled || !pendingOffer;
    const fight=boss?.battle ?? game.battle;
    for(const button of buttons) {
      const item=button.dataset.battle;
      button.disabled=disabled || !fight;
      if(!button.hasAttribute('data-consumable'))continue;
      const count=view?.inventory[item] ?? 0;
      button.disabled ||= !count || !canUseQuestItem(boss?{...game,battle:fight}:game,item);
      button.querySelector('small').textContent=count+'個';
      if(item==='antidote')button.hidden=Boolean(boss && !fight?.playerPoison);
    }
    tideCall.hidden=Boolean(boss) || !game.battle || !game.activeCompanion || !game.equippedAccessories.includes('leviathan-pearl');
    tideCall.disabled=disabled || game.tideCallUsed;
    tideCall.textContent=game.tideCallUsed?'潮呼びは使用済み':'潮呼びで攻撃（援護確定・1探索1回）';
    mealPanel.hidden=Boolean(boss) || !game.battle || !game.equippedAccessories.includes('skewer-brooch');
    if(!mealPanel.hidden) {
      const stores=view?.fishing?.meals ?? {};
      for(const button of mealButtons) {
        const rank=button.dataset.mealRank, count=stores[rank] ?? 0;
        const heal=recipes.find(tier=>tier.rank===rank)?.healHp;
        button.hidden=!count;
        button.disabled=disabled || game.battleMealUsed || game.hp>=maxHp(game);
        button.textContent=rank+' 焼き魚 ×'+count+(heal?'（HP＋'+heal+'）':'');
      }
      $('battle-meal-status').textContent=game.battleMealUsed?'この探索では使用済みです。':
        !mealButtons.some(button=>!button.hidden)?'焼き魚を持っていません。':game.hp>=maxHp(game)?'HPは満タンです。':'';
    }
    $('battle-hero-meter').max=maxHp(game);$('battle-hero-meter').value=game.hp;
  }
  for(const button of buttons)button.addEventListener('click',()=>{
    const action=button.dataset.battle;
    if(boss) {
      if(trade({action:'leviathanAction',encounterId:boss.id,revision:boss.revision,command:action==='flee'?'release':action}))onSelect();
      return;
    }
    if(!game.battle)return;
    if(trade(button.hasAttribute('data-consumable')?{action:'use',item:action}:{action:'runTurn',command:{type:'battle',action}}))onSelect();
  });
  tideCall.addEventListener('click',()=>{
    if(game.battle && trade({action:'runTurn',command:{type:'battle',action:'tideCall'}}))onSelect();
  });
  for(const button of mealButtons)button.addEventListener('click',()=>{
    if(trade({action:'runTurn',command:{type:'battle',action:'meal',rank:button.dataset.mealRank}}))onSelect();
  });
  for(const [id,accept] of [['companion-accept',true],['companion-decline',false]]) {
    $(id).addEventListener('click',()=>{
      if(pendingOffer && trade({action:'recruitCompanion',offerId:pendingOffer.id,accept}))onSelect();
    });
  }
  dialog.addEventListener('cancel',event=>{if(boss || game.battle || pendingOffer)event.preventDefault();});
  $('battle-continue').addEventListener('click',()=>{onSelect();dialog.close();});
  dialog.addEventListener('close',()=>{if(!dialog.open){clearImpact();combatant=null;encounterKey=null;}});
  return {receive,paint};
}
