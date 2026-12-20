'use strict';
window.createStroll=function(scene,kit,pilot,notify,onChange) {
 const T=THREE,{PI,sin,cos,hypot,atan2,min,max,exp,abs}=Math;
 const clamp=(v,a=0,b=1)=>min(b,max(a,v)),smooth=v=>v*v*(3-2*v);
 const angle=a=>atan2(sin(a),cos(a)),lerp=(a,b,f)=>a+(b-a)*f;
 const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z);
 const paths=makePaths(lakeWorld),boat=pilot.boat;
 const traveler=createWalker(kit),kitten=createWalkingKitten(kit);
 // Only cut foreground surfaces in the main view. The mirror camera and
 // shadows retain whole trees and buildings. Shared screen-space noise keeps
 // dense layers of overlapping leaves from accumulating into a solid patch.
 const sight={value:new T.Vector4()},treated=new Set();
 for(const name of ['灯りの浅瀬・南岸','湖岸・山林・一本松','松の枝葉','Shore • orchard','Shore • meadow']){
   scene.getObjectByName(name)?.traverse(obj=>{
     const m=obj.material;
     if(!obj.isMesh||!m||m.transparent||treated.has(m))return;
     treated.add(m);
     const previous=m.onBeforeCompile,key=m.customProgramCacheKey();
     m.customProgramCacheKey=()=>key+'-shore';
     m.onBeforeCompile=function(shader,renderer){
       previous.call(this,shader,renderer);
       shader.uniforms.shoreView=sight;
       shader.vertexShader='varying vec3 vShore;\n'+shader.vertexShader.replace('#include <project_vertex>',
         '#include <project_vertex>\n vShore=mvPosition.xyz;');
       shader.fragmentShader='varying vec3 vShore; uniform vec4 shoreView;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
         #include <clipping_planes_fragment>
         if(shoreView.w>0. && cameraPosition.y>0. && vShore.z > -shoreView.x){
           float rise=dot(viewMatrix[1].xyz,vShore)+cameraPosition.y-shoreView.y;
           float gap=vShore.z+shoreView.x;
           float obscures=smoothstep(.43,.67,rise)*smoothstep(.04,.52,gap);
           float scale=mix(1.,max(.33,-vShore.z/shoreView.x),shoreView.z);
           float radius=length(vShore.xy*vec2(1.09,1.))/scale;
           float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
           if(noise<shoreView.w*(1.-smoothstep(.91,1.44,radius))*obscures)discard;
         }
       `);
     };
   });
 }
 function aim(dt,zoom){
   const c=smooth(s.near),a=frame;
   // If the camera would enter a house, climb over its eaves.
   let lift=0;
   const behindX=-sin(s.yaw),behindZ=cos(s.yaw);
   for(let i=.2;i<=4.9/zoom;i+=.26){
     const x=a.x+behindX*i,z=a.z+behindZ*i;
     for(const [l,r,n,b] of paths.houses){
       const d=max(l-x,x-r,n-z,z-b,0);
       lift=max(lift,clamp((.48-d)*1.65)*clamp((4.86/zoom-i)/1.9));
     }
   }
   s.raise+=(lift-s.raise)*(1-exp(-dt*8));
   const pitch=max(s.pitch,s.raise*1.22);
   const dist=(24*(1-c)+4.84*c)/zoom;
   sight.value.set(dist,a.y,c,smooth(clamp((s.mix-.54)/.46)));
   return {dist,slope:1.04*(1-c)+pitch*c};
 }
 const ramp=new T.Group();ramp.name='渡し板';
 const brass=new T.MeshStandardMaterial({color:0xbd8f4e,metalness:.41,roughness:.65});
 const dark=kit.wood(0x613719);
 function beam(material,x,y,z,w,h,d){
   const m=new T.Mesh(new T.BoxGeometry(w,h,d),material);
   m.position.set(x,y,z);ramp.add(m);
 }
 for(let i=0;i<4;i++)beam(kit.wood(i%2?0xb77540:0xc78b50),i*.166-.249,0,0,.16,.055,1);
 for(const s of [-1,1]){
   beam(dark,s*.308,.035,0,.041,.048,1);
   beam(dark,0,-.039,s*.425,.673,.06,.076);
   for(let i=0;i<4;i++)beam(brass,i*.166-.249,.03,s*.425,.022,.01,.023);
 }
 kit.batch(ramp);
 const h=traveler.root,k=kitten.root;
 const trail={idle:0,room:false};
 scene.add(h,k,ramp);
 function shadow(size){
   const m=new T.Mesh(new T.PlaneGeometry(size,size),new T.MeshBasicMaterial({color:0x100e0f,map:kit.halo,transparent:true,depthWrite:false,opacity:.78,polygonOffset:true,polygonOffsetFactor:-1}));
   m.rotation.x=-PI/2;scene.add(m);return m;
 }
 const humanShadow=shadow(1.82),catShadow=shadow(1.08);
 function person(){return {x:0,y:0,z:0,heading:0,speed:0,jump:0};}
 const hero=person(),cat=person();
 // The normal zoom range frames the angler. At rest, only the extra
 // close range brings the lens down to the companion's eye level.
 const frame={x:0,y:0,z:0,zoom:1,nearCat:0,weight:0,
   lens(aspect){
     // Leave room for whiskers and the raised tail on a portrait phone.
     return this.zoom/(1+this.weight*clamp((.86-aspect)*3)*(.17+.085*kitten.form));
   }
 };
 function framePair(dt,calm){
   const canRest=s.mode==='walk'&&s.close&&!s.returning&&!s.leading&&!s.goal&&!s.catTarget&&idle>.28&&distance(hero,cat)<1.25;
   const extra=canRest?clamp((s.zoom-1.72)/2.28):0;
   frame.nearCat+=(extra-frame.nearCat)*(calm?1:1-exp(-dt*8));
   frame.zoom=min(1.72,s.zoom)+frame.nearCat*2.28;
   const amount=smooth(clamp(frame.nearCat*1.35));
   frame.x=lerp(hero.x,cat.x,amount);
   frame.y=lerp(hero.y,cat.y-.545+.043*kitten.form,amount);
   frame.z=lerp(hero.z,cat.z,amount);
   frame.weight=amount;
 }
 const s={frame,mode:'boat',mix:0,close:true,near:1,yaw:0,pitch:.355,zoom:1,hero,cat,paths,
   spot:null,returning:false,goal:null,hideRower:false,hideCat:false,raise:0};
 Object.defineProperty(s,'course',{get:()=>course});
 let course=[],chase=[],replan=0,depart=null,phase=0,cache=null,timer=0,idle=0;
 function stop(){
   s.goal=null;course=[];hero.speed=0;s.returning=false;
 }
 function lead(point){
   s.leading=!!point;s.catTarget=point;chase=[];replan=0;idle=0;
 }
 function reset(){
   lead(null);
   if(s.room)relocate(scene,null,[-4,2],[-3.5,2],0);
   sight.value.w=0;stop();s.mode='boat';s.mix=phase=0;s.spot=cache=null;s.hideRower=s.hideCat=false;
   h.visible=k.visible=ramp.visible=humanShadow.visible=catShadow.visible=false;k.rotation.x=0;
   timer=0;chase=[];idle=trail.idle=0;framePair(0,true);
 }
 function where(force=false){
   if(s.mode!=='boat')return s.spot;
   if(force||!cache||distance(boat,cache)>.045||abs(boat.heading-cache.heading)>.055){
     cache={x:boat.x,z:boat.z,heading:boat.heading,spot:paths.find(boat)};
   }
   return cache.spot;
 }
 function direction(x,z){return atan2(x,-z);}
 function face(body,heading,dt){
   body.heading+=angle(heading-body.heading)*(1-exp(-dt*16));
 }
 function locate(body,point){
   body.x=point.x;body.z=point.z;body.y=point.y??paths.height(body.x,body.z);
 }
 function placeRamp(p){
   const edge=min(p.d-.32,p.edge*.92);
   const x=boat.x+edge*p.dx,z=boat.z+edge*p.dz;
   const y=.414+max(0,edge-.6)*.105;
   const d=p.d-edge,dy=p.p.y-y;
   ramp.position.set(x+d*p.dx*.5,(y+p.p.y)*.5+.045,z+d*p.dz*.5);
   ramp.rotation.set(atan2(dy,d),-direction(p.dx,p.dz),0,'YXZ');
   ramp.scale.z=hypot(d,dy)+.16;
 }
 function land(spot=where(true)){
   if(s.mode!=='boat')return false;
   if(!spot){notify('桟橋・南の湖岸・小島に船を寄せてください');return false;}
   pilot.stop();stop();
   s.spot=spot;s.mode='landing';s.close=true;s.near=1;s.pitch=.355;s.zoom=1;
   s.yaw=spot.heading;phase=0;s.raise=0;timer=0;
   const {p,end}=spot;
   // Keep room for both feet and paws on the smallest landing strips.
   const rest=p;
   if(distance(p,end)<.52){
     for(let i=0;i<12;i++){
       const a=i*PI/6;
       const q=spot.area.nearest(p.x+.69*sin(a),p.z+.69*cos(a),.25);
       if(q&&spot.area.clear(p,q)&&distance(q,p)>.48){spot.end=q;break;}
     }
   }
   depart={hero:spot.end,cat:rest};
   locate(hero,{x:boat.x,z:boat.z,y:.44});hero.heading=s.yaw;
   locate(cat,rest);cat.heading=spot.heading;cat.speed=0;
   placeRamp(spot);onChange();return true;
 }
 // Start a direct camp visit on foot with the same ramp and boarding
 // endpoints as a full voyage to this seat.
 function startAtCamp(spot,site){
   spot.camp=site;
   land(spot);crossing(1,true);
   relocate(scene,null,[site.target.x,site.target.z],[site.seat.x,site.seat.z],spot.heading+PI);
 }
 const areaNow=()=>s.room||s.spot.area;
 const floorAt=(x,z)=>s.room?0:s.spot?.area.height?.(x,z)??paths.height(x,z);
 // Keep the original mooring and traversal state when moving between scenes.
 function relocate(parent,area,player,companion,heading){
   stop();idle=trail.idle=0;replan=0;chase=[];
   s.room=area;s.catTarget=null;
   parent.add(h,k,humanShadow,catShadow);
   for(const [body,point,mesh] of [[hero,player,h],[cat,companion,k]]){
     Object.assign(body,{x:point[0],z:point[1],heading,speed:0,jump:0});
     body.y=floorAt(body.x,body.z);
     mesh.position.set(body.x,body.y,body.z);
     mesh.rotation.set(0,-heading,0,'YXZ');
   }
   sight.value.w=0;
   s.close=true;s.near=1;s.yaw=heading;s.raise=0;s.pitch=.355;s.zoom=1;framePair(0,true);
 }
 function poseCat(x,y,z,heading,jump,t,light,dt=0,speed=0){
   k.position.set(x,y,z);k.rotation.set(0,-heading,0,'YXZ');
   kitten.update(t,dt,speed,jump,light?1:2);
 }
 function walkTo(x,z,back=false){
   if(s.mode!=='walk')return;
   const area=areaNow();
   const target=back?s.spot.p:area.nearest(x,z,.68);
   const waypoints=area.route(hero,target);
   if(!waypoints.length){notify('歩ける場所を選んでください');return;}
   stop();course=waypoints;s.goal=target;s.returning=back;
 }
 function action(){
   if(s.room)return;
   if(s.mode==='boat')return land();
   if(s.mode!=='walk')return;
   if(s.returning){stop();return;}
   walkTo(0,0,true);
 }
 function step(body,dx,dz){
   const area=areaNow();
   const x=body.x+dx,z=body.z+dz;
   if(area.clear(body,{x,z})){body.x=x;body.z=z;}
   else if(abs(dx)>abs(dz)&&area.valid(x,body.z))body.x=x;
   else if(area.valid(body.x,z))body.z=z;
   else if(area.valid(x,body.z))body.x=x;
 }
 function follow(body,path,d){
   while(path.length&&d>0){
     const pt=path[0],dist=distance(pt,body);
     if(dist<=d){body.x=pt.x;body.z=pt.z;d-=dist;path.shift();}
     else {body.x+=(pt.x-body.x)*d/dist;body.z+=(pt.z-body.z)*d/dist;break;}
   }
 }
 function walk(dt,right,forward){
   const x=hero.x,z=hero.z;
   const magnitude=hypot(right,forward);
   const speed=s.leading?(areaNow().id?1.04:1.55):s.room?1.88:areaNow().id?1.59:2.42;
   if(magnitude>.04){
     if(course.length||s.returning)stop();
     const c=cos(s.yaw),a=sin(s.yaw),d=dt*speed/max(1,magnitude);
     step(hero,d*(forward*a+right*c),d*(right*a-forward*c));
   }else if(course.length){
     follow(hero,course,speed*dt);
     if(!course.length)s.goal=null;
   }
   hero.speed=hypot(hero.x-x,hero.z-z)/dt;
   if(hero.speed>.015)face(hero,direction(hero.x-x,hero.z-z),dt);
   hero.y=floorAt(hero.x,hero.z);
   hero.jump=0;
   if(s.returning&&!course.length){
     face(hero,direction(boat.x-hero.x,boat.z-hero.z),dt);
     if(distance(cat,hero)<1.12&&areaNow().clear(cat,hero)){
       depart={hero:{...hero},cat:{...cat}};s.mode='boarding';s.returning=false;
       onChange();
     }
   }
   // The kitten aims for the player's flank on open ground. On narrow
   // paths it retraces the same walk mesh, including around rocks and posts.
   const area=areaNow(),dx=cat.x-hero.x,dz=cat.z-hero.z,gap=hypot(dx,dz);
   idle=hero.speed>.05||s.returning?0:idle+dt;
   replan-=dt;
   if(replan<=0){
     replan=.13;
     let aim=null;
     if(s.catTarget)aim=s.catTarget;
     else if(!s.returning||course.length){
       const a=hero.heading,lag=hero.speed>.05?.76:.28;
       // When resting, prefer the nearer side of the player. If the
       // camera turns behind the angler, let the kitten step into view.
       const lateral=dx*cos(s.yaw)+dz*sin(s.yaw);
       const side=lateral>0?1:-1;
       const settled=idle>.4&&gap>.48&&gap<.93&&abs(lateral)>.46&&area.clear(cat,hero);
       if(settled)aim={x:cat.x,z:cat.z};
       else{
         const off=hero.speed>.05?.42:.68;
         const slots=[[a,-off,lag],[a,off,lag]];
         if(idle>.4)slots.unshift([s.yaw,side*.72,.21],[s.yaw,side*.69,-.23],[s.yaw,-side*.7,.2]);
         for(const [dir,sideStep,behind] of slots){
           const q=area.nearest(hero.x-behind*sin(dir)+sideStep*cos(dir),hero.z+behind*cos(dir)+sideStep*sin(dir),.23);
           if(q&&distance(q,hero)>.47&&area.clear(hero,q)){aim=q;break;}
         }
       }
     }
     if(!aim){
       if(gap>.66&&area.clear(cat,hero)){
         aim={x:hero.x+dx*.6/gap,z:hero.z+dz*.6/gap};
       }else if(!area.clear(cat,hero))aim={x:hero.x,z:hero.z};
       else if(gap<.48){
         for(let i=0;i<8;i++){
           const a=i*.7854,p=area.nearest(hero.x+.6*sin(a),hero.z+.6*cos(a),.19);
           if(p&&area.clear(hero,p)){aim=p;break;}
         }
       }
     }
     chase=aim?area.route(cat,aim):[];
   }
   const xx=cat.x,zz=cat.z;
   if(chase.length){
     const space=distance(cat,chase[chase.length-1]);
     follow(cat,chase,min(3.38,.88+space*3.6)*dt);
   }
   cat.speed=hypot(cat.x-xx,cat.z-zz)/dt;
   cat.y=floorAt(cat.x,cat.z);cat.jump=0;
   if(cat.speed>.04)face(cat,direction(cat.x-xx,cat.z-zz),dt);
   else if(s.leading)face(cat,direction(-dx,-dz),dt);
   else if(s.catTarget)face(cat,s.room?.exhibit?.yaw??PI,dt);
   else face(cat,direction(-dx,-dz)+.13*sin(timer*1.87),dt*.47);
 }

 function crossing(dt,calm){
   const p=s.spot,back=s.mode==='boarding';
   phase=clamp(phase+(back?-1:1)*dt/(calm?.82:1.97));
   s.mix=smooth(clamp(phase/.73));
   const a=clamp((phase-.23)/.61),b=clamp((phase-.50)/.49);
   s.hideRower=a>0;s.hideCat=b>0;
   // The avatar steps onto the gangway then walks to the clear patch
   // on shore. The cat leaves the cushion slightly later.
   const gate=p.p,end=depart.hero,u=smooth(a),split=p.d/(p.d+distance(gate,end));
   const f=min(1,u/split),r=clamp((u-split)/max(.01,1-split));
   hero.x=lerp(lerp(boat.x,gate.x,f),end.x,r);
   hero.z=lerp(lerp(boat.z,gate.z,f),end.z,r);
   const fraction=clamp((p.d*f-p.edge)/(p.d-p.edge));
   hero.y=r>0?floorAt(hero.x,hero.z):lerp(.44,gate.y,fraction)+.045+.115*sin(PI*min(1,f*2));
   hero.jump=.46*sin(PI*min(1,f*2));
   hero.speed=a>0&&a<1?1.85:0;
   const startHead=direction(p.dx,p.dz);
   hero.heading=startHead+angle(p.heading-startHead)*smooth(clamp((a-.52)*2.5))+(back?PI:0);
   const bx=boat.x+.81*sin(boat.heading)-.246*cos(boat.heading);
   const bz=boat.z-.81*cos(boat.heading)-.246*sin(boat.heading);
   const q=depart.cat;
   // Long crossings get a second bound from the plank, keeping the
   // paws planted between jumps even on sloping banks.
   const mid=distance({x:bx,z:bz},q)>2.25;
   const f2=mid?(b>.5?1:0):0,hop=mid?b*2-f2:b;
   const mx=boat.x+p.dx*(p.d+p.edge)*.5,mz=boat.z+p.dz*(p.d+p.edge)*.5,my=ramp.position.y+.042;
   const x0=f2?mx:bx,z0=f2?mz:bz,x1=mid&&!f2?mx:q.x,z1=mid&&!f2?mz:q.z;
   cat.x=lerp(x0,x1,hop);cat.z=lerp(z0,z1,hop);
   cat.jump=sin(PI*hop);
   cat.y=lerp(f2?my:.386,mid&&!f2?my:q.y,hop)+cat.jump*(mid?.345:.52);
   cat.speed=0;cat.heading=direction(x1-x0,z1-z0)+(back?PI:0);
   if(!back&&phase===1){
     s.mode='walk';cat.jump=hero.jump=0;hero.speed=0;
     replan=0;chase=[];onChange();
   }else if(back&&phase===0){reset();onChange();}
 }
 function update(t,dt,right,forward,light,calm){
   if(s.mode==='boat')return;
   timer+=dt;
   if(s.mode==='walk'){
     s.near=calm?+s.close:clamp(s.near+dt*1.68*(s.close?1:-1));
     const n=Math.ceil(dt*80);
     for(let i=0;i<n;i++){
       if(s.mode!=='walk')break;
       walk(dt/n,right,forward);
     }
   }else crossing(dt,calm);
   framePair(dt,calm);
   h.visible=s.hideRower;k.visible=s.hideCat;
   ramp.visible=phase>.11;
   ramp.scale.x=max(.001,smooth(clamp((phase-.105)/.14)));
   if(h.visible){
     h.position.set(hero.x,hero.y,hero.z);h.rotation.y=-hero.heading;
     traveler.update(t,dt,hero.speed,hero.jump,s.mode==='walk'?floorAt:null);
   }
   if(k.visible){
     k.position.set(cat.x,cat.y,cat.z);
     const dx=.134*sin(cat.heading),dz=-.134*cos(cat.heading);
     const gradient=(floorAt(cat.x+dx,cat.z+dz)-floorAt(cat.x-dx,cat.z-dz))/.268;
     const lean=s.mode==='walk'?clamp(Math.atan(gradient),-.49,.49):0;
     k.rotation.set(k.rotation.x+(lean-k.rotation.x)*(1-exp(-dt*15)),-cat.heading,0,'YXZ');
     const free=!calm&&s.mode==='walk'&&!s.returning&&!s.catTarget;
     trail.room=!!s.room;trail.exhibit=s.room?.exhibit;
     trail.idle=free&&cat.speed<.06&&hero.speed<.06?trail.idle+dt:0;
     kitten.update(t,dt,cat.speed,cat.jump,s.near<.37?0:light?1:2,(free||trail.exhibit)?trail:null);
   }
   humanShadow.visible=catShadow.visible=s.mode==='walk';
   if(s.mode==='walk'){
     for(const [body,shade] of [[hero,humanShadow],[cat,catShadow]]){
       const {x,y,z}=body;
       shade.position.set(x,y+.016,z);
       const dx=clamp((floorAt(x+.1,z)-floorAt(x-.1,z))*5,-.65,.65);
       const dz=clamp((floorAt(x,z+.1)-floorAt(x,z-.1))*5,-.65,.65);
       shade.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(-dx,1,-dz).normalize());
     }
   }
 }
 Object.assign(s,{catLight:kitten.light,lead,land,startAtCamp,floorAt,setForm:kitten.setForm,clearSight:()=>sight.value.w=0,relocate,poseCat,actors:{h,k,humanShadow,catShadow,head:traveler.head,chest:traveler.chest},ramp,aim,update,where,stop,walkTo,action,reset});
 reset();return s;
};
