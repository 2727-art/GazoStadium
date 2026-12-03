import {COMPANIONS,COMPANION_COLORS,companionProgress} from './companions.mjs?v=rare-cave-v1';
import {companionSkill} from './companion-skills.mjs?v=companion-skills-v1';

const $=id=>document.getElementById(id);
const portrait=kind=>'./assets/bestiary/'+kind+'.png';

export function createCompanionJournal(trade) {
  const cards=new Map(), swatches=[];
  let owner=null, members=null, active=null, chosen=null, color=0, locked=true;
  let canClaim=false;
  const claim=$('claim-leviathan');
  claim.addEventListener('click',()=>{if(!locked && canClaim)trade({action:'claimLeviathanCompanion'});});

  for(const [kind,species] of Object.entries(COMPANIONS)) {
    const button=document.createElement('button');
    button.type='button';
    button.setAttribute('aria-controls','companion-detail');
    button.innerHTML='<img class="companion-portrait" width="44" height="44" alt="" loading="lazy"><span></span><small></small>';
    const image=button.querySelector('img'), name=button.querySelector('span'), level=button.querySelector('small');
    image.src=portrait(kind);
    button.addEventListener('click',()=>{
      if(!members)return;
      chosen=kind;
      color=active?.kind===kind?active.variant:members[kind]?.colors[0] ?? 0;
      paint();
      $('companion-detail').scrollIntoView({block:'nearest'});
    });
    $('companion-species').append(button);
    cards.set(kind,{button,image,name,level,species});
  }
  for(const [variant,label] of COMPANION_COLORS.entries()) {
    const button=document.createElement('button');
    button.type='button';button.textContent=label;
    button.addEventListener('click',()=>{color=variant;paint();});
    $('companion-colors').append(button);swatches.push(button);
  }
  $('companion-select').addEventListener('click',()=>{
    if(!locked && members?.[chosen]?.colors.includes(color))trade({action:'selectCompanion',kind:chosen,variant:color});
  });
  $('companion-rest').addEventListener('click',()=>{
    if(!locked && active)trade({action:'selectCompanion',kind:null});
  });

  function paint() {
    const owned=Object.keys(members || {});
    claim.hidden=!canClaim;
    claim.disabled=locked || !canClaim;
    if(!chosen) {
      chosen=members?.[active?.kind]?active.kind:owned[0];
      color=chosen===active?.kind && active?active.variant:members?.[chosen]?.colors[0];
    }
    if(members?.[chosen] && !members[chosen].colors.includes(color))color=members[chosen].colors[0];
    $('companion-count').textContent=members?'登録 '+owned.length+' / '+cards.size+' 種':'—';
    $('companion-following').textContent=active?'同行中　'+COMPANIONS[active.kind].name+'（'+COMPANION_COLORS[active.variant]+'） Lv.'+active.level:'同行中のなかまはいません。';
    $('companion-journal-hint').textContent=!members?'図鑑を読み込み中…':'種族を選ぶと、未登録でも特技を調べられます。';
    for(const [kind,card] of cards) {
      const member=members?.[kind], current=active?.kind===kind;
      card.button.disabled=!members;
      card.button.setAttribute('aria-pressed',String(chosen===kind));
      card.button.dataset.owned=String(Boolean(member));
      card.image.dataset.variant=String(chosen===kind?color:current?active.variant:member?.colors[0] ?? 0);
      card.name.textContent=card.species.name;
      card.level.textContent=member?(current?'同行中 · ':'')+'Lv.'+companionProgress(member.wins).level:'未登録';
    }
    const detail=members?.[chosen];
    $('companion-detail').hidden=!chosen;
    $('companion-rest').hidden=!active;
    $('companion-rest').disabled=locked || !members;
    if(!chosen)return;
    const species=COMPANIONS[chosen], progress=companionProgress(detail?.wins);
    const following=active?.kind===chosen && active.variant===color;
    const preview=$('companion-preview');
    if(preview.dataset.kind!==chosen){preview.src=portrait(chosen);preview.dataset.kind=chosen;}
    preview.dataset.variant=String(color);
    $('companion-detail').dataset.owned=String(Boolean(detail));
    $('companion-detail-name').textContent=species.name+'　'+(detail?'Lv.'+progress.level:'未登録');
    const ally={kind:chosen,level:progress.level,colors:detail?.colors ?? []};
    const skill=companionSkill(ally);
    $('companion-skill-name').textContent=skill.name;
    $('companion-skill-info').textContent=skill.condition+'と、'+skill.effect;
    $('companion-skill-next').textContent=skill.nextLevel
      ?'Lv.'+skill.nextLevel+'で強化　'+skill.percent+'% → '+companionSkill({...ally,level:skill.nextLevel}).percent+'%'
      :'Lv.99　レベルによる強化は最大です。';
    $('companion-skill-bonus').textContent=species.source?'姿は1種類。初めから特技の効果が15%高くなっています。'
      :'色違い '+skill.colorBonus/5+' / 3　＋'+skill.colorBonus+'% 反映済み\n色違い1色につき特技の効果が5%上がります。どの姿でも同じ効果です。';
    $('companion-select').hidden=$('companion-colors').hidden=!detail;
    if(!detail) {
      $('companion-training').textContent='Lv.1の特技を表示中。'+(chosen==='leviathan'?'川辺で討伐すると、ギルドで迎えられます。':'洞窟で倒したあと、起き上がったら声をかけてみましょう。');
      return;
    }
    $('companion-training').textContent='同行 '+detail.wins.toLocaleString('ja-JP')+' 勝\n'+(progress.nextWins==null?'最高レベル':'次のLv.まであと'+(progress.nextWins-detail.wins)+'勝');
    for(const [variant,button] of swatches.entries()) {
      button.hidden=Boolean(species.source) && variant!==0;
      const collected=detail.colors.includes(variant);
      button.disabled=!collected;
      button.textContent=COMPANION_COLORS[variant]+(collected?'':'・未登録');
      button.setAttribute('aria-pressed',String(collected && variant===color));
    }
    $('companion-select').disabled=locked || following;
    $('companion-select').textContent=following?'この姿で同行中':'この姿で連れ歩く';
  }
  function receive(view) {
    if(view?.ownerUid!==owner){owner=view?.ownerUid;chosen=null;members=null;canClaim=false;}
    if(view?.companionBook){members=view.companionBook.members;canClaim=Boolean(view.companionBook.leviathanClaimable);}
  }
  function render(view,disabled) {
    receive(view);
    active=view?.activeCompanion;locked=disabled || Boolean(view?.run);
    paint();
  }
  return {render,receive,open(){members=null;chosen=null;canClaim=false;}};
}
