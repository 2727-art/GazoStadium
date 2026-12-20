'use strict';
// Smooth, water-worn blocks beneath a broken nap of moss. Their upper faces,
// wet feet and reflection all come from the same watertight stone mesh.
window.createHollowMoss=function(scene,kit,world){
 const T=THREE,{sin,cos,abs,max,min,floor,PI}=Math,tau=PI*2;
 const random=kit.rng(561634),r=(a,b)=>a+(b-a)*random(),turn=()=>random()*tau;
 const color=h=>new T.Color(h),v=(x,y,z)=>new T.Vector3(x,y,z);
 const power=(x,n)=>Math.sign(x)*abs(x)**n;
 const root=new T.Group();root.name='沈み木の淵・苔の飛び石';scene.add(root);
 const clock={value:0},winter={value:0},autumn={value:0};
 function patch(){
   const positions=[],colors=[],props=[],indices=[];
   function add(p,c,a=0,b=0){
     positions.push(p.x,p.y,p.z);colors.push(c.r,c.g,c.b);props.push(a,b);
     return props.length/2-1;
   }
   function quad(a,b,c,d){indices.push(a,b,d,b,c,d);}
   function finish(name,mat,cast=true){
     const g=new T.BufferGeometry();
     g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
     g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
     g.setAttribute('uv',new T.Float32BufferAttribute(props,2));
     g.setIndex(indices);g.computeVertexNormals();
     const mesh=new T.Mesh(g,mat);mesh.name=name;mesh.castShadow=cast;mesh.receiveShadow=true;
     root.add(mesh);return mesh;
   }
   return {add,quad,indices,finish};
 }
 const main=patch(),scree=patch(),ferns=patch(),velvet=patch();
 // Independent scales of pitting in linear space. The texture channels control
 // both the lithic grain and the feathered edge of encroaching moss.
 const size=256,field=new Uint8Array(size*size*4),grit=kit.rng(99430);
 const lattice=Float32Array.from({length:size*size},grit);
 function noise(x,z,count){
   const i=floor(x),j=floor(z),q=count-1;
   let u=x-i,w=z-j;u=u*u*(3-2*u);w=w*w*(3-2*w);
   const a=i&q,b=(i+1)&q,c=(j&q)*256,d=((j+1)&q)*256;
   return ((1-u)*lattice[a+c]+u*lattice[b+c])*(1-w)+((1-u)*lattice[a+d]+u*lattice[b+d])*w;
 }
 for(let i=0;i<size*size;i++){
   const x=i&255,z=i>>8,a=noise(x/32,z/32,8),b=noise(x/8,z/8,32),c=noise(x/2,z/2,128);
   field[4*i]=(a*.56+b*.27+c*.17)*255;
   field[4*i+1]=(b*.35+c*.36+grit()*.29)*255;
   field[4*i+2]=(grit()*.66+c*.34)*255;
   field[4*i+3]=255;
 }
 const grain=new T.DataTexture(field,size,size,T.RGBAFormat);
 grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.magFilter=T.LinearFilter;
 grain.generateMipmaps=true;grain.minFilter=T.LinearMipmapLinearFilter;grain.needsUpdate=true;
 const slate=new T.MeshStandardMaterial({vertexColors:true,roughness:.91});
 slate.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,{mossGrain:{value:grain},snowFactor:winter,brass:autumn});
   const varying='varying vec3 ledge; varying vec2 coat;\n';
   shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\nledge=position;coat=uv;');
   shader.fragmentShader=varying+'uniform sampler2D mossGrain; uniform float snowFactor,brass;\n'+shader.fragmentShader
     .replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 N=(vec4(normal,0.)*viewMatrix).xyz;
      vec3 w=N*N;w*=w;w/=max(dot(w,vec3(1.)),.001);
      vec3 l=ledge*.81;
      vec3 grit=texture2D(mossGrain,l.xz).rgb*w.y
               +texture2D(mossGrain,l.zy).rgb*w.x
               +texture2D(mossGrain,l.xy).rgb*w.z;
      float wet=1.-smoothstep(.036,.31,ledge.y+.104*(grit.r-.5));
      float edge=sin(25.*l.y+4.2*l.x-2.4*l.z+1.7*grit.r+.43*sin(3.2*l.x));
      float seam=smoothstep(.68,.998,edge);
      float cracks=smoothstep(.82,.999,cos(5.78*l.x+2.5*l.z-6.*l.y+4.*grit.r));
      float fleck=dot(grit,vec3(.38,.46,.16));
      vec3 stone=diffuseColor.rgb*(.53+.91*fleck)*(1.-.25*seam-.22*cracks);
      stone*=mix(vec3(1.),vec3(.32,.43,.45),wet);
      float rim=clamp(.21+.79*N.y,0.,1.);
      float fleecy=.66*coat.x+.45*rim+1.42*(grit.r-.5)+.51*(grit.g-.5);
      float moss=smoothstep(.36,.62,fleecy)*smoothstep(.04,.23,ledge.y+.1*grit.g);
      vec3 lichen=mix(vec3(.031,.091,.015),vec3(.276,.527,.071),clamp(.5*coat.x+fleck-.27+.12*coat.y,0.,1.));
      lichen=mix(lichen,lichen*vec3(1.71,.71,.42),.45*brass);
      lichen*=max(.17,1.+1.1*(grit.r-.5)+1.33*(grit.b-.5)+.72*(grit.g-.5));
      diffuseColor.rgb=mix(stone,lichen,moss);
      diffuseColor.rgb*=.73+.31*rim;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.85,.96),snowFactor*smoothstep(.52,1.,N.y));
      roughnessFactor=mix(.87-.67*wet,.95,moss);
      normal=normalize(normal+.135*(grit-vec3(.5))*(1.-wet*.76));
     `);
 };
 lakeDetail.rock(slate,.78,.392);
 function plantMaterial(){
   const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
   mat.onBeforeCompile=s=>{
     Object.assign(s.uniforms,{reedClock:clock,brass:autumn,snowFactor:winter});
     s.vertexShader='uniform float reedClock,brass,snowFactor;\n'+s.vertexShader
     .replace('#include <begin_vertex>',`
       #include <begin_vertex>
       transformed.xz+=uv.x*vec2(.037,.024)*sin(position.z*1.3+position.x*.64+reedClock*1.6+.6*cos(reedClock*2.1));
       vColor.rgb=mix(vColor.rgb,vColor.rgb*vec3(1.87,.68,.43),brass*.67);
       vColor.rgb=mix(vColor.rgb,vec3(.7,.86,.92),snowFactor*.57);
     `);
   };
   return mat;
 }
 function offset(p,a,d,h){return v(p.x+cos(a)*d,p.y+h,p.z+sin(a)*d);}
 function blades(p,length,a,n,tuft){
   const g=tuft?ferns:velvet;
   const tint=color(0x648729).lerp(color(0xdddc54),random()*.76);
   for(let k=0;k<n;k++){
     const angle=a+k*2.41,rise=length*r(.43,1.16),reach=length*r(.26,.97);
     const dir=angle+PI*.5,w=length*r(.036,.089);
     const base=offset(p,angle,reach*.15,-.013),tip=offset(p,angle,reach,rise);
     const c=tint.clone().multiplyScalar(r(.84,1.79));
     const foot=c.clone().multiplyScalar(.22);
     const b=g.add(offset(base,dir,-w,0),foot);
     g.add(offset(base,dir,w,0),foot);
     if(tuft){
       const m=offset(base,angle,reach*.24,rise*.69);
       g.add(offset(m,dir,w*.56,0),c,.36);
       g.add(offset(m,dir,-w*.56,0),c,.36);
       g.add(tip,c,1);g.quad(b,b+1,b+2,b+3);g.indices.push(b+3,b+2,b+4);
     }else{
       g.add(tip,c,.11);g.indices.push(b,b+1,b+2);
     }
   }
 }
 function fern(p,l){
   const g=ferns;
   for(let j=0;j<6;j++){
     const a=j*2.39+p.x,height=l*r(.48,1.12),reach=l*r(.66,1.33);
     const c=color(0x35813f).lerp(color(0x94c542),random());
     let prev=p;
     for(let i=1;i<=8;i++){
       const u=i*.125;
       const mid=offset(p,a,reach*u,height*(sin(u*2.13)*.72-.31*u*u));
       const hue=c.clone().multiplyScalar(.52+.91*u);
       const k=g.add(offset(prev,a+PI*.5,.006,0),hue,u-.125);
       g.add(offset(prev,a-PI*.5,.006,0),hue,u-.125);
       g.add(offset(mid,a-PI*.5,.005,0),hue,u);g.add(offset(mid,a+PI*.5,.005,0),hue,u);
       g.quad(k,k+1,k+2,k+3);
       for(const side of [-1,1]){
         const tip=offset(mid,a+.96*side,l*.16*(1.25-u),.03*l);
         g.indices.push(k+1,k+2,g.add(tip,hue,u));
       }
       prev=mid;
     }
   }
 }
 function bloom(p,l){
   const g=ferns,a=turn(),tint=color(0xfff4d4).lerp(color(0xff93ce),random()*.91);
   const stem=color(0x77934a),tip=offset(p,a,l*.21,l);
   const id=g.add(p,stem);g.add(offset(p,a+1,.012,0),stem);g.add(tip,stem,1);g.indices.push(id,id+1,id+2);
   const centre=g.add(offset(tip,a,0,.011),color(0xffb22d),1);
   for(let j=0;j<5;j++){
     const d=a+j*tau/5,s=l*r(.142,.213),drop=.018-.037*sin(d);
     const k=g.add(offset(tip,d-.46,s,drop),tint,1);
     g.add(offset(tip,d,s*1.17,drop+.004),tint,1);g.add(offset(tip,d+.46,s,drop),tint,1);
     g.quad(centre,k,k+1,k+2);
   }
 }
 // Each boulder has an asymmetric cap. The skirts go below the local bed
 // so the water can never reveal a hovering rock, even on the deep shelf.
 function stone(x,z,w,d,h,top,hero=false){
   const coarse=w<.37,mesh=coarse?scree:main;
   const m=hero?27:coarse?6:w>.87?13:9,n=hero?17:coarse?3:w>.87?9:6;
   const angle=turn(),seed=turn(),sy=sin(angle),cy=cos(angle);
   const tilt=r(-.21,.19),slant=r(-.19,.18),shape=r(.59,.89);
   const moss=r(-.13,.16),grade=r(.08,1),foot=world.ground(x,z)-w*.43;
   const base=color(0x726958).lerp(color(0x576873),r(.12,.87)).multiplyScalar(r(.94,1.62));
   const mid=top-h,depth=max(h,mid-foot);
   function rockPoint(a,b){
     const lat=power(sin(b),shape),rad=power(max(0,cos(b)),shape);
     const u=power(cos(a),shape)*rad,q=power(sin(a),shape)*rad;
     const rise=sin(4.93*u+lat*2.24+seed)*cos(5.5*q-u*2.2-seed);
     const chisel=.059*sin(7*q+6*u+3*lat+seed)*cos(q*8+4.3*u)+.098*rise;
     const scale=1+chisel+.061*sin(lat*11.7+1.65*u+seed)*rad;
     const sx=w*(u*scale+slant*lat),sz=d*q*scale;
     const y=mid+lat*(lat>0?h:depth)+h*(.087*rise+tilt*u+.017*sin(q*10+5*u));
     return v(x+sx*cy-sz*sy,y,z+sz*cy+sx*sy);
   }
   for(let j=0;j<=n;j++){
     const lat=PI*(.5-j/n);
     for(let i=0;i<m;i++){
       const a=tau*i/m,P=rockPoint(a,lat);
       const fissure=sin(4*a+seed)*cos(6*lat-.42)*.16;
       const hue=base.clone().multiplyScalar(.93+.17*sin(P.x*3.66+P.z+seed)+.08*cos(P.y*13.4+3*P.z));
       const id=mesh.add(P,hue,sin(lat)+moss+fissure,grade);
       if(j){
         const next=id+(i===m-1?1-m:1);
         mesh.quad(id-m,next-m,next,id);
       }
     }
   }
   if(top>-.15&&foot<.1&&w>.18){
     const q=world.hollowBed(x,z);
     if(q<w*1.08+.11)world.hollowObstacles.push([x,z,w*1.07]);
   }
   if(coarse||top<.17)return;
   const count=hero?floor(59*w*d+40):floor(11*w*d);
   for(let k=0;k<count;k++){
     const a=turn(),lat=r(.39,1.41),p=rockPoint(a,lat);
     if(p.y<.092)continue;
     p.y-=.014;
     const chance=random();
     if(chance<.047&&k<72)fern(p,r(.23,.47)*min(1,w));
     else if(chance<.23){
       const l=r(.12,.29)*min(1,w+.13);
       blades(p,l,a,6,true);
       if(chance<.126&&p.y>.23)for(let b=0;b<4;b++)bloom(p,l*r(1.18,1.55));
     }else blades(p,r(.047,.091),a,5,false);
   }
 }
 // A low crag split by vertical joints. The lowest fragments form stepping
 // stones towards the deeper water, just beyond the casting lane.
 for(const [x,z,w,d,h,top] of [
   [-47.05,-53.52,1.58,1.47,1.08,1.58],[-45.67,-53.64,1.28,1.17,.87,.98],
   [-48.51,-53.14,1.08,.92,.62,.76],[-47.63,-52.44,.99,.78,.51,.55],
   [-46.31,-52.15,.68,.53,.39,.38],[-49.08,-52.17,.63,.51,.41,.34],
   [-49.90,-52.16,.44,.34,.31,.21],[-49.01,-51.34,.41,.37,.26,.12],
   [-45.47,-51.70,.51,.45,.34,.2],[-44.79,-52.79,.81,.73,.43,.48],
   [-50.73,-52.02,.32,.28,.23,.09],[-50.02,-51.57,.23,.18,.16,.05],
   [-42.13,-49.48,1.82,1.52,1.24,1.34],[-41.87,-51,1.12,.87,.62,.68],
   [-43.18,-48.55,.71,.64,.36,.33],[-45.29,-59.4,1.83,1.24,1.41,2.29],
   [-46.68,-59.95,1.25,1.15,.87,1.23],[-53.19,-63.81,1.23,1.18,.72,1.13],
   [-54.22,-63.18,.63,.53,.47,.42],[-54.97,-62.83,.39,.32,.26,.17],
   [-61.64,-61.45,1.33,1.14,.97,1.29],[-60.59,-60.64,.89,.73,.51,.53],
   [-59.58,-60.2,.52,.44,.28,.23],[-68.2,-47.93,1.05,.86,.67,.73]
 ])stone(x,z,w,d,h,top,w>.5);
 // The channel is always clear from bank to bank in the fairway. Small
 // shelves just over the waterline guide the approach from the lilies.
 function edge(x,z,w){
   const y=world.ground(x,z);
   if(y<-.33||y>1.47)return;
   const h=w*r(.55,.98),top=y+h*r(.71,1.15);
   stone(x,z,w,w*r(.75,.95),h,top);
 }
 for(let k=0;k<76;k++){
   const a=turn(),radius=r(14.8,17.93);
   const x=-56+radius*cos(a)/.94,z=-50+radius*sin(a);
   if(z> -42&&x> -53&&x< -42)continue;
   const size=r(.35,1.38);
   edge(x,z,size);
   for(let i=0;i<4;i++){
     const d=turn(),spread=r(.6,1.37)*size;
     edge(x+spread*cos(d),z+spread*sin(d),size*r(.18,.57));
   }
 }
 for(let k=0;k<42;k++){
   const z=r(-39.8,-27.21),s=k%2?1:-1;
   const x=-47.45-.64*cos((z+29)*.46)+s*r(4.53,6.53);
   edge(x,z,r(.19,1.12));
 }
 for(let k=0;k<77;k++){
   const a=turn(),radius=r(12.38,16.41),x=-56+radius*cos(a)/.94,z=-50+radius*sin(a);
   if(z> -41&&x> -52&&x< -42)continue;
   for(let i=0;i<5;i++){
     const q=x+r(-.65,.65),b=z+r(-.65,.65),y=world.ground(q,b);
     if(y<-.78||y>.64)continue;
     const w=r(.027,.132),h=r(.38,.88)*w;
     stone(q,b,w,w*r(.58,1),h,y+h*.61);
   }
 }
 const rocks=main.finish('水鏡に映る苔岩',slate);
 const pebbles=scree.finish('水際の小石',slate,false);
 const green=plantMaterial();
 const shoots=ferns.finish('岩の隙間の小花と羊歯',green,false);
 const down=velvet.finish('光を受ける苔の胞子',green,false);
 function update(t,dt,boat,night,quality,season){
   root.visible=!!boat&&boat.x< -24&&boat.z< -12;
   if(!root.visible)return;
   const close=boat.x< -34&&boat.z< -27;
   clock.value=t;winter.value=season===3?.84:0;autumn.value=season===2?1:0;
   rocks.castShadow=!quality;shoots.visible=close;
   pebbles.visible=close&&!quality;down.visible=close&&!quality;
 }
 return {root,update};
};
