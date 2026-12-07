const pendingKey=uid=>'hariai.quest.shop.pending.'+uid;
const draftKey=uid=>'hariai.quest.walk.draft.'+uid;
const sentWalkKey=uid=>'hariai.quest.walk.sent.'+uid;
const isWalk=data=>data?.action==='runTurn' && data.command?.type==='walk';

// A draft belongs to its tab. Only requests that have actually been submitted
// can be recovered in a fresh tab after the browser interrupts a page exit.
export function createShopOrders(stores=globalThis) {
  function read(storage,key,uid) {
    try {
      const entry=JSON.parse(stores[storage].getItem(key));
      return entry?.uid===uid && entry.data?.requestId?entry:null;
    } catch {return null;}
  }
  function write(storage,key,entry) {
    try {
      if(entry)stores[storage].setItem(key,JSON.stringify(entry));
      else stores[storage].removeItem(key);
    } catch { /* In-memory pending requests still work when storage is unavailable. */ }
  }
  function order(uid,data) {
    return {uid,data:{...data,requestId:data.requestId ?? crypto.randomUUID().replaceAll('-','')}};
  }
  function stageWalk(uid,run,command) {
    if(!uid || !run)return;
    const entry=command?order(uid,{action:'runTurn',runId:run.id,revision:run.revision,command}):null;
    write('sessionStorage',draftKey(uid),entry);
  }
  function pendingOrder(uid,onStartup=false) {
    const pending=read('sessionStorage',pendingKey(uid),uid);
    if(pending || !onStartup)return pending;
    for(const [storage,key] of [['sessionStorage',draftKey(uid)],['localStorage',sentWalkKey(uid)]]) {
      const entry=read(storage,key,uid);
      if(isWalk(entry?.data))return saveOrder(uid,entry.data);
    }
    return null;
  }
  function saveOrder(uid,data) {
    const entry=order(uid,data);
    write('sessionStorage',pendingKey(uid),entry);
    if(isWalk(data)) {
      write('localStorage',sentWalkKey(uid),entry);
      write('sessionStorage',draftKey(uid),null);
    }
    return entry;
  }
  function clearOrder({uid,data}) {
    write('sessionStorage',pendingKey(uid),null);
    if(isWalk(data) && read('localStorage',sentWalkKey(uid),uid)?.data.requestId===data.requestId)
      write('localStorage',sentWalkKey(uid),null);
  }
  return {stageWalk,pendingOrder,saveOrder,clearOrder};
}
