'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const schedule=require('./radio-clock.js');
const source=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const noon=Date.parse('2026-12-22T12:05:55+09:00');

function receiver(saved=new Map()){
  const nodes=new Map(),network=[],played=[],pending=[],timers=new Set();
  const param=()=>({value:1,targets:[],setTargetAtTime(value,at,ramp){this.targets.push({value,at,ramp});this.value=value;},
    setValueAtTime(value){this.value=value;},linearRampToValueAtTime(value){this.peak=Math.max(value,this.peak||0);},cancelScheduledValues(){}});
  const node=()=>({gain:param(),frequency:{},Q:{},connect(dest){this.dest=dest;return dest;},disconnect(){}});
  const master=node(),scenery=node(),peaks=node();
  const ctx={currentTime:1,createGain:node,createBiquadFilter:node,createWaveShaper:()=>peaks,resume:async()=>{},
    decodeAudioData:async key=>({key,duration:30.12}),
    createBufferSource(){return {...node(),start(at,offset,duration){played.push({source:this,key:this.buffer.key,at,offset,duration});},
      stop(){this.stopped=true;}};}};
  const $=id=>{
    if(!nodes.has(id))nodes.set(id,{classList:{toggle(){}},querySelector(){return $(id+'-child');},
      addEventListener(){},setAttribute(){},showModal(){this.open=true;}});
    return nodes.get(id);
  };
  const win={lakeCloud:{now:noon},lakeClimate:{},lakeRadioSchedule:schedule};
  const env=vm.createContext({window:win,lakeRadioSchedule:schedule,AbortController,document:{getElementById:$},setTimeout,clearTimeout,
    performance:{now:()=>ctx.currentTime*1000},localStorage:{setItem:(k,v)=>saved.set(k,v),getItem:k=>saved.get(k)??null},
    setInterval(fn){timers.add(fn);return fn;},clearInterval:fn=>timers.delete(fn),
    fetch:(url,{signal})=>{
      if(!signal)return Promise.resolve({ok:true,arrayBuffer:async()=>url});
      network.push(url);
      return new Promise(resolve=>{
        signal.addEventListener('abort',()=>resolve({ok:false}),{once:true});
        pending.push({url,signal,finish:(ok=true)=>resolve({ok,arrayBuffer:async()=>url})});
      });
    }});
  vm.runInContext(source('radio-lengths.js'),env);
  env.lakeRadioLengths=win.lakeRadioLengths;
  vm.runInContext(source('radio.js'),env);
  vm.runInContext(source('sound-settings.js'),env);
  const levels={environment:node(),effects:node(),cat:node()};
  const enable=()=>{
    const out={audio:ctx,master,scenery,levels};
    mixer.sound(out);radio.sound(out);
  };
  const radio=win.createLakeRadio({setPower(){}},enable);
  const mixer=win.createLakeMixer(radio,enable);
  const step=sec=>{ctx.currentTime+=sec;win.lakeCloud.now+=sec*1000;for(const fn of timers)fn();};
  return {$,radio,mixer,levels,step,enable,ctx,network,master,scenery,peaks,live:()=>played.filter(e=>e.offset!==undefined&&!e.source.stopped),pending,win,saved,
    volume:n=>{const slider=$('radioVolume');slider.value=n;slider.oninput();slider.onchange();},
    power:()=>$('radioPower').onclick(),text:id=>$(id).textContent};
}

