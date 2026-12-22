'use strict';
// Listening preferences belong to this browser. Keep the original receiver key
// so a saved volume (including zero) survives the addition of the other faders.
window.createLakeMixer=function(receiver,toggleSound){
 const $=id=>document.getElementById(id);
 const defaults={environment:70,effects:80,cat:100,radio:50,auto:true};
 const values={...defaults};
 const key=name=>name==='radio'?'mizukagami.radio.volume':'mizukagami.audio.'+name;
 const sliders={
   environment:['environmentVolume'],effects:['effectsVolume'],cat:['mixCatVolume'],
   radio:['mixRadioVolume','radioVolume']
 };
 let output;
 for(const name of Object.keys(values)){
   try{
     const saved=localStorage.getItem(key(name));
     if(name==='auto')values.auto=saved!=='false';
     else if(saved!==null&&/^\d{1,3}$/.test(saved))values[name]=Math.min(100,Number(saved));
   }catch{}
 }
 function save(name){
   try{localStorage.setItem(key(name),String(values[name]));}catch{}
 }
 function display(name){
   for(const id of sliders[name]){
     const value=values[name],percent=value+'%';
     $(id).value=value;
     $(id).setAttribute('aria-valuetext',percent);
     $(id.replace('Volume','Level')).value=percent;
   }
 }
 function apply(name){
   display(name);
   if(output&&name!=='radio'){
     output.levels[name].gain.setTargetAtTime(values[name]/100,output.audio.currentTime,.025);
   }
 }
 for(const [name,ids] of Object.entries(sliders)){
   display(name);
   for(const id of ids){
     const input=$(id);
     input.oninput=()=>{
       values[name]=Number(input.value);
       apply(name);
       receiver.setMix(values);
     };
     input.onchange=()=>{
       if(Number(input.value)!==values[name])input.oninput();
       save(name);
     };
   }
 }
 const auto=$('mixAuto');
 auto.checked=values.auto;
 auto.onchange=()=>{
   values.auto=auto.checked;
   receiver.setMix(values);
   save('auto');
 };
 $('mixReset').onclick=()=>{
   Object.assign(values,defaults);
   for(const name of Object.keys(sliders))apply(name);
   auto.checked=values.auto;
   receiver.setMix(values);
   for(const name of Object.keys(values))save(name);
 };
 $('mixSound').onclick=toggleSound;
 receiver.setMix(values);
 return {sound(next){
   output=next;
   $('mixSoundText').textContent=output?'すべて消音':'音を出す';
   $('mixSoundIcon').setAttribute('href',output?'#i-onseason':'#i-offseason');
   if(!output)return;
   // Set the gains before the master fades up, even after a hidden tab.
   for(const [name,node] of Object.entries(output.levels)){
     node.gain.cancelScheduledValues(output.audio.currentTime);
     node.gain.setValueAtTime(values[name]/100,output.audio.currentTime);
   }
 }};
};
