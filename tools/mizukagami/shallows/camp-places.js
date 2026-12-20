'use strict';
// A fire is tied to an area, not a mooring. Separate keys keep edits in
// different areas (or to the nine water seats) independent across tabs.
window.createCampPlaces=function(demo){
 const prefix=window.lakeCloud?.own('campPlaces.v1.')??'mizukagami.shallows.campPlaces.v1.';
 const stops=lakeSpecies.filter(f=>f?.rare).map(f=>f.habitat);
 const changes=new EventTarget(),entries=new Map();
 let mode=demo?'demo':'local',error='';
 function initial(){
   return {seat:'cushion',slots:['book','yarn','tea','flowers']};
 }
 function validLayout(layout){
   if(!['rug','cushion','basket'].includes(layout?.seat)||!Array.isArray(layout.slots)||layout.slots.length!==4)return false;
   const used=new Set();
   for(const id of layout.slots){
     if(id===null)continue;
     if(!['tea','flowers','book','yarn','lamp','shell'].includes(id)||used.has(id))return false;
     used.add(id);
   }
   return true;
 }
 function clean(site){
   if(!site)return null;
   const {habitat,name,layout,season,time,weather}=site;
   if(!stops.includes(habitat)||typeof name!=='string'||!name.trim()||name.length>18||
      !validLayout(layout)||![season,time].every(i=>Number.isInteger(i)&&i>=0&&i<=3)||
      !Number.isInteger(weather)||!lakeCycle.weather[weather]||
      weather===3&&season!==3)return null;
   return {habitat,name:name.trim(),layout:{seat:layout.seat,slots:[...layout.slots]},season,time,weather};
 }
 function refresh(){
   if(mode!=='local')return;
   try{
     for(const habitat of stops){
       const raw=localStorage.getItem(prefix+habitat);
       let site;
       // A damaged record must not hide the other eight or move to another fire.
       if(raw)try{site=clean(JSON.parse(raw));}catch{}
       if(site?.habitat===habitat)entries.set(habitat,site);
       else entries.delete(habitat);
     }
   }catch{mode='memory';}
 }
 function find(habitat){return structuredClone(entries.get(habitat));}
 function save(old,next){
   const before=clean(old),after=clean(next);
   if(old!==null&&!before||next!==null&&!after||!before&&!after||before&&after&&before.habitat!==after.habitat){
     error='invalid';return false;
   }
   refresh();
   const {habitat}=before||after;
   if(JSON.stringify(entries.get(habitat)??null)!==JSON.stringify(before)){
     error='conflict';return false;
   }
   if(mode==='local')try{
     if(after)localStorage.setItem(prefix+habitat,JSON.stringify(after));
     else localStorage.removeItem(prefix+habitat);
   }catch{error='storage';return false;}
   if(after)entries.set(habitat,after);
   else entries.delete(habitat);
   error='';changes.dispatchEvent(new Event('change'));return true;
 }
 refresh();
 if(mode==='local')window.addEventListener('storage',e=>{
   if(e.key!==null&&!e.key.startsWith(prefix))return;
   refresh();changes.dispatchEvent(new Event('change'));
 });
 return {initial,validLayout,limit:stops.length,changes,find,save,refresh,
   get list(){return stops.filter(h=>entries.has(h)).map(find);},
   get mode(){return mode;},get error(){return error;}};
};
