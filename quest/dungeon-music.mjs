// 2 ms of silent, mono 8-bit PCM. A gesture in town can unlock the same
// media element that will later play the downloaded tracks on mobile.
const silence='data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YRAAAACAgICAgICAgICAgICAgICA';

export function createDungeonMusic({library,onStatus=()=>{},audio=new Audio()}) {
  let scene='town',enabled=false,visible=true;
  let loadedTrack=null,dungeonTime=0,revision=0;
  let status='idle',unlocked=false,priming=null;
  audio.preload='auto';
  audio.volume=.45;

  function report(next) {
    if(next===status)return;
    status=next;
    onStatus(next);
  }
  function play(rev) {
    report('loading');
    audio.play().then(()=>{
      if(rev!==revision)return;
      unlocked=true;
      report('playing');
    },error=>{
      if(rev===revision)report(error.name==='NotAllowedError'?'blocked':'error');
    });
  }
  function positionTrack() {
    audio.currentTime=loadedTrack==='dungeon'?dungeonTime:0;
  }
  audio.addEventListener('loadedmetadata',()=>{
    if(loadedTrack && audio.readyState>=1)positionTrack();
  });
  audio.addEventListener('error',()=>{
    if(loadedTrack && enabled && visible && audio.error)report('error');
  });
  function synchronize() {
    const rev=++revision;
    if(!enabled || !visible || scene==='town') {
      audio.pause();
      report('idle');
      return;
    }
    if(!priming)audio.pause();
    if(loadedTrack===scene && !audio.error) {
      play(rev);
      return;
    }
    const track=scene;
    report('loading');
    library.getSource(track).then(async url=>{
      // On a cache hit, the MP3 can arrive before the initial trusted play
      // has started. Let that short silent play finish unlocking the element.
      if(priming)await priming;
      if(rev!==revision)return;
      loadedTrack=track;
      audio.loop=true;
      // Two logical tracks may point to identical audio. Still rewind battle
      // and resume the field position when reusing an already loaded source.
      if(audio.src===url && audio.readyState>=1 && !audio.error)positionTrack();
      else audio.src=url;
      play(rev);
    }).catch(()=>{if(rev===revision)report('error');});
    // A loading problem with the other track must not interrupt this one.
    void library.getSource(track==='dungeon'?'battle':'dungeon').catch(()=>{});
  }
  return {
    setScene(next) {
      if(next===scene)return;
      if(loadedTrack==='dungeon' && audio.readyState>=1)dungeonTime=audio.currentTime;
      if(next==='town')dungeonTime=0;
      loadedTrack=null;
      scene=next;
      synchronize();
    },
    setEnabled(next) {
      if(next===enabled)return;
      enabled=next;
      synchronize();
    },
    setVisible(next) {
      if(next===visible)return;
      visible=next;
      synchronize();
    },
    unlock() {
      if(!enabled || !visible)return;
      // Retry a blocked player directly in the trusted input callback.
      if(loadedTrack && audio.paused && status!=='error') {
        play(++revision);
        return;
      }
      if(unlocked || priming || loadedTrack)return;
      audio.loop=false;
      audio.src=silence;
      priming=audio.play().then(()=>{
        unlocked=true;
        if(audio.src===silence)audio.pause();
      },()=>{}).finally(()=>{priming=null;});
    },
  };
}
