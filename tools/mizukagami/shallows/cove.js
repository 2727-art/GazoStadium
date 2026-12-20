// All three layers share the lake clock, the actual hull and the active casting target.
window.createReedCove=function(scene,kit,world,post,life){
 const plants=world.covePlants=createCovePlants(scene,kit,world);
 const canopy=createCoveCanopy(scene,kit,world);
 const birds=createCoveBirds(scene,kit,world,(x,z)=>life.flushBirds(x,z),post);
 // The same drifting points catch the light during the day and blink just
 // above the reeds at night. They go through the lake's reflection pass.
 const T=THREE,random=kit.rng(97346),count=176,points=new T.BufferGeometry();
 const pos=new T.BufferAttribute(new Float32Array(count*3),3);
 for(let i=0;i<count;i++){
   const a=6.283*random(),r=.38+.51*random();
   pos.setXYZ(i,-44+14.6*r*Math.cos(a),random(),-14+12.8*r*Math.sin(a));
 }
 points.setAttribute('position',pos);
 const uniforms={clock:{value:0},dusk:{value:0},glow:{value:0}};
 const sparks=new T.Points(points,new T.ShaderMaterial({
   uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   vertexShader:`
     uniform float clock,dusk,glow;
     varying float light;
     void main(){
       float p=position.x*1.71+position.z*4.4;
       vec3 drift=vec3(.63*sin(p+.61*clock),.12*sin(1.37*clock+p),.41*cos(p+.72*clock));
       vec3 at=vec3(position.x,.29+position.y*mix(3.8,1.39,dusk),position.z)+drift;
       vec4 eye=modelViewMatrix*vec4(at,1.);
       gl_Position=projectionMatrix*eye;
       light=glow*pow(max(0.,sin(clock*(1.25+position.y)+p)),2.)*smoothstep(1.8,4.6,-eye.z);
       gl_PointSize=clamp((49.+143.*dusk)/max(2.,-eye.z),2.,32.);
     }`,
   fragmentShader:`
     uniform float dusk;
     varying float light;
     void main(){
       vec2 d=gl_PointCoord*2.-1.;
       float r=dot(d,d);
       float a=(exp(-r*6.)*.29+exp(-r*85.)*2.8)*light;
       gl_FragColor=vec4(1.,.89,.28-.19*dusk,a);
     }`
 }));
 sparks.name='柳の光と水辺の蛍';scene.add(sparks);
 let previous=0,brightness=0;
 function update(t,boat,night,quality,season,tip,wet){
   if(!boat)return;
   const dt=Math.max(0,Math.min(.1,t-previous));previous=t;
   sparks.visible=boat.x< -18&&boat.z> -34;
   if(sparks.visible){
     const rain=scene.userData.skyBlend?.rain??(wet?1:0);
     brightness+=((season===3?0:1-rain)-brightness)*(1-Math.exp(-dt*3));
     uniforms.clock.value=t;uniforms.dusk.value=night;
     uniforms.glow.value=brightness*(.46+1.47*night);
     points.setDrawRange(0,quality?70:count);
   }
   canopy.update(t,dt,boat,night,quality,season);
   plants.update(t,dt,boat,night,quality,season,tip);
   birds.update(t,dt,boat,night,quality,tip);
 }
 return {update,birds,canopy,plants};
};
