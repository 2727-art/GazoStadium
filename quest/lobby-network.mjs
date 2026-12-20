import {createAudienceWalkSender} from './walk-sender.mjs?v=town-solo-v1';
import {questHeartbeat} from './town-heartbeat.mjs?v=town-heartbeat-v1';
import {readTownLook} from './wardrobe-look.mjs?v=quest-altar-1';
import {onDisconnect, onValue, orderByKey, query, ref, remove, serverTimestamp, startAt, update as updateDatabase}
  from "../assets/firebase/firebase-database-W4EXZUO6.js";
import {httpsCallable} from "../assets/firebase/firebase-functions-TFNFZUKR.js";
import {database, functions} from "../firebase-session-services.mjs?v=quest-facilities-v1";
import {ensureHariaiUser, assertHariaiUser} from "../auth-session.js?v=auth-session-v1-lazy-loading-v1-mobile-loading-v1-quest-facilities-v1";

const action = httpsCallable(functions, "questLobbyAction");
const town = path => ref(database, "questTown/"+path);
const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,"0")).join("");
const clock = () => Date.now();
const avatarKind = value => value === "heroine" ? "heroine" : "hero";
const gearLevel = (gear,level) => gear!=="none" && Number.isInteger(level) && level>=0 && level<=3 ? level : 0;
const displayName = name => String(name ?? "").replace(/[\u0000-\u001f\u007f]/g,"").trim().slice(0,16);

