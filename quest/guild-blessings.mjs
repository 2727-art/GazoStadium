import {monsterDropChance} from './game-core.mjs?v=quest-cavern-1';
import {townNow} from './town-time.mjs?v=town-seasons-v1';

const $=id=>document.getElementById(id);
const number=value=>value.toLocaleString('ja-JP');
const blessings={
  attack:{name:'武勇の加護',stat:'攻撃力',step:1,detail:'装備を含む攻撃力が上がります。'},
  defense:{name:'堅守の加護',stat:'守備力',step:1,detail:'装備を含む守備力が上がります。'},
  vitality:{name:'生命の加護',stat:'最大HP',step:1.5,detail:'上昇分は合計して1HP未満を切り捨てます。強化時の現在HPはそのままです。'},
  adventure:{name:'修練の加護',stat:'冒険経験値',step:2,detail:'魔物を倒して得る経験値が増えます。端数は次回に繰り越します。'},
  fishing:{name:'釣師の加護',stat:'釣り熟練度',step:2,detail:'魚を釣るたびに獲得する熟練度が増えます。図鑑には実際に釣った数が残ります。'},
  loot:{name:'戦利品の加護',stat:'通常装備の当選オッズ',step:5},
};

function dropRate(rank,gold,fortune) {
  const percent=monsterDropChance(rank,gold,fortune)*100;
  if(percent===100)return '100%';
  if(percent>99.99)return '99.99%超';
  return (rank?'約':'')+percent.toLocaleString('ja-JP',{maximumFractionDigits:2})+'%';
}
function periodLabel(reward) {
  const [year,month,day]=reward.key.split('-').map(Number);
  return reward.period==='monthly'?'月間 '+year+'年'+month+'月':'週間 '+year+'年'+month+'月'+day+'日の週';
}
function levelLabel(rank) {
  return rank?'第'+number(rank)+'段階':'未解放';
}

