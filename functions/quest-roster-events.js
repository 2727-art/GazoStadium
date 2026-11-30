"use strict";

const {randomUUID}=require("node:crypto");
const SESSION_TTL=90000;

// The deletion trigger covers onDisconnect, dungeon entry, an explicit exit and
// lease expiry. It is not invoked when a character walks or renews a live seat.
async function notifyTownDeparture(realtime,row,eventId=randomUUID()) {
  if(!row) return;
  const changes={};
  if(Number.isSafeInteger(row.channel) && row.channel>0) {
    changes["channelSignals/"+row.channel]=eventId;
    changes.arrival=eventId;
  }
  if(row.seeking)changes.seekerSignal=eventId;
  if(Object.keys(changes).length)await realtime.ref("questTown").update(changes);
}

// A lost connection normally removes its session immediately. Frozen devices
// can retain a socket; recheck each overdue lease inside the transaction so a
// heartbeat that races the query keeps its session.
async function expireTownSessions(realtime,now=Date.now) {
  const cutoff=now()-SESSION_TTL;
  const sessions=realtime.ref("questTown/sessions");
  const due=await sessions.orderByChild("presence/at").endAt(cutoff).limitToFirst(256).get();
  const removals=[];
  due.forEach(item=>{
    removals.push(item.ref.transaction(row=>row && (row.presence?.at || 0)<=cutoff ? null : row));
  });
  await Promise.all(removals);
}

module.exports={SESSION_TTL,notifyTownDeparture,expireTownSessions};
