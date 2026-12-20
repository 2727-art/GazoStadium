'use strict';
// Bedtime uses the west daybed, the existing tea light and the actual window.
// The throw is draped over the curved front of the upholstered seat in metres.
window.createNightRoom=function(kit,scene,cat,{hemi,sun,skylight,table,lanterns,dust}){
 const T=THREE,{PI,sin,cos,max,min,exp}=Math;
 const ease=x=>(x=min(1,max(0,x)),x*x*(3-2*x));
 const fade=(x,a,b)=>ease((x-a)/(b-a));
 const mix=(a,b,f)=>a+(b-a)*f;
 const vec=(...a)=>new T.Vector3(...a);
 const eye=vec(),focus=vec(),tmp=vec(),tint=new T.Color();
 const back=lanterns[0];
 const skyColor=hemi.color.clone(),floorColor=hemi.groundColor.clone();
 const key=sun.position.clone(),glow=table.position.clone(),rim=back.position.clone();
 const flame=table.color.clone(),rimColor=back.color.clone();
 const specks=dust.material.opacity;
 // Seasonal light enters the real north window. Mist, rain and snow
 // redistribute it from the direct beam into diffuse light over the bed.
 const seasons=[
   {beam:0xffc8af,sky:0xcad9ff,bounce:0xffbbac,rim:0xffb69d,cloth:0xffedf5},
   {beam:0xffebc4,sky:0xaadfff,bounce:0xffe1a5,rim:0xffe7ac,cloth:0xe7fff8},
   {beam:0xffb369,sky:0xd2c5fd,bounce:0xffaa78,rim:0xff9a56,cloth:0xffe6cf},
   {beam:0xffe5d0,sky:0xa8caff,bounce:0xc5deff,rim:0xb3e5ff,cloth:0xe3f3ff}
 ];
 const skies=[
   {direct:1,fill:1,beam:1,tint:0xfffaff,haze:0},
   {direct:.38,fill:1.19,beam:.24,tint:0xc5deeb,haze:.58},
   {direct:.29,fill:.83,beam:0,tint:0x97bcde,haze:.72},
   {direct:.42,fill:1.33,beam:0,tint:0xb3d9ff,haze:.78},
   {direct:.47,fill:1.12,beam:.09,tint:0xc6d4e6,haze:.51}
 ];
 const diffuse=new T.Color();
 let stage='',seconds=0,p=0,calm=false,rain=false,season,sky,throwRug,shafts,motes,weight,shading;
 const bedside=new T.Group();bedside.visible=false;
 const pawMarks=[-1,1].map(s=>{
   const mesh=new T.Mesh(new T.PlaneGeometry(.215,.18),new T.MeshBasicMaterial({
     map:kit.halo,color:0x120a08,transparent:true,opacity:.84,depthWrite:false
   }));
   mesh.rotation.x=-PI/2;mesh.renderOrder=1;bedside.add(mesh);
   return {s,mesh};
 });
 function weave(){
   const cloth=kit.paint(768,1024,(c,w,h)=>{
     const gen=kit.rng(776);
     c.fillStyle='#18324b';c.fillRect(0,0,w,h);
     // A field of overlapping, individually stitched waves.
     for(let j=-1;j<24;j++)for(let i=-1;i<9;i++){
       const x=(i+(j%2)*.5)*96,y=48*j;
       c.fillStyle=j%2?'#294f67':'#27425d';
       c.beginPath();c.arc(x,y,48,-PI,0);c.fill();
       c.setLineDash([4,1.2]);
       for(let r=10;r<49;r+=9){
         c.strokeStyle=r>44?'#ba9971':r<22?'#658397':'#568b99';
         c.lineWidth=r>44?2.3:1.9;c.beginPath();c.arc(x,y,r,-PI,0);c.stroke();
       }
     }
     c.setLineDash([]);
     for(const [d,b,color] of [[14,30,'#af7449'],[28,11,'#ffd68b'],[45,21,'#162941'],[56,4,'#e2bc7d'],[64,3,'#cca570']]){
       c.strokeStyle=color;c.lineWidth=b;c.strokeRect(d,d,w-2*d,h-2*d);
     }
     c.strokeStyle='#f4dfb2';c.lineWidth=4;c.setLineDash([7,5]);c.strokeRect(12,12,w-24,h-24);
     c.fillStyle='#fdd084';
     for(let x=44;x<w-42;x+=20){
       for(const y of [44,h-44]){
         c.save();c.translate(x,y);c.rotate(PI/4);c.fillRect(-4,-4,8,8);c.restore();
       }
     }
     for(let i=0;i<w;i+=3){c.fillStyle='#08172938';c.fillRect(i,0,1,h);}
     for(let i=0;i<h;i+=3){c.fillStyle='#ffe9b62d';c.fillRect(0,i,w,1);}
     for(let i=0;i<12000;i++){c.fillStyle='#f6eccc42';c.fillRect(w*gen(),h*gen(),1,gen()*5);}
   });
   const g=new T.PlaneGeometry(1,1,90,72),a=g.attributes.position,uv=g.attributes.uv;
   const ao=new T.BufferAttribute(new Float32Array(3*a.count),3);
   for(let i=0;i<a.count;i++){
     const u=uv.getX(i)-.5,v=1-uv.getY(i);
     const drop=fade(v,.54,.91),bend=fade(v,.54,.74)*PI/2;
     const ripple=.52*sin(21*u+v)+.24*cos(43*u-2*v)+.21*sin(56*u-1.9*v);
     const x=-3.457+min(v,.54)*.978+.111*sin(bend)+.021*drop*ripple;
     const z=-.61-.847*u+.013*sin(8*v+3*u)+.011*drop*cos(u*17);
     const hem=max(0,v-.74);
     const edge=fade(Math.abs(u),.22,.51);
     const y=.5815-.102*(1-cos(bend))-.834*hem+.011*(ripple+.93)*(edge+drop)+.002*edge;
     a.setXYZ(i,x,y,z);
     const shade=1-.88*exp(-((x+3.087)**2*24+(z+.606)**2*20))
       -.26*exp(-((x+2.95)**2*227+(z+.694)**2*62));
     ao.setXYZ(i,shade,shade,shade);
   }
   g.setAttribute('color',ao);g.computeVertexNormals();
   shading=ao.array.slice();weight=1;
   const m=new T.MeshStandardMaterial({map:cloth,bumpMap:cloth,bumpScale:.0018,
     roughness:.93,vertexColors:true,side:T.DoubleSide,transparent:true});
   m.forceSinglePass=true;
   const blanket=new T.Mesh(g,m);
   blanket.name='青海波のひざ掛け';blanket.receiveShadow=true;
   bedside.add(blanket);scene.add(bedside);return blanket;
 }
 // A soft contact under the two front paws follows the curl and stretch.
 function contact(f){
   const age=cat.form*.5,scale=.0119;
   const wgt=stage==='rise'?1-fade(seconds,.22,.46):1;
   if(weight!==wgt){
     const {color}=throwRug.geometry.attributes;
     for(let i=0;i<shading.length;i++)color.array[i]=mix(1,shading[i],wgt);
     color.needsUpdate=true;weight=wgt;
   }
   const q=stage==='settle'?seconds:9;
   const w=stage==='wake'?seconds:stage==='morning'||stage==='rise'?6.5:0;
   const curl=fade(q,6.12,8.19)*(1-fade(w,1.24,3.31));
   const fold=fade(q,6.24,8.55)*(1-fade(w,3.87,5.47));
   const stretch=fade(w,1.67,3.11)*(1-fade(w,3.58,4.96));
   const z=scale*(8.37*(1+.1*age)+(4.96+1.58*age)*fold+(2.06-.34*age)*stretch);
   for(const {s,mesh} of pawMarks){
     const x=scale*(s*3.15*(1+.19*age)+5.62*(1+.23*age)*curl);
     mesh.position.set(-3.111+z*.98-x*.199,.584,-.608-x*.98-z*.199);
     mesh.material.opacity=.91*f*wgt;
   }
 }
 // The two bright bands start at the upper window rails. Backlit dust
 // drifts independently within the light; both disappear on wet mornings.
 function daylight(){
   const ray=kit.paint(128,256,(c,w,h)=>{
     const g=c.createLinearGradient(0,0,0,h);
     for(const [s,a] of [[0,0],[.19,.14],[.42,.81],[.6,1],[.85,.18],[1,0]])
       g.addColorStop(s,'rgba(255,255,255,'+a+')');
     c.fillStyle=g;c.fillRect(0,0,w,h);
   });
   shafts=new T.MeshBasicMaterial({map:ray,color:0xffde8c,transparent:true,
     blending:T.AdditiveBlending,side:T.DoubleSide,depthWrite:false});
   shafts.forceSinglePass=true;
   for(const [x,y,h] of [[-1.13,2.104,.46],[-1.69,1.98,.81]]){
     const plane=new T.PlaneGeometry(),v=plane.attributes.position;
     for(let i=0;i<v.count;i++){
       const along=v.getX(i)+.5;
       v.setXYZ(i,x-3.17*along,y-2.33*along+v.getY(i)*h,-2.961+4.9*along);
     }
     const shaft=new T.Mesh(plane,shafts);shaft.renderOrder=2;bedside.add(shaft);
   }
   const rand=kit.rng(33),geo=new T.BufferGeometry();
   const coords=new T.Float32BufferAttribute(new Float32Array(48*3),3);
   for(let i=0;i<coords.count;i++){
     const d=rand();
     coords.setXYZ(i,-1.643-1.98*d+.55*rand(),1.62-1.36*d+.61*rand(),-2.86+3.13*d);
   }
   geo.setAttribute('position',coords);
   motes=new T.Points(geo,new T.PointsMaterial({map:kit.halo,color:0xffebb4,
     size:.015,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
   motes.renderOrder=3;bedside.add(motes);
 }
 function set(next,elapsed=0,progress=0,still=false,wet=false,climate=null){
   if(!next&&!stage)return;
   stage=next;seconds=elapsed;p=progress;calm=still;rain=wet;
   season=seasons[climate?.season];
   sky=skies[climate?.weather]||skies[wet?2:0];
   if(!throwRug){throwRug=weave();daylight();}
   bedside.visible=!!stage;
   if(!stage){
     hemi.color.copy(skyColor);hemi.groundColor.copy(floorColor);
     sun.position.copy(key);table.position.copy(glow);back.position.copy(rim);
     table.color.copy(flame);back.color.copy(rimColor);dust.material.opacity=specks;
   }
 }
 // Continuous light falloff. Keep the shadow map on the same directional
 // light, moving its grazing angle through the opening of the north window.
 function light(t){
   if(!stage)return;
   const day=stage!=='sleep'&&stage!=='settle';
   const f=stage==='settle'?fade(seconds,0,1.56):stage==='rise'?1-fade(p,.08,1):1;
   const dawn=day?(stage==='wake'?fade(p,0,.77):1):0;
   const dim=day?0:stage==='settle'?fade(p,.34,1):1;
   const warm=season?sky.direct:rain?.33:1;
   const alpha=stage==='rise'?1-fade(p,.48,.96):stage==='settle'?fade(seconds,0,.65):1;
   throwRug.material.color.setHex(season?.cloth??0xffffff);
   throwRug.material.opacity=alpha;contact(alpha);
   const beam=season?sky.beam:rain?0:1;
   const sunbeam=day?beam*(.13+.87*dawn)*f:0;
   shafts.visible=motes.visible=sunbeam>.001;
   shafts.color.setHex(season?.beam??0xffde8c);
   shafts.opacity=.036*sunbeam;motes.material.opacity=.88*sunbeam;
   if(motes.visible){
     const drift=calm?0:t;
     motes.position.set(.061*sin(drift*.71),.104*sin(drift*.47),.087*cos(drift*.61));
   }
   const breath=calm?0:.024*sin(t*2)+.017*sin(t*4.13);
   hemi.color.copy(skyColor).lerp(tint.setHex(day?0xb6d6ff:0x99b6ff),f);
   hemi.groundColor.copy(floorColor).lerp(tint.setHex(day?0xffcf97:0xb3a3bc),f);
   hemi.intensity=mix(hemi.intensity,day?.85+.21*dawn:.55-.19*dim,f);
   sun.position.copy(key).lerp(tmp.set(4.25,day?3.04+.24*dawn:3.12,-6.61),f);
   sun.color.lerp(tint.setHex(day?(rain?0xfff4e8:0xffd094):0x97cbff),f);
   sun.intensity=mix(sun.intensity,day?(1.16+1.45*dawn)*warm:.59-.21*dim,f);
   skylight.intensity=mix(skylight.intensity,day?4.02+.87*dawn:.67,f);
   table.position.copy(glow).lerp(tmp.set(-2.54,1.11,-1.76),f);
   table.color.copy(flame).lerp(tint.setHex(day?0xffc774:0xff9e50),f);
   table.intensity=mix(table.intensity,(day?.66:2.42-.69*dim)*(1+breath),f);
   back.position.copy(rim).lerp(tmp.set(-3.43,1.48,.137),f);
   back.color.copy(rimColor).lerp(tint.setHex(day?0xffce85:0x82bdff),f);
   back.intensity=mix(back.intensity,day?1.23:1.28-.43*dim,f);
   lanterns[1].intensity=mix(lanterns[1].intensity,day?2.18:1.39,f);
   dust.material.opacity=mix(specks,day?.49+.19*dawn:.16,f);
   if(season){
     // Keep the tea light warm on a wet night. At dawn let the fur catch
     // the new sky before the sun reaches the throw and the window seat.
     const morning=day?f*(.29+.71*dawn):0;
     diffuse.setHex(sky.tint);
     hemi.color.lerp(tint.setHex(season.sky).lerp(diffuse,sky.haze),morning);
     hemi.groundColor.lerp(tint.setHex(season.bounce).lerp(diffuse,sky.haze*.62),morning);
     hemi.intensity*=mix(1,sky.fill,morning);
     sun.color.lerp(tint.setHex(season.beam).lerp(diffuse,sky.haze),morning);
     skylight.color.lerp(tint.setHex(season.sky).lerp(diffuse,sky.haze),day?f*.68:f*.24);
     skylight.intensity*=mix(1,sky.fill,morning);
     back.color.lerp(tint.setHex(season.rim).lerp(diffuse,sky.haze),day?f:f*.25);
     back.intensity*=mix(1,1.09+sky.haze*.27,day?f:f*.34);
     dust.material.opacity*=1-.56*sky.haze*morning;
   }
 }
 function camera(cam,target,aspect,h){
   if(!stage)return h;
   const age=cat.form*.5;
   const into=stage==='settle'?fade(seconds,0,1.6):stage==='rise'?1-fade(p,0,1):1;
   const night=stage==='sleep'||stage==='settle';
   const dawn=night?0:stage==='wake'?p:1;
   const knead=stage==='settle'&&!calm?1-fade(seconds,1.74,5.9):0;
   const nap=stage==='settle'?fade(seconds,6.04,9):stage==='sleep'?1:1-fade(dawn,.12,.85);
   const leave=calm?0:fade(dawn,.46,1);
   const lift=(1-age)*fade(dawn,.035,.21)*(1-fade(dawn,.27,.46));
   const drift=calm?0:stage==='sleep'?.023*sin(.35*seconds):0;
   const slide=calm?0:stage==='rise'?fade(p,0,.65):0;
   const tall=fade(1/aspect,.85,1.53);
   // A slow arc from the end of the bench to the tea-table side, keeping
   // both the eyes and forepaws in frame on tall screens.
   const z=-.983-.298*knead+.156*nap+.827*leave+drift;
   eye.set(-1.82+.29*knead-.204*nap+.49*leave,1.12+.188*knead+.154*nap+.25*leave,z);
   focus.set(-3.078+.048*nap+.361*slide,.767+.054*age-.107*nap-.143*slide+.028*lift,-.608-.033*nap-.491*leave*(1-tall));
   const span=(.374+.073*age-.097*nap+.048*knead+.024*lift+.305*leave*(1-.51*tall)+.362*slide)*max(1,.806/aspect);
   cam.position.lerp(eye,into);target.lerp(focus,into);
   return mix(h,span,into);
 }
 return {set,camera,light};
};
