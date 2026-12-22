'use strict';
// Each mix owns its playing sources. Decoding never schedules playback.
window.createLakeSamples=function(ctx,bus,routes={}){
  const clips=new Map(),loading=new Set(),missing=new Set(),playing=new Set();
  let wanted;
  // Only the waterfront limits its decoded cache. A departed source keeps
  // its own buffer until it finishes fading, even after cache eviction.
  function retain(files){
    wanted=files;
    for(const file of clips.keys())if(!wanted.has(file))clips.delete(file);
  }
  async function load(file){
    if(clips.has(file)||loading.has(file)||missing.has(file))return;
    loading.add(file);
    try{
      const res=await fetch('./sound/'+file);
      if(!res.ok)throw Error('HTTP '+res.status);
      const buffer=await ctx.decodeAudioData(await res.arrayBuffer());
      if(!wanted||wanted.has(file))clips.set(file,buffer);
    }catch(error){
      // A single missing clip must not interrupt play or the other sounds.
      missing.add(file);
      console.warn('湖の音を読み込めませんでした',file,error);
    }finally{loading.delete(file);}
  }
  function play(file,level,rate=1,offset=0,duration=0,loop=false,pan=null){
    const buffer=clips.get(file);
    if(!buffer)return null;
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    const destination=routes[file]??bus;
    source.buffer=buffer;source.playbackRate.value=rate;
    gain.gain.value=level;
    const side=pan!=null&&ctx.createStereoPanner?ctx.createStereoPanner():null;
    source.connect(gain);
    if(side){
      side.pan.value=pan;
      gain.connect(side);side.connect(destination);
    }else gain.connect(destination);
    if(loop){
      source.loop=true;
      if(typeof loop==='number'){
        source.loopStart=.24;source.loopEnd=.24+loop;
      }
    }
    const sound={file,source,gain:gain.gain,pan:side?.pan};
    playing.add(sound);
    source.onended=()=>{
      playing.delete(sound);
      source.disconnect();gain.disconnect();side?.disconnect();
      sound.ended=true;
    };
    if(duration)source.start(ctx.currentTime,offset,duration);
    else source.start(ctx.currentTime,offset);
    return sound;
  }
  function fade(sound,time){
    if(!sound||!playing.has(sound))return;
    const now=ctx.currentTime;
    if(sound.stopAt<=now+time*6)return;
    sound.stopAt=now+time*6;
    sound.gain.cancelScheduledValues(now);
    sound.gain.setTargetAtTime(0,now,time);
    sound.source.stop(sound.stopAt);
  }
  function stopAll(time,changingArea=false){
    for(const sound of playing){
      if(changingArea&&(sound.source.loop||sound.file==='oar.wav'))continue;
      fade(sound,time);
    }
  }
  return {clips,loading,missing,load,play,fade,stopAll,retain};
};

