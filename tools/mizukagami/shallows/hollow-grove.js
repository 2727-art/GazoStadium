'use strict';
// The canopy and its reflected silhouette are the same geometry. Only the
// high camera makes a small, screen-aligned clearing around the boat.
window.createHollowGrove=function(scene,kit,world){
 const T=THREE,{sin,cos,PI,max,min,abs}=Math,tau=2*PI;
 const root=new T.Group();root.name='沈み木の淵・楓とブナの森';scene.add(root);
 const rand=kit.rng(549087),r=(a,b)=>a+(b-a)*rand(),angle=()=>rand()*tau;
 const V=(...a)=>new T.Vector3(...a),C=n=>new T.Color(n);
 const offset=(p,a,d,h)=>V(p.x+d*cos(a),p.y+h,p.z+d*sin(a));
 const time={value:0},season={value:1},hull={value:V()},night={value:0};
 // Tile the bark both around and along the trunk, preserving the direction
 // of growth even where a side branch forks and turns back on itself.
 const bark=kit.paint(512,512,(c,w,h)=>{
   c.fillStyle='#aba697';c.fillRect(0,0,w,h);
   for(let i=0;i<1600;i++){
     const a=angle(),x=r(0,w),y=r(0,h),length=r(12,93),width=.65+rand()**3*5;
     c.lineCap='round';c.lineWidth=width;
     c.strokeStyle=i%3?'#34242a87':'#efe6c8a1';c.beginPath();
     for(let side=-1;side<2;side++){
       c.moveTo(x,y+h*side);
       for(let k=1;k<=7;k++)c.lineTo(x+sin(a+k*.53)*3+r(-2,2),y+length*k/7+h*side);
     }
     c.stroke();
   }
   for(let i=0;i<730;i++){
     const x=r(0,w),y=r(0,h);
     for(let j=0;j<10;j++){
       c.fillStyle=i%2?'#c7d79782':'#222525ab';
       c.fillRect(x+r(-7,7),y+r(-9,9),r(1,4),r(1,4));
     }
   }
 });
 // Four cutouts belong to a single draw material: hand-veined beech leaves,
 // seven-pointed maple leaves, deep crown infill and pinnate fronds.
 const foliage=kit.paint(1536,1536,c=>{
   c.scale(1.5,1.5);
   function leaf(x,y,a,len,w,maple){
     c.save();c.translate(x,y);c.rotate(a);
     const br=Math.floor(r(153,255));
     c.fillStyle='rgb('+br+','+br+','+Math.round(br*.96)+')';
     c.beginPath();c.moveTo(0,0);
     if(maple){
       for(let j=-3;j<=3;j++){
         const theta=j*.45,extent=len*(1-.044*j*j)*r(.91,1.06);
         c.lineTo(sin(theta-.225)*len*.29,cos(theta-.225)*len*.29);
         c.lineTo(sin(theta-.12)*extent*.73,cos(theta-.12)*extent*.73);
         c.lineTo(sin(theta)*extent,cos(theta)*extent);
         c.lineTo(sin(theta+.12)*extent*.63,cos(theta+.12)*extent*.63);
       }
     }else{
       c.bezierCurveTo(-w*.7,len*.13,-w*1.38,len*.61,.1*w,len);
       c.bezierCurveTo(w*1.05,len*.68,w*.87,len*.19,0,0);
     }
     c.fill();c.clip();
     c.fillStyle='#29313759';c.fillRect(-len,0,len,len);
     c.beginPath();c.moveTo(0,0);c.lineTo(.03*len,len*.93);
     for(let j=-2;j<=2;j++){
       if(!j)continue;
       c.moveTo(0,maple?0:len*(.2+abs(j)*.12));
       c.lineTo(maple?.37*j*len:Math.sign(j)*w,maple?len*.7:len*(.43+abs(j)*.12));
     }
     c.strokeStyle='#fff9cc77';c.lineWidth=1.2;c.stroke();
     if(!maple){
       c.beginPath();
       for(let j=1;j<9;j++){
         const u=j*.096;
         c.moveTo(.03*len*u,u*len);
         c.quadraticCurveTo((j%2?1:-1)*w*.53,len*(u+.044),(j%2?1:-1)*w,len*(u+.17));
       }
       c.strokeStyle='#ffe19184';c.lineWidth=.8;c.stroke();
     }
     c.restore();
   }
   function twig(x,y,a,len,w){
     c.beginPath();c.moveTo(x,y);c.lineTo(x+sin(a)*len,y+cos(a)*len);
     c.strokeStyle='#796545';c.lineWidth=w;c.stroke();
   }
   for(let tile=0;tile<4;tile++){
     c.save();c.translate((tile%2)*512,Math.floor(tile/2)*512);
     c.beginPath();c.rect(5,5,502,502);c.clip();
     if(tile===3){
       twig(256,0,0,480,4);
       for(let i=0;i<32;i++){
         const k=(i+1)/34,span=192*sin(k**.73*PI)**.61;
         for(const side of [-1,1])leaf(256,456*k,side*(1.01+r(-.17,.1)-.3*k),span*r(.82,1.18),12,false);
       }
       leaf(256,421,0,72,14,false);
     }else{
       const maple=tile===1;
       twig(256,0,0,438,4);
       const tips=[];
       for(let j=0;j<12;j++){
         const d=(j+.3)/12,h=32+361*d;
         const a=(j%2?-1:1)*r(.77,1.32);
         const span=(1-.65*d*d)*r(145,217);
         twig(256,h,a,span,3);
         for(let i=0;i<8;i++){
           const t=(i+.3)/8,b=a+(i%2?1:-1)*r(.6,1.26);
           const x=256+sin(a)*span*t,y=h+cos(a)*span*t;
           tips.push([x,y,b]);
         }
       }
       if(tile===2)for(let i=0;i<110;i++){
         const a=angle(),d=rand()**.5*193;
         tips.push([256+d*cos(a),245+d*sin(a),a]);
       }
       for(const [x,y,a] of tips)leaf(x,y,a,maple?r(28,49):r(34,64),r(14,26),maple);
       leaf(256,423,.15,74,28,maple);
     }
     c.restore();
   }
 });
 foliage.wrapS=foliage.wrapT=T.ClampToEdgeWrapping;foliage.anisotropy=2;
 const wood=new T.MeshLambertMaterial({side:T.DoubleSide,map:bark,vertexColors:true});
 const leaves=new T.MeshLambertMaterial({side:T.DoubleSide,map:foliage,vertexColors:true,alphaTest:.36});
 const depth=new T.MeshDepthMaterial({map:foliage,side:T.DoubleSide,depthPacking:T.RGBADepthPacking,alphaTest:.41});
 function wind(shader){
   shader.uniforms.groveTime=time;
   shader.vertexShader='uniform float groveTime;attribute float flex;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     float gust=sin(position.x*.82+position.z*.48+groveTime*1.23);
     float flicker=sin(position.y*3.1-position.z*1.1+groveTime*2.7);
     transformed+=flex*vec3(.82*gust+.25*flicker,.28*flicker,.38*gust);
   `);
 }
 depth.onBeforeCompile=wind;
 for(const mat of [wood,leaves]){
   mat.customProgramCacheKey=()=>mat===wood?'hollow-bark':'hollow-canopy';
   mat.onBeforeCompile=s=>{
     if(mat===leaves){
       wind(s);s.uniforms.groveSeason=season;s.uniforms.groveNight=night;
       s.vertexShader='uniform float groveSeason,groveNight;\n'+s.vertexShader.replace('#include <color_vertex>',`
         #include <color_vertex>
         float sunlight=sin(position.x*.72+position.z*.87+groveTime*.37)+.48*sin(position.y*2.+position.z*.3);
         float lit=smoothstep(.23,1.26,sunlight);
         float power=max(vColor.g,vColor.r);
         if(groveSeason<.5)vColor.rgb=mix(vColor.rgb,vec3(.93,1.22,.21)*power,.44);
         else if(groveSeason>2.5)vColor.rgb=mix(vec3(.093,.121,.15),vec3(1.52,1.68,1.71),min(1.,power));
         else if(groveSeason>1.5)vColor.rgb=power*mix(vec3(1.42,.156,.037),vec3(1.84,.88,.136),lit+.14);
         vColor.rgb*=mix(vec3(.78,.89,1.),vec3(1.69,1.63,.88),lit*(1.-groveNight));
       `);
       s.fragmentShader=s.fragmentShader
         .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;')
         .replace('#include <opaque_fragment>',`
           outgoingLight+=diffuseColor.rgb*vec3(.092,.088,.075);
           #include <opaque_fragment>
         `);
       lakeBotany.canopy(s);
     }else lakeBotany.bark(s);
     s.uniforms.groveHull=hull;
     s.vertexShader='uniform vec3 groveHull;varying vec3 eyeSpace;\n'+s.vertexShader.replace('#include <project_vertex>',`
       #include <project_vertex>
       eyeSpace=mvPosition.xyz-(modelViewMatrix*vec4(groveHull,1.)).xyz;
     `);
     s.fragmentShader='varying vec3 eyeSpace;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>',`
       #include <clipping_planes_fragment>
       if(cameraPosition.y>9.&&eyeSpace.z>.4&&length(eyeSpace.xy)<3.1){
         float veil=smoothstep(1.83,3.1,length(eyeSpace.xy));
         if(fract(dot(floor(gl_FragCoord.xy),vec2(.75488,.56984)))>veil) discard;
       }
     `);
   };
 }
 const detail=[],shadows=[];
 function batch(){
   const positions=[],normals=[],rgb=[],uv=[],index=[],flex=[];
   function add(p,n,c,u,v,f=0){
     positions.push(p.x,p.y,p.z);normals.push(n.x,n.y,n.z);
     rgb.push(c.r,c.g,c.b);uv.push(u,v);flex.push(f);
     return flex.length-1;
   }
   function quad(id,span){index.push(id-span-1,id-span,id,id-span-1,id,id-1);}
   function finish(name,mat,cast,lite=false){
     const geo=new T.BufferGeometry();
     for(const [key,values,dimension] of [['position',positions,3],['normal',normals,3],['color',rgb,3],['uv',uv,2]])
       geo.setAttribute(key,new T.Float32BufferAttribute(values,dimension));
     if(mat===leaves)geo.setAttribute('flex',new T.Float32BufferAttribute(flex,1));
     geo.setIndex(index);
     const mesh=new T.Mesh(geo,mat);root.add(mesh);mesh.name=name;
     mesh.castShadow=cast;mesh.receiveShadow=true;
     if(mat===leaves){
       mesh.customDepthMaterial=depth;
       if(cast)shadows.push(mesh);
     }
     if(lite)detail.push(mesh);
   }
   return {add,quad,finish};
 }
 const trunk=batch(),canopy=batch(),fine=batch(),ground=batch();
 // Project the previous normal onto the next cross section to avoid UV
 // twists along a crook. The outer bank carries roots above and below water.
 function limb(points,start,end,steps,sides,base){
   const curve=new T.CatmullRomCurve3(points),twist=angle(),seed=angle();
   let axis=V(0,0,1),length=0,prev;
   for(let layer=0;layer<=steps;layer++){
     const k=layer/steps,p=curve.getPoint(k),dir=curve.getTangent(k);
     if(prev)length+=p.distanceTo(prev);prev=p;
     if(abs(dir.dot(axis))>.985)axis.set(1,0,0);
     axis.addScaledVector(dir,-axis.dot(dir)).normalize();
     const cross=dir.clone().cross(axis);
     const radius=(start+(end-start)*k)*(1+.062*sin(seed+11*k))*(sides>9?1+.48*(1-k)**11:1);
     for(let i=0;i<=sides;i++){
       const a=i*tau/sides+twist+k*.42;
       const n=axis.clone().multiplyScalar(cos(a)).addScaledVector(cross,sin(a));
       const ridge=(.09*sin(5*a+seed+k*2.7)+.048*cos(8*a+k*4.71))*min(1,5*radius);
       const q=p.clone().addScaledVector(n,radius*(1+ridge));
       const moss=max(0,min(1,n.y*.82+.12+.19*cos(3*a+11*k)+.29*(1-min(q.y,1))));
       const color=base.clone().lerp(C(0x879c47),moss).multiplyScalar((.72+min(.55,q.y*.23))*(1+ridge*1.55));
       const id=trunk.add(q,n,color,max(1,Math.round(start*3.7))*i/sides,length*.52);
       if(i&&layer)trunk.quad(id,sides+1);
     }
   }
 }
 function spray(b,p,a,len,width,rise,arc,roll,tone,tile,flex){
   const x=cos(a),z=sin(a),steps=tile===3?4:2;
   const u=(tile%2)*.5,v=1-Math.floor(tile/2)*.5;
   const sweep=r(-.12,.12)*len;
   for(let j=0;j<=steps;j++){
     const t=j/steps,span=width*(.58+.42*sin(t*PI*.88))*.5;
     const alt=p.y+t*rise+sin(PI*t)*arc,curve=sweep*t*t;
     const hue=tone.clone().multiplyScalar(.47+.79*t);
     for(const side of [-1,1]){
       const d=span*side;
       const pt=V(p.x+x*t*len+z*(curve+d),alt+roll*d,p.z+z*t*len-x*(curve+d));
       const n=V(x*.47+z*side*.2,.86+.26*t,z*.47-x*side*.2).normalize();
       const id=b.add(pt,n,hue,u+.25+side*.249,v-.5*t,flex*t);
       if(j>0&&side===1)b.quad(id,2);
     }
   }
 }
 const palette=[
   [0x173c2a,0x509442,0xc2d257],
   [0x0d3333,0x348054,0x95c747],
   [0x59132a,0xf04016,0xffb33a],
   [0x273b16,0x86aa24,0xffdf42]
 ].map(triplet=>triplet.map(C));
 function crown(point,s,tone,v,tile){
   const [dark,middle,light]=palette[tone];
   const base=middle.clone().lerp(light,rand()**2*.61+v*.24).multiplyScalar(r(.76,1.25));
   for(let j=0;j<11;j++){
     const a=2.4*j+r(-.4,.4),low=j<3,top=j>7;
     const reach=s*(top?r(.5,1.15):r(.83,1.77));
     const hue=base.clone().lerp(dark,low?.63:r(.04,.34)).multiplyScalar(top?r(1.21,1.8):r(.91,1.42));
     const origin=offset(point,a,low?0:.15*s,r(-.14,.19)*s);
     const end=s*(low?r(-.76,-.29):top?r(.49,1.13):r(-.49,.39));
     const width=s*(low?r(1.49,1.97):r(1.06,1.63));
     spray(j===2||j===7||j===9?fine:canopy,origin,a,reach,width,end,s*r(.19,.48),
       r(-.78,.78),hue,low&&tile!==1?2:tile,r(.042,.115)*s);
     // Smaller pendant fans catch the light below the shadow of a branch.
     // Their tips hang free while their attachment follows the same gust.
     if(j===1||j===4||j===5||j===8){
       const tip=offset(origin,a,.73*reach,end*.72+s*.157);
       const hue2=base.clone().lerp(light,j===1?.26:.45).multiplyScalar(1.31);
       spray(fine,tip,a+(j%2?.68:-.68),.55*s,.75*s,-.52*s,.078*s,.37,hue2,tile,.09*s);
     }
   }
 }
 function tree(p,lean,s,tone,hero=false){
   const maple=tone===2;
   const barkColor=C(maple?0x714439:rand()>.5?0x8b7457:0x70584a);
   const off=(p,a,d,y)=>offset(p,a,d*s,y*s);
   p.y=world.ground(p.x,p.z);
   const foot=off(p,0,0,-.4),bend=off(p,lean+.22,.63,1.67);
   const elbow=off(bend,lean-.76,.87,1.18);
   const rise=off(elbow,lean+1.6,.81,1.66),top=off(rise,lean-.82,.96,1.73);
   const peak=off(top,lean+.56,.65,.93);
   const thickness=s*(hero?.57:.47);
   limb([foot,off(p,lean,.06,.39),bend,off(bend,lean-1.35,.49,.48),elbow,rise,top,peak],
     thickness,.073*s,hero?22:14,hero?15:10,barkColor);
   for(let i=0;i<(hero?11:7);i++){
     const a=lean+tau*i/(hero?11:7)+r(-.18,.18),len=r(1.18,2.49);
     const end=off(p,a,len,0),shoulder=off(p,a+.21,.72*len,0);
     end.y=world.ground(end.x,end.z)-.13;
     shoulder.y=world.ground(shoulder.x,shoulder.z)+s*.09;
     limb([off(p,lean,.13,r(.66,1.26)),off(p,a-.11,.53,.28),shoulder,end],
       thickness*r(.32,.53),.026*s,hero?7:4,6,barkColor);
   }
   const count=hero?12:9;
   for(let i=0;i<count;i++){
     const v=i/count,a=i===0?lean:lean+2.4*i+r(-.33,.33);
     const base=i<2?bend:v<.51?elbow:v<.83?rise:top;
     const span=(i===0&&hero?4.8:r(2.74,4.13))*(1-.62*v*v);
     const tip=off(base,a,span,i===0?1.31:r(.84,2.41));
     const knuckle=off(base,a+.27,.41*span,r(.31,.97));
     const wrist=knuckle.clone().lerp(tip,.58);
     wrist.y-=s*r(.07,.4);
     const rad=s*(.224-.146*v);
     limb([base,knuckle,wrist,tip],rad,.036*s,hero?9:6,hero?8:6,barkColor);
     for(let j=0;j<(hero?4:3);j++){
       const source=j===0?knuckle:wrist,dir=a+(j-1)*1.07;
       const node=j===1?tip:off(source,dir,r(.98,1.81),r(.42,1.27));
       if(j!==1){
         const midpoint=source.clone().lerp(node,.48);midpoint.y+=r(-.25,.13)*s;
         limb([source,midpoint,node],rad*.54,.014*s,4,4,barkColor);
       }
       crown(node,s*r(.93,1.27),tone,v,maple?1:0);
     }
   }
   crown(peak,s*1.31,tone,1,maple?1:0);
 }
 // Place each root on the real, irregular bank. Leave the northern notch
 // between the tall trees open for the moon and reflected sky.
 function rim(a,d){
   let low=8,high=24;
   for(let i=0;i<16;i++){
     const dist=(low+high)*.5;
     if(world.hollowBed(-56+dist*cos(a),-50+dist*sin(a))<d)low=dist;else high=dist;
   }
   return V(-56+high*cos(a),0,-50+high*sin(a));
 }
 for(const [a,d,lean,size,tone,hero] of [
   [-.94,.83,2.43,1.2,2,true],[-2.07,.69,1.08,1.31,0,true],
   [-.53,1.51,2.63,.97,1],[-1.22,3.39,1.11,.79,3],
   [-2.33,2.35,.61,.87,3],[-2.58,.85,.39,1.1,1],
   [-1.84,3.7,2.19,.82,1],[-.18,.78,3.46,.84,0],
   [2.88,1.03,-.58,1.05,3],[2.48,2.7,.03,1.08,0],[2.12,.76,-1.53,.95,1],
   [1.66,1.63,-1.29,1.12,0],[.48,.86,3.71,.93,3]
 ])tree(rim(a,d),lean,size,tone,hero);
 // Arching fern fronds and layered thickets share the canopy atlas.
 function understory(p,size,fern){
   p.y=world.ground(p.x,p.z)-.044;
   const [dark,middle,tip]=palette[rand()>.45?1:0];
   const count=fern?9:15;
   for(let i=0;i<count;i++){
     const f=i/count,a=i*2.4+r(-.29,.29);
     const color=dark.clone().lerp(middle,f+.24).lerp(tip,rand()**2*.47).multiplyScalar(.74+f);
     const len=(1.09-.64*f)*size*r(.69,1.34);
     const h=(fern?.14:.55)*size*(.55+f*1.56);
     spray(fern?fine:ground,p,a,len,size*(fern?.38:.94),h,
       (fern?.42:.24)*size,r(-.44,.44),color,fern?3:i%3===0?2:0,.057*size);
   }
 }
 for(let i=0;i<250;i++){
   const a=angle(),base=rim(a,r(.44,5.3));
   if(world.hollowBed(base.x,base.z)<.07)continue;
   for(let j=0;j<3;j++){
     const p=offset(base,angle(),r(0,1.26),0),q=world.hollowBed(p.x,p.z);
     if(q>.19&&q<6.3)understory(p,q<.95?r(.32,.8):r(.62,1.56),q<.94||j===2);
   }
 }
 // Fill the higher banks between the pines, retaining a portion of visible
 // sky in the saddle and a band of younger, brighter foliage at its foot.
 for(let i=0;i<164;i++){
   const p=rim(r(-2.06,-1.07),r(2.52,8.4));
   understory(p,r(.83,1.91),false);
 }
 for(let i=0;i<70;i++){
   const p=rim(angle(),r(1.07,4.32));
   if(world.hollowBed(p.x,p.z)<.25)continue;
   understory(p,r(.71,1.32),false);
 }
 trunk.finish('楓とブナ・幹と根',wood,true);
 canopy.finish('沈み木の淵・ゆれる梢',leaves,true);
 fine.finish('木陰のシダと若葉',leaves,false,true);
 ground.finish('低木の茂み',leaves,false);
 function update(t,dt,boat,dusk,quality,currentSeason){
   root.visible=boat.x< -25&&boat.z< -18;
   if(!root.visible)return;
   time.value=t;hull.value.set(boat.x,.39,boat.z);night.value=dusk;
   season.value=currentSeason>=0?currentSeason:1;
   for(const mesh of detail)mesh.visible=!quality;
   for(const mesh of shadows)mesh.castShadow=!quality;
 }
 return {root,update};
};
