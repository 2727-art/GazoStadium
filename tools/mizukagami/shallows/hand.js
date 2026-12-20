'use strict';
// Open left hand in millimetres. +Y is the back of the hand and +Z is the
// thumb side. The contact point of the middle finger stays at the origin.
window.createStrokingHand=function(kit,extended=false){
 const T=THREE,{PI,sin,cos,abs,pow,min,max,exp}=Math;
 const root=new T.Group(),hand=new T.Group(),tau=2*PI;
 root.name='撫でる左手';root.add(hand);hand.scale.setScalar(.001);
 const material=(roughness,metalness=0,map=null)=>new T.MeshStandardMaterial({
   roughness,metalness,vertexColors:true,map,bumpMap:map,bumpScale:.00019
 });
 const hide=material(.73),alloy=material(.37,.51);
 const saddle=0x80472e,grain=0x663323,edge=0xa5663a,rim=0x422126;
 const ochre=0xe7ac5f,brass=0xffcf75,sea=0x206d72,ink=0x113537;
 const peach=0xffc18b,blush=0xf99f76;
 const sq=x=>x*x, power=(x,e)=>Math.sign(x)*pow(abs(x),e);
 function add(geo,m){
   const part=new T.Mesh(geo,m);hand.add(part);return part;
 }
 // Profiles give axial position, dorsal height, half-width and thickness.
 // A partial, convex sweep lays each nail on its own finger.
 function loft(rows,axis,{n=20,e=1,mat=hide,nail=false,warp}={}){
   const pos=[],colors=[],idx=[],uv=[];
   for(let j=0;j<rows.length;j++){
     const [x,h,w,d,hex,span,angle]=rows[j];
     const tint=new T.Color(hex);
     for(let i=0;i<=n;i++){
       const u=i/n,v=(x-rows[0][0])/(rows[rows.length-1][0]-rows[0][0]);
       const a=nail?angle+(2*u-1)*span:tau*(u-.5);
       const p=[x,h+d*power(cos(a),e),axis(x)+w*power(sin(a),e)];
       const c=tint.clone().multiplyScalar(.83+.17*cos(a));
       if(warp)warp(p,c,a,x,v);
       pos.push(...p);colors.push(c.r,c.g,c.b);uv.push(u,v);
       const k=j*(n+1)+i;
       if(i<n&&j)idx.push(k-n-1,k-n,k,k,k-n,k+1);
     }
   }
   const g=new T.BufferGeometry();
   g.setIndex(idx);
   for(const [key,data,d] of [['position',pos,3],['color',colors,3],['uv',uv,2]])
     g.setAttribute(key,new T.Float32BufferAttribute(data,d));
   g.computeVertexNormals();add(g,mat);
 }
 function tint(g,hex,m){
   const c=new T.Color(hex),rgb=[];
   for(let i=0;i<g.attributes.position.count;i++)rgb.push(c.r,c.g,c.b);
   g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));add(g,m);
 }
 function cord(hex,r,points,n=10,m=hide){
   const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
   tint(new T.TubeGeometry(path,n,r,5),hex,m);
 }
 const centre=()=>-7;
 // Plain weave, a pair of gold threads and a repeat of the sun on the cape.
 const weave=kit.paint(512,256,(c,w,h)=>{
   c.fillStyle='#216568';c.fillRect(0,0,w,h);
   c.lineJoin='round';
   for(const y of [24,204]){
     c.fillStyle='#0e3b46';c.fillRect(0,y-15,w,30);
     for(const [d,s] of [[-12,3],[-5,5],[6,2]]){
       c.fillStyle=d===6?'#70bfb0':'#ffd78b';c.fillRect(0,y+d,w,s);
     }
   }
   for(let j=0;j<8;j++){
     c.save();c.translate(j*64,114);
     c.strokeStyle='#ebb366';c.fillStyle='#fea95b';c.lineWidth=3;
     c.beginPath();c.moveTo(-32,-55);c.lineTo(0,-12);c.lineTo(32,-55);
     c.moveTo(-32,55);c.lineTo(0,12);c.lineTo(32,55);c.stroke();
     c.beginPath();c.arc(0,0,9,0,tau);c.stroke();c.rotate(PI/4);c.fillRect(-4,-4,8,8);
     for(let k=0;k<4;k++){c.rotate(PI/2);c.fillStyle='#a5dcc1';c.fillRect(-2,15,4,14);}
     c.restore();
   }
   const random=kit.rng(4831);
   for(let j=0;j<h;j+=2)for(let i=j%4;i<w;i+=4){
     c.fillStyle=random()<.5?'#082b3350':'#fff6b929';c.fillRect(i,j,2,2);
   }
 });
 function fold(p,c,a,x){
   const k=sin(5*a+.03*x)+.48*cos(11*a-.012*x)+1.2*sin(.164*x+2.7*sin(2*a));
   const r=(1+.022*k);
   p[1]=18+(p[1]-18)*r;p[2]=-7+(p[2]+7)*r;
   c.multiplyScalar(.94+.09*k);
 }
 // The resting camera can see farther down the arm than the fishing camera.
 const sleeve=extended?[[-1540,19,83,77,ink],[-870,19,75,71,sea]]:[];
 loft([...sleeve,[-635,19,73,69,extended?sea:ink],[-520,20,71,67,sea],[-408,18,69,65,sea],
       [-373,18,65,61,sea],[-355,18,70,63,sea],[-346,18,70,63,sea],
       [-341,18,64,57,ink],[-336,18,63,55,sea],[-326,18,68,62,sea],
       [-315,18,66,61,sea],[-299,18,64,58,sea],[-280,18,65,58,sea],
       [-270,18,66,59,sea],[-259,18,59,52,sea],[-250,18,61,52,sea],
       [-243,18,60,51,sea],[-236,18,54,48,ink],[-232,18,46,36,ink]],centre,{n:40,warp:fold});
 const trim=[[-323,18,69,64],[-319,18,70,65],[-305,18,68,62],[-285,18,68,62],
             [-270,18,69,62],[-265,18,68,61],[-262,18,62,56]];
 loft(trim.map(row=>[...row,0xffffff]),centre,{n:40,warp:fold,mat:material(.91,0,weave)});
 // Bracer, rolled edges, binding and the gold wrist band.
 loft([[-240,18,43,36,rim],[-237,18,55,47,edge],[-234,18,56,47,grain],
       [-228,18,55,46,saddle],[-226,18,54,45,rim],[-224,18,53,44,edge],
       [-204,17,49,40,grain],[-197,17,46,38,saddle],[-188,17,46,35,rim],
       [-184,17,44,33,edge],[-180,17,42,31,saddle],[-179,17,32,22,rim]],centre,{n:30});
 loft([[-201,17,48,39,edge],[-199,17,50,40,brass],[-196,17,49,39,ochre],
       [-190,17,48,37,ochre],[-188,17,48,37,brass],[-187,17,44,34,edge]],centre,{n:30,mat:alloy});
 // A small gilt clasp fastens the guard above the thumb.
 for(const [r,h,hex,m] of [[10,0,grain,hide],[8.6,1,ochre,alloy],[6,2.5,rim,hide],[4.8,3.6,sea,hide]]){
   const g=new T.SphereGeometry(r,12,8).scale(1,.36,1);
   g.rotateX(.81).translate(-213,42+h*.69,33+h*.72);tint(g,hex,m);
 }
 tint(new T.TorusGeometry(5.7,.81,5,20).rotateX(-.76).translate(-213,44.8,35.9),brass,alloy);
 // Soft leather, pinched at the wrist with raised seams across the back.
 loft([[-193,16,36,25,grain],[-178,16,35,23,saddle],[-173,16,34,22,grain],
       [-168,16,33,20,edge],[-159,16,33,19,saddle],[-154,16,33,18,grain],
       [-149,16,34,19,saddle],[-133,15,37,20,saddle],[-116,15,39,20,saddle],
       [-99,15,40,18,saddle],[-88,15,40,16,grain],[-81,15,39,14,saddle],
       [-78,15,38,9,grain],[-76,15,32,5,rim],[-75,15,1,1,rim]],centre,{
   e:.76,n:36,warp(p,c,a,x){
     const z=p[2],bulge=exp(-sq((x+88)/17))*(1.9*cos((z-1)*.33)-.05*abs(z));
     p[1]+=max(0,cos(a))*bulge;
     c.multiplyScalar(.96+bulge*.095+.06*sin(.77*x+sin(a*9)));
   }
 });
 for(const side of [-1,1]){
   const points=[[-165,32,side*17-7],[-148,31.4,side*21-7],[-122,32.3,side*25-7],[-100,30,side*26-7]];
   cord(grain,1.65,points);
   cord(edge,.74,points.map(([x,y,z])=>[x,y+1.16,z]));
 }
 for(const z of [-10,10]){
   cord(grain,.9,[[-135,34,-7],[-116,34.9,z*.45-7],[-105,33.6,z*.76-7],[-93,30,z-7]]);
 }
 // Distinct knuckles, webbing, joint folds and padded fingertips. The
 // fingers flare very slightly when extended. The thumb nail faces out.
 function finger(tip,start,z,spread,r,thumb=false){
   const axis=x=>z+spread*(x-start)/(tip-start)-(thumb?10*exp(-sq((x-start)/19)):0);
   const h=thumb?9:7.45+(9-r)*.69;
   const l=(tip-start)/88;
   const row=(dx,y,w,d,c)=>[tip+dx*l,h+y,r*w,r*d,c];
   const tilt=thumb?1.26:.008*z;
   const rows=[row(-70,6,.95,.94,grain),row(-56,5,.96,.94,0xc4704b),
     row(-47,4.8,.94,.95,peach),row(-42,4.3,1,1,blush),row(-38,4,.99,.98,blush),
     row(-34,3,.95,.91,peach),row(-27,2,.86,.89,peach),row(-22,1.5,.89,.89,blush),
     row(-19,1.1,.87,.86,blush),row(-16,.72,.84,.83,peach),
     row(-12,.2,.86,.85,peach),row(-8,0,.86,.83,peach),
     row(-5,-.25,.78,.75,blush),row(-2,-.73,.59,.55,blush),
     row(-.5,-1,.31,.29,blush),row(0,-1,.02,.02,blush)];
   loft(rows,axis,{n:16,e:.89});
   const nails=rows.slice(9,14).map(([x,y,w,d],i)=>
     [x,y,w+.24,d+.24,[0xd57e65,0xffb999,0xffb698,0xffd2aa,0xffebc6][i],[.31,.7,.74,.67,.5][i],tilt]);
   loft(nails,axis,{n:9,e:.89,nail:true});
   loft([[start,15,thumb?14:r*1.17,thumb?13:r*1.18,saddle],
     row(-82,6,thumb?1.54:1.16,thumb?1.39:1.17,saddle),
     row(-75,6,thumb?1.48:1.16,thumb?1.35:1.16,saddle),
     row(-66,6,1.16,1.1,saddle),row(-60,5.6,1.09,1.03,grain),
     row(-57,5.2,1.1,1.06,edge),row(-54,5.1,1.14,1.09,saddle),
     row(-52,5,1.1,1.05,rim),row(-51.5,5,.92,.91,rim)],axis,{n:16,e:.87});
 }
 finger(-20,-98,-35,-9,7.45);
 finger(2,-92,-17,-5,8.52);
 finger(8,-88,1,0,9);
 finger(-2,-90,20,9,9);
 finger(-53,-143,19,39,11,true);
 kit.batch(hand);
 // Bend the two distal joints with a continuous arc. Each precomputed
 // target also lifts the wrist so stroking never displaces the contact pad.
 const angle=.55,r=46/angle;
 for(const mesh of hand.children){
   lakeTailor.coat(mesh.material,mesh.material.map?'cloth':'skin');
   const g=mesh.geometry,p=g.attributes.position,n=g.attributes.normal;
   const cp=p.clone(),cn=n.clone();
   for(let i=0;i<p.count;i++){
     const x=p.getX(i),y=p.getY(i),a=max(0,angle+x/r);
     cp.setXYZ(i,min(0,x+46)+r*(sin(a)-sin(angle))+y*sin(a),
       r*(cos(a)-cos(angle))+y*cos(a),p.getZ(i));
     cn.setXYZ(i,n.getX(i)*cos(a)+n.getY(i)*sin(a),n.getY(i)*cos(a)-n.getX(i)*sin(a),n.getZ(i));
   }
   g.morphAttributes.position=[cp];g.morphAttributes.normal=[cn];
   mesh.updateMorphTargets();mesh.castShadow=mesh.receiveShadow=false;
 }
 function pose(curl=0){
   for(const mesh of hand.children)mesh.morphTargetInfluences[0]=min(1,max(0,curl));
 }
 return {root,pose};
};
