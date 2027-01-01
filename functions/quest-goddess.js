"use strict";

const {randomBytes} = require("node:crypto");
const {FieldValue} = require("firebase-admin/firestore");
const {createGoddessFight,playGoddessTurn} = require("./quest-engine/goddess-combat.mjs");
const {combatStats,newYearGrants}=require("./quest-engine/dungeon-battle.mjs");
const {newYearView}=require("./quest-new-year");
const {expireCast} = require("./quest-fishing");
const {cleanName,updateQuestZone} = require("./quest-civic");
const {goddessCalendar,stageGoddessStart,stageGoddessResult,readGoddessRanking,
  stageGoddessSeals,sealShards,drainOverdueSeals} = require("./quest-goddess-ranking");

const GODDESS_ACTIONS = new Set(["goddessPortal","goddessStart","goddessTurn"]);
const ATTEMPT_MS = 10 * 60_000;
const operationId = /^[A-Za-z0-9_-]{16,64}$/;

function activeGoddess(raw,at) {
  const active=raw?.goddess?.active;
  return active?.expiresAt>at ? active : null;
}

// Keep the RNG cursor, rolled equipment stats and internal account IDs on the server.
function visibleAttempt(attempt) {
  if(!attempt)return null;
  const {id,revision,day,weekStart,startedAt,expiresAt,finishedAt,score,status,mode,combat,shards}=attempt;
  const {turn,hp,maxHp,intent,nextIntent,canForecast,opening,pearlReady,messages,last}=combat;
  return {id,revision,day,weekStart,startedAt,expiresAt,finishedAt,score,status,mode,...(shards!=null?{shards}:{}),
    combat:{turn,hp,maxHp,intent,nextIntent:canForecast?nextIntent:null,canForecast,opening,pearlReady,messages,last,score,status}};
}

