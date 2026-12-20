'use strict';
// Keep tank choice independent of where the angler is standing. Inventory
// mutations (including moves from the upstairs tank) belong to the creel.
window.createGalleryStock=function(creel,{go,follow,announce,release}){
 const $=id=>document.getElementById(id),panel=$('gaPanel'),list=$('gaList');
 const stock=creel.galleryStock,limits=creel.galleryLimits,names=creel.galleryNames;
 const tabs=[...$('gaTabs').children],tanks=[];
 let index=0,bin='in',last=null;
 function action(label,className,click){
   const b=document.createElement('button');
   b.textContent=label;b.className=className;b.onclick=click;return b;
 }
 function from(r){return r.gallery??(r.display?'room':'bag');}
 function place(r){return r.display?(names[r.gallery]||'小屋の水槽'):'魚籠';}
 const visitors=()=>creel.records.filter(r=>r.gallery!==index).reverse().sort((a,b)=>+a.display-+b.display);
 async function transfer(r,dest){
   const label=creel.name(r)+' '+r.cm.toFixed(1)+' cm';
   if(!await creel.moveFish(r.id,dest,from(r))){
     announce('展示先と空きを確認してください');return;
   }
   const where=dest==='bag'?'魚籠':dest==='room'?'小屋の水槽':names[dest];
   last=dest===index?r.id:null;
   announce(label+' を'+where+'に移しました');
   refresh();
 }
 function refresh(reset=false){
   if(panel.hidden)return;
   const y=reset?0:list.scrollTop;
   const occupants=stock(index),full=occupants.length>=limits[index],sources=visitors();
   const records=bin==='in'?sources:occupants.slice().reverse();
   $('gaPanelTitle').textContent=names[index];
   tanks.forEach((b,i)=>{
     b.setAttribute('aria-pressed',index===i);
     b.lastChild.textContent=stock(i).length+' / '+limits[i];
   });
   tabs[0].textContent='展示する　'+sources.length;
   tabs[1].textContent='展示中　'+occupants.length;
   for(const tab of tabs)tab.setAttribute('aria-pressed',tab.dataset.bin===bin);
   list.replaceChildren();
   if(!records.length){
     const empty=document.createElement('p');
     empty.textContent=bin==='out'?'まだ展示していません。「展示する」から魚を選べます。':
       !creel.records.length?'湖で釣った魚をここに展示できます。':'ほかの水槽や魚籠に移せる魚がいません。';
     list.append(empty);
   }
   for(const r of records){
     const row=document.createElement('article'),info=document.createElement('div');
     const name=document.createElement('strong'),size=document.createElement('b'),meta=document.createElement('small');
     row.innerHTML=creel.icon(r);
     name.textContent=creel.name(r);size.textContent=' '+r.cm.toFixed(1)+' cm';
     meta.textContent=(bin==='in'?place(r)+'　':'')+r.spot+'　'+lakeCycle.catchStamp(r.at);
     info.append(name,size,meta);row.append(info);
     if(bin==='in'){
       const btn=action(full?'満員':r.display?'移す':'展示する','gaPut',()=>transfer(r,index));
       btn.disabled=full;btn.setAttribute('aria-label',name.textContent+size.textContent+' を'+names[index]+'へ');row.append(btn);
     }else{
       const view=action('追って見る','gaChase',()=>{close();follow(index,r.id);});
       const take=action('魚籠へ','gaTake',()=>transfer(r,'bag'));
       row.append(view,take);row.classList.toggle('gaRecent',r.id===last);
     }
     list.append(row);
   }
   list.scrollTop=y;
   $('gaDone').textContent=last?'この魚を見る':'水槽を眺める';
   const status=creel.demo?'体験版・保存なし':creel.temp?'今回のプレイのみ':'この端末に保存';
   $('gaStorage').textContent=full&&bin==='in'?'満員です。「展示中」から魚を戻せます。':
     bin==='in'?'展示先を選んで魚を移動　·　'+status:'小さな群れは水槽の住人です　·　'+status;
 }
 function select(i){
   announce('');index=i;last=null;
   bin=stock(i).length&&(!visitors().length||stock(i).length>=limits[i])?'out':'in';
   refresh(true);
 }
 function open(i){
   release();panel.hidden=false;select(i);
   $('gaDismiss').focus({preventScroll:true});
 }
 function close(){
   announce('');panel.hidden=true;$('gaGlass').focus({preventScroll:true});
 }
 for(const [i,n] of ['大水槽','浅瀬','洞窟'].entries()){
   const b=action(n,'',()=>select(i));b.append(document.createElement('span'));
   tanks.push(b);$('gaTanks').append(b);
 }
 for(const tab of tabs)tab.onclick=()=>{bin=tab.dataset.bin;refresh(true);};
 $('gaDone').onclick=()=>{close();if(last)follow(index,last);else go(index);};
 $('gaDismiss').onclick=close;
 panel.onclick=e=>{if(e.target===panel)close();};
 function key(e){
   if(e.code==='Escape'||e.code==='KeyB'){e.preventDefault();close();return;}
   if(e.code==='Tab'){
     const all=[...panel.querySelectorAll('button:not(:disabled)')],i=all.indexOf(document.activeElement);
     e.preventDefault();all[(i+(e.shiftKey?-1:1)+all.length)%all.length].focus();
   }
 }
 return {open,close,refresh,key,get visible(){return !panel.hidden;}};
};
