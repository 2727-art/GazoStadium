'use strict';
// A single armoured river giant, measured along the spine in metres.
// It writes the actual fish depth and a coverage tag into the lake pass.
window.createEddyGiant=function(scene,kit,world){
 const T=THREE,{sin,cos,atan2,hypot,min,max,PI,abs}=Math,tau=2*PI;
 const clamp=x=>max(0,min(1,x)),ease=x=>clamp(x)**2*(3-2*clamp(x));
 const verts=[],faces=[],inks=[],rand=kit.rng(72063);
 const ink=[.001,.006,.018],slate=[.004,.024,.056],aqua=[.015,.21,.32],
       silver=[.44,.82,.85],brass=[.56,.28,.067],gold=[1.48,.86,.29],
       pearl=[.84,1.18,1.4],fire=[.13,1.65,2.2],indigo=[.016,.052,.124];
 const tint=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
 function vertex(p,c,shine=.2,light=1){
   const id=verts.length/3;
   verts.push(...p);inks.push(c[0]*light,c[1]*light,c[2]*light,shine);return id;
 }
 function bridge(a,b,n,closed=true){
   for(let i=0;i<n-(closed?0:1);i++){
     const j=(i+1)%n;
     faces.push(a+i,a+j,b+i,b+i,a+j,b+j);
   }
 }
 // Five rows of bony plates over a tapered body with a long, flattened bill.
 const stations=[
   [-2.16,.062,.004,.009],[-1.89,.013,.096,.111],[-1.65,.01,.124,.144],
   [-1.27,.02,.179,.218],[-.77,.024,.289,.296],[-.24,.016,.358,.367],
   [.47,0,.429,.414],[.81,-.004,.432,.41],[1.16,-.012,.412,.393],
   [1.43,-.018,.361,.331],[1.68,-.029,.298,.257],[1.94,-.033,.205,.156],
   [2.13,-.014,.164,.093],[2.37,.041,.094,.055],[2.55,.077,.012,.012],
   [2.557,.077,0,0]
 ];
 function shape(x,a,delta=0){
   const i=stations.findIndex(t=>t[0]>=x),q=stations[max(0,i-1)],p=stations[i];
   const f=i?(x-q[0])/(p[0]-q[0]):0;
   const y=q[1]+f*(p[1]-q[1]),w=q[2]+f*(p[2]-q[2]),h=q[3]+f*(p[3]-q[3]);
   return [x,y+(h+delta)*cos(a),(w+delta)*sin(a)];
 }
 let prev;
 for(let i=0;i<121;i++){
   const x=-2.16+i*(4.717/120),start=verts.length/3;
   for(let j=0;j<40;j++){
     const a=tau*j/40;
     const back=tint(ink,indigo,ease(1.37*cos(a)));
     const c=tint(back,silver,ease((.06-cos(a))*2.36));
     vertex(shape(x,a),c,.28,.76+.23*rand()+.11*cos(a*8));
   }
   if(i)bridge(prev,start,40);prev=start;
 }
 function pipe(path,c,shine=.3){
   let axis=new T.Vector3(0,0,1),last;
   path.forEach(([x,y,z,r],i)=>{
     const tangent=new T.Vector3().fromArray(path[min(i+1,path.length-1)])
       .sub(new T.Vector3().fromArray(path[max(0,i-1)])).normalize();
     if(abs(axis.dot(tangent))>.99)axis.set(0,1,0);
     const v=tangent.clone().cross(axis).normalize();
     axis=v.clone().cross(tangent).normalize();
     const start=verts.length/3;
     for(let j=0;j<7;j++){
       const p=r*cos(tau*j/7),q=r*sin(tau*j/7);
       vertex([x+p*axis.x+q*v.x,y+p*axis.y+q*v.y,z+p*axis.z+q*v.z],c,shine);
     }
     if(i)bridge(last,start,7);last=start;
   });
 }
 function bead(p,r,c,shine=.3){
   const [x,y,z]=p;
   pipe([[-1.01,0],[-.64,.74],[0,1],[.64,.74],[1.01,0]].map(([s,v])=>[x+r*s,y,z,r*v]),c,shine);
 }
 function shield(x,a,L,w,h,bright){
   const tip=shape(x-.09*L,a,h),axis=shape(x+.1*L,a,.045*h);
   const corners=[[.55,0],[.1,1],[-.52,.52],[-.78,0],[-.52,-.52],[.1,-1]];
   const pts=corners.map(([s,t])=>shape(x+s*L,a+t*w,h*.13));
   for(let i=0;i<6;i++){
     const b=bright?gold:silver,c=bright?brass:aqua;
     const k=vertex(tip,b,.96,i<3?1:.72);
     vertex(pts[i],i%3===0?b:c,.76,.56);
     vertex(pts[(i+1)%6],c,.84,.72);faces.push(k,k+1,k+2);
   }
   if(bright)pipe([[...axis,.017],[...tip,.016],[...pts[3],.002]],pearl,.89);
 }
 for(let j=0;j<15;j++){
   const x=1.47-j*.169;
   shield(x,0,.212,.35,.052+.042*sin(j*PI/15),true);
 }
 // Ribbed fins with a swept leading ray and a scalloped translucent-blue web.
 function fan(base,edge,mirror=1){
   const curve=new T.CatmullRomCurve3(edge.map(p=>new T.Vector3(...p)));
   let last;
   for(let j=0;j<=28;j++){
     const u=j/28,tip=curve.getPoint(u).toArray(),start=verts.length/3,ray=[];
     for(let k=0;k<=7;k++){
       const t=k/7,bow=sin(t*PI);
       const p=base[0].map((v,i)=>(v+(base[1][i]-v)*u)*(1-t)+tip[i]*t);
       p[0]+=.09*bow;p[1]+=(.043+.022*(j%2))*bow;
       p[2]*=mirror;
       const tone=tint(tint(ink,aqua,.71*t),j%4===0?gold:silver,ease((t-.79)*4));
       vertex(p,tone,.36,(j%2?.56:1)*(.76+.58*t));
       ray.push([...p,(j===0?.032:.008)*(1-.86*t)]);
     }
     if(j)bridge(last,start,8,false);
     if(j%4===0)pipe(ray,j===0?gold:slate,.45);
     last=start;
   }
 }
 fan([[-1.8,.11,0],[-1.86,-.09,0]],
   [[-3.22,.604,0],[-3.11,.43,0],[-2.55,.074,0],[-2.52,-.14,0],[-2.89,-.64,0],[-2.77,-.58,0]]);
 fan([[-.76,.261,0],[-1.66,.09,0]],
   [[-1.62,.574,0],[-1.72,.47,0],[-1.58,.337,0],[-1.77,.178,0]]);
 for(const s of [-1,1]){
   const side=rows=>rows.map(([x,y,z,r])=>[x,y,z*s,r]);
   fan([[1.18,-.05,.31],[.56,-.08,.34]],
     [[.04,.023,1.07],[-.19,-.014,1.092],[-.11,-.09,.82],[-.046,-.16,.6],[.17,-.134,.37]],s);
   fan([[-.66,-.075,.21],[-1.09,-.09,.145]],
     [[-1.5,-.082,.556],[-1.43,-.12,.39],[-1.33,-.14,.24],[-1.23,-.11,.154]],s);
   for(let j=0;j<26;j++){
     const x=1.06-j*.1;
     shield(x,s*(.84+.07*cos(3*x)),.112,.178,.026,j%4===0);
     shield(x-.047,s*1.28,.113,.116,.027,true);
     if(j%2===0)bead(shape(x,s*.49,.009),.015+rand()*.02,fire,1);
   }
   // Gold gill cover, opercular slit and a ring of light around each eye.
   for(let j=0;j<3;j++){
     const path=[];
     for(let i=0;i<12;i++)path.push([...shape(1.25+.083*j+.23*cos(i*.225),s*(.34+i*.164),.018),.007+.019*sin(PI*i/12)]);
     pipe(path,[gold,ink,aqua][j],.6);
   }
   for(const [lift,r,c] of [[.0,.102,ink],[.058,.064,gold],[.093,.039,ink],[.127,.015,pearl]])
     bead(shape(1.78,s*1.033,lift),r,c,.7);
   pipe(side([[2.51,.074,.008,.017],[2.16,.047,.106,.024],[1.88,.134,.079,.033],[1.61,.217,.14,.012]]),gold,.88);
   for(let j=0;j<2;j++){
     const k=j*.142;
     pipe(side([[2.09-k,-.056,.121,.023],[1.88-k,-.115,.315,.019],
       [1.56-k,-.092,.467+k,.015],[1.22-k,-.08,.531+k,.009],[.88-k,-.13,.615+k,.001]]),silver,.55);
   }
 }

 const mesh=new T.BufferGeometry();
 mesh.setIndex(faces);
 mesh.setAttribute('position',new T.Float32BufferAttribute(verts,3));
 mesh.setAttribute('ink',new T.Float32BufferAttribute(inks,4));
 mesh.computeVertexNormals();
 const uniforms={...lakeFishDetail.uniforms,phase:{value:0},radius:{value:6.3},dark:{value:0}};
 const coat=new T.ShaderMaterial({uniforms,side:T.DoubleSide,
   vertexShader:`
     ${lakeFishDetail.motion}
     uniform float phase,radius;
     attribute vec4 ink;
     varying vec4 tone;
     varying vec3 N,P;
     varying vec3 station;
     void main(){
       vec3 p=position;
       // Transport the tail around the same arc as the head. A separate
       // travelling wave extends down the caudal lobe with increasing sweep.
       float tail=clamp((1.5-p.x)*.225,0.,1.);
       float beat=phase*4.1+.48*sin(phase*2.15);
       vec3 gait=fishStroke((2.55-p.x)/5.77,beat);
       float power=.85+.13*cos(phase*1.72);
       float joint=gait.z*power;
       mat2 pivot=mat2(cos(joint),-sin(joint),sin(joint),cos(joint));
       p.xz=vec2(p.x+5.77*gait.y*power*power,5.77*gait.x*power)+pivot*vec2(0.,p.z);
       float roll=.077*sin(phase*1.62+p.x*.64);
       p.y+=roll*p.z+.07*smoothstep(.4,1.1,abs(p.z))*sin(phase*2.13+p.x);
       p.y+=tail*tail*.09*cos(beat-4.1);
       float a=p.x/radius, s=sin(a), c=cos(a);
       p.xz=vec2(s*(radius-p.z),radius-c*(radius-p.z));
       vec3 n=normal;
       n.xz=pivot*n.xz;
       n.xz=mat2(c,s,-s,c)*n.xz;
       N=mat3(modelMatrix)*n;
       vec4 world=modelMatrix*vec4(p,1.);
       P=world.xyz;tone=ink;station=position.xzy;
       gl_Position=projectionMatrix*viewMatrix*world;
     }`,
   fragmentShader:`
     ${lakeFishDetail.shader}
     uniform float phase,dark;
     varying vec4 tone;
     varying vec3 N,P;
     varying vec3 station;
     void main(){
       vec3 n=normalize(N),eye=normalize(cameraPosition-P);
       if(dot(eye,n)<0.)n=-n;
       vec3 sun=normalize(vec3(-.41,.91,.32));
       vec3 h=normalize(eye+sun);
       float rim=pow(1.-max(0.,dot(n,eye)),3.);
       float stripe=.5+.5*sin(8.*station.x+phase*2.+3.*sin(9.*station.y+phase));
       vec3 lit=tone.rgb*(.55+.48*max(0.,dot(n,sun))+.29*stripe*stripe);
       lit+=tone.w*(pow(max(0.,dot(n,h)),28.)*vec3(.33,.76,1.)+rim*vec3(.05,.31,.46));
       float arc=atan(station.y,station.z+.001)*.15915494;
       vec2 rows=vec2(-station.x*7.,arc*24.);
       vec3 hide=fishScales(rows);
       float fine=fishHD*(1.-smoothstep(.26,1.22,length(fwidth(rows))));
       float armour=1.-smoothstep(.09,.16,abs(tone.w-.28));
       float flash=pow(max(0.,dot(n,h)+.09*hide.x),21.);
       lit*=1.+fine*armour*(.66*(hide.b-.54)+.19*hide.g);
       lit+=vec3(.082,.28,.33)*armour*fine*(.08+.64*flash)*smoothstep(.56,.75,hide.b);
       lit*=mix(vec3(1.),vec3(.18,.29,.45),dark);
       lit+=tone.rgb*smoothstep(.87,1.,tone.w)*dark*.26;
       gl_FragColor=vec4(lit,.035);
     }`
 });
 const fish=new T.Mesh(mesh,coat);
 fish.name='大渦・金鱗の大チョウザメ';fish.visible=false;
 scene.add(fish);
 const watch={point:new T.Vector3(),weight:0};
 let last,phase=0,azimuth=0;
 function update(t,focus,night){
   const dt=last===undefined?0:min(.1,max(0,t-last));last=t;
   const x=focus?focus.x+24:99,z=focus?focus.z+107:99,d=hypot(x,z);
   if(d>29||!world.inEddy(focus.x,focus.z)){
     fish.visible=false;watch.weight=0;return;
   }
   if(!fish.visible){
     // Allow for the trip in from the pass. Once the animal enters
     // view its path is independent of steering, pitch and camera cuts.
     const approach=max(0,d-11.7)*ease(abs(focus.speed||0)/2.6);
     azimuth=atan2(z,x)-1.24-.145*approach;
     phase=0;fish.visible=true;
   }
   phase+=dt;
   azimuth+=dt*(.405+.041*sin(phase*1.053));
   const radius=6.34+.29*sin(2.14*azimuth+.32*phase);
   const gap=hypot(x-radius*cos(azimuth),z-radius*sin(azimuth));
   const dive=.89*ease((-sin(azimuth)+.21)*1.23)+.84*ease((3.72-gap)/1.58);
   fish.position.set(-24+radius*cos(azimuth),-.832-.054*cos(phase*1.193)-dive,-107+radius*sin(azimuth));
   fish.rotation.y=-azimuth-PI/2;
   uniforms.phase.value=phase;uniforms.radius.value=radius;uniforms.dark.value=night;
   const a=azimuth+1.07/radius;
   watch.point.set(-24+radius*cos(a),fish.position.y,-107+radius*sin(a));
   watch.weight=ease((9.3-gap)*.35)*(1-.65*ease(dive));
 }
 return {update,get gazeTarget(){return watch.weight>.001?watch:null;}};
};
