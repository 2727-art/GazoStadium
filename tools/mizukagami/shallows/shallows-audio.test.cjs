'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'shallows-audio.js'),'utf8');
const voices=fs.readFileSync(path.join(__dirname,'cat-voice.js'),'utf8');
const world={window:{},THREE:{}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'world.js'),'utf8'),world);
const dock={x:0,z:-5,speed:0},away={x:-45,z:-6};
const settle=()=>new Promise(resolve=>setImmediate(resolve));

function setup(fail=new Set(),coatId=0,form=0){
  const starts=[],requests=[];
  const env={window:{},lakeWorld:world.window.lakeWorld,console:{warn(){}},
    async fetch(url){
      const name=path.basename(url);
      requests.push(name);
      return {ok:!fail.has(name),status:404,arrayBuffer:async()=>name};
    }};
  const ctx={currentTime:0,decodeAudioData:async file=>file,
    createStereoPanner(){return {pan:{setTargetAtTime(value){this.value=value;}},connect(){},disconnect(){}};},
    createGain(){
      let current=1,ramps=[];
      const gain={
        get value(){
          let previous=current;
          for(const [time,value] of ramps){
            if(time>ctx.currentTime+1e-6)break;
            previous=value;
          }
          return previous;
        },
        set value(v){current=v;ramps=[];},
        cancelScheduledValues(){this.value=this.value;},
        setTargetAtTime(v){this.value=v;},
        setValueAtTime(v){this.value=v;},
        linearRampToValueAtTime(v,t){ramps.push([t,v]);}
      };
      return {gain,connect(dest){this.dest=dest;},disconnect(){}};
    },
    createBufferSource(){return {connect(g){this.out=g;return g;},disconnect(){},playbackRate:{},
      start(t,offset,duration){starts.push(this);this.offset=offset;this.duration=duration;},
      stop(t){this.stopAt=t;}};}};
  vm.runInNewContext(source,env);
  vm.runInNewContext(voices,env);
  const buses={cat:{},environment:{},effects:{}};
  const voice=env.window.createCatVoice(ctx,buses.cat,()=>.4,{coatId,form});
  const sound=env.window.createShallowsAudio(ctx,buses.environment,()=>.4,buses.effects);
  const tick=(t,pt=dock,hour=1,rain=0)=>{ctx.currentTime=t;sound.update(pt,hour,rain,2,0);};
  return {sound,voice,ctx,tick,requests,buses,of:name=>starts.filter(s=>s.buffer===name)};
}

test('water, oar strokes and cat voices follow separate controls, including after moving',async()=>{
  const {sound,voice,tick,buses,of}=setup();
  tick(0);voice.start();await settle();tick(1);
  sound.row(2);voice.say('call');
  assert.equal(of('lake.mp3')[0].out.dest,buses.environment);
  assert.equal(of('oar.wav')[0].out.dest,buses.effects);
  assert.equal(of('sweet.wav')[0].out.dest,buses.cat);
  tick(2,away);await settle();tick(3,away);sound.row(3);
  assert.equal(of('cove.mp3')[0].out.dest,buses.environment);
  assert.equal(of('oar.wav')[1].out.dest,buses.effects);
});

test('the dock keeps its shore, leaves and morning mix, fading out indoors',async()=>{
  const {sound,tick,requests,of}=setup();
  tick(0,null);
  assert.equal(requests.length,0);
  assert.equal(sound.row(1),false);
  tick(1);await settle();tick(2);tick(5);tick(22);
  assert.ok(sound.natural);
  assert.equal(of('lake.mp3').length,1);
  const bed=of('lake.mp3')[0];
  assert.equal(bed.loopEnd-bed.loopStart,36);
  assert.equal(of('shore.mp3').length,1);
  assert.equal(of('leaves.mp3').length,1);
  assert.equal(requests.length,4);
  tick(24,null);
  assert.ok(!sound.natural&&bed.stopAt>24);
  tick(26);tick(30);
  assert.equal(of('lake.mp3').length,2);
  assert.equal(requests.length,4);
  tick(31,dock,0,2);
  assert.ok(!requests.includes('morning.mp3'));
  tick(32,dock,0);await settle();tick(33,dock,0);
  assert.equal(of('morning.mp3').length,1);
  assert.equal(new Set(requests).size,5);
  tick(34,dock,3);
  assert.ok(of('morning.mp3')[0].stopAt>34);
});

