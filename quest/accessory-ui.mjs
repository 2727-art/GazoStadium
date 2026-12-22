import {ACCESSORIES} from './accessories.mjs?v=leviathan-v1';
import {townPool} from './town-fishing-rules.mjs';

const $=id=>document.getElementById(id);
const spots=['浅瀬','深み','急流'];
const ranks=['LR','SSR','SR','R'];
const riverOnly=new Set(['fisher-band','bounty-earring','ocean-band','dragon-jewel','abyss-orb','sea-crown']);
const guideDesigns=Object.values(ACCESSORIES).filter(d=>ranks.includes(d.rank))
  .sort((a,b)=>ranks.indexOf(a.rank)-ranks.indexOf(b.rank));

export function accessoryCard(design,{count,worn=false,label,disabled=false,activate,small=false}={}) {
  const card=document.createElement('div');
  card.className='accessory-card';card.dataset.accessory=design.id;card.dataset.rank=design.rank;
  card.innerHTML='<img width="40" height="40" alt="" loading="lazy"><div class="accessory-detail"><div class="gear-line"><b class="gear-rank"></b><strong></strong></div><span class="accessory-meta"></span><small></small></div>';
  card.querySelector('img').src='./assets/accessories/'+design.id+'.png';
  const rank=card.querySelector('.gear-rank');
  rank.dataset.rank=design.rank;rank.textContent=design.rank;
  card.querySelector('strong').textContent=design.name;
  const source=design.id==='leviathan-pearl'?'海竜の初討伐':
    (small?'大水域・':'')+(spots[design.spot]?spots[design.spot]+'限定':'全釣り場');
  card.querySelector('.accessory-meta').textContent=source+(design.permanent?' ・ 永久装備':'');
  const note=small && ({
    'taikobo-inro':'街の川で、メダカとハゼのうち釣り図鑑で指定した魚の抽選の重みが10倍。',
    'seeker-compass':'未発見の魚の抽選の重みが4倍。街の川ではメダカとハゼ、大水域では解放済みの回遊魚の中から選ぶときに有効。',
    'whale-ring':'体長をもう一度抽選し、最大の値を採用。巨魚の餌と合わせて街の深みでは最大4回、大水域では最大3回。',
    'koi-necklace':'街の川で金鱗の確率が5ポイント上昇。大水域では解放済みの黄金ニシキを5%で追加抽選（黄金の餌で計15%）。魚影を指定しない通常の魚の抽選時に有効。',
    'trophy-pin':'大物の自動取り置き用。街の小魚には発動しません。',
  })[design.id];
  card.querySelector('small').textContent=note || (small && riverOnly.has(design.id)?'街の川限定。':'')+design.description;
  if(count!=null) {
    const held=document.createElement('span');held.className='accessory-count';
    held.textContent='×'+count+(worn?' ・ 装備中':'');
    card.querySelector('.gear-line').append(held);
  }
  if(activate) {
    const button=document.createElement('button');
    button.type='button';button.className='item-button';button.textContent=label;
    button.setAttribute('aria-label',design.name+'　'+label);button.disabled=disabled;
    button.addEventListener('click',activate);card.append(button);
  }
  return card;
}

export function createAccessoryGuide() {
  const panel=$('accessory-guide'),list=$('accessory-guide-list');
  const buttons=panel.querySelectorAll('[data-accessory-spot]');
  let spot='all',counts={},equipped=[],small=false;
  function render(){
    if(!panel.open)return;
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.accessorySpot===spot));
    const designs=guideDesigns.filter(d=>spot==='all' || d.spot==null || d.spot===Number(spot));
    list.replaceChildren(...designs.map(d=>accessoryCard(d,{count:counts[d.id],worn:equipped.includes(d.id),small})));
  }
  for(const button of buttons)button.addEventListener('click',()=>{
    spot=button.dataset.accessorySpot;
    render();
  });
  panel.addEventListener('toggle',render);
  return view=>{
    if(view.fishing?.speciesGuide)small=townPool(view.fishing.speciesGuide);
    counts=view.accessories ?? {};
    equipped=view.equippedAccessories ?? [];
    render();
  };
}

export function renderBagAccessories(view,locked,trade) {
  const list=$('bag-accessories'),equipped=view?.equippedAccessories ?? [];
  const small=townPool(view?.fishing?.speciesGuide);
  document.querySelector('[data-equipped-count]').textContent=view?equipped.length+' / 3':'— / 3';
  const rows=[];
  for(const design of Object.values(ACCESSORIES)) {
    const count=view?.accessories?.[design.id];
    if(!count)continue;
    const worn=equipped.includes(design.id),full=!worn && equipped.length>=3;
    const label=worn?'外す':full?'3枠装備中':'装備する';
    rows.push(accessoryCard(design,{count,worn,label,small,disabled:locked || full || Boolean(view.run?.snapshot.battle),
      activate:()=>trade({action:worn?'unequipAccessory':'equipAccessory',accessoryId:design.id})}));
  }
  if(rows.length)list.replaceChildren(...rows);
  else list.textContent=!view?'アクセサリーを確認中…':small?'まだ持っていません。':'まだ持っていません。川で釣りに成功すると、まれに手に入ります。';
}
