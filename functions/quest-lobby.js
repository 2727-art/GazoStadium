"use strict";

const crypto = require("node:crypto");
const {companionAppearance}=require("./quest-engine/companions.mjs");
const {GEAR_CATALOG,GEAR_SLOTS}=require("./quest-engine/gear-catalog.mjs");
const {namelessArt}=require("./quest-nameless-art");
const {applyNamelessSet}=require("./quest-nameless-effects");
const PRODUCTS = require("./product-catalog");
const {cleanName,renameQuestRecords,readQuestBoard,registerAttendance,syncSessionGrade,syncSessionLeviathan}=require("./quest-civic");
const {readGoddessRanking}=require("./quest-goddess-ranking");
const {createQuestChannels,CHANNEL_CAPACITY}=require("./quest-channels");
const {SESSION_TTL}=require("./quest-roster-events");
const INVITE_TTL = 60000;
const PREPARATION_TTL = 600000;
const STAMP_COOLDOWN = 2000;
const STAMP_DURATION = 4000;
const ID = /^[a-f0-9]{32}$/;

function publicCompanion(pet){
  return Number.isInteger(pet?.coatId)&&pet.coatId>=0&&pet.coatId<6&&[0,1,2].includes(pet.selectedForm)
    ?{coatId:pet.coatId,selectedForm:pet.selectedForm}:null;
}

// Keep the public snapshot independent from player IDs, item IDs, bag contents,
// saved presets and random abilities. Only visible designs and worn gear travel.
function publicOutfit(snapshot) {
  const equipped=snapshot.get("equipped"),gear=snapshot.get("gear");
  if(!equipped || !Array.isArray(gear))return null;
  const wardrobe=snapshot.get("wardrobe"),known=new Set(wardrobe?.unlocked || []);
  const worn={},skins={},levels={},art={};
  for(const slot of GEAR_SLOTS) {
    const item=gear.find(g=>g.id===equipped[slot]);
    if(item && GEAR_CATALOG[item.gearId]?.slot===slot) {
      worn[slot]=item.gearId;
      if(GEAR_CATALOG[item.gearId].origin==="nameless") {
        const {look}=namelessArt(slot,item.level,gear);
        if(look) {
          art[slot]=look;
          if(item.level)levels[slot]=item.level;
        }
      } else if(Number.isInteger(item.level) && item.level>0 && item.level<=3)levels[slot]=item.level;
    }
    const skin=wardrobe?.skins?.[slot],design=GEAR_CATALOG[skin];
    if(known.has(skin) && design?.origin==="wardrobe" && design.slot===slot)skins[slot]=skin;
  }
  const hideHead=wardrobe?.hideHead===true;
  for(const slot of Object.keys(art))if(skins[slot] || (slot==="head" && hideHead))delete art[slot];
  if(art.head && Object.keys(art).length!==GEAR_SLOTS.length)art.head=art.head.slice(0,32);
  const outfit={worn,levels,skins,hideHead,effects:wardrobe?.effects!==false};
  if(Object.keys(art).length) {
    outfit.art=art;
    // Compute from the server's worn slots, never from the join payload.
    const parts=Object.fromEntries(GEAR_SLOTS.filter(slot=>GEAR_CATALOG[worn[slot]]?.origin==="nameless")
      .map(slot=>[slot,{gearId:worn[slot],level:levels[slot] || 0,nameless:{}}]));
    const rings=Object.values(applyNamelessSet(parts))[0]?.nameless.rings;
    if(rings?.hp)outfit.glow=rings.combat?2:1;
  }
  return JSON.stringify(outfit);
}

