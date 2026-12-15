const test=require('node:test');
const assert=require('node:assert/strict');

function audioContext(){
  return {
    state:'running',currentTime:10,destination:{},nodes:[],decoded:[],
    async resume(){this.state='running';},
    async decodeAudioData(bytes){
      const id=new Uint8Array(bytes)[0];
      this.decoded.push(id);
      return {id};
    },
    createBufferSource(){
      const audio=this;
      const node={
        context:audio,playbackRate:{value:1},stopped:false,
        connect(gain){this.gain=gain;},disconnect(){},
        start(when,offset){this.when=when;this.offset=offset;audio.nodes.push(this);},
        stop(){this.stopped=true;},
      };
      return node;
    },
    createGain(){return {gain:{value:1,setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},disconnect(){}};},
  };
}
const wave=id=>new Response(Uint8Array.of(id));

test('catch audio loads on demand, follows the effects toggle and cancels a pending result',async t=>{
  const {createDungeonSfx}=await import('../../quest/dungeon-sfx.mjs');
  const context=audioContext(),download=Promise.withResolvers(),files=[];
  let enabled=false;
  t.mock.method(globalThis,'fetch',url=>{files.push(url.pathname.split('/').at(-1));return download.promise;});
  const effects=createDungeonSfx({getContext:()=>context,isEnabled:()=>enabled});
  await effects.prepareCatch();await effects.catchFish();
  assert.deepEqual(files,[]);
  enabled=true;
  const ready=effects.prepareCatch(),pending=effects.catchFish();
  effects.stopCatch();
  download.resolve(wave(3));await Promise.all([ready,pending]);
  assert.equal(context.nodes.length,0);
  await effects.catchFish();
  assert.deepEqual(files,['catch.wav']);
  assert.deepEqual(context.decoded,[3]);
  assert.equal(context.nodes.length,1);
  assert.equal(context.nodes[0].gain.gain.value,.52);
  effects.stop();assert.ok(context.nodes[0].stopped);
});

test('sound is opt-in and one decoded copy serves preparation, selection and confirmed swings',async t=>{
  const {createDungeonSfx}=await import('../../quest/dungeon-sfx.mjs');
  const context=audioContext(),files=[];
  let enabled=false;
  t.mock.method(globalThis,'fetch',async url=>{
    const kind=url.pathname.split('/').at(-1);
    files.push(kind);
    return wave(kind==='select.wav'?1:2);
  });
  const effects=createDungeonSfx({getContext:()=>context,isEnabled:()=>enabled});
  await Promise.all([effects.prepare(),effects.select(),effects.attack([{}])]);
  assert.deepEqual(files,[]);assert.deepEqual(context.nodes,[]);
  enabled=true;
  context.state='suspended';
  await Promise.all([effects.prepare(),effects.select(),effects.prepare()]);
  await effects.attack([{critical:false}]);await effects.prepare();
  assert.deepEqual(files.sort(),['select.wav','slash.wav']);
  assert.deepEqual(context.decoded.sort(),[1,2]);
  assert.deepEqual(context.nodes.map(n=>n.buffer.id),[1,2]);
});

test('confirmed strikes follow the visual cadence and cancel independently of command sounds',async t=>{
  const {createDungeonSfx}=await import('../../quest/dungeon-sfx.mjs');
  const {repeatMs}=await import('../../quest/battle-effects.mjs');
  const ctx=audioContext();
  t.mock.method(globalThis,'fetch',async()=>wave(2));
  t.mock.method(performance,'now',()=>123);
  const effects=createDungeonSfx({getContext:()=>ctx,isEnabled:()=>true});
  await effects.prepare();await effects.select();
  await effects.attack([{}, {critical:true}, {}, {}]);
  const [selection,...swings]=ctx.nodes;
  assert.deepEqual(swings.map(n=>n.when),[10,10+repeatMs/1000,10+2*repeatMs/1000,10+3*repeatMs/1000]);
  assert.ok(swings[1].playbackRate.value>swings[0].playbackRate.value);
  assert.ok(swings[1].gain.gain.value>swings[0].gain.gain.value);
  effects.stopAttack();
  assert.ok(swings.every(node=>node.stopped));
  assert.equal(selection.stopped,false);
  effects.stop();assert.ok(selection.stopped);
  await effects.attack([]);assert.equal(ctx.nodes.length,5);
  await effects.attack(Array.from({length:12},()=>({})));
  const burst=ctx.nodes.slice(5);
  assert.equal(burst.length,12);
  assert.equal(burst.at(-1).when,10+3*repeatMs/1000);
  assert.ok(burst[0].gain.gain.value<swings[0].gain.gain.value);
});

test('obsolete or delayed sounds stay silent and a failed download can retry',async t=>{
  const {createDungeonSfx}=await import('../../quest/dungeon-sfx.mjs');
  const ctx=audioContext(),download=Promise.withResolvers();
  let time=0,respond=()=>download.promise;
  t.mock.method(performance,'now',()=>time);
  t.mock.method(globalThis,'fetch',()=>respond());
  const effects=createDungeonSfx({getContext:()=>ctx,isEnabled:()=>true});
  const queued=effects.attack([{},{}]);effects.stopAttack();
  download.resolve(wave(2));await queued;
  assert.equal(ctx.nodes.length,0);
  respond=async()=>new Response(null,{status:503});
  await effects.select();assert.equal(ctx.nodes.length,0);
  const delayed=Promise.withResolvers();
  respond=()=>delayed.promise;
  const selection=effects.select();time=700;
  delayed.resolve(wave(1));await selection;assert.equal(ctx.nodes.length,0);
  await effects.select();assert.equal(ctx.nodes.length,1);
});

test('a late-loaded combo skips an expired first strike and keeps its remaining impacts on time',async t=>{
  const {createDungeonSfx}=await import('../../quest/dungeon-sfx.mjs');
  const ctx=audioContext(),download=Promise.withResolvers();
  let time=0;
  t.mock.method(performance,'now',()=>time);
  t.mock.method(globalThis,'fetch',()=>download.promise);
  const effects=createDungeonSfx({getContext:()=>ctx,isEnabled:()=>true});
  const combo=effects.attack([{}, {}, {}]);
  time=295;ctx.currentTime=10.295;download.resolve(wave(2));await combo;
  assert.equal(ctx.nodes.length,2);
  assert.equal(ctx.nodes[0].when,10.295);assert.equal(ctx.nodes[0].offset,.043);
  assert.equal(ctx.nodes[1].when,10.504);assert.equal(ctx.nodes[1].offset,0);
});
