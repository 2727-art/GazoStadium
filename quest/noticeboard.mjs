import {lengthText} from './fish-journal.mjs?v=quest-cavern-1';

const $=id=>document.getElementById(id);
export function installTownNotices({onGoddessBoard=()=>{}}={}) {
  const sample=$('population'),offer=$('town-offer'),home=offer.parentElement;
  for(const header of document.querySelectorAll('dialog .dialog-head')) {
    const strip=document.createElement('div');
    strip.className='dialog-notices';
    const counts=sample.cloneNode(true);counts.removeAttribute('id');
    strip.append(counts);header.after(strip);
  }
  function placeTownOffer(dialog) {
    const strip=dialog?.querySelector('.dialog-notices');
    if(strip) {
      if(offer.parentElement!==strip)strip.append(offer);
    } else if(offer.parentElement!==home) {
      home.insertBefore(offer,$('town-retry'));
    }
  }
  const dialog=$('board-dialog');
  let boardRequest=0,attendance;
  function population(counts) {
    for(const zone of ['town','dungeon']) {
      for(const counter of document.querySelectorAll('[data-pop-'+zone+']'))counter.textContent=counts?.[zone] ?? '—';
    }
  }
  function rankList(id,records,fish) {
    const list=$(id);list.replaceChildren();
    for(const entry of records.slice(0,10)) {
      const line=document.createElement('li'), row=document.createElement('div');
      row.className='record-row';
      const name=document.createElement('span');name.textContent=entry.name;
      if(fish){const species=document.createElement('small');species.textContent=entry.fishName;name.append(species);}
      const value=document.createElement('b');value.textContent=fish?lengthText(entry.lengthMm):'地下'+entry.floor+'階';
      row.append(name,value);line.append(row);list.append(line);
    }
    if(!list.children.length) {
      const empty=document.createElement('li');empty.className='no-record';empty.textContent='まだ記録はありません。';list.append(empty);
    }
  }
  async function readBoard() {
    const serial=++boardRequest;
    $('board-status').textContent='掲示板を読み込んでいます…';$('board-records').hidden=true;$('board-retry').hidden=true;
    try {
      const civic=await import('./civic-network.mjs?v=quest-facilities-v1');
      const data=await civic.loadQuestBoard();
      if(!dialog.open || serial!==boardRequest)return;
      rankList('fish-ranking',data.fish,true);rankList('dungeon-ranking',data.dungeon,false);
      if(data.goddess)onGoddessBoard($('goddess-ranking'),data.goddess);
      $('board-status').textContent='';$('board-records').hidden=false;
    } catch {
      if(!dialog.open || serial!==boardRequest)return;
      $('board-status').textContent='記録を読み込めませんでした。';$('board-retry').hidden=false;
    }
  }
  $('board-retry').addEventListener('click',readBoard);
  dialog.addEventListener('close',()=>{boardRequest++;});
  let connecting=false;
  async function connectCounts() {
    if(attendance || connecting)return;
    connecting=true;
    try {
      const civic=await import('./civic-network.mjs?v=quest-facilities-v1');
      attendance=await civic.watchQuestCounts(population);
    } catch {population(null);setTimeout(connectCounts,10000);}
    finally {connecting=false;}
  }
  return {readBoard,connectCounts,placeTownOffer};
}
