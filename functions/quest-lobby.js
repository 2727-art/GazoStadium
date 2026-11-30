"use strict";

const crypto = require("node:crypto");
const PRODUCTS = require("./product-catalog");
const {cleanName,renameQuestRecords,readQuestBoard,registerAttendance}=require("./quest-civic");
const SESSION_TTL = 90000;
const INVITE_TTL = 60000;
const PREPARATION_TTL = 600000;
const STAMP_COOLDOWN = 2000;
const STAMP_DURATION = 4000;
const ID = /^[a-f0-9]{32}$/;

function createQuestLobbyService({realtime, firestore, playerSafety, ownedProductIds, onDuelAccepted, HttpsError, now = Date.now}) {
  const town = realtime.ref("questTown");
  const session = id => town.child("sessions/" + id);
  const duels = town.child("duels");
  const fail = (code, message) => {throw new HttpsError(code, message);};
  const validateId = id => {
    if (typeof id !== "string" || !ID.test(id)) fail("invalid-argument", "街の接続情報を確認できません。");
    return id;
  };
  const nameOf = cleanName;
  async function requireTown(uid,name) {
    const inventory=firestore.collection("questInventories").doc(uid);
    const check=snapshot=>{
      if(snapshot.get("run"))fail("failed-precondition","探索中の冒険者は街での操作ができません。");
      return snapshot.get("sequence") || 0;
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
  async function requireSession(uid,sid) {
    const own=(await session(sid).get()).val();
    if (!live(own) || own.uid!==uid) fail("failed-precondition","街に入り直してください。");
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
      if (state.get("run")) fail("failed-precondition","街にいる間にスタンプを送れます。");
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
  function checkPlayers(a, b, uid, requireNearby) {
    if (!live(a) || a.uid !== uid || !live(b) || b.uid === uid) fail("failed-precondition", "相手はすでに街を離れています。");
    if (requireNearby && Math.abs(a.presence.x-b.presence.x)+Math.abs(a.presence.y-b.presence.y)>2) {
      fail("failed-precondition", "相手の近くまで歩いてから話しかけてください。");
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
      if (!Number.isInteger(level) || level<0 || level>3 || (data[slot]==="none" && level!==0)) {
        fail("invalid-argument","装備の強化段階を確認してください。");
      }
      return level;
    };
    const shieldLevel=gearLevel("shield"),weaponLevel=gearLevel("weapon");
    const name=nameOf(data.name);
    const townSequence=await requireTown(uid,name);
    const {GEAR_CATALOG}=await import("./quest-engine/gear-catalog.mjs");
    const appearance=slot=>{
      const value=data[slot];
      if (value==="iron" || value==="none") return value;
      const gear=typeof value==="string" && GEAR_CATALOG[value];
      return gear?.rank && gear.slot===slot ? value : "wood";
    };
    const presence = {name, x:data.x,y:data.y, fishing:data.fishing===true,
      facing:["up","down","left","right"].includes(data.facing) ? data.facing : "down",
      shield:appearance("shield"),weapon:appearance("weapon"),shieldLevel,weaponLevel,avatar,at:now()};
    const entry = await session(sid).transaction(old => old && old.uid !== uid ? old : {...old,uid,presence,townSequence});
    if (entry.snapshot.val()?.uid !== uid) fail("already-exists", "街への接続をやり直してください。");
    try {await requireTown(uid);}
    catch(error) {await session(sid).remove();throw error;}
    // New joins wake current visitors without broadcasting identities or coordinates.
    await town.child("arrival").set(sid);
    // A tab can close between the callable and registration of onDisconnect.
    const stale = await town.child("sessions").orderByChild("presence/at").endAt(now()-SESSION_TTL).limitToFirst(16).get();
    const cleanup = [];
    stale.forEach(item => {
      cleanup.push(item.ref.transaction(old => old && !live(old) ? null : old));
    });
    await Promise.all(cleanup);
    return {name:presence.name};
  }
  async function roster(uid, data) {
    const sid = validateId(data.sid);
    await requireSession(uid,sid);
    const peers = [];
    let query=town.child("sessions").orderByKey();
    if(data.after) query=query.startAfter(validateId(data.after));
    const list=await query.limitToFirst(49).get();
    let read=0, cursor="", more=false;
    list.forEach(row => {
      if(++read>48) {more=true;return;}
      cursor=row.key;
      const p = row.val();
      if (p.uid !== uid && live(p)) peers.push({id:row.key,uid:p.uid,...p.presence});
    });
    const visible = await playerSafety.filterVisible(uid,peers,p=>p.uid);
    // Only the latest tab per player appears on the map.
    const unique = [...new Map(visible.sort((a,b)=>a.at-b.at).map(p=>[p.uid,p])).values()];
    await Promise.all(unique.map(async peer=>{
      const pair = playerSafety.pairIdFor(uid,peer.uid);
      const ref = session(peer.id);
      const state = list.child(peer.id).val();
      if (state.viewers?.[uid]?.sid === sid && state.viewers[uid].until > now()+45000) return;
      await ref.transaction(current => {
        if (!live(current) || current.uid !== peer.uid) return current;
        const viewers = Object.fromEntries(Object.entries(current.viewers || {}).filter(([,grant])=>grant.until>now()));
        viewers[uid]={sid,pair,until:now()+120000};
        return {...current,viewers};
      });
    }));
    return {peers:unique.map(({id,uid:peerUid,at})=>({id,at,
      actor:crypto.createHash("sha256").update(JSON.stringify([sid,peerUid])).digest("hex").slice(0,32)})),
      after:more?cursor:""};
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
    checkPlayers(a,b,uid,true);
    await Promise.all([requireTown(uid),requireTown(b.uid),playerSafety.assertAllowed(uid,b.uid)]);
    await mutate(id,(state,at)=>{
      const existing=state.requests[id];
      if (existing?.fromUid===uid && existing?.toSession===target) return;
      if (existing || state.players[uid] || state.players[b.uid]) fail("failed-precondition","いまは別の対戦申込があります。");
      state.requests[id]={fromUid:uid,toUid:b.uid,fromSession:sid,toSession:target,fromName:a.presence.name,toName:b.presence.name,
        state:"pending",expiresAt:at+INVITE_TTL};
      state.players[uid]=id; state.players[b.uid]=id;
    });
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
      checkPlayers(a,b,uid,false);
      if (b.uid!==row.fromUid) fail("failed-precondition","対戦を申し込んだ相手は街を離れました。");
      await Promise.all([requireTown(uid),requireTown(row.fromUid),playerSafety.assertAllowed(uid,row.fromUid)]);
    }
    const response=await mutate(id,(state,at)=>{
      const inv=state.requests[id];
      if (inv?.state === (data.accept?"accepted":"declined")) return;
      if (inv?.state!=="pending" || inv.toUid!==uid || inv.toSession!==sid) fail("failed-precondition","この対戦申込は終了しました。");
      state.requests[id]={...inv,state:data.accept?"accepted":"declined",...(data.accept?{acceptedAt:at}:{}),expiresAt:at+(data.accept?PREPARATION_TTL:15000)};
      if (!data.accept) clearPointers(state,inv,id);
    });
    if(data.accept && response?.acceptedAt && onDuelAccepted) {
      await onDuelAccepted([response.fromUid,response.toUid],{id,acceptedAt:response.acceptedAt});
    }
    return {id};
  }
  async function cancel(uid,id,pendingOnly=false) {
    validateId(id);
    await mutate(id,(state,at)=>{
      const inv=state.requests[id];
      if (!inv) return;
      if (inv.fromUid!==uid && inv.toUid!==uid) fail("permission-denied","この対戦申込は操作できません。");
      if (inv.roomId || (pendingOnly && inv.state!=="pending") || !["pending","accepted"].includes(inv.state)) return;
      state.requests[id]={...inv,state:"cancelled",expiresAt:at+15000};
      clearPointers(state,inv,id);
    });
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
      case "board":await requireTown(uid);return readQuestBoard(firestore);
      case "rename":{
        await requireSession(uid,validateId(data.sid));
        await requireTown(uid,nameOf(data.name));return {ok:true};
      }
      case "join":return join(uid,data);
      case "stampList":return stampList(uid,data);
      case "sendStamp":return sendStamp(uid,data);
      case "roster":return roster(uid,data);
      case "invite":return invite(uid,data);
      case "respond":return respond(uid,data);
      case "cancel":return cancel(uid,data.id,data.pendingOnly===true);
      default:fail("invalid-argument","街での操作を確認できません。");
    }
  }
  return {action,accepted,bindRoom,cancel};
}
module.exports = {createQuestLobbyService};
