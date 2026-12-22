"use strict";

// This helper runs only in the local trial server, never as a callable.
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
const {ANJU_PAY_OPENING_ENTRY_ID,ANJU_PAY_MAX_BALANCE,anjuPayEntryId,
  nextAnjuPayEntry,isAnjuPayWalletActive}=require("../anju-pay-ledger");
const project="demo-gazostadium";
const amount=80;

// Only a newly initialized, still untouched v2 guest is eligible. The
// migration baseline and its audit/history are read and never rewritten.
async function advancedStart(tx,snapshot){
  const {isDeepStrictEqual}=require("node:util");
  const {readPlan,invalidReason}=require("../quest-fishing-save");
  const {initialFishing}=require("../quest-fishing");
  const {creditRiverCatch,progressView}=require("../quest-fishing-progress");
  const raw=snapshot.data(),f=raw.fishing;
  if(raw.sequence!==0||f?.schemaVersion!==2||raw.run||raw.recovery||raw.lastOutcome||raw.leviathan||
    raw.adventure?.xp!==0||raw.adventure.grade!==0||raw.marks||raw.accessories||raw.companions||
    Object.values(raw.inventory??{}).some(Boolean)||raw.gear?.length!==2||
    !raw.gear.every(g=>g.level===0&&["first-wood-sword","first-wood-shield"].includes(g.id)))return null;
  const {schemaVersion,progressV2,lake,...river}=f;
  if(!isDeepStrictEqual(river,initialFishing()))return null;
  const plan=await readPlan(tx,snapshot,{verifyHistory:true});
  if(plan.status!=="applied"||plan.paused||plan.generation!==1||!plan.canRollback)return null;

  // A single simulated catch with accelerated XP keeps the 60 Pay boat
  // purchase and all lake catches, species, rewards and the cat unclaimed.
  creditRiverCatch(f,47743*100);
  f.journal.minnow={count:1,maxLengthMm:42};
  f.tackle={bait:{giant:10,rare:10,gold:10,dragon:10}};
  f.lake.rod="dragon";
  if(invalidReason(raw)||progressView(f).level!==90)throw Error("Invalid local fishing fixture");
  return {fishing:f,sequence:1,marks:7};
}

async function grantTrialCredit(uid,advanced=false){
  if(process.env.GCLOUD_PROJECT!==project||process.env.FIRESTORE_EMULATOR_HOST!=="127.0.0.1:8080"||
    process.env.FIREBASE_DATABASE_EMULATOR_HOST!=="127.0.0.1:9000"||
    process.env.FIREBASE_AUTH_EMULATOR_HOST!=="127.0.0.1:9099"||!/^[a-zA-Z0-9_-]{1,128}$/.test(uid||""))
    throw Error("Local guest required");
  const app=initializeApp({projectId:project},"trial-"+require("node:crypto").randomUUID());
  try{
    const db=getFirestore(app),wallet=db.doc("wallets/"+uid);
    const entries=wallet.collection("anjuPayEntries"),id=anjuPayEntryId("quest-trial-v1:"+uid);
    const granted=await db.runTransaction(async tx=>{
      const [snapshot,opening,prior,config,inventory]=await tx.getAll(wallet,entries.doc(ANJU_PAY_OPENING_ENTRY_ID),
        entries.doc(id),db.doc("systemConfig/anjuPayLedger"),db.doc("questInventories/"+uid));
      const w=snapshot.data();
      if(!inventory.exists||!isAnjuPayWalletActive(w)||config.get("enabled")!==true||!config.get("activatedAt")||
        opening.get("kind")!=="opening"||opening.get("sequence")!==0)throw Error("Demo wallet is not ready");
      // The original trial seeded 80 before ledger initialization. Its
      // opening entry remains the proof of funding even after spending it.
      if(prior.exists||opening.get("openingBalance")!==0||inventory.get("fishing.lake.boat")===true)return false;
      const before=w.balance,after=before+amount,now=Date.now();
      if(!Number.isSafeInteger(before)||before<0||w.reservedIncoming!==0||after>ANJU_PAY_MAX_BALANCE)
        throw Error("Invalid demo balance");
      if(advanced){
        if(before!==0||w.ledgerSequence!==0)return false;
        const patch=await advancedStart(tx,inventory);
        if(!patch)return false;
        tx.update(inventory.ref,{...patch,updatedAt:now});
      }
      const {entry,walletPatch}=nextAnjuPayEntry(w,{groupId:id,kind:"quest_trial",category:"earn",
        status:"posted",delta:amount,nominalAmount:amount,balanceBefore:before,balanceAfter:after,
        occurredAt:now,details:{mode:"quest"}});
      tx.create(entries.doc(id),entry);
      tx.update(wallet,{...walletPatch,balance:after,updatedAt:now});
      return true;
    });
    if(advanced&&!granted)return {granted};
    // Repeatable after a dropped response. Never mirror a cached pre-purchase balance.
    const url="http://127.0.0.1:9000/online/economy/"+uid+".json?ns=demo-gazostadium-default-rtdb";
    const headers={Authorization:"Bearer owner"};
    for(let attempt=0;attempt<3;attempt++){
      const mirror=await fetch(url,{headers:{...headers,"X-Firebase-ETag":"true"}});
      if(!mirror.ok||!mirror.headers.has("etag"))throw Error("Demo mirror unavailable");
      const current=await mirror.json();
      const balance=(await wallet.get()).get("balance");
      if(current?.points===balance)return {granted,balance};
      const write=await fetch(url,{method:"PUT",headers:{...headers,"if-match":mirror.headers.get("etag")},
        body:JSON.stringify({...current,points:balance,updatedAt:Date.now()})});
      if(write.ok)return {granted,balance};
      if(write.status!==412)break;
    }
    throw Error("Could not synchronize trial wallet");
  }finally{await deleteApp(app);}
}
module.exports={grantTrialCredit};
