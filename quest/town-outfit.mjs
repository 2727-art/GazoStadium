import {GEAR_CATALOG,GEAR_SLOTS} from './gear-catalog.mjs?v=quest-cavern-1';
import {gradeAt} from './grades.mjs?v=grades-v1';

const order=['head','body','arms','legs','weapon','shield'];
const labels={head:'兜',body:'鎧',arms:'腕',legs:'脚',weapon:'武器',shield:'盾'};
const directions=['down','right','up','left'];
const directionText=['正面','右向き','背面','左向き'];
const visibleStyle=(peer,slot)=>!(slot==='head' && peer.hideHead) && GEAR_CATALOG[peer[slot]]?.origin==='wardrobe';

// A copied outfit only replaces designs the viewer has registered. Keep
// unrelated overrides, the physical loadout and the viewer's effects setting.
export function copyableOutfit(peer,wardrobe) {
  if(!peer?.outfit || !wardrobe)return null;
  const skins={...wardrobe.skins},changed=[];
  for(const slot of GEAR_SLOTS) {
    const id=peer[slot];
    if(!visibleStyle(peer,slot) || !wardrobe.unlocked.includes(id))continue;
    if(skins[slot]!==id || (slot==='head' && wardrobe.hideHead))changed.push(slot);
    skins[slot]=id;
  }
  if(!changed.length)return null;
  const hideHead=changed.includes('head')?false:wardrobe.hideHead;
  return {changed,order:{action:'setWardrobe',skins,hideHead,effects:wardrobe.effects}};
}

export function createTownOutfit(talk,game,preview,copyAppearance) {
  const sheet=document.createElement('link');
  sheet.rel='stylesheet';sheet.href=new URL('./town-outfit.css?v=wardrobe-v1',import.meta.url);
  document.head.append(sheet);
  const panel=document.createElement('details');
  panel.className='town-outfit';
  panel.innerHTML='<summary>全身と装備を見る</summary>'+
    '<div class="town-outfit-grid"><div class="town-outfit-stage">'+
    '<b></b><button type="button" data-zoom aria-label="全身を拡大" aria-pressed="false">'+
    '<canvas width="240" height="260" aria-hidden="true"></canvas><small>拡大</small></button>'+
    '<div><button type="button" data-turn="-1" aria-label="左へ回す">‹</button><span></span>'+
    '<button type="button" data-turn="1" aria-label="右へ回す">›</button></div></div><dl></dl></div>'+
    '<p role="status"></p><button type="button" data-copy></button>';
  talk.querySelector('#town-invite').before(panel);
  const canvas=panel.querySelector('canvas'),list=panel.querySelector('dl');
  const zoom=panel.querySelector('[data-zoom]'),copy=panel.querySelector('[data-copy]');
  const status=panel.querySelector('p');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let facing=0,peer=null,timer,submitted=false;
  function redraw() {
    if(!peer || !talk.open || !panel.open || panel.hidden)return;
    panel.querySelector('span').textContent=directionText[facing];
    preview(canvas,{...peer,facing:directions[facing],t:performance.now()/1000,effects:peer.effects && !reduced.matches});
  }
  function start() {
    clearInterval(timer);
    redraw();
    if(peer?.effects && !reduced.matches && panel.open && !panel.hidden)timer=setInterval(redraw,100);
  }
  function expanded(value) {
    panel.classList.toggle('zoomed',value);
    zoom.setAttribute('aria-pressed',String(value));
    zoom.setAttribute('aria-label',value?'全身を縮小':'全身を拡大');
    zoom.querySelector('small').textContent=value?'縮小':'拡大';
  }
  panel.addEventListener('toggle',start);
  talk.addEventListener('close',()=>{clearInterval(timer);panel.open=false;peer=null;});
  zoom.addEventListener('click',()=>expanded(!panel.classList.contains('zoomed')));
  for(const button of panel.querySelectorAll('[data-turn]'))button.addEventListener('click',()=>{
    facing=(facing+4+Number(button.dataset.turn))%4;redraw();
  });
  function copyStatus() {
    const plan=copyableOutfit(peer,game.wardrobe);
    copy.hidden=!plan;
    copy.disabled=false;
    if(submitted && !plan)status.textContent='登録済みの外見を反映しました。';
    else if(plan) {
      copy.textContent='登録済みの'+plan.changed.length+'部位をコピー';
      status.textContent=plan.changed.map(slot=>labels[slot]).join('・')+'の見た目だけを変更します。';
    } else status.textContent=order.some(slot=>visibleStyle(peer,slot) && !game.wardrobe?.unlocked.includes(peer[slot]))?
      '同じ装備を洞窟から持ち帰ると、外見をコピーできます。':'コピーできる新しい外見はありません。';
  }
  copy.addEventListener('click',()=>{
    const plan=copyableOutfit(peer,game.wardrobe);
    if(!plan){copyStatus();return;}
    if(!copyAppearance(plan.order)){status.textContent='通信中です。少し待ってからお試しください。';return;}
    submitted=true;copy.disabled=true;status.textContent='外見を反映しています…';
  });
  function render(next) {
    const changed=peer?.id!==next.id;
    peer=next;
    panel.hidden=!peer.outfit;
    if(changed) {expanded(false);facing=0;submitted=false;panel.open=false;}
    if(panel.hidden){clearInterval(timer);return;}
    panel.querySelector('b').textContent=gradeAt(peer.grade).name;
    list.replaceChildren();
    for(const slot of order) {
      const term=document.createElement('dt'),name=document.createElement('dd');
      term.textContent=labels[slot];
      const design=GEAR_CATALOG[peer.worn[slot]],level=peer.levels[slot];
      name.textContent=(design?.name ?? 'なし')+(level || design?.origin==='nameless'?' +'+(level || 0):'');
      if(design?.unique)name.className='unique';
      const skin=GEAR_CATALOG[peer.skins[slot]];
      const hidden=slot==='head' && peer.hideHead;
      if(hidden || (skin && skin.id!==design?.id)) {
        const note=document.createElement('small');
        note.textContent=hidden?'兜を非表示':'外見　'+skin.name;
        name.append(note);
      }
      list.append(term,name);
    }
    copyStatus();start();
  }
  return {render,refresh(){if(talk.open && peer && !panel.hidden)copyStatus();}};
}
