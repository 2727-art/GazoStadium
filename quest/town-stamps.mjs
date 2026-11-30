import {STAMP_COOLDOWN_MS,STAMP_PRODUCTS} from '../stamps.js';

export function createTownStamps({openDialog,loadOwned,sendStamp}) {
  const button=document.getElementById('town-stamps');
  const dialog=document.getElementById('town-stamp-dialog');
  const list=document.getElementById('town-stamp-list');
  const status=document.getElementById('town-stamp-status');
  const retry=document.getElementById('town-stamp-retry');
  let online=false,session=0,request=0,sending=false;
  let cooldownTimer,cooldownUntil=0;

  function updateControls() {
    const cooling=performance.now()<cooldownUntil;
    button.disabled=!online || sending || cooling;
    button.title=!online?'街に接続すると送信できます。':cooling?'スタンプは2秒に1回送れます。':'スタンプを送る';
    for(const option of list.children)option.disabled=button.disabled;
  }
  function cooldown() {
    cooldownUntil=performance.now()+STAMP_COOLDOWN_MS;
    clearTimeout(cooldownTimer);
    cooldownTimer=setTimeout(()=>{cooldownUntil=0;updateControls();},STAMP_COOLDOWN_MS);
  }
  async function send(stamp) {
    if(button.disabled || !dialog.open)return;
    const sessionAtSend=session;
    sending=true;updateControls();
    status.textContent='「'+stamp.label+'」を送信中…';
    try {
      await sendStamp(stamp.id);
      if(sessionAtSend!==session)return;
      cooldown();
      if(dialog.open)dialog.close();
    } catch(error) {
      if(sessionAtSend!==session || !dialog.open)return;
      if(error?.code==='functions/resource-exhausted')cooldown();
      status.textContent=error?.message || 'スタンプを送信できませんでした。もう一度お試しください。';
    } finally {
      if(sessionAtSend===session){sending=false;updateControls();}
    }
  }
  async function load() {
    const current=++request;
    list.replaceChildren();retry.hidden=true;
    status.textContent='購入済みのスタンプを読み込み中…';
    try {
      const ids=new Set(await loadOwned());
      if(current!==request || !dialog.open)return;
      for(const stamp of STAMP_PRODUCTS) {
        if(!ids.has(stamp.id))continue;
        const option=document.createElement('button'),img=document.createElement('img');
        option.type='button';option.dataset.townStamp=stamp.id;
        img.src=stamp.asset;img.alt='';img.draggable=false;
        option.append(img,stamp.label);
        option.addEventListener('click',()=>void send(stamp));
        list.append(option);
      }
      status.textContent=list.childElementCount?'選ぶと、自分の頭上に4秒間表示されます。':'購入済みのスタンプはありません。スタジアムのショップで購入できます。';
      updateControls();
    } catch {
      if(current!==request || !dialog.open)return;
      status.textContent='スタンプを読み込めませんでした。';
      retry.hidden=false;
    }
  }
  button.addEventListener('click',()=>{
    if(button.disabled || button.hidden)return;
    openDialog(dialog);
    void load();
  });
  retry.addEventListener('click',()=>void load());
  dialog.addEventListener('close',()=>{if(!dialog.open){request++;list.replaceChildren();}});
  return {setAvailable(inTown,connected) {
    const available=Boolean(inTown && connected);
    button.hidden=!inTown;
    if(available!==online) {
      session++;request++;sending=false;
      online=available;
      if(!online) {
        clearTimeout(cooldownTimer);cooldownUntil=0;
        list.replaceChildren();retry.hidden=true;
        status.textContent='街に再接続するとスタンプを送れます。';
      } else if(dialog.open)void load();
    }
    if(!inTown && dialog.open)dialog.close();
    updateControls();
  }};
}
