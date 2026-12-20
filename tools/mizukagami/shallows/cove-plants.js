'use strict';
// All stations are in the same metre grid as the cast, boat and shoreline.
// A raft and its flowers share an anchor and the same displacement in both passes.
window.createCovePlants=function(scene,kit,world){
 const T=THREE,{PI,sin,cos,hypot,min,max,sqrt,pow}=Math,tau=2*PI;
 const random=kit.rng(572548),r=(a,b)=>a+(b-a)*random(),turn=()=>r(0,tau);
 const vec=(...args)=>new T.Vector3(...args),color=n=>new T.Color(n);
 const tone=(a,f)=>a.clone().multiplyScalar(f);
 const root=new T.Group();root.name='葦の入江・睡蓮と葦原';scene.add(root);
 const time={value:0},nightfall={value:0},autumn={value:0},snow={value:0};
 const hull={value:new T.Vector4()},bobber={value:new T.Vector2(80,80)};
 const palette=[0x5d903f,0x437f56,0x78a347,0x95ad4c,0x508b67,0x80a658,0x3b794f];
 const counts=[],pads=[],rafts=[],leaves=[],rests=[],pink=[],ivory=[],buds=[],grass=[],spikes=[],blooms=[],bank=[];
 // The leaf notch is cut in the geometry. Tapered veins branch from the
 // insertion of the stem, following the radial folds of the lamina.
 const veins=kit.paint(512,512,c=>{
   c.fillStyle='#d2e5dd';c.fillRect(0,0,512,512);c.translate(256,256);
   const base=c.createRadialGradient(0,0,0,0,0,251);
   base.addColorStop(0,'#829f6b81');base.addColorStop(.34,'#86963943');
   base.addColorStop(.84,'#a89d2c0a');base.addColorStop(1,'#fff9a756');
   c.fillStyle=base;c.fillRect(-256,-256,512,512);
   for(let i=0;i<6500;i++){
     const x=r(-252,252),z=r(-252,252);
     c.fillStyle=i%2?'#21461412':'#ffffd732';c.fillRect(x,z,r(.4,2.5),r(.8,2.6));
   }
   for(let i=0;i<18;i++){
     c.save();c.rotate(i*tau/18+r(-.045,.045));
     const drift=r(-7,7);
     for(let j=0;j<19;j++){
       const y=40+j*10,dx=y*drift/256,reach=min(y*.16,265-y);
       c.beginPath();c.moveTo(dx,y);c.quadraticCurveTo(dx,y+12,dx+(j%2?1:-1)*reach,y+reach*.83);
       c.strokeStyle='#739978aa';c.lineWidth=2.6;c.stroke();
     }
     c.beginPath();c.moveTo(-2,0);c.quadraticCurveTo(-2,112,drift,253);
     c.lineTo(3,0);c.fillStyle='#91b68ce3';c.fill();
     c.beginPath();c.moveTo(2,0);c.quadraticCurveTo(2,112,drift,246);
     c.lineWidth=3;c.strokeStyle='#fffebae8';c.stroke();c.restore();
   }
   for(let i=0;i<11;i++){
     const a=turn(),d=r(42,214),radius=r(2,6);
     const x=sin(a)*d,y=cos(a)*d;
     c.beginPath();c.arc(x,y,radius,0,tau);c.fillStyle='#2956338c';c.fill();
     c.beginPath();c.arc(x+radius*.38,y-radius*.4,radius*.46,0,tau);c.fillStyle='#ffffec';c.fill();
   }
 });
 const build=()=>{
   const xyz=[],rgb=[],uv=[],ix=[],flex=[];
   function vertex(x,y,z,c,bend=0,u=.5,v=.5){
     xyz.push(x,y,z);rgb.push(c.r,c.g,c.b);uv.push(u,v);return flex.push(bend)-1;
   }
   function quad(a,b,c,d){ix.push(a,b,c,c,b,d);}
   function finish(){
     const g=new T.BufferGeometry();
     for(const [key,arr,size] of [['position',xyz,3],['color',rgb,3],['uv',uv,2],['bend',flex,1]])
       g.setAttribute(key,new T.Float32BufferAttribute(arr,size));
     g.setIndex(ix);g.computeVertexNormals();return g;
   }
   return {vertex,quad,finish,ix};
 };
 const probe=new T.Object3D();
 function batch(g,items,kind,name,map=null){
   if(!items.length)return;
   const afloat=kind==='pad'||kind==='lily',flower=kind==='lily'||kind==='wild';
   const m=new T.MeshLambertMaterial({map,side:T.DoubleSide,vertexColors:true});
   const o=new T.InstancedMesh(g,m,items.length);o.name=name;
   items.forEach(([x,y,z,s,a,c],i)=>{
     probe.position.set(x,y,z);probe.rotation.y=a;probe.scale.setScalar(s);probe.updateMatrix();
     o.setMatrixAt(i,probe.matrix);o.setColorAt(i,c);
   });
   o.receiveShadow=true;
   counts.push([o,items.length,kind==='pad'?rafts.length+leaves.length:afloat?items.length:Math.round(items.length*.61)]);
   o.computeBoundingSphere();o.boundingSphere.radius+=.65;root.add(o);
   m.customProgramCacheKey=()=> 'inlet'+kind;
   m.onBeforeCompile=sh=>{
     Object.assign(sh.uniforms,{inletT:time,inletNight:nightfall,crimson:autumn,frost:snow,keel:hull,castTo:bobber});
     sh.vertexShader=`attribute float bend;uniform float inletT,crimson,frost,inletNight;
       uniform vec4 keel;uniform vec2 castTo;varying float inletMask;
       `+sh.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec2 anchor=instanceMatrix[3].xz;
        float phase=dot(anchor,vec2(.67,1.53));
        float gust=sin(inletT*1.46+phase)+.35*sin(2.83*inletT-1.57*phase);
        float size=length(instanceMatrix[0].xyz);
        float warmth=.5+.5*sin(anchor.x*5.+anchor.y*3.);
        inletMask=1.;
        `+(afloat?`
        vec2 delta=anchor-keel.xy;
        vec2 toHull=delta-keel.zw*clamp(dot(delta,keel.zw),-.96,.96);
        float clear=min(smoothstep(.78,1.28,length(toHull)),smoothstep(.28,.73,distance(anchor,castTo)));
        inletMask=clear;
        transformed.y+=((.006+.004*position.x)*gust+.005*sin(5.*position.z+phase+inletT*1.27)
           -.35*(1.-clear))/size;
        transformed.x+=bend*.020*gust;
        transformed.z+=bend*.016*cos(.97*inletT+phase);
        `:`
        vec3 wind=vec3(.075,0.,.038)*gust*bend;
        transformed+=vec3(dot(wind,instanceMatrix[0].xyz),0.,dot(wind,instanceMatrix[2].xyz))/size;
        `)+(flower?`
        vColor.rgb*=1.+.35*inletNight;
        `:`
        vec3 warm=vec3(1.95,.87,.35)+vec3(1.1,.12,0.)*warmth;
        vColor.rgb*=mix(vec3(1.),warm,crimson);
        vColor.rgb=mix(vColor.rgb,vColor.g*vec3(1.15,1.35,1.57),frost);
        `));
     sh.fragmentShader='varying float inletMask;uniform float inletNight;\n'+sh.fragmentShader
       .replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(inletMask<.09)discard;')
       .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal *= faceDirection;')
       .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+
          (flower?'totalEmissiveRadiance+=vColor.rgb*(.052+.133*inletNight);':''));
     lakeBotany.blade(sh,kind==='pad');
   };
 }
 function padGeometry(){
   const {vertex,quad,ix,finish}=build(),center=vertex(0,.004,0,color(0xa6b987));
   for(let j=0;j<=24;j++){
     const a=.19+j*(tau-.38)/24;
     const w=.942+.041*cos(3*a)+.024*sin(8*a)+.017*cos(16*a);
     for(const u of [.76,1]){
       const x=cos(a)*u*w,z=sin(a)*u*w*.93;
       const y=u===1?.043+.031*cos(4*a)+.018*sin(6*a)+.085*pow(Math.abs(cos(a)),9):.015+.018*cos(4*a);
       const i=vertex(x,y,z,color(u===1?0xfff8c8:0xc8dfc6),0,.5+x*.49,.5+z*.49);
       if(j&&u===1){ix.push(center,i-1,i-3);quad(i-1,i,i-3,i-2);}
     }
   }
   return finish();
 }
 // Folded petals with a narrow central ridge, pale outer rim and a separate
 // crown of gold stamens. Each tier has a different opening angle.
 function rosette(white,closed){
   const {vertex,quad,ix,finish}=build();
   for(let k=0;k<3;k++){
     const count=[10,8,6][k];
     for(let j=0;j<count;j++){
       const a=j*tau/count+k*1.74,dx=cos(a),dz=sin(a);
       const span=closed?.145+.05*(2-k):.668-k*.144;
       const lift=(closed?.83:.28+k*.091)*r(.86,1.12);
       const base=color(white?0xf5ad70:0xb41d59),middle=color(white?0xffefda:0xff91b1);
       const tip=color(white?0xfffee8:0xff4885);
       for(let row=0;row<4;row++){
         const u=row/3,w=(closed?.73:1)*[.046,.172,.131,.004][row]*(1-.12*k);
         const len=(.055+u*span+.072*sin(u*PI))*(closed&&row===3?.16:1);
         for(const side of [-1,0,1]){
           const x=(row===3?.031:0)+side*w;
           const y=.078+lift*(u*.51+u*u*.49)+.041*side*side*sin(u*PI)+k*.025;
           const hue=(u<.5?base.clone().lerp(middle,u*2):middle.clone().lerp(tip,(u-.5)*2));
           hue.lerp(color(0xfffbf2),Math.sin(u*PI)*(side?.39:.095));
           const i=vertex(dx*len-dz*x,y,dz*len+dx*x,hue,u,.5+.485*side,.02+.96*u);
           if(row&&side!==-1)quad(i-4,i-3,i-1,i);
         }
       }
     }
   }
   if(!closed){
     const center=vertex(0,.372,0,color(0xffcd29));
     for(let j=0;j<16;j++){
       const a=j*tau/16,dx=cos(a),dz=sin(a),p=vertex(dx*.164,.289,dz*.164,color(0xff8c08),.16);
       const q=vertex(dx*.164-dz*.027,.371,dz*.164+dx*.027,color(0xffd53a),.2);
       const n=vertex(dx*.164+dz*.027,.367,dz*.164-dx*.027,color(0xffbd25),.2);
       ix.push(p,q,n);
       if(j)ix.push(center,p,p-3);
       else ix.push(center,p,p+45);
     }
   }
   return finish();
 }
 function bladeMesh(stalk,short=false){
   const {vertex,quad,finish}=build();
   for(let j=0;j<(short||stalk?4:7);j++){
     const a=turn(),dx=cos(a),dz=sin(a);
     const reach=r(.15,short?.82:.56),high=r(.47,1.1)*(1.15-reach*.54),width=short?r(.063,.084):r(.016,.041);
     const hue=color([0x95a737,0x608e37,0x9fbf41,0x50873d,0xc8b449][j%5]);
     const steps=short?2:3;
     for(let row=0;row<=steps;row++){
       const f=row/steps;
       const d=.036+reach*pow(f,1.84),y=f*high+(.085+.2*reach)*sin(f*PI);
       for(let edge=0;edge<2;edge++){
         const off=(edge?1:-1)*width*(row===steps?.025:1.-.3*f);
         const c=tone(hue,(.23+1.16*f)*(edge&&row<3?.64:1.16));
         const i=vertex(dx*d-dz*off,y,dz*d+dx*off,c,pow(y,2),.02+.96*edge,.02+.96*f);
         if(edge&&row)quad(i-3,i-2,i-1,i);
       }
     }
   }
   if(stalk){
     const dx=r(-.1,.1),dz=r(-.1,.1);
     const rings=[[0,.016,0x51633a],[.64,.011,0x9bb34a],[.922,.01,0xd9bd71],
       [.938,.032,0x702c20],[1.135,.031,0xac5927],[1.16,.011,0xdca85c],[1.245,.003,0xffd49c]];
     for(let j=0;j<rings.length;j++){
       const [y,w,c]=rings[j];
       for(let k=0;k<=6;k++){
         const a=k*tau/6;
         const i=vertex(dx*y*y+w*cos(a),y,dz*y*y+w*sin(a),tone(color(c),.85+.18*sin(a)),y*y);
         if(k&&j)quad(i-8,i-7,i-1,i);
       }
     }
   }
   return finish();
 }
 function meadow(){
   const {vertex,quad,ix,finish}=build();
   for(let j=0;j<6;j++){
     const y=r(.2,.47),a=turn(),x=cos(a)*.23,z=sin(a)*.23,w=r(.038,.07);
     const green=color(0x8db031);
     const i=vertex(x*.3,0,z*.3,green);
     vertex(x*.3+.01,0,z*.3,green);
     vertex(x,y,z,green,y*y);vertex(x+.01,y,z,green,y*y);
     quad(i,i+1,i+2,i+3);
     const center=vertex(x,y+.021,z,color(0xffc927),y*y,.5,.025);
     for(let k=0;k<5;k++){
       const b=k*tau/5;
       for(const side of [-1,0,1]){
         const d=side?w*.64:w;
         vertex(x+cos(b+side*.57)*d,y+(side?.021:.043),z+sin(b+side*.57)*d,
           color(side?0xffbfe5:0xffffff),y*y,.5+side*.49,side?.59:.98);
       }
       const q=center+3*k;ix.push(center,q+2,q+1,center,q+3,q+2);
     }
   }
   return finish();
 }
 function isPad(x,z,margin=0){return pads.some(([px,pz,s])=>(x-px)**2+(z-pz)**2<(margin+s)**2);}
 function leaf(x,z,rad,bloom=0){
   if(world.ground(x,z)>-.052||isPad(x,z,rad*.87))return false;
   if(hypot((x+39.3)*1.16,z+15.2)<1.52||hypot((x+46.35)*1.13,z+13.25)<1.49)return false;
   const range=-(x+40)*.506-(z+9.2)*.863,side=(x+40)*.863-(z+9.2)*.506;
   if(range>0&&range<8.4&&Math.abs(side)<.78+rad)return false;
   const base=r(.009,.022),a=turn();
   pads.push([x,z,rad]);
   const tint=color(palette[Math.floor(random()*palette.length)]);
   const pad=[x,base,z,rad,a,tint];
   if(bloom||rad>.196&&random()<.29){
     rafts.push(pad);
     const bin=bloom===1?pink:bloom===2?ivory:random()<.17?buds:random()<.66?pink:ivory;
     const shade=bin===pink?color(0xffffff).lerp(color(0xff9aba),.5+.4*sin(5*x+6*z)):color(0xfffafe);
     bin.push([x,base+.009,z,rad*r(.87,1.09),a,shade]);
   }else (random()>.5?leaves:rests).push(pad);
   return true;
 }
 // The centre lane and two gaps in the mats are used by the duck families.
 const anchor=[[-43.24,-10.75,.361,1],[-39.62,-12.5,.345,2],[-38.92,-12.24,.262,1],
   [-44.45,-12.18,.302,2],[-41.02,-14.78,.299,1],[-46.1,-16.12,.35,1],
   [-45.1,-17.3,.283,2],[-47.46,-17.19,.26,1],[-42.46,-16.95,.297,2]];
 for(const p of anchor)leaf(...p);
 const patches=[[-43.55,-10.49,1.72],[-39.33,-12.39,1.47],[-44.93,-12.43,1.08],
   [-40.1,-14.55,1.46],[-46.53,-17.63,2.87],[-43.4,-18.3,2.09],[-40.31,-19.16,1.81],
   [-36.26,-10.78,1.66],[-45.65,-6.86,1.88],[-31.27,-8.19,1.68],[-25.59,-13.44,1.5],[-22.8,-7.13,1.31]];
 for(let i=0;i<19;i++){
   const a=i*tau/19+r(-.062,.062),d=r(.61,.93);
   patches.push([-44+15.6*d*cos(a),-14+13.7*d*sin(a),r(1.1,2.59)]);
 }
 for(const [x,z,size] of patches){
   for(let j=0;j<13*size*size;j++){
     const d=size*sqrt(random()),a=turn();
     leaf(x+d*cos(a),z+d*sin(a)*.87,r(.119,.344)*(1-.27*d/size));
   }
 }
 // Place reed roots on the actual waterline, not the nominal ellipse. Broken
 // stands leave gaps to expose gravel, flowers and the tree silhouettes.
 for(let i=0;i<7350;i++){
   const x=r(-61.7,-22),z=r(-29,1.2),y=world.ground(x,z);
   if(y<-.18||y>.46)continue;
   const spread=sin(.96*x+1.52*z)+cos(2.2*x-z*.74)+.4*cos(x*3.1+z*2.85);
   const size=.91+.18*cos(2.2*x-.71*z)+r(-.19,.29);
   if(y<.15&&spread>-.81){
     const hue=color(0xffffff).multiplyScalar(r(.69,1.19));
     (random()<.24?spikes:grass).push([x,y-.07,z,size,turn(),hue]);
   }else if(y>0&&spread<.47&&random()<.64){
     const tint=color([0xf1bcff,0xffadd5,0xffecd9,0xb9c9ff,0xffdd76][i%5]);
     blooms.push([x,y-.04,z,r(.78,1.28),turn(),tint]);
   }
 }
 batch(padGeometry(),rafts.concat(leaves,rests),'pad','切れ込みと葉脈のある浮葉',veins);
 batch(rosette(false,false),pink,'lily','桃色の睡蓮');
 batch(rosette(true,false),ivory,'lily','白い睡蓮');
 batch(rosette(false,true),buds,'lily','睡蓮のつぼみ');
 batch(bladeMesh(false),grass,'reed','葦の群落');
 batch(bladeMesh(true),spikes,'reed','蒲の穂');
 batch(meadow(),blooms,'wild','水際の花々');
 // The grasses fade to shorter blades in the clearings behind the reed beds.
 for(let i=0;i<900;i++){
   const x=r(-63,-26),z=r(-31.5,3.5),q=world.coveBed(x,z);
   if(q<.21||q>2.39||z>1.27&&x> -30)continue;
   const c=color([0x8ab45c,0x62944d,0xabb556,0x93cc65][i%4]);
   for(let j=0;j<6;j++){
     const u=x+r(-.67,.67),v=z+r(-.67,.67),y=world.ground(u,v);
     if(y>.041)bank.push([u,y-.056,v,r(.27,.58),turn(),c]);
   }
 }
 batch(bladeMesh(false,true),bank,'reed','柳の木陰の草むら');
 function update(t,dt,boat,night,quality,season,activeFloat){
   root.visible=boat.x<5&&boat.z> -48;
   if(!root.visible)return;
   for(const [mesh,high,low] of counts)mesh.count=quality?low:high;
   time.value=t;nightfall.value=night;autumn.value=season===2?1:0;snow.value=season===3?.78:0;
   const yaw=boat.heading||0;
   hull.value.set(boat.x,boat.z,sin(yaw),-cos(yaw));
   if(activeFloat)bobber.value.set(activeFloat.x,activeFloat.z);else bobber.value.set(80,80);
 }
 return {update,pads,isPad};
};