const stops=[
  ['cove',-40,-9.2,22,'flight.mp3'],['hollow',-55,-44.3,22,'maple.wav'],
  ['beach',43,-10,20.75,'ripple.wav'],['blue',78,-42,22,'leap.wav'],
  ['strait',-1.68,-24.84,21,'surf.mp3'],['eddy',-20,-96,20,'pass.mp3'],
  ['falls',-19.4,-49.7,20.5,'mist.mp3'],['dragon',24,-57.5,22,'shadow.mp3']
];
test('each reach fetches only its own bank and the common oars, with guarded loop edges',async()=>{
  for(const [key,x,z,span,fx] of stops){
    const {tick,requests,of,sound}=setup();
    const boat={x,z},bed=key+'.mp3';
    tick(0,boat);await settle();tick(.33,boat);tick(4,boat);
    assert.deepEqual(requests,[bed,'oar.wav',fx]);
    assert.ok(sound.row(2));
    const [src]=of(bed);
    assert.ok(src.loop&&src.offset>=src.loopStart&&src.offset<src.loopEnd);
    assert.equal(src.loopStart,.24);
    assert.equal(src.loopEnd,.24+span);
    if(key==='falls'||key==='strait')assert.equal(of(fx).length,1);
    else assert.equal(of(fx).length,0);
    const base=src.out.gain.value;
    tick(5,boat,1,2);
    assert.ok(src.out.gain.value<base);
    assert.equal(of(bed).length,1);
    sound.leave(true);
    assert.ok(!sound.natural&&src.stopAt<5.2);
  }
});

test('a U-turn preserves the phase and power of each bed, without restarting the oar or cat',async()=>{
  const {sound,voice,ctx,tick,requests,of}=setup();
  tick(0);voice.start();await settle();tick(1);
  const first=of('lake.mp3')[0];
  tick(1.1,away);await settle();tick(1.2);tick(1.3,away);
  assert.equal(of('cove.mp3').length,0);
  sound.row(2);voice.say('call');
  tick(1.6,away);
  ctx.currentTime=2.5; // No animation frame for 900 ms.
  const incoming=of('cove.mp3')[0];
  const power=()=>(first.out.gain.value/2.35)**2+(incoming.out.gain.value/.79)**2;
  assert.ok(Math.abs(power()-1)<.001);
  assert.ok(Math.abs(incoming.out.gain.value/.79-Math.SQRT1_2)<.001);
  assert.ok(first.out.gain.value>0&&incoming.out.gain.value>0);
  tick(2.6);tick(2.9);tick(3.8);
  assert.ok(Math.abs(power()-1)<.001);
  tick(4.8);
  assert.equal(of('lake.mp3').length,1);
  for(const file of ['sweet.wav','oar.wav','lake.mp3'])assert.equal(of(file)[0].stopAt,undefined);
  assert.ok(incoming.stopAt>4.8);
  assert.equal(requests.filter(n=>n==='cove.mp3').length,1);
});

test('a slow, failed or obsolete decode cannot stop the old bed early or play after a mute',async()=>{
  const {sound,tick,ctx,of}=setup();
  tick(0);await settle();tick(1);
  let release;
  ctx.decodeAudioData=file=>file==='cove.mp3'?new Promise(resolve=>{release=()=>resolve(file);}):file;
  tick(2,away);await settle();tick(3.8,away);
  assert.ok(sound.natural&&!of('lake.mp3')[0].stopAt);
  assert.equal(of('cove.mp3').length,0);
  sound.leave(true);release();await settle();
  assert.ok(!sound.natural&&of('lake.mp3')[0].stopAt);
  assert.equal(of('cove.mp3').length,0);
  const fail=setup(new Set(['cove.mp3']));
  fail.tick(1,away);await settle();fail.tick(2,away);
  assert.ok(!fail.sound.natural);
  assert.ok(fail.sound.event('flight.mp3',-45,-8));
  assert.equal(fail.of('flight.mp3').length,1);
});

test('late recovery fades in and a third bank evicts the oldest recordings',async()=>{
  const {tick,ctx,of,sound,requests}=setup();
  const beach={x:43,z:-10};
  let release;
  ctx.decodeAudioData=file=>file==='cove.mp3'?new Promise(resolve=>{release=()=>resolve(file);}):file;
  tick(0);await settle();tick(1);tick(2,away);await settle();
  tick(4.7,away);
  assert.equal(sound.natural,false);
  release();await settle();tick(5,away);tick(7,away);
  assert.equal(sound.natural,true);
  assert.ok(of('lake.mp3')[0].stopAt);
  assert.equal(of('cove.mp3').length,1);
  tick(8,beach);await settle();tick(8.3,beach);tick(11,beach);
  tick(12);await settle();tick(12.3);
  assert.equal(requests.filter(n=>n==='lake.mp3').length,2);
  assert.equal(requests.filter(n=>n==='oar.wav').length,1);
});

