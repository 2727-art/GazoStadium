'use strict';
// Local +Z points from the peduncle toward the nose. All fish in a shoal
// follow the same current, at different phases, depths and lateral offsets.
window.createBeachFish=function(scene,kit,world,post,life){
 const T=THREE,{sin,cos,atan2,hypot,PI,min,max,exp}=Math,tau=PI*2;
 const rng=kit.rng(128763),rand=(a,b)=>a+(b-a)*rng(),clamp=x=>max(0,min(1,x));
 const group=new T.Group();group.name='白砂の浜・浅瀬の魚群';group.visible=false;scene.add(group);
 const species=[
   // back, shoulder, lateral streak, understripe, belly, fins, trailing edge
   [0x093353,0x237597,0xe5f9ff,0x19739b,0xe2ffff,0xf9bd44,0x882734],
   [0x063a54,0x049793,0x47ffe1,0x1881ad,0xcafffa,0x076589,0xfce860],
   [0xb02b10,0xff7029,0xffcf48,0xff8234,0xffedb1,0xff842b,0xb8291d]
 ].map(row=>row.map(c=>new T.Color(c)));
 const {material:mat,depth,model}=createShoalSkin(1);
 function fry(kind){
   const [back,side,flash,line,belly,fin,tip]=species[kind];
   const dark=new T.Color(0x041d28),spark=new T.Color(0xfff7b4);
   const height=[.113,.167,.133][kind],width=[.078,.091,.104][kind];
   const {ring,fan,eye,finish}=model();
   const rings=[[-.33,.095],[-.29,.21],[-.23,.32],[-.14,.57],[-.048,.81],
     [.05,.967],[.13,1],[.206,.948],[.237,.92],[.248,.886],
     [.307,.734],[.372,.462],[.411,.185],[.424,.048]];
   const sides=20;
   for(let i=0;i<rings.length;i++){
     const [z,r]=rings[i];
     for(let j=0;j<sides;j++){
       const a=j*tau/sides,y=sin(a),x=cos(a);
       const c=y>.87?back.clone():y>.42?side.clone().lerp(back,.22):y>.12?side.clone():
         y>-.12?flash.clone():y>-.56?line.clone():belly.clone();
       if(kind===1&&(i===3||i===5||i===7||i===10)&&y>-.58)c.lerp(dark,.79);
       if(kind===2&&((i===4&&y>.1)||(i===7&&y<.85&&y>-.75)))c.lerp(belly,.85);
       if(i===8&&y<.65&&y>-.71)c.multiplyScalar(.36);
       if(i===9&&y<.7&&y>-.5)c.lerp(spark,.56);
       if(i===12)c.lerp(tip,.38);
       if(i===13)c.lerp(dark,.8);
       ring(x*width*r,height*r*y+.009*r,z,sides,i,j,a,c);
     }
   }
   const l=kind===2?.147:.184;
   for(const s of [-1,1]){
     fan([0,0,-.30],[[0,s*.028,-.265],[0,s*l*.76,-.465],[0,s*l,-.567],
       [0,s*l*.64,-.526],[0,s*l*.22,-.447],[0,0,-.428]],1,fin,tip);
     fan([s*.077,.004,.21],[[s*.076,-.012,.17],[s*.158,-.061,.039],
       [s*.173,-.039,.05],[s*.144,-.009,.084],[s*.087,.017,.198]],2,fin,flash);
     fan([s*.03,-height*.78,.052],[[s*.036,-height*.68,.11],[s*.068,-height*1.39,-.092],
       [s*.05,-height*1.07,-.069],[s*.05,-height*.66,-.013]],2,fin,tip);
     eye(s,width*.793,.021,.31,.034);
   }
   fan([0,height*.81,.025],[[0,height*.77,.168],[0,height*1.58,.06],
     [0,height*1.21,-.077],[0,height*1.02,-.155],[0,height*.36,-.205]],3,side,fin);
   fan([0,-.05,-.102],[[0,-height*.7,-.04],[0,-height*1.02,-.134],[0,-height*.62,-.211],[0,-.02,-.26]],3,fin,tip);
   return finish();
 }
 const lists=[[],[],[]];
 const F=sin(.89),G=-cos(.89);
 // Patrols close to the landing run across both sides of the sightline.
 // "along" and "across" are in metres relative to the centre of the boat.
 function school(kind,n,along,across,radius,breadth,phase,speed,size,turn=0){
   const x=43+F*along-G*across,z=-10+G*along+F*across;
   const u=-G*cos(turn)+F*sin(turn),v=F*cos(turn)+G*sin(turn);
   for(let j=0;j<n;j++){
     const lane=j%3-1,offset=(Math.floor(j/3)*1.47+(j%3)*.36+rand(-.23,.21))*size;
     const d=rand(-.14,.14)+lane*size*1.13;
     lists[kind].push({x,z,u,v,a:radius+d,b:breadth+d,
       phase:phase-Math.sign(speed)*offset/radius,rate:speed/radius,
       lag:offset*.56,size:size*(j===0?1.14:rand(.69,1.04)),seed:rand(0,tau),
       depth:rand(.177,.363),leader:j===0,duck:0,px:0,pz:0,evadeX:0,evadeZ:0,dive:0});
   }
 }
 school(0,14,3.86,-.46,4.1,1.31,.53,.88,.435);
 school(1,11,4.47,.7,4.18,1.41,3.98,.87,.49);
 school(2,7,4.07,.02,4.19,1.48,5.21,-.77,.59,.09);
 school(0,12,7.03,-.58,4.33,1.17,2,-1.02,.346,-.19);
 school(1,9,7.47,2.26,3.85,1.31,1.25,.75,.41,.84);
 // Other channels and the sandbar support their own groups.
 school(0,14,-8.8,-15.75,4.65,.77,1,-.99,.39,.81);
 school(1,12,-1.8,-9.9,3.1,1.98,-2,.74,.43,1.27);
 school(2,8,3.21,-9.51,3.25,1.41,.53,.65,.51,.57);
 school(0,11,-3.8,1.25,2.92,1.21,-2.14,.89,.36,.72);
 school(1,10,8.67,5.96,2.2,1.56,3.75,-.87,.424,-.94);
 const batches=lists.map((list,kind)=>{
   const g=fry(kind);
   const motion=new T.InstancedBufferAttribute(new Float32Array(list.length*4),4);
   motion.setUsage(T.DynamicDrawUsage);g.setAttribute('stroke',motion);
   const fish=new T.InstancedMesh(g,mat,list.length);
   fish.name=['白銀の小魚','翡翠色の群れ','黄金の群れ'][kind];fish.frustumCulled=false;
   fish.instanceMatrix.setUsage(T.DynamicDrawUsage);
   fish.castShadow=true;fish.customDepthMaterial=depth;
   group.add(fish);
   return {fish,list,motion};
 });
 const pose=new T.Object3D(),nearby=[];
 pose.rotation.order='YXZ';
 let previous=-10,nextRise=0;
 function update(t,dt,boat,night,quality,activeFloat){
   group.visible=!!boat&&boat.x>8&&boat.z> -44;
   if(!group.visible)return;
   const reset=t<previous||t-previous>.9;
   previous=t;
   if(reset)nextRise=t+3.8;
   const mix=reset?1:1-exp(-7*dt),yaw=boat.heading||0;
   const lead=min(1,max(-.76,(boat.speed||0)*.32)),wakeX=boat.x+sin(yaw)*lead,wakeZ=boat.z-cos(yaw)*lead;
   nearby.length=0;
   for(const {fish,list,motion} of batches){
     let i=0;
     for(const f of list){
       // A pressure pulse reaches the front first. Followers contract into
       // the leader's wake on a surge and fan back out between strokes.
       const sync=t*1.34+f.x*.43-f.lag,pulse=cos(sync);
       const clock=t+.211*sin(sync)+.043*sin(2*sync)+.063*sin(.81*t+f.seed);
       const angle=clock*f.rate+f.phase,a=sin(angle),b=cos(angle);
       const wave=.061*sin(t*1.21+f.seed)+.084*pulse;
       const x=f.x+f.u*f.a*a-f.v*(f.b+wave)*b,z=f.z+f.v*f.a*a+f.u*(f.b+wave)*b;
       let dx=x-wakeX,dz=z-wakeZ,d=hypot(dx,dz);
       if(d>(quality?17:31)||quality&&!f.leader&&f.seed<1.56){f.fresh=true;continue;}
       const fresh=f.fresh||reset;f.fresh=false;
       const alert=clamp(1-d/2.44),push=alert*1.89/max(.07,d);
       let ex=dx*push,ez=dz*push;
       if(activeFloat){
         const fx=x-activeFloat.x,fz=z-activeFloat.z,fd=hypot(fx,fz);
         if(fd<1.52){
           // Deflect the path to one side of the float, keeping the same
           // side throughout a pass instead of flipping at closest approach.
           const rx=activeFloat.x-f.x,rz=activeFloat.z-f.z;
           const outside=hypot((rx*f.u+rz*f.v)/f.a,(rz*f.u-rx*f.v)/f.b)>1;
           const influence=clamp((1.52-fd)/1.33);
           const force=(outside?-.74:.74)*influence*influence*(3-2*influence);
           ex+=force*(f.u*a-f.v*b);ez+=force*(f.v*a+f.u*b);
         }
       }
       f.evadeX+=(ex-f.evadeX)*(fresh?1:mix);f.evadeZ+=(ez-f.evadeZ)*(fresh?1:mix);
       f.dive+=(alert-f.dive)*(fresh?1:mix);
       const px=x+f.evadeX,pz=z+f.evadeZ;
       const sx=(f.u*f.a*b+f.v*f.b*a)*f.rate,sz=(f.v*f.a*b-f.u*f.b*a)*f.rate;
       const vx=fresh||dt<.0001?sx:(px-f.px)/dt,vz=fresh||dt<.0001?sz:(pz-f.pz)/dt;
       f.px=px;f.pz=pz;
       const bed=world.ground(px,pz),room=clamp((-bed-.17)*4);
       if(room<.14)continue;
       const size=f.size*room;
       // At a crossing, one fish slips below its neighbour rather than
       // reversing course. Rank by resting depth so neither swaps sides.
       if(fresh)f.duck=0;
       if(d<11){
         f.aheadX=px+vx*.167;f.aheadZ=pz+vz*.167;f.offset=0;
         for(let k=0;k<nearby.length;k++){
           const g=nearby[k],u=f.aheadX-g.aheadX;
           if(Math.abs(u)>.95)continue;
           const v=f.aheadZ-g.aheadZ,r=(f.size+g.size)*.64;
           const close=1-(u*u+v*v)/(r*r);
           if(close<=0)continue;
           const gap=close*close*r;
           const deeper=f.depth>g.depth?f:g,upper=deeper===g?f:g;
           deeper.offset=max(deeper.offset,.32*gap);
           if(upper.offset<=0)upper.offset=min(upper.offset,-.075*gap);
         }
         nearby.push(f);
       }else f.duck*=1-mix;
       const beat=t*(9.76+f.seed*.34)+f.seed+1.57*sin(sync)+.35*sin(2*sync)+.84*f.dive;
       const y=max(bed+size*.244+.024,min(-size*.293-.012,-f.depth-.58*f.dive-f.duck+.033*sin(t*1.83+f.seed)-.026*pulse));
       const speed=hypot(vx,vz),course=atan2(vx,vz);
       if(fresh||f.yaw==null){f.yaw=course;f.height=y;f.pitch=0;f.turn=0;}
       const delta=atan2(sin(course-f.yaw),cos(course-f.yaw));
       f.yaw+=delta*mix;
       // Bank toward the turn and hinge the paired fins asymmetrically.
       f.turn+=(max(-1,min(1,delta*2.67))-f.turn)*mix;
       const incline=atan2(f.height-y,max(.001,dt*max(.23,speed)));
       f.height=y;f.pitch+=(max(-.24,min(.24,incline))-f.pitch)*mix;
       pose.position.set(px,y,pz);
       pose.rotation.set(f.pitch,f.yaw+.016*sin(beat),-.29*f.turn+.06*cos(beat*.5));
       pose.scale.setScalar(size);pose.updateMatrix();
       fish.setMatrixAt(i,pose.matrix);
       motion.setXYZW(i++,beat,.69+.35*min(1.35,speed)+.23*f.dive,0,f.turn);
       if(t>=nextRise&&f.leader&&d<10&&y>-.205&&(!activeFloat||hypot(activeFloat.x-px,activeFloat.z-pz)>2.4)){
         post.ripple(px,pz,t,.175);nextRise=t+4.1+.72*f.seed;
         life?.waterContact('ripple.wav',px,pz);
       }
     }
     fish.count=i;fish.visible=i>0;
     fish.instanceMatrix.needsUpdate=motion.needsUpdate=true;
   }
   for(const f of nearby)f.duck+=(f.offset-f.duck)*mix;
 }
 return {update,group};
};
