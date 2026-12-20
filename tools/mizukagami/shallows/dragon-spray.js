'use strict';
// Position, velocity and emission time are assigned only once per drop. The
// direct and mirrored cameras evaluate exactly the same lake-space trajectories.
window.createDragonSpray=function(scene,kit){
 const T=THREE,random=kit.rng(87705),{sin,cos,PI,min,max,sqrt}=Math;
 const root=new T.Group();root.name='竜の淵・飛沫と波の花';scene.add(root);
 const noise=new Uint8Array(128*128*4);
 for(let i=0;i<noise.length;i++)noise[i]=random()*255;
 const grain=new T.DataTexture(noise,128,128);
 grain.wrapS=grain.wrapT=T.RepeatWrapping;
 grain.minFilter=grain.magFilter=T.LinearFilter;grain.needsUpdate=true;
 const uniform={clock:{value:0},moon:{value:0},grain:{value:grain}};
 const shared=`
   uniform float clock,moon;
   uniform sampler2D grain;
   varying vec2 st;
   varying float age,seed;
   vec4 cloud(vec2 p){return texture2D(grain,p/128.);}
 `;
 const vertex=shared+`
   attribute vec4 launch,impulse;
   void main(){
     age=clock-launch.w;
     seed=impulse.w;
     st=uv;
     vec3 p=launch.xyz;
 `;
 const light=shared+`
   vec3 brine(float crest){
     vec3 ice=mix(vec3(.46,.99,1.36),vec3(.038,.35,.72),moon);
     vec3 sun=mix(vec3(1.46,1.92,2.1),vec3(.35,1.29,2.09),moon);
     return mix(ice,sun,crest);
   }
 `;
 // Three fixed-capacity instance buffers. Geometry that should register as
 // above the refracted surface writes depth only where there is real coverage.
 function pool(name,geo,capacity,order,vs,fs,solid){
   const g=new T.InstancedBufferGeometry();
   g.setIndex(geo.index);
   for(const key of ['position','uv'])g.setAttribute(key,geo.attributes[key]);
   const slot=key=>{
     const a=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4);
     a.setUsage(T.DynamicDrawUsage);g.setAttribute(key,a);return a;
   };
   const origin=slot('launch'),force=slot('impulse');
   const material=new T.ShaderMaterial({uniforms:uniform,vertexShader:vs,fragmentShader:fs,
     transparent:true,depthWrite:solid,side:T.DoubleSide});
   material.forceSinglePass=true;
   const m=new T.Mesh(g,material);root.add(m);m.frustumCulled=false;m.name=name;m.renderOrder=order;
   let next=0,dirty=false;
   g.instanceCount=0;
   return {
     emit(x,y,z,vx,vy,vz,delay=0){
       origin.setXYZW(next,x,y,z,uniform.clock.value+delay);
       force.setXYZW(next,vx,vy,vz,random());
       next=(next+1)%capacity;
       if(g.instanceCount<capacity)g.instanceCount++;
       dirty=true;
     },
     reset(){next=g.instanceCount=0;dirty=false;m.visible=false;},
     flush(){
       m.visible=g.instanceCount>0;
       if(dirty){origin.needsUpdate=force.needsUpdate=true;dirty=false;}
     }
   };
 }
 // Two concentric lattices. The outer one propagates as foam while the inner
 // one follows a continuum of parabolic jets with uneven launch angles.
 const grid=new T.BufferGeometry(),pts=[],uv=[],ix=[];
 const segments=128;
 for(let sheet=0;sheet<=1;sheet++){
   const rows=sheet?5:3;
   for(let j=0;j<=rows;j++)for(let i=0;i<=segments;i++){
     const a=2*PI*i/segments,k=pts.length/3;
     pts.push(cos(a),sheet,sin(a));uv.push(i/segments,j/rows);
     if(i<segments&&j<rows)ix.push(k,k+1,k+segments+1,k+1,k+segments+2,k+segments+1);
   }
 }
 grid.setAttribute('position',new T.Float32BufferAttribute(pts,3));
 grid.setAttribute('uv',new T.Float32BufferAttribute(uv,2));grid.setIndex(ix);
 const froth=`
   varying vec2 lace;
   varying float sheet,fade;
 `;
 const crown=pool('砕ける水の冠と泡の輪',grid,15,8,froth+vertex+`
     float energy=impulse.x;
     sheet=position.y;
     vec2 axis=position.xz;
     float seconds=age/sqrt(energy);
     if(seconds<0.||seconds>1.85||(sheet>.5&&seconds>.94)){
       gl_Position=vec4(2.,2.,2.,1.);return;
     }
     vec2 d=axis*9.+seed*55.;
     float spikes=cloud(d).x*.65+cloud(2.5*d).y*.35;
     float jitter=spikes-.5;
     float u=uv.y;
     float r;
     if(sheet>.5){
       float speed=2.28+2.54*spikes;
       float t=max(0.,seconds-.085*(1.-u));
       float height=t*(speed-4.905*t);
       p.y+=u*energy*max(0.,height);
       r=.28+(.49+1.32*t+.38*jitter)*u+.45*t+.09*jitter;
       fade=smoothstep(.01,.14,height)*(1.-smoothstep(.18,.94,seconds));
       fade*=smoothstep(.0,.17,u)*(.47+.53*spikes);
       lace=vec2(uv.x*128.,u*9.-t*5.);
     }else{
       r=.06+2.54*log(1.+1.7*seconds)+(.45+.65*seconds)*u+.26*jitter;
       p.y+=energy*(.028+.062*sin(u*3.14159)*spikes)*(1.-seconds*.44);
       lace=vec2(uv.x*138.,u*5.9+seconds*2.);
       fade=smoothstep(.0,.13,seconds)*(1.-smoothstep(.32,1.85,seconds));
       fade*=smoothstep(.0,.23,u)*(1.-smoothstep(.73,1.,u));
     }
     p.xz+=energy*r*axis;
     p.xz+=impulse.yz*min(age,.5);
     fade*=smoothstep(1.62,4.25,distance(cameraPosition.xz,p.xz));
     gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,froth+light+`
   void main(){
     vec2 q=lace+seed*92.;
     vec4 n=cloud(q),b=cloud(2.7*q+1.32*n.yz);
     float pores=.51*n.x+.29*b.z+.20*cloud(6.1*q+b.xy).r;
     float edge=1.-smoothstep(.875,.993,st.y);
     float film=sheet*(1.-smoothstep(.08,.52,age))*.1;
     float holes=.17*st.y+.12*smoothstep(.16,.66,age)+.21*n.z-.055;
     float density=smoothstep(.32,.72,pores+film-holes*sheet);
     float rim=sheet*(1.-edge)*smoothstep(.5,.69,pores)*.72;
     float a=fade*min(1.,density+rim);
     if(a<.145)discard;
     vec3 c=brine(.08+.75*b.x+rim);
     c*=mix(vec3(.87),vec3(.42,.59,.72),sheet);
     gl_FragColor=vec4(c,a*(.77-.23*sheet));
   }`,true);
 const quad=new T.PlaneGeometry(2,2);
 const vapour=pool('巻き上がる霧',quad,64,6,vertex+`
     age/=1.18+.45*seed;
     if(age<0.||age>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
     p+=impulse.xyz*age*(1.72-age);
     vec4 eye=viewMatrix*vec4(p,1.);
     eye.xy+=position.xy*vec2(1.27,.64)*(.32+age)*(.82+seed*.72);
     gl_Position=projectionMatrix*eye;
   }`,light+`
   void main(){
     vec2 q=(st-.5)*2.;
     vec2 p=q*vec2(3.4,2.)+seed*119.-vec2(.8,2.4)*age;
     vec4 swirl=cloud(p);
     float roll=.51*swirl.r+.32*cloud(p*3.2+swirl.yz).g+.17*cloud(p*8.).a;
     float density=1.-smoothstep(.0,1.,dot(q,q)+(.5-roll)*.69);
     float a=density*roll*smoothstep(.0,.17,age)*(1.-smoothstep(.22,1.,age));
     gl_FragColor=vec4(brine(.19),a*.36);
   }`,false);
 // Stretch each pearl along its projected velocity. As it falls back in,
 // terminate at the waterline rather than leaving a streak beneath the lake.
 const beads=pool('水滴の軌跡',quad,1280,9,vertex+`
     if(age<0.||age>2.2){gl_Position=vec4(2.,2.,2.,1.);return;}
     p+=impulse.xyz*age;
     p.y-=4.905*age*age;
     if(p.y<.014||distance(cameraPosition.xz,p.xz)<1.22){gl_Position=vec4(2.,2.,2.,1.);return;}
     vec3 v=impulse.xyz-vec3(0.,9.81*age,0.);
     vec4 eye=viewMatrix*vec4(p,1.);
     vec2 velocity=(mat3(viewMatrix)*v).xy;
     float w=(.006+.018*seed*seed)*smoothstep(.8,2.7,-eye.z);
     vec2 up=normalize(velocity+vec2(.0001)),right=vec2(up.y,-up.x);
     eye.xy+=position.x*right*w+position.y*up*(w+min(.071,.008*length(velocity)));
     gl_Position=projectionMatrix*eye;
   }`,light+`
   void main(){
     vec2 q=st*2.-1.;
     float d=dot(q,q);
     if(d>.92)discard;
     float shine=pow(.5+.5*cos(seed*142.+age*13.),16.);
     float rim=smoothstep(.11,.63,d);
     vec3 c=brine(.41+.57*rim)+vec3(.83,1.46,2.)*shine;
     gl_FragColor=vec4(c,(.52+.37*seed)*(1.-smoothstep(.35,1.,d)));
   }`,true);
 let wake=0,drip=0,end=0;
 function clear(){
   root.visible=false;uniform.clock.value=0;
   wake=drip=end=0;
   crown.reset();beads.reset();vapour.reset();
 }
 clear();
 function splash(x,z,power,dx,dz,low){
   const energy=power**.73,speed=sqrt(energy);
   crown.emit(x,.013,z,energy,dx,dz);
   const jets=Math.ceil((low?11:20)*energy),count=low?8:13;
   for(let j=0;j<jets;j++){
     const a=(j+random())*2*PI/jets;
     const strength=2.5+random()*3.9,spread=1.39+random()*1.47;
     if(power>.46&&j%2===0)vapour.emit(x,.19,z,cos(a)*energy*1.77,.52*speed,sin(a)*energy*1.77);
     for(let i=0;i<count;i++){
       const angle=a+.33*(random()-.5),u=cos(angle),v=sin(angle);
       const r=(.21+.47*random())*energy,s=spread*(.74+.57*random())*speed;
       beads.emit(x+u*r,.022,z+v*r,dx+s*u,strength*(.46+.73*random())*speed,dz+s*v,.12*random());
     }
   }
 }
 function update(dt,pose,night,low){
   if(!pose){if(root.visible)clear();return;}
   uniform.moon.value=night;
   if(dt<=0)return;
   const t=uniform.clock.value+=dt;
   const {x,y,z,yaw,pitch,burst}=pose;
   const surge=min(1,max(0,pose.surge||0));
   const fx=cos(yaw),fz=-sin(yaw),rise=sin(pitch),length=cos(pitch);
   // The impact point follows the neck as the head rises clear of the lake.
   const back=max(0,min(4.5,(y-.4)*length/max(.44,rise)));
   const cx=x-back*fx,cz=z-back*fz;
   if(burst>0){
     const power=min(2,burst);
     splash(cx,cz,power,.51*fx,.51*fz,low);
     end=t+2.56;
   }
   if(surge>0){
     wake+=dt*(2.6+surge*4.9);
     if(wake>=1){
       wake-=1;
       const side=(random()<.5?1:-1)*(.46+.36*random());
       splash(cx+side*fz,cz-side*fx,.12+.24*surge,fx*.27+side*fz,fz*.27-side*fx,low);
       end=max(end,t+1.65);
     }
   }
   if(y>.28){
     drip+=dt*(low?69:144)*min(1,y*.73);
     while(drip>=1){
       drip--;
       const side=(random()<.5?-1:1),s=.38+random()*2.57;
       const h=y-rise*s-.27;
       if(h<.08)continue;
       const offset=side*(.23+.24*s),v=side*(.15+random()*.81);
       beads.emit(x-fx*length*s+fz*offset,h,z-fz*length*s-fx*offset,
         fx*.29+v*fz,-.56-1.53*random(),fz*.29-v*fx);
       end=max(end,t+1.44);
     }
   }
   if(t>=end){if(root.visible)clear();return;}
   root.visible=true;
   crown.flush();vapour.flush();beads.flush();
 }
 return {update,clear};
};
