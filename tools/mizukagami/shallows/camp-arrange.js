'use strict';
// The live hearth owns the preview. Only Save replaces a place in the book.
window.createCampArrange=function(places,decorate,syncScene){
 const $=id=>document.getElementById(id),view=$('campView'),panel=$('campArrange'),trigger=$('campPlace');
 const name=$('arrangeName'),note=$('arrangeNote'),preview=$('arrangeReturn');
 let draft,prior;
 const picker=createSeatPicker($('arrangeOptions'),true,(seat,extras)=>{
   // Keep existing items in place and fill empty positions from the back.
   const slots=draft.layout.slots.map(id=>extras.includes(id)?id:null);
   for(const id of extras)if(!slots.includes(id))slots[[2,3,0,1].find(i=>!slots[i])]=id;
   draft.layout={seat,slots};decorate(draft.layout);
 });
 function sync(env){
   const site=places.find(env.habitat);
   trigger.querySelector('span').textContent=site?'模様替え':'いつもの場所';
   trigger.querySelector('use').setAttribute('href',site?'#i-editRest':'#i-place');
   trigger.title=(site?site.name+' の模様替え':'いつもの場所に登録')+'（J）';
   trigger.classList.toggle('registered',!!site);
   decorate(site?.layout);
   return site;
 }
 function open(env){
   places.refresh();prior=places.find(env.habitat)??null;
   draft={...env,name:prior?.name??env.habitat+'の焚き火',layout:prior?structuredClone(prior.layout):places.initial()};
   name.value=draft.name;
   $('arrangeArea').textContent=env.habitat+'　／　'+lakeCycle.describe(env);
   $('arrangeHeading').textContent=prior?'焚き火の模様替え':'いつもの場所';
   $('arrangeSave').textContent=prior?'配置を保存':'この場所を登録';
   view.classList.remove('clearCamp');view.classList.add('arranging');
   trigger.setAttribute('aria-expanded',true);
   picker(draft.layout.seat,draft.layout.slots.filter(Boolean));
   note.textContent=places.mode==='memory'?'今回だけの登録です。':'選んだ小物はもう一度押すと外せます';
   panel.hidden=false;decorate(draft.layout);panel.scrollTop=0;
   $('arrangeCancel').focus({preventScroll:true});
 }
 function close(){
   panel.hidden=preview.hidden=true;draft=prior=null;
   view.classList.remove('arranging');trigger.setAttribute('aria-expanded',false);
   syncScene();trigger.focus({preventScroll:true});
 }
 $('arrangeCancel').onclick=close;
 $('arrangeSave').onclick=()=>{
   draft.name=name.value.trim()||draft.habitat+'の焚き火';
   if(!places.save(prior,draft)){
     note.textContent=places.error==='conflict'?'別の画面で登録が変わりました。一度閉じて開き直してください。':'保存できませんでした。名前と空き容量を確認してください。';
     return;
   }
   close();
   trigger.animate([{boxShadow:'0 0 24px #ffd384'},{boxShadow:'none'}],{duration:1150});
 };
 function full(on){
   panel.hidden=on;preview.hidden=!on;
   (on?preview:$('arrangePreview')).focus({preventScroll:true});
 }
 $('arrangePreview').onclick=()=>full(true);preview.onclick=()=>full(false);
 return {sync,open,get active(){return !!draft;},
   keys(e){
     if(e.isComposing)return;
     if(e.code==='Escape'){e.preventDefault();if(!e.repeat)panel.hidden?full(false):close();}
     else if(e.target===name&&e.code==='Enter'){e.preventDefault();$('arrangeSave').focus();}
   },
   get frame(){
     const r=panel.getBoundingClientRect();
     const below=r.top>innerHeight*.25&&r.width>innerWidth*.72;
     return {lens:'arrange',right:below?0:r.width/innerWidth,bottom:below?r.height/innerHeight:0};
   }};
};
