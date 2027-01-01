// Presentation only. The account, draw, HP and expiry come from questShopAction.
const fortunes={
  super:['超大吉','七福神の祝福',5,'五つのご利益すべて','#a93221','#ffcc60'],
  great:['大吉','初日の出',15,'冒険経験値＋30%','#97530a','#ffbe32'],
  treasure:['中吉','宝船',20,'宝箱の出現率＋15ポイント','#a33f0e','#ff9242'],
  power:['吉','武運長久',25,'攻撃力・守備力＋10%','#a62423','#fa6459'],
  fish:['小吉','大漁祈願',20,'釣り熟練度＋50%','#136447','#60d39e'],
  loot:['末吉','福招き',15,'通常装備のドロップ率1.5倍','#1c5587','#65b9f6']
};
const benefits=Object.values(fortunes);
const blossom=`<svg viewBox="-21 -21 42 42" fill="currentColor" aria-hidden="true">
  ${[0,72,144,216,288].map(a=>`<g transform="rotate(${a})"><circle cy="-11" r="8.5"/><path d="M0 0V-11" stroke="#ffda88"/><circle cy="-10" r="1.7" fill="#fff4ba"/></g>`).join('')}
  <circle r="4" fill="#ffe18d"/></svg>`;

// A procession of seven miniature lucky gods aboard a treasure boat.
function treasureBoat(){
  const robes=['#305984','#29795e','#bc3932','#e97a26','#ba3961','#207b82','#775287'];
  const crowns=[
    '<path fill="#eaecdf" d="M-14-1a14 14 0 0 1 28 0l-3-1q-6-18-22 0z"/><path d="M-9-11Q-6-27 9-11Z" fill="#3b5074"/><path d="M-11-10H11" stroke="#edb246" stroke-width="4"/>',
    '<path d="M-14-2q-4-17 14-17t14 17l-14-4z" fill="#216053"/><path d="M-12-5L0-8 12-5" fill="none" stroke="#eed482" stroke-width="3"/>',
    '<path fill="#bd3823" d="M-12-4q-9-12 1-14l11 2 10-3q11 1 4 15z"/><path d="M-13-5H13" stroke="#f8ca65" stroke-width="4"/>',
    '<path d="M-15 2q-1-19 15-19T15 2L0-6Z" fill="#303449"/><path d="M-16-20L0-9 16-20 10-8 0-3-10-8Z" fill="#ffc23f"/><circle cy="-9" r="3.6" fill="#da4933"/>',
    '<g fill="#33253b"><circle cy="-14" r="8"/><path d="M-14 9Q-20-16 0-14T14 9Q11-3 0-8-10-5-14 9"/></g><path d="M-9-15l6 2 3-7 3 7 6-2-2 6H-7Z" fill="#ffdf73"/>',
    '<path d="M-13-1v-9a13 13 0 0 1 26 0v9" fill="#ffcf99" stroke="#782d1b" stroke-width="1.3"/><path d="M-5-9h10m-9-3h8" stroke="#db965a"/>',
    '<path d="M-13 2Q-14-12-4-11L-9-7-10 2M13 2Q14-12 4-11L9-7 10 2" fill="#403532"/>'
  ];
  const heads=robes.map((color,i)=>{
    const beard=i===0||i===5?'#fffbe2':i===4||i===6?'none':'#312839';
    return `<g transform="translate(${30+40*i} ${35+Math.abs(3-i)*2})">
      <path fill="${color}" stroke="#7c3e29" d="M-21 31Q-20 9 0 9T21 31Z"/>
      <path d="M-13 13L4 28M13 13L-2 28" stroke="#fcd883" stroke-width="4"/>
      <circle r="14" fill="#ffcf99" stroke="#782d1b" stroke-width="1.3"/>
      ${crowns[i]}
      <path d="M-9 1q3-4 6 0m6 0q3-4 6 0M-3 6q3 4 6 0" fill="none" stroke="#572822" stroke-width="1.6" stroke-linecap="round"/>
      <circle cx="-9" cy="5" r="2.6" fill="#fa886d"/><circle cx="9" cy="5" r="2.6" fill="#fa886d"/>
      <path d="M-11 7q11 11 22 0Q9 19 0 21-8 19-11 7" fill="${beard}"/>
    </g>`;
  }).join('');
  return `<svg class="ny-boat" role="img" aria-label="宝船に乗った七福神" viewBox="0 0 300 95">
    <circle cx="150" cy="60" r="56" fill="#ffdb73"/>
    <path d="M11 46Q45 1 86 28M214 28Q255 1 289 46" fill="none" stroke="#e9b757" stroke-width="2"/>
    ${heads}
    <path d="M4 58Q150 77 296 58L267 84H32Z" fill="#a32c20" stroke="#ac721e" stroke-width="2"/>
    <path d="M14 66Q150 84 286 66" stroke="#ffce50" stroke-width="3" fill="none"/>
    <circle cx="150" cy="71" r="17" fill="#ffe294" stroke="#bf7e25" stroke-width="2"/>
    <text x="150" y="78" fill="#9c271c" text-anchor="middle" font-size="19" font-weight="bold">宝</text>
    <path d="M14 86q21-11 42 0t42 0t42 0m20 0q21-11 42 0t42 0t42 0" fill="none" stroke="#277b8c" stroke-width="6"/>
  </svg>`;
}

