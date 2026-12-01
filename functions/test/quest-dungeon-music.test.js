const test=require('node:test');
const assert=require('node:assert/strict');
const {setImmediate:flush}=require('node:timers/promises');
const {readFile}=require('node:fs/promises');
const {createHash}=require('node:crypto');

test('town, exploration and battle have distinct content-addressed recordings',async()=>{
  const {QUEST_MUSIC_TRACKS}=await import('../../quest/quest-music-tracks.mjs');
  const scenes=['town','dungeon','battle'];
  assert.equal(new Set(scenes.map(scene=>QUEST_MUSIC_TRACKS[scene])).size,3);
  for(const scene of scenes){
    const url=new URL(QUEST_MUSIC_TRACKS[scene]);
    const content=await readFile(url);
    const hash=createHash('sha256').update(content).digest('hex');
    assert.ok(url.pathname.endsWith('/'+hash.slice(0,16)+'.mp3'),scene);
  }
});

class AudioElement extends EventTarget {
  url='';
  paused=true;
  readyState=0;
  blocked=false;
  currentTime=0;
  get src(){return this.url;}
  set src(url){this.url=url;this.readyState=0;this.currentTime=0;}
  metadata(){this.readyState=1;this.dispatchEvent(new Event('loadedmetadata'));}
  pause(){this.paused=true;}
  play(){
    if(this.blocked)return Promise.reject(new DOMException('Gesture required','NotAllowedError'));
    this.paused=false;
    return Promise.resolve();
  }
}
async function fixture(source=track=>Promise.resolve('blob:'+track)) {
  const {createDungeonMusic}=await import('../../quest/dungeon-music.mjs');
  const audio=new AudioElement(),requests=[],states=[];
  const library={getSource(track){requests.push(track);return source(track);}};
  const music=createDungeonMusic({audio,library,onStatus:state=>states.push(state)});
  return {music,audio,requests,states};
}

test('BGM loads on a visible enabled dungeon, one song plays and the other is prefetched',async()=>{
  const {music,audio,requests}=await fixture();
  music.setScene('dungeon');
  music.unlock();
  music.setVisible(false);
  music.setEnabled(true);
  music.unlock();
  assert.deepEqual(requests,[]);
  music.setVisible(true);
  await flush();
  assert.deepEqual(requests,['dungeon','battle']);
  assert.equal(audio.src,'blob:dungeon');assert.ok(audio.loop);assert.ok(!audio.paused);
  audio.metadata();audio.currentTime=12;
  music.setVisible(false);assert.ok(audio.paused);
  music.setVisible(true);await flush();assert.equal(audio.currentTime,12);
  music.setEnabled(false);assert.ok(audio.paused);
  music.setEnabled(true);await flush();assert.equal(audio.currentTime,12);
  music.setScene('silent');assert.ok(audio.paused);
  assert.deepEqual(requests,['dungeon','battle']);
});
test('the forest raid only loads its own music and returns to the town recording',async()=>{
  const {music,audio,requests}=await fixture();
  music.setEnabled(true);music.setScene('town');await flush();audio.metadata();audio.currentTime=14;
  music.setScene('goddess');await flush();
  assert.deepEqual(requests,['town','goddess']);assert.equal(audio.loop,true);audio.metadata();assert.equal(audio.currentTime,0);
  music.setScene('town');await flush();audio.metadata();assert.equal(audio.currentTime,14);
});

test('town alone loads one song and its position survives fishing, muting and an expedition',async()=>{
  const {music,audio,requests}=await fixture();
  music.setEnabled(true);assert.deepEqual(requests,[]);
  music.setScene('town');await flush();audio.metadata();
  assert.deepEqual(requests,['town']);assert.equal(audio.src,'blob:town');assert.ok(audio.loop);
  audio.currentTime=23;music.setScene('town');assert.equal(audio.currentTime,23);
  music.setEnabled(false);assert.ok(audio.paused);
  music.setEnabled(true);await flush();assert.equal(audio.currentTime,23);
  music.setScene('dungeon');await flush();audio.metadata();assert.equal(audio.currentTime,0);
  audio.currentTime=19;music.setScene('battle');await flush();audio.metadata();assert.equal(audio.currentTime,0);
  music.setScene('dungeon');await flush();audio.metadata();assert.equal(audio.currentTime,19);
  music.setScene('town');await flush();audio.metadata();assert.equal(audio.currentTime,23);
  music.setScene('dungeon');await flush();audio.metadata();assert.equal(audio.currentTime,0);
});

test('identical audio URLs retain exploration position but each battle starts at its beginning',async()=>{
  const {music,audio}=await fixture(()=>Promise.resolve('blob:shared'));
  music.setEnabled(true);music.setScene('dungeon');await flush();
  audio.metadata();audio.currentTime=17;
  music.setScene('battle');await flush();assert.equal(audio.currentTime,0);
  audio.currentTime=6;
  music.setScene('dungeon');await flush();assert.equal(audio.currentTime,17);
  music.setScene('battle');await flush();assert.equal(audio.currentTime,0);
  music.setScene('town');music.setScene('dungeon');await flush();assert.equal(audio.currentTime,0);
});

test('late exploration and town downloads cannot replace the current scene',async()=>{
  const pending={};
  for(const track of ['town','dungeon','battle'])pending[track]=Promise.withResolvers();
  const {music,audio,states}=await fixture(track=>pending[track].promise);
  music.setEnabled(true);music.setScene('dungeon');music.setScene('battle');
  pending.battle.resolve('blob:battle');await flush();assert.equal(audio.src,'blob:battle');
  music.setScene('town');pending.dungeon.resolve('blob:dungeon');await flush();
  assert.ok(audio.paused);assert.equal(states.at(-1),'loading');
  music.setScene('silent');pending.town.resolve('blob:town');await flush();
  assert.ok(audio.paused);assert.equal(audio.src,'blob:battle');assert.equal(states.at(-1),'idle');
});

test('a gesture primes silently before the zone arrives and can start a blocked town track',async()=>{
  const {music,audio,states,requests}=await fixture();
  music.setEnabled(true);music.unlock();await flush();
  assert.ok(audio.src.startsWith('data:audio/wav'));assert.ok(audio.paused);
  assert.deepEqual(requests,[]);
  audio.blocked=true;music.setScene('town');await flush();assert.equal(states.at(-1),'blocked');
  audio.blocked=false;music.unlock();assert.ok(!audio.paused);
  await flush();assert.equal(states.at(-1),'playing');
});

test('an unavailable prefetch does not interrupt playback and a failed track can be retried',async()=>{
  let online=false;
  const {music,audio,states}=await fixture(track=>track==='dungeon' || online
    ?Promise.resolve('blob:'+track):Promise.reject(new Error('offline')));
  music.setEnabled(true);music.setScene('dungeon');await flush();assert.equal(states.at(-1),'playing');
  audio.metadata();audio.currentTime=9;
  music.setScene('battle');await flush();assert.equal(states.at(-1),'error');assert.ok(audio.paused);
  music.setEnabled(false);online=true;music.setEnabled(true);await flush();assert.equal(states.at(-1),'playing');
  music.setScene('dungeon');await flush();audio.metadata();assert.equal(audio.currentTime,9);
});
