"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {randomBytes}=require("node:crypto");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getDatabase}=require("firebase-admin/database");
const {getFirestore}=require("firebase-admin/firestore");
const {HttpsError}=require("firebase-functions/v2/https");
const {createQuestLobbyService}=require("../quest-lobby");
const {updateQuestZone}=require("../quest-civic");
const {expireTownSessions,notifyTownDeparture}=require("../quest-roster-events");
const id=()=>randomBytes(16).toString("hex");

test("channel maps isolate movement and same-channel challenges while the town-wide opt-in directory preserves consent",
  {skip:process.env.RUN_QUEST_CHANNELS_EMULATOR!=="1",timeout:90000},async t=>{
    for (const key of ["FIREBASE_DATABASE_EMULATOR_HOST","FIRESTORE_EMULATOR_HOST"])
      assert.match(process.env[key] || "",/^127\.0\.0\.1:\d+$/,"This test runs only on loopback emulators.");
    const project="demo-qch-"+id().slice(0,10);
    const rules=await fetch("http://"+process.env.FIREBASE_DATABASE_EMULATOR_HOST+"/.settings/rules.json?ns="+project+"-default-rtdb",{
      method:"PUT",headers:{Authorization:"Bearer owner","Content-Type":"application/json"},
      body:JSON.stringify(require("../../database.rules.json")),
    });
    assert.equal(rules.ok,true,await rules.text());
    const app=initializeApp({projectId:project,databaseURL:"https://"+project+"-default-rtdb.firebaseio.com"},project);
    const realtime=getDatabase(app),firestore=getFirestore(app),town=realtime.ref("questTown");
    let at=Date.now(),blocked=false,afterPeerScan;
    const blockedPair=(a,b)=>blocked && [a,b].sort().join(":")==="u0:u10";
    const playerSafety={
      pairIdFor:(a,b)=>[a,b].sort().join("-"),
      filterVisible:async(uid,peers,owner)=>{
        const hook=afterPeerScan;afterPeerScan=null;
        if(hook)await hook();
        return peers.filter(p=>!blockedPair(uid,owner(p)));
      },
      assertAllowed:async(a,b)=>{if(blockedPair(a,b))throw new HttpsError("permission-denied","blocked");},
    };
    const lobby=createQuestLobbyService({realtime,firestore,playerSafety,HttpsError,now:()=>at});
    const people=Array.from({length:11},(_,n)=>({uid:"u"+n,sid:id(),name:"旅人"+n}));
    const call=(user,action,data={})=>lobby.action(user.uid,{action,sid:user.sid,...data});
    const join=(user,extra)=>call(user,"join",{name:user.name,x:10,y:10,...extra});
    const send=(from,to,mode)=>call(from,"invite",{target:to.sid,id:id(),mode});
    const respond=(user,duel,accept)=>call(user,"respond",{id:duel.id,accept});
    const opt=(user,enabled)=>call(user,"seeking",{enabled});
    t.after(async()=>{
      await town.remove();
      await Promise.all(people.map(p=>firestore.collection("questInventories").doc(p.uid).delete()));
      await firestore.terminate();
      await deleteApp(app);
    });
    for (const [i,user] of people.entries()) {
      const joined=await join(user);
      assert.equal(joined.channel,i<10?1:2);
      assert.equal(joined.channelSize,i<10?i+1:1);
      assert.equal(joined.capacity,10);
    }
    const local=people[0],remote=people[10];
    const firstMap=await call(local,"roster");
    assert.equal(firstMap.channelSize,10);assert.equal(firstMap.peers.length,9);
    const visiblePeer=town.child("sessions/"+people[1].sid);
    assert.equal((await visiblePeer.child("viewers/"+local.uid+"/sessionBound").get()).val(),true);
    // An old tab can display other residents while a late-join pose is pending.
    const walker=people[1],pose=visiblePeer.child("presence");
    const channelSignal=town.child("channelSignals/1");
    const value=async ref=>(await ref.get()).val();
    const initialAppearance=await join(walker,{soloWalk:true,grade:5});
    assert.equal(initialAppearance.grade,0);
    assert.equal(await value(pose.child("grade")),null);
    await firestore.collection("questInventories").doc(walker.uid).set({adventure:{grade:2}},{merge:true});
    assert.equal((await call(walker,"companion",{grade:5})).grade,2);
    assert.equal(await value(pose.child("grade")),2);
    assert.equal((await join(walker,{soloWalk:true,grade:0})).grade,2);
    assert.equal((await value(pose)).sharing,false);
    const newRoster=await call(local,"roster",{soloWalk:true});
    assert.ok(newRoster.peers.some(peer=>peer.id===walker.sid));
    assert.equal((await call(walker,"roster",{soloWalk:true})).hasLegacyObservers,true);
    const waiting=await call(local,"roster");
    assert.equal(waiting.peers.length,8);
    assert.ok(!waiting.peers.some(peer=>peer.id===walker.sid));
    const notice=await value(visiblePeer.child("legacyPosePending"));
    assert.match(notice,/^[0-9a-f]{16}$/);
    const before=await value(channelSignal);
    await call(walker,"poseReady");
    assert.equal(await value(channelSignal),before);
    await assert.rejects(send(local,walker),{code:"failed-precondition"});
    await assert.rejects(send(walker,local),{code:"failed-precondition"});
    await opt(walker,true);
    await respond(walker,await send(local,walker,"seeking"),false);
    await opt(walker,false);

    await pose.update({x:12,y:9,facing:"left",sharing:true});
    await assert.rejects(call(local,"poseReady",{sid:walker.sid}),{code:"failed-precondition"});
    await call(walker,"poseReady");
    assert.equal(await value(channelSignal),notice);
    assert.equal(await value(visiblePeer.child("legacyPosePending")),null);
    assert.ok((await call(local,"roster")).peers.some(peer=>peer.id===walker.sid));
    await channelSignal.set("unchanged");
    await call(walker,"poseReady");
    assert.equal(await value(channelSignal),"unchanged");

    // Wake after the roster's scan but before its visibility grant. If no
    // notification was registered yet, return the already-fresh peer directly.
    await pose.update({sharing:false});
    afterPeerScan=async()=>{
      await pose.update({x:9,y:10,facing:"right",sharing:true});
      await call(walker,"poseReady");
    };
    assert.ok((await call(local,"roster")).peers.some(peer=>peer.id===walker.sid));
    assert.equal(await value(visiblePeer.child("legacyPosePending")),null);
    assert.ok(!firstMap.peers.some(p=>p.id===remote.sid));
    assert.deepEqual((await call(remote,"roster")).peers,[]);
    assert.equal((await town.child("sessions/"+local.sid+"/viewers/"+remote.uid).get()).exists(),false);
    // A second tab occupies the same person's seat and the latest one represents them on the map.
    const tab={...local,sid:id()};at+=10;
    assert.equal((await join(tab)).channelSize,10);
    await call(tab,"roster");
    assert.equal((await visiblePeer.child("viewers/"+local.uid+"/sid").get()).val(),local.sid);
    const neighbors=await call(people[1],"roster");
    assert.equal(neighbors.peers.length,9);assert.ok(neighbors.peers.some(p=>p.id===tab.sid));
    // If the tab named in the shared grant leaves, the surviving tab can
    // take over without losing this user's seat or needing a timed refresh.
    await call(local,"leave",{channel:1});
    await call(tab,"roster");
    assert.equal((await visiblePeer.child("viewers/"+local.uid+"/sid").get()).val(),tab.sid);
    await join(local);
    await call(tab,"leave",{channel:1});
    await assert.rejects(send(remote,local),{code:"failed-precondition"});
    await assert.rejects(send(remote,local,"seeking"),{code:"failed-precondition"});
    await opt(local,true);
    const listing=await call(remote,"seekers");
    assert.equal(listing.peers.length,1);
    assert.equal(listing.peers[0].name,local.name);assert.equal(listing.peers[0].channel,1);
    assert.equal(listing.peers[0].uid,undefined);assert.equal(listing.peers[0].x,undefined);
    assert.equal((await town.child("sessions/"+local.sid+"/viewers/"+remote.uid).get()).exists(),false);
    blocked=true;
    assert.deepEqual((await call(remote,"seekers")).peers,[]);
    await assert.rejects(send(remote,local,"seeking"),{code:"permission-denied"});blocked=false;
    const withdrawn=await send(remote,local,"seeking");
    await opt(local,false);
    await assert.rejects(respond(local,withdrawn,true),{code:"failed-precondition"});
    await opt(local,true);
    const declined=await send(remote,local,"seeking");await respond(local,declined,false);
    await opt(remote,true);
    const accepted=await send(local,remote,"seeking");await respond(remote,accepted,true);
    assert.equal((await town.child("duels/requests/"+accepted.id+"/state").get()).val(),"accepted");
    assert.equal((await call(remote,"seekers")).enabled,false);
    assert.equal((await call(local,"seekers")).enabled,false);
    // Handoff pagehide can run on both participants before normal matchmaking binds the room.
    await Promise.all([call(local,"leave",{channel:1}),call(remote,"leave",{channel:2})]);
    assert.equal((await lobby.bindRoom(local.uid,accepted.id,"one-normal-room")).roomId,"one-normal-room");
    assert.equal((await join(remote,{returning:true})).channel,2);
    assert.equal((await join(local,{returning:true})).channel,1);
    // The server transfers a player out of town and revokes a pending remote invitation.
    await opt(local,true);
    const departed=await send(remote,local,"seeking");
    const inventory=firestore.collection("questInventories").doc(local.uid);
    await inventory.set({sequence:1,run:{id:"expedition"}},{merge:true});
    await updateQuestZone(realtime,local.uid,"dungeon",1);
    assert.deepEqual((await call(remote,"seekers")).peers,[]);
    await assert.rejects(respond(local,departed,true),{code:"failed-precondition"});
    await call(remote,"cancel",{id:departed.id});
    await inventory.set({sequence:2,run:null},{merge:true});
    assert.equal((await join(local,{returning:true})).channel,1);
    // A page left open before this release acquires a seat via its existing roster heartbeat.
    const legacy={uid:"legacy-"+id(),sid:id(),name:"旧版"};
    await town.child("sessions/"+legacy.sid).set({uid:legacy.uid,presence:{at,x:4,y:4,name:legacy.name}});
    const migrated=await call(legacy,"roster");
    assert.equal(migrated.channel,2);assert.ok(migrated.peers.some(p=>p.id===remote.sid));
    // The newest tab supplies the actor on the map. An older tab of the same
    // visible account still needs legacy wake notifications for its own map.
    const upgradedTab={...legacy,sid:id()};at+=10;
    await join(upgradedTab,{soloWalk:true});
    const mixed=await call(remote,"roster",{soloWalk:true});
    assert.deepEqual(mixed.peers.map(peer=>peer.id),[upgradedTab.sid]);
    assert.equal(mixed.hasLegacyObservers,true);
    await call(legacy,"leave");
    assert.equal((await call(remote,"roster",{soloWalk:true})).hasLegacyObservers,undefined);
    await call(upgradedTab,"leave");
    // A suspended tab that misses its deadline drops out even if nobody enters.
    await opt(remote,true);
    const expired=town.child("sessions/"+remote.sid);
    await expired.child("presence/at").set(at-90000);
    const departing=(await expired.get()).val();
    await expireTownSessions(realtime,()=>at);
    assert.equal((await expired.get()).exists(),false);
    assert.equal((await town.child("sessions/"+local.sid).get()).exists(),true);
    await notifyTownDeparture(realtime,departing,"disconnect-event");
    assert.equal((await town.child("channelSignals/2").get()).val(),"disconnect-event");
    assert.equal((await town.child("seekerSignal").get()).val(),"disconnect-event");

    await t.test("town and attendance renew atomically while neighbors receive only visible changes",{timeout:10000},async t=>{
      const web=require("firebase/app"),db=require("firebase/database");
      const [host,port]=process.env.FIREBASE_DATABASE_EMULATOR_HOST.split(":");
      function client(user) {
        const app=web.initializeApp({projectId:project,databaseURL:realtime.app.options.databaseURL},project+"-"+user.uid);
        const connection=db.getDatabase(app);
        db.connectDatabaseEmulator(connection,host,Number(port),{mockUserToken:{sub:user.uid}});
        t.after(()=>web.deleteApp(app));
        return db.ref(connection,"questTown");
      }
      const writer=client(walker),viewer=client(local),attendanceId=id();
      await join(walker,{preferredChannel:1});
      await call(walker,"attendance",{sid:attendanceId});
      assert.ok((await call(local,"roster")).peers.some(peer=>peer.id===walker.sid));
      const posePath="sessions/"+walker.sid+"/presence",seatPath="channelSeats/ch1/"+walker.uid+"/"+walker.sid+"/until";
      const attendancePath="occupancy/"+attendanceId+"/at";
      const seen=[];
      let receive,rejectRead;
      const next=()=>new Promise((resolve,reject)=>{receive=resolve;rejectRead=reject;});
      const appeared=next();
      const appearance=db.query(db.child(viewer,posePath),db.orderByKey(),db.startAt("avatar"));
      const unsubscribe=db.onValue(appearance,snapshot=>{seen.push(snapshot.val());receive();},error=>rejectRead(error));
      try {
        await appeared;
        assert.equal(Object.hasOwn(seen[0],"at"),false);
        const until=Date.now()+88000;
        await db.update(writer,{[seatPath]:until,[posePath+"/at"]:db.serverTimestamp(),[attendancePath]:db.serverTimestamp()});
        assert.equal(await value(town.child(seatPath)),until);
        const refreshed=await value(town.child(posePath+"/at"));
        assert.equal(await value(town.child(attendancePath)),refreshed);
        const moved=next(),nextX=seen[0].x===12?11:12;
        await db.update(db.child(writer,posePath),{x:nextX,at:db.serverTimestamp()});
        await moved;
        assert.deepEqual(seen,[seen[0],{...seen[0],x:nextX}]);

        await town.child("occupancy/"+attendanceId).remove();
        const lastMove=await value(town.child(posePath+"/at"));
        const retryUntil=Date.now()+89000;
        const townOnly={[seatPath]:retryUntil,[posePath+"/at"]:db.serverTimestamp()};
        await assert.rejects(db.update(writer,{...townOnly,[attendancePath]:db.serverTimestamp()}),{code:"PERMISSION_DENIED"});
        assert.equal(await value(town.child(seatPath)),until);
        assert.equal(await value(town.child(posePath+"/at")),lastMove);
        assert.equal(await value(town.child(attendancePath)),null);
        await db.update(writer,townOnly);
        assert.equal(await value(town.child(seatPath)),retryUntil);
        const departing=await value(visiblePeer);
        await call(walker,"leave");
        await notifyTownDeparture(realtime,departing,"heartbeat-test-departure");
        assert.equal(await value(channelSignal),"heartbeat-test-departure");
        assert.ok(!(await call(local,"roster")).peers.some(peer=>peer.id===walker.sid));
      } finally {unsubscribe();}
    });
  });
