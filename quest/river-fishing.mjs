import {townNow,townLightAt,townPeriodAt,townSeasonAt} from './town-time.mjs?v=town-seasons-v1';
import {createWinding} from './river-winding.mjs?v=angler-v1';
import {createRiverRenderer} from './river-renderer.mjs?v=angler-v1';
import {lengthText,fishImage} from './fish-journal.mjs?v=quest-cavern-1';

const seasons=['spring','summer','autumn','winter'];
const periods=['morning','day','night'];
const names=['春','夏','秋','冬'],times={morning:'朝',day:'昼',dusk:'夕暮れ',night:'夜'};
const clamp=n=>Math.max(0,Math.min(1,n));

// The three paintings have different shorelines. Keep the water mask aligned
// with the low sun at dusk and grade only the landscape and moving water.
function createViews(scene,renderer,timeLabel) {
  let season,period,requested='',image=scene.querySelector('.river-photo');
  let lastSecond,filter;
  function applyLight() {
    if(scene.style.getPropertyValue('--bank-light')!==filter)scene.style.setProperty('--bank-light',filter);
  }
  function update(now) {
    const second=Math.floor(now/1000);
    if(lastSecond===second)return;
    lastSecond=second;
    season=townSeasonAt(now);
    period=townPeriodAt(now);
    const {from,to,blend,warmth}=townLightAt(now);
    const night=from==='night'?1-blend:to==='night'?blend:0;
    const exposure=period==='night'?1+(1-night)*.38:1-night*.45;
    filter=exposure===1&&!warmth?'none':
      'brightness('+exposure.toFixed(3)+') saturate('+(1+.35*warmth).toFixed(3)+') sepia('+(warmth*.21).toFixed(3)+')';
    const key=season+'-'+period;
    // Keep the old exposure while the next river image is loading.
    if(scene.dataset.scene===key)applyLight();
    if(requested===key)return;
    requested=key;
    const source=period==='dusk'?'morning':period;
    const s=seasons.indexOf(season),t=periods.indexOf(source);
    timeLabel.textContent=names[s]+'・'+times[period];
    if(scene.dataset.scene===key)return;
    const next=new Image();
    next.className='river-photo';next.draggable=false;next.alt=names[s]+'の'+times[period]+'の川辺';
    next.onload=()=>{
      if(requested!==key)return;
      if(image.naturalWidth&&next.animate&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
        const previous=image;
        previous.style.setProperty('--bank-light',scene.style.getPropertyValue('--bank-light')||'none');
        previous.className='river-photo-out';
        previous.setAttribute('aria-hidden','true');
        previous.after(next);
        const remove=()=>previous.remove();
        next.animate([{opacity:0},{opacity:1}],{duration:1500,easing:'ease-in-out'})
          .finished.then(remove,remove);
      }else image.replaceWith(next);
      image=next;
      applyLight();
      scene.dataset.scene=key;
      renderer.setView(image,s,t);
    };
    next.onerror=()=>{if(requested===key)requested=''};
    next.src='./assets/fishing/river/'+season+'-'+source+'.webp';
  }
  function marker() {
    return {spring:'花びら',summer:period==='night'?'蛍':'トンボ',autumn:'もみじ',winter:'薄氷'}[season];
  }
  return {update,marker};
}

function setIllustration(image,fish) {
  image.onerror=()=>{image.onerror=null;image.src='./assets/fishing/'+encodeURIComponent(fish.speciesId)+'.png'};
  image.src=fishImage(fish.speciesId,fish.species);
}

