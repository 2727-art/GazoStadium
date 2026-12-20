"use strict";

// Admin maintenance on a running loopback emulator only. Never exposed as a callable.
const {PROJECT,isLocal,administer}=require("../quest-fishing-save");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");

async function main(){
  const [action,uid,version,...rest]=process.argv.slice(2);
  const global=["pause","resume","preflight"].includes(action);
  const needsVersion=["rollback","reapply"].includes(action);
  if(!isLocal())throw new Error("Set GCLOUD_PROJECT="+PROJECT+" and FIRESTORE_EMULATOR_HOST=127.0.0.1:8080.");
  if(rest.length||global&&uid||!global&&!uid||(!needsVersion&&version)||
     (needsVersion&&(!/^[1-9]\d*$/.test(version)||!Number.isSafeInteger(Number(version)))))
    throw new Error("Usage: inspect|apply UID, rollback|reapply UID GENERATION, preflight|pause|resume");
  const app=initializeApp({projectId:PROJECT});
  try {
    const result=await administer(getFirestore(app),action,uid,Number(version));
    console.log(JSON.stringify(result));
    if(["refused","hold"].includes(result.status))process.exitCode=2;
  } finally {await deleteApp(app);}
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
