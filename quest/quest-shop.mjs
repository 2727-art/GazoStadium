import {formatAnjuPay} from '../anju-pay-format.mjs';
import {gradeAt,MAX_GRADE} from './grades.mjs?v=grades-v1';
import {isHpInPeril} from './health-state.mjs';
import {adventureProgress,maxHp,canUseQuestItem,herbRecovery,canRecall,getFishingWater} from './game-core.mjs?v=quest-cavern-1';
import {renderBagAccessories} from './accessory-ui.mjs?v=leviathan-v1';
import {createForge,displayGear,renderBagGear} from './forge.mjs?v=quest-cavern-1';
import {createFishing,fishLabel} from './fishing.mjs?v=quest-cavern-1';
import {lakeSaleNotice} from './town-lake-market.mjs';
import {createGuild} from './guild.mjs?v=quest-cavern-1';
import {RODS,BAITS,BAIT_PACK,UPGRADES} from './tackle.mjs?v=angler-v1';
import {createTownShrines} from './town-shrines.mjs?v=komorebi-shrines-v1';
import {requestActionView} from './action-reply.mjs?v=wardrobe-v1';
import {createShopOrders} from './shop-orders.mjs?v=dungeon-walk-events-v1';
import {createFacilityCache,confirmedFacilityView} from './facility-cache.mjs?v=facility-refresh-v1';
import {GEAR_CATALOG} from './gear-catalog.mjs?v=quest-cavern-1';

const $=id=>document.getElementById(id);
const items={
  herb:{name:'薬草',description:'HPを最大10回復。'},
  highHerb:{name:'上薬草',description:'HPを最大30回復。'},
  antidote:{name:'毒消し草',description:'戦闘中に毒・猛毒を治し、そのターンは防御して毒も防ぐ。'},
  scroll:{name:'帰還の巻物',description:'装備を持ち帰り、街へ帰還。'},
};
const definitive=new Set(['invalid-argument','failed-precondition','already-exists','out-of-range']);
function itemRow(id,mode) {
  const row=document.createElement('div');
  row.className='item-row';
  row.innerHTML='<img alt=""><div><h3></h3><p class="item-description"></p><small>所持 <b data-count></b> 個</small></div><button class="item-button" type="button" disabled></button>';
  row.querySelector('img').src='./assets/items/'+id+'.png';
  row.querySelector('h3').textContent=items[id].name;
  row.querySelector('p').textContent=items[id].description;
  row.querySelector('[data-count]').dataset.count=id;
  row.querySelector('button').dataset[mode]=id;
  return row;
}

