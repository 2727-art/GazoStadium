'use strict';
// The root is the point of contact with the rail, +Z points along the bill.
// Joints and plumage are modelled in centimetres inside this root.
window.createVisitorBird=function(kit,kind,variant=0){
 const T=THREE,king=kind==='king',rnd=kit.rng(king?5022:5707);
 const pale=variant===1;
 const {PI,sin,cos,pow,exp,max,min,abs,sqrt}=Math;
 const clamp=x=>min(1,max(0,x)),col=c=>new T.Color(c),v=(...p)=>new T.Vector3(...p);
 const root=new T.Group();
 root.name=king?'カワセミ':'シマエナガ';
 function joint(parent,x=0,y=0,z=0){
   const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
 }
 function mesh(parent,g,m,x=0,y=0,z=0){
   const o=new T.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o;
 }
 const mat=(color,roughness=.78)=>new T.MeshStandardMaterial({color,roughness});
 const solid=new T.MeshStandardMaterial({roughness:.91,vertexColors:true});
 const feather=solid.clone();feather.side=T.DoubleSide;
 const scale=joint(root);scale.scale.setScalar(.01);
 const waist=joint(scale,0,10,-.8),trunk=joint(waist);
 const neck=joint(waist,0,king?8.96:6.95,king?4.9:4.2),face=joint(neck);
 const tail=joint(waist,0,-1,-5.6),legs=joint(scale,0,5.2,-1.7);
 const eyes=joint(neck,0,.6,0);
 const wings=[];
 function oval(parent,m,x,y,z,w,h,d,n=18){
   return mesh(parent,new T.SphereGeometry(1,n,n/2).scale(w,h,d),m,x,y,z);
 }
 function stroke(parent,m,r,points){
   const path=new T.CatmullRomCurve3(points.map(p=>v(...p)));
   mesh(parent,new T.TubeGeometry(path,8,r,6,false),m);
 }
 function geometry(p,n,c,indices){
   const g=new T.BufferGeometry();
   for(const [key,data] of [['position',p],['normal',n],['color',c]]){
     if(data)g.setAttribute(key,new T.Float32BufferAttribute(data,3));
   }
   if(indices)g.setIndex(indices);
   if(!n)g.computeVertexNormals();
   return g;
 }
 const ink=mat(0x140f19),amber=mat(king?0x74371b:0x502a1e);
 const spark=new T.MeshBasicMaterial({color:0xfff9ed}),sky=mat(0x487994);
 const gold=mat(king?0xf29b38:0xf4c17c);
 // Keep the original blue-green and chestnut birds as variant zero. A second
 // pattern is carried through the crown, nearby down and the long flight feathers.
 const cream=col(0xfff5dc),white=col(0xfffdf8),navy=col(pale?0x0c2150:0x073562),aqua=col(pale?0x79c5ff:0x32cee9);
 const teal=col(pale?0x215fbe:0x03889e),umber=col(pale?0x444458:0x48293a);
 const rose=col(pale?0xd2c4d5:0xeaa78e),copper=col(pale?0xf09929:0xee7c22);
 // Blend the throat bib, temple stripes and speckled cap on one continuous skin.
 function crown(x,y,z){
   const wave=.026*sin(x*23+z*17)+.018*cos(49*y+12*z);
   const level=y+wave;
   if(!king){
     const c=white.clone().lerp(col(0xb5bdcf),clamp(-level*.71-z*.24));
     c.lerp(rose,.22*exp(-((z-.48)**2+(level+.29)**2)*17));
     return c.lerp(umber,clamp((-z-.64-level*.25)*5)*.7);
   }
   const cap=clamp((level-.12-.12*z)*14);
   const bib=clamp((-level-.47+.42*z)*8);
   const patch=clamp((-z-.23+.17*y)*15)*clamp((z+.79-.12*y)*9);
   const cheek=clamp((-level-.03-.18*z)*13);
   const stripe=clamp((level+.56-.03*z)*21);
   const freckles=.5+.5*cos(51*level+3*sin(z*11));
   const c=navy.clone().lerp(teal,.47*clamp(-z));
   c.lerp(copper,cheek*stripe).lerp(cream,patch*stripe*cheek);
   c.lerp(cream,bib*clamp((z-.12)*8));
   const capColor=navy.clone().lerp(teal,.27+.6*freckles)
     .lerp(aqua,.85*pow(freckles,3)*clamp(.39+.63*cos(z*34+x*23)));
   c.lerp(capColor,cap);
   if(z>.6)c.lerp(copper,clamp(1-abs(level-.19)*10)*clamp((z-.6)*6));
   return c;
 }
 function breast(x,y,z){
   const t=y-.32*z+.026*sin(27*x-12*z);
   if(king){
     const b=copper.clone().lerp(col(0xffae47),clamp(-t)*.57);
     b.lerp(cream,clamp((z-.53)*4)*clamp((y+.06)*7));
     b.lerp(teal,clamp((t-.078)*6));
     return b.lerp(aqua,clamp((t-.18)*3)*clamp(1.55-abs(x)*3.1));
   }
   const b=white.clone().lerp(rose,clamp(-z*.62-y*.4));
   b.lerp(col(0xc1bdce),clamp(.35-y*.43-z*.48)*.53);
   return b.lerp(umber,clamp((t-.2)*6));
 }
 // Fine down follows the contour of the mantle. Sampling uniformly in height
 // keeps coverage consistent on the dome and at the edge of the cheeks.
 function plumage(parent,isHead,w,h,d,count){
   const p=[],n=[],c=[],ix=[];
   function add(point,normal,color,shade){
     p.push(point.x,point.y,point.z);n.push(normal.x,normal.y,normal.z);
     c.push(color.r*shade,color.g*shade,color.b*shade);
   }
   function sample(a,y,down){
     const r=sqrt(max(0,1-y*y)),x=r*sin(a),z=r*cos(a);
     const normal=v(x/w,y/h,z/d).normalize();
     const point=v(w*x,h*y,d*z);
     const taper=isHead?(king?.097:.043)*y:.19*max(0,-z);
     point.x*=1-taper;
     if(isHead&&king)point.z-=1.96*max(0,-z)**2*max(0,y);
     if(!isHead)point.y*=1-taper;
     const color=(isHead?crown:breast)(abs(x),y,z);
     const shade=(isHead?.91+.09*y:.88+.09*y-.26*clamp(y*2.2+z-.71))*(.89+.13*rnd());
     if(!down){add(point,normal,color,shade);return;}
     const flow=v(x*.21+.26*(rnd()-.5),-.96+.78*y,-1.1+.32*(rnd()-.5));
     flow.addScaledVector(normal,-flow.dot(normal)).normalize();
     const side=flow.clone().cross(normal);
     const length=(king?.52:.79)*(.58+.67*rnd());
     const tip=point.clone().addScaledVector(flow,length)
       .addScaledVector(normal,length*(.18+.28*rnd())).addScaledVector(side,.14*(rnd()-.5));
     const width=.045+rnd()*.091;
     const mid=shade*(.72+.48*rnd());
     normal.addScaledVector(side,.25*(rnd()-.5)).normalize();
     add(point.clone().addScaledVector(side,-width),normal,color,mid*.94);
     add(point.addScaledVector(side,width),normal,color,mid);
     add(tip,normal,color,mid*1.34);
   }
   const u=76,bands=42;
   for(let j=0;j<=bands;j++)for(let i=0;i<=u;i++){
     const k=p.length/3;
     sample(i*2*PI/u,-cos(j*PI/bands),false);
     if(i&&j)ix.push(k-u-2,k-u-1,k,k-u-2,k,k-1);
   }
   for(let j=0;j<count;j++){
     const k=p.length/3;
     sample(2*PI*rnd(),rnd()*2-1,true);
     ix.push(k,k+1,k+2);
   }
   return mesh(parent,geometry(p,n,c,ix),solid);
 }
 plumage(trunk,false,king?6.37:7.21,king?7.45:7.34,king?10.77:9.78,5200).rotation.x=king?-.45:-.26;
 plumage(face,true,king?6.18:7.16,king?5.92:6.95,king?7.38:7.4,7100);
 // The two halves of the bill meet at a narrow dark seam. The lower
 // mandible on the kingfisher has a warm coral base.
 const bill=joint(face,0,king?-.3:-.54,king?6.09:6.57);
 const length=king?12.48:3.18;
 for(const s of [-1,1]){
   const p=[],c=[],ix=[],segments=16;
   const base=col(s===1?0x273044:king?0xe46621:0x43343b);
   for(let j=0;j<=10;j++){
     const t=j/10,w=(king?1.49:1.01)*pow(1-t,.73)+.018;
     for(let i=0;i<=segments;i++){
       const a=i*2*PI/segments,k=p.length/3;
       const high=max(0,s*sin(a));
       p.push(cos(a)*w,(s===1?1.04:.69)*sin(a)*w*(high?.97:.035)+s*.045-t*t*(king?.62:.26),t*length);
       const tone=base.clone().lerp(col(0x0e111b),clamp(1.6*t-.56)).multiplyScalar(.56+.62*high);
       c.push(tone.r,tone.g,tone.b);
       if(i&&j)ix.push(k-segments-2,k-segments-1,k,k-segments-2,k,k-1);
     }
   }
   mesh(bill,geometry(p,null,c,ix),solid);
 }
 for(const s of [-1,1]){
   oval(bill,ink,s*(king?1.13:.68),.54,king?1.48:.66,.125,.135,king?.48:.24,12);
   const eye=joint(eyes,s*(king?4.72:4.49),0,king?4.21:5.42);
   eye.rotation.y=s*(king?.98:.73);
   oval(eye,ink,0,0,.07,1.27,1.29,.68,28);
   oval(eye,amber,0,-.08,.2,1.14,1.14,.71,26);
   oval(eye,ink,0,.05,.36,1.03,1.06,.66,28);
   oval(eye,sky,0,.57,.905,.46,.21,.065);
   oval(eye,spark,-.25,.398,.981,.248,.225,.071,16);
   oval(eye,spark,.397,-.395,.928,.104,.105,.049,12);
   stroke(eye,gold,king?.070:.121,[[-.95,.77,.264],[-.25,1.23,.2],[.36,1.2,.22],[.97,.78,.26]]);
 }
 // Convex, individually tapered vanes. A ridge catches the light along each
 // rachis and the edge follows the next feather down the folded wing.
 function vane(parent,start,end,width,normal,tint,edge,bar=false){
   const a=v(...start),b=v(...end),axis=b.clone().sub(a),out=v(...normal);
   const side=axis.clone().cross(out).normalize();
   const p=[],c=[],ix=[];
   for(let i=0;i<=15;i++){
     const t=i/15,w=width*(.028+.97*pow(sin(PI*t),.44));
     for(let j=0;j<=8;j++){
       const u=(j-4)*.25,k=p.length/3;
       const point=a.clone().lerp(b,t).addScaledVector(side,u*w)
         .addScaledVector(out,w*(.28*(1-u*u)+(j===4?.044:0)));
       p.push(point.x,point.y,point.z);
       let bright=clamp((t-.8)*4.1)+.17*abs(u);
       if(bar)bright=max(bright,clamp(1-abs(t-.61)*7.3)*.8);
       const color=tint.clone().lerp(edge,bright).multiplyScalar((j===4?1.23:1)*(.84+.22*rnd()));
       c.push(color.r,color.g,color.b);
       if(i&&j)ix.push(k-10,k-9,k,k-10,k,k-1);
     }
   }
   mesh(parent,geometry(p,null,c,ix),feather);
 }
 function mantle(group){
   // Layered scapulars hug the curvature of the shoulder. Their rounded
   // ends are pale on the tit and picked out in blue on the kingfisher.
   const p=[],c=[],ix=[];
   const tip=pale?col(king?0x4e9fff:0xf7fbff):col(king?0x64e0fc:0xffe3c7);
   const frost=col(0xf6faff);
   for(let band=0;band<6;band++)for(let row=0;row<9;row++){
     const a=(row-4)*.283+.03*rnd();
     const b=(band-3)*.475+(row%2)*.19+.04*rnd();
     const base=king?navy.clone().lerp(teal,.07+.18*rnd()+band*.039):
       col(pale?0x2c3344:0x211e32).lerp(col(pale?0xc1ceda:0xb15c4f),clamp((band-2.4+a*.65)*.34));
     for(let i=0;i<=8;i++)for(let j=0;j<=4;j++){
       const u=i/8,v=(j-2)*.5,k=p.length/3;
       const lat=a+.139*(.5-u)+.188*v*pow(.011+sin(PI*u),.52);
       const lon=b+.73-u*.84;
       const lift=.982+.033*sin(u*2.63)+.015*u+.004*(1-v*v);
       p.push(2.23*cos(lat)*cos(lon)*lift,4.86*sin(lat)*lift,7.46*cos(lat)*sin(lon)*lift);
       const bright=king?.13*clamp((1-abs(v))*u)+.72*clamp((u-.77)*6):
         .24*clamp((u-.66)*3)+(band===1?.65*clamp(u*3-1.5):0);
       const color=base.clone().lerp(tip,bright).multiplyScalar((j===2?1.14:1)*(.84+.26*rnd()));
       if(pale&&king){
         // Follow the arc of the folded wing across the overlapping vanes.
         const width=.25-.065*abs(lat);
         color.lerp(frost,clamp((width-abs(lon-.43*lat+.073))*17)*clamp((1.23-abs(lat))*6));
       }
       c.push(color.r,color.g,color.b);
       if(i&&j)ix.push(k-6,k-1,k,k-6,k,k-5);
     }
   }
   mesh(group,geometry(p,null,c,ix),solid);
 }
 const creamTip=col(0xffedd9);
 for(let i=-3;i<=3;i++){
   const len=(king?14.3:23.7)-abs(i)*(king?.63:1.44);
   vane(tail,[i*.59,-abs(i)*.21,1],[i*(king?1.32:1.07),-abs(i)*.28,-len],
     king?1.23:1.18,[0,1,0],king?teal:col(pale?0x3d495e:0x272438),king?aqua:abs(i)>1?creamTip:col(0x776575));
 }
 for(const s of [-1,1]){
   const plane=joint(waist,s*(king?4.17:4.95),3.96,2.16);
   plane.scale.x=s;
   const wing=joint(plane);
   wings.push(wing);
   const base=king?navy:col(pale?0x313b50:0x262337),patch=king?teal:col(pale?0xbfcddc:0x633e41);
   const tip=king?col(pale?0x579dee:0x2eb5cd):creamTip;
   const mantleJoint=joint(wing,.63,-1.56,-4.15);
   mantleJoint.rotation.x=-.34;
   oval(mantleJoint,mat(king?(pale?0x24497c:0x095a81):(pale?0x768497:0x372935)),0,0,0,2.18,4.79,7.41,28);
   mantle(mantleJoint);
   // Primaries and secondaries, followed by staggered rows of coverts.
   for(let i=0;i<9;i++){
     const q=i/8,z=-18+9.4*pow(q,1.9);
     vane(wing,[1.26,-5*q,0],[-1.95+2.8*q,-3.47-5.36*sin(q*2.15),z],
       1.47,[1,0,0],base,tip,!king&&i<5);
   }
   for(let row=0;row<3;row++)for(let i=0;i<7-row;i++){
     const q=i/(6-row),y=1.75-6.7*q;
     const x=2.54-.93*abs(2*q-1);
     vane(wing,[x*.53,y+.49,1.95],[x-.7+row*.53,y-3.4+row*.76,-10+q*3.96+row*2.33],
       1.16,[1,0,0],base.clone().lerp(patch,.18+row*.39),king?tip:row===2?rose:creamTip);
   }
   kit.batch(wing);
   const foot=joint(legs,s*2.17,0,0);
   const bone=mat(king?0xe5571f:0x543837),claw=mat(king?0x622d1d:0x322839);
   stroke(foot,bone,.317,[[0,.1,-.51],[s*.31,-2.1,-.28],[s*.33,-4.82,1.35]]);
   for(let i=0;i<5;i++)oval(foot,bone,s*.33,-2.64-i*.45,.055+i*.272,.332,.295,.372,10);
   for(const k of [-1,0,1,2]){
     const z=k===2?-1.08:k===0?5.26:4.49,x=k===2?s*.65:k*1.21+s*.35;
     stroke(foot,bone,.214,[[s*.33,-4.83,1.35],[x*.72,-4.9,(1.35+z)*.5],[x,-4.92,z]]);
     stroke(foot,claw,.109,[[x,-4.92,z],[x,-4.94,z+(k===2?-.31:.32)],[x,-5.13,z+(k===2?-.56:.56)]]);
   }
 }
 for(const group of [legs,face,trunk,eyes,tail])kit.batch(group);
 // Work with the batched materials so that dew on the down and iridescence
 // on the vanes cost no extra passes, even in the lake reflection.
 const coat=[];
 for(const group of [face,trunk,tail,...wings]){
   for(const part of group.children){
     if(part.material?.isMeshStandardMaterial)coat.push([part.material,part.material.roughness]);
   }
 }
 let sheen=0;
 const shadow=mesh(scale,new T.PlaneGeometry(30,26),new T.MeshBasicMaterial({
    color:0x371b14,map:kit.halo,depthWrite:false,transparent:true,opacity:.84}),0,.11,0);
 shadow.rotation.x=-PI/2;
 function update(t,flight=0,interest=0,greeting=0,climate=null,local=2.95){
   const rest=1-flight,beat=sin(t*(king?33:39)),phase=t+(king?.42:2.36);
   const breath=sin(t*3.8),turn=Math.tanh(4*sin(phase*1.28)+1.65*sin(phase*2.72));
   const pick=rest*(1-interest)*clamp((sin(phase*.612)-.912)*14);
   const peck=pick*(.86+.14*sin(phase*16));
   const curious=rest*interest,reply=rest*greeting;
   // The bird settles its feathers in the gaps between looking up at the
   // cat. Preserve the longer, individual greeting on a return visit.
   const weather=climate?.weather,cold=weather===3||climate?.season===3;
   const wet=weather===2,clear=weather===0;
   const quiet=climate?rest*(1-peck)*(1-reply):0;
   const ruffle=quiet*pow(max(0,cos(phase*.88)),wet?24:6);
   const shake=wet?ruffle*sin(27*phase):0;
   const down=cold?quiet*(king?.42:1)*(.76+.24*breath):0;
   const spread=clear&&king?(.37*ruffle+.13*curious*(1-reply)):.15*ruffle;
   let fan=reply*(king?.51+.064*sin(t*9):.44+.22*sin(t*23))+spread+.065*down;
   const gloss=wet?.47:weather===1?.33:weather===4?.15:clear&&king?.26:0;
   if(gloss!==sheen){
     sheen=gloss;
     for(const [material,dry] of coat)material.roughness=dry-sheen;
   }
   const blink=clamp((sin(phase*2.16+.62*sin(phase*3.34))-.985)*95);
   eyes.scale.y=1-.917*max(blink*(1-reply)*(climate?1-interest:1),peck*.87);
   waist.rotation.x=flight*(king?.73:.62)+.112*peck+rest*(.017*breath+.088*curious);
   waist.position.y=10+.09*breath-.68*peck+flight*(.43*beat+1.8);
   neck.rotation.order='YXZ';
   neck.rotation.x=-flight*.55+.028*breath+.14*curious+.75*peck+.083*rest*sin(t*4.12);
   neck.rotation.y=rest*(turn*(.36-.22*interest)+1.72*peck);
   neck.rotation.z=rest*((.09+.24*interest)*turn+.024*sin(t*5.07));
   tail.rotation.x=-.24-flight*(king?.48:.4)+rest*.14*pow(max(0,sin(t*4.3)),6)+.12*peck;
   tail.rotation.y=.06*turn;
   trunk.scale.set(1+.092*down,1+.085*down+.026*ruffle,1);
   neck.position.y=(king?8.96:6.95)-.62*down;
   neck.rotation.y+=.19*shake;
   neck.rotation.z+=.086*shake;
   neck.rotation.x+=weather===1?-.15*ruffle:0;
   tail.scale.x=1+.47*spread+.12*down;
   tail.rotation.y+=.11*shake;
   tail.rotation.x+=.27*spread;
   if(king){
     waist.rotation.x+=reply*.09;
     neck.rotation.x+=reply*(.12+.075*sin(t*9));
     neck.rotation.z*=1-.66*reply;
     tail.rotation.x+=reply*.25;
   }else{
     neck.rotation.x-=reply*.13;
     neck.rotation.z+=(.46-neck.rotation.z)*reply;
     tail.rotation.y+=.13*sin(t*12)*reply;
   }
   // Time the reply from arrival, independent of the terrace clock. The
   // shutter sees the held gesture even when a different bird came first.
   if(climate&&reply>0){
     const u=clamp((local-1.91)/.77),settle=u*u*(3-2*u);
     eyes.scale.y+=(1-eyes.scale.y)*reply;
     if(king){
       // First open the wings, then bow to the raised paw. The tail
       // spreads and rises as a counterweight, with both feet planted.
       waist.rotation.x+=reply*(.062*settle-.025);
       neck.rotation.x+=(.084+.293*settle+.016*breath-neck.rotation.x)*reply;
       neck.rotation.y+=(.205-neck.rotation.y)*reply;
       neck.rotation.z+=(-.094-neck.rotation.z)*reply;
       fan+=(.81-.166*settle+.032*breath-fan)*reply;
       tail.rotation.x+=.18*settle*reply;
       tail.scale.x+=.47*reply;
     }else{
       // Mirror the two ear flicks. Stop the wing flutter while the bird
       // holds the second tilt and looks back over its shoulder.
       const tilt=1.08*settle-.46;
       neck.rotation.z+=(tilt-neck.rotation.z)*reply;
       neck.rotation.y+=(.28+.19*tilt-neck.rotation.y)*reply;
       neck.rotation.x+=(-.12+.06*settle-neck.rotation.x)*reply;
       neck.position.y-=.48*reply;
       fan+=(.5-.23*settle+.052*breath-fan)*reply;
       tail.rotation.y+=(-.37*tilt-tail.rotation.y)*reply;
       tail.rotation.x+=.17*reply;
     }
   }
   legs.rotation.x=1.95*flight;
   legs.position.y=5.2+flight*5.12;
   for(const wing of wings){
     wing.rotation.set(-.055-flight*(1.15+.071*beat)-.24*fan,-.041*rest-.33*fan,
       .035+.014*breath+flight*(1.45+beat*.95)+fan+.093*shake,'ZXY');
   }
   shadow.material.opacity=.86*rest*rest;
   shadow.visible=flight<.96;
 }
 update(0);
 return {root,update};
};
