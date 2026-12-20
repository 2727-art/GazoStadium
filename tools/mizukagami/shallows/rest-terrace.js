'use strict';
// A folding cedar deck. The seats always share the plane at local y=0.
// Only the four adjustable shoes and the boat's pontoons reach below it.
window.createRestTerrace=function(kit){
 const T=THREE,{PI,sin,cos,min,max}=Math,signs=[-1,1],rand=kit.rng(86149);
 const root=new T.Group(),top=new T.Group(),legs=new T.Group(),floats=new T.Group();
 root.name='いつもの場所　・　折り畳みの縁台';root.add(top,legs,floats);
 const cube=new T.BoxGeometry(),disk=new T.CylinderGeometry(1,1,1,10);
 const metal=(color,metalness=.43)=>new T.MeshStandardMaterial({color,roughness:.39,metalness});
 const gilt=metal(0xf1c371),bronze=metal(0xae682f),ink=metal(0x183238,.1);
 const jade=metal(0x1a6262,.22),hemp=metal(0xd3a461,0);
 const jewel=new T.MeshStandardMaterial({color:0xf0ce85,emissive:0xffa045,emissiveIntensity:.14,roughness:.27});
 const dark=kit.wood(0x4c271b),walnut=kit.wood(0x854423),sill=kit.wood(0x9e542a);
 const cedar=[0xd89759,0xd38745,0xc68143,0xe49c53,0xd68b4c].map(color=>{
   const wood=kit.wood(color);wood.vertexColors=true;return wood;
 });
 function mesh(g,geo,m,x,y,z,w=1,h=1,d=1){
   const o=new T.Mesh(geo,m);
   o.position.set(x,y,z);o.scale.set(w,h,d);g.add(o);return o;
 }
 const box=(g,...a)=>mesh(g,cube,...a);
 const stud=(g,m,x,y,z,r,h)=>mesh(g,disk,m,x,y,z,r,h,r);
 // The little bevels catch the low sun. Each sawn board has its own
 // continuous grain around the arris, including the dark edge of a joint.
 function plank(z,d,i){
   const g=new T.BufferGeometry(),pos=[],uv=[],shades=[],index=[];
   const u=rand(),v=rand(),edge=d*.5-.0016;
   const section=[[-edge,-.044],[-edge,-.004],[.004-edge,0],[edge-.004,0],[edge,-.004],[edge,-.044]];
   for(let k=1;k<section.length;k++){
     const n=pos.length/3;
     for(const j of [k-1,k]){
       const [a,h]=section[j];
       for(const x of [-1.102,1.102]){
         pos.push(x,h,a+z);
         const tone=h===0?1:h>-.01?.32:.18;
         shades.push(tone,tone,tone);
         uv.push(u+x*.66,v+(a+(k<3?h:-h))*1.39);
       }
     }
     index.push(n,n+2,n+1,n+1,n+2,n+3);
   }
   g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   g.setAttribute('color',new T.Float32BufferAttribute(shades,3));
   g.setIndex(index);g.computeVertexNormals();
   mesh(top,g,cedar[i%cedar.length],0,0,0);
   for(const s of signs){
     const x=1.075*s;
     stud(top,dark,x,.0002,z,.0087,.0006);
     stud(top,bronze,x,.0007,z,.0053,.0006);
   }
 }
 box(top,dark,0,-.051,0,2.335,.028,1.735);
 const step=1.602/12;
 for(let i=0;i<12;i++)plank((i-5.5)*step,step,i);
 for(const s of signs){
   box(top,sill,0,-.029,.8405*s,2.358,.058,.077);
   box(top,walnut,1.1405*s,-.029,0,.077,.058,1.604);
   box(top,walnut,0,-.082,.822*s,2.33,.05,.061);
   box(top,dark,1.119*s,-.082,0,.065,.05,1.585);
   // Narrow inlaid lines around the border, brass shoes at the corners.
   for(const [distance,width,m] of [[.046,.019,jade],[.059,.003,gilt],[.032,.003,gilt]]){
     box(top,m,0,.00033,(.88-distance)*s,2.18,.0008,width);
     box(top,m,(1.18-distance)*s,.00033,0,width,.0008,1.58);
   }
   box(top,ink,0,-.034,.879*s,2.132,.021,.002);
   box(top,jade,1.179*s,-.034,0,.002,.021,1.552);
   // A brass paw seal straddles the teal border on the front and back.
   const crest=s*.84;
   stud(top,gilt,0,.0011,crest,.033,.0015);
   stud(top,ink,0,.002,crest,.028,.001);
   stud(top,gilt,0,.0029,crest+.007*s,.011,.001);
   for(const u of [-1.5,-.5,.5,1.5]){
     stud(top,gilt,u*.0102,.0029,crest-(Math.abs(u)<1?.012:.005)*s,.004,.001);
   }
   for(const q of signs)box(top,gilt,q*.056,.001,crest,.010,.001,.010).rotation.y=PI/4;
   for(const k of signs){
     const x=1.131*s,z=.831*k;
     box(top,bronze,1.123*s,-.03,.876*k,.113,.061,.008);
     box(top,bronze,1.176*s,-.03,.824*k,.008,.061,.098);
     box(top,bronze,1.075*s,.0006,z,.18,.0019,.025);
     box(top,bronze,x,.0007,.769*k,.025,.0021,.204);
     box(top,gilt,x,.0012,z,.069,.0014,.069).rotation.y=PI/4;
     box(top,ink,x,.0021,z,.057,.001,.057).rotation.y=PI/4;
     stud(top,gilt,x,.003,z,.020,.0014);
     stud(top,jade,x,.004,z,.016,.0014);
     stud(top,jewel,x,.005,z,.008,.001);
     for(const a of [.060,.128]){
       stud(top,gilt,x-s*a,.0022,z,.005,.0015);
       stud(top,gilt,x,.0022,z-k*a,.005,.0015);
     }
     // Inset brass hinges either side of the folding seam.
     box(top,bronze,1.145*s,.0007,.042*k,.044,.0018,.074);
     stud(top,gilt,1.145*s,.002,.054*k,.006,.0014);
     stud(top,ink,1.145*s,.002,.03*k,.005,.0014);
     stud(top,k===s?gilt:bronze,1.145*s,.0004,.009*k,.004,.017).rotation.x=PI/2;
   }
   // Two knotted rope handles lie below the top, inside the outer rim.
   for(const side of signs){
     const x=.745*side;
     for(const a of signs){
       const anchor=x+.162*a;
       box(top,bronze,anchor,-.077,s*.854,.043,.056,.012);
       stud(top,gilt,anchor,-.067,s*.862,.012,.013).rotation.x=PI/2;
     }
     for(let j=0;j<2;j++){
       const points=[];
       for(let i=0;i<=48;i++){
         const u=i/48,twist=u*18*PI+j*PI;
         points.push(new T.Vector3(x+.324*(u-.5),-.067-.048*sin(PI*u)+.003*cos(twist),
           s*(.861+.009*sin(PI*u)+.003*sin(twist))));
       }
       const rope=new T.TubeGeometry(new T.CatmullRomCurve3(points),48,.0057,5,false);
       mesh(top,rope,j?hemp:bronze,0,0,0);
     }
   }
 }
 kit.batch(top);
 // Local coordinates of the four shoes. Build the metal ferrules and
 // timber spars once. Changing sites only changes the lengths of the legs.
 const drum=new T.CylinderGeometry(1,1,1,16);
 for(const x of [-.85,.85])for(const z of [-.602,.602]){
   box(legs,dark,x,-.072,z,.166,.044,.166);
   box(legs,walnut,x,-.30,z,.088,.47,.088);
   box(legs,bronze,x,-.104,z,.103,.026,.103);
   box(legs,ink,x,-.517,z,.123,.066,.123);
   box(legs,gilt,x,-.496,z,.125,.009,.125);
   const band=(m,a,r,width)=>mesh(floats,drum,m,x+a,0,z,r,width,r).rotation.z=PI/2;
   band(sill,0,.165,.541);
   for(const s of signs){
     band(dark,.258*s,.171,.023);
     band(bronze,.268*s,.174,.012);
     band(walnut,.271*s,.145,.007);
     band(ink,.171*s,.17,.054);
     band(gilt,.171*s,.172,.007);
     for(const a of [-1,1])band(hemp,(.086+.008*a)*s,.174,.013);
   }
 }
 // Refit the baked mesh from its original vertices, so repeated previews
 // of a place can't compound rounding errors or allocate new materials.
 function bake(group){
   kit.batch(group);
   return group.children.map(m=>{
     const pos=m.geometry.attributes.position;
     return {geo:m.geometry,pos,rest:pos.array.slice()};
   });
 }
 const beams=bake(legs),pontoons=bake(floats);
 const levels=[0,0,0,0];
 function fit(batches,afloat){
   for(const {geo,pos,rest} of batches){
     for(let i=0;i<rest.length;i+=3){
       const end=levels[(rest[i]>0?2:0)+(rest[i+2]>0?1:0)];
       const y=rest[i+1];
       pos.array[i+1]=afloat?y+end:y<-.45?y+end+.55:y;
     }
     pos.needsUpdate=true;
     geo.computeBoundingSphere();
   }
 }
 function place(surface){
   const floating=surface.kind==='boat';
   let i=0;
   for(const x of [-.85,.85])for(const z of [-.602,.602]){
     const floor=surface.height(x,z);
     levels[i++]=min(-.17,Number.isFinite(floor)?floor-.008:-.17);
   }
   floats.visible=floating;
   fit(beams,false);
   if(floating)fit(pontoons,true);
 }
 function update(t,night){
   jewel.emissiveIntensity=.14+max(0,night)*(1.6+.12*sin(t*1.8));
 }
 function dispose(){
   root.removeFromParent();
   root.traverse(o=>{
     if(!o.isMesh)return;
     o.geometry.dispose();o.material.dispose();
   });
 }
 floats.visible=false;
 return {root,place,update,dispose};
};
