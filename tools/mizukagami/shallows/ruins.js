'use strict';
// The tide dial rests on seven drowned landings. All distances are in lake metres.
window.createDragonRuins=function(scene,kit,stone,block){
 const T=THREE,{PI,sin,cos,abs,min,max,hypot}=Math,tau=PI*2;
 const rng=kit.rng(62374),rand=(a,b)=>a+(b-a)*rng(),pick=a=>a[Math.floor(rng()*a.length)];
 const temple=new T.Group();temple.name='竜の淵・潮を刻む神殿';scene.add(temple);
 const V=(...args)=>new T.Vector3(...args);
 function group(parent,x,y,z){
   const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
 }
 const fabric=group(temple,0,0,0);
 const ashlar=[0x889399,0x989c9a,0x768798,0xa3a8ae,0x82959c,0x859197];
 const basalt=0x354456,navy=0x1e3147,marble=0xb3b9b6,gold=0xe1af57,bronze=0xb47a39,jade=0x477980;
 const golds=new Set([gold,bronze]),mats=new Map();
 const aqua=new T.MeshBasicMaterial({color:0xffffff,vertexColors:true});
 function material(c){
   if(c.isMaterial)return c;
   if(!mats.has(c)){
     const gilded=golds.has(c);
     mats.set(c,new T.MeshStandardMaterial({color:c,map:stone,
       bumpMap:stone,bumpScale:gilded?.002:.019,
       roughness:gilded?.38:.78,metalness:gilded?.56:.04}));
   }
   return mats.get(c);
 }
 function add(p,g,c,x,y,z){
   const m=new T.Mesh(g,material(c));
   m.position.set(x,y,z);p.add(m);return m;
 }
 const cube=new T.BoxGeometry(),oct=new T.OctahedronGeometry(1),ivyStone=new T.IcosahedronGeometry(1,0);
 function box(p,c,x,y,z,w,h,d){
   const o=add(p,cube,c,x,y,z);o.scale.set(w,h,d);return o;
 }
 function gem(p,c,x,y,z,w,h,d=w){
   const o=add(p,oct,c,x,y,z);o.scale.set(w,h,d);return o;
 }
 function frustum(p,c,x,y,z,a,b,h,n=12){
   return add(p,new T.CylinderGeometry(a,b,h,n),c,x,y,z);
 }
 function cord(p,c,r,points,n=5){
   const path=new T.CatmullRomCurve3(points.map(q=>V(...q)));
   return add(p,new T.TubeGeometry(path,points.length*3,r,n,false),c,0,0,0);
 }
 function silhouette(p,c,outline,z,d,trim=.032){
   const shape=new T.Shape(outline.map(v=>new T.Vector2(...v)));
   return add(p,new T.ExtrudeGeometry(shape,{depth:d,bevelThickness:trim,bevelSize:trim,bevelSegments:1}),c,0,0,z);
 }
 // A bent, chamfered voussoir, with true end faces where stones have parted.
 function arch(p,c,lo,hi,start,stop,near,far,b=.035,segments=4){
   const data=[],indices=[];
   b=min(b,(hi-lo)*.32,(far-near)*.32);
   const profile=[[lo,near+b],[lo+b,near],[hi-b,near],[hi,near+b],[hi,far-b],[hi-b,far],[lo+b,far],[lo,far-b]];
   for(let i=0;i<=segments;i++){
     const a=start+(stop-start)*i/segments;
     for(const [r,z] of profile)data.push(r*sin(a),r*cos(a),z);
     if(i>0)for(let j=0;j<8;j++){
       const u=(i-1)*8+j,v=(i-1)*8+(j+1)%8;
       indices.push(u,v,u+8,v,v+8,u+8);
     }
   }
   const end=segments*8;
   for(let j=1;j<7;j++)indices.push(0,j+1,j,end,end+j,end+j+1);
   const geo=new T.BufferGeometry();
   geo.setAttribute('position',new T.Float32BufferAttribute(data,3));
   geo.setIndex(indices);
   return add(p,geo.toNonIndexed(),c,0,0,0);
 }
 // The strokes follow the radius of their keystone. Build each alphabet
 // once and instance its outline on the metal strips and freestanding stelae.
 const glyphs=[
   [[0,4,-2,2,0,-1,2,2,0,4],[0,-1,0,-4],[-2,-2,0,-3,2,-2]],
   [[-2,3,2,1,-2,-1,2,-3],[0,4,0,-4]],
   [[0,4,0,0,-2,-2,0,-4,2,-2,0,0],[-2,3,0,1,2,3]],
   [[-2,4,-2,0,2,-2,2,-4],[2,4,2,1,-2,-2,-2,-4]],
   [[0,4,-2,1,0,-2,2,1,0,4],[0,1,0,-4],[-2,-3,2,-3]],
   [[-2,3,0,0,2,3],[-2,0,0,-4,2,0],[0,4,0,2]],
   [[0,-4,-2,2,0,4,2,2,0,-4],[-2,0,2,0]],
   [[-2,-3,2,2,0,4,-2,2,2,-3],[-1,-4,1,-4]]
 ].map(strokes=>{
   const q=[];
   for(const line of strokes)for(let i=2;i<line.length;i+=2){
     const [x,y,a,b]=line.slice(i-2,i+2),dx=a-x,dy=b-y,k=.298/hypot(dx,dy);
     const u=dx*k,v=dy*k;
     const A=[x-u-v,y-v+u,0],B=[x-u+v,y-v-u,0],C=[a+u+v,b+v-u,0],D=[a+u-v,b+v+u,0];
     q.push(...A,...B,...C,...A,...C,...D);
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(q,3));return g;
 });
 function rune(p,x,y,z,k,s,rot=0){
   const m=add(p,glyphs[k%glyphs.length],aqua,x,y,z);
   m.scale.set(s,s,s);m.rotation.z=rot;return m;
 }
 const lights=[];
 function halo(p,x,y,z,size,power){
   const g=kit.glow(0x37bfff,size,power);g.position.set(x,y,z);p.add(g);
   lights.push({g,power});return g;
 }
 // Ivy and pale hanging tendrils are intentionally asymmetric.
 function drape(p,x,y,z,length){
   const h=length;
   for(let i=0;i<3;i++){
     const dx=rand(-.28,.28),l=h*rand(.35,1.07),off=rand(0,4);
     for(let j=0;j<l*9;j++){
       const f=j/(l*9),k=(1-.58*f)*rand(.073,.16);
       const leaf=add(p,ivyStone,pick([0x537433,0x3f7355,0x6ca167,0x446332]),x+dx+.056*sin(off+j*.8),y-j*.11,z+.07*cos(j));
       leaf.scale.set(k,.16*(1-f*.55),k*.58);leaf.rotation.z=.45*sin(j*1.8);
     }
   }
 }
 function moss(p,x,y,z,w){
   for(let j=0;j<9;j++){
     const o=add(p,ivyStone,pick([0x617c40,0x67944a,0x408361]),x+rand(-w,w)*.76,y+rand(-.045,.08),z+rand(-.1,.15));
     o.scale.set(rand(.16,.41)*w,.12,rand(.15,.38));o.rotation.y=rng();
   }
 }
 // Seven fractured steps of the central causeway. The lowermost courses
 // continue underneath the water, passing through the refraction pass.
 for(let i=0;i<7;i++){
   const width=16.4-.79*i,top=-.67+i*.267;
   for(let j=-4;j<=4;j++){
     if(abs(j)===4&&rng()<.32)continue;
     const x=24+j*width/9,z=-79.47-i*.42+rand(-.08,.08),d=9.12-i*.73;
     box(fabric,pick(ashlar),x,top-.31,z,width/9-.024,.59,d).rotation.z=rand(-.018,.018);
     box(fabric,basalt,x,top-.13,z+d/2,width/9-.04,.065,.054);
     if(i===0)box(fabric,basalt,x,-2.69,z,width/9,3.49,d);
   }
 }
 for(let x=16.5;x<=31.5;x+=1.5)for(let z=-83.64;z<-75;z+=1.38)block(x,z,1.12);
 for(const x of [15.2,32.8])block(x,-78.31,1.14);
 // A wide multi-course band frames the open sky. Interleave dark bronze
 // fillets and pale ledges so the silhouette reads even without the glow.
 const ring=group(fabric,24,4,-80);
 arch(ring,basalt,4.37,5.6,-2.76,2.76,-1.17,.23,.065,64);
 const pitch=tau/30;
 for(let n=-12;n<=12;n++){
   const a=n*pitch;
   const p=group(ring,0,0,0);
   p.rotation.z=-a;
   const q=pitch*.5-rand(.002,.005),tall=n%4===0,far=.92+rand(-.048,.032);
   arch(p,pick(ashlar),4.35,5.77+rand(-.05,.06),-q,q,-.88,far,.088);
   arch(p,navy,4.576,5.518,-q,q,far-.01,far+.041,.018);
   arch(p,gold,4.51,4.602,-q,q,far-.02,far+.083);
   arch(p,bronze,5.47,5.58,-q,q,far-.02,far+.079);
   if(tall){
     arch(p,marble,5.46,6.1,-.088,.088,-.67,far+.17,.06);
     const jewel=group(p,0,5.87,far+.206);
     gem(jewel,bronze,0,0,0,.42,.71,.26);
     gem(jewel,aqua,0,0,.14,.278,.53,.21);
     gem(jewel,navy,0,0,.27,.168,.285,.16);
   }
   if(abs(n)!==6)rune(p,0,5.047,far+.055,n+12,.078);
   if(abs(n)<9&&n%3===1)drape(p,.13,5.6,far+.21,rand(.52,1.51));
   if(rng()<.52)moss(p,0,5.7,far,.5);
   for(const side of [-1,1])gem(p,gold,side*.416,5.04,far+.058,.032,.095,.066);
 }
 arch(ring,bronze,4.14,4.39,-2.61,2.61,-.76,.92,.069,64);
 arch(ring,aqua,4.18,4.246,-2.61,2.61,.88,.952,.013,88);
 arch(ring,gold,3.92,3.968,-2.55,2.55,.51,.57,.013,72);
 // Twin drakes face the pearl. A stepped jaw and gold brow sit in
 // separate planes from the stone mane and the backswept antlers.
 function dragon(sign){
   const p=group(ring,sign*4.94,.75,1.24);p.scale.x=-sign;
   silhouette(p,basalt,[[-.92,-3.87],[-1.33,-2.7],[-1.51,-1.17],[-1.95,-.49],[-1.2,-.51],
     [-2.21,.44],[-1.27,.24],[-2.41,1.75],[-.98,.88],[-1.52,2.29],[.04,1.04],[.63,.83],
     [.92,.42],[1.83,.04],[1.94,-.42],[1.36,-.79],[.42,-.67],[.61,-1.09],[.23,-1.72],[.13,-3.06]],-.37,.59,.057);
   silhouette(p,pick(ashlar),[[-.48,-3.32],[-1.13,-1.4],[-.74,-1.58],[-1.58,-.32],[-.76,-.57],[-1.6,.42],
     [-.73,.33],[-1.84,1.52],[-.42,.83],[.34,.67],[.92,.12],[1.87,-.07],[1.78,-.34],[1.44,-.43],[.07,-.17],[-.32,-.68],[-.05,-1.74]],.21,.31);
   silhouette(p,marble,[[-.03,-.45],[.32,-.39],[1.63,-.59],[1.43,-.76],[.32,-.7],[.69,-1.27]],.23,.19);
   silhouette(p,gold,[[-.18,.34],[.68,.51],[.27,.71],[-.21,.76],[-1.78,2.23],[-.74,.74],[-1.56,.89]],.55,.09);
   silhouette(p,navy,[[.44,.275],[-.21,.29],[.055,-.095],[.35,.018],[.62,.24]],.54,.022);
   gem(p,aqua,.21,.126,.594,.27,.107,.085).rotation.z=.12;
   gem(p,navy,1.59,-.213,.577,.119,.052,.04);
   gem(p,marble,.67,-.42,.47,.084,.27,.07);
   gem(p,marble,1.38,-.45,.47,.076,.22,.08);
   cord(p,gold,.053,[[-.41,-3.14,.59],[-.56,-2,.59],[-1.15,-.66,.6],[-.71,-.85,.6],[-.36,-.69,.61],[-.27,-.26,.626]]);
   cord(p,gold,.036,[[1.35,-.37,.63],[1.24,-.83,.62],[1.51,-1.32,.67],[1.95,-1.44,.67],[2.5,-1.26,.58],[2.78,-1.34,.57]]);
   cord(p,bronze,.103,[[-.31,.62,.1],[-1.43,1.86,0],[-2.67,2.35,-.26],[-3.12,3.04,-.24]]);
   for(let j=0;j<4;j++){
     const y=-1.11-.46*j;
     gem(p,j%2?jade:bronze,-.64,y,.588,.18,.38,.08).rotation.z=.24;
   }
 }
 dragon(1);dragon(-1);
 // Full fluting follows the lean of the drum, including its uneven break.
 function pillar(x,z,h,r,lean,whole=false,heading=0){
   const p=group(fabric,x,0,z);
   p.rotation.set(rand(-.035,.035),heading,lean,'YXZ');
   const mark=(u,v,w)=>block(x-sin(lean)*u*cos(heading),z+sin(lean)*u*sin(heading),r*v+w);
   mark(0,1.58,.14);
   if(abs(lean)>.16)for(let i=1;i<h;i+=1.1)mark(i,1,.12);
   const shape=pick(ashlar);
   frustum(p,basalt,0,-1.37,0,r*1.29,r*1.49,4.12,8);
   const cap=(y,k,c,t,n=12)=>frustum(p,c,0,y,0,r*k,r*k,t,n);
   cap(.17,1.55,pick(ashlar),.77,8);
   cap(.55,1.44,basalt,.23);
   cap(.72,1.31,pick(ashlar),.26);
   cap(.864,1.28,gold,.086);
   cap(1.01,1.21,marble,.17);
   const top=max(h,1.48),base=1.05,drums=Math.ceil((top-base)/1.81);
   const dr=12;
   for(let j=0;j<drums;j++){
     const l=base+(top-base)*j/drums,d=(top-base)/drums;
     const pos=[],ix=[],n=dr*4;
     const cut=!whole&&j===drums-1;
     for(let i=0;i<n;i++){
       const a=tau*i/n,s=sin(a),c=cos(a),k=r*(i%4===0?.93:i%4===2?1.08:1);
       const w=cut?min(d*.32,.51)*(.84*sin(a*2+z)+.44*cos(a*5)+.39*sin(a*12+x)+.61*rand(-1,1)):0;
       pos.push(s*k,l,c*k,s*k*.976,l+d-.027+w,c*k*.976);
       const u=i*2,v=((i+1)%n)*2;
       ix.push(u,v,u+1,v,v+1,u+1,u+1,v+1,n*2);
     }
     pos.push(0,l+d-.019,0);
     const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(ix);
     add(p,geo.toNonIndexed(),pick(ashlar),0,0,0);
     cap(l-.016,1.077,basalt,.066,24);
     if(j%2===1)cap(l+.068,1.079,bronze,.066,24);
   }
   if(whole){
     cap(h,1.25,gold,.135);
     cap(h+.18,1.22,basalt,.28);
     frustum(p,shape,0,h+.52,0,1.58*r,1.2*r,.44,10);
     cap(h+.76,1.615,bronze,.11);
     cap(h+.87,1.58,marble,.162,8);
     cap(h+.992,1.28,basalt,.14,8);
     moss(p,0,h+1.1,r*.6,r);
     drape(p,-.55*r,h+.95,1.55*r,h*.36);
     drape(p,.14*r,h+.78,1.63*r,h*.22);
   }else if(r>.62){
     moss(p,0,h-.12,.68*r,.74*r);
     drape(p,.18,h,1.06*r,min(1.65,h*.32));
   }
   if(h<2.47)return;
   const N=Math.max(1,Math.floor((h-1.71)/.84));
   const y=1.27+N*.42;
   for(let k=0;k<3;k++){
     const sash=group(p,0,0,0);sash.rotation.y=k*tau/3;
     box(sash,navy,0,y,1.04*r,.78*r,N*.84+.22,.132);
     for(const side of [-1,1])box(sash,bronze,side*.387*r,y,1.04*r+.064,.043,N*.84+.29,.046);
     for(let j=0;j<N;j++)rune(sash,0,1.68+.84*j,1.04*r+.079,Math.floor(x+z+99+j),min(r*.106,.075));
     gem(sash,gold,0,y+N*.42+.093,1.04*r+.096,.11,.19,.08);
   }
   halo(p,0,y,1.06*r+.27,2,.17);
 }
 for(const a of [
   [16.15,-80,6.29,1.08,-.052,true,.22],[31.95,-80.28,7.38,.99,-.008,true,-.09],
   [12.61,-76.26,5.81,.84,-.17,false,.26],[35.63,-76.34,4.05,.91,-.32,false,-.19],
   [14.35,-78.74,3.42,.62,-.33],[34.44,-81.2,5.35,.67,.35],
   [9.65,-71.3,7.29,.889,.092,true,.62],[38.45,-70.42,6.56,.91,-.11,true,-.63],
   [9.66,-67.21,3.78,.96,.38,false,.79],[38.52,-66.35,2.28,.91,-.64,false,-.6],
   [19.18,-75.4,1.82,.58,.09,true],[28.82,-75.4,1.82,.58,-.09,true],
   [17.55,-76.18,1.28,.81,-.29],[30.57,-76.18,1.75,.88,.18],
   [12.1,-73.72,1.53,.53,-.35],[36.24,-74.15,1.64,.64,.11],
   [19.27,-83.91,8.17,.69,.07],[28.5,-84.03,5.46,.75,-.14],
 ])pillar(...a);
 // Two intact piers still carry most of their entablature. Broken
 // lintels below the foamy tide line bridge the gaps to the satellite piers.
 for(const sign of [-1,1]){
   const p=group(fabric,24,0,-80);
   p.scale.x=sign;
   for(let i=0;i<4;i++){
     const s=group(p,6.07+i*.8,1.96-i*.19,i*.12);
     s.rotation.z=-.09*rng();
     box(s,pick(ashlar),0,-2.18,0,.79,4.6,2.4);
     box(s,navy,0,-.04,.13,.8,.24,2.22);
     box(s,marble,0,.128,.13,.8,.085,2.41);
     moss(s,.1,.17,1.21,.44);
   }
   const y=sign<0?7.21:8.3;
   const support=group(p,7.15,y,-.24);
   box(support,basalt,0,0,0,4.64,.48,1.68);
   box(support,pick(ashlar),0,.38,0,4.91,.44,1.85);
   box(support,gold,0,.66,0,4.9,.081,1.92);
   for(let i=-3;i<=3;i++){
     const x=i*.72;
     box(support,pick(ashlar),x,.83,0,.698,rand(.26,.38),2.14);
     gem(support,bronze,x,.31,.984,.146,.185,.085);
     if(rng()<.44)drape(support,x,.91,1.18,1.61);
   }
   for(let i=0;i<23;i++){
     const x=24+sign*rand(6.8,14.82),z=rand(-78.54,-74.53);
     const w=rand(.31,1.17),d=rand(.41,.99),h=rand(.18,1.12);
     const o=box(fabric,pick(ashlar),x,-.44,z,w,h*2,d);
     o.rotation.set(rand(-.2,.2),rand(-1,1),rand(-.42,.42));block(x,z,.73*max(w,d));
     if(i%3===0)moss(fabric,x,h-.45,z,.41);
   }
 }
 // The offering stone is weathered almost level with the high tide.
 for(const [y,top,bottom,h,c] of [[.84,2.43,2.56,.44,basalt],[1.15,2.06,2.18,.19,marble],
   [1.33,1.94,2.05,.17,bronze],[1.52,1.39,1.9,.21,basalt],[1.68,1.27,1.42,.11,jade],[1.81,1.04,1.23,.16,gold]]){
   frustum(fabric,c,24,y,-79.7,top,bottom,h,18);
 }
 frustum(fabric,aqua,24,1.88,-79.7,.75,.86,.068,16);
 for(const x of [18.93,29.07]){
   frustum(fabric,bronze,x,3.027,-75.4,.59,.22,.38);
   frustum(fabric,aqua,x,3.18,-75.4,.51,.44,.12);
   gem(fabric,aqua,x,3.43,-75.4,.168,.434);
   halo(temple,x,3.5,-75.4,2.91,.68);
 }
 // A cut sapphire balanced between the needle and the inner dial.
 const dial=group(temple,24,4,-79.58);
 const jewel=group(dial,0,0,0);
 const crystal=new T.MeshStandardMaterial({color:0x0aabb2,roughness:.22,metalness:.34,
   flatShading:true,emissive:0x158db6,emissiveIntensity:1.4});
 crystal.onBeforeCompile=s=>{
   s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`
     #include <emissivemap_fragment>
     float facet=clamp(.28+dot(normal,vec3(.6,1.,.19)),0.,1.);
     totalEmissiveRadiance*=mix(vec3(.13,.16,.77),vec3(1.,1.54,2.1),facet);
   `);
 };
 frustum(jewel,crystal,0,.642,0,.008,.612,1.286,6);
 frustum(jewel,crystal,0,-.632,0,.612,.008,1.27,6);
 const fine=new T.MeshBasicMaterial({color:new T.Color(.22,2.9,5.3)});
 for(let i=0;i<6;i++){
   const a=tau*i/6,dx=.614*sin(a),dz=.614*cos(a);
   cord(jewel,fine,.021,[[dx,.01,dz],[.5*dx,.645,.5*dz],[0,1.287,0]],4);
   cord(jewel,fine,.021,[[dx,.01,dz],[.5*dx,-.634,.5*dz],[0,-1.273,0]],4);
 }
 kit.batch(jewel);
 const needles=group(dial,0,0,0);
 arch(needles,bronze,1.64,1.74,0,tau,-.06,.06,.014,56);
 arch(needles,aqua,1.57,1.598,0,tau,-.03,.03,.006,56);
 for(let i=0;i<16;i++){
   const n=group(needles,0,0,0);n.rotation.z=i*tau/16;
   gem(n,gold,0,1.698,.07,i%4?.061:.162,i%4?.16:.39,.056);
   if(i%4===0)gem(n,aqua,0,1.698,.14,.085,.173,.04);
 }
 kit.batch(needles);
 kit.batch(fabric);
 const glyphLight=[];
 for(const g of [fabric,needles,jewel])for(const m of g.children){
   if(!m.isMesh)continue;
   const mat=m.material;
   if(mat.isMeshBasicMaterial){glyphLight.push(mat);m.castShadow=false;continue;}
   if(mat.map!==stone)continue;
   const {position,uv}=m.geometry.attributes;
   for(let i=0;i<position.count;i++){
     const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
     uv.setXY(i,.44*x-.252*z,.488*y+.214*z);
   }
   if(mat.metalness>.3){
     mat.emissive.setRGB(.17,.088,.027);
     continue;
   }
   if(g!==fabric)continue;
   // Water stains follow world height even on the collapsed drums.
   mat.onBeforeCompile=s=>{
     const def='varying vec3 stoneP;\n';
     s.vertexShader=def+s.vertexShader.replace('#include <begin_vertex>',
       '#include <begin_vertex>\nstoneP=position;');
     s.fragmentShader=def+s.fragmentShader.replace('#include <map_fragment>',`
       vec3 cut=abs(normalize(cross(dFdx(stoneP),dFdy(stoneP))));
       cut=pow(cut,vec3(4.));cut/=max(.001,cut.x+cut.y+cut.z);
       vec3 q=stoneP*.46;
       vec3 patina=cut.x*texture2D(map,q.zy).rgb+cut.y*texture2D(map,q.xz).rgb+cut.z*texture2D(map,q.xy).rgb;
       float old=texture2D(map,vec2(stoneP.x+stoneP.z,stoneP.y*.56)*.63).g;
       float drip=texture2D(map,vec2(stoneP.x-stoneP.z,stoneP.y*.086)).g;
       diffuseColor.rgb*=patina*(.88+.54*old+.29*drip);
       float lichen=smoothstep(.74,1.4,.72*cut.y+old*.55+.64*drip);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.38,.84,.55)*diffuseColor.g,lichen*.75);
       float mossLine=1.-smoothstep(.11,.71,stoneP.y+.14*drip+.29*old);
       diffuseColor.rgb*=mix(vec3(1.),vec3(.28,.58,.69),mossLine);
     `).replace('#include <roughnessmap_fragment>',
       '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.24,mossLine);');
   };
   lakeDetail.rock(mat,.52,.36);
 }
 halo(dial,0,0,.73,6.9,.48);
 halo(temple,24,1.89,-79.52,4.21,.51);
 halo(temple,24,9.73,-78.42,2.81,.51);
 for(const x of [19.11,28.89])halo(temple,x,5.16,-78.07,2.87,.42);
 for(const x of [19.27,28.73])halo(temple,x,1.64,-77.91,3.17,.23);
 return (t,night)=>{
   jewel.rotation.y=t*.41;
   needles.rotation.z=.21*t;
   needles.rotation.y=.46*sin(t*.23);
   dial.position.y=4+.152*sin(.98*t);
   const breath=1+.115*sin(1.67*t);
   for(const mat of glyphLight)mat.color.setRGB(.25,2.86,4.86).multiplyScalar(breath*(1-.33*night));
   lights.forEach(({g,power},i)=>{g.material.opacity=power*(.95+.132*sin(t*1.7+i)+.32*night);});
 };
};
