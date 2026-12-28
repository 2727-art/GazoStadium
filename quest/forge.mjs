import {formatAnjuPay} from '../anju-pay-format.mjs';
import {GEAR_CATALOG,GEAR_ABILITIES,abilityText,gearAbilities,equippedPower} from './gear-catalog.mjs?v=quest-cavern-1';
import {createForgeSorting,isLastOwnedInSlot} from './forge-sort.mjs?v=quest-cavern-1';
import {slotNames,uniqueLimitReached} from './wardrobe-state.mjs?v=quest-cavern-1';
import {WardrobeIcons} from './wardrobe-icons.mjs?v=wardrobe-v1';

const $=id=>document.getElementById(id);
function saleRulesText(sale) {
  if(!sale?.deepTiers)return '買取条件を確認中…';
  return '今日の通常買取枠は残り'+formatAnjuPay(sale.remaining)+'／'+formatAnjuPay(sale.limit)+'（日本時間0時更新）。'
    +'冒険者Lv.・生還済みの節目・装備を拾った階がすべて'+sale.deepTiers.join('・')
    +'の各段階に届くと、日次枠のない深層価格で買い取ります。';
}
export const isDrop=id=>Boolean(GEAR_CATALOG[id] && ['R','SR','SSR','LR'].includes(GEAR_CATALOG[id].rank));
export function displayGear(item) {
  if(!item)return '装備なし';
  const title=item.nameless?.inscription;
  return (title?'「'+title+'」':'')+GEAR_CATALOG[item.gearId].name+(item.level || item.nameless?' +'+item.level:'');
}
// Miniatures are procedural sprites. Cache the small image once per design.
const iconCache=new Map();
export function gearIcon(id) {
  const design=GEAR_CATALOG[id];
  if(design?.origin==='wardrobe') {
    if(!iconCache.has(id)) {
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=32;
      WardrobeIcons.draw(canvas.getContext('2d'),design.slot,design.style);
      iconCache.set(id,canvas.toDataURL());
    }
    return iconCache.get(id);
  }
  if(isDrop(id) || GEAR_CATALOG[id]?.permanent)return './assets/gear/'+id+'.png';
  const [material,slot]=id.split('-');
  return './assets/actors/'+(slot==='sword'?'sword-':'')+material+'.png';
}
export function visualGear(slot,item) {
  if(!item)return 'none';
  return isDrop(item.gearId) || GEAR_CATALOG[item.gearId]?.permanent ? item.gearId : item.gearId.split('-')[0];
}
export function stats(item) {
  const {slot}=GEAR_CATALOG[item.gearId];
  const label=['head','legs'].includes(slot)?'最大HP':['weapon','arms'].includes(slot)?'基礎攻撃力':'基礎守備力';
  return label+' '+equippedPower(item);
}
export function gearCard(item,detail,action) {
  const def=GEAR_CATALOG[item.gearId], row=document.createElement('button');
  row.type='button';row.className='shield-option collection-gear';row.dataset.gearId=item.gearId;row.dataset.instance=item.id || '';
  row.innerHTML='<span class="shield-icon"><img alt=""></span><span class="gear-info"><span class="gear-line"><b class="gear-rank"></b><strong></strong></span><small></small></span><span class="shield-status"></span>';
  row.querySelector('img').src=item.nameless?.icon || gearIcon(item.gearId);
  const rank=row.querySelector('.gear-rank');
  rank.hidden=!isDrop(item.gearId);rank.textContent=rank.dataset.rank=def.unique?'UNIQUE':def.rank || '';
  row.querySelector('strong').textContent=displayGear(item);
  row.querySelector('small').textContent=stats(item);
  if(item.nameless)row.querySelector('small').textContent+='・死亡時も保持・女神の祭壇で強化';
  if(def.origin==='wardrobe') {
    row.querySelector('small').textContent+='・'+slotNames[def.slot]+'・強化／売却不可'+(def.unique?'・死亡時も保持':'');
    if(def.description) {
      const trait=document.createElement('small');
      trait.textContent=def.description;trait.className='gear-unique-trait';
      row.querySelector('.gear-info').append(trait);
    }
  }
  if(item.reserved)row.querySelector('small').textContent+='・取り置き中';
  if(def.origin==='fishing')row.querySelector('small').textContent+='・釣り限定';
  if(item.origin==='leviathan')row.querySelector('small').textContent+='・海竜討伐';
  if(def.origin==='dollmaster')row.querySelector('small').textContent+='・死亡時も保持・強化／売却不可';
  if(Number.isSafeInteger(item.foundFloor))row.querySelector('small').textContent+='・地下'+item.foundFloor+'階で入手';
  row.querySelector('.shield-status').textContent=detail;
  const abilities=gearAbilities(item);
  if(abilities.length) {
    const list=document.createElement('span');
    list.className='gear-abilities';list.setAttribute('role','list');list.setAttribute('aria-label',def.fixedAbilities?'固有能力':'追加能力');
    for(const ability of abilities) {
      const entry=document.createElement('span'),name=document.createElement('b'),description=document.createElement('small');
      entry.setAttribute('role','listitem');entry.dataset.ability=ability.id;
      name.textContent=abilityText(ability);
      description.textContent=GEAR_ABILITIES[ability.id].description;
      entry.append(name,description);list.append(entry);
    }
    row.append(list);
  }
  row.addEventListener('click',action);
  return row;
}
export function renderBagGear(view,locked,trade) {
  const list=$('bag-gear');
  const gear=view?.gear || [];
  const finds=new Set(view?.run?.finds || []);
  list.replaceChildren();
  for(const effect of view?.nameless?.effects || []) {
    const entry=document.createElement('p');entry.textContent=effect;entry.className='gear-unique-trait';
    list.append(entry);
  }
  for(const item of gear) {
    const slot=GEAR_CATALOG[item.gearId].slot, worn=view.equipped[slot]===item.id;
    const removable=worn && slot!=='weapon',limited=uniqueLimitReached(view,item);
    const status=removable?'装備中・'+slotNames[slot]+'を外す':worn?'装備中':limited?'ユニークは2点まで':'装備する';
    const detail=[finds.has(item.id)?'未帰還':'',status].filter(Boolean).join('・');
    const row=gearCard(item,detail,()=>trade({action:removable?(slot==='shield'?'unequipShield':'unequipGear'):'equipGear',itemId:item.id}));
    row.disabled=locked || Boolean(view.run?.snapshot.battle) || limited || (worn && !removable);
    list.append(row);
  }
  $('bag-gear-hint').textContent=!view?'装備を確認中…':!gear.length?'所持している装備はありません。':view.run?'ここで持ち替えられます。死亡時は「死亡時も保持」の品だけが手元に残ります。':'所持 '+gear.length+' 点。持ち替えは無料です。';
}
export function createForge({redraw,trade}) {
  let slot='shield', selected='', snapshot=null, saleQuote=null;
  const sorting=createForgeSorting({redraw,trade,describe:displayGear,closeSale:()=>{saleQuote=null;}});
  const tabs=[...document.querySelectorAll('[data-forge-slot]')];
  for(const tab of tabs)tab.addEventListener('click',()=>{
    slot=tab.dataset.forgeSlot;selected=snapshot?.equipped[slot] || '';redraw();
  });
  function current(){return snapshot?.gear.find(item=>item.id===selected);}
  function salePrice(item) {
    if(!item || snapshot?.run || snapshot?.recovery)return null;
    const price=snapshot?.gearSale?.quotes?.[item.id];
    return Number.isSafeInteger(price) && price>0 ? price : null;
  }
  function renderSale(item,locked) {
    const price=salePrice(item), sell=$('sell-gear'), review=$('sale-review');
    const design=item && GEAR_CATALOG[item.gearId];
    const show=Boolean(design?.rank && design.origin!=='wardrobe' && design.origin!=='fishing' && !snapshot?.run && !snapshot?.recovery);
    $('sale-box').hidden=!show;
    if(!show) {saleQuote=null;return;}
    const policy=snapshot.gearSale;
    const equipped=snapshot.equipped[slot]===item.id;
    const last=isLastOwnedInSlot(snapshot,item);
    if(saleQuote && (last || equipped || item.reserved || saleQuote.ownerUid!==snapshot.ownerUid || saleQuote.itemId!==item.id ||
      saleQuote.expectedPrice!==price || saleQuote.expectedLevel!==item.level))saleQuote=null;
    const ordinary=policy?.ordinaryQuotes?.[item.id];
    const amount=price ?? ordinary;
    $('sale-price').textContent=amount!=null?formatAnjuPay(amount):'査定待ち';
    const hints=[];
    if(ordinary!=null && price===null)hints.push('今日の通常買取枠を超えるため、この品は明日以降に売れます。');
    else if(ordinary!=null)hints.push('この品は通常買取です。');
    else if(price!==null)hints.push('この品は深層買取です。');
    if(policy?.deepTiers && item.foundFloor==null && item.origin!=='leviathan')hints.push('取得階の記録がない旧装備は地下'+policy.deepTiers[0]+'階相当で査定します。');
    if(last)hints.push('再出発のため、手元と倉庫を合わせて最後の'+(slot==='weapon'?'剣':'盾')+'は売れません。');
    else if(equipped && price!==null)hints.push(slot==='weapon'?'売るには、先に別の剣に持ち替えてください。':'売るには、先に別の盾に持ち替えるか、道具袋で盾を外してください。');
    $('sale-equipped-hint').hidden=hints.length===0;
    $('sale-equipped-hint').textContent=hints.join(' ');
    sell.disabled=locked || last || equipped || Boolean(item.reserved) || price===null;
    sell.hidden=Boolean(saleQuote);
    sell.setAttribute('aria-expanded',String(Boolean(saleQuote)));
    review.hidden=!saleQuote;
    if(saleQuote) {
      const abilities=item.abilities?.length?'（'+item.abilities.map(abilityText).join('・')+'）':'';
      $('sale-question').textContent='【'+GEAR_CATALOG[item.gearId].rank+'】'+displayGear(item)+abilities+'を'+formatAnjuPay(price)+'で売りますか？';
      $('sale-confirm').disabled=locked;
    }
  }
  $('sell-gear').addEventListener('click',()=>{
    const item=current(), price=salePrice(item);
    if(price===null || item.reserved || snapshot.equipped[slot]===item.id || isLastOwnedInSlot(snapshot,item))return;
    sorting.cancelReview();
    saleQuote={ownerUid:snapshot.ownerUid,itemId:item.id,expectedPrice:price,expectedLevel:item.level};
    redraw();$('sale-cancel').focus();
  });
  $('sale-cancel').addEventListener('click',()=>{
    saleQuote=null;redraw();$('sell-gear').focus();
  });
  $('sale-confirm').addEventListener('click',()=>{
    if(!saleQuote)return;
    const {itemId,expectedPrice,expectedLevel}=saleQuote;
    saleQuote=null;
    trade({action:'sellGear',itemId,expectedPrice,expectedLevel});
    if(document.activeElement===$('sale-confirm') || document.activeElement===document.body)
      tabs.find(tab=>tab.dataset.forgeSlot===slot).focus({preventScroll:true});
  });
  $('buy-gear').addEventListener('click',()=>{
    if(!snapshot || !['shield','weapon'].includes(slot))return;
    trade({action:'buyGear',slot,gear:'iron',expectedCost:snapshot.prices.gear[slot].iron});
  });
  $('upgrade-shield').addEventListener('click',()=>{
    const item=current();
    const cost=item && snapshot.prices.instanceUpgrade[item.gearId]?.[item.level];
    if(item && GEAR_CATALOG[item.gearId].origin!=='wardrobe' && !GEAR_CATALOG[item.gearId].permanent && Number.isSafeInteger(cost))
      trade({action:'upgradeGear',itemId:item.id,level:item.level+1,expectedCost:cost});
  });
  $('equip').addEventListener('click',()=>{
    const item=current();
    if(!item)return;
    if(snapshot.equipped[slot]===item.id)$('forge-dialog').close();
    else trade({action:'equipGear',itemId:item.id});
  });
  $('kit-buy').addEventListener('click',()=>trade({action:'buyKit',expectedCost:snapshot.prices.kit,lossId:snapshot.recovery.lossId}));
  $('kit-help').addEventListener('click',()=>trade({action:'help',lossId:snapshot.recovery.lossId,step:snapshot.recovery.work+1}));
  function render(view,locked) {
    snapshot=view;
    $('forge-sale-rules').textContent=saleRulesText(view?.gearSale);
    const recovery=view?.recovery;
    $('forge-restart').hidden=!recovery;$('forge-stock').hidden=Boolean(recovery);
    if(recovery) {
      sorting.reset();
      saleQuote=null;
      const price=view.prices.kit, canHelp=view.balance===0;
      $('kit-description').textContent=canHelp?'鍛冶屋を3工程手伝うと、木の剣と木の盾が一式もらえます。':'木の剣と木の盾が入った再出発用の一式です。';
      $('kit-buy').hidden=canHelp;$('kit-help').hidden=!canHelp;
      $('kit-buy').disabled=locked || view.balance<price;
      $('kit-buy').textContent=formatAnjuPay(price)+'で木装備一式を買う';
      $('kit-help').textContent=['炭を炉に運ぶ','ふいごで火を起こす','木材をそろえて一式を受け取る'][recovery.work]+'（'+(recovery.work+1)+'/3）';
      $('kit-help').disabled=locked;
      return !canHelp && view.balance<price?'一式の購入にはあと'+formatAnjuPay(price-view.balance)+'必要です。':'';
    }
    const items=(view?.gear || []).filter(item=>GEAR_CATALOG[item.gearId].slot===slot);
    const hasStock=['shield','weapon'].includes(slot);
    const ironId='iron-'+(slot==='shield'?'shield':'sword'), stockId='shop-'+ironId;
    const hasIron=items.some(item=>item.gearId===ironId);
    if(selected===stockId && hasIron)selected=items.find(item=>item.gearId===ironId).id;
    if(!items.some(item=>item.id===selected) && selected!==stockId)selected=view?.equipped[slot] || items[0]?.id || (hasStock?stockId:'');
    for(const tab of tabs) {
      const active=tab.dataset.forgeSlot===slot;
      tab.setAttribute('aria-pressed',String(active));$(tab.dataset.forgeSlot+'-options').hidden=!active;
    }
    const list=$(slot+'-options');list.replaceChildren();
    if(!hasStock && !items.length)list.textContent=slotNames[slot]+'の装備を持っていません。';
    const rows=!hasStock || hasIron?items:[...items,{id:stockId,gearId:ironId,level:0}];
    for(const item of rows) {
      const inStock=item.id===stockId;
      const status=inStock?(view?formatAnjuPay(view.prices.gear[slot].iron):'確認中'):item.id===view.equipped[slot]?'装備中':'所持';
      const row=gearCard(item,status,()=>{selected=item.id;redraw();});
      const price=salePrice(item);
      if(price!==null) {
        const value=document.createElement('small');
        value.textContent='買取 '+formatAnjuPay(price);row.querySelector('.shield-status').append(value);
      }
      if(!isDrop(item.gearId) && !GEAR_CATALOG[item.gearId].permanent)row.dataset[slot]=item.gearId.split('-')[0];
      row.setAttribute('aria-pressed',String(item.id===selected));list.append(row);
    }
    const item=current(), stock=selected===stockId, buy=$('buy-gear');
    sorting.render(view,item,locked);
    renderSale(item,locked);
    buy.hidden=!stock;buy.disabled=!stock || locked || !view || view.balance<view.prices.gear[slot].iron;
    buy.textContent=hasStock && view?GEAR_CATALOG[ironId].name+'を'+formatAnjuPay(view.prices.gear[slot].iron)+'で購入する':'価格を確認中…';
    const limited=item && uniqueLimitReached(view,item);
    $('equip').hidden=!item;$('equip').disabled=locked || Boolean(limited);
    $('equip').textContent=limited?'ユニークは2点まで':item && view?.equipped[slot]===item.id?'この装備で店を出る':'装備する';
    $('upgrade-box').hidden=!item || GEAR_CATALOG[item.gearId].permanent===true || GEAR_CATALOG[item.gearId].origin==='wardrobe';
    if(!hasStock || (item && $('upgrade-box').hidden))return '';
    if(item) {
      const cost=view.prices.instanceUpgrade[item.gearId]?.[item.level];
      $('upgrade-name').textContent=displayGear(item)+(cost==null?'　最高段階':' → +'+(item.level+1));
      $('upgrade-effect').textContent=stats(item)+(cost==null?'':' → '+stats({...item,level:item.level+1}).split(' ').pop());
      $('upgrade-shield').disabled=locked || cost==null || view.balance<cost;
      $('upgrade-shield').textContent=cost==null?'最高段階':formatAnjuPay(cost)+'で強化する';
      return !saleQuote && cost>view.balance?'強化にはあと'+formatAnjuPay(cost-view.balance)+'必要です。':'';
    }
    return view && view.balance<view.prices.gear[slot].iron?'購入にはあと'+formatAnjuPay(view.prices.gear[slot].iron-view.balance)+'必要です。':'';
  }
  return {render,open(){slot='shield';selected=snapshot?.equipped.shield || '';saleQuote=null;sorting.reset();redraw();}};
}
