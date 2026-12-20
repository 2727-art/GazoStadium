'use strict';
// The same waterline circles set the scale for the reef, the pilot's clearance
// and the breakers. Each island is cut into several tilted, interlocking slabs.
window.createStraitIslets=function(scene,kit,world){
 const T=THREE,{PI,sin,cos,abs,min,max,floor,pow}=Math,tau=2*PI;
 const rand=kit.rng(83385),range=(a,b)=>a+rand()*(b-a),turn=()=>tau*rand();
 const V=(...p)=>new T.Vector3(...p),C=h=>new T.Color(h),scaled=(c,s)=>c.clone().multiplyScalar(s);
 const root=new T.Group();root.name='島間の瀬・潮風に削られた岩島';scene.add(root);
 const clock={value:0},season={value:1},hull={value:V()};
 function batch(){
   const positions=[],colors=[],uv=[],faces=[];
   function point(p,c,u=0,v=0){
     positions.push(p.x,p.y,p.z);colors.push(c.r,c.g,c.b);uv.push(u,v);return positions.length/3-1;
   }
   function face(a,b,c,d){faces.push(a,b,c,c,d,a);}
   function build(name,mat){
     const g=new T.BufferGeometry();
     for(const [key,ar,n] of [['position',positions,3],['color',colors,3],['uv',uv,2]])
       g.setAttribute(key,new T.Float32BufferAttribute(ar,n));
     g.setIndex(faces);g.computeVertexNormals();
     const part=new T.Mesh(g,mat);part.castShadow=part.receiveShadow=true;
     part.name=name;root.add(part);return part;
   }
   return {point,face,faces,build};
 }
 const shelf=batch(),grass=batch(),pine=batch(),shade=batch();
 // Tiled octave fields for triplanar mineral grain, quartz veins and lichen.
 const data=new Uint8Array(256*256*4),seed=kit.rng(490413);
 const grid=Float32Array.from({length:65536},seed);
 function sample(u,v,n){
   const x=floor(u),z=floor(v),a=x&(n-1),b=(x+1)&(n-1),c=(z&(n-1))*256,d=((z+1)&(n-1))*256;
   u-=x;v-=z;u=u*u*(3-2*u);v=v*v*(3-2*v);
   return ((1-u)*grid[a+c]+u*grid[b+c])*(1-v)+((1-u)*grid[a+d]+u*grid[b+d])*v;
 }
 for(let i=0;i<65536;i++){
   const x=i%256,y=i>>8,a=sample(x/64,y/64,4),b=sample(x/16,y/16,16);
   const c=sample(x/4,y/4,64),d=sample(x/2,y/2,128);
   data[4*i]=255*(a*.48+b*.31+c*.16+d*.05);
   data[4*i+1]=255*(b*.31+c*.41+d*.28);
   data[4*i+2]=255*(d*.27+seed()*.73);data[4*i+3]=255;
 }
 const grit=new T.DataTexture(data,256,256,T.RGBAFormat);
 grit.magFilter=T.LinearFilter;grit.generateMipmaps=true;grit.minFilter=T.LinearMipmapLinearFilter;
 grit.wrapS=grit.wrapT=T.RepeatWrapping;grit.needsUpdate=true;
 const rock=new T.MeshStandardMaterial({vertexColors:true});
 rock.onBeforeCompile=s=>{
   Object.assign(s.uniforms,{mineral:{value:grit},rockSeason:season});
   const vars='varying vec3 ledge; varying vec2 shelfParams;\n';
   s.vertexShader=vars+s.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\nledge=position;shelfParams=uv;');
   s.fragmentShader=vars+'uniform sampler2D mineral;uniform float rockSeason;\n'+s.fragmentShader
   .replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     vec3 N=(vec4(normal,0.)*viewMatrix).xyz;
     vec3 w=N*N;w*=w;w/=max(.001,dot(w,vec3(1.)));
     vec3 p=ledge*.79;
     vec3 grain=texture2D(mineral,p.xy).rgb*w.z
               +texture2D(mineral,p.xz).rgb*w.y
               +texture2D(mineral,p.zy).rgb*w.x;
     vec3 g=grain-.5;
     float wet=1.-smoothstep(.045,.39,ledge.y+.19*g.r+.095*g.g);
     float bed=ledge.y+shelfParams.x*ledge.x+.083*ledge.z+.12*g.r+.042*g.g;
     float band=sin(17.*bed+1.36*sin(7.*bed+3.*grain.r));
     float quartz=1.-smoothstep(.01,.067,abs(sin(6.2*bed+grain.r+.37*grain.g)));
     float fault=sin(3.88*ledge.x-2.4*ledge.z+.68*ledge.y+1.75*g.r+.24*g.g);
     float fissure=1.-smoothstep(.019,.13,abs(fault));
     fissure*=smoothstep(.14,.48,grain.r+.11*g.g);
     float facet=clamp((N.y-.04)*1.05,0.,1.);
     vec3 base=diffuseColor.rgb*(.97+.87*g.r+.73*g.g+.52*g.b+.105*band);
     base*=1.-.72*fissure-.25*smoothstep(.83,.996,band);
     base+=.037*smoothstep(.86,.979,1.-abs(fault-.17));
     base+=vec3(.169,.158,.134)*quartz;
     base*=mix(vec3(1.),vec3(.26,.36,.41),wet);
     float cover=smoothstep(.56,.83,.8*facet+1.65*g.r+.72*g.g+.26*g.b+shelfParams.y);
     cover*=smoothstep(.16,.42,ledge.y);
     vec3 moss=mix(vec3(.029,.078,.022),vec3(.37,.44,.043),smoothstep(.3,.73,grain.g+g.r*.53));
     if(rockSeason>1.5)moss*=vec3(1.56,.81,.47);
     base=mix(base,moss*(1.+.85*g.b+g.g),cover);
     if(rockSeason>2.5)base=mix(base,vec3(.71,.83,.95),smoothstep(.47,.82,facet+.38*g.r)*(1.-wet));
     diffuseColor.rgb=base;
     roughnessFactor=mix(.86,.19+.13*g.g,wet);
     vec3 fractured=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
     normal=normalize(mix(normal,fractured,.59)+g*(.19-.09*wet));
   `);
 };
 lakeDetail.rock(rock,.89,.339);
 function offset(p,a,r,h){return V(p.x+cos(a)*r,p.y+h,p.z+sin(a)*r);}
 // Fine grass bends towards the channel. Flat, warm, five-petalled flowers
 // catch the sun along shallow joints near the top of the western outcrop.
 function tuft(p,l,bloom){
   const leaf=C(0x456932).lerp(C(0xbed34b),rand());
   for(let i=0;i<9;i++){
     const a=turn(),u=range(.11,.96)*l,h=range(.38,1.28)*l,w=range(.024,.071)*l;
     const q=offset(p,a,u*.19,-.026),b=offset(q,a,u*.4,h*.69),top=offset(q,a,u,h);
     top.x+=l*.35;b.x+=l*.09;
     const c=scaled(leaf,range(.54,1.61)),foot=scaled(c,.19);
     const k=grass.point(offset(q,a+PI/2,w,0),foot);
     grass.point(offset(q,a-PI/2,w,0),foot);
     grass.point(offset(b,a-PI/2,w*.55,0),c,.43);
     grass.point(offset(b,a+PI/2,w*.55,0),c,.43);
     grass.face(k,k+1,k+2,k+3);
     grass.faces.push(k+3,k+2,grass.point(top,scaled(c,1.36),1));
   }
   if(!bloom)return;
   const pink=rand()<.47;
   const gold=scaled(C(pink?0xff598c:0xffb21a),1.7),sun=scaled(C(pink?0xffbad5:0xffed76),2.1);
   for(let j=0;j<6;j++){
     const a=turn(),h=l*range(.88,1.67),q=offset(p,a,h*.44,h);
     const k=grass.point(p,leaf);grass.point(offset(p,a,.012,0),leaf);grass.point(q,leaf,1);
     grass.faces.push(k,k+1,k+2);
     const core=grass.point(q,C(0xff7205),1),width=range(.041,.073);
     for(let m=0;m<5;m++){
       const d=a+m*tau/5,y=width*(.38-.72*sin(d));
       const b=grass.point(offset(q,d-.54,width*.78,y),gold,1);
       grass.point(offset(q,d,width,y+.004),sun,1);
       grass.point(offset(q,d+.54,width*.78,y),gold,1);
       grass.face(core,b,b+1,b+2);
     }
   }
 }
 // Radii pinch between beds. Long vertical joints continue round the lower
 // skirt and open into ledges above the high-water mark.
 function block(x,z,w,depth,top,foot,tilt,cover,angle,base=false){
   const n=w>1?23:w>.52?14:9;
   const seed=turn(),phase=turn(),shape=base?.94:range(.55,.85);
   const hue=C(0x5b6775).lerp(C(0xb49b7a),range(.18,.68)).multiplyScalar(range(.87,1.21));
   const slab=[[0,.09,1.18],[.88,.14,1.12],[.99,.21,1.1],[1,.31,1],[.84,.39,.94],
     [.81,.44,.51],[.91,.51,1.03],[.97,.69,.98],[.84,.74,.82],[.82,.77,.58],
     [.96,.83,1.04],[1,.985,.88],[base?1.01:1.08,1.09,.71],[1.16,1.41,.83]];
   const points=[];
   const lift=base?min(top*.45,.138):min(.3,top*.42,w*.58);
   const taper=base?0:(w>1?.04:.22)+.09*cos(seed);
   const column=a=>Math.sign(a)*pow(abs(a),shape);
   for(let j=0;j<slab.length;j++){
     const [width,drop,light]=slab[j];
     for(let i=0;i<n;i++){
       const rise=max(0,1-drop),a=i*tau/n;
       const b=width*(1-rise*taper+.05*sin(a*3+phase)+.047*cos(a*6-seed)+.026*sin(a*9+phase+j*.68));
       const u=w*column(cos(a))*b,v=depth*column(sin(a))*b;
       const dx=u*cos(angle)-v*sin(angle)+rise*w*.15*cos(phase);
       const dz=u*sin(angle)+v*cos(angle)+rise*depth*.16*sin(phase);
       const crinkle=lift*(sin(a*3+phase)*.24+cos(a*5+seed)*.11+.1*sin(a*9+j*.9))*width;
       const y=j===13?foot:j===12?-.14:j===11?.018:max(.026,top*(1.1-drop)+(crinkle-tilt*dx-.083*dz)*min(1,rise*2.3));
       const q=V(x+dx,y,z+dz);
       const c=scaled(hue,light*(.92+.16*sin(a*4+phase)+range(-.085,.085)));
       const k=shelf.point(q,c,tilt,cover);
       if(j>0){
         const next=k+(i===n-1?1-n:1);
         shelf.face(k-n,next-n,next,k);
       }
       if(!base&&j===1)points.push(q);
     }
   }
   if(!base&&top>.32){
     for(let i=0;i<points.length;i++){
       const q=points[i];
       if(q.y<.28||rand()>.46+cover)continue;
       tuft(q,range(.103,.27),rand()<.17+cover);
     }
   }
 }
 // A tilted column ends in a broken plane. Separate strips let the sides
 // catch light as long facets while retaining a narrow worn bevel.
 function joint(x,z,w,d,h,slant,lean,az,cover=-.12){
   const co=cos(az),si=sin(az),shift=turn(),n=w>.54?10:7;
   const face=C(0x526071).lerp(C(0xa4967d),range(.1,.69));
   const rows=[[0,1,1.23],[.79,.98,1.16],[1,.936,1.06],[1.014,.87,.95],
     [1,.57,.92],[1.04,.54,.53],[1.055,.512,.86],[1.11,.3,.84],[1.09,.13,.73],[1.09,0,.51]];
   const rim=[];
   for(let j=0;j<n;j++){
     const a=tau*j/n+shift,dx=cos(a)*range(.76,1.11),dz=sin(a)*range(.84,1.12);
     const u=w*Math.sign(dx)*pow(abs(dx),.61),v=d*Math.sign(dz)*pow(abs(dz),.66);
     const top=h*(1+.09*sin(3*a+shift)+range(-.06,.06))+slant*u+.12*v;
     rim.push([u,v,max(.08,top)]);
   }
   for(let i=0;i<rows.length;i++){
     const [r,t,light]=rows[i];
     for(let j=0;j<n;j++){
       const [dx,dz,y]=rim[j];
       const u=dx*r*(1+.058*sin(2*j+i*.76))+lean*w*t;
       const v=dz*r*(1+.041*cos(j*4+i*.85));
       const q=V(x+u*co-v*si,i===9?-min(.48,h):t*(h+(y-h)*r),z+v*co+u*si);
       const hue=scaled(face,light*(.91+.19*cos(j*3+shift)+.07*sin(j-i*.9)));
       const k=shelf.point(q,hue,-slant,cover);
       if(i>0){
         const m=k+(j===n-1?1-n:1);
         shelf.face(k-n,m-n,m,k);
       }
       if(i===1&&q.y>.29&&rand()<.23+cover)tuft(q,range(.12,.3),rand()>.53);
     }
   }
 }
 function fern(p,len){
   for(let i=0;i<7;i++){
     const a=i*2.4+p.x,h=len*range(.75,1.27),color=C(0x6eaf41).lerp(C(0xd3e44d),rand()*.5);
     let last=p;
     for(let n=1;n<=11;n++){
       const t=n/11,q=offset(p,a,h*t,h*(.43*sin(t*3.78)-.04));
       const c=scaled(color,.46+t*.8);
       const id=grass.point(last,c,(n-1)/11);
       grass.point(offset(last,a+PI/2,.011,0),c,(n-1)/11);
       grass.point(offset(q,a+PI/2,.011,0),c,t);
       grass.point(q,c,t);grass.face(id,id+1,id+2,id+3);
       for(const sign of [-1,1]){
         const tip=offset(q,a+1.08*sign,h*.22*(1.28-t),h*.054);
         grass.faces.push(id,id+3,grass.point(tip,c,t));
       }
       last=q;
     }
   }
 }
 for(const [i,[x,z,r,h]] of world.straitRocks.entries()){
   const tilt=i%2===0?.158:-.166;
   const foot=min(-2.15,world.ground(x,z)-1.5);
   block(x,z,r*.96,r*.96,min(h*.27,.36),foot,tilt*.34,-.32,turn(),true);
   // A stepped outcrop with a full, irregular footprint at the waterline.
   const a=turn(),count=r>1?7:4;
   for(let j=0;j<count;j++){
     const b=a+tau*j/count,d=range(.51,.59)*r;
     const level=range(.24,.69)-sin(b)*.105+cos(b)*(i%2?.14:-.15);
     const u=x+cos(b)*d,v=z+sin(b)*d;
     if(i===3||i===0&&j%3===0){
       block(u,v,r*.36,r*.32,h*max(.18,level),-min(1,r),tilt,.07,b+PI/2);
     }else{
       joint(u,v,r*.34,r*range(.26,.33),h*max(.25,level),range(-.43,.62),range(-.34,.36),b+PI/2,.03);
     }
   }
   if(i===0){
     block(x,z,r*.6,r*.59,h,foot,tilt,.23,-.09);
     joint(x-1,z+.77,.57,.65,2.09,-.21,.26,.4,.11);
     joint(x-.24,z+1.21,.4,.45,1.43,-.48,-.44,.26,.22);
     joint(x+1.11,z+.64,.51,.5,1.34,-.68,-.34,-.26,.19);
     joint(x+1.48,z+.35,.35,.42,.69,.56,.15,.1,.16);
   }else if(i===1){
     joint(x+.52,z-.31,.79,.84,h*1.22,.54,.43,-.24);
     joint(x-.48,z+.14,.67,.94,h*.87,.92,.4,-.16);
     joint(x-.93,z+.63,.48,.69,h*.59,.57,.33,.08,.11);
     joint(x+.58,z+.92,.53,.64,h*.68,-.57,.62,-.11);
     joint(x+1.41,z+.46,.43,.47,h*.53,.31,.25,.14);
   }else{
     const s=i%2?1:-1;
     joint(x+r*.13,z,r*.52,r*.66,h,.65*s,.38*s,range(-.34,.46),.03);
     joint(x-r*.38,z+.23*r,r*.34,r*.56,h*.74,.38*s,.34*s,.15,.05);
   }
 }
 const rocks=shelf.build('石英の走る水際の岩盤',rock);
 // Place the small colonies on the actual fracture surfaces.
 const ray=new T.Raycaster(),down=V(0,-1,0);
 for(const [i,sites] of [
   [0,[[-1.26,.84],[-.88,1.12],[-.33,1.41],[.56,1.1],[1.06,.95],[1.5,.39],[-.85,.48],[.37,.95]]],
   [1,[[-.88,1.17],[.41,1.21],[1.24,1.02]]],[2,[[.21,.5],[-.38,.29]]],[3,[[.27,.2]]]
 ]){
   const [x,z]=world.straitRocks[i];
   for(const [u,v] of sites){
     ray.set(V(x+u,4,z+v),down);
     const hit=ray.intersectObject(rocks)[0];
     if(!hit||hit.point.y<.17)continue;
     const p=hit.point;
     fern(p,i<2?range(.32,.57):.265);
     if(i!==3)tuft(p,range(.16,.29),true);
   }
 }
 // A single red pine, bent east by the prevailing wind. The taper follows
 // parallel-transported rings so the bark grain rounds the elbows and roots.
 const [cx,cz,radius,height]=world.straitRocks[0],scale=min(1,radius/2.14);
 const local=(x,y,z)=>V(cx+x*scale,height+y*scale,cz+z*scale);
 const needles=world.makeSprigs(root,kit,true,clock);
 function branch(nodes,n,count){
   const path=new T.CatmullRomCurve3(nodes.map(a=>local(a[0],a[1],a[2])));
   const u=V(0,0,1),v=V(),radial=V(),phase=turn(),length=path.getLength();
   const base=C(0xa67146).lerp(C(0x633e2b),rand()*.6);
   for(let j=0;j<=count;j++){
     const t=j/count,index=t*(nodes.length-1),k=min(nodes.length-2,floor(index));
     const width=(nodes[k][3]+(nodes[k+1][3]-nodes[k][3])*(index-k))*scale;
     const p=path.getPoint(t),d=path.getTangent(t);
     u.addScaledVector(d,-u.dot(d)).normalize();v.crossVectors(d,u).normalize();
     for(let i=0;i<=n;i++){
       const a=tau*i/n+t*.84+.16*sin(t*8+phase);
       const lobe=sin(5*a+phase)+.56*sin(a*9-phase+t*6)+.25*sin(a*14+t*23);
       radial.copy(u).multiplyScalar(cos(a)).addScaledVector(v,sin(a));
       const p0=p.clone().addScaledVector(radial,width*(1+lobe*.118));
       const c=scaled(base,max(.22,.85+.27*lobe+.21*radial.y));
       const id=pine.point(p0,c,t*length,i/n*.81+.018*sin(t*12+phase));
       if(i&&j)pine.face(id-n-2,id-n-1,id,id-1);
     }
   }
 }
 for(let i=0;i<8;i++){
   const a=i*tau/8,x=cos(a),z=sin(a);
   branch([[-.27,.18,0,.119],[x*.34-.23,.028,z*.28,.106],[x*.68-.17,-.052-.12*x-.08*z,z*.64,.069],
     [x*.98-.11,-.09-.21*x-.1*z,z*.94,.041],[x*1.13,-.43-.26*x-.15*z,z*1.16,.003]],8,12);
 }
 branch([[-.33,-.16,0,.247],[-.25,.31,.01,.176],[-.39,.67,-.07,.143],
         [.12,.96,-.19,.119],[.37,1.31,-.24,.085],[.99,1.58,-.38,.058],[1.31,1.78,-.45,.018]],22,38);
 // Flattened masses of old needles carry the inner shade. Fine twig sprays
 // extend above and beyond the canopy, with brighter needles at the tips.
 function cushion(p,w,az){
   const hue=C(0x174337).lerp(C(0x44732e),rand()*.73);
   const n=11,sy=range(.43,.62),phase=turn();
   for(let j=0;j<=4;j++){
     const b=PI*(.5-j/4);
     for(let i=0;i<n;i++){
       const a=i*tau/n,d=w*cos(b)*(.85+.12*sin(5*a+phase)+.064*sin(a*3+j*3));
       const y=sy*w*sin(b)+w*.081*sin(a*6+phase)*cos(b);
       const q=offset(p,a,d,y);q.x+=.16*d*cos(a);
       const k=shade.point(q,scaled(hue,.42+.64*(sin(b)+.6)+.078*sin(a*5+phase)),.38);
       if(j){
         const next=k+(i===n-1?1-n:1);
         shade.face(k-n,next-n,next,k);
       }
     }
   }
   for(let i=0;i<22;i++){
     const a=az+i*2.4,d=range(.74,1.38)*w,rise=range(-.19,.83)*w;
     const c=C(0x295538).lerp(C(0xa7c33d),max(0,.52*rand()+.47*rise/w)).multiplyScalar(1.17);
     needles.spray(p.x+.08*w,p.y,p.z,a,rise,d,w*range(.4,.73),c,-.041*w,range(-.42,.42));
   }
 }
 function tier(nodes,w){
   branch(nodes,10,15);
   const [x,y,z]=nodes[nodes.length-1],p=local(x,y,z);
   cushion(p,w*scale,0);
   const [u,v,b]=nodes[nodes.length-2];
   for(let i=0;i<6;i++){
     const a=i*2.4+z,d=w*range(.47,.95),h=w*range(-.24,.23);
     const q=[x+cos(a)*d,y+h,z+sin(a)*d,.007];
     branch([[u,v,b,.039],[x+.28*d*cos(a),y-.113,z+.38*d*sin(a),.027],q],5,5);
     cushion(local(...q),w*scale*range(.42,.86),a);
   }
 }
 tier([[-.34,.61,-.07,.109],[.35,.62,.09,.086],[.76,.495,.23,.072],[1.53,.57,.17,.055],[2.1,.79,.24,.018]],.42);
 tier([[-.35,.65,-.07,.103],[-.79,.57,-.07,.07],[-1.26,.69,.05,.053],[-1.67,.88,.04,.016]],.425);
 tier([[-.24,.6,-.05,.073],[-.16,.58,-.54,.047],[.01,.69,-1.08,.024],[.23,.93,-1.26,.017]],.46);
 tier([[.31,.6,.09,.048],[.74,.87,.31,.036],[1.07,.94,.54,.026],[1.2,1.03,.56,.016]],.335);
 tier([[.06,.93,-.19,.088],[-.32,1.13,-.31,.059],[-.71,1.14,-.28,.044],[-.97,1.36,-.06,.018]],.44);
 tier([[.25,1.19,-.19,.084],[.7,1.27,-.24,.073],[1.27,1.14,-.46,.054],[1.8,1.25,-.53,.038],[2.26,1.34,-.54,.013]],.394);
 tier([[.39,1.32,-.24,.066],[.31,1.28,-.66,.052],[.49,1.48,-.94,.032],[.41,1.6,-1.04,.017]],.42);
 tier([[.41,1.31,-.27,.063],[.36,1.43,.02,.041],[.09,1.49,.11,.032],[.13,1.62,.2,.012]],.361);
 tier([[.85,1.55,-.35,.057],[1.15,1.65,-.41,.043],[1.31,1.78,-.45,.037],[1.4,1.88,-.53,.022]],.46);
 // Wind-broken spur and a low tuft hanging over the rock face.
 branch([[-.24,.31,.04,.083],[-.085,.34,.49,.041],[.23,.28,.72,.025],[.17,.44,.86,.004]],8,11);
 branch([[.35,.62,.09,.062],[.66,.77,-.42,.035],[.83,.88,-.57,.019],[.82,1.04,-.61,.002]],7,9);
 tier([[1.53,.57,.17,.051],[1.85,.45,.37,.043],[2.24,.39,.46,.034],[2.5,.47,.46,.009]],.294);
 const bark=kit.wood();bark.vertexColors=true;bark.bumpScale=.032;
 pine.build('潮風を受ける一本松',bark);
 needles.finish();
 function greenery(){
   const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
   m.onBeforeCompile=s=>{
     Object.assign(s.uniforms,{gust:clock,spring:season});
     s.vertexShader='uniform float gust,spring;\n'+s.vertexShader
       .replace('#include <begin_vertex>',`
       #include <begin_vertex>
       float wind=sin(position.z+position.x*.61+gust*1.44)+.32*sin(position.y*4.1+gust*3.1);
       transformed.xz+=uv.x*vec2(.046,.022)*wind;
       if(spring>1.5&&position.y<2.8)vColor.rgb*=vec3(1.68,.75,.55);
       if(spring>2.5)vColor.rgb=mix(vColor.rgb,vec3(.76,.83,.92),.52+.31*normal.y);
     `);
   };
   return m;
 }
 const green=greenery();
 shade.build('風にそよぐ松の青葉',green);
 const blooms=grass.build('岩の割れ目の黄花',green);blooms.castShadow=false;
 // Cut an aperture only in the high camera where a crag screens the boat.
 // The low camera and its mirror pass always see the full silhouette.
 for(const mesh of root.children){
   const mat=mesh.material;
   if(mat.userData.aperture)continue;
   mat.userData.aperture=true;
   const before=mat.onBeforeCompile,oldKey=mat.customProgramCacheKey();
   mat.customProgramCacheKey=()=>oldKey+'-strait';
   mat.onBeforeCompile=(s,r)=>{
     before(s,r);
     s.uniforms.straitHull=hull;
     s.vertexShader='uniform vec3 straitHull;varying vec3 reefOffset;\n'+s.vertexShader
       .replace('#include <project_vertex>','#include <project_vertex>\nreefOffset=mvPosition.xyz-(modelViewMatrix*vec4(straitHull,1.)).xyz;');
     s.fragmentShader='varying vec3 reefOffset;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>',`
       #include <clipping_planes_fragment>
       if(cameraPosition.y>10.&&reefOffset.z>.33&&length(reefOffset.xy)<2.48){
         float coverage=smoothstep(1.54,2.48,length(reefOffset.xy));
         if(fract(dot(floor(gl_FragCoord.xy),vec2(.7481,.5612)))>coverage)discard;
       }
     `);
   };
 }
 function update(t,focus,night,quality,s){
   root.visible=!!focus&&abs(focus.x)<51&&abs(focus.z-cz)<49;
   if(!root.visible)return;
   hull.value.set(focus.x,.43,focus.z);
   clock.value=t;season.value=s??1;
   const near=abs(focus.x)<20&&abs(focus.z-cz)<20;
   blooms.visible=near;rocks.castShadow=near||!quality;
 }
 return {root,update};
};
