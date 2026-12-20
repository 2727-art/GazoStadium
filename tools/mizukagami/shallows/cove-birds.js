'use strict';
// The western backwater has two independent groups. In the local rigs +Z is
// the bill direction. All swimming, wakes and shore tests are in lake metres.
window.createCoveBirds=function(scene,kit,world,onFlush,post){
 const T=THREE,{PI,sin,cos,atan2,hypot,max,min,abs,exp,sqrt}=Math,TAU=2*PI;
 const v=(...a)=>new T.Vector3(...a),rnd=kit.rng(73124),signs=[-1,1];
 const clip=x=>min(1,max(0,x)),smooth=x=>clip(x)**2*(3-2*clip(x));
 const delta=a=>atan2(sin(a),cos(a));
 function joint(parent,x=0,y=0,z=0){
   const o=new T.Group();o.position.set(x,y,z);parent.add(o);return o;
 }
 const root=joint(scene);root.name='葦の入江・水鳥と青いトンボ';root.visible=false;
 const sphere=new Map(),materials=new Map();
 function mat(c){
   if(!materials.has(c))materials.set(c,new T.MeshStandardMaterial({color:c,roughness:.71}));
   return materials.get(c);
 }
 function oval(p,c,x,y,z,w,h,d,n=10){
   if(!sphere.has(n))sphere.set(n,new T.SphereGeometry(1,n,n/2));
   const o=new T.Mesh(sphere.get(n),typeof c==='number'?mat(c):c);
   o.position.set(x,y,z);o.scale.set(w,h,d);p.add(o);return o;
 }
 function mark(p,c,r,...points){
   const curve=new T.CatmullRomCurve3(points.map(q=>v(...q)));
   p.add(new T.Mesh(new T.TubeGeometry(curve,11,r,4),mat(c)));
 }
 const white=0xfff3d4,ink=0x1a1830,blue=0x1b5a85,moss=0x157765,flame=0xf48d24;
 // Continuous coloured plumage over an ellipsoid, with a short layer of
 // pointed tips along the grain of the cheek, crown and flank.
 function mantle(p,x,y,z,w,h,d,paint,n){
   const pos=[],norm=[],rgb=[],indices=[],m=n/2;
   function emit(a,b,c,light){
     const normal=v(a/w,b/h,c/d).normalize(),tone=paint(a,b,c).multiplyScalar(light);
     norm.push(normal.x,normal.y,normal.z);
     pos.push(x+a*w,y+b*h,z+c*d);rgb.push(tone.r,tone.g,tone.b);
   }
   for(let i=0;i<=m;i++)for(let j=0;j<=n;j++){
     const q=i*PI/m,az=j*TAU/n;
     emit(sin(q)*sin(az),cos(q),sin(q)*cos(az),.85+.25*rnd());
     if(i&&j){
       const a=i*(n+1)+j;
       indices.push(a-n-2,a-1,a-n-1,a-n-1,a-1,a);
     }
   }
   for(let i=0;i<530;i++){
     const b=rnd()*2-1,q=TAU*rnd(),a=sqrt(1-b*b)*sin(q),c=sqrt(1-b*b)*cos(q);
     const j=pos.length/3,k=.99+rnd()*.01;
     emit(a,b-.025,c,.8);emit(a,b+.025,c,.78);
     emit(a*(k+.037),b*1.029-.012,c*1.024-.049,.86+.48*rnd());
     indices.push(j,j+1,j+2,j,j+2,j+1);
   }
   const g=new T.BufferGeometry();g.setIndex(indices);
   for(const [key,a] of [['position',pos],['normal',norm],['color',rgb]])g.setAttribute(key,new T.Float32BufferAttribute(a,3));
   p.add(new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.76})));
 }
 function wake(parent){
   const g=joint(parent),foam=new T.MeshBasicMaterial({color:0xcceee7,side:T.DoubleSide});
   for(const s of signs)for(let k=0;k<3;k++){
     const vertices=[],indices=[];
     for(let i=0;i<=32;i++){
       const u=i/32,x=s*(.211*sin(u*2.13+.08)+.27*u*u+.029*k);
       const z=.28*cos(u*2.67)-u*u*.73-.051*k;
       const w=sin(PI*u)*(.005+rnd()*.006)/(1+k*.64);
       vertices.push(x-w,.006,z-s*w,x+w,.006,z+s*w);
       const a=i*2;
       if(i&&(k===0||rnd()>.29))indices.push(a-2,a-1,a,a-1,a+1,a);
     }
     const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
     geo.setIndex(indices);g.add(new T.Mesh(geo,foam));
   }
   kit.batch(g);g.children.forEach(o=>o.castShadow=o.receiveShadow=false);return g;
 }
 function mandarin(male,x,z){
   const frame=joint(root,x,0,z),body=joint(frame,0,.064,0),trail=wake(frame);
   frame.name=male?'オシドリ・飾り羽':'オシドリ・白いアイリング';
   if(!male)frame.scale.setScalar(.94);
   const color=c=>new T.Color(c);
   mantle(body,0,0,-.021,.181,.143,.333,(a,b,c)=>{
     const breast=male?0x56304a:0x9e7c56;
     if(male&&b>-.24&&b<.72&&c<.5){
       const stripe=c+b*.135;
       if(stripe>.27&&stripe<.473)return color(sin((stripe-.27)*64)<0?ink:white);
       if(b<.399&&c>-.7)return color(0xeac073).multiplyScalar(.92+.24*sin(63*b+2.15*sin(22*c)));
     }
     const spot=sin(26*c+cos(14*b)*3.9)*sin(22*b+1.14*c);
     return color(b<-.19?white:c>.47?breast:b>.43?(male?0x1f4b51:0x716056):
       male?0xe3ab59:spot>.24?0xf2d9a1:0x986d4b);
   },48);
   for(let j=-4;j<=4;j++){
     const q=oval(body,abs(j)===4?white:j%2?0x364448:ink,j*.022,.087,-.283,.028,.016,.165);
     q.rotation.set(.246,-j*.073,0);
   }
   for(const s of signs){
     // Short, overlapping wing coverts taper into the breast.
     for(let j=0;j<3;j++)for(let i=0;i<6;i++){
       const w=.036+j*.011,z=.073-i*.047+j*.013,y=.015+j*.022;
       const x=s*.174*sqrt(max(.01,1-(y/.143)**2-((z+.021)/.333)**2));
       const feather=oval(body,male?j===2?0x23434b:j===1?0xa65a21:0xf3ba55:
         (j+i)%2?0xdeae73:0x845132,x,y,z,.012,.017,w);
       feather.rotation.set(.13,-s*(z+.021)*1.85,-s*(y/.143));
     }
   }
   kit.batch(body);
   const neck=joint(body,0,.142,.156);
   oval(neck,male?0x62304b:0xac8660,0,-.046,.025,.135,.162,.138,18);
   oval(neck,male?0xad5020:0xf5dfad,0,.054,.047,.11,.099,.1,18);kit.batch(neck);
   const head=joint(neck,0,.11,.04);
   mantle(head,0,0,0,.111,.115,.133,(a,b,c)=>{
     const bar=clip((b-.06+c*.2)*32)*clip((.49-b-.21*c)*34);
     return color(male?b>.39?(c>-.1?0x184a57:0x286f62):b>-.31?0x9a4821:0xd77a29:
       b>.12?0x574944:b<-.38?0xf9e2b8:0xa3866d).lerp(color(white),bar);
   },40);
   if(male)for(let j=-5;j<=5;j++){
     const k=abs(j),c=k>3?white:k===3?0x284583:j%2?moss:0x12483d;
     const crest=oval(head,c,.018*j,.045-.012*k,-.091,.028,.034,.142);
     crest.rotation.set(.38+.063*k,-.025*j,0);
   }
   for(const s of signs){
     if(male)for(let j=0;j<10;j++){
       const o=oval(head,j%3?0xd36b1f:0xffb638,s*(.077+.0043*j),-.083+.009*j,-.043,.011,.021,.127);
       o.rotation.set(.57-.046*j,-s*.38,0);
     }
     mark(head,white,.012,[s*.084,.029,.078],[s*.109,.009,-.015],[s*.091,.002,-.091],[s*(male?.096:.056),male?-.025:-.015,male?-.209:-.112]);
     const eye=joint(head,s*.085,.012,.074);eye.rotation.y=s*1.04;
     oval(eye,white,0,0,0,.028,.027,.016,16);
     oval(eye,0x873524,0,0,.007,.022,.022,.016,14);
     oval(eye,0x100c14,0,.001,.011,.019,.019,.016,16);
     oval(eye,0xffffff,-.006,.008,.025,.005,.005,.003,8);
   }
   const bill=joint(head,0,-.033,.117);bill.rotation.x=.17;
   oval(bill,0x4c2424,0,-.009,.054,.052,.015,.084,16);
   oval(bill,male?0xe82f23:0x645248,0,.004,.052,.052,.024,.083,20);
   oval(bill,male?0xffca80:0x30272b,0,-.004,.13,.025,.008,.015);
   for(const s of signs)oval(bill,0x482627,.021*s,.024,.034,.006,.004,.013,8);
   kit.batch(head);
   const wings=signs.map(s=>{
     const folded=joint(body,.122*s,.081,-.044);
     oval(folded,male?0x28504c:0x57413b,0,.017,0,.066,.061,.216,16);
     for(let j=0;j<6;j++){
       const o=oval(folded,[white,ink,blue,moss,white,0x241e24][j],s*(.06-.005*j),.009+.013*j,-.102,.015,.013,.11);
       o.rotation.set(.22,s*.18,0);
     }
     if(male){
       // The ochre sail is the upturned innermost flight feather.
       for(let j=0;j<9;j++){
         const o=oval(folded,j===0?ink:j===8?white:j%2?flame:0xe57213,
           s*(.006+.002*j),.093-j*.003,-.09-.009*j,.014,.02,.112+j*.003);
         o.rotation.set(1.2-.086*j,-s*.41,0);
       }
     }
     kit.batch(folded);
     const arm=joint(body,s*.119,.074,.046);
     oval(arm,male?0x31463c:0x886346,.121*s,0,-.035,.183,.038,.108,14);
     for(let j=0;j<10;j++){
       const o=oval(arm,j%2?0x253245:0x172831,s*(.03+.027*j),-.002,-.126,.028,.014,.113,10);
       o.rotation.y=-s*(.07+j*.024);
       oval(arm,j===0||j===9?white:j%2?moss:blue,s*(.024+.028*j),0,-.102,.027,.029,.063);
       oval(arm,white,s*(.038+.026*j),.002,-.166,.027,.02,.011);
     }
     kit.batch(arm);
     const wrist=joint(arm,.243*s,0,0);
     oval(wrist,0x293436,.106*s,.01,-.032,.151,.026,.083);
     for(let j=0;j<10;j++){
       const o=oval(wrist,j%2?0x1d2029:0x344049,s*(.077+.011*j),.002,-.124+.018*j,.035,.013,.168+.006*j);
       o.rotation.y=-s*(.61+.115*j);
     }
     kit.batch(wrist);
     return {arm,wrist,folded,s};
   });
   const feet=joint(body,0,-.079,-.106);
   for(const s of signs){
     oval(feet,0xdc6525,s*.071,-.045,-.043,.014,.016,.103).rotation.x=-.56;
     oval(feet,0xf38332,s*.071,-.089,-.159,.043,.01,.061);
     for(let j=-1;j<=1;j++)oval(feet,0xed6b1d,s*.071+j*.021,-.089,-.175,.008,.011,.062).rotation.y=-.33*j;
   }
   kit.batch(feet);
   return {frame,body,trail,head,neck,wings,feet};
 }
 let family,ducks,flies,foam;
 const groups=[
   {x:-39.29,z:-15.31,r:.69,rate:.42,angle:2.17,yaw:0,next:0},
   {x:-46.43,z:-13.31,r:.68,rate:.39,angle:0,yaw:0,next:0}
 ];
 for(const g of groups){g.homeX=g.x;g.homeZ=g.z;}
 function dragonfly(x,z,index){
   const p=joint(root,x,.4,z);
   p.name='瑠璃色のトンボ';
   const abdomen=joint(p);
   for(let j=0;j<=8;j++)oval(abdomen,j%3===0?0x16394b:0x06c7e0,0,0,-j*.013,.007-j*.00036,.007,.012,8);
   oval(abdomen,0x266591,0,0,.008,.016,.015,.023);
   for(const s of signs)oval(abdomen,0x1ce7e4,s*.009,.004,.035,.008,.009,.009,8);
   kit.batch(abdomen);
   const wings=signs.map(s=>{
     const wing=joint(p);
     for(const j of [-1,1]){
       const blade=joint(wing);blade.rotation.y=s*(j*.32+.064);
       oval(blade,0xb6ecf4,s*.06,0,0,.057,.0017,.011);
       oval(blade,0x1d87a8,s*.055,.001,.006,.055,.0007,.0017);
       oval(blade,0x22475a,s*.101,.0016,.004,.008,.001,.003);
     }
     kit.batch(wing);return wing;
   });
   return (t,night,quality)=>{
     p.visible=night<.77&&(!quality||index<2);
     if(!p.visible)return;
     const q=t+.98*index,drift=.73*q+1.1*sin(.87*q);
     const lift=smooth(.84+.88*sin(.74*q));
     p.position.set(x+.54*sin(drift),.103+lift*(.32+.15*cos(q*1.38)),z+.72*cos(.85*drift));
     p.rotation.set(.36*sin(q*1.43),.93*q,.18*sin(2.03*q));
     const beat=.15+lift*(.25+.56*sin(q*87));
     wings[0].rotation.z=-beat;wings[1].rotation.z=beat;
   };
 }
 function prepare(){
   family=createVisitorWater(kit,'duck',null);root.add(family.root);
   ducks=[mandarin(true,-46.43,-13.31),mandarin(false,-47.5,-13.7)];
   flies=[[-43.45,-10.72],[-39.45,-12.64],[-45,-16.39],[-36.58,-15.9],[-46.24,-17.4],[-40.5,-22]].map(([x,z],i)=>dragonfly(x,z,i));
   foam=new T.InstancedMesh(new T.SphereGeometry(1,6,4),new T.MeshBasicMaterial({color:0xd4faff}),54);
   foam.count=0;foam.frustumCulled=false;foam.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(foam);
 }
 const drops=[],dummy=new T.Object3D();
 function splash(x,z,t){
   post?.ripple(x,z,t,.42);
   for(let i=0;i<18;i++){
     const yaw=rnd()*TAU,s=.36+1.6*rnd();
     drops.push({x,z,dx:s*sin(yaw),dz:s*cos(yaw),vy:1.24+1.82*rnd(),r:.009+.023*rnd(),elapsed:0});
   }
 }
 function foamUpdate(dt){
   let n=0;
   for(let i=drops.length-1;i>=0;i--){
     const a=drops[i],u=a.elapsed+=dt,y=u*(a.vy-4.905*u);
     if(y<0){drops.splice(i,1);continue;}
     if(n>=54)continue;
     dummy.position.set(a.x+a.dx*u,y,a.z+a.dz*u);
     dummy.scale.set(a.r*.8,a.r*1.67,a.r*.8);dummy.updateMatrix();foam.setMatrixAt(n++,dummy.matrix);
   }
   foam.count=n;foam.visible=!!n;
   if(n)foam.instanceMatrix.needsUpdate=true;
 }
 let flight;
 function flush(g,boat,t){
   const start=atan2(g.x-boat.x,g.z-boat.z);
   // Favour a landing across open water, never in the reeds or behind a bank.
   let goal,best=-Infinity;
   for(let j=0;j<24;j++){
     const a=start+j*TAU/24;
     for(let dist=11;dist>=6;dist-=1){
       const x=g.x+sin(a)*dist,z=g.z+cos(a)*dist;
       if(world.coveBed(x,z)>-3.64||x> -34)continue;
       const score=cos(a-start)*1.97+dist*.13-.088*hypot(x+44,z+14);
       if(score>best){goal={x,z};best=score;}
       break;
     }
   }
   if(!goal)return;
   g.flushX=boat.x;g.flushZ=boat.z;
   flight={x0:g.x,z0:g.z,x1:goal.x,z1:goal.z,u:0,ran:false};
   splash(g.x,g.z,t);onFlush?.(g.x,g.z);
 }
 function steer(g,boat,float,t,dt,brood){
   const d=hypot(g.x-boat.x,g.z-boat.z);
   // A stationary fishing boat is not a new threat on every return.
   const approached=g.flushX==null||hypot(boat.x-g.flushX,boat.z-g.flushZ)>2.6;
   if(!brood&&d<4.09&&!flight&&approached)flush(g,boat,t);
   const q=t*g.rate+g.angle;
   const ax=g.homeX+g.r*sin(q),az=g.homeZ+g.r*.79*cos(q);
   let vx=.72*(ax-g.x)+g.r*g.rate*cos(q),vz=.72*(az-g.z)-g.r*.79*g.rate*sin(q);
   // A brood stays on the water. The ducklings follow the mother's turns;
   // give them room behind her when avoiding the hull and the float.
   const drift=hypot(vx,vz);
   if(drift>.57){vx*=.57/drift;vz*=.57/drift;}
   function repel(b,r,power){
     const dx=g.x-b.x,dz=g.z-b.z,d=hypot(dx,dz)||.001;
     if(d>=r)return;
     const f=power*clip((r-d)/1.7);
     vx+=f*(dx-.43*dz)/d;vz+=f*(dz+.43*dx)/d;
   }
   repel(boat,brood?5.73:5.06,brood?4.25:approached?.62:1.22);
   if(float)repel(float,brood?2.43:1.89,1.55);
   const other=groups[brood?1:0];repel(other,2.1,.82);
   let altitude=0,open=0,bank=0;
   if(!brood&&flight){
     const f=flight,u=f.u=min(1,f.u+dt/2.67);
     const a=u*.52+smooth(u)*.48,arc=sin(PI*u);
     const x=f.x1-f.x0,z=f.z1-f.z0;
     const nx=f.x0+a*x+.135*z*arc,nz=f.z0+a*z-.135*x*arc;
     vx=(nx-g.x)/max(dt,.001);vz=(nz-g.z)/max(dt,.001);
     altitude=2.14*sin(PI*clip((u-.092)/.83))**1.3;
     open=smooth(u*9)*smooth((1-u)*8);
     bank=.23*arc;
     if(!f.ran&&u>.086){splash(nx,nz,t);f.ran=true;}
     if(u===1){splash(nx,nz,t);flight=null;}
   }else if(world.coveBed(g.x+vx*dt,g.z+vz*dt)>-2.74||g.x+vx*dt> -33.41){
     const a=atan2(-44-g.x,-14-g.z),speed=max(.52,hypot(vx,vz)*.74);
     const side=sin(atan2(vx,vz)-a)<0?-1:1;
     vx=sin(a+side*.95)*speed;vz=cos(a+side*.95)*speed;
   }
   // If a boat pins the brood against a bank, slip along the shore.
   // Keep a safe stern radius for the last duckling during the turn.
   if(brood&&d<3.22){
     const a=atan2(g.x-boat.x,g.z-boat.z),side=sin(atan2(vx,vz)-a)<0?-1:1;
     let best=-Infinity;
     for(let j=0;j<18;j++){
       const dir=a+side*j*TAU/18,dx=sin(dir),dz=cos(dir);
       const clearance=-world.coveBed(g.x+dx*1.94,g.z+dz*1.94);
       const score=cos(dir-a)*2.1+.74*sin(dir-a)*side+min(0,clearance-1.51)*5;
       if(score>best){best=score;vx=dx*4.24;vz=dz*4.24;}
     }
   }
   g.x+=dt*vx;g.z+=dt*vz;
   const speed=hypot(vx,vz),dir=atan2(vx,vz);
   if(speed>.03)g.yaw+=delta(dir-g.yaw)*(1-exp(-dt*(open?12:speed>1?5.8:2.8)));
   if(t>=g.next&&altitude<.045){
     g.next=t+(speed>.85?.47:1.68);
     post?.ripple(g.x,g.z,t,speed>.85?.31:.17);
   }
   return {altitude,open,bank,speed};
 }
 function update(t,dt,boat,night,quality,activeFloat){
   root.visible=!!boat&&boat.x< -15&&boat.z> -41;
   if(!root.visible)return;
   if(!ducks)prepare();
   if(t<groups[0].next-2)for(const group of groups)group.next=t;
   const mom=groups[0],pair=groups[1],water=steer(mom,boat,activeFloat,t,dt,true);
   const air=steer(pair,boat,activeFloat,t,dt,false);
   const swim=clip(.36+.53*water.speed);
   family.root.position.set(mom.x,0,mom.z);family.root.rotation.y=mom.yaw;
   family.update(t,swim,clip(water.speed*.43));
   const {altitude,open,bank,speed}=air;
   for(let j=0;j<ducks.length;j++){
     const b=ducks[j],q=t-j*.15,offset=j*(.92+.084*sin(q*1.3));
     b.frame.position.set(pair.x-offset,0,pair.z-j*(.545+.151*sin(q)));
     b.frame.rotation.y=pair.yaw+.09*sin(q*1.66);
     b.trail.visible=altitude<.02;
     b.feet.visible=altitude>.01;
     b.feet.rotation.x=.14*open;
     b.trail.scale.set(1+.051*sin(q*3.2),1,.81+.12*cos(q*2.67)+.31*clip(speed));
     const beat=sin(q*TAU*5.24),reach=(1-open)*max(0,cos(q*.746+j*1.41))**18;
     b.body.position.y=.064+altitude*(1-.094*j)+.011*sin(q*2.31)-.023*reach+.029*beat*open;
     b.body.rotation.set(.043*sin(2*q)+.51*reach-.14*open,0,.045*cos(q*1.86)+bank);
     b.neck.rotation.x=.36*open+.23*reach;
     b.head.rotation.set(.093*sin(q*1.58)+.49*reach-.18*open,
       .36*cos(q*1.41)*(1-open),-.07*sin(q*1.56));
     for(const {s,arm,wrist,folded} of b.wings){
       folded.visible=open<.22;arm.visible=open>.021;
       if(!arm.visible)continue;
       arm.rotation.z=s*(.28+beat*1.02);
       arm.rotation.y=s*(1-open)*1.19;
       wrist.rotation.z=s*(-.39+.436*sin(q*TAU*5.24-.92));
       wrist.rotation.y=s*(.08+.39*(1+cos(q*TAU*5.24)));
     }
   }
   foamUpdate(dt);
   for(const move of flies)move(t,night,quality);
 }
 return {root,update,get flying(){return !!flight;}};
};
