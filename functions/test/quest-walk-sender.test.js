"use strict";
const test=require('node:test');
const assert=require('node:assert/strict');

async function fixture(writeOverride,audience=false) {
  const {createWalkSender,createAudienceWalkSender}=await import('../../quest/walk-sender.mjs');
  let time=0,timer=null,sequence=0;
  const writes=[],errors=[];
  const pose={x:6,y:6,facing:'down',name:'Traveler',shield:'wood'};
  const makeSender=audience?createAudienceWalkSender:createWalkSender;
  const sender=makeSender(pose,{
    now:()=>time, nextSequence:()=>++sequence, onError:error=>errors.push(error),
    write:async patch=>{writes.push(patch);await writeOverride?.(patch);},
    schedule:(run,delay)=>{timer={run,due:time+delay};return timer;},
    unschedule:()=>{timer=null;},
  });
  function advance(ms) {
    time+=ms;
    if(timer && time>=timer.due)timer.run();
  }
  function change(fields) {Object.assign(pose,fields);sender.update(pose);}
  return {sender,writes,errors,change,advance};
}

test('sends the first step then two then three, preserving corners, a reversal and a trailing step',async()=>{
  const {sender,writes,change,advance}=await fixture();
  change({x:7,facing:'right'});
  assert.deepEqual(writes,[{x:7,facing:'right',walk:'1:r'}]);
  advance(150);change({y:7,facing:'down'});
  assert.equal(writes.length,1);
  advance(150);change({x:8,facing:'right'});
  assert.deepEqual(writes[1],{x:8,y:7,walk:'2:dr'});
  advance(150);change({x:9});
  advance(150);change({x:8,facing:'left'});
  advance(150);change({y:8,facing:'down'});
  assert.deepEqual(writes[2],{y:8,facing:'down',walk:'3:rld'});
  advance(150);change({x:7,facing:'left'});
  advance(189);assert.equal(writes.length,3);
  advance(1);assert.deepEqual(writes[3],{x:7,facing:'left',walk:'4:l'});
  advance(30000);await sender.flush();assert.equal(writes.length,4);
});

test('explicit final sync waits for the write and queues no duplicate; full-turn packets survive an unchanged endpoint',async()=>{
  let release;
  const ack=new Promise(resolve=>{release=resolve;});
  const {sender,writes,change,advance}=await fixture(()=>ack);
  change({x:7,facing:'right'});
  advance(150);change({x:6,facing:'left'});
  advance(150);change({x:7,facing:'right'});
  assert.deepEqual(writes[1],{walk:'2:lr'});
  advance(150);change({x:8});
  const confirmed=sender.flush();
  assert.deepEqual(writes[2],{walk:'3:r',x:8});
  let done=false;confirmed.then(()=>{done=true;});
  await Promise.resolve();assert.equal(done,false);
  release();await confirmed;assert.equal(done,true);
  await sender.flush();assert.equal(writes.length,3);
});

test('warp drops buffered steps; cosmetic changes merge immediately and closing cancels pending motion',async()=>{
  const {sender,writes,change,advance}=await fixture();
  change({x:7,facing:'right'});
  advance(150);change({x:8});
  change({shield:'iron'});
  assert.deepEqual(writes[1],{x:8,shield:'iron',walk:'2:r'});
  advance(150);change({y:7,facing:'down'});
  change({x:14,y:4,facing:'up'});
  assert.deepEqual(writes[2],{x:14,y:4,facing:'up',walk:null});
  advance(150);change({x:13,facing:'left'});
  assert.deepEqual(writes[3],{x:13,facing:'left',walk:'3:l'});
  advance(150);change({x:12});sender.close();advance(30000);
  assert.equal(writes.length,4);
});

test('quiet walking, turning, stopping and flushing send no pose until the first neighbor arrives',async()=>{
  const {sender,writes,change,advance}=await fixture(undefined,true);
  sender.setAudience(false);
  for(let step=0;step<36;step++){
    change({x:step%2?6:7,facing:step%2?'left':'right'});advance(150);
  }
  change({facing:'up'});advance(22000);await sender.flush();
  assert.deepEqual(writes,[]);
  change({x:10,name:'Another',shield:'iron'});
  assert.deepEqual(writes,[{name:'Another',shield:'iron'}]);
  sender.setAudience(true);sender.setAudience(true);
  assert.deepEqual(writes.slice(1),[{name:'Another',shield:'iron',x:10,y:6,facing:'up',walk:null,sharing:true}]);
  change({x:11,facing:'right'});advance(150);change({y:7,facing:'down'});
  assert.deepEqual(writes[2],{x:11,facing:'right',walk:'1:r'});
  sender.setAudience(false);sender.setAudience(false);advance(22000);
  assert.deepEqual(writes.slice(3),[{sharing:false}]);
  change({y:6,facing:'up'});change({x:12,facing:'right'});await sender.flush();
  assert.equal(writes.length,4);
  sender.setAudience(true);
  assert.deepEqual(writes[4],{name:'Another',shield:'iron',x:12,y:6,facing:'right',walk:null,sharing:true});
  sender.close();sender.setAudience(true);change({x:13});advance(30000);
  assert.equal(writes.length,5);
});

