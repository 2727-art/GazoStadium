'use strict';
// Each parcel is a short, folding breaker. A crest, the bubbles left in its
// wake and the spray thrown off its lip all use the same orbit and lifetime.
window.createEddySpray=function(scene,kit,world){
 const T=THREE,rand=kit.rng(85074),{PI,hypot,min,max}=Math;
 const root=new T.Group();
 root.position.set(-24,0,-107);root.name='大渦・旋回する泡と飛沫';scene.add(root);
 const noise=new Uint8Array(128*128*4);
 for(let j=0;j<noise.length;j++)noise[j]=rand()*256;
 const film=new T.DataTexture(noise,128,128);
 film.wrapS=film.wrapT=T.RepeatWrapping;
 film.generateMipmaps=true;film.minFilter=T.LinearMipmapLinearFilter;
 film.magFilter=T.LinearFilter;film.needsUpdate=true;
 const clock={value:0},tint={value:new T.Color()},detail={value:1};
 const uniforms={clock,tint,detail,film:{value:film}};
 const crests=[],beads=[],mist=[];
 for(let i=0;i<36;i++){
   const drop=1.35+rand()*1.35,r=3.59+drop+rand()*(6.1-drop);
   const parcel=[r,1.13+rand()*1.44,rand(),i*2.39996,
     4.8+rand()*3.8,drop,.54+.74*rand(),rand()*80];
   crests.push(...parcel);
   // Small families of beads detach together. A few catch the light
   // above each crest while others remain trapped in the surface film.
   for(let j=0;j<13;j++){
     const along=rand()*1.7-.85,start=rand(),speed=1.1+rand()*1.3;
     for(let k=0;k<10;k++){
       const flight=k<5?0:(.42+rand()*.72)*speed;
       const radius=.006+rand()**2*(flight?.013:.029);
       beads.push(...parcel,along+.12*rand()-.06,flight,radius,start+rand()*.088);
     }
   }
 }
 for(let i=0;i<23;i++)mist.push(rand()*2.21+.52,rand()*PI*2,rand(),rand());
 function batch(name,data,attrs,vertex,fragment,soft=false){
   const mesh=new T.InstancedBufferGeometry();
   const strip=data===crests;
   const plane=new T.PlaneGeometry(2,2,strip?48:1,strip?12:1);
   mesh.setIndex(plane.index);mesh.setAttribute('position',plane.attributes.position);
   const instances=new T.InstancedInterleavedBuffer(new Float32Array(data),4*attrs.length);
   for(let i=0;i<attrs.length;i++){
     mesh.setAttribute(attrs[i],new T.InterleavedBufferAttribute(instances,4,4*i));
   }
   mesh.instanceCount=instances.count;
   mesh.boundingSphere=new T.Sphere(new T.Vector3(),11.5);
   const head='uniform float clock,detail;uniform vec3 tint;\n';
   const mat=new T.ShaderMaterial({
     uniforms,vertexShader:head+vertex,fragmentShader:head+'uniform sampler2D film;\n'+fragment,
     // The lake composites by depth. Keep each bead above the water pass
     // while letting the wet blue below show through its centre.
     transparent:soft||data===beads,depthWrite:!soft,side:strip?T.DoubleSide:T.FrontSide
   });
   const part=new T.Mesh(mesh,mat);part.name=name;root.add(part);
   return part;
 }
 const orbit=`
   attribute vec4 path,spin;
   float power;
   vec2 radial,tangent;
   // For r(t)=r0-kt integrate angular speed 4.2/(r+1.1). The leading
   // end bends inward as the crest is sheared by the faster inner flow.
   vec3 ride(float s){
     float q=clock/spin.x+path.z;
     float age=fract(q);
     float r=path.x-spin.y*age;
     float arc=4.2*spin.x/spin.y;
     float turn=arc*log((path.x+1.1)/(path.x+1.1-spin.y));
     float a=path.w+floor(q)*turn+arc*log((path.x+1.1)/(r+1.1));
     float u=s*path.y;
     a+=u/r;
     radial=vec2(cos(a),sin(a));tangent=vec2(-radial.y,radial.x);
     float k=spin.w+u*3.12-clock*1.54;
     float knot=.57+.23*sin(k+.7*sin(k*2.33))+.20*cos(11.5*u-clock*2.18+spin.w);
     power=smoothstep(0.,.19,age)*(1.-smoothstep(.73,1.,age));
     power*=spin.z*(1.-smoothstep(.47,1.,abs(s)))*(.43+.63*knot);
     r+=.06*sin(k*1.19)+.022*cos(8.89*u+spin.w+clock*1.62)-u*(.23+.09*sin(spin.w));
     power*=smoothstep(3.05,4.32,r)*(1.-smoothstep(8.4,10.3,r));
     vec2 xy=radial*r;
     power*=smoothstep(1.35,3.1,distance(cameraPosition,modelMatrix[3].xyz+vec3(xy.x,0.,xy.y)));
     return vec3(xy.x,.157*power,xy.y);
   }
 `;
 batch('渦潮に折り重なる白波',crests,['path','spin'],orbit+`
   varying vec2 flow;
   varying float high;
   void main(){
     float s=position.x,v=position.y;
     vec3 p=ride(s);
     float u=s*path.y;
     float flicker=.62*sin(21.*u+spin.w-clock*4.)+.38*cos(38.*u+spin.w+clock*8.);
     float lip=v+flicker*.054;
     float height=p.y*exp(-lip*lip*4.61)*(1.+.15*flicker);
     float width=(.15+.075*power)*v;
     p.xz+=radial*(width-.39*height);
     p.y=height-.016-.031*v*v;
     flow=vec2(u+spin.w-clock*.43,width+.59*height);
     high=p.y;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }
 `,`
   varying vec2 flow;
   varying float high;
   void main(){
     if(high<.005)discard;
     vec2 sampleAt=flow+vec2(.54,.28)*high;
     vec2 roll=texture2D(film,sampleAt*vec2(.049,.065)).rg;
     vec2 froth=texture2D(film,sampleAt*.21+.021*roll).ba;
     vec2 fizz=texture2D(film,sampleAt*.72+.012*froth).gr;
     // Sample across the steep face as well as along the current.
     float dots=texture2D(film,vec2((high-.31*flow.y)*.61,flow.x*.33)+flow.y*.14).a;
     float white=.34*(dots-.5)+.29*roll.x+.25*froth.x+.21*froth.y+.25*fizz.x;
     float edge=smoothstep(.008,.114,high);
     if(white+.153*edge<.61+.19*(roll.y-.5)+.11*(fizz.y-.5))discard;
     float lift=smoothstep(.447,.821,white+.09*edge);
     vec3 c=mix(vec3(.103,.39,.48),vec3(1.16,1.47,1.49),lift);
     gl_FragColor=vec4(c*tint*(.81+.46*fizz.y),1.);
   }
 `);
 batch('泡の粒と弾ける飛沫',beads,['path','spin','burst'],orbit+`
   attribute vec4 burst;
   varying vec2 uvDrop;
   varying float glimmer;
   void main(){
     float k=fract(burst.w*718.37);
     float period=.75+.55*fract(spin.w);
     float dt=fract(clock/period+burst.w)*period;
     float flying=step(.01,burst.y);
     if(cameraPosition.y<0.||k>detail||dt*flying>.56){
       gl_Position=vec4(2.,2.,2.,1.);return;
     }
     vec3 p=ride(burst.x);
     float top=p.y;
     float rise=1.32*burst.y*sqrt(power);
     float splash=top+dt*(rise-4.905*dt);
     float foam=.018+top*(.04+.37*k)+.012*sin(15.*clock+spin.w);
     p.y=mix(foam,splash,flying);
     if(p.y<.012||power<.05){
       gl_Position=vec4(2.,2.,2.,1.);return;
     }
     float drift=mix((k-.52)*.69+.07*sin(3.*clock+k*12.),-dt*(.18+k),flying);
     p.xz+=radial*(drift-.58*top)+tangent*dt*flying*(k-.17);
     vec4 eye=modelViewMatrix*vec4(p,1.);
     float r=length(p.xz);
     vec2 v=tangent*(4.2*r/(r+1.1))-radial*.55;
     vec2 motion=(modelViewMatrix*vec4(v.x,flying*(rise-9.81*dt),v.y,0.)).xy;
     vec2 dir=normalize(motion+vec2(.0001));
     float w=burst.z*mix(.84,1.23,flying)*smoothstep(.04,.35,power);
     w*=mix(1.,smoothstep(.01,.075,p.y),flying);
     eye.xy+=w*(position.x*vec2(dir.y,-dir.x)+position.y*dir*(1.+.15*length(motion)));
     uvDrop=position.xy;
     glimmer=.7+.49*k+1.34*pow(max(0.,sin(16.*clock+82.*k)),13.);
     gl_Position=projectionMatrix*eye;
   }
 `,`
   varying vec2 uvDrop;
   varying float glimmer;
   void main(){
     float r=dot(uvDrop,uvDrop);
     if(r>1.)discard;
     vec2 glint=uvDrop-vec2(.17,.36);
     float shine=exp(-12.*dot(glint,glint));
     vec3 c=mix(vec3(.19,.54,.63),vec3(.86,1.11,1.17),.2+.78*r);
     gl_FragColor=vec4(tint*(c+1.25*shine)*glimmer,min(1.,.63+.36*r+.44*shine));
   }
 `);
 // The mist curls upward from the eye more slowly than the water moving
 // beneath it. Give the wisps volume, but keep the sight line to the float.
 batch('渦の目に立つ水煙',mist,['seed'],`
   attribute vec4 seed;
   varying vec3 cloud;
   varying float weight;
   void main(){
     float age=fract(clock*(.28+.13*seed.w)+seed.z);
     float a=seed.y+clock*(.44+.47*seed.w);
     float d=seed.x+.44*age;
     vec3 p=vec3(d*cos(a),.02+age*(.64+.83*seed.w),d*sin(a));
     vec4 eye=modelViewMatrix*vec4(p,1.);
     float size=.64+seed.w*.48+age*.47;
     eye.xy+=size*position.xy*vec2(1.,.56);
     weight=smoothstep(0.,.16,age)*(1.-smoothstep(.33,1.,age));
     weight*=1.-smoothstep(4.,14.,cameraPosition.y);
     cloud=vec3(position.xy,seed.z*87.);
     gl_Position=projectionMatrix*eye;
   }
 `,`
   varying vec3 cloud;
   varying float weight;
   void main(){
     float r=dot(cloud.xy,cloud.xy);
     if(r>1.||weight<.01)discard;
     vec2 p=cloud.xy*vec2(4.4,2.3)+cloud.z-vec2(.18,.38)*clock;
     vec2 f=texture2D(film,p/128.).rg;
     vec2 h=texture2D(film,(2.8*p+1.6*f)/128.).ab;
     float w=.32*f.x+.28*f.y+.21*h.x+.19*h.y;
     gl_FragColor=vec4(vec3(.69,.92,1.)*tint,.18*weight*w*(1.-r)*(1.-r));
   }
 `,true);
 const evening=new T.Color(1.18,.715,.56),moon=new T.Color(.117,.254,.419);
 function update(t,focus,night,quality,season){
   root.visible=!!focus&&hypot(focus.x-root.position.x,focus.z-root.position.z)<41;
   if(!root.visible)return;
   clock.value=t;
   tint.value.setRGB(.97,1.,1.).lerp(evening,min(1,night/.56)).lerp(moon,max(0,(night-.56)/.44));
   detail.value=quality?.57:1;
 }
 return {update};
};
