import {setMonsterArt} from './monster-art.mjs?v=ink-v1';
import {COMPANIONS,COMPANION_COLORS,COMPANION_RANKS,companionProgress} from './companions.mjs?v=rare-cave-v1';
import {companionSkill} from './companion-skills.mjs?v=companion-skills-v1';

const $=id=>document.getElementById(id);

function showRank(badge,rank) {
  badge.hidden=!rank;
  badge.textContent=rank || '';
  badge.dataset.rank=rank || '';
  badge.title=rank?'個体ランク'+rank:'';
}

export function createCompanionJournal(trade) {
  const cards=new Map(), swatches=[];
  let owner=null, members=null, active=null, support=null, chosen=null, color=0, locked=true, sequence=null;
  let canClaim=false;
  const claim=$('claim-leviathan');
  claim.addEventListener('click',()=>{if(!locked && canClaim)trade({action:'claimLeviathanCompanion'});});

  for(const [kind,species] of Object.entries(COMPANIONS)) {
    const button=document.createElement('button');
    button.type='button';
    button.setAttribute('aria-controls','companion-detail');
    button.innerHTML='<img class="companion-portrait" width="44" height="44" alt="" loading="lazy"><span></span><small></small><b class="companion-rank" hidden></b>';
    const image=button.querySelector('img'), name=button.querySelector('span'), level=button.querySelector('small');
    setMonsterArt(image,kind);
    button.addEventListener('click',()=>{
      if(!members)return;
      chosen=kind;
      color=assigned(kind)?.variant ?? members[kind]?.colors[0] ?? 0;
      paint();
      $('companion-detail').scrollIntoView({block:'nearest'});
    });
    $('companion-species').append(button);
    cards.set(kind,{button,image,name,level,species,badge:button.querySelector('b')});
  }
  for(const [variant,label] of COMPANION_COLORS.entries()) {
    const button=document.createElement('button');
    button.type='button';button.textContent=label;
    button.addEventListener('click',()=>{color=variant;paint();});
    $('companion-colors').append(button);swatches.push(button);
  }
  const mainButton=$('companion-select'), supportButton=$('companion-select-support');
  const restMain=$('companion-rest'), restSupport=$('companion-rest-support');
  function assigned(kind) {
    return [active,support].find(ally=>ally?.kind===kind);
  }
  function saveTeam(main,partner) {
    if(locked || !members)return;
    trade({action:'selectCompanion',expectedSequence:sequence,kind:main?.kind ?? null,...(main && {variant:main.variant}),
      support:partner?{kind:partner.kind,variant:partner.variant}:null});
  }
  mainButton.addEventListener('click',()=>{
    if(!members?.[chosen]?.colors.includes(color))return;
    saveTeam({kind:chosen,variant:color},support?.kind===chosen?active:support);
  });
  supportButton.addEventListener('click',()=>{
    if(!active || !members?.[chosen]?.colors.includes(color))return;
    const main=active.kind===chosen?support:active;
    if(main)saveTeam(main,{kind:chosen,variant:color});
  });
  restMain.addEventListener('click',()=>saveTeam(support,null));
  restSupport.addEventListener('click',()=>saveTeam(active,null));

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
    const label=ally=>ally?COMPANIONS[ally.kind].name+'（'+COMPANION_COLORS[ally.variant]+'） '+(ally.rank ?? 'B')+' Lv.'+ally.level:'空き';
    $('companion-following').textContent='主力　'+label(active)+'\n相棒　'+label(support);
    $('companion-journal-hint').textContent=!members?'図鑑を読み込み中…':'異なる2種を編成できます。固有特技は1ターンにどちらか1回。条件が重なれば主力が優先されます。主力は1勝で、相棒は2勝で育成記録が1勝分進みます。';
    for(const [kind,card] of cards) {
      const member=members?.[kind], current=assigned(kind);
      card.button.disabled=!members;
      card.button.setAttribute('aria-pressed',String(chosen===kind));
      card.button.dataset.owned=String(Boolean(member));
      card.image.dataset.variant=String(chosen===kind?color:current?.variant ?? member?.colors[0] ?? 0);
      card.name.textContent=card.species.name;
      showRank(card.badge,member?(member.rank ?? 'B'):null);
      card.level.textContent=member?(current?(current===active?'主力 · ':'相棒 · '):'')+'Lv.'+companionProgress(member.wins).level:'未登録';
    }
    const detail=members?.[chosen];
    $('companion-detail').hidden=!chosen;
    restMain.hidden=!active;
    restSupport.hidden=!support;
    restMain.textContent=support?'主力を休ませて相棒を主力に':'主力を休ませる';
    restMain.disabled=restSupport.disabled=locked || !members;
    if(!chosen)return;
    const species=COMPANIONS[chosen], progress=companionProgress(detail?.wins);
    const isMain=active?.kind===chosen, isSupport=support?.kind===chosen;
    const preview=$('companion-preview');
    if(preview.dataset.kind!==chosen){setMonsterArt(preview,chosen);preview.dataset.kind=chosen;}
    preview.dataset.variant=String(color);
    $('companion-detail').dataset.owned=String(Boolean(detail));
    $('companion-detail-name').textContent=species.name+'　'+(detail?'Lv.'+progress.level:'未登録');
    const rank=detail?(detail.rank ?? 'B'):'C';
    const ally={kind:chosen,level:progress.level,colors:detail?.colors ?? [],rank};
    const skill=companionSkill(ally);
    $('companion-rank').hidden=!detail;
    if(detail) {
      const {next,bond:target}=COMPANION_RANKS[rank], bond=detail.bond ?? 0;
      showRank($('companion-rank-badge'),rank);
      $('companion-rank-bonus').textContent='固有特技 ＋'+skill.rankBonus+'%';
      $('companion-bond').textContent=next?'絆 '+bond+' / '+target+' pt　あと'+(target-bond)+'ptで'+next+'に昇格':'最高ランクです。';
      const meter=$('companion-bond-meter');
      meter.hidden=!next;
      if(next){meter.max=target;meter.value=bond;}
    }
    $('companion-skill-name').textContent=skill.name;
    $('companion-skill-info').textContent=skill.condition+'と、'+skill.effect;
    $('companion-skill-next').textContent=skill.nextLevel
      ?'Lv.'+skill.nextLevel+'で強化　'+skill.percent+'% → '+companionSkill({...ally,level:skill.nextLevel}).percent+'%'
      :'Lv.99　レベルによる強化は最大です。';
    const formBonus=species.source?15:skill.colorBonus;
    const forms=species.source?'姿は1種類。初めから＋15%':'色違い '+skill.colorBonus/5+' / 3　＋'+formBonus+'%（各5%）';
    $('companion-skill-bonus').textContent=forms+'\n合計強化 ＋'+(formBonus+skill.rankBonus)+'%（個体ランク＋姿）';
    mainButton.hidden=supportButton.hidden=$('companion-colors').hidden=!detail;
    if(!detail) {
      $('companion-training').textContent='Cランク・Lv.1の特技を表示中。'+(chosen==='leviathan'?'川辺で討伐すると、ギルドで迎えられます。':'洞窟で倒したあと、起き上がったら声をかけてみましょう。');
      return;
    }
    $('companion-training').textContent='育成記録 '+detail.wins.toLocaleString('ja-JP')+' 勝分\n'+(progress.nextWins==null?'最高レベル':'次のLv.まであと'+(progress.nextWins-detail.wins)+'勝分')
      +(progress.nextWins!=null && detail.supportHalf?'（相棒としてあと1勝で1勝分加算）':'');
    for(const [variant,button] of swatches.entries()) {
      button.hidden=Boolean(species.source) && variant!==0;
      const collected=detail.colors.includes(variant);
      button.disabled=!collected;
      button.textContent=COMPANION_COLORS[variant]+(collected?'':'・未登録');
      button.setAttribute('aria-pressed',String(collected && variant===color));
    }
    const mainSet=isMain && active.variant===color, supportSet=isSupport && support.variant===color;
    mainButton.disabled=locked || mainSet;
    mainButton.textContent=mainSet?'主力に編成中':isSupport?'主力と交代する':isMain?'主力の姿を変更':'主力にする';
    supportButton.disabled=locked || !active || (isMain && !support) || supportSet;
    supportButton.textContent=supportSet?'相棒に編成中':isMain && support?'相棒と交代する':isSupport?'相棒の姿を変更':'相棒にする';
  }
  function receive(view) {
    if(view?.ownerUid!==owner){owner=view?.ownerUid;chosen=null;members=null;canClaim=false;}
    if(view?.companionBook) {
      members=view.companionBook.members;
      canClaim=Boolean(view.companionBook.leviathanClaimable);
      if(canClaim)claim.textContent='リヴァイアサン（個体ランク'+(view.companionBook.leviathanRank ?? 'B')+'）を迎える';
    }
  }
  function render(view,disabled) {
    receive(view);
    active=view?.activeCompanion;support=view?.supportCompanion;sequence=view?.sequence;
    locked=disabled || Boolean(view?.run || view?.goddessActive || view?.leviathan?.encounter);
    paint();
  }
  return {render,receive,open(){members=null;chosen=null;canClaim=false;}};
}
