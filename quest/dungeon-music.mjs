// A 2 ms silent clip can unlock the media element on mobile before its MP3 is ready.
const silence='data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YRAAAACAgICAgICAgICAgICAgICA';

export function createDungeonMusic({library,onStatus=()=>{},audio=new Audio()}) {
  let scene='silent',enabled=false,visible=true;
  let loadedTrack=null,revision=0;
  const fieldPositions={town:0,dungeon:0};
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
    audio.currentTime=fieldPositions[loadedTrack] ?? 0;
  }
  audio.addEventListener('loadedmetadata',()=>{
    if(loadedTrack && audio.readyState>=1)positionTrack();
  });
  audio.addEventListener('error',()=>{
    if(loadedTrack && enabled && visible && audio.error)report('error');
  });
  function synchronize() {
    const rev=++revision;
    if(!enabled || !visible || scene==='silent') {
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
    // An expedition can switch between exploration and battle at any moment.
    if(track==='dungeon' || track==='battle')void library.getSource(track==='dungeon'?'battle':'dungeon').catch(()=>{});
  }
  return {
    setScene(next) {
      if(next===scene)return;
      if(Object.hasOwn(fieldPositions,loadedTrack) && audio.readyState>=1)
        fieldPositions[loadedTrack]=audio.currentTime;
      if(next==='town' || next==='silent')fieldPositions.dungeon=0;
      if(next==='silent')fieldPositions.town=0;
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
