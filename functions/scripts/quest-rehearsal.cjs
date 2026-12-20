"use strict";

// Import a sanitized snapshot into an empty emulator. Export using Firebase's
// own format, stop that process, and run the migration only in a fresh restore.
const os=require("node:os");
const fs=require("node:fs");
const path=require("node:path");
const {isDeepStrictEqual:equal}=require("node:util");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getFirestore}=require("firebase-admin/firestore");
const projectId="demo-gazostadium";
const {isLocal,administer}=require("../quest-fishing-save");
const {progressView}=require("../quest-fishing-progress");
const {run,findTools,isolatedEnv}=require("./run-fishing-v2-local.cjs");
const baseDir=()=>path.join(os.homedir(),".cache","quest-rehearsal");
const sum=buf=>require("node:crypto").createHash("sha256").update(buf).digest("hex");
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const thresholds=fs.readFileSync(path.join(__dirname,"../../tools/mizukagami/design/phase-1/levels.csv"),"utf8")
  .trim().split(/\r?\n/).slice(1).map(line=>line.split(",").slice(0,5).map(Number));
function check(ok,label){if(!ok)throw Error("check-"+label);}
function parse(bytes,digest){
  check(sum(bytes)===digest,"checksum");
  const json=JSON.parse(bytes);
  check(json.format===1&&json.rows.length>0&&json.summary.count===json.rows.length&&
    !Object.keys(json.summary.hold).length&&!json.summary.orphanBoard,"coverage");
  const rows=new Map();
  const vaults=new Map();
  for(const {id,data,vault} of json.rows){
    check(uuid.test(id)&&data&&!rows.has(id),"identity");
    check(!!vault===!!data.guildStorageSummary,"vault");
    if(vault)vaults.set(id,vault);
    rows.set(id,data);
  }
  return {rows,vaults};
}
function compare(before,after){
  const {progressV2:p,lake,schemaVersion,...fishing}=after.fishing;
  const count=Object.values(before.fishing.journal).reduce((n,e)=>n+e.count,0);
  check(schemaVersion===2&&p?.baseOldXp===before.fishing.xp&&p.baseCatchCount===count&&!lake.boat&&lake.companion===null&&
    lake.coins===0&&lake.rod==="bamboo","initial");
  check(equal(before,{...after,fishing}),"preserved");
  const x=fishing.xp;
  const [level,old,next,start,end]=thresholds.findLast(row=>x>=row[1]);
  const view=progressView(after.fishing);
  check(view.level===level&&view.lifetimeCatches===count,"level");
  if(level===99)check(view.xp===20000&&p.carryNum===0&&p.carryDen===1,"cap");
  else check(p.carryDen===100*(next-old)&&(view.xp-start)*p.carryDen+p.carryNum===
    ((x-old)*100+(fishing.xpRemainder??0))*(end-start),"fraction");
}
async function workers(entries,fn){
  const it=entries[Symbol.iterator]();
  await Promise.all(Array.from({length:6},async()=>{for(const entry of it)await fn(entry);}));
}
async function matches(coll,rows){
  const docs=await coll.get();
  check(docs.size===rows.size,"size");
  for(const doc of docs.docs)check(equal(doc.data(),rows.get(doc.id)),"contents");
}
async function verifyVaults(db,vaults){
  const docs=await db.collectionGroup("storage").get();
  check(docs.size===vaults.size,"vault-size");
  for(const doc of docs.docs)check(doc.id==="guild"&&equal(doc.data(),vaults.get(doc.ref.parent.parent.id)),"vault-content");
}
async function rehearse(db,rows,vaults){
  const coll=db.collection("questInventories");
  await matches(coll,rows);
  await verifyVaults(db,vaults);
  const report={restored:rows.size,separateVaults:vaults.size,ready:0,deferred:{},applied:0,retried:0,rolledBack:0,reapplied:0};
  const add=(reason)=>{report.deferred[reason]=(report.deferred[reason]||0)+1;};
  const eligible=[],inProgress=[];
  const op=(key,id,g)=>administer(db,key,id,g,"2e25cd9");
  // Inspect every restored record before any migration is attempted.
  await workers(rows,async([id,before])=>{
    const outcome=await op("inspect",id);
    if(outcome.status==="ready"){
      eligible.push(id);report.ready++;return;
    }
    check(outcome.status==="deferred","hold");
    const doc=coll.doc(id),prior=await doc.get();
    const deferred=await op("apply",id);
    check(deferred.status==="deferred"&&deferred.reason===outcome.reason&&
      prior.updateTime.isEqual((await doc.get()).updateTime)&&equal(prior.data(),before),"deferred");
    add(outcome.reason);
    if(outcome.reason==="run")inProgress.push(id);
  });
  console.log("Rehearsal: inspected",JSON.stringify(report));
  check(eligible.length>0,"empty");
  await workers(eligible,async id=>{
    const applied=await op("apply",id);
    check(applied.status==="applied"&&applied.generation===1,"migration");
    const ref=coll.doc(id),once=await ref.get();
    compare(rows.get(id),once.data());report.applied++;
    const again=await op("apply",id);
    check(again.status==="applied"&&again.generation===1&&again.canRollback&&
      (await ref.get()).updateTime.isEqual(once.updateTime),"replay");
    report.retried++;
  });
  await op("pause");
  try{
    await workers(eligible,async id=>{
      const r=await op("rollback",id,1);
      check(r.status==="rolled-back","rollback");report.rolledBack++;
    });
    await matches(coll,rows);
    await verifyVaults(db,vaults);
  } finally {await op("resume");}
  await workers(eligible,async id=>{
    const applied=await op("reapply",id,1);
    check(applied.status==="applied"&&applied.generation===2,"reapply");
    compare(rows.get(id),(await coll.doc(id).get()).data());
    report.reapplied++;
  });
  await verifyVaults(db,vaults);
  // Keep the restored active saves untouched. Simulate only the transition
  // to idle on independent copies, without resolving combat or issuing loot.
  report.afterRun=0;
  await workers(inProgress,async id=>{
    const idle={...rows.get(id),run:null};
    const ref=coll.doc();
    await ref.create(idle);
    if(vaults.has(id))await ref.collection("storage").doc("guild").create(vaults.get(id));
    const out=await op("apply",ref.id);
    check(out.status==="applied"&&out.generation===1,"after-run");
    compare(idle,(await ref.get()).data());
    check((await op("rollback",ref.id,1)).status==="rolled-back"&&
      equal((await ref.get()).data(),idle)&&equal((await coll.doc(id).get()).data(),rows.get(id)),"after-run-undo");
    report.afterRun++;
  });
  console.log("Rehearsal: verified",JSON.stringify(report));
}
async function inside(stage){
  check(isLocal()&&process.env.FIRESTORE_EMULATOR_HOST==="127.0.0.1:8187"&&process.env.GCLOUD_PROJECT===projectId,"emulator");
  const {rows,vaults}=parse(fs.readFileSync("masked.json"),process.env.MASK_DIGEST);
  const app=initializeApp({projectId});
  try{
    const db=getFirestore(app),coll=db.collection("questInventories");
    if(stage==="seed"){
      check((await db.listCollections()).length===0,"not-empty");
      let batch=db.batch(),count=0;
      for(const [id,data] of rows){
        batch.create(coll.doc(id),data);
        if(vaults.has(id))batch.create(coll.doc(id).collection("storage").doc("guild"),vaults.get(id));
        if(++count%50===0){await batch.commit();batch=db.batch();}
      }
      if(count%50)await batch.commit();
      await matches(coll,rows);
      await verifyVaults(db,vaults);
      console.log("Rehearsal: seeded",rows.size);
    }else{
      check(stage==="restore","stage");
      await rehearse(db,rows,vaults);
    }
  }finally{await deleteApp(app);}
}
function start(archive,digest){
  check(uuid.test(archive)&&/^[a-f0-9]{64}$/.test(digest),"args");
  const bytes=fs.readFileSync(path.join(baseDir(),archive,"inventory.json"));
  parse(bytes,digest);
  const cli=findTools(),cache=process.env.FIREBASE_EMULATORS_PATH||path.join(os.homedir(),".cache/firebase/emulators");
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"lake-restore-"));
  const env={...isolatedEnv(dir,cache),MASK_DIGEST:digest};
  const write=(file,data)=>fs.writeFileSync(path.join(dir,file),data,{flag:"wx",mode:0o600});
  write("masked.json",bytes);
  write("firestore.rules","rules_version = '2'; service cloud.firestore { match /databases/{db}/documents/{all=**} { allow read, write: if false; } }");
  write("firebase.json",JSON.stringify({firestore:{rules:"firestore.rules"},emulators:{
    ui:{enabled:false},firestore:{host:"127.0.0.1",port:8187}}}));
  write("exercise.cjs","require("+JSON.stringify(__filename)+").inside(process.argv[2]).catch(e=>{console.error(e.message.startsWith('check-')?e.message:'emulator-operation-failed');process.exit(1);});");
  const args=[cli,"emulators:exec","--non-interactive","--config","firebase.json","--project",projectId,"--only","firestore"];
  run([...args,"--export-on-exit=backup","node exercise.cjs seed"],dir,env);
  check(fs.existsSync(path.join(dir,"backup","firebase-export-metadata.json")),"export");
  run([...args,"--import=backup","node exercise.cjs restore"],dir,env);
}
if(require.main===module){
  try{start(process.argv[2],process.argv[3]);}catch(e){
    console.error(e.message.startsWith("check-")?e.message:"Local rehearsal interrupted");process.exitCode=1;
  }
}
module.exports={inside,parse,compare};
