'use strict';
// The arch is a continuous eroded volume. Its seaward rim, underside and back
// all participate in the depth and reflection passes.
window.createBeachHeadland=function(scene,kit,world){
 const T=THREE,{cos,sin,abs,PI,max,min}=Math,tau=PI*2;
 const rng=kit.rng(915702),range=(a,b)=>a+rng()*(b-a),turn=()=>rng()*tau;
 const V=(x,y,z)=>new T.Vector3(x,y,z),C=hex=>new T.Color(hex);
 const pow=(x,e)=>Math.sign(x)*abs(x)**e;
 const root=new T.Group();root.name='白砂の浜・潮の刻んだ岩門';root.scale.y=.79;scene.add(root);
 const clock={value:0},snow={value:0},hull={value:V(0,0,0)};
 const needles=world.makeSprigs(root,kit,true,clock);
 const bushes=world.makeSprigs(root,kit,false,clock);
 function batch(){
   const pos=[],colors=[],uv=[],ids=[];
   function add(p,col,u,v){
     pos.push(p.x,p.y,p.z);colors.push(col.r,col.g,col.b);uv.push(u,v);
     return pos.length/3-1;
   }
   function join(i,n){
     const j=i-n;
     ids.push(j-1,j,i,j-1,i,i-1);
   }
   function finish(name,mat){
     const g=new T.BufferGeometry();
     for(const [attr,data,d] of [['position',pos,3],['uv',uv,2],['color',colors,3]])
       g.setAttribute(attr,new T.Float32BufferAttribute(data,d));
     g.setIndex(ids);g.computeVertexNormals();
     const m=new T.Mesh(g,mat);m.name=name;m.castShadow=m.receiveShadow=true;root.add(m);
     return m;
   }
   return {add,join,finish};
 }
 const rocks=batch(),wood=batch();
 // A tile of weathered shell limestone with honey-coloured seams and pits.
 const calcite=kit.paint(512,512,(ctx,w,h)=>{
   const seed=kit.rng(654),noise=Float32Array.from({length:65536},()=>seed()-.5);
   function sample(x,y,mask){
     const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j;
     const n=(u,v)=>noise[(u&mask)+256*(v&mask)];
     return ((1-a)*n(i,j)+a*n(i+1,j))*(1-b)+((1-a)*n(i,j+1)+a*n(i+1,j+1))*b;
   }
   const img=ctx.createImageData(w,h),data=img.data;
   for(let z=0;z<h;z++)for(let x=0;x<w;x++){
     const j=4*(z*w+x),broad=sample(x/128,z/128,3),warp=sample(x/32,z/32,15);
     const y=z+12*warp+36*broad;
     const blot=sample(x/16,y/16,31),v=sample(x/32,y/4,127);
     const pore=sample(x/2,y/2,255);
     const seam=max(0,.083-abs(v-.095))*max(0,warp+.33);
     const g=202+46*blot+69*warp+24*broad+43*pore+22*v-780*seam
       -283*max(0,pore-.19)+42*(seed()-.5);
     data[j]=g+15;data[j+1]=g+6;data[j+2]=g-8+56*warp;data[j+3]=255;
   }
   ctx.putImageData(img,0,0);
   for(let i=0;i<135;i++){
     let x=512*seed(),y=512*seed();
     const ny=seed()<.25;
     ctx.beginPath();ctx.moveTo(x,y);
     for(let k=0;k<5;k++){
       x+=ny?seed()*6-2:seed()*17;
       y+=ny?seed()*11-3:seed()*4-2;
       ctx.lineTo(x,y);
     }
     ctx.lineWidth=.65+1.66*seed();ctx.strokeStyle='rgba(56,35,29,'+(.057+.45*seed())+')';ctx.stroke();
   }
 });
 const rockMat=new T.MeshStandardMaterial({map:calcite,bumpMap:calcite,bumpScale:.016,vertexColors:true,roughness:.89,side:T.DoubleSide});
 rockMat.onBeforeCompile=s=>{
   s.uniforms.headSnow=snow;
   s.vertexShader='varying vec3 reef;\n'+s.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\nreef=position;');
   s.fragmentShader='varying vec3 reef;uniform float headSnow;\n'+s.fragmentShader
     .replace('#include <map_fragment>',`
       vec3 axis=abs(normalize(cross(dFdx(reef),dFdy(reef))));
       axis*=axis;axis*=axis;
       axis/=max(.0001,dot(axis,vec3(1.)));
       vec3 p=reef*.52;
       p.y+=.075*p.x-.054*p.z+.035*sin(p.x*3.4+p.z*2.1);
       vec3 limestone=texture2D(map,p.xy).rgb*axis.z+texture2D(map,p.zy).rgb*axis.x+texture2D(map,p.xz).rgb*axis.y;
       float stratum=texture2D(map,vec2(p.x+p.z*.53,.86*p.y)).g;
       float bedding=16.1*p.y+.33*stratum+.91*limestone.g;
       float crack=smoothstep(.85,.99,cos(bedding));
       float veins=smoothstep(.90,.998,cos(9.61*p.x-5.9*p.z+.49*stratum+.91*limestone.g+sin(p.y*4.61)));
       diffuseColor.rgb*=limestone*(1.27-.43*crack+.29*stratum-.26*veins);
     `)
     .replace('#include <normal_fragment_maps>',`
       #include <normal_fragment_maps>
       float up=(vec4(normal,0.)*viewMatrix).y;
       float lichen=smoothstep(.77,1.09,up+limestone.g*.58-.28*stratum);
       float wet=1.-smoothstep(.02,.52,reef.y+.22*(stratum-.5));
       diffuseColor.rgb*=mix(vec3(.59,.53,.49),vec3(1.),smoothstep(-.86,.08,up));
       diffuseColor.rgb*=mix(vec3(1.),vec3(.47,.59,.19),lichen*.74);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.93,1.1),smoothstep(.52,1.,up)*headSnow);
       diffuseColor.rgb*=mix(vec3(1.),vec3(.28,.37,.38),wet);
       roughnessFactor-=.59*wet;
     `);
 };
 lakeDetail.rock(rockMat,1.07,.22);
 // Curved strata carved by the waves. The local +z side faces the water.
 const basis=(x,z,a)=>(u,y,d)=>V(x+u*cos(a)-d*sin(a),y,z+u*sin(a)+d*cos(a));
 const gate=basis(51.5,-28.94,.398),cape=basis(63.28,-11.6,1.76);
 const tone=C(0xfff9ed);
 const m=92,n=44;
 for(let j=0;j<=m;j++){
   const a=(j/m-.5)*PI,h=sin(a),k=cos(a);
   const x=4.88*h+.51*k-.24*sin(a*4),height=-.98+7.31*k+.34*sin(a*5.2);
   const depth=.42*sin(5*a)+.11*sin(13*a),radius=1.85+.33*h-.67*k+.25*sin(8*a+.64);
   for(let i=0;i<=n;i++){
     const t=i*tau/n,s=pow(cos(t),.64),v=pow(sin(t),.73);
     const wear=(.142*sin(19*a+t*5)+.07*cos(9*t)*sin(37*a)+.077*sin(t*2-57*a))*(.72+.43*s);
     const sx=x+(radius+wear)*s*h;
     const y=height+(radius+wear)*s*k+.073*sin(t*3.0+5*a);
     const strata=sin(y*8.9+.42*sx+.37*sin(3*sx));
     const d=depth+v*(2.14-.97*k+.29*sin(10*a)+.1*strata+wear);
     const p=gate(sx+.11*strata*h,y,d);
     const hue=tone.clone().multiplyScalar((1+wear*.56)*(.68+.27*s+.14*strata+.16*abs(v)));
     const id=rocks.add(p,hue,.43*(p.x+p.z),.52*p.y-.22*p.z);
     if(i&&j)rocks.join(id,n+1);
   }
 }
 // Fractured shelves pile up around both feet. The shared grain follows the
 // world plane across the joints, while the outer silhouette stays angular.
 function crag(p,w,h,d,angle=0){
   const local=basis(p.x,p.z,angle),phase=turn(),tilt=range(-.23,.22);
   const rows=w>1?12:5,cols=w>1?19:8;
   const tint=C(0xbdb4a7).lerp(tone,range(.35,1));
   for(let j=0;j<=rows;j++){
     const a=PI*(.5-j/rows),k=pow(cos(a),.56),s=pow(sin(a),.62);
     for(let i=0;i<=cols;i++){
       const t=tau*i/cols,xx=k*pow(cos(t),.65),zz=k*pow(sin(t),.65);
       const bite=.122*sin(xx*5+phase)*cos(zz*7+s*3)+.052*cos(t*7+phase)+.071*sin(s*14+zz*3);
       const v=local(w*(xx*(1+bite)+s*tilt),p.y+h*(s+xx*tilt+.07*cos(xx*4+zz*2+phase)),d*zz*(1+bite));
       const hue=tint.clone().multiplyScalar(max(.23,.79+s*.21+bite*1.4));
       const id=rocks.add(v,hue,v.x*.57+v.z*.41,v.y*.55-v.z*.31);
       if(i&&j)rocks.join(id,cols+1);
     }
   }
 }
 for(const [x,y,z,w,h,d] of [
   [-5.44,2.25,-.03,2.27,3.33,1.77],[-6.39,1.05,.77,1.61,1.98,1.28],[-7.78,.56,.18,1.74,1.38,1.31],
   [-4.71,1.06,1.18,1.74,1.72,.91],[-4.26,4.62,-.06,1.41,1.54,1.17],[-2.95,6.32,-.06,1.21,.84,.94],
   [5.56,2.64,-.71,2.02,3.09,1.54],[6.97,1.55,-.6,1.32,2.28,1.32],[3.98,1.64,.61,.97,2.11,1.15],
   [5.86,.71,.99,1.38,.93,1.04],[4.43,4.06,.14,1.25,1.63,1.55],[1.45,6.86,.09,1.24,.81,1.37]
 ])crag(gate(x,y,z),w,h,d,.398);
 for(const [x,y,z,w,h,d] of [
   [0,1.38,0,2.62,2.12,1.56],[-1.65,1.27,0,1.29,1.68,1.52],[1.54,1.53,-.1,1.43,1.82,1.51],
   [2.78,.95,.18,1.33,1.21,.98],[-3.53,.49,.07,1.32,.87,1.14],[-1.42,.41,1.08,1.43,.94,.82]
 ])crag(cape(x,y,z),w,h,d,1.76);
 // Wind-trained black pines. Tapered stems sweep across the shore and
 // divide into horizontal tiers of short shoots at the ends of the boughs.
 const offset=(p,a,r,h)=>V(p.x+cos(a)*r,p.y+h,p.z+sin(a)*r);
 const bark=kit.paint(256,256,(c,w,h)=>{
   c.fillStyle='#aaa190';c.fillRect(0,0,w,h);
   for(let i=0;i<5500;i++){
     const x=w*rng(),y=h*rng();
     c.strokeStyle=i%2?'#43291f76':'#f9e6c450';
     c.lineWidth=range(.5,3.4);c.beginPath();
     c.moveTo(x,y);c.lineTo(x+range(-2,2),y+range(2,23));c.stroke();
   }
 });
 function branch(points,width,steps,faces){
   const curve=new T.CatmullRomCurve3(points);
   let axis=V(1,0,0),phase=turn();
   for(let i=0;i<=steps;i++){
     const t=i/steps,p=curve.getPoint(t),dir=curve.getTangent(t);
     if(abs(axis.dot(dir))>.94)axis=V(.26,.69,.93);
     axis.addScaledVector(dir,-axis.dot(dir)).normalize();
     const side=dir.clone().cross(axis);
     for(let j=0;j<=faces;j++){
       const a=tau*j/faces+phase+t*.6;
       const delta=axis.clone().multiplyScalar(cos(a)).addScaledVector(side,sin(a));
       const r=width*(1-.88*t)*(.98+.097*sin(a*5.0+t*3.1));
       const q=p.clone().addScaledVector(delta,r);
       const col=C(0x8c6c59).lerp(C(0x868c47),max(0,delta.y*.71));
       const id=wood.add(q,col,j/faces,t*2.08);
       if(j&&i)wood.join(id,faces+1);
     }
   }
 }
 function crown(p,size,shade){
   const dark=C(0x184437),lit=C(0x8faa39);
   for(let j=0;j<28;j++){
     const a=j*2.4,t=(j+.15)/28;
     const r=size*(1.13-.89*t*t)*range(.61,1.09);
     const h=size*(.03+t*.68)*range(.78,1.21);
     const hue=dark.clone().lerp(lit,.12+.81*t**2).multiplyScalar(range(.75,1.43)*shade);
     needles.spray(p.x,p.y,p.z,a,h,r,size*range(.24,.52),hue,-size*.065,range(-.47,.47));
   }
 }
 function pine(p,lean,s){
   const thru=(base,dir,d,h)=>offset(base,dir,d*s,h*s);
   const a=thru(p,lean,.53,.87),b=thru(a,lean+.4,.09,.79);
   const c=thru(b,lean,1.14,.73),d=thru(c,lean-.82,.27,.93);
   const e=thru(d,lean,1.08,.39);
   branch([thru(p,lean,0,-.36),a,b,c,d,e],(s<.88?.18:.29)*s,14,9);
   for(let i=0;i<6;i++){
     const az=i*2.4;
     branch([a,thru(p,az,.36,.09),thru(p,az+.25,.82,-.42)],s*.122,6,5);
   }
   for(let j=0;j<11;j++){
     const base=j<2?b:j<6?c:j<9?d:e;
     const az=j*2.4+lean,reach=range(1.62,2.59)*(1-j*.051);
     const elbow=thru(base,az,reach*.49,range(-.27,.21));
     const tip=thru(elbow,az-.32,reach*.51,range(.16,.47));
     branch([base,elbow,tip],.104*s,6,6);
     for(let k=0;k<3;k++){
       const q=k===0?tip:thru(elbow,az+1.27*(k===1?-1:1),range(.37,.94),range(.12,.53));
       if(k)branch([elbow,q.clone().lerp(elbow,.52),q],.054*s,4,4);
       crown(q,s*range(.73,1.18),range(.78,1.13));
     }
   }
   crown(e,1.31*s,1.12);
 }
 pine(gate(-4.96,5.62,.19),1.1,.84);
 pine(gate(5.76,5.22,-.43),2.71,.63);
 pine(cape(.45,3.18,0),3.47,1.19);
 function thicket(p,s){
   const tone=C(0x2f7038).lerp(C(0x9cb443),rng());
   for(let i=0;i<18;i++){
     const t=(i+.5)/18,dir=i*2.4;
     const col=tone.clone().multiplyScalar(range(.74,1.28)*(.5+t*.85));
     bushes.spray(p.x,p.y,p.z,dir,s*(.11+t*range(.63,.94)),s*(.91-.62*t),.36*s,col,.091*s,range(-.47,.47));
   }
 }
 for(let i=0;i<67;i++){
   const q=i/66,theta=(q-.5)*2.29,h=sin(theta),k=cos(theta);
   const x=4.88*h+.51*k-.24*sin(theta*4);
   const height=-.98+7.31*k+.34*sin(theta*5.2);
   const radius=1.85+.33*h-.67*k+.25*sin(8*theta+.64);
   const d=.42*sin(5*theta)+.11*sin(13*theta);
   const p=gate(x+radius*h,height+radius*k-.24,d+range(-.64,.65));
   if(i<21||i>36||i%3===0)thicket(p,range(.61,1.18));
 }
 for(const [local,x,y,z] of [
   [gate,-6.46,2.76,.86],[gate,6.27,4.42,.17],[gate,6.86,2.97,-.38],
   [gate,4.43,5.51,.69],[gate,1.5,7.49,.24],[gate,-3.04,6.91,-.25],
   [cape,0,3.19,0],[cape,1.48,3.11,-.04],[cape,-1.44,2.83,.49],
   [cape,-3.45,1.16,.09],[cape,2.69,1.87,.38]
 ]){
   const centre=local(x,y,z);
   for(let i=0;i<11;i++)thicket(offset(centre,turn(),range(.19,.96),range(-.26,-.08)),range(.59,1.32));
 }
 function foot(x,z,radius,count){
   for(let i=0;i<count;i++){
     const a=turn(),dist=radius*rng(),r=range(.14,.75);
     const q=V(x+dist*cos(a),0,z+dist*sin(a)),h=world.ground(q.x,q.z);
     if(h<-.097)continue;
     q.y=h+r*.18;
     crag(q,r,r*range(.37,.93),r*range(.53,1.19),a);
     if(h>.08&&i%3===0)thicket(q,range(.55,1.26));
   }
 }
 for(const [local,x,z] of [[gate,5.33,.75],[gate,-5.93,1],[gate,-8.65,.96],[cape,-2.25,.38],[cape,1.41,.97]]){
   const p=local(x,0,z);
   foot(p.x,p.z,3.48,45);
 }
 // Smaller outcrops mark the other two points of the bay.
 for(const [a,s] of [[2.28,.77],[1.18,.72],[-2.07,.86]]){
   let x,z;
   for(let r=10;r<29;r+=.12){
     x=45+cos(a)*r;z=-14.5+sin(a)*r;
     if(world.beachBed(x,z)>1.44)break;
   }
   const v=V(x,world.ground(x,z),z);
   crag(offset(v,a,0,.57),1.77,1.59,1.32,a-PI/2);
   crag(offset(v,a-PI/2,1.62,.36),1.37,1.12,1.15,a-PI/2);
   crag(offset(v,a+PI/2,1.76,.19),1.2,1.06,1.07,a-PI/2);
   pine(offset(v,a,0,1.73),a+2.32,s);
   foot(x,z,3.73,24);
   for(let i=0;i<13;i++)thicket(offset(v,a+PI/2,range(-1.51,1.84),1.23),range(.8,1.53));
 }
 // Salt-tolerant vines cling to the seaward ledges and break up the hard
 // profiles of the bare stone. The stems are anchored under the sod.
 for(const [local,x,y,z,width,drop] of [
   [gate,-5.15,5.45,1.24,1.27,1.48],[gate,-4.32,6.04,1.16,.87,.95],
   [gate,-1.59,6.67,.78,.80,.81],[gate,1.36,7.43,1.19,1.11,1.57],
   [gate,4.42,5.28,1.55,.92,1.76],[gate,5.78,4.58,1.15,.86,1.21],
   [gate,6.99,3.30,.50,1.04,.76],[gate,-6.37,2.67,1.83,.94,.62],
   [cape,-.92,3.17,1.51,1.31,1.16],[cape,1.79,3.02,1.37,.86,1.56]
 ]){
   for(let j=0;j<13;j++){
     const u=range(-1,1),q=x+u*width,bend=range(-.12,.13);
     const length=drop*range(.38,1.43)*(1-u*u*.44);
     thicket(local(q,y-.09,z-.42),range(.43,.89));
     for(let i=0;i<8;i++){
       const t=i/7;
       const p=local(q+t*bend,y-t*length,z+sin(t*PI/2)*.28-.22*(1-t)**3);
       const tone=C(0x296233).lerp(C(0xa6c936),range(.18,.73)).multiplyScalar(range(.67,1.61));
       bushes.spray(p.x,p.y,p.z,turn(),-.23,range(.06,.21),range(.11,.18),tone,.021,range(-.51,.51));
     }
   }
 }
 rocks.finish('白い石灰岩のアーチと岬',rockMat);
 wood.finish('潮風に曲がる黒松',new T.MeshLambertMaterial({map:bark,vertexColors:true,side:T.DoubleSide}));
 needles.finish();bushes.finish();
 // When the camera rises above a headland, cut a soft aperture only in
 // front of the hull, leaving the reflected shoreline and shadows intact.
 for(const mesh of root.children){
   const mat=mesh.material,before=mat.onBeforeCompile;
   mat.customProgramCacheKey=()=>mesh.name;
   mat.onBeforeCompile=s=>{
     before(s);s.uniforms.headHull=hull;
     s.vertexShader='uniform vec3 headHull;varying vec3 headView;\n'+s.vertexShader
       .replace('#include <project_vertex>',`
         #include <project_vertex>
         headView=mvPosition.xyz-(modelViewMatrix*vec4(headHull,1.)).xyz;
       `);
     s.fragmentShader='varying vec3 headView;\n'+s.fragmentShader
       .replace('#include <clipping_planes_fragment>',`
         #include <clipping_planes_fragment>
         if(cameraPosition.y>10.&&headView.z>.34&&length(headView.xy)<2.8){
           float mask=smoothstep(1.76,2.8,length(headView.xy));
           if(fract(dot(floor(gl_FragCoord.xy),vec2(.7481,.5612)))>mask)discard;
         }
       `);
   };
 }
 function update(t,dt,boat,night,quality,season){
   root.visible=boat.x>1&&boat.z> -45;
   if(!root.visible)return;
   clock.value=t;hull.value.set(boat.x,.4,boat.z);snow.value=season===3?.76:0;
   for(const o of root.children)o.castShadow=!quality||o.material===rockMat;
 }
 return {update};
};
