'use strict';
// The catchable populations share the depth and refraction pass with the lake bed.
// Each species is one instanced draw, including fins, barbels and eyes.
window.createShoalModels=function(scene,kit){
 const scale=new THREE.Vector3();
 const T=THREE,{PI,sin,cos,pow,abs}=Math;
 const root=new T.Group(),batches=new Map(),pose=new T.Matrix4();
 root.name='湖の魚影';scene.add(root);
 const dark={value:0},sun=scene.children.find(o=>o.isDirectionalLight&&o.castShadow);
 const keyLight={value:new T.Vector3(.34,1,.22).normalize()},tint={value:new T.Color()};
 function silhouette(id,body){
   const cat=id===13||id===27||id===49,sturgeon=id===21||id===31||id===48;
   const carp=body===4&&(id<33||id===36||id===54),ray=id===52;
   const veil=id===24||id===25||id===30||id===32||id===54;
   const profiles=window.lakeFishProfiles;
   // The original five catches use hand-shaped bodies in the aquarium.
   const [height,ratio,span,start,end,rise,sweep,tail,core,wing]=profiles[id]||profiles[[9,12,14,19,7][id]];
   const waist=height*ratio;
   const points=[],coords=[],parts=[],triangles=[];
   function patch(kind,n,m,point){
     const first=parts.length;
     for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
       const u=i/n,v=j/m,k=first+i+j*(n+1);
       points.push(...point(u,v));coords.push(u,v);parts.push(kind);
       if(i&&j)triangles.push(k-n-2,k-1,k,k,k-n-1,k-n-2);
     }
   }
   // +X bow. Broad shoulders taper to the narrow hinge of the tail.
   const radius=u=>pow(sin(PI*u),cat?.43:sturgeon?.94:.66)*(1.51-1.22*u)+.14*u*u*u;
   const back=u=>.014*sin(u*5);
   function skin(u,a){
     const r=radius(u);
     return [.5-span*u,back(u)+height*r*cos(a),waist*r*sin(a)];
   }
   const sections=32,around=20;
   patch(0,sections,around,(u,v)=>skin(u,2*PI*v));
   function sail(start,end,h,tilt=.04){
     const comb=h>0&&[11,23,26,32,33,34,40,54].includes(id);
     patch(1,5,comb?33:18,(u,v)=>{
       const f=start+(end-start)*v,p=skin(f,h>0?0:PI);
       const w=pow(sin(PI*v),.61)*(1.4-.8*v);
       p[0]-=w*u*tilt;p[1]=.93*p[1]+w*u*h*(comb?1+.19*cos(22*PI*v):1);
       return p;
     });
   }
   if(!ray){
     sail(start,end,rise,sweep);
     sail(cat?.41:.65,.89,id===44||id===53?-.032:-.061);
   }
   if([10,20,33,35,40,51].includes(id))sail(.51,.746,.062,.029);
   if([1,2,3,12,15,16,17,18,19,28,29,30,39,41,43,46].includes(id))sail(.75,.86,.035);
   if(id===32||id===54)sail(.055,.255,.061,.086);
   if(id===53)sail(.04,.14,.112,.151);
   if(id===37)patch(1,10,6,(u,v)=>{
     const r=.018*(1-u);
     return [.459+.294*u,.005+.022*u+r*cos(2*PI*v),r*sin(2*PI*v)];
   });
   for(const side of [-1,1]){
     if(ray){
       // The ray flaps the whole edge of its disc instead of two small fins.
       patch(2,12,28,(u,v)=>{
         const p=skin(.07+.91*v,side*PI*.5),tip=pow(sin(PI*v),1.4)*u;
         p[0]-=.08*tip;p[2]+=side*.18*tip;p[1]+=.034*tip;
         return p;
       });
       const eye=skin(.166,side*.227);
       patch(3,6,18,(u,v)=>[eye[0]+.022*u*cos(2*PI*v),eye[1]+.013*(1-u*u),eye[2]+.022*u*sin(2*PI*v)]);
       continue;
     }
     for(const fore of [true,false]){
       patch(2,6,12,(u,v)=>{
         const p=skin((fore?.303:.553)+.048*v,side*((fore?1.69:2.28)+v*.25));
         const taper=veil?.38+.68*pow(sin(v*PI),.63):.72+.28*sin(v*PI);
         const d=(fore?.218:.137)*wing*u*taper;
         if(id===50&&fore){
           p[0]-=d*(1.37-.6*v);p[2]+=side*d*(.91-.45*v);p[1]+=d*(.41-.48*v);
           return p;
         }
         p[0]-=d*(1-.53*v);p[1]-=d*(.04+.45*v);p[2]+=side*(.54*d-.005);
         if(veil){
           p[0]-=.22*d*u;p[1]+=.31*d*sin(5*u);p[2]+=side*.13*d*sin(3*u);
         }
         return p;
       });
     }
     const eye=skin(sturgeon?.201:.13,side*1.08);
     patch(3,6,18,(u,v)=>{
       const r=.032*u,x=r*cos(v*2*PI),y=r*sin(v*2*PI);
       return [eye[0]+x,eye[1]+y,eye[2]+side*(.014-.012*u*u-.26*x-.33*y)];
     });
     if(cat||carp||sturgeon)patch(4,10,4,(u,v)=>{
       const r=.004*(1-.9*u);
       return [.466-u*(cat?.284:sturgeon?.055:.17),-.013-.074*sin(2.4*u)+r*cos(v*2*PI),
          side*(.025+u*(cat?.19:sturgeon?.026:.077)+r*sin(v*2*PI))];
     });
     if(id===27||id===32||id===49||id===54){
       // Two broad, trailing whiskers visible from above.
       const long=cat?.49:.38;
       patch(4,16,4,(u,v)=>{
         const r=.008*(1-.75*u);
         return [.47-u*long,.041+.05*sin(PI*(u*2.1-.3))+r*cos(2*PI*v),
           side*(.017+.18*sin(1.78*u)+.012*sin(7*u)+r*sin(2*PI*v))];
       });
     }
   }
   // Ridged bony plates catch light as the sturgeon rolls. Each joins the
   // same indexed buffer as its body so the school still takes one draw.
   if(sturgeon)for(const a of [-1.04,0,1.04]){
     for(let j=0;j<9;j++){
       const s=.23+j*.063;
       patch(4,4,4,(u,v)=>{
         const p=skin(s+.059*u,a+(v-.5)*.64);
         const ridge=(id===31?.027:.016)*sin(PI*v)*sin(PI*u)*(1.-.47*u);
         p[0]-=ridge*.46;p[1]+=ridge*cos(a);p[2]+=ridge*sin(a);
         return p;
       });
     }
   }
   patch(5,10,28,(u,v)=>{
     const b=v*2-1,w=abs(b);
     const width=1-span*.954;
     let edge=width*(core+(1-core)*w*w+.12*sin(PI*w))*(sturgeon?.77+.23*b:1);
     if(id===24)edge=width*(.64+.33*sin(PI*w)+.06*cos(5*PI*w));
     if(id===25)edge=width*(.74+.19*sin(PI*w)+.065*cos(6*PI*w));
     if(id===27)edge=width*(1.-.37*w*w);
     if(id===28)edge=width*(core+(1-core)*w);
     if(id===29)edge=width*(.54+.38*w+.08*cos(6*PI*w));
     if(id===30)edge=width*(.37+.63*w*w*w+.13*sin(PI*w));
     if(id===32||id===54)edge=width*(.74+.14*w-.12*cos(5*PI*w));
     return [.5-span*.954-u*edge,back(1)+b*(.017*(1-u)+u*tail)*(sturgeon?1+.46*b:1),
       .023*b*u*sin(4*u+b)];
   });
   const geo=new T.BufferGeometry();
   for(const [name,data,count] of [['position',points,3],['uv',coords,2],['part',parts,1]])
     geo.setAttribute(name,new T.Float32BufferAttribute(data,count));
   geo.setIndex(triangles);geo.computeVertexNormals();
   // The circular UV seam runs across the back, facing the overhead camera.
   // Weld only its normals so a rolling fish never flashes a straight edge.
   const normals=geo.getAttribute('normal'),a=new T.Vector3(),b=new T.Vector3();
   for(let i=0;i<=sections;i++){
     const k=around*(sections+1)+i;
     a.fromBufferAttribute(normals,i).add(b.fromBufferAttribute(normals,k)).normalize();
     normals.setXYZ(i,a.x,a.y,a.z);normals.setXYZ(k,a.x,a.y,a.z);
   }
   for(let j=0;j<=around;j++)normals.setXYZ(j*(sections+1),-1,0,0);
   return geo;
 }
 const vertexShader=`
   ${window.lakeFishDetail.motion}
   attribute float part;
   attribute vec4 stroke;
   uniform float id;
   varying vec2 st;varying vec3 N,P,tangent;varying float kind,pulse;
   void main(){
     st=uv;kind=part;
     vec3 p=position,n=normal;
     float phase=stroke.x,power=stroke.y,turn=stroke.z,pitch=stroke.w;
     float aft=clamp(.5-p.x,0.,1.);
     bool veil=id==24.||id==25.||id==30.||id==32.||id==54.;
     bool cat=id==13.||id==27.||id==49.;
     bool armour=id==21.||id==31.||id==48.;
     // The fin roots stay anchored to the skin. The tips follow the
     // adjoining water later in the stroke, most visibly on veiltails.
     float tip=uv.x*uv.x;
     if(part==2.){
       float side=sign(position.z);
       float paddle=phase*.68-uv.x*1.72+uv.y*1.13+side*.32;
       float brake=.63+.44*side*turn+.27*(1.-power);
       p.y+=tip*brake*.058*sin(paddle);
       p.z+=side*tip*brake*.027*cos(paddle);
       p.x+=tip*.013*cos(paddle+.63);
     }else if(part==1.||part==5.){
       float drag=sin(phase*.82-uv.x*2.3+uv.y*4.);
       p.z+=tip*(part==5.?.011:.018)*drag;
       if(veil)p.z+=tip*.032*sin(phase*.64+uv.y*6.-uv.x*5.);
     }else if(part==4.&&!armour){
       p.y+=tip*.019*sin(phase*.68-uv.x*5.);
       p.z+=tip*.024*cos(phase*.49-uv.x*6.);
     }else if(part==0.){
       // Breathing at the gill cover, tapering to zero under the eye.
       float operculum=1.-smoothstep(.0,.059,abs(uv.x-.23));
       p.z*=1.+operculum*.044*sin(phase*.48);
     }
     // The sampled arc-length solution transports a complete section,
     // including its orientation. Add a long, slower bend through turns.
     vec3 curve=fishStroke(aft,phase);
     if(cat||armour)power*=1.08;
     float bend=(cat?.98:.77)*turn;
     float lever=aft-.33;
     float angle=curve.z*power+bend*lever;
     float s=sin(angle),c=cos(angle);
     vec2 shift=vec2(curve.y*power*power,curve.x*power);
     shift+=vec2(bend*lever/6.,.5)*bend*lever*lever;
     p.xz=vec2(p.x,0.)+shift+vec2(s,c)*p.z;
     n.xz=mat2(c,-s,s,c)*n.xz;
     vec3 axis=vec3(-c,0.,s);
     float roll=.108*sin(.47*phase)+turn*.27;
     mat2 bank=mat2(cos(roll),sin(roll),-sin(roll),cos(roll));
     mat2 tilt=mat2(cos(pitch),sin(pitch),-sin(pitch),cos(pitch));
     p.yz=bank*p.yz;n.yz=bank*n.yz;axis.yz=bank*axis.yz;
     p.xy=tilt*p.xy;n.xy=tilt*n.xy;axis.xy=tilt*axis.xy;
     mat4 frame=modelMatrix*instanceMatrix;
     tangent=mat3(frame)*axis;
     N=mat3(frame)*n;P=(frame*vec4(p,1.)).xyz;
     pulse=.5+.5*sin(phase*.52+uv.x*7.);
     gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
   }`;
 const fragmentShader=`
   ${window.lakeFishDetail.shader}
   uniform float dark,id;
   uniform bool rare;
   uniform vec3 keyLight,tint;
   uniform vec3 pigment,accent;
   varying vec2 st;varying vec3 N,P,tangent;varying float kind,pulse;
   void main(){
     vec3 eye=normalize(cameraPosition-P);
     if(isOrthographic)eye=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
     vec3 n=N*inversesqrt(max(.00000001,dot(N,N)));
     if(dot(n,eye)<0.)n=-n;
     float fr=pow(max(0.,1.-dot(n,eye)),3.);
     vec3 halfRay=normalize(eye+keyLight);
     float gloss=pow(max(0.,dot(n,halfRay)),28.);
     vec3 c=pigment;
     float glow=0.,gold=0.;
     float luminous=id==8.||id==16.||id==22.||rare?1.:.39;
     vec3 glowTint=accent;
     if(kind<.5){
       float h=cos(6.283185*st.y),u=st.x;
       float cover=smoothstep(.21,.28,u)*(1.-smoothstep(.84,.99,u));
       float band=abs(h-.57-.09*sin(7.*u));
       bool smoothSkin=id==13.||id==27.||id==44.||id==49.||id==52.;
       bool armour=id==21.||id==31.||id==48.;
       bool carp=id==4.||id==7.||id==23.||id==25.||id==32.||id==36.||id==54.;
       // The rows wrap across the dorsal seam and taper toward the tail.
       vec2 rows=vec2((u+.043*h*h+.034*u*u)*(carp?13.:19.),st.y*(id==8.?8.:16.));
       vec3 plate=fishScales(rows);
       float fine=1.-smoothstep(.58,1.82,length(fwidth(rows)));
       float relief=fine*cover*(smoothSkin?0.:armour?.33:1.);
       float edge=smoothstep(.61,.78,plate.z);
       // Transport the local tangent along the same curve as each section.
       vec3 axis=tangent-dot(tangent,n)*n;
       axis*=inversesqrt(max(.00000001,dot(axis,axis)));
       vec3 facet=normalize(n+relief*.45*(axis*plate.x+cross(n,axis)*plate.y));
       float flash=pow(max(0.,dot(facet,halfRay)),56.);
       float gill=u-.243+.073*h*h;
       float lid=1.-smoothstep(.84,.97,abs(h));
       c=mix(c,id==9.?accent:vec3(.94,1.,1.),.82*smoothstep(.1,.99,-h));
       c*=1.-lid*.53*(1.-smoothstep(.002,.015,abs(gill)));
       c+=lid*.16*tint*(1.-smoothstep(.001,.012,abs(gill+.014)));
       float lip=abs(h+.07+.32*u);
       c*=1.-.74*(1.-smoothstep(.0,.095,lip))*(1.-smoothstep(.043,.093,u));
       float line=1.-smoothstep(.075,.23,band);
       float bars=cos(44.*u+h*2.5);
       float spots=smoothstep(.56,.92,bars*cos(43.9823*st.y));
       if(id==0.)line=spots;
       if(id==1.)line=1.-smoothstep(.13,.31,band);
       if(id==3.)line=spots+.23*line;
       if(id==4.)line=smoothstep(.16,.69,cos(u*27.+2.*sin(h*5.)));
       if(id==6.){
         vec2 petal=fract(st*vec2(8.,6.)+.5)-.5;
         float flower=.26+.08*cos(5.*atan(petal.y,petal.x+.0001));
         line=1.-smoothstep(flower-.06,flower+.06,length(petal));
       }
       if(id==7.)line=.32*line+.46*edge*fine;
       if(id==9.)line=0.;
       if(id==11.){c*=1.-.47*cover*smoothstep(.37,.92,cos(18.*u+.74*h));line=spots;}
       if(id==12.){c*=1.-.68*cover*smoothstep(-.3,.77,bars);line=spots*.6;}
       if(id==13.){c*=.78+.22*sin(58.*u+sin(8.*h));line=spots*.42;}
       if(id==15.)line=smoothstep(.1,.93,bars)*smoothstep(-.54,.24,h);
       if(id==16.)line=line*(.43+.57*smoothstep(-.5,.92,cos(u*75.)))+.24*spots;
       if(id==17.)line=1.-smoothstep(.17,.38,band);
       if(id==19.)line=spots;
       if(id==20.)line=smoothstep(.41,.91,cos(52.*u+3.*sin(6.*h)));
       if(id==21.)line=smoothstep(.35,.92,bars)*smoothstep(.14,.8,cos(37.699*st.y));
       if(id==22.)line+=.61*(1.-smoothstep(.04,.11,abs(h-.21)));
       if(id==23.){
         vec2 rune=fract(st*vec2(7.,6.)+.5)-.5;
         line=1.-smoothstep(.028,.14,abs(abs(rune.x)+abs(rune.y)-.33));
       }
       if(id==34.||id==41.||id==46.||id==52.)line=spots;
       if(id==36.)line=smoothstep(.16,.69,cos(22.*u+2.*sin(5.*h)));
       if(id==37.||id==38.||id==43.)line+=.63*smoothstep(.28,.88,bars);
       if(id==42.||id==47.||id==48.)line=.64*edge*fine+.28*line;
       if(id==50.||id==53.)line=1.-smoothstep(.04,.16,abs(h-.38-.16*sin(u*22.)));
       if(id==54.)line=smoothstep(.1,.93,bars)+.58*spots;
       if(rare){
         // Taper the glints on tiny, distant scales before the water distorts them.
         float fleck=smoothstep(.60,.97,cos(69.*u+5.*h)*cos(st.y*56.549));
         gold=cover*fleck*(.17+.68*pulse*pulse)*(.28+.72*fine);
         if(id==24.){
           float petal=cos(30.*u+1.4*sin(4.*h))*cos(25.133*st.y);
           line=smoothstep(.23,.79,petal);
           c+=vec3(.13,.042,.14)*fr;
         }else if(id==25.){
           float arc=h-.65-.27*sin(22.*u);
           float stars=smoothstep(.58,.91,cos(36.*u)*cos(31.416*st.y+2.*u));
           line=max(stars,.44*(1.-smoothstep(.018,.084,abs(arc))));
           gold+=cover*stars*(.37+.41*pulse);
         }else if(id==26.){
           c+=.086*cos(vec3(1.,3.,5.)+fr*4.+u*12.+h*3.);
           line=.61*spots+.27*line;
         }else if(id==27.){
           float stream=abs(h-.59-.27*sin(17.*u+1.1*pulse));
           line=1.-smoothstep(.064,.25,stream);
           line=max(line,.58*(1.-smoothstep(.02,.12,abs(stream-.41))));
         }else if(id==28.){
           float lobe=cos(35.*u+2.4*abs(h-.54)+sin(14.*h));
           line=smoothstep(.26,.92,lobe)*smoothstep(-.12,.38,h);
         }else if(id==29.){
           vec2 facet=abs(fract(st*vec2(8.,6.)+.5)-.5);
           line=1.-smoothstep(.044,.18,abs(facet.x+facet.y-.47));
           c+=vec3(.034,.13,.23)*smoothstep(.1,.4,facet.y);
         }else if(id==30.){
           c=mix(c,.55+.42*cos(vec3(0.,2.1,4.2)+u*6.+h*2.+pulse),cover*line);
           line=.32*line+.59*spots;
         }else if(id==31.){
           float zig=abs(fract(5.*u)-.5)*1.03;
           line=1.-smoothstep(.04,.18,abs(h-.36-zig));
         }else if(id==32.){
           vec2 arc=fract(st*vec2(8.,8.))-.5;
           line=1.-smoothstep(.052,.21,abs(arc.x+.21-1.93*arc.y*arc.y));
         }
       }
       c=mix(c,accent,cover*line*.84);
       // Pearly side light and tiny specular highlights ride the scales.
       // Fade unresolved rows before the surface pass refracts the body.
       // A cooler back and a narrow reflective lateral line keep pale
       // species readable against white sand and silver reflections.
       float dorsum=smoothstep(.45,.99,h);
       c*=mix(vec3(1.),vec3(.59,.77,.87),dorsum*(1.-.52*line));
       c*=.56+.22*n.y+.31*max(0.,dot(facet,keyLight))+relief*(plate.z-.56)*1.19;
       float lateral=1.-smoothstep(.02,.09,abs(h-.18+.097*sin(5.23*u)));
       c+=tint*.17*lateral*cover*(.44+.56*pulse);
       vec3 nacre=.54+.46*cos(vec3(.3,2.4,4.1)+5.2*fr+3.7*h+2.*pulse);
       c+=nacre*(id==26.?.40:.105)*cover*(.26+.74*fr);
       c+=tint*relief*(.25*edge+flash*.91);
       glow=cover*(.07+.40*line)+fr*.17+relief*edge*.13;
     }else if(kind<2.5||kind>4.5){
       vec2 webUV=vec2(st.y*(kind==2.?.49:kind>4.5?.96:.71),st.x);
       vec3 web=texture2D(finField,webUV).rgb;
       float filaments=fishHD*(1.-smoothstep(.04,.12,fwidth(webUV.x)));
       float ray=mix(cos(100.531*webUV.x),web.r*2.-.44,fishHD)
                 *(1.-smoothstep(.018,.07,fwidth(webUV.x)));
       vec3 trim=id==18.?(.57+.42*cos(6.28*st.y+vec3(0.,2.,4.)+pulse)):accent;
       if(id==30.){
         trim=.51+.49*cos(7.*st.y+vec3(0.,2.1,4.2)+pulse+st.x*1.3);
         glowTint=trim;
       }
       c=mix(pigment,trim,smoothstep(.12,.95,st.x));
       c*=.64+.41*ray+filaments*(.46*(web.g-.5)+.32*(web.b-.51));
       c*=.79+.21*abs(dot(n,keyLight));
       float rim=smoothstep(.88,1.,st.x);
       c+=tint*(.036+rim*.21+filaments*.23*web.r)*(.45+.55*fr);
       glow=(id==8.?1.3:.41)*smoothstep(.37,.97,st.x);
       if(rare){
         gold=(.43+.23*ray)*smoothstep(.79,.98,st.x);
         if(id==25.||id==27.||id==31.)c=mix(pigment,trim,smoothstep(.54,.97,st.x));
       }
     }else if(kind<3.5){
       // Polar iris detail, dark limbus and a highlight on the corneal dome.
       float r=st.x,a=st.y*6.283185;
       vec2 iris=r*vec2(cos(a),sin(a));
       float spoke=.72+.18*cos(a*23.+r*4.)+.10*cos(a*35.);
       c=mix(vec3(.001,.007,.013),mix(accent,vec3(1.,.61,.14),.45)*spoke,
             smoothstep(.49,.59,r)*(1.-smoothstep(.78,.97,r)));
       c+=vec3(1.48,1.69,1.91)*(1.-smoothstep(.084,.26,length(iris-vec2(.21,.31))));
       c+=tint*.91*pow(max(0.,dot(n,halfRay)),95.);
       fr=0.;gloss*=.15;
     }else{
       c=accent;
       if(rare)gold=.28+.43*pulse;
     }
     c*=1.-.43*dark;
     c+=glowTint*glow*luminous*(.19+.26*pulse+.73*dark)+vec3(.75,.88,1.)*.066*fr+tint*.45*gloss;
     c+=vec3(1.,.61,.12)*gold*(.86+.45*dark);
     gl_FragColor=vec4(c,.19);
     #include <colorspace_fragment>
   }`;
 function batch(id,capacity){
   const spec=window.lakeSpecies[id],geo=silhouette(id,spec.body);
   const stroke=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4);
   stroke.setUsage(T.DynamicDrawUsage);geo.setAttribute('stroke',stroke);
   const coat=new T.ShaderMaterial({
     side:T.DoubleSide,vertexShader,fragmentShader,
     uniforms:{...window.lakeFishDetail.uniforms,keyLight,tint,dark,id:{value:id},rare:{value:!!spec.rare},
       pigment:{value:new T.Color(spec.color)},accent:{value:new T.Color(spec.accent)}}
   });
   const fish=new T.InstancedMesh(geo,coat,capacity);
   fish.name=spec.name;fish.frustumCulled=false;fish.count=0;
   fish.instanceMatrix.setUsage(T.DynamicDrawUsage);
   root.add(fish);batches.set(id,fish);
   return fish;
 }
 function update(t,night,quality,groups){
   dark.value=night;
   if(sun){
     keyLight.value.subVectors(sun.position,sun.target.position).normalize();
     tint.value.copy(sun.color).multiplyScalar(Math.min(1,.24+sun.intensity*.21));
   }
   for(const mesh of batches.values()){mesh.visible=false;mesh.count=0;}
   for(const {species,fish} of groups){
     if(!fish.length)continue;
     let mesh=batches.get(species);
     if(!mesh)mesh=batch(species,Math.max(16,fish.length));
     if(mesh.count+fish.length>mesh.instanceMatrix.count){
       const old=mesh;
       mesh=batch(species,2*(old.count+fish.length));
       mesh.instanceMatrix.array.set(old.instanceMatrix.array);mesh.count=old.count;
       mesh.geometry.attributes.stroke.array.set(old.geometry.attributes.stroke.array);
       old.removeFromParent();old.dispose();old.geometry.dispose();old.material.dispose();
     }
     const stroke=mesh.geometry.attributes.stroke;
     for(const f of fish){
       pose.makeRotationY(PI*.5-f.heading).scale(scale.setScalar(f.length));
       pose.setPosition(f.x,f.y,f.z);
       stroke.setXYZW(mesh.count,f.stroke,f.power,f.steer,f.pitch);
       mesh.setMatrixAt(mesh.count++,pose);
     }
     mesh.visible=true;mesh.instanceMatrix.needsUpdate=true;stroke.needsUpdate=true;
   }
 }
 return {root,update};
};
