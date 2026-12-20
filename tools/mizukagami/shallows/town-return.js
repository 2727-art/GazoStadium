'use strict';
// All return points (boat, bank, resting spot and camp) share this dialog.
window.installTownReturn=function(creel,line){
 if(creel.demo&&!creel.linkDemo)return;
 const $=id=>document.getElementById(id);
 const dialog=$('homeChoice'),button=document.createElement('button');
 button.id='homeTown';button.type='button';button.className='homeOption';
 button.innerHTML=`<svg class="returnArt" viewBox="0 0 76 60" aria-hidden="true">
   <circle cx="56" cy="15" r="8" fill="currentColor" fill-opacity=".2"/>
   <path d="M3 42h69M9 42V28l10-9 10 9v14M5 29l14-13 13 12M44 42V31l10-8 11 9v10M41 32l13-12 15 12M30 26V19h13v11M27 19l9-14 10 14M36 5V2M34 42v-7a3 3 0 0 1 6 0v7"/>
   <circle cx="36.5" cy="25" r="3"/>
   <path d="M14 31h3v5h-3zm7 0h3v5h-3zm29 2h3v4h-3zm7 0h3v4h-3z" fill="currentColor"/>
   <path d="M3 47h10m-4 5h8m4-4q17 4 34-1l-6 7H27zM59 48h12m-14 5h7m-35 5h14"/>
 </svg>
 <span><strong>こもれびの街へ</strong><small aria-live="polite"></small></span>
 <svg class="optionArrow"><use href="#i-arrow"/></svg>`;
 $('homeScenic').after(button);
 const note=button.querySelector('small');
 function refresh(){
   if(!dialog.open)return;
   const busy=line.active&&!['ready','catch','miss'].includes(line.stage);
   button.disabled=busy||creel.temp||location.protocol==='file:';
   note.textContent=busy?'今の一投を終えてから戻れます':
     creel.temp?'保存できないため、今は戻れません':
     location.protocol==='file:'?'街への移動は start.cmd から起動してください':
     line.active&&line.stage==='catch'?'釣果を記録して、街の船着き場へ戻る':'ボートで街の船着き場へ戻る';
   // A camp menu can now lead to either destination.
   if(!line.active)$('homeFromCamp').hidden=true;
 }
 new MutationObserver(refresh).observe(dialog,{attributes:true,attributeFilter:['open']});
 button.onclick=async()=>{
   if(button.disabled)return;
   // Keep the current fishing session intact until the save has succeeded.
   if(await creel.goTown('pier')){
     button.disabled=true;note.textContent='街の船着き場へ向かっています…';
   }else{
     refresh();
     if(!button.disabled)note.textContent='街に戻れません。保存先をご確認ください。';
   }
 };
};
