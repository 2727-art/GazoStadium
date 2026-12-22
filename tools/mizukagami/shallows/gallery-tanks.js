'use strict';
// All exhibits use the same local convention. The front glass faces +Z.
window.createGalleryTanks=function(kit,scene,creel){
 const T=THREE,{PI,sin,cos,min,max,hypot,atan2}=Math;
 const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
 const rand=kit.rng(2856);
 const path=V(),dragonHead=V();
 // A shoal of resident minnows belongs to the habitat, not the inventory.
 // Instancing keeps the animated spines and translucent fins in one draw.
 function shoal(root,w,h,index){
   const pos=[],colors=[];
   const c=new T.Color(),body=[0x52c6e8,0x35c399,0x557afb][index];
   function tri(a,b,d,ca,cb,cd){
     pos.push(...a,...b,...d);
     for(const shade of [ca,cb,cd]){c.set(shade);colors.push(c.r,c.g,c.b);}
   }
   function point(j,k){
     const u=j/10,s=Math.pow(sin(u*PI),.66)*(1.26-.49*u),a=k*PI/4;
     return [.48-u*.77,.006+.122*cos(a)*s,.083*sin(a)*s];
   }
   const pigments=[0x0a4168,body,0xd9f4fe,0xfcecc0,0x92c1b9,0xfcecc0,0xd9f4fe,body,0x0a4168];
   for(let j=0;j<10;j++)for(let k=0;k<8;k++){
     const a=point(j,k),b=point(j+1,k),d=point(j,k+1),e=point(j+1,k+1);
     const hi=pigments[k],lo=pigments[k+1];
     tri(a,b,d,hi,hi,lo);tri(b,d,e,hi,lo,lo);
   }
   const fin=[0xffcd61,0xff9452,0x62ffeb][index];
   for(const sign of [1,-1]){
     tri([-.22,.04*sign,0],[-.55,.146*sign,.006],[-.38,0,0],body,fin,0xe1fbff);
     tri([.12,.102,0],[-.115,.155,0],[-.21,.068,0],body,fin,body);
     tri([.34,.058,.073*sign],[.37,.014,.078*sign],[.296,.024,.086*sign],0x0a2541,0x091521,0x071d35);
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
   g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
   const clock={value:0};
   const mat=new T.ShaderMaterial({uniforms:{time:clock},side:T.DoubleSide,vertexColors:true,
     vertexShader:`
       uniform float time;varying vec3 coat;
       void main(){
         vec3 p=position;float t=time*9.5+float(gl_InstanceID)*1.39;
         p.z+=.15*pow(max(.0,.35-p.x),2.)*sin(t+6.*p.x);
         coat=color*(.62+.49*pow(max(.0,cos(t*.34+1.6*p.x)),6.));
         gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
       }`,
     fragmentShader:`varying vec3 coat;void main(){gl_FragColor=vec4(coat+vec3(.0,.06,.13),1.);}`
   });
   const n=index?27:48,mesh=new T.InstancedMesh(g,mat,n);
   mesh.frustumCulled=false;root.add(mesh);
   const dots=Array.from({length:n},(_,j)=>({
     band:j%3,off:(rand()-.5)*.5,dy:(rand()-.5)*.58,dz:rand()*.45,size:.12+.19*rand(),s:j*.84
   }));
   const dummy=new T.Object3D();
   return (t,low,focus)=>{
     clock.value=t;mesh.count=low?Math.ceil(n*.54):n;
     for(let j=0;j<mesh.count;j++){
       const a=dots[j],q=a.band*2.096+t*(.128+a.band*.025)+a.off+index*2.4;
       const x=w*.418*sin(q)+.14*sin(t+a.s);
       const y=h*(.29+.239*a.band)+a.dy+.127*cos(3*q+a.off)+.067*sin(2*t+a.s);
       dummy.position.set(x,y,-2.2+a.dz+.39*cos(q));
       if(!j)focus.copy(dummy.position).applyMatrix4(root.matrixWorld);
       dummy.rotation.set(0,-atan2(-.37*sin(q),w*.418*cos(q)),.09*sin(t+a.s),'YXZ');
       dummy.scale.setScalar(a.size);dummy.updateMatrix();mesh.setMatrixAt(j,dummy.matrix);
     }
     mesh.instanceMatrix.needsUpdate=true;
   };
 }
 function tank(index,x,z,angle,width,height){
   const root=new T.Group();root.name=creel.galleryNames[index];
   root.position.set(x,.5,z);root.rotation.y=angle;scene.add(root);root.updateMatrixWorld(true);
   const water=createGalleryWater(kit,root,width,height,index),resident=shoal(root,width,height,index);
   const pane=new T.Box3(V(-width/2,0,-.05),V(width/2,height,.035));
   const localRay=new T.Ray(),inv=root.matrixWorld.clone().invert();
   const forward=V(0,0,-1).applyQuaternion(root.quaternion);
   const at=(x,y,z)=>V(x,y,z).applyMatrix4(root.matrixWorld);
   const station=at(-.33,-.5,2.65),seat=at(.64,-.5,1.83);
   const display=new Map(),minnow=V();
   let time=0;
   const levels=index?[.44,.68,.252,.545,.351,.762]:[.47,.664,.29,.581,.374,.78,.218,.514,.708,.42,.63,.315];
   function sync(){
     const records=creel.galleryStock(index);
     for(const [id,f] of display)if(!records.some(r=>r.id===id)){
       f.dispose();display.delete(id);
     }
     const used=new Set(Array.from(display.values(),f=>f.lane));
     for(const r of records){
       if(display.has(r.id))continue;
       const lane=levels.findIndex((v,n)=>!used.has(n));
       if(lane<0)break;
       used.add(lane);
       // Keep the original scale for all 0–96 cm catches. Offshore trophies
       // need room to turn at the pane, independently of their atlas length.
       const m=createPrizeFish(kit,r,true),size=min(2.32,.39+r.cm*.017);
       const scale=size*(index?.84:1),reach=width/2-scale*.72-.28;
       const depth=r.species>=33?max(1.13,.84+scale*.5):1.13;
       const phase=(lane%2?PI:0)+[.04,-.43,.67,.81,-.76,.15,.32,-.92,-.81,.46,-.18,-.36][lane];
       const speed=(.54+(.5+.5*cos(r.seed))*.23)/reach,origin=time;
       m.root.scale.setScalar(scale);root.add(m.root);
       function pose(t,v){
         const a=phase+(t-origin)*speed;
         const s=sin(a),c=cos(a);
         const y=levels[lane]*height+.108*sin(2.12*a+lane*1.3)+.046*cos(1.63*t+lane);
         v.set(reach*s,y,-depth+.435*c+.115*sin(lane*1.8));
       }
       display.set(r.id,{...m,r,lane,pose,scale,point:V()});
     }
   }
   function update(t,dt,low){
     time=t;water.update(t,dt,low);resident(t,low,minnow);
     for(const f of display.values()){
       const o=f.root;
       f.pose(t,o.position);f.pose(t+.077,path);path.sub(o.position);
       o.rotation.set(0,-atan2(path.z,path.x),.47*atan2(path.y,hypot(path.x,path.z)),'YXZ');
       f.update(t+.73*f.lane+.83);
       f.point.copy(o.position).applyMatrix4(root.matrixWorld);
     }
   }
   const pick=r=>localRay.copy(r).applyMatrix4(inv).intersectsBox(pane);
   return {index,name:root.name,root,station,seat,display,minnow,yaw:-angle,at,update,sync,pick,forward,height,width};
 }
 const tanks=[tank(0,0,-5.45,0,13.8,5),tank(1,-7.95,-.35,PI/2,7.6,4),tank(2,7.95,-.35,-PI/2,7.6,4)];
 // The dragon was returned to the lake. Its luminous scale model belongs
 // to the legend log and has no inventory slot, feeding value or clone.
 let memory=null,elapsed=0;
 function recall(on){
   if(!on||!creel.legends.length){
     if(memory){memory.dispose();memory=null;}
     return false;
   }
   if(!memory){
     memory=createLeviathan(null,kit,true);elapsed=0;
     const o=memory.root,m=o.material;
     o.geometry.computeBoundingBox();
     const box=o.geometry.boundingBox;
     o.scale.setScalar(10.6/(box.max.x-box.min.x));
     m.transparent=true;m.depthWrite=false;m.opacity=.87;
     m.fragmentShader=m.fragmentShader.replace('gl_FragColor=vec4(lit,1.);',
       'gl_FragColor=vec4(lit*vec3(.69,.98,1.15)+vec3(.008,.068,.12),.89);');
     m.side=T.FrontSide;
     tanks[0].root.add(o);
   }
   return true;
 }
 function update(t,dt,low){
   for(const tank of tanks)tank.update(t,dt,low);
   if(memory){
     elapsed+=dt;
     const o=memory.root,a=elapsed*.43;
     o.position.set(4.88+.95*sin(.58*a),2.42+.43*sin(.8*a),-2.38+.22*cos(a));
     o.rotation.set(0,.041*sin(a),.059*cos(a*1.15),'YXZ');
     memory.update(elapsed);
     dragonHead.copy(o.position).applyMatrix4(tanks[0].root.matrixWorld);
   }
 }
 return {tanks,update,recall,dragonHead,get dragon(){return !!memory;},sync(){
   for(const g of tanks)g.sync();
   if(!creel.legends.length)recall(false);
 }};
};
