'use strict';
// Centimetres. The split logs, fire, spit and coals share one clock so that
// the light on the fish pulses with the draught through the wood.
const hearthFields=new WeakMap();
window.createCampFire=function(kit,distant=false){
 const T=THREE,{PI,sin,cos,pow,min,max}=Math,tau=PI*2,rand=kit.rng(537166);
 const root=new T.Group(),clock={value:0},heat={value:1},brown={value:0};
 root.name='熾火と串焼き';
 const sat=v=>min(1,max(0,v)),smooth=v=>sat(v)**2*(3-2*sat(v));
 const add=(parent,obj,x=0,y=0,z=0)=>{
   parent.add(obj);obj.position.set(x,y,z);return obj;
 };
 const group=(parent,...p)=>add(parent,new T.Group(),...p);
 const mesh=(parent,geom,mat,...p)=>{
   const m=add(parent,new T.Mesh(geom,mat),...p);
   m.castShadow=m.receiveShadow=!mat.transparent;return m;
 };
 // A tileable three-octave noise ramp. R, G and B have different scales
 // and phases; a single lookup can bend the plume in two directions.
 const arr=new Uint8Array(256*256*4);
 for(let layer=0;layer<3;layer++){
   const n=[5,9,19][layer],nodes=Array.from({length:n*n},rand);
   const at=(x,y)=>nodes[x%n+y%n*n];
   for(let k=0;k<65536;k++){
     const u=(k%256)*n/256,v=(k>>8)*n/256,x=u|0,y=v|0,s=smooth(u-x),d=smooth(v-y);
     arr[k*4+layer]=255*((1-d)*((1-s)*at(x,y)+s*at(x+1,y))+d*((1-s)*at(x,y+1)+s*at(x+1,y+1)));
     if(layer===2)arr[k*4+3]=255*rand();
   }
 }
 const noise=new T.DataTexture(arr,256,256,T.RGBAFormat);
 noise.magFilter=T.LinearFilter;noise.minFilter=T.LinearMipMapLinearFilter;
 noise.wrapS=noise.wrapT=T.RepeatWrapping;noise.generateMipmaps=true;noise.needsUpdate=true;
 const uniforms={tm:clock,pulse:heat,cloud:{value:noise},roast:brown};
 const common=`
   uniform float tm,pulse,roast;
   uniform sampler2D cloud;
   float fractal(vec2 p){return dot(texture2D(cloud,p).rgb,vec3(.49,.32,.19));}
 `;
 // Fields contain no pre-rendered flames. Keep the original noise active on
 // first paint, offline cache misses or if an optional detail map fails.
 const sizzle={value:0},draft={value:new T.Vector2()},lightMode={value:0};
 const pop={value:0},burstPhase={value:0};
 const impact={value:new T.Vector3(1,1,1)},flare={value:new T.Vector3()};
 function detail(name){
   let files=hearthFields.get(kit);
   if(!files)hearthFields.set(kit,files=new Map());
   if(files.has(name))return files.get(name);
   const field={value:noise};
   files.set(name,field);
   new T.TextureLoader().load('./ember-detail/'+name+'.png',map=>{
     map.wrapS=map.wrapT=T.RepeatWrapping;
     map.colorSpace=T.NoColorSpace;map.anisotropy=2;
     field.value=map;
   },undefined,()=>{}); // The periodic field above remains bound.
   return field;
 }
 const fireUniforms={...uniforms,charAtlas:distant?null:detail('charcoal'),flowAtlas:detail('convection'),
   draft,pop,lightMode,sizzle,burstPhase,impact,flare};
 const air=common+`
   uniform sampler2D flowAtlas;
   uniform vec2 draft;
   uniform float pop,lightMode,sizzle,burstPhase;
   uniform vec3 impact,flare;
   vec3 eddy(vec2 uv){return texture2D(flowAtlas,uv).rgb-.5;}
 `;
 if(!distant)buildBrazier();
 function buildBrazier(){
 // Space left by a shrinking crust reveals a bright channel. Surface colour,
 // crack heat and ash use different masks so the coal still has dark islands.
 const stone=new T.ShaderMaterial({uniforms:fireUniforms,side:T.DoubleSide,vertexColors:true,
   vertexShader:`
     varying vec3 local,nrm,base;
     varying vec2 st;
     void main(){
       local=position;nrm=normal;base=color;st=uv;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
   fragmentShader:common+`
     uniform sampler2D charAtlas;
     uniform float pop;
     varying vec3 local,nrm,base;
     varying vec2 st;

     // Surface gradient in the batched fire's local space, including end caps.
     vec3 relief(vec3 n,float h){
       vec3 dx=dFdx(local),dy=dFdy(local);
       vec3 a=cross(dy,n),b=cross(n,dx);
       float det=dot(dx,a);
       vec3 grad=sign(det)*(dFdx(h)*a+dFdy(h)*b);
       return normalize(max(.0000001,abs(det))*n-grad);
     }
     void main(){
       vec3 n=normalize(nrm);
       if(!gl_FrontFacing)n=-n;
       vec3 light=vec3(.63*sin(tm*2.6),10.1,.4)-local;
       float radial=length(local.xz);
       vec2 v=local.xy+local.zy*vec2(.61,.22)+local.zz*vec2(.18,-.53);
       vec4 pat=texture2D(cloud,v*.139);
       float grit=texture2D(cloud,v*.077).a;
       float g=dot(pat.rgb,vec3(.4,.35,.25));
       vec3 tint,emit=vec3(0.);
       float occlusion=1.;
       if(base.g<.5){
         float mica=smoothstep(.78,.96,grit)*.17+.19*step(.93,pat.a);
         float veins=abs(sin(local.y*4.+local.x*.45+g*2.8));
         n=relief(n,.13*g+.008*pat.a);
         tint=mix(vec3(.055,.035,.045),vec3(.35,.29,.245),g)*base.r;
         tint*=.35+.35*pat.b+.23*grit+.25*pat.a+.23*veins;
         tint+=vec3(mica)*(.12+g*.29);
         occlusion=.32+.68*smoothstep(-.35,2.1,local.y);
       }else{
         bool bed=base.g<1.5;
         bool end=base.g>2.5;
         vec2 grain=bed?local.xz*.052+local.yy*vec2(.042,-.027):st*vec2(1.,.893)+base.b;
         grain+=vec2(.011,.015)*(pat.rg-.5);
         if(end)grain=st*.34+base.b;
         vec3 crust=texture2D(charAtlas,grain).rgb;
         float splits=crust.g*(.84+.36*pat.b);
         float dust=crust.b;
         float ash=texture2D(charAtlas,grain*vec2(2.,1.8)).b;
         float height=crust.r;
         float core=1.-smoothstep(5.1,14.2,radial+1.7*(g-.5));
         float scorch=smoothstep(.06,.68,core+.36*(dust-.46)+.22*pat.r);
         float cool=smoothstep(.41,.74,dust+.15*pat.r);
         float fibre=texture2D(charAtlas,grain*vec2(2.,.53)).r;
         float cut=0.;
         if(end){
           vec2 p=st+vec2(.08,.14);
           float r=length(p);
           float rings=.5+.5*sin(r*92.+g*3.+sin(r*39.)*1.3);
           float a=atan(p.y,p.x);
           float cleft=abs(sin(3.*a+1.4*base.b+.18*g));
           cut=(1.-smoothstep(.013,.056,cleft))*smoothstep(.39,.89,r);
           height=.4*height+.08*rings-.18*cut;
           fibre=.17+.59*rings+.24*crust.b;
           splits=clamp(.36*splits+cut,0.,1.);
         }
         n=relief(n,height*(bed?.128:.157)+.004*pat.a);
         vec3 bark=mix(vec3(.033,.009,.003),vec3(.32,.12,.039),dust*fibre);
         if(end)bark=mix(vec3(.095,.033,.009),vec3(.45,.204,.071),fibre)*(1.-cut);
         vec3 carbon=mix(vec3(.005,.003,.004),vec3(.085,.068,.058),pow(dust,2.));
         carbon+=vec3(.168,.154,.143)*smoothstep(.607,.885,dust+.42*(ash-.31)+.054*pat.a)*(.55+.67*grit);
         tint=mix(bark,carbon,bed?1.:scorch)*(.53+.47*base.r);
         tint*=max(.09,.26+height-.58*splits);
         // A slowly travelling oxygen front under the faster flame flicker.
         float breath=fractal(local.xz*.049+vec2(tm*.076,-tm*.041)+.11*local.y);
         float heatZone=clamp(.09+.98*breath+.47*(g-.5)+.12*pop,0.,1.);
         float hot;
         if(bed){
           float open=1.-smoothstep(.79,1.52,local.y);
           float under=.22+.78*(1.-max(0.,n.y));
           float coal=smoothstep(.34,.9,base.r*(.17+.85*heatZone));
           hot=(.27+.73*core)*heatZone*(.63*open+coal*(.102+.65*under+.52*splits));
           hot*=1.-smoothstep(13.,18.,radial);
           occlusion=.47+.53*smoothstep(.91,2.08,local.y);
         }else{
           float deep=smoothstep(.19,.80,splits+.14*(ash-.5));
           float below=(1.-smoothstep(-.7,.46,n.y))*smoothstep(3.,6.,local.y);
           hot=(.53*core+.47*scorch)*heatZone*((1.02*deep+.107*splits)*(.49+.69*breath)+.12*below+.033*(1.-cool));
           hot+=.16*below*core*(1.-dust);
         }
         float l=min(1.32,max(0.,hot)*(.72+.29*pulse));
         emit=vec3(4.38*l*l+.18*l,.506*l*l*l,.027*l*l*l*l);
       }
       float angle=max(0.,dot(n,normalize(light)));
       float flame=angle*min(1.73,307./(dot(light,light)+26.))*pulse;
       vec3 key=vec3(.24,.28,.46)*(.66+.31*n.y);
       key+=vec3(.73,.53,.42)*max(0.,dot(n,normalize(vec3(.44,.79,.23))));
       vec3 c=tint*(key+flame*vec3(3.85,1.12,.255))*occlusion+emit;
       gl_FragColor=vec4(c,1.);
       #include <colorspace_fragment>
     }`});
 const base=group(root);
 function rock(g,kind,x,y,z,brightness,offset=0){
   const p=g.attributes.position;
   const colors=new Float32Array(3*p.count);
   for(let i=0;i<p.count;i++){
     const a=p.getX(i),b=p.getY(i),c=p.getZ(i);
     if((kind===0||kind===1)&&g.type!=='CylinderGeometry'){
       const bend=1+.091*sin(a*5+c*2+x)+.065*cos(c*8+b*3+y)+.045*sin(a*12+b*6);
       const value=u=>Math.sign(u)*pow(Math.abs(u),.78)*bend;
       p.setXYZ(i,value(a),value(b),value(c));
     }
     colors[i*3]=brightness;colors[i*3+1]=kind;colors[i*3+2]=offset;
   }
   g.setAttribute('color',new T.BufferAttribute(colors,3));
   g.computeVertexNormals();
   return mesh(base,g,stone,x,y,z);
 }
 rock(new T.CylinderGeometry(18.8,18.25,.65,48),1,0,.34,0,.08);
 const ringCount=17;
 for(let i=0;i<ringCount;i++){
   const a=i*tau/ringCount,r=19.3+.7*rand(),h=1.87+rand()*1.46;
   const obj=rock(new T.IcosahedronGeometry(1,2),0,r*sin(a),h*.65,r*cos(a),.49+.88*rand());
   obj.rotation.set(.3*(rand()-.5),a,.35*(rand()-.5));
   obj.scale.set(3.5+.6*rand(),h,2.67+rand()*.94);
 }
 for(let i=0;i<163;i++){
   const a=i*2.39,r=16*Math.sqrt((i+.5)/163),u=.67+rand()*1.42;
   const o=rock(new T.IcosahedronGeometry(1,0),1,r*sin(a),.7+rand()*.37,r*cos(a),.16+1.63*rand());
   o.scale.set(u,u*(.62+.21*rand()),u*(.7+.3*rand()));o.rotation.y=a;
 }
 // Use the same boundary vertices for the sawn ends as for the bark. The
 // flattened side and chipped ends break the silhouette of a perfect dowel.
 const chips=kit.rng(35931);
 function log(x,y,z,angle,length,radius,slant){
   const N=48,M=17;
   const g=new T.CylinderGeometry(radius*.86,radius,length,N,M,true);
   const p=g.attributes.position,uv=g.attributes.uv,phase=rand()*tau;
   const offset=chips(),chip=Array.from({length:N},()=>chips()-.5);
   for(let i=0;i<p.count;i++){
     const t=uv.getX(i)*tau,s=uv.getY(i),k=i%(N+1)%N;
     const raw=1+.06*sin(6*t+phase)+.026*cos(12*t+phase+s)+.061*chip[k]+.034*sin(s*9.+phase)+.023*(chips()-.5);
     const scale=min(raw,.72/max(.01,cos(t-phase)));
     const end=.28*sin(t*3+s*7)+.42*chip[k]+.16*sin(t*11);
     p.setXYZ(i,p.getX(i)*scale,p.getY(i)+end,p.getZ(i)*scale);
     if(i%(N+1)===N)p.setXYZ(i,p.getX(i-N),p.getY(i-N),p.getZ(i-N));
   }
   const wood=rock(g,2,x,y,z,.62+rand(),offset);
   wood.rotation.set(0,angle,PI/2+slant,'YXZ');
   for(const sign of [1,-1]){
     const disk=new T.CircleGeometry(1,N),cap=disk.attributes.position,map=disk.attributes.uv;
     const first=sign===1?0:M*(N+1);
     cap.setXYZ(0,0,sign*length*.5,0);map.setXY(0,0,0);
     for(let j=0;j<=N;j++){
       const i=first+(sign>0?j:N-j);
       cap.setXYZ(j+1,p.getX(i),p.getY(i),p.getZ(i));
       map.setXY(j+1,p.getX(i)/radius,p.getZ(i)/radius);
     }
     rock(disk,3,x,y,z,.95,offset).quaternion.copy(wood.quaternion);
   }
 }
 log(-5.6,2.2,0,1.39,23,1.93,.11);
 log(5.3,2.3,-1.4,1.66,24,1.86,.03);
 log(0,4.78,-4.56,-.17,24,1.86,0);
 log(.45,4.97,3.55,.19,25.8,1.95,0);
 log(-.61,7.47,.41,.87,19.7,1.55,.19);
 log(2.65,7.32,-2.33,1.12,17.6,1.38,.11);
 // Fallen char scales and spent kindling. Merge into the existing opaque batch.
 for(let i=0;i<118;i++){
   const a=chips()*tau,r=7+chips()*10.4;
   const o=rock(new T.IcosahedronGeometry(1,0),1,r*sin(a),1.05+chips()*.45,r*cos(a),.17+chips()*.83);
   o.scale.set(.14+.61*chips(),.042+.25*chips(),.23+.94*chips());
   o.rotation.set(.5-chips(),tau*chips(),chips()-.5);
 }
 kit.batch(base);
 }

 // Share one mesh per translucent layer, with a stable seed per instance.
 const makeInst=(geometry,data,attr,shader)=>{
   geometry.setAttribute(attr,new T.InstancedBufferAttribute(Float32Array.from(data.flat()),4));
   const m=add(root,new T.InstancedMesh(geometry,shader,data.length));
   if(distant)m.boundingSphere=new T.Sphere(new T.Vector3(0,16,0),36);
   else m.frustumCulled=false;
   return m;
 };
 // Thin, folded reaction fronts anchored in the gaps between the billets.
 // A parcel sampled higher in a tongue uses the earlier wind at its root.
 // The UVs travel with it; upper filaments can detach as fuel runs out.
 const tongues=[
   [-5.4,5.0,1.76,0],[1.3,6.55,-.72,1],[6.4,4.48,.3,2],
   [-3.32,4.68,-5.2,3],[3.8,4.8,4.25,4],[-8.65,3.08,-.46,5],
   [-1.8,5.12,3.9,6],[7.73,4.46,-3.3,7],[-4.45,2.66,5.66,8],
   [.12,3.2,-3.93,9],[-6.9,4.42,-3.51,10],[.85,4.39,5.72,11],
   [5.6,2.15,6.04,12],[-2.45,6.88,-.98,13],[8.41,3.28,2.93,14],
   [4.34,6.1,-3.7,15],[-7.46,2.16,4.96,16],[2.64,5.3,2.61,17],
   [-10.46,3.44,-3.63,18],[-.6,2.2,6.67,19],[9.98,2.09,-.16,20],
   [-4.2,5.36,2.9,21],[3.5,3.16,-6.33,22],[1.8,6.62,.33,23]
 ];
 const blaze=makeInst(new T.PlaneGeometry(1,1,distant?5:17,distant?10:34),tongues,'fireSeed',new T.ShaderMaterial({
   uniforms:fireUniforms,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
   blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
   vertexShader:air+`
     attribute vec4 fireSeed;
     varying vec4 plume;
     varying vec2 advect;
     void main(){
       vec3 root=fireSeed.xyz;
       float k=fireSeed.w;
       float x=uv.x*2.-1.,y=uv.y;
       float strength=clamp(1.12-.072*length(root.xz),.29,1.);
       float r=k*2.39996;
       float now=tm*(.91+.18*cos(r*3.47));
       float phase=k*11.7+now*7.28;
       float age=now-y*(.43+.13*strength);
       float u=age*7.28+k*11.7;
       float span=sin(u)+.53*sin(1.897*u+3.58*k)+.24*cos(3.36*u);
       float size=1.+.11*sin(phase*.71)+.086*sin(phase*1.43+.2)+.046*span;
       float height=(4.32+13.8*strength)*size*(.87+.19*cos(k*4.816)+.12*pop);
       vec3 dx=root.x-vec3(-2.2,1.,4.2);
       float flash=dot(flare,exp(-.092*(dx*dx+root.z*root.z)));
       height+=5.1*flash;
       float width=(1.65+1.48*strength+.64*cos(k*9.13))*(.92+.22*sin(u*2.4));
       float twist=.66*sin(r+age*5.52)+y*.64*sin(u)+.44*sin(k*5.341);
       float along=x*width*(1.02-.42*y);
       float fold=(.34*x*x+.20*sin(5.1*x+u)+.18*cos(3.1*x+u*1.8))*width;
       vec2 sheet=mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*vec2(along,fold);
       vec2 bend=vec2(span,sin(u*.85+.53)*.88+.32*cos(u*2.19));
       vec2 drift=(.14+1.58*y)*bend+draft*y*y*(.88+strength);
       vec2 axis=root.xz*(1.-.32*y*y)+drift;
       vec3 point=vec3(axis.x+sheet.x,root.y+y*height,axis.y+sheet.y);
       plume=vec4(x,y,strength+1.38*flash,k);
       advect=vec2(x*.17+k*.361+sin(1.64*age)*.046,y*.74-.96*now+r);
       gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
     }`,
   fragmentShader:air+`
     varying vec4 plume;
     varying vec2 advect;
     void main(){
       float x=plume.x,y=plume.y,k=plume.w;
       // Feather foreshortened folds, especially in the low fireplace lens.
       float footprint=length(vec2(fwidth(x),fwidth(y)*3.));
       vec3 a=eddy(advect);
       vec3 b=eddy(advect*vec2(1.93,1.43)+vec2(.08*tm,-.33*tm)+a.rg*.14);
       float swirl=.83*a.x+.46*b.x+.49*a.b+.16*b.b;
       float flank=abs(x+swirl*(.39+.91*y));
       float fuel=.70-.958*y-.643*flank+.46*a.b+.254*b.b+.19*a.y+.09*sin(6.*x-11.*y+tm*6.+k);
       float aa=min(.115,.56*fwidth(fuel));
       float edge=smoothstep(-.033-aa,.148+aa,fuel);
       float band=1.-smoothstep(.024,.175,abs(fuel-.067));
       float foot=smoothstep(.0,.135,y);
       float mask=foot*(1.-smoothstep(.065,.35,footprint/(1.+lightMode)))*(1.-smoothstep(.78,.992,y))*(1.-smoothstep(.68,1.,abs(x)));
       float blue=(1.-smoothstep(.034,.154,y+.061*a.r))*smoothstep(.04,.21,flank)*(.43+.21*cos(k));
       float body=smoothstep(.039,.456,fuel);
       float core=body*body*(.93+.67*a.g);
       float lace=band*(.35+.65*foot);
       float light=mask*edge*(.78+.22*cos(k*19.1))*(1.08-.52*y);
       vec3 c=vec3(1.53,.081,.001)+body*vec3(.9,.33,.025)+core*vec3(.65,.929,.185);
       c+=lace*vec3(1.26,.36,.028);
       c=mix(c,vec3(.08,.36,.81),blue);
       float hollow=1.-.27*core*(1.-smoothstep(.17,.41,y));
       float power=light*(.405+.14*plume.z)*pulse*hollow*(1.+.33*min(1.,lightMode));
       gl_FragColor=vec4(c*power,power*.57);
       #include <colorspace_fragment>
     }`}));
 blaze.renderOrder=2;
 // Long smoke filaments keep their roots on the char. Condensation
 // starts independently above the fish and dies out with the serving.
 const mistData=[
   [-8,5,-3,.24],[8.5,4,-2,.66],[-3,18.8,-.7,1.16],[2,8,-3,.01],
   [5,18.5,-.52,1.73],[-6.7,5.2,1,.83],[7.8,4.6,-1,.42],[.7,19,.03,1.48]
 ];
 const steam=makeInst(new T.PlaneGeometry(1,1,distant?3:8,distant?9:21),mistData,'hazeSeed',new T.ShaderMaterial({
   uniforms:fireUniforms,transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,
   vertexShader:air+`
     attribute vec4 hazeSeed;
     varying vec4 veil;
     varying vec2 roll;
     void main(){
       float k=hazeSeed.w,food=step(1.,k),x=2.*uv.x-1.,h=uv.y;
       float phase=tm*(.84+.32*fract(k));
       float age=phase-h*(2.04-.71*food);
       float a=2.26*age+33.2*k;
       float lift=h*(32.-13.*food+4.*sin(k*37.));
       float width=(1.21+.82*fract(k)+h*8.)*(1.-.32*food);
       vec3 p=hazeSeed.xyz;
       p.x+=(sin(a)*1.82+sin(1.71*a)*.74)*sqrt(h)+h*h*(6.+4.6*sin(age*1.06))+draft.x*h;
       p.z+=2.57*h*cos(a*.72)+draft.y*h;
       p+=vec3(width*x,lift,.68*sin(3.*x+a));
       float birth=.54+.33*sin(a*.61)+.14*cos(a*1.79);
       veil=vec4(x,h,food,birth);
       roll=vec2(.19*x+.16*sin(a*.53)+k,h*.92-.39*phase+k*2.);
       gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
     }`,
   fragmentShader:air+`
     varying vec4 veil;
     varying vec2 roll;
     void main(){
       float x=veil.x,y=veil.y,food=veil.z;
       vec3 v=eddy(roll);
       vec3 fine=eddy(roll*1.89+vec2(tm*.034,-tm*.095)+v.rg*.15);
       float spine=x+.88*v.x+.36*fine.g;
       float cloudlet=.41+v.b+.68*fine.b;
       float fold=abs(spine+.53*v.y+.24*fine.b);
       float ridge=1.-smoothstep(.0,.18,fold);
       float edge=1.-smoothstep(.06,.77,abs(spine));
       float mask=edge*(1.-smoothstep(.65,1.,abs(x)))*smoothstep(0.,.17,y)*(1.-smoothstep(.22,.97,y));
       float d=mask*(.085+.62*smoothstep(.093,.81,cloudlet)+.50*ridge)*veil.w;
       vec3 smoke=mix(vec3(.88,.39,.135),vec3(.32,.368,.46),smoothstep(.05,.43,y));
       vec3 colour=mix(smoke,vec3(.86,.73,.58),food);
       float density=mix(.292,.146*sizzle,food);
       gl_FragColor=vec4(colour,d*density);
       #include <colorspace_fragment>
     }`}));
 steam.renderOrder=4;
 // The permanent shore fire already has its own split wood, rock ring,
 // sparks and light. Reuse just the moving fronts and wisps in both passes.
 if(distant){
   blaze.count=14;steam.count=4;lightMode.value=3.3;
   return {root,update(t,wind){
     clock.value=t;heat.value=flicker(t);
     draft.value.set((wind?.x??-1)*1.65+.86*sin(2.1*t),(wind?.y??0)*1.65+.58*cos(3.2*t));
     return heat.value;
   }};
 }
 function flicker(t){return 1+.081*sin(9.31*t)+.048*sin(17.6*t)+.052*sin(3.58*t);}
 // Two populations: isolated entrained cinders and short, correlated bursts.
 // Derive the shutter streak from projected travel. The same clock is used
 // when paused, without a simulation state or per-frame particle uploads.
 const sparkData=Array.from({length:104},()=>[rand(),rand(),rand(),rand()]);
 // Reserve three fine spatter trails per bead in both quality modes.
 for(let i=0;i<9;i++)sparkData.unshift([rand(),-(1+i%3),rand(),rand()]);
 const sparks=makeInst(new T.PlaneGeometry(1,1),sparkData,'sparkSeed',new T.ShaderMaterial({
   uniforms:fireUniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   vertexShader:air+`
     attribute vec4 sparkSeed;
     varying vec2 st;varying vec3 energy;
     vec3 arc(vec4 k,float f,float burst,float side,float spin){
       float lift=(9.+23.*k.x)*(1.26*f-.39*f*f);
       float kick=burst*(1.-exp(-8.*f));
       float x=mix((k.z-.5)*17.,side*3.4,burst)+kick*(k.z-.5)*10.;
       float z=mix((k.w-.5)*10.,2.,burst)+kick*(k.w-.5)*6.;
       float a=spin+f*(3.4+k.y*3.2);
       vec2 drift=draft*f*f*1.4+vec2(sin(a),cos(a*.83))*(.16+1.56*f);
       return vec3(x+drift.x,4.92+lift+2.*kick,z+drift.y);
     }
     void main(){
       vec4 k=sparkSeed;
       float burst=step(.74,k.y);
       float seconds=mix(tm*(.54+.79*k.w)+k.x*7.,burstPhase-.366-.034*k.z,burst);
       float cycle=floor(seconds);
       float f=fract(seconds)*(1.+burst*(2.6+1.85*k.z));
       float side=sin(81.5*cycle+2.4);
       float spin=k.z*17.8+34.45*cycle;
       float spread=mix(1.,.16+.84*smoothstep(-.91,.72,side+.3*k.x),burst);
       vec3 p=arc(k,min(1.,f),burst,side,spin);
       vec4 pos=modelViewMatrix*vec4(p,1.);
       vec3 d=arc(k,min(1.,f)+.014,burst,side,spin)-p;
       if(k.y<0.){
         int j=int(-k.y)-1;
         f=clamp((impact[j]-.035*k.z)*3.8,0.,1.);
         vec2 scatter=vec2(cos(29.*k.x),sin(29.*k.x))*(1.7+k.z*3.1);
         p=vec3(1.+3.2*(float(j)-1.),7.3,.43);
         p.xz+=scatter*f+draft*.22*f*f;
         p.y+=f*(9.+6.*k.w-7.*f);
         pos=modelViewMatrix*vec4(p,1.);
         d=vec3(scatter.x,9.+6.*k.w-14.*f,scatter.y)*.034;
         spread=.95;
       }
       vec2 move=(modelViewMatrix*vec4(d,0.)).xy;
       vec2 dir=normalize(move+vec2(0.,.001));
       float blink=.18+.82*abs(sin(k.w*23.+(10.+k.z*11.)*tm));
       float wide=.071+.133*k.w*k.w;
       float trail=wide+(.19+.63*k.x)*(.68+.32*blink)*min(1.,length(move)*3.);
       pos.xy+=(vec2(dir.y,-dir.x)*position.x*wide+dir*position.y*trail)*length(modelMatrix[0].xyz);
       float live=smoothstep(.0,.093,f)*(1.-smoothstep(.25+k.w*.18,.99,f));
       float bright=spread*(.22+.78*smoothstep(-.62,.96,sin(spin*4.34)+k.x*.3))*(.57+1.12*k.x);
       float temp=clamp(.81-.68*f+.26*k.z+.21*burst,0.,1.);
       energy=vec3(6.3,.26+2.51*temp*temp,.35*pow(temp,5.))*bright*blink*live;
       st=position.xy;
       gl_Position=projectionMatrix*pos;
     }`,
   fragmentShader:`
     varying vec2 st;varying vec3 energy;
     void main(){
       float r=dot(st,st);
       gl_FragColor=vec4(energy*(1.-smoothstep(.004,.25,r))*(1.+st.y),1.);
       #include <colorspace_fragment>
     }`}));
 sparks.renderOrder=3;
 const fireLight=add(root,new T.PointLight(0xff9c45,1600,136,2),0,13.2,0);
 const aura=add(root,kit.glow(0xff6e11,38,.39),0,8.7,4.6);

 // Wrought iron rests stay behind when the player lifts the spit.
 const metal=(color,roughness=.4,metalness=.47)=>new T.MeshStandardMaterial({color,roughness,metalness});
 const iron=metal(0x362c27,.59),brass=metal(0xda8b36,.32,.56),grip=kit.wood(0x693316),bamboo=kit.wood(0xc38f51);
 const stand=group(root),spit=group(root,0,18.4,0),hardware=group(spit);
 const rod=(p,m,x,y,z,r,h,tilt=0,r2=r)=>{
   const obj=mesh(p,new T.CylinderGeometry(r,r2,h,20),m,x,y,z);
   obj.rotation.z=tilt;return obj;
 };
 for(const side of [-1,1]){
   const x=side*15.5;
   rod(stand,iron,x,8.68,0,.356,17.35,0,.48);
   for(const height of [6.5,7,15.5,16.2,16.7])rod(stand,brass,x,height,0,.47,.22);
   for(const q of [-1,1]){
     const arm=rod(stand,iron,x,18,q*.89,.225,2.93);
     arm.rotation.x=.63*q;
     const cap=rod(stand,brass,x,19.2,q*1.77,.22,.32,0,.27);
     cap.rotation.x=arm.rotation.x;
   }
 }
 rod(hardware,bamboo,0,0,0,.285,39.5,PI/2);
 rod(hardware,bamboo,-20.8,0,0,.015,2.4,PI/2,.28);
 rod(hardware,grip,21.2,0,0,.84,6.6,PI/2,1.11);
 for(const x of [18.1,18.58,23.9,24.42])rod(hardware,brass,x,0,0,x<20?.94:1.17,.246,PI/2);
 for(let i=0;i<14;i++)rod(hardware,grip,19.25+i*.28,0,0,.96+.018*i,.17,PI/2);
 kit.batch(stand);kit.batch(hardware);
 // Keep the caught specimen's actual body mesh, markings and seed. Raking
 // light and the heat pass are added to this individual material only.
 const crust=`
    vec2 uvFood=co;
    vec2 scaled=vec2(uvFood.x,uvFood.y*1.32);
    vec4 dust=texture2D(cloud,scaled*vec2(2.2,1.54)+mark*.0093);
    float dry=.42*dust.r+.27*dust.g+.18*dust.b+.13*dust.a;
    float hot=smoothstep(.025,.96,roast+(dry-.5)*.43);
    float burn=smoothstep(.59,.92,roast*.61+dry*.38);
    float hFood=cos(6.283185*uvFood.y);
    vec3 baked=mix(vec3(.835,.372,.103),vec3(.247,.076,.026),smoothstep(-.85,1.,hFood));
    float crustLight=clamp(dot(n,normalize(vec3(.2,.71,.55))),0.,1.);
    baked*=.38+.75*dry+.32*dust.a+.18*dust.b;
    baked+=.12*min(c,vec3(1.));
    baked=mix(baked,vec3(.082,.029,.008),burn*.62);
    if(kind<.5){
      // Three scored diagonal cuts. Puff and pearl the exposed flesh as
      // the glaze reduces in the heat. The dark edges touch the skin.
      float arc=uvFood.x-.064*hFood+.005*(dust.b-.5);
      float d=abs(fract(arc*6.25+.03)-.5);
      float blade=(1.-smoothstep(.14,.23,d))*step(.32,arc)*step(arc,.791)
                *(1.-smoothstep(.42,.72,abs(hFood+.06)));
      float pale=(1.-smoothstep(.038,.132,d))*(1.-smoothstep(.30,.63,abs(hFood+.04)));
      float glint=.26+.74*pow(1.-abs(2.*dry-1.),4.);
      baked*=1.-.78*blade;
      baked+=vec3(1.13,.604,.175)*pale*blade*glint;
      vec2 s=vec2(uvFood.x*30.,uvFood.y*27.);
      s.x+=mod(floor(s.y),2.)*.5;
      baked*=.88+.21*smoothstep(.31,.53,length(fract(s)-.46));
      vec4 grain=texture2D(cloud,uvFood*vec2(6.1,3.7)+mark*.027);
      float crisp=smoothstep(.55,.76,grain.b*.47+grain.r*.2+grain.a*.33);
      baked*=1.-.65*crisp;
      baked+=vec3(1.,.75,.49)*.6*smoothstep(.74,.95,grain.a)*(.48+crustLight);
      baked+=vec3(.99,.61,.17)*.42*step(.87,dust.a)*(.28+crustLight);
      // Keep a hint of the pearlescent pattern between the darkened scales.
      baked+=.13*min(c,vec3(1.1))*smoothstep(.30,.89,dry);
    }else if(kind<2.5){
      baked=mix(vec3(.66,.22,.033),vec3(.066,.017,.004),pow(uvFood.x,1.34));
      baked*=.83+.32*cos(uvFood.y*119.38);
      baked*=1.-.45*smoothstep(.75,1.,uvFood.x)*dust.b;
    }else if(kind<3.5){
      baked=mix(vec3(.032,.018,.011),vec3(.93,.648,.364),min(1.,dot(pigment,vec3(.92,.75,.42))));
    }else baked*=.73;
    float fireUnder=.15+.81*max(0.,-n.y)+.27*rim;
    vec3 warm=vec3(1.6,.613,.139)*fireUnder*pulse;
    float gloss=pow(max(0.,dot(n,normalize(eye+vec3(.56,.83,.21)))),36.);
    float lower=pow(max(0.,dot(n,normalize(eye+vec3(.15,-.87,.21)))),24.);
    float lacquer=(.22+dry*.59)*(.2+1.02*dust.b);
    c=mix(c*vec3(1.,.88,.77)+c*warm*.58,baked*(vec3(.65+.56*crustLight)+warm),hot);
    c+=hot*lacquer*(gloss*vec3(1.1,.89,.65)+lower*pulse*vec3(1.9,.71,.056));
    gl_FragColor=vec4(c,1.);
 `;
 // Beads of cooking oil cling briefly to the underside before falling.
 const oil=new T.MeshStandardMaterial({color:0xf6a033,metalness:.45,roughness:.11,emissive:0xbf5c0b});
 const beads=add(root,new T.InstancedMesh(new T.SphereGeometry(1,9,7),oil,3));
 beads.frustumCulled=false;
 const droplet=new T.Object3D();
 let meal=null,lightPower=1560;
 function start(record){
   meal?.dispose();
   if(!record){meal=null;return;}
   meal=createPrizeFish(kit,record,true);
   const fish=meal.root,coat=fish.material;
   const size=min(27.5,20+Math.sqrt(max(1,record.cm))*.88);
   fish.scale.setScalar(size);
   // The first vertex of the lathed body is the snout. Use its height
   // after normalising the bounding box, including asymmetric dorsal fins.
   fish.position.y=-fish.geometry.attributes.position.getY(0)*size;
   spit.add(fish);
   coat.transparent=false;
   Object.assign(coat.uniforms,uniforms);
   coat.fragmentShader=common+coat.fragmentShader.replace('gl_FragColor=vec4(c,opacity);',crust);
 }
 const powerByTime=[1460,1180,1770,1900];
 function weather(environment){
   lightPower=powerByTime[environment.time];
 }
 function update(t,cook,serve,lightweight,live=window.lakeSkyBlend?.(),wind){
   clock.value=t;brown.value=cook;
   // Phase comes only from the meal clock; photo pause and replay remain exact.
   const phase=t*.313+.097*sin(t*1.43)+.133*sin(t*.87),fract=phase-Math.floor(phase);
   burstPhase.value=phase;
   pop.value=1-smooth(Math.abs(fract-.38)*10);
   draft.value.set((wind?wind.x*1.25:1.1)+1.21*sin(t*1.11)+.68*cos(t*2.32)+.26*sin(t*4.16),
     .54*sin(t*.84)+(wind?wind.y*.78:0));
   sizzle.value=meal?smooth((cook-.22)/.6)*(1.-serve):0;
   lightMode.value=lightweight?1:0;
   heat.value=flicker(t);
   spit.visible=!!meal&&serve<1;
   const f=smooth(serve);
   spit.rotation.set(.08+PI*(smooth((cook-.126)/.236)+smooth((cook-.597)/.248)),.35*f,f*.2,'YXZ');
   spit.position.set(31*f,18.4+23*f,26*f);
   beads.visible=!!meal&&cook>.23&&serve<.05;
   impact.value.set(1,1,1);flare.value.set(0,0,0);
   let kick=0;
   if(beads.visible){
     for(let i=0;i<3;i++){
       const period=1.76+i*.42,phase=(t/period+i*.39)%1;
       // The bead reaches the hot wood at phase .93. Reconstruct elapsed
       // time across wraparound, without enqueuing events during photo pause.
       const age=((phase+.07)%1)*period;
       if(cook*5.5-.23*5.5>age+.14*period){
         impact.value.setComponent(i,age);
         const flash=smooth(age/.061)*(1-smooth((age-.067)/.29));
         flare.value.setComponent(i,flash);kick+=flash;
       }
       const fall=sat((phase-.79)/.14);
       const r=.147*smooth((phase-.69)/.115)*(1-smooth((phase-.919)/.016));
       droplet.scale.set(r,r*(1.2+1.6*fall),r);
       droplet.position.set((i-1)*3.2+1,17.5-10*fall*fall,.43);
       droplet.updateMatrix();beads.setMatrixAt(i,droplet.matrix);
     }
     beads.instanceMatrix.needsUpdate=true;
   }
   const power=live?powerByTime[live.from]*(1-live.amount)+powerByTime[live.to]*live.amount:lightPower;
   heat.value+=.114*min(1.35,kick);
   fireLight.intensity=power*heat.value;
   fireLight.position.set(.94*sin(4.6*t)+draft.value.x*.42,13.2+.65*sin(8.2*t)+kick,draft.value.y*.35);
   aura.material.opacity=.29*heat.value;
   steam.count=lightweight?5:8;sparks.count=lightweight?71:113;blaze.count=lightweight?16:24;
   return fireLight.intensity;
 }
 return {root,start,weather,update,light:fireLight,flow:fireUniforms.flowAtlas,clock,heat,draft};
};
