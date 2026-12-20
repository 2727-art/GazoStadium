'use strict';
// Keep the real boat and the same walking party all the way to the seat.
// Only the final cut to the resting camera borrows the scene.
window.createPlaceJourney=function({scene,kit,pilot,stroll:s,visit,settings,view,notify,release,state,landings}){
 const {sin,cos,min,max,exp,hypot,atan2}=Math;
 const $=id=>document.getElementById(id),panel=$('journey'),pause=$('routePause');
 const boat=pilot.boat,lakeRoute=createWaterRoute(lakeWorld,pilot),trail=createPlaceTrail(scene,kit,s);
 let water=lakeRoute;
 const distance=(a,b)=>hypot(b.x-a.x,b.z-a.z),diff=a=>atan2(sin(a),cos(a));
 const steps={
   exit:['door','小屋を出る'],board:['walk','船へ戻る'],boarding:['sail','乗船中'],
   sail:['sail','自動航行'],landing:['walk','上陸中'],walk:['paw','徒歩案内'],
   ahead:['paw','猫が先に到着'],ready:['paw','到着']
 };
 let site=null,step='',paused=false,gaze=true,elapsed=0,still=0,points=[],remaining=0,waitAt,seat,timeout;
 const lead={x:0,z:0};
 function phase(name){
   step=name;elapsed=0;still=0;points=[];remaining=0;
   panel.dataset.step=name;
   panel.querySelector('.tripMark use').setAttribute('href','#i-'+steps[name][0]);
   $('routeStep').textContent=steps[name][1];
   $('routeRange').textContent='';
   pause.disabled=['boarding','landing','ready'].includes(step);
 }
 function freeze(on){
   paused=on;
   if(on){s.hero.speed=0;s.cat.speed=0;boat.speed=boat.turn=0;}
   pause.setAttribute('aria-label',on?'再開':'一時停止');pause.title=(on?'再開':'一時停止')+'（スペース）';
   pause.querySelector('path').setAttribute('d',on?'M7 4l12 8-12 8z':'M8 5v14M16 5v14');
   panel.classList.toggle('stopped',on);
   $('routeStep').textContent=on?'案内を一時停止中':steps[step][1];
 }
 function toggle(){if(site&&!pause.disabled)freeze(!paused);}
 function end(){
   if(!site)return;
   panel.hidden=true;$('places').disabled=false;document.body.classList.remove('enRoute','clean');
   release();water.stop();s.stop();s.lead(null);visit.clear();trail.clear();
   water=lakeRoute;site=null;points=[];step='';paused=false;
 }
 function cancel(message='案内を終了しました'){
   if(!site)return;
   end();if(message)notify(message);
 }
 function blocked(){cancel('道が見つかりませんでした。別の位置からお試しください。');}
 function sail(){
   phase('sail');
   if(site.kind==='camp')water=landings.water(site,pilot);
   if(!water.plan(site.mooring)){blocked();return;}
   remaining=water.remaining;timeout=30+remaining*3;
   if(site.reach){
     state.portrait=false;state.fovZoom=1;state.yaw=0;
     state.pitch=-.12;
     if(!state.fp){state.zoom=1;view(true);}
   }else if(site.kind==='camp'){
     state.yaw=0;state.portrait=false;state.fovZoom=1;state.pitch=-.14;
     state.mapPitch=.83;state.zoom=1.28;
     if(!state.fp)view(true);
   }else if(!state.fp){
     state.zoom=max(1.52,state.zoom);
   }else{
     state.portrait=false;state.pitch=-.136;state.yaw=0;state.fovZoom=1;
   }
 }
 function walk(){
   const area=s.spot.area;
   if(area.id!==site.region)return blocked();
   if(site.kind==='camp'){
     s.spot.camp=site;
     seat=site.seat;waitAt=site.target;
     return followSeat();
   }
   const target=area.nearest(site.x,site.z,.48);
   if(!target)return blocked();
   const a=site.turn,chair=site.items.bench||site.items.rug;
   const x=site.cx+(chair.x+.27)*cos(a)+(chair.z+.03)*sin(a);
   const z=site.cz-(chair.x+.27)*sin(a)+(chair.z+.03)*cos(a);
   seat=area.nearest(x,z,1.58)||target;
   waitAt=target;
   // Keep the registered foot position. Give the cat a spot just beyond it.
   if(distance(seat,target)<.57){
     const approach=atan2(target.z-s.hero.z,target.x-s.hero.x);
     for(const off of [0,.72,-.72,1.53,-1.53,2.31,-2.31,Math.PI]){
       const b=area.nearest(target.x+.69*cos(approach+off),target.z+.69*sin(approach+off),.23);
       if(b&&distance(b,target)>.5&&area.clear(target,b)){seat=b;break;}
     }
   }
   followSeat();
 }
 function followSeat(){
   phase('walk');
   s.walkTo(waitAt.x,waitAt.z);
   if(!s.goal)return blocked();
   lead.x=seat.x;lead.z=seat.z;
   s.lead(lead);
   s.pitch=site.kind==='camp'?.35:.49;s.zoom=1.06;gaze=true;
   guide(0);
 }
 function outside(){
   if(site.kind!=='boat'&&s.spot.area.id===site.region)walk();
   else{
     phase('board');s.action();
     if(!s.returning)return blocked();
   }
 }
 function start(place){
   if(site)return;
   site=place;gaze=true;release();
   $('notice').classList.remove('show');
   $('routeName').textContent=site.name;
   document.body.classList.remove('clean');document.body.classList.add('enRoute');
   panel.hidden=false;$('places').disabled=!place.reach;
   if(visit.inside){phase('exit');visit.approach('exit');}
   else if(s.mode==='walk')outside();
   else sail();
   if(site)freeze(false);
 }
 function guide(dt){
   let a=s.hero,total=0,look=null;
   for(const b of s.course){
     const d=distance(a,b);
     if(!look&&total+d>1.85){
       const f=(1.85-total)/d;
       look={x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f};
     }
     total+=d;a=b;
   }
   points=s.course;remaining=total;
   if(s.leading){
     const target=site.kind==='camp'?seat:total>2.19&&look?look:seat;
     lead.x=target.x;lead.z=target.z;
   }
   if(gaze&&points.length&&remaining>.4&&!settings.calm){
     const b=look||a,angle=atan2(b.x-s.hero.x,s.hero.z-b.z);
     // Look across the aisle so the cat on the left clears the angler's silhouette.
     const offset=site.kind==='camp'?.41:.49;
     s.yaw+=diff(angle+offset-s.yaw)*(1-exp(-dt*2.9));
   }
 }
 function advance(t,dt){
   if(paused||!site||step==='ready')return;
   elapsed+=dt;
   if(elapsed>(step==='sail'?timeout:75))return blocked();
   if(step==='sail'){
     const there=still>0||water.update(dt);
     points=water.points;remaining=water.remaining;
     if(site.reach&&gaze&&(site.mooring.z< -41.5||site.cove||site.beach||site.strait||site.blue)){
       const approach=max(0,min(1,(15-remaining)/14));
       state.pitch=-.12+(site.eddy?-.058:site.blue?.068:site.strait?.054:site.hollow?.015:site.beach?-.016:site.cove?.047:site.dragon?.075:.108)*approach*approach*(3-2*approach);
       if(site.dragon&&state.fp&&!settings.calm){
         // Lead the turn just enough to reveal the gates before stopping.
         const reveal=max(0,min(1,(boat.x-7)/17));
         const bearing=atan2(24-boat.x,boat.z+80);
         state.yaw=diff(bearing-boat.heading)*reveal*reveal*(3-2*reveal);
       }
     }
     if(there){
       pilot.stop();points=[];remaining=0;
       still+=dt;
       if(still<.52)return;
       if(site.kind==='boat'){phase('ready');return;}
       const p=site.kind==='camp'?landings.landing(site):s.where(true);
       if(!p||p.area.id!==site.region)return blocked();
       if(site.kind==='camp')p.camp=site;
       phase('landing');if(!s.land(p))return blocked();
     }
     return;
   }
   visit.tick(t,dt,0,0,settings);
   if(step==='exit'){
     if(!visit.inside&&!visit.transition&&!s.goal)outside();
     return;
   }
   if(step==='board'||step==='boarding'){
     if(s.mode==='boat'){sail();return;}
     if(s.mode==='boarding'){if(step!=='boarding')phase('boarding');}
     else guide(dt);
     return;
   }
   if(step==='landing'){
     if(s.mode==='walk')walk();
     return;
   }
   if(step==='walk'||step==='ahead'){
     guide(dt);
     if(!s.goal&&distance(s.hero,waitAt)>.24)return blocked();
     if(step==='walk'&&(site.kind==='camp'||remaining<2.2)&&distance(s.cat,seat)<.13)phase('ahead');
     if(!s.goal&&step==='ahead'){
       still+=dt;
       const a=atan2(s.cat.x-s.hero.x,s.hero.z-s.cat.z);
       s.hero.heading+=diff(a-s.hero.heading)*(1-exp(-dt*6));
       if(still>(site.kind==='camp'&&!settings.calm?1.72:.78))phase('ready');
     }
   }
 }
 function draw(t,night){
   if(!site)return;
   const walk=step==='walk'||step==='ahead'||step==='board';
   if(points.length&&(walk||step==='sail')&&(!site.reach||!state.fp))trail.draw(t,walk?s.hero:boat,points,walk?'walk':'sail',night,settings.calm);
   else trail.clear();
   const label=remaining>.12?'残り '+Math.ceil(remaining)+' m':'';
   if($('routeRange').textContent!==label)$('routeRange').textContent=label;
   const on=s.mode==='walk'||s.mode==='boat';
   $('routeView').disabled=!on||!!visit.transition;
   const icon=s.mode==='boat'?state.fp?'map':'eye':s.close?'map':'eye';
   const mark=$('routeView').querySelector('use');
   if(mark.getAttribute('href')!=='#i-'+icon)mark.setAttribute('href','#i-'+icon);
 }
 function finish(){
   if(step!=='ready')return null;
   const result=site;end();return result;
 }
 pause.onclick=toggle;$('routeStop').onclick=()=>cancel();
 $('routeView').onclick=()=>view(s.mode==='walk'?!s.close:!state.fp);
 return {start,cancel,advance,draw,finish,toggle,look:()=>gaze=false,
   get pierVisible(){return site?.kind==='camp'&&step==='sail'&&water.visible!==false;},
   get framing(){return !!(gaze&&s.close&&!settings.calm);},
   get active(){return !!site;},get step(){return step;},get paused(){return paused;},get remaining(){return water.remaining;},get seconds(){return water.seconds;},get points(){return points;},get site(){return site;}};
};
