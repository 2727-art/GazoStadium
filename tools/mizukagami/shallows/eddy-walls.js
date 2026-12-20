'use strict';
// The sill is a ring of old basalt. Sample the same contours as the boat,
// including the breach, so no hidden wall blocks the channel in the mirror
// or the main view.
window.createEddyWalls=function(scene,kit,world){
 const T=THREE,{sin,cos,min,max,abs,hypot,PI}=Math,tau=2*PI;
 const rng=kit.rng(59303),range=(a,b)=>a+rng()*(b-a),turn=()=>tau*rng(),C=c=>new T.Color(c);
 const group=new T.Group(),clock={value:0},snow={value:0},nightfall={value:0};
 group.name='大渦・海蝕窓と柱状節理';scene.add(group);
 const needles=world.makeSprigs(group,kit,true,clock),sprigs=world.makeSprigs(group,kit,false,clock);
 function batch(){
   const positions=[],colours=[],indices=[],uv=[];
   function point(x,y,z,colour,k=1,u=0,v=0){
     const id=positions.length/3;
     positions.push(x,y,z);colours.push(k*colour.r,k*colour.g,k*colour.b);uv.push(u,v);return id;
   }
   function face(a,b,c){indices.push(a,b,c);}
   function quad(a,b,c,d){face(a,b,d);face(b,c,d);}
   function mesh(material,name){
     const g=new T.BufferGeometry();
     g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
     g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
     g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
     g.setIndex(indices);g.computeVertexNormals();
     const m=new T.Mesh(g,material);m.name=name;m.receiveShadow=true;group.add(m);return m;
   }
   return {point,face,quad,mesh};
 }
 const basalt=batch(),bark=batch(),foam=batch();
 // Seamless triplanar stone. Separate frequencies retain a large-scale
 // weathering pattern on distant cliffs and fine pits down at boat level.
 const seeds=Float32Array.from({length:65536},kit.rng(4573621));
 function field(x,y,n){
   const i=Math.floor(x),j=Math.floor(y),mask=n-1;
   const at=(a,b)=>seeds[(a&mask)+((b&mask)<<8)];
   let u=x-i,v=y-j;u*=u*(3-2*u);v*=v*(3-2*v);
   return (1-v)*((1-u)*at(i,j)+u*at(i+1,j))+v*((1-u)*at(i,j+1)+u*at(i+1,j+1));
 }
 const flecks=new Uint8Array(65536*4);
 for(let i=0;i<65536;i++){
   const u=(i%256)/256,v=(i>>8)/256,f=n=>field(u*n,v*n,n);
   const low=.61*f(4)+.24*f(8)+.15*f(16),mid=.65*f(32)+.35*f(64);
   flecks[4*i]=255*low;flecks[4*i+1]=255*mid;
   flecks[4*i+2]=255*(.49*f(128)+.51*seeds[i]);flecks[4*i+3]=255;
 }
 const texture=new T.DataTexture(flecks,256,256);
 texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
 texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.needsUpdate=true;
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.86,side:T.DoubleSide});
 material.onBeforeCompile=s=>{
   s.uniforms.eddyMap={value:texture};s.uniforms.eddySnow=snow;
   s.vertexShader='varying vec3 eddyP;\n'+s.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\neddyP=position;');
   s.fragmentShader='varying vec3 eddyP;uniform sampler2D eddyMap;uniform float eddySnow;\n'+s.fragmentShader
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
       vec3 en=(vec4(normal,0.)*viewMatrix).xyz;
       vec3 w=en*en;w*=w;w/=dot(w,vec3(1.));
       vec3 q=eddyP*.19;
       vec3 m=w.x*texture2D(eddyMap,q.zy).rgb+w.y*texture2D(eddyMap,q.xz).rgb+w.z*texture2D(eddyMap,q.xy).rgb-.5;
       vec3 d=texture2D(eddyMap,vec2(.28*eddyP.x+.18*eddyP.z,.021*eddyP.y)+vec2(m.x*.061,m.y*.033)).rgb-.5;
       float splinter=3.8*eddyP.x-3.17*eddyP.z+.72*eddyP.y+2.17*d.x+.38*m.y;
       float bedding=.92*eddyP.y+.14*eddyP.z+.052*eddyP.x+.13*m.y+.27*m.x;
       float seams=abs(sin(3.17*bedding+.89*sin(bedding*1.71)));
       float edge=1.-smoothstep(.02,.16,abs(sin(splinter)+m.z*.27));
       float joint=1.-smoothstep(.018,.15,seams);
       float salt=smoothstep(.07,.28,d.x+.33*m.y)*(.36+.61*m.z);
       float lichen=smoothstep(.23,.6,en.y+.79*m.x+.41*m.z+.44*m.y);
       float tide=1.-smoothstep(.13,1.37,eddyP.y+.42*m.y+m.x);
       float wet=max(tide,smoothstep(.09,.41,d.x+.39*m.x)*.78);
       vec3 colour=diffuseColor.rgb;
       colour*=max(.18,1.+.87*m.x+.72*m.y+.47*m.z+.87*d.x+.49*d.z-.54*joint-.56*edge);
       colour*=1.+.13*sin(bedding*5.8)+.11*cos(splinter);
       colour=mix(colour,colour*vec3(1.71,1.21,.84),salt);
       colour=mix(colour,vec3(.088,.174,.019)*(.78+1.2*m.y+.54*m.z+d.x),lichen);
       colour=mix(colour,vec3(.78,.91,1.),eddySnow*smoothstep(.36,.56,en.y+.5*m.y));
       diffuseColor.rgb=colour*(1.-.57*wet);
       roughnessFactor=mix(roughnessFactor,.23,wet);
       normal=normalize(normal+vec3(.17*m.z,.12*m.y,.18*d.z));
    `);
 };
 lakeDetail.rock(material,.94,.18);
 // The near-vertical facets have chipped bevels and sloping fracture caps.
 // A distinct contact band binds the narrow flutes to the larger buttresses.
 function shard(x,z,r,h,base,lean=0,depth=1,round=false){
   const n=round?7:6,az=turn(),dx=r*lean,dz=r*range(-.14,.14),slant=range(-.28,.34);
   const hue=C(0x31465e).lerp(C(0xb6a48d),range(.09,.64));
   const ribs=Array.from({length:n},(_,j)=>[az+(j+range(-.09,.09))*tau/n,range(.85,1.075),range(-.13,.13)]);
   const layers=round?[[0,.79,.42],[.49,1,.82],[.91,.69,1.14],[1,.21,1.26]]:
     [[0,1.08,.37],[.25,1,.62],[.69,.89,.79],[.91,.86,1.06],[1,.64,1.13]];
   let prev;
   for(const [y,s,k] of layers){
     const row=[];
     for(const [a,q,d] of ribs){
       const radius=r*s*q*range(.91,1.07),u=cos(a)*radius,v=sin(a)*radius*depth;
       row.push(basalt.point(x+u+dx*y,base+(h-base)*y+y*(u*slant-v*.17+d*r),z+v+dz*y,hue,k*range(.72,1.19)));
     }
     if(prev)for(let j=0,i=n-1;j<n;i=j++)basalt.quad(prev[i],row[i],row[j],prev[j]);
     prev=row;
   }
   const top=basalt.point(x+dx,h+.037*r,z+dz,hue,1.21);
   for(let j=0,i=n-1;j<n;i=j++)basalt.face(prev[i],top,prev[j]);
   return [x+dx,h,z+dz];
 }
 function twig(a,b,r){
   const colour=C(0x594131),dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
   const phi=Math.atan2(dz,dx),theta=Math.atan2(dy,hypot(dx,dz));
   for(let k=0;k<2;k++)for(let i=0;i<=5;i++){
     const s=i*tau/5,R=r*(k?.56:1),u=R*cos(s),v=R*sin(s),p=k?b:a;
     const id=bark.point(p[0]-u*sin(phi)-v*sin(theta)*cos(phi),
       p[1]+v*cos(theta),p[2]+u*cos(phi)-v*sin(theta)*sin(phi),colour,range(.5,1.42));
     if(i&&k)bark.quad(id-7,id-1,id,id-6);
   }
 }
 function shrub(x,y,z,r,gold=false){
   const tone=gold?C(0xcc5c15).lerp(C(0xf3ad25),rng()):C(0x21543a).lerp(C(0xa8bc2c),rng()**1.54);
   for(let j=0;j<17;j++){
     const a=j*2.39+rng()*.6,d=r*range(.67,1.11),h=r*range(.11,.96);
     sprigs.spray(x,y,z,a,h,d,.76*d,tone.clone().multiplyScalar(range(.62,1.49)),.28*d,range(-.58,.58));
   }
 }
 // Wind-bent pines wear flattened crowns on the side away from the spray.
 function pine(x,y,z,h,hero=false){
   const bend=hero?range(.28,.51):range(.03,.18),az=range(-.46,.58),twist=turn();
   const tone=C(0x0c3d39).lerp(C(0x789637),rng()**2);
   const along=f=>{
     const u=h*(bend*f+.054*sin(6*f+twist));
     return [x+u*cos(az),y+h*f,z+u*sin(az)];
   };
   let last=along(-.13);
   for(let k=1;k<=4;k++){
     const tip=along(k/4);
     twig(last,tip,h*(.054-.009*k));last=tip;
   }
   const tiers=hero?11:7;
   for(let j=0;j<tiers;j++){
     const f=(j+.3)/tiers,t=.22+.74*f,a=twist+j*2.39,tip=along(t);
     const d=h*(hero?.41:.28)*(1-.74*f)*range(.78,1.14);
     const centre=[tip[0]+d*(.74*cos(a)+bend),tip[1]+h*.061,tip[2]+d*.78*sin(a)];
     twig(tip,centre,h*.014*(1-.45*f));
     for(let i=0;i<(hero?14:9);i++){
       const b=2.399*i+a,w=(d*.74+.05*h)*range(.57,1.23);
       const colour=tone.clone().multiplyScalar((.46+.86*f)*range(.64,1.39));
       needles.spray(...centre,b,w*range(-.31,.26),w,w*.78,colour,.17*w,range(-.46,.46));
     }
   }
   for(let i=0;i<8;i++){
     const q=along(.95),r=h*range(.061,.12);
     needles.spray(...q,i*2.4,r*.62,r,r*.64,tone,.21*r,.24);
   }
 }
 function rim(a,inset){
   const dx=sin(a),dz=-cos(a);
   for(let d=15;d<34;d+=.16){
     const x=-24+dx*d,z=-107+dz*d;
     if(world.eddyBed(x,z)>inset)return [x,z];
   }
 }
 // An irregular, wave-cut opening in the northeast wall. Each ring follows
 // a bent centreline between two shoulders on the actual shoreline.
 const aperture=.156,left=rim(aperture-.205,2.03),right=rim(aperture+.205,2.03);
 if(left&&right){
   const span=hypot(right[0]-left[0],right[1]-left[1]);
   const dx=(right[0]-left[0])/span,dz=(right[1]-left[1])/span;
   const bridge=(t,u,v)=>[left[0]+t*span*dx+u*dx-v*dz,left[1]+t*span*dz+u*dz+v*dx];
   const a=shard(...left,2.43,7.58,-2,-.08);
   const b=shard(...right,2.84,10.18,-2,.16);
   pine(...a,2.98,true);pine(...b,3.24,true);
   const tone=C(0x807d73);
   let row;
   for(let i=0;i<=24;i++){
     const t=i/24,f=sin(PI*t),height=4.52+3.36*f**.73+1.67*t+.21*sin(t*21);
     const next=[],tilt=-.81*cos(PI*t);
     for(let j=0;j<10;j++){
       const az=tau*j/10,r=(2.23-.94*f+.19*sin(12*t))*range(.79,1.13);
       const [x,z]=bridge(t,tilt*cos(az)*r,sin(az)*r*1.28+.38*f);
       next.push(basalt.point(x,height+r*cos(az),z,tone,range(.65,1.05)*(.78+.46*cos(az))));
     }
     if(row)for(let j=0,k=9;j<10;k=j++)basalt.quad(row[k],next[k],next[j],row[j]);
     row=next;
     if(i%2===0){
       const [x,z]=bridge(t,0,.54);
       shrub(x,height+1.05,z,range(.54,1.06),i%6===0);
     }
   }
   for(const side of [-1,1])for(let i=0;i<8;i++){
     const [x,z]=bridge(side<0?0:1,side*range(.82,2.4),range(-1.36,1.6));
     shard(x,z,range(.42,1.36),range(2.11,side<0?7:9.7),-1.64,.1);
   }
 }
 // Two narrow silver streams spill over a lip in the high western wall.
 // Height is quadratic in fall time. The same parameter transports broken
 // highlights through the sheet and stretches them as the water accelerates.
 function stream(x,z,a,w,h){
   const dx=sin(a),dz=-cos(a),col=C(0xf5ffff);
   for(let i=0;i<=15;i++){
     const s=i/15;
     for(let j=0;j<=6;j++){
       const u=j/6,v=w*(2*u-1)*(1-.32*s+.84*s*s);
       const d=.49-1.68*s-.16*s*s+.16*cos(5.2*u);
       const id=foam.point(x+dx*d-dz*v,h+.19-(h+.68)*s*s,z+dz*d+dx*v,col,1,u,s);
       if(i&&j)foam.quad(id-8,id-1,id,id-7);
     }
   }
 }
 const cascade=new T.ShaderMaterial({
   uniforms:{grit:{value:texture},time:clock,dusk:nightfall},
   transparent:true,depthWrite:false,side:T.DoubleSide,
   vertexShader:`
    varying vec2 st;
    void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
   `,
   fragmentShader:`
    uniform sampler2D grit;uniform float time,dusk;varying vec2 st;
    void main(){
      vec2 p=vec2(st.x*.71,st.y-time*.69);
      vec3 n=texture2D(grit,p*vec2(.86,.29)).rgb;
      float mist=smoothstep(.79,1.,st.y),edge=abs(2.*st.x-1.);
      float opacity=smoothstep(.22,.69,n.x*.65+n.y*.42+n.z*.18+.15*mist);
      opacity*=1.-smoothstep(.49,1.05,edge+.48*(n.y-.5));
      vec3 c=mix(vec3(.48,.76,.89),vec3(.81,.96,1.),n.y);
      gl_FragColor=vec4(c*mix(vec3(1.),vec3(.146,.263,.46),dusk),.79*opacity);
    }
   `
 });
 const rise=(a,h)=>Math.exp(-a*a*h);
 for(let j=0;j<68;j++){
   const a=(j+range(-.2,.2))*tau/68-PI,pt=rim(a,1.7);
   if(!pt||a>1.92&&a<2.7||abs(a-aperture)<.273||abs(a+.998)<.104)continue;
   // The central saddle leaves sky above the whirlpool; tall, uneven flanks
   // guide the eye back down to the water instead of making a level rampart.
   const k=1-.89*rise(a+.357,22),h=k*(6.2+3.14*cos(10*a)+2.7*sin(14*a)+1.92*cos(24*a)
     +6.43*rise(a+1.15,8.1)+6.82*rise(a-.68,13.8)+range(-1,1.2));
   const [x,z]=pt,dx=sin(a),dz=-cos(a),r=range(1.42,2.18);
   const peak=max(1.03,h),base=shard(x+dx*r*.47,z+dz*r*.47,r*1.31,peak,-1.51,.16*cos(a*4));
   if(rng()>.21)pine(...base,range(1.45,3.96),j%4===1);
   for(let q=0;q<6;q++){
     const v=range(-1.33,1.33),d=range(-.89,.42),u=x+dx*d+dz*v,b=z+dz*d-dx*v;
     const radius=range(.37,.86),level=max(.52,peak*range(.25,1.08));
     const shelf=shard(u,b,radius,level,-1.42,range(-.31,.29));
     if(q%3===0)shrub(...shelf,range(.43,.94),j%5===1);
   }
   if(k>.6){
     const rear=shard(x+5*dx,z+5*dz,range(2.32,3.75),peak+range(2,6.1),-.66,.31);
     if(j%2)pine(...rear,range(3.1,5.63));
   }
 }
 for(const [a,w,h] of [[-1.043,.72,9.61],[-.968,.41,8.76]]){
   const p=rim(a,.4);
   if(!p)continue;
   const [x,z]=p,dx=sin(a),dz=-cos(a);
   const lip=shard(x+1.83*dx,z+1.83*dz,1.96,h,-1.6);
   stream(x,z,a,w,h-.07);
   const shoulder=shard(x+4.9*dx,z+4.9*dz,2.3,h+1.43,-1.34,-.12);
   pine(...shoulder,4.16,true);
   shrub(lip[0]+dx,lip[1]-.04,lip[2]+dz,.98);
 }
 for(let j=0;j<264;j++){
   const a=(j+rng())*tau/264,p=rim(a,.38);
   if(!p)continue;
   const [x,z]=p;
   const r=range(.26,.81),level=range(.21,1.02)*r+.15;
   const ledge=shard(x,z,r,level,-1.31,.11,.93,true);
   if(j%3===1)shrub(...ledge,r*range(.65,1.29),j%8===1);
   if(j%7===0&&abs(a-5.3)>.112){
     const pt=rim(a,.93);
     if(pt)pine(pt[0],world.ground(...pt)-.19,pt[1],range(1.38,3.26));
   }
 }
 // Outlying sea stacks are drawn inside the collision footprints. The
 // largest needles each carry a lone pine leaning out over the lake.
 for(const [x,z,r,h] of world.eddyRocks){
   const top=shard(x,z,r*.74,h,-2.46,.16,.98);
   if(h>3.78)pine(...top,h*.68,true);
   shrub(...top,r*.32,true);
   for(let j=0;j<10;j++){
     const a=j*2.4+range(-.18,.18),u=x+cos(a)*r*.61,v=z+sin(a)*r*.61;
     const cap=shard(u,v,r*range(.25,.39),h*range(.105,.81),-1.75,.22*cos(a));
     if(j%3===0)shrub(...cap,r*.28);
   }
 }
 // Low scree and tufts follow the actual bends of the northern cut.
 // The dry ledges sit back from the oars even on the tighter turn.
 for(const side of [-1,1]){
   for(let j=0;j<151;j++){
     const z=-42.7-j*.304+range(-.136,.136);
     if(z< -48.75&&z> -59.7)continue;
     const cx=z> -77.7?-1.65-(z+77.7)*.0201:-1.65+(z+77.7)*.681;
     let d=1.8;
     while(d<6.3&&world.ground(cx+side*d,z)<.07)d+=.09;
     if(d>=6.3)continue;
     const r=range(.19,.44)+rng()**3*.55;
     const x=cx+side*(d+.57*r);
     const h=world.ground(x,z)+r*range(.29,.98);
     const crown=shard(x,z,r,h,-.8,side*.1,.78,true);
     if(j%4===0)shrub(...crown,.44+r*.36,j%9===0);
     if(j%13===3)pine(x+side*r,world.ground(x+side*r,z)-.19,z,range(1.45,3.61));
   }
 }
 const faces=basalt.mesh(material,'柱状節理の断崖と岩礁');
 bark.mesh(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),'崖から張り出す黒松');
 foam.mesh(cascade,'岩肌を流れる白糸');
 needles.finish();sprigs.finish();
 function update(t,focus,night,quality,season){
   group.visible=!!focus&&focus.z< -22&&focus.x<22;
   if(!group.visible)return;
   clock.value=t;nightfall.value=night;snow.value=season===3?.9:0;
   faces.castShadow=focus.z< -77&&!quality;
 }
 return {root:group,update};
};
