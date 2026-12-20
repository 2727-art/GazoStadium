'use strict';
// Granite spurs frame the long reach. All trees and rocks share the same
// coordinates in the view camera, mirror, silhouette and depth passes.
window.createBlueShores=function(scene,kit,world){
 const T=THREE,{sin,cos,min,max,abs,PI,hypot}=Math,tau=2*PI;
 const rand=kit.rng(75688),range=(a,b)=>a+rand()*(b-a),turn=()=>tau*rand();
 const V=(...args)=>new T.Vector3(...args),C=h=>new T.Color(h);
 const root=new T.Group(),clock={value:0},winter={value:0};
 root.name='青の深み・氷河の削った岬';scene.add(root);
 const needles=world.makeSprigs(root,kit,true,clock),leaf=world.makeSprigs(root,kit,false,clock);
 function batch(){
   const xyz=[],rgb=[],index=[],uv=[];
   function point(x,y,z,col,u=0,v=0){
     uv.push(u,v);
     xyz.push(x,y,z);rgb.push(col.r,col.g,col.b);return xyz.length/3-1;
   }
   function quad(a,b,c,d){index.push(a,b,d,b,c,d);}
   function finish(mat,name){
     const g=new T.BufferGeometry();
     g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
     g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
     g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
     g.setIndex(index);g.computeVertexNormals();
     const mesh=new T.Mesh(g,mat);mesh.name=name;mesh.receiveShadow=true;
     root.add(mesh);return mesh;
   }
   return {point,quad,finish};
 }
 const wood=batch(),stone=batch();
 const grid=Float32Array.from({length:65536},rand);
 function field(x,y,n){
   const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
   const f=(a,b)=>grid[(a&n)+((b&n)<<8)];
   return ((1-u)*f(i,j)+u*f(i+1,j))*(1-v)+v*((1-u)*f(i,j+1)+u*f(i+1,j+1));
 }
 const tile=new Uint8Array(256*256*4);
 for(let i=0;i<65536;i++){
   const x=i%256,y=i>>8;
   tile[i*4]=255*(.52*field(x/32,y/32,7)+.28*field(x/8,y/8,31)+.2*field(x/4,y/4,63));
   tile[i*4+1]=255*(.72*field(x/8,y/2,127)+.28*rand());
   tile[i*4+2]=rand()*255;tile[i*4+3]=255;
 }
 const grit=new T.DataTexture(tile,256,256);
 grit.magFilter=T.LinearFilter;grit.generateMipmaps=true;grit.minFilter=T.LinearMipmapLinearFilter;
 grit.wrapS=grit.wrapT=T.RepeatWrapping;grit.needsUpdate=true;
 const granite=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.92});
 granite.onBeforeCompile=s=>{
   s.uniforms.alpineGrain={value:grit};s.uniforms.alpineSnow=winter;
   s.vertexShader='varying vec3 graniteP;\n'+s.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\ngraniteP=position;');
   s.fragmentShader='uniform sampler2D alpineGrain;uniform float alpineSnow;varying vec3 graniteP;\n'+s.fragmentShader
   .replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     vec3 localN=(vec4(normal,0.)*viewMatrix).xyz;
     vec3 weights=localN*localN;weights*=weights;weights/=dot(weights,vec3(1.));
     vec3 b=graniteP*.41;
     vec3 m=texture2D(alpineGrain,b.xy).rgb*weights.z
          +texture2D(alpineGrain,b.zy).rgb*weights.x
          +texture2D(alpineGrain,b.xz).rgb*weights.y;
     m-=.5;
     float sheets=graniteP.y+.29*graniteP.x-.135*graniteP.z+.22*m.x+.08*m.y;
     float fault=abs(sin(7.7*sheets+.64*sin(2.81*sheets)));
     float planes=sin(2.69*graniteP.x-2.04*graniteP.z-.89*graniteP.y+.41*m.x+.34*m.y);
     float fracture=1.-smoothstep(.029,.12,abs(planes+.13*m.z));
     float crack=1.-smoothstep(.042,.19,fault);
     float wet=1.-smoothstep(.07,.81,graniteP.y+.31*m.x+.19*m.y);
     float lichen=smoothstep(.48,.79,localN.y+.82*m.x+.5*m.y);
     vec3 granite=diffuseColor.rgb*max(.18,.91+1.24*m.x+.83*m.y+.58*m.z-.6*crack-.62*fracture);
     granite*=.89+.12*planes+.16*sin(4.7*sheets);
     granite=mix(granite,vec3(.093,.178,.012)*(.83+m.x+.4*m.z),lichen*.97);
     granite=mix(granite,vec3(.84,.94,1.),alpineSnow*smoothstep(.38,.59,localN.y+m.y*.7));
     diffuseColor.rgb=granite*(1.-.67*wet);
     roughnessFactor=mix(roughnessFactor,.24,wet);
     normal=normalize(normal+vec3(.13*m.y,.14*m.z,.11*m.x));
   `);
 };
 lakeDetail.rock(granite,.98,.238);
 // Irregular rings with a common bedding angle. Their lowest vertices extend
 // to the true submerged floor even where the bottom falls away abruptly.
 function crag(x,z,r,h,base,theta,stretch=1){
   const n=r>1?9:6,phase=turn(),tilt=.36*rand()+.032;
   const hue=C(0x465565).lerp(C(0xa48d7c),range(.064,.75));
   let prev=[];
   const facet=Array.from({length:n},(_,j)=>[j*tau/n+phase+.21*rand(),range(.76,1.09),range(-.156,.147)]);
   for(const [y,s] of [[base,.66],[min(-.06,h-.17),1],[h*.54,.88],[h*.873,.72],[h,.51],[h,0]]){
     const next=[];
     for(let i=0;i<n;i++){
       const [a,b,w]=facet[i],d=r*s*b*range(.88,1.086);
       const dx=d*cos(a),dz=d*sin(a)*stretch;
       const u=dx*cos(theta)-dz*sin(theta),v=dz*cos(theta)+dx*sin(theta);
       const shade=y<=0?.56:y<.8*h?.79:1;
       next.push(stone.point(x+u,y-tilt*u+v*.13+w*s*h,z+v,hue.clone().multiplyScalar(shade*range(.8,1.19))));
     }
     if(prev.length)for(let i=0,j=n-1;i<n;j=i++)stone.quad(prev[j],next[j],next[i],prev[i]);
     prev=next;
   }
 }
 function shrub(x,y,z,size){
   const hue=C(0x205442).lerp(C(0xbdc941),range(.14,.92));
   for(let i=0;i<16;i++){
     const a=turn(),w=size*range(.54,1);
     leaf.spray(x,y,z,a,size*range(.27,1.05),w,w*.64,hue,.19*w,range(-.69,.69));
   }
 }
 const buds=kit.rng(15611),canopy=batch(),extra=kit.rng(33209),r=(a,b)=>a+(b-a)*extra();
 // Overlapping curved boughs taper towards the light. A mottled skirt
 // beneath the fine sprigs keeps the silhouettes intact in the distance.
 function boughs(at,h,bottom,spread,col,hero){
   const n=hero?11:8,tiers=hero?10:6;
   for(let j=0;j<tiers;j++){
     const f=j/tiers,phase=j*2.4+extra(),level=bottom+.025+(.89-bottom)*f;
     const R=spread*(1-f*.89),d=(hero?.195:.253)*h*(1-f*.22),p=at(level,0,0);
     const all=[];
     for(let i=0;i<n;i++)all.push([phase+i*tau/n+r(-.12,.12),R*r(.64,1.04),r(-.13,.13)]);
     for(let i=0;i<3;i++){
       for(let k=0;k<=n;k++){
         const [a,t,v]=all[k%n],dist=t*[1,.58,.04][i];
         const y=p.y+d*([-.34,.19,.817][i]+v*.74)-.33*dist;
         const c=col.clone().multiplyScalar([.48,1.08,.6][i]*(.79+.68*f)*r(.71,1.24));
         const id=canopy.point(p.x+dist*cos(a),y,p.z+dist*sin(a),c,k*(hero?.7:.41),i*.71);
         if(k&&i)canopy.quad(id-n-2,id-1,id,id-n-1);
       }
     }
   }
 }
 // Mosaics of willow, birch and copper-coloured brush sheltered in the
 // coves between the headlands. A solid core catches the dark reflection.
 function crown(x,y,z,size,shade,h=1){
   const n=7,phase=extra()*tau;
   // Fine trunks disappear into the rock or earth below the crown.
   const floor=world.ground(x,z);
   if(y-.34*size>floor){
     for(let j=0;j<2;j++)for(let i=0;i<=4;i++){
       const a=i*PI*.5,d=(.041-.016*j)*size;
       const y0=j?y+.18*size:max(floor-.18,-.05);
       const id=wood.point(x+d*cos(a),y0,z+d*sin(a),C(0x443428));
       if(j&&i)wood.quad(id-6,id-1,id,id-5);
     }
   }
   for(let j=0;j<4;j++){
     for(let i=0;i<=n;i++){
       const a=phase+tau*i/n,d=[.036,.87,.79,.02][j]*size*r(.86,1.16);
       const py=y+size*h*([-.56,-.004,.47,.60][j]+r(-.096,.096));
       const col=shade.clone().multiplyScalar([.23,.56,1.08,1.26][j]*r(.73,1.36));
       const id=canopy.point(x+d*cos(a),py,z+d*sin(a),col,.5*i,.46*j);
       if(i&&j)canopy.quad(id-n-2,id-1,id,id-n-1);
     }
   }
   for(let i=0;i<6;i++){
     const a=i*2.4+phase,d=size*(.48+.23*buds()),v=y+size*h*(.47+.15*buds());
     leaf.spray(x+.57*d*cos(a),v,z+.57*d*sin(a),a,.166*size,d,.78*d,
       shade.clone().multiplyScalar(1.06+buds()*.43),.112*size,.58-buds());
   }
   for(let i=0;i<16;i++){
     const a=2.4*i+phase,l=size*r(.72,1.34);
     const tone=shade.clone().multiplyScalar(r(.79,1.57));
     leaf.spray(x+.42*l*cos(a),y+size*r(.09,.53),z+.42*l*sin(a),a,
          l*r(-.31,.29),.77*l,.51*l,tone,.18*l,r(-.67,.57));
   }
 }
 function copse(x,y,z,s,bright){
   const colour=bright?C(0xb54410).lerp(C(0xf1b71c),extra()):C(0x1c5534).lerp(C(0x819923),extra());
   for(let i=0;i<4;i++){
     const a=2.4*i+extra(),d=i?s*r(.25,.61):0,l=i?s*r(.4,.77):s;
     crown(x+d*cos(a),y+l*.52,z+d*sin(a),l,colour,1.28);
   }
 }
 const green=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
 green.onBeforeCompile=s=>{
   s.uniforms.firGrain={value:grit};s.uniforms.alpineSnow=winter;
   const vary='varying vec2 firUV; varying vec3 firP;\n';
   s.vertexShader=vary+s.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\nfirUV=uv;firP=position;');
   s.fragmentShader=vary+'uniform sampler2D firGrain;uniform float alpineSnow;\n'+s.fragmentShader
     .replace('#include <color_fragment>',`#include <color_fragment>
       vec2 f=firUV;
       vec3 a=texture2D(firGrain,vec2(f.x*.21,f.y*.12)).rgb-.5;
       vec3 b=texture2D(firGrain,(firP.xy+firP.zy*.72)*.52+.07*a.xy).rgb-.5;
       if(f.y+.62*a.r+.31*b.g+.15*a.b<.155)discard;
       float mote=.87*a.x+.46*a.z+.71*b.y+.33*b.z;
       diffuseColor.rgb*=max(.21,1.+mote);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.88,.98),
          alpineSnow*smoothstep(.4,1.3,mote+f.y*.47));
     `);
 };
 // Trunks taper between the branch tiers. A dark core built from short
 // branchlets gives each sunlit crown a distinct shadow side.
 function spruce(x,y,z,h,hero=false){
   const az=turn(),bend=h*range(-.105,.094),spread=h*range(.188,.315);
   const col=C(0x143b34).lerp(C(0x658541),rand()**1.74);
   if(hero)col.lerp(C(0x356e38),.42);
   let last=[];
   const at=(f,a,r)=>V(x+cos(az)*bend*f*f+r*cos(a),y+f*h,z+sin(az)*bend*f*f+r*sin(a));
   for(const f of [-.076,.072,.59,.946]){
     const next=[];
     for(let j=0;j<6;j++){
       const a=az+j*tau/6,p=at(f,a,h*(f<0?.061:.028)*(1.02-f)*range(.87,1.08));
       next.push(wood.point(p.x,p.y,p.z,C(0x604731).multiplyScalar(range(.41,1.23))));
     }
     if(last.length)for(let j=0,k=5;j<6;k=j++)wood.quad(last[k],next[k],next[j],last[j]);
     last=next;
   }
   const bottom=hero?.178:range(.104,.228),tiers=hero?13:7;
   boughs(at,h,bottom,spread,col,hero);
   for(let i=0;i<tiers;i++){
     const f=i/tiers,l=bottom+(.94-bottom)*f+range(-.012,.012);
     const p=at(l,az,0),w=(1-.86*f)*spread;
     const sectors=hero?10:6;
     for(let j=0;j<sectors;j++){
       const a=j*tau/sectors+i*2.399+az+range(-.23,.23);
       const wide=range(.72,1.22),len=w*wide;
       const fall=range(.18,.69)*len;
       const tone=col.clone().multiplyScalar((.51+.79*f)*range(.75,1.34));
       needles.spray(p.x,p.y,p.z,a,-fall,len,len*.72,tone,-.13*len,range(-.58,.68));
       if(hero){
         for(const side of [-1,1]){
           const q=at(l,a,len*.43),tint=tone.clone().multiplyScalar(range(.84,1.68));
           needles.spray(q.x,q.y-.72*fall,q.z,a+side*.58,range(-.25,.09)*len,
             len*.66,len*.37,tint,-.06*len,side*.59);
         }
       }
     }
   }
   for(let i=0;i<4;i++){
     const p=at(.864,az,0),a=az+i*1.57;
     needles.spray(p.x,p.y,p.z,a,h*.149,h*.018,h*.034,col.clone().multiplyScalar(1.34),.023,.12);
   }
   for(let i=0;i<(hero?14:7);i++){
     const p=at(.81+i*.006,az,0),a=turn(),len=h*range(.026,.059);
     needles.spray(p.x,p.y,p.z,a,h*range(.065,.144),len,.74*len,col.clone().multiplyScalar(1.39),.034,.31);
   }
 }
 // Camera-aligned angular weighting is used only at construction. The
 // headlands keep their shape when paddling past them or turning round.
 const safe=(x,z)=>x>53&&!(x<66&&z> -44)&&z< -18&&z> -83&&x<122;
 function frame(x,z){
   const nx=x-78,nz=-42-z;
   const forward=(.808*nx+.59*nz)/max(.01,hypot(nx,nz));
   return min(1,max(0,(.87-forward)*6.8));
 }
 function lip(a,offset){
   const dx=sin(a),dz=-cos(a);
   for(let d=12;d<42;d+=.23){
     const x=84+d*dx,z=-49+d*dz;
     if(!safe(x,z))return null;
     if(world.blueBed(x,z)>offset)return [x,z];
   }
 }
 function occupied(x,z,r){
   if(world.blueBed(x,z)<r-.5)world.blueObstacles.push([x,z,r]);
 }
 const heads=[[82,-66,2.36,2.32],[104,-39.4,2.78,1.95]];
 for(const [index,[x,z,r,h]] of heads.entries()){
   const a=Math.atan2(x-84,-49-z),dx=sin(a),dz=-cos(a);
   const shift=(side,back)=>[x+side*dz+dx*back,z-side*dx+dz*back];
   for(let i=0;i<4;i++){
     const [u,v]=shift(range(-.24,.24),i*r*1.24);
     if(!safe(u,v))continue;
     const height=max(world.ground(u,v)+.79,h*(1-.16*i));
     crag(u,v,r,height,min(-1.1,world.ground(u,v)-2.65),a);
     occupied(u,v,r*1.06);
     if(!i){
       spruce(u,v,height-.18,index?4.8:6.1,true);
       for(let j=0;j<13;j++){
         const b=j*tau/13;
         shrub(u+.85*cos(b),height-.32,v+.85*sin(b),range(.38,.62));
       }
     }else{
       for(let j=0;j<3;j++){
         const b=turn(),l=range(.24,.83);
         spruce(u+l*cos(b),height-.21,v+l*sin(b),range(3.1,6.1),j===0);
       }
     }
     for(let j=0;j<8;j++){
       const b=j*2.4+extra(),d=r*(.41+.23*extra());
       crown(u+d*cos(b),height-.012-.19*d*cos(b)+.13*d*sin(b),v+d*sin(b),
         .56+.39*extra(),j%5===0?C(0xd29821):C(0x426e1d).lerp(C(0x9aa725),extra()),1.2);
     }
     for(let j=0;j<10;j++){
       const radius=range(.48,1.36),d=r*range(.65,1.15),b=j*tau/10+turn()*.076;
       const q=u+d*cos(b),w=v+d*sin(b);
       if(!safe(q,w))continue;
       const level=max(height*range(.16,.94),world.ground(q,w)+.37);
       crag(q,w,radius,level,min(-1,world.ground(q,w)-1.3),b);
       occupied(q,w,radius);
       if(level>.84&&j%2)shrub(q,level-.055,w,.54);
       if(j%4<2)crown(q,level,w,.61*radius,
         C(0x1e5219).lerp(C(0xb9af1a),extra()),.94);
     }
   }
   // The last low skerries break the reflection just offshore.
   for(const [side,back,size] of [[.8,-2.75,.78],[-2.37,-2.17,.56],[-.34,-3.76,.34]]){
     const [u,v]=shift(side,back);
     crag(u,v,size,size*.64,min(-1,world.ground(u,v)-1.2),a,.78);
     occupied(u,v,size);
   }
 }

 // At the waterline, groups of angular outcrops give way to pale cobble
 // beaches. The profile recedes to a thin dark line below the far peaks.
 for(let j=0;j<183;j++){
   const a=(j+rand())*tau/183,pt=lip(a,range(-.29,.65));
   if(!pt)continue;
   const [x,z]=pt,height=world.ground(x,z);
   const k=frame(x,z),ridge=.47+.22*sin(13*a+.24)+.31*cos(7*a-.51);
   const mass=max(.02,.43+.34*sin(15.6*a+.7)+.26*sin(31.8*a));
   const size=(.18+mass*(.41+ridge*range(.34,1.53)))*(.87+.29*k);
   const cap=max(.069,height+size*(.37+.52*mass));
   crag(x,z,size,cap,min(-1.87,height-size),a,.89);
   if(size>.82&&world.blueBed(x,z)-size< -1.45)occupied(x,z,size);
   if(height>.02&&j%2===0)shrub(x,cap-.15,z,size*.68);
   if(height>-.015&&j%4<3){
     const tone=C(0x30551c).lerp(C(0xa1b436),extra()**2);
     crown(x,cap-.056,z,size*(.51+.55*extra()),tone);
   }
   for(let i=0;i<3;i++){
     const px=x+range(-.89,.89),pz=z+range(-.85,.85);
     const h=world.ground(px,pz),r=range(.12,.46);
     if(h>-.47&&h<.33)crag(px,pz,r,max(.053,h+r*.73),h-.78,a,.85);
   }
 }
 for(let j=0;j<385;j++){
   const a=(j+rand())*tau/385,pt=lip(a,range(.48,4.91));
   if(!pt)continue;
   const [x,z]=pt,y=world.ground(x,z);
   if(y<.12||heads.some(([u,v])=>hypot(x-u,z-v)<4.34))continue;
   const k=frame(x,z),flank=.63+.19*sin(a*5)+.18*cos(a*17);
   const h=range(1.63,3.24)+k*(1.23+rand()**1.4*5.41*flank);
   spruce(x,y-.06,z,h);
   if(j%4===1)shrub(x,y-.1,z,.74);
 }
 // Clumps leave pockets of rock between banks of coloured shrubs.
 for(let j=0;j<94;j++){
   const a=(j+extra())*tau/94,pt=lip(a,r(.32,1.6));
   if(!pt)continue;
   const [x,z]=pt,y=world.ground(x,z);
   if(y<.023)continue;
   const k=frame(x,z),h=1.02+.54*k+.72*extra();
   copse(x,y-.18,z,h,extra()<.235);
 }
 // Rounded stones below the shallows become bluer with actual water depth.
 const gravel=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),
   new T.MeshLambertMaterial({color:0xffffff}),768);
 const pose=new T.Object3D();
 let n=0;
 for(let i=0;i<64;i++){
   const pt=lip(turn(),range(-2.81,-.71));
   if(!pt)continue;
   const [x,z]=pt;
   for(let j=0;j<12;j++){
     const a=turn(),d=range(.21,1.76),u=x+cos(a)*d,v=z+sin(a)*d;
     const y=world.ground(u,v);
     if(y>-.38||y< -2.54)continue;
     const r=min(-y*.61,range(.055,.42));
     pose.position.set(u,y+.06*r,v);pose.rotation.set(.24,turn(),-.13);
     pose.scale.set(r,.78*r,1.18*r);pose.updateMatrix();
     gravel.setMatrixAt(n,pose.matrix);gravel.setColorAt(n++,C(0x517c78).lerp(C(0xb4c4b4),rand()));
   }
 }
 gravel.count=n;gravel.name='澄んだ浅瀬の翡翠石';root.add(gravel);
 const rocks=stone.finish(granite,'青灰色の花崗岩の岬');
 wood.finish(new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}),'湖岸の針葉樹林');
 canopy.finish(green,'青の深み・針葉と広葉の森');
 needles.finish();leaf.finish();
 function update(t,focus,night,quality,season){
   root.visible=!!focus&&focus.x>18;
   if(!root.visible)return;
   clock.value=t;winter.value=season===3?.95:0;
   rocks.castShadow=focus.x>55&&!quality;gravel.visible=focus.x>50;
 }
 return {root,update};
};
