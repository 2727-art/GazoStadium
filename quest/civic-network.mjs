import {onDisconnect,onValue,ref,remove,serverTimestamp,set}
  from '../assets/firebase/firebase-database-W4EXZUO6.js';
import {httpsCallable} from '../assets/firebase/firebase-functions-TFNFZUKR.js';
import {database,functions} from '../firebase-services.js?v=app-check-v3-remove-royale-v1-retire-team-v1-ai-text-training-v1-roulette-training-v1-lazy-loading-v1-mobile-loading-v1';
import {ensureHariaiUser,assertHariaiUser} from '../auth-session.js?v=auth-session-v1-lazy-loading-v1-mobile-loading-v1';

const action=httpsCallable(functions,'questLobbyAction');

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
  const totals=ref(database,'questTown/population/totals');
  const lease=ref(database,'questTown/occupancy/'+sid);
  const pulse=ref(database,'questTown/occupancy/'+sid+'/at');
  let connected=false,closed=false,suspended=false,registered=false,revision=0;
  let retry,disconnectJob,stopCounts;
  let lastCounts='';
  function display(value) {
    const valid=Number.isSafeInteger(value?.town) && value.town>=0 &&
      Number.isSafeInteger(value?.dungeon) && value.dungeon>=0;
    const key=valid?value.town+'/'+value.dungeon:'';
    if(key===lastCounts)return;
    lastCounts=key;
    onCounts(valid?{town:value.town,dungeon:value.dungeon}:null);
  }
  function reset() {
    revision++;registered=false;clearTimeout(retry);
    stopCounts?.();stopCounts=null;
    display(null);
  }
  function active(version) {
    return !closed && !suspended && connected && version===revision;
  }
  function retryEntry(version) {
    if(!active(version))return;
    reset();
    const next=revision;
    retry=setTimeout(()=>{if(active(next))void enter(next);},3500);
  }
  async function enter(version) {
    try {
      if(assertHariaiUser().uid!==uid){close();return;}
      // Arm removal before registration so a dropped connection can release its lease.
      const disconnect=onDisconnect(lease);
      await disconnect.remove();
      if(!active(version))return;
      await action({action:'attendance',sid});
      if(!active(version)){
        if(closed)await remove(lease).catch(()=>{});
        return;
      }
      disconnectJob=disconnect;registered=true;
      stopCounts=onValue(totals,snapshot=>{
        if(active(version))display(snapshot.val());
      },()=>retryEntry(version));
    } catch {retryEntry(version);}
  }
  const stopConnection=onValue(ref(database,'.info/connected'),snapshot=>{
    connected=snapshot.val()===true;
    reset();
    if(active(revision))void enter(revision);
  });
  async function beat() {
    const version=revision;
    if(!registered || !active(version))return;
    try {
      if(assertHariaiUser().uid!==uid){close();return;}
      await set(pulse,serverTimestamp());
    } catch {retryEntry(version);}
  }
  const heartbeat=setInterval(beat,25000);
  const onResume=()=>{if(document.visibilityState==='visible')void beat();};
  const onHide=event=>{
    if(!event.persisted){close();return;}
    suspended=true;reset();
    if(connected)void remove(lease).catch(()=>{});
  };
  const onShow=event=>{
    if(!event.persisted || closed)return;
    suspended=false;reset();
    if(connected)void enter(revision);
  };
  window.addEventListener('pagehide',onHide);window.addEventListener('pageshow',onShow);
  document.addEventListener('visibilitychange',onResume);
  function close() {
    if(closed)return;
    closed=true;reset();clearInterval(heartbeat);stopConnection();
    window.removeEventListener('pagehide',onHide);window.removeEventListener('pageshow',onShow);
    document.removeEventListener('visibilitychange',onResume);
    if(connected)void remove(lease).then(()=>disconnectJob?.cancel()).catch(()=>{});
  }
  return {close};
}
