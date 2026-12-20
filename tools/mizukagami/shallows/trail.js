'use strict';
// Short, world-space markers. Sample at fixed distances back from the end
// of the path, so the paws stay put as the walker crosses a waypoint.
window.createPlaceTrail=function(scene,kit,stroll){
 const T=THREE,{min,max,sin,hypot,floor}=Math;
 const fade=n=>min(1,max(0,n));
 function icon(sailing){
   return kit.paint(256,256,c=>{
     const gold=c.createLinearGradient(0,28,0,220);
     gold.addColorStop(0,'#fffdea');gold.addColorStop(.54,'#ffe69b');gold.addColorStop(1,'#ffbd54');
     c.beginPath();
     if(sailing){
       c.moveTo(128,40);
       c.quadraticCurveTo(176,84,239,203);
       c.quadraticCurveTo(180,167,128,109);
       c.quadraticCurveTo(76,167,17,203);
       c.quadraticCurveTo(80,84,128,40);
     }else{
       for(const side of [-1,1]){
         for(const [x,y,w,h,roll] of [[28,68,22,32,.17],[74,103,19,28,.46]]){
           const a=128+x*side;
           c.moveTo(a+Math.cos(roll)*w,y+side*Math.sin(roll)*w);
           c.ellipse(a,y,w,h,side*roll,0,2*Math.PI);
         }
       }
       c.moveTo(128,110);
       c.bezierCurveTo(90,110,38,197,85,203);
       c.bezierCurveTo(112,205,118,193,147,199);
       c.bezierCurveTo(236,225,169,110,128,110);
       c.shadowColor='#f08a12';c.shadowBlur=17;
     }
     c.closePath();
     c.lineWidth=sailing?7:6;c.lineJoin='round';
     c.strokeStyle=sailing?'#e9a248':'#c77d29';c.stroke();
     c.fillStyle=gold;c.fill();
   });
 }
 // A single dynamic mesh per trail. Subdivide each paw so the toes can
 // follow the curved bank as well as the flat planks of the pier.
 function stamps(sailing){
   const grid=sailing?1:3,n=grid+1,capacity=12*n*n;
   const geo=new T.BufferGeometry();
   const attr=(name,k)=>{
     const a=new T.BufferAttribute(new Float32Array(capacity*k),k);
     geo.setAttribute(name,a);return a;
   };
   const pos=attr('position',3),color=attr('color',4),uv=attr('uv',2);
   pos.setUsage(T.DynamicDrawUsage);color.setUsage(T.DynamicDrawUsage);
   const indices=[];
   for(let i=0;i<capacity;i++){
     const u=i%n,v=floor(i/n)%n;
     uv.setXY(i,u/grid,v/grid);
     if(u<grid&&v<grid)indices.push(i,i+1,i+n,i+n,i+1,i+n+1);
   }
   geo.setIndex(indices);
   // The water pass uses depth to distinguish the lake bed from the
   // foreground. Only the opaque core of a chevron should write depth.
   const mat=new T.MeshBasicMaterial({map:icon(sailing),vertexColors:true,
     transparent:true,depthWrite:sailing,alphaTest:sailing?.32:.01});
   const mesh=new T.Mesh(geo,mat);
   mesh.name=sailing?'航路の灯り':'案内の足あと';
   mesh.frustumCulled=false;mesh.visible=false;
   scene.add(mesh);
   function add(i,x,z,dx,dz,shine,opacity){
     const size=sailing?.49:.266;
     for(let k=i*n*n;k<(i+1)*n*n;k++){
       const a=size*(uv.getX(k)-.5),b=size*(uv.getY(k)-.5)*(sailing?.81:1);
       const X=x-a*dz+b*dx,Z=z+a*dx+b*dz;
       const y=sailing?.069:stroll.floorAt(X,Z)+.03;
       pos.setXYZ(k,X,y,Z);color.setXYZW(k,shine,shine,shine,opacity);
     }
   }
   function show(count){
     mesh.visible=count>0;
     if(!count)return;
     geo.setDrawRange(0,count*grid*grid*6);
     pos.needsUpdate=color.needsUpdate=true;
   }
   return {add,show};
 }
 const paws=stamps(false),waves=stamps(true);
 const clear=()=>{paws.show(0);waves.show(0);};
 function draw(t,from,points,kind,night,calm){
   clear();
   if(!points?.length)return;
   const sail=kind==='sail',marks=sail?waves:paws;
   const gap=sail?1.47:.51,near=sail?1.83:.58,far=sail?11.3:5.7;
   let length=0,prev=from;
   for(const p of points){length+=hypot(p.x-prev.x,p.z-prev.z);prev=p;}
   const phase=length+(sail&&!calm?t*.43:0);
   let index=floor((phase-near)/gap),at=phase-index*gap,count=0,d=0;
   prev=from;
   for(const p of points){
     const len=hypot(p.x-prev.x,p.z-prev.z);
     if(len<.00001)continue;
     const dx=(p.x-prev.x)/len,dz=(p.z-prev.z)/len;
     while(at<=d+len&&at<far){
       const x=prev.x+dx*(at-d),z=prev.z+dz*(at-d);
       let side=sail?0:index%2?.069:-.069;
       if(side&&stroll.spot&&!stroll.spot.area.valid(x-dz*side,z+dx*side))side=0;
       const twinkle=calm?0:sin(t*3.2-at*1.84);
       const shine=(1.55-.42*night)*(1+.24*twinkle);
       const opacity=.95*min(fade((at-near)/(.51*gap)),fade((far-at)/(1.1*gap)),fade((length-at)/(.47*gap)));
       if(opacity>.01)marks.add(count++,x-dz*side,z+dx*side,dx,dz,shine,opacity);
       at+=gap;index--;
     }
     d+=len;prev=p;
     if(at>=far)break;
   }
   marks.show(count);
 }
 return {draw,clear};
};