export async function connectTownLobby({self, resumeDuelId="", returning=false, preferredChannel, onChannel=()=>{}, onPeers=()=>{}, onInvite=()=>{}, onStatus=()=>{}, onStamp=()=>{}, onSafetyChange=()=>{}}) {
  onStatus("connecting");
  const {uid} = await ensureHariaiUser();
  const sid=randomId();
  const session=town("sessions/"+sid);
  const position=town("sessions/"+sid+"/presence");
  const visitors=new Map(), watchers=new Map(), teardown=[];
  let ownerName=displayName(self?.name);
  if (!ownerName) {
    try {ownerName=displayName(localStorage.getItem("hariai-stadium-online-name-v1"));} catch {}
  }
  if (!ownerName) ownerName="旅人"+uid.replace(/[^a-z0-9]/gi,"").slice(-3).toUpperCase();
  let local={x:self.x,y:self.y,facing:self.facing,shield:self.shield,weapon:self.weapon || 'wood',
    shieldLevel:gearLevel(self.shield,self.shieldLevel),weaponLevel:gearLevel(self.weapon,self.weaponLevel),
    fishing:self.fishing===true,name:ownerName,avatar:avatarKind(self.avatar)};
  let closed=false, connected=false, ready=false, generation=0, serverOffset=0;
  let rosterBusy=false, refreshAgain=false, refreshTimer, retryTimer, expireTimer, lastWrite=0;
  let requestId="", requestStop=null, currentInvite=null, disconnectJob=null;
  let channel=0, seat=null, seatJob=null, stopChannel=null, notifySeekers=null;
  let stopHeartbeat,walkSender=null,walkSequence=0;
  let legacyNotice=null,legacyRetry;
  let catRevision=0,publishedCat=0;
  let desiredCompanion=self.companion,publishedCompanion='',companionJob=0;
  let desiredOutfit=self.outfit,publishedOutfit;
  const emitPeers=()=>{if(!closed)onPeers([...visitors.values()]);};
  const requireOwner=()=>{
    if(closed || assertHariaiUser().uid!==uid) throw new Error("街への接続が変わりました。");
  };
  async function call(data) {
    requireOwner();
    return (await action(data)).data;
  }
  function announce(invite) {
    if (closed) return;
    currentInvite=invite;
    onInvite(invite);
  }
  function pendingGone(peerId) {
    if (currentInvite?.state==="pending" && currentInvite.mode!=="seeking" && currentInvite.peerId===peerId) {
      void call({action:"cancel",id:currentInvite.id,pendingOnly:true}).catch(()=>{});
    }
  }
  function resetWalk() {
    setLegacyObservers(false);
    walkSender?.close();walkSender=null;
  }
  async function flushWalk() {
    const expected=generation;
    if(!ready || !walkSender)throw new Error('街への接続を確認してください。');
    await walkSender.flush();
    if(closed || !ready || expected!==generation)throw new Error('街への接続が変わりました。');
  }
  function setLegacyObservers(enabled) {
    if(!enabled) {
      clearTimeout(legacyRetry);legacyNotice=null;return;
    }
    if(legacyNotice)return;
    const notice={};
    legacyNotice=notice;
    async function notify() {
      try {
        await flushWalk();
        if(legacyNotice===notice)await call({action:"poseReady",sid});
      } catch {
        if(legacyNotice===notice)legacyRetry=setTimeout(notify,3000);
      }
    }
    void notify();
  }
  function resetConnection() {
    stopHeartbeat?.();stopHeartbeat=null;
    ready=false;resetWalk();
  }
  function update(patch) {
    const changedOutfit=patch.outfit!==undefined && patch.outfit!==desiredOutfit;
    if(changedOutfit || (patch.companion!==undefined && patch.companion!==desiredCompanion)) {
      if(changedOutfit)desiredOutfit=patch.outfit;
      if(patch.companion!==undefined)desiredCompanion=patch.companion;
      void syncCompanion();
    }
    let changed=false;
    for(const key of ["x","y","facing","shield","weapon","shieldLevel","weaponLevel","fishing","name","avatar"]) {
      if(patch[key]===undefined) continue;
      let value=patch[key];
      if(key==="name") value=displayName(value) || ownerName;
      if(key==="avatar") value=avatarKind(value);
      if(key==="shieldLevel") value=gearLevel(local.shield,value);
      if(key==="weaponLevel") value=gearLevel(local.weapon,value);
      if(value!==local[key]) {
        local[key]=value;changed=true;
        if(key==="shield" || key==="weapon") local[key+"Level"]=0;
        if(key==="name" && ready)void call({action:"rename",sid,name:value}).catch(()=>{});
      }
    }
    if(ready && !closed && changed)walkSender?.update(local);
  }
  async function syncCompanion() {
    if(closed || !ready || companionJob===generation ||
       ((desiredCompanion===undefined || publishedCompanion===desiredCompanion) && publishedOutfit===desiredOutfit && publishedCat===catRevision))return;
    const expected=generation,requested=desiredCompanion,outfit=desiredOutfit,revision=catRevision;
    companionJob=expected;
    try {
      // The server reads the actual guild selection. The walk sender never carries it.
      await call({action:'companion',sid});
      if(generation===expected){publishedCompanion=requested;publishedOutfit=outfit;publishedCat=revision;}
    } catch {
      if(generation===expected && !closed)rejoin();
    } finally {
      if(companionJob===expected)companionJob=0;
      if(generation===expected && ready && !closed && (requested!==desiredCompanion || outfit!==desiredOutfit || revision!==catRevision))void syncCompanion();
    }
  }
  function forgetPeer(id) {
    watchers.get(id)?.();watchers.delete(id);
    onStamp(id,null,0);
    if(visitors.delete(id)) emitPeers();
  }
  function receiveStamp(sender,stamp) {
    const remaining=stamp && Math.min(stamp.expiresAt-stamp.sentAt,stamp.expiresAt-(clock()+serverOffset));
    if(Number.isFinite(remaining) && remaining>0)onStamp(sender,stamp,remaining);
    else onStamp(sender,null,0);
  }
  function watchPeer(id) {
    if(watchers.has(id)) return;
    let stopPresence,stopStamp;
    const stop=()=>{stopPresence?.();stopStamp?.();};
    const gone=()=>{
      if(closed || watchers.get(id)!==stop) return;
      forgetPeer(id);pendingGone(id);
      if(!watchers.size) {
        walkSender?.setAudience(false);
        setLegacyObservers(false);
      }
    };
    watchers.set(id,stop);
    // The roster checks expiry before granting access. "avatar" is the first
    // display key, so an idle timestamp refresh has no effect on this query.
    const appearance=query(town("sessions/"+id+"/presence"),orderByKey(),startAt('avatar'));
    stopPresence=onValue(appearance,snapshot=>{
      const row=snapshot.val();
      if(closed || watchers.get(id)!==stop) return;
      if(!row) {gone();return;}
      if(row.sharing===false) {
        // The listener stays attached so even a stationary neighbor becomes
        // visible as soon as their current tile has been published.
        if(visitors.delete(id)) {
          stopStamp?.();stopStamp=null;onStamp(id,null,0);emitPeers();
        }
        return;
      }
      visitors.set(id,{id,name:row.name,x:row.x,y:row.y,facing:row.facing,walk:row.walk,shield:row.shield,weapon:row.weapon || 'wood',
        shieldLevel:gearLevel(row.shield,row.shieldLevel),weaponLevel:gearLevel(row.weapon,row.weaponLevel),
        ...(Number.isInteger(row.cat?.coatId) && row.cat.coatId>=0 && row.cat.coatId<6 &&
          Number.isInteger(row.cat.selectedForm) && row.cat.selectedForm>=0 && row.cat.selectedForm<=2
          ? {cat:{coatId:row.cat.coatId,selectedForm:row.cat.selectedForm}} : {}),
        ...readTownLook(row.outfit),companion:row.companion || '',grade:row.grade ?? 0,
        fishing:row.fishing===true,leviathan:row.leviathan===true,avatar:avatarKind(row.avatar)});emitPeers();
      if(!stopStamp)stopStamp=onValue(town("sessions/"+id+"/stamp"),s=>{
        if(!closed && watchers.get(id)===stop)receiveStamp(id,s.val());
      },()=>{if(!closed && watchers.get(id)===stop)onStamp(id,null,0);});
    },gone);
    if(watchers.get(id)!==stop)stop();
  }
  function scheduleRoster() {
    if(closed || !ready) return;
    if(rosterBusy) {refreshAgain=true;return;}
    clearTimeout(refreshTimer);
    refreshTimer=setTimeout(refreshRoster,120);
  }
  async function refreshRoster() {
    if(closed || !ready || rosterBusy) return;
    rosterBusy=true;
    const expected=generation;
    try {
      let after="",hasLegacyObservers=false;
      const people=new Map();
      do {
        const page=await call({action:"roster",sid,after,soloWalk:true});
        if(closed || !ready || expected!==generation) return;
        if(page.channel!==channel){rejoin();return;}
        if(!after)onChannel(page);
        if(page.hasLegacyObservers)hasLegacyObservers=true;
        for(const peer of page.peers) {
          if(!people.has(peer.actor) || people.get(peer.actor).at<peer.at) people.set(peer.actor,peer);
        }
        after=page.after;
      } while(after);
      const active=new Set([...people.values()].map(p=>p.id));
      for(const id of watchers.keys()) {
        if(!active.has(id)) {forgetPeer(id);pendingGone(id);}
      }
      active.forEach(watchPeer);
      walkSender?.setAudience(watchers.size>0);
      setLegacyObservers(watchers.size>0 && hasLegacyObservers);
    } catch(error) {
      if(expected!==generation)return;
      if(error?.code==='functions/failed-precondition' || error?.code==='functions/not-found') {
        rejoin();return;
      }
      if(!closed && ready) {
        clearTimeout(refreshTimer);
        refreshTimer=setTimeout(refreshRoster,3000);
      }
    } finally {
      rosterBusy=false;
      if(refreshAgain) {refreshAgain=false;scheduleRoster();}
    }
  }
  function watchInvite(id) {
    // The pointer is cleared in the same transaction as the terminal event.
    // Keep the leaf subscription long enough to receive that final event.
    if(!id || id===requestId || closed) return;
    clearTimeout(expireTimer);requestStop?.();requestId=id;
    requestStop=onValue(town("duels/requests/"+id),snapshot=>{
      const row=snapshot.val();
      if(!row || closed || id!==requestId) return;
      const outgoing=row.fromUid===uid;
      const resumed=id===resumeDuelId && row.state!=="pending";
      if((outgoing?row.fromSession:row.toSession)!==sid && !resumed) return;
      const invite={id,direction:outgoing?"outgoing":"incoming",name:outgoing?row.toName:row.fromName,
        peerId:outgoing?row.toSession:row.fromSession,state:row.state,expiresAt:row.expiresAt,mode:row.mode};
      clearTimeout(expireTimer);
      if(row.roomId) {announce(null);return;}
      if(row.expiresAt<=clock()+serverOffset) {announce({...invite,state:"expired"});return;}
      if(row.state==="pending" || row.state==="accepted") {
        expireTimer=setTimeout(()=>announce({...invite,state:"expired"}),Math.max(0,row.expiresAt-(clock()+serverOffset)));
      }
      announce(invite);
    },()=>{
      if(!closed && currentInvite?.id===id && currentInvite.state==="pending") announce({...currentInvite,state:"expired"});
    });
  }
  function unbindChannel() {
    stopChannel?.();stopChannel=null;onChannel(null);
    for(const id of watchers.keys())forgetPeer(id);
  }
  function rejoin() {
    if(closed || !connected || !ready)return;
    generation++;resetConnection();unbindChannel();onStatus('connecting');
    clearTimeout(retryTimer);void enter(generation);
  }
  async function removeClaim(seatRef,sessionJob,claimJob) {
    await Promise.allSettled([
      remove(session).then(()=>sessionJob?.cancel()),
      ...(seatRef?[remove(seatRef).then(()=>claimJob?.cancel())]:[]),
    ]);
  }
  async function enter(expected) {
    try {
      const choice=channel || preferredChannel;
      const admitted={...local},admittedOutfit=desiredOutfit;
      const result=await call({action:"join",sid,...admitted,returning,soloWalk:true,
        ...(choice?{preferredChannel:choice}:{})});
      const claimed=town('channelSeats/ch'+result.channel+'/'+uid+'/'+sid);
      if(closed) {await removeClaim(claimed);return;}
      if(expected!==generation || !connected) return;
      const job=onDisconnect(session),claimJob=onDisconnect(claimed);
      seat=claimed;channel=result.channel;
      await Promise.all([job.remove(),claimJob.remove()]);
      if(closed) {await removeClaim(claimed,job,claimJob);return;}
      if(expected!==generation || !connected) return;
      disconnectJob=job;seatJob=claimJob;returning=false;
      lastWrite=performance.now();ready=true;
      stopHeartbeat=questHeartbeat.register('town',{
        uid,
        changes(elapsed) {
          requireOwner();
          const changes={['channelSeats/ch'+channel+'/'+uid+'/'+sid+'/until']:clock()+serverOffset+90000};
          if(elapsed-lastWrite>=20000)changes['sessions/'+sid+'/presence/at']=serverTimestamp();
          return changes;
        },
        write:changes=>updateDatabase(town(''),changes),
        onError:error=>{
          if(expected===generation && String(error?.code).toLowerCase().includes('permission'))rejoin();
        },
      });
      walkSender=createAudienceWalkSender(admitted,{
        nextSequence:()=>++walkSequence,
        async write(patch) {
          requireOwner();
          lastWrite=performance.now();
          await updateDatabase(position,{...patch,at:serverTimestamp()});
        },
        onError:()=>{if(expected===generation)rejoin();},
      });
      // Join already stored the dormant presence. Keep any movement during
      // admission local and publish only cosmetics until a neighbor appears.
      walkSender.update(local);
      publishedCompanion=result.companion || '';
      publishedOutfit=admittedOutfit;
      void syncCompanion();
      onChannel(result);
      stopChannel?.();
      stopChannel=onValue(town('channelSignals/'+channel),scheduleRoster);
      onStatus("online");scheduleRoster();
    } catch {
      if(closed || expected!==generation) return;
      resetConnection();onStatus("offline");
      if(connected) {clearTimeout(retryTimer);retryTimer=setTimeout(()=>enter(expected),4500);}
    }
  }
  teardown.push(onValue(ref(database,".info/serverTimeOffset"),s=>{serverOffset=Number(s.val())||0;}));
  teardown.push(onValue(ref(database,"online/playerSafetyEvents/"+uid),snapshot=>{
    scheduleRoster();notifySeekers?.();
    onSafetyChange(Number(snapshot.val()?.version) || 0);
  }));
  teardown.push(onValue(town("duels/players/"+uid),snapshot=>watchInvite(snapshot.val())));
  if(/^[a-f0-9]{32}$/.test(resumeDuelId)) watchInvite(resumeDuelId);
  teardown.push(onValue(ref(database,".info/connected"),snapshot=>{
    if(closed) return;
    connected=snapshot.val()===true;generation++;resetConnection();
    clearTimeout(retryTimer);
    if(connected) {onStatus("connecting");void enter(generation);}
    else {unbindChannel();onStatus("offline");}
  }));
  // An open matchmaking list can regain a candidate when a pending offer
  // times out. Closed lists and the channel roster need no polling.
  const audit=setInterval(()=>{if(ready)notifySeekers?.();},45000);
  const resume=()=>{
    if(!ready)return;
    if(document.hidden)void flushWalk().catch(()=>{});
    else notifySeekers?.();
  };
  document.addEventListener('visibilitychange',resume);
  function close() {
    if(closed) return;
    if(ready && currentInvite?.state==="pending") void call({action:"cancel",id:currentInvite.id,pendingOnly:true}).catch(()=>{});
    const departure=connected && channel?call({action:"leave",sid,channel}):Promise.resolve();
    closed=true;generation++;resetConnection();
    clearTimeout(refreshTimer);clearTimeout(retryTimer);clearTimeout(expireTimer);
    clearInterval(audit);
    teardown.forEach(stop=>stop());requestStop?.();stopChannel?.();
    for(const stop of watchers.values()) stop();
    watchers.clear();visitors.clear();window.removeEventListener("pagehide",close);
    document.removeEventListener('visibilitychange',resume);
    if(connected)void departure.catch(()=>{}).then(()=>removeClaim(seat,disconnectJob,seatJob));
  }
  window.addEventListener("pagehide",close);
  function checkReady() {
    if(!ready) throw new Error("街への接続を待ってから、もう一度お試しください。");
  }
  return {
    sid,update,close,
    syncCat(){catRevision++;void syncCompanion();},
    async loadOwnedStamps() {
      checkReady();
      return (await call({action:"stampList",sid})).stampIds;
    },
    async sendStamp(stampId) {
      checkReady();
      const expected=generation;
      await flushWalk();
      const {stamp}=await call({action:"sendStamp",sid,stampId,id:randomId()});
      if(!closed && ready && generation===expected)receiveStamp("self",stamp);
    },
    watchSeekers(change) {
      notifySeekers=change;
      const stop=onValue(town('seekerSignal'),change,change);
      return ()=>{stop();if(notifySeekers===change)notifySeekers=null;};
    },
    async listSeekers() {
      checkReady();
      const expected=generation,people=new Map();
      let after='',enabled=false;
      do {
        const page=await call({action:'seekers',sid,after});
        if(closed || generation!==expected)throw new Error('街への接続が変わりました。');
        enabled=page.enabled===true;
        for(const peer of page.peers) {
          const prior=people.get(peer.actor);
          if(!prior || prior.at<peer.at)people.set(peer.actor,peer);
        }
        after=page.after;
      } while(after);
      return {enabled,peers:[...people.values()].sort((a,b)=>a.channel-b.channel || a.name.localeCompare(b.name,'ja') || a.id.localeCompare(b.id))};
    },
    setSeeking(enabled) {checkReady();return call({action:'seeking',sid,enabled});},
    async invite(target,mode) {checkReady();await flushWalk();return call({action:"invite",sid,target,id:randomId(),...(mode?{mode}:{})});},
    async respond(id,accept) {checkReady();await flushWalk();return call({action:"respond",sid,id,accept});},
    cancel:id=>call({action:"cancel",id}),
  };
}
