import {lengthText} from './fish-journal.mjs?v=quest-cavern-1';
import {formatAnjuPay} from '../anju-pay-format.mjs';

const $=id=>document.getElementById(id);

export function createSkewerCooking(trade) {
  const panel=$('campfire-batch'),species=$('cook-species'),choices=$('cook-choices');
  const list=choices.querySelector('div'),hint=$('cook-batch-hint'),submit=$('cook-batch-submit');
  const limitText=$('cook-batch-limit');
  let groups=new Map(),selected=new Set(),locked=true,limit=2;

  function updateChecks() {
    for(const box of list.querySelectorAll('input'))box.disabled=locked || !box.checked && selected.size>=limit;
    submit.disabled=locked || selected.size<2 || selected.size>limit;
    submit.textContent=selected.size?'選んだ'+selected.size+'匹を焼く':'まとめて焼く';
    if(selected.size) {
      const value=groups.get(species.value).reduce((sum,fish)=>sum+(selected.has(fish.id)?fish.price:0),0);
      hint.textContent='選んだ魚の買取額は合計'+formatAnjuPay(value)+'です。';
    } else {
      hint.textContent=species.value?'取り置き中の魚は候補から外れます。':'取り置きをしていない同じ魚種が2匹以上必要です。';
    }
  }
  function drawFish() {
    const fish=groups.get(species.value) || [];
    selected=new Set(fish.filter(item=>selected.has(item.id)).map(item=>item.id));
    if(selected.size>limit)selected.clear();
    choices.hidden=!fish.length;
    list.replaceChildren();
    for(const item of fish) {
      const label=document.createElement('label'),input=document.createElement('input');
      input.type='checkbox';input.value=item.id;input.checked=selected.has(item.id);
      label.append(input,document.createTextNode(lengthText(item.lengthMm)+' ・ '+item.cookRank+'（HP＋'+item.cookHp+'） ・ 買取 '+formatAnjuPay(item.price)));
      list.append(label);
    }
    updateChecks();
  }
  list.addEventListener('change',event=>{
    const box=event.target;
    if(!box.matches('input[type=checkbox]'))return;
    if(box.checked)selected.add(box.value);else selected.delete(box.value);
    updateChecks();
  });
  species.addEventListener('change',()=>{selected.clear();drawFish();});
  submit.addEventListener('click',()=>{
    if(!submit.disabled)trade({action:'cookFishBatch',fishIds:[...selected]});
  });
  $('campfire-dialog').addEventListener('close',()=>{selected.clear();panel.open=false;});
  return function render(fish,batchLimit,disabled) {
    limit=batchLimit;
    limitText.textContent='最大'+limit+'匹';
    locked=disabled;
    const previous=species.value;
    groups=new Map();
    for(const item of fish) {
      if(item.reserved || !item.cookRank)continue;
      if(!groups.has(item.speciesId))groups.set(item.speciesId,[]);
      groups.get(item.speciesId).push(item);
    }
    const options=[];
    for(const [id,items] of groups) {
      if(items.length<2)continue;
      const option=document.createElement('option');
      option.value=id;option.dataset.cookSpecies=id;option.textContent=items[0].name+'（'+items.length+'匹）';
      option.selected=id===previous;options.push(option);
    }
    species.replaceChildren(...options);species.disabled=locked || !options.length;
    drawFish();
  };
}
