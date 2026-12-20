'use strict';
// One physical pier travels with the chosen itinerary. Once ashore, keep it
// as the walker's floor, even if the guide is dismissed or a new trip starts.
window.createCampVoyage=function({scene,kit,journey,landings,stroll:s,boat,creel,campPlaces,settings,life,arrive}){
 const pier=createCampPier(scene,kit);
 const {min,max,sin,cos,PI,hypot}=Math;
 const ease=x=>{const u=min(1,max(0,x));return u*u*(3-2*u);};
 const pulse=(x,at,w)=>Math.exp(-(((x-at)/w)**2));
 let shown=null,kitty=null,waiting=false,anim=0,focus=0,dirty=false;
 let moored=null,guard;
 const distance=site=>hypot(boat.x-site.mooring.x,boat.z-site.mooring.z);
 function leave(){
   moored=null;guard=undefined;
 }
 function nearby(){
   return moored&&distance(moored)<2.6&&campPlaces.find(moored.habitat);
 }
 campPlaces.changes.addEventListener('change',()=>dirty=true);
 function travel(site){
   if(journey.active||s.returning)return;
   const destination=landings.destination(site);
   if(destination)journey.start(destination);
 }
 function revisit(){
   const site=s.spot?.camp;
   if(!site||s.mode!=='walk'||s.returning||journey.active)return;
   const latest=campPlaces.find(site.habitat);
   if(!latest)return;
   if(hypot(s.hero.x-site.target.x,s.hero.z-site.target.z)<.26)arrive(latest,false);
   else travel(latest);
 }
 function finish(site){
   const latest=campPlaces.find(site.habitat);
   if(latest)arrive(latest,true);
 }
 function draw(t,dt,night,free){
   // On reboarding the bow still faces the pier. Keep its planks and hull
   // collision together until the player sails clear or chooses a new route.
   if(!free||journey.active||moored&&distance(moored)>32)leave();
   else if(s.mode==='boarding'&&s.spot?.camp&&!moored){
     moored=s.spot.camp;guard=landings.guard(moored);
   }
   const next=s.spot?.camp||(journey.pierVisible?journey.site:moored);
   if(next!==shown||dirty){
     dirty=false;shown=next;
     if(shown){
       const record=campPlaces.find(shown.habitat);
       // The guest may have changed the light at the fire without
       // overwriting the registered seat. Keep that light on departure.
       pier.show({...shown,layout:record?.layout});
     }else pier.hide();
   }
   if(!shown){focus=0;waiting=false;return;}
   pier.update(t,night,settings.quality);
   const seated=journey.site===shown&&(journey.step==='ahead'||journey.step==='ready');
   if(seated&&!waiting){
     kitty??=createDiningKitten(kit);
     kitty.setForm(creel.form);kitty.pad.visible=false;
     pier.root.add(kitty.root);anim=0;
     life.cue('content');
   }
   waiting=seated;
   if(kitty)kitty.root.visible=seated;
   if(!seated){focus=0;return;}
   s.actors.k.visible=s.actors.catShadow.visible=false;
   if(!journey.paused)anim+=dt;
   const settle=ease(anim/.43),turn=ease(anim/.72);
   const root=kitty.root;
   root.scale.setScalar(.011+.005*settle);
   root.position.set(-.66,.535+.05*sin(PI*settle),-6.86);
   root.rotation.y=.21+.23*(1-turn);
   kitty.light.set(1-.28*night,.81-.43*night,.62-.39*night);
   kitty.update(t,settings.quality?1:2,{meal:{
     bend:.29*(1-settle),dx:0,rise:.43*cos(3*anim),
     pitch:-.31+.14*sin(1.4*anim),yaw:.21+.23*sin(1.7*anim),roll:.18*sin(anim*2.3),
     blink:pulse(anim,1.24,.16)+pulse(anim,3.47,.37),open:.44*pulse(anim,.89,.15),
     lick:0,flick:.14*sin(anim*4),wag:.23*sin(anim*3.1)
   }});
   focus=journey.framing?ease((anim-.3)/2.55):0;
 }
 // Move the walking camera's focus from the angler to the saved seat.
 function lookAt(a){
   if(!focus||!shown)return a;
   return {x:a.x+(shown.seat.x-a.x)*focus*.84,z:a.z+(shown.seat.z-a.z)*focus,
     y:a.y-.36*focus};
 }
 function sample(){
   const titles=['睡蓮のほとり','窓灯りの見える席','白い岩のアーチ','落ち葉の木陰','一本松と夕焼け',
     '雪峰を望む席','虹の特等席','渦を見下ろす席','星明かりの遺跡'];
   const skies=[[0,0,0],[3,3,3],[1,1,0],[2,0,1],[2,2,0],[3,1,0],[0,1,0],[1,2,0],[1,3,0]];
   lakeSpecies.filter(f=>f?.rare).forEach(({habitat},i)=>{
     const [season,time,weather]=skies[i];
     const layout={seat:['rug','cushion','basket'][i%3],
       slots:[i%2?'book':'shell',i%2?'lamp':'yarn','tea','flowers']};
     if(i===6)layout.seat='basket';
     campPlaces.save(null,{habitat,name:titles[i],season,time,weather,layout});
   });
 }
 return {travel,finish,revisit,draw,lookAt,sample,nearby,leave,root:pier.root,
   get guard(){return guard;},get focus(){return focus;}};
};
