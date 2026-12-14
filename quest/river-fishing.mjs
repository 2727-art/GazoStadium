import {townPeriodAt,townSeasonAt} from './town-time.mjs?v=town-seasons-v1';
import {createRiverRenderer} from './river-renderer.mjs?v=seasons-v1';
import {lengthText,fishImage} from './fish-journal.mjs?v=wallet-reads-v1';

const seasons=['spring','summer','autumn','winter'];
const periods=['morning','day','night'];
const names=['春','夏','秋','冬'],times=['朝','昼','夜'];
const clamp=n=>Math.max(0,Math.min(1,n));
const keyFor=e=>e.key===' '||e.key==='Enter';

// Scenery is independent of the real shore, server clock and fishing inventory.
function createViews(dialog,scene,renderer,refresh) {
  const choices=[...dialog.querySelectorAll('[data-river-period],[data-river-season]')];
  const auto=dialog.querySelector('#river-auto');
  let manual=false,season,period,requested='',image=scene.querySelector('.river-photo');
  function update(now) {
    if(!manual){season=townSeasonAt(now);period=townPeriodAt(now)}
    const key=season+'-'+period;
    auto.setAttribute('aria-pressed',String(!manual));
    for(const b of choices)b.setAttribute('aria-pressed',String(b.dataset.riverSeason===season||b.dataset.riverPeriod===period));
    if(requested===key)return;
    requested=key;
    if(scene.dataset.scene===key)return;
    const s=seasons.indexOf(season),t=periods.indexOf(period);
    const next=new Image();
    next.className='river-photo';next.draggable=false;next.alt=names[s]+'の'+times[t]+'の川辺';
    next.onload=()=>{
      if(requested!==key)return;
      image.replaceWith(next);image=next;
      scene.dataset.scene=key;
      renderer.setView(image,s,t);
    };
    next.onerror=()=>{if(requested===key)requested=''};
    next.src='./assets/fishing/river/'+key+'.webp';
  }
  for(const b of choices)b.addEventListener('click',()=>{
    manual=true;
    season=b.dataset.riverSeason||season;
    period=b.dataset.riverPeriod||period;
    refresh();
  });
  auto.addEventListener('click',()=>{manual=false;refresh()});
  function marker() {
    return {spring:'花びら',summer:period==='night'?'蛍':'トンボ',autumn:'もみじ',winter:'薄氷'}[season];
  }
  return {update,marker};
}

function setIllustration(image,fish) {
  image.onerror=()=>{image.onerror=null;image.src='./assets/fishing/'+encodeURIComponent(fish.speciesId)+'.png'};
  image.src=fishImage(fish.speciesId);
}

