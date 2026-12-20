'use strict';
// Beneath the cabin. All tank apertures face into the same dry gallery.
window.createGalleryHall=function(kit,scene,renderer){
 const T=THREE,{PI,cos,sin,abs,sqrt,max,atan2,hypot}=Math,TAU=2*PI;
 const vec=(...a)=>new T.Vector3(...a);
 const fixed=new T.Group();fixed.name='水鏡の地下水族館・展示室';scene.add(fixed);
 const wood=kit.wood(0x8e4624),cedar=kit.wood(0xc07942),black=kit.wood(0x361f20),lacquer=kit.wood(0x125054);
 const brass=new T.MeshStandardMaterial({color:0xfaca76,emissive:0x4b2a07,metalness:.36,roughness:.32});
 const bronze=new T.MeshStandardMaterial({color:0xc68138,metalness:.32,roughness:.33});
 const tile=new T.MeshStandardMaterial({color:0x125364,roughness:.32});
 const ink=new T.MeshStandardMaterial({color:0x122739,roughness:.52});
 const turquoise=new T.MeshStandardMaterial({color:0x03c4cc,emissive:0x1fd1cc,emissiveIntensity:.74,roughness:.19});
 const amber=new T.MeshStandardMaterial({color:0xffdd7f,emissive:0xff941e,emissiveIntensity:3.8,roughness:.38});
 const unit=new T.BoxGeometry(),ball=new T.SphereGeometry(1,10,7);
 const cache=new Map(),signs=[-1,1];
 function add(p,g,m,x,y,z){
   const o=new T.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o;
 }
 function box(p,m,x,y,z,w,h,d){
   const b=add(p,unit,m,x,y,z);b.scale.set(w,h,d);return b;
 }
 function gem(p,m,x,y,z,w,h=w,d=w){
   const o=add(p,ball,m,x,y,z);o.scale.set(w,h,d);return o;
 }
 function drum(p,m,x,y,z,r,h,ratio=1,sides=12){
   const key=ratio+'-'+sides;
   if(!cache.has(key))cache.set(key,new T.CylinderGeometry(ratio,1,1,sides));
   const o=add(p,cache.get(key),m,x,y,z);o.scale.set(r,h,r);return o;
 }
 function bar(p,m,x,y,a,b,z,w,d=w){
   const o=box(p,m,(a+x)/2,(b+y)/2,z,hypot(a-x,b-y)+.002,w,d);
   o.rotation.z=atan2(b-y,a-x);return o;
 }
 function ribbon(p,m,z,r,pts,n=22){
   const spine=new T.CatmullRomCurve3(pts.map(([x,y])=>vec(x,y,z)));
   return add(p,new T.TubeGeometry(spine,n,r,5),m,0,0,0);
 }
 function arc(p,m,x,y,z,w,h,r,start=0,end=PI){
   const pts=[];
   for(let j=0;j<=14;j++){
     const a=start+(end-start)*j/14;
     pts.push([x+w*cos(a),y+h*sin(a)]);
   }
   ribbon(p,m,z,r,pts,34);
 }
 function wall(x,z,angle=0){
   const g=new T.Group();g.position.set(x,0,z);g.rotation.y=angle;fixed.add(g);return g;
 }
 // A vaulted shell clad in long radial boards. The north and south ends
 // have gables above the horizontal rails, closing the view from below.
 const peak=8.36,spring=5.95,rad=(64+(peak-spring)**2)/(2*(peak-spring));
 const height=x=>peak-rad+sqrt(max(0,rad*rad-x*x));
 for(let i=0;i<44;i++){
   const x=16*i/44-8,b=x+16/44,y=height(x),k=height(b);
   bar(fixed,i%4?black:wood,x,y,b,k,0,.112,11.45);
   if(i%4===0)bar(fixed,bronze,x,y-.086,x+.025,y-.086,0,.055,11.23);
   for(const side of signs){
     box(fixed,black,(b+x)/2,(max(y,k)+spring)/2-.015,5.54*side,b-x+.008,max(y,k)-spring+.13,.2);
   }
 }
 for(const z of [-5.28,-2.68,0,2.68,5.28]){
   const path=[];
   for(let k=-10;k<=10;k++)path.push([k*.8,height(k*.8)-.135]);
   for(const offset of [-.14,0,.14])ribbon(fixed,offset?bronze:wood,z+offset,offset?.037:.16,path,44);
   for(const x of [-6,-3,0,3,6])gem(fixed,brass,x,height(x)-.29,z,.097,.073,.097);
 }
 for(const x of [-6,-4,-2,0,2,4,6])box(fixed,lacquer,x,height(x)-.17,0,.146,.18,11.1);
 // Arched paper lanterns with turned wooden caps, brass ribs and tassels.
 function lantern(p,x,y,z,drop){
   const top=y+.4;
   if(drop>.02)drum(p,bronze,x,top+drop*.5,z,.024,drop);
   for(const s of signs){
     drum(p,black,x,y+s*.32,z,.203,.09);
     drum(p,brass,x,y+s*.37,z,.14,.031);
     drum(p,bronze,x,y+s*.285,z,.23,.035);
   }
   drum(p,amber,x,y,z,.194,.55,1,8);
   for(let i=0;i<8;i++){
     const a=i*PI/4;
     box(p,wood,x+.194*sin(a),y,z+.194*cos(a),.026,.565,.022).rotation.y=a;
   }
   for(const h of [-.21,-.17,.17,.21])drum(p,bronze,x,y+h,z,.198,.013,1,8);
   gem(p,brass,x,y-.415,z,.058,.069,.058);
   drum(p,wood,x,y-.55,z,.037,.145,.54);
   const glow=kit.glow(0xffab38,1.9,.45);glow.position.set(x,y,z+.206);p.add(glow);
 }
 function post(p,x,top,lamp){
   const z=.106;
   box(p,black,x,.43,z,.68,.88,.51);
   box(p,lacquer,x,.416,z+.25,.442,.547,.042);
   box(p,brass,x,.416,z+.282,.177,.177,.026).rotation.z=PI/4;
   box(p,ink,x,.416,z+.30,.147,.147,.026).rotation.z=PI/4;
   gem(p,turquoise,x,.416,z+.329,.064,.065,.049);
   drum(p,wood,x,(top+1)/2,z,.28,top-.93,.86,16);
   for(let i=-3;i<=3;i++){
     const a=PI*i/8;
     bar(p,bronze,x+.271*sin(a),.92,x+.232*sin(a),top-.1,z+.25*cos(a),.024,.034);
   }
   for(const [y,r,h,m] of [[.08,.432,.16,black],[.18,.396,.049,brass],[.73,.37,.054,bronze],[.82,.397,.124,wood],
     [.927,.34,.07,brass],[1,.32,.084,ink],[1.083,.294,.076,brass],[top-.46,.275,.038,brass],
     [top-.37,.285,.104,tile],[top-.279,.309,.045,brass],[top-.157,.36,.174,wood],[top-.04,.362,.053,bronze]]){
     drum(p,m,x,y,z,r,h);
   }
   box(p,black,x,top+.213,z,.776,.42,.52);
   for(const side of signs){
     const a=x+side*.53;
     bar(p,cedar,x,top-.385,a,top+.13,.21,.13,.22);
     ribbon(p,brass,.345,.027,[[x,top-.395],[x+side*.29,top-.19],[a,top+.155]],10);
   }
   if(lamp){
     box(p,black,x,3.295,z+.314,.145,.08,.63);
     box(p,brass,x,3.311,z+.314,.15,.027,.642);
     lantern(p,x,2.59,.606,.32);
   }
 }
 // Gilded mussel-shell crest and curling currents in the lintel.
 function crest(p,cy,w){
   for(const side of signs){
     const v=side;
     for(let i=0;i<2;i++){
       const dz=i*.076;
       ribbon(p,i?bronze:brass,.312,.016,[[.19*v,cy-dz],[.56*v,cy-dz+.021],[1.13*v,cy+.257-dz],[1.88*v,cy+.126-dz],[w*v,cy+.126-dz]],38);
     }
     for(let j=0;j<3;j++)gem(p,brass,(1.99+j*.127)*v,cy-.016,.319,.032-j*.006);
     for(let j=0;j<3;j++){
       const x=.48+j*.133;
       gem(p,j===1?turquoise:brass,v*x,cy-.15+j*.018,.323,.073,.034,.026).rotation.z=v*(.27+j*.08);
     }
   }
   for(let j=-5;j<=5;j++){
     const a=.255*j,l=.193-.024*abs(j);
     const x=.35*sin(a),y=cy+.35*cos(a)-.086;
     gem(p,j%2?bronze:brass,x,y,.342,.062,l,.04).rotation.z=-a;
   }
   gem(p,bronze,0,cy,.381,.243,.257,.08);
   gem(p,ink,0,cy,.43,.207,.204,.057);
   gem(p,turquoise,0,cy,.459,.165,.163,.061);
   gem(p,brass,0,cy-.241,.416,.058,.079,.054);
 }
 function surround(p,w,h,side){
   // The returns sit just outside the water's double-sided walls.
   const u=w*.5,top=h+.5,L=side?5.94:8.07;
   for(const d of signs){
     box(p,lacquer,d*(L+u+.012)*.5,3,-.126,L-u-.012,6.03,.25);
     box(p,bronze,d*(u+.025),top/2,.095,.05,top,.24);
     box(p,black,d*(u+.141),top/2,.026,.185,top,.264);
     box(p,brass,d*(u+.188),top/2,.161,.02,top,.04);
     post(p,d*(u+.479),top,!side||side*d>0);
     if(side){
       box(p,wood,d*5.1,3,.06,.32,6,.18);
       box(p,bronze,d*4.9,3,.12,.038,6,.092);
       box(p,black,d*5.53,3,.061,.3,6,.21);
     }
   }
   box(p,ink,0,.248,.06,w,.496,.23);
   box(p,tile,0,.256,.179,w,.22,.041);
   box(p,black,0,(top+6.02)*.5,.084,w,6.01-top,.209);
   for(const [y,d,z,m] of [[.053,.106,.27,black],[.132,.029,.264,brass],[.36,.033,.267,bronze],
     [.427,.104,.32,wood],[.491,.017,.28,brass],[top+.029,.058,.246,brass],[top+.11,.124,.29,wood],
     [top+.215,.076,.217,black],[top+.32,.187,.2,lacquer],[top+.42,.031,.29,brass]]){
       box(p,m,0,y,z*.5,w+.51,d,z);
   }
   const n=side?6:10;
   for(let i=-n;i<=n;i++){
     const x=i*(w-.53)/(2*n);
     box(p,brass,x,.25,.217,.106,.106,.025).rotation.z=PI/4;
     box(p,tile,x,.25,.236,.081,.081,.021).rotation.z=PI/4;
     gem(p,i%2?brass:turquoise,x,.25,.254,.025);
     if(i<n){
       const x1=x+(w-.53)/(2*n);
       bar(p,bronze,x+.15,.25,x1-.15,.25,.217,.012);
     }
   }
   if(side){
     box(p,lacquer,0,5.502,.02,11.15,1,.24);
     for(const t of [-1,1]){
       box(p,brass,0,5.54+t*.357,.187,10,.018,.07);
       drum(p,cedar,0,5.54+t*.447,.123,.113,11.18).rotation.z=PI/2;
     }
     for(const x of [-4.28,4.28])lantern(p,x,5.34,.383,.19);
   }
   crest(p,top+.267,u-.16);
 }
 surround(wall(0,-5.45),13.8,5,0);
 for(const sign of signs)surround(wall(7.95*sign,-.35,-sign*PI/2),7.6,4,sign);
 // The old timber stair continues into the warm light of the cabin.
 const exit=wall(0,5.45,PI);
 for(const d of signs){
   function strip(m,x,y,z,w,h,t){box(exit,m,d*x,y,z,w,h,t);}
   strip(black,4.82,2.99,-.119,6.44,6,.236);
   strip(lacquer,4.82,2.36,.002,6.34,2.986,.14);
   for(let i=0;i<9;i++){
     const x=d*(1.99+i*.734);
     box(exit,wood,x,4.831,.02,.102,2.31,.15);
     box(exit,i%2?wood:black,x,.46,.06,.68,.93,.14);
     box(exit,brass,x,.51,.149,.125,.125,.023).rotation.z=PI/4;
     box(exit,tile,x,.51,.166,.096,.096,.015).rotation.z=PI/4;
   }
   for(const y of [.085,.891,3.84,5.5]){
     strip(wood,4.83,y,.12,6.42,.155,.245);
     strip(brass,4.83,y+.076,.255,6.42,.025,.018);
   }
   post(exit,d*2.065,4.19,true);
   for(let i=0;i<3;i++)box(exit,d===1?cedar:wood,d*(2.593+i*2.17),2.36,.111,.092,2.953,.103);
   box(exit,wood,d*1.676,1.91,.016,.15,3.84,.286);
   box(exit,brass,d*1.618,1.91,.174,.037,3.84,.045);
   box(exit,black,d*1.67,2.75,-2.97,.19,6,6.09);
   for(let k=0;k<11;k++){
     const z=-.255-k*.356,y=.182*k+.57;
     drum(exit,wood,1.435*d,y,z,.046,.915,1,10);
     if(k%2===0){
       drum(exit,brass,1.435*d,y+.37,z,.068,.055);
       drum(exit,bronze,1.435*d,y-.31,z,.067,.084);
     }
   }
   const pitch=atan2(.182,.356);
   box(exit,cedar,1.435*d,1.947,-2.035,.123,.113,4.46).rotation.x=pitch;
   box(exit,brass,1.435*d,2.003,-2.035,.081,.036,4.46).rotation.x=pitch;
   drum(exit,black,1.435*d,.515,-.177,.115,1.01);
   drum(exit,brass,1.435*d,1.022,-.177,.147,.059);
   gem(exit,amber,1.435*d,1.174,-.177,.101,.14,.101);
   const shine=kit.glow(0xffbf6f,.68,.57);shine.position.set(1.435*d,1.16,-.041);exit.add(shine);
 }
 box(exit,black,0,4.901,-.12,3.24,2.24,.239);
 for(let i=0;i<13;i++){
   const y=i*.182+.092,z=-i*.356-.178;
   box(exit,i%2?wood:black,0,y,z,3.24,.185,.357);
   box(exit,cedar,0,y+.091,z+.013,3.298,.052,.382);
   box(exit,brass,0,y+.088,z+.209,3.31,.033,.017);
   for(const d of signs)box(exit,lacquer,d*.811,y+.12,z,.064,.011,.347);
 }
 box(exit,black,0,5.16,-2.41,3.37,.19,5.04);
 box(exit,amber,0,3.63,-4.68,3.3,2.702,.1);
 for(let i=-4;i<=4;i++)box(exit,wood,i*.37,3.63,-4.442,.067,2.76,.087);
 for(let i=0;i<7;i++)box(exit,wood,0,2.42+i*.412,-4.442,3.38,.052,.063);
 arc(exit,wood,0,3.364,.062,1.931,1.218,.257);
 arc(exit,brass,0,3.364,.331,1.827,1.128,.032);
 arc(exit,bronze,0,3.364,.295,1.707,.998,.042);
 crest(exit,4.704,2.734);
 for(const side of signs){
   const gable=wall(0,5.416*side,side<0?0:PI);
   for(const d of signs){
     box(gable,brass,0,6.057+d*.078,.01,14.613,.027,.069);
     for(let i=0;i<=4;i++){
       const x=2.5+i*.893,H=height(x)-6.15;
       box(gable,lacquer,x*d,6.157+.505*H,.025,.791,H,.024);
       for(let k=0;k<3;k++)arc(gable,k===0?brass:bronze,x*d,6.242,.078,.374-.082*k,(.374-.082*k)*H*1.66,.017);
     }
   }
   const cy=6.419;
   arc(gable,wood,0,cy,.095,2.16,1.23,.107);
   for(const r of [1,.914,.47,.39])arc(gable,brass,0,cy,.195,2.16*r,1.23*r,.022);
   for(let i=0;i<=16;i++){
     const a=i*PI/16,x=2.16*cos(a),y=1.23*sin(a);
     bar(gable,bronze,x*.472,cy+y*.472,x*.905,cy+y*.905,.159,.042);
     gem(gable,i%2?brass:turquoise,x*.726,cy+y*.726,.204,.052);
   }
   gem(gable,amber,0,cy,.136,.226,.226,.11);
   const light=kit.glow(0xffc37c,2.42,.42);light.position.set(0,cy,.259);gable.add(light);
 }
 // A small pendant over the compass, clear of all sightlines to the tanks.
 drum(fixed,bronze,0,7.66,0,.037,1.02);
 for(const y of [7.61,7.82,8.025])drum(fixed,brass,0,y,0,.089,.053);
 drum(fixed,lacquer,0,7.344,0,1.126,.466,.12,24);
 drum(fixed,wood,0,7.103,0,1.171,.094,1,24);
 drum(fixed,brass,0,7.033,0,1.153,.044,1,24);
 drum(fixed,black,0,6.946,0,.921,.152,1.17,24);
 gem(fixed,amber,0,6.861,0,.69,.153,.69);
 drum(fixed,brass,0,6.833,0,.775,.046,1,24);
 for(let i=0;i<12;i++){
   const a=TAU*i/12,x=cos(a),z=sin(a);
   drum(fixed,bronze,x*.949,6.887,z*.949,.031,.401);
   gem(fixed,i%2?turquoise:amber,x*.949,6.686,z*.949,.052,.109,.052);
   box(fixed,bronze,.391*x,6.766,.391*z,.75,.038,.033).rotation.y=-a;
 }
 gem(fixed,turquoise,0,6.718,0,.227,.125,.227);
 kit.batch(fixed);
 // The hall envelope is static, lit by the warm lamps and the cold tanks.
 // Do not let a closed roof cast an all-enclosing directional shadow.
 fixed.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;}});
 // Cut stone panels, brass paths, and an eight-point compass rose. Drawn
 // directly on the floor's material in millimetre space for sharp inlays.
 const atlas=kit.paint(2048,1408,(c,W,H)=>{
   const rnd=kit.rng(1255);
   const image=c.createImageData(W,H),pixels=image.data;
   const values=Float32Array.from({length:65536},()=>rnd()-.5);
   function sample(x,y){
     const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,k=i+j*256;
     return (values[k&65535]*(1-u)+values[(k+1)&65535]*u)*(1-v)+
       (values[(k+256)&65535]*(1-u)+values[(k+257)&65535]*u)*v;
   }
   const variegation=Array.from({length:16*11},()=>rnd()*8);
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){
     const c=x>>7,r=y>>7,a=x&127,b=y&127;
     const stride=c*484+r*15,X=x+stride,Y=y+stride;
     const f=sample(X*.037,Y*.038),q=sample(X*.013+f*.6,Y*.008+f*.55);
     const stone=1-abs(sin(q*2.41+f*.31+.011*X-.007*Y));
     const vein=stone**4*18;
     const high=a===0||b===0?-.5:a===1||b===1?.36:0;
     const grain=f*13+q*18+vein+variegation[c+r*16]+rnd()*14;
     const i=4*(x+y*W);
     pixels[i]=(21+.83*grain)*(1+high);pixels[i+1]=(48+grain)*(1+high);
     pixels[i+2]=(56+grain)*(1+high);pixels[i+3]=255;
   }
   c.putImageData(image,0,0);
   c.translate(W/2,H/2);c.scale(.128,.128);
   const gold='#ecb862',bronze='#b88448',foam='#68c9bd',deep='#053442';
   function circle(r,w,color){
     c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();
   }
   for(const inset of [430,486,1090,1134,1210]){
     c.lineWidth=inset===1134?44:13;c.strokeStyle=inset===1134?bronze:gold;
     c.strokeRect(inset-8000,inset-5500,16000-2*inset,11000-2*inset);
   }
   c.fillStyle=deep;c.beginPath();c.arc(0,0,2149,0,TAU);c.fill();
   for(const r of [493,614,1460,1560,1940,2020,2100,2150])circle(r,r%100?15:27,r===2100?foam:gold);
   for(let i=0;i<48;i++){
     c.save();c.rotate(i*TAU/48);c.fillStyle=i%3===0?foam:bronze;
     c.beginPath();c.moveTo(0,-1940);c.lineTo(-86,-1750);c.lineTo(0,-1560);c.lineTo(86,-1750);c.closePath();c.fill();
     c.fillStyle=deep;c.beginPath();c.arc(0,-1750,29,0,TAU);c.fill();
     if(i%3===0){
       c.beginPath();c.moveTo(0,-460);c.bezierCurveTo(280,-661,144,-1140,0,-1417);
       c.bezierCurveTo(-144,-1140,-280,-661,0,-460);c.closePath();
       c.strokeStyle=bronze;c.lineWidth=14;c.stroke();
       c.fillStyle='#195369';c.fill();
     }
     c.restore();
   }
   for(let i=0;i<8;i++){
     c.save();c.rotate(i*PI/4);
     for(const d of signs){
       c.fillStyle=d<0?bronze:gold;
       c.beginPath();c.moveTo(0,-230);c.lineTo(d*207,-370);c.lineTo(0,i%2?-924:-1483);c.closePath();c.fill();
     }
     c.restore();
   }
   circle(293,26,foam);circle(239,61,gold);
   for(const d of signs)for(const j of signs){
     c.save();c.scale(d,j);c.translate(6762,4240);
     c.strokeStyle=gold;c.lineWidth=16;
     for(let k=0;k<3;k++){c.beginPath();c.arc(0,0,440+k*103,PI,1.5*PI);c.stroke();}
     c.fillStyle=foam;c.rotate(PI/4);c.fillRect(-281,-65,130,130);c.restore();
   }
 });
 const mirror=new T.WebGLRenderTarget(512,288);
 const surface=new T.ShaderMaterial({
   uniforms:{atlas:{value:atlas},caustic:{value:lakeCaustics(kit)},tm:{value:0},reflection:{value:mirror.texture},
     project:{value:new T.Matrix4()},amount:{value:0}},
   vertexShader:`varying vec2 coord;
     varying vec3 world;
     void main(){
       coord=uv;world=(modelMatrix*vec4(position,1.)).xyz;
       gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
     }`,
   fragmentShader:`varying vec2 coord;
     varying vec3 world;
     uniform sampler2D atlas,caustic,reflection;
     uniform mat4 project;
     uniform float tm,amount;
     void main(){
       vec2 p=world.xz;
       vec3 tile=texture2D(atlas,coord).rgb;
       vec3 v=normalize(cameraPosition-world);
       vec4 projected=project*vec4(world,1.);
       vec2 uv=.5+.5*projected.xy/max(projected.w,.0001);
       float coast=exp(-.43*max(0.,5.45+p.y));
       float side=exp(-.47*(7.95-abs(p.x)));
       float back=exp(-.68*length(p-vec2(0.,5.6)));
       vec3 hue=mix(vec3(.19,1.,.77),vec3(.44,.53,1.),step(0.,p.x));
       vec3 teal=vec3(.082,.84,1.)*coast+hue*side;
       vec2 q=p*vec2(.156,.279);
       q+=vec2(.009*sin(2.*p.y+.39*tm),.011*sin(2.4*p.x+.61*tm));
       float water=texture2D(caustic,q+vec2(.032,.021)*tm).r;
       water*=texture2D(caustic,q*1.37+vec2(-.031,.018)*tm).r;
       float shine=1.-smoothstep(.009,.33,water);
       vec3 bases=tile*(vec3(.67,.76,.86)+teal*1.9+vec3(2.6,1.67,.42)*back);
       // Small imperfections split the soft mirror image along the grout.
       vec2 d=vec2(.002,.0035);
       uv+=d*(tile.rg-.03)*.86;
       vec3 reflected=vec3(0.);
       if(amount>.01){
         reflected=texture2D(reflection,uv).rgb*2.;
         reflected+=texture2D(reflection,uv+d).rgb+texture2D(reflection,uv-d).rgb;
         reflected+=texture2D(reflection,uv+d*vec2(-1.,1.)).rgb+texture2D(reflection,uv+d*vec2(1.,-1.)).rgb;
         reflected/=6.;
       }
       float fresnel=pow(max(0.,1.-v.y),3.);
       vec3 lacquer=mix(bases,reflected,(.17+.44*fresnel)*amount);
       lacquer+=teal*(.042+.107*shine)+vec3(1.,.45,.12)*back*.22;
       vec2 column=abs(p)-vec2(7.1,p.y>0.?3.95:4.92);
       lacquer+=vec3(.126,.058,.013)*exp(-.8*dot(column,column));
       float edge=min(7.9-abs(p.x),5.38-abs(p.y));
       lacquer*=.32+.68*smoothstep(-.065,.4,edge);
       gl_FragColor=vec4(lacquer,1.);
     }`
 });
 const floor=add(scene,new T.PlaneGeometry(16,11),surface,0,0,0);
 floor.rotation.x=-PI/2;floor.name='星の羅針盤';
 const virtual=new T.PerspectiveCamera(),v=vec(),uniforms=surface.uniforms;
 let last=-1;
 function update(t,dt,lightweight,camera){
   uniforms.tm.value=t;
   if(!renderer||!camera||lightweight){
     uniforms.amount.value=0;last=-1;return;
   }
   // Mirror only the half-space above the paving. The tanks terminate at
   // the sill. Updating the projector only with a fresh texture keeps the
   // reflection registered to the tiles between passes.
   if(t>=last&&t-last<.052)return;
   last=t;
   camera.getWorldDirection(v);v.y=-v.y;
   virtual.position.copy(camera.position);virtual.position.y*=-1;
   virtual.lookAt(v.add(virtual.position));virtual.updateMatrixWorld();
   virtual.projectionMatrix.copy(camera.projectionMatrix);
   virtual.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
   uniforms.project.value.multiplyMatrices(virtual.projectionMatrix,virtual.matrixWorldInverse);
   const target=renderer.getRenderTarget(),sm=renderer.shadowMap,auto=sm.autoUpdate,needs=sm.needsUpdate;
   try{
     floor.visible=false;sm.autoUpdate=sm.needsUpdate=false;
     renderer.setRenderTarget(mirror);renderer.render(scene,virtual);
     uniforms.amount.value=1;
   }finally{
     floor.visible=true;renderer.setRenderTarget(target);sm.autoUpdate=auto;sm.needsUpdate=needs;
   }
 }
 return {update};
};
