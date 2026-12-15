import {RODS,BAITS,rodStats} from './tackle.mjs?v=angler-v1';
import {drawRodPreview,drawBaitIcon} from './rod-art.mjs?v=angler-v1';

// Bait choice belongs to this visit. Only the server can debit a bait or grant a rod.
export function createRiverKit(dialog,refresh) {
  const el=id=>dialog.querySelector('#'+id);
  const toggle=el('river-gear'),panel=el('river-kit'),options=el('kit-options');
  const icon=toggle.querySelector('canvas'),ordinary=toggle.querySelector('[data-bait]');
  const rows=new Map();
  let selected='',drawnKey='',preview=-1;
  function show(open) {
    panel.hidden=!open;
    dialog.classList.toggle('choosing-bait',open);
    toggle.setAttribute('aria-expanded',String(open));
    dialog.scrollTop=0;
    refresh();
    if(open)(options.querySelector('button[aria-pressed="true"]:enabled') ||
      options.querySelector('button:enabled') || el('river-kit-close')).focus({preventScroll:true});
    else toggle.focus({preventScroll:true});
  }
  function reset() {
    selected='';
    panel.hidden=true;
    dialog.classList.remove('choosing-bait');
    toggle.setAttribute('aria-expanded','false');
  }
  function build() {
    const usual={name:'通常の餌',detail:'道具屋で購入できる、いつもの釣り餌。',minLevel:1};
    for(const [key,bait] of Object.entries({'':usual,...BAITS})) {
      const row=document.createElement('button'),pic=document.createElement(key?'canvas':'span');
      const info=document.createElement('span'),title=document.createElement('strong');
      const detail=document.createElement('small'),amount=document.createElement('b');
      row.type='button';row.dataset.baitType=key||'ordinary';
      pic.setAttribute('aria-hidden','true');
      if(key)drawBaitIcon(pic,key);else pic.className='kit-float';
      title.textContent=bait.name;
      detail.textContent=bait.detail;
      info.append(title,detail);row.append(pic,info,amount);
      row.addEventListener('click',()=>{selected=key;show(false);});
      options.append(row);
      rows.set(key,{row,amount,min:bait.minLevel});
    }
  }
  function paint(state,blocked) {
    const tackle=state?.tackle,idx=tackle?.rod??0,rod=RODS[idx];
    const count=key=>key?tackle?.bait?.[key]??0:state?.bait??0;
    if(selected && (!count(selected) || state.level<BAITS[selected].minLevel))selected='';
    const key=state?.cast?state.cast.specialBait||'':selected;
    const special=BAITS[key];
    const rodName=(idx===0?'':rod.rank+' ')+rod.name;
    el('river-rod-name').textContent=state?rodName:'こもれびの街';
    toggle.disabled=blocked||!state||!el('river-creel-list').hidden;
    toggle.setAttribute('aria-label','釣り竿と餌を選ぶ　'+(special?.name||'通常の餌')+' '+count(key)+'個');
    toggle.querySelector('span').textContent=special?special.name.slice(0,2):'餌';
    ordinary.hidden=!!special;
    icon.hidden=el('river-special-count').hidden=!special;
    if(special) {
      if(drawnKey!==key){drawBaitIcon(icon,key);drawnKey=key;}
      el('river-special-count').textContent=count(key);
    }
    if(!state || (state.cast && !panel.hidden))reset();
    if(!panel.hidden) {
      if(!rows.size)build();
      if(preview!==idx){drawRodPreview(panel.querySelector('.kit-rod canvas'),idx);preview=idx;}
      el('kit-name').textContent=rodName;
      const {power,relief,quick,time}=rodStats(tackle);
      el('kit-stats').textContent=idx===0?'最初の一本。いつでも使えます。':
        ['巻く力 ＋'+power+'%','張り −'+relief+'%',quick?'見切り ＋'+quick+'ms':'',time?'制限 ＋'+time+'秒':''].filter(Boolean).join('　');
      for(const [id,{row,amount,min}] of rows) {
        row.disabled=blocked||!count(id)||state.level<min;
        row.setAttribute('aria-pressed',String(selected===id));
        amount.textContent=state.level<min?'Lv.'+min+'～':count(id)+'個';
      }
    }
    return {key,name:special?.name||'餌',available:count(key)>0,open:!panel.hidden};
  }
  toggle.addEventListener('click',()=>show(panel.hidden));
  el('river-kit-close').addEventListener('click',()=>show(false));
  dialog.addEventListener('cancel',e=>{if(!panel.hidden){e.preventDefault();show(false);}});
  dialog.addEventListener('close',reset);
  return {paint,reset};
}
