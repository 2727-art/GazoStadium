'use strict';
// Build a planted glass tank in metres. All light, currents and optics are in
// tank coordinates so the two return walls can share the same shaders.
window.createGalleryWater=function(kit,root,width,height,index){
 const T=THREE,{PI,sin,cos,max,min,abs,sqrt,pow}=Math,tau=PI*2;
 const main=index===0,pond=index===1,cave=index===2,R=width*.5,H=height,D=4.5;
 const rnd=kit.rng(7941+index*189),range=(l,h)=>l+(h-l)*rnd(),pick=a=>a[Math.floor(rnd()*a.length)];
 const vec=(...a)=>new T.Vector3(...a),col=h=>new T.Color(h);
 const noise=new T.DataTexture(Uint8Array.from({length:128*128*4},()=>rnd()*256),128,128);
 noise.minFilter=noise.magFilter=T.LinearFilter;noise.wrapS=noise.wrapT=T.RepeatWrapping;noise.needsUpdate=true;
 const colors=[
   [0x06335c,0x03c3d2,0x94f9ff],
   [0x063c41,0x57d6a0,0xffffb4],
   [0x130d45,0x4845b7,0x65caff]
 ][index];
 // Bake only soft contact shadows on the sand. The caustics, shafts and
 // coloured airlight are evaluated every frame at the moving light angle.
 const map=document.createElement('canvas');map.width=768;map.height=256;
 const c=map.getContext('2d');c.fillStyle='white';c.fillRect(0,0,map.width,map.height);
 c.scale(map.width/width,map.height/D);
 const ao=new T.CanvasTexture(map);
 function shadow(x,z,r,power){
   c.save();c.translate(x+R,-z);c.scale(r,r*.85);c.globalAlpha=power;
   const grad=c.createRadialGradient(0,0,0,.16,-.12,1.62);
   grad.addColorStop(0,'#000');grad.addColorStop(.34,'#111');grad.addColorStop(1,'#0000');
   c.fillStyle=grad;c.fillRect(-2,-2,4,4);c.restore();
 }
 const U={soft:{value:ao},tm:{value:0},water:{value:new T.Vector3(R,H,D)},grain:{value:noise},
   abyss:{value:col(colors[0])},mid:{value:col(colors[1])},sunlit:{value:col(colors[2])}};
 const common=`
   varying vec3 p;
   uniform float tm;
   uniform vec3 water,abyss,mid,sunlit;
   uniform sampler2D grain,soft;
   float n(vec2 q){return texture2D(grain,q/128.).x;}
   float ripples(vec2 q){
     vec2 jitter=texture2D(grain,q/128.-.0008*tm).xy-.5;
     q+=jitter*.31;
     float phase=sin(q.x*6.+q.y*5.6+tm*.49)+sin(5.3*q.x-6.77*q.y-.71*tm);
     phase+=sin(q.y*6.12+tm*.57+.31*q.x);
     return pow(max(0.,1.-.82*abs(phase)),3.4);
   }
   float beams(vec3 v){
     float d=water.y-v.y;
     float x=(v.x-.23*d)/(1.+.05*d)+v.z*.14;
     float bright=n(vec2(x*1.45+.04*tm,.14*tm));
     float thin=n(vec2(7.7*x-.19*tm,.25*tm));
     float glints=n(vec2(26.*x-.24*tm,.28*tm));
     float mask=1.-smoothstep(.4,1.,abs(x)/water.x);
     return (.1+mask*.90)*(.4+bright*.6)*(.09+bright*bright*.78+thin*.58+glints*.19);
   }
   vec3 field(vec3 v){
     float h=clamp(v.y/water.y,0.,1.),b=beams(v);
     float shade=.94-.64*smoothstep(.59,.995,abs(v.x)/water.x);
     float f=.75+.35*n(.85*v.xy+2.3*v.yz);
     vec3 glow=abyss*(.7+.32*h)+mid*(.035+.48*h*h)*(.52+b);
     glow+=sunlit*(.17*h+.31*pow(h,5.))*b*b;
     glow+=sunlit*pow(h,14.)*(.17+.37*ripples(v.xy*vec2(1.,2.6)));
     return glow*f*shade;
   }`;
 const finish=`
   #include <colorspace_fragment>
 }`;
 function mesh(g,vertex,fragment,extra={}){
   const m=new T.ShaderMaterial({uniforms:U,side:T.DoubleSide,forceSinglePass:true,
     vertexShader:common+vertex,fragmentShader:common+fragment+finish,...extra});
   const object=new T.Mesh(g,m);root.add(object);return object;
 }
 const flat='void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}';
 // Wrap the back, side faces and the underside of the rippled surface. One
 // continuous position field keeps the slanting sunbeams joined at the corners.
 const panels=new T.BoxGeometry(width,H,D,1,1,1);
 panels.translate(0,H/2,-D/2);
 const ids=[];
 for(const face of panels.groups)if(face.materialIndex!==4)for(let i=face.start;i<face.start+face.count;i++)ids.push(panels.index.getX(i));
 panels.clearGroups();panels.setIndex(ids);
 mesh(panels,flat,`
   void main(){
     vec3 c=field(p);
     if(p.y>water.y-.002){
       vec2 w=p.xz*1.42;float a=ripples(w);
       float u=n(w*vec2(2.17,4.7)+.23*tm);
       float v=n(w*vec2(4.,9.)+u-vec2(.15*tm,-.36*tm));
       float shine=smoothstep(.69,.93,u*.47+v*.53);
       c=mid*(u*.46+.13)+sunlit*(a*.26+shine*1.6+v*.19);
       c*=.22+1.6*beams(p);
     }
     gl_FragColor=vec4(c,1.);`,{polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2});
 // Bake bent blades, stone, carvings, gravel and corals together. The two
 // parameters in 'flow' are current response and bioluminescence.
 const pos=[],rgb=[],indices=[],flow=[];
 const clamp=(x,a,b)=>min(b,max(a,x));
 function patch(nx,ny,fn){
   for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
     const [x,y,z,c,sway=0,glow=0]=fn(i/nx,j/ny,i,j),k=pos.length/3;
     pos.push(clamp(x,-R+.003,R-.003),clamp(y,.001,H-.012),clamp(z,-D+.013,-.015));
     rgb.push(c.r,c.g,c.b);flow.push(sway,glow);
     if(i&&j)indices.push(k-nx-2,k-1,k,k,k-nx-1,k-nx-2);
   }
 }
 const floor=(x,z)=>.08+.052*sin(x*1.6-z*2)+.021*cos(x*4+z*.4)+.014*sin(z*9.-x)
   +.026*(-z)**2+.048*(x/R)**2;
 const sand=col([0xe5cf96,0xe7d797,0x7275b1][index]);
 patch(Math.floor(width*12),39,(u,v)=>{
   const x=(u-.5)*width,z=-v*D;
   return [x,floor(x,z)+rnd()*.01,z,sand.clone().multiplyScalar(.5+.41*cos(x*3+z)*sin(z*2)+rnd()*.41)];
 });
 patch(100,1,(u,v)=>{
   const x=(u-.5)*width;
   return [x,(floor(x,0)+.003)*v,-.013,sand.clone().multiplyScalar(v*.35)];
 });
 const rocks=cave?[0x293765,0x453275,0x222049,0x563367]:[0x5a6b69,0x677f83,0x7f7054,0x3a544b,0x5b7976];
 function rock(x,y,z,w,h,d,big){
   shadow(x,z,w+.032,big?.93:.77);
   const color=col(pick(big||rnd()>.55?rocks:[0xaa8d64,0xdec488,0xc2d4bb]));
   const moss=col(cave?0x7457ae:0x85a332),a0=tau*rnd(),tilt=range(-.43,.43);
   patch(big?13:4,big?8:2,(u,v)=>{
     const a=u*tau,b=v*PI;
     const f=sin(b)*(1+.17*cos(4*a+1.6*b+a0)+.11*sin(8*a-b+a0)+.065*sin(6.*a+9.*b));
     const q=cos(b)+.07*f*sin(5*a+2*a0);
     const tint=color.clone();
     if(big&&q>.38+.29*sin(a*6+2*a0))tint.lerp(moss,.21+rnd()*.69);
     return [x+w*(f*cos(a)+tilt*q),y+h*q,z+d*f*sin(a),tint.multiplyScalar((.51+.39*q)*(.5+.85*rnd())),0,big?-.1:0];
   });
 }
 for(let i=0;i<width*39;i++){
   const x=range(-R,R),z=range(-3.1,-.099),r=.013+rnd()**2*.067;
   rock(x,floor(x,z),z,r,.6*r,r*.77,false);
 }
 for(let s of [-1,1])for(let i=0;i<48;i++){
   const x=R*s*range(.13,1),z=range(-4.14,-2.37);
   const r=range(.14,.66)*(.54+abs(x)/R*.57);
   rock(x,floor(x,z),z,r,r*(.45+rnd()*(cave?2.6:1.35)),r*.82,true);
 }
 for(let s of [-1,1])for(let i=0;i<15;i++){
   const x=s*R*range(.55,1),z=range(-1.98,-.46),r=range(.13,.52);
   rock(x,floor(x,z),z,r,r*(x*s>R-.72?1.28:.8),r*.78,true);
 }
 // Fountain-head masonry. Each voussoir has its own stone colour, bevels,
 // gold fillets and moonstone inlay, with a broken colonnade behind.
 function column(x,z,h,r,ruined){
   shadow(x,z,r+.184,.96);
   const base=col(0x71908f),gold=col(0xe4b264),ink=col(0x173452);
   const n=Math.ceil((h-.45)/.36);
   const shaft=(y,a,b,w,tint,flutes=0)=>{
     patch(flutes?32:16,2,(u,v)=>{
       const angle=u*tau,f=1+flutes*.08*cos(angle*16),rad=(a+(b-a)*v)*f;
       return [x+rad*cos(angle),y+v*w,z+rad*sin(angle),tint.clone().multiplyScalar((v===0?.47:.84)+rnd()*.12)];
     });
   };
   for(let i=0;i<n;i++){
     const w=(h-.53)/n;
     shaft(i*w+.185,r,r*.999,w-.011,base,1);
   }
   shaft(h-.355,r,r*1.34,.162,ink);
   shaft(h-.282,r*1.26,r*1.26,.042,gold);
   shaft(h-.203,r*1.34,r*1.64,.123,base);
   shaft(h-.08,r*1.69,r*1.69,.08,gold);
   if(ruined)rock(x,h,z,r*1.57,.106,r*1.64,true);
 }
 if(main){
   function arch(x,z,y,r){
     const gold=col(0xf7c968),stone=col(0x779c9c),jade=col(0x28fff1);
     for(const s of [-1,1])column(x+s*r,z,y,.198,false);
     const n=17;
     for(let k=0;k<n;k++){
       const a=k*PI/n,front=z+.21+rnd()*.019;
       const gray=stone.clone().multiplyScalar(.66+rnd()*.39);
       const keystone=k===8?.118:0;
       const tile=(lo,hi,za,zb,color,m=0)=>{
         patch(4,1,(u,v)=>{
           const t=a+u*(PI/n-.004),w=r+lo+v*(hi-lo);
           return [x+w*cos(t),y+w*sin(t),front+za+(zb-za)*v,color,.0,m];
         });
       };
       tile(-.216-keystone,-.186-keystone,-.38,-.025,gray);
       tile(-.186-keystone,-.161-keystone,-.025,0,gold);
       tile(-.161-keystone,.202+keystone,0,0,gray);
       tile(.202+keystone,.232+keystone,0,-.016,gold);
       tile(.232+keystone,.26+keystone,-.016,-.4,gray);
       const q=(k+.5)*PI/n;
       patch(8,5,(u,v)=>{
         const l=.04*sin(v*PI)*cos(u*tau),m=.077*cos(v*PI);
         return [x+(r+m)*cos(q)-l*sin(q),y+(r+m)*sin(q)+l*cos(q),front+.028*sin(v*PI)*sin(tau*u),jade,0,1.25];
       });
     }
   }
   arch(-2.99,-3.59,1.91,1.53);
   arch(3.66,-3.37,1.62,1.21);
   for(const [x,z,h] of [[.62,-3.91,1.62],[-.52,-2.86,1.03],[-5.62,-3.28,2.07],[5.64,-2.67,1.33],[1.55,-3.4,1.04]])column(x,z,h,.158,true);
 }
 // Fine fans branch in three dimensions. In the grotto their living tips
 // form a field of lights; the shallows have water lily stems instead.
 function limb(a,b,r,tip,color,power=0,flute=0){
   const tang=b.clone().sub(a).normalize();
   const side=vec(0,0,1).cross(tang).normalize(),across=tang.clone().cross(side);
   patch(flute?12:5,flute?9:1,(u,v)=>{
     const l=u*tau,w=(r+(tip-r)*v)*(1+flute*.125*sin(7*l+3*v));
     const p=a.clone().lerp(b,v).addScaledVector(side,w*cos(l)+flute*sin(v*PI)*w*.4).addScaledVector(across,w*sin(l));
     return [p.x,p.y,p.z,color.clone().multiplyScalar(.5+.59*v+.15*sin(l*7+v)),0,power*v];
   });
 }
 function drift(x,y,z,total,side){
   const bark=col(0x774734);
   const a=vec(x,y,z),b=a.clone().add(vec(.45*side,.92,-.14).multiplyScalar(total)),c=b.clone().add(vec(.49*side,.18,.15).multiplyScalar(total));
   limb(a,b,.181,.104,bark,0,1);limb(b,c,.108,.019,bark,0,1);
   limb(b.clone().lerp(c,.75),c.clone().add(vec(.055*side,.32,-.1)),.057,.006,bark,0,1);
   for(let i=0;i<4;i++){
     const f=a.clone().lerp(b,.49+i*.158),d=vec((i%2?-.33:.37)*side,.42+i*.1,.071);
     const j=f.clone().add(d),e=j.clone().add(vec(.024,.31,0));
     limb(f,j,.088,.035,bark,0,1);limb(j,e,.037,.004,bark,0,1);
   }
 }
 function coral(x,y,z,h){
   const c=col(pick(cave?[0x77edff,0xff72cc,0x9e80ff,0xff83ae]:[0xf47a48,0xa34732,0xf2a228]));
   function fork(a,l,v,depth){
     const b=a.clone().add(vec(l*sin(v),l*cos(v),l*range(-.49,.49)));
     limb(a,b,l*.147,l*.094,c,cave?.29+.65*(1-depth/3):.094);
     if(depth>0)for(const s of [-1,1])fork(b,l*range(.54,.79),v*.57+s*range(.19,.85),depth-1);
   }
   shadow(x,z,.18*h,.8);
   fork(vec(x,y,z),h*range(.26,.47),range(-.48,.48),3);
 }
 const leaves=cave?[0x3c7498,0x1279a0,0x9970ed,0x3694db,0x3269cb,0x255aa5]:
   pond?[0x7abe30,0xd6e752,0x6ebc34,0x689912,0x247a47,0xe7f495]:
     [0x62bd29,0x3fc297,0x2da47f,0x99ca38,0x1e9576,0x39a9ad];
 function grass(x,y,z,h,d,w,tint,petal=false){
   const a=rnd()*tau,dx=cos(a),dz=sin(a),bias=range(-.64,.64),k=rnd()*tau,wave=.156+range(0,.09);
   const long=h>.64;
   patch(2,long?9:4,(u,v)=>{
     const edge=(u-.5)*2,amp=pow(max(.0,sin(v*PI)),petal?.68:.54);
     const lean=d*(v*v+.053*sin(6.28*v))+sin(7*v+k)*h*.061*v;
     const breadth=w*amp*(long?1+wave*sin(19*v):1)*edge;
     const col=tint.clone().multiplyScalar((1-abs(edge)*.33)*(.18+1.12*v));
     const side=sin(v*bias)*w*amp;
     return [x+dx*lean+dz*breadth+side,y+h*v+amp*abs(edge)*w*.24,z+dz*lean-dx*breadth,
       col,petal?0:v*v*min(h,1.7),petal?.72:cave?v*v*v*.27:0];
   });
 }
 function gem(x,y,z,h){
   const tilt=range(-.55,.55),base=col(pick([0x409cee,0x9d75ee,0x735ad9,0x35569e,0x267bbe]));
   patch(6,3,(u,v)=>{
     const w=v<1?h*.145:0;
     return [x+h*v*tilt+w*cos(tau*u),y+h*v,z+sin(tau*u)*w,base.clone().multiplyScalar(.14+v*v*1.75),0,v*v*.7];
   });
 }
 for(const s of [-1,1]){
   if(pond)drift(R*s*.85,.19,-2.87,1.86,-s);
   if(main)drift(R*s*.9,.18,-2.43,1.19,-s);
   for(let i=0;i<14;i++){
     const x=s*R*range(.24,.94),z=range(-3.84,-2.34);
     if(cave)for(let j=0;j<4;j++)gem(x+range(-.25,.25),floor(x,z)+.23,z,range(.14,.89)*(1.+abs(x)/R));
     if(!pond)coral(x,floor(x,z)-.02,z,range(.33,1.27));
   }
   for(let i=0;i<9;i++){
     const x=R*range(.23,.89)*s,z=range(-1.51,-.55);
     if(cave)gem(x,floor(x,z),z,range(.31,.61));
     if(!pond)coral(x,floor(x,z),z,range(.14,.5));
   }
 }
 for(let i=0;i<width*13;i++){
   const back=i%3===0,x=range(-R+.11,R-.11),z=back?range(-4.17,-2.23):range(-1.89,-.17);
   const m=abs(x)/R;
   if(!back&&m<.42&&rnd()>.25)continue;
   const h=back?(.29+pow(m,1.63)*(cave?1.4:2.69))*range(.62,1.2):range(.11,m>.86?.57:.49);
   const base=floor(x,z)-.024;
   shadow(x,z,.134+.19*h,.77);
   const hue=pick(!cave&&rnd()<.15?[0xea6251,0xbc5223,0xe1a730]:leaves);
   for(let j=0;j<7;j++){
     const tint=col(j%3===0?pick(leaves):hue);
     grass(x,base,z,h*range(.37,1.02),range(.08,.36)*min(1,h*2),range(.037,.11),tint);
   }
 }
 // Windward bank, with the taller kelp just inside each reveal. Groups
 // rooted together form a dense meadow while the central floor stays open.
 for(const s of [-1,1]){
   for(let i=0;i<34;i++){
     const x=s*(R-rnd()*.48-.13),z=range(-4.08,-2.21);
     if(cave&&i%2===0){gem(x,.25,z,range(1.2,2.71));continue;}
     const h=range(.68,3.42)*(.36-.17*z),y=floor(x,z);
     for(let j=0;j<4;j++)grass(x,y,z,h*range(.57,1.02),range(.06,.41),range(.054,.132),col(pick(leaves)));
   }
   for(let i=0;i<33;i++){
     const x=R*range(.36,.96)*s,z=range(-2.07,-.28);
     const h=range(.21,.59),y=floor(x,z)-.032;
     shadow(x,z,.162,.73);
     const hue=pick(leaves);
     for(let j=0;j<8;j++)grass(x,y,z,h*range(.46,1.09),range(.068,.27),range(.026,.066),col(hue));
   }
 }
 // The ancient arches are being reclaimed by the garden.
 if(main)for(const [x,z,y,r] of [[-2.99,-3.59,1.91,1.53],[3.66,-3.37,1.62,1.21]]){
   for(const s of [-1,1])for(let i=0;i<14;i++){
     const q=range(.013,.42);
     const a=x+s*(r+.224)*cos(q),b=y+(r+.224)*sin(q);
     const h=range(.12,.34);
     for(let j=0;j<4;j++)grass(a,b,z+range(-.04,.156),h*range(.53,1.05),.09,.037,col(pick(leaves)));
   }
 }
 // In the grotto, whorls of glowing feather polyps open above crystal beds.
 if(cave)for(let i=0;i<33;i++){
   const x=pick([-1,1])*range(.79,3.51),z=range(-2.26,-.71),y=floor(x,z)-.02;
   const hue=col(pick([0xff6bb4,0xffae58,0x66ffe6,0xae83ff,0xff559f])),h=range(.14,.45);
   for(let j=0;j<11;j++){
     grass(x,y,z,h*range(.49,1.23),range(.06,.3),.027,hue,true);
   }
 }
 // Pink lotus blooms sit just below the surface on broad, fluted pads.
 if(pond){
   const pads=[[-2.78,-1.24,.52],[-1.93,-1.06,.35],[-2.55,-2.5,.62],[2.46,-1.34,.51],[3.13,-2.37,.42],[1.29,-3.42,.38]];
   for(const [x,z,r] of pads){
     const y=H-.35-rnd()*.15,green=col(0x8abb32);
     const p=vec(x,y,z),b=vec(x-.15,.07,z-.22),turn=b.clone().lerp(p,.68);
     turn.x+=.28;
     limb(b,turn,.027,.019,green);limb(turn,p,.02,.017,green);
     patch(42,4,(u,v)=>{
       const a=u*6.01+1.69,f=v*r*(1+.045*cos(9*a)),m=sin(9*a)*v;
       return [x+f*cos(a),y-.213*f*sin(a)+.15*f*f+.04*m,z+f*sin(a),green.clone().multiplyScalar(.62+.35*rnd()),.15];
     });
     for(let j=0;j<13;j++){
       const a=j*2.39,span=r*(.26+j*.021);
       const color=col(j<4?0xffbb37:pick([0xff67bc,0xffd1e8,0xffd5f7]));
       patch(4,6,(u,v)=>{
         const f=(u-.5)*.38*r*sin(v*PI);
         return [x+cos(a)*span*v*v+sin(a)*f,y+r*v*(.63-.023*j),z+span*sin(a)*v*v-cos(a)*f,
           color.clone().multiplyScalar(.56+v),.08,1.22];
       });
     }
   }
   // A lower band of small freshwater blossoms, visible from the floor.
   for(let i=0;i<34;i++){
     const x=pick([-1,1])*range(.61,3.36),z=range(-2.1,-.91),y=floor(x,z)-.02;
     for(let j=0;j<10;j++)grass(x,y,z,range(.14,.42),range(.06,.18),.048,col(pick([0xff6394,0xff993e,0xff8eaf])),true);
   }
 }
 const garden=new T.BufferGeometry();
 for(const [name,buffer,size] of [['position',pos,3],['tint',rgb,3],['flow',flow,2]])
   garden.setAttribute(name,new T.Float32BufferAttribute(buffer,size));
 garden.setIndex(indices);garden.computeVertexNormals();
 mesh(garden,`
   attribute vec3 tint;
   attribute vec2 flow;
   varying vec3 pigment,N;
   varying float glow;
   void main(){
     p=position;N=normal;pigment=tint;glow=flow.y;
     float wave=sin(tm*1.14+p.x*1.46+p.y*1.5)+.4*cos(tm*1.73+p.z*4.1);
     p.x=clamp(p.x+.074*flow.x*wave,-water.x+.005,water.x-.005);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }`,`
   varying vec3 pigment,N;
   varying float glow;
   void main(){
     vec3 nrm=normalize(N);
     float l=abs(dot(nrm,vec3(-.198,.9,.365)));
     vec2 s=p.xz+vec2(.29,-.48)*p.y;
     float hue=n(s*172.)*.32+n(s*49.)*.37+n(s*13.)*.28+.46;
     float shadow=texture2D(soft,vec2(.5+.5*p.x/water.x,1.+p.z/water.z)).r;
     float ao=mix(.13+.87*shadow,1.,smoothstep(.0,.74,p.y+.09*p.z));
     float murk=smoothstep(1.2,4.85,-p.z);
     float shimmer=ripples(s*1.47);
     float beam=beams(p);
     vec3 c=pigment*mix(sunlit,vec3(.52,.94,1.),.75)*hue;
     c*=(.15+.77*l)*(.52+beam*.96+.94*shimmer);
     if(glow<-.02){
       float a=n(47.*s+13.*p.y)+.56*n(92.*s)+.71*n(p.xy*8.);
       float moss=smoothstep(.9,1.54,a)*smoothstep(.12,.71,l);
       c*=.22+a*.46;
       c+=moss*pigment*vec3(.5,.72,.32)*.78;
     }
     c+=sunlit*shimmer*(.034+.09*beam)*l;
     c*=ao;
     c+=max(0.,glow)*pigment*(1.1+.14*cos(2.4*p.y+1.48*tm));
     c*=.79+.5*smoothstep(.0,1.,p.y);
     c=mix(c,field(p),murk*.82+.035);
     gl_FragColor=vec4(c,1.);`);
 // Mesh quads rather than point sizes keep the specular arcs round when
 // the same exhibit is seen from the entry stair and at the glass.
 const xyz=[],uv=[],meta=[],idsB=[];
 function mote(x,y,z,r,pace,isBubble){
   const k=xyz.length/3;
   for(let j=0;j<4;j++){
     xyz.push(x,y,z);uv.push(j%2,Math.floor(j/2));meta.push(r,pace,isBubble);
   }
   idsB.push(k,k+1,k+3,k,k+3,k+2);
 }
 for(let i=0;i<width*114;i++){
   mote(range(-R+.09,R-.09),range(0,H),range(-4.1,-.18),range(.005,.029),range(.012,.068),0);
 }
 for(let sign of [-1,1])for(let i=0;i<(main?4:2);i++){
   const x=sign*R*((i===0?.21:.47)+i*.132),z=range(-2.9,-1.5);
   for(let j=0;j<37;j++)
     mote(x+range(-.098,.098),range(0,H),z+range(-.21,.21),.012+.046*pow(rnd(),3),range(.37,.65),1);
 }
 const g=new T.BufferGeometry();
 for(const [name,buf,n] of [['position',xyz,3],['uv',uv,2],['meta',meta,3]])g.setAttribute(name,new T.Float32BufferAttribute(buf,n));
 g.setIndex(idsB);
 const motes=mesh(g,`
   attribute vec3 meta;varying vec2 co;varying float spark,bubble;
   void main(){
     co=uv*2.-1.;bubble=meta.z;p=position;p.y=mod(p.y+meta.y*tm,water.y);
     float phase=position.y*5.37+meta.y*1.84*tm;
     float fade=smoothstep(.015,.24,p.y)*smoothstep(.0,.23,water.y-p.y);
     p.x+=sin(phase)*.081+cos(p.y*2.14+position.x)*.09;
     float r=meta.x*fade;
     spark=(.54+.41*sin(position.x*7.2+tm*1.4+p.y))*smoothstep(.0,.16,water.x-abs(p.x));
     vec4 eye=modelViewMatrix*vec4(p,1.);
     eye.xy+=r*co;
     gl_Position=projectionMatrix*eye;
   }`,`
   varying vec2 co;varying float spark,bubble;
   void main(){
     float d=length(co);
     if(d>=1.)discard;
     float v;
     if(bubble>.5){
       float a=1.-smoothstep(.01,.16,abs(.75-d));
       float k=smoothstep(.02,.37,co.y)*smoothstep(.06,.31,-co.x);
       v=(a*(.14+.38*abs(co.y)+1.08*k)+.04)*(.5+.7*spark);
     }else{
       v=(exp(-5.7*d*d)*.78+exp(-39.*d*d)*1.39)*spark;
     }
     gl_FragColor=vec4((sunlit+.37)*v,1.);`,
   {transparent:true,blending:T.AdditiveBlending,depthWrite:false});
 g.boundingSphere=new T.Sphere(vec(0,H*.5,-D*.5),Math.hypot(R+.19,H*.5,D*.5));
 motes.renderOrder=4;
 // Barely visible glass sheen and a meniscus catch along the waterline.
 const pane=new T.PlaneGeometry(width,H);
 pane.translate(0,H*.5,-.002);
 const glass=mesh(pane,flat,`
   void main(){
     float h=p.y/water.y;
     float band=1.-smoothstep(.0,.22,min(water.x-abs(p.x),water.y-p.y));
     float m=water.y-.08-p.y+.014*sin(p.x*9.+1.4*tm)+.005*sin(p.x*17.-tm);
     float line=1.-smoothstep(.002,.015,abs(m));
     float light=beams(p);
     vec3 c=sunlit*(.008*light*light+.12*band*band+.43*line)*(.23+.72*h*h);
     gl_FragColor=vec4(c,1.);`,
    {transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.FrontSide});
 glass.renderOrder=6;
 return {update(t,dt,lightweight){
   U.tm.value=t;
   motes.visible=!lightweight||main;
 }};
};
