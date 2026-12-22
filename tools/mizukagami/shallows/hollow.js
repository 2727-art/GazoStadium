'use strict';
window.createHollow=function(scene,kit,world,post,life){
 const grove=createHollowGrove(scene,kit,world);
 const moss=createHollowMoss(scene,kit,world);
 const oak=createDrownedOak(scene,kit,world);
 // Each folded maple leaf flutters to the water, makes one ring, then
 // drifts downstream. Absolute phases also work in a memory or a still.
 const T=THREE,rand=kit.rng(73190),{PI,sin,cos,min,max,hypot}=Math;
 const verts=[0,.038,0],faces=[],tints=[.94,.85,.61];
 const shape=[[0,-.54],[.061,-.23],[.31,-.25],[.25,-.09],[.53,.11],[.34,.12],
   [.36,.33],[.12,.23],[.14,.42],[.067,.39],[0,.64]];
 shape.push(...shape.slice(1,-1).reverse().map(([a,b])=>[-a,b]));
 shape.forEach(([x,z],i)=>{
   verts.push(x,Math.abs(x)*.24+.021*sin(i*2.1),z);
   const k=.79+.22*rand();tints.push(k,k,k*.89);
   faces.push(0,i+1,(i+1)%shape.length+1);
 });
 const leaf=new T.BufferGeometry();
 leaf.setAttribute('position',new T.Float32BufferAttribute(verts,3));
 leaf.setAttribute('color',new T.Float32BufferAttribute(tints,3));
 leaf.setIndex(faces);leaf.computeVertexNormals();
 const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 const seeds=[];
 for(let i=0;i<146;i++){
   const x=-68+25*rand(),z=-63+26*rand();
   if(world.hollowBed(x,z)>-1.7||world.hollowObstacles.some(([a,b,r])=>hypot(x-a,z-b)<r+.44))continue;
   seeds.push({x,z,phase:rand()*10,period:14+rand()*12,rate:1.05+rand()*.62,
     size:.078+rand()*.103,shade:rand(),last:0});
 }
 const scatter=new T.InstancedMesh(leaf,mat,seeds.length);
 scatter.name='淵を流れる紅葉';scatter.frustumCulled=false;scatter.receiveShadow=true;
 scatter.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(scatter);
 const pose=new T.Object3D(),pigment=new T.Color();
 let previous=0,calendar=-1;
 function leaves(t,dt,boat,quality,season,tip){
   scatter.visible=boat.x< -24&&boat.z< -15&&season!==3;
   if(!scatter.visible)return;
   const n=Math.ceil(seeds.length*(quality?.56:1));
   const paints=season===0?[0xffc6ab,0xffded0,0xced357]:season===2?[0xe25914,0xf29111,0xffc31e]:
     [0xffb91c,0xe14a16,0xa6af42];
   for(let i=0;i<n;i++){
     const s=seeds[i],a=s.phase,k=s.period;
     const age=(t+a*2.77)%k,fall=(k*.245-age),air=max(0,fall);
     const drift=max(0,-fall),h=.013+air*(1.04+.061*sin(3.4*air+a));
     const x=s.x+air*.48+.58*sin(a+2.6*air)+drift*.044;
     const z=s.z+.54*sin(1.72*air+a)+.12*sin(.38*t+a)+drift*.058;
     const d=hypot(x-boat.x,z-boat.z),clear=max(0,min(1,(d-1.75)*1.46));
     const size=s.size*max(0,min(1,age*2,(k-age)*.49,clear,tip?hypot(x-tip.x,z-tip.z)*2:1));
     if(fall<=0&&s.last>0&&dt>0&&drift<.11&&size>.05&&d<17){
       post.ripple(x,z,t,.17*size/.14);
       life?.waterContact('maple.wav',x,z,size);
     }
     s.last=fall;
     pose.position.set(x,h,z);
     pose.rotation.set(1.28*sin(air*4.5)*cos(a+air),a+t*.12+air*s.rate,.047*sin(t*2.76+a)+1.02*sin(air*3.26));
     pose.scale.setScalar(size);pose.updateMatrix();scatter.setMatrixAt(i,pose.matrix);
     if(calendar!==season||n>scatter.count)scatter.setColorAt(i,pigment.setHex(paints[Math.floor(3*s.shade)]).multiplyScalar(1.29));
   }
   if(calendar!==season||n>scatter.count){scatter.instanceColor.needsUpdate=true;calendar=season;}
   scatter.count=n;scatter.instanceMatrix.needsUpdate=true;
 }
 function update(t,boat,night,quality,season,tip){
   if(!boat)return;
   const dt=Math.max(0,Math.min(.1,t-previous));previous=t;
   grove.update(t,dt,boat,night,quality,season);
   moss.update(t,dt,boat,night,quality,season);
   oak.update(t,dt,boat,night,quality,season);
   leaves(t,dt,boat,quality,season,tip);
 }
 return {update,grove,moss,oak};
};
