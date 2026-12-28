import {syncTownClock,townNow} from './town-time.mjs?v=town-seasons-v1';
import {setMonsterArt} from './monster-art.mjs?v=ink-v1';
import {formatAnjuPay} from '../anju-pay-format.mjs';
import {GEAR_CATALOG} from './gear-catalog.mjs?v=quest-cavern-1';
import {createFishJournal,fishImage,fishUnlockName,lengthText} from './fish-journal.mjs?v=quest-cavern-1';
import {ACCESSORIES,campfireBatchLimit} from './accessories.mjs?v=campfire-batch-v2';
import {accessoryCard,createAccessoryGuide} from './accessory-ui.mjs?v=leviathan-v1';
import {createSkewerCooking} from './campfire-skewer.mjs?v=quest-cavern-1';
import {isGoldenWater} from './river-event.mjs';
import {createRiverFishing} from './river-fishing.mjs?v=quest-cavern-1';
import {createRiverKit} from './river-kit.mjs?v=angler-v1';
import {BAITS} from './tackle.mjs?v=angler-v1';
import {townPool} from './town-fishing-rules.mjs';
import {createTownLakeMarket} from './town-lake-market.mjs';
export {lengthText};

const $=id=>document.getElementById(id);
export const fishLabel=fish=>(fish.golden?'金鱗の':'')+fish.name;
const missed={
  early:'早すぎた！ ウキが沈むまで待とう。',
  rapid:'連打で逃げた！ 一度だけ引こう。',
  late:'魚に逃げられた。',
  spam:'連打で糸が切れた。落ち着いて長押ししよう。',
  snap:'糸が切れた！ 魚が走ったら指を離そう。',
  timeout:'時間切れで魚に逃げられた。',
  abandon:'巻き取りをやめたので魚が逃げた。'
};
const DOUBLE_PULL_MS=220;
const lakeHeal={R:6,SR:12,SSR:24,LR:40};
const lakeBasket=fishing=>(fishing?.lakeFish || []).filter(item=>item.location==='bag' && item.origin==='lake-v2');

function anglerProgress(state) {
  if(!state)return {max:1,value:0,text:''};
  const fraction=state.carryDen>0?state.carryNum/state.carryDen:(state.xpRemainder ?? 0)/100;
  const mastery=state.xp+fraction,start=state.levelStartXp ?? 0;
  if(state.nextLevelXp==null) {
    const total=state.schemaVersion===2?state.lifetimeCatches.toLocaleString('ja-JP')+'匹':mastery.toLocaleString('ja-JP')+' 釣りEXP';
    return {max:1,value:1,text:'最高レベル・累計 '+total};
  }
  // Keep the exact fraction for the meter. Do not display zero before a level-up.
  const left=state.nextLevelXp-mastery;
  const remaining=left<.01?'0.01未満':left.toLocaleString('ja-JP',{maximumFractionDigits:2});
  return {max:state.nextLevelXp-start,value:mastery-start,text:'次のレベルまで '+remaining+' 釣りEXP'};
}

