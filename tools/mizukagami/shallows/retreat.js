'use strict';
// The cabin uses the same metre scale as the exterior. Its local origin
// maps to (-6, .55, 6) and the window faces north towards the lake.
window.buildRetreat=function(kit,post,stroll){
 const T=THREE,{sin,cos,min,max,PI}=Math;
 const scene=new T.Scene();
 const shell=createCabinShell(scene,kit);
 const props=createFurnishings(scene,kit);
 const tank=createAquarium(scene,kit);
 const boxes=[...props.boxes,[-1.85,1.85,1.63,2.84],[.74,1.36,.78,1.44]];
 const {walls,ceiling}=shell;
 scene.background=kit.paint(16,512,(ctx,w,h)=>{
   const g=ctx.createLinearGradient(0,0,0,h);
   for(const [s,c] of [[0,'#35474b'],[.43,'#243643'],[1,'#0f1c29']])g.addColorStop(s,c);
   ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 });
 const hemi=new T.HemisphereLight(0xffeedb,0xffbd91,1.36);
 const sun=new T.DirectionalLight(0xffe1ac,1.67);
 sun.position.set(-3.7,6.6,-5.7);
 sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);
 Object.assign(sun.shadow.camera,{left:-5.5,right:5.5,top:5.2,bottom:-5.2,near:.1,far:19});
 sun.shadow.normalBias=.011;sun.shadow.bias=-.00014;
 scene.add(hemi,sun);
 function light(x,y,z,c,power,range){
   const o=new T.PointLight(c,power,range,1.65);
   o.position.set(x,y,z);scene.add(o);return o;
 }
 const lanterns=[-1,1].map(s=>light(s*2.47,2.63,1.45,0xffb361,5.9,5.2));
 const table=light(-2.61,1.26,-1.88,0xff9f42,1.5,2.72);
 const skylight=light(-.79,2.58,-2,0xffdd9a,5,6.8);
 const cast=light(0,1.55,1.29,0x6de7f5,1.35,3.9);
 // Moving light from the aquarium on the floor in front of the cabinet.
 const caustics=lakeCaustics(kit);
 const shimmer=new T.Mesh(new T.PlaneGeometry(4.3,2.8),new T.ShaderMaterial({
   uniforms:{clock:{value:0},meshLight:{value:caustics}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 v;uniform float clock;uniform sampler2D meshLight;
   void main(){
     float l=texture2D(meshLight,v*vec2(1.7,1.)+vec2(.04*clock,.042*sin(v.x*9.+clock))).r;
     l*=texture2D(meshLight,v*1.43-vec2(.014*clock,.027*clock)).r;
     float alpha=smoothstep(.0,.18,min(v.x,1.-v.x))*pow(1.-v.y,1.36);
     gl_FragColor=vec4(vec3(.061,.54,.6),alpha*(.13+.62*l));
   }`
 }));
 shimmer.rotation.x=-PI/2;shimmer.position.set(0,.037,.18);scene.add(shimmer);
 const rand=kit.rng(138),dustGeo=new T.BufferGeometry();
 const motes=new T.Float32BufferAttribute(new Float32Array(3*106),3);
 dustGeo.setAttribute('position',motes);
 const dots=Array.from({length:motes.count},()=>[rand()*7.5-3.75,rand()*2.92,rand()*5.2-2.6]);
 const dust=new T.Points(dustGeo,new T.PointsMaterial({size:.027,opacity:.36,transparent:true,depthWrite:false,color:0xffe5b8,map:kit.halo,blending:T.AdditiveBlending}));
 dust.frustumCulled=false;scene.add(dust);
 // A low wooden perch, sized to the kitten and clear of the main aisle.
 const stool=new T.Group(),oak=kit.wood(0x94572e),dark=kit.wood(0x552614);
 const brass=new T.MeshStandardMaterial({color:0xdfaa53,metalness:.35,roughness:.41});
 function round(m,r,base,y,h,x=0,z=0){
   const mesh=new T.Mesh(new T.CylinderGeometry(r,base,h,40),m);
   mesh.position.set(x,y,z);stool.add(mesh);return mesh;
 }
 for(let i=0;i<4;i++){
   const a=(i+.5)*PI*.5,x=.24*sin(a),z=.24*cos(a);
   round(dark,.037,.053,.28,.56,x,z);round(brass,.054,.053,.065,.028,x,z);
   round(oak,.063,.036,.49,.136,x,z);
 }
 round(dark,.31,.285,.539,.06);round(brass,.321,.318,.575,.018);
 round(oak,.335,.328,.607,.054);round(dark,.30,.32,.64,.017);
 kit.batch(stool);stool.position.set(1.05,0,1.11);scene.add(stool);
 const print=createCabinPrint(kit,walls,ceiling,[tank.root,stool,props.pieces[0],props.pieces[1]]);
 const seated=createKitten(kit);
 seated.root.position.set(1.05,.65,1.11);seated.root.rotation.y=-.72;
 seated.root.scale.setScalar(.0117);scene.add(seated.root);
 const photos=createCabinPhotos(kit,walls,props,seated);
 let nightRoom;
 function bedside(){
   return nightRoom??=createNightRoom(kit,scene,seated,{hemi,sun,skylight,table,lanterns,dust});
 }
 // Tint the sheen and eye highlights with the nearby aquarium and lamps.
 // All rigs in the room sample the same lights, including on the daybed.
 const sources=[skylight,...lanterns,table,cast];
 function roomLight(out,p){
   const sunPower=.18*sun.intensity;
   out.set(.16+sunPower*sun.color.r,.14+sunPower*sun.color.g,.14+sunPower*sun.color.b);
   for(const lamp of sources){
     const d=p.distanceToSquared(lamp.position);
     const gain=.48*lamp.intensity*Math.max(0,1-d/lamp.distance**2)**2/(1.2+d);
     out.x+=lamp.color.r*gain;out.y+=lamp.color.g*gain;out.z+=lamp.color.b*gain;
   }
   out.clampScalar(.1,1.12);
 }
 const gaze={yaw:0,lift:.43},id=seated.coatId;
 const response={kind:seated.signature,phase:0,weight:0,x:0,y:0};
 const watchSeconds=[3.23,4.8,3.62,3.07,3.82,2.95][id];
 const followRate=[5.3,3.4,8.1,6.7,4.6,5.6][id];
 let perchTime=0;
 function watchTank(t,dt,lightweight,calm){
   const f=tank.focus,dx=f.x-1.05,dz=f.z-1.11;
   const alpha=1-Math.exp(-dt*followRate);
   const yaw=max(-.96,min(1.13,Math.atan2(dx,dz)+.72));
   const lift=max(.02,min(.86,Math.atan2(f.y-.95-.065*seated.form,Math.hypot(dz,dx))));
   perchTime+=dt;
   const phase=response.phase=min(1,max(0,(perchTime%12-1.52)/watchSeconds));
   const turn=calm?0:min(1,phase*5,(1-phase)*5);
   const weight=response.weight=turn*turn*(3-2*turn);
   // The black cat follows the actual fish. The others sometimes turn
   // towards the angler on the left before going back to the glass.
   response.x=dx*.51;response.y=f.y-1;
   const back=id===2?0:id===4?.68:1;
   const look=back*weight;
   gaze.yaw+=(yaw+(-1.15-yaw)*look-gaze.yaw)*alpha;
   gaze.lift+=(lift+(.12-lift)*look-gaze.lift)*alpha;
   gaze.gesture=weight?response:null;
   gaze.lake=!calm;
   seated.root.rotation.y=-.72-.73*look;
   seated.update(t,lightweight?1:2,gaze);
 }
 function shadow(x,z,w,d,opacity){
   const blob=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({color:0x160e0a,transparent:true,depthWrite:false,map:kit.halo,opacity}));
   blob.rotation.x=-PI/2;blob.position.set(x,.026,z);scene.add(blob);
 }
 for(const [l,r,n,b] of boxes)shadow((l+r)/2,(n+b)/2,1.6*(r-l)+.8,1.75*(b-n)+.83,.86);
 const pane=post.makeWindow(),eye=new T.PerspectiveCamera();
 const opening=new T.Mesh(new T.PlaneGeometry(6.4,2.65),new T.MeshBasicMaterial({map:pane.texture}));
 opening.position.set(0,1.245,-3.13);scene.add(opening);
 function draw(cam,boat,showLake){
   // Use a shifted frustum through the actual window. Place the near
   // plane just outside the exterior glazing to avoid seeing the facade.
   opening.visible=showLake&&walls[2].visible&&cam.position.z>-2.94;
   if(opening.visible){
     const {x,y,z}=cam.position,d=z+3.13;
     eye.position.set(x-6,y+.55,z+6);eye.updateMatrixWorld(true);
     const near=d+.38,k=near/d;
     eye.projectionMatrix.makePerspective((-3.2-x)*k,(3.2-x)*k,(2.57-y)*k,(-.08-y)*k,near,300);
     eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
     post.draw(eye,boat,0,pane);
   }
   post.interior(scene,cam);
 }
 const day=new T.Color(0xe4f4ff),moon=new T.Color(0x638dff),gold=new T.Color(0xffbf77);
 const sunlight=[new T.Color(0xffdbab),day,gold,day],overcast=new T.Color(0xc5d7e6);
 function update(t,dt,night,lightweight,open,perched,hour,calm,sky){
   shell.update(t,night,open);props.update(t,night);
   tank.update(t,dt,night,lightweight);
   shimmer.material.uniforms.clock.value=t;
   hemi.intensity=1.43-.53*night;
   sun.intensity=1.71-night;
   skylight.intensity=4.9-2.8*night;
   if(sky){
     // Match the light through the north window to the outdoor pass.
     // A cloudy sky softens direct shadows yet still lights the room.
     const shade=(.51*sky.cloud+.6*sky.mist+.69*sky.rain+.57*sky.snow)*(1-.66*night);
     sun.color.copy(sunlight[sky.from]).lerp(sunlight[sky.to],sky.amount).lerp(moon,night).lerp(overcast,shade);
     sun.intensity*=1-shade;
     hemi.intensity*=1+.19*shade;
     skylight.intensity*=1+.22*sky.snow-.28*sky.rain;
   }else sun.color.copy(hour===2?gold:day).lerp(moon,night);
   skylight.color.copy(sun.color);
   table.intensity=1.42+.68*night+.057*sin(t*5);
   for(const l of lanterns)l.intensity=5.6+2*night+.09*sin(t*3.31+l.position.x);
   cast.intensity=1.36+.31*night+.04*sin(3.24*t);
   for(let i=0;i<dots.length;i++){
     const [x,y,z]=dots[i];motes.setXYZ(i,x+.19*cos(t*.42+i),.24+y+.22*sin(t*.55+i*4),z+.21*sin(t*.47+i));
   }
   motes.needsUpdate=true;
   nightRoom?.light(t);
   seated.root.visible=perched;
   roomLight(stroll.catLight,stroll.actors.k.position);
   roomLight(seated.light,seated.root.position);
   if(perched)watchTank(t,dt,lightweight,calm);
   else if(perchTime){
     seated.root.rotation.y=-.72;
     perchTime=gaze.yaw=0;gaze.lift=.43;
   }
 }
 const pieces=[...props.pieces,tank.root,stool];
 // A close camera can pass behind furniture. Cut away the piece only
 // when it lies between the lens and the angler, like the room walls.
 const hitBoxes=boxes.map(([l,r,n,b],i)=>new T.Box3(
   new T.Vector3(l-.08,-.04,n-.08),new T.Vector3(r+.08,[2.86,2.74,1.05,1.19,1.41,2.64,.7][i],b+.08)));
 const sight=new T.Ray(),point=new T.Vector3();
 function cutaway(cam,hero,watch){
   sight.origin.copy(cam.position);
   for(let i=0;i<pieces.length;i++){
     const bounds=hitBoxes[i];
     sight.direction.set(hero.x,.43,hero.z).sub(cam.position);
     const dist=sight.direction.length();sight.direction.normalize();
     const obstructs=bounds.containsPoint(cam.position)||
       (sight.intersectBox(bounds,point)&&point.distanceTo(cam.position)<dist-.12);
     pieces[i].visible=watch||!obstructs;
   }
   photos.cutaway();
   shimmer.visible=tank.root.visible;
 }
 return {get bedtime(){return bedside();},setForm:seated.setForm,seated,scene,shell,props,tank,photos,print,boxes,walls,ceiling,draw,update,cutaway};
};
