// The armory owns the raid. Only the authenticated player's input and the turn
// they actually saw cross the network, never their equipment, HP, score or RNG.
export function createGoddessStore() {
  let record=null,owner=null,serverClock=0;
  let queue=Promise.resolve();
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('hariai-quest-goddess'):null;
  const subscribers=new Set();
  channel?.addEventListener('message',event=>{
    if(owner && event.data?.uid===owner)for(const notify of subscribers)notify(event.data.activity);
  });
  function bind(uid){if(owner!==uid){owner=uid;record=null;}}
  function request(player,data) {
    const run=async()=>{
      const {requestShop,shopOwner}=await import('./shop-network.mjs?v=quest-cavern-1');
      const uid=await shopOwner();
      if(player?.id && uid!==player.id)throw new Error('冒険者が切り替わりました。画面を再読み込みしてください。');
      bind(uid);
      const result=await requestShop(uid,data);
      const next=result.goddess;
      if(!next || !Number.isFinite(next.serverNow))throw new Error('女神戦の記録を取得できませんでした。もう一度お試しください。');
      serverClock=next.serverNow-Date.now();
      // Combat replies omit weekly aggregates until the final turn.
      const activity=record?.active?.id!==next.active?.id;
      record={...record,...next};
      if(data.action!=='goddessPortal')channel?.postMessage({uid,activity});
      return record;
    };
    const job=queue.then(run);
    queue=job.catch(()=>{});
    return job;
  }
  const requestId=()=>crypto.randomUUID().replaceAll('-','');
  return {
    now:()=>Date.now()+serverClock,
    bind,
    view:player=>!player?.id || player.id===owner?record:null,
    refresh:player=>request(player,{action:'goddessPortal'}),
    start:player=>request(player,{action:'goddessStart',expectedDay:record?.day,requestId:requestId()}),
    act:(player,encounterId,revision,command)=>request(player,{action:'goddessTurn',encounterId,revision,command,requestId:requestId()}),
    onChange:callback=>subscribers.add(callback),
  };
}
