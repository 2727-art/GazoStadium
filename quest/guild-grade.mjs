import {GRADES,MAX_GRADE,gradeAt,baseStats} from './grades.mjs?v=grades-v1';
import {maxAdventureXp,adventureProgress,combatStats} from './dungeon-battle.mjs?v=quest-cavern-1';

const $=id=>document.getElementById(id);
const format=new Intl.NumberFormat('ja-JP',{maximumFractionDigits:2});

function statRow(label,stats) {
  const row=document.createElement('tr'),heading=document.createElement('th');
  heading.scope='row';heading.textContent=label;row.append(heading);
  for(const key of ['hp','attack','defense']) {
    const cell=document.createElement('td');
    cell.textContent=format.format(stats[key]);row.append(cell);
  }
  return row;
}

export function createGuildGrade({game,trade,redraw}) {
  let current=null,review=null;
  const promote=$('grade-promote'),confirm=$('grade-confirm'),cancel=$('grade-cancel');
  const steps=GRADES.slice(1).map(grade=>{
    const item=document.createElement('li');
    const title=document.createElement('strong'),effect=document.createElement('p'),stats=document.createElement('small');
    const level=grade.id===MAX_GRADE?99:1,base=baseStats(level,grade.id);
    title.textContent=grade.name+'　'+grade.ability;
    effect.textContent=grade.description;
    stats.textContent='昇級時 Lv.'+level+'　HP '+base.hp+' ／ 攻撃 '+base.attack+' ／ 守備 '+base.defense;
    item.append(title,effect,stats);$('grade-path').append(item);
    return item;
  });
  promote.addEventListener('click',()=>{
    if(promote.disabled || !current)return;
    review={uid:current.ownerUid,grade:current.adventure.grade ?? 0};
    redraw();cancel.focus();
  });
  confirm.addEventListener('click',()=>{
    if(!review || confirm.disabled)return;
    const expectedGrade=review.grade;
    review=null;trade({action:'promote',expectedGrade});
  });
  cancel.addEventListener('click',()=>{review=null;redraw();promote.focus();});

  function render(snapshot,locked) {
    current=snapshot;
    const data=snapshot?.adventure,grade=gradeAt(data?.grade),next=GRADES[grade.id+1];
    const {level,xp}=adventureProgress(data?.xp,grade.id);
    const ready=Boolean(data && next && level===99 && !snapshot.run && !snapshot.fishing?.cast);
    if(!ready || review?.uid!==snapshot?.ownerUid || review?.grade!==grade.id)review=null;
    $('grade-current').textContent=data?grade.name+' Lv.'+level:'昇級記録を確認中…';
    $('grade-count').textContent=data?'昇級 '+grade.id+' / '+MAX_GRADE:'';
    const rows=[];
    if(data)rows.push(statRow('現在の基礎値',baseStats(level,grade.id)),statRow('装備・加護込み',combatStats(game)));
    const nextLevel=next?.id===MAX_GRADE?99:1;
    if(data && next)rows.push(statRow('昇級後の合計',combatStats({...game,grade:next.id,xp:nextLevel===99?maxAdventureXp(next.id):0})));
    $('grade-stats-body').replaceChildren(...rows);
    $('grade-progress').textContent=!data?'':!next?'勇者に到達しました。':
      level===99?'Lv.99に到達しました。次の称号は「'+next.name+'」です。':
      '次の称号「'+next.name+'」はLv.99で解放。あと'+format.format(maxAdventureXp(grade.id)-xp)+' EXP。';
    $('grade-next-skill').textContent=data && next?'昇級後はLv.'+nextLevel+'で「'+next.ability+'」を習得。'+next.description:'';
    promote.hidden=!data || !next || Boolean(review);
    promote.disabled=locked || !ready;
    promote.setAttribute('aria-expanded',String(Boolean(review)));
    $('grade-review').hidden=!review;confirm.disabled=locked || !ready || !review;
    if(review)$('grade-question').textContent='「'+next.name+'」に昇級しますか？ '+
      (nextLevel===1?'Lv.1から次の修練を始めます。':'勇者はLv.99で到達します。')+
      ' 装備・到達階・なかまを引き継ぎます。';
    for(const [index,item] of steps.entries()) {
      item.classList.toggle('grade-earned',Boolean(data && grade.id>index));
      const stage=GRADES[index+1];
      item.querySelector('strong').textContent=stage.name+'　'+stage.ability+(data && grade.id>index?'（習得済み）':'');
    }
  }
  return {render,reset(){review=null;}};
}