export function createFishing({trade,locked,audio,waterAtShore}) {
  const dialog=$('fishing-dialog'), scene=$('river-scene'), hookButton=$('river-hook');
  const result=$('catch-result'), milestonePanel=$('catch-journal'), comparison=$('catch-sizes');
  let state=null, prices=null, balance=0, receivedAt=0, timer, owner=null;
  let audibleCastId=null, pendingPull=null, attempt=null, earlyPress=null;
  let seaDragon=null, challengeReady=false;
  const encounterPanel=$('leviathan-offer');
  for(const [id,command] of [['leviathan-release','release'],['leviathan-challenge','challenge']]) {
    $(id).addEventListener('click',()=>{
      if(seaDragon?.phase==='offer' && !locked())
        trade({action:'leviathanAction',encounterId:seaDragon.id,revision:seaDragon.revision,command});
    });
  }
  dialog.addEventListener('cancel',event=>{if(seaDragon?.phase==='offer')event.preventDefault();});
  let saleQuote=null;
  const lakeMarket=createTownLakeMarket({trade,locked,basketRow,lengthText,heal:lakeHeal});
  const journal=createFishJournal(dialog,trade,locked);
  const updateAccessoryGuide=createAccessoryGuide();
  const renderSkewer=createSkewerCooking(trade);
  let equippedAccessories=[];
  let guide=[],cookingTiers=[],small=false;
  const hints=Array.from(document.querySelectorAll('[data-town-hint]'),node=>[node,node.textContent]);
  function switchGuide(next) {
    guide=next;
    const isTown=townPool(guide);
    if(small===isTown)return;
    small=isTown;
    for(const [node,original] of hints)node.textContent=small?node.dataset.townHint:original;
    for(const node of document.querySelectorAll('[data-pool]'))node.hidden=(node.dataset.pool==='town')!==small;
  }
  let inTown=false,notice=null;
  const serverTime=()=>Number.isFinite(state?.serverNow)?state.serverNow+performance.now()-receivedAt:Date.now();
  const kit=createRiverKit(dialog,paint);
  let baitChoice=null;
  const river=createRiverFishing({dialog,scene,fishLabel,refresh:paint,serverTime,audio,
    castLine:spot=>{
      if(!dialog.open||locked()||state?.cast||!baitChoice?.available||baitChoice.open)return false;
      const order={action:'castLine',spot};
      if(state.tackle)order.rod=state.tackle.rod;
      if(baitChoice.key)order.specialBait=baitChoice.key;
      if(!trade(order))return false;
      audio.stop();void audio.prepare();return true;
    },
    land:order=>{
      if(locked()||!state?.cast?.fight||state.cast.id!==order.castId)return false;
      if(!trade({action:'landFish',...order}))return false;
      if(!order.abandon && dialog.open && !document.hidden)audibleCastId=order.castId;
      return true;
    },
    hook:pull
  });
  function showCharge(key,accessoryId,count=0) {
    const row=$('river-'+key);
    row.hidden=!equippedAccessories.includes(accessoryId);
    if(row.hidden)return;
    const meter=row.querySelector('meter'),full=count>=meter.max;
    const active=state.cast?.blessing===key;
    const queued=key==='abyss' && equippedAccessories.includes('sea-crown') && state.crownCount>=20;
    const label=active?'発動中':!full?count+' / '+meter.max:queued?'待機中':'次の魚';
    row.dataset.ready=String(full);
    row.querySelector('b').textContent=label;
    meter.value=count;
    meter.setAttribute('aria-valuetext',full?label:'あと'+(meter.max-count)+'匹');
  }
  function showResult(event,previousLevel,reason=event.reason) {
    const {fish,journalMilestone}=event, image=$('catch-image');
    image.hidden=!fish;
    if(fish)image.src=fishImage(fish.speciesId);
    $('catch-title').textContent=fish?fishLabel(fish)+'　'+lengthText(fish.lengthMm):missed[reason] || '魚に逃げられた。';
    const gear=GEAR_CATALOG[event.gearId];
    $('catch-reward').textContent=gear?'釣り限定装備「'+gear.name+'」も入手！':fish?'魚籠に入れた。道具屋の買取額 '+formatAnjuPay(fish.price):'この一投の餌を1個使いました。';
    if(event.xpGained!=null)$('catch-reward').textContent+=(state.schemaVersion===2?'　川EXP ＋':'　釣りEXP ＋')+event.xpGained.toLocaleString('ja-JP');
    const caught=fish && state.fish.find(item=>item.id===fish.id);
    if(fish?.reserved)$('catch-reward').textContent+='　魚拓の留め針で大物を取り置きしました。';
    const bonuses=[];
    if(event.blessing==='crown')bonuses.push('海王の祝福で金鱗・サイズ上位10%！');
    if(event.blessing==='abyss')bonuses.push('深淵の宝玉でサイズ上位10%！');
    if(event.baitBonus)bonuses.push('豊漁の耳飾りで通常餌 ＋'+event.baitBonus+'個');
    $('catch-relics').hidden=!bonuses.length;
    $('catch-relics').textContent=bonuses.join('　');
    const accessory=ACCESSORIES[event.accessoryId];
    $('catch-accessory').hidden=!accessory;
    $('catch-accessory-item').replaceChildren(...(accessory?[accessoryCard(accessory)]:[]));
    $('catch-cooking').hidden=!caught?.cookRank;
    $('catch-cooking').textContent=caught?.cookRank?'焚き火で焼くと '+caught.cookRank+' 焼き魚（HP＋'+caught.cookHp+'）':'';
    const newlyAvailable=entry=>entry.level>previousLevel && entry.level<=state.level;
    const unlocked=guide.filter(newlyAvailable).map(fishUnlockName);
    $('catch-unlock').hidden=!unlocked.length;
    $('catch-unlock').textContent=unlocked.length?'Lv.'+state.level+'　'+unlocked.join('・')+'が釣れるようになった！':'';

    const first=journalMilestone?.type==='first', record=journalMilestone?.type==='record';
    milestonePanel.hidden=!first && !record;
    comparison.hidden=!record;
    if(first || record)$('catch-journal-title').textContent=first?'図鑑に初登録！':'最大サイズ更新！';
    if(record) {
      comparison.querySelector('[data-previous-size]').textContent=lengthText(journalMilestone.previousLengthMm);
      comparison.querySelector('[data-current-size]').textContent=lengthText(fish.lengthMm);
    }
    result.hidden=false;
  }
  function receive(view,command) {
    const next=view.fishing;
    if(!next)return;
    seaDragon=view.leviathan?.encounter ?? null;
    inTown=!view.run && !seaDragon && !next.lake?.away;
    challengeReady=Boolean(view.equipped?.weapon && view.equipped?.shield && view.adventure?.hp>0);
    if(seaDragon?.phase==='offer') {
      const loss=view.leviathan.lossCount;
      $('leviathan-risk').textContent='現在HP '+view.adventure.hp+'。敗北すると、携行中の通常装備 '+loss+'点を失います。'+
        (challengeReady?'':'挑むには剣と盾の装備が必要です。');
    }
    saleQuote=null;
    lakeMarket.clear();
    const previousLevel=view.ownerUid===owner?state?.level:undefined;
    const settled=command?.action==='reelLine' || command?.action==='landFish';
    const ownReel=audibleCastId!==null && settled && command.castId===audibleCastId && view.ownerUid===owner;
    if(view.ownerUid!==owner || next.cast?.id!==state?.cast?.id)pendingPull=earlyPress=null;
    if(view.ownerUid!==owner){
      cancelFishingSound();river.reset();kit.reset();
      if(notice)notice.hidden=true;
      switchGuide([]);cookingTiers=[];
    }
    if(next.migrated && next.schemaVersion===2 && (view.ownerUid!==owner || !state?.migrated)){
      if(!notice){
        notice=document.createElement('p');notice.className='quest-rule';notice.setAttribute('role','status');
        $('next-fish').before(notice);
        dialog.addEventListener('close',()=>{notice.hidden=true;});
      }
      const {value,max}=anglerProgress(next);
      notice.hidden=false;
      notice.textContent='釣り Lv.'+next.level+'（'+Math.floor(value*100/max)+'%）と累計 '+next.lifetimeCatches.toLocaleString('ja-JP')+'匹を引き継ぎました。';
    }
    const spent=settled && view.ownerUid===owner && state?.cast?.id===command.castId && state.cast?.specialBait;
    if(view.ownerUid!==owner || next.cast?.id!==audibleCastId)audibleCastId=null;
    if(view.ownerUid!==owner || next.cast || command?.action==='castLine')result.hidden=true;
    owner=view.ownerUid;
    equippedAccessories=view.equippedAccessories ?? [];
    if(next.speciesGuide)switchGuide(next.speciesGuide);
    const lakeNotice=$('town-lake-closed');
    if(lakeNotice)lakeNotice.hidden=!small || next.lakeAccess==='open';
    if(next.cookingTiers && next.cookingTiers!==cookingTiers) {
      cookingTiers=next.cookingTiers;
      $('cooking-fish-guide').textContent='焚き火で焼いた魚の回復量は、魚種の解放レベルで決まります。'+cookingTiers.map(tier=>
        'Lv.'+tier.level+'～ '+tier.rank+'（HP＋'+tier.healHp+'）').join('、')+'。';
      $('cooking-fish-guide').hidden=false;
    }
    state=next;prices=view.prices;balance=view.balance;receivedAt=performance.now();
    syncTownClock(state?.serverNow);
    const reason=attempt && command?.castId===attempt.castId ? attempt.reason : undefined;
    if(!command || next.cast?.fight || attempt?.castId!==next.cast?.id)attempt=null;
    if(settled && !next.cast && ['catch','miss'].includes(view.event?.type)) {
      showResult(view.event,previousLevel,reason);
      if(spent && !state.tackle?.bait?.[spent])$('catch-reward').textContent+='　'+BAITS[spent].name+'を使い切った。通常の餌に戻ります。';
      river.present(view.event);
      if(ownReel && dialog.open && !document.hidden)void audio.play(view.event,reason);
    } else if(seaDragon?.phase==='offer' && result.hidden) {
      const fish=next.fish.find(item=>item.id===seaDragon.id);
      if(fish)showResult({fish},next.level);
    }
    journal.receive(view,guide);
    updateAccessoryGuide(view);
    showCharge('crown','sea-crown',next.crownCount);
    showCharge('abyss','abyss-orb',next.abyssCount);
    $('river-relics').hidden=seaDragon?.phase==='offer' ||
      ($('river-crown').hidden && $('river-abyss').hidden && $('river-target').hidden);
    const upcoming=guide.find(fish=>fish.level>next.level), nextHint=$('next-fish');
    nextHint.hidden=!guide.length;
    if(guide.length) {
      if(small)nextHint.textContent='街の川はメダカ・ハゼ・黄金メダカの3種。焚き火で焼いてHPを回復できます。'+
        (upcoming?'大水域ではLv.'+upcoming.level+'から'+fishUnlockName(upcoming)+'が狙えます。':'');
      else nextHint.textContent=upcoming?'Lv.'+upcoming.level+'で'+fishUnlockName(upcoming)+'が釣れるようになります。':
        (next.lakeGuide?.length?'川で':'')+'全'+guide.filter(f=>f.speciesId!=='gold-minnow').length+'種の魚が釣れます。';
    }
    document.querySelectorAll('[data-bait]').forEach(el=>el.textContent=String(next.bait));
  }
  function pull(event) {
    const cast=state?.cast,now=serverTime();
    if(!dialog.open || !cast || cast.fight || locked() || attempt?.castId===cast.id || now>=cast.endsAt)return;
    // Pulling with the fish always misses, even if an early tap reaches the server after the bite.
    if(now<cast.biteAt || scene.dataset.phase==='waiting' || (event?.detail && earlyPress===cast.id)){
      reel(cast.direction,'early');return;
    }
    if(pendingPull){
      if(now<pendingPull.until)reel(cast.direction,'rapid');
      else paint();
      return;
    }
    void audio.prepare();
    void audio.pull();
    // Only one order per cast. Never hold a valid pull past the bite window.
    pendingPull={until:Math.min(now+DOUBLE_PULL_MS,cast.endsAt)};
    paint();
  }
  function reel(direction,reason) {
    if(!dialog.open || !state?.cast || state.cast.fight || locked() || attempt?.castId===state.cast.id)return false;
    const castId=state.cast.id;
    pendingPull=null;
    attempt={castId,reason};
    if(!trade({action:'reelLine',castId,direction})){attempt=null;return false;}
    if(!document.hidden)audibleCastId=castId;
    return true;
  }
  function paint() {
    clearTimeout(timer);
    if(!dialog.open)return;
    journal.whenVisible();
    const cast=state?.cast, now=serverTime(), sceneNow=townNow();
    const phase=!cast?'idle':cast.fight?'fight':now<cast.biteAt?'waiting':now<cast.endsAt?'bite':'ended';
    const cool=state && !cast && state.nextCastAt>now;
    const correct=cast?.direction==='left'?'right':'left';
    if(pendingPull && now>=pendingPull.until && reel(correct))return;
    const hasOffer=seaDragon?.phase==='offer';
    const ready=Boolean(cast && !locked() && attempt?.castId!==cast.id && !hasOffer);
    if(hasOffer && !scene.querySelector('.river-dragon')){
      const dragon=new Image();
      dragon.alt='';dragon.className='river-dragon';
      setMonsterArt(dragon,'leviathan');
      scene.append(dragon);
    }
    encounterPanel.hidden=!hasOffer;
    dialog.querySelector('.close').disabled=hasOffer;
    $('leviathan-release').disabled=locked() || !hasOffer;
    $('leviathan-challenge').disabled=locked() || !hasOffer || !challengeReady;
    scene.dataset.phase=hasOffer?'leviathan':phase;scene.dataset.run=cast?.direction || '';
    const golden=Boolean(state && !hasOffer && (cast?cast.goldenWater:isGoldenWater(waterAtShore(),now)));
    scene.dataset.golden=String(golden);
    $('golden-fishing-spot').hidden=!golden;
    $('angler-level').textContent=state?.level ?? '—';
    $('angler-cap').textContent=state?.maxLevel ? ' / '+state.maxLevel : '';
    const meter=$('angler-meter'), progress=$('angler-progress-text');
    const {max,value,text}=anglerProgress(state);
    meter.max=max;meter.value=value;progress.textContent=text;
    meter.setAttribute('aria-valuetext',progress.textContent);
    const lake=lakeBasket(state),lakeCount=lake.length;
    const occupied=(state?.fish.length ?? 0)+lakeCount;
    $('cast-line').hidden=Boolean(cast || hasOffer);
    baitChoice=kit.paint(state,locked() || Boolean(cast) || hasOffer,small);
    $('cast-line').disabled=locked() || !state || !baitChoice.available || baitChoice.open || cool || occupied>=state.capacity;
    $('rod-controls').hidden=!cast || Boolean(cast.fight);
    let prompt='ウキが沈んだら、一度だけ竿を引こう。';
    if(!state)prompt='釣りの記録を読み込み中…';
    else if(phase==='waiting')prompt='「！」が出るまで待とう。早押し・連打は失敗！';
    else if(phase==='ended')prompt='当たりの時間が過ぎた。';
    else if(cool)prompt='水面が静まるのを待とう。';
    else if(occupied>=state.capacity)prompt='魚籠がいっぱい。焚き火で魚を焼くか、道具屋で売ろう。';
    else if(!baitChoice.available)prompt=baitChoice.hasAlternative?
      '上の「餌」から特殊餌を選ぼう。':'餌を使い切った。東の道具屋で買おう。';
    // The river's read-only creel shares the capacity. Keep the original lists
    // separate for transactions, recipes and the different currencies.
    const display=lakeCount?{...state,fish:[...state.fish,...lake]}:state;
    river.sync({state:display,now,sceneNow,phase,hasOffer,golden,baitChoice,equippedAccessories,promptText:prompt,pulling:Boolean(pendingPull),ready,small});
    $('rod-prompt').hidden=hasOffer;
    $('fish-basket-note').textContent=state?'魚籠 '+occupied+'匹'+(lakeCount?'（湖 '+lakeCount+'匹）':'')+
      (state.best?'　自己記録 '+lengthText(state.best.lengthMm):''):'';
    let nextPaint=state && !cast && !hasOffer?(Math.floor(now/60000)+1)*60000:Infinity;
    if(ready && !cast.fight) {
      if(now>=cast.endsAt+250){reel('timeout');return;}
      const next=phase==='waiting'?cast.biteAt:phase==='bite'?cast.endsAt:cast.endsAt+250;
      nextPaint=Math.min(nextPaint,next,pendingPull?.until ?? Infinity);
    } else if(cool)nextPaint=Math.min(nextPaint,state.nextCastAt);
    // Town scenery can change on the hour, even during a server-timed cast.
    const untilHour=3600000-sceneNow%3600000;
    timer=setTimeout(paint,Math.max(1,Math.min(nextPaint-now,untilHour)+1));
  }
  function basketRow(fish,description,buttonText,disabled,action) {
    const row=document.createElement('div');row.className='fish-sale';
    const img=document.createElement('img');img.src=fishImage(fish.speciesId,fish.species);img.alt='';
    const label=document.createElement('span');label.textContent=fishLabel(fish);
    const detail=document.createElement('small');detail.textContent=description;label.append(detail);
    const button=document.createElement('button');button.type='button';button.className='item-button';button.disabled=disabled;
    button.textContent=buttonText;button.setAttribute('aria-label',fishLabel(fish)+' '+lengthText(fish.lengthMm)+' '+buttonText);
    button.addEventListener('click',action);
    row.append(img,label,button);return row;
  }
  function meals(list,disabled,missingHp) {
    list.replaceChildren();
    const owned=cookingTiers.filter(tier=>state?.meals?.[tier.rank]>0);
    if(!owned.length)list.textContent=state?'川辺の焚き火で魚を焼くと、ここに入ります。':'焼き魚を確認中…';
    for(const {rank,healHp} of owned) {
      const row=document.createElement('div');row.className='meal-row';row.dataset.meal=rank;
      const badge=document.createElement('b');badge.className='gear-rank';badge.dataset.rank=rank;badge.textContent=rank;
      const label=document.createElement('div');label.textContent='焼き魚 ×'+state.meals[rank];
      const detail=document.createElement('small');detail.textContent='HPを最大'+healHp+'回復';label.append(detail);
      const button=document.createElement('button');button.type='button';button.className='item-button';
      button.disabled=disabled || missingHp<=0;button.textContent=missingHp<=0?'HP満タン':'食べる';
      button.setAttribute('aria-label',rank+'の焼き魚を食べる（HP＋'+Math.min(missingHp,healHp)+'）');
      button.addEventListener('click',()=>trade({action:'eatMeal',rank}));
      row.append(badge,label,button);list.append(row);
    }
    if(list.id==='fish-meals' && inTown) {
      const healing=lakeBasket(state).filter(f=>lakeHeal[f.healingRank]>0);
      if(healing.length){
        const title=document.createElement('h3');title.className='bag-gear-title';
        const unavailable=state.lakeAccess!=='open';
        title.textContent='湖の回復魚'+(unavailable?'（湖の公開中に利用できます）':'');list.append(title);
        for(const fish of healing){
          const hp=lakeHeal[fish.healingRank];
          const detail=lengthText(fish.lengthMm)+' ・ HPを最大'+hp+'回復';
          const row=basketRow(fish,detail,missingHp<=0?'HP満タン':'食べる',disabled || unavailable || missingHp<=0 || fish.reserved,
            ()=>trade({action:'eatFish',fishId:fish.id}));
          row.dataset.lakeMeal=fish.id;list.append(row);
        }
      }
    }
    return owned.length>0;
  }
  function campfire(disabled,missingHp) {
    renderSkewer(state?.fish ?? [],campfireBatchLimit(equippedAccessories),disabled);
    $('campfire-meal-section').hidden=!meals($('campfire-meals'),disabled,missingHp);
    const list=$('campfire-fish');list.replaceChildren();
    if(!state?.fish.length)list.textContent=!state?'魚籠を確認中…':
      lakeBasket(state).length?'湖の魚は水鏡の大水域の焚き火で焼けます。':'魚籠は空です。すぐそばの川で魚を釣ってみよう。';
    for(const fish of state?.fish || []) {
      const detail=lengthText(fish.lengthMm)+' ・ 買取 '+formatAnjuPay(fish.price);
      const buttonText=fish.reserved?'取り置きを解除':'焼く';
      const row=basketRow(fish,detail,buttonText,disabled || !fish.cookRank,()=>{
        if(fish.reserved)trade({action:'setFishReserved',fishId:fish.id,reserved:false});
        else trade({action:'cookFish',fishId:fish.id});
      });
      const outcome=document.createElement('small');outcome.className='cook-yield';
      outcome.textContent=fish.cookRank?'焼き上がり　'+fish.cookRank+' ・ HP＋'+fish.cookHp:'焼き上がりを確認中…';
      row.querySelector('span').append(outcome);
      row.dataset.cookFish=fish.id;list.append(row);
    }
  }
  function batchQuote() {
    const fish=(state?.fish || []).filter(item=>!item.reserved);
    return {fishIds:fish.map(item=>item.id),price:fish.reduce((sum,item)=>sum+item.price,0)};
  }
  function renderFishSale(disabled) {
    const open=$('fish-bulk-open'),review=$('fish-bulk-review');
    const quote=saleQuote || batchQuote(),count=quote.fishIds.length;
    $('fish-bulk').hidden=!state?.fish.length;
    open.textContent=count?(lakeBasket(state).length?'川の魚 ':'')+count+'匹をまとめて売る　'+formatAnjuPay(quote.price):'すべて取り置き中';
    open.disabled=disabled || !count;
    open.hidden=Boolean(saleQuote);
    open.setAttribute('aria-expanded',String(Boolean(saleQuote)));
    review.hidden=!saleQuote;
    if(saleQuote) {
      $('fish-bulk-question').textContent=count+'匹を合計'+formatAnjuPay(quote.price)+'で売りますか？';
      $('fish-bulk-confirm').disabled=disabled;
    }
  }
  $('fish-bulk-open').addEventListener('click',()=>{
    const quote=batchQuote();
    if(locked() || !quote.fishIds.length)return;
    saleQuote=quote;renderFishSale(false);$('fish-bulk-cancel').focus();
  });
  $('fish-bulk-cancel').addEventListener('click',()=>{
    saleQuote=null;renderFishSale(locked());$('fish-bulk-open').focus();
  });
  $('fish-bulk-confirm').addEventListener('click',()=>{
    if(!saleQuote || locked())return;
    const {fishIds,price}=saleQuote;saleQuote=null;
    trade({action:'sellFishBatch',fishIds,expectedPrice:price});
  });
  $('shop-dialog').addEventListener('close',()=>{saleQuote=null;lakeMarket.clear();});
  function market(disabled) {
    const offers=[
      [$('buy-bait'),1,prices?.baitUnit],
      [$('buy-bait-pack'),prices?.baitPack,prices?.bait],
      [$('buy-bait-bulk'),prices?.baitBulkPack,prices?.baitBulk],
    ];
    for(const [button,quantity,price] of offers) {
      if(!button)continue;
      button.disabled=disabled || !state || !price || balance<price || !Number.isSafeInteger(state.bait+quantity);
      if(price)button.textContent=quantity+'個　'+formatAnjuPay(price);
      button.onclick=()=>trade({action:'buyBait',quantity,expectedCost:price});
    }
    renderFishSale(disabled);
    const list=$('fish-market');list.replaceChildren();
    const lake=lakeBasket(state);
    const offersPay=lakeMarket.render(state,lake,disabled||!inTown);
    if(!state?.fish.length && !lake.length && !offersPay){list.textContent=state?'魚籠は空です。街の川で釣った魚を買い取ります。':'魚籠を確認中…';return;}
    for(const fish of state.fish) {
      const detail=lengthText(fish.lengthMm)+(fish.cookRank?' ・ 焼くと '+fish.cookRank+'（HP＋'+fish.cookHp+'）':'');
      const row=basketRow(fish,detail,formatAnjuPay(fish.price)+'で売る',disabled || fish.reserved,
        ()=>trade({action:'sellFish',fishId:fish.id,expectedPrice:fish.price}));
      const label=document.createElement('label'),keep=document.createElement('input');
      label.className='fish-reserve';keep.type='checkbox';keep.checked=Boolean(fish.reserved);keep.disabled=disabled;
      keep.setAttribute('aria-label',fishLabel(fish)+' '+lengthText(fish.lengthMm)+'を取り置き');
      keep.addEventListener('change',()=>trade({action:'setFishReserved',fishId:fish.id,reserved:keep.checked}));
      label.append(keep,'取り置き');row.querySelector('span').append(label);
      row.dataset.fish=fish.id;list.append(row);
    }
    // Old servers provide no Pay quote. Keep their G-only action intact.
    if(lake.length&&!offersPay){
      const title=document.createElement('h3');title.className='bag-gear-title';
      const unavailable=state.lakeAccess!=='open';
      title.textContent='水鏡の大水域　所持 '+state.lake.coins.toLocaleString('ja-JP')+' G'+(unavailable?'（湖の公開中に売却できます）':'');
      list.append(title);
      for(const fish of lake){
        const heal=lakeHeal[fish.healingRank];
        const row=basketRow(fish,lengthText(fish.lengthMm)+(heal?' ・ HP＋'+heal:''),
          fish.price.toLocaleString('ja-JP')+' Gで売る',disabled || unavailable || !inTown || fish.reserved,
          ()=>trade({action:'sellLakeFish',fishIds:[fish.id],expectedPrice:fish.price}));
        row.dataset.lakeFish=fish.id;list.append(row);
      }
    }
  }
  // A press begun before the cue stays early if the pointer is released after it.
  // Commit on click so scrolling the river on touch screens never spends a pull.
  dialog.addEventListener('pointerdown',()=>{
    earlyPress=scene.dataset.phase==='waiting'?state?.cast?.id:null;
  });
  window.addEventListener('keydown',e=>{
    if(!dialog.open || e.altKey || e.ctrlKey || e.metaKey || !['Enter',' '].includes(e.key))return;
    if(e.repeat){e.preventDefault();return;}
    // Hiding the cast button can leave keyboard focus on the document.
    if(hookButton.disabled || ![hookButton,dialog,document.body].includes(e.target))return;
    e.preventDefault();pull();
  });
  function cancelFishingSound(){audibleCastId=null;audio.stop();}
  dialog.addEventListener('close',()=>{clearTimeout(timer);pendingPull=earlyPress=null;cancelFishingSound();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelFishingSound();});
  return {receive,paint,market,meals,campfire,serverTime};
}
