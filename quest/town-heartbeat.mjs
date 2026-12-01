// Only leases registered by this page share a pulse. Their RTDB paths retain
// their own session IDs, including when two tabs belong to the same account.
export function createQuestHeartbeat({now=()=>performance.now(),setTimer=setTimeout,clearTimer=clearTimeout,visibility=globalThis.document}={}) {
  const leases=new Map();
  let timer;

  function schedule() {
    clearTimer(timer);
    const deadlines=[...leases.values()].filter(lease=>!lease.pending).map(lease=>lease.last+lease.interval);
    if(deadlines.length)timer=setTimer(()=>pulse(false),Math.max(0,Math.min(...deadlines)-now()));
  }
  const current=lease=>leases.get(lease.kind)===lease;
  function fail(lease,error) {
    if(current(lease))lease.onError(error);
  }
  async function renew(group,at) {
    const parts=[];
    for(const lease of group) {
      lease.last=at;lease.pending=true;
      try {
        if(current(lease))parts.push({lease,changes:lease.changes(at)});
      } catch(error) {fail(lease,error);}
    }
    try {
      if(!parts.length)return;
      // Town is first and can send a multi-location update at questTown.
      const patch=Object.assign({},...parts.map(part=>part.changes));
      await parts[0].lease.write(patch);
    } catch(error) {
      if(parts.length>1 && String(error?.code).toLowerCase().includes('permission')) {
        // RTDB rejected the whole update. Confirm each live lease on
        // its own so a stale seat cannot interrupt the population display.
        await Promise.all(parts.map(async ({lease})=>{
          if(!current(lease))return;
          try {await lease.write(lease.changes(now()));}
          catch(individualError) {fail(lease,individualError);}
        }));
      } else {
        for(const {lease} of parts)fail(lease,error);
      }
    } finally {
      for(const lease of group)lease.pending=false;
      schedule();
    }
  }
  function pulse(resumed) {
    const at=now();
    const available=[leases.get('town'),leases.get('attendance')].filter(lease=>lease && !lease.pending);
    const due=available.filter(lease=>at-lease.last>=(resumed?10000:lease.interval));
    if(due.length && available.length===2 && available[0].uid===available[1].uid) {
      void renew(available,at);
    } else {
      for(const lease of due)void renew([lease],at);
    }
    schedule();
  }
  const resume=()=>{if(visibility?.visibilityState==='visible')pulse(true);};
  function register(kind,{uid,changes,write,onError}) {
    const lease={kind,uid,changes,write,onError,last:now(),pending:false,interval:kind==='town'?22000:25000};
    if(!leases.size)visibility?.addEventListener('visibilitychange',resume);
    leases.set(kind,lease);
    schedule();
    return ()=>{
      if(!current(lease))return;
      leases.delete(kind);schedule();
      if(!leases.size)visibility?.removeEventListener('visibilitychange',resume);
    };
  }
  return {register};
}

export const questHeartbeat=createQuestHeartbeat();
