import {maxStrikes,repeatMs,strikeInterval} from './battle-effects.mjs?v=quest-cavern-1';

const files={
  select:new URL('./assets/sfx/select.wav',import.meta.url),
  slash:new URL('./assets/sfx/slash.wav',import.meta.url),
  catch:new URL('./assets/sfx/catch.wav',import.meta.url),
};
const volumeByCue={select:.35,slash:.66,catch:.52};
const lateLimitMs={select:150,slash:120,catch:500};

export function createDungeonSfx({getContext,isEnabled}) {
  const buffers=new Map();
  const selection={sequence:0,nodes:new Set()},attack={sequence:0,nodes:new Set()};
  const catchResult={sequence:0,nodes:new Set()};

  function bufferFor(context,id) {
    if(!buffers.has(id)) {
      const result=fetch(files[id]).then(response=>{
        if(!response.ok)throw new Error('効果音を読み込めませんでした。');
        return response.arrayBuffer();
      }).then(bytes=>context.decodeAudioData(bytes)).catch(error=>{
        buffers.delete(id);
        throw error;
      });
      buffers.set(id,result);
    }
    return buffers.get(id);
  }
  function prepare(ids) {
    const context=isEnabled() && getContext();
    if(!context || context.state==='closed')return Promise.resolve();
    return Promise.allSettled(ids.map(id=>bufferFor(context,id)));
  }
  function stopChannel(channel) {
    channel.sequence++;
    for(const {source,gain} of channel.nodes) {
      const now=source.context.currentTime;
      // A short release avoids a click when the player interrupts a sound.
      gain.gain.setTargetAtTime(0,now,.0015);
      source.stop(now+.006);
    }
    channel.nodes.clear();
  }
  function start(context,buffer,channel,when,volume,rate,offset) {
    const source=context.createBufferSource(),gain=context.createGain();
    source.buffer=buffer;
    source.playbackRate.value=rate;
    gain.gain.value=volume;
    if(offset>0) {
      gain.gain.setValueAtTime(0,when);
      gain.gain.linearRampToValueAtTime(volume,when+.003);
    }
    source.connect(gain);
    gain.connect(context.destination);
    const voice={source,gain};
    channel.nodes.add(voice);
    source.onended=()=>{
      source.disconnect();
      gain.disconnect();
      channel.nodes.delete(voice);
    };
    source.start(when,offset);
  }
  async function play(id,channel,hits) {
    stopChannel(channel);
    const context=isEnabled() && getContext();
    if(!context || context.state==='closed' || !hits.length)return;
    const sequence=channel.sequence,requested=performance.now();
    try {
      const [buffer]=await Promise.all([
        bufferFor(context,id),context.state==='running'?null:context.resume(),
      ]);
      if(channel.sequence!==sequence || !isEnabled() || context.state!=='running')return;
      const elapsedMs=performance.now()-requested;
      const now=context.currentTime;
      const interval=strikeInterval(hits.length);
      for(let i=0;i<hits.length;i++) {
        const delayMs=i*interval-elapsedMs;
        // Once the blade's impact has passed, retain only the remaining hits.
        if(delayMs < -lateLimitMs[id])continue;
        const critical=hits[i]?.critical===true;
        const volume=(critical ? .70 : volumeByCue[id])*Math.sqrt(interval/repeatMs);
        const rate=critical ? 1.055 : 1;
        const when=now+Math.max(0,delayMs)/1000;
        const offset=id==='slash' && delayMs < -5 ? -delayMs*rate/1000 : 0;
        start(context,buffer,channel,when,volume,rate,offset);
      }
    } catch { /* Controls and visual feedback also work without an audio output. */ }
  }
  return {
    prepare:()=>prepare(['select','slash']),
    prepareCatch:()=>prepare(['catch']),
    catchFish:()=>play('catch',catchResult,[null]),
    stopCatch:()=>stopChannel(catchResult),
    select:()=>play('select',selection,[null]),
    attack:hits=>play('slash',attack,Array.isArray(hits)?hits.slice(0,maxStrikes):[]),
    stopAttack:()=>stopChannel(attack),
    stop(){stopChannel(selection);stopChannel(attack);stopChannel(catchResult);},
  };
}
