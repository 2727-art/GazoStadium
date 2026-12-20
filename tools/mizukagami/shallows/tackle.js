'use strict';
// Hand-built lacquer rod, working fly reel, monofilament and balsa float.
// All tackle lives in metre-scaled world space, including the water pass.
window.createTackle=function(scene,kit){
 const T=THREE,{PI,sin,cos,min,max}=Math;
 const tau=PI*2,clamp=x=>max(0,min(1,x)),smooth=x=>x*x*(3-2*x);
 const V=(...args)=>new T.Vector3(...args);
 function group(parent,name){
   const g=new T.Group();g.name=name;parent.add(g);return g;
 }
 const root=group(scene,'釣り具');root.visible=false;
 const hand=group(root,'釣竿'),base=group(hand,'握りと糸巻き');
 const blank=group(hand,'穂先と糸通し');
 const drum=group(hand,'巻き取りハンドル'),float=group(root,'朱塗りのウキ');
 const metal=(color,metalness=.43,roughness=.33)=>new T.MeshStandardMaterial({color,metalness,roughness});
 // Shared fittings retain a little colour by moonlight. The emissive
 // materials stay separate in kit.batch so they can be re-enamelled in place.
 const finishes=[
   // Name, reel, binding, thread, alloy, edge, cabochon
   ['竹の釣竿',   0x315842,0x173b2c,0x479465,0xc98c41,0xffdf90,0x5be795],
   ['樫の釣竿',   0x68221d,0x361b1f,0xb7412e,0xbe6e35,0xffbe78,0xff8e24],
   ['水晶の釣竿', 0x184ca5,0x122251,0x6bd9ff,0x98c4ed,0xebfcff,0x60f6ff],
   ['竜鱗の釣竿', 0x98152b,0x200f25,0xbe2138,0x885649,0xffbd5f,0xff5b18],
   ['太公望の釣竿',0x056e67,0x093934,0xfff5d7,0xf8ad2e,0xffec96,0x28ffe0]
 ];
 function alloy(slot,metalness=.43,roughness=.33){
   const m=metal(finishes[0][slot],metalness,roughness);
   m.userData.slot=slot;m.emissive.setHex(0x100904);
   return m;
 }
 const brass=alloy(4),glint=alloy(5),aged=metal(0x956138);
 const enamel=alloy(1,.21,.28),jade=alloy(6,.21,.29),ebony=metal(0x222035,.21,.37);
 const binding=alloy(3,.21,.35),leather=alloy(2,.14,.61),jet=metal(0x1f1720,.14,.76);
 const ivory=metal(0xffefc9,.14,.48);
 const lathe=new T.CylinderGeometry(1,1,1,32),orb=new T.SphereGeometry(1,24,16);
 const stud=new T.SphereGeometry(1,10,6),up=V(0,1,0);
 function mesh(g,geo,m,x,y,z){
   const o=new T.Mesh(geo,m);g.add(o);o.position.set(x,y,z);return o;
 }
 function tube(g,m,from,to,r){
   const o=mesh(g,lathe,m,0,0,0),d=V().subVectors(to,from);
   o.scale.set(r,d.length(),r);o.position.lerpVectors(from,to,.5);
   o.quaternion.setFromUnitVectors(up,d.normalize());return o;
 }
 function band(g,m,z,len,r,rb=r,x=0,y=0){
   const o=mesh(g,r===rb?lathe:new T.CylinderGeometry(rb/r,1,1,32),m,x,y,z+len/2);
   o.rotation.x=PI/2;o.scale.set(r,len,r);return o;
 }
 function rim(g,m,x,y,z,r,h){
   return mesh(g,new T.TorusGeometry(r,h,7,r<.018?24:48),m,x,y,z);
 }
 function bead(g,m,x,y,z,w,h=w,d=h){
   const o=mesh(g,max(w,h,d)<.006?stud:orb,m,x,y,z);o.scale.set(w,h,d);return o;
 }
 // A turned profile along the local spindle. Adjacent sections share
 // the exact radius at each change of finish.
 function turned(g,m,profile){
   const points=profile.map(([r,z])=>new T.Vector2(r,z));
   const o=mesh(g,new T.LatheGeometry(points,48),m,0,0,0);
   o.rotation.x=PI/2;return o;
 }
 // Repaint the same two relief maps only on a rod change. All five rods
 // keep the same flexible core, guides and physically attached working line.
 const finishMap=kit.paint(256,512,()=>{}),wrapMap=kit.paint(256,512,()=>{});
 const caneFinish=new T.MeshStandardMaterial({map:finishMap,bumpMap:finishMap,bumpScale:.00033,roughness:.37});
 const wrap=new T.MeshStandardMaterial({map:wrapMap,bumpMap:wrapMap,bumpScale:.00037,roughness:.59});
 function paintRod(id){
   const [reel,dark,silk,trim,edge]=finishes[id].slice(1,6).map(n=>'#'+n.toString(16).padStart(6,'0'));
   const rng=kit.rng(5118+id),w=256,h=512;
   const c=finishMap.image.getContext('2d'),b=wrapMap.image.getContext('2d');
   c.fillStyle=['#e6b353','#a5451c','#42c9ff','#7c0a1f','#fffcdf'][id];c.fillRect(0,0,w,h);
   if(id<2){
     for(let j=0;j<660;j++){
       const x=rng()*w,a=rng()*tau;
       c.lineWidth=.5+rng()**4*5;c.strokeStyle=rng()<.52?'#61200038':'#ffebbc27';
       c.beginPath();
       for(let y=0;y<=h;y+=8)c.lineTo(x+(id?10:1.5)*sin(tau*y/h+a)+.7*sin(tau*y*5/h+a),y);
       c.stroke();
     }
     for(let i=0;i<330;i++){
       c.fillStyle=rng()<.7?'#4d24144b':'#ffebc230';c.fillRect(rng()*w,rng()*h,1+rng(),1+rng()**3*27);
     }
     if(!id)for(const [y,n,color] of [[12,9,'#c08339'],[22,5,'#72432a'],[28,7,'#ffdfa1'],[36,2,'#915225']]){
       c.fillStyle=color;c.fillRect(0,y,w,n);
     }
   }else if(id===2){
     // Glacial facets, with irregular silver veins.
     for(let x=0;x<w;x+=32)for(let y=-128;y<h;y+=128){
       const k=y+(x%64?64:0);
       c.fillStyle=['#96edff','#147dd2','#44c6ff','#1558b5','#d1fbff'][Math.floor(rng()*5)];
       c.beginPath();c.moveTo(x,k);c.lineTo(x+32,k+64);c.lineTo(x,k+128);c.fill();
       c.strokeStyle='#ffffff99';c.stroke();
     }
   }else if(id===3){
     const dye=c.createLinearGradient(0,0,0,64);
     dye.addColorStop(0,'#240c28');dye.addColorStop(.77,'#bf1433');dye.addColorStop(1,'#ff5935');
     for(let j=-1;j<16;j++)for(let i=-1;i<=4;i++){
       c.save();c.translate(i*64+(j&1)*32,512-j*32-64);
       c.beginPath();c.arc(0,32,32,0,PI);c.lineTo(-32,0);c.lineTo(32,0);c.closePath();
       c.fillStyle=dye;c.fill();c.strokeStyle='#fcab56';c.lineWidth=3;c.stroke();c.restore();
     }
   }else{
     for(let j=0;j<4;j++)for(let i=-1;i<=1;i++){
       c.save();c.translate(256*i+j%2*128,128*j+65);c.scale(j%2?-1:1,1);
       for(const [width,color] of [[10,'#cc8a25'],[6,'#ffe299'],[2,'#c08e4a']]){
         c.lineWidth=width;c.strokeStyle=color;c.beginPath();
         c.moveTo(-105,30);c.bezierCurveTo(-38,25,-58,-35,3,-35);c.bezierCurveTo(61,-35,48,29,7,11);
         c.bezierCurveTo(-9,0,1,-19,20,-12);c.moveTo(-70,40);c.quadraticCurveTo(-36,-2,10,34);
         c.bezierCurveTo(45,62,62,4,108,19);c.stroke();
       }
       c.restore();
     }
   }
   b.fillStyle=dark;b.fillRect(0,0,w,h);
   for(const side of [-1,1])for(let i=-2;i<10;i++){
     b.beginPath();b.moveTo(0,64*i);b.lineTo(w,64*i+side*128);
     for(const [color,line] of [[edge,27],[reel,22],[silk,15],[trim,4]]){
       b.lineWidth=line;b.strokeStyle=color;b.stroke();
     }
   }
   for(let j=0;j<h;j+=4){b.fillStyle='#ffda8130';b.fillRect(0,j,w,1);}
   finishMap.needsUpdate=wrapMap.needsUpdate=true;
 }
 band(base,wrap,-.22,.341,.026,.025);
 band(base,aged,.12,.006,.027);
 band(base,caneFinish,.126,.087,.025,.022);
 band(base,brass,.211,.014,.024,.022);
 band(base,ebony,.225,.094,.021);
 for(let i=0;i<5;i++)band(base,i%2?aged:brass,.227+i*.018,.007,.022);
 band(base,brass,.318,.012,.023,.024);
 turned(base,enamel,[[.024,.33],[.024,.337],[.023,.34],[.021,.346],[.02,.358],[.018,.367],[.017,.38],[.017,.385]]);
 for(const z of [.33,.338,.366,.379])rim(base,glint,0,0,z,.024-.13*(z-.33),.0015);
 // Stepped ferrules, a chased collar and inset studs around the grip.
 for(const [z,r] of [[.119,.026],[.126,.025],[.21,.022],[.223,.022],[.317,.022]]){
   rim(base,glint,0,0,z,r,.0011);
 }
 for(let j=0;j<16;j++){
   const a=tau*j/16;
   bead(base,j%2?binding:glint,.0206*sin(a),.0206*cos(a),.35,.0018,.0018,.0066);
 }
 // A brass, enamel and red silk centrepin reel attached below the grip.
 const mount=group(base,'リールシート');
 mount.position.set(0,-.086,.264);mount.rotation.y=PI*.5+.61;
 for(const d of [-1,1]){
   tube(base,aged,V(0,-.017,.27+d*.034),V(0,-.047,.27+d*.017),.008);
   tube(base,glint,V(0,-.022,.27+d*.036),V(0,-.027,.27+d*.036),.009);
   band(mount,brass,d*.027-.003,.006,.068);
   rim(mount,glint,0,0,d*.029,.065,.0033);
   for(let i=0;i<28;i++){
     const a=i*tau/28;
     bead(mount,i%2?aged:brass,.069*sin(a),.069*cos(a),d*.027,.0026);
   }
 }
 band(mount,leather,-.024,.048,.052);
 for(let i=0;i<19;i++)rim(mount,i%3?ivory:aged,0,0,-.022+i*.00245,.052,.00134);
 // The first guide keeps the outgoing line tangent to the spool. Both
 // feet leave enough clearance for the rotating handle on the other side.
 const spoolR=.053,exitX=-.091;
 const bail=rim(mount,glint,exitX,-spoolR,0,.009,.0021);
 bail.rotation.y=PI/2;
 for(const s of [-1,1]){
   tube(mount,aged,V(-.05,-.037,.024*s),V(exitX,-spoolR,.009*s),.0023);
   bead(mount,brass,exitX,-spoolR,.009*s,.0027);
 }
 const exit=V(exitX,-spoolR,0).applyQuaternion(mount.quaternion).add(mount.position);
 drum.position.copy(mount.position);drum.rotation.y=mount.rotation.y;
 const wheel=group(drum,'透かしの輪');
 band(wheel,enamel,.029,.003,.06);
 rim(wheel,brass,0,0,.033,.056,.0021);
 rim(wheel,glint,0,0,.034,.051,.00082);
 for(let i=0;i<10;i++){
   const a=i*tau/10,x=sin(a)*.038,y=cos(a)*.038;
   const r=rim(wheel,brass,x,y,.033,.008,.0013);r.scale.y=1.41;r.rotation.z=-a;
   bead(wheel,jet,x,y,.032,.0075,.011,.002).rotation.z=-a;
   bead(wheel,glint,.059*sin(a),.059*cos(a),.032,.0017);
   const b=a+PI/10,s=sin(b),c=cos(b);
   bead(wheel,brass,.036*s,.036*c,.032,.0019,.012,.0016).rotation.z=-b;
   bead(wheel,jade,.046*s,.046*c,.033,.0023);
   for(const v of [-1,1]){
     const t=a+.047*v;
     bead(wheel,glint,.054*sin(t),.054*cos(t),.033,.0007,.0019,.0007).rotation.z=-t;
   }
 }
 for(let i=0;i<6;i++){
   const a=i*tau/6;
   tube(wheel,brass,V(),V(.019*sin(a),.019*cos(a),.033),.004);
 }
 band(wheel,aged,.031,.008,.024);
 band(wheel,brass,.038,.005,.021);
 band(wheel,ebony,.043,.003,.016);
 rim(wheel,glint,0,0,.047,.015,.001);
 tube(wheel,brass,V(.018,-.023,.048),V(-.034,.037,.048),.005);
 tube(wheel,enamel,V(.018,-.023,.051),V(-.034,.037,.051),.0028);
 for(const [x,y] of [[.018,-.023],[-.034,.037],[0,0]])bead(wheel,glint,x,y,.05,.0075,.0075,.006);
 band(wheel,brass,.048,.026,.004,.006,-.034,.037);
 const knob=turned(wheel,leather,[[.005,.062],[.008,.065],[.011,.071],[.009,.079],[.009,.084],[.011,.09],[.008,.098],[0,.101]]);
 knob.position.set(-.034,.037,0);
 for(const [z,r] of [[.063,.006],[.071,.011],[.09,.011],[.098,.0075]])rim(wheel,brass,-.034,.037,z,r,.001);
 bead(wheel,glint,-.034,.037,.101,.004,.004,.002);
 rim(wheel,brass,.018,-.023,.056,.006,.0014);
 bead(wheel,enamel,.018,-.023,.056,.0045,.0045,.0021);
 bead(wheel,jade,0,0,.055,.006);
 rim(wheel,glint,0,0,.055,.0074,.0011);
 kit.batch(base);kit.batch(wheel);
 const length=2.34,flexStart=.355,arc=length-flexStart;
 const radius=z=>.016-.0122*(z-flexStart)/arc;
 const shaft=new T.CylinderGeometry(.0038,.016,arc,32,80);
 for(let i=0;i<shaft.attributes.uv.count;i++)shaft.attributes.uv.array[2*i+1]*=9;
 const cane=mesh(blank,shaft,caneFinish,0,0,flexStart+arc/2);
 cane.rotation.x=PI/2;
 for(const [z,h,m] of [[.385,.083,wrap],[.465,.008,brass],[.473,.014,binding],[.488,.004,brass],[.499,.007,glint],[.534,.011,brass],[.555,.004,glint]]){
   band(blank,m,z,h,radius(z)+.0018,radius(z+h)+.0018);
 }
 const guides=[];
 for(const z of [.59,.995,1.38,1.69,1.96,2.175,length]){
   const r=radius(z),eye=.003+.77*r,y=-r-eye-.005;
   guides.push(V(0,y,z));
   band(blank,binding,z-.053,.049,r+.0018,r+.0013);
   for(const d of [.053,.041,.014,.003])band(blank,d===.003?brass:glint,z-d,.0038,r+.00265);
   rim(blank,brass,0,y,z,eye,.0021);
   rim(blank,ebony,0,y,z,eye-.0016,.0014);
   for(const sign of [-1,1]){
     tube(blank,brass,V(.67*sign*r,-r*.7,z-.03),V(sign*eye*.67,y+.67*eye,z),.0019);
   }
 }
 band(blank,binding,length-.031,.037,.0048);
 rim(blank,glint,0,0,length,.0049,.0011);
 kit.batch(blank);
 // Integrate a tangent whose angle increases quadratically up the rod.
 // The truncated sine and cosine integrals keep a loaded pole from
 // stretching. Guide centres use the same curve as the GPU vertices.
 const bend={value:.08};
 for(const o of blank.children){
   // Bent parts need their own shader, independent of the reel.
   const m=o.material=o.material.clone();
   m.onBeforeCompile=shader=>{
     shader.uniforms.rodBend=bend;
     shader.vertexShader=`
       uniform float rodBend;
       vec3 reshapePole(vec3 p,float a){
         float s=clamp(p.z-${flexStart},0.,${arc});
         float q=a*a;
         float drop=a*(1./3.-q*(1./42.-q*(1./1320.-q*(1./75600.-q/6894720.))));
         float fold=q*(1./10.-q*(1./216.-q*(1./9360.-q*(1./685440.-q/76204800.))));
         return vec3(p.x,p.y*cos(a)-s*drop,p.z+p.y*sin(a)-s*fold);
       }
     `+shader.vertexShader.replace('#include <begin_vertex>','vec3 transformed=reshapePole(position,angleRod);').replace(
       '#include <beginnormal_vertex>',`#include <beginnormal_vertex>
         float rodQ=clamp((position.z-${flexStart})/${arc},0.,1.);
         float angleRod=3.*rodBend*rodQ*rodQ/${arc};
         objectNormal.yz=mat2(cos(angleRod),sin(angleRod),-sin(angleRod),cos(angleRod))*objectNormal.yz;`);
   };
   o.frustumCulled=false;
 }
 // Raised crests along the grip, facing the angler. Each setting follows
 // the shaft even as it rolls under a fish's weight.
 function setting(parent,z,r){
   const g=group(parent,'象嵌');g.position.z=z;g.rotation.z=-.25;
   const crest=group(g,'飾り');crest.position.y=r;crest.rotation.x=-PI/2;
   return crest;
 }
 const crests=finishes.map(([name],id)=>{
   const g=group(hand,name+'の飾り'),face=setting(g,.17,.0235);
   const gem=metal(finishes[id][6],.28,.19);
   gem.emissive.copy(gem.color).multiplyScalar(id<2?.15:.51);
   const filigree=metal(finishes[id][5],.4,.25);
   if(id===0){
     for(const side of [-1,1]){
       const leaf=bead(face,enamel,side*.004,side*.006,.001,.005,.013,.0025);
       leaf.rotation.z=side*.49;
       tube(face,filigree,V(side*.009,-.004+side*.006,.003),V(0,.01+side*.006,.003),.0009);
     }
   }else{
     const n=[0,8,6,2,12][id];
     for(let i=0;i<n;i++){
       const a=i*tau/n;
       const l=id===3?.019:i%2?.005:.01;
       const petal=bead(face,filigree,sin(a)*.011,cos(a)*.012,.001,.003,l,.003);
       petal.rotation.z=-a;
     }
     bead(face,ebony,0,0,.001,.014,.015,.005);
     rim(face,filigree,0,0,.004,.013,.0017);
     if(id===2){
       const crystal=mesh(face,new T.OctahedronGeometry(1),gem,0,0,.006);
       crystal.scale.set(.011,.021,.009);
     }else{
       bead(face,gem,0,0,.005,.011,.011,.007);
       if(id===3)bead(face,jet,0,0,.011,.002,.009,.0018);
       bead(face,ivory,.003,.003,.0114,.0018);
     }
   }
   kit.batch(g);return g;
 });
 const upgrades=[];
 const gold=metal(0xffca52,.33,.24),fire=metal(0x62fff2,.25,.17);
 fire.emissive.setHex(0x13b9ad);
 for(let i=0;i<3;i++){
   const g=group(hand,'強化印 ＋'+(i+1)),f=setting(g,.244+.027*i,.022);
   for(const [m,z,r] of [[jet,0,.013],[gold,.0017,.0114],[fire,.0038,.0079]]){
     const jewel=mesh(f,new T.OctahedronGeometry(1),m,0,0,z);
     jewel.scale.set(r*.86,r,r*.47);
   }
   kit.batch(g);upgrades.push(g);
 }
 let variant=-1,rank=-1;
 function setRod(index=0,level=0){
   const id=Number.isInteger(index)&&finishes[index]?index:0;
   const next=Number.isInteger(level)?min(3,max(0,level)):0;
   if(id===variant&&next===rank)return;
   if(id!==variant){
     const palette=finishes[id];
     paintRod(id);
     for(const g of [base,wheel,blank])for(const o of g.children){
       const m=o.material,slot=m?.userData.slot;
       if(slot){
         m.color.setHex(palette[slot]);
         m.emissive.copy(m.color).multiplyScalar(slot===6?.56:.055);
       }
     }
     crests.forEach((o,i)=>{o.visible=i===id;});
     variant=id;
   }
   rank=next;hand.name=finishes[id][0]+(rank?' ＋'+rank:'');
   upgrades.forEach((o,i)=>{o.visible=i<rank;});
 }
 setRod();
 function bendPoint(src,out){
   const u=clamp((src.z-flexStart)/arc),s=u*arc,a=3*bend.value*u*u/arc,q=a*a;
   const drop=a*(1/3-q*(1/42-q*(1/1320-q*(1/75600-q/6894720))));
   const fold=q*(1/10-q*(1/216-q*(1/9360-q*(1/685440-q/76204800))));
   out.copy(src);out.y=src.y*cos(a)-s*drop;
   out.z+=src.y*sin(a)-s*fold;
   return out.applyMatrix4(hand.matrixWorld);
 }
 // Pearl-white belly, vermilion lacquer and a lit glass cap stay legible at dusk.
 const signal=new T.MeshStandardMaterial({color:0xff3514,emissive:0xff2106,emissiveIntensity:.52,roughness:.39});
 const light=new T.MeshStandardMaterial({color:0xffd666,emissive:0xffad29,emissiveIntensity:.95,roughness:.28});
 const floatBrass=metal(0xe9a94b);
 const buoy=group(float,'浮き玉');buoy.rotation.x=-PI/2;
 turned(buoy,ivory,[[.011,-.076],[.025,-.066],[.044,-.05],[.054,-.036],[.06,-.02],[.063,-.005]]);
 turned(buoy,signal,[[.063,.016],[.0635,.027],[.062,.04],[.059,.051],[.053,.063],[.042,.076],[.029,.086],[.017,.092]]);
 turned(buoy,ebony,[[.063,-.005],[.0645,.003],[.064,.016],[.063,.016]]);
 const leafGold=metal(0xffe2a0);
 for(const [z,r] of [[-.005,.063],[.015,.064],[.027,.0635],[.081,.035]]){
   rim(buoy,leafGold,0,0,z,r,.0019);
 }
 for(let i=0;i<12;i++){
   const a=tau*i/12;
   bead(buoy,leafGold,.064*sin(a),.064*cos(a),.0055,.0039,.0039,.0059);
 }
 turned(buoy,floatBrass,[[.028,.086],[.027,.09],[.017,.097],[.015,.102],[.015,.106],[.009,.106]]);
 band(buoy,ivory,.106,.076,.009);
 band(buoy,jet,.13,.02,.0095);
 for(const z of [.123,.153,.178,.212])rim(buoy,floatBrass,0,0,z,.0095,.0018);
 band(buoy,signal,.181,.037,.0097);
 bead(buoy,light,0,0,.222,.017,.017,.022);
 band(buoy,ebony,-.194,.142,.009,.015);
 // An eye anchored to the stem carries the line below the lit cap.
 const tie=V(0,.166,.016);
 rim(buoy,floatBrass,tie.x,-tie.z,tie.y,.007,.0019).rotation.y=PI/2;
 bead(buoy,floatBrass,0,0,-.195,.012);
 kit.batch(buoy);
 // A golden fry hangs from the blue float on a short fluorocarbon leader.
 const bait=group(float,'竜の餌・金色の小魚');
 const pearl=new T.MeshStandardMaterial({color:0xffd085,emissive:0xff921c,emissiveIntensity:.76,metalness:.47,roughness:.23});
 const amber=new T.MeshStandardMaterial({color:0xda6636,emissive:0xf16412,emissiveIntensity:.66});
 const lure=group(bait,'金の鱗');
 tube(bait,ivory,V(0,-.188,0),V(0,-.373,0),.0017);
 bead(lure,pearl,0,0,0,.095,.034,.022);
 bead(lure,amber,-.008,.016,0,.083,.021,.021);
 for(const s of [-1,1]){
   bead(lure,pearl,-.098,.023*s,0,.044,.015,.008).rotation.z=-s*.55;
   bead(lure,jet,.054,.008,.018*s,.008);
 }
 kit.batch(lure);lure.position.y=-.37;
 // Decorate after batching and after the flexible parts have their own
 // materials. The same materials also render in the equipment portrait.
 root.traverse(o=>{
   if(!o.isMesh)return;
   const m=o.material,slot=m.userData.slot;
   const kind=m.map===finishMap?'rod':m.map===wrapMap||slot===2||slot===3?'wrap':
     m.metalness>=.3?'metal':'lacquer';
   lakeCraft.coat(m,kind);
 });
 const shimmer=kit.glow(0xffba52,.59,.37);lure.add(shimmer);
 const glow=kit.glow(0xffb04b,.37,.5);glow.position.y=.22;float.add(glow);
 // A camera-facing, softly tapered ribbon gives a submillimetre line
 // enough coverage to avoid popping against reflections on a phone.
 const steps=72,lastGuide=1+guides.length;
 const points=Array.from({length:lastGuide+1+steps},()=>V());
 const lineGeo=new T.BufferGeometry(),idx=[],uv=[];
 const positions=new T.BufferAttribute(new Float32Array(points.length*6),3);
 positions.setUsage(T.DynamicDrawUsage);
 for(let i=2;i<points.length*2;i+=2)idx.push(i-2,i-1,i,i,i-1,i+1);
 for(let i=0;i<points.length;i++){
   const s=(i-lastGuide)/steps;
   uv.push(-1,s,1,s);
 }
 lineGeo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 lineGeo.setAttribute('position',positions);lineGeo.setIndex(idx);
 const thread=new T.Mesh(lineGeo,new T.MeshBasicMaterial({color:0xfff2c9,side:T.DoubleSide,transparent:true,opacity:.59,depthWrite:true}));
 const silkTime={value:0};
 thread.material.onBeforeCompile=shader=>{
   shader.uniforms.silkTime=silkTime;
   shader.vertexShader='varying vec2 vThread;\n'+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\nvThread=uv;');
   shader.fragmentShader='varying vec2 vThread; uniform float silkTime;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     float core=1.-smoothstep(.19,1.,abs(vThread.x));
     float sheen=pow(max(0.,sin(vThread.y*12.+silkTime)),12.);
     diffuseColor.rgb*=vec3(.87,.96,1.)+.28*core+.41*sheen;
     diffuseColor.a*=.14+.75*core+.11*sheen;
   `);
 };
 thread.material.forceSinglePass=true;thread.frustumCulled=false;root.add(thread);
 root.traverse(o=>{o.castShadow=o.receiveShadow=false;});
 const tip=points[lastGuide],begin=V(),end=V(),side=V(),normal=V(),axis=V(),sight=V(),dir=V(),from=V();
 const basis=new T.Matrix4(),hang=V(),launch=V(),hook=V();
 // Natural angular frequency and damping for bamboo, oak, crystal,
 // dragon scale and the master rod. These affect appearance only.
 const actions=[[24,.36],[29,.45],[37,.31],[34,.41],[41,.36]];
 let spin=0,spinRate=0,velocity=0,lastStage='',age=0;
 function flex(goal,dt){
   // Exact damped response over dt. A rapid reversal stores energy in
   // the cane and flicks the tip past the unloaded position on release.
   const [rate,damping]=actions[variant],decay=rate*damping;
   const freq=rate*Math.sqrt(1-damping*damping);
   const x=bend.value-goal,f=Math.exp(-decay*dt),c=cos(freq*dt),s=sin(freq*dt)/freq;
   bend.value=goal+f*(x*c+(velocity+x*decay)*s);
   velocity=f*(velocity*c-(decay*velocity+x*rate*rate)*s);
   if(bend.value>1.04){bend.value=1.04;velocity=min(0,velocity);}
 }
 function update(t,dt,camera,params){
   const {target,stage,phase=0,tension=0,night=0,aspect=1.78,lightweight=false,still=0}=params;
   const cast=stage==='casting',lift=stage==='lift',idle=stage==='ready',fight=stage==='fight';
   const progress=clamp(phase),load=clamp(tension);
   const bite=stage==='bite',entered=stage!==lastStage;
   age=entered?0:age+dt;lastStage=stage;
   if(entered&&idle){velocity=spinRate=0;bend.value=.047;}
   hand.visible=thread.visible=stage!=='catch'&&still<.997;
   const hooked=params.dragon&&(fight||bite||lift);
   float.visible=!hooked&&!lift&&stage!=='catch'&&(!idle||still<.997);
   if(!hand.visible){if(float.visible)float.position.copy(target);return;}
   const breath=.006*sin(t*1.9)+.003*cos(t*2.21);
   const tug=bite?-.059*sin(age*16):fight?(hooked?.052:.023)*sin(t*9):0;
   const castPull=cast?sin(PI*smooth(clamp(progress/.48))):0;
   const release=cast?sin(PI*clamp((progress-.28)/.61)):0;
   const setHook=fight?sin(PI*clamp(age/.37)):0;
   const pitchBack=castPull+.19*setHook;
   const upstroke=lift?smooth(clamp(progress/.64)):0;
   side.set(1,0,0).applyQuaternion(camera.quaternion);
   const pull=fight||bite?side.dot(dir.subVectors(target,camera.position).normalize()):0;
   const invY=1/camera.projectionMatrix.elements[5],invX=invY*aspect;
   const narrow=clamp((1.36-aspect)*1.31),near=.395+.057*release-.035*pitchBack;
   const grip=.676-.11*narrow+.71*still;
   begin.set((grip+.071*pitchBack-.14*pull)*near*invX,(-.91+breath-.60*still+.08*pitchBack)*near*invY,-near);
   const slope=pitchBack*.64-release*.124+.18*upstroke+tug-.51*still;
   const peak=.455+(idle?.02:0)+.192*load+.038*sin(t*.98)+breath;
   const aim=.366+.073*narrow+.017*sin(t*1.11)+.071*pitchBack-.065*release+.14*pull;
   end.set((aim+.033*load+1.22*still+(hooked?.095*sin(t*2.42):0))*invX*2.47,(peak*invY+slope)*2.47,-2.47);
   axis.subVectors(end,begin).normalize();side.crossVectors(up,axis).normalize();normal.crossVectors(axis,side);
   basis.makeBasis(side,normal,axis);
   hand.position.copy(begin).applyQuaternion(camera.quaternion).add(camera.position);
   if(rig.deck&&(idle||cast||stage==='wait')){
     // Anchor the real rod between the seated angler's hands for the
     // observer view. The spline, guides and flying float remain shared.
     hand.position.set(.093,.86+.064*pitchBack+breath,-.013-.048*release);
     rig.deck.localToWorld(hand.position);
   }
   hand.quaternion.setFromRotationMatrix(basis).premultiply(camera.quaternion);
   hand.rotateZ(-.18+.043*sin(t*.93)-.092*pitchBack+.41*load-.28*pull);
   // Let the reel recede a little as focus shifts to a magnified float.
   const scale=(1+.067*narrow)*(.5+.5*min(1,invY/(.54+.22*narrow)));
   hand.scale.set(scale,scale,1);
   // A running fish takes line in the opposite direction to the winding
   // hand. Include brief flywheel inertia and travel across the spool.
   const payOut=hooked?load:clamp((load-.34)*2.5);
   const rate=fight?(params.reeling?12-4*load:-13*payOut):lift?11:cast?-18*release:0;
   spinRate+=(rate-spinRate)*(1-Math.exp(-17*dt));
   spin+=dt*spinRate;
   wheel.rotation.z=spin;
   hand.updateWorldMatrix(true,false);
   const flexion=(hooked?.81:.47)*load+.032*sin(2.18*t)*load;
   flex(.047+flexion+.37*castPull-.225*release+.085*setHook+.106*upstroke,dt);
   points[0].set(0,-spoolR,.015*sin(.134*spin)).applyQuaternion(mount.quaternion).add(mount.position).applyMatrix4(hand.matrixWorld);
   points[1].copy(exit).applyMatrix4(hand.matrixWorld);
   for(let i=0;i<guides.length;i++)bendPoint(guides[i],points[i+2]);
   const air=idle||cast;
   // Bias the swing inboard as the grip moves. Keep the float clear
   // of the shaft even on narrow portrait viewports.
   end.set(-.072-.066*narrow+.045*sin(t*2.72),0,.041*cos(t*2.72)+.134*castPull).applyQuaternion(camera.quaternion);
   hang.copy(tip).add(end);hang.y-=Math.sqrt(.486**2-end.lengthSq());
   const flight=cast?clamp((progress-.265)/.735):0;
   if(idle||(cast&&(flight===0||entered))){
     launch.copy(hang);float.position.copy(hang);
   }else if(cast){
     // Gravity acts over the last .735 of the .95 s cast. The end point
     // is the same world-space hook position as the splash and fish.
     const duration=.95*.735;
     float.position.lerpVectors(launch,target,flight);
     float.position.y+=.5*9.81*duration*duration*flight*(1-flight);
   }else float.position.copy(target);
   if(lift||hooked)hook.copy(target);
   else{
     // The keel swings beneath the line, trails the cast and rights the
     // float after splashdown. Leave the waterline and bite timing alone.
     const settle=stage==='wait'?Math.exp(-4.3*age)*cos(14*age):0;
     const dive=bite?.31*sin(16*age):fight?.22*cos(21*age):0;
     const roll=air?.108:.062;
     const lean=cast?.77*sin(PI*flight)-.37*flight:-.37*settle+dive+.32*load;
     const yaw=Math.atan2(camera.matrixWorld.elements[8],camera.matrixWorld.elements[10]);
     float.rotation.set(roll*sin(t*3.33)+lean,yaw,roll*cos(t*3.94)+.74*pull+.14*settle,'YXZ');
     const size=1+.19*narrow+.16*clamp((target.distanceTo(camera.position)-6)/3);
     float.scale.setScalar(air?.79+(size-.79)*(cast?progress:0):size);
     hook.copy(tie).multiplyScalar(float.scale.y).applyQuaternion(float.quaternion).add(float.position);
   }
   bait.visible=!!params.dragon;
   if(bait.visible){
     lure.rotation.set(.13*sin(4*t),.52*sin(t*3.8),.16*sin(t*6.72));
     shimmer.material.opacity=.41+.12*cos(t*5.47);
   }
   signal.color.setHex(params.dragon?0x218090:0xff3514);
   signal.emissive.setHex(params.dragon?0x00dcff:0xff2106);
   glow.material.color.setHex(params.dragon?0x37eeff:0xffb04b);
   signal.emissiveIntensity=params.dragon?1.43:.29+night*.74;light.emissiveIntensity=1.36+night*3.25;
   glow.material.opacity=.24+night*.61;
   const soften=stage==='wait'?Math.exp(-3.91*age):0;
   const slack=air?.012+.136*flight+.114*release:(.15+.029*sin(t*1.61))*(1-load);
   const loop=release*.154+.085*soften;
   silkTime.value=.73*t+spin*.31;
   for(let i=1;i<=steps;i++){
     const f=i/steps,u=4*f*(1-f),v=points[lastGuide+i];
     const wave=sin(tau*f-(cast?flight*9:age*11)-9);
     v.lerpVectors(tip,hook,f);v.y+=u*(loop*wave-slack);
     v.x+=u*(slack*.34*cos(t*.59)+loop*.46*wave);
     v.z+=u*slack*.19*sin(t*.81);
   }
   faceThread(camera,lightweight);
   hands.update(t,dt,camera,params);
   thread.material.opacity=(hooked?.94:.53+.21*night)*(1-smooth(clamp(still*1.75)));
 }
 // The fishing line is a thin ribbon. Turn it to the active lens without
 // integrating the cast, flexion or spool a second time.
 function faceThread(camera,lightweight){
   const invY=1/camera.projectionMatrix.elements[5];
   for(let i=0;i<points.length;i++){
     const v=points[i],a=points[max(0,i-1)],b=points[min(points.length-1,i+1)];
     sight.subVectors(v,camera.position);dir.subVectors(b,a);from.crossVectors(dir,sight).normalize();
     const width=max(.00058,sight.length()*invY*(lightweight?.0031:.00225));
     positions.setXYZ(i*2,v.x-from.x*width,v.y-from.y*width,v.z-from.z*width);
     positions.setXYZ(i*2+1,v.x+from.x*width,v.y+from.y*width,v.z+from.z*width);
   }
   positions.needsUpdate=true;
 }
 const rig={root,hand,update,tip,float,setRod,wheel,bend,faceThread,deck:null};
 const hands=createAnglerHands(kit,rig);
 return rig;
};