test('actual surface events select individual leaf contacts and both halves of the jump',async()=>{
  const {tick,sound,of}=setup();
  const wood={x:-55,z:-44},blue={x:78,z:-42};
  const leaf=()=>sound.event('maple.wav',-58,-46,.16);
  tick(0,wood);await settle();tick(1,wood);
  sound.event('maple.wav',-67,-46,.16);
  assert.equal(of('maple.wav').length,0);
  leaf();leaf();tick(3,wood);leaf();tick(5,wood);leaf();
  assert.deepEqual(of('maple.wav').map(s=>[s.offset,s.duration]),[[0,.24],[.24,.24]]);
  assert.ok(of('maple.wav')[0].out.dest.pan.value<0);
  tick(6,blue);await settle();tick(7,blue);assert.equal(leaf(),false);
  sound.event('leap.wav',71,-46,.73);tick(8.3,blue);sound.event('leap.wav',83,-46,1);
  assert.deepEqual(of('leap.wav').map(s=>[s.offset,s.duration]),[[0,1],[1,1.6]]);
  assert.ok(of('leap.wav')[1].out.dest.pan.value>0);
});

test('only nearby wildlife is audible and a continuous pass does not repeat on each frame',async()=>{
  for(const [key,x,z,,file] of stops.filter(s=>['cove','beach','eddy','dragon'].includes(s[0]))){
    const {tick,sound,of}=setup();
    tick(0,{x,z});await settle();tick(1,{x,z});
    sound.event(file,x-30,z-20);
    if(key==='dragon')sound.event(file,x-2,z,.05);
    assert.equal(of(file).length,0);
    for(let i=0;i<90;i++){
      tick(1+i/30,{x,z});sound.event(file,x-3+i/16,z-3);
    }
    assert.equal(of(file).length,1);
    tick(4,null);assert.ok(of(file)[0].stopAt>4);
    assert.equal(sound.event(file,x,z),false);
  }
});

test('stroke slots vary with the movement of the boat',async()=>{
  const {sound,tick,of}=setup();
  tick(0);await settle();tick(1);
  sound.row(.1);sound.row(3);
  const [a,b]=of('oar.wav');
  assert.notEqual(a.offset,b.offset);
  assert.equal(a.duration,1);
  assert.ok(a.out.gain.value<b.out.gain.value);
});

test('individual failures fall back without request storms or delayed playback after mute',async()=>{
  const fail=new Set(['lake.mp3','oar.wav','morning.mp3']);
  const {sound,tick,requests,of}=setup(fail);
  tick(0,dock,0);sound.leave(true);await settle();
  assert.equal(of('lake.mp3').length,0);
  assert.equal(of('morning.mp3').length,0);
  tick(4,dock,0);await settle();
  const count=requests.length;
  for(let n=5;n<100;n++)tick(n,dock,0);
  assert.equal(requests.length,count);
  assert.equal(sound.natural,false);
  assert.equal(sound.row(1),false);
  sound.leave();fail.clear();tick(110);await settle();tick(111);
  assert.equal(of('lake.mp3').length,1);
});

test('all coats share recordings, vary the first call, and respect cooldowns across mute',async()=>{
  const first=['sweet','sweet','reply','call','call','reply'];
  for(const [id,expected] of first.entries()){
    const {voice,requests,of,ctx}=setup(new Set(),id);
    assert.equal(requests.length,0);
    voice.start();await settle();assert.equal(requests.length,7);
    const g={kind:'call',phase:.17,weight:1,seconds:2.88};
    voice.observe({gesture:g});assert.equal(of(expected+'.wav').length,0);
    g.phase=.19;
    assert.equal(voice.observe({gesture:g}),expected);
    const [src]=of(expected+'.wav');
    assert.equal(src.playbackRate.value,1);
    assert.equal(g.syllable,expected);
    src.onended();voice.observe({gesture:g});
    assert.equal(of(expected+'.wav').length,1);
    voice.stop();voice.start();ctx.currentTime=115;
    assert.equal(voice.replyDue(),false);
    assert.equal(voice.say('call'),'');
    ctx.currentTime=301;
    assert.ok(voice.replyDue());
    assert.notEqual(voice.say('call'),expected);
    assert.equal(requests.length,7);
  }
});

