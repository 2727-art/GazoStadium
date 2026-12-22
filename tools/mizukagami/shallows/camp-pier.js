'use strict';
// World metres. The mouth of the gangway is local (0,.53,0). A single
// landing travels between destinations and shares the meal's hearth models.
window.createCampPier=function(scene,kit){
 const T=THREE,{PI,sin,cos}=Math,rnd=kit.rng(4471);
 const root=new T.Group(),lamps=[],fireScale=.022;
 root.name='ふたりの焚き火・水上桟橋';root.visible=false;scene.add(root);
 let decor,props,fire,firelight,paper,spill;
 const breeze=new T.Vector2(),spot=new T.Vector3(),glow=new T.Vector4();
 function build(){
   const put=(parent,o,x=0,y=0,z=0)=>{parent.add(o);o.position.set(x,y,z);return o;};
   const deck=put(root,new T.Group(),0,.53),timber=put(deck,new T.Group());
   const mesh=(g,m,x,y,z)=>put(timber,new T.Mesh(g,m),x,y,z);
   const cube=new T.BoxGeometry(),bead=new T.SphereGeometry(1,7,4),pin=new T.ConeGeometry(.014,.009,8),plane=new T.PlaneGeometry();
   const box=(m,x,y,z,w,h,d)=>{const o=mesh(cube,m,x,y,z);o.scale.set(w,h,d);return o;};
   const ball=(m,x,y,z,w,h,d)=>{const o=mesh(bead,m,x,y,z);o.scale.set(w,h,d);return o;};
   const mat=(color,metalness=0)=>new T.MeshStandardMaterial({color,metalness,roughness:metalness>.2 ? .42 : .81});
   const golden=mat(0xf8b952,.48),bronze=mat(0xba7839,.36),iron=mat(0x183337,.33),cord=mat(0xd89151);
   const cedar=kit.wood(0xbf7948),heart=kit.wood(0xa45932),post=kit.wood(0x653423),trim=kit.wood(0x411e1a);
   const shade=new T.MeshBasicMaterial({map:kit.halo,color:0x230d04,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
   function shadow(parent,x,z,w,d,h=.09){
     const o=put(parent,new T.Mesh(plane,shade.clone()),x,h,z);
     o.rotation.x=-PI/2;o.scale.set(w,d,1);return o;
   }
   // Continuous dark seams, brass pins, and rails under the board ends.
   function planks(z0,z1,w,n){
     const d=(z0-z1)/n;
     box(trim,0,-.118,(z0+z1)/2,w-.04,.048,z0-z1);
     for(let j=0;j<n;j++){
       const z=z0-(j+.5)*d;
       box(rnd()<.27?heart:cedar,0,-.049,z,w,.098,d-.006);
       for(const sign of [-1,1])for(const k of [-1,1]){
         mesh(pin,bronze,sign*(w/2-.119),.0005,z+k*.053);
       }
     }
     for(const s of [-1,1]){
       const x=s*(w/2-.135);
       box(post,x,-.224,(z0+z1)/2,.16,.185,z0-z1);
       box(heart,s*(w/2-.038),.018,(z0+z1)/2,.077,.072,z0-z1);
     }
   }
   planks(0,-4.35,2.05,20);planks(-4.35,-8.25,4.76,18);
   paper=new T.MeshStandardMaterial({color:0xffe59a,emissive:0xffae41});
   function lantern(x,y,z){
     box(paper,x,y+.172,z,.186,.278,.186);
     for(const a of [-1,1])for(const b of [-1,1])
       box(trim,x+.096*a,y+.17,z+.096*b,.016,.286,.016);
     for(const h of [.015,.317])box(iron,x,y+h,z,.263,.036,.263);
     for(const h of [.044,.079,.262,.292])box(golden,x,y+h,z,.206,.009,.206);
     for(const a of [-1,1])for(const b of [-1,1])for(const d of [-1,1]){
       box(post,x+a*.034,y+.17+d*.034,z+.103*b,.102,.009,.008).rotation.z=-d*a*PI/4;
       box(post,x+.103*b,y+.17+d*.034,z+a*.034,.008,.009,.102).rotation.x=d*a*PI/4;
     }
     mesh(new T.ConeGeometry(.21,.115,4),iron,x,y+.39,z).rotation.y=PI/4;
     ball(golden,x,y+.451,z,.026,.028,.026);
     lamps.push(put(deck,kit.glow(0xffab3c,1.07),x,y+.18,z+.108));
   }
   function bollard(x,z,h,lamp){
     box(post,x,(h-1.04)/2,z,.145,h+1.04,.145);
     for(const dy of [-.375,-.345,-.18,-.13,-.105,-.071,-.012])
       box(dy===-.071?cord:bronze,x,h+dy,z,.157,.018,.157);
     box(iron,x,h,z,.19,.052,.19);
     box(golden,x,h+.029,z,.185,.009,.185);
     if(lamp)lantern(x,h+.034,z);
     else ball(bronze,x,h+.058,z,.038,.05,.038);
   }
   function rail(x,z,u,v,h){
     const wire=new T.CatmullRomCurve3([new T.Vector3(x,h,z),
       new T.Vector3((x+u)/2,h-.124,(z+v)/2),new T.Vector3(u,h,v)]);
     mesh(new T.TubeGeometry(wire,14,.018,7,false),cord);
   }
   // The approach remains clear. Keep the far cord low so the kitten
   // and the fire are silhouetted against the water rather than a rail.
   for(const sign of [-1,1]){
     for(const [x,h,zs] of [[sign*.96,.48,[-.14,-2.23,-4.38]],[sign*2.29,.53,[-4.45,-6.31,-8.16]]]){
       zs.forEach((z,i)=>{
         bollard(x,z,h,x*x>2?i!==1:i===1);
         if(i)rail(x,z,x,zs[i-1],h-.12);
       });
     }
     rail(sign*.96,-4.38,sign*2.29,-4.45,.37);
     bollard(sign*1.14,-8.16,.28,false);
     rail(sign*2.29,-8.16,sign*1.14,-8.16,.21);
   }
   rail(-1.14,-8.16,1.14,-8.16,.21);
   // Pool the six small lights on the decking without adding six per-pixel
   // light sources to the lake. The hearth itself lights the walking party.
   const wash=kit.paint(256,448,(c,w,h)=>{
     const unit=w/4.76,depth=h/8.25;
     c.globalCompositeOperation='lighter';
     for(const lamp of lamps){
       const x=w/2+lamp.position.x*unit,y=-(lamp.position.z-.108)*depth;
       const g=c.createRadialGradient(x,y,0,x,y,unit*1.24);
       g.addColorStop(0,'#ffaf5f');g.addColorStop(.46,'#7e380b');g.addColorStop(1,'#000');
       c.save();c.beginPath();
       if(y<4.35*depth)c.rect(w/2-unit,0,2*unit,h);
       else c.rect(0,4.35*depth,w,h);
       c.clip();c.fillStyle=g;c.fillRect(0,y-1.24*unit,w,2.48*unit);c.restore();
     }
   });
   wash.flipY=false;
   wash.wrapS=wash.wrapT=T.ClampToEdgeWrapping;
   spill=new T.MeshBasicMaterial({map:wash,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
   const pools=put(deck,new T.Mesh(plane,spill),0,.004,-4.125);
   pools.rotation.x=-PI/2;pools.scale.set(4.76,8.25,1);
   // Flower boxes along the two return rails.
   const leaf=mat(0x528431),fern=mat(0x739837),petals=[mat(0xff7471),mat(0xffd780),mat(0xffefce)];
   for(const sign of [-1,1]){
     const x=sign*1.63;
     box(heart,x,.14,-4.68,.96,.26,.32);
     for(const y of [.057,.238])box(bronze,x,y,-4.68,.98,.027,.342);
     for(let i=0;i<19;i++){
       const a=x+.85*(rnd()-.5),b=-4.68+.237*(rnd()-.5),y=.352+.174*rnd();
       ball(i%2?leaf:fern,a,.307,b,.038,.121,.048).rotation.z=sign*(1.87*rnd()-.93);
       box(leaf,a,(y+.256)/2,b,.012,y-.254,.012);
       const m=petals[i%3];
       for(let k=0;k<5;k++){
         const j=2*PI*k/5;
         ball(m,a+.034*cos(j),y+.027*sin(j),b-.025*sin(j),.031,.027,.023);
       }
       ball(golden,a,y+.015,b+.016,.023,.023,.023);
     }
   }
   // Brass lip around a fireproof base.
   mesh(new T.CylinderGeometry(.557,.54,.024,64),iron,.64,.013,-6.9);
   mesh(new T.TorusGeometry(.538,.012,6,64),bronze,.64,.025,-6.9).rotation.x=PI/2;
   kit.batch(timber);
   shadow(deck,.64,-6.9,1.72,1.72,.005);shadow(deck,-.66,-6.86,1.02,.95,.005);
   const seat=put(deck,new T.Group(),-.66,0,-6.86);
   props=put(deck,new T.Group(),0,0,-6.96);
   props.scale.setScalar(.033);seat.scale.setScalar(.016);seat.rotation.y=.21;
   decor=createCampDecor(kit,props,seat,{},shadow);
   fire=createCampFire(kit);
   put(deck,fire.root,.64,.028,-6.9);fire.root.scale.setScalar(fireScale);
   // Point-light range and power are world values, independent of root scale.
   firelight=fire.light;
   firelight.distance=136*fireScale;
 }
 function show(site){
   if(!fire)build();
   root.position.set(site.dock.x,0,site.dock.z);root.rotation.y=-site.dock.heading;
   root.visible=true;decor.place(site.layout);
   // Leave the walk-in aisle and both actors' paths open.
   for(const o of props.children)if(o.visible){
     o.position.x=46*Math.sign(o.position.x);
     o.position.z=o.position.z>16?24:-9;
   }
   fire.weather(site);update(0,0,true);
 }
 function update(t,night,light){
   if(!root.visible||!fire)return;
   const wind=scene.userData.lakeWind,a=root.rotation.y;
   breeze.set(wind.x*cos(a)-wind.y*sin(a),wind.x*sin(a)+wind.y*cos(a));
   decor.update(t,night);fire.update(t,0,1,light,undefined,breeze);
   firelight.getWorldPosition(spot);
   scene.userData.pierGlow=glow.set(spot.x,spot.y,spot.z,firelight.intensity/1770);
   firelight.intensity*=fireScale*fireScale;
   paper.emissiveIntensity=.81+.92*night+.056*sin(14*t);
   spill.opacity=(.07+.36*night)*(.96+.034*sin(11*t));
   for(let i=0;i<lamps.length;i++)
     lamps[i].material.opacity=.32+.53*night+.043*sin(t*7+i);
 }
 function hide(){root.visible=false;scene.userData.pierGlow=null;}
 return {show,update,hide,root};
};
