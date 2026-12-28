import {walkTo,isWalkable,TILE} from './game-core.mjs?v=quest-cavern-1';
import {formatAnjuPay as pay} from '../anju-pay-format.mjs';
import {townPeriodAt,townSeasonAt} from './town-time.mjs?v=town-seasons-v1';
import {dialogs} from './lake/town/dialogs.mjs';
import {drawTabby} from './lake/town/town-tabby.mjs';
import {createCompanion} from './lake/town/town-companion.mjs';
import {createGreetings} from './lake/town/town-greetings.mjs';
import {harborHit,drawHarbor,paintBoat} from './lake/town/harbor-art.mjs';
import {installMeeting} from './lake/town/meeting.mjs';
import './lake/growth.js';

const coats=['茶トラ','白猫','黒猫','サバトラ','三毛猫','ハチワレ'];
const target={x:9,y:13};
const sign={id:'harbor',x:327,y:369,width:65,text:'船着き場'};
const $=id=>document.getElementById(id);
function destination(){
  const url=new URL(location.href);
  return '/quest/lake/'+(['localhost','127.0.0.1'].includes(url.hostname)&&url.searchParams.has('firebaseEmulators')?'?firebaseEmulators':'');
}
const walkingTo=(game)=>game.zone==='town'&&game.player.x===target.x&&game.player.y===target.y;

// Keep all six choices and the same confirm/save path when a mobile device
// cannot create a second WebGL context. Reuse its animated town portraits.
function preview(original,error){
  console.warn('桟橋の子猫を軽量表示に切り替えます。',error);
  const panel=document.createElement('canvas'),c=panel.getContext('2d');
  panel.className='kitten-preview';
  original.after(panel);
  let points=[],radius=0,selected=-1;
  function draw(time,{index,pet,reduced}){
    const {width:w,height:h}=original.getBoundingClientRect();
    if(!w||!h)return;
    const dpr=Math.min(2,devicePixelRatio);
    if(panel.width!==Math.round(w*dpr)||panel.height!==Math.round(h*dpr)){
      panel.width=Math.round(w*dpr);panel.height=Math.round(h*dpr);
    }
    c.setTransform(dpr,0,0,dpr,0,0);
    c.clearRect(0,0,w,h);
    const detail=index>=0,cols=w<1.25*h?3:6;
    selected=index;
    radius=detail?Math.min(w*.25,h*.17):Math.min(w*.45/cols,h*(cols===3 ? .095 : .14));
    points=coats.map((_,i)=>({
      x:detail?w*.5:w*(i%cols+.5)/cols,
      y:detail?h*.41:h*(cols===6 ? .43 : i<3 ? .30 : .53),
    }));
    points.forEach(({x,y},coat)=>{
      if(detail&&coat!==index)return;
      c.save();c.translate(x,y);
      c.scale(radius/14,radius/14);
      drawTabby(c,{x:0,y:11-1.5*pet,coat,form:0,facing:'down',moving:false,stride:0,idle:pet?2:time+coat},
        {time:time*1000,period:'morning',season:'spring',reduced});
      c.restore();
    });
  }
  return {draw,dispose:()=>panel.remove(),canShowPaw:false,
    point:i=>points[i]??{x:innerWidth*.5,y:innerHeight*.4},
    hit:(x,y)=>points.findIndex((p,i)=>(selected<0||i===selected)&&Math.hypot(x-p.x,y-p.y)<=radius*1.12)};
}