export function createNewYearUI({openDialog}) {
  const status=document.createElement('button');
  status.id='new-year-status';status.type='button';status.hidden=true;
  status.setAttribute('aria-haspopup','dialog');
  status.setAttribute('aria-controls','new-year-dialog');
  status.innerHTML=blossom+'<span><b></b><small></small></span><span aria-hidden="true">›</span>';
  document.getElementById('adventure-meter').after(status);
  const banner=document.createElement('div');
  banner.id='new-year-heal';banner.hidden=true;banner.setAttribute('role','status');
  const dialog=document.createElement('dialog');
  dialog.id='new-year-dialog';dialog.setAttribute('aria-labelledby','ny-heading');
  // Only local constants are used in the template. Server values use textContent.
  dialog.innerHTML=`<div class="dialog-notices"></div><div class="ny-sheet">
    <button type="button" class="close" aria-label="おみくじを閉じる">×</button>
    <h2 id="ny-heading">こもれびの街　初みくじ</h2>
    <div class="ny-mark" aria-hidden="true"><i></i></div>
    <div class="ny-rank">${blossom}<strong></strong>${blossom}</div>
    <h3></h3><div class="ny-effect"></div>
    <p class="ny-heal"></p>
    <p class="ny-end">ご利益は日本時間の翌午前0時まで</p>
    <details><summary>運勢とご利益の一覧</summary>
      <ul>${benefits.map(([rank,,rate,effect])=>`<li><b>${rank}</b><span>${rate}%</span><span>${effect}</span></li>`).join('')}</ul>
      <p>1アカウントにつき1日1回。広場の鏡餅で引くとHPも全回復します。引いた後も鏡餅で何度でも回復できます。</p>
      <p>宝箱が出ない途中の出発階は対象外です。出現率とドロップ率の上限は100%です。</p>
      <p>2027年1月8日 午前0時（日本時間）に終了</p>
    </details>
    <form method="dialog"><button type="submit" autofocus>閉じる</button></form>
  </div>`;
  document.body.append(dialog,banner);
  const part=selector=>dialog.querySelector(selector);
  let view=null,resetBanner;
  function clearBanner(){clearTimeout(resetBanner);banner.hidden=true;}
  function clearEffects(){
    part('.ny-shower')?.remove();
    delete dialog.dataset.draw;
  }
  dialog.addEventListener('close',clearEffects);
  function close(){
    if(dialog.open)dialog.close();
    clearEffects();clearBanner();
    view=null;status.hidden=true;
  }
  function celebrate(rank){
    dialog.dataset.draw=rank;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches || !['great','super'].includes(rank))return;
    const shower=document.createElement('div');
    shower.className='ny-shower';shower.setAttribute('aria-hidden','true');
    for(let i=0;i<42;i++){
      const petal=document.createElement('i');
      if(rank==='great')petal.innerHTML=blossom;
      petal.style.left=(i*61.8%100)+'%';
      petal.style.animationDelay=(.64+.63*Math.cos(i*3.73))+'s';
      petal.style.animationDuration=(2.7+.82*Math.sin(i*13.2))+'s';
      shower.append(petal);
    }
    dialog.append(shower);
  }
  function hpLine(amount){
    return amount>0?'HP全回復！ ＋'+amount:'HPは満タンです。';
  }
  function present(event){
    if(!view || document.querySelector('dialog[open]'))return;
    const data=fortunes[view.rank];
    const [rank,title,,effect,ink,light]=data || ['初詣','新春のご利益','','広場の鏡餅で今日の運勢を占えます。','#97291d','#efb953'];
    clearBanner();clearEffects();
    dialog.style.setProperty('--ny-ink',ink);
    dialog.style.setProperty('--ny-light',light);
    part('.ny-rank strong').textContent=rank;
    part('h3').textContent=title;
    part('.ny-effect').textContent=effect;
    part('.ny-mark').innerHTML=view.rank==='super'?treasureBoat():'<i></i>';
    if(view.rank==='super'){
      const list=document.createElement('ul');
      for(const [,,,text] of benefits.slice(1)){
        const item=document.createElement('li');item.textContent=text;list.append(item);
      }
      part('.ny-effect').append(list);
    }
    part('.ny-heal').hidden=!event;
    if(event)part('.ny-heal').textContent=hpLine(event.amount);
    part('details').open=!data;
    if(event)celebrate(event.rank);
    openDialog(dialog);
    dialog.scrollTop=0;
  }
  function sync(next){
    if(view?.day===next?.day && view?.rank===next?.rank)return;
    close();view=next;
    status.hidden=!view;
    if(!view)return;
    const data=fortunes[view.rank];
    status.querySelector('b').textContent=data?'本日の運勢　'+data[0]:'新春のおみくじ';
    status.querySelector('small').textContent=data?data[3]:'広場の鏡餅で1日1回';
    status.style.setProperty('--ny-light',data?.[5] || '#ffc562');
  }
  function show(event){
    if(!view || event?.type!=='newYear' || event.day!==view.day || event.rank!==view.rank || !fortunes[event.rank])return;
    if(event.drawn){present(event);return;}
    clearBanner();
    banner.textContent='新春のご利益　'+hpLine(event.amount);
    banner.hidden=false;
    resetBanner=setTimeout(clearBanner,2700);
  }
  status.addEventListener('click',()=>present());
  return {sync,show,close};
}
