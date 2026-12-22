'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {readFileSync,statSync}=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {clock,block,catalogue,shortClips,songs,slot,part}=require('./radio-clock.js');
const episodes=require('./radio-episodes.js');
const context={window:{}};
vm.runInNewContext(readFileSync(path.join(__dirname,'radio-lengths.js'),'utf8'),context);
const lengths=context.window.lakeRadioLengths;
const midnight=Date.parse('2026-12-21T00:00:00+09:00')/1000;
test('All six finished shows use small versioned slices, with no trial readings or fake ranks',()=>{
  assert.deepEqual(Object.keys(episodes).sort(),['day-01','evening-01','evening-02','evening-03','morning-01','night-01']);
  assert.deepEqual(Object.keys(lengths).sort(),[...shortClips].sort());
  assert.equal(catalogue.length,new Set(catalogue).size);
  for(const key of shortClips){
    assert.ok(songs[key]||['on','off','tune'].includes(key));
    assert.ok(lengths[key]>0&&statSync(path.join(__dirname,'radio',key+'.mp3')).size>1024);
  }
  for(const [id,ep] of Object.entries(episodes)){
    assert.ok(ep.duration>700&&ep.duration<slot);
    assert.ok(ep.title&&ep.chapters.length>=8);
    assert.equal(ep.chapters[0][0],0);
    ep.chapters.forEach(([t,name],i)=>assert.ok(name&&t<ep.duration&&(!i||ep.chapters[i-1][0]<t)));
    assert.equal(ep.parts.length,Math.ceil(ep.duration/part));
    ep.parts.forEach((key,i)=>{
      const data=readFileSync(path.join(__dirname,'radio',key+'.mp3'));
      const hash=createHash('sha256').update(data).digest('hex').slice(0,8);
      assert.equal(key,'broadcast/'+id+'-'+String(i).padStart(3,'0')+'-'+hash);
      assert.ok(data.length<400000&&data.length>1024);
    });
  }
});
test('JST boundaries, midnight, independent listeners and joining in the middle of the theme song',()=>{
  const tune=clock(lengths),second=clock(lengths);
  for(const [hour,id] of [[0,'night'],[5,'morning'],[10,'day'],[16,'evening'],[22,'night'],[24,'night']]){
    const time=midnight+hour*3600;
    assert.equal(tune(time).current.show.id,id);
    assert.equal(tune(time-.001).next.show.id,id);
    if(hour%24)assert.notEqual(tune(time-.001).current.show.id,id);
    const joined=tune(time+71.75);
    assert.equal(joined.offset,11.75);
    assert.equal(joined.elapsed,71.75);
    assert.deepEqual(joined,second(time+71.75));
  }
  const song=tune(midnight+10*3600+300);
  assert.equal(song.chapter,'雪をのせて');
  assert.equal(song.current.key,episodes['day-01'].parts[10]);
  assert.equal(song.offset,0);
  assert.deepEqual(song,tune(midnight+10*3600+300));
});
test('Every episode is complete across a week. Only interlude music fades to meet a slot',()=>{
  const played=new Set();
  let cursor=midnight;
  for(let i=0;i<7*86400/slot;i++){
    const queue=block(midnight/slot+i,lengths),ep=queue[0].programme.episode;
    assert.deepEqual(queue.filter(c=>!c.music).map(c=>c.key),ep.parts);
    assert.equal(queue[ep.parts.length].start,cursor+ep.duration);
    for(const clip of queue){
      assert.equal(cursor,clip.start);
      assert.ok(clip.end>cursor);
      if(clip.music){
        assert.ok(songs[clip.key]&&clip.end-clip.start<=lengths[clip.key]);
        assert.ok(clip.end-clip.start>=30);
      }else assert.ok(!clip.trimmed);
      played.add(clip.key);
      cursor=clip.end;
    }
    assert.equal(cursor,midnight+slot*(i+1));
  }
  assert.deepEqual(catalogue.filter(k=>!played.has(k)),['on','off','tune']);
});
test('All three evening episodes air each hour. Regular listeners get a different opening each day',()=>{
  const tune=clock(lengths),at=midnight+16*3600;
  const id=t=>tune(t).current.programme.id;
  for(const step of [slot,86400]){
    assert.equal(new Set([0,1,2].map(i=>id(at+i*step))).size,3);
  }
  for(let i=0;i<18;i++){
    const start=at+i*slot,ep=tune(start).current.programme.episode;
    for(const [t,title] of ep.chapters)assert.equal(tune(start+t+.001).chapter,title);
    const end=tune(start+ep.duration);
    assert.equal(end.current.music,true);
    assert.equal(end.upcoming.start,start+slot);
  }
});