export function createRiverFishing({dialog,scene,castLine,hook,refresh,fishLabel,serverTime,land,audio}) {
  const el=id=>dialog.querySelector('#'+id);
  const renderer=createRiverRenderer(scene);
  const views=createViews(scene,renderer,el('river-time'));
  const targets=el('river-targets'),marks=[...targets.querySelectorAll('button')];
  const trophy=el('river-trophy'),cue=el('river-cue'),again=el('river-again');
  const wind=el('river-wind'),strike=el('river-hook'),castButton=el('cast-line');
  const creel=el('river-creel'),list=el('river-creel-list'),result=el('catch-result');
  const prompt=el('rod-prompt'),calm=matchMedia('(prefers-reduced-motion:reduce)');
  const winding=createWinding({dialog,wind,prompt,serverTime,land,audio});
  const pts=[[199,291],[411,404],[630,259]];
  const frame={phase:'aim',clock:0,age:0,drawn:0,dash:1,grab:0,spot:0,aimX:199,aimY:291,
    fishX:199,fishY:291,pts,blossom:-1,bonus:false,golden:false};
  let raf=0,prev=0,castId='',chosen=false,fish=null,bag=[],outcome=false;
  let localThrow=false,bitePlayed=false;
  let tug=0,travel=0;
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
  }
  function clearCast() {
    if(castId)audio.stop();
    localThrow=false;
    castId='';chosen=false;travel=tug=0;winding.clear();
    frame.drawn=frame.grab=0;frame.bonus=false;frame.reveal=null;
    change('aim');
  }
  function reset() {
    clearCast();fish=null;outcome=false;
    frame.blossom=-1;pointAt(0);
    trophy.hidden=result.hidden=true;
    list.hidden=true;list.replaceChildren();bag=[];
    renderer.reset();
  }
  function choose(i) {
    if(castButton.disabled||castButton.hidden||!dialog.open||!list.hidden)return;
    pointAt(i);chosen=true;
    frame.bonus=frame.blossom===i;
    if(!castLine(i)){chosen=false;return}
    dialog.scrollTop=0;
  }
  function chooseAgain() {
    if(!outcome)return;
    outcome=false;fish=null;result.hidden=trophy.hidden=true;
    pts[0]=[162+Math.random()*38,264+Math.random()*39];
    pts[1]=[396+Math.random()*24,400+Math.random()*49];
    pts[2]=[635+Math.random()*42,249+Math.random()*20];
    clearCast();pointAt(0);refresh();
    dialog.scrollTop=0;
  }
  // A hook only starts the struggle. The final server reply owns the catch.
  function present(event) {
    winding.clear();
    fish=event.fish||null;outcome=true;castId='';chosen=false;
    frame.reveal=fish && event.blessing;
    frame.blossom=-1;
    if(!fish){change('miss');return}
    const img=trophy.querySelector('img');
    setIllustration(img,fish);
    trophy.querySelector('strong').textContent=fishLabel(fish)+'　'+lengthText(fish.lengthMm);
    trophy.classList.toggle('is-golden',fish.golden || fish.speciesId==='gold-minnow');
    change('catch');
  }
  function move(dt) {
    const s=winding.tick();
    if(!s || s.phase==='catch' || s.phase==='miss')return;
    const f=frame,run=s.phase==='dash',pull=s.phase==='reel'&&s.held;
    if(run&&f.phase!=='dash')f.dash=f.fishX>453?-1:1;
    if(s.phase==='rest'&&f.phase!=='rest')renderer.ripple(f.fishX,f.fishY,.72,s.perfect);
    change(s.phase);
    f.drawn=1-s.hp/100;
    if(pull) {
      travel+=dt;
      if(travel>.12){travel=0;renderer.ripple(f.fishX,f.fishY,.33,s.bonus)}
    }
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
    views.update(townNow());
    frame.clock+=dt;frame.age+=dt;
    if(frame.phase==='throw'&&frame.age>=.63){
      change('wait');
      if(localThrow)void audio.entry();
    }
    if(frame.phase==='wait'&&now>=frame.nibbleAt){
      // On a short cast the float can land just as the fish nibbles.
      if(localThrow && frame.age>=.20 && now-frame.nibbleAt<150)void audio.nibble();
      change('nibble');
    }
    if(frame.phase==='hook'&&Math.floor(frame.age*1.7)!==Math.floor((frame.age-dt)*1.7))renderer.ripple(frame.fishX,frame.fishY,.88);
    if(!wind.hidden)move(dt);
    renderer.render(frame);
    if(!raf)raf=requestAnimationFrame(animate);
  }
  function stop() {
    cancelAnimationFrame(raf);raf=0;
    localThrow=chosen=false;
    winding.releaseActive();
  }
  function sync({state,now,sceneNow,phase,hasOffer,golden,baitChoice,ready,pulling,promptText,equippedAccessories=[],small}) {
    views.update(sceneNow);
    frame.rodIndex=state?.tackle?.rod??0;
    frame.specialBait=baitChoice.key;
    const baitName=baitChoice.name;
    const cast=state?.cast;
    frame.silhouette=cast?.fight?.silhouette;
    // A charge may be filled by this catch. Only the server's release puts
    // the crest on the trophy, regardless of the currently equipped items.
    const charged=state?.crownCount>=20&&equippedAccessories.includes('sea-crown')?'crown':
      state?.abyssCount>=10&&equippedAccessories.includes('abyss-orb')?'abyss':'';
    frame.blessing=hasOffer?'':cast?cast.blessing||'':frame.reveal||charged;
    if(scene.dataset.blessing!==frame.blessing)scene.dataset.blessing=frame.blessing;
    bag=state?.fish||[];
    if(hasOffer||cast||!state)list.hidden=true;
    if(hasOffer){
      winding.clear();
      change('leviathan');
    }else if(cast){
      if(castId!==cast.id) {
        frame.reveal=null;
        localThrow=chosen && !cast.fight && phase==='waiting' && !document.hidden;
        bitePlayed=false;
        if(!chosen || frame.spot!==cast.spot)pointAt(cast.spot??0);
        castId=cast.id;chosen=false;outcome=false;fish=null;
        frame.drawn=frame.grab=tug=travel=0;frame.bonus=!!cast.bonus;
        frame.dash=cast.direction==='left'?-1:1;
        const remaining=(cast.biteAt-now)/1000;
        frame.bite=Math.max(.1,remaining-1.04);
        frame.nibbleAt=performance.now()+1000*(remaining-.42);
        change(remaining>.8?'throw':'wait');
        if(localThrow && frame.phase==='throw')void audio.cast();
      }
      if(cast.fight) {
        if(wind.hidden){
          change('reel');
          renderer.splash(frame.fishX,frame.fishY,22,1.05);
        }
        winding.start(cast);
      }else if(phase==='bite')change('hook');
      if(phase==='ended')change('miss');
    }else if(!outcome&&frame.phase!=='aim')clearCast();
    else if(outcome&&frame.phase==='leviathan')change(fish?'catch':'miss');
    frame.golden=golden;
    if(!cast&&!outcome)frame.blossom=state?.bonusSpot??-1;
    const busy=Boolean(cast||hasOffer);
    creel.disabled=busy||!state||baitChoice.open;
    creel.setAttribute('aria-expanded',String(!list.hidden));
    el('river-count').textContent=state?String(bag.length):'—';
    cue.hidden=phase!=='bite'||!ready||pulling;
    if(!cue.hidden && localThrow && !bitePlayed){
      bitePlayed=true;
      // Use only visible water/charge bonuses, never the hidden opponent.
      void audio.hit(Boolean(cast.goldenWater || cast.blessing));
    }
    strike.disabled=!ready||phase==='ended'||!!cast?.fight;
    strike.classList.toggle('is-biting',!cue.hidden);
    strike.textContent=strike.disabled?'引き上げ中…':pulling?'引いた！':phase==='bite'?'竿を引く！':'竿を引く';
    targets.hidden=busy||outcome||!list.hidden;
    trophy.hidden=busy||!fish||!list.hidden;
    again.hidden=busy||!outcome||!list.hidden;
    castButton.hidden=busy;
    if(!list.hidden){castButton.hidden=false;castButton.disabled=false}
    castButton.textContent=!list.hidden?'川に戻る':(outcome?'もう一投':'浅瀬に投げる')+'（'+baitName+'1個）';
    const label=views.marker();
    marks.forEach((b,i)=>{
      const name=['浅瀬','深み',golden?'金の波紋':'急流'][i];
      place(b,...pts[i]);
      b.disabled=castButton.disabled;
      b.classList.toggle('season-hint',frame.blossom===i);
      b.querySelector('b').textContent=name;
      b.setAttribute('aria-label',name+'・'+b.querySelector('small').textContent+'に'+baitName+'を1個使って投げる'+(frame.blossom===i?'・'+label+'の目印':''));
    });
    if(!cast?.fight){
      let text=promptText;
      if(!list.hidden)text='魚籠 '+bag.length+'匹'+(state?.capacity?' ／ '+state.capacity+'匹':'');
      else if(pulling)text='竿を引いた！ そのまま待とう。';
      else if(cast&&!ready)text='引き上げ中…';
      else if(phase==='bite')text='ウキが沈んだ！ 今だ、一度だけ引こう！';
      else if(!busy&&!castButton.disabled)text=outcome?(fish?'釣り上げた！':'もう一度狙ってみよう。'):
        frame.blossom>=0?label+'の目印は巻く力が1.25倍！':
        small?'魚影をタップ。小魚を焼くとHP回復！':'魚影をタップして投げよう（'+baitName+'1個）';
      if(prompt.textContent!==text)prompt.textContent=text;
    }
    if(baitChoice.open)stop();
    else if(!raf&&!document.hidden&&list.hidden)raf=requestAnimationFrame(animate);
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
  strike.addEventListener('click',hook);
  scene.addEventListener('click',e=>{
    if(!strike.disabled){hook(e);return}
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
    winding.abandon();
    if(!castId)reset();
  });
  return {sync,present,reset};
}
