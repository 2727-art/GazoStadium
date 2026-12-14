const $=id=>document.getElementById(id);
const titles={
  challenge:{board:'番付加算 首位',blessing:'挑戦の加護'},
  harvest:{board:'貢がれ総額 首位',blessing:'豊穣の加護'},
  dual:{board:'番付加算・貢がれ総額 二冠',blessing:'双冠の加護'},
};
const empty=[];

export function createTownShrines({game,read,trade,locked,updateMap,redraw,statueArt}) {
  const dialog=$('shrine-dialog');
  let owner=null,hall=null,prayer=null,selected=null,sequence=-1;
  let generation=0,loading=false,retryAt=0,timer;
  let clockOffset=0;
  const now=()=>Date.now()+clockOffset;
  function active(){return prayer && prayer.expiresAt>now()?prayer:null;}
  function update() {
    const current=active();
    game.challengeGrace=current?.kind==='dual' || current?.kind==='challenge';
    const statues=hall?.statues ?? empty;
    if(game.statues!==statues){game.statues=statues;updateMap();}
    const badge=$('shrine-current');
    badge.hidden=!current;
    if(current)badge.textContent=titles[current.kind].blessing+'　日本時間の翌0時まで';
  }
  function render() {
    if(!dialog.open)return;
    const statue=hall?.statues.find(row=>row.kind===selected),current=active();
    const name=titles[selected];
    if(!name)return;
    const [year,month]=hall?.month.split('-') ?? [];
    $('shrine-caption').textContent=year?year+'年'+Number(month)+'月　'+name.board:name.board;
    $('shrine-name').textContent=statue?.name ?? '銘板を確認中…';
    const image=$('shrine-image'),model=statueArt?.(selected);
    const src=model || './assets/town/statue-'+selected+'.png';
    image.style.imageRendering=model?'auto':'';
    if(image.getAttribute('src')!==src)image.src=src;
    $('shrine-title').textContent=selected==='dual'?'二冠の銅像':selected==='challenge'?'番付加算の銅像':'貢がれ総額の銅像';
    $('shrine-gift').textContent=name.blessing;
    $('shrine-challenge').hidden=selected==='harvest';
    $('shrine-harvest').hidden=selected==='challenge';
    $('shrine-status').textContent=current?'今日は「'+titles[current.kind].blessing+'」を受けています。':
      '参拝は1日1回。加護は日本時間の翌0時まで続きます。';
    const button=$('shrine-worship');
    button.textContent=current?'本日は参拝済み':name.blessing+'を受ける';
    button.disabled=Boolean(current) || !statue || locked() || hall.expiresAt<=now();
  }
  function syncPrayer(snapshot,serverNow) {
    if(snapshot.sequence<sequence)return;
    sequence=snapshot.sequence;
    clockOffset=serverNow-Date.now();
    prayer=snapshot.shrinePrayer ?? null;
  }
  function schedule() {
    clearTimeout(timer);
    if(document.hidden || !owner)return;
    const deadlines=[active()?.expiresAt];
    if(game.zone==='town')deadlines.push(hall?.expiresAt,retryAt || hall?.retryAt);
    const next=Math.min(...deadlines.filter(Number.isFinite));
    if(Number.isFinite(next))timer=setTimeout(tick,Math.max(0,next-now()+10));
  }
  async function fetchHall() {
    const id=++generation,uid=owner;
    loading=true;
    try {
      const snapshot=await read(uid);
      if(id!==generation || uid!==owner || snapshot.ownerUid!==uid)return;
      hall=snapshot.shrines;
      syncPrayer(snapshot,snapshot.serverNow);
      if(dialog.open && !hall.statues.some(row=>row.kind===selected))dialog.close();
    } catch {
      if(id===generation)retryAt=now()+60_000;
    } finally {
      if(id===generation){loading=false;update();redraw();schedule();}
    }
  }
  function tick() {
    const time=now();
    if(prayer && prayer.expiresAt<=time)prayer=null;
    if(hall && (hall.expiresAt<=time || hall.retryAt<=time))hall=null;
    if(retryAt<=time)retryAt=0;
    if(owner && !document.hidden && game.zone==='town' && !hall && !loading && !retryAt)void fetchHall();
    update();schedule();
    if(dialog.open || $('inn-dialog').open || $('bag-dialog').open || $('shop-dialog').open)redraw();
  }
  function invalidate() {
    generation++;loading=false;hall=null;retryAt=0;
    if(dialog.open)dialog.close();
    tick();
  }
  function receive(snapshot) {
    if(owner!==snapshot.ownerUid){
      generation++;loading=false;hall=null;retryAt=0;sequence=-1;owner=snapshot.ownerUid;
      if(dialog.open)dialog.close();
    }
    syncPrayer(snapshot,snapshot.fishing.serverNow);
    tick();
  }
  function open(kind) {selected=kind;render();}
  $('shrine-worship').addEventListener('click',()=>{
    const statue=hall?.statues.find(row=>row.kind===selected);
    if(!statue || active() || locked() || hall.expiresAt<=now())return;
    trade({action:'worship',kind:selected,expectedName:statue.name,month:hall.month,day:hall.day,expectedUid:owner});
  });
  document.addEventListener('visibilitychange',tick);
  return {receive,open,render,invalidate};
}