export function createQuestShop({game,assets,openDialog,legacyInfo,onSnapshot,onProblem,renderBattle,takeWalk,onBagChoice,fishingAudio,updateShrines,statueArt}) {
  let view=null,busy=false,failed=false,note='',pending=null;
  let activeWalk=null;
  const orders=createShopOrders();
  const facilityCache=createFacilityCache();
  const changes=typeof BroadcastChannel==='function'?new BroadcastChannel('hariai-quest-inventory'):null;
  changes?.addEventListener('message',({data})=>{
    if(view && data?.uid===view.ownerUid && Number.isSafeInteger(data.sequence) && data.sequence>view.sequence) {
      facilityCache.invalidate();
      if(!document.hidden && journalOpen() && !failed)void refreshDetails();
    }
  });
  const ordinaryFacility=()=>document.querySelector('#harbor-dialog[open], #my-tabby-dialog[open], #shop-dialog[open], #forge-dialog[open], #inn-dialog[open], #fishing-dialog[open], #campfire-dialog[open], #bag-dialog[open], #wardrobe-dialog[open]');
  function resumeFacility() {
    facilityCache.invalidate();
    const needsRecovery=failed && (!view || pending?.data.command?.type==='walk');
    if(!document.hidden && journalOpen() && !failed)void refreshDetails();
    else if(!document.hidden && (ordinaryFacility() || needsRecovery))void refresh();
  }
  window.addEventListener('offline',facilityCache.invalidate);
  window.addEventListener('online',resumeFacility);
  window.addEventListener('pageshow',event=>{if(event.persisted)resumeFacility();});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)facilityCache.invalidate();else resumeFacility();
  });
  let saleRefreshTimer;
  const forgeDialog=$('forge-dialog');
  forgeDialog.addEventListener('close',()=>clearTimeout(saleRefreshTimer));
  function refreshAtSaleReset() {
    clearTimeout(saleRefreshTimer);
    const sale=view?.gearSale;
    if(failed || !forgeDialog.open || !sale || sale.remaining===sale.limit)return;
    const delay=sale.resetsAt-sale.serverNow;
    if(Number.isFinite(delay) && delay>=0)
      saleRefreshTimer=setTimeout(()=>void synchronize(),Math.min(delay+100,2147483647));
  }
  const retryButtons=document.querySelectorAll('[data-trade-retry]');
  const forge=createForge({redraw(){if(!failed)note='';render();},trade:send});
  const locked=()=>busy || !view || failed || Boolean(pending);
  const wardrobeDialog=$('wardrobe-dialog');
  let dressingRoom;
  async function openWardrobe() {
    if(game.zone==='dungeon')onBagChoice();
    openDialog(wardrobeDialog);
    wardrobeDialog.scrollTop=0;
    if(!failed)note='';
    void refresh(true);
    try {
      if(!dressingRoom) {
        const {createWardrobe}=await import('./wardrobe-ui.mjs?v=quest-cavern-1');
        dressingRoom??=createWardrobe({game,assets,trade:send});
      }
      if(wardrobeDialog.open) {
        dressingRoom.open();
        render();
      }
    } catch(error) {
      console.error('wardrobe',error);
      $('wr-loading').hidden=false;
      $('wr-loading').textContent='装備室を読み込めませんでした。画面を閉じてもう一度お試しください。';
    }
  }
  $('wardrobe-button').addEventListener('click',openWardrobe);
  const shrines=createTownShrines({game,statueArt,trade:send,locked,redraw:render,updateMap:updateShrines,async read(uid){
    const {requestShop}=await import('./shop-network.mjs?v=angler-save-v2');
    return requestShop(uid,{action:'shrines'});
  }});
  const fishing=createFishing({trade:send,locked,audio:fishingAudio,waterAtShore:()=>getFishingWater(game.player)});
  const guildDialog=$('guild-dialog');
  const relicDialog=$('relic-dialog');
  const relicRows=[...relicDialog.querySelectorAll('[data-relic-item]')];
  for(const row of relicRows) {
    const item=row.dataset.relicItem,design=GEAR_CATALOG['doll-liberator-'+item];
    const value=design.fixedAbilities[0].value;
    row.querySelector('[data-relic-effect]').textContent=item==='sword'?
      `攻撃 ${design.base}\n盾受けのあと、次の通常攻撃のダメージが${value}%上がる。`:
      `守備 ${design.base}\n敵の攻撃を自動で盾受けする確率が${value}ポイント上がる。`;
    row.querySelector('button').addEventListener('click',()=>send({action:'pullRelic',item}));
  }
  let detailReadNeeded=false;
  let shopReady=Promise.resolve();
  const walletVisible=()=>Boolean(document.querySelector('dialog[open] [data-shop-balance], #harbor-dialog[open]'));
  const lakeActions=new Set(['buyBoat','guildBait','adoptCat','renameCat','setCatForm','departLake','returnTown','sellLakeFish','eatFish']);
  function refreshDetails() {
    detailReadNeeded=true;
    return refresh();
  }
  const guild=createGuild({game,trade:send,redraw:render,refresh:refreshDetails,readRankPage,
    fresh:snapshot=>facilityCache.fresh(snapshot,snapshot.ownerUid)});
  const journalOpen=()=>guildDialog.open && guild.showingJournal();
  for(const panel of [guildDialog,relicDialog])panel.addEventListener('close',()=>{
    if(!guildDialog.open && !relicDialog.open)detailReadNeeded=false;
  });
  function renderRelics(disabled) {
    const relics=view?.relics;
    $('relic-seal').textContent=!relics?'封印を調べている…':relics.claimed.sword && relics.claimed.shield?'二つの遺物を引き抜いた跡が残っている。':
      relics.unlocked?'紫水晶が光った。遺物を引き抜ける。':'封印は動かない。スタジアムで実績「DOLLM＠STER」を解除すると、遺物を引き抜けます。';
    for(const row of relicRows) {
      const item=row.dataset.relicItem,button=row.querySelector('button');
      button.textContent=relics?.claimed[item]?'取得済み':(item==='sword'?'剣':'盾')+'を引き抜く';
      button.disabled=disabled || !relics?.unlocked || Boolean(relics?.claimed?.[item]);
    }
  }
  function renderHealth() {
    const hp=maxHp(game),progress=adventureProgress(game.xp,game.grade);
    document.documentElement.toggleAttribute('data-hp-peril',isHpInPeril(game.hp,hp));
    document.querySelectorAll('[data-hp]').forEach(el=>el.textContent=game.hp+' / '+hp);
    $('hp-meter').max=hp;$('hp-meter').value=game.hp;$('field-hp').hidden=game.zone==='town' && game.hp===hp;
    document.querySelectorAll('[data-adventure-level]').forEach(el=>el.textContent=progress.level);
    const grade=gradeAt(game.grade);
    document.querySelectorAll('[data-adventure-grade]').forEach(el=>el.textContent=grade.name);
    $('adventure-next').textContent=progress.nextLevelXp===null?(grade.id<MAX_GRADE?'ギルドで昇級できます':'最高レベル'):'次まで '+(progress.nextLevelXp-progress.xp).toLocaleString('ja-JP')+' EXP';
    $('adventure-meter').max=progress.nextLevelXp===null?1:progress.nextLevelXp-progress.levelStartXp;
    $('adventure-meter').value=progress.nextLevelXp===null?1:progress.xp-progress.levelStartXp;
  }
  function render() {
    const disabled=locked();
    const visible=document.querySelector('dialog[open]');
    let hint='';
    if(wardrobeDialog.open)dressingRoom?.render(view,disabled);
    if(visible?.id==='forge-dialog')hint=forge.render(view,disabled);
    if(visible?.id==='guild-dialog')guild.render(view,disabled);
    if(visible?.id==='relic-dialog')renderRelics(disabled);
    if(visible?.id==='shrine-dialog')shrines.render();
    if(visible?.id==='inn-dialog') {
      const rate=view?.prices.inn;
      const missingHp=Math.max(0,maxHp(game)-game.hp);
      const full=missingHp===0;
      const cost=rate==null?null:Math.min(rate,view.balance);
      let description='宿泊料金を確認中…';
      if(rate!=null) {
        const herbPrice=view.prices.herb;
        description='一泊'+formatAnjuPay(rate)+'（薬草'+(rate/herbPrice)+'個分）で全回復します。';
        if(missingHp>0) {
          const herbs=Math.ceil(missingHp/herbRecovery(game));
          description+='今のけが（HP'+missingHp+'）を薬草で治すなら、'+herbs+'個で'+formatAnjuPay(herbs*herbPrice)+'です。';
        }
        if(cost<rate)description+='手持ちが足りないときは、今ある分で泊まれます。';
      }
      $('inn-rate').textContent=description;
      $('inn-rest').textContent=full && view?'HPは満タンです':cost===null?'宿泊する':cost===0?'無料で泊まる':formatAnjuPay(cost)+'で泊まる';
      $('inn-rest').disabled=disabled || cost===null || full || Boolean(view?.run);
    }
    if(visible?.id==='fishing-dialog')fishing.paint();
    if(visible?.id==='campfire-dialog')fishing.campfire(disabled,maxHp(game)-game.hp);
    if(visible?.id==='battle-dialog')renderBattle(disabled,view);
    if(visible?.id==='shop-dialog')fishing.market(disabled);
    if(visible?.id==='shop-dialog' || visible?.id==='bag-dialog') {
      for(const label of visible.querySelectorAll('[data-herb-description]'))label.textContent=
        (game.challengeGrace?'参拝の加護あり。':'')+'街でも洞窟でもHPを最大'+herbRecovery(game,label.dataset.herbDescription)+'回復。'+
        (game.gearLoadout?.weapon?.gearId==='weapon-blood'?'血喰いの魔剣で回復量が半減中。':'');
      for(const id of Object.keys(items)) {
        const count=view?.inventory[id],price=view?.prices[id];
        document.querySelectorAll('[data-count="'+id+'"]').forEach(el=>el.textContent=count??'—');
        const buy=$('shop-items').querySelector('[data-buy="'+id+'"]');
        buy.textContent=price==null?'確認中':formatAnjuPay(price)+'で買う';
        buy.disabled=disabled || price==null || view.balance<price;
        const use=$('bag-items').querySelector('[data-use="'+id+'"]');
        use.textContent='使う';use.disabled=disabled || !count || !canUseQuestItem(game,id);
      }
      if(visible.id==='shop-dialog' && view && view.balance<view.prices.herb)hint='薬草にはあと'+formatAnjuPay(view.prices.herb-view.balance)+'必要です。';
      if(visible.id==='bag-dialog') {
        $('bag-hint').textContent=game.hp===maxHp(game)?'HPは満タンです。':'';
        fishing.meals($('fish-meals'),disabled || Boolean(game.battle),maxHp(game)-game.hp);
        renderBagGear(view,disabled,chooseBagItem);
        renderBagAccessories(view,disabled,send);
        const recall=$('accessory-recall');
        recall.hidden=game.zone!=='dungeon' || !view?.equippedAccessories?.includes('ebb-bracelet');
        recall.disabled=disabled || !canRecall(game);
        recall.textContent=game.recallUsed?'引き潮の腕輪は使用済み':'引き潮の腕輪でこの階の到着地点に戻る';
      }
    }
    if(hint && view?.balance===0)hint+=' ギルドの依頼や通常1on1のミッションでPayを受け取れます。';
    document.querySelectorAll('[data-shop-balance]').forEach(el=>el.textContent=formatAnjuPay(view?.balance));
    const status=busy?'確認中…':note || hint;
    document.querySelectorAll('[data-trade-status]').forEach(el=>el.textContent=status);
    $('sync-notice').hidden=!failed;
    $('sync-text').textContent=failed?note:'';
    for(const b of retryButtons){b.hidden=!failed || busy;b.disabled=busy;}
    renderHealth();
  }
  function adopt(snapshot,command=null) {
    if(!Array.isArray(snapshot?.gear) || !snapshot.equipped)throw new Error('探索記録を読み取れません。');
    // Activity and shop responses can omit the release decision. Preserve
    // the last confirmed display state only for the same account.
    if(snapshot.fishing&&snapshot.ownerUid&&snapshot.ownerUid===view?.ownerUid&&
       snapshot.fishing.lakeAccess===undefined&&view.fishing?.lakeAccess)
      snapshot.fishing.lakeAccess=view.fishing.lakeAccess;
    const previous=view;view=snapshot;
    // A guild action can finish after the player has switched to another tab.
    if(guildDialog.open && snapshot.guildDaily)detailReadNeeded=guild.readAction()==='guildStorage'
      ?!snapshot.guildStorage:guild.showingJournal() && !snapshot.companionBook;
    if(relicDialog.open && snapshot.relics)detailReadNeeded=false;
    guild.receive(snapshot,command);
    fishing.receive(snapshot,command);
    onSnapshot(snapshot,previous,command);
    shrines.receive(snapshot);
  }
  function clearPending(uid) {
    if(pending?.uid===uid)orders.clearOrder(pending);
    pending=null;
  }
  function remember(uid,data) {
    pending=orders.saveOrder(uid,data);
    return pending;
  }
  function finish(command,snapshot) {
    if(!command)return;
    switch(command.action) {
      case 'promote':note=gradeAt(snapshot.adventure.grade).name+'に昇級しました。';break;
      case 'selectCompanion':note=command.kind?'なかまの編成を保存しました。':'なかまを休ませました。';break;
      case 'claimLeviathanCompanion':note='リヴァイアサンをなかま図鑑に登録しました。';break;
      case 'leviathanAction':
        if(snapshot.event?.outcome==='released')note='リヴァイアサンを安全にリリースしました。';
        break;
      case 'worship':note=snapshot.shrinePrayer?'参拝しました。加護は日本時間の翌0時まで続きます。':'参拝記録を確認しました。';break;
      case 'claimRankMarks':note=snapshot.event?.type==='rankMarks'?'貼り合いの証を'+snapshot.event.amount+'枚受け取りました。':'証の受取状況を確認しました。';break;
      case 'upgradeBlessing':note=snapshot.event?.type==='blessingUpgrade'?'加護が第'+snapshot.event.rank+'段階になりました。':'永久加護の強化状況を確認しました。';break;
      case 'exchangeTackle': {
        const {kind,item}=command;
        note=snapshot.event?.type!=='tackleExchange'?'釣具の交換状況を確認しました。':
          kind==='rod'?RODS[item].name+'を装備しました。':
          kind==='bait'?BAITS[item].name+'を'+BAIT_PACK+'個受け取りました。':
          UPGRADES[item].name+'を第'+snapshot.fishing.tackle.upgrades[item]+'段階に強化しました。';
        break;
      }
      case 'pullRelic':note=GEAR_CATALOG['doll-liberator-'+command.item].name+'を受け取りました。道具袋で装備できます。';break;
      case 'claimDaily':note='依頼を達成。'+formatAnjuPay(command.expectedReward)+'を受け取りました。';break;
      case 'claimProofSupplies':note='三戦証明の補給品（薬草2個・釣り餌10個・帰還の巻物1枚）を受け取りました。';break;
      case 'guildBait':note=snapshot.event?'釣り餌を'+snapshot.event.quantity+'個受け取りました。':'支援の餌の受け取りを確認しました。';break;
      case 'depositGear':note='装備を倉庫に預けました。';break;
      case 'withdrawGear':note='装備を道具袋に戻しました。';break;
      case 'expandStorage':note=snapshot.event?'倉庫が'+snapshot.event.capacity+'枠になりました。':'倉庫の拡張を確認しました。';break;
      case 'restInn': if(snapshot.event?.type==='inn')note='宿屋で休んでHPが'+snapshot.event.amount+'回復しました。';break;
      case 'use': if(!snapshot.run && snapshot.event?.type==='heal')note=items[command.item].name+'でHPが'+snapshot.event.amount+'回復しました。';break;
      case 'buy': note=items[command.item].name+'を1個買いました。';break;
      case 'buyBait': note='基本の餌を'+(command.quantity || 5)+'個買いました。';break;
      case 'sellLakeFish': note=lakeSaleNotice(snapshot.event);break;
      case 'eatFish': note='魚を食べてHPが'+(snapshot.event?.amount??'')+'回復しました。';break;
      case 'sellFish': note=(snapshot.event?.fish?fishLabel(snapshot.event.fish):'魚')+'を売却し、'+formatAnjuPay(command.expectedPrice)+'を受け取りました。';break;
      case 'sellFishBatch':note='魚を'+command.fishIds.length+'匹売却し、'+formatAnjuPay(command.expectedPrice)+'を受け取りました。';break;
      case 'setFishReserved':note=command.reserved?'魚を取り置きしました。':'魚の取り置きを解除しました。';break;
      case 'cookFish':note=snapshot.event?.type==='cookFish'?snapshot.event.fish.name+'を焼いて、'+snapshot.event.rank+'の焼き魚を道具袋に入れました。':'焼き魚の所持数を確認しました。';break;
      case 'eatMeal':note=snapshot.event?.type==='fishMeal'?snapshot.event.rank+'の焼き魚を食べてHPが'+snapshot.event.amount+'回復しました。':'HPと焼き魚の所持数を確認しました。';break;
      case 'buyGear': note='装備を購入しました。';break;
      case 'sellGear': {
        const sale=snapshot.event?.type==='sale'?snapshot.event:null;
        note=(sale?displayGear(sale):'装備1点')+'を売却し、'+formatAnjuPay(sale?.price ?? command.expectedPrice)+'を受け取りました。';
        break;
      }
      case 'upgradeGear': note='強化に成功しました。';break;
      case 'sellGearBatch':note='装備を'+command.itemIds.length+'点売却し、'+formatAnjuPay(command.expectedPrice)+'を受け取りました。';break;
      case 'discardGear':note='選んだ装備を1点廃棄しました。';break;
      case 'reserveGear':note=command.reserved?'装備を取り置きしました。':'装備の取り置きを解除しました。';break;
      case 'equipGear': note='装備を持ち替えました。';break;
      case 'unequipGear':note='装備を外しました。';break;
      case 'setWardrobe':note='見た目を変更しました。';break;
      case 'saveOutfit':note='コーデ '+(command.index+1)+' に保存しました。';break;
      case 'unequipShield': note='盾を外しました。';break;
      case 'equipAccessory':note='アクセサリーを装備しました。';break;
      case 'unequipAccessory':note='アクセサリーを外しました。';break;
      case 'depositAccessory':note='アクセサリーを1個、倉庫に預けました。';break;
      case 'withdrawAccessory':note='アクセサリーを1個、道具袋に戻しました。';break;
      case 'cookFishBatch':note=snapshot.event?.type==='cookFishBatch'?
        '魚を'+snapshot.event.count+'匹焼きました。'+Object.entries(snapshot.event.meals).map(([rank,count])=>rank+' ×'+count).join('、'):'焼き魚の所持数を確認しました。';break;
      case 'buyKit': case 'help':
        note=snapshot.recovery?'手伝いが進みました。':'木の剣と木の盾を装備しました。洞窟へ向かえます。';break;
    }
  }
  async function synchronize(command,pageRequest=null,facility=false) {
    if(busy)return;
    const recovering=failed;
    const check=facilityCache.begin();
    let release;
    shopReady=new Promise(resolve=>{release=resolve;});
    busy=true;failed=false;note='';render();
    let network,uid,entry,walletOmitted=false;
    const query=()=>pageRequest?.expectedUid===uid?pageRequest:{action:relicDialog.open?'relics':guildDialog.open?guild.readAction():'state',...legacyInfo(uid)};
    try {
      network=await import('./shop-network.mjs?v=angler-save-v2');
      uid=await network.shopOwner();
      if(view && view.ownerUid!==uid){view=null;pending=null;command=null;}
      entry=pending?.uid===uid?pending:orders.pendingOrder(uid,!view && !command && !pageRequest);
      if(!entry && command && view)entry=remember(uid,command);
      pending=entry;
      const request=entry?.data || query();
      if(request.action==='guild' || request.action==='guildStorage' || request.action==='relics')detailReadNeeded=false;
      const passiveState=document.querySelector('#fishing-dialog[open], #campfire-dialog[open], #bag-dialog[open], #wardrobe-dialog[open]');
      const reuseBalance=!lakeActions.has(request.action) && !recovering && !walletVisible() && (request.action!=='state' || Boolean(passiveState));
      let snapshot;
      if(facility && !recovering && !entry && !pageRequest && request.action==='state' && game.zone==='town' &&
        ordinaryFacility() && changes && facilityCache.fresh(view,uid)) {
        if(!walletVisible())return view;
        if(view.facilityRevision) {
          const reply=await network.requestShop(uid,{...request,stateIfCurrent:true,expectedUid:uid,
            baseSequence:view.sequence,stateAsOf:view.fishing.serverNow,facilityRevision:view.facilityRevision});
          // An invalidation during the check or an unusable confirmation requires an authoritative read.
          if(!reply.stateUnchanged || facilityCache.fresh(view,uid))snapshot=confirmedFacilityView(view,reply);
        }
      }
      snapshot??=await requestActionView(view,request,async data=>{
        const reply=await network.requestShop(uid,data);
        walletOmitted=!Object.hasOwn(reply,'balance');
        return reply;
      },reuseBalance);
      if(request.action==='guildStorage' && !snapshot.guildStorage && !snapshot.run)
        throw new Error('倉庫の保管記録を読み取れません。');
      if(request.action==='guild' && journalOpen() && !snapshot.companionBook && !snapshot.run)
        throw new Error('なかま図鑑を読み取れません。');
      adopt(snapshot,entry?.data);
      facilityCache.remember(snapshot,check);
      finish(entry?.data,snapshot);
      if(entry){
        clearPending(uid);
        if(!snapshot.run || entry.data.action==='startRun')changes?.postMessage({uid,sequence:snapshot.sequence});
      }
      return snapshot;
    } catch(error) {
      if(pageRequest && !entry)return;
      const code=String(error?.code || '').replace(/^functions\//,'');
      if(entry && definitive.has(code)) {
        clearPending(uid);note=error.message;
        if(entry.data.action==='worship')shrines.invalidate();
        if(entry.data.action==='claimRankMarks')guild.invalidateRewards();
        try {adopt(await network.requestShop(uid,query()));}
        catch {failed=true;}
      } else {
        failed=true;note=pending?'通信が中断しました。同じ操作を再確認してください。':'探索記録と残高を取得できません。接続を確認してください。';
      }
      if(['client-version','client-version-or-owner'].includes(error?.details?.reason))
        note='画面を再読み込みして、最新の釣りの記録を確認してください。';
      onProblem(note);
    } finally {
      busy=false;release();render();refreshAtSaleReset();
      const needsDetails=detailReadNeeded && (guildDialog.open || relicDialog.open) && !view?.run;
      // A shop may have opened while the bag or a fishing turn was in flight.
      if(!failed && (needsDetails || (walletOmitted && walletVisible())))void synchronize();
    }
  }
  async function readRankPage(cursor=null) {
    const owner=view?.ownerUid;
    while(busy)await shopReady;
    if(!guildDialog.open || !owner || view?.ownerUid!==owner)return;
    const query={action:'rankRewards',cursor,expectedUid:owner};
    const snapshot=await synchronize(null,query);
    if(snapshot?.ownerUid!==owner || !guildDialog.open)return;
    if(snapshot.guildBlessings?.rewards)return snapshot;
    // A pending trade can take precedence over a read. Finish loading its page afterwards.
    if(!pending && !failed)return readRankPage(cursor);
  }
  function sendNow(command) {
    if(command.action==='castLine') {
      const {x,y,facing}=game.player;
      command={...command,shore:{x,y,facing}};
    }
    if(view.run && ['runTurn','use','eatMeal','equipGear','unequipShield','unequipGear','equipAccessory','unequipAccessory'].includes(command.action)) {
      command={...command,runId:view.run.id,revision:view.run.revision};
    }
    void synchronize(command);return true;
  }
  function flushWalk() {
    if(locked() || !view.run || activeWalk)return false;
    const command=takeWalk();
    if(!command)return false;
    const {ownerUid,run}=view;
    const walk={...command,runId:run.id,revision:run.revision};
    // Persist the request ID before any await, including a flush as the page is hidden.
    remember(ownerUid,walk);
    const flight={next:null,done:null};
    activeWalk=flight;
    flight.done=synchronize(walk).then(snapshot=>{
      activeWalk=null;
      const next=flight.next;
      const saved=snapshot?.run?.snapshot;
      if(next && snapshot?.ownerUid===ownerUid && snapshot.run?.id===run.id &&
        snapshot.run.revision===run.revision+1 && saved.floor===next.floor &&
        saved.player.x===next.player.x && saved.player.y===next.player.y && saved.player.facing===next.player.facing &&
        !saved.battle && (!snapshot.event || snapshot.event.type==='move')) {
        sendNow(next.command);
      }
      return snapshot;
    });
    return true;
  }
  function stageWalk(command) {
    orders.stageWalk(view?.ownerUid,view?.run,command);
  }
  function send(command) {
    if(activeWalk || flushWalk()) {
      if(activeWalk.next)return false;
      // An interaction belongs to the tile and facing from which the player requested it.
      activeWalk.next={command,floor:game.floor,player:{...game.player}};
      return true;
    }
    return !locked() && sendNow(command);
  }
  function refresh(facility=false) {
    if(activeWalk || flushWalk())return activeWalk.done;
    return synchronize(null,null,facility);
  }
  function chooseBagItem(command) {
    if(send(command) && game.zone==='dungeon')onBagChoice();
  }
  $('accessory-recall').addEventListener('click',()=>{
    if(canRecall(game))chooseBagItem({action:'runTurn',command:{type:'recall'}});
  });
  $('inn-rest').addEventListener('click',()=>{
    if(view && !view.run && Number.isSafeInteger(view.prices.inn))
      send({action:'restInn',expectedCost:Math.min(view.prices.inn,view.balance)});
  });
  for(const id of Object.keys(items)) {
    for(const [list,mode] of [[$('shop-items'),'buy'],[$('bag-items'),'use']]) {
      const row=itemRow(id,mode);
      if(id==='herb' || id==='highHerb')row.querySelector('.item-description').dataset.herbDescription=id;
      row.querySelector('button').addEventListener('click',event=>{
        if(event.detail>1 || !view)return;
        const command={action:mode,item:id};
        if(mode==='buy')command.expectedCost=view.prices[id];
        if(mode==='use')chooseBagItem(command);else send(command);
      });
      list.append(row);
    }
  }
  for(const button of retryButtons)button.addEventListener('click',()=>void synchronize());
  async function atAltar(command=null) {
    while(busy)await shopReady;
    if(command && locked())throw new Error(note || '欠片の記録を確認し直してください。');
    const snapshot=await synchronize(command);
    if(!snapshot?.nameless || snapshot.run || snapshot.goddessActive)
      throw new Error(note || '街で欠片の記録を確認し直してください。');
    return snapshot;
  }
  async function harborOrder(command){
    if(game.zone!=='town' || locked() || view.run || view.goddessActive || view.leviathan?.encounter ||
       view.fishing?.schemaVersion!==2 || !lakeActions.has(command.action) ||
       (command.action!=='returnTown'&&view.fishing.lakeAccess!=='open'))return;
    return synchronize(command);
  }
  return {harborOrder,syncing:()=>busy?shopReady:null,atAltar,refresh,refreshFacility:()=>refresh(true),send,flushWalk,stageWalk,locked,current:()=>view,fishingNow:fishing.serverTime,openForge:forge.open,openGuild(){guild.open();return refreshDetails();},openRelics:refreshDetails,
    openShrine(kind){if(!failed && !pending)note='';shrines.open(kind);render();},refreshShrines:shrines.invalidate,render,renderHealth};
}
