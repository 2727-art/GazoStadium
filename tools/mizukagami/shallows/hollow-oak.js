'use strict';
// One connected oak from the torn root plate to the drowned crown. Rings
// follow the curved centreline so furrows run continuously round each bend.
window.createDrownedOak=function(scene,kit,world){
 const T=THREE,{sin,cos,PI,max,min,floor,abs}=Math,tau=PI*2;
 const V=(x,y,z)=>new T.Vector3(x,y,z),C=v=>new T.Color(v);
 const random=kit.rng(113720),rand=(a,b)=>a+(b-a)*random(),turn=()=>tau*random();
 const root=new T.Group();root.name='沈み木の淵・水底に横たわる古木';scene.add(root);
 const frost={value:0},clock={value:0},hull={value:V(0,0,0)};
 function batch(){
   const xyz=[],colors=[],uv=[],index=[];
   function add(p,c,u=0,v=0){
     xyz.push(p.x,p.y,p.z);colors.push(c.r,c.g,c.b);uv.push(u,v);
     return xyz.length/3-1;
   }
   function strip(i,n){index.push(i-n-1,i-n,i,i-n-1,i,i-1);}
   function finish(name,mat){
     const g=new T.BufferGeometry();
     g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
     g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
     g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
     g.setIndex(index);g.computeVertexNormals();
     const mesh=new T.Mesh(g,mat);
     mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
     return mesh;
   }
   return {add,strip,index,finish};
 }
 const timber=batch(),detail=batch(),greenery=batch();
 // Tileable grain with deep clefts, raised margins, cross cracks and pores.
 const bark=kit.paint(512,512,(ctx,w,h)=>{
   const src=kit.rng(20342),field=Float32Array.from({length:65536},()=>src()-.5);
   function noise(x,y,n,m){
     x*=n;y*=m;
     const i=floor(x),j=floor(y);
     let u=x-i,v=y-j;
     u=u*u*(3-2*u);v=v*v*(3-2*v);
     const a=i&(n-1),b=(i+1)&(n-1),c=(j&(m-1))*256,d=((j+1)&(m-1))*256;
     return (field[c+a]*(1-u)+field[c+b]*u)*(1-v)+(field[d+a]*(1-u)+field[d+b]*u)*v;
   }
   const image=ctx.createImageData(w,h),data=image.data;
   for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k+=4){
     const u=i/w,v=j/h;
     const x=u+.043*noise(u,v,4,8),y=v+.052*noise(u,v,4,4)+.011*noise(u,v,16,16)+.002*noise(u,v,64,64);
     const ridge=noise(x,y,8,32),scar=noise(x,y,16,64),grain=noise(x,y,32,256),blotch=noise(x,y,8,8);
     const distance=abs(ridge+scar*.27+grain*.12),crack=max(0,1-distance*21);
     const edge=max(0,1-abs(distance-.075)*32);
     const check=max(0,1-abs(noise(x,y,32,16))*42)*min(1,max(0,.25-blotch)*2);
     const g=191+ridge*56+scar*73+grain*70+blotch*51-97*crack-79*check+25*edge+39*(src()-.5);
     data[k]=g+3;data[k+1]=g;data[k+2]=g-8;data[k+3]=255;
   }
   ctx.putImageData(image,0,0);
 });
 const woodMat=new T.MeshStandardMaterial({map:bark,bumpMap:bark,bumpScale:.022,
   vertexColors:true,roughness:.91,side:T.DoubleSide});
 woodMat.onBeforeCompile=s=>{
   s.uniforms.oakFrost=frost;
   s.vertexShader='varying vec3 oakP;\n'+s.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\noakP=position;');
   s.fragmentShader='varying vec3 oakP; uniform float oakFrost;\n'+s.fragmentShader
     .replace('#include <normal_fragment_maps>',`
       float skyward=(vec4(normal,0.)*viewMatrix).y;
       #include <normal_fragment_maps>
       float fleck=texture2D(map,vMapUv.yx*.63).g;
       float mottling=sin(oakP.z*3.9+oakP.y*1.75)+cos(oakP.x*3.14+sin(oakP.z*3.1));
       float wet=1.-smoothstep(-.034,.28,oakP.y+.053*fleck);
       float spore=texture2D(map,oakP.xz*.84+oakP.y*.34).r;
       float dapple=texture2D(map,oakP.zx*.21+oakP.y*.09).r;
       float moss=smoothstep(.46,.93,skyward+.47*(fleck-.5)+.17*mottling+.55*(spore-.56));
       vec3 base=diffuseColor.rgb*vec3(1.08,1.04,.97);
       float crevice=texture2D(map,vMapUv*vec2(.84,.65)).r;
       base*=.69+.48*crevice;
       vec3 lichen=mix(vec3(.027,.078,.011),vec3(.18,.266,.027),max(0.,spore+.087*mottling))*(.34+1.2*dapple);
       base=mix(base,lichen,moss*(1.-.74*wet)*.9);
       base*=mix(vec3(1.),vec3(.45,.50,.44),wet);
       float tarnish=1.-smoothstep(.02,.093,abs(oakP.y+.04*(spore-.61)));
       base*=1.-tarnish*.35;
       float drowned=1.-smoothstep(-.13,.008,oakP.y);
       diffuseColor.rgb=mix(base,base*vec3(2.47,2.21,1.97)+vec3(.014,.021,.014),drowned);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.87,.94),moss*oakFrost*(1.-wet));
       roughnessFactor-=wet*.52;
     `)
     .replace('#include <opaque_fragment>','#include <opaque_fragment>\nif(oakP.y<0.)gl_FragColor.a=.42;');
 };
 const dark=C(0x392522),heart=C(0xe1b480);
 const anchors=[],contact=[],contactSurface=[];
 function bough(nodes,radial,steps,colonies=false){
   const curve=new T.CatmullRomCurve3(nodes.map(([x,y,z])=>V(x,y,z)));
   const span=curve.getLength(),angle=turn(),start=rand(.02,.8),width=nodes[0][3];
   const around=max(1,Math.round(tau*width*.57)),stretch=span/(1.31+min(1.67,width));
   const tone=C(0xb18a62).lerp(C(0x796353),random()*.73);
   const t=V(),n=V(0,1,0),b=V(),r=V(),p=V(),cap=[];
   let latest=null;
   for(let i=0;i<=steps;i++){
     const u=i/steps,idx=u*(nodes.length-1),k=min(nodes.length-2,floor(idx));
     const a=nodes[k][3],radius=a+(nodes[k+1][3]-a)*(idx-k);
     const o=curve.getPoint(u);curve.getTangent(u,t);
     n.addScaledVector(t,-n.dot(t)).normalize();b.crossVectors(t,n).normalize();
     // The skiff clears deep timber. The remaining contact points are
     // sampled on these same sweeps, including stubs above the waterline.
     if(radius>.09&&o.y+1.2*radius>-.255&&o.y-radius*1.2<1.65&&(!latest||i===steps||o.distanceTo(latest)>max(.29,radius*.59))){
       const clearance=max(0,-.25-o.y,o.y-1.65),half=Math.sqrt(max(0,(radius*1.2)**2-clearance**2))+.045;
       if(half>.075)contact.push([o.x,o.z,half]);
       latest=o;
     }
     let high=null;
     for(let j=0;j<=radial;j++){
       const h=j/radial,f=h*tau+.31*sin(u*4+angle)+u*.92;
       r.copy(n).multiplyScalar(cos(f)).addScaledVector(b,sin(f));
       const lobe=.11*sin(5*f+angle+u*4.1)+.07*cos(3*f-u*7)+.034*sin(14*f+angle+u*5);
       const flute=.048*sin(21*f+5*u+angle)+.024*sin(37*f+9*u);
       const grain=sin(7*f-u*13+angle)+.38*cos(13*f+u*5);
       const ridge=lobe+(radial>17?flute:0)+.031*grain;
       const splinter=i===steps?(.37*cos(7*f)+.21*cos(15*f)+.17*sin(21*f+angle)):0;
       p.copy(o).addScaledVector(r,radius*(1+ridge)).addScaledVector(t,radius*splinter);
       if(p.y>=-.245&&p.y<=1.52)contactSurface.push(p.x,p.z);
       const tint=tone.clone().multiplyScalar(max(.35,1+ridge*1.45+.12*grain+.17*r.y));
       const id=timber.add(p,tint,start+stretch*u+splinter*radius*.32,h*around+.06*sin(u*11+angle));
       if(i&&j)timber.strip(id,radial+1);
       if(i===steps)cap.push(p.clone());
       if(colonies&&p.y>.064&&(!high||p.y>high.y))high=p.clone();
     }
     if(high&&i%2===0&&radius>.18)anchors.push([high,radius]);
   }
   // Irregular, splintered break with dark bark and nested growth rings.
   const end=nodes[nodes.length-1],center=V(end[0],end[1],end[2]),rings=end[3]>.14?14:3;
   for(let k=rings;k>=0;k--)for(let i=0;i<=radial;i++){
     const s=k/rings,f=tau*i/radial;
     const q=p.copy(center).lerp(cap[i],s).addScaledVector(t,(1-s)*end[3]*.083);
     const tint=k===rings?dark:heart.clone().multiplyScalar((.51+s*.39+.19*cos(k*PI))*(.94+.11*sin(f*7)));
     const id=detail.add(q,tint);
     if(k!==rings&&i)detail.strip(id,radial+1);
   }
 }
 // A tilted root plate grounded in the western bank. The crown lies across
 // the foreground ~40 cm beneath the surface, in front of the fishing float.
 bough([[-68.8,.46,-59.25,1.28],[-66.2,.77,-57.46,1.63],[-64.6,.74,-55.58,1.42],
   [-62.41,.12,-54.63,1.28],[-60.9,-.11,-52.7,1.17],[-59.27,-.69,-50.84,1.06],
   [-57.47,-1.26,-49.06,.92],[-55.72,-1.29,-48.43,.80],[-54.14,-1.25,-48.28,.765],
   [-52.71,-1.08,-48.55,.65],[-50.86,-1.15,-48.21,.53],[-49.42,-1.23,-47.64,.495]],58,132,true);
 // Fluted root buttresses split into jagged spurs. Ribbons hug the bole,
 // tracing the run of the fibre down to the point at which it disappears.
 const limbs=[
   [[-61.8,.51,-53.82,.33],[-64.4,1.43,-54.6,.51],[-65.91,1.77,-56.3,.77],[-66.64,3.37,-56.51,.54],[-66.32,4.22,-56.82,.34],[-66.67,5.4,-56.69,.19],[-66.45,6.14,-56.4,.078]],
   [[-66.65,3.15,-56.6,.45],[-65.29,3.63,-56.93,.32],[-64.45,3.59,-57.61,.26],[-63.61,4.08,-57.77,.19],[-62.7,4.33,-58.4,.047]],
   [[-66.04,1.87,-56.5,.61],[-64.57,2.83,-57.32,.43],[-63.13,2.91,-57.5,.26],[-62.27,3.27,-57.3,.08]],
   [[-66.28,4.18,-56.86,.28],[-67.35,4.65,-56.4,.18],[-67.61,5.36,-56.49,.076]],
   [[-66.1,1.02,-57.3,1.1],[-67.65,1.87,-56.32,.87],[-68.46,2.67,-54.98,.52],[-68.12,3.41,-54,.32],[-69.11,4.63,-53.45,.18]],
   [[-68.5,2.48,-54.97,.45],[-68.86,3.01,-53.54,.28],[-69.7,3.24,-52.9,.067]],
   [[-65.73,1.1,-56.93,1.05],[-66.9,1.62,-58.62,.62],[-66.42,2.43,-60,.4],[-66.92,3.2,-61.3,.14]],
   [[-62.35,-.08,-53.79,.42],[-63.78,.46,-53.99,.52],[-65.61,.61,-54.62,.68],[-66.43,-.2,-53.46,.49],[-65.91,-.66,-51.79,.36],[-66.63,-1.65,-50.16,.13]],
   [[-66.62,1.56,-56.58,.85],[-67.3,.57,-55.83,.73],[-68,-.11,-53.17,.47],[-69.67,-.17,-52.41,.27]],
   [[-65.12,.38,-56.87,.69],[-64.17,1.52,-57.2,.54],[-63.75,2.23,-58.43,.31],[-62.76,2.76,-59.13,.079]],
   [[-62.38,.37,-54.46,.64],[-61.12,.87,-55.52,.47],[-59.95,1.75,-55.92,.343],[-58.55,1.97,-56.76,.255],[-57.81,2.46,-57.4,.18]],
   [[-60.21,1.49,-55.87,.26],[-60.14,2.18,-56.18,.17],[-60.63,2.81,-56.8,.054]],
   [[-59.79,1.76,-56.11,.18],[-58.94,1.94,-55.57,.13],[-58.4,2.55,-55.39,.086],[-58.39,2.75,-54.94,.035]],
   [[-60.65,-.25,-52.92,.51],[-60.26,.54,-52.11,.37],[-60.43,1.21,-51.65,.16]],
   [[-60.11,-.53,-51.63,.39],[-61.24,-.27,-50.78,.28],[-62.06,.33,-49.17,.21],[-63.71,-.65,-48.71,.13],[-64.7,-1.46,-48.16,.065]],
   [[-59.65,-.69,-51.28,.35],[-59.72,-.61,-49.81,.25],[-60.83,-.83,-48.45,.09]],
   [[-57.92,-1.12,-49.34,.47],[-58.39,-.93,-48.44,.28],[-59.49,-.82,-48.13,.19],[-60.49,-1.42,-47.27,.063]],
   [[-58.36,-.93,-48.4,.19],[-58.79,-.87,-47.84,.15],[-58.86,-1.05,-47.35,.054]],
   [[-56.83,-1.47,-48.58,.32],[-56.93,-1.08,-48.19,.28],[-56.28,-.8,-47.62,.137]],
   [[-54.11,-1.22,-48.39,.29],[-53.81,-1.05,-47.76,.224],[-53.18,-.78,-47.49,.126],[-52.69,-1.06,-46.71,.048]],
   [[-52.59,-1.15,-48.3,.47],[-52.24,-1.33,-47.45,.26],[-51.26,-1.48,-47.51,.19],[-50.11,-1.74,-46.57,.073]],
   [[-52.56,-1.03,-48.42,.46],[-51.95,-.51,-49.27,.48],[-51.29,-.09,-49.78,.39],[-51.3,.43,-50.28,.29],[-50.91,1.15,-50.55,.215]],
   [[-51.63,-.29,-49.5,.31],[-50.97,.19,-49.75,.25],[-50.27,.25,-50.5,.21],[-49.72,.66,-50.63,.145],[-48.89,.8,-51.2,.078]],
   [[-50.35,.22,-50.4,.15],[-50.14,.66,-50.1,.11],[-49.77,.96,-50.24,.043]],
   [[-58.02,2.32,-57.27,.12],[-57.7,2.89,-57.5,.08],[-57.32,3.13,-57.48,.027]],
   [[-57.83,2.7,-57.45,.062],[-57.96,3.16,-57.62,.018]],
   [[-60.22,2.39,-56.4,.12],[-59.68,2.82,-56.25,.055],[-59.53,3.16,-56.24,.024]],
   [[-50.96,.96,-50.48,.12],[-51.15,1.27,-50.6,.091],[-51.07,1.53,-50.86,.058]],
   [[-50.17,.45,-50.2,.073],[-49.97,.76,-50.44,.065],[-49.64,.97,-50.49,.028]],
   [[-49.33,.72,-50.87,.082],[-49.21,1.04,-50.85,.069],[-49.27,1.23,-50.74,.022]],
   [[-49.46,-1.18,-47.77,.28],[-48.12,-1.04,-47.04,.19],[-47.94,-.97,-46.29,.063]]
 ];
 for(const line of limbs){
   const radius=line[0][3];
   bough(line,radius>.5?17:radius>.22?13:9,5*line.length,true);
 }
 // Remove nested disks once, rather than testing them for every move.
 contact.sort((a,b)=>b[2]-a[2]);
 const hulls=[];
 function covered(x,z,pad){
   for(let i=0;i<hulls.length;i++){
     const q=hulls[i],dx=x-q[0],dz=z-q[1],r=q[2]+pad;
     if(r>0&&dx*dx+dz*dz<=r*r)return true;
   }
   return false;
 }
 for(const p of contact)if(!covered(p[0],p[1],.105-p[2]))hulls.push(p);
 // A few fluting crests and the broken-off knots extend beyond the sweeps.
 for(let i=0;i<contactSurface.length;i+=2){
   const x=contactSurface[i],z=contactSurface[i+1];
   if(!covered(x,z,.105))hulls.push([x,z,.168]);
 }
 world.hollowObstacles.push(...hulls);
 // Tiers of warm bracket fungi tucked against the trunk, each with a
 // scalloped ivory edge, rusty concentric bands and a pale porous underside.
 function shelf(x,y,z,r,a){
   const bands=[[.03,.16,0x9d5c1e],[.46,.24,0x743d1f],[.57,.22,0xb85d20],
     [.7,.21,0x8d481c],[.82,.16,0xd57b2a],[.93,.09,0xeeba5b],[1,.04,0xffe7a6],
     [.95,-.02,0xffe8ba],[.7,-.083,0xc39c70],[0,-.19,0x663e23]];
   for(let i=0;i<bands.length;i++)for(let j=0;j<=18;j++){
     const [k,l,c]=bands[i],v=j*tau/18;
     const d=k*r*(1+.06*sin(v*6+a)+.04*sin(v*3));
     const p=V(x+d*cos(v+a),y+r*(l+.086*sin(v+a)+.038*sin(v*5)),z+d*sin(v+a));
     const id=detail.add(p,C(c));
     if(i&&j)detail.strip(id,19);
   }
 }
 for(const [x,y,z,r,count] of [[-61.18,.21,-51.97,.225,4],[-62.98,.72,-53.42,.24,5],
    [-65.92,3.12,-56.28,.22,4],[-51.12,.52,-50.17,.134,4],[-60.03,1.79,-55.68,.13,3]]){
   for(let j=0;j<count;j++)shelf(x+.43*r*sin(2.44*j),y+.51*r*j,z-.08*r*j,rand(.72,1.32)*r,turn());
 }
 // Pinnate fronds. Each leaf pair grows from a different point along the
 // same bent rachis. Wind weight is zero at the attachment to the wood.
 function fern(base,size,a){
   const tilt=rand(.35,.95),color=C(0x428125).lerp(C(0xb7ce3d),random()*.65);
   const d=V(cos(a),0,sin(a)),side=V(-d.z,0,d.x);
   function at(k){
     const p=base.clone().addScaledVector(d,k*(.93-.31*tilt)*size);
     p.y+=size*(k*tilt+sin(k*PI)*.22-.48*k*k)-.016;
     return p;
   }
   let last;
   for(let j=0;j<=9;j++){
     const k=j/9,p=at(k),w=.016*size*(1-.81*k);
     const id=greenery.add(p.clone().addScaledVector(side,-w),color,k,0);
     greenery.add(p.clone().addScaledVector(side,w),color,k,0);
     if(j)greenery.index.push(last,id,last+1,id,id+1,last+1);last=id;
     if(!j||j===9)continue;
     for(const s of [-1,1]){
       const v=k+s*.017,r=.21*size*(.36+.82*sin(v*PI))*(1-.68*v);
       const c=color.clone().multiplyScalar(.59+.74*v);
       const center=at(v).addScaledVector(side,r*s*.48).addScaledVector(d,.37*r);
       center.y+=.027*size;
       const tip=at(v).addScaledVector(side,r*s).addScaledVector(d,r*.79);
       tip.y+=.02*size;
       const id=greenery.add(at(v-.052),c,k,0);
       greenery.add(center,c,k,.4);
       greenery.add(at(v+.044),c,k,.2);
       greenery.add(tip,c.clone().multiplyScalar(1.29),k,.7);
       greenery.index.push(id,id+1,id+2,id+1,id+3,id+2);
     }
   }
 }
 function carpet(p,r){
   const hue=C(0x568021).lerp(C(0xd4da3e),random()*.56);
   for(let j=0;j<10;j++){
     const a=turn(),h=r*rand(.18,.43),b=p.clone().add(V(rand(-.55,.55)*r,-r*.12,rand(-.55,.55)*r));
     const id=greenery.add(b,hue,0,0);
     greenery.add(b.clone().add(V(cos(a)*r*.25,.01,sin(a)*r*.25)),hue,0,0);
     greenery.add(b.clone().add(V(sin(a)*h*.37,h,-cos(a)*h*.37)),hue.clone().multiplyScalar(1.39),.33,.17);
     greenery.index.push(id,id+1,id+2);
   }
 }
 for(const [p,r] of anchors){
   if(random()<.82)carpet(p,min(.33,r*.79));
   if(random()<.19){
     const size=min(.89,r*.94+.19);
     for(let j=0;j<8;j++)fern(p,size*rand(.72,1.24),turn());
   }
 }
 // Lianas hang from the forks and catch light along their margins.
 function drape([x,y,z],len,direction){
   const seed=turn(),steps=10+floor(len*10);
   const d=V(cos(direction),0,sin(direction));
   for(let i=0;i<=steps;i++){
     const t=i/steps;
     const p=V(x+.049*sin(6*t+seed),y-t*len,z+.033*sin(7*t-seed));
     p.addScaledVector(d,.25*(1-(1-t)**6));
     const c=C(0x5d8026).lerp(C(0xcaca32),t*.42+.21*random());
     const id=greenery.add(p,c,.5*t);
     greenery.add(p.clone().add(V(.012,0,0)),c,.5*t);
     if(i)greenery.strip(id+1,2);
     const a=direction+.81*(i%2?-1:1)+rand(-.43,.43);
     const leaf=V(cos(a),0,sin(a)),w=(1-t*.64)*rand(.057,.101);
     const mid=p.clone().addScaledVector(leaf,w*.64);
     mid.y-=w*.24;
     const end=p.clone().addScaledVector(leaf,w*1.23);
     end.y-=w*1.06;
     const side=V(-leaf.z,w,leaf.x);
     const j=greenery.add(mid.clone().addScaledVector(side,w*.38),c,.5*t);
     greenery.add(mid.clone().addScaledVector(side,-w*.38),c,.5*t);
     greenery.add(end,c.clone().multiplyScalar(1.34),.5*t);
     greenery.index.push(id,j,j+1,j,j+2,j+1);
   }
 }
 for(const [x,y,z,len,a] of [[-59.87,2.03,-55.83,.85,1.45],[-58.7,2.15,-56.41,.65,1.23],
     [-61.02,.85,-52.4,.8,.83],[-62.72,.87,-53.47,.82,.97],[-51.13,.71,-50.18,.57,1.69]]){
   for(let i=0;i<6;i++)drape([x+rand(-.16,.16),y+rand(-.092,.032),z],len*rand(.33,1.07),a);
 }
 const flora=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 flora.onBeforeCompile=s=>{
   s.uniforms.oakTime=clock;s.uniforms.oakFrost=frost;
   s.vertexShader='uniform float oakTime;\n'+s.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\ntransformed.x+=.032*uv.x*uv.x*sin(oakTime*1.75+position.z*3.2);');
   s.fragmentShader='uniform float oakFrost;\n'+s.fragmentShader.replace('#include <color_fragment>',
     '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.9,1.),oakFrost);');
 };
 timber.finish('幹と引き裂かれた根',woodMat);
 detail.finish('年輪とサルノコシカケ',new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
 const foliage=greenery.finish('倒木の苔とシダ',flora);
 // In the high camera only, open an aperture where roots screen the boat.
 for(const mesh of root.children){
   const mat=mesh.material,before=mat.onBeforeCompile;
   mat.customProgramCacheKey=()=>mesh.name;
   mat.onBeforeCompile=s=>{
     before(s);s.uniforms.oakHull=hull;
     s.vertexShader='uniform vec3 oakHull;varying vec3 oakView;\n'+s.vertexShader.replace('#include <project_vertex>',
       '#include <project_vertex>\noakView=mvPosition.xyz-(modelViewMatrix*vec4(oakHull,1.)).xyz;');
     s.fragmentShader='varying vec3 oakView;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>',`
       #include <clipping_planes_fragment>
       if(cameraPosition.y>10.&&oakView.z>.31&&length(oakView.xy)<2.77){
         float mask=smoothstep(1.66,2.77,length(oakView.xy));
         if(fract(dot(floor(gl_FragCoord.xy),vec2(.7481,.5612)))>mask)discard;
       }
     `);
   };
 }
 function update(t,dt,boat,night,quality,season){
   root.visible=boat.x< -31&&boat.z< -16;
   if(!root.visible)return;
   clock.value=t;frost.value=season===3?.83:0;hull.value.set(boat.x,.4,boat.z);
   foliage.castShadow=!quality;
 }
 return {root,update};
};
