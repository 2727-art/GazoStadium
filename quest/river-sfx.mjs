import {clips} from './river-clips.mjs?v=river-sfx-v1';

const loops=new Set(['reel','fast','heavy','drag']);
const banks=[...new Set(Object.values(clips).map(([bank])=>bank))];

// Share the game's AudioContext and sound switch. Only opening the river
// loads the samples, in three requests instead of one request per clip.
export function createRiverSfx({getContext,isEnabled,fallback}) {
  const buffers=new Map(),voices=new Set();
  let sequence=0,mode='',lastRun=0;

  function load(context,bank) {
    if(!buffers.has(bank)) {
      const url=new URL('./assets/sfx/river/'+bank+'.wav?v=river-sfx-v1',import.meta.url);
      const task=fetch(url).then(response=>{
        if(!response.ok)throw new Error('川釣りの効果音を読み込めませんでした。');
        return response.arrayBuffer();
      }).then(bytes=>context.decodeAudioData(bytes)).catch(error=>{
        buffers.delete(bank);
        throw error;
      });
      buffers.set(bank,task);
    }
    return buffers.get(bank);
  }
  function prepare() {
    const context=isEnabled() && getContext();
    if(!context || context.state==='closed')return;
    if(context.state==='suspended')void context.resume().catch(()=>{});
    return Promise.allSettled(banks.map(bank=>load(context,bank)));
  }
  function cut() {
    sequence++;
    for(const {source,gain} of voices) {
      const now=source.context.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0,now,.0015);
      source.stop(now+.008);
    }
    voices.clear();
    fallback?.stopCatch();
  }
  function stop() {
    mode='';lastRun=0;
    cut();
  }
  function start(context,buffer,id,when) {
    const [,offset,ms]=clips[id];
    const source=context.createBufferSource(),gain=context.createGain();
    source.buffer=buffer;
    if(loops.has(id)){
      source.loop=true;
      source.loopStart=offset/1000;
      source.loopEnd=(offset+ms)/1000;
      gain.gain.setValueAtTime(0,when);
      gain.gain.linearRampToValueAtTime(1,when+.008);
    }
    source.connect(gain).connect(context.destination);
    const voice={source,gain};
    voices.add(voice);
    source.onended=()=>{
      source.disconnect();gain.disconnect();voices.delete(voice);
    };
    if(source.loop)source.start(when,offset/1000);
    else source.start(when,offset/1000,ms/1000);
    return when+ms/1000;
  }
  // Each gesture owns a single sequence, including any scheduled notes.
  // Stop invalidates pending decodes as well as active and future sources.
  async function cue(...ids) {
    cut();
    const context=isEnabled() && getContext();
    if(!context || context.state==='closed')return;
    const ticket=sequence,requested=performance.now(),bank=clips[ids[0]][0];
    const current=()=>ticket===sequence && isEnabled() && context.state==='running';
    try {
      const [buffer]=await Promise.all([load(context,bank),context.state==='running'?null:context.resume()]);
      if(!current())return;
      const late=performance.now()-requested;
      // If loading took most of a gesture, start its loop without a stale attack.
      if(late>(bank==='result'?450:150)){
        if(!loops.has(ids.at(-1)))return;
        ids=[ids.at(-1)];
      }
      let when=context.currentTime;
      for(const id of ids)when=start(context,buffer,id,when);
    } catch {
      if(current() && ids[0]==='land')void fallback?.catchFish();
    }
  }
  function fight(state) {
    if(!state || state.phase==='miss' || state.phase==='catch'){
      if(mode)stop();
      return;
    }
    const {phase,held,stress,bonus,dashIndex}=state;
    const run=phase==='dash' || phase==='rest';
    const next=stress>=72?'alarm':run?'drag':!held?'idle':
      stress>=40?'heavy':bonus?'fast':'reel';
    if(next===mode)return;
    const previous=mode;
    mode=next;
    if(next==='idle'){
      if(previous)cut();
    }else if(next==='alarm')void cue('alarm','alarm');
    else if(run) {
      // Let the same drag continue as the player lets go during this run.
      if(lastRun===dashIndex)void cue('drag');
      else void cue(['jump','struggle','plunge'][dashIndex-1] || 'jump','drag');
      lastRun=dashIndex;
    }else if(next==='heavy')void cue('strain','heavy');
    else if(previous==='idle' || previous==='drag')void cue('ratchet',next);
    else void cue(next);
  }
  function play(event,reason=event.reason) {
    if(event.type==='catch' && event.fish) {
      const rare=event.fish.golden || event.gearId || event.accessoryId;
      return cue('land',rare?'rare':'success');
    }
    if(event.type==='miss' && reason!=='abandon')
      return reason==='snap' || reason==='spam'?cue('snap','escape'):cue('escape');
  }
  return {
    prepare,stop,fight,play,
    cast:()=>cue('cast','line'),
    entry:()=>cue('entry'),
    nibble:()=>cue('nibble'),
    hit:special=>cue(special?'surge':'hit'),
    pull:()=>cue('pull'),
  };
}
