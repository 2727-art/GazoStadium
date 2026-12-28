import {formatAnjuPay} from '../anju-pay-format.mjs';
import {townPool,canTarget} from './town-fishing-rules.mjs';

export const lengthText=mm=>(mm/10).toLocaleString('ja-JP',{maximumFractionDigits:1})+' cm';
const spotLabels={1:'深み限定',2:'急流限定',lake:'湖',town:'街'};
const inLake=fish=>fish.speciesId.startsWith('lake-');
// Only load the colour and habitat table when the integrated lake is present.
// None of the 3D engine, user inventory or standalone demo is started in town.
let lakeModels;
const icons=new Map(),lakeIds=new Map(),riverArt=new Map();
function lakeIcon(model) {
  const {color='#38a5ac',accent='#f5d693',body=2,rare=false}=model||{};
  const key=color+accent+body;
  if(icons.has(key))return icons.get(key);
  const y=[5,10,15,12,7][body]??12;
  const pattern=body===1?'<path stroke="#143d51" opacity=".36" stroke-width="4" stroke-linecap="round" d="M25 20l2 6m5-7 2 6m5-6 2 5m5-2 2 3"/>':
    '<path stroke="'+accent+'" fill="none" stroke-dasharray="2 3" d="M24 22Q40 20 56 26M24 26Q40 24 56 29"/>';
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 88 56">'+
    '<defs><linearGradient id="b" x2="0" y2="1"><stop stop-color="#193b52"/><stop offset=".43" stop-color="'+color+'"/>'+
    '<stop offset=".85" stop-color="'+accent+'"/><stop offset="1" stop-color="#fff5ca"/></linearGradient></defs>'+
    '<g stroke="#143840" stroke-linejoin="round" fill="url(#b)"><path d="M59 28Q72 22 84 13L80 28L84 43Q71 35 59 28M24 20L37 '+(y-4)+'L54 22M27 36L42 '+(58-y)+'L46 36"/>'+
    '<path d="M4 28Q24 '+y+' 67 27Q42 '+(56-y)+' 4 28Z"/><path d="M15 21Q22 28 16 35M21 30L35 38L31 30"/></g>'+
    pattern+'<circle cx="12" cy="27" r="2.8" fill="#132f3e" stroke="'+accent+'"/><circle cx="11" cy="26" r="1" fill="white"/>'+
    (rare?'<path fill="#fff4aa" d="M60 3l2 6 5 2-5 2-2 6-2-6-5-2 5-2z"/>':'')+'</svg>';
  const uri='data:image/svg+xml,'+encodeURIComponent(svg);
  icons.set(key,uri);
  return uri;
}
export function fishImage(id,species=lakeIds.get(id)) {
  if(id==='lake-leviathan')return './assets/illustrations/leviathan.webp';
  if(id==='gold-minnow')return './assets/fishing/catches/minnow.webp#gold-minnow';
  id=riverArt.get(id)??id;
  return id.startsWith('lake-')?lakeIcon(globalThis.lakeSpecies?.[species]):'./assets/fishing/catches/'+encodeURIComponent(id)+'.webp';
}
export const fishUnlockName=fish=>fish.lakeRegion?fish.name+'（'+fish.lakeRegion+'）':
  fish.exclusiveSpot?fish.name+'（'+spotLabels[fish.exclusiveSpot]+'）':fish.name;

// Keep the two journal keys separate in memory. Recompute their common row
// after merging replies so a replay or a compact update never adds a fish twice.
function journalRows(river,lake) {
  const lakeById=new Map(lake.map(f=>[f.speciesId,f]));
  const rows=river.map(fish=>{
    const id='lake-'+fish.speciesId, migrated=lakeById.get(id);
    if(!migrated && fish.town!==false)return fish;
    lakeById.delete(id);
    riverArt.set(id,fish.speciesId);
    return fish.town===false?
      {...(migrated ?? {name:fish.name,level:fish.level,speciesId:id}),lakeRegion:fish.lakeRegion,otherId:fish.speciesId}:
      {...fish,otherId:id};
  });
  // The small fish should be visible first, regardless of the legacy order.
  return [...rows.filter(f=>!inLake(f)),...rows.filter(inLake),...lakeById.values()];
}

