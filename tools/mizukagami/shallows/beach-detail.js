'use strict';
// The wrack line, marram, coastal bindweed and submerged shells are placed
// against the same sand shelf as the boat, including its irregular coves.
window.createBeachDetail=function(scene,kit,world){
 const T=THREE,{PI,sin,cos,abs,min,max,sqrt}=Math,tau=PI*2;
 const random=kit.rng(941829),r=(a,b)=>a+(b-a)*random(),turn=()=>tau*random();
 const C=x=>new T.Color(x),V=(...p)=>new T.Vector3(...p);
 const root=new T.Group();root.name='白砂の浜・波打ち際';scene.add(root);
 const bed=world.beachBed,height=world.ground;
 const wind={value:0},autumn={value:0},frost={value:0},counts=[];
 // Locate a given contour by walking along its normal, not along a
 // simplified ellipse. This leaves the channel clear at the western end.
 function contour(a,q){
   let x=45+(14+q)*cos(a)*1.26,z=-14.5+(14+q)*sin(a);
   for(let i=0;i<5;i++){
     const n=bed(x,z)-q,dx=(bed(x+.06,z)-bed(x-.06,z))/.12,dz=(bed(x,z+.06)-bed(x,z-.06))/.12;
     const d=n/max(.38,dx*dx+dz*dz);x-=dx*d;z-=dz*d;
   }
   return [x,z];
 }
 function shape(){
   const p=[],c=[],uv=[],bend=[],ix=[];
   function pt(x,y,z,tint,flex=0,u=0,v=0){
     p.push(x,y,z);c.push(tint.r,tint.g,tint.b);uv.push(u,v);return bend.push(flex)-1;
   }
   const quad=(a,b,d,e)=>ix.push(a,b,d,d,b,e);
   function finish(){
     const g=new T.BufferGeometry();
     for(const [n,a,k] of [['position',p,3],['color',c,3],['uv',uv,2],['sway',bend,1]])g.setAttribute(n,new T.Float32BufferAttribute(a,k));
     g.setIndex(ix);g.computeVertexNormals();return g;
   }
   return {pt,ix,quad,finish};
 }
 // A bleached trunk passes through several forks. Carry the same moving
 // normal along each curved limb, keeping timber grain parallel to its axis.
 const wood=shape(),woodMat=kit.wood(0xffffff);
 woodMat.vertexColors=true;woodMat.side=T.DoubleSide;woodMat.bumpScale=.016;
 function driftwood(angle,q,scale,reverse){
   const [x,z]=contour(angle,q),y=height(x,z);
   const a=Math.atan2(bed(x,z+.2)-bed(x,z-.2),bed(x+.2,z)-bed(x-.2,z))+PI*.5+(reverse?PI:0);
   const map=([u,v,w])=>V(x+(cos(a)*u-sin(a)*w)*scale,y+v*scale,z+(sin(a)*u+cos(a)*w)*scale);
   function bough(nodes,base,tip){
     const path=new T.CatmullRomCurve3(nodes.map(map));
     const n=nodes.length*2,sides=base>.14?15:8;
     const frames=path.computeFrenetFrames(n,false),len=path.getLength();
     const phase=turn(),edge=turn(),tint=C(0xe4c498),raw=C(0x8c5935);
     for(let j=0;j<=n;j++){
       const u=j/n,v=path.getPointAt(u),rad=scale*(base*(1-u)+tip*u)*(1+.078*sin(14*u+edge));
       let first;
       for(let i=0;i<=sides;i++){
         const h=i*tau/sides,k=h+phase+.47*u;
         const d=rad*(1+.07*cos(5*k)+.109*cos(3*h+edge+2*u)-.21*max(0,cos(6*k))**8);
         const p=v.clone().addScaledVector(frames.normals[j],d*cos(h)).addScaledVector(frames.binormals[j],d*sin(h));
         if(j===n)p.addScaledVector(frames.tangents[j],tip*scale*(.34*sin(6*h)+.62*cos(h*3)));
         const c=tint.clone().lerp(raw,.08+.48*max(0,cos(6*k))**5+.24*(1-u));
         c.multiplyScalar((1+.28*(p.y-v.y)/rad)*(.57+.53*min(1,max(0,p.y-y)*3)));
         const b=wood.pt(p.x,p.y,p.z,c,0,u*len*.84,i/sides);
         if(!i)first=b;
         if(i&&j)wood.quad(b-sides-2,b-sides-1,b-1,b);
       }
       if(j===0||j===n){
         const cap=wood.pt(v.x,v.y,v.z,raw);
         for(let i=0;i<sides;i++)wood.ix.push(cap,first+i+(j?0:1),first+i+(j?1:0));
       }
     }
   }
   bough([[-1.62,.09,.13],[-1.3,.17,.02],[-.66,.33,-.08],[.18,.14,.13],[1.12,.12,.17],[2.24,.025,-.36]],.285,.084);
   bough([[-.86,.29,-.06],[-.68,.56,.02],[-.52,.94,.17],[-.29,1.05,.13],[.12,1.22,.23]],.148,.026);
   bough([[-.61,.74,.1],[-.72,1.03,-.18],[-.56,1.21,-.21]],.076,.02);
   bough([[.19,.15,.16],[.67,.46,.32],[1.01,.52,.31],[1.44,.76,.18]],.098,.026);
   bough([[.94,.11,.12],[1.23,.29,-.28],[1.54,.32,-.67]],.068,.039);
   for(let i=0;i<7;i++){
     const h=i*tau/7,d=r(.47,.96);
     bough([[-1.38,.17,.1],[-1.67,.16+.21*sin(h),.11+.32*cos(h)],
       [-1.82,.19+.51*sin(h+.27),.12+.58*cos(h)],[-1.63-d,.26+d*sin(h),.1+d*cos(h)]],r(.076,.143),.021);
   }
 }
 for(const args of [[-.402,1.2,1.01,true],[-1.21,1.16,.62,false],[.78,.93,.76,false],
   [1.84,.95,.84,true],[-2.29,.91,.56,true]])driftwood(...args);
 const logs=new T.Mesh(wood.finish(),woodMat);logs.castShadow=logs.receiveShadow=true;logs.name='陽に晒された流木';root.add(logs);
 const probe=new T.Object3D();
 function batch(g,items,name,animate=false,light=.57){
   const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
   const o=new T.InstancedMesh(g,m,items.length);o.name=name;root.add(o);
   items.forEach(([x,y,z,s,a,col,rx=0,rz=0],i)=>{
     probe.position.set(x,y,z);probe.rotation.set(rx,a,rz,'ZXY');probe.scale.setScalar(s);
     probe.updateMatrix();o.setMatrixAt(i,probe.matrix);o.setColorAt(i,col);
   });
   o.receiveShadow=true;
   o.computeBoundingSphere();o.boundingSphere.radius+=.38;
   counts.push([o,items.length,Math.ceil(items.length*light)]);
   if(!animate)return;
   m.customProgramCacheKey=()=>'seagrass';
   m.onBeforeCompile=sh=>{
     Object.assign(sh.uniforms,{shoreWind:wind,shoreAutumn:autumn,shoreFrost:frost});
     sh.vertexShader='attribute float sway;uniform float shoreWind,shoreAutumn,shoreFrost;\n'+sh.vertexShader
       .replace('#include <begin_vertex>',`
         #include <begin_vertex>
         vec2 anchor=instanceMatrix[3].xz;
         float phase=dot(anchor,vec2(1.21,.69));
         float breeze=.62+sin(1.68*shoreWind+phase)+.36*sin(3.2*shoreWind-1.27*phase);
         vec3 shift=vec3(.083,-.015,.042)*sway*breeze;
         transformed+=vec3(dot(instanceMatrix[0].xyz,shift),shift.y*length(instanceMatrix[0].xyz),dot(instanceMatrix[2].xyz,shift))/length(instanceMatrix[0].xyz);
         vColor.rgb*=mix(vec3(1.),vec3(1.93,.85,.56),shoreAutumn);
         vColor.rgb=mix(vColor.rgb,vColor.g*vec3(1.25,1.48,1.76),shoreFrost);
       `);
   };
 }
 function marram(){
   const {pt,quad,finish}=shape();
   for(let j=0;j<8;j++){
     const a=j*2.4,d=r(.13,.48),h=r(.48,.86)-.32*d,w=r(.015,.035);
     const hue=C([0xb9c55b,0x79a459,0x92b757,0x4d8b50][j%4]);
     for(let row=0;row<=2;row++)for(let k=-1;k<=1;k+=2){
       const f=row/2,radius=.064+d*f*f,width=k*w*(1-.97*f**3);
       const y=h*f+.34*d*sin(f*PI);
       const b=pt(cos(a)*radius-sin(a)*width,y,sin(a)*radius+cos(a)*width,hue.clone().multiplyScalar((.22+1.03*f)*(k<0?.73:1.19)),f*f);
       if(k===1&&row)quad(b-3,b-2,b-1,b);
     }
   }
   // Oat-like seed heads, taller and drier than the blades beneath.
   {
     const a=.6,h=1.08;
     const rings=[[0,.009,0x57752e],[.76,.006,0xb0a348],[.82,.034,0xca9a4b],
       [.94,.029,0xffda78],[1,.002,0xfff6b2]];
     for(let i=0;i<rings.length;i++){
       const [f,w,tint]=rings[i];
       for(let k=0;k<=4;k++){
         const b=k*PI/2;
         const v=pt(.21*cos(a)*f*f+w*cos(b),f*h,.21*sin(a)*f*f+w*sin(b),C(tint),f*f);
         if(k&&i)quad(v-6,v-5,v-1,v);
       }
     }
   }
   return finish();
 }
 function bindweed(){
   const {pt,quad,ix,finish}=shape();
   for(let j=0;j<11;j++){
     const a=j*2.4,d=r(.22,.48),h=r(.15,.36);
     for(let k=0;k<=2;k++)for(let edge=-1;edge<=1;edge++){
       const w=edge*(k===1?.114:.017),t=k*.5;
       const b=pt(cos(a)*d*t-sin(a)*w,h*t+.12*sin(PI*t)+.034*abs(edge),
         sin(a)*d*t+cos(a)*w,C(k===0?0x284932:edge===1?0x438643:edge?0x86b458:0xa5c463),t*.52);
       if(k&&edge>-1)quad(b-4,b-3,b-1,b);
     }
   }
   // Fused flower bells. Five pale, radial folds running to the yellow throat.
   for(let j=0;j<3;j++){
     const a=j*2.4,d=r(.12,.32),x=cos(a)*d,z=sin(a)*d,y=r(.32,.51);
     const s=pt(x*.5,.06,z*.5,C(0x5b7a38));pt(x*.5+.017,.06,z*.5,C(0x486622));
     pt(x,y,z,C(0x82a640),.54);pt(x+.014,y,z,C(0x82a640),.54);quad(s,s+1,s+2,s+3);
     const base=pt(x,y,z,C(0xffb810),.54);
     const hue=C(j===2?0x628fff:j===0?0xfffbf0:0xff599e);
     for(let k=0;k<=10;k++){
       const b=k*tau/10,v=cos(b-a),fold=k%2===0;
       const p=pt(x+.037*cos(b),y+.058-v*.021,z+.037*sin(b),C(0xffeedc),.55);
       const w=fold?.114:.151;
       pt(x+.029*cos(a)+w*cos(b),y+(fold?.078:.111)-v*.067,z+.029*sin(a)+w*sin(b),
         fold?hue.clone().lerp(C(0xffe2fa),.53):hue,.57);
       if(k){ix.push(base,p,p-2);quad(p-2,p,p-1,p+1);}
     }
   }
   return finish();
 }
 const grass=[],flowers=[];
 for(let i=0;i<158;i++){
   const a=r(-2.58,2.49),q=r(2.55,6.28);
   const [cx,cz]=contour(a,q);
   const variation=.73+.33*random()+.115*cos(5*a);
   const flower=i%3===1;
   for(let j=0;j<(flower?4:8);j++){
     const x=cx+r(-1.13,1.13),z=cz+r(-1.13,1.13),y=height(x,z);
     if(y<.146||y>1.56||z< -34||x<23)continue;
     const s=(flower?r(.74,1.06):r(.43,1.21))*variation;
     (flower?flowers:grass).push([x,y-.067,z,s,turn(),C(0xfffdf4).multiplyScalar(r(.75,1.25))]);
   }
 }
 for(let i=0;i<92;i++){
   const x=r(24.6,35.2),z=-16.4-.79*sin(.34*(x-19))+(i%2?-1:1)*r(6.14,8.36);
   const y=height(x,z);
   if(y>.075&&y<1.18)(i%6===0?flowers:grass).push([x,y-.06,z,r(.45,.87),turn(),C(0xf7ebea)]);
 }
 // Taller coastal shrubs shade the back of the dunes. The break between
 // the arch and driftwood stays open and dry, with flowering edges only.
 const bush=world.makeSprigs(root,kit,false,wind);
 function rose(x,z,size){
   const y=height(x,z),a=turn();
   if(y<.35||z< -37.7)return;
   const tint=C([0x427455,0x659c42,0x60884b,0x8ca44e][Math.floor(random()*4)]);
   for(let j=0;j<18;j++){
     const f=j/18,hue=tint.clone().multiplyScalar(.63+f*.48+r(.09,.55));
     bush.spray(x,y-.067,z,a+j*2.4,size*(.18+.77*f),size*(1.09-.8*f),.42*size,hue,.13*size,r(-.64,.64));
   }
 }
 for(let i=0;i<151;i++){
   const a=i<75?r(-1.7,.09):r(-2.45,2.35),q=r(4.19,7.63);
   const [x,z]=contour(a,q),s=r(.79,1.74);
   rose(x,z,s);
   if(i%3===0){
     const [u,v]=contour(a,q-1.56),y=height(u,v);
     if(y>.22)flowers.push([u,y-.051,v,r(.94,1.48),turn(),C(0xfff9f7)]);
   }
 }
 bush.finish();
 batch(marram(),grass,'潮風にそよぐ砂丘の草',true);
 batch(bindweed(),flowers,'浜昼顔の群落',true,.68);
 // Beachcombing details, with low, rippled shells and five raised arms.
 function scallop(){
   const {pt,quad,ix,finish}=shape();
   const base=pt(0,.09,-.47,C(0xb86f53));
   for(let k=0;k<=26;k++){
     const a=(k-13)*.078;
     const rib=k%2?.91:1;
     for(let j=1;j<=3;j++){
       const t=j/3,len=t*(.85+.59*cos(a))*rib;
       const col=C([0xd7907a,0xffbd9a,0xffefda][j-1]).multiplyScalar(k%2?.69:1);
       const b=pt(sin(a)*len,(.12+.29*sin(PI*t))*rib*sqrt(cos(a))-.05*t,cos(a)*len-.47,col);
       if(k){if(j===1)ix.push(base,b-3,b);else quad(b-4,b-3,b-1,b);}
     }
   }
   return finish();
 }
 function star(){
   const {pt,ix,quad,finish}=shape(),heart=pt(0,.308,0,C(0xffad59));
   for(let k=0;k<5;k++){
     const a=k*tau/5;
     for(let j=0;j<4;j++){
       const d=[.23,.51,.79,1][j];
       for(let h=-1;h<=1;h++){
         const x=cos(a),z=sin(a),width=h*(1.04-d)*.217+.093*d*d*sin(k*3.36);
         const p=pt(x*d-z*width,h?.047:.044+.2*(1-d),z*d+x*width,C(h?0xe85831:0xff9946));
         if(h>-1){if(j)quad(p-4,p-3,p-1,p);else ix.push(heart,p,p-1);}
       }
     }
   }
   return finish();
 }
 const stones=[],shells=[],stars=[];
 function detail(list,x,z,size,col){
   const y=height(x,z),dx=height(x+.12,z)-height(x-.12,z),dz=height(x,z+.12)-height(x,z-.12);
   list.push([x,y+(list===stones?-.041*size:.002),z,size,turn(),C(col),-Math.atan(dz/.24),Math.atan(dx/.24)]);
 }
 const tints=[0xb9a085,0xbab8ad,0x849793,0x75827f,0xe0cbab,0xa58772,0xbfaa8f];
 function pebbles(cx,cz,scale,n){
   for(let k=0;k<n;k++){
     const a=turn(),d=r(.06,.91)*scale;
     detail(stones,cx+cos(a)*d,cz+sin(a)*d*.79,scale*r(.051,.15)*(1.22-d*.53),tints[Math.floor(random()*tints.length)]);
   }
 }
 for(const [x,z] of [[44.64,-14.82],[48.27,-10.33],[47.6,-17.29],[51.5,-12.7],[42.61,-12.76]]){
   pebbles(x,z,1.18,8);
   detail(shells,x-.17,z+.18,.156,0xffeedb);detail(shells,x+.26,z-.07,.108,0xffba94);
 }
 detail(stars,44.42,-14.26,.21,0xfff7cf);detail(stars,48.56,-10.9,.183,0xffd8c7);
 for(let i=0;i<74;i++){
   const [x,z]=contour(r(-2.56,2.43),r(-3.65,1.63));
   pebbles(x,z,r(.57,1.32),5);
   if(i%3===0)detail(stars,x,z,r(.116,.179),0xffe7cb);
   detail(shells,x+.25,z+.24,r(.065,.139),i%2?0xfce6db:0xffc383);
 }
 const pebble=new T.IcosahedronGeometry(1,0),stoneCol=[],p=pebble.attributes.position;
 for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i),w=1+.1*sin(3*x+7*z);
   p.setXYZ(i,x*w,.45*y,z*.78*w);
   const light=.48+.57*max(0,y);
   stoneCol.push(light,light,light);
 }
 pebble.setAttribute('color',new T.Float32BufferAttribute(stoneCol,3));
 pebble.computeVertexNormals();
 batch(pebble,stones,'白砂に沈む小石',false,.54);
 batch(scallop(),shells,'薄紅の貝殻',false,.58);
 batch(star(),stars,'星形のヒトデ',false,.68);
 function update(t,dt,boat,night,quality,season){
   root.visible=boat.x> -2&&boat.z> -47;
   if(!root.visible)return;
   wind.value=t;autumn.value=season===2?1:0;frost.value=season===3?.82:0;
   // Keep the driftwood and bank silhouette from the neighbouring lake.
   // Resolve individual blades, shells and pebbles over the approach.
   const detail=max(0,min(1,(boat.x-10)/19,(boat.z+43)/11));
   for(const [mesh,hi,lo] of counts){
     mesh.count=Math.round((quality?lo:hi)*(.1+.9*detail*detail*(3-2*detail)));
   }
 }
 return {root,update};
};
