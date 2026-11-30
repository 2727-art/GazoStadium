import {onDisconnect,onValue,orderByChild,query,ref,remove,serverTimestamp,set,startAt}
  from '../assets/firebase/firebase-database-W4EXZUO6.js';
import {httpsCallable} from '../assets/firebase/firebase-functions-TFNFZUKR.js';
import {database,functions} from '../firebase-services.js?v=app-check-v3-remove-royale-v1-retire-team-v1-ai-text-training-v1-roulette-training-v1-lazy-loading-v1-mobile-loading-v1';
import {ensureHariaiUser,assertHariaiUser} from '../auth-session.js?v=auth-session-v1-lazy-loading-v1-mobile-loading-v1';

const action=httpsCallable(functions,'questLobbyAction');
const leaseMs=90000;

// Only a board interaction calls this function. No score query is attached to attendance.
export async function loadQuestBoard() {
  const {uid}=await ensureHariaiUser();
  const result=await action({action:'board'});
  if(assertHariaiUser().uid!==uid)throw new Error('アカウントが切り替わりました。掲示板を開き直してください。');
  return result.data;
}

export async function watchQuestCounts(onCounts) {
  const {uid}=await ensureHariaiUser();
  const sid=crypto.randomUUID().replaceAll('-','');
  const occupancy=ref(database,'questTown/occupancy');
  const lease=ref(database,'questTown/occupancy/'+sid);
  const pulse=ref(database,'questTown/occupancy/'+sid+'/at');
  let online=false,closed=false,registered=false,revision=0,offset=0,rows=null,previous='';
  let stopCounts,job,heartbeat,retry,subscribedAt=0;
  const serverNow=()=>Date.now()+offset;
  function publish() {
    if(!online || !registered || !rows || closed){previous='';onCounts(null);return;}
    const live=new Map();
    for(const row of Object.values(rows)) {
      if(row.at<serverNow()-leaseMs || (row.zone!=='town' && row.zone!=='dungeon'))continue;
      const old=live.get(row.actor);
      if(!old || row.sequence>old.sequence || row.sequence===old.sequence && row.at>old.at)live.set(row.actor,row);
    }
    const counts={town:0,dungeon:0};
    for(const row of live.values())counts[row.zone]++;
    const key=counts.town+'/'+counts.dungeon;
    if(key!==previous){previous=key;onCounts(counts);}
  }
  function subscribe() {
    stopCounts?.();
    subscribedAt=serverNow();
    stopCounts=onValue(query(occupancy,orderByChild('at'),startAt(subscribedAt-leaseMs)),s=>{
      rows=s.val() || {};publish();
    },()=>{rows=null;publish();});
  }
  async function enter(version) {
    try {
      if(assertHariaiUser().uid!==uid) {close();return;}
      await action({action:'attendance',sid});
      if(closed || version!==revision){if(closed)await remove(lease).catch(()=>{});return;}
      const disconnect=onDisconnect(lease);
      await disconnect.remove();
      if(closed || version!==revision){if(closed)await remove(lease).catch(()=>{});return;}
      job=disconnect;registered=true;subscribe();
    } catch {
      if(!closed && online && version===revision) {
        registered=false;publish();
        clearTimeout(retry);retry=setTimeout(()=>enter(version),3500);
      }
    }
  }
  function reconnect() {
    if(!closed && online){
      registered=false;clearTimeout(retry);void enter(++revision);
    }
  }
  const stopOffset=onValue(ref(database,'.info/serverTimeOffset'),s=>{offset=Number(s.val()) || 0;});
  const stopConnection=onValue(ref(database,'.info/connected'),s=>{
    online=s.val()===true;revision++;registered=false;rows=null;stopCounts?.();clearTimeout(retry);publish();
    if(online && !closed)void enter(revision);
  });
  async function beat() {
    if(!online || !registered || closed)return;
    try {
      if(assertHariaiUser().uid!==uid){close();return;}
      await set(pulse,serverTimestamp());
      if(online && registered && !closed) {
        if(!rows || serverNow()-subscribedAt>=60000)subscribe();
        else publish();
      }
    } catch {reconnect();}
  }
  heartbeat=setInterval(beat,25000);
  const onResume=()=>{if(document.visibilityState==='visible')void beat();};
  const onHide=event=>{
    if(!event.persisted){close();return;}
    online=false;registered=false;revision++;stopCounts?.();clearTimeout(retry);
    void remove(lease).catch(()=>{});
  };
  const onShow=event=>{if(event.persisted && !closed){online=true;reconnect();}};
  window.addEventListener('pagehide',onHide);window.addEventListener('pageshow',onShow);
  document.addEventListener('visibilitychange',onResume);
  function close() {
    if(closed)return;
    closed=true;revision++;registered=false;clearTimeout(retry);clearInterval(heartbeat);
    stopCounts?.();stopOffset();stopConnection();
    window.removeEventListener('pagehide',onHide);window.removeEventListener('pageshow',onShow);
    document.removeEventListener('visibilitychange',onResume);
    if(online)void remove(lease).then(()=>job?.cancel()).catch(()=>{});
    publish();
  }
  return {close};
}
