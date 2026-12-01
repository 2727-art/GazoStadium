import {ACCESSORIES} from './accessories.mjs?v=leviathan-v1';

const $=id=>document.getElementById(id);

export function accessoryCard(design,{count,worn=false,label,disabled=false,activate}={}) {
  const card=document.createElement('div');
  card.className='accessory-card';card.dataset.accessory=design.id;
  card.innerHTML='<img width="40" height="40" alt="" loading="lazy"><div class="accessory-detail"><div class="gear-line"><b class="gear-rank"></b><strong></strong></div><small></small></div>';
  card.querySelector('img').src='./assets/accessories/'+design.id+'.png';
  const rank=card.querySelector('.gear-rank');
  rank.dataset.rank=design.rank;rank.textContent=design.rank;
  card.querySelector('strong').textContent=design.name;
  card.querySelector('small').textContent=(design.id==='leviathan-pearl'?'永久装備・':'')+design.description;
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

export function renderBagAccessories(view,locked,trade) {
  const list=$('bag-accessories'),equipped=view?.equippedAccessories ?? [];
  document.querySelector('[data-equipped-count]').textContent=view?equipped.length+' / 3':'— / 3';
  const rows=[];
  for(const design of Object.values(ACCESSORIES)) {
    const count=view?.accessories?.[design.id];
    if(!count)continue;
    const worn=equipped.includes(design.id),full=!worn && equipped.length>=3;
    const label=worn?'外す':full?'3枠装備中':'装備する';
    rows.push(accessoryCard(design,{count,worn,label,disabled:locked || full || Boolean(view.run?.snapshot.battle),
      activate:()=>trade({action:worn?'unequipAccessory':'equipAccessory',accessoryId:design.id})}));
  }
  if(rows.length)list.replaceChildren(...rows);
  else list.textContent=view?'まだ持っていません。川で釣りに成功すると、まれに手に入ります。':'アクセサリーを確認中…';
}
