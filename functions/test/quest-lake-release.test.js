"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {access,controlPath,transact,nextSettings,ReleaseError}=require("../quest-lake-release");
const {parse,execute}=require("../scripts/quest-lake-release.cjs");
const local={GCLOUD_PROJECT:"demo-gazostadium",FIRESTORE_EMULATOR_HOST:"127.0.0.1:18080"};
const open={mode:"open",percent:100,paused:false,allowlist:[],revision:1};
const guest="guest-0",early="guest-1";

test("absent, malformed and contradictory release policies never allow a voyage",()=>{
  for(const data of [null,undefined,{},[],true,{mode:"open"},
    ...[{mode:"public"},{percent:0},{percent:101},{percent:99},{paused:"false"},
      {revision:0},{revision:1.5},{revision:Number.MAX_SAFE_INTEGER+1},{allowlist:[guest]},
      {mode:"allowlist",allowlist:[guest]},{mode:"allowlist",percent:0},
      {mode:"percent",percent:99.9},{mode:"percent",percent:-1},{mode:"percent",percent:"10"},
      {mode:"percent",allowlist:[guest,guest]},{mode:"percent",allowlist:[guest,"bad/uid"]},
      {mode:"percent",allowlist:null},{mode:"percent",allowlist:new Array(1)},
      {mode:"percent",allowlist:Array.from({length:1001},(_,i)=>"u"+i)}].map(change=>({...open,...change}))]){
    assert.equal(access(data,guest),"closed");
  }
  for(const uid of [null,undefined,12,{},["guest-0"],"","bad uid","/",".","x".repeat(129)])
    assert.equal(access(open,uid),"closed");
  assert.equal(access(open,guest),"open");
  assert.equal(access({...open,paused:true},guest),"paused");
  assert.equal(access({...open,mode:"closed",percent:0},guest),"closed");
});

test("cohorts are stable, cumulative, and independent of the current revision",()=>{
  const policy=percent=>({...open,mode:"percent",percent});
  assert.equal(access(policy(33),guest),"closed");
  assert.equal(access(policy(34),guest),"open");
  let total=0;
  for(let i=0;i<1200;i++){
    const uid="person-"+i;
    let inGroup=false;
    for(const percent of [0,1,5,10,25,50,100]){
      const allowed=access(policy(percent),uid)==="open";
      if(!percent)assert.equal(allowed,false);
      if(inGroup)assert.ok(allowed);
      if(percent===10&&allowed)total++;
      assert.equal(access({...policy(percent),revision:33,paused:true},uid),allowed?"paused":"closed");
      inGroup=allowed;
    }
    assert.ok(inGroup);
  }
  assert.ok(total>80&&total<160);
});

function fixture(initial){
  let current=initial;
  const history=new Map();
  const ref={
    path:controlPath,
    async get(){return {data:()=>current};},
    collection(name){
      assert.equal(name,"events");
      return {doc:id=>({id})};
    },
  };
  return {projectId:local.GCLOUD_PROJECT,history,
    doc(path){assert.equal(path,controlPath);return ref;},
    async runTransaction(fn){
      let write,event;
      const result=await fn({
        get:r=>r.get(),
        create({id},v){assert.ok(!history.has(id));event=[id,v];},
        set(r,v){assert.equal(r,ref);write=v;},
      });
      assert.equal(event[0],String(write.revision));
      assert.ok(write.updatedAt);
      assert.equal(event[1].updatedAt,write.updatedAt);
      history.set(...event);current=write;
      return result;
    },
  };
}

