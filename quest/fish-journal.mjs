import {formatAnjuPay} from '../anju-pay-format.mjs';

export const lengthText=mm=>(mm/10).toLocaleString('ja-JP',{maximumFractionDigits:1})+' cm';
export const fishImage=id=>'./assets/fishing/catches/'+encodeURIComponent(id)+'.webp';
const spotLabels={1:'深み限定',2:'急流限定'};
export const fishUnlockName=fish=>fish.exclusiveSpot?fish.name+'（'+spotLabels[fish.exclusiveSpot]+'）':fish.name;

export function createFishJournal(dialog,trade,locked) {
  const panel=document.getElementById('fish-unlocks'), summary=document.getElementById('fish-unlocks-count');
  const list=document.getElementById('fish-species-list'), template=document.getElementById('fish-journal-entry');
  const status=document.getElementById('journal-status'), retry=document.getElementById('journal-retry');
  const filters=Array.from(panel.querySelectorAll('[data-journal-filter]'));
  const spots=document.getElementById('journal-spots'), spotButtons=spots.querySelectorAll('[data-journal-spot]');
  const target=document.getElementById('river-target'), inroNote=document.getElementById('inro-note');
  let owner=null, sequence=null, guide=[], records={}, level=1, ready=false, casting=false;
  let targetId=null;
  let filter='all', spot='all', loading=false, failed=false, dirty=true;

  function merge(fishing) {
    // The history request and an ordinary catch may return in either order.
    for(const [id,entry] of Object.entries(fishing.journal || {})) {
      const current=records[id];
      records[id]={
        count:Math.max(current?.count || 0,entry.count),
        maxLengthMm:Math.max(current?.maxLengthMm || 0,entry.maxLengthMm),
      };
    }
    ready=ready || fishing.journalReady===true;
    const count=guide.filter(fish=>records[fish.speciesId]?.count>0).length;
    summary.textContent=ready?'登録 '+count+' / '+guide.length+'種':'以前の釣果を確認';
    dirty=true;
  }
  function render() {
    spots.hidden=!guide.some(fish=>fish.exclusiveSpot);
    if(spots.hidden)spot='all';
    for(const button of spotButtons)button.setAttribute('aria-pressed',String(button.dataset.journalSpot===spot));
    for(const button of filters) {
      button.disabled=!ready && button.dataset.journalFilter!=='all';
      button.setAttribute('aria-pressed',String(button.dataset.journalFilter===filter));
    }
    const rows=[];
    for(const fish of guide) {
      if(spot!=='all' && fish.exclusiveSpot!==Number(spot))continue;
      const entry=records[fish.speciesId], caught=Boolean(entry?.count);
      if((filter==='caught' && !caught) || (filter==='missing' && caught))continue;
      const row=template.content.firstElementChild.cloneNode(true);
      row.dataset.species=fish.speciesId;
      row.dataset.available=String(level>=fish.level);
      row.dataset.discovered=caught?'true':ready?'false':'pending';
      row.querySelector('img').src=fishImage(fish.speciesId);
      row.querySelector('[data-fish-name]').textContent=fish.name;
      if(fish.exclusiveSpot) {
        const badge=row.querySelector('.journal-spot');
        badge.dataset.fishSpot=fish.exclusiveSpot;
        badge.textContent=spotLabels[fish.exclusiveSpot];
        badge.hidden=false;
      }
      row.querySelector('.journal-badge').textContent=caught?'釣獲済み':ready?'未発見':'照合中';
      row.querySelector('[data-fish-count]').textContent=ready?(entry?.count || 0).toLocaleString('ja-JP')+'匹':'集計中';
      row.querySelector('[data-fish-max]').textContent=ready && caught?lengthText(entry.maxLengthMm):'—';
      row.querySelector('[data-fish-level]').textContent='Lv.'+fish.level+(level<fish.level?'で解放':'');
      row.querySelector('[data-fish-price]').textContent='買取 '+formatAnjuPay(fish.basePrice);
      if(fish.trophyMm)row.querySelector('[data-fish-trophy]').textContent='／ '+lengthText(fish.trophyMm)+'以上 '+formatAnjuPay(fish.trophyPrice);
      if(!target.hidden && level>=fish.level) {
        const button=document.createElement('button'), selected=fish.speciesId===targetId;
        button.type='button';
        button.dataset.targetSpecies=fish.speciesId;
        button.setAttribute('aria-pressed',String(selected));
        button.setAttribute('aria-label',selected?fish.name+'の指定を解除':fish.name+'を狙う');
        button.textContent=selected?'解除':'狙う';
        row.append(button);
        if(selected) {
          row.classList.add('targeted');
          const back=document.createElement('button');
          back.type='button';back.className='return-to-river';
          back.textContent='この魚を狙って川に戻る';
          back.addEventListener('click',()=>{
            panel.open=false;
            target.focus({preventScroll:true});
            dialog.scrollTop=0;
          });
          row.append(back);
        }
      }
      rows.push(row);
    }
    list.replaceChildren(...rows);
    let message='';
    if(!ready)message=failed?'以前の釣果を読み込めませんでした。':'以前の釣果を集計しています。';
    else if(!rows.length) {
      const group=spot==='all'?'魚':spotLabels[spot]+'の魚';
      message=filter==='caught'?'まだ'+group+'を釣っていません。':group+'をすべて釣りました。';
    }
    status.textContent=message;status.hidden=!message;
    retry.hidden=ready || !failed;
    dirty=false;
  }
  async function restorePage() {
    const uid=owner;
    loading=true;
    try {
      const {requestShop}=await import('./shop-network.mjs?v=quest-altar-1');
      const view=await requestShop(uid,{action:'fishJournal',baseSequence:sequence,reuseBalance:true});
      if(uid===owner)merge(view.fishing);
    } catch {
      if(uid===owner){failed=true;dirty=true;}
    } finally {
      if(uid===owner){loading=false;whenVisible();}
    }
  }
  function whenVisible() {
    if(!dialog.open || !panel.open || !guide.length)return;
    if(dirty)render();
    if(!target.hidden) {
      const busy=locked();
      for(const button of list.querySelectorAll('[data-target-species]'))button.disabled=busy;
    }
    if(owner && !ready && !casting && !loading && !failed)void restorePage();
  }
  function receive(view,speciesGuide) {
    if(owner!==view.ownerUid) {
      owner=view.ownerUid;records={};ready=false;failed=false;loading=false;filter='all';spot='all';
    }
    const fishing=view.fishing;
    sequence=view.sequence;
    guide=speciesGuide;level=fishing.level;casting=Boolean(fishing.cast);
    target.hidden=inroNote.hidden=casting || view.leviathan?.encounter?.phase==='offer' ||
      !guide.length || !view.equippedAccessories?.includes('taikobo-inro');
    const selected=!target.hidden && guide.find(f=>f.speciesId===fishing.targetSpeciesId && level>=f.level);
    targetId=selected?.speciesId ?? null;
    target.querySelector('strong').textContent=target.hidden?'':selected?'狙い　'+fishUnlockName(selected):'太公望の印籠で魚を指定';
    merge(fishing);
    panel.hidden=!guide.length;
    whenVisible();
  }
  for(const button of filters)button.addEventListener('click',()=>{
    filter=button.dataset.journalFilter;dirty=true;whenVisible();
  });
  for(const button of spotButtons)button.addEventListener('click',()=>{
    spot=button.dataset.journalSpot;dirty=true;whenVisible();
  });
  target.addEventListener('click',()=>{
    filter=spot='all';dirty=true;
    panel.open=true;
    whenVisible();
    panel.querySelector('summary').focus({preventScroll:true});
    const selected=list.querySelector('.targeted');
    if(selected)selected.scrollIntoView({block:'center'});
    else panel.scrollIntoView({block:'start'});
  });
  list.addEventListener('click',e=>{
    const button=e.target.closest('[data-target-species]');
    if(!button || target.hidden || locked())return;
    const id=button.dataset.targetSpecies;
    trade({action:'setFishingTarget',speciesId:id===targetId?null:id});
  });
  panel.addEventListener('toggle',whenVisible);
  retry.addEventListener('click',()=>{failed=false;dirty=true;whenVisible();});
  return {receive,whenVisible};
}
