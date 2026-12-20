"use strict";

// Server-only. This document gates the lake independently of the fishing
// migration freeze. No client flag or session identifier selects a cohort.
const {createHash}=require("node:crypto");
const {FieldValue}=require("firebase-admin/firestore");
const controlPath="questControls/lakeRelease";
const uidOK=uid=>typeof uid==="string"&&/^[-_a-zA-Z0-9]{1,128}$/.test(uid);
const modes=["closed","allowlist","percent","open"];

function valid(data){
  if(!data||!modes.includes(data.mode)||typeof data.paused!=="boolean"||
     !Number.isSafeInteger(data.revision)||data.revision<1||
     !Number.isInteger(data.percent)||data.percent<0||data.percent>100||
     !Array.isArray(data.allowlist)||data.allowlist.length>1000)return false;
  if(data.mode==="open")return data.percent===100&&data.allowlist.length===0;
  if(data.mode==="closed")return data.percent===0&&data.allowlist.length===0;
  if(data.mode==="allowlist"&&(data.percent!==0||!data.allowlist.length))return false;
  const seen=new Set();
  for(const uid of data.allowlist){
    if(!uidOK(uid)||seen.has(uid))return false;
    seen.add(uid);
  }
  return true;
}

function access(data,uid){
  if(!uidOK(uid)||!valid(data)||data.mode==="closed")return "closed";
  if(data.mode!=="open"&&!data.allowlist.includes(uid)){
    if(data.mode!=="percent")return "closed";
    // Neither the revision nor the percentage is part of the key. Increasing
    // the percentage includes the whole previously eligible population.
    const hash=createHash("sha256").update("quest/lake/v1/"+uid).digest().readUInt32BE(0);
    if(Math.floor(hash*100/0x100000000)>=data.percent)return "closed";
  }
  return data.paused?"paused":"open";
}

class ReleaseError extends Error {}

function summarize(data){
  if(data===undefined)return {revision:0,mode:"closed",percent:0,paused:false,allowlistSize:0};
  if(!valid(data))throw new ReleaseError("Invalid lake release configuration. Access is closed.");
  const {revision,mode,percent,paused,allowlist}=data;
  return {revision,mode,percent,paused,allowlistSize:allowlist.length};
}

function nextSettings(before,command){
  const current=summarize(before);
  if(current.revision!==command.expectedRevision)
    throw new ReleaseError("Revision changed. Read status and check the new audience before retrying.");
  const {action}=command;
  const next={revision:current.revision+1,paused:current.paused};
  if(action==="set"){
    next.mode=command.mode;
    next.percent=command.percent===undefined?(next.mode==="open"?100:0):command.percent;
    next.allowlist=command.allowlist===undefined&&next.mode==="percent"
      ?before?.allowlist??[]:command.allowlist===undefined?[]:command.allowlist;
    if(next.mode==="percent"&&command.percent===undefined)throw new ReleaseError("Expected a percentage.");
  }else if(action==="pause"||action==="resume"){
    if(!before||before.paused===(action==="pause"))
      throw new ReleaseError("No matching pause or resume transition. Read status first.");
    next.paused=action==="pause";
    next.mode=before.mode;
    next.percent=before.percent;
    next.allowlist=before.allowlist;
  }else throw new ReleaseError("Unknown lake release action.");
  if(!valid(next))throw new ReleaseError("Invalid lake release settings or allowlist.");
  return next;
}

async function transact(db,command){
  const ref=db.doc(controlPath);
  return db.runTransaction(async tx=>{
    const before=(await tx.get(ref)).data();
    const next=nextSettings(before,command);
    const updatedAt=FieldValue.serverTimestamp();
    // History has no player identifiers. create() prevents revision reuse.
    tx.create(ref.collection("events").doc(String(next.revision)),
      {...summarize(next),action:command.action,updatedAt});
    tx.set(ref,{...next,updatedAt});
    return next;
  });
}

module.exports={controlPath,access,summarize,nextSettings,transact,ReleaseError};
