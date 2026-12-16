import {simulateFight,MAX_INPUTS} from './river-fight.mjs?v=angler-v1';

// A fight uses one local input timeline. Only the final replay crosses the network.
export function createWinding({dialog,wind,prompt,serverTime,land,audio}){
  const el=id=>dialog.querySelector('#'+id);
  const hud=el('river-fight'),callout=el('river-callout'),clock=el('river-time-left');
  const hp=el('river-hp'),stress=el('river-stress');
  const outline=hud.querySelector('.river-silhouette path'),fallback=outline.getAttribute('d');
  let session=null;
  function text(node,value){if(node.textContent!==value)node.textContent=value;}
  function gauge(node,value){
    const n=Math.ceil(value);
    if(node.getAttribute('aria-valuenow')===String(n) && node.style.getPropertyValue('--amount'))return;
    node.setAttribute('aria-valuenow',String(n));
    node.style.setProperty('--amount',String(n/100));
    text(node.querySelector('b'),n+'%');
  }
  function display(s,remaining){
    audio.fight(s);
    const {phase,perfect,bonus,warning,held}=s;
    const done=phase==='catch'||phase==='miss';
    const dash=phase==='dash',rest=phase==='rest',high=s.stress>=72;
    gauge(hp,s.hp);gauge(stress,s.stress);
    stress.classList.toggle('high',high);
    clock.classList.toggle('urgent',remaining<=3000);
    text(clock,(Math.ceil(remaining/100)/10).toFixed(1)+' 秒');
    const tag=done?'':dash?'魚が走った！':rest?(perfect?'見切り成功！':'糸を緩め中'):bonus?'巻く力 ×1.3':'';
    if(callout.hidden===Boolean(tag))callout.hidden=!tag;
    callout.classList.toggle('good',!dash);
    text(callout,tag);
    const state=done?'landing':phase;
    if(wind.dataset.state!==state)wind.dataset.state=state;
    if(wind.disabled!==done)wind.disabled=done;
    wind.classList.toggle('boost',bonus);
    text(wind,done?'釣果を確認中…':dash||(!rest&&high)?'指を離す！':rest?'糸を緩めている…':held?'巻き取り中…':'長押しで巻く');
    text(prompt,done?(s.reason?'魚が逃げた…':'魚を引き寄せた！'):
      dash?'魚が走った！ すぐに指を離そう。':
      rest?'魚が止まるまで待とう。':
      high?'糸が切れそう！ 少し離そう。':
      warning?'連打で糸が張った！ 長押しで巻こう。':
      bonus?'今が好機！ 強く巻ける。':
      !held&&s.hp<100?'魚が止まった。巻こう！':'魚が走ったら指を離そう。張り100%で糸切れ');
  }
  function clear(){
    if(session)audio.fight(null);
    session=null;
    hud.hidden=wind.hidden=callout.hidden=true;
    wind.disabled=true;
  }
  function start(cast){
    if(session?.id===cast.id)return;
    const spec=cast.fight;
    session={id:cast.id,spec,inputs:[],start:null,held:null,submitted:false};
    outline.setAttribute('d',spec.silhouette || fallback);
    hud.hidden=wind.hidden=false;
    display(simulateFight(spec,[],0),spec.durationMs);
  }
  function tick(input){
    const f=session;
    if(!f || f.submitted || !dialog.open)return null;
    const {spec,inputs}=f;
    const now=performance.now();
    if(input && f.start===null)f.start=now;
    // The first hold starts the personal timer. A refresh cannot extend the server deadline.
    const elapsedMs=Math.min(spec.durationMs,f.start===null?0:Math.max(0,Math.floor(now-f.start)));
    const remaining=Math.max(0,Math.min(spec.durationMs-elapsedMs,spec.expiresAt-serverTime()-350));
    if(input && remaining>0 && inputs.length<MAX_INPUTS)inputs.push(elapsedMs);
    const expired=!remaining && elapsedMs<spec.durationMs;
    const state=expired?simulateFight(spec,[],spec.durationMs):simulateFight(spec,inputs,elapsedMs);
    const done=state.phase==='catch'||state.phase==='miss';
    if(done){f.held=null;f.submitted=true;}
    display(state,remaining);
    if(done){
      const order={castId:f.id,inputs:expired?[]:[...inputs],elapsedMs:expired?spec.durationMs:elapsedMs};
      if(!land(order))f.submitted=false;
    }
    return state;
  }
  function press(id){
    if(!session || session.submitted || session.held!==null || wind.disabled || !dialog.open)return false;
    session.held=id;
    tick(true);
    return true;
  }
  function release(id){
    if(!session || session.submitted || session.held===null || session.held!==id)return;
    session.held=null;tick(true);
  }
  function releaseActive(){if(session)release(session.held);}
  function abandon(){
    if(!session)return;
    if(!session.submitted)land({castId:session.id,abandon:true});
    clear();
  }
  // Pointer events handle winding. Suppress the extra touch-generated click
  // that can hit the next cast button if it appears before the finger lifts.
  wind.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
  wind.addEventListener('pointerdown',e=>{
    if(e.button===0 && e.isPrimary && press(e.pointerId) && !wind.disabled)wind.setPointerCapture(e.pointerId);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])wind.addEventListener(type,e=>release(e.pointerId));
  wind.addEventListener('contextmenu',e=>e.preventDefault());
  const keyFor=e=>e.key===' '||e.key==='Enter';
  window.addEventListener('keydown',e=>{
    if(!session || !dialog.open || !keyFor(e) || e.altKey || e.ctrlKey || e.metaKey)return;
    if(![wind,document.body,dialog].includes(e.target))return;
    e.preventDefault();
    if(!e.repeat)press(e.key);
  });
  window.addEventListener('keyup',e=>{if(keyFor(e))release(e.key);});
  wind.addEventListener('blur',releaseActive);
  window.addEventListener('blur',releaseActive);
  // Assistive technology may activate a button without sending pointer or key events.
  wind.addEventListener('click',e=>{
    if(e.detail!==0 || e.pointerType || !session)return;
    if(session.held==='assist')release('assist');else press('assist');
  });
  return {start,tick,clear,abandon,releaseActive};
}