// The waves follow the shoreline. Cat sounds follow the companion instead.
window.createShallowsAudio=function(ctx,ambient,random,effects=ambient){
  const {min,max,abs}=Math;
  // Share the cache and area transitions, but let the player's strokes
  // stay audible when the surrounding water has been turned down.
  const {clips,loading,missing,load,play,fade,stopAll,retain}=window.createLakeSamples(ctx,ambient,{'oar.wav':effects});
  // Seconds exclude the 240 ms of wrapped audio on each side of each bed.
  const areas={
    灯りの浅瀬:{bed:'lake.mp3',seconds:36},
    葦の入江:{bed:'cove.mp3',seconds:22,cue:'flight.mp3'},
    白砂の浜:{bed:'beach.mp3',seconds:20.75,cue:'ripple.wav'},
    沈み木の淵:{bed:'hollow.mp3',seconds:22,cue:'maple.wav'},
    島間の瀬:{bed:'strait.mp3',seconds:21,cue:'surf.mp3'},
    青の深み:{bed:'blue.mp3',seconds:22,cue:'leap.wav'},
    滝下の瀬:{bed:'falls.mp3',seconds:20.5,cue:'mist.mp3'},
    大渦:{bed:'eddy.mp3',seconds:20,cue:'pass.mp3'},
    竜の淵:{bed:'dragon.mp3',seconds:22,cue:'shadow.mp3'}
  };
  const dock=areas.灯りの浅瀬,beds=new Map();
  let active,target,arrived,changing,blendUntil,day,wash,moving,listener,yaw,level,leaf=0;
  let breezeAt,dayAt,washAt,mixAt,loadingUntil,lastSlot=-1;
  const between=(a,b)=>a+(b-a)*random();
  function leave(muted=false){
    if(!target&&!muted)return;
    stopAll(muted?.025:.12);
    beds.clear();
    active=target=listener=day=wash=moving=null;
  }
  function approach(area,now){
    target=area;arrived=mixAt=now;
    // We merely dipped across the boundary. Keep the preloaded neighbour.
    if(area===active)return;
    loadingUntil=now+(active?2.5:1.2);
    // Retain at most the two most recent banks, including on a U-turn.
    const files=new Set(['oar.wav']);
    for(const place of [active,target]){
      if(!place)continue;
      files.add(place.bed);
      if(place.cue)files.add(place.cue);
      else for(const name of ['shore.mp3','leaves.mp3','morning.mp3'])files.add(name);
    }
    retain(files);
    if(!active)missing.clear();
    load(area.bed);load('oar.wav');
    if(area===dock){load('shore.mp3');load('leaves.mp3');}
    else load(area.cue);
  }
  function activate(now){
    // Keep the moving boat's oar sound and the outgoing bed. Cancel only
    // local one-shots, never an animal call on the separate companion bus.
    if(active)stopAll(.23,true);
    day=wash=moving=null;
    active=target;
    changing=true;
    if(active===dock){
      washAt=now+between(2,5);breezeAt=now+between(9,18);dayAt=now;
    }
    if(active===areas.島間の瀬||active===areas.滝下の瀬)active.next=now+between(1.1,3.4);
  }
  function blend(now,volume){
    if(!beds.has(active)&&clips.has(active.bed)){
      const span=active.seconds;
      beds.set(active,play(active.bed,0,1,between(.24,span),0,span));
      changing=true; // Also crossfade on late recovery after a fallback.
    }
    if(changing){
      changing=false;
      const duration=1.8;
      const outgoing=beds.size-(beds.has(active)?1:0);
      blendUntil=outgoing?now+duration:0;
      // Schedule on the audio clock. Rendering a new shore can stall the
      // main thread. Linear segments let a U-turn interrupt the power curve.
      for(const [area,sound] of beds){
        const g=sound.gain,from=g.value,to=area===active?volume:0;
        g.cancelScheduledValues(now);
        g.setValueAtTime(from,now);
        if(!blendUntil)continue;
        for(let i=1;i<=24;i++){
          const f=i/24,w=Math.sin(f*Math.PI/2)**2;
          g.linearRampToValueAtTime(Math.sqrt(from*from*(1-w)+to*to*w),now+duration*f);
        }
      }
    }
    if(now<blendUntil)return;
    for(const [area,sound] of beds){
      if(area===active)sound.gain.setTargetAtTime(volume,now,.62);
      else{
        fade(sound,.025);
        beds.delete(area);
      }
    }
  }
  function update(eye,hour,weather,season,quiet,look=0){
    const area=eye&&areas[lakeWorld.area(eye.x,eye.z)];
    if(!area){leave();return;}
    const now=ctx.currentTime;
    listener=eye;yaw=look;
    level=(1-.24*quiet)*(weather===3?.72:weather===2?.8:1);
    if(area!==target)approach(area,now);
    if(now<mixAt)return;
    mixAt=now+.08;
    if(active!==target){
      // A brief boundary crossing must not retrigger the entire soundscape.
      const ready=clips.has(target.bed)||missing.has(target.bed)||now>=loadingUntil;
      if(!active||ready&&now-arrived>=.22)activate(now);
      else return;
    }
    if(active!==dock){
      blend(now,areaMix(now));
      return;
    }
    if(day?.ended)day=null;
    if(wash?.ended)wash=null;
    const morning=hour===0&&weather!==2&&weather!==3;
    if(morning&&now>=dayAt&&!missing.has('morning.mp3')){
      if(clips.has('morning.mp3')){
        day=play('morning.mp3',0);
        day.gain.setTargetAtTime(1.52,now,.84);
        dayAt=now+between(87,151);
      }else if(!loading.has('morning.mp3')){
        load('morning.mp3');dayAt=now+.5;
      }
    }else if(!morning&&day){
      fade(day,.44);day=null;dayAt=now+4;
    }
    // The morning recording already contains water. Let it replace most of
    // the continuous bed, and leave gaps between individual gusts and waves.
    const distance=Math.hypot(eye.x+1,eye.z+2);
    const near=max(0,min(1,(18-distance)/11));
    const speed=min(1,abs(eye.speed||0)/3);
    blend(now,(day?.88:2.35)*level);
    if(near>0&&!day&&!wash&&now>=washAt&&clips.has('shore.mp3')){
      wash=play('shore.mp3',0,between(.96,1.04));
      washAt=now+between(45,81);
    }
    wash?.gain.setTargetAtTime(.83*level*near*(1-.55*speed)*(day?.2:1),now,.55);
    if(now>=breezeAt&&clips.has('leaves.mp3')){
      if(weather!==3)play('leaves.mp3',(.19+.15*near)*level*(season===2?1.2:1),between(.94,1.04));
      breezeAt=now+between(34,76);
    }
  }
  function bearing(x,z){
    const dx=x-listener.x,dz=z-listener.z;
    return .76*(dx*Math.cos(yaw)+dz*Math.sin(yaw))/max(1,Math.hypot(dx,dz));
  }
  function areaMix(now){
    const {x,z}=listener;
    if(active===areas.滝下の瀬){
      const distance=Math.hypot(x+20,z+68);
      const near=max(0,min(1,(35-distance)/26));
      if(near&&now>=active.next&&clips.has(active.cue)){
        const rock=x< -23?-28:-12;
        play(active.cue,.35*near*level,between(.96,1.03),0,0,false,bearing(rock,-67));
        active.next=now+between(14,32);
      }
      return (.55+.57*near)*level;
    }
    if(active===areas.島間の瀬&&now>=active.next&&clips.has(active.cue)){
      let nearest=15,side=0;
      for(const [rx,rz,r] of lakeWorld.straitRocks){
        const distance=Math.hypot(rx-x,rz-z)-r;
        if(distance<nearest){nearest=distance;side=bearing(rx,rz);}
      }
      if(nearest<15)play(active.cue,.52*level*min(1,(15-nearest)/13),between(.95,1.04),0,0,false,side);
      active.next=now+between(14,29);
    }
    if(active===areas.大渦)return level*max(.55,min(1.06,(38-Math.hypot(x+24,z+107))/25));
    if(active===areas.沈み木の淵)return .8*level;
    if(active===areas.葦の入江)return .79*level;
    return level;
  }
  // Events originate in the animation pass. A missed contact while loading
  // is never queued for later playback. Keep separate clocks from angling.
  function event(file,x,z,strength=1){
    if(!active||active!==target||active.cue!==file||!clips.has(file))return false;
    const now=ctx.currentTime;
    if(now<active.next){
      if(moving?.pan&&!moving.ended&&!moving.stopAt){
        moving.pan.setTargetAtTime(.65*bearing(x,z),now,.24);
      }
      return true;
    }
    const d=Math.hypot(x-listener.x,z-listener.z);
    let gain,offset=0,duration=0,pan=bearing(x,z);
    switch(file){
      case 'flight.mp3':
        if(d>=15)return true;
        gain=.62*(1-d/15);active.next=now+4;break;
      case 'ripple.wav':
        if(d>9)return true;
        gain=.35*min(1,(12-d)/8);active.next=now+between(9,21);break;
      case 'maple.wav':
        if(d>8)return true;
        gain=.18*min(1,(10-d)/6)*min(1,strength/.12);
        offset=leaf*.24;duration=.24;
        active.next=now+(leaf?between(7,17):between(1.2,2.4));
        leaf=1-leaf;break;
      case 'leap.wav':
        gain=.54*min(1,13/max(1,d));
        offset=strength<1?0:1;duration=offset?1.6:1;break;
      case 'pass.mp3':
        if(d>7.6)return true;
        gain=.58*min(1,(11-d)/5);pan*=.3;active.next=now+12;break;
      case 'shadow.mp3':
        if(d>18||strength<.32||x-listener.x< -6.6||x-listener.x>1)return true;
        gain=.46*min(1,(21-d)/11);pan*=.22;active.next=now+15;break;
      default:return false;
    }
    if(gain>0){
      const sound=play(file,gain*level,1,offset,duration,false,pan);
      if(file==='pass.mp3'||file==='shadow.mp3')moving=sound;
    }
    return true;
  }
  function row(speed){
    if(!active||!clips.has('oar.wav'))return false;
    // The four strokes in the PCM file have silent tails. Pick a fresh
    // stroke for the pair of blades, with a lighter sound as the boat slows.
    lastSlot=(lastSlot+1+Math.floor(random()*3))%4;
    const effort=min(1,abs(speed)/3.3);
    play('oar.wav',.37+.37*effort,.96+.07*effort+between(-.025,.025),lastSlot,1);
    return true;
  }
  // Avoid a burst of filtered noise while decoding. A slow or failed fetch
  // restores the existing lake sounds without holding up the game.
  return {update,leave,row,event,
    get outsideDock(){return !!active&&active!==dock;},
    get natural(){return beds.has(active)||!!active&&!missing.has(active.bed)&&ctx.currentTime<loadingUntil;}
  };
};