export function createGuildBlessings({trade,redraw,readRankPage}) {
  const choices=new Map(),pages=new Map(),previous=[];
  let owner=null,account=null,selected='attack',quote=null;
  let cursor=null,loading=false,readError=false,readId=0,displayedPage=null;

  for(const [id,blessing] of Object.entries(blessings)) {
    const button=document.createElement('button'),level=document.createElement('small');
    button.type='button';button.dataset.blessing=id;
    button.append(document.createTextNode(blessing.name),level);
    button.addEventListener('click',()=>{selected=id;quote=null;redraw();});
    $('guild-blessing-choices').append(button);
    choices.set(id,{button,level});
  }

  function invalidateRewards() {
    readId++;pages.clear();readError=false;loading=false;
  }
  function receivedClaim(snapshot) {
    const event=snapshot.event;
    if(event?.type!=='rankMarks' || !Array.isArray(event.awardIds) || snapshot.ownerUid!==owner) {
      invalidateRewards();return;
    }
    const received=new Set(event.awardIds);
    for(const [key,page] of pages) {
      pages.set(key,{...page,rewards:page.rewards.filter(reward=>!received.has(reward.period+'_'+reward.key))});
    }
  }
  function reset() {
    invalidateRewards();
    owner=null;account=null;selected='attack';quote=null;cursor=null;previous.length=0;
    $('guild-marks-details').open=false;
  }
  async function loadRewards() {
    const requested=++readId,uid=owner,pageCursor=cursor;
    loading=true;
    try {
      await Promise.resolve();
      if(requested!==readId)return;
      const result=await readRankPage(pageCursor);
      if(requested!==readId)return;
      const data=result?.guildBlessings;
      if(result?.ownerUid===uid && Array.isArray(data?.rewards))pages.set(pageCursor,{rewards:data.rewards,nextCursor:data.nextCursor});
      else readError=true;
    } catch {
      if(requested===readId)readError=true;
    } finally {
      if(requested===readId){loading=false;redraw();}
    }
  }
  $('guild-marks-retry').addEventListener('click',()=>{readError=false;redraw();});
  $('guild-marks-prev').addEventListener('click',()=>{
    if(!previous.length)return;
    cursor=previous.pop();readError=false;redraw();
  });
  $('guild-marks-next').addEventListener('click',()=>{
    const next=pages.get(cursor)?.nextCursor;
    if(!next)return;
    previous.push(cursor);cursor=next;readError=false;redraw();
  });
  $('guild-claim-marks').addEventListener('click',()=>{
    const rewards=pages.get(cursor)?.rewards;
    if(rewards?.length)trade({action:'claimRankMarks',expectedUid:owner,awardIds:rewards.map(reward=>reward.period+'_'+reward.key)});
  });

  function paintRewards(locked) {
    const page=pages.get(cursor),rewards=page?.rewards || [];
    if(account && !page && !loading && !readError && !locked)void loadRewards();
    const total=rewards.reduce((sum,reward)=>sum+reward.amount,0);
    $('guild-marks-status').textContent=readError?'確定順位を読み込めませんでした。':!page?'確定順位を確認中…':
      total?rewards.length+'期間分の報酬を受け取れます。':page.nextCursor || previous.length?'このページに未受取の報酬はありません。':'現在、未受取の報酬はありません。';
    $('guild-marks-details').hidden=!total;
    const list=$('guild-marks-periods');
    if(page!==displayedPage) {
      list.replaceChildren(...rewards.map(reward=>{
        const row=document.createElement('li'),place=document.createElement('span'),amount=document.createElement('strong');
        place.textContent=periodLabel(reward)+'　'+number(reward.rank)+'位';amount.textContent=number(reward.amount)+'枚';
        row.append(place,amount);return row;
      }));
      displayedPage=page;
    }
    const claim=$('guild-claim-marks');
    claim.hidden=!total;claim.disabled=locked || !total;claim.textContent='証'+number(total)+'枚を受け取る';
    $('guild-marks-retry').hidden=!readError;$('guild-marks-retry').disabled=locked;
    $('guild-marks-pages').hidden=!previous.length && !page?.nextCursor;
    $('guild-marks-prev').disabled=locked || loading || !previous.length;
    $('guild-marks-next').disabled=locked || loading || !page?.nextCursor;
  }
  function rank() {return account?.ranks?.[selected] ?? 0;}
  $('guild-blessing-review').addEventListener('click',()=>{
    if(!account)return;
    const expectedRank=rank(),expectedCost=2*(expectedRank+1);
    if(account.balance<expectedCost)return;
    quote={expectedUid:owner,blessing:selected,expectedRank,expectedCost};
    redraw();$('guild-blessing-cancel').focus();
  });
  $('guild-blessing-cancel').addEventListener('click',()=>{quote=null;redraw();$('guild-blessing-review').focus();});
  $('guild-blessing-confirm').addEventListener('click',()=>{
    if(!quote)return;
    const command={action:'upgradeBlessing',...quote};
    quote=null;trade(command);
  });
  function render(snapshot,locked) {
    if(owner!==snapshot?.ownerUid){reset();owner=snapshot?.ownerUid;}
    account=snapshot?.guildBlessings;
    $('guild-marks-balance').textContent=account?number(account.balance)+'枚':'—';
    paintRewards(locked);
    for(const [id,{button,level}] of choices) {
      level.textContent=account?levelLabel(account.ranks[id] || 0):'—';
      button.setAttribute('aria-pressed',String(selected===id));
      button.disabled=!account || locked;
    }
    const def=blessings[selected],current=rank(),next=current+1,cost=2*next;
    if(quote && (!account || quote.expectedRank!==current || quote.expectedUid!==owner || account.balance<cost))quote=null;
    $('guild-blessing-info').hidden=!account;
    if(!account)return;
    $('guild-blessing-title').textContent=def.name+'　'+levelLabel(current)+' → '+levelLabel(next);
    $('guild-blessing-effect').textContent=def.stat+'　＋'+number(current*def.step)+'% → ＋'+number(next*def.step)+'%';
    const gold=snapshot.gear?.some(g=>g.id===snapshot.equipped?.arms && g.gearId==='arms-gold');
    const fortune=snapshot.newYear?.expiresAt>townNow()?snapshot.newYear.rank:null;
    const bonuses=[gold && '黄金の籠手',['loot','super'].includes(fortune) && '福招き'].filter(Boolean);
    $('guild-blessing-detail').textContent=selected==='loot'?'魔物討伐時の装備ドロップ率　'+dropRate(current,gold,fortune)+' → '+dropRate(next,gold,fortune)
      +(bonuses.length?'（'+bonuses.join('・')+'込み）':''):def.detail;
    $('guild-blessing-shortage').hidden=account.balance>=cost;
    if(account.balance<cost)$('guild-blessing-shortage').textContent='あと'+number(cost-account.balance)+'枚で'+(current?'強化':'解放')+'できます。';
    const review=$('guild-blessing-review');
    review.disabled=locked || account.balance<cost;review.hidden=Boolean(quote);
    review.textContent=(current?'強化':'解放')+'内容を確認（証'+number(cost)+'枚）';
    review.setAttribute('aria-expanded',String(Boolean(quote)));
    $('guild-blessing-question').hidden=!quote;
    if(quote) {
      $('guild-blessing-payment').textContent='証'+number(cost)+'枚を使います。所持数 '+number(account.balance)+'枚 → '+number(account.balance-cost)+'枚';
      $('guild-blessing-confirm').textContent='証'+number(cost)+'枚で'+(current?'強化':'解放')+'する';
      $('guild-blessing-confirm').disabled=locked;
    }
  }
  return {render,reset,receivedClaim,invalidateRewards,cancelReview(){quote=null;}};
}
