'use strict';
// View from the angler's seat. The shawl is draped over the two bent legs.
// Heights, edging, folds and the small contact shadow share its surface.
window.createAnglerLap=function(kit){
 const T=THREE,{sin,cos,abs,exp,max,min,PI}=Math;
 const lap=new T.Group(),seat=new T.Group(),twill=new T.Group();
 lap.name='膝とひざ掛け';seat.name='隣の腰掛け';
 const cloth=kit.paint(1024,1024,(c,w,h)=>{
   const rand=kit.rng(7531);
   c.fillStyle='#7b3031';c.fillRect(0,0,w,h);
   const bands=(pos,wide,ink)=>{
     c.fillStyle=ink;c.fillRect(pos,0,wide,h);c.fillRect(0,pos,w,wide);
   };
   for(let a=0;a<1024;a+=256){
     bands(a,101,'#2a282e70');bands(a+14,72,'#05363d99');
     bands(a+45,6,'#efc08980');bands(a+115,5,'#efab5c');
     bands(a+125,2,'#ebc591');bands(a+178,15,'#f3a05d60');
     bands(a+224,7,'#61202a');
   }
   for(const x of [48,976]){
     c.fillStyle='#13343a';c.fillRect(x-47,0,94,h);
     for(const u of [-40,-33,33,40]){c.fillStyle='#dfac64';c.fillRect(x+u,0,3,h);}
     c.lineWidth=2.5;c.strokeStyle='#e5b56e';
     for(let y=0;y<h;y+=48){
       c.beginPath();c.moveTo(x,y);c.lineTo(x-21,y+24);c.lineTo(x,y+48);c.lineTo(x+21,y+24);c.closePath();c.stroke();
       c.beginPath();c.arc(x,y+24,5,0,2*PI);c.fill();
     }
   }
   for(let n=0;n<1024;n+=3){
     bands(n,1,'#150f1577');bands(n+1,1,'#fadbb332');
   }
   for(let i=0;i<36000;i++){
     c.fillStyle=rand()<.5?'#fff2cf39':'#330a1333';
     c.fillRect(rand()*w,rand()*h,1+7*rand(),1.5);
   }
 });
 const pants=kit.paint(256,256,c=>{
   c.fillStyle='#26344d';c.fillRect(0,0,256,256);
   for(let x=-256;x<256;x+=4){
     c.beginPath();c.moveTo(x,0);c.lineTo(x+256,256);
     c.strokeStyle='#9e937444';c.lineWidth=1.4;c.stroke();
   }
 });
 const denim=new T.MeshStandardMaterial({map:pants,roughness:.96,bumpMap:pants,bumpScale:.00038});
 const trim=new T.MeshStandardMaterial({color:0xeebb73,roughness:.8});
 function add(parent,geometry,mat,x,y,z){
   const o=new T.Mesh(geometry,mat);o.position.set(x,y,z);parent.add(o);return o;
 }
 for(const sign of [-1,1]){
   const knee=add(lap,new T.SphereGeometry(1,40,30),denim,.063+sign*.124,-.158,.193);
   knee.scale.set(.137,.143,.414);
   knee.rotation.set(.052,sign*-.055,.052*sign);
 }
 const pos=[],uv=[],colors=[],idx=[],U=90,V=68;
 const selvedge=[[],[]];
 for(let j=0;j<=V;j++)for(let i=0;i<=U;i++){
   const u=i/U,v=j/V,x=.056+.699*(u-.5)+.011*sin(v*7);
   const z=-.208+.6*v+.013*cos(u*12)+.004*sin(u*37);
   const edge=max(0,abs(x-.06)-.169);
   const rim=max(0,-.107-z);
   const valley=exp(-(((x-.063)*19)**2));
   const ripples=sin(77*x+5*z)+.35*sin(123*x-13*z)+.31*cos(47*x-22*z);
   const shadow=exp(-((x/.143)**2+(z/.142)**2)*1.57);
   const y=.001+.004*sin(z*28)+.005*ripples-.019*valley-6.5*edge*edge-5.9*rim*rim;
   const k=(1-.71*shadow)*(1-.14*valley)*(.94+.067*ripples);
   pos.push(x,y,z);uv.push(u,v);
   colors.push(k,k,k);
   if(i===1||i===U-1)selvedge[+(i!==1)].push(new T.Vector3(x,y,z));
   const n=j*(U+1)+i;
   if(i&&j)idx.push(n-U-2,n-1,n,n,n-U-1,n-U-2);
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geo.setIndex(idx);geo.computeVertexNormals();
 add(twill,geo,new T.MeshStandardMaterial({map:cloth,vertexColors:true,roughness:.98,side:T.DoubleSide,bumpMap:cloth,bumpScale:.00047}),0,0,0);
 for(const path of selvedge)add(twill,new T.TubeGeometry(new T.CatmullRomCurve3(path),64,.0019,6),trim,0,0,0);
 lap.add(twill);
 const walnut=kit.wood(0x865236),warm=kit.wood(0xbf803c);
 for(const s of [-1,1]){
   add(seat,new T.BoxGeometry(.401,.045,.175),warm,0,-.028,s*.089);
   add(seat,new T.BoxGeometry(.036,.42,.294),walnut,s*.155,-.251,0);
   for(const d of [-1,1])add(seat,new T.SphereGeometry(.005,10,6),trim,d*.155,-.005,s*.145);
 }
 add(seat,new T.BoxGeometry(.34,.075,.035),walnut,0,-.08,.128);
 add(seat,new T.BoxGeometry(.351,.005,.039),trim,0,-.089,.13);
 kit.batch(seat);kit.batch(lap);
 for(const g of [seat,lap]){g.visible=false;g.traverse(o=>{o.castShadow=false;o.receiveShadow=false;});}
 return {seat,lap};
};
