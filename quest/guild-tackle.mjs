import {RODS,BAITS,UPGRADES,MAX_UPGRADE,BAIT_PACK,upgradeCost,rodStats,baitExchangeLevel} from './tackle.mjs?v=angler-v1';
import {drawRodPreview,drawBaitIcon} from './rod-art.mjs?v=angler-v1';
import {townPool,unavailableBait} from './town-fishing-rules.mjs';

const $=id=>document.getElementById(id);
const number=value=>value.toLocaleString('ja-JP');
const marks=n=>number(n)+'枚';
const last=RODS.length-1;
const lakeBaitDetails={
  giant:'大水域でも体長を2回抽選し、大きい方を採用します。',
  gold:'大水域では釣りLv.8から、通常の魚の抽選時に10%で黄金ニシキを追加抽選します。',
  rare:'大水域専用。解放済みの希少魚が掛かる確率を練り餌より15ポイント上げます（上限60%）。解放は釣り場ごとにLv.30〜85です。',
  dragon:'大水域専用。釣り成功時に帰港後の海竜戦に誘われる確率が3倍。初討伐まで1/1,000、以降は1/4,000です。',
};

export function createGuildTackle({trade,redraw}) {
  const panel=$('guild-tackle');
  panel.innerHTML=`
    <div class="shop-wallet">
      <span>貼り合いの証 <strong id="tackle-balance">—</strong></span>
      <button type="button" id="tackle-rewards">報酬の受取へ ›</button>
    </div>
    <div class="tackle-kinds" role="group" aria-label="釣具の種類">
      <button type="button" data-tackle-kind="rod">釣り竿</button>
      <button type="button" data-tackle-kind="upgrade">永久強化</button>
      <button type="button" data-tackle-kind="bait">特殊餌</button>
    </div>
    <p id="tackle-loading">釣具を確認中…</p>
    <div id="tackle-offers" hidden>
      <div id="tackle-rod" class="tackle-list" role="group" aria-label="釣り竿の一覧"></div>
      <div id="tackle-upgrade" class="tackle-list" role="group" aria-label="太公望の永久強化"></div>
      <div id="tackle-bait" class="tackle-list" role="group" aria-label="特殊餌の一覧"></div>
      <div class="tackle-deal">
        <div aria-live="polite" aria-atomic="true">
          <div class="tackle-heading"><h3 id="tackle-name"></h3><span id="tackle-price"></span></div>
          <canvas id="tackle-preview" aria-hidden="true" width="240" height="64"></canvas>
          <p id="tackle-effect"></p>
          <p id="tackle-detail"></p>
          <p id="tackle-condition"></p>
        </div>
        <button type="button" class="primary" id="tackle-review" aria-controls="tackle-question" disabled></button>
        <div id="tackle-question" hidden>
          <p id="tackle-payment"></p>
          <div class="sale-actions">
            <button type="button" class="item-button" id="tackle-cancel">やめる</button>
            <button type="button" class="primary" id="tackle-confirm" aria-describedby="tackle-payment" disabled></button>
          </div>
        </div>
      </div>
    </div>`;
  const kinds=panel.querySelectorAll('[data-tackle-kind]');
  const review=$('tackle-review'),cancel=$('tackle-cancel'),confirm=$('tackle-confirm');
  const preview=$('tackle-preview');
  let kind='rod',selected={},owner,rod,offer,quote,drawn;

  function reset() {
    owner=rod=offer=quote=null;
    kind='rod';selected={upgrade:'power',bait:'giant'};
  }
  reset();
  $('tackle-rewards').addEventListener('click',()=>{
    const rewards=document.querySelector('[data-guild-tab="blessings"]');
    rewards.click();rewards.focus();
  });
  for(const button of kinds)button.addEventListener('click',()=>{
    kind=button.dataset.tackleKind;quote=null;redraw();
  });
  function choice(group,item,title,name=title) {
    const button=document.createElement('button');
    button.type='button';
    button.setAttribute('data-tackle-'+group,item);
    button.innerHTML='<span><b></b><small></small></span>';
    button.querySelector('b').textContent=title;
    let icon;
    if(group==='bait') {
      icon=document.createElement('canvas');
      icon.setAttribute('aria-hidden','true');button.prepend(icon);
    }
    button.addEventListener('click',()=>{selected[group]=item;quote=null;redraw();});
    $('tackle-'+group).append(button);
    return label=>{
      if(icon){drawBaitIcon(icon,item);icon=null;}
      button.setAttribute('aria-pressed',String(selected[group]===item));
      button.setAttribute('aria-label',name+'　'+label);
      button.querySelector('small').textContent=label;
    };
  }
  const rods=RODS.map(({name,rank},i)=>choice('rod',i,rank,rank+' '+name));
  const upgrades=Object.entries(UPGRADES).map(([key,u])=>[key,choice('upgrade',key,u.name)]);
  const baits=Object.entries(BAITS).map(([key,b])=>[key,choice('bait',key,b.name)]);

  function describe(tackle,fishing) {
    const item=selected[kind];
    if(kind==='rod') {
      rods.forEach((paint,i)=>paint(i<rod?'取得済':i===rod?'装備中':marks(RODS[i].cost)));
      const {rank,name,cost}=RODS[item];
      const stats=item===rod?rodStats(tackle):RODS[item];
      const remaining=RODS.slice(rod+1,item+1).reduce((sum,r)=>sum+r.cost,0);
      const extra=stats.quick || stats.time?'\n見切り ＋'+stats.quick+'ms　制限時間 ＋'+stats.time+'秒':'';
      return {name:rank+'　'+name,cost,rank:rod,
        effect:'巻く力 ＋'+stats.power+'%　糸の張り上昇 −'+stats.relief+'%'+extra,
        detail:item===rod?'倒れても釣り竿と強化は残ります。':item<rod?'現在は'+RODS[rod].name+'を装備しています。':
          '入手すると自動で装備します。倒れても失いません。',
        reason:item===rod?'装備中':item<rod?'取得済み':item>rod+1?'下位の竿から順に交換します。この竿まで合計'+marks(remaining)+'。':''};
    }
    if(kind==='upgrade') {
      upgrades.forEach(([key,paint])=>paint((tackle.upgrades[key]??0)+' / '+MAX_UPGRADE));
      const {name,step,unit,detail}=UPGRADES[item],rank=tackle.upgrades[item]??0;
      const maxed=rank>=MAX_UPGRADE;
      const bonus=n=>'＋'+number(n*step)+unit;
      return {name:'太公望の釣竿・'+name,cost:maxed?0:upgradeCost(rank),rank,detail,
        effect:'強化分　'+bonus(rank)+(maxed?'':' → '+bonus(rank+1)),
        reason:rod<last?'太公望の釣竿を取得すると強化できます。':maxed?'最大まで強化済み':''};
    }
    const small=townPool(fishing.speciesGuide),lakeOnly=unavailableBait(item,small);
    baits.forEach(([key,paint])=>paint((unavailableBait(key,small)?'大水域 ・ ':'')+'所持 '+number(tackle.bait[key]??0)+'個'));
    const {name,cost,detail:river}=BAITS[item],rank=tackle.bait[item]??0;
    const minLevel=baitExchangeLevel(item,small);
    const detail=small?(lakeOnly?'':'街の川　'+river+' ')+lakeBaitDetails[item]+' 大水域では魚影を指定せず、次の一投に1個使います。':river;
    return {name:name+' ×'+BAIT_PACK,cost,rank,detail,
      effect:'所持数　'+number(rank)+'個 → '+number(rank+BAIT_PACK)+'個',
      reason:lakeOnly&&fishing.lakeAccess!=='open'?'大水域の公開中に交換できます。':
        lakeOnly&&!fishing.lake?.boat?'船着き場でボートを手に入れると交換できます。':
        fishing.level<minLevel?'釣りLv.'+minLevel+'から交換できます。':''};
  }

  review.addEventListener('click',()=>{
    if(!offer || review.disabled)return;
    quote=offer;redraw();cancel.focus();
  });
  cancel.addEventListener('click',()=>{quote=null;redraw();review.focus();});
  confirm.addEventListener('click',()=>{
    if(!quote || confirm.disabled)return;
    const command=quote;
    quote=null;trade(command);
  });

  function render(snapshot,locked) {
    if(owner!==snapshot?.ownerUid){reset();owner=snapshot?.ownerUid;}
    const balance=snapshot?.guildBlessings?.balance;
    const fishing=snapshot?.fishing;
    const ready=owner && fishing && Number.isSafeInteger(balance);
    $('tackle-balance').textContent=ready?marks(balance):'—';
    for(const button of kinds)button.setAttribute('aria-pressed',String(button.dataset.tackleKind===kind));
    $('tackle-loading').hidden=Boolean(ready);$('tackle-offers').hidden=!ready;
    if(!ready){offer=quote=null;return;}
    const tackle=fishing.tackle??{rod:0,upgrades:{},bait:{}};
    if(tackle.rod!==rod) {
      rod=tackle.rod;selected.rod=Math.min(rod+1,last);quote=null;
    }
    for(const list of panel.querySelectorAll('.tackle-list'))list.hidden=list.id!=='tackle-'+kind;
    const item=selected[kind],{name,cost,rank,effect,detail,reason}=describe(tackle,fishing);
    preview.hidden=kind!=='rod';
    if(!preview.hidden && drawn!==item){drawRodPreview(preview,item);drawn=item;}
    $('tackle-name').textContent=name;
    $('tackle-price').textContent=cost && !(kind==='rod' && item<=rod)?'証'+marks(cost):'';
    $('tackle-effect').textContent=effect;
    $('tackle-detail').textContent=detail;
    const blocked=reason || (snapshot.run || fishing.cast?'探索や釣りを終えてから交換できます。':
      balance<cost?'証があと'+marks(cost-balance)+'必要です。':'');
    $('tackle-condition').textContent=blocked;
    const action=kind==='upgrade'?'強化':'交換';
    offer=blocked?null:{action:'exchangeTackle',kind,item,expectedUid:owner,expectedRank:rank,expectedCost:cost};
    if(quote && (!offer || quote.expectedRank!==rank || quote.expectedCost!==cost))quote=null;
    review.textContent=action+'内容を確認';
    review.disabled=locked || !offer;
    review.hidden=Boolean(quote || reason);review.setAttribute('aria-expanded',String(Boolean(quote)));
    $('tackle-question').hidden=!quote;
    confirm.disabled=locked || !quote;
    if(quote) {
      $('tackle-payment').textContent=name+'を'+(kind==='upgrade'?'強化':'入手')+'しますか？\n貼り合いの証　'+marks(balance)+' → '+marks(balance-cost);
      confirm.textContent=marks(cost)+'で'+action+'する';
    }
  }
  return {render,reset,cancelReview(){quote=null;}};
}
