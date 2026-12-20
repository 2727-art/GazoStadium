'use strict';
// The plants, shoreline, village and snow share the lake's two live views.
// Local coordinates on these meshes are already in metres after batching.
window.createSeasons=function(scene,kit){
 const T=THREE,{sin,cos,PI}=Math,tau=2*PI;
 const random=kit.rng(277421),season={value:-1};
 const effects=new T.Group();effects.name='湖の四季・花びらと雪';effects.visible=false;scene.add(effects);
 const bindings=[],variants=new Map(),branches=[];
 const cover=`
   float patchiness=.42*sin(position.x*1.98+position.z*2.93)+.32*sin(position.z*4.71-position.x)+.26*cos(position.x*9.+position.y*17.);
   float sunward=normal.y+.076*patchiness;
   vec3 frost=vec3(.76,.917,1.1)*(.98+.12*patchiness);
 `;
 // Colour the individual blades before lighting so the undersides keep
 // their depth, and the reflected forest has exactly the same gradation.
 const broadleaf=`
   float hue=.5+.29*sin(position.x*.94+position.z*.67)+.21*cos(position.y+position.z*1.84);
   float bud=clamp(.08+pow(max(.0,dot(color.rgb,vec3(.25,.6,.15))),.64)*1.43,.08,1.34);
   if(calendar<.5){
     vec3 sakura=mix(vec3(1.,.138,.246),vec3(1.54,1.08,1.14),smoothstep(.16,.94,bud+.22*hue));
     float bloom=smoothstep(.33,.6,position.y)*smoothstep(-.02,.22,hue+.23*step(.0,position.z-5.));
     vColor.rgb=mix(vec3(.21,.51,.065),sakura,bloom)*bud;
   }else if(calendar<1.5){
     vColor.rgb=mix(vec3(.009,.191,.079),vec3(.39,.73,.038),hue)*bud;
   }else if(calendar<2.5){
     vColor.rgb=mix(vec3(.59,.016,.007),vec3(1.36,.51,.022),hue*hue)*bud;
   }else{
     vColor.rgb=mix(vec3(.024,.068,.133),vec3(1.07,1.25,1.54),smoothstep(.12,.92,bud+.18*hue));
   }`;
 const evergreen=`
   float needle=clamp(pow(max(.0,color.g),.67)*1.72,.13,1.14);
   if(calendar<.5)vColor.rgb=mix(vec3(.042,.256,.144),vec3(.299,.57,.12),needle)*needle;
   else if(calendar<1.5)vColor.rgb=vec3(.065,.345,.115)*needle;
   else if(calendar<2.5){
     float gold=smoothstep(-.24,.61,sin(position.x*.77+position.z*.47)+.41*cos(position.z));
     vColor.rgb=mix(vec3(.075,.222,.087),vec3(.87,.22,.013),gold)*needle;
   }else{
     vColor.rgb=mix(vec3(.018,.05,.085),vec3(1.,1.14,1.31),smoothstep(.14,1.04,needle+.11*sin(position.z*3.)));
   }`;
 const meadow=`
   bool flower=color.b>color.g;
   float fresh=clamp(dot(color.rgb,vec3(.31,.78,.25)),.06,.9);
   if(calendar<.5)vColor.rgb=flower?vec3(1.32,.48,.81)*fresh:vec3(.56,1.07,.13)*fresh;
   else if(calendar<1.5)vColor.rgb=flower?color.rgb:vec3(.26,.93,.087)*fresh;
   else if(calendar<2.5)vColor.rgb=mix(vec3(.76,.128,.032),vec3(1.18,.68,.082),fresh)*fresh;
   else vColor.rgb=mix(vec3(.092,.16,.236),vec3(1.,1.29,1.55),fresh);
 `;
 const warmGround=`
   float land=smoothstep(.01,.32,position.y);
   if(calendar<.5)vColor.rgb*=mix(vec3(1.),vec3(1.12,1.04,.77),land);
   else if(calendar<1.5)vColor.rgb*=mix(vec3(.66,1.19,1.11),vec3(.69,1.04,.72),land);
   else if(calendar<2.5)vColor.rgb=mix(color.rgb,color.rgb*vec3(1.43,.69,.43),land);
   else{
     ${cover}
     float warm=length(position.xz-vec2(3.,4.8))-.14*patchiness;
     float snow=smoothstep(.017,.189,position.y+patchiness*.11)*smoothstep(1.04,2.01,warm);
     vColor.rgb=mix(color.rgb*vec3(.6,.83,1.02),frost*1.12,snow);
   }`;
 const stone=`
   if(calendar>2.5){
     ${cover}
     float snow=smoothstep(.27,.65,sunward)*smoothstep(.05,.46,position.y);
     vColor.rgb=mix(color.rgb*vec3(.64,.76,.91),frost*1.52,snow);
   }`;
 const house=`
   if(calendar>2.5){
     ${cover}
     // Stones and logs close to the fire stay clear of snow.
     float bank=smoothstep(1.,1.6,length(position.xz-vec2(3.,4.8)));
     float snow=bank*smoothstep(.61,.93,sunward)*smoothstep(.4,.55,position.y);
     vColor.rgb=mix(color.rgb,frost*1.7,snow);
   }`;
 // Each pier plank spans the entire walkway. Keep the centre worn at
 // fragment resolution, preserving the original timber grain throughout.
 const deck=`
   if(calendar>2.5&&abs(board.y-.55)<.004&&board.z<1.01&&board.z>-5.01){
     float pathWidth=min(abs(board.x+4.),abs(board.x-11.));
     float grit=.083*sin(board.z*6.-board.x*3.8)+.056*sin(board.x*21.+board.z*33.);
     float track=1.-smoothstep(.028,.53,pathWidth+grit);
     diffuseColor.rgb*=mix(vec3(1.),vec3(.56,.44,.37),track);
   }`;
 const roof=`
   if(calendar>2.5){
     ${cover}
     float top=smoothstep(.15,.72,abs(sunward));
     vColor.rgb=mix(color.rgb,frost*(.91+.45*uv.y),.68+.32*top);
   }`;
 const hills=`
   if(calendar>2.5){
     ${cover}
     float high=smoothstep(3.,13.,position.y+1.5*patchiness);
     vColor.rgb=mix(color.rgb,frost*vec3(1.05,.87,.78),high*(.48+.52*abs(sunward)));
   }`;
 function dress(mesh,key,code){
   const original=mesh.material;
   if(!original?.vertexColors||!mesh.geometry.attributes.color)return;
   let m=variants.get(original);
   if(!m){
     m=original.clone();variants.set(original,m);
     const program=original.customProgramCacheKey();
     m.customProgramCacheKey=()=>program+'-seasons-'+key;
     m.onBeforeCompile=(shader,r)=>{
       original.onBeforeCompile(shader,r);
       shader.uniforms.calendar=season;
       shader.vertexShader='uniform float calendar;\n'+shader.vertexShader
         .replace('#include <color_vertex>','#include <color_vertex>\n'+code);
       if(key==='house'&&original.roughnessMap){
         shader.vertexShader='varying vec3 board;\n'+shader.vertexShader
           .replace('#include <begin_vertex>','#include <begin_vertex>\nboard=position;');
         shader.fragmentShader='uniform float calendar; varying vec3 board;\n'+shader.fragmentShader
           .replace('#include <color_fragment>','#include <color_fragment>\n'+deck);
       }
       if(key==='rocks'){
         // A snow crust hides the summer moss, not the cliff's silhouette.
         shader.fragmentShader='uniform float calendar;\n'+shader.fragmentShader
           .replace('moss*.9','moss*(calendar>2.5?0.:.9)');
       }
     };
     if(key==='leaf')branches.push([m,original.map]);
   }
   bindings.push({mesh,original,m});
 }
 const presets=[
   ['枝先の木の葉','leaf',broadleaf],['Shore • orchard','tree','if(sway>.001){'+broadleaf+'}'],
   ['松の枝葉','pine',evergreen],['Shore • meadow','flowers',meadow],
   ['島と岸辺の草','grass',meadow],['Shore • waterlilies','pads',`if(calendar>1.5){${meadow}}`],['湖床と砂浜','bank',warmGround],
   ['花崗岩の岸壁','rocks',stone],['湖岸・山林・一本松','woods',stone],['遠山','peaks',hills]
 ];
 for(const [name,key,code] of presets)scene.traverse(node=>{
   if(node.name===name)node.traverse(mesh=>{if(mesh.isMesh)dress(mesh,key,code);});
 });
 const village=scene.getObjectByName('湖畔の建物と桟橋');
 for(const obj of village?.children||[]){
   if(obj.name==='瓦屋根')dress(obj,'roof',roof);
   else if(obj.name==='軒下の花')dress(obj,'porch',meadow);
   else if(!obj.material.emissive?.getHex())dress(obj,'house',house);
 }

 // Cutouts for the bent, wind-driven sprigs and separate airborne instances.
 // Keep each petal and each maple split readable in the nearest metre.
 function petal(c,x,y,r,a){
   c.save();c.translate(x,y);c.rotate(a);c.scale(r,r);
   const tone=c.createLinearGradient(0,0,0,1);
   tone.addColorStop(0,'#f26791');tone.addColorStop(.54,'#ffbbd3');tone.addColorStop(1,'#fff5fb');
   c.fillStyle=tone;
   c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-.59,.48,-.36,1.24,-.081,.98);
   c.lineTo(0,.89);c.lineTo(.081,.98);c.bezierCurveTo(.36,1.24,.59,.48,0,0);c.fill();
   c.lineWidth=.017;c.strokeStyle='#e873a06b';
   for(let j=-1;j<=1;j++){
     c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(.061*j,.44,.16*j,.86);c.stroke();
   }
   c.restore();
 }
 function maple(c,x,y,r,a){
   c.save();c.translate(x,y);c.rotate(a);c.scale(r,r);
   c.lineWidth=.025;c.strokeStyle='#e6a73e';c.beginPath();c.moveTo(0,-.54);c.lineTo(0,.1);c.stroke();
   for(let j=-3;j<=3;j++){
     c.save();c.rotate(j*.576);c.scale(1,1-.133*Math.abs(j));
     c.fillStyle=j%2?'#ffa352':'#fff18f';c.beginPath();c.moveTo(0,-.07);
     c.lineTo(-.117,.18);c.lineTo(-.183,.46);c.lineTo(-.09,.404);c.lineTo(-.14,.702);c.lineTo(-.083,.652);
     c.lineTo(0,1);c.lineTo(.093,.631);c.lineTo(.126,.69);c.lineTo(.087,.38);c.lineTo(.156,.45);c.lineTo(.09,.14);c.closePath();c.fill();
     c.lineWidth=.014;c.strokeStyle='#c55817';c.beginPath();c.moveTo(0,0);c.lineTo(0,.879);c.stroke();c.restore();
   }
   c.restore();
 }
 function texture(draw,size=128){
   const m=kit.paint(size,size,draw);
   m.wrapS=m.wrapT=T.ClampToEdgeWrapping;return m;
 }
 const bloom=texture(c=>{
   c.strokeStyle='#b67964';c.lineWidth=4;c.beginPath();c.moveTo(128,256);c.lineTo(128,17);c.stroke();
   for(let i=0;i<16;i++){
     const s=i%2?1:-1,y=240-i*12,x=128+s*(36+random()*60)*(1-i*.019);
     c.lineWidth=2;c.beginPath();c.moveTo(128,y);c.lineTo(x,y-38);c.stroke();
     for(let j=0;j<10;j++){
       const f=random(),u=128+f*(x-128)+22*random()-11,v=y-38*f-17*random();
       const a=random()*tau,rad=7+11*random();
       c.globalAlpha=.77+.23*random();
       for(let k=0;k<5;k++)petal(c,u,v,rad,a+k*tau/5);
       c.fillStyle='#ffe7a3';c.beginPath();c.arc(u,v,rad*.18,0,tau);c.fill();
     }
   }
 },256);
 // Clusters at dock edges. Snow catches on ropes and raised posts, then
 // hangs in uneven beads along the exposed tiles and the handrail.
 const snow=new T.Group();
 const snowMat=new T.MeshStandardMaterial({color:0xddeeff,roughness:.91});
 const cap=new T.SphereGeometry(1,12,7);
 const frostMat=new T.MeshStandardMaterial({color:0xcde6f4,roughness:.26});
 const spike=new T.ConeGeometry(1,1,6);
 function drift(x,y,z,w,h,d){
   const o=new T.Mesh(cap,snowMat);o.scale.set(w,h,d);o.position.set(x,y,z);snow.add(o);
 }
 function ice(x,y,z,l,w){
   const o=new T.Mesh(spike,frostMat);o.position.set(x,y-.5*l,z);o.rotation.z=PI+(random()-.5)*.14;
   o.scale.set(w,l,w);snow.add(o);
 }
 for(const x of [-4,11]){
   for(const sign of [-1,1]){
     for(const z of [sign>0?-4.02:-4.85,-2.96,-1.06,.84]){
       const y=z===-4.85?1.09:.954;
       drift(x+sign*.91,y+.025,z,.143,.061,.139);
     }
     for(let j=0;j<18;j++){
       const z=-4.8+j*.307;
       drift(x+sign*(.86+random()*.024),.542,z,.11+random()*.067,.035+random()*.063,.27);
     }
   }
 }
 for(const [x,z,w,h] of [[-6,2.32,9.02,3.41],[11,3.32,7.02,3.12]]){
   for(let i=0;i<w*11;i++){
     const a=i/11-w*.5;
     const y=h+.29*(2*a/w)**6;
     drift(x+a,y,z-.06,.157,.105+random()*.058,.164);
     if(random()<.52)ice(x+a,y-.061,z-.11,.104+random()**2*.42,.023+random()*.027);
   }
 }
 for(const [x,w] of [[-9.89,4.86],[-2.97,.86]]){
   for(let j=0;j<w*10;j++)drift(x+j*.1,1.247,1.053,.123,.04+random()*.034,.078);
 }
 kit.batch(snow);effects.add(snow);

 // Seed a volume in front of the original optical axis. Simulation happens
 // in metres. A petal can pass behind a branch and settle on the lake.
 const textures=[
   texture(c=>petal(c,64,7,106,0)),
   texture(c=>{
     const g=c.createRadialGradient(64,64,1,64,64,64);
     g.addColorStop(0,'#ffffd8');g.addColorStop(.11,'#fffa96');g.addColorStop(.27,'#ffdc6090');g.addColorStop(.61,'#ffe75535');g.addColorStop(1,'#ffe95300');
     c.fillStyle=g;c.fillRect(0,0,128,128);
   }),
   texture(c=>maple(c,64,81,68,PI)),
   texture(c=>{
     const g=c.createRadialGradient(63,64,3,65,66,58);
     g.addColorStop(0,'#ffffff');g.addColorStop(.35,'#e2eeffed');g.addColorStop(.7,'#dceaff8a');g.addColorStop(1,'#daedff00');
     c.fillStyle=g;c.fillRect(0,0,128,128);
   })
 ];
 const plane=new T.PlaneGeometry(1,1);
 const pollen=new T.MeshBasicMaterial({map:textures[0],alphaTest:.29,side:T.DoubleSide,transparent:true,depthWrite:true});
 const motes=new T.InstancedMesh(plane,pollen,900);
 motes.frustumCulled=false;motes.instanceMatrix.setUsage(T.DynamicDrawUsage);
 motes.renderOrder=3;effects.add(motes);
 const pose=new T.Object3D(),forward=new T.Vector3();
 // Full radiance in the direct view and in the reflection. Occlusion is
 // resolved by the same depth buffer used for the tackle, hull and water.
 const palettes=[
   [0xfff4fa,0xffbcd4,0xffe9f3,0xfff8ff],
   [0xffffc3,0xe7ff87,0xffdb68,0xfffdc3],
   [0xffa21e,0xe54010,0xfc4819,0xff7822],
   [0xfdfefe,0xeef7ff,0xdbe7ff,0xffffff]
 ].map((row,k)=>row.map(x=>new T.Color(x).multiplyScalar([1.63,2.07,1.05,1.31][k])));
 const seeds=Array.from({length:motes.count},()=>({
   d:random()**1.52,x:random()*2-1,y:random(),r:.51+.99*random(),a:random()*tau,b:random()*tau,
   v:.72+random()*.57,twist:random()*2-1
 }));
 function scatter(k,time,cam,light,calm,weather){
   const summer=k===1,winter=k===3;
   const wind=time*(calm?.16:1);
   const dawn=weather!==undefined;
   const live=dawn&&scene.userData.skyBlend;
   const intensity=live?(winter?live.snow:.73-.45*live.rain):
     dawn?(weather===3?(season.value===3?1:.51):weather===2?.28:.73):1;
   const n=Math.ceil([377,52,183,863][k]*(light?.64:1)*intensity);
   const fall=[.097,.05,.086,.161][k],span=[.055,.073,.124,.035][k];
   const f=1/cam.projectionMatrix.elements[5];
   cam.getWorldDirection(forward);forward.y=0;forward.normalize();
   const dx=forward.x,dz=forward.z;
   let visible=0;
   for(let i=0;i<n;i++){
     const {d,x,y,r,a,b,v,twist}=seeds[i];
     const reach=(dawn?2.06:summer?1.8:1.32)+d*(summer?10:15);
     const breadth=reach*f*cam.aspect;
     const c=x*(breadth*1.12+.28);
     const high=Math.max(3.1,cam.position.y+reach*f*.86);
     const phase=(y+wind*v*fall)%1;
     const pulse=wind*v+a;
     let h=(1-phase)*high;
     let tilt=.64*cos(pulse*2.14),size=span*r;
     let roll=b+wind*twist*1.51;
     const afloat=!summer&&!winter&&(i%3===2||h<.09);
     if(afloat){
       h=.027+.007*sin(pulse*2.41);tilt=-PI/2+.11*sin(pulse*3);
       size*=1.19;roll=b+.59*sin(pulse*.67);
     }else if(summer){
       h=.13+.52*sin(pulse*.46)**2+1.37*y*y;
       size*=.14+.86*(.55+.45*sin(pulse*2.34))**3;
       tilt=0;
     }else{
       size*=Math.min(1,phase*13,h*10+.05);
       if(winter)tilt*=.49;
     }
     const sweep=c+sin(pulse*.93)*.43+sin(pulse*2.13)*.078;
     const u=cam.position.x+dx*reach-dz*sweep;
     const w=cam.position.z+dz*reach+dx*sweep;
     if(afloat&&lakeWorld.ground(u,w)>.035)continue;
     // The terrace is sheltered. Do not thread airborne flakes through
     // the tea service, cat, or the window behind the two seats.
     if(dawn&&w>.75&&u>-10.5&&u<-2.15)continue;
     pose.position.set(u,h,w);
     pose.quaternion.copy(cam.quaternion);
     if(afloat){
       pose.rotation.set(tilt,0,roll);
     }else{
       pose.rotateZ(roll);pose.rotateX(tilt);
       if(!winter&&!summer)pose.rotateY(twist*sin(pulse*3.6));
     }
     pose.scale.setScalar(size);pose.updateMatrix();
     motes.setMatrixAt(visible,pose.matrix);motes.setColorAt(visible,palettes[k][i%4]);visible++;
   }
   motes.count=visible;motes.instanceMatrix.needsUpdate=true;
   if(visible)motes.instanceColor.needsUpdate=true;
 }
 // The bank opposite the veranda has a row of leaning cherry trees. Branches
 // carry both blossom sprays and the summer foliage, sharing one wind rig.
 let grove;
 function makeGrove(){
   const row=new T.Group(),wood=new T.Group(),clock={value:0};
   const rng=kit.rng(1048),sprigs=lakeWorld.makeSprigs(row,kit,false,clock);
   const brown=new T.MeshStandardMaterial({color:0x51322c,roughness:.89});
   const branch=new T.CylinderGeometry(.67,1,1,7),up=new T.Vector3(0,1,0),dir=new T.Vector3();
   const v=(x,y,z)=>new T.Vector3(x,y,z);
   function limb(a,b,r){
     const m=new T.Mesh(branch,brown);
     dir.subVectors(b,a);m.position.lerpVectors(a,b,.5);
     m.scale.set(r,dir.length()+.06,r);m.quaternion.setFromUnitVectors(up,dir.normalize());
     wood.add(m);
   }
   for(const [x,z,s] of [[-24.23,-6.66,1.02],[-23.51,-8.5,.85],[-21.23,-17.83,1.23],[-20.29,-20.41,.92],[-21.79,-24.85,1.24],[-12,-43,1.2],[3,-46,1.35]]){
     const root=v(x,lakeWorld.ground(x,z)-.21,z);
     const knee=root.clone().add(v(.12,.62,.07*sin(z)).multiplyScalar(s));
     const elbow=root.clone().add(v(.18,1.24,.19*cos(x)).multiplyScalar(s));
     limb(root,knee,s*.245);limb(knee,elbow,s*.166);
     for(let j=0;j<5;j++){
       const a=j*1.257+x,foot=root.clone().add(v(.41*cos(a),-.12,.41*sin(a)).multiplyScalar(s));
       limb(knee,foot,s*.086);
     }
     const fork=elbow.clone().add(v(.36,1.08,-.25).multiplyScalar(s));
     limb(elbow,fork,s*.126);
     for(let i=0;i<13;i++){
       const a=i*2.4+rng()*.53,r=s*(1.78-i*.116)*(.76+.41*rng());
       const start=elbow.clone().lerp(fork,Math.min(1,.112*i));
       const end=fork.clone().add(v(r*cos(a),s*(.26+i*.114+.32*rng()),r*sin(a)));
       const turn=start.clone().lerp(end,.63);turn.y-=.21*s;
       limb(start,turn,.075*s);limb(turn,end,.039*s);
       for(let j=0;j<32;j++){
         const d=s*(.15+.96*rng()),az=2.41*j+a;
         const c=new T.Color(0xffffff).multiplyScalar((.67+.42*rng())*(.76+i*.038));
         sprigs.spray(end.x,end.y,end.z,az,(rng()-.58)*s,d,.41*s,c,.12*s,rng()*1.51-.755);
       }
     }
   }
   sprigs.finish();const crown=row.children[0],leaves=crown.material.map;
   kit.batch(wood);row.add(wood);effects.add(row);
   const tint=[0xffecf8,0x9fcc5b,0xff6530,0xe3efff];
   return (k,t,calm,show)=>{
     row.visible=show;if(!show)return;
     clock.value=t*(calm?.16:1);
     crown.material.map=k===0?bloom:leaves;
     crown.material.color.setHex(tint[k]).multiplyScalar(k===0?1.33:1.11);
   };
 }
 let particle=-1;
 function apply(k,t,camera,lightweight=false,calm=false,weather,afloat=false){
   if(k!==season.value){
     if(!effects.visible)for(const {mesh,m} of bindings)mesh.material=m;
     season.value=k;effects.visible=true;snow.visible=k===3;
     for(const [m,tex] of branches)m.map=k===0?bloom:tex;
   }
   // Ground cover follows the calendar, precipitation follows the weather.
   // The four-season picture frame retains its original winter snowfall.
   if(weather!==undefined&&!afloat)grove??=makeGrove();
   grove?.(k,t,calm,weather!==undefined&&!afloat);
   const live=weather!==undefined&&scene.userData.skyBlend;
   const falling=!live&&weather===3?3:k;
   motes.visible=weather===undefined||k!==3||(live?live.snow>.001:weather===3);
   if(!motes.visible)return;
   if(particle!==falling){
     particle=falling;
     pollen.map=textures[falling];pollen.alphaTest=falling===1?.049:falling===3?.15:.35;
     pollen.blending=falling===1?T.AdditiveBlending:T.NormalBlending;
   }
   scatter(falling,t,camera,lightweight,calm,weather);
 }
 function clear(){
   if(!effects.visible)return;
   effects.visible=false;season.value=-1;
   for(const {mesh,original} of bindings)mesh.material=original;
 }
 return {apply,clear};
};
