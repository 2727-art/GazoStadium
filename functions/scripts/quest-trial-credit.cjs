"use strict";

// This helper runs only in the local trial server, never as a callable.
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
const {ANJU_PAY_OPENING_ENTRY_ID,ANJU_PAY_MAX_BALANCE,anjuPayEntryId,
  nextAnjuPayEntry,isAnjuPayWalletActive}=require("../anju-pay-ledger");
const project="demo-gazostadium";
const amount=80;

async function grantTrialCredit(uid){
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
      const {entry,walletPatch}=nextAnjuPayEntry(w,{groupId:id,kind:"quest_trial",category:"earn",
        status:"posted",delta:amount,nominalAmount:amount,balanceBefore:before,balanceAfter:after,
        occurredAt:now,details:{mode:"quest"}});
      tx.create(entries.doc(id),entry);
      tx.update(wallet,{...walletPatch,balance:after,updatedAt:now});
      return true;
    });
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
