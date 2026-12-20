'use strict';
window.createStrait=function(scene,kit,world){
 const islets=createStraitIslets(scene,kit,world),surf=createStraitSurf(scene,kit,world);
 const shoals=createStraitShoals(scene,kit,world);
 const T=THREE,rand=kit.rng(83214),{sin,cos,hypot}=Math;
 // Banks of water-worn gravel on the submerged shelf, clear of the keel.
 const stone=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({roughness:.86}),980);
 const pose=new T.Object3D(),color=new T.Color();
 const slate=[0x758483,0xa29984,0x555e67,0x576969,0xbab7a1,0x48686b];
 let n=0;
 for(let b=0;b<28;b++){
   const cx=(rand()-.5)*16,cz=-24.5-13*rand();
   for(let j=0;j<35;j++){
     const a=rand()*6.283,d=rand()**.66,x=cx+cos(a)*d*1.47,z=cz+sin(a)*d*2.51;
     const y=world.ground(x,z);
     if(y>-.66||world.straitRocks.some(([u,v,r])=>hypot(x-u,z-v)<r))continue;
     const r=.041+.26*(1-d)*rand()**2;
     pose.position.set(x,y+.05*r,z);pose.scale.set(r,.56*r,1.42*r);
     pose.rotation.set(.31*(rand()-.5),.97*(rand()-.5),.34*(rand()-.5));
     pose.updateMatrix();stone.setMatrixAt(n,pose.matrix);
     stone.setColorAt(n++,color.set(slate[Math.floor(rand()*slate.length)]));
   }
 }
 stone.name='島間の瀬・川底の玉石';stone.count=n;stone.receiveShadow=true;
 stone.layers.set(0);scene.add(stone);
 return {islets,shoals,surf,update(t,focus,night,quality,season){
   stone.visible=!!focus&&hypot(focus.x,focus.z+31)<(quality?13:22);
   islets.update(t,focus,night,quality,season);
   surf.update(t,focus,night,quality,season);
   shoals.update(t,focus,night,quality,season);
 }};
};
