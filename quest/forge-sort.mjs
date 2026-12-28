import {formatAnjuPay} from '../anju-pay-format.mjs';
import {GEAR_CATALOG,abilityText} from './gear-catalog.mjs?v=quest-cavern-1';

const $=id=>document.getElementById(id);
function slotCounts(view) {
  const counts={shield:0,weapon:0};
  for(const item of view.gear) {
    const slot=GEAR_CATALOG[item.gearId].slot;
    if(Object.hasOwn(counts,slot))counts[slot]++;
  }
  // One stored spare suffices to recover the slot after clearing carried items.
  for(const slot of view.gearSale?.storedSlots || [])if(Object.hasOwn(counts,slot))counts[slot]++;
  return counts;
}

export function isLastOwnedInSlot(view,item) {
  return slotCounts(view)[GEAR_CATALOG[item.gearId].slot]===1;
}

export function previewGearSale(view,ranks) {
  const result={items:[],price:0,overLimit:0,lastInSlot:0};
  if(!view?.gearSale || !ranks.size)return result;
  const counts=slotCounts(view),sale=view.gearSale;
  let remaining=sale.remaining;
  for(const item of view.gear) {
    const design=GEAR_CATALOG[item.gearId];
    if(!ranks.has(design.rank) || design.permanent || design.origin==='fishing' || design.origin==='wardrobe' ||
      item.reserved || item.id===view.equipped[design.slot])continue;
    if(counts[design.slot]===1) {result.lastInSlot++;continue;}
    const ordinary=sale.ordinaryQuotes[item.id] || 0;
    if(ordinary>remaining) {result.overLimit++;continue;}
    const price=sale.quotes[item.id];
    if(!price)continue;
    result.items.push(item);result.price+=price;
    counts[design.slot]--;remaining-=ordinary;
  }
  return result;
}

export function createForgeSorting({trade,redraw,describe,closeSale}) {
  const ranks=new Set(),checks=[...document.querySelectorAll('input[name="sell-gear-rank"]')];
  let view=null,selected=null,batch=null,discard=null;
  const details=item=>describe(item)+((item.abilities?.length)?'（'+item.abilities.map(abilityText).join('・')+'）':'');
  const sameSnapshot=review=>review && review.owner===view?.ownerUid && review.sequence===view?.sequence;
  function cancelReview(){batch=null;discard=null;}
  function reset() {
    cancelReview();ranks.clear();
    checks.forEach(check=>{check.checked=false;});
    $('gear-bulk').open=false;
  }
  checks.forEach(check=>check.addEventListener('change',()=>{
    if(check.checked)ranks.add(check.value);else ranks.delete(check.value);
    batch=null;redraw();
  }));
  $('gear-bulk-review').addEventListener('click',()=>{
    const plan=previewGearSale(view,ranks);
    if(!plan.items.length)return;
    batch={owner:view.ownerUid,sequence:view.sequence,ids:plan.items.map(item=>item.id),price:plan.price};
    const list=$('gear-bulk-list');
    list.replaceChildren(...plan.items.map(item=>{
      const entry=document.createElement('li');
      entry.textContent='【'+GEAR_CATALOG[item.gearId].rank+'】'+details(item)+'　'+formatAnjuPay(view.gearSale.quotes[item.id]);
      return entry;
    }));
    discard=null;closeSale();redraw();$('gear-bulk-cancel').focus();
  });
  $('gear-bulk-cancel').addEventListener('click',()=>{batch=null;redraw();$('gear-bulk-review').focus();});
  $('gear-bulk-confirm').addEventListener('click',()=>{
    if(!sameSnapshot(batch))return;
    const quote=batch;batch=null;
    trade({action:'sellGearBatch',itemIds:quote.ids,expectedSequence:quote.sequence,expectedPrice:quote.price});
  });
  $('gear-reserve').addEventListener('click',()=>{
    if(selected)trade({action:'reserveGear',itemId:selected.id,expectedSequence:view.sequence,reserved:!selected.reserved});
  });
  $('gear-discard').addEventListener('click',()=>{
    if(!selected)return;
    discard={owner:view.ownerUid,sequence:view.sequence,id:selected.id};
    batch=null;closeSale();redraw();$('gear-discard-cancel').focus();
  });
  $('gear-discard-cancel').addEventListener('click',()=>{discard=null;redraw();$('gear-discard').focus();});
  $('gear-discard-confirm').addEventListener('click',()=>{
    if(!sameSnapshot(discard))return;
    const choice=discard;discard=null;
    trade({action:'discardGear',itemId:choice.id,expectedSequence:choice.sequence});
  });
  function render(next,item,locked) {
    if(view && next?.ownerUid!==view.ownerUid)reset();
    view=next;selected=item;
    const plan=previewGearSale(view,ranks);
    if(batch && (!sameSnapshot(batch) || batch.price!==plan.price || batch.ids.length!==plan.items.length ||
      plan.items.some((item,i)=>item.id!==batch.ids[i])))batch=null;
    if(discard && (!sameSnapshot(discard) || discard.id!==selected?.id))discard=null;
    const note=[plan.items.length+'点　合計 '+formatAnjuPay(plan.price)];
    if(plan.overLimit)note.push('通常買取枠を超える'+plan.overLimit+'点は手元に残ります。');
    if(plan.lastInSlot)note.push('再出発用に'+plan.lastInSlot+'点を残します。');
    $('gear-bulk-quote').textContent=ranks.size?note.join('　'):'対象のランクを選んでください。';
    for(const check of checks)check.disabled=locked;
    $('gear-bulk-review').disabled=locked || !plan.items.length;
    $('gear-bulk-review').hidden=Boolean(batch);
    $('gear-bulk-review').setAttribute('aria-expanded',String(Boolean(batch)));
    $('gear-bulk-confirmation').hidden=!batch;
    $('gear-bulk-confirm').disabled=locked;
    const design=GEAR_CATALOG[item?.gearId],editable=Boolean(item && (!design.permanent || design.origin==='wardrobe'));
    $('gear-sort-item').hidden=!editable;
    if(!editable)return;
    const worn=view.equipped[design.slot]===item.id;
    const last=isLastOwnedInSlot(view,item);
    const hint=worn?'装備中です。':item.reserved?'取り置き中です。売却・廃棄から保護されます。':
      last?'再出発のため、最後の'+(design.slot==='weapon'?'剣':'盾')+'は残してください。':'';
    $('gear-reserve').textContent=item.reserved?'取り置きを解除':'取り置きする';
    $('gear-reserve').disabled=locked;
    $('gear-reserve').setAttribute('aria-pressed',String(Boolean(item.reserved)));
    $('gear-discard-hint').textContent=hint;$('gear-discard-hint').hidden=!hint;
    $('gear-discard').disabled=locked || worn || Boolean(item.reserved) || last;
    $('gear-discard').setAttribute('aria-expanded',String(Boolean(discard)));
    $('gear-discard-review').hidden=!discard;
    $('gear-discard-confirm').disabled=locked;
    if(discard)$('gear-discard-question').textContent=details(item)+'を捨てますか？　Payは入らず、捨てた装備は戻りません。';
  }
  return {render,reset,cancelReview};
}
