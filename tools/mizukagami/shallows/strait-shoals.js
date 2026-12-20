'use strict';
// A shoal holds station in a +Z current. The nose of the mesh faces -Z.
window.createStraitShoals=function(scene,kit,world){
 const T=THREE,{PI,sin,cos,atan2,min,max,hypot}=Math,tau=PI*2;
 const random=kit.rng(617993),between=(a,b)=>a+(b-a)*random();
 const root=new T.Group();root.name='島間の瀬・流れを遡る群れ';root.visible=false;
 scene.add(root);
 const {material:mat,depth,model}=createShoalSkin(-1);
 const {ring,fan,eye,finish}=model();
 const colors=new Map();
 function rgb(hex){
   if(!colors.has(hex))colors.set(hex,new T.Color(hex));
   return colors.get(hex);
 }
 const rings=[[-.449,.04],[-.438,.24],[-.393,.48],[-.327,.76],[-.271,.89],
   [-.25,.925],[-.241,.94],[-.229,.955],[-.158,1],[-.055,.965],[.042,.823],
   [.125,.6],[.211,.39],[.272,.292],[.314,.245],[.343,.185]];
 const bands=[[0x082942,0x86290e],[0x136780,0xe85d12],[0x57cfd7,0xffad23],
   [0xffeeb5,0xffee86],[0x0a5065,0xb94a12],[0xb2f2ff,0xffbd43],[0xf1fffd,0xfff1b6]];
 // Paired shoulder flash, dark lateral band, pearly belly. Rings around
 // the operculum are closely spaced to catch light as the body rolls.
 const sides=24;
 for(let i=0;i<rings.length;i++){
   const [z,r]=rings[i];
   for(let j=0;j<sides;j++){
     const a=tau*j/sides,v=sin(a);
     let [silver,amber]=bands[v>.94?0:v>.7?1:v>.47?2:v>.14?3:v>-.15?4:v>-.46?5:6];
     if(i===0||i===6&&v<.72&&v>-.7){silver=0x09283a;amber=0x631d06;}
     if(i===5&&v<.52&&v>-.62){silver=0xd9ffff;amber=0xffec6c;}
     ring(.088*r*cos(a),.126*r*v+.011*(1-r),z,sides,i,j,a,rgb(silver),rgb(amber));
   }
 }
 function fin(base,edge,part){
   fan(base,edge,part,rgb(part===3?0x063550:0xe95a0c),rgb(part===3?0x58c8cd:0xffde68),
       rgb(0xb62e0d),rgb(0xffcf35));
 }
 for(const s of [-1,1]){
   fin([0,.01,.274],[[0,.01+s*.031,.31],[0,.01+s*.103,.415],[0,.01+s*.174,.524],
     [0,.01+s*.154,.517],[0,.01+s*.102,.487],[0,.01+s*.064,.461],[0,.01,.425]],1);
   fin([s*.066,-.011,-.229],[[s*.085,.005,-.19],[s*.136,-.012,-.097],[s*.159,-.035,-.042],
     [s*.147,-.041,-.049],[s*.12,-.06,-.081],[s*.086,-.058,-.172]],2);
   fin([s*.031,-.084,-.024],[[s*.047,-.078,.02],[s*.068,-.12,.133],
     [s*.061,-.128,.11],[s*.035,-.11,.01]],2);
   eye(s,.063,.033,-.34,.036);
 }
 fin([0,.106,-.104],[[0,.112,-.14],[0,.21,-.032],[0,.182,-.013],[0,.148,.024],
     [0,.12,.071],[0,.094,.12],[0,.056,.15]],3);
 fin([0,-.052,.111],[[0,-.078,.076],[0,-.106,.208],[0,-.077,.192],[0,-.035,.227]],3);
 const body=finish();
 const swimmers=[];
 // Staggered, loosely paired files. The pressure pulse reaches the leaders
 // first, then travels down each file. Banks turn at different times.
 function school(x,z,rows,size,phase){
   for(let row=0;row<rows;row++)for(let lane=0;lane<2;lane++){
     const leader=row===0&&!lane;
     swimmers.push({x:x+(lane-.5)*size*1.16+between(-.03,.03),
       z:z+(row*1.52+lane*.58)*size+between(-.06,.06),
       depth:between(.208,.354),size:size*(leader?1.23:between(.76,1.07)),
       phase:phase-row*.223-lane*.106,seed:random()*tau,
       gold:leader||row===2&&lane===1?1:0,leader});
   }
 }
 school(-1.045,-30.69,4,.53,0);
 school(.865,-30.48,4,.506,1.96);
 school(-.15,-36.88,4,.398,3.71);
 school(4.2,-29.71,3,.41,2.14);
 school(-4.95,-26.4,3,.393,.39);
 const motion=new T.InstancedBufferAttribute(new Float32Array(swimmers.length*4),4);
 body.setAttribute('stroke',motion);motion.setUsage(T.DynamicDrawUsage);
 const fish=new T.InstancedMesh(body,mat,swimmers.length);
 fish.castShadow=true;fish.customDepthMaterial=depth;fish.name='銀の帯と金の背';
 // Air drawn down at each shoulder of a boulder travels in the opposite
 // direction to the fish. Bubbles shrink at the surface on release.
 const jets=[];
 for(const [x,z,r] of world.straitRocks)for(const s of [-1,1]){
   for(let i=0;i<21;i++)jets.push({x:x+s*(r+.14),z,s,
     span:between(2.4,5.1),speed:between(.69,1.26),seed:random()*tau,size:between(.006,.024)});
 }
 const airMat=new T.MeshPhongMaterial({color:0x74d6de,specular:0xb8ffff,shininess:18});
 const air=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),airMat,jets.length);
 air.name='岩裾から流される気泡';
 for(const mesh of [fish,air]){
   mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(mesh);
 }
 function clear(x,z,r){
   for(const [a,b,radius] of world.straitRocks)
     if((x-a)**2+(z-b)**2<(r+radius)**2)return false;
   return true;
 }
 const pose=new T.Object3D();pose.rotation.order='YXZ';
 function update(t,focus,night,quality,season){
   root.visible=!!focus&&hypot(focus.x,focus.z+31)<(quality?18:28);
   if(!root.visible)return;
   let i=0;
   for(const f of swimmers){
     if(quality&&!f.leader&&f.seed<1.3)continue;
     const a=t*1.16+f.phase,b=t*1.53+f.phase+.033*f.seed;
     // Quick upstream thrust followed by a longer glide back in the flow.
     const x=f.x+.54*sin(b)+.042*sin(.61*t+f.seed);
     const z=f.z+.43*sin(a)-.135*sin(2*a)+.07*cos(.82*t+f.seed);
     const dx=.8262*cos(b)+.026*cos(.61*t+f.seed);
     const dz=1.16*(.43*cos(a)-.27*cos(2*a))-.057*sin(.82*t+f.seed);
     const d=hypot(x-focus.x,z-focus.z);
     if(d>(quality?12:20)||!clear(x,z,f.size*.42))continue;
     const bed=world.ground(x,z);
     if(bed>-.21)continue;
     const dive=max(0,1-d/2.1),height=t*1.9+f.seed;
     const y=max(bed+f.size*.239,min(-f.size*.29-.009,-f.depth-.67*dive+.037*sin(height)-.041*cos(a)));
     const beat=t*(12.8+.59*f.seed)+f.seed-3.7*sin(a)+1.1*sin(2*a);
     // The apparent current sets the heading; its angular velocity banks
     // the body before it crests a surge, opening the inside pectoral.
     const upstream=.87-dz,speed=hypot(dx,upstream);
     const ddx=-1.264*sin(b)-.016*sin(.61*t+f.seed);
     const ddz=1.16*1.16*(-.43*sin(a)+.54*sin(2*a))-.047*cos(.82*t+f.seed);
     const turn=max(-1,min(1,(ddx*upstream+dx*ddz)*.53/(.17+speed*speed)));
     const pitch=atan2(.07*cos(height)+.048*sin(a),max(.53,speed));
     pose.position.set(x,y,z);
     pose.rotation.set(pitch,-atan2(dx,upstream)+.018*sin(beat),-.29*turn+.063*cos(beat*.5));
     pose.scale.setScalar(f.size);pose.updateMatrix();fish.setMatrixAt(i,pose.matrix);
     motion.setXYZW(i++,beat,min(1.41,.57+.43*speed+.16*dive),f.gold,turn);
   }
   fish.count=i;fish.visible=i>0;
   motion.needsUpdate=fish.instanceMatrix.needsUpdate=true;
   pose.rotation.set(0,0,0);i=0;
   for(let j=0;j<jets.length;j+=quality?3:1){
     const jet=jets[j],f=(t*jet.speed/jet.span+jet.seed)%1;
     const z=jet.z+f*jet.span,x=jet.x+jet.s*(.085*sin(9*f+jet.seed)+.26*f*sin(jet.seed)-.36*f*f);
     if(hypot(x-focus.x,z-focus.z)>(quality?8:13)||!clear(x,z,.04))continue;
     const size=jet.size*min(1,8*f,5-5*f);
     pose.position.set(x,-.046-(1-f)*(.23+.14*sin(jet.seed))+.024*sin(f*15+jet.seed),z);
     pose.scale.set(size,size*.92,size*1.24);pose.updateMatrix();air.setMatrixAt(i++,pose.matrix);
   }
   air.count=i;air.visible=i>0;air.instanceMatrix.needsUpdate=true;
 }
 return {update,root};
};
