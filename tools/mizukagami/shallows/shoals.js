'use strict';
// Fish live in lake coordinates. A marked run is also a tested cast ray.
// Camera rotation, the UI and cat tracking all refer to that same position.
window.createFishingShoals=function(scene,kit,world,boat,stroll,calendar,cat){
 const {PI,cos,sin,abs,atan2,hypot,min,max}=Math;
 const $=id=>document.getElementById(id),models=createShoalModels(scene,kit);
 const zones=createCastSpots(world),panel=$('shoalFinder'),tags=[$('school'),$('solitary')];
 const paths=panel.querySelectorAll('path'),rings=panel.querySelectorAll('.swimRing');
 const face=new THREE.Vector3(),probe=new THREE.Vector3(),clamp=(v,a,b)=>max(a,min(v,b));
 // Number, speed, lateral reach and depth of each run, in map order.
 const runs=[[7,.74,.39,.33],[11,.87,.39,.27],[9,.73,.55,.29],
   [6,.62,.42,.38],[8,1.26,.34,.35],[10,.84,.51,.42],
   [7,1.14,.42,.32],[6,.95,.48,.43],[6,.57,.49,.32]];
 let groups=[],chosen=null,site=null,lastLook=null,player=null,gaze=null,watch=0;
 let lastKey='',lastWidth=0,lastHeight=0,anchors=null;
 let day=-1,discovery=0;
 function populate(p){
   if(site===p&&day===calendar.shoalKey())return;
   site=p;day=calendar.shoalKey();
   if(!p){groups=[];return;}
   const view=calendar.forecast(p.habitat);
   discovery=view.visiting?3.2:0;
   const [n,pace,wide,deep]=runs[view.region];
   groups=view.ids.map((id,i)=>{
     const f=lakeSpecies[id];
     const count=i?1:f.rare?5:clamp(Math.round(n*view.abundance),4,14);
     const run=[i?n:count,pace*view.pace,wide,deep];
     return {species:id,ray:p.rays[i],run,count,depth:view.depth,fish:[],pool:Array.from({length:count},()=>({}))};
   });
 }
 function refresh(){
   if(site&&day!==calendar.shoalKey()){
     if(player?.active&&player.stage==='ready'){
       const locked=chosen?.species;
       ready(site);
       chosen=groups.find(g=>g.species===locked)??null;
     }else if(!player?.active||!chosen&&(player.stage==='catch'||player.stage==='miss'))populate(site);
   }
 }
 function ready(p,actor=player){
   player=actor;
   lastLook=null;chosen=null;populate(p);
   tags.forEach((el,i)=>{
     const species=lakeSpecies[groups[i].species];
     el.classList.toggle('rare',!!species.rare);
     rings[i].classList.toggle('rare',!!species.rare);
     el.querySelector('span').textContent=(species.rare?'希少':species.migrant?'回遊':'')+(i?'魚影':'魚群');
     el.querySelector('b').textContent=species.name;
     el.setAttribute('aria-label',species.name+'を狙う');
     el.style.setProperty('--fin',species.accent);
   });
   lastKey='';
 }
 function reset(){
   chosen=null;panel.hidden=true;gaze=null;watch=0;lastKey='';
 }
 function select(index){
   if(!player?.active||player.legend||player.stage!=='ready'||!groups[index])return false;
   if(calendar.special){calendar.show(2);return false;}
   chosen=chosen===groups[index]?null:groups[index];
   // Recenter a manually panned view so both runs remain in sight.
   if(chosen){player.yaw=site.yaw;player.zoom=1;}
   caption();
   return true;
 }
 tags.forEach((el,i)=>{el.onclick=rings[i].onclick=()=>select(i);});
 function caption(){
   const key=(chosen?.species??'free')+'-'+(calendar.special??calendar.bait);
   if(lastKey===key)return;
   lastKey=key;
   for(let i=0;i<2;i++){
     const on=groups[i]===chosen;
     tags[i].setAttribute('aria-pressed',on);
     rings[i].classList.toggle('locked',on);
     paths[i].classList.toggle('locked',on);
   }
   const f=lakeSpecies[chosen?.species],guest=groups.find(g=>lakeSpecies[g.species].rare);

   const favorite=f&&lakeFishery.preferred(f.id)===calendar.bait;
   $('castText').textContent=
      calendar.special?lakeCycle.specialBaits[calendar.special]+'　·　次の一投だけ使う':
      f?f.name+'を狙う　·　'+(favorite?'好物の餌':'もう一度選ぶと解除'):
      guest?'金色の輪に希少魚　·　魚名を選んで狙う':'魚影を選んで狙う　·　ドラッグで自由に投げる';
   $('cast').querySelector('span').textContent=chosen?'ここに投げる':'投げる';
   $('aimReticle').hidden=!!chosen;
 }
 function aim(camera){
   const w=innerWidth,h=innerHeight,compact=w<630||h<470;
   // Cache measurements. Only transform the labels as the boat bobs.
   if(panel.hidden||w!==lastWidth||h!==lastHeight||!lastKey){
     panel.hidden=false;lastWidth=w;lastHeight=h;anchors=null;
     for(const el of tags)el.pad=el.offsetWidth*.5+7;
   }
   caption();
   // Keep the ring and its leader behind the companion. The labels remain
   // selectable and the cast still goes to the exact same spot on the lake.
   let cx=0,cy=0,radius=0;
   if(cat?.root.visible){
     cat.head.getWorldPosition(face);
     const depth=-face.applyMatrix4(camera.matrixWorldInverse).z;
     if(depth>.1){
       radius=(.079+.012*cat.form)*camera.projectionMatrix.elements[5]*h/depth;
       face.applyMatrix4(camera.projectionMatrix);
       cx=(1+face.x)*w*.5;cy=(1-face.y)*h*.5;
     }
   }
   const dots=groups.map(({ray},i)=>{
     probe.set(ray.x,-.14,ray.z).project(camera);
     const x=(1+probe.x)*.5*w,y=(1-probe.y)*.5*h;
     const outside=probe.z>1||x<10||x>w-10||y<25||y>h-72;
     const pad=tags[i].pad;
     const ceiling=radius&&abs(x-cx)<pad+radius?cy-radius-23:h*.63;
     return {x,y,outside,pad,
       tx:clamp(outside?w*(i?.72:.28):x,pad,w-pad),
       ty:clamp(outside?h*.44:y-(compact?67:76),min(110,.30*h),min(h*.63,ceiling))};
   });
   const [a,b]=dots;
   const gap=a.pad+b.pad;
   if(abs(a.tx-b.tx)<gap&&abs(a.ty-b.ty)<49){
     if(gap*2>w){a.ty-=25;b.ty+=25;}
     else{
       const mid=clamp((a.tx+b.tx)*.5,gap,w-gap);
       a.tx=mid-gap*.5;b.tx=mid+gap*.5;
     }
   }
   // Keep touch targets steady while the boat rocks. The fine leader and
   // the water ring still track the actual centre of the moving fish.
   if(!anchors||dots.some((d,i)=>hypot(anchors[i].tx-d.tx,anchors[i].ty-d.ty)>16)){
     anchors=dots.map(({tx,ty})=>({tx,ty}));
   }
   dots.forEach(({outside},i)=>{
     const {tx,ty}=anchors[i];
     const fish=groups[i].fish;
     probe.set(0,0,0);
     for(const f of fish)probe.add(f);
     probe.divideScalar(fish.length).project(camera);
     const x=(1+probe.x)*.5*w,y=(1-probe.y)*.5*h;
     tags[i].style.left=tx+'px';tags[i].style.top=ty+'px';
     const covered=outside||radius>0&&hypot(x-cx,y-cy)<radius+30;
     rings[i].hidden=covered;
     paths[i].setAttribute('d',covered?'':'M'+tx+' '+(ty+14)+' L'+x+' '+(y-11));
     rings[i].style.left=x+'px';rings[i].style.top=y+'px';
   });
 }
 // In free observation only, the two runs part for the dragon. The bow
 // wave reaches the school first. A selected cast always keeps its lane.
 function partForDragon(g,t){
   const head=scene.userData.serpent;
   if(player.active||!site.dragon||!head?.power)return;
   const ahead=g.ray.x-head.x;
   const fade=clamp((5.8-ahead)/4,0,1)*clamp((7.9-abs(g.ray.z-head.z))/4,0,1);
   const surge=fade*fade*(3.-2.*fade)*head.power;
   if(surge<.001)return;
   const side=g===groups[0]?-1:1;
   let i=0;
   for(const f of g.fish){
     const a=surge*(.96+.04*cos(i++*1.61+t*3.7));
     f.x+=side*2.25*a;
     f.z+=a*(g.ray.z>head.z?1.16:-1.16);
     f.y-=a*.37;
     f.heading+=atan2(sin(side*2.-f.heading),cos(side*2.-f.heading))*a*.8;
     f.power+=.28*a;f.stroke+=a*2.83;
   }
 }
 function swim(g,t,removeLeader){
   const [count,pace,wide,deep]=g.run,fish=lakeSpecies[g.species],a=g.ray.yaw;
   const ca=cos(a),sa=sin(a),school=fish.school;
   const current=site.strait||site.rapids;
   const round=site.eddy;
   const course=(t*pace+fish.id*.83)*(school?1:.86);
   const tight=site.beach?.74:1;
   g.fish.length=0;
   for(let i=removeLeader?1:0;i<g.count;i++){
     const f=g.pool[i];
     // Golden-angle offsets form staggered ranks without storing neighbours.
     // A surge passes through the shoal from its centre to the outer fish.
     const seed=i*2.399963+fish.id*.73;
     const rank=school?Math.sqrt(i/max(1,count-1)):0;
     const surge=course*2.6-rank*.96;
     const phase=course-.32*rank+.085*sin(surge)+.064*sin(seed+course);
     let u,v,dir,steer,speed;
     if(round){
       const turn=phase+i*2*PI/count;
       const radius=school?.52+.078*sin(seed):.46;
       u=radius*sin(turn);v=radius*cos(turn);
       dir=turn+PI*.5;steer=.68;speed=radius;
     }else if(current&&school){
       // Hold station upstream. Turn into the flow, with a stronger correction
       // below the falls than in the narrow channel.
       const weave=site.rapids?.95:.24,angle=phase*(site.rapids?1.6:1);
       u=rank*.54*cos(seed)+.13*sin(phase*1.47);
       v=rank*.37*sin(seed)+.16*cos(phase*1.82);
       dir=weave*sin(angle)+.08*sin(3*t+i);
       steer=weave*cos(angle);speed=.43+.14*cos(surge);
     }else{
       const w=school?wide*.73:.42,h=school?deep*.82:.32;
       const du=w*cos(phase),dv=school?-h*sin(phase):2*h*cos(2*phase);
       const ddu=-w*sin(phase),ddv=school?-h*cos(phase):-4*h*sin(2*phase);
       const spread=rank*(.425+.033*cos(surge));
       u=w*sin(phase)+spread*cos(seed);
       v=(school?h*cos(phase):h*sin(2*phase))+spread*tight*sin(seed);
       dir=atan2(du,dv);speed=hypot(du,dv);
       // Signed heading rate stays continuous at the +/-pi seam of the
       // figure eight. Reduce the roll where the fish coasts straight.
       steer=clamp((dv*ddu-du*ddv)*pace/(.072+speed*speed),-1,1);
     }
     // The cast probes reserve a disc of radius .78 m, including on a
     // narrow bank. Ease the outside ranks inward near that boundary.
     const radius=hypot(u,v);
     if(radius>.69){
       const d=radius-.69,shrink=(.69+.089*d/(d+.089))/radius;
       u*=shrink;v*=shrink;
     }
     const dive=phase*2+i*1.8;
     f.x=g.ray.x+ca*u+sa*v;f.z=g.ray.z+sa*u-ca*v;
     f.heading=a+dir+.025*sin(seed+phase*3);
     f.length=lakeProgress.nearLength(fish.hi*.01*(school?1.16+.15*sin(i*2.4):1.08));
     f.y=(school?-.135:-.194)-g.depth-.026*sin(dive);
     // Derive the phase from time and identity, not the current instance
     // index. Neighbours keep their stroke as the leader leaves for the bait.
     const tempo=(4.05+2.33/(.31+f.length))*(.78+.27*pace+.036*cos(seed));
     f.stroke=t*tempo+seed+.57*sin(surge)+.23*sin(phase*3+seed);
     f.power=clamp(.61+.44*speed+.14*cos(surge)+.13*abs(steer),.48,1.14);
     f.steer=steer;
     f.pitch=-.032*cos(dive)/(.12+speed);
     const shape=lakeFishProfiles[fish.id];
     if(shape){
       // Keep dorsal tips and long upper tail lobes below the interface
       // as the fish banks. The final approach to the bait overrides this.
       const reach=max(shape[0]+shape[5],shape[7]*(fish.id===31||fish.id===48?1.46:1)+.035);
       f.y=min(f.y,-reach*f.length-.015);
     }
     g.fish.push(f);
   }
 }
 function update(t,dt,night,quality,camera,line,preview,look){
   player=line;refresh();
   if(!line.active){
     if(!preview){lastLook=null;populate(null);}
     else if(!lastLook||hypot(boat.x-lastLook.x,boat.z-lastLook.z)>.68||
       abs(atan2(sin(look-lastLook.a),cos(look-lastLook.a)))>.61||world.area(boat.x,boat.z)!==lastLook.area){
       lastLook={x:boat.x,z:boat.z,a:look,area:world.area(boat.x,boat.z)};
       populate(zones.find(boat,stroll,look));
     }
   }
   const finding=line.active&&!line.legend&&line.stage==='ready';
   // During the wait one member peels away from the formation. Its mouth
   // meets the hook at the same position and scale used by the fight rig.
   const approaching=line.stage==='wait'||line.stage==='bite';
   const hooked=line.active&&!finding&&!approaching&&line.stage!=='casting';
   for(const g of groups){swim(g,t,hooked&&chosen===g);partForDragon(g,t);}
   if(chosen&&!approaching)chosen.takeOff=null;
   if(approaching&&chosen){
     const leader=chosen.fish[0],a=line.yaw+.22*sin(t*5);
     const v=line.stage==='bite'?1:line.phase;
     const blend=v*v*(3-2*v),reach=line.fishLength*.46;
     const x=line.target.x-reach*cos(a),z=line.target.z-reach*sin(a);
     // Choose one side of the turn on departure. Recomputing the shortest
     // arc every frame flips the nose when the school crosses the +/-pi seam.
     const forward=line.yaw+PI*.5;
     if(v<.34||chosen.takeOff==null){
       const offset=leader.heading-forward;
       chosen.takeOff=atan2(sin(offset),cos(offset));
     }
     const u=clamp((v-.34)/.54,0,1),aim=u*u*(3-2*u);
     leader.heading=forward+chosen.takeOff*(1-aim)+(a-line.yaw)*aim;
     leader.steer*=1-blend;
     leader.pitch*=1-blend;
     leader.power+=((.69+.32*sin(v*PI))-leader.power)*blend;
     leader.length+=(line.fishLength-leader.length)*blend;
     leader.x+=(x-leader.x)*blend;leader.z+=(z-leader.z)*blend;
     leader.y+=(-.108+.024*cos(t*7)-leader.y)*blend;
   }
   if(finding)aim(camera);
   else{panel.hidden=true;lastKey='';}
   models.update(t,night,quality,groups);
   // A short look from the kitten cues a rare visitor. Give control back
   // to petting, gestures and ordinary glances after the first few seconds.
   if(!calendar.open)discovery=max(0,discovery-dt);
   const cue=finding&&discovery>0&&groups.find(g=>lakeSpecies[g.species].rare);
   const follow=chosen&&!line.legend&&line.active&&(finding||line.stage==='wait'&&!line.quiet);
   const tracked=follow?chosen:cue;
   watch+=((follow?1:cue?min(1,discovery):0)-watch)*(1-Math.exp(-dt*4));
   gaze=tracked?{point:tracked.fish[0],weight:watch}:null;
 }
 return {root:models.root,update,ready,reset,select,zones,refresh,caption,calendar,get gaze(){return gaze;},get groups(){return groups;},
   get lock(){return chosen?.species;},get ray(){return chosen?.ray;}};
};
