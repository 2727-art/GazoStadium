'use strict';
// A free-swimming shoal member, never a hook or bite. The flight and its
// two wakes stay fixed in lake coordinates even if the player turns away.
window.createBlueLeap=function(scene,kit,world,post,life){
 const T=THREE,{PI,max,min,sin,cos,sqrt,hypot,abs,atan2}=Math,rand=kit.rng(48174);
 const root=new T.Group();
 root.name='青の深み・跳ねる銀鱗';root.visible=false;scene.add(root);
 // Reuse the catalogue trout's opercula, scales and webbed fins. Only this
 // individual's pose and iridescence change during the jump.
 const fish=createPrizeFish(kit,{species:1,seed:583163},true).root;
 root.add(fish);
 const coat=fish.material;
 const light={value:new T.Color(1,1,1)},bow={value:0},foamTime={value:0};
 coat.uniforms.flank.value.setHex(0x66e3dd);
 coat.uniforms.dorsal.value.setHex(0x07385c);
 coat.uniforms.trim.value.setHex(0xffdf90);
 coat.uniforms.belly.value.setHex(0xf4fcff);
 coat.uniforms.bend=bow;coat.uniforms.lakeLight=light;
 coat.vertexShader='uniform float bend;\n'+coat.vertexShader
   .replace('vec3 n=normal;',`
        // The caudal peduncle trails the head, unloading as the fish turns down.
        float curve=.32-p.x;
        p.y-=curve*curve*bend;
        p.x+=.73*bend*bend*curve*curve*curve;
        vec3 n=normal;
        n.x-=2.*curve*bend*n.y;`);
 coat.fragmentShader='uniform vec3 lakeLight;\n'+coat.fragmentShader
   .replace('vec3(.99,.09,.19),.88','vec3(1.,.298,.094),.82')
   .replace('#include <colorspace_fragment>',`
       float sun=pow(max(0.,dot(n,normalize(eye+normalize(vec3(.16,.89,.67))))),53.);
       vec3 iridescence=vec3(.24,.78,1.18)*(rim*.47+spec*.36);
       gl_FragColor.rgb=(c*1.12+sun*1.86+iridescence)*lakeLight;
       gl_FragColor.a=P.y<0.?.24:1.;`);
 // A mesh at each water contact carries a low crown, a ragged wake and
 // fine foam. The wave crests and ballistic spray share the same clock.
 const g=9.81,half=.646,crest=.5*g*half*half;
 const reach={value:0};
 const noise=new Uint8Array(128*128*4);
 for(let i=0;i<noise.length;i++)noise[i]=rand()*256;
 const grain=new T.DataTexture(noise,128,128);
 grain.wrapS=grain.wrapT=T.RepeatWrapping;
 grain.minFilter=T.LinearMipmapLinearFilter;grain.magFilter=T.LinearFilter;
 grain.generateMipmaps=true;grain.needsUpdate=true;
 const uniforms={light,age:foamTime,run:reach,grain:{value:grain},detail:{value:1}};
 const source=`
   uniform float age,run,detail;
   uniform vec3 light;
   const float halfTime=.646;
 `;
 const foam=new T.BufferGeometry(),verts=[],faces=[];
 const radial=44,around=108;
 for(const side of [-1,1])for(let i=0;i<=around;i++){
   const a=2*PI*i/around;
   for(let k=0;k<=radial;k++){
     const j=verts.length/3,w=k/radial;
     verts.push(cos(a)*w,side,sin(a)*w);
     if(k&&i)faces.push(j-radial-2,j-radial-1,j,j-radial-2,j,j-1);
   }
 }
 foam.setAttribute('position',new T.Float32BufferAttribute(verts,3));
 foam.setIndex(faces);
 const wave=new T.Mesh(foam,new T.ShaderMaterial({
   uniforms,side:T.DoubleSide,
   vertexShader:source+`
     varying vec2 patchXZ;
     varying float crest,loopAge,lip;
     void main(){
       float side=position.y;
       loopAge=age-side*halfTime+.135;
       float t=max(.0,loopAge);
       // Follow the jet for a few inches, then spread on the lake plane.
       float s=side>0.?1.1:.89;
       patchXZ=position.xz*(.82+1.07*t+.49*sqrt(t));
       float a=atan(position.z+.00001,position.x);
       float scallop=.5*sin(a*9.-t*2.)+.31*cos(a*17.+.54)+.37*cos(a*25.-t*5.);
       float d=length(patchXZ)+scallop*.055;
       float front=d-.13-t*.96-.29*sqrt(t);
       float rim=d-.18-.87*t;
       lip=exp(-rim*rim*13.)*(1.-smoothstep(.24,1.29,t));
       float crown=lip*(.385+scallop*.41)*sin(min(1.,t*.91)*3.14159);
       crest=exp(-front*front*68.)+.61*exp(-pow(abs(front+.33),2.)*121.);
       float y=.004+s*(max(.0,crown)+crest*.092*exp(-.72*t));
       vec3 p=vec3(run*side+.67*t/(1.+t)+patchXZ.x*1.13,y,patchXZ.y);
       gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
     }`,
   fragmentShader:source+`
     uniform sampler2D grain;
     varying vec2 patchXZ;
     varying float crest,loopAge,lip;
     void main(){
       if(loopAge<.0||loopAge>3.36)discard;
       float t=loopAge;
       vec2 uv=patchXZ/(1.+.46*t);
       vec2 q=texture2D(grain,uv*.083+vec2(-t*.03,0.)).rg;
       vec2 speck=texture2D(grain,uv*.33+.02*q).ba;
       float drops=texture2D(grain,uv*.79+speck*.017).g;
       float film=.29*q.x+.31*speck.y+.19*speck.x+.21*drops;
       float wash=exp(-dot(uv,uv)*1.34)*exp(-t*.86);
       float mask=(.48*crest+.81*lip+.84*wash)*(1.-smoothstep(.94,3.34,t));
       if(film+.64*mask<.81+.21*lip*lip)discard;
       vec3 c=mix(vec3(.12,.38,.56),vec3(1.39,1.57,1.7),smoothstep(.31,.81,film+.12*lip));
       gl_FragColor=vec4(c*light*(.75+.57*speck.x),1.);
     }`
 }));
 wave.frustumCulled=false;wave.name='飛び出しと着水の波頭';root.add(wave);
 // Fine sheets separate into droplets which follow their own trajectories.
 // The second burst has greater momentum. A third, smaller spray detaches
 // from the moving tail, so no water remains glued to the fish at the apex.
 const drops=new T.InstancedBufferGeometry();
 drops.setAttribute('position',new T.Float32BufferAttribute([
   -1,-1,0, 1,-1,0, -1,1,0, 1,1,0],3));
 drops.setIndex([0,1,2,2,1,3]);
 const velocity=[],starts=[];
 for(const side of [-1,0,1]){
   const count=side===0?175:side>0?520:450;
   for(let i=0;i<count;i++){
     const a=rand()*PI*2,scale=side>0?1.075:1,high=rand()**1.44;
     const radial=(.51+rand()*2.09)*scale;
     const start=side?side*half-.129+rand()*.365:-.55+1.14*rand();
     velocity.push(radial*cos(a),(1.35+high*3.73)*scale,radial*sin(a),start);
     starts.push(side,.011+rand()**2*.024,rand(),rand());
   }
 }
 drops.setAttribute('jet',new T.InstancedBufferAttribute(new Float32Array(velocity),4));
 drops.setAttribute('origin',new T.InstancedBufferAttribute(new Float32Array(starts),4));
 drops.instanceCount=starts.length/4;
 const spray=new T.Mesh(drops,new T.ShaderMaterial({
   uniforms,vertexShader:source+`
     attribute vec4 origin,jet;
     varying vec2 disk;
     varying float glint;
     void main(){
       disk=position.xy;
       float dt=age-jet.w;
       float vx=run/halfTime;
       float contact=origin.x;
       vec3 p=vec3(contact*run,.022,0.);
       vec3 v=jet.xyz;
       if(contact==0.){
         // The last beads arc below the tail, slowed by drag.
         float pitch=atan(-9.81*jet.w,vx)+.16;
         float fin=.52+.56*origin.w;
         p.x=vx*jet.w-fin*cos(pitch);
         p.y=2.047-4.905*jet.w*jet.w-fin*sin(pitch)-.17;
         p.z=.15*sin(jet.w*24.);
         v=vec3(vx*.45+.7*v.x,-9.81*jet.w-1.42+v.y*.33,v.z*.67);
       }else{
         p.x+=(origin.z-.5)*.72;
         p.z+=(origin.w-.5)*.45;
         v.x+=contact>0.?1.08:.47;
       }
       p+=v*dt;
       p.y-=4.905*dt*dt;
       if(dt<0.||p.y<.004||origin.z>detail){
         gl_Position=vec4(3.,3.,3.,1.);
         return;
       }
       vec4 view=modelViewMatrix*vec4(p,1.);
       vec2 tangent=(modelViewMatrix*vec4(v-vec3(0.,9.81*dt,0.),0.)).xy;
       vec2 dir=normalize(tangent+vec2(.0001));
       float size=origin.y*min(1.,.28+33.*dt)*(.93+.18*sin(7.*age+60.*origin.w));
       if(contact==0.)size*=.81;
       float streak=1.+.192*length(tangent);
       // Screen-space quads must wind counterclockwise, even at the
       // turning point of the arc when the projected motion reverses.
       view.xy+=size*(disk.x*vec2(dir.y,-dir.x)+disk.y*dir*streak);
       gl_Position=projectionMatrix*view;
       glint=.77+.66*origin.w+1.84*pow(max(0.,sin(19.*age+origin.z*82.)),8.);
     }`,
   fragmentShader:source+`
     varying vec2 disk;
     varying float glint;
     void main(){
       float r=dot(disk,disk);
       if(r>1.)discard;
       gl_FragColor=vec4(light*vec3(.79,1.19,1.49)*glint*(1.-.37*r),1.);
     }`
 }));
 spray.frustumCulled=false;spray.name='銀鱗に弾かれるしぶき';root.add(spray);
 const warm=new T.Color(1.34,.83,.61),cool=new T.Color(.14,.34,.63);
 let time=0,peak=2.5,number=0,last,inside=false,live=false;
 let travel=0,pause=0,play=0,reset=0,offer=Infinity;
 let speed=0,offset=0;
 // The centre line stays on the deep side of the drop-off. Search outward
 // from the view direction, once per jump, never moving an active arc.
 function prepare(focus,yaw){
   const heading=Number.isFinite(yaw)?yaw:focus.heading||0;
   const cycle=number%4,side=cycle%2===0?1:-1;
   const tangent=heading+[.035,-.083,.106,-.055][cycle];
   const length=[2.41,2.21,2.35,2.14][cycle];
   speed=[5.34,5.11,5.75,5.48][cycle];
   reach.value=speed*half;
   fish.scale.setScalar(length);
   for(const a of [0,.19,-.19,.38,-.38,.69,-.69,1,-1,1.44,-1.44,1.89,-1.89,2.4,-2.4,PI]){
     const view=tangent+a;
     const bearing=view+(side<0?PI:0)+[.065,-.012,.19,-.115][cycle];
     const dx=cos(bearing),dz=sin(bearing);
     for(const d of [[11.1,15.1,12.3,18.6][cycle],10,14,18,23]){
       const x=focus.x+d*sin(view),z=focus.z-d*cos(view);
       if(world.blueBed(x,z)>-5.6)continue;
       let safe=true;
       for(const u of [-4.82,-2,2,4.82]){
         const px=x+dx*u,pz=z+dz*u;
         if(world.blueBed(px,pz)>-3.54||world.ground(px,pz)>-1.88){safe=false;break;}
       }
       if(!safe)continue;
       root.position.set(x,0,z);
       root.rotation.y=-bearing;
       offset=bearing;play=0;live=true;
       return;
     }
   }
 }
 function contact(t,direction,force){
   const dx=cos(offset)*direction*reach.value,dz=sin(offset)*direction*reach.value;
   const x=root.position.x+dx,z=root.position.z+dz;
   post.ripple(x,z,t,force*1.44);
   life.blueSplash?.(x,z,force);
 }
 // Follow the arc with a short delay, then hold on the last splash.
 const target=new T.Vector3();
 const glance={point:target,weight:0};
 function gazeTarget(){
   const u=time-peak-.09;
   if(!live||u< -half-.11||u>half+1.14)return null;
   const phase=max(-half,min(half,u)),dx=speed*phase;
   target.set(root.position.x+cos(offset)*dx,crest-.5*g*phase*phase,root.position.z+sin(offset)*dx);
   const f=max(0,min(1,(u+half+.11)/.42,(half+1.14-u)/.81));
   glance.weight=f*f*(3-2*f);
   return glance;
 }
 const spacing=[7.4,6.9,7.8,7.1];
 function update(t,focus,night,quality,season,yaw){
   const dt=last===undefined?0:max(0,min(.1,t-last));last=t;
   if(!focus||!world.inBlue(focus.x,focus.z)){
     root.visible=false;inside=live=false;return;
   }
   if(!inside){
     inside=true;time=0;number=0;peak=2.5;travel=pause=reset=0;offer=Infinity;
   }else time+=dt;
   // After a sustained transit, offer another jump once the boat settles.
   // Preserve a jump already in flight, including its landing spray.
   const pace=abs(focus.speed||0);
   if(pace>.15){travel+=dt*pace;pause=0;}
   else if(travel>4){
     pause+=dt;
     if(pause>.28){
       if(time-reset>4.7){
         if(peak-time>3.3)peak=time+2.5;
         else if(time-peak>.72)offer=max(peak+5.36,time+2.5);
       }
       travel=0;reset=time;
     }
   }
   let u=time-peak;
   if(u>4.06){
     peak=min(offer,peak+spacing[number%4]);offer=Infinity;
     number++;u=time-peak;live=false;
   }
   if(!live&&u>=-1.13&&u<-.89)prepare(focus,yaw);
   if(live&&hypot(focus.x-root.position.x,focus.z-root.position.z)<4.7)live=false;
   root.visible=live;
   if(!live)return;
   foamTime.value=u;
   light.value.setRGB(1,1,1).lerp(warm,min(1,night/.56)).lerp(cool,max(0,(night-.56)/.44));
   uniforms.detail.value=quality?.61:1;
   fish.visible=abs(u)<1.085;
   wave.visible=u> -half-.136;
   spray.visible=wave.visible&&u<1.94;
   if(fish.visible){
     const roll=.18*sin(u*7.7)+.13*cos(u*14.7);
     const pitch=atan2(-g*u,speed)+.155*cos(3.25*u);
     fish.position.set(speed*u,crest-.5*g*u*u,.04*sin(u*9.7));
     fish.rotation.set(roll,.09*sin(u*12.4),pitch,'ZYX');
     coat.uniforms.phase.value=2.1+u*25.6+1.3*sin(5.8*u);
     coat.uniforms.motion.value=1.4+.56*cos(u*9.);
     bow.value=.2*cos(4.81*u)+.079*cos(16.7*u);
   }
   if(play===0&&u>=-half-.125){contact(t,-1,.73);play=1;}
   if(play===1&&u>=half-.122){contact(t,1,1);play=2;}
 }
 return {root,update,gazeTarget,get time(){return time;},get untilPeak(){return peak-time;},get airborne(){return live&&abs(time-peak)<half;}};
};
