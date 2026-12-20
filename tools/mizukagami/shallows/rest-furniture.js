'use strict';
// Portable pieces in lake metres. Each model faces +Z. Baked meshes can
// be shared by a second place, but the flicker, steam and sway are local.
window.createRestFurniture=function(kit){
 const T=THREE,{PI,cos,sin,pow,abs,max,min,sign}=Math,tau=PI*2;
 const names={bench:'青海波の長椅子',rug:'茜の織り敷物',basket:'籐の猫かご',lamp:'真鍮のランタン',
   tea:'湖畔の茶卓',flowers:'野花の花かご',book:'釣り人の手帳',yarn:'毛糸玉'};
 const cache=new Map(),axis=new T.Vector3(0,1,0);
 const cube=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,14,9),bead=new T.SphereGeometry(1,7,4);
 const cane=new T.CylinderGeometry(1,1,1,6),thread=new T.CylinderGeometry(1,1,1,4,1,true);
 const metal=new T.MeshStandardMaterial({color:0xf9c168,metalness:.47,roughness:.34});
 const bronze=new T.MeshStandardMaterial({color:0xae6837,metalness:.39,roughness:.45});
 const oak=kit.wood(0xc27a3c),nut=kit.wood(0x804128),bark=kit.wood(0x4a251c),red=kit.wood(0xa83825);
 const cream=0xffe3a6,jade=0x226265,linen=0xfff1cc;
 const colors=new Map();
 function mesh(g,geom,m,x=0,y=0,z=0,w=1,h=1,d=1){
   if(!m.isMaterial){
     if(!colors.has(m))colors.set(m,new T.MeshStandardMaterial({color:m,roughness:.74}));
     m=colors.get(m);
   }
   const o=new T.Mesh(geom,m);g.add(o);o.position.set(x,y,z);o.scale.set(w,h,d);return o;
 }
 function group(g,x,y,z,r=0){
   const o=new T.Group();g.add(o);o.position.set(x,y,z);o.rotation.y=r;return o;
 }
 const box=(g,...args)=>mesh(g,cube,...args);
 const oval=(g,m,x,y,z,w,h,d)=>mesh(g,max(w,h,d)<.011?bead:sphere,m,x,y,z,w,h,d);
 const cyl=(g,m,x,y,z,r,h,n=20)=>mesh(g,new T.CylinderGeometry(1,1,1,n),m,x,y,z,r,h,r);
 const lathe=(g,m,x,y,z,pts,n=24)=>mesh(g,new T.LatheGeometry(pts.map(a=>new T.Vector2(...a)),n),m,x,y,z);
 function ring(g,m,x,y,z,r,t,n=24){
   const o=mesh(g,new T.TorusGeometry(r,t,4,n),m,x,y,z);o.rotation.x=PI/2;return o;
 }
 function rod(g,m,a,b,r){
   const p=new T.Vector3(...a),v=new T.Vector3(...b).sub(p);
   p.addScaledVector(v,.5);
   const o=mesh(g,r<.005?thread:cane,m,p.x,p.y,p.z,r,v.length(),r);
   o.quaternion.setFromUnitVectors(axis,v.normalize());return o;
 }
 function strand(g,m,path,r,n,loop=false){
   const curve=new T.CatmullRomCurve3(path.map(v=>new T.Vector3(...v)),loop);
   return mesh(g,new T.TubeGeometry(curve,n,r,r<.011?4:5,loop),m);
 }
 const loop=(g,m,r,n,fn)=>strand(g,m,Array.from({length:n},(_,i)=>fn(tau*i/n)),r,n,true);
 // Goldwork on cotton. The selvedge and the motifs follow the bends
 // in the surface by using the rest coordinates as texture coordinates.
 function textile(style){
   const rug=style===1,indigo=style===2;
   const cloth=kit.paint(indigo?512:1024,rug?672:448,(c,w,h)=>{
     const rand=kit.rng(274+style);
     const base=rug?'#a43331':indigo?'#253859':'#135554',rim=rug?'#193e46':indigo?'#663d50':'#152f39';
     const sand='#f5c279',straw='#ffe6a4',leaf='#70b8a0';
     function mark(x,y,a,b,ink){
       c.beginPath();c.ellipse(x,y,a,b,0,0,tau);c.fillStyle=ink;c.fill();
     }
     function border(d,t,ink){
       c.strokeStyle=ink;c.lineWidth=t;c.strokeRect(d,d,w-2*d,h-2*d);
     }
     function blossom(x,y,r){
       c.save();c.translate(x,y);
       for(let i=0;i<8;i++){
         c.rotate(PI/4);mark(0,r*.57,r*.14,r*.415,i%2?sand:straw);
       }
       mark(0,0,r*.19,leaf);c.restore();
     }
     function jewel(x,y,r){
       c.save();c.translate(x,y);c.rotate(PI/4);
       c.fillStyle=sand;c.fillRect(-r,-r,2*r,2*r);
       c.fillStyle=base;c.fillRect(-r*.73,-r*.73,1.46*r,1.46*r);c.restore();
       blossom(x,y,.72*r);
     }
     c.fillStyle=base;c.fillRect(0,0,w,h);
     if(rug){
       // Small loom checks between two bands of eight-pointed rosettes.
       for(let y=0;y<h;y+=18)for(let x=0;x<w;x+=18){
         c.fillStyle=((x+y)%36)?'#ffb77322':'#48092733';
         c.fillRect(x,y,18,18);
       }
       for(let j=-3;j<=3;j++)for(let i=-5;i<=5;i++){
         const x=w/2+i*80,y=h/2+j*78;
         if((i+j)%2)blossom(x,y,13);else jewel(x,y,22);
       }
       for(const x of [159,w-159]){
         c.fillStyle='#722035';c.fillRect(x-25,0,50,h);
         for(const s of [-1,1]){
           c.fillStyle=sand;c.fillRect(x+s*21,0,3,h);
           c.fillStyle=leaf;c.fillRect(x+s*26,0,3,h);
         }
         for(let y=0;y<h;y+=40)jewel(x,y,12);
       }
     }else{
       const R=indigo?22:38;
       for(let j=0;j<h/(R*.78)+2;j++){
         for(let x=(j%2)*R;x<w+R;x+=R*2){
           const y=j*R*.78;
           c.beginPath();c.arc(x,y,R,PI,tau);c.fillStyle=base;c.fill();
           for(let i=1;i<=4;i++){
             c.beginPath();c.arc(x,y,i*R*.235,PI,tau);
             c.lineWidth=1.75;c.strokeStyle=i===4?'#a6d1b68a':'#94cdb760';c.stroke();
           }
         }
       }
       for(let i=-1;i<=1;i++)blossom(w*(.5+.284*i),h/2,indigo?25:39);
     }
     const r=indigo?28:rug?60:42;
     border(.51*r,r,rim);border(r*.26,3,sand);border(r*.85,2,straw);border(r+3,4,sand);border(r+13,2,leaf);
     c.strokeStyle=sand;c.setLineDash([5,5]);border(r+22,2,sand);c.setLineDash([]);
     const n=rug?19:14;
     for(let i=0;i<=n;i++)for(const y of [.56*r,h-.56*r])
       blossom(r*.56+(w-1.12*r)*i/n,y,r*.25);
     for(let y=1.7*r;y<h-1.5*r;y+=r*.87)for(const x of [r*.56,w-r*.56])jewel(x,y,r*.155);
     for(let d=0;d<w;d+=3){
       c.fillStyle='#08132532';c.fillRect(d,0,1,h);
       c.fillStyle='#fff5be1c';c.fillRect(0,d,w,1);
     }
     for(let j=0;j<18000;j++){
       c.fillStyle=rand()<.5?'#41101839':'#fff0c539';
       c.fillRect(w*rand(),h*rand(),rand()*6+1,1);
     }
   });
   return new T.MeshStandardMaterial({map:cloth,bumpMap:cloth,bumpScale:.00064,roughness:.95});
 }
 function pillow(g,style,x,y,z,w,h,d){
   const mat=textile(style),round=style===2;
   const geo=new T.SphereGeometry(1,48,24),p=geo.attributes.position;
   const shape=v=>sign(v)*pow(abs(v),round?1:.28);
   for(let i=0;i<p.count;i++){
     const a=shape(p.getX(i)),b=shape(p.getZ(i)),k=p.getY(i);
     const lift=sign(k)*pow(abs(k),.45);
     const fold=.033*(sin(19*a+2*b)+sin(21*b+4*a));
     p.setXYZ(i,a*w/2,(lift+fold)*h/2,b*d/2);
     geo.attributes.uv.setXY(i,.5+a*.49,.5+b*.49);
   }
   geo.computeVertexNormals();
   mesh(g,geo,mat,x,y,z);
   loop(g,cream,.0031,72,a=>[x+w*.501*shape(cos(a)),y,z+d*.501*shape(sin(a))]);
 }
 function bench(g){
   // Flared feet, a two-tone skirt, a little jade inlay and a single arm.
   for(const s of [-1,1])for(const b of [-1,1]){
     const x=s*.553,z=b*.204;
     const leg=group(g,x,.14,z);leg.rotation.z=s*.073;leg.rotation.x=-b*.067;
     box(leg,nut,0,0,0,.066,.282,.065);
     box(leg,oak,0,-.106,0,.078,.019,.077);
     box(leg,bark,0,-.128,0,.074,.022,.073);
     box(leg,metal,0,-.101,0,.08,.005,.079);
     box(leg,red,0,.08,0,.082,.05,.081);
     box(leg,bronze,0,.06,0,.083,.007,.082);
     box(g,nut,x*.865,.203,z,.197,.039,.041).rotation.z=-s*.72;
   }
   for(const s of [-1,1]){
     box(g,bark,.0,.282,s*.222,1.218,.08,.049);
     box(g,red,0,.282,s*.249,1.176,.053,.013);
     for(let i=-7;i<=7;i++){
       const x=i*.075;
       box(g,metal,x,.282,s*.258,.032,.032,.006).rotation.z=PI/4;
       box(g,i%2?nut:jade,x,.282,s*.262,.023,.023,.005).rotation.z=PI/4;
       oval(g,cream,x,.282,s*.266,.005,.005,.003);
     }
     for(const y of [.254,.31])box(g,oak,0,y,s*.258,1.206,.01,.012);
     box(g,nut,s*.572,.274,0,.056,.1,.457);
     box(g,oak,s*.55,.115,0,.036,.036,.402);
   }
   box(g,nut,0,.325,0,1.286,.034,.535);
   box(g,metal,0,.342,0,1.293,.006,.544);
   box(g,oak,0,.353,0,1.3,.018,.555);
   for(const z of [-.191,.191]){
     box(g,nut,-.605,.439,z,.048,.166,.048);
     for(const y of [.378,.49])box(g,metal,-.605,y,z,.057,.012,.057);
     oval(g,oak,-.605,.55,z,.027,.028,.027);
   }
   box(g,red,-.604,.521,0,.084,.048,.514);
   box(g,metal,-.604,.538,0,.087,.006,.515);
   for(let i=-2;i<=2;i++)box(g,oak,-.604,.441,.059*i,.022,.113,.018).rotation.x=.31;
   pillow(g,0,.029,.391,0,1.17,.058,.51);
 }
 function rug(g){
   pillow(g,1,0,.023,0,1.32,.046,.78);
   const rand=kit.rng(453);
   for(const s of [-1,1])for(let i=-20;i<=20;i++){
     const x=i*.03,dip=.021*(i/20)**8;
     const dye=i%4===0?0xe89642:i%2?0xffdd90:0xba5933;
     rod(g,dye,[x,.024,s*(.364-dip)],[x,.018,s*(.402-dip)],.0045);
     box(g,cream,x,.017,s*(.401-dip),.012,.011,.013).rotation.z=.72;
     for(let j=-1;j<=1;j++)rod(g,dye,[x,.015,s*(.405-dip)],[x+j*.006+.004*rand(),.005,s*(.433+.005*rand()-dip)],.0039);
   }
 }
 // Alternate reeds go over and under the vertical stakes. At the front
 // of the cat's bed the rim dips below the cushion, leaving mittens clear.
 function wicker(g,small){
   const a=small?.121:.333,b=small?.107:.258,t=small?.0065:.009;
   const n=small?20:36,rows=small?7:11;
   function pos(x,h,extra=0){
     const r=.855+.145*h;
     const y=small?.012+h*.103:.016+h*(.101+.095*pow(.5-.5*cos(x),.78));
     return [(a*r+extra)*sin(x),y,(b*r+extra)*cos(x)];
   }
   const foot=cyl(g,nut,0,.011,0,a*.865,.022,n);foot.scale.z=b*.865;
   for(let i=0;i<n;i++){
     const x=i*tau/n;
     rod(g,i%2?0xc38544:0xe0a353,pos(x,0),pos(x,1),t*.91);
   }
   const dye=[0xe3a955,0xbc793b,0xd79646,0xbb6928];
   for(let j=0;j<rows;j++){
     loop(g,dye[j%4],t*.98,n*2,x=>pos(x,(j+.5)/rows,t*.85*cos(x*n*.5)*(j%2?-1:1)));
   }
   for(const h of [.02,1]){
     loop(g,0xae682b,t*1.35,n,x=>pos(x,h));
     for(const s of [-1,1])loop(g,s<0?0xd58c42:0xf3b665,t,n*2,x=>{
       const p=pos(x,h,s*t*.76*sin(x*n*.5));p[1]+=s*t*.76*cos(x*n*.5);return p;
     });
   }
 }
 function basket(g){
   wicker(g,false);
   pillow(g,2,0,.074,.018,.612,.084,.46);
   // A tied bow and a stamped brass paw on the front of the basket.
   const p=group(g,0,.083,.259);
   for(const s of [-1,1]){
     loop(p,0xb63827,.0074,14,a=>[s*(.037+.032*cos(a)),.008+.017*sin(a)+.007*cos(a),.004+.007*cos(a)]);
     box(p,0xbf442c,s*.026,-.029,0,.017,.068,.006).rotation.z=s*.53;
     for(const d of [1,2])oval(p,0x713b30,s*.005*d,.007-.002*d*d,.021,.002,.003,.0016);
   }
   oval(p,metal,0,0,.013,.016,.016,.008);
   oval(p,0x713b30,0,-.005,.021,.006,.005,.0016);
 }
 function lamp(g){
   const patina=new T.MeshStandardMaterial({color:0x29646b,metalness:.48,roughness:.42});
   const iron=new T.MeshStandardMaterial({color:0x332727,metalness:.47,roughness:.57});
   const casting=(r,y,h,m)=>cyl(g,m,0,y,0,r,h,8);
   const a=i=>i*PI/4+PI/8;
   for(const [y,r,h,m] of [[.012,.105,.024,iron],[.023,.115,.009,metal],[.04,.1,.027,patina],[.055,.105,.008,bronze],
      [.066,.094,.012,metal],[.252,.094,.012,metal],[.269,.102,.021,iron],[.281,.117,.006,metal]]){
     casting(r,y,h,m).rotation.y=PI/8;
   }
   mesh(g,new T.CylinderGeometry(.055,.118,.049,8),patina,0,.307,0).rotation.y=PI/8;
   casting(.056,.335,.007,metal);casting(.046,.346,.019,iron);casting(.052,.357,.008,bronze);
   oval(g,metal,0,.366,0,.023,.015,.023);
   mesh(g,new T.TorusGeometry(.025,.005,6,20),metal,0,.39,0);
   for(let i=0;i<8;i++){
     const u=a(i),v=a(i+1),at=(theta,r,y)=>[r*sin(theta),y,r*cos(theta)];
     rod(g,bronze,at(u,.086,.063),at(u,.086,.253),.0058);
     rod(g,metal,at(u,.119,.282),at(u,.052,.334),.0031);
     for(const y of [.04,.267])oval(g,metal,...at(u-PI/8,.094,y),.006,.006,.006);
     for(const y of [.07,.248]){
       const point=at(u+PI/8,.080,y>.15?.222:.094);
       for(const angle of [u,v])rod(g,metal,at(angle,.086,y),point,.0021);
     }
   }
   const glass=new T.MeshStandardMaterial({color:0xffbf52,emissive:0xff9723,emissiveIntensity:.91,
     roughness:.22,transparent:true,opacity:.32,depthWrite:false});
   mesh(g,new T.CylinderGeometry(.082,.082,.183,8,1,true),glass,0,.16,0).rotation.y=PI/8;
   const wax=new T.MeshStandardMaterial({color:0xffdb6e,emissive:0xff951d,emissiveIntensity:.94});
   casting(.047,.077,.018,bronze);casting(.035,.113,.069,wax);
   casting(.002,.152,.018,iron);
 }
 function tea(g){
   // Three brass-shod tapered legs support a small turned walnut tray.
   for(let i=0;i<3;i++){
     const a=i*tau/3+PI/3,p=(d,y)=>[sin(a)*d,y,cos(a)*d];
     const foot=p(.161,.007);
     rod(g,nut,foot,p(.118,.187),.021);
     cyl(g,metal,...foot,.022,.014,12);
   }
   cyl(g,bark,0,.185,0,.185,.038,32);
   cyl(g,oak,0,.207,0,.21,.018,40);
   ring(g,metal,0,.208,0,.21,.0023,40);
   cyl(g,red,0,.218,0,.186,.007,40);
   ring(g,bark,0,.222,0,.188,.005,40);
   ring(g,metal,0,.222,0,.177,.0015,40);
   const tray=group(g,0,.222,0);
   const pot=group(tray,-.045,0,-.061,-.19);
   const glaze=new T.MeshStandardMaterial({color:0x1b646b,roughness:.23,metalness:.07,emissive:0x050707});
   // A ribbed kyusu, lifted bamboo handle and blue celadon glaze.
   lathe(pot,glaze,0,0,0,[[0,0],[.04,0],[.057,.008],[.065,.02],[.071,.05],[.069,.068],
     [.063,.078],[.046,.092],[.045,.098],[0,.099]],28);
   for(const [r,y] of [[.043,.006],[.068,.036],[.071,.049],[.069,.065],[.045,.094]])ring(pot,metal,0,y,0,r,.0017);
   for(let i=0;i<20;i++){
     const a=i*tau/20;
     oval(pot,i%2?cream:0x8cc4ad,.071*sin(a),.057,.071*cos(a),.0024,.0053,.0024);
   }
   oval(pot,glaze,0,.099,0,.047,.012,.047);oval(pot,metal,0,.116,0,.011,.01,.011);
   mesh(pot,new T.TorusGeometry(.067,.005,7,28,PI),nut,0,.08,0);
   for(const s of [-1,1])oval(pot,metal,s*.064,.078,0,.009,.012,.011);
   strand(pot,glaze,[[.043,.027,0],[.078,.043,0],[.096,.072,0],[.11,.084,0]],.0135,10);
   const lip=ring(pot,metal,.11,.084,0,.0124,.0028);lip.rotation.set(PI/2,0,-.79,'ZXY');
   cyl(pot,0x321d17,.11,.084,0,.011,.002).rotation.z=-.79;
   const cup=group(tray,.075,0,.06);
   cyl(cup,bark,0,.006,0,.056,.01);
   lathe(cup,linen,0,.011,0,[[.001,0],[.027,0],[.029,.009],[.037,.014],[.041,.03],[.043,.062],
     [.039,.062],[.036,.03]],20);
   ring(cup,metal,0,.073,0,.041,.0023);
   for(const [y,r] of [[.03,.039],[.038,.041],[.06,.043]])ring(cup,jade,0,y,0,r,.0016);
   cyl(cup,0x827226,0,.064,0,.039,.002);
   const plate=group(tray,-.063,0,.073);
   cyl(plate,jade,0,.006,0,.061,.009);
   ring(plate,cream,0,.011,0,.058,.002);
   for(let i=0;i<3;i++){
     const a=2.14*i,x=.028*sin(a),z=.028*cos(a);
     oval(plate,[0xffad9a,linen,0x91ae58][i],x,.024,z,.022,.016,.022);
     oval(plate,0xeea745,x,.04,z,.004,.003,.004);
   }
 }
 function flowers(g){
   wicker(g,true);
   cyl(g,0x30482c,0,.105,0,.116,.019);
   mesh(g,new T.TorusGeometry(.116,.008,6,24,PI),oak,0,.107,0);
 }
 function bouquet(bunch){
   const rand=kit.rng(4964),palette=[0xffecba,0xffad77,0xffcf43,0xec7695,0xc0b2ff,0xffeccf];
   const bud=new T.IcosahedronGeometry(1,0);
   const petal=(g,...args)=>mesh(g,bud,...args);
   for(let i=0;i<24;i++){
     const r=i/24,u=2.3999632*i,k=.027+.11*r;
     const tip=[k*cos(u),.235-.093*r+.035*rand(),k*sin(u)];
     const stem=[tip[0]*.43,-.029,tip[2]*.43];
     rod(bunch,0x497443,stem,tip,.0021);
     const leaf=group(bunch,tip[0]*.77,tip[1]*.38,tip[2]*.77,-u+.43);
     petal(leaf,i%2?0x679635:0xb3c652,.029,.025,0,.06,.007,.019).rotation.z=.76;
     const flower=group(bunch,...tip,-u);
     flower.rotation.order='YXZ';flower.rotation.z=-.49-.86*r;
     const color=palette[i%6],size=.87+.39*rand();
     flower.scale.setScalar(size);
     for(let j=0;j<7;j++){
       const a=tau*j/7;
       const p=petal(flower,color,.015*cos(a),.003,.015*sin(a),.015,.005,.008);
       p.rotation.set(0,-a,.26,'YXZ');
     }
     oval(flower,i%2?0xf8ba29:0xca6a21,0,.006,0,.008,.007,.008);
   }
 }
 function book(g){
   // Curved pages, a field drawing and a ribbon slipped between the leaves.
   for(const s of [-1,1]){
     box(g,0x5d2a22,.085*s,.0065,0,.17,.013,.229);
     box(g,0xedbf7f,.084*s,.021,0,.16,.019,.213);
     for(let j=0;j<3;j++)box(g,0xffdfab,.085*s,.016+j*.005,0,.16,.002,.216);
     for(const b of [-1,1])box(g,metal,.16*s,.007,.103*b,.022,.014,.022);
   }
   const paper=kit.paint(768,512,(c,w,h)=>{
     const rand=kit.rng(123);
     const shade=c.createLinearGradient(0,0,w,0);
     for(const [v,col] of [[0,'#efd1a1'],[.28,'#fff1cb'],[.5,'#ab8052'],[.66,'#fff1cb'],[1,'#e6c797']])shade.addColorStop(v,col);
     c.fillStyle=shade;c.fillRect(0,0,w,h);
     c.strokeStyle='#ae6837';c.lineWidth=2;
     for(const x of [16,404]){
       c.strokeRect(x,16,348,480);
       c.fillStyle='#87462b';c.fillRect(x+82,67,186,6);c.fillRect(x+53,79,246,2);
       for(let i=x===16?12:0;i<19;i++){
         for(let u=x+27;u<x+309;u+=6){
           if(rand()<.13)continue;
           c.fillStyle=rand()>.2?'#5e4430':'#b57050';
           c.fillRect(u,124+i*18-4*rand(),4+5*rand(),2+6*rand());
         }
       }
     }
     c.fillStyle='#395c5a';c.strokeStyle='#325450';
     c.fill(new Path2D('M57 216Q151 137 266 203L325 169L308 217L325 265L268 233Q136 293 57 216M125 182L159 149L198 175Z'));
     c.fillStyle='#d5b879';
     c.beginPath();c.arc(101,208,7,0,tau);c.fill();
     for(let j=0;j<5;j++){
       c.strokeStyle='#d9bd85';c.lineWidth=3;
       c.beginPath();c.arc(130+j*21,215,19,-1.1,1.1);c.stroke();
     }
     for(let i=0;i<5000;i++){c.fillStyle='#864c2c17';c.fillRect(w*rand(),h*rand(),2,2);}
   });
   const top=new T.PlaneGeometry(.328,.213,28,1);top.rotateX(-PI/2);
   const pos=top.attributes.position;
   for(let i=0;i<pos.count;i++){
     const a=abs(pos.getX(i))/.164;
     pos.setY(i,.032+.013*sin(a*PI));
   }
   mesh(g,top,new T.MeshStandardMaterial({map:paper,roughness:.83}));
   box(g,0x9a251c,-.007,.037,.022,.015,.003,.225);
   const quill=group(g,.128,.064,.025,.78);
   const feather=oval(quill,jade,0,0,-.047,.021,.0046,.074);
   feather.rotation.x=.084;
   rod(quill,0xb86f32,[0,.013,-.124],[0,-.007,.068],.0025);
   for(let i=0;i<8;i++){
     const y=.009-i*.001;
     for(const s of [-1,1])rod(quill,i%2?0x629887:cream,[0,y,-.081+i*.012],[s*.016,y-.001,-.098+i*.012],.0011);
   }
 }
 function yarn(g){
   const wool=group(g,-.02,.079,0,.28);
   oval(wool,0xa02d37,0,0,0,.073,.073,.073);
   for(let i=-8;i<=8;i++){
     const h=i*.008,r=Math.sqrt(.073**2-h*h);
     ring(wool,i%2?0xdb4c56:0xbc363d,0,h,0,r,.0041,18);
   }
   // Each new bundle crosses the preceding one at another angle.
   for(let j=0;j<4;j++){
     const bundle=group(wool,0,0,0,j*1.92);
     bundle.rotation.z=j*1.01;
     for(let i=-3;i<=3;i++){
       const h=i*.0081,r=Math.sqrt((.074+j*.00145)**2-h*h);
       ring(bundle,[0xb7324a,0xd8545c,0xff9278][(i+3)%3],0,h,0,r,.0042,22);
     }
   }
   strand(g,0xd64150,[[.034,.068,.055],[.061,.024,.053],[.078,.005,.016],[.104,.004,.038],
     [.094,.005,.069],[.041,.005,.079],[.017,.005,.107],[-.033,.004,.098]],.004,32);
 }
 const builders={bench,rug,basket,lamp,tea,flowers,book,yarn};
 function build(id){
   const group=new T.Group();
   builders[id](group);
   kit.batch(group);
   // Only local objects own these maps. kit.timber and halo are shared.
   if(id==='flowers'){
     const blooms=new T.Group();bouquet(blooms);kit.batch(blooms);
     blooms.position.y=.106;blooms.name='野花';group.add(blooms);
   }
   return {group,refs:0};
 }
 function make(id){
   if(!Object.hasOwn(builders,id))throw new RangeError('Unknown furniture: '+id);
   if(!cache.has(id))cache.set(id,build(id));
   const resource=cache.get(id);resource.refs++;
   const root=resource.group.clone(true);
   root.name=names[id];
   let update=()=>{},disposed=false;
   const local=[];
   if(id==='lamp'){
     const fire=new T.MeshBasicMaterial({color:0xffefac});
     const wick=lathe(root,fire,0,.15,0,[[0,0],[.56,.01],[.96,.18],[1,.29],[.74,.49],[.38,.64],[0,1]],12);
     wick.scale.set(.019,.078,.019);local.push(wick.geometry);
     const light=kit.glow(0xffab2c,.76,.84);
     // A glow is wider than the lamp. Picking should hit only the solid housing.
     light.raycast=()=>{};
     light.position.set(0,.19,0);root.add(light);local.push(fire,light.material);
     update=(t,night)=>{
       const f=.94+.046*sin(t*5.1)+.031*cos(t*9.04)+.012*sin(19*t);
       light.material.opacity=f*(.78+.38*night);
       wick.scale.y=.079*f;
       wick.rotation.z=.14*sin(7*t);
     };
   }else if(id==='tea'){
     const steam=Array.from({length:4},()=>{
       const sprite=new T.Sprite(new T.SpriteMaterial({map:kit.halo,color:0xfff6d7,transparent:true,depthWrite:false}));
       sprite.raycast=()=>{};sprite.renderOrder=4;root.add(sprite);local.push(sprite.material);return sprite;
     });
     update=t=>steam.forEach((o,i)=>{
       const q=(t*.51+.25*i)%1;
       o.position.set(.075+.012*sin(7*q+t*2)+.016*q,.294+.175*q,.06+.011*cos(8*q+t));
       o.material.opacity=.33*sin(q*PI);o.scale.set(.041+.063*q,.098+.094*q,1);
     });
   }else if(id==='flowers'){
     const flowers=root.getObjectByName('野花');
     update=t=>flowers.rotation.z=.044*sin(1.73*t)+.02*cos(3.65*t);
   }
   update(0,0);
   function dispose(){
     if(disposed)return;
     disposed=true;root.removeFromParent();
     for(const m of local)m.dispose();
     if(--resource.refs)return;
     cache.delete(id);
     resource.group.traverse(o=>{
       if(!o.isMesh)return;
       o.geometry.dispose();o.material.dispose();
       const map=o.material.map;
       if(map&&map!==kit.timber&&map!==kit.halo)map.dispose();
     });
   }
   return {root,update,dispose};
 }
 return {make};
};