export function createFishJournal(dialog,trade,locked) {
  const panel=document.getElementById('fish-unlocks'), summary=document.getElementById('fish-unlocks-count');
  const list=document.getElementById('fish-species-list'), template=document.getElementById('fish-journal-entry');
  const status=document.getElementById('journal-status'), retry=document.getElementById('journal-retry');
  const filters=Array.from(panel.querySelectorAll('[data-journal-filter]'));
  const spots=document.getElementById('journal-spots');
  const target=document.getElementById('river-target'), inroNote=document.getElementById('inro-note');
  let owner=null, sequence=null, guide=[], records={}, level=1, ready=false, casting=false;
  let targetId=null,lakeButton=null,small=false,buyback=null;
  let filter='all', spot='all', loading=false, failed=false, dirty=true;

  function totals(fish) {
    const entry=records[fish.speciesId],other=records[fish.otherId];
    if(!other)return entry;
    return {count:(entry?.count??0)+other.count,maxLengthMm:Math.max(entry?.maxLengthMm??0,other.maxLengthMm)};
  }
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
    const count=guide.filter(fish=>totals(fish)?.count>0).length;
    summary.textContent=ready?'登録 '+count+' / '+guide.length+'種':'以前の釣果を確認';
    dirty=true;
  }
  function render() {
    spots.hidden=!guide.some(fish=>fish.exclusiveSpot || inLake(fish));
    if(spots.hidden)spot='all';
    for(const button of spots.querySelectorAll('[data-journal-spot]')) {
      const key=button.dataset.journalSpot;
      if(key==='town')button.hidden=!small;
      if(key==='1'||key==='2')button.hidden=small;
      button.setAttribute('aria-pressed',String(key===spot));
    }
    for(const button of filters) {
      button.disabled=!ready && button.dataset.journalFilter!=='all';
      button.setAttribute('aria-pressed',String(button.dataset.journalFilter===filter));
    }
    const rows=[];
    const legend=records['lake-leviathan'];
    const entries=legend?.count && lakeButton && !lakeButton.hidden?
      [...guide,{speciesId:'lake-leviathan',name:'リヴァイアサン',level:90,legend:true}]:guide;
    for(const fish of entries) {
      const lake=inLake(fish);
      if(spot==='lake'?!lake:spot==='town'?lake:spot!=='all' && fish.exclusiveSpot!==Number(spot))continue;
      const entry=totals(fish), caught=Boolean(entry?.count);
      if((filter==='caught' && !caught) || (filter==='missing' && caught))continue;
      const row=template.content.firstElementChild.cloneNode(true);
      row.dataset.species=fish.speciesId;
      row.dataset.available=String(level>=fish.level);
      row.dataset.discovered=caught?'true':ready?'false':'pending';
      row.querySelector('img').src=fishImage(fish.speciesId,fish.species);
      row.querySelector('[data-fish-name]').textContent=fish.name;
      if(fish.exclusiveSpot || lake || small) {
        const badge=row.querySelector('.journal-spot');
        badge.dataset.fishSpot=lake?'lake':small?'town':fish.exclusiveSpot;
        badge.textContent=lake?(fish.legend?'湖の伝説':fish.lakeRegion || globalThis.lakeSpecies?.[fish.species]?.habitat || '湖'):
          small?'街の川':spotLabels[fish.exclusiveSpot];
        badge.hidden=false;
      }
      row.querySelector('.journal-badge').textContent=caught?'釣獲済み':ready?'未発見':'照合中';
      row.querySelector('[data-fish-count]').textContent=ready?(entry?.count || 0).toLocaleString('ja-JP')+'匹':'集計中';
      row.querySelector('[data-fish-max]').textContent=ready && caught?lengthText(entry.maxLengthMm):'—';
      row.querySelector('[data-fish-level]').textContent='Lv.'+fish.level+(level<fish.level?'で解放':'');
      row.querySelector('[data-fish-price]').textContent=lake?
        (fish.legend?'放流記録':buyback?'湖の魚・G または '+(buyback.rate/100).toFixed(2)+' Pay':'湖の魚・体長に応じてGで買取'):'買取 '+formatAnjuPay(fish.basePrice);
      if(fish.trophyMm)row.querySelector('[data-fish-trophy]').textContent='／ '+lengthText(fish.trophyMm)+'以上 '+formatAnjuPay(fish.trophyPrice);
      const other=records[fish.otherId];
      if(ready && other?.count)row.querySelector('[data-fish-trophy]').textContent+='　（うち'+(lake?'旧・街釣り':'大水域')+other.count.toLocaleString('ja-JP')+'匹）';
      if(canTarget(fish) && !target.hidden && level>=fish.level) {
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
      const {requestShop}=await import('./shop-network.mjs?v=quest-cavern-1');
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
    buyback=fishing.lakeAccess==='open'?fishing.lakeBuyback:null;
    sequence=view.sequence;
    const lakeGuide=fishing.lakeGuide || [];
    const isTown=townPool(speciesGuide);
    if(small!==isTown){small=isTown;spot='all';}
    guide=journalRows(speciesGuide,lakeGuide);
    level=fishing.level;casting=Boolean(fishing.cast);
    for(const fish of lakeGuide)lakeIds.set(fish.speciesId,fish.species);
    if(lakeGuide.length && !lakeButton) {
      lakeButton=document.createElement('button');
      lakeButton.type='button';lakeButton.dataset.journalSpot='lake';
      lakeButton.textContent='大水域';spots.append(lakeButton);
      lakeModels??=import('./lake/species.js').then(()=>{dirty=true;whenVisible();}).catch(()=>{});
    }
    if(lakeButton)lakeButton.hidden=!lakeGuide.length;
    if(spot==='lake' && !lakeGuide.length)spot='all';
    target.hidden=inroNote.hidden=casting || view.leviathan?.encounter?.phase==='offer' ||
      !guide.length || !view.equippedAccessories?.includes('taikobo-inro');
    const selected=!target.hidden && speciesGuide.find(f=>canTarget(f)&&f.speciesId===fishing.targetSpeciesId && level>=f.level);
    targetId=selected?.speciesId ?? null;
    target.querySelector('strong').textContent=target.hidden?'':selected?'狙い　'+fishUnlockName(selected):'太公望の印籠で魚を指定';
    merge(fishing);
    panel.hidden=!guide.length;
    whenVisible();
  }
  for(const button of filters)button.addEventListener('click',()=>{
    filter=button.dataset.journalFilter;dirty=true;whenVisible();
  });
  spots.addEventListener('click',e=>{
    const button=e.target.closest('[data-journal-spot]');
    if(!button || button.hidden)return;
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