test('receiver uses server time after a slow fetch and schedules the next slice on the identical sample clock',async()=>{
  const r=receiver();
  r.enable();assert.deepEqual(r.network,[]);
  r.power();assert.match(r.pending[0].url,/day-01-011-/);
  r.step(1.5);r.pending[1].finish();await flush();
  r.step(.3);r.pending[0].finish();await flush();r.step(.1);
  const [now,next]=r.live().sort((a,b)=>a.at-b.at);
  assert.ok(now.offset>26.79&&now.offset<26.85);
  assert.ok(Math.abs(now.at+now.duration-next.at-schedule.overlap)<1e-6);
  assert.equal(r.text('radioState'),'受信中');
  assert.match(r.text('radioItem'),/雪をのせて/);
  r.power();assert.equal(r.live().length,0);
});
test('power-off, visibility and clock correction cancel stale decodes and keep explicit mute separate',async()=>{
  const r=receiver();
  r.power();r.radio.sound(null,true);
  assert.equal(r.saved.get('mizukagami.radio.power'),'on');
  assert.ok(r.pending[0].signal.aborted);
  r.pending[0].finish();await flush();assert.equal(r.live().length,0);
  r.win.lakeCloud.now+=12*3600e3;r.enable();
  assert.match(r.pending[1].url,/night-01/);
  r.win.lakeCloud.now=noon;r.step(.3);
  assert.ok(r.pending[1].signal.aborted);
  r.pending[1].finish();r.pending[2].finish();await flush();
  assert.match(r.live()[0].key,/day-01/);
  r.radio.sound(null);assert.equal(r.live().length,0);
  assert.equal(r.saved.get('mizukagami.radio.power'),'muted');
  r.power();r.pending.forEach(it=>it.finish());await flush();
  assert.equal(r.saved.get('mizukagami.radio.power'),'off');
  assert.equal(r.live().length,0);
});
test('a failed fetch backs off and a later decode rejoins the current instant',async()=>{
  const r=receiver();r.win.lakeCloud.now-=10000;
  r.power();r.pending[0].finish(false);await flush();
  r.step(2);assert.equal(r.network.length,1);assert.equal(r.text('radioState'),'再接続中');
  r.step(1);assert.equal(r.network.length,2);r.pending[1].finish();await flush();
  assert.ok(Math.abs(r.live()[0].offset-18)<.03);
  r.power();
});

test('only received audio lowers the environment, with a smooth release at zero, mute and power off',async()=>{
  const r=receiver(),env=r.scenery.gain;
  r.volume(100);r.power();await flush();
  assert.equal(env.value,1);
  r.pending[0].finish();await flush();
  assert.equal(env.value,1/3);
  assert.ok(env.targets[0].ramp>0);
  r.step(1);r.pending[1].finish();await flush();r.step(4.1);
  assert.equal(env.targets.length,1,'no pumping at the seam');
  r.volume(50);assert.equal(env.value,.5);
  r.volume(0);assert.equal(env.value,1);
  assert.equal(r.peaks.dest.dest.gain.value,0);
  assert.ok(env.targets.at(-1).ramp>env.targets[0].ramp);
  r.volume(100);r.radio.sound(null,true);assert.equal(env.value,1);
  r.enable();assert.equal(env.value,1);
  r.pending.at(-1).finish();await flush();assert.equal(env.value,1/3);
  r.radio.sound(null);assert.equal(env.value,1);
  r.enable();r.pending.at(-1).finish();await flush();
  assert.equal(env.value,1/3);
  r.power();assert.equal(env.value,1);
  assert.equal(r.saved.get('mizukagami.radio.volume'),'100');
  assert.equal(r.master.gain.targets.length,0);
});

test('a future decode alone never ducks a missing programme, and a network gap restores the lake',async()=>{
  const r=receiver(),env=r.scenery.gain;
  r.power();r.step(1);r.pending[1].finish();await flush();
  assert.equal(env.value,1);
  r.pending[0].finish(false);await flush();
  r.step(4.1);assert.ok(env.value<1);
  r.step(26);r.pending.at(-1).finish(false);await flush();
  r.step(4.2);assert.equal(env.value,1);
  r.power();
});

