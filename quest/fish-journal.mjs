import {formatAnjuPay} from '../anju-pay-format.mjs';

export const lengthText=mm=>(mm/10).toLocaleString('ja-JP',{maximumFractionDigits:1})+' cm';
export const fishImage=id=>'./assets/fishing/catches/'+encodeURIComponent(id)+'.webp';

export function createFishJournal(dialog) {
  const panel=document.getElementById('fish-unlocks'), summary=document.getElementById('fish-unlocks-count');
  const list=document.getElementById('fish-species-list'), template=document.getElementById('fish-journal-entry');
  const status=document.getElementById('journal-status'), retry=document.getElementById('journal-retry');
  const filters=Array.from(panel.querySelectorAll('[data-journal-filter]'));
  let owner=null, sequence=null, guide=[], records={}, level=1, ready=false, casting=false;
  let filter='all', loading=false, failed=false, dirty=true;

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
    for(const button of filters) {
      button.disabled=!ready && button.dataset.journalFilter!=='all';
      button.setAttribute('aria-pressed',String(button.dataset.journalFilter===filter));
    }
    const rows=[];
    for(const fish of guide) {
      const entry=records[fish.speciesId], caught=Boolean(entry?.count);
      if((filter==='caught' && !caught) || (filter==='missing' && caught))continue;
      const row=template.content.firstElementChild.cloneNode(true);
      row.dataset.species=fish.speciesId;
      row.dataset.available=String(level>=fish.level);
      row.dataset.discovered=caught?'true':ready?'false':'pending';
      row.querySelector('img').src=fishImage(fish.speciesId);
      row.querySelector('[data-fish-name]').textContent=fish.name;
      row.querySelector('.journal-badge').textContent=caught?'釣獲済み':ready?'未発見':'照合中';
      row.querySelector('[data-fish-count]').textContent=ready?(entry?.count || 0).toLocaleString('ja-JP')+'匹':'集計中';
      row.querySelector('[data-fish-max]').textContent=ready && caught?lengthText(entry.maxLengthMm):'—';
      row.querySelector('[data-fish-level]').textContent='Lv.'+fish.level+(level<fish.level?'で解放':'');
      row.querySelector('[data-fish-price]').textContent='買取 '+formatAnjuPay(fish.basePrice);
      if(fish.trophyMm)row.querySelector('[data-fish-trophy]').textContent='／ '+lengthText(fish.trophyMm)+'以上 '+formatAnjuPay(fish.trophyPrice);
      rows.push(row);
    }
    list.replaceChildren(...rows);
    let message='';
    if(!ready)message=failed?'以前の釣果を読み込めませんでした。':'以前の釣果を集計しています。';
    else if(!rows.length)message=filter==='caught'?'まだ魚を釣っていません。':'すべての魚を釣りました。';
    status.textContent=message;status.hidden=!message;
    retry.hidden=ready || !failed;
    dirty=false;
  }
  async function restorePage() {
    const uid=owner;
    loading=true;
    try {
      const {requestShop}=await import('./shop-network.mjs?v=rare-cave-v1');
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
    if(owner && !ready && !casting && !loading && !failed)void restorePage();
  }
  function receive(view,speciesGuide) {
    if(owner!==view.ownerUid) {
      owner=view.ownerUid;records={};ready=false;failed=false;loading=false;filter='all';
    }
    const fishing=view.fishing;
    sequence=view.sequence;
    guide=speciesGuide;level=fishing.level;casting=Boolean(fishing.cast);
    merge(fishing);
    panel.hidden=!guide.length;
    whenVisible();
  }
  for(const button of filters)button.addEventListener('click',()=>{
    filter=button.dataset.journalFilter;dirty=true;whenVisible();
  });
  panel.addEventListener('toggle',whenVisible);
  retry.addEventListener('click',()=>{failed=false;dirty=true;whenVisible();});
  return {receive,whenVisible};
}
