import {formatAnjuPay} from '../anju-pay-format.mjs';
import {lakeBuybackQuote,lakePayBands} from './lake-buyback.mjs';

const $=id=>document.getElementById(id);
const gold=n=>n.toLocaleString('ja-JP')+' G';
const fraction=units=>(units/100).toFixed(2)+' Pay';
const record=({level,catches,species})=>'釣りLv.'+level+'・'+catches.toLocaleString('ja-JP')+'匹・図鑑'+species+'種';

export function lakeSaleNotice(event) {
  if(event?.type==='lakePaySale')return '湖の魚を売却しました。'+
    (event.price?formatAnjuPay(event.price)+'入金。':'')+'繰越 '+fraction(event.remainder);
  if(event?.type==='lakeSale')return '湖の魚を売却し、'+gold(event.price)+'を受け取りました。';
  return '湖の魚の売却状況を確認しました。';
}

// Quotes only live while the same shop view is current. The actual payout
// and carry always come back on the server receipt.
export function createTownLakeMarket({trade,locked,basketRow,lengthText,heal}) {
  const panel=$('lake-market'),stock=$('lake-stock'),all=$('lake-market-all');
  const pay=$('lake-sell-pay'),g=$('lake-sell-g'),cancel=$('lake-sale-cancel'),confirm=$('lake-sale-confirm');
  const selected=new Set();
  let offer=null,review=null,items=[],disabled=true;
  const blocked=()=>disabled||locked()||!offer;
  const chosen=()=>items.filter(f=>selected.has(f.id));
  const label=fish=>lengthText(fish.lengthMm)+(heal[fish.healingRank]?' ・ HP＋'+heal[fish.healingRank]:'');
  function clear(){
    selected.clear();review=null;offer=null;items=[];panel.hidden=true;
  }
  function update(){
    const fish=chosen(),count=fish.length;
    const coins=fish.reduce((sum,r)=>sum+r.price,0);
    $('lake-market-select').hidden=!!review||!items.length;
    $('lake-sale-review').hidden=!review;
    cancel.disabled=confirm.disabled=disabled;
    if(review)return;
    all.textContent=count?'選択を解除':'すべて選択';
    all.disabled=disabled;
    for(const row of stock.children){
      const button=row.lastElementChild,active=selected.has(row.dataset.lakeFish);
      button.setAttribute('aria-pressed',String(active));
      button.textContent=active?'選択中':'選ぶ';
    }
    g.disabled=pay.disabled=disabled||!count;
    $('lake-market-summary').textContent=count?count+'匹の代金をどちらで受け取りますか？':'売る魚を選んでください。';
    g.textContent=count?gold(coins)+'で売る':'Gで売る';
    pay.textContent=count?fraction(lakeBuybackQuote(offer,count).units)+'で売る':'AnjuPayで売る';
  }
  function ask(asPay){
    const fish=chosen();
    if(blocked()||review||!fish.length)return;
    const coins=fish.reduce((sum,r)=>sum+r.price,0);
    const {price,units,remainder}=lakeBuybackQuote(offer,fish.length);
    const fishIds=fish.map(f=>f.id);
    review={action:'sellLakeFish',fishIds,expectedPrice:asPay?price:coins};
    if(asPay)Object.assign(review,{currency:'pay',expectedRate:offer.rate,expectedRemainder:offer.remainder});
    if(asPay&&offer.day)Object.assign(review,{expectedDay:offer.day,expectedSold:offer.sold});
    $('lake-sale-question').textContent=fish.length+'匹を'+(asPay?fraction(units):gold(coins))+'で売りますか？';
    $('lake-sale-fish').replaceChildren(...fish.map(f=>{
      const li=document.createElement('li');li.textContent=f.name+'　'+label(f);return li;
    }));
    $('lake-sale-outcome').textContent=asPay?
      '今回の入金 '+formatAnjuPay(price)+'　売却後の繰越 '+fraction(remainder)+'。Gは受け取れません。':
      '今回の受け取り '+gold(coins)+'。AnjuPayと繰越額は変わりません。';
    update();cancel.focus();
  }
  all.addEventListener('click',()=>{
    if(blocked()||review)return;
    if(selected.size)selected.clear();
    else for(const fish of items)selected.add(fish.id);
    update();
  });
  g.addEventListener('click',()=>ask(false));
  pay.addEventListener('click',()=>ask(true));
  cancel.addEventListener('click',()=>{
    if(blocked()||!review)return;
    const source=review.currency==='pay'?pay:g;
    review=null;update();source.focus();
  });
  confirm.addEventListener('click',event=>{
    if(event.detail>1||blocked()||!review)return;
    const order=review;review=null;
    trade(order);
  });
  function render(state,lake,lockedOut){
    offer=state?.lakeAccess==='open'?state.lakeBuyback:null;
    if(!offer||(!lake.length&&!state.lake.boat)){clear();return false;}
    panel.hidden=false;disabled=lockedOut;
    const {tier,rate,next,remainder,day,sold}=offer;
    $('lake-market-wallet').textContent='湖の所持金 '+gold(state.lake.coins)+'　繰越 '+fraction(remainder);
    const unit=lakeBuybackQuote(offer,1).units;
    $('lake-market-rate').textContent=tier+'　次の1匹 '+fraction(unit)+'　'+(day?'単価表・':'')+(next?'昇格条件':'最高段階');
    $('lake-market-today').hidden=$('lake-market-bands').hidden=!day;
    if(day){
      $('lake-market-today').textContent='本日のPay買取 '+sold.toLocaleString('ja-JP')+'匹　街と湖で共通　日本時間0時更新';
      $('lake-market-bands').replaceChildren(...lakePayBands(rate).map(({end,rate},i,bands)=>{
        const start=i?bands[i-1].end+1:1;
        const row=document.createElement('span');
        row.textContent=start+(Number.isFinite(end)?'〜'+end+'匹目':'匹目以降')+'　'+fraction(rate);
        return row;
      }));
    }
    $('lake-market-progress').textContent='現在　'+record(offer);
    $('lake-market-next').textContent=next?next.tier+'　'+record(next)+'で基本単価 '+fraction(next.rate):'すべての条件を達成しました。';
    items=lake.filter(f=>!f.reserved);
    $('lake-market-carry').textContent='1 Pay未満の端数は繰り越し、1 Payごとに自動入金します。'+(items.length?'':'売却できる湖の魚はありません。');
    stock.replaceChildren(...items.map(f=>{
      const row=basketRow(f,label(f)+'　'+f.price+'\u00a0G','選ぶ',disabled,()=>{
        if(blocked()||review)return;
        if(!selected.delete(f.id))selected.add(f.id);
        update();
      });
      row.dataset.lakeFish=f.id;
      return row;
    }));
    update();return true;
  }
  return {render,clear};
}
