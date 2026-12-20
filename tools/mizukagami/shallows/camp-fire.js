'use strict';
// Centimetres. The split logs, fire, spit and coals share one clock so that
// the light on the fish pulses with the draught through the wood.
window.createCampFire=function(kit){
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
   float fleck(vec2 p){return texture2D(cloud,p).a;}
   float fractal(vec2 p){return dot(texture2D(cloud,p).rgb,vec3(.49,.32,.19));}
 `;
 // Procedural granite, black charcoal, and split bark cut to reveal the
 // growth rings on the ends. Vertex colour stores luminance and material.
 const stone=new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexColors:true,
   vertexShader:`
     varying vec3 local,nrm,base;
     varying vec2 st;
     void main(){
       local=position;nrm=normal;base=color;st=uv;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
   fragmentShader:common+`
     varying vec3 local,nrm,base;
     varying vec2 st;
     void main(){
       vec3 n=normalize(nrm);
       vec3 light=vec3(0.,9.,0.)-local;
       float angle=max(0.,dot(n,normalize(light)));
       float flame=angle*min(2.5,335./(dot(light,light)+20.))*pulse;
       vec2 v=(local.xy+local.zy*vec2(.61,.22)+local.zz*vec2(.18,-.53))*.17;
       vec4 pat=texture2D(cloud,v);
       float salt=fleck(v*.41);
       float g=dot(pat.rgb,vec3(.4,.35,.25));
       vec3 tint=vec3(.23,.21,.22);
       vec3 emit=vec3(0.);
       if(base.g<.5){
         // River stones. Weathered facets pick up the blue dusk and the
         // amber direct light from the centre of the fire.
         float veins=abs(sin(local.y*4.+local.x*.45+g*2.));
         float mica=smoothstep(.64,.85,salt)*.24+.19*step(.87,pat.a);
         tint=mix(vec3(.055,.035,.045),vec3(.35,.29,.245),g)*base.r;
         tint*=.35+.35*pat.b+.23*salt+.25*pat.a+.23*veins;
         tint+=vec3(mica)*(.12+g*.29);
         tint*=.32+.68*smoothstep(-.35,2.1,local.y);
       }else{
         float ring=0.,seam=0.,grain=0.,fuel=0.;
         if(base.g<1.5){
           ring=sin(st.x*73.+st.y*.29+g*2.8);
           fuel=smoothstep(.21,.81,pat.r)*(.37+.63*pat.g)*(.41+.59*pat.b);
           seam=smoothstep(.51,.95,pat.b)*.38;
           grain=.18;
         }else if(base.g<2.5){
           // Long grain with staggered, ember-bright shrinkage fractures.
           vec2 p=st*vec2(22.,8.);
           p+=(texture2D(cloud,st*vec2(2.,1.35)).gb-.5)*.45;
           p.y+=fract(floor(p.x)*.61803+base.r)*3.;
           vec2 f=abs(fract(p)-.5);
           grain=.4+.6*fractal(floor(p)*.071);
           ring=.5+.5*cos(p.x*16.+g*5.);
           seam=smoothstep(.425,.498,max(f.x,f.y-.016))*(.25+.75*pat.r);
           fuel=seam*(.26+smoothstep(.1,.75,pat.g))+.09*pat.a;
         }else{
           float r=st.x;
           ring=.5+.5*sin(r*59.+sin(st.y*12.56)+pat.b*1.35);
           grain=.78+.62*ring;
           seam=smoothstep(.82,.88,r);
           fuel=seam*pat.g*.24;
         }
         float charred=smoothstep(9.,17.,length(local.xz));
         tint=mix(vec3(.024,.018,.019),vec3(.22,.095,.039),charred);
         tint*=grain*(.38+.44*ring+.26*pat.a+.2*salt);
         tint+=vec3(.088,.065,.055)*smoothstep(.62,.96,g)*(.25+.72*pat.a);
         float l=fuel*(1.-charred*.95)*base.r*(pulse+.18*sin(tm*2.4+local.x+.2*local.z));
         emit=vec3(2.84*l,.56*l*l,.04*l*l*l);
       }
       vec3 key=vec3(.31,.37,.57)*(.66+.31*n.y);
       key+=vec3(.85,.59,.42)*max(0.,dot(n,normalize(vec3(.44,.79,.23))));
       vec3 c=tint*(key+flame*vec3(4.01,1.27,.29))+emit;
       gl_FragColor=vec4(c,1.);
       #include <colorspace_fragment>
     }`});
 const base=group(root);
 function rock(g,kind,x,y,z,brightness){
   const p=g.attributes.position;
   const colors=new Float32Array(3*p.count);
   for(let i=0;i<p.count;i++){
     const a=p.getX(i),b=p.getY(i),c=p.getZ(i);
     if((kind===0||kind===1)&&g.type!=='CylinderGeometry'){
       const bend=1+.091*sin(a*5+c*2+x)+.065*cos(c*8+b*3+y)+.045*sin(a*12+b*6);
       const value=u=>Math.sign(u)*pow(Math.abs(u),.78)*bend;
       p.setXYZ(i,value(a),value(b),value(c));
     }
     colors[i*3]=brightness;colors[i*3+1]=kind;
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
 function log(x,y,z,angle,length,radius,slant){
   const segments=42,g=new T.CylinderGeometry(radius*.84,radius,length,segments,9,true),p=g.attributes.position,uv=g.attributes.uv;
   const phase=rand()*tau;
   for(let i=0;i<p.count;i++){
     const t=uv.getX(i)*tau,s=uv.getY(i);
     const w=1+.04*sin(6*t+phase)+.035*sin(14*t+phase+s)+.012*sin(21*t+s);
     p.setXYZ(i,p.getX(i)*w,p.getY(i)+.25*sin(t*3+s*7),p.getZ(i)*w);
   }
   const wood=rock(g,2,x,y,z,.62+rand());
   wood.rotation.set(0,angle,PI/2+slant,'YXZ');
   for(const side of [-1,1]){
     const disk=new T.CircleGeometry(side===1?radius*.85:radius,segments),map=disk.attributes.uv;
     for(let i=0;i<map.count;i++)map.setXY(i,i?1:0,i?((i-1)/segments):.5);
     const end=rock(disk,3,x,y,z,.95);
     end.quaternion.copy(wood.quaternion);
     end.translateY(side*length*.5);end.rotateX(side*PI*.5);
   }
 }
 log(-5.6,2.2,0,1.39,23,1.93,.11);
 log(5.3,2.3,-1.4,1.66,24,1.86,.03);
 log(0,4.78,-4.56,-.17,24,1.86,0);
 log(.45,4.97,3.55,.19,25.8,1.95,0);
 log(-.61,7.47,.41,.87,19.7,1.55,.19);
 log(2.65,7.32,-2.33,1.12,17.6,1.38,.11);
 kit.batch(base);

 // Each flame is a waving three-dimensional surface. An advected field
 // erodes its edge, leaving a thin hot internal sheet over the log bed.
 const makeInst=(geometry,data,attr,shader)=>{
   geometry.setAttribute(attr,new T.InstancedBufferAttribute(Float32Array.from(data.flat()),4));
   const m=add(root,new T.InstancedMesh(geometry,shader,data.length));
   m.frustumCulled=false;return m;
 };
 const tongues=[];
 for(let i=0;i<30;i++){
   const a=2.4*i,r=2+9.2*rand(),x=sin(a)*r,z=cos(a)*r;
   tongues.push([x,3.1+rand()*1.2,z,i+rand()]);
 }
 const blaze=makeInst(new T.PlaneGeometry(1,1,28,17),tongues,'fireSeed',new T.ShaderMaterial({
   uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending,
   vertexShader:common+`
    attribute vec4 fireSeed;
    varying vec3 st,p;
    varying float angle;
    void main(){
      vec3 origin=fireSeed.xyz;
      float k=fireSeed.w;
      float j=uv.y,a=uv.x*6.283185;
      float u=tm*(4.3+1.15*sin(k))+k*4.;
      float len=clamp(1.-.056*length(origin.xz),.35,1.);
      float h=(13.6+2.9*sin(12.5*k))*(.38+.62*len)*(.95+.16*sin(u*1.13)+.13*cos(u*1.87));
      float r=(1.65+.64*cos(k*26.))*(1.12-j*.85)*(.88+.19*sin(j*8.-u));
      r*=1.+.19*cos(a*3.+j*5.-u)+.08*sin(a*6.+j*2.-u);
      vec2 drift=vec2(sin(u-j*7.27)+.51*cos(1.4*u-j*13.1),cos(u-j*4.9));
      vec2 centre=origin.xz*(1.-.23*j*j)+(1.18*j+.19)*drift+vec2(j*j*(1.56+sin(tm*2.1)),0.);
      vec3 ring=vec3(r*sin(a),h*j,r*cos(a));
      p=vec3(centre.x,origin.y,centre.y)+ring;
      vec4 view=modelViewMatrix*vec4(p,1.);
      angle=dot(normalize(-view.xyz),normalize(normalMatrix*vec3(sin(a),.13,cos(a))));
      st=vec3(uv,k);
      gl_Position=projectionMatrix*view;
    }`,
   fragmentShader:common+`
    varying vec3 st,p;
    varying float angle;
    void main(){
      float v=st.y;
      vec2 uv=vec2((p.x+.76*p.z)*.063+st.z*.17,v*.85-tm*.67);
      vec3 a=texture2D(cloud,uv).rgb-.5;
      float b=fractal(uv*1.8+vec2(.05*a.g,-tm*.27))-.5;
      float fuel=.72-v+.46*a.r+.19*a.g+.09*a.b+b*.22;
      float sheet=smoothstep(-.07,.15,fuel)*smoothstep(0.,.5,abs(angle))
          *smoothstep(.015,.24,v)*(1.-smoothstep(.82,1.,v));
      float core=smoothstep(.07,.67,fuel)*(.74+.26*abs(angle));
      vec3 c=mix(vec3(1.4,.058,.002),vec3(2.88,.92,.09),core);
      c+=vec3(.99,.81,.35)*pow(core,3.);
      c*=.25+.16*sin(st.z*71.)+.29*max(0.,.55-v);
      gl_FragColor=vec4(c*pulse*sheet,1.);
      #include <colorspace_fragment>
    }`}));
 blaze.renderOrder=2;
 const mistData=[];
 for(let i=0;i<16;i++)mistData.push([(rand()-.5)*14,rand(),rand(),i]);
 const steam=makeInst(new T.PlaneGeometry(1,1),mistData,'hazeSeed',new T.ShaderMaterial({
   uniforms,transparent:true,depthWrite:false,
   vertexShader:common+`
    attribute vec4 hazeSeed;
    varying vec3 st;varying float density;
    void main(){
      float k=hazeSeed.w;
      bool rising=k<5.5;
      float progress=fract(tm*(.39+.19*hazeSeed.y)+hazeSeed.z);
      float a=tm*2.+k*2.4;
      float width=(rising?6.2:4.7)*(1.+progress);
      float y=(rising?8.:18.)+progress*(rising?29.:17.);
      float drift=progress*(2.7*sin(a*.79)+7.8*progress);
      vec3 p=vec3(hazeSeed.x+drift,y,(rising?-2.:.4)+1.1*sin(a));
      vec4 pos=modelViewMatrix*vec4(p,1.);
      pos.xy+=position.xy*vec2(width,width*1.78)*length(modelMatrix[0].xyz);
      density=sin(3.141593*progress)*(rising?.098:.11*smoothstep(.24,.82,roast));
      st=vec3(uv,k);
      gl_Position=projectionMatrix*pos;
    }`,
   fragmentShader:common+`
    varying vec3 st;varying float density;
    void main(){
      vec2 q=vec2(st.x*.64,st.y*.82-tm*.39)+st.z*.13;
      vec3 tex=texture2D(cloud,q).rgb-.5;
      float d=length(vec2(st.x-.5+.47*tex.r+.12*tex.g,st.y-.5)*vec2(1.74,1.));
      float mask=(1.-smoothstep(.08,.51,d))*(1.-smoothstep(.39,.5,abs(st.x-.5)));
      float edge=smoothstep(.11,.53,fractal(q*.83-.12*tex.rg));
      gl_FragColor=vec4(vec3(.67,.65,.68),density*mask*edge);
      #include <colorspace_fragment>
    }`}));
 steam.renderOrder=4;
 const sparkData=Array.from({length:125},()=>[rand(),rand(),rand(),rand()]);
 const sparks=makeInst(new T.PlaneGeometry(1,1),sparkData,'sparkSeed',new T.ShaderMaterial({
   uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   vertexShader:common+`
     attribute vec4 sparkSeed;
     varying vec2 st;varying float amount;
     void main(){
       vec4 k=sparkSeed;
       float f=fract(tm*(.47+.6*k.y)+k.w);
       float a=tm*(2.6+k.z)+k.x*6.28;
       float h=(11.+22.*k.x);
       vec3 p=vec3((k.y-.5)*20.+1.28*sin(a)+6.*f*f,
          4.5+h*(1.3*f-.3*f*f),(k.z-.5)*16.+1.1*cos(a));
       vec4 pos=modelViewMatrix*vec4(p,1.);
       vec2 s=position.xy*vec2(.17,.21+.35*k.y)*(.53+.71*k.z);
       pos.xy+=(s+vec2(s.y*(.44*cos(a)+.39*f),0.))*length(modelMatrix[0].xyz);
       amount=sin(3.141593*f)*(.73+.26*cos(12.*tm+k.z*23.));
       st=position.xy;
       gl_Position=projectionMatrix*pos;
     }`,
   fragmentShader:`
     varying vec2 st;varying float amount;
     void main(){
       gl_FragColor=vec4(vec3(7.4,2.8,.33)*amount*(1.-smoothstep(.17,.5,length(st))),1.);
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
 function update(t,cook,serve,lightweight,live=window.lakeSkyBlend?.()){
   clock.value=t;brown.value=cook;
   heat.value=1+.081*sin(9.31*t)+.048*sin(17.6*t)+.052*sin(3.58*t);
   const power=live?powerByTime[live.from]*(1-live.amount)+powerByTime[live.to]*live.amount:lightPower;
   fireLight.intensity=power*heat.value;
   fireLight.position.x=.94*sin(4.6*t);fireLight.position.y=13.2+.65*sin(8.2*t);
   aura.material.opacity=.45*heat.value;
   spit.visible=!!meal&&serve<1;
   const f=smooth(serve);
   spit.rotation.set(.08+PI*(smooth((cook-.126)/.236)+smooth((cook-.597)/.248)),.35*f,f*.2,'YXZ');
   spit.position.set(31*f,18.4+23*f,26*f);
   beads.visible=cook>.23&&serve<.05;
   if(beads.visible){
     for(let i=0;i<3;i++){
       const phase=(t/(1.76+i*.42)+i*.39)%1;
       const fall=sat((phase-.79)/.14);
       const r=.129*smooth((phase-.69)/.115)*(1-smooth((phase-.88)/.045));
       droplet.scale.set(r,r*(1.2+1.6*fall),r);
       droplet.position.set((i-1)*3.2+1,17.5-10*fall*fall,.43);
       droplet.updateMatrix();beads.setMatrixAt(i,droplet.matrix);
     }
     beads.instanceMatrix.needsUpdate=true;
   }
   steam.count=lightweight?10:16;sparks.count=lightweight?65:125;blaze.count=lightweight?20:30;
   return fireLight.intensity;
 }
 return {root,start,weather,update};
};
