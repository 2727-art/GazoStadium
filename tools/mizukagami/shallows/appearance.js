'use strict';
// A view of the same pier and rig as mealtime. No kitten or inventory
// state is changed by browsing. A click on Apply makes the choice durable.
window.createAppearance=function(creel,stageForPreview,onCancel,notify,settings){
 const $=id=>document.getElementById(id);
 const dialog=$('looks'),zone=$('poseZone'),forms=kittenGrowth.forms;
 const camera={yaw:-.25,close:0,elapsed:0},buttons=[];
 const closer=$('closerLook');
 const manners=[["小さな前足でふみふみ。","前足を伸ばして甘えます。","そっと頬を寄せて甘えます。"],
   ["うとうと、こっくり。","物音に片耳を立てます。","目を閉じて、ゆっくりひと休み。"],
   ["光を追って前足を出します。","高いところにも手を伸ばします。","光の行方を静かに見守ります。"],
   ["気になる音に小首をかしげます。","左右に首をかしげて聞き比べます。","目を向けてから耳を澄ませます。"],
   ["前足で座布団をとん、とん。","前足を高く上げて、もう一度。","ゆったり構えて、ひと押し。"],
   ["顔を上げて二度お返事。","前足も上げてごあいさつ。","こちらを向いて、ひと声。"]];
 let near=false;
 function focusFace(on){
   near=on;
   closer.setAttribute('aria-pressed',on);
   closer.querySelector('span').textContent=on?'全身を見る':'顔に寄る';
 }
 let stage,choice=null,turn=0,drag=null;
 const selected=()=>choice??creel.unlocked;
 function layout(){
   if(!dialog.open)return;
   const r=zone.getBoundingClientRect();
   // Leave room above the ears for the two controls on short portrait screens.
   const zoom=closer.getBoundingClientRect();
   const inset=zoom.top<r.top+r.height/2?Math.max(0,(zoom.bottom-r.top+8-r.height*.11)*1.16):0;
   Object.assign(camera,{width:innerWidth,height:innerHeight,cx:r.left+r.width/2,cy:r.top+(r.height+inset)/2,
     w:Math.max(1,r.width),h:Math.max(1,r.height-inset)});
 }
 const resize=new ResizeObserver(layout);
 resize.observe(zone);
 function refresh(){
   if(!dialog.open)return;
   if(choice!==null&&choice>creel.unlocked)choice=null;
   const index=selected(),form=forms[index],next=forms[creel.unlocked+1];
   $('lookCurrent').textContent=lakeLink.coatName()+'（'+form.name+'）';
   $('lookLevel').textContent='Lv.'+creel.level;
   $('lookDescription').textContent=form.description+manners[stage.coat][index];
   if(camera.index!==index){camera.index=index;camera.elapsed=0;}
   buttons.forEach((btn,i)=>{
     btn.disabled=i>creel.unlocked;
     btn.setAttribute('aria-pressed',i===index);
     const tile=btn.querySelector('canvas');
     tile.hidden=btn.disabled;
     btn.querySelector('svg').style.display=btn.disabled?'':'none';
     if(!btn.disabled)stage.thumbnail(tile,i);
     btn.querySelector('small').textContent=btn.disabled?'Lv.'+forms[i].at+'で解放':i===index?'表示中':'解放済み';
   });
   $('followAge').setAttribute('aria-checked',choice===null);
   $('applyLook').textContent=choice===null?'自動にする':'この姿にする';
   if(choice===creel.choice)$('applyLook').textContent='決定';
   $('lookHint').textContent=next?'Lv.'+next.at+'で'+next.name+'を解放します。あと'+(next.exp-creel.exp)+' EXP。':'姿を変えても、レベルとスキルはそのままです。';
   stage.setForm(index);
 }
 for(const [i,f] of forms.entries()){
   const b=document.createElement('button');b.dataset.form=i;
   b.innerHTML='<canvas width=160 height=160 aria-hidden=true></canvas><strong><svg><use href="#i-lock"/></svg>'+f.name+'</strong><small></small>';
   b.onclick=()=>{if(i<=creel.unlocked){choice=i;camera.elapsed=0;refresh();}};
   $('ages').append(b);buttons.push(b);
 }
 function open(){
   stage=stageForPreview();choice=creel.choice;turn=camera.yaw=-.25;
   camera.elapsed=camera.close=0;focusFace(false);
   $('hud').hidden=true;
   dialog.showModal();refresh();layout();$('turnHint').style.opacity=1;
   buttons[selected()].focus({preventScroll:true});$('lookPane').scrollTop=0;
 }
 function leave(){
   dialog.close();drag=null;$('hud').hidden=false;
   $('lake').focus({preventScroll:true});
 }
 function cancel(){leave();onCancel();}
 $('cancelLook').onclick=cancel;
 dialog.oncancel=e=>{e.preventDefault();cancel();};
 $('applyLook').onclick=async()=>{
   if(!await creel.chooseForm(choice)){refresh();return;}
   leave();
   notify(creel.temp?'このプレイ中のみ姿を変更します':forms[creel.form].name+'の姿'+(choice===null?'　·　自動成長':'　·　固定'));
 };
 $('followAge').onclick=()=>{choice=choice===null?creel.unlocked:null;refresh();};
 closer.onclick=()=>focusFace(!near);
 $('frontView').onclick=()=>{turn=-.205;camera.yaw=Math.atan2(Math.sin(camera.yaw),Math.cos(camera.yaw));};
 zone.onpointerdown=e=>{
   if(e.button!==0||e.target.closest('button'))return;
   e.preventDefault();zone.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,yaw:turn};
 };
 zone.onpointermove=e=>{
   if(drag?.id!==e.pointerId)return;
   turn=drag.yaw+(e.clientX-drag.x)*5/Math.max(300,camera.w);
   $('turnHint').style.opacity=0;
 };
 zone.onlostpointercapture=()=>drag=null;
 dialog.onkeydown=e=>{
   if(e.altKey||e.ctrlKey||e.metaKey)return;
   if(!e.repeat&&e.code==='KeyV'){e.preventDefault();focusFace(!near);}
   if(!e.repeat&&/^(Digit|Numpad)[123]$/.test(e.code)){
     e.preventDefault();
     const button=buttons[Number(e.code.at(-1))-1];
     if(!button.disabled){button.focus({preventScroll:true});button.click();}
   }
   if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
     turn+=e.code==='ArrowLeft'?-.24:.24;e.preventDefault();
   }
 };
 function draw(t,dt,aspect,light){
   camera.calm=settings.calm;
   camera.yaw+=(turn-camera.yaw)*(settings.calm?1:1-Math.exp(-dt*18));
   camera.close+=(+near-camera.close)*(settings.calm?1:1-Math.exp(-dt*8));
   if(!drag)camera.elapsed+=dt;
   stage.draw(t,0,aspect,light,camera);
 }
 creel.changes.addEventListener('change',refresh);
 return {open,draw,get active(){return dialog.open;}};
};
