import {canUseQuestItem,maxHp} from './game-core.mjs?v=cavern-ruins-v2';
import {GEAR_CATALOG,abilityText} from './gear-catalog.mjs?v=shield-hp-v1';

const $=id=>document.getElementById(id);
const intentText={
  attack:'こちらを狙っている。',
  heavy:'力をためている。次の強打に注意！',
  magic:'魔力が集まっている。',
  poison:'毒を使おうとしている。',
};

export function lootText(loot) {
  const gear=GEAR_CATALOG[loot.gearId];
  const abilities=(loot.abilities || []).map(abilityText);
  return '【'+gear.rank+'】'+gear.name+'を入手！'+(abilities.length?'　'+abilities.join(' ／ '):'');
}

export function createBattle({game,trade,open}) {
  const dialog=$('battle-dialog'), commands=$('battle-actions');
  const buttons=[...commands.querySelectorAll('[data-battle]')];
  let combatant=null;
  function receive(view,event) {
    const battle=game.battle;
    if(!battle && (!dialog.open || event?.type!=='battle')) {
      if(dialog.open && (!view.run || combatant && !combatant.finished))dialog.close();
      return;
    }
    if(battle) {
      const fresh=!dialog.open || combatant?.finished || event?.type==='encounter';
      combatant={...battle};
      $('battle-name').textContent=battle.name;
      $('battle-location').textContent='鉱石の洞窟　地下'+game.floor+'階';
      $('battle-turn').textContent='第'+(battle.turn+1)+'ターン';
      const image=$('battle-monster');
      if(image.dataset.species!==battle.kind) {
        image.src='./assets/bestiary/'+encodeURIComponent(battle.kind)+'.png';image.dataset.species=battle.kind;
      }
      image.dataset.variant=String(battle.variant);
      $('battle-scene').dataset.finished='';
      $('battle-enemy-hp').textContent=battle.hp+' / '+battle.maxHp;
      $('battle-enemy-meter').max=battle.maxHp;$('battle-enemy-meter').value=battle.hp;
      $('battle-intent').textContent=intentText[battle.intent] || '';
      $('battle-intent').hidden=false;
      if(fresh)$('battle-log').textContent=battle.name+'が現れた！';
      commands.hidden=false;$('battle-continue').hidden=true;
      if(!dialog.open)open(dialog);
    }
    if(event?.type!=='battle')return;
    const lines=[...(event.messages || [])];
    if(event.loot)lines.push(lootText(event.loot));
    if(!battle && combatant) {
      combatant.finished=true;
      commands.hidden=true;$('battle-continue').hidden=false;
      $('battle-turn').textContent=event.outcome==='victory'?'勝利':'離脱';
      $('battle-intent').hidden=true;
      $('battle-scene').dataset.finished=event.outcome;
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
    $('battle-hero-meter').max=maxHp(game);$('battle-hero-meter').value=game.hp;
  }
  for(const button of buttons)button.addEventListener('click',()=>{
    if(!game.battle)return;
    const action=button.dataset.battle;
    trade(action==='herb'?{action:'use',item:'herb'}:{action:'runTurn',command:{type:'battle',action}});
  });
  dialog.addEventListener('cancel',event=>{if(game.battle)event.preventDefault();});
  $('battle-continue').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{combatant=null;});
  return {receive,paint};
}
