'use strict';
// The integrated camp follows the shared clock. Only the standalone
// showcase offers a palette to preview conditions.
window.createCampCalendar=function(demo,change,replay){
 const $=id=>document.getElementById(id),view=$('campView'),panel=$('campPalette');
 const sky=$('campSky'),wide=$('campWide'),areas=$('campRegions');
 const live=window.lakeClimate;
 let stamp;
 const stops=lakeSpecies.filter(f=>f?.rare).map(f=>f.habitat);
 const labels=[['season','季節',lakeCycle.seasons],['time','時間',lakeCycle.times],['weather','天候',lakeCycle.weather]];
 let state,original,scenic=false;
 function button(parent,key,value,text){
   const b=document.createElement('button');
   b.type='button';b.textContent=text;b.dataset.field=key;b.value=value;
   b.onclick=()=>select(key,value);
   parent.append(b);
 }
 if(demo){
   areas.hidden=false;
   stops.forEach(name=>button(areas,'habitat',name,name));
 }
 if(live)$('campReset').hidden=true;
 for(const [field,text,list] of live?[]:labels){
   const row=document.createElement('div'),title=document.createElement('span');
   title.textContent=text;row.append(title);
   row.setAttribute('role','group');row.setAttribute('aria-label',text);
   list.forEach((name,i)=>button(row,field,i,name));
   $('campChoices').append(row);
 }
 $('campAgain').hidden=!demo;
 function show(on){
   panel.hidden=!on;sky.setAttribute('aria-expanded',on);
   if(on)panel.querySelector('button[aria-pressed=true]')?.focus({preventScroll:true});
   else if(view.open)sky.focus({preventScroll:true});
 }
 function paint(){
   $('campLocation').textContent=state.habitat+'　／　'+lakeCycle.describe(state);
   if(live){
     $('campPolicy').textContent=live.label()+'　日本時間';
     $('campChoices').textContent=lakeCycle.describe(state)+'　／　毎時00分・30分に天候を更新';
     return;
   }
   $('campPolicy').textContent=demo?'体験版では、9か所の景色を選べます。':'焚き火の景色を選べます。釣りの条件はそのままです。';
   for(const b of panel.querySelectorAll('[data-field]')){
     const key=b.dataset.field;
     b.setAttribute('aria-pressed',String(state[key])===b.value);
     b.disabled=key==='weather'&&b.value==='3'&&state.season!==3;
     if(key==='weather'&&b.value==='3')b.title='雪は冬に選べます';
   }
   $('campReset').disabled=Object.keys(original).every(k=>original[k]===state[k]);
 }
 function select(key,value){
   if(live||state[key]===value)return;
   const next={...state,[key]:value};
   if(next.season!==3&&next.weather===3)next.weather=0;
   change(next);state=next;paint();
 }
 function tick(){
   if(!live)return;
   const minute=Math.floor(lakeCloud.now/60000);
   if(minute===stamp)return;
   stamp=minute;
   const {season,time,weather}=live.current();
   if(state.time!==time||state.season!==season||state.weather!==weather){
     state={...state,season,time,weather};
     change(state);
   }
   paint();
 }
 function frame(on){
   scenic=on;wide.setAttribute('aria-pressed',on);
   wide.querySelector('span').textContent=on?'手元に戻る':'景色を眺める';
   wide.title=wide.textContent+'（V）';
 }
 function start(config){
   original=state=config;
   view.classList.remove('clearCamp');
   show(false);frame(false);paint();
 }
 function keys(e){
   if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return false;
   const k=e.code;
   const number=Number(k.replace(/^(Digit|Numpad)/,''));
   let run;
   if(k==='Escape'&&(view.classList.contains('clearCamp')||!panel.hidden))
     run=()=>{view.classList.remove('clearCamp');show(false);};
   else if(k==='KeyY')run=()=>show(panel.hidden);
   else if(k==='KeyV')run=()=>frame(!scenic);
   else if(k==='KeyH')run=()=>{show(false);view.classList.toggle('clearCamp');};
   else if(k==='KeyT'&&!live)run=()=>select('time',(state.time+1)%4);
   else if(demo&&number>=1&&number<=9)run=()=>select('habitat',stops[number-1]);
   else if(demo&&k==='KeyR')run=()=>{show(false);replay();};
   else if(k==='Space'&&!panel.hidden)return true;
   else return false;
   e.preventDefault();
   if(!e.repeat){
     if(k==='KeyY')view.classList.remove('clearCamp');
     run();
   }
   return true;
 }
 $('campReset').onclick=()=>{state=original;change(state);paint();};
 $('campAgain').onclick=replay;
 $('campDone').onclick=$('campDismiss').onclick=()=>show(false);
 sky.onclick=()=>show(panel.hidden);
 wide.onclick=()=>frame(!scenic);
 view.addEventListener('click',e=>{
   if(view.classList.contains('arranging')||view.classList.contains('greeting')||e.target.closest('button,#campPalette,#campResult,#campLens,#campLounge,#campWelcome'))return;
   if(!panel.hidden)show(false);
   else view.classList.toggle('clearCamp');
 });
 return {start,keys,tick,get scenic(){return scenic;},get open(){return !panel.hidden;}};
};
