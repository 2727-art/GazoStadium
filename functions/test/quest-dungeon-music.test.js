const test=require('node:test');
const assert=require('node:assert/strict');
const {setImmediate:flush}=require('node:timers/promises');
const {readFile}=require('node:fs/promises');
const {createHash}=require('node:crypto');

test('the field and battle recordings have distinct content-addressed cache URLs',async()=>{
  const {QUEST_MUSIC_TRACKS}=await import('../../quest/quest-music-tracks.mjs');
  assert.notEqual(QUEST_MUSIC_TRACKS.dungeon,QUEST_MUSIC_TRACKS.battle);
  for(const scene of ['dungeon','battle']){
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
  music.setScene('town');assert.ok(audio.paused);
  assert.deepEqual(requests,['dungeon','battle']);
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

test('late fetches cannot start an obsolete track or play after a return to town',async()=>{
  const pending={};
  for(const track of ['dungeon','battle'])pending[track]=Promise.withResolvers();
  const {music,audio,states}=await fixture(track=>pending[track].promise);
  music.setEnabled(true);music.setScene('dungeon');music.setScene('battle');
  pending.battle.resolve('blob:battle');await flush();assert.equal(audio.src,'blob:battle');
  music.setScene('town');pending.dungeon.resolve('blob:dungeon');await flush();
  assert.ok(audio.paused);assert.equal(audio.src,'blob:battle');assert.equal(states.at(-1),'idle');
});

test('a gesture primes silently in town and a subsequent gesture retries blocked playback',async()=>{
  const {music,audio,states,requests}=await fixture();
  music.setEnabled(true);music.unlock();await flush();
  assert.ok(audio.src.startsWith('data:audio/wav'));assert.ok(audio.paused);
  assert.deepEqual(requests,[]);
  audio.blocked=true;music.setScene('dungeon');await flush();assert.equal(states.at(-1),'blocked');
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
