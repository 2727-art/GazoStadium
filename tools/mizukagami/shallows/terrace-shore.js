'use strict';
// The spring petals in the air belong to seasons.js. These little rafts
// stay in the same eddies beside the terrace, even as the camera turns.
window.createTerraceShore=function(kit,parent){
 const T=THREE,{PI,sin,cos,max}=Math;
 const rnd=kit.rng(215680),tau=2*PI;
 const group=new T.Group(),pose=new T.Object3D();
 group.name='テラスの水際';group.visible=false;parent.add(group);
 const colours=[
   [0xffacb9,0xffc8d8,0xffe3df,0xfff5ed],
   [0x97c953,0xb6d341,0x79b645,0xfcffc5],
   [0xf43912,0xff9518,0xfa601a,0xffcb3d],
   [0xb9e6fb,0xccf1ff,0x97c2e9,0xe1f3ff]
 ].map(row=>row.map(n=>new T.Color(n)));
 // A folded rim catches the low sun in both the direct and mirror views.
 // The silhouette changes from notched cherry petals to lobed maple leaves
 // and, near the sheltered bank in winter, little plates of skim ice.
 function raftShape(season){
   const xyz=[0,0,0],colour=[.71,.62,.56],indices=[];
   const n=season===2?35:18;
   for(let j=0;j<n;j++){
     const a=tau*j/n,u=cos(a),v=sin(a);
     const r=season===0?(j===0?.62:1):
       season===1?1-.38*Math.abs(u):
       season===2?[1,.55,.59,.4,.54][j%5]:.72+.28*rnd();
     const w=season===0?.66+.24*u:season===1?.46:1;
     xyz.push(u*r*(season===1?1.9:1),.028+.12*v*v+.049*u,w*v*r);
     colour.push(1,.94+.06*u,.89+.11*u);
     indices.push(0,1+(j+1)%n,1+j);
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
   g.setAttribute('color',new T.Float32BufferAttribute(colour,3));
   g.setIndex(indices);g.computeVertexNormals();return g;
 }
 function batch(name,g,m,n){
   const o=new T.InstancedMesh(g,m,n);
   o.name=name;o.frustumCulled=false;o.instanceMatrix.setUsage(T.DynamicDrawUsage);
   group.add(o);return o;
 }
 const forms=colours.map((_,i)=>raftShape(i));
 const bank=[];
 // Each pocket circulates slowly in the lee of the lily beds. Keep the
 // channel to the pier clear. No collision or boat state is changed.
 for(const [x,z,count,span] of [
   [-10.47,-3.17,23,.54],[-8.86,-5.26,19,.42],[-12.09,-6.46,16,.8],
   [-7.08,-2.57,9,.36],[-14.3,-8.96,24,.93],[-8.34,-8.93,10,.63],
   [-6.63,-4.17,10,.48],[-11.44,-2.24,14,.51],[-11.57,-10.4,19,.83],
   [-13.28,-4.7,14,.48],[-6.76,-7.77,5,.31]
 ]){
   if(lakeWorld.blocked(x,z,span+.25))continue;
   const phase=tau*rnd();
   for(let j=0;j<count;j++){
     const a=2.4*j,r=span*Math.sqrt((j+.2)/count);
     bank.push({x,z,phase,u:r*cos(a),w:r*sin(a)*.57,
       turn:tau*rnd(),scale:.68+.61*rnd(),fraction:j/count,colour:j%4});
   }
 }
 const rafts=batch('風だまり',forms[0],new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),bank.length);
 const sparks=[];
 for(let i=0;i<118;i++){
   const x=-16+13*rnd(),z=-2.1-12*rnd();
   if(lakeWorld.blocked(x,z,.33)||x>-6&&z>-8.6)continue;
   sparks.push({x,z,phase:rnd(),rate:.38+.48*rnd(),width:.57+.82*rnd()});
 }
 const shine=batch('波頭の光',new T.OctahedronGeometry(1),new T.MeshBasicMaterial(),sparks.length*4);
 const forward=new T.Vector3();
 function put(mesh,n,x,y,z,w,h,d,turn,tilt=0){
   pose.position.set(x,y,z);pose.scale.set(w,h,d);
   pose.rotation.set(tilt,turn,0,'YXZ');pose.updateMatrix();mesh.setMatrixAt(n,pose.matrix);
 }
 function update(t,dt,cam,climate,settings){
   group.visible=!!climate;
   if(!climate)return;
   cam.getWorldDirection(forward);
   // Cull as one group for the back-facing view of the two chairs.
   if(forward.z>.64&&cam.position.z<0){group.visible=false;return;}
   const {season:k,weather}=climate;
   const wind=t*(settings.calm?.18:1),rain=weather===2;
   const spacing=[1,.24,.45,.43][k]*(settings.quality?.69:1);
   const span=[.045,.072,.088,.074][k],palette=colours[k];
   rafts.geometry=forms[k];let i=0;
   for(const b of bank){
     if(b.fraction>spacing)continue;
     const a=wind*.21+b.phase,spin=.38*sin(a);
     const x=b.x+.22*cos(a)+b.u*cos(spin)-b.w*sin(spin);
     const z=b.z+.16*sin(a)+b.u*sin(spin)+b.w*cos(spin);
     const wave=wind*2.34+x*2.1+z*3.87,r=span*b.scale;
     put(rafts,i,x,.019+.004*sin(wave),z,r,r,r,b.turn+spin+.28*sin(a+b.turn),.077*cos(wave));
     rafts.setColorAt(i++,palette[b.colour]);
   }
   rafts.count=i;rafts.instanceMatrix.needsUpdate=true;
   if(i)rafts.instanceColor.needsUpdate=true;
   // The water shader already makes the rain rings. Above it, just a few
   // glinting droplets break the plane. Fog and snow suppress glints.
   shine.visible=rain||weather===0;
   if(!shine.visible)return;
   const n=settings.quality?Math.ceil(sparks.length*.56):sparks.length;
   const sunX=[.2,.25,.15,.1][k];
   const {time=0}=climate;
   const light=time===3?0xb0d6ff:time===2?0xffad79:k===3?0xe1f9ff:0xffe3a7;
   shine.material.color.setHex(rain?0xd2e9ff:light).multiplyScalar(rain?1.11:[3.42,3.03,2.48,1.13][time]);
   i=0;
   for(let j=0;j<n;j++){
     const b=sparks[j],u=(wind*b.rate+b.phase)%1;
     if(rain){
       if(u>.15)continue;
       const f=u/.15,h=.095*b.width*4*f*(1-f);
       for(let q=0;q<4;q++){
         const a=b.phase*tau+q*PI*.5,d=.099*f;
         put(shine,i++,b.x+d*sin(a),.009+h*(q?.62:1),b.z+d*cos(a),.009,.016,.009,a,f*.91);
       }
     }else{
       const dx=b.x-cam.position.x,dz=max(.01,cam.position.z-b.z);
       const lobe=max(0,1-Math.abs(dx/dz-sunX)*1.34);
       const pulse=max(0,sin(tau*u));
       const power=(.21+.79*lobe)*pulse*pulse*b.width;
       if(power<.12)continue;
       put(shine,i++,b.x+.087*cos(tau*u),.011,b.z,.12*power,.012*power,.025*power,-.05);
     }
   }
   shine.count=i;shine.instanceMatrix.needsUpdate=true;
 }
 return {update};
};