function createQuestLobbyService({realtime, firestore, playerSafety, ownedProductIds, onDuelAccepted, HttpsError, now = Date.now}) {
  const town = realtime.ref("questTown");
  const session = id => town.child("sessions/" + id);
  const duels = town.child("duels");
  const channels = createQuestChannels({realtime,now});
  const fail = (code, message) => {throw new HttpsError(code, message);};
  const validateId = id => {
    if (typeof id !== "string" || !ID.test(id)) fail("invalid-argument", "街の接続情報を確認できません。");
    return id;
  };
  const nameOf = cleanName;
  async function requireTown(uid,name,withAppearance=false,forDuel=false) {
    const inventory=firestore.collection("questInventories").doc(uid);
    const check=snapshot=>{
      if(snapshot.get("fishing.lake.away"))fail("failed-precondition","街の船着き場に戻ってください。");
      if(snapshot.get("run") || snapshot.get("goddess.active.expiresAt")>now())fail("failed-precondition","探索中の冒険者は街での操作ができません。");
      const leviathan=snapshot.get("leviathan.encounter.phase")==="battle";
      if(forDuel && leviathan)fail("failed-precondition","リヴァイアサンとの交戦が終わると対戦を申し込めます。");
      const sequence=snapshot.get("sequence") || 0;
      if(!withAppearance)return sequence;
      const companion=companionAppearance(snapshot.get("companions.active"),snapshot.get("companions.support")) || null;
      const cat=publicCompanion(snapshot.get("fishing.lake.companion"));
      return {sequence,leviathan,grade:snapshot.get("adventure.grade") ?? 0,companion,cat,outfit:publicOutfit(snapshot),
        companionAt:snapshot.updateTime?.toMillis() || 0};
    };
    if(name===undefined)return check(await inventory.get());
    return firestore.runTransaction(async tx=>{
      const snapshot=await tx.get(inventory),sequence=check(snapshot);
      if(snapshot.get("questDisplayName")!==name){
        tx.set(inventory,{questDisplayName:name},{merge:true});
        renameQuestRecords(tx,firestore,uid,snapshot.get("questRecords"),name);
      }
      return sequence;
    });
  }
  const live = data => data?.uid && data.presence?.at > now() - SESSION_TTL;
  const paidStamp = id => typeof id === "string" && Object.hasOwn(PRODUCTS,id) && PRODUCTS[id].type === "stamp";
  // Signals carry no names, session IDs or coordinates. Old browser tabs still
  // use the global arrival signal; new tabs watch only their channel and an open directory.
  const signal = path => town.child(path).set(crypto.randomBytes(8).toString("hex"));
  async function notifyChannel(channel) {
    await Promise.all([signal("channelSignals/"+channel),signal("arrival")]);
  }
  async function requireSession(uid,sid,renew=false) {
    const ref=session(sid), own=(await ref.get()).val();
    if (!live(own) || own.uid!==uid) fail("failed-precondition","街に入り直してください。");
    // Already-open clients keep sending roster requests using their pre-release session.
    if (!own.channel) {
      const sequence=await requireTown(uid);
      const {channel}=await channels.assign(uid,sid,undefined,sequence);
      const migrated=(await ref.transaction(current=>{
        if (!live(current) || current.uid!==uid || current.channel) return current;
        return {...current,channel,townSequence:sequence,viewers:null};
      })).snapshot.val();
      if (migrated?.channel!==channel || migrated.uid!==uid) {
        await channels.release(uid,sid,channel,sequence);
        fail("failed-precondition","街に入り直してください。");
      }
      await notifyChannel(channel);
      return migrated;
    }
    const seated=renew?await channels.touch(uid,sid,own.channel):await channels.isMember(uid,sid,own.channel);
    if (!seated) fail("failed-precondition","街に入り直してください。");
    return own;
  }
  async function stampList(uid,data) {
    await Promise.all([requireSession(uid,validateId(data.sid)),requireTown(uid)]);
    return {stampIds:[...await ownedProductIds(uid)].filter(paidStamp).sort()};
  }
  async function sendStamp(uid,data) {
    const sid=validateId(data.sid),id=validateId(data.id),stampId=data.stampId;
    if (!paidStamp(stampId)) fail("invalid-argument","購入済みのスタンプを選んでください。");
    await requireSession(uid,sid);
    const purchases=firestore.collection("economyPurchases").doc(uid).collection("items");
    const [legacy,purchase]=await Promise.all([
      realtime.ref(`online/economy/${uid}/inventory/${stampId}`).get(),purchases.doc(stampId).get(),
    ]);
    if (legacy.val()!==true && (!purchase.exists || (purchase.get("productId") || purchase.id)!==stampId)) {
      // Older purchase records may identify the product by its field instead of the document ID.
      if ((await purchases.where("productId","==",stampId).limit(1).get()).empty)
        fail("permission-denied","このスタンプを購入していません。");
    }
    const inventory=firestore.collection("questInventories").doc(uid);
    const stamp=await firestore.runTransaction(async tx=>{
      const state=await tx.get(inventory);
      if (state.get("run") || state.get("fishing.lake.away")) fail("failed-precondition","街にいる間にスタンプを送れます。");
      const last=state.get("townStamp"),at=now();
      if (last?.id===id && last.sid===sid && last.stampId===stampId)
        return {id,stampId,sentAt:last.sentAt,expiresAt:last.sentAt+STAMP_DURATION};
      // Keep recent request IDs across tabs so a delayed retry cannot replay an older bubble.
      const recent=Object.fromEntries(Object.entries(last?.recent || {}).filter(([,time])=>time>at-SESSION_TTL));
      if (last?.id===id || Object.hasOwn(recent,id)) fail("already-exists","このスタンプの送信は処理済みです。");
      if (last && at-last.sentAt<STAMP_COOLDOWN) fail("resource-exhausted","スタンプは2秒に1回送れます。");
      if (last && last.sentAt>at-SESSION_TTL) recent[last.id]=last.sentAt;
      tx.set(inventory,{townStamp:{id,sid,stampId,sentAt:at,recent}},{mergeFields:["townStamp"]});
      return {id,stampId,sentAt:at,expiresAt:at+STAMP_DURATION};
    });
    if (stamp.expiresAt>now()) {
      const result=await session(sid).transaction(row=>{
        if (!live(row) || row.uid!==uid || row.stamp?.sentAt>=stamp.sentAt) return row;
        return {...row,stamp};
      });
      const row=result.snapshot.val();
      if (!live(row) || row.uid!==uid) fail("failed-precondition","街に入り直してください。");
    }
    return {stamp};
  }
  async function checkPlayers(a, b, uid, sid, target, remote, requireNearby) {
    if (!live(a) || a.uid !== uid || !live(b) || b.uid === uid) fail("failed-precondition", "相手はすでに街を離れています。");
    const seats=await Promise.all([channels.isMember(uid,sid,a.channel),channels.isMember(b.uid,target,b.channel)]);
    if (!seats.every(Boolean)) fail("failed-precondition","相手はすでに街を離れています。");
    if (remote && !b.seeking) fail("failed-precondition","相手は対戦希望を取り下げました。");
    if (!remote && a.channel!==b.channel) fail("failed-precondition","同じチャンネルの相手に話しかけてください。");
    if (!remote && requireNearby) {
      if (a.presence.sharing===false || b.presence.sharing===false) fail("failed-precondition","街の位置を同期しています。");
      if (Math.abs(a.presence.x-b.presence.x)+Math.abs(a.presence.y-b.presence.y)>2) {
        fail("failed-precondition", "相手の近くまで歩いてから話しかけてください。");
      }
    }
  }
  async function join(uid, data) {
    const sid = validateId(data.sid);
    if (!Number.isInteger(data.x) || data.x<0 || data.x>23 || !Number.isInteger(data.y) || data.y<0 || data.y>15) {
      fail("invalid-argument", "街の位置を確認できません。");
    }
    const avatar = data.avatar === undefined ? "hero" : data.avatar;
    if (avatar !== "hero" && avatar !== "heroine") {
      fail("invalid-argument", "冒険者の姿を選んでください。");
    }
    const gearLevel=slot=>{
      const level=data[slot+"Level"];
      if (level===undefined) return 0;
      const gear=typeof data[slot]==="string" && GEAR_CATALOG[data[slot]];
      if (!Number.isInteger(level) || level<0 || level>3 || ((data[slot]==="none" || gear?.permanent) && level!==0)) {
        fail("invalid-argument","装備の強化段階を確認してください。");
      }
      return level;
    };
    const shieldLevel=gearLevel("shield"),weaponLevel=gearLevel("weapon");
    const name=nameOf(data.name);
    const {sequence:townSequence,grade,companion,cat,companionAt,leviathan,outfit}=await requireTown(uid,name,true);
    const appearance=slot=>{
      const value=data[slot];
      if (value==="iron" || value==="none") return value;
      const gear=typeof value==="string" && GEAR_CATALOG[value];
      if(gear?.origin==="nameless")return "iron";
      return gear?.origin!=="wardrobe" && (gear?.rank || gear?.permanent) && gear.slot===slot ? value : "wood";
    };
    const presence = {name, x:data.x,y:data.y, fishing:data.fishing===true,
      facing:["up","down","left","right"].includes(data.facing) ? data.facing : "down",
      shield:appearance("shield"),weapon:appearance("weapon"),shieldLevel,weaponLevel,avatar,at:now()};
    if (data.soloWalk===true) presence.sharing=false;
    if(companion)presence.companion=companion;
    if(cat)presence.cat=cat;
    const previous=(await session(sid).get()).val();
    if (previous && previous.uid!==uid) fail("already-exists","街への接続をやり直してください。");
    const resume=live(previous) && previous.channel && await channels.isMember(uid,sid,previous.channel);
    const preference=data.preferredChannel ?? (data.returning===true?true:undefined);
    const seat=await channels.assign(uid,sid,preference,townSequence);
    let admitted;
    try {
      const entry=await session(sid).transaction(old=>{
        if (old && (old.uid!==uid || old.townSequence>townSequence)) return old;
        const newer=old?.companionAt>companionAt;
        const currentPresence={...presence,grade:Math.max(grade,old?.presence?.grade || 0) || null,
          outfit:newer?old.presence?.outfit ?? null:outfit};
        const newerBoss=(old?.leviathanSequence ?? -1)>townSequence;
        if(newerBoss?old.presence?.leviathan:leviathan)currentPresence.leviathan=true;
        if(newer)currentPresence.companion=old.presence.companion || null;
        if(newer)currentPresence.cat=old.presence.cat || null;
        return {...(resume && old?.channel===seat.channel?old:{}),uid,townSequence,channel:seat.channel,
          presence:currentPresence,leviathanSequence:newerBoss?old.leviathanSequence:townSequence,
          companionAt:newer?old.companionAt:companionAt};
      });
      admitted=entry.snapshot.val();
      if (admitted?.uid!==uid || admitted?.townSequence!==townSequence) {
        fail("failed-precondition","街への接続をやり直してください。");
      }
      // Reuse the existing post-admission town check to close the gap when
      // promotion published after the first read but before this session existed.
      const latest=await requireTown(uid,undefined,true);
      if(latest.outfit!==(admitted.presence.outfit ?? null) || latest.companion!==(admitted.presence.companion ?? null) ||
         latest.cat?.coatId!==admitted.presence.cat?.coatId || latest.cat?.selectedForm!==admitted.presence.cat?.selectedForm){
        admitted=await refreshAppearance(uid,sid,seat.channel,latest);
      }
      if(latest.leviathan!==Boolean(admitted.presence.leviathan)) {
        admitted=(await syncSessionLeviathan(session(sid),uid,latest.leviathan,latest.sequence)).snapshot.val();
        if(!live(admitted) || admitted.uid!==uid)fail("failed-precondition","街に入り直してください。");
      }
      if(latest.grade>(admitted.presence.grade || 0)) {
        const updated=await syncSessionGrade(session(sid),uid,latest.grade);
        admitted=updated.snapshot.val();
        if(!live(admitted) || admitted.uid!==uid)fail("failed-precondition","街に入り直してください。");
      }
    } catch(error) {
      await Promise.all([channels.release(uid,sid,seat.channel,townSequence),
        session(sid).transaction(row=>row?.uid===uid && row.townSequence===townSequence && row.channel===seat.channel?null:row)]);
      throw error;
    }
    await notifyChannel(seat.channel);
    return {name:presence.name,channel:seat.channel,channelSize:seat.channelCount,capacity:CHANNEL_CAPACITY,
      companion:admitted.presence.companion || null,grade:admitted.presence.grade ?? 0};
  }
  async function refreshAppearance(uid,sid,channel,{grade,companion,cat,companionAt,outfit}) {
    const updated=await session(sid).transaction(row=>{
      // An Admin SDK instance with a cold transaction cache sees null first.
      // Returning null allows RTDB to supply the current value and retry.
      if(!row)return null;
      if(!live(row) || row.uid!==uid || row.channel!==channel || row.companionAt>companionAt)return row;
      return {...row,companionAt,presence:{...row.presence,companion,cat,outfit,grade:Math.max(row.presence.grade || 0,grade) || null}};
    });
    const row=updated.snapshot.val();
    if(!live(row) || row.uid!==uid || row.channel!==channel)fail("failed-precondition","街に入り直してください。");
    return row;
  }
  async function refreshCompanion(uid,data) {
    const sid=validateId(data.sid);
    const [own,latest]=await Promise.all([requireSession(uid,sid),requireTown(uid,undefined,true)]);
    const row=await refreshAppearance(uid,sid,own.channel,latest);
    return {companion:row.presence.companion || null,grade:row.presence.grade ?? 0};
  }
  async function leave(uid,data) {
    const sid=validateId(data.sid), ref=session(sid);
    const previous=(await ref.get()).val();
    if (previous && previous.uid!==uid) fail("permission-denied","街への接続を確認できません。");
    const channel=previous?.channel ?? data.channel;
    if (previous?.channel)
      await ref.transaction(row=>row?.uid===uid && row.channel===channel && row.townSequence===previous.townSequence?null:row);
    await channels.release(uid,sid,channel,previous?.townSequence);
    const pointer=(await duels.child("players/"+uid).get()).val();
    if (pointer) {
      const inv=(await duels.child("requests/"+pointer).get()).val();
      if (inv?.state==="pending" && ((inv.fromUid===uid && inv.fromSession===sid) || (inv.toUid===uid && inv.toSession===sid)))
        await cancel(uid,pointer,true);
    }
    return {ok:true};
  }
  async function roster(uid, data) {
    const sid=validateId(data.sid),own=await requireSession(uid,sid,true);
    const occupants=await channels.occupants(own.channel);
    const reads=[];
    for (const [owner,sessionIds] of occupants) {
      for (const id of sessionIds) {
        reads.push(id===sid ? {id,owner,row:own} : session(id).get().then(snapshot=>({id,owner,row:snapshot.val()})));
      }
    }
    const newest=new Map(),activeSessions=new Map(),legacyOwners=new Set();
    for (const {id,owner,row} of await Promise.all(reads)) {
      if (!live(row) || row.uid!==owner || row.channel!==own.channel) continue;
      activeSessions.set(id,owner);
      if (row.presence.sharing===undefined) legacyOwners.add(owner);
      if ((newest.get(owner)?.at ?? -1)<row.presence.at)
        newest.set(owner,{id,uid:owner,at:row.presence.at,sharing:row.presence.sharing,viewers:row.viewers});
    }
    const peers=await playerSafety.filterVisible(uid,[...newest.values()].filter(p=>p.uid!==uid),p=>p.uid);
    const soloWalk=data.soloWalk===true;
    const listed=await Promise.all(peers.map(async peer=>{
      const pair=playerSafety.pairIdFor(uid,peer.uid);
      const granted=peer.viewers?.[uid];
      if ((soloWalk || peer.sharing!==false) && granted?.sessionBound && activeSessions.get(granted.sid)===uid) return peer;
      const noticeId=crypto.randomBytes(8).toString("hex");
      const result=await session(peer.id).transaction(current=>{
        if (!live(current) || current.uid!==peer.uid || current.channel!==own.channel) return current;
        // A legacy browser draws every returned pose. Let other peers appear
        // immediately, then notify this channel when the dormant peer is ready.
        if (!soloWalk && current.presence.sharing===false) {
          // A previous wake may still be finishing. A fresh token keeps that
          // caller from clearing the notice for this admission.
          return {...current,legacyPosePending:noticeId};
        }
        const viewers=Object.fromEntries(Object.entries(current.viewers || {}).filter(([viewer,grant])=>
          grant.until>now() || (grant.sessionBound && activeSessions.get(grant.sid)===viewer)));
        // Rules check both live seats, channel, viewer identity and contact gate
        // on reads. The grant ends with either membership, even across tabs.
        viewers[uid]={sid,pair,sessionBound:true,until:now()+120000};
        return {...current,viewers};
      });
      const row=result.snapshot.val();
      return live(row) && row.uid===peer.uid && row.channel===own.channel && (soloWalk || row.presence.sharing!==false) ? peer : null;
    }));
    return {peers:listed.filter(Boolean).map(({id,uid:peerUid,at})=>({id,at,actor:peerKey(sid,peerUid)})),
      ...(soloWalk && peers.some(peer=>legacyOwners.has(peer.uid))?{hasLegacyObservers:true}:{}),
      after:"",channel:own.channel,channelSize:newest.size,capacity:CHANNEL_CAPACITY};
  }
  async function poseReady(uid,data) {
    const sid=validateId(data.sid),own=await requireSession(uid,sid);
    const notice=own.legacyPosePending;
    if (notice && own.presence.sharing===true) {
      // Reusing the same token coalesces retries. Keep it pending if notifying
      // fails; compare before clearing so a later admission keeps its signal.
      await town.update({["channelSignals/"+own.channel]:notice,arrival:notice});
      await session(sid).child("legacyPosePending").transaction(token=>token===notice?null:token);
    }
    return {ok:true};
  }
  function peerKey(sid,uid) {
    return crypto.createHash("sha256").update(JSON.stringify([sid,uid])).digest("hex").slice(0,32);
  }
  async function setSeeking(uid,data) {
    const sid=validateId(data.sid);
    if (typeof data.enabled!=="boolean") fail("invalid-argument","対戦希望を選んでください。");
    const [own]=await Promise.all([requireSession(uid,sid),requireTown(uid,undefined,false,data.enabled)]);
    let changed=false;
    const result=await session(sid).transaction(row=>{
      changed=false;
      if (!live(row) || row.uid!==uid || row.channel!==own.channel || (row.seeking===true)===data.enabled) return row;
      changed=true;
      return {...row,seeking:data.enabled || null,seekingAt:data.enabled?now():null};
    });
    const current=result.snapshot.val();
    if (!live(current) || current.uid!==uid || current.channel!==own.channel)
      fail("failed-precondition","街に入り直してください。");
    if (!data.enabled) {
      const pending=(await duels.child("players/"+uid).get()).val();
      if (pending) {
        const inv=(await duels.child("requests/"+pending).get()).val();
        if (inv?.mode==="seeking" && inv.toSession===sid && inv.state==="pending") await cancel(uid,pending,true);
      }
    }
    if (changed) await signal("seekerSignal");
    return {enabled:data.enabled};
  }
  async function seekers(uid,data) {
    const sid=validateId(data.sid);
    const [own]=await Promise.all([requireSession(uid,sid),requireTown(uid)]);
    let query=town.child("sessions").orderByChild("seeking");
    query=data.after?query.startAfter(true,validateId(data.after)):query.startAt(true);
    const list=await query.endAt(true).limitToFirst(25).get();
    let count=0,after="",more=false;
    const candidates=[];
    list.forEach(item=>{
      if (++count>24) {more=true;return;}
      after=item.key;
      const row=item.val();
      if (live(row) && row.uid!==uid && row.seeking===true && !row.presence.leviathan)
        candidates.push({id:item.key,uid:row.uid,name:row.presence.name,channel:row.channel,at:row.presence.at});
    });
    const safe=await playerSafety.filterVisible(uid,candidates,p=>p.uid);
    const active=await Promise.all(safe.map(async peer=>{
      if (!await channels.isMember(peer.uid,peer.id,peer.channel)) return null;
      const pointer=(await duels.child("players/"+peer.uid).get()).val();
      const invite=pointer && (await duels.child("requests/"+pointer).get()).val();
      if (invite && invite.expiresAt>now() && ["pending","accepted"].includes(invite.state)) return null;
      return {id:peer.id,name:peer.name,channel:peer.channel,at:peer.at,actor:peerKey(sid,peer.uid)};
    }));
    return {enabled:own.seeking===true,peers:active.filter(Boolean),after:more?after:""};
  }
  function clearPointers(state, invite, id) {
    for (const uid of [invite.fromUid,invite.toUid]) {
      if (state.players[uid] === id) delete state.players[uid];
    }
  }
  async function mutate(id, change) {
    let error;
    const result = await duels.transaction(current=>{
      error=null;
      const state={requests:{...current?.requests},players:{...current?.players}};
      const at=now();
      for (const [key,inv] of Object.entries(state.requests)) {
        if (inv.expiresAt>at) continue;
        clearPointers(state,inv,key);
        delete state.requests[key];
      }
      // Returning the current value also handles an initially cold SDK transaction cache.
      try {change(state,at);}
      catch (e) {error=e;return current;}
      return state;
    });
    if (error) throw error;
    return result.snapshot.child("requests/"+id).val();
  }
  async function invite(uid, data) {
    const sid=validateId(data.sid), target=validateId(data.target), id=validateId(data.id);
    const [a,b]=await Promise.all([session(sid).get(),session(target).get()]).then(values=>values.map(v=>v.val()));
    const remote=data.mode==="seeking";
    await checkPlayers(a,b,uid,sid,target,remote,true);
    await Promise.all([requireTown(uid,undefined,false,true),requireTown(b.uid,undefined,false,true),playerSafety.assertAllowed(uid,b.uid)]);
    await mutate(id,(state,at)=>{
      const existing=state.requests[id];
      if (existing?.fromUid===uid && existing?.toSession===target) return;
      if (existing || state.players[uid] || state.players[b.uid]) fail("failed-precondition","いまは別の対戦申込があります。");
      state.requests[id]={fromUid:uid,toUid:b.uid,fromSession:sid,toSession:target,fromName:a.presence.name,toName:b.presence.name,
        ...(remote?{mode:"seeking"}:{}),state:"pending",expiresAt:at+INVITE_TTL};
      state.players[uid]=id; state.players[b.uid]=id;
    });
    if (remote) {
      const latest=(await session(target).get()).val();
      if (!live(latest) || latest.uid!==b.uid || !latest.seeking) {
        await cancel(uid,id,true);
        fail("failed-precondition","相手は対戦希望を取り下げました。");
      }
    }
    if (remote || a.seeking || b.seeking) await signal("seekerSignal");
    return {id};
  }
  async function getDuel(uid,id) {
    const row=(await duels.child("requests/"+validateId(id)).get()).val();
    if (!row || (row.fromUid!==uid && row.toUid!==uid) || row.expiresAt<=now()) fail("failed-precondition","この対戦申込は終了しました。");
    return row;
  }
  async function respond(uid,data) {
    const id=validateId(data.id), sid=validateId(data.sid);
    const row=await getDuel(uid,id);
    if (row.toUid!==uid || row.toSession!==sid || typeof data.accept!=="boolean") fail("permission-denied","この対戦申込には応答できません。");
    if (data.accept && row.state!=="accepted") {
      const [a,b]=await Promise.all([session(sid).get(),session(row.fromSession).get()]).then(values=>values.map(v=>v.val()));
      if (a?.uid!==uid || b?.uid!==row.fromUid) fail("failed-precondition","対戦を申し込んだ相手は街を離れました。");
      await checkPlayers(b,a,row.fromUid,row.fromSession,sid,row.mode==="seeking",false);
      await Promise.all([requireTown(uid,undefined,false,true),requireTown(row.fromUid,undefined,false,true),playerSafety.assertAllowed(uid,row.fromUid)]);
    }
    let changed=false;
    const response=await mutate(id,(state,at)=>{
      changed=false;
      const inv=state.requests[id];
      if (inv?.state === (data.accept?"accepted":"declined")) return;
      if (inv?.state!=="pending" || inv.toUid!==uid || inv.toSession!==sid) fail("failed-precondition","この対戦申込は終了しました。");
      changed=true;
      state.requests[id]={...inv,state:data.accept?"accepted":"declined",...(data.accept?{acceptedAt:at}:{}),expiresAt:at+(data.accept?PREPARATION_TTL:15000)};
      if (!data.accept) clearPointers(state,inv,id);
    });
    if (data.accept && response?.acceptedAt) {
      const clearListing=(id,owner)=>session(id).transaction(row=>
        row?.uid===owner && row.seeking && row.seekingAt<=response.acceptedAt?{...row,seeking:null,seekingAt:null}:row);
      try {
        await onDuelAccepted?.([response.fromUid,response.toUid],{id,acceptedAt:response.acceptedAt});
      } catch(error) {
        // A fishing challenge can commit between the preflight and RTDB acceptance.
        if(error.code==="failed-precondition" && !response.roomId)await cancel(uid,id);
        throw error;
      }
      await Promise.all([clearListing(response.fromSession,response.fromUid),clearListing(response.toSession,response.toUid)]);
    }
    if (changed) await signal("seekerSignal");
    return {id};
  }
  async function cancel(uid,id,pendingOnly=false) {
    validateId(id);
    let changed=false;
    await mutate(id,(state,at)=>{
      changed=false;
      const inv=state.requests[id];
      if (!inv) return;
      if (inv.fromUid!==uid && inv.toUid!==uid) fail("permission-denied","この対戦申込は操作できません。");
      if (inv.roomId || (pendingOnly && inv.state!=="pending") || !["pending","accepted"].includes(inv.state)) return;
      changed=true;
      state.requests[id]={...inv,state:"cancelled",expiresAt:at+15000};
      clearPointers(state,inv,id);
    });
    if (changed) await signal("seekerSignal");
    return {id};
  }
  async function accepted(uid,id) {
    const row=await getDuel(uid,id);
    if (row.state!=="accepted") fail("failed-precondition","この対戦申込は終了しました。");
    const opponentUid=row.fromUid===uid?row.toUid:row.fromUid;
    await playerSafety.assertAllowed(uid,opponentUid);
    if(row.acceptedAt && onDuelAccepted)await onDuelAccepted([row.fromUid,row.toUid],{id,acceptedAt:row.acceptedAt});
    return {...row,opponentUid,roomId:row.roomId || ""};
  }
  async function bindRoom(uid,id,roomId) {
    await accepted(uid,id);
    await mutate(id,(state)=>{
      const inv=state.requests[id];
      if (inv?.state!=="accepted" || (inv.fromUid!==uid && inv.toUid!==uid) || (inv.roomId && inv.roomId!==roomId)) {
        fail("failed-precondition","この対戦申込はすでに使用されています。");
      }
      state.requests[id]={...inv,roomId};
      clearPointers(state,inv,id);
    });
    return {roomId};
  }
  async function action(uid,data) {
    switch(data.action) {
      case "attendance":return registerAttendance({realtime,firestore,HttpsError,now},uid,validateId(data.sid));
      case "board":{
        await requireTown(uid);
        const [records,goddess]=await Promise.all([readQuestBoard(firestore),readGoddessRanking(firestore,uid,now(),{includeBoard:true})]);
        return {...records,goddess};
      }
      case "rename":{
        await requireSession(uid,validateId(data.sid));
        await requireTown(uid,nameOf(data.name));return {ok:true};
      }
      case "join":return join(uid,data);
      case "companion":return refreshCompanion(uid,data);
      case "leave":return leave(uid,data);
      case "seeking":return setSeeking(uid,data);
      case "seekers":return seekers(uid,data);
      case "stampList":return stampList(uid,data);
      case "sendStamp":return sendStamp(uid,data);
      case "roster":return roster(uid,data);
      case "poseReady":return poseReady(uid,data);
      case "invite":return invite(uid,data);
      case "respond":return respond(uid,data);
      case "cancel":return cancel(uid,data.id,data.pendingOnly===true);
      default:fail("invalid-argument","街での操作を確認できません。");
    }
  }
  return {action,accepted,bindRoom,cancel};
}
module.exports = {createQuestLobbyService,publicOutfit,publicCompanion};