export function createRiverFishing({dialog,scene,castLine,hook,refresh,fishLabel}) {
  const el=id=>dialog.querySelector('#'+id);
  const renderer=createRiverRenderer(scene);
  const views=createViews(dialog,scene,renderer,refresh);
  const targets=el('river-targets'),marks=[...targets.querySelectorAll('button')];
  const trophy=el('river-trophy'),cue=el('river-cue'),again=el('river-again');
  const wind=el('river-wind'),strike=el('river-hook'),castButton=el('cast-line');
  const creel=el('river-creel'),list=el('river-creel-list'),result=el('catch-result');
  const prompt=el('rod-prompt'),calm=matchMedia('(prefers-reduced-motion:reduce)');
  const pts=[[199,291],[411,404],[630,259]];
  const frame={phase:'aim',clock:0,age:0,drawn:0,dash:1,grab:0,spot:0,aimX:199,aimY:291,
    fishX:199,fishY:291,pts,blossom:-1,bonus:false,golden:false};
  let raf=0,prev=0,castId='',chosen=false,fish=null,bag=[],outcome=false;
  let tug=0,held=null,tap=0,jumps=[],travel=0,nextHint=-1;
  const fighting=()=>['reel','dash','rest'].includes(frame.phase);
  function place(node,x,y) {
    node.style.left=x/9+'%';node.style.top=y/6+'%';
  }
  function pointAt(i) {
    frame.spot=i;
    [frame.aimX,frame.aimY]=pts[i];
    frame.fishX=frame.aimX;frame.fishY=frame.aimY;
    place(cue,frame.aimX,frame.aimY-18);
  }
  function change(phase) {
    if(phase===frame.phase)return;
    frame.phase=phase;frame.age=0;
    if(phase==='wait')renderer.splash(frame.aimX,frame.aimY,21,.87);
    if(phase==='nibble')renderer.ripple(frame.aimX,frame.aimY,.62);
    if(phase==='hook')renderer.splash(frame.aimX,frame.aimY,12,.68);
    if(phase==='dash')renderer.splash(frame.fishX,frame.fishY,36,1.25,false,frame.dash);
    if(phase==='catch')renderer.splash(frame.fishX,frame.fishY,frame.spot?62:30,frame.spot?1.6:1.13,fish?.golden);
    if(fighting())updateWinding();
  }
  function updateWinding() {
    const dash=frame.phase==='dash',rest=frame.phase==='rest';
    wind.dataset.state=frame.phase;
    wind.textContent=dash?'指を離す！':rest?'糸を緩めている…':'長押しで巻く';
    prompt.textContent=dash?'魚が走った！ 糸を緩めよう。':rest?'魚が落ち着くまで待とう。':
      frame.drawn>0?'糸が緩んだ。今のうちに巻こう。':'魚が走ったら指を離そう。';
  }
  function clearCast() {
    castId='';chosen=false;held=null;tap=travel=tug=0;
    frame.drawn=frame.grab=0;frame.bonus=false;
    change('aim');
  }
  function reset() {
    clearCast();fish=null;outcome=false;
    frame.blossom=nextHint=-1;pointAt(0);
    trophy.hidden=result.hidden=true;
    list.hidden=true;list.replaceChildren();bag=[];
    renderer.reset();
  }
  function choose(i) {
    if(castButton.disabled||castButton.hidden||!dialog.open||!list.hidden)return;
    pointAt(i);chosen=true;
    frame.bonus=frame.blossom===i;
    if(!castLine()){chosen=false;return}
    dialog.scrollTop=0;
  }
  function chooseAgain() {
    if(!outcome)return;
    outcome=false;fish=null;result.hidden=trophy.hidden=true;
    frame.blossom=nextHint;
    pts[0]=[162+Math.random()*38,264+Math.random()*39];
    pts[1]=[396+Math.random()*24,400+Math.random()*49];
    pts[2]=[635+Math.random()*42,249+Math.random()*20];
    clearCast();pointAt(0);refresh();
    dialog.scrollTop=0;
  }
  // Only the server's successful reel creates a catch. The struggle animates
  // its retrieval without another order, timeout, or write to the inventory.
  function present(event,allowFight) {
    fish=event.fish||null;outcome=true;castId='';chosen=false;
    frame.blossom=-1;nextHint=fish?(frame.spot+1+Math.floor(Math.random()*2))%3:-1;
    if(!fish){change('miss');return}
    const img=trophy.querySelector('img');
    setIllustration(img,fish);
    trophy.querySelector('strong').textContent=fishLabel(fish)+'　'+lengthText(fish.lengthMm);
    trophy.classList.toggle('is-golden',Boolean(fish.golden));
    if(allowFight&&frame.spot&&dialog.open&&!document.hidden) {
      jumps=frame.spot===2?[.23+Math.random()*.11,.63+Math.random()*.1]:[.37+Math.random()*.18];
      result.hidden=true;
      renderer.splash(frame.fishX,frame.fishY,22,1.05);
      change('reel');
    }else change('catch');
  }
  function finish() {
    held=null;tap=0;
    change('catch');result.hidden=false;
    if(dialog.open)refresh();
  }
  function move(dt) {
    const f=frame,run=f.phase==='dash',pull=f.phase==='reel'&&(held!==null||tap>0);
    tap=Math.max(0,tap-dt);
    if(pull) {
      f.drawn+=dt*(f.bonus?1.35:1)/(f.spot===2?2.55:1.85);
      if(f.drawn>=1){finish();return}
      travel+=dt;
      if(travel>.12){travel=0;renderer.ripple(f.fishX,f.fishY,.33)}
      if(f.drawn>=jumps[0]){
        jumps.shift();f.dash=f.fishX>453?-1:1;tap=0;change('dash');
      }
    }else if(run&&held===null&&f.age>.27)change('rest');
    else if(f.phase==='rest'&&f.age>.72)change('reel');
    f.grab+=((run?1:pull?.48:.12)-f.grab)*clamp(dt*9);
    tug+=((run?f.dash*146:0)-tug)*clamp(dt*(run?6:2.5));
    const time=f.clock*(run?11:3.4);
    f.fishX=f.aimX+(430-f.aimX)*f.drawn+tug+(calm.matches?0:Math.sin(time)*(run?29:22));
    f.fishY=f.aimY+(513-f.aimY)*f.drawn-Math.abs(tug)*.52+(calm.matches?0:Math.sin(1.7*time)*(run?13:6));
    if(run&&Math.random()<dt*8)renderer.splash(f.fishX,f.fishY,8,.54,false,f.dash);
  }
  function animate(now) {
    raf=0;
    if(!dialog.open||document.hidden||!list.hidden)return;
    const dt=Math.min(.055,(now-prev)/1000);prev=now;
    frame.clock+=dt;frame.age+=dt;
    if(frame.phase==='throw'&&frame.age>=.63)change('wait');
    if(frame.phase==='wait'&&now>=frame.nibbleAt)change('nibble');
    if(frame.phase==='hook'&&Math.floor(frame.age*1.7)!==Math.floor((frame.age-dt)*1.7))renderer.ripple(frame.fishX,frame.fishY,.88);
    if(fighting())move(dt);
    renderer.render(frame);
    if(!raf)raf=requestAnimationFrame(animate);
  }
  function stop() {
    cancelAnimationFrame(raf);raf=0;
    held=null;tap=0;
  }
  function sync({state,now,phase,hasOffer,golden,ready,promptText}) {
    views.update(now);
    const cast=state?.cast;
    bag=state?.fish||[];
    if(hasOffer||cast||!state)list.hidden=true;
    if(hasOffer){
      if(fighting())result.hidden=false;
      change('leviathan');
    }else if(cast){
      if(castId!==cast.id) {
        if(!chosen)pointAt(0);
        castId=cast.id;chosen=false;outcome=false;fish=null;
        frame.drawn=frame.grab=tug=0;
        frame.dash=cast.direction==='left'?-1:1;
        const remaining=(cast.biteAt-now)/1000;
        frame.bite=Math.max(.1,remaining-1.04);
        frame.nibbleAt=performance.now()+1000*(remaining-.42);
        change(remaining>.8?'throw':'wait');
      }
      if(phase==='bite')change('hook');
      if(phase==='ended')change('miss');
    }else if(!outcome&&frame.phase!=='aim')clearCast();
    else if(outcome&&frame.phase==='leviathan')change(fish?'catch':'miss');
    frame.golden=golden;
    const busy=Boolean(cast||hasOffer||fighting());
    creel.disabled=busy||!state;
    creel.setAttribute('aria-expanded',String(!list.hidden));
    el('river-count').textContent=state?String(bag.length):'—';
    wind.hidden=!fighting();
    cue.hidden=phase!=='bite'||!ready;
    strike.disabled=cue.hidden;
    strike.textContent=phase==='bite'?'竿を引く！':phase==='ended'?'引き上げ中…':'アタリを待つ…';
    targets.hidden=busy||outcome||!list.hidden;
    trophy.hidden=busy||!fish||!list.hidden;
    again.hidden=busy||!outcome||!list.hidden;
    castButton.hidden=busy;
    if(!list.hidden){castButton.hidden=false;castButton.disabled=false}
    castButton.textContent=!list.hidden?'川に戻る':outcome?'もう一投（餌1個）':'浅瀬に投げる（餌1個）';
    const label=views.marker();
    marks.forEach((b,i)=>{
      const name=['浅瀬','深み',golden?'金の波紋':'急流'][i];
      place(b,...pts[i]);
      b.disabled=castButton.disabled;
      b.classList.toggle('season-hint',frame.blossom===i);
      b.firstElementChild.textContent=name;
      b.setAttribute('aria-label',name+'に餌を1個使って投げる'+(frame.blossom===i?'・'+label+'の目印':''));
    });
    if(fighting())updateWinding();
    else {
      let text=promptText;
      if(!list.hidden)text='魚籠 '+bag.length+'匹'+(state?.capacity?' ／ '+state.capacity+'匹':'');
      else if(phase==='bite')text='ウキが沈んだ！ 今だ、竿を引こう！';
      else if(!busy&&!castButton.disabled)text=outcome?(fish?'釣り上げた！':'もう一度狙ってみよう。'):
        frame.blossom>0?label+'の近くは糸を早く巻ける。':frame.blossom===0?label+'が集まる浅瀬はひと引き。':'魚影をタップして投げよう（餌1個）';
      if(prompt.textContent!==text)prompt.textContent=text;
    }
    if(!raf&&!document.hidden&&list.hidden)raf=requestAnimationFrame(animate);
  }
  function toggleBag() {
    if(creel.disabled)return;
    list.hidden=!list.hidden;
    if(!list.hidden){
      list.replaceChildren();
      if(!bag.length)list.textContent='魚籠は空です。';
      for(const item of [...bag].reverse()){
        const row=document.createElement('div'),img=new Image(),label=document.createElement('span');
        img.alt='';img.loading='lazy';setIllustration(img,item);
        label.textContent=fishLabel(item)+'　'+lengthText(item.lengthMm);
        row.append(img,label);list.append(row);
      }
      list.scrollTop=0;
    }
    refresh();
  }
  function press(id) {
    if(held!==null||frame.phase!=='reel')return false;
    held=id;tap=.17;return true;
  }
  function release(id) {
    if(id!==held)return;
    held=null;
    if(frame.phase==='dash')change('rest');
  }
  wind.addEventListener('pointerdown',e=>{
    if(e.button===0&&press(e.pointerId))wind.setPointerCapture(e.pointerId);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])wind.addEventListener(type,e=>release(e.pointerId));
  wind.addEventListener('contextmenu',e=>e.preventDefault());
  wind.addEventListener('keydown',e=>{if(keyFor(e)){e.preventDefault();if(!e.repeat)press('key')}});
  wind.addEventListener('keyup',e=>{if(keyFor(e)){e.preventDefault();release('key')}});
  wind.addEventListener('blur',()=>release('key'));
  wind.addEventListener('click',e=>{if(!e.detail&&frame.phase==='reel')tap=.25});
  window.addEventListener('blur',()=>{if(held!==null)release(held)});
  strike.addEventListener('click',hook);
  scene.addEventListener('click',e=>{
    if(!strike.disabled&&!cue.hidden){hook();return}
    const b=e.target.closest('[data-river-spot]');
    if(b&&!targets.hidden)choose(Number(b.dataset.riverSpot));
  });
  creel.addEventListener('click',toggleBag);
  again.addEventListener('click',chooseAgain);
  castButton.addEventListener('click',()=>list.hidden?choose(outcome?frame.spot:0):toggleBag());
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)stop();
    else if(dialog.open)refresh();
  });
  dialog.addEventListener('close',()=>{
    stop();list.hidden=true;
    if(fighting())finish();
    if(!castId)reset();
  });
  return {sync,present,reset};
}
