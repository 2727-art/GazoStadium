"use strict";

// Seed the normal 1on1 wallet marker in the localhost demo only.
// Start the emulator suite first. This is safe to run again after a restart.
const endpoint = "http://127.0.0.1:8080/v1/projects/demo-gazostadium/databases/(default)/documents/systemConfig/anjuPayLedger";
const headers = {Authorization:"Bearer owner","Content-Type":"application/json"};

async function main() {
  const existing = await fetch(endpoint,{headers});
  if (existing.ok) {
    const {fields} = await existing.json();
    if (fields?.enabled?.booleanValue && (fields?.activatedAt?.timestampValue || Number(fields?.activatedAt?.integerValue)>0)) {
      console.log("The demo-gazostadium wallet ledger is ready.");
      return;
    }
    throw new Error("The emulator already contains a different wallet configuration.");
  }
  if (existing.status!==404) throw new Error("Cannot read demo wallet configuration: HTTP "+existing.status);
  const created = await fetch(endpoint+"?currentDocument.exists=false",{
    method:"PATCH",headers,
    body:JSON.stringify({fields:{
      enabled:{booleanValue:true},
      activatedAt:{timestampValue:new Date().toISOString()},
    }}),
  });
  if (!created.ok) throw new Error("Cannot initialize demo wallet configuration: HTTP "+created.status);
  console.log("Initialized the demo-gazostadium wallet ledger.");
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