// No prototype wallet, pet profile or trial flags are consulted by this module.
export function createHarbor({game,openDialog,message,stopWalking,chime,updateAction,renderPlaces}){
  const tag=document.createElement('link');
  tag.rel='stylesheet';tag.href='./harbor.css?v=angler-save-v2';document.head.append(tag);
  document.body.insertAdjacentHTML('beforeend',dialogs);
  document.querySelector('.equipment h2').insertAdjacentHTML('beforeend',
    '<button type="button" id="my-tabby" aria-haspopup="dialog" aria-keyshortcuts="N" hidden disabled>子猫に会う</button>');
  document.querySelector('.compass').insertAdjacentHTML('beforebegin',
    '<button type="button" id="town-zoom" aria-keyshortcuts="Z" aria-pressed="false" hidden>拡大</button>');
  $('pier-meet').insertAdjacentHTML('afterend',
    '<button type="button" id="practice-bait" hidden>ギルドの支援餌を受け取る（1日1回）</button>');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const companion=createCompanion(reduced.matches),greetings=createGreetings();
  const dialog=$('harbor-dialog'),profile=$('my-tabby-dialog'),meeting=$('meeting');
  const main=$('pier-action'),cancel=$('pier-back'),meetButton=$('pier-meet'),practice=$('practice-bait');
  const notice=$('pier-message'),tabby=$('my-tabby'),zoomButton=$('town-zoom');
  let commerce,lobby,seat,meet,closeup=false,confirming=false,busy=false,painting='';
  const current=()=>commerce?.current();
  const lake=()=>current()?.fishing?.lake;
  const cat=()=>lake()?.companion;
  const isAway=()=>lake()?.away===true;
  const displayName=()=>cat()?.name||coats[cat()?.coatId]||'なかま';
  const access=()=>current()?.fishing?.lakeAccess;
  const available=()=>access()==='open';
  // Do not reveal the pilot on first paint or to accounts outside its audience.
  // A returning sailor and an existing companion must still have their controls.
  const visible=()=>available()||access()==='paused'||isAway()||!!cat();
  const availability=()=>access()==='paused'?'一時休止中':'公開準備中';
  const ready=()=>available()&&current()?.fishing?.schemaVersion===2&&!!lake();
  const atTown=()=>game.zone==='town'&&!isAway();
  const price=()=>current()?.fishing?.lifetimeCatches>=60?0:60;
  const zoom=()=>closeup&&atTown()&&visible();
  function recover(){
    if(!isAway()||busy||dialog.open)return;
    for(const d of document.querySelectorAll('dialog[open]'))d.close();
    openDialog(dialog);drawDialog();
  }
  let awaiting=null;
  function drawDialog(){
    const view=current();
    tabby.hidden=!cat()&&!available();
    tabby.disabled=(!cat()&&!ready())||!atTown();
    tabby.textContent=cat()?'なかまの猫':'子猫に会う';
    zoomButton.hidden=!atTown()||!visible();
    if(!dialog.open)return;
    const owned=lake()?.boat===true,cost=price(),money=view?.balance??0;
    const atSea=isAway(),blocked=!ready()||Boolean(view?.run||view?.fishing?.cast||view?.goddessActive||view?.leviathan?.encounter)&&!atSea;
    const loading=commerce.syncing?.();
    if(loading&&awaiting!==loading){
      awaiting=loading;
      const settled=()=>{if(awaiting===loading){awaiting=null;drawDialog();}};
      loading.then(settled,settled);
    }
    const short=!owned&&money<cost,needsRetry=commerce.locked()&&!busy&&!loading;
    const paintingKey=[owned,cat()?.coatId,cat()?.selectedForm].join('/');
    if(painting!==paintingKey){
      paintBoat($('pier-boat'),owned,cat()?.coatId??-1,cat()?.selectedForm??0);
      painting=paintingKey;
    }
    dialog.toggleAttribute('data-owned',owned);
    $('pier-seal').textContent=owned?'愛艇':'手こぎ舟';
    $('pier-item').textContent=owned?'水鏡の大水域':'木のボート';
    $('pier-price').textContent=owned?'木のボート':cost===0?'釣果特典・無料':pay(cost);
    $('pier-cash').textContent=pay(money)+(confirming&&!short&&cost?' → '+pay(money-cost):'');
    $('pier-note').textContent=atSea?'前回の出航が続いています。街に戻ると、投げた餌は消費されます。':
      !available()?'水鏡の大水域は'+availability()+'です。街の川では引き続き釣りを楽しめます。':
      confirming?(cost?'街の残高から支払います。':'累計60匹の特典です。')+' 購入後は何度でも無料で出航できます。':
      !cat()?'桟橋の6匹から、なかまにする子を一匹選びましょう。出航には木のボートも必要です。':
      owned?displayName()+'と一緒に、灯りの浅瀬から九つの釣り場を巡れます。':
      displayName()+'と一緒に湖へ。木のボートを手に入れると出航できます。';
    main.textContent=loading?'確認中…':needsRetry?'取引を再確認':!available()?'公開状況を確認':atSea?'湖の続きへ':owned?(cat()?'出航する':'なかまを選ぶ'):
      confirming?(cost?pay(cost)+'で購入する':'無料で受け取る'):(cost?'ボートを購入':'ボートを受け取る');
    main.disabled=busy||Boolean(loading)||(!needsRetry&&available()&&(blocked||short));
    cancel.textContent=confirming?'やめる':'街に戻る';
    cancel.disabled=busy;
    dialog.querySelector('.close').hidden=atSea;
    meetButton.hidden=!available()||atSea||confirming;
    meetButton.disabled=blocked||busy||needsRetry||Boolean(loading);
    practice.hidden=owned||money>0||view?.fishing?.bait!==0||blocked||confirming||
      !!view?.fishing?.fish?.length||Object.values(view?.fishing?.tackle?.bait??{}).some(n=>n>0)||
      view?.guildDaily?.starterBait?.claimed===true;
    practice.disabled=busy||needsRetry||Boolean(loading);
    notice.textContent=busy||loading?'記録を確認中…':needsRetry?'通信状態を確認して、同じ取引を再確認してください。':
      !available()?(atSea?'湖は'+availability()+'です。「街に戻る」で帰港できます。':''):
      blocked?'川釣り・探索・図鑑の整理を終えてからお越しください。':
      !owned&&cost?'川で累計60匹釣ると無料で受け取れます。あと'+Math.max(0,60-view.fishing.lifetimeCatches)+'匹。':'';
  }
  async function order(command){
    if(busy)return;
    if(!ready()&&command.action!=='returnTown')throw Error('湖は現在ご利用いただけません。');
    busy=true;drawDialog();
    try {
      const view=await commerce.harborOrder(command);
      if(!view)throw Error('記録を確認できませんでした。');
      return view;
    } finally {busy=false;drawDialog();}
  }
  function walk(world){
    if(!visible()||world.zone!=='town'||!walkTo(world,target.x,target.y))return false;
    world.path.push('harbor');return true;
  }
  async function enter(){
    if(!visible()||!walkingTo(game)||busy)return;
    stopWalking();openDialog(dialog);drawDialog();
    // Recheck access before meeting a kitten or offering a purchase. The
    // normal facility validator covers the account and the release decision.
    if(!current()?.fishing?.cast&&!commerce.locked()){
      const request=ready()?commerce.refreshFacility():commerce.refresh();
      drawDialog();
      await request;
      if(!visible()||!dialog.open||isAway()||!walkingTo(game))return;
      drawDialog();
    }
    if(!cat()&&ready()&&!isAway()&&!meetButton.disabled)void meet();
    else main.focus({preventScroll:true});
  }
  function arrive(){
    stopWalking();
    Object.assign(game.player,target,{facing:'left'});
    lobby.syncZone();lobby.publish();updateAction();
    message(displayName()+'と一緒に船着き場へ帰ってきた。','おかえりなさい');
    chime([523,440,392]);
  }
  function receive(view,prior,command){
    const pet=cat(),old=prior?.fishing?.lake?.companion;
    if(!ready()){
      confirming=false;
      if(meeting.open)meeting.close();
      if(profile.open)editing(false);
    }
    if(!visible()){
      if(dialog.open)dialog.close();
      if(closeup)setZoom(false);
      if(game.path.includes('harbor'))stopWalking();
      followers.clear();
      greetings.reset();
      zoomButton.hidden=tabby.hidden=true;
    }
    if(prior&&(prior.fishing?.lakeAccess!==access()||!!pet!==!!old))renderPlaces?.();
    if(prior&&(pet?.coatId!==old?.coatId||pet?.selectedForm!==old?.selectedForm))lobby.syncCompanion();
    if(!atTown()) {
      greetings.reset();
      if(profile.open)profile.close();
      if(meeting.open)meeting.close();
      if(view.run&&dialog.open)dialog.close();
    }
    if(isAway()){
      lobby.syncZone();
      if(command?.action!=='departLake'||!busy)setTimeout(recover,0);
    }else if(!view.run){
      const url=new URL(location.href);
      if(prior?.fishing?.lake?.away||(!prior&&url.searchParams.get('fromLake')==='1'&&pet)){
        url.searchParams.delete('fromLake');
        history.replaceState(history.state,'',url);
        if(dialog.open)dialog.close();
        arrive();
      }
    }
    setTimeout(()=>{drawDialog();if(profile.open)showGrowth();},0);
  }
  function alertDock(){
    drawDialog();
    if(!commerce.locked()&&available())notice.textContent='記録が更新されました。内容を確認してもう一度お試しください。';
  }
  main.onclick=async()=>{
    if(busy)return;
    try {
      if(commerce.locked()||!ready()){await commerce.refresh();drawDialog();return;}
      if(isAway()){location.replace(destination());return;}
      if(!walkingTo(game))return;
      if(!lake()?.boat){
        if(!confirming){confirming=true;drawDialog();return;}
        confirming=false;
        await order({action:'buyBoat',expectedCost:price()});
        if(lake()?.boat){chime([494,659,784]);notice.textContent='木のボートを手に入れました。';}
        return;
      }
      if(!cat()){await meet();return;}
      await order({action:'departLake'});
      if(!isAway()||!ready())return;
      chime([392,494,587,784]);
      location.replace(destination());
    } catch {alertDock();}
  };
  cancel.onclick=async()=>{
    if(busy)return;
    if(confirming){confirming=false;drawDialog();return;}
    if(!isAway()){dialog.close();return;}
    try{
      if(commerce.locked())await commerce.refresh();
      if(isAway())await order({action:'returnTown'});
      if(!isAway())dialog.close();
    }catch{alertDock();}
  };
  practice.onclick=async()=>{
    try{
      const day=new Date(commerce.fishingNow()+9*3600000).toISOString().slice(0,10);
      await order({action:'guildBait',day});
      notice.textContent='ギルドの支援餌を受け取りました。川岸で試してみましょう。';
    }
    catch{alertDock();}
  };
  meetButton.onclick=()=>meet();
  dialog.querySelector('.close').onclick=()=>{if(!busy&&!isAway())dialog.close();};
  dialog.addEventListener('cancel',event=>{if(isAway()||busy)event.preventDefault();});
  dialog.addEventListener('close',()=>{confirming=false;});
  window.addEventListener('town-model-ready',()=>{painting='';drawDialog();});

  const growth=window.kittenGrowth,looks=$('tabby-looks'),editor=$('tabby-editor'),status=$('tabby-status');
  const portrait=$('tabby-art').getContext('2d');
  let frame,start;
  growth.forms.forEach(({name,at},i)=>{
    const b=document.createElement('button'),hint=document.createElement('small');
    b.type='button';b.dataset.form=i;
    hint.textContent='Lv.'+at+'から';
    b.append(name,hint);looks.append(b);
  });
  function paintProfile(time){
    const p=cat();
    if(!profile.open||!p)return;
    portrait.setTransform(7,0,0,7,0,0);
    portrait.clearRect(0,0,48,42);
    drawTabby(portrait,{x:22,y:35,facing:'down',form:p.selectedForm,coat:p.coatId,moving:false,stride:0,idle:(time-start)/1000},
      {time,period:townPeriodAt(),season:townSeasonAt(),reduced:reduced.matches});
    if(!reduced.matches)frame=requestAnimationFrame(paintProfile);
  }
  function showGrowth(){
    if(!cat()||!atTown()){profile.close();return;}
    const p=growth.progress(cat().exp),form=cat().selectedForm;
    $('tabby-name').textContent=displayName();
    $('tabby-form').textContent=coats[cat().coatId]+'の'+growth.forms[form].name;
    $('tabby-level').textContent='Lv.'+p.level;
    $('tabby-exp').textContent='累計 '+p.exp.toLocaleString('ja-JP')+' EXP';
    $('tabby-goal').textContent=p.max?'最高レベル':'次のレベルまで '+(p.next-p.exp)+' EXP';
    $('tabby-meals').hidden=true;
    $('tabby-bar').value=p.ratio;
    $('tabby-follow').textContent=cat().auto?'レベルに合わせて成長':'街と湖で'+growth.forms[form].name+'の姿に固定';
    $('tabby-edit').disabled=!ready();
    if(!available())status.textContent='湖は'+availability()+'です。名前や姿は公開中に変更できます。';
    for(const button of looks.children){
      const value=button.dataset.form;
      button.setAttribute('aria-pressed',String(value===(cat().auto?'auto':String(form))));
      const locked=value!=='auto'&&Number(value)>p.form;
      button.disabled=busy||locked||!ready();
      if(value!=='auto')button.querySelector('small').hidden=!locked;
    }
    $('tabby-skills').replaceChildren(...p.learned.map(skill=>{
      const li=document.createElement('li');li.textContent=skill.name;return li;
    }));
    $('tabby-next').textContent=p.upcoming?'Lv.'+p.upcoming.at+'で「'+p.upcoming.name+'」を覚えます。':'すべてのスキルを覚えました。';
    cancelAnimationFrame(frame);paintProfile(performance.now());
  }
  function showPet(){
    if(!visible()||tabby.disabled||document.querySelector('dialog[open]'))return;
    if(!cat()){document.querySelector('[data-place="harbor"]')?.click();return;}
    status.textContent='';start=performance.now();
    openDialog(profile);showGrowth();
  }
  function editing(active){
    editor.hidden=!active;
    $('tabby-edit').setAttribute('aria-expanded',String(active));
    $('tabby-input').value=active?displayName():'';
    if(active){$('tabby-input').focus();$('tabby-input').select();}
    status.textContent='';
  }
  $('tabby-edit').onclick=()=>editing(editor.hidden);
  $('tabby-cancel').onclick=()=>editing(false);
  profile.querySelector('.close').onclick=()=>profile.close();
  profile.addEventListener('close',()=>{cancelAnimationFrame(frame);editing(false);});
  editor.onsubmit=async event=>{
    event.preventDefault();
    if(busy)return;
    const name=$('tabby-input').value.trim();
    if(!name||Array.from(name).length>12){status.textContent='名前は1～12文字で入力してください。';return;}
    try{
      await order({action:'renameCat',name});
      editing(false);showGrowth();status.textContent='名前を保存しました。';
    } catch {status.textContent='記録を確認できませんでした。通信と名前を確認してください。';}
  };
  looks.onclick=async event=>{
    const button=event.target.closest('button');
    if(!button||busy||button.disabled||button.getAttribute('aria-pressed')==='true')return;
    const selectedForm=button.dataset.form==='auto'?null:Number(button.dataset.form);
    try {await order({action:'setCatForm',selectedForm});showGrowth();status.textContent='';}
    catch {status.textContent='姿を変更できませんでした。記録をご確認ください。';}
  };
  tabby.onclick=showPet;
  window.addEventListener('town-model-ready',()=>{if(profile.open)showGrowth();});
  window.addEventListener('keydown',event=>{
    if(!visible()||event.repeat||event.ctrlKey||event.altKey||event.metaKey||event.isComposing||document.querySelector('dialog[open]'))return;
    if(event.key.toLowerCase()==='n')showPet();
    if(event.key.toLowerCase()==='z'&&atTown())zoomButton.click();
  });
  let field;
  function setZoom(value){
    closeup=value;
    zoomButton.setAttribute('aria-pressed',String(closeup));
    zoomButton.textContent=closeup?'全景':'拡大';
    field.resize();
  }
  function connect(context){
    ({commerce,lobby,field}=context);
    zoomButton.onclick=()=>{if(visible()&&atTown())setZoom(!closeup);};
    meet=installMeeting({
      commerce,openDialog,message,chime,
      lakeLink:{coats,preview,canChoose:()=>!cat(),coat:()=>cat()?.coatId??-1,catName:displayName,
        async adopt(coatId){
          if(cat())return false;
          try {await order({action:'adoptCat',coatId,name:coats[coatId]});}
          catch(error){if(cat())return false;throw error;}
          return cat()?.coatId===coatId;
        }},
      finish(rename){
        dialog.close();
        if(rename){showPet();editing(true);}
      }
    });
  }
  const followers=new Map();
  function walkers({game,view,hero,ordered,visitors,peerPosition,time,reduceMotion}){
    if(!visible())return;
    // Battle companions still follow the normal trail. Offset the cat only
    // where it would otherwise stand directly on one of those companions.
    const companions=ordered.filter(item=>item.kind==='companion');
    function add(follower,id){
      if(!follower)return;
      const {x,y}=follower;
      const free=px=>companions.every(other=>Math.abs(px-other.x)>=18 || Math.abs(y-other.y)>=14);
      if(!free(x)){
        const offset=[18,-18,24,-24].find(dx=>free(x+dx) && isWalkable(game,Math.floor((x+dx)/TILE),Math.floor(y/TILE)));
        if(offset)follower.x+=offset;
      }
      ordered.push({kind:'tabby',seat:id,...follower});
    }
    const p=cat();
    hero.walking=view.walking;hero.fishing=view.fishing;
    add(companion.update(game,{...view,catForm:p?.selectedForm??0,coat:p?.coatId??-1},time),seat);
    for(const id of followers.keys())if(!visitors.get(id)?.peer.cat)followers.delete(id);
    for(const [id,visitor] of visitors){
      const {peer}=visitor;
      if(!peer.cat)continue;
      if(!followers.has(id))followers.set(id,createCompanion(reduceMotion));
      const position=peerPosition(visitor,time);
      add(followers.get(id).update({zone:'town',player:peer},
        {...position,catForm:peer.cat.selectedForm,coat:peer.cat.coatId},time),id);
    }
    greetings.update(game,ordered,seat,time,reduceMotion);
  }
  return {
    connect,receive,enter,visible,zoom,walk,walkers,sign,target,drawCat:drawTabby,
    interaction:g=>visible()&&walkingTo(g)?{id:'harbor',label:'船着き場を調べる'}:null,
    get place(){return {id:'harbor',name:'船着き場',detail:available()?'6匹の子猫・木のボート':availability(),icon:'town/ranch-gate'};},
    seat(id){if(seat!==id){greetings.reset();followers.clear();}seat=id;},
    hit:(x,y)=>visible()&&(harborHit(x,y)||Math.abs(x-sign.x)<=sign.width/2&&y>=sign.y&&y<sign.y+18),
    drawPier:(c,scene)=>drawHarbor(c,{...scene,owned:lake()?.boat===true,waiting:ready()&&!cat()}),
  };
}