test('actions wait for the wake snapshot even when no step followed it',async()=>{
  let confirm;
  const ack=new Promise(resolve=>{confirm=resolve;});
  const {sender,writes,change}=await fixture(()=>ack,true);
  change({x:8,facing:'right'});sender.setAudience(true);
  let done=false;
  const flushed=sender.flush().then(()=>{done=true;});
  await Promise.resolve();assert.equal(done,false);
  assert.deepEqual(writes,[{x:8,y:6,facing:'right',name:'Traveler',shield:'wood',walk:null,sharing:true}]);
  confirm();await flushed;assert.equal(done,true);
});

test('only the session owner can attach a bounded walk to a valid endpoint', {
  skip:process.env.RUN_QUEST_CHANNEL_EMULATOR!=='1', timeout:25000
},async()=>{
  const fs=require('node:fs'),path=require('node:path');
  const {randomBytes}=require('node:crypto');
  const {initializeTestEnvironment,assertFails,assertSucceeds}=require('@firebase/rules-unit-testing');
  const host=process.env.FIREBASE_DATABASE_EMULATOR_HOST;
  assert.match(host || '',/^127\.0\.0\.1:\d+$/);
  const env=await initializeTestEnvironment({
    projectId:'demo-walk-'+randomBytes(4).toString('hex'),
    database:{host:'127.0.0.1',port:Number(host.split(':')[1]),
      rules:fs.readFileSync(path.join(__dirname,'../../database.rules.json'),'utf8')}
  });
  const posePath='questTown/sessions/one/presence';
  try {
    await env.withSecurityRulesDisabled(async ctx=>ctx.database().ref('questTown').update({
      'channelSeats/ch1/owner/one':{until:Date.now()+90000,sequence:1},
      'sessions/one':{uid:'owner',channel:1,presence:{name:'Traveler',x:4,y:4,facing:'right',shield:'wood',at:Date.now()}}
    }));
    const owner=env.authenticatedContext('owner').database().ref(posePath);
    await assertSucceeds(owner.update({x:5,y:6,at:Date.now(),walk:'12:rdd'}));
    for(const bad of ['0:rd','13:rrrr','14:rx','15:',{seq:16,path:'r'}]) {
      await assertFails(owner.update({at:Date.now(),walk:bad}));
    }
    await assertFails(env.authenticatedContext('other').database().ref(posePath).update({walk:'17:rr',at:Date.now()}));
    await assertFails(owner.update({x:24,walk:'18:r',at:Date.now()}));
    await assertSucceeds(owner.update({walk:null,at:Date.now()}));
    await assertSucceeds(owner.update({sharing:false,at:Date.now()}));
    await assertSucceeds(owner.update({sharing:true,x:6,facing:'left',at:Date.now()}));
    await assertFails(owner.update({sharing:'true',at:Date.now()}));
    await assertFails(env.authenticatedContext('other').database().ref(posePath).update({sharing:true,at:Date.now()}));
    await assertSucceeds(owner.set({name:'Legacy',x:5,y:6,at:Date.now(),facing:'left',shield:'wood'}));
    await assertFails(owner.update({companion:'dragon:3',at:Date.now()}));
    await env.withSecurityRulesDisabled(ctx=>ctx.database().ref(posePath+'/companion').set('gel:0'));
    await assertSucceeds(owner.update({x:6,walk:'19:r',at:Date.now()}));
    await assertFails(owner.update({companion:'gel:3',at:Date.now()}));
    await assertFails(owner.update({companion:null,at:Date.now()}));
      await assertFails(owner.update({grade:5,at:Date.now()}));
      await env.withSecurityRulesDisabled(ctx=>ctx.database().ref(posePath+'/grade').set(2));
      await assertSucceeds(owner.update({x:7,facing:'right',at:Date.now()}));
      await assertFails(owner.update({grade:5,at:Date.now()}));
      await assertFails(owner.update({grade:null,at:Date.now()}));
      await assertFails(owner.update({outfit:'{"skins":{"head":"head-king"}}',at:Date.now()}));
      await env.withSecurityRulesDisabled(ctx=>ctx.database().ref(posePath+'/outfit').set('{"worn":{}}'));
      await assertSucceeds(owner.update({x:8,facing:'down',at:Date.now()}));
      await assertFails(owner.update({outfit:'{}',at:Date.now()}));
      await assertFails(owner.update({outfit:null,at:Date.now()}));
  } finally {await env.cleanup();}
});
