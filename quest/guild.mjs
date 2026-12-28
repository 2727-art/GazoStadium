import {setMonsterArt} from './monster-art.mjs?v=ink-v1';
import {formatAnjuPay} from '../anju-pay-format.mjs';
import {gearCard} from './forge.mjs?v=quest-cavern-1';
import {createGuildBlessings} from './guild-blessings.mjs?v=quest-cavern-1';
import {createGuildTackle} from './guild-tackle.mjs?v=angler-v1';
import {ACCESSORIES} from './accessories.mjs?v=leviathan-v1';
import {accessoryCard} from './accessory-ui.mjs?v=leviathan-v1';
import {townPool} from './town-fishing-rules.mjs';
import {createCompanionJournal} from './companion-journal.mjs?v=rare-cave-v1';
import {createGuildGrade} from './guild-grade.mjs?v=quest-cavern-1';

const $=id=>document.getElementById(id);
const quests={
  fishing:{name:'川の釣り依頼',image:'fishing/goby',goal:n=>'魚を'+n+'匹釣る',unit:'匹',supply:'餌'},
  dungeon:{name:'洞窟の討伐依頼',monster:'gel',goal:n=>'魔物に'+n+'回勝利する',unit:'勝',supply:'薬草'},
};

export function createGuild({game,trade,redraw,refresh,readRankPage,fresh}) {
  const dialog=$('guild-dialog');
  const tabs=[...dialog.querySelectorAll('[data-guild-tab]')];
  const cards={};
  const blessings=createGuildBlessings({trade,redraw,readRankPage});
  const tackle=createGuildTackle({trade,redraw});
  const journal=createCompanionJournal(trade);
  const grade=createGuildGrade({game,trade,redraw});
  let tab='daily',view=null,quote=null,deadline=null,timer,lastProof=null;

  for(const [id,def] of Object.entries(quests)) {
    const row=document.createElement('article');
    row.className='guild-quest';row.dataset.quest=id;
    row.innerHTML='<div class="guild-job-head"><img width="44" height="40" alt="" loading="lazy"><div><h3></h3><p data-goal></p></div></div><div class="guild-job-progress"><progress></progress><span data-progress></span></div><p data-budget></p><small data-terms></small><button type="button" class="item-button" data-claim disabled></button>';
    const icon=row.querySelector('img');
    if(def.monster)setMonsterArt(icon,def.monster);
    else icon.src='./assets/'+def.image+'.png';
    row.querySelector('h3').textContent=def.name;
    row.querySelector('progress').setAttribute('aria-label',def.name+'の達成度');
    row.querySelector('[data-claim]').addEventListener('click',()=>{
      const day=view?.guildDaily,q=day?.quests[id];
      if(q)trade({action:'claimDaily',quest:id,day:day.day,expectedReward:q.payable});
    });
    $('guild-quests').append(row);cards[id]=row;
  }
  for(const button of tabs)button.addEventListener('click',()=>{
    const openStorage=tab!=='storage' && button.dataset.guildTab==='storage';
    const openJournal=tab!=='companions' && button.dataset.guildTab==='companions';
    tab=button.dataset.guildTab;quote=null;blessings.cancelReview();tackle.cancelReview();grade.reset();redraw();
    if(openStorage || (openJournal && (!view?.companionBook || !fresh(view))))void refresh();
  });
  $('guild-get-bait').addEventListener('click',()=>{
    if(view?.guildDaily)trade({action:'guildBait',day:view.guildDaily.day});
  });
  $('guild-get-proof').addEventListener('click',()=>{
    if(view?.guildDaily)trade({action:'claimProofSupplies',day:view.guildDaily.day});
  });
  $('guild-expand').addEventListener('click',()=>{
    if(view?.guildStorage?.nextCost==null)return;
    quote={owner:view.ownerUid,cost:view.guildStorage.nextCost};
    redraw();$('guild-expand-cancel').focus();
  });
  $('guild-expand-cancel').addEventListener('click',()=>{quote=null;redraw();$('guild-expand').focus();});
  $('guild-expand-confirm').addEventListener('click',()=>{
    if(!quote)return;
    const expectedCost=quote.cost;quote=null;
    trade({action:'expandStorage',expectedCost});
  });

  function scheduleReset() {
    clearTimeout(timer);
    if(!dialog.open || document.hidden || deadline===null)return;
    timer=setTimeout(()=>{
      deadline=null;
      if(dialog.open && !document.hidden)void refresh();
    },Math.max(0,deadline-performance.now()+100));
  }
  function receive(snapshot,command) {
    if(command?.action==='claimRankMarks')blessings.receivedClaim(snapshot);
    const daily=snapshot.guildDaily;
    // Storage and other guild transactions do not read the separate stadium record.
    if(daily?.proof)lastProof={owner:snapshot.ownerUid,day:daily.day,value:daily.proof};
    else if(lastProof && (snapshot.ownerUid!==lastProof.owner || (daily && daily.day!==lastProof.day)))lastProof=null;
    deadline=daily?performance.now()+Math.max(0,daily.resetsAt-daily.serverNow):null;
    scheduleReset();
  }
  dialog.addEventListener('close',()=>{clearTimeout(timer);quote=null;blessings.reset();tackle.reset();});
  document.addEventListener('visibilitychange',scheduleReset);

  function paintDaily(locked) {
    const day=view?.guildDaily;
    $('guild-quests').hidden=!day;
    const proof=day && lastProof?.value;
    $('guild-proof').hidden=!proof;
    if(proof) {
      $('guild-proof').dataset.complete=String(proof.claimed);
      $('guild-proof-meter').max=proof.target;$('guild-proof-meter').value=proof.progress;
      $('guild-proof-count').textContent=proof.progress+' / '+proof.target+' 戦';
      $('guild-proof-items').textContent='薬草'+proof.items.herb+'個・釣り餌'+proof.items.bait+'個・帰還の巻物'+proof.items.scroll+'枚';
      $('guild-get-proof').disabled=locked || proof.claimed || proof.progress<proof.target;
      $('guild-get-proof').textContent=proof.claimed?'本日分は受取済み':'補給品を受け取る';
    }
    const aid=day?.starterBait;
    const needsBait=view?.balance===0 && view.fishing?.bait===0 && !view.fishing?.fish?.length;
    $('guild-bait-aid').hidden=!aid || !(aid.available || aid.claimed && needsBait);
    if(aid) {
      $('guild-get-bait').textContent=aid.claimed?'本日分は配布済み':'餌を'+aid.quantity+'個受け取る';
      $('guild-get-bait').disabled=locked || !aid.available;
    }
    if(!day)return;
    for(const [id,def] of Object.entries(quests)) {
      const row=cards[id],q=day.quests[id];
      const ready=q.progress>=q.target;
      row.querySelector('[data-goal]').textContent=def.goal(q.target);
      const meter=row.querySelector('progress');
      meter.max=q.target;meter.value=q.progress;
      row.querySelector('[data-progress]').textContent=q.progress+' / '+q.target+' '+def.unit;
      row.querySelector('[data-budget]').textContent='今日の'+def.supply+'代を最大'+formatAnjuPay(q.reward)+'まで補助';
      const label=q.claimed?'本日分は受取済み':q.payable>0?formatAnjuPay(q.payable)+'を受け取る':'購入費の記録待ち';
      const button=row.querySelector('[data-claim]');
      button.textContent=label;button.setAttribute('aria-label',def.name+'　'+label);
      button.disabled=locked || q.claimed || !ready || q.payable<=0;
      row.dataset.complete=String(q.claimed);
      row.querySelector('[data-terms]').textContent=q.claimed?'':q.payable===0?'道具屋で'+def.supply+'を買うと、購入費が受取額に反映されます。':
        ready && q.payable<q.reward?'今日の受け取りは1回です。先に'+def.supply+'を買い足すと受取額が増えます。':'';
    }
  }

  function paintStorage(locked) {
    const storage=view?.guildStorage;
    const expand=$('guild-expand');
    const cost=storage?.nextCost;
    const used=storage?.used ?? storage?.gear.length;
    const full=storage && used>=storage.capacity;
    if(quote && (!storage || quote.owner!==view.ownerUid || quote.cost!==cost))quote=null;
    $('guild-capacity').textContent=storage?used+' / '+storage.capacity+' 枠':'—';
    const max=storage && cost==null;
    expand.textContent=max?'最大の'+storage.capacity+'枠です':cost==null?'倉庫を1枠増やす':
      (storage.capacity+1)+'枠に拡張　'+formatAnjuPay(cost);
    expand.disabled=locked || cost==null || view.balance<cost;
    expand.hidden=Boolean(quote);expand.setAttribute('aria-expanded',String(Boolean(quote)));
    $('guild-expand-review').hidden=!quote;
    if(quote) {
      $('guild-expand-question').textContent=formatAnjuPay(cost)+'を支払い、倉庫を'+storage.capacity+'枠から'+(storage.capacity+1)+'枠に増やしますか？';
      $('guild-expand-confirm').disabled=expand.disabled;
    }
    for(const carried of [false,true]) {
      const list=$(carried?'guild-carried':'guild-stored'),rows=[];
      const items=storage?(carried?view.gear:storage.gear):[];
      for(const item of items) {
        const equipped=carried && Object.values(view.equipped).includes(item.id);
        const label=carried?(full?'倉庫が満杯':equipped?'装備を外して預ける':'預ける'):'引き出す';
        const action=carried?'depositGear':'withdrawGear';
        const row=gearCard(item,label,()=>trade({action,itemId:item.id}));
        row.disabled=locked || Boolean(carried && full);
        rows.push(row);
      }
      const accessories=storage && (carried?view.accessories:storage.accessories);
      for(const design of Object.values(ACCESSORIES)) {
        const count=accessories?.[design.id];
        if(!count)continue;
        const worn=carried && view.equippedAccessories?.includes(design.id);
        const label=carried?(full?'倉庫が満杯':worn && count===1?'外して預ける':'1個預ける'):'1個引き出す';
        rows.push(accessoryCard(design,{count,worn,label,small:townPool(view.fishing?.speciesGuide),disabled:locked || Boolean(carried && full),
          activate:()=>trade({action:carried?'depositAccessory':'withdrawAccessory',accessoryId:design.id})}));
      }
      if(rows.length)list.replaceChildren(...rows);
      else list.textContent=!storage?'装備を確認中…':carried?'持ち歩いている装備はありません。':'倉庫は空です。';
    }
  }
  function render(snapshot,locked) {
    view=snapshot;
    $('guild-daily').hidden=tab!=='daily';$('guild-storage').hidden=tab!=='storage';
    $('guild-blessings').hidden=tab!=='blessings';$('guild-companions').hidden=tab!=='companions';
    $('guild-grade').hidden=tab!=='grade';$('guild-tackle').hidden=tab!=='tackle';
    $('guild-pay-wallet').hidden=tab!=='daily' && tab!=='storage';
    for(const b of tabs)b.setAttribute('aria-pressed',String(b.dataset.guildTab===tab));
    if(tab==='daily')paintDaily(locked);
    else if(tab==='grade')grade.render(snapshot,locked);
    else if(tab==='blessings')blessings.render(snapshot,locked);
    else if(tab==='tackle')tackle.render(snapshot,locked);
    else if(tab==='companions')journal.render(snapshot,locked);
    else paintStorage(locked);
  }
  return {
    open(){tab='daily';quote=null;blessings.reset();tackle.reset();grade.reset();journal.open();},
    readAction:()=>tab==='storage'?'guildStorage':'guild',
    showingJournal:()=>tab==='companions',
    receive,render,invalidateRewards:blessings.invalidateRewards,
  };
}
