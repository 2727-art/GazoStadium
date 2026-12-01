import {canUseQuestItem,maxHp,MONSTERS} from './game-core.mjs?v=fishing-accessories-v1';
import {GEAR_CATALOG,abilityText} from './gear-catalog.mjs?v=doll-relic-v1';
import {createBattleEffects} from './battle-effects.mjs?v=doll-relic-v1';

const $=id=>document.getElementById(id);
const intentText={
  attack:'こちらを狙っている。',
  heavy:'力をためている。次の強打に注意！',
  magic:'魔力が集まっている。',
  poison:'毒を使おうとしている。',
};
const intentNames={attack:'攻撃',heavy:'強打',magic:'魔法',poison:'毒攻撃'};

// Foot position in the 80px sprite, contact-shadow width, and impact height on stage.
// Flying monsters keep a gap above their smaller ground shadows.
const poses={
  gel:[71,51,.55],bat:[67,23,.49],rat:[67,39,.65],toadstool:[69,30,.57],
  spider:[71,48,.65],beetle:[68,40,.65],wolf:[70,37,.57],skeleton:[68,27,.54],
  golem:[70,47,.55],mage:[67,25,.52],wyvern:[68,24,.56],dragon:[65,43,.59],
};
export function placeBattleMonster(scene,image,kind,variant,src='./assets/bestiary/'+encodeURIComponent(kind)+'.png') {
  const [foot,shadow,impact]=poses[kind] || poses.gel;
  if(image.dataset.species!==kind) {
    image.src=src;image.dataset.species=kind;
    scene.style.setProperty('--sprite-bottom',(16-82*(1-foot/80))+'%');
    scene.style.setProperty('--shadow-width',shadow+'%');
  }
  image.dataset.variant=String(variant);
  return impact;
}

export function lootText(loot) {
  const gear=GEAR_CATALOG[loot.gearId];
  const abilities=(loot.abilities || []).map(abilityText);
  return '【'+gear.rank+'】'+gear.name+'を入手！'+(abilities.length?'　'+abilities.join(' ／ '):'');
}

export function createBattle({game,trade,open,sfx,onSelect}) {
  const dialog=$('battle-dialog'), commands=$('battle-actions');
  const buttons=[...commands.querySelectorAll('[data-battle]')];
  const mealPanel=$('battle-meal-actions'),mealButtons=[...mealPanel.querySelectorAll('[data-meal-rank]')];
  const scene=$('battle-scene'),image=$('battle-monster'),effects=createBattleEffects($('battle-effect'));
  let combatant=null,encounterKey=null,targetY=.57,recipes=[];
  function clearImpact() {
    effects.clear();sfx.stopAttack();
  }
  function receive(view,event) {
    if(view.fishing?.cookingTiers)recipes=view.fishing.cookingTiers;
    const battle=game.battle;
    if(!battle && (!dialog.open || event?.type!=='battle')) {
      if(dialog.open && (!view.run || combatant && !combatant.finished)){clearImpact();dialog.close();}
      return;
    }
    if(battle) {
      const key=view.run.id+'/'+view.run.snapshot.encounterSerial;
      const fresh=!dialog.open || key!==encounterKey || combatant?.finished || event?.type==='encounter';
      if(fresh)clearImpact();
      encounterKey=key;
      combatant={...battle};
      $('battle-name').textContent=battle.name;
      $('battle-location').textContent='鉱石の洞窟　地下'+game.floor+'階';
      $('battle-turn').textContent='第'+(battle.turn+1)+'ターン';
      targetY=placeBattleMonster(scene,image,battle.kind,battle.variant);
      scene.dataset.finished='';
      $('battle-enemy-hp').textContent=battle.hp+' / '+battle.maxHp;
      $('battle-enemy-meter').max=battle.maxHp;$('battle-enemy-meter').value=battle.hp;
      $('battle-intent').textContent=intentText[battle.intent] || '';
      if(game.equippedAccessories.includes('scale-monocle')) {
        const pattern=MONSTERS[battle.kind].pattern;
        $('battle-intent').textContent+='　銀鱗の片眼鏡：その次は'+intentNames[pattern[(battle.turn+1)%pattern.length]]+'。';
      }
      $('battle-intent').hidden=false;
      if(fresh)$('battle-log').textContent=battle.name+'が現れた！';
      commands.hidden=false;$('battle-continue').hidden=true;
      if(!dialog.open)open(dialog);
    }
    if(event?.type!=='battle')return;
    if(event.attack?.weaponId) {
      effects.play(event.attack.weaponId,event.attack.hits,{targetY});
      sfx.attack(event.attack.hits);
    } else clearImpact();
    const lines=[...(event.messages || [])];
    if(event.loot)lines.push(lootText(event.loot));
    if(!battle && combatant) {
      combatant.finished=true;
      commands.hidden=true;$('battle-continue').hidden=false;
      $('battle-turn').textContent=event.outcome==='victory'?'勝利':'離脱';
      $('battle-intent').hidden=true;
      scene.dataset.finished=event.outcome;
      if(event.outcome==='victory') {
        $('battle-enemy-meter').value=0;$('battle-enemy-hp').textContent='0 / '+combatant.maxHp;
      }
      $('battle-continue').focus({preventScroll:true});
    }
    $('battle-log').textContent=lines.join('\n');
  }
  function paint(disabled,view) {
    if(!dialog.open)return;
    const herbs=view?.inventory.herb || 0;
    for(const button of buttons) {
      const herb=button.dataset.battle==='herb';
      button.disabled=disabled || !game.battle || (herb && (!herbs || !canUseQuestItem(game,'herb')));
      if(herb)button.querySelector('small').textContent=herbs+'個';
    }
    mealPanel.hidden=!game.battle || !game.equippedAccessories.includes('skewer-brooch');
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
    if(!game.battle)return;
    const action=button.dataset.battle;
    if(trade(action==='herb'?{action:'use',item:'herb'}:{action:'runTurn',command:{type:'battle',action}}))onSelect();
  });
  for(const button of mealButtons)button.addEventListener('click',()=>{
    if(trade({action:'runTurn',command:{type:'battle',action:'meal',rank:button.dataset.mealRank}}))onSelect();
  });
  dialog.addEventListener('cancel',event=>{if(game.battle)event.preventDefault();});
  $('battle-continue').addEventListener('click',()=>{onSelect();dialog.close();});
  dialog.addEventListener('close',()=>{if(!dialog.open){clearImpact();combatant=null;encounterKey=null;}});
  return {receive,paint};
}