function createGoddessService({firestore,realtime,HttpsError,getRules,now=Date.now}) {
  const fail=(code,message)=>{throw new HttpsError(code,message);};
  async function assertNoDuel(uid,last,at) {
    if(!realtime)return;
    const duels=realtime.ref("questTown/duels");
    const current=(await duels.child("players/"+uid).get()).val();
    const ids=new Set([current,last?.id].filter(Boolean));
    for(const id of ids) {
      const duel=(await duels.child("requests/"+id).get()).val();
      if(duel?.state!=="accepted")continue;
      let busy=duel.expiresAt>at;
      if(duel.roomId) {
        // Binding removes the per-player invite pointer before creating the room.
        const room=realtime.ref("online/rooms/"+duel.roomId);
        const status=(await room.child("status").get()).val();
        if(status) {
          busy=false;
          if(status==="active" || status==="offered") {
            const [destroyed,expiry]=await Promise.all([room.child("destroyed").get(),
              status==="offered" && room.child("expiresAt").get()]);
            busy=!destroyed.val() && (status==="active" || expiry.val()>at);
          }
        }
      }
      if(busy)fail("failed-precondition","貼り合いの対戦が終わってから異空間に入ってください。");
    }
  }

  async function transact(uid,data,repairOnly=false) {
    const portal=data.action==="goddessPortal", start=data.action==="goddessStart", turn=data.action==="goddessTurn";
    if(!repairOnly) {
      if(data.expectedUid!==uid)fail("failed-precondition","アカウントが切り替わりました。森の入口を開き直してください。");
      if((!portal && (typeof data.requestId!=="string" || !operationId.test(data.requestId))) ||
        (start && (typeof data.expectedDay!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(data.expectedDay))) ||
        (turn && (typeof data.encounterId!=="string" || !/^[a-f0-9]{32}$/.test(data.encounterId) || !Number.isInteger(data.revision) || data.revision<0 ||
        !["attack","guard","tideCall","retreat"].includes(data.command)))) {
        fail("invalid-argument","女神戦の操作内容を確認してください。");
      }
    }
    const ref=firestore.collection("questInventories").doc(uid);
    const receipt=start?ref.collection("goddessStarts").doc(data.requestId):null;
    const id=start?randomBytes(16).toString("hex"):null, seed=start?randomBytes(4).readUInt32LE():null;
    const rules=start?await getRules():null;
    const result=await firestore.runTransaction(async tx=>{
      const [snapshot,prior]=await Promise.all([tx.get(ref),receipt && tx.get(receipt)]);
      const raw=snapshot.data() || {}, time=now(), calendar=goddessCalendar(time);
      let sequence=raw.sequence || 0;
      const history={active:null,lastResult:null,...raw.goddess};
      let finished=null,created=null,changed=false;
      const unlock=(raw.adventure?.grade || 0)>=1;
      const active=history.active;
      if(active && active.expiresAt<=time) {
        finished={...active,status:"expired",finishedAt:active.expiresAt};
        history.active=null;history.lastResult=finished;changed=true;
      }
      if(start && !prior?.exists && !history.active && history.lastResult?.day!==calendar.day) {
        if(data.expectedDay!==calendar.day)fail("failed-precondition","日本時間の日付が変わりました。森の入口を開き直してください。");
        if(!unlock)fail("failed-precondition","正規冒険者に初昇級すると挑戦できます。");
        if(raw.run || raw.fishing?.lake?.away || raw.leviathan?.encounter)fail("failed-precondition","街に帰還し、ほかの戦いを終えてから挑戦してください。");
        if(raw.fishing?.cast && !expireCast({...raw.fishing},time))fail("failed-precondition","釣りを終えてから挑戦してください。");
        await assertNoDuel(uid,raw.goddessDuel,time);
        const state=rules.load(raw,false,undefined,time);
        state.newYear=newYearView(raw.newYear,time);
        const game=rules.townGame(state,seed);
        const combat=createGoddessFight(game,seed,calendar.weekStart);
        created={id,playerId:uid,name:cleanName(raw.questDisplayName),mode:"ranked",status:"active",
          day:calendar.day,weekStart:calendar.weekStart,startedAt:time,expiresAt:time+ATTEMPT_MS,
          revision:0,finishedAt:null,score:0,combat};
        // A ten-minute raid can cross midnight. Keep the unboosted values
        // from the same frozen equipment roll for turns after the reset.
        if(newYearGrants(game.newYearRank,"power")) {
          const {attack,defense}=combatStats({...game,hp:0,newYearRank:null});
          created.beforeNewYear={attack,defense};
        }
        history.active=created;changed=true;
      } else if(turn && history.active && history.active.id===data.encounterId && history.active.revision===data.revision) {
        const attempt=history.active;
        if(attempt.beforeNewYear && attempt.day!==calendar.day) {
          Object.assign(attempt.combat.loadout,attempt.beforeNewYear);
          delete attempt.beforeNewYear;
        }
        const combat=playGoddessTurn(attempt.combat,data.command);
        if(combat===attempt.combat)fail("failed-precondition","この手番では選べない行動です。");
        const next={...attempt,combat,score:combat.score,status:combat.status,revision:attempt.revision+1};
        if(combat.status==="active")history.active=next;
        else {
          finished={...next,finishedAt:time};
          history.active=null;history.lastResult=finished;
        }
        changed=true;
      } else if(turn && data.encounterId!==history.active?.id && data.encounterId!==history.lastResult?.id) {
        fail("failed-precondition","別の女神戦の操作です。最新の手番を確認してください。");
      }

      // Award and inventory transitions share a commit. All ranking reads must precede writes.
      const reward=finished?await stageGoddessResult(tx,firestore,uid,finished,{raw,time}):null;
      if(reward)finished.shards=reward.shards;
      const grants=reward?reward.fields:portal || start || !history.active?
        await stageGoddessSeals(tx,firestore,uid,raw,time):null;
      const namelessShards=grants?.namelessShards ?? raw.namelessShards ?? 0;
      const credited=grants?.namelessSeals ?? raw.namelessSeals;
      const sealAward=namelessShards-(raw.namelessShards ?? 0)-(reward?.personalAward ?? 0);
      if(created) {
        stageGoddessStart(tx,firestore,uid,created);
        tx.create(receipt,{day:created.day,encounterId:created.id});
      }
      if(changed || grants) {
        sequence++;
        if(created || finished)history.zoneSequence=sequence;
        const fields={goddess:history,sequence,updatedAt:time,...grants};
        if(created && raw.goddessDuel)fields.goddessDuel=FieldValue.delete();
        tx.update(ref,fields);
      }
      const todayResult=history.lastResult?.day===calendar.day?history.lastResult:null;
      const zone=raw.run || history.active?"dungeon":raw.fishing?.lake?.away?"lake":"town";
      const pendingZone=history.zoneSequence>(raw.goddessZonePublished || 0)?history.zoneSequence:0;
      // Keep rank reads out of ongoing combat and standard shop calls.
      return {sequence,zone,pendingZone,credited,goddess:{...calendar,serverNow:time,unlocked:unlock,
        namelessShards,sealAward,sealShards:credited?.[calendar.weekStart]?.paid ?? 0,
        available:history.active?.day!==calendar.day && !todayResult,active:visibleAttempt(history.active),
        todayResult:visibleAttempt(todayResult),lastResult:visibleAttempt(history.lastResult)}};
    });
    if(realtime && result.pendingZone) {
      await updateQuestZone(realtime,uid,result.zone,result.sequence);
      // If a response or either DB is interrupted, the next state/portal read repairs the
      // same transition. A late publication can never acknowledge a newer transition.
      await firestore.runTransaction(async tx=>{
        const [fresh]=await tx.getAll(ref,{fieldMask:["goddess.zoneSequence","goddessZonePublished"]});
        if(fresh.get("goddess.zoneSequence")===result.pendingZone && fresh.get("goddessZonePublished")!==result.pendingZone)
          tx.update(ref,{goddessZonePublished:result.pendingZone});
      });
    }
    if(repairOnly)return result.sequence;
    const goddess=result.goddess;
    if(!goddess.active) {
      Object.assign(goddess,await readGoddessRanking(firestore,uid,goddess.serverNow));
      // Opening the board can itself settle another player's timeout across a threshold.
      // Recheck the cursor under lock only if this participant has just become eligible.
      const overdue=await drainOverdueSeals(firestore,result.credited,goddess.serverNow);
      if(overdue || (goddess.best && goddess.sealShards<sealShards(goddess.community.damage))) {
        const extra=await firestore.runTransaction(async tx=>{
          const raw=(await tx.get(ref)).data();
          if(raw.sequence!==result.sequence)return null;
          const fields=await stageGoddessSeals(tx,firestore,uid,raw,goddess.serverNow);
          if(!fields)return null;
          const sequence=raw.sequence+1;
          tx.update(ref,{...fields,sequence,updatedAt:now()});
          return {sequence,namelessShards:fields.namelessShards,sealShards:fields.namelessSeals[goddess.weekStart]?.paid ?? 0,
            sealAward:goddess.sealAward+fields.namelessShards-(raw.namelessShards ?? 0)};
        });
        if(extra) {
          result.sequence=extra.sequence;
          goddess.namelessShards=extra.namelessShards;
          goddess.sealShards=extra.sealShards;
          goddess.sealAward=extra.sealAward;
        }
      }
    }
    return {ownerUid:uid,sequence:result.sequence,serverNow:goddess.serverNow,goddess};
  }
  return {perform:(uid,data)=>transact(uid,data),repair:uid=>transact(uid,{},true)};
}

module.exports={GODDESS_ACTIONS,activeGoddess,createGoddessService,stageGoddessSeals};