test("pause and resume preserve the audience; stale or invalid writes leave no extra history",async()=>{
  const db=fixture();
  const set=(expectedRevision,mode,fields={})=>transact(db,{action:"set",expectedRevision,mode,...fields});
  const toggle=(action,expectedRevision)=>transact(db,{action,expectedRevision});
  await assert.rejects(toggle("resume",0),ReleaseError);
  const limited=await set(0,"allowlist",{allowlist:[early]});
  assert.equal(access(limited,early),"open");
  assert.equal(access(limited,guest),"closed");
  const small=await set(1,"percent",{percent:10});
  assert.equal(access(small,early),"open");
  assert.equal(access(small,guest),"closed");
  const paused=await toggle("pause",2);
  assert.deepEqual(paused,{...small,revision:3,paused:true});
  await assert.rejects(toggle("pause",3),ReleaseError);
  await assert.rejects(set(2,"open"),ReleaseError);
  await assert.rejects(set(3,"percent",{percent:NaN}),ReleaseError);
  await assert.rejects(set(3,"percent"),ReleaseError);
  await assert.rejects(set(3,"allowlist"),ReleaseError);
  await assert.rejects(set(3,"open",{allowlist:[guest]}),ReleaseError);
  await assert.rejects(set(3,"open",{percent:0}),ReleaseError);
  assert.equal(db.history.size,3);
  const larger=await set(3,"percent",{percent:50});
  assert.equal(access(larger,guest),"paused");
  const resumed=await toggle("resume",4);
  assert.deepEqual(resumed,{...larger,paused:false,revision:5});
  assert.equal(access(resumed,guest),"open");
  assert.equal(access(resumed,early),"open");
  const narrowed=await set(5,"percent",{percent:10,allowlist:[]});
  assert.equal(access(narrowed,early),"closed");
  assert.equal(access(await set(6,"open"),early),"open");
  assert.equal(access(await set(7,"closed"),early),"closed");
  assert.equal(db.history.size,8);
  assert.equal(db.history.get("4").allowlistSize,1);
  assert.ok(!JSON.stringify([...db.history]).includes(early));
  await assert.rejects(transact(fixture({mode:"open"}),{action:"set",expectedRevision:0,mode:"open"}),ReleaseError);
});

test("the release CLI cannot infer production, accept mixed targets, or perform an implicit write",async()=>{
  const prod={GCLOUD_PROJECT:"gazostadium"};
  const set=["set","open","--revision","0"];
  for(const env of [{},prod,{...local,GOOGLE_CLOUD_PROJECT:"gazostadium"},
    ...["","0.0.0.0:8080","127.0.0.1:65536","remote:8080","localhost:1/","127.0.0.1:0"]
      .map(FIRESTORE_EMULATOR_HOST=>({...local,FIRESTORE_EMULATOR_HOST}))]){
    assert.throws(()=>parse([...set,"--apply"],env),ReleaseError);
  }
  for(const args of [[],["pause"],["status","--apply"],["set","open","--apply"],["set","allowlist","--revision","0"],
    [...set,"--apply","--apply"],[...set,"--project","gazostadium"],[...set,"--revision","1"],["resume","--revision","-1"]])
    assert.throws(()=>parse(args,local),ReleaseError);
  const write=[...set,"--project","gazostadium","--apply"];
  assert.throws(()=>parse(write,prod),ReleaseError);
  assert.throws(()=>parse([...write,"--confirm","yes"],prod),ReleaseError);
  const confirmed=[...write,"--confirm","gazostadium"];
  assert.throws(()=>parse(confirmed,{...local,...prod}),ReleaseError);
  assert.equal(parse(confirmed,prod).projectId,"gazostadium"); // parsing only
  const db=fixture();
  await assert.rejects(execute(db,parse(confirmed,prod)),ReleaseError);
  const plan=await execute(db,parse(set,local));
  assert.equal(plan.mode,"closed");
  assert.equal(plan.preview.mode,"open");
  assert.equal(plan.applied,false);
  assert.equal(db.history.size,0);
  const result=await execute(db,parse([...set,"--apply"],local));
  assert.equal(result.revision,1);
  assert.equal(result.applied,true);
  assert.equal(db.history.size,1);
  const status=await execute(fixture({...open,mode:"percent",allowlist:[guest]}),parse(["status"],local));
  assert.equal(status.allowlistSize,1);
  assert.ok(!JSON.stringify(status).includes(guest));
});
