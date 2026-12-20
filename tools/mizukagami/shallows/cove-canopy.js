'use strict';
// Overhanging willows. Bark follows the grain of each curving limb. The long
// pendulous shoots have flexible tips but stay fixed at their point of growth.
window.createCoveCanopy=function(scene,kit,world){
 const T=THREE,{PI,sin,cos,hypot,min,max,abs}=Math,tau=2*PI;
 const rand=kit.rng(79426),r=(a,b)=>a+(b-a)*rand(),az=()=>tau*rand();
 const V=(...a)=>new T.Vector3(...a),C=c=>new T.Color(c);
 const step=(v,a,d,h)=>V(v.x+d*cos(a),v.y+h,v.z+d*sin(a));
 const clock={value:0},calendar={value:1},dusk={value:0};
 const grove=new T.Group();grove.name='葦の入江・柳の木陰';scene.add(grove);
 const bark=kit.paint(512,512,(c,w,h)=>{
   c.fillStyle='#b7b29c';c.fillRect(0,0,w,h);
   for(let i=0;i<1300;i++){
     const x=rand()*w,y=rand()*h,l=r(15,94),angle=az(),th=.65+rand()**4*4.5;
     for(let j=-1;j<=1;j++){
       c.strokeStyle=i%2?'#2b181454':'#ffedd14d';c.lineWidth=th;
       c.beginPath();c.moveTo(x,y+j*h);
       for(let k=1;k<=8;k++)c.lineTo(x+sin(k*.42+angle)*3+r(-2,2),y+j*h+k*l/8);
       c.stroke();
     }
   }
   for(let i=0;i<7500;i++){
     c.fillStyle=i%3?'#14212144':'#fffecc66';c.fillRect(rand()*w,rand()*h,r(1,2.5),r(1,4));
   }
 });
 const sprays=kit.paint(1536,768,c=>{
   c.scale(1.5,1.5);
   // Each strip carries several distinct curved secondary branchlets. The
   // leaves have a pale lower face, a central rib and fine tapering points.
   function leaf(x,y,a,h,w){
     c.save();c.translate(x,y);c.rotate(a);
     const l=r(.58,1),bend=r(-.45,.45)*w;
     c.fillStyle='rgb('+l*242+','+l*248+','+l*204+')';
     c.beginPath();c.moveTo(0,0);
     c.quadraticCurveTo(bend-w*1.5,h*.32,bend*2,h);
     c.quadraticCurveTo(bend+w*1.65,h*.4,0,0);c.fill();
     c.beginPath();c.moveTo(0,0);c.lineTo(bend*2,h);
     c.quadraticCurveTo(bend+w*1.65,h*.4,0,0);
     c.fillStyle=rand()>.43?'#34401452':'#fffee754';c.fill();
     c.beginPath();c.moveTo(0,0);c.lineTo(bend*1.6,h*.84);
     c.strokeStyle='#fdffd370';c.lineWidth=.95;c.stroke();
     c.beginPath();
     for(let j=1;j<=5;j++){
       const u=j*.133;
       for(const side of [-1,1]){
         c.moveTo(2*bend*u,h*u);
         c.lineTo(2*bend*(u+.09)+side*w*.56*sin(PI*u),h*(u+.09));
       }
     }
     c.strokeStyle='#ffeb9370';c.lineWidth=.65;c.stroke();
     c.restore();
   }
   for(let k=0;k<4;k++){
     c.save();c.translate(256*k,0);c.beginPath();c.rect(5,2,246,505);c.clip();
     for(let i=-1;i<=1;i++){
       const stalk=r(.63,.96),count=k===1?18:k===2?26:31;
       const phase=az(),x=t=>128+i*69*(1-(1-t)**5)+13*sin(t*6.7+phase)*sin(t*PI);
       const h=i===0?426:428*stalk;
       c.beginPath();c.moveTo(128,0);
       for(let j=1;j<=22;j++)c.lineTo(x(j/22),j*h/22);
       c.lineWidth=2.95;c.strokeStyle='#9e8850';c.stroke();
       for(let j=0;j<count;j++){
         const t=(j+.3)/count,f=j%2?1:-1;
         const tilt=(.4+rand()*.79)*(1-t*.48);
         leaf(x(t),h*t,r(-.135,.135)+f*tilt,r(47,87)*(1-.22*t),r(5,10)*(k===3?1.48:1));
       }
       leaf(x(1),h,r(-.48,.48),62,7);
     }
     c.restore();
   }
 });
 sprays.wrapS=sprays.wrapT=T.ClampToEdgeWrapping;sprays.anisotropy=2;
 const wood=new T.MeshLambertMaterial({vertexColors:true,map:bark,side:T.DoubleSide});
 const leafMat=new T.MeshLambertMaterial({vertexColors:true,map:sprays,alphaTest:.41,side:T.DoubleSide});
 const shadow=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide,map:sprays,alphaTest:.47});
 function breeze(shader){
   shader.uniforms.willowTime=clock;
   shader.vertexShader='uniform float willowTime;attribute float flex;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     float gust=sin(.89*position.x-.62*position.z+willowTime*1.32+.45*position.y);
     float flutter=sin(willowTime*2.37+position.y*2.2-position.z*1.4);
     transformed.xz+=flex*vec2(gust+.26*flutter,.42*gust+.22*cos(position.x+willowTime*1.8));
     transformed.y+=flex*.153*flutter;
   `);
 }
 shadow.onBeforeCompile=breeze;
 wood.onBeforeCompile=s=>lakeBotany.bark(s);
 leafMat.onBeforeCompile=shader=>{
   breeze(shader);shader.uniforms.willowSeason=calendar;shader.uniforms.willowNight=dusk;
   shader.vertexShader='uniform float willowSeason;uniform float willowNight;\n'+shader.vertexShader.replace('#include <color_vertex>',`
     #include <color_vertex>
     float sun=sin(.91*position.x+position.y*1.68+.67*position.z+willowTime*.31)
              +cos(position.z*2.48-.83*position.y+sin(willowTime*.71));
     float gold=smoothstep(.30,1.82,sun);
     float level=max(vColor.r,vColor.g);
     if(willowSeason<.5)vColor.rgb=mix(vColor.rgb,level*vec3(1.06,1.19,.29),.31);
     else if(willowSeason>2.5)vColor.rgb=mix(vec3(.19,.25,.30),vec3(1.15,1.46,1.66),min(level,1.));
     else if(willowSeason>1.5)vColor.rgb=level*mix(vec3(1.36,.31,.053),vec3(1.72,1.01,.22),gold*.72+level*.19);
     vColor.rgb*=mix(vec3(.78,.91,.92),vec3(1.74,1.48,.87),gold*(1.-willowNight));
   `);
   shader.fragmentShader=shader.fragmentShader
     .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal*=faceDirection;')
     .replace('#include <opaque_fragment>',`
       outgoingLight+=diffuseColor.rgb*vec3(.076,.084,.073);
       #include <opaque_fragment>
     `);
   lakeBotany.canopy(shader);
 };
 function batch(){
   const pos=[],rgb=[],uv=[],ix=[],n=[],bend=[];
   function vertex(p,c,u,v,normal,flex=0){
     pos.push(p.x,p.y,p.z);rgb.push(c.r,c.g,c.b);uv.push(u,v);bend.push(flex);
     if(normal)n.push(normal.x,normal.y,normal.z);
     return bend.length-1;
   }
   function finish(name,parent,mat,cast){
     const geo=new T.BufferGeometry();
     for(const [a,b,d] of [['position',pos,3],['uv',uv,2],['color',rgb,3]])
       geo.setAttribute(a,new T.Float32BufferAttribute(b,d));
     if(n.length)geo.setAttribute('normal',new T.Float32BufferAttribute(n,3));
     geo.setIndex(ix);
     if(!n.length)geo.computeVertexNormals();
     const m=new T.Mesh(geo,mat);m.name=name;
     if(mat===leafMat){
       geo.setAttribute('flex',new T.Float32BufferAttribute(bend,1));
       geo.computeBoundingSphere();geo.boundingSphere.radius+=.38;
       m.customDepthMaterial=shadow;
     }
     m.castShadow=cast;m.receiveShadow=true;parent.add(m);return m;
   }
   return {vertex,finish,ix};
 }
 function branch(b,spine,radii,density=7,faces=7){
   const path=new T.CatmullRomCurve3(spine),phase=az(),br=r(.71,1.31);
   let axis,prev,prevId,travel=0;
   for(let j=0;j<=density;j++){
     const t=j/density,p=path.getPoint(t),z=path.getTangent(t);
     const w=t*(radii.length-1),lo=min(radii.length-2,Math.floor(w));
     const radius=radii[lo]+(radii[lo+1]-radii[lo])*(w-lo);
     if(prev)travel+=p.distanceTo(prev);
     axis=axis||V(0,0,1);
     if(abs(axis.dot(z))>.98)axis=V(.9,.2,.02);
     axis.addScaledVector(z,-axis.dot(z)).normalize();
     const other=z.clone().cross(axis);
     let first;
     for(let i=0;i<=faces;i++){
       const a=tau*i/faces+phase+t*.55;
       const n=axis.clone().multiplyScalar(cos(a)).addScaledVector(other,sin(a));
       const groove=(sin(5*a+t*2.6)*.061+cos(8*a+t*4.7)*.084)*min(1,radius*6);
       const pt=p.clone().addScaledVector(n,radius*(1+groove));
       const moss=min(1,max(0,.78*n.y+.29*sin(a*4+7*t)+.14));
       const col=C(0x735042).lerp(C(0x8ca235),moss).multiplyScalar(br*(1+groove*2)*(.62+.18*min(2,pt.y)));
       const id=b.vertex(pt,col,i/faces*max(1,Math.round(radii[0]*5)),travel*.63,n);
       if(i===0)first=id;
       else if(j>0)b.ix.push(prevId+i-1,prevId+i,id,prevId+i-1,id,id-1);
     }
     prev=p;prevId=first;
   }
 }
 // Leaves depart at a near-horizontal tangent, then droop over the
 // outside of the crown. Long shoots only trail to the water on the bank.
 function spray(b,p,azimuth,reach,arc,drop,width,s,colour,tile,side){
   const x=cos(azimuth),z=sin(azimuth),cx=x*reach,cz=z*reach;
   const curl=r(-.16,.16),ph=az(),sweep=r(-.17,.17);
   const edge=world.coveBed(p.x+cx,p.z+cz);
   const clearance=edge<-1.62?2.62:edge<-.85?1.79:.15;
   const length=min(drop,max(.16,p.y-clearance));
   const count=length>2*s?6:4;
   const wave=(.054+length*.059)*r(.73,1.21);
   const orient=azimuth+side,lean=r(-.11,.11);
   let prev;
   for(let j=0;j<=count;j++){
     const u=j/count,sag=u*u*(1.6-.6*u);
     const f=1-(1-u)**3;
     const bend=reach*(sweep*sin(u*4.1+ph)*u+curl*u*u);
     const y=p.y+arc*sin(PI*u)*(.91-.48*u)-length*sag;
     const ax=orient+lean*u*5,dx=cos(ax),dz=sin(ax);
     const px=p.x+cx*f-z*bend,pz=p.z+cz*f+x*bend;
     const w=width*(.44+.65*sin(PI*u*.96))*.5;
     const hue=colour.clone().multiplyScalar(.5+.51*sin(u*PI*.94)+.31*u);
     const normal=V(.49*x,.97-.72*u,.49*z).normalize();
     for(const sign of [-1,1]){
       const vertex=V(px+w*dz*sign,y+lean*sign*w,pz-w*dx*sign);
       const id=b.vertex(vertex,hue,(tile+(sign+1)*.5)*.25,1-u,normal,wave*u);
       if(sign===1){
         if(u>0)b.ix.push(prev,prev+1,id,prev,id,id-1);
         prev=id-1;
       }
     }
   }
 }
 const shadowed=[],extra=[];
 function willow(origin,heading,size,detailed=false){
   const branchMesh=batch(),leafMesh=batch(),inner=batch();
   const woodBase=V(origin.x,world.ground(origin.x,origin.z),origin.z);
   const s=size,h=heading;
   const off=(point,dir,length,rise)=>step(point,dir,length*s,rise*s);
   const foot=off(woodBase,0,0,-.41),fork=off(woodBase,h+.4,.57,1.87);
   const spine=off(fork,h-1.15,.62,1.3),heart=off(spine,h+.53,.64,1.65);
   branch(branchMesh,[foot,off(woodBase,h,.1,.42),off(fork,h+2.47,.19,-.44),
     fork,off(fork,h-1.08,.6,.72),spine,heart,off(heart,h+2,.9,.97)],
     [.66,.49,.395,.345,.27,.22,.124,.045].map(q=>q*s),17,13);
   // Fluted buttress roots follow the real banks and dip into the wet sand.
   for(let i=0;i<9;i++){
     const a=h+tau*i/9+r(-.27,.27),len=r(1.05,2.3);
     const end=off(woodBase,a,len,0);
     end.y=world.ground(end.x,end.z)-.10;
     const apex=off(woodBase,a-.08,.67,.25);
     const shoulder=off(woodBase,a+.11,len*.75,.065);
     shoulder.y=world.ground(shoulder.x,shoulder.z)+.13*s;
     branch(branchMesh,[off(woodBase,h,.19,r(.74,1.27)),apex,shoulder,end],
       [.22*s,.16*s,.093*s,.028*s],7,6);
   }
   // One central tuft and eight asymmetric boughs, each bifurcating at the
   // elbow. Vary the length of outermost streamers rather than clipping them
   // to the same plane.
   const tone=C(rand()>.35?0x90bf3a:0x6bbb51),tips=C(0xe6d842);
   const count=detailed?10:8;
   for(let j=0;j<count;j++){
     const v=j/(count-1),a=h+.43+j*2.40+r(-.31,.31);
     const base=j<3?fork:j<7?spine:heart;
     const spread=(j===0?3.94:r(2.95,3.86))*(1-.61*v*v);
     const height=j<3?r(3.33,4.78):j<7?r(4.86,6.18):r(6.1,7.48);
     const outer=off(base,a,spread,height-(base.y-woodBase.y)/s);
     const elbow=base.clone().lerp(outer,.37);
     elbow.x+=cos(a+1.5)*r(-.51,.51)*s;
     elbow.y-=.49*s;
     const wrist=base.clone().lerp(outer,.79);wrist.y+=.24*s;
     branch(branchMesh,[base,elbow,wrist,outer],[.196*s*(1-.46*v),.128*s,.077*s,.031*s],8,7);
     for(let k=0;k<3;k++){
       const source=k===0?elbow:wrist;
       const dir=a+(k-1)*1.13+r(-.27,.27);
       const p=k===1?outer:off(source,dir,r(.76,1.24),r(.38,1.13));
       if(k!==1){
         const knuckle=source.clone().lerp(p,.52);knuckle.y+=.2*s;
         branch(branchMesh,[source,knuckle,p],[.092*s,.048*s,.013*s],4,4);
       }
       const shade=r(.74,1.36)*(j<3?.85:1);
       const sprigs=detailed?13:10;
       const lower=k===0?r(.6,1.63):r(1.22,3.78);
       for(let b=0;b<sprigs;b++){
         const long=b%3>0;
         const azimuth=dir+b*2.4+r(-.25,.25);
         const hue=tone.clone().lerp(tips,v*.17+rand()**3*.51).multiplyScalar(shade*r(.68,1.44));
         if(!long)hue.lerp(C(0x19452f),.46);
         const reach=(long?r(.79,1.73):r(.47,1.81))*s;
         const arc=(long?r(.68,1.64):r(.82,1.47))*s;
         const length=long?lower*r(.67,1.31)*s:r(.29,1.01)*s;
         spray(b%3===0?inner:leafMesh,p,azimuth,reach,arc,length,
           (long?r(.55,1.23):r(1.35,1.89))*s,s,hue,long?b%3:3,r(-1.47,1.47));
       }
     }
   }
   const tree=new T.Group();grove.add(tree);
   branchMesh.finish('岩を抱く柳の根',tree,wood,true);
   shadowed.push(leafMesh.finish('風に揺れる柳の房',tree,leafMat,true));
   extra.push(inner.finish('小枝・柳の梢',tree,leafMat,false));
 }
 // Find the true shore rather than interpolating an ellipse. Small wiggles in
 // this same heightfield also determine the freeboard of the player's skiff.
 function rim(a,elevation=.52){
   let lo=8,hi=22;
   for(let i=0;i<17;i++){
     const t=(lo+hi)/2,x=-44+cos(a)*t,z=-14+sin(a)*t;
     if(world.coveBed(x,z)<elevation)lo=t;else hi=t;
   }
   return V(-44+cos(a)*hi,0,-14+sin(a)*hi);
 }
 function pass(x,d){
   const p=V(x,0,-10.5);
   while(world.coveBed(x,p.z)<.61&&abs(p.z+10.5)<10)p.z+=d*.05;
   return p;
 }
 for(const [a,lean,size,featured] of [
   [-2.45,.81,1.27,true],[-1.47,2.04,1.05,true],[-.66,2.69,.84,false],
   [3.10,-.54,.84,false],[2.26,-.44,1.03,false],[1.46,-1.77,.67,false]
 ])willow(rim(a),lean,size,featured);
 willow(pass(-26.7,-1),1.96,.78);
 willow(pass(-30.5,1),-1.96,.62);
 // A clear aperture around the boat in the diorama projection. No leaves
 // are clipped in the reflected view, eye-level fishing or the shadow map.
 const hull={value:V(-1,0,-1)};
 function aperture(m){
   const prev=m.onBeforeCompile;
   m.onBeforeCompile=shader=>{
     prev(shader);shader.uniforms.willowHull=hull;
     shader.vertexShader='uniform vec3 willowHull;varying vec3 willowSight;\n'+shader.vertexShader.replace('#include <project_vertex>',`
       #include <project_vertex>
       vec4 centre=modelViewMatrix*vec4(willowHull,1.);
       willowSight=vec3(mvPosition.xy-centre.xy, mvPosition.z-centre.z);
     `);
     shader.fragmentShader='varying vec3 willowSight;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
       #include <clipping_planes_fragment>
       if(cameraPosition.y>10.&&willowSight.z>.36&&length(willowSight.xy)<2.8){
         float gap=smoothstep(1.84,2.8,length(willowSight.xy));
         if(fract(dot(floor(gl_FragCoord.xy),vec2(.7481,.5612)))>gap) discard;
       }
     `);
   };
   m.customProgramCacheKey=()=>m===leafMat?'coveCanopy':'coveBark';
 }
 aperture(leafMat);aperture(wood);

 const groundCover=batch();
 function stone(p,radius){
   const h=world.ground(p.x,p.z);
   const sx=radius,sy=radius*r(.57,1.11),sz=radius*r(.69,1.21),seed=az();
   const sides=radius>.57?10:6,rows=radius>.57?6:4;
   const tone=C(0x64564b).lerp(C(0x497078),rand()).multiplyScalar(r(.77,1.48));
   for(let j=0;j<=rows;j++){
     const a=PI*j/rows,latitude=cos(a),rad=sin(a);
     for(let i=0;i<=sides;i++){
       const q=seed+tau*i/sides,dx=rad*cos(q),dz=rad*sin(q);
       const k=1+.099*sin(dx*5+seed)*cos(dz*8)+.08*sin(dz*6+latitude*3);
       const f=v=>Math.sign(v)*abs(v)**.78;
       const point=V(p.x+f(dx)*k*sx,h+sy*(f(latitude)*k-.25),p.z+f(dz)*k*sz);
       const moss=max(0,min(1,latitude*2.31-.69+sin(q*5+seed)*.45));
       const hue=tone.clone().lerp(C(0x8fb834),moss).multiplyScalar(k*max(.48,.86+latitude*.54));
       const id=groundCover.vertex(point,hue,point.x*.69+point.z*.24,point.y*.57+point.z*.43);
       if(i&&j){
         const last=id-sides-1;
         groundCover.ix.push(last-1,last,id,last-1,id,id-1);
       }
     }
   }
 }
 for(let i=0;i<54;i++){
   const a=r(.82,5.59),base=i<44?rim(a,r(.08,2.95)):pass(r(-29,-24),i%2?1:-1);
   for(let k=0;k<6;k++){
     const p=step(base,az(),k?r(.26,1.49):0,0);
     const q=world.coveBed(p.x,p.z);
     if(q<-.74||q>3.95||world.hollowBed(p.x,p.z)<.72)continue;
     stone(p,k?r(.11,.55):r(.43,1.18));
   }
 }
 // Broken belts of shade-loving shrubs soften the transition from the
 // bright strip of reeds to the darker evergreen ridge above it.
 const under=world.makeSprigs(grove,kit,false,clock);
 function thicket(x,z,size){
   const y=world.ground(x,z)-.053;
   if(y<.15)return;
   const tone=C(0x215a46).lerp(C(0x79a528),rand()*.87);
   const tips=C(rand()>.21?0xafd84f:0xe1c975);
   const count=Math.ceil(11+6*size);
   for(let j=0;j<count;j++){
     const a=j*2.4+r(-.22,.22),u=(j+rand())/count;
     const length=size*(1.1-u*.72)*r(.58,1.27),rise=size*(.39+.94*u)*r(.87,1.31);
     const col=tone.clone().lerp(tips,u**3*.54).multiplyScalar(r(.72,1.47)*(.67+u*.82));
     under.spray(x,y,z,a,rise,length,size*r(.41,.7),col,.088*size,r(-.57,.57));
   }
 }
 for(let i=0;i<129;i++){
   const a=r(.82,5.59),base=i<104?rim(a,r(1.12,4.42)):pass(r(-30,-24),i%2?1:-1);
   if(i>=104)base.z+=Math.sign(base.z+10.5)*r(.51,2.01);
   if(world.ground(base.x,base.z)<.24)continue;
   stone(base,r(.59,1.21));
   for(let j=0;j<4;j++){
     const p=step(base,az(),r(.23,1.83),0);
     const q=world.coveBed(p.x,p.z);
     if(q>.53)thicket(p.x,p.z,r(.26,1.16)*min(1.31,.43+.47*q));
   }
 }
 for(let j=0;j<27;j++){
   const base=rim(r(-2.42,-1.31),r(.77,5.56));
   thicket(base.x,base.z,r(.61,1.69));
 }
 under.finish();
 const rockGrain=kit.paint(256,256,(c,w,h)=>{
   c.fillStyle='#aaa9a3';c.fillRect(0,0,w,h);
   for(let i=0;i<9000;i++){
     c.fillStyle=i%3?'#27302150':'#fffbdd88';
     c.beginPath();c.ellipse(rand()*w,rand()*h,.65+rand()**4*5,.42+rand()**3*1.91,az(),0,tau);c.fill();
   }
 });
 groundCover.finish('柳の下の苔むす石',grove,new T.MeshLambertMaterial({map:rockGrain,vertexColors:true,side:T.DoubleSide}),true);
 function update(t,dt,boat,night,quality,season){
   grove.visible=boat.x<7&&boat.z>-49;
   if(!grove.visible)return;
   hull.value.set(boat.x,.4,boat.z);
   clock.value=t;calendar.value=season>=0?season:1;dusk.value=night;
   for(const o of extra)o.visible=!quality;
   for(const o of shadowed)o.castShadow=!quality;
 }
 return {update};
};