test('AM trims match the masters, preserve cue priority and smoothly cap peaks before the master',async()=>{
  for(const [hour,minute,db] of [[6,0,3],[13,0,6],[17,0,6],[23,0,7.5],[6,18,3]]){
    const r=receiver();
    r.win.lakeCloud.now=Date.UTC(2026,11,22,hour-9,minute,5);
    r.power();r.pending[0].finish();await flush();
    const entry=r.live()[0],curve=r.peaks.curve;
    assert.ok(Math.abs(20*Math.log10(entry.source.dest.gain.peak)-db)<.001);
    assert.equal(curve[1024],0);assert.equal(curve[1152],.25);
    assert.ok(Math.max(...curve)<.81&&Math.min(...curve)>-.81);
    const duck=r.peaks.dest.gain;
    r.radio.mix(0,'bite',false,false,false);assert.ok(duck.value<=.25);
    r.radio.mix(0,'',false,false,true);assert.ok(duck.value<=.4);
    r.radio.mix(0,'',false,false,false);assert.equal(duck.value,1);
    r.power();
  }
});

test('four faders are independent, retain a silent legacy receiver and restore on a fresh visit',()=>{
  const saved=new Map([['mizukagami.radio.volume','0']]);
  const r=receiver(saved),{$}=r;
  assert.deepEqual(['environment','effects','mixCat','mixRadio','radio'].map(id=>$(id+'Level').value),
    ['70%','80%','100%','0%','0%']);
  const change=(name,n)=>{
    const slider=$(name+'Volume');slider.value=n;slider.oninput();slider.onchange();
  };
  change('environment',18);change('mixCat',0);change('mixRadio',77);
  assert.equal($('radioLevel').value,'77%');
  assert.equal(saved.get('mizukagami.radio.volume'),'77');
  assert.deepEqual(r.network,[]);
  r.enable();
  const gains=({levels})=>Object.values(levels).map(n=>n.gain.value);
  assert.deepEqual(gains(r),[.18,.8,0]);
  change('effects',54);
  assert.deepEqual(gains(r),[.18,.54,0]);
  r.volume(33);
  assert.equal($('mixRadioLevel').value,'33%');
  $('mixAuto').checked=false;$('mixAuto').onchange();
  const again=receiver(saved);again.enable();
  assert.deepEqual(gains(again),[.18,.54,0]);
  assert.equal(again.peaks.dest.dest.gain.value,.33);
  assert.equal(again.$('mixAuto').checked,false);
  again.$('mixReset').onclick();
  assert.deepEqual(gains(again),[.7,.8,1]);
  assert.equal(again.peaks.dest.dest.gain.value,.5);
  assert.equal(again.$('mixAuto').checked,true);
  assert.equal(receiver(saved).$('radioLevel').value,'50%');
  assert.deepEqual(again.network,[]);
});

test('auto attenuation can be bypassed mid-programme without restarting it or changing saved ambience',async()=>{
  const r=receiver();r.power();r.pending[0].finish();await flush();
  const playing=r.live()[0],auto=r.$('mixAuto');
  assert.equal(r.scenery.gain.value,.5);
  auto.checked=false;auto.onchange();
  r.volume(100);
  assert.equal(r.scenery.gain.value,1);
  assert.equal(r.levels.environment.gain.value,.7);
  auto.checked=true;auto.onchange();
  assert.equal(r.scenery.gain.value,1/3);
  assert.equal(r.live()[0],playing);
  assert.equal(r.network.length,1);
  for(const key of ['effectsVolume','mixCatVolume']){
    const el=r.$(key);el.value=0;el.oninput();
  }
  r.radio.mix(0,'bite',false,true,true);
  assert.equal(r.peaks.dest.gain.value,1);
  r.power();
  assert.equal(r.scenery.gain.value,1);
});

test('blocked device storage does not prevent adjusting sound or restoring defaults',()=>{
  const denied=()=>{throw Error('denied');};
  const r=receiver({get:denied,set:denied});
  r.enable();r.volume(4);
  assert.equal(r.$('mixRadioLevel').value,'4%');
  r.$('mixReset').onclick();
  assert.equal(r.$('radioLevel').value,'50%');
});
