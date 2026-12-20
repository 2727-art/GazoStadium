'use strict';
// Low banks of vapour cling to the steps. All positions are lake coordinates,
// so the vapour and sparks pass behind pillars and the mirrored camera sees
// the same wind. Two batches, independent of the number of wisps and lights.
window.createPoolMist=function(scene,kit){
 const T=THREE,random=kit.rng(4219),clock={value:0},light={value:0};
 const group=new T.Group();
 group.name='竜の淵・水煙と青い燐光';scene.add(group);
 const noise=new Uint8Array(128*128);
 for(let i=0;i<noise.length;i++)noise[i]=random()*255;
 const cloud=new T.DataTexture(noise,128,128,T.RedFormat);
 cloud.wrapS=cloud.wrapT=T.RepeatWrapping;
 cloud.magFilter=cloud.minFilter=T.LinearFilter;cloud.needsUpdate=true;
 const uniforms={clock,light,cloud:{value:cloud}};
 function layer(count,sparks){
   const pos=[],uv=[],seed=[],ix=[];
   for(let i=0;i<count;i++){
     const a=random()*6.2832,r=6+random()*13;
     let x=24+Math.cos(a)*r,z=-68+Math.sin(a)*r;
     const k=random()*9.41;
     let y=random()**2*(sparks?5.8:1.35)+.09;
     if(i<count*.25){
       x=9+random()*29;z=-73.5-random()*5;
     }else if(i<count*.38){
       x=-3+random()*18;z=-56+random()*4;y*=.47;
     }else if(!sparks&&z>-66&&x>12&&x<36)z-=10;
     const size=sparks?.017+.071*random()**3:3.2+random()*5.8;
     const height=sparks?size:.39+random()**1.4*1.46;
     for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
       pos.push(x,y,z);uv.push(u,v);seed.push(size,height,k);
     }
     const j=i*4;ix.push(j,j+1,j+2,j,j+2,j+3);
   }
   const geo=new T.BufferGeometry();
   for(const [name,array,n] of [['position',pos,3],['uv',uv,2],['seed',seed,3]])
     geo.setAttribute(name,new T.Float32BufferAttribute(array,n));
   geo.setIndex(ix);
   const mat=new T.ShaderMaterial({
     uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
     blending:sparks?T.AdditiveBlending:T.NormalBlending,
     defines:sparks?{SPARK:1}:{},
     vertexShader:`
       uniform float clock;
       attribute vec3 seed;
       varying vec2 st;
       varying float phase,amount;
       void main(){
         phase=seed.z;
         st=uv;vec3 p=position;
         float t=clock*.21+phase*12.2;
         vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
         #ifdef SPARK
         p+=vec3(sin(t),.25*sin(t*1.7),cos(t*.96))*.59;
         p.y=max(.055,p.y);
         p+=seed.y*uv.y*vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
         amount=.28+.72*pow(.5+.5*sin(2.7*t),3.);
         #else
         p.x+=sin(t*.37)*2.1;p.z+=.76*cos(t*.4);
         p.y+=uv.y*seed.y;
         amount=smoothstep(-.05,.19,p.y)*(.69+.24*sin(.57*t));
         #endif
         p+=right*uv.x*seed.x;
         vec4 v=viewMatrix*vec4(p,1.);
         amount*=smoothstep(1.3,6.,-v.z)*(1.-smoothstep(25.,56.,-v.z));
         gl_Position=projectionMatrix*v;
       }`,
     fragmentShader:`
       uniform float clock,light;
       uniform sampler2D cloud;
       varying vec2 st;
       varying float phase,amount;
       void main(){
         float r=dot(st,st);
         if(r>=1.)discard;
         #ifdef SPARK
         vec3 fire=mix(vec3(.19,1.8,3.4),vec3(1.8,.96,3.1),step(7.6,phase));
         gl_FragColor=vec4(fire*light,amount*(exp(-r*7.)*.43+exp(-r*74.)*2.1));
         #else
         vec2 u=st*vec2(4.,1.42)+phase*62.-vec2(clock*.16,.057*clock);
         float curl=texture2D(cloud,u/128.).r;
         float billow=texture2D(cloud,(u*2.51+curl*1.27)/128.).r;
         float f=texture2D(cloud,(u*6.8-billow*1.45)/128.).r;
         float edge=pow(1.-r,1.5);
         gl_FragColor=vec4(vec3(.25,.55,.91)*light,.29*amount*edge*(.1+.65*curl+.5*billow+.19*f));
         #endif
       }`
   });
   mat.forceSinglePass=true;
   const m=new T.Mesh(geo,mat);m.renderOrder=sparks?7:5;m.name=sparks?'漂う燐光':'水際の霧';
   group.add(m);
 }
 layer(76,false);layer(295,true);
 return (t,amount,night)=>{
   group.visible=amount>.001;clock.value=t;light.value=(.89-.49*night)*amount;
 };
};