test('stationary boat times voices to the drawn pose, with two different soft breaths',async()=>{
  const {voice,ctx,of}=setup();
  voice.start();await settle();
  const heard=[];
  for(let i=0;i<30*95;i++){
    const t=ctx.currentTime=i/30;
    const pose=voice.idlePose(t,1/30,t>=20);
    if(t<20)assert.equal(pose,null);
    const name=voice.observe({gesture:pose});
    if(name){
      heard.push([pose.kind,name]);
      const source=of(name+'.wav').at(-1);
      assert.ok(t>28);
      if(name==='breath')assert.ok(pose.phase>=.22&&pose.phase<.65);
      if(name==='yawn')assert.equal(source.playbackRate.value,1);
      source.onended();
    }
  }
  assert.deepEqual(heard,[['call','sweet'],['yawn','yawn'],['doze','breath'],['doze','breath']]);
  const [a,b]=of('breath.wav');
  assert.notEqual(a.offset,b.offset);
  assert.equal(a.duration,1.25);
});

test('a long idle visit leaves minutes between spontaneous calls without repeating a take',async()=>{
  const counts=[];
  for(let coat=0;coat<6;coat++){
    const {voice,ctx,of}=setup(new Set(),coat);
    voice.start();await settle();
    const calls=[];
    // Advance the two clocks together for 30 minutes without any input.
    for(let i=0;i<1800*15;i++){
      const t=ctx.currentTime=i/15;
      const g=voice.idlePose(t,1/15,true);
      const name=voice.observe({gesture:g});
      if(!name)continue;
      of(name+'.wav').at(-1).onended();
      if(g.kind!=='call')continue;
      if(calls.length){
        const prev=calls.at(-1);
        assert.notEqual(prev.name,name);
        assert.ok(t-prev.t>=120&&t-prev.t<315);
      }
      calls.push({name,t});
    }
    assert.ok(calls.length>=6);
    counts.push(calls.length);
  }
  assert.ok(counts[5]>counts[1]);
});

test('purring follows touch, ducks while trilling and stops on mute without a late reply',async()=>{
  const {voice,of,ctx}=setup();
  voice.start();await settle();
  voice.purr(.3);voice.purr(1);
  assert.equal(of('purr.wav').length,1);
  const [purr]=of('purr.wav');
  const touch={close:{contact:.83}};
  assert.equal(voice.observe(touch),'trill');
  voice.purr(1);
  assert.equal(purr.out.gain.value,0);
  of('trill.wav')[0].onended();voice.purr(1);
  assert.ok(purr.out.gain.value>0);
  ctx.currentTime=60;voice.observe(touch);
  assert.equal(of('trill.wav').length,1);
  voice.purr(0);assert.ok(purr.stopAt>60);
  voice.say('yawn');voice.stop();
  assert.ok(of('yawn.wav')[0].stopAt>60);
  assert.equal(voice.purr(1),false);assert.equal(voice.say('call'),'');
});

test('a waking young cat, interrupted nap and skipped frame do not replay an exhale',async()=>{
  const {voice,of}=setup(new Set(),1,1);
  voice.start();await settle();
  const g={kind:'doze',seconds:7.1,weight:1,phase:.22};
  voice.observe({gesture:g});of('breath.wav')[0].onended();
  g.phase=.63;voice.observe({gesture:g});
  assert.equal(of('breath.wav').length,1);
  voice.observe({gesture:{...g,phase:.22}});
  voice.observe(null);
  assert.ok(of('breath.wav')[1].stopAt);
  voice.sleep(1.5,0);
  assert.equal(of('breath.wav').length,2);
  voice.sleep(3.64,3.59);voice.sleep(3.65,3.64);
  voice.wake();assert.ok(of('breath.wav')[2].stopAt);
  assert.equal(of('breath.wav').length,3);
});

test('loss of one meow or the sleep bank does not disable other sounds or retry per frame',async()=>{
  const fail=new Set(['sweet.wav','breath.wav','purr.wav']);
  const {voice,tick,of,requests}=setup(fail);
  voice.start();voice.stop();await settle();
  assert.equal(voice.replyDue(),false);
  voice.start();await settle();tick(2,away);
  assert.equal(voice.purr(1),false);
  const count=requests.length;
  for(let i=0;i<20;i++)assert.equal(voice.sleep(i,i-.1),false);
  assert.equal(requests.length,count);
  assert.ok(['reply','call'].includes(voice.say('call')));
  assert.equal(of('sweet.wav').length,0);
  voice.stop();fail.clear();voice.start();await settle();
  assert.ok(voice.purr(.5));
});
