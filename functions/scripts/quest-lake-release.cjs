"use strict";

// Admin CLI. Changes are previews until --apply is present.
// From the integration worktree, with the loopback emulator running:
//   node functions/scripts/quest-lake-release.cjs status
//   node functions/scripts/quest-lake-release.cjs set closed --revision 0 --apply
//   node functions/scripts/quest-lake-release.cjs set allowlist --list PRIVATE_JSON_FILE --revision 1 --apply
//   node functions/scripts/quest-lake-release.cjs set percent --percent 10 --revision 2 --apply
//   node functions/scripts/quest-lake-release.cjs pause --revision 3 --apply
//   node functions/scripts/quest-lake-release.cjs resume --revision 4 --apply
//   node functions/scripts/quest-lake-release.cjs set open --revision 5 --apply
// --list reads a JSON array of up to 1000 UIDs stored outside the web root.
// In percent mode an omitted list preserves early access. Pass [] to clear it.
const fs=require("node:fs");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
const release=require("../quest-lake-release");
const {ReleaseError}=release;
const local="demo-gazostadium",production="gazostadium";
const usage="status | set closed|allowlist|percent|open [--list FILE] [--percent N] --revision N [--apply] | pause|resume --revision N [--apply]";

function number(value){
  if(!/^(0|[1-9]\d*)$/.test(value)||!Number.isSafeInteger(Number(value)))throw new ReleaseError(usage);
  return Number(value);
}
function parse(args,env){
  const [action,...rest]=args;
  if(!["status","set","pause","resume"].includes(action))throw new ReleaseError(usage);
  const command={action};
  if(action==="set"){
    command.mode=rest.shift();
    if(!["closed","allowlist","percent","open"].includes(command.mode))throw new ReleaseError(usage);
  }
  const flags=new Map();
  while(rest.length){
    const key=rest.shift();
    if(!["--project","--revision","--percent","--list","--apply","--confirm"].includes(key)||flags.has(key))
      throw new ReleaseError(usage);
    const value=key==="--apply"?true:rest.shift();
    if(!value||String(value).startsWith("--"))throw new ReleaseError(usage);
    flags.set(key,value);
  }
  const apply=flags.has("--apply"),projectId=flags.get("--project")??local;
  if(![local,production].includes(projectId)||env.GCLOUD_PROJECT!==projectId||
      (env.GOOGLE_CLOUD_PROJECT&&env.GOOGLE_CLOUD_PROJECT!==projectId))
    throw new ReleaseError("Project mismatch. Check GCLOUD_PROJECT and --project.");
  if(projectId===local){
    const match=/^(?:127\.0\.0\.1|localhost):([1-9]\d{0,4})$/.exec(env.FIRESTORE_EMULATOR_HOST??"");
    if(!match||Number(match[1])>65535||flags.has("--confirm"))
      throw new ReleaseError("Local mode requires a loopback FIRESTORE_EMULATOR_HOST.");
  }else{
    if(Object.keys(env).some(k=>k.endsWith("_EMULATOR_HOST")||k==="FIREBASE_EMULATOR_HUB"||k==="FUNCTIONS_EMULATOR"))
      throw new ReleaseError("Refusing mixed production and emulator settings.");
    if(apply?flags.get("--confirm")!==production:flags.has("--confirm"))
      throw new ReleaseError("Production changes require --apply and --confirm with the exact project ID.");
  }
  if(action==="status"){
    if(apply||flags.has("--revision"))throw new ReleaseError(usage);
  }else command.expectedRevision=number(flags.get("--revision"));
  if(command.mode==="percent")command.percent=number(flags.get("--percent"));
  else if(flags.has("--percent"))throw new ReleaseError(usage);
  if(flags.has("--list")){
    if(!["allowlist","percent"].includes(command.mode))throw new ReleaseError(usage);
    try{command.allowlist=JSON.parse(fs.readFileSync(flags.get("--list"),"utf8").replace(/^\uFEFF/,""));}
    catch{throw new ReleaseError("Could not read the private allowlist JSON array.");}
    if(!Array.isArray(command.allowlist))throw new ReleaseError("Expected a JSON array.");
  }else if(command.mode==="allowlist")throw new ReleaseError(usage);
  return {projectId,apply,command};
}

async function execute(db,{projectId,apply,command}){
  if(db.projectId!==projectId)throw new ReleaseError("Firestore project mismatch.");
  if(apply)return {projectId,applied:true,...release.summarize(await release.transact(db,command))};
  const current=(await db.doc(release.controlPath).get()).data();
  const result={projectId,applied:false,...release.summarize(current)};
  if(command.action!=="status")result.preview=release.summarize(release.nextSettings(current,command));
  return result;
}

async function main(){
  const plan=parse(process.argv.slice(2),process.env);
  const app=initializeApp({projectId:plan.projectId});
  try{console.log(JSON.stringify(await execute(getFirestore(app),plan)));}
  finally{await deleteApp(app);}
}
if(require.main===module)main().catch(error=>{
  console.error(error instanceof ReleaseError?error.message:"Release operation failed. Check status before retrying.");
  process.exitCode=1;
});
module.exports={parse,execute};
