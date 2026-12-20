'use strict';
// The same head sits on the walking, rowing and resting rigs. Local -Z is
// forward. Millimetres below keep the sizes of facial features legible.
window.createAnglerHead=function(kit){
  const T=THREE,{sin,cos,exp,sqrt,abs,pow,PI,min,max}=Math,tau=PI*2;
  const V=(...xyz)=>new T.Vector3(...xyz),C=n=>new T.Color(n);
  const sq=x=>x*x,bell=x=>exp(-sq(x)),clamp=x=>min(1,max(0,x));
  function smooth(x){x=clamp(x);return x*x*(3-2*x);}
  function joint(parent,x=0,y=0,z=0){
    const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
  }
  const root=new T.Group(),head=joint(root);
  root.name='湖畔の釣り人・顔と麦わら帽子';
  head.scale.setScalar(.001);
  const face=joint(head),hair=joint(head),eyes=joint(head),brows=joint(head);
  const crown=joint(head,0,144,8),straw=joint(crown),band=joint(crown);
  const plume=joint(crown,-164,65,-111);
  const plain=new T.MeshStandardMaterial({roughness:.79,vertexColors:true});
  function piece(g,geo,tint=0xffffff,x=0,y=0,z=0){
    const m=plain.clone();m.color.setHex(tint);
    const o=new T.Mesh(geo,m);o.position.set(x,y,z);g.add(o);return o;
  }
  function oval(g,tint,x,y,z,w,h,d,n=12){
    return piece(g,new T.SphereGeometry(1,n,Math.ceil(n/2)).scale(w,h,d),tint,x,y,z);
  }
  function piping(g,tint,pts,r,steps=12,closed=false){
    const path=new T.CatmullRomCurve3(pts.map(p=>V(...p)),closed);
    return piece(g,new T.TubeGeometry(path,steps,r,5,closed),tint);
  }
  function finish(g,kind){
    kit.batch(g);
    for(const o of g.children)if(o.isMesh)lakeTailor.coat(o.material,kind);
  }
  // Parametric surfaces baked once per part. Join the normals across a UV seam.
  function grid(g,w,h,pfn,reverse=false,loop=false){
    const pos=[],idx=[],colour=[],uv=[],t=C(0xffffff);
    for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
      const u=i/w,v=j/h,k=i+j*(w+1);
      t.setHex(0xffffff);
      const [x,y,z,s=u,b=v]=pfn(u,v,t,j);
      pos.push(x,y,z);uv.push(s,b);colour.push(t.r,t.g,t.b);
      if(i<w&&j<h){
        if(reverse)idx.push(k,k+w+1,k+1,k+1,k+w+1,k+w+2);
        else idx.push(k,k+1,k+w+1,k+1,k+w+2,k+w+1);
      }
    }
    const geo=new T.BufferGeometry();
    for(const [name,data,d] of [['position',pos,3],['color',colour,3],['uv',uv,2]])
      geo.setAttribute(name,new T.Float32BufferAttribute(data,d));
    geo.setIndex(idx);geo.computeVertexNormals();
    if(loop){
      const a=geo.attributes.normal,vec=V(),b=V();
      for(let j=0;j<=h;j++){
        const k=j*(w+1);
        vec.fromBufferAttribute(a,k).add(b.fromBufferAttribute(a,k+w)).normalize();
        a.setXYZ(k,...vec);a.setXYZ(k+w,...vec);
      }
    }
    return piece(g,geo);
  }
  // A rounded jaw, cheek pads, eye sockets, bridge and nose tip share a
  // continuous surface. Features sample it directly, including at the temple.
  const jaw=y=>.835+.165*smooth((y+139)/116);
  const width=y=>161*sqrt(max(0,1-sq((y-15)/166)))*jaw(y);
  const bulge=(x,y)=>7*bell((abs(x)-85)/42)*bell((y+32)/36)
      -3*bell((abs(x)-62)/34)*bell((y-2)/25)
      +8*bell(x/13)*bell((y+1)/37)+13*bell(x/15)*bell((y+27)/11)
      +4*bell(x/43)*bell((y+83)/29);
  const front=(x,y)=>4-159*sqrt(max(0,1-sq((y-15)/166)-sq(x/(161*jaw(y)))))-bulge(x,y);
  const blush=C(0xf37358),rose=C(0xf59772),peach=C(0xffc999);
  grid(face,80,60,(u,v,t)=>{
    const a=tau*(u-.5),y=15+166*sin((v-.5)*PI*.997),x=width(y)*sin(a);
    const z=cos(a)>0?front(x,y):4-159*cos(a)*sqrt(max(0,1-sq((y-15)/166)));
    const cheek=bell((abs(x)-90)/35)*bell((y+36)/19);
    t.copy(peach).lerp(blush,.73*cheek+.54*bell(x/19)*bell((y+27)/14))
     .lerp(rose,.46*bell((abs(x)-69)/43)*bell((y-16)/36)+.55*bell(x/32)*bell((y+70)/10));
    t.multiplyScalar(.87+.13*cos(a)-.24*smooth((y-17)/78)-.26*smooth((-y-81)/70)
      -.25*bell(x/15)*bell((y+36)/6)+.22*bell(x/10)*bell((y+23)/6));
    return [x,y,z];
  },true,true);
  for(const s of [-1,1]){
    oval(face,0xf2a475,s*158,-3,-8,37,47,32,24);
    oval(face,0xdb7956,s*173,-1,-32,15,26,10,20).rotation.y=-s*.66;
    piping(face,0xe99069,[[167*s,-17,-38],[177*s,-8,-43],[173*s,8,-40],
      [179*s,14,-36]],3.8);
    for(const [x,y,d] of [[75,-38,1.65],[84,-42,1.38],[95,-34,1.8],[66,-46,1.04],[105,-39,1.02]])
      oval(face,0xd0865a,s*x,y,front(x,y),d,d*.9,d*.74,8);
    grid(brows,22,4,(u,v,t)=>{
      const x=s*(32+61*u),w=4.15*pow(sin(PI*u),.39)*(1.28-.68*u);
      const y=34+8.25*sin(PI*u)+1.6*u+w*(2*v-1);
      t.setHex(0x582918).multiplyScalar(.73+.53*v+.4*u);
      return [x,y,front(x,y)-4-1.4*sin(PI*v)];
    },s>0);
    grid(face,16,3,(u,v,t)=>{
      const x=s*(39+54*u),y=-25-4*sin(PI*u)+3*u+2.1*v*sin(PI*u);
      t.setHex(0xde8b65);
      return [x,y,front(x,y)-1];
    },s>0);
  }
  grid(face,30,8,(u,v,t)=>{
    const x=32*(2*u-1),w=pow(sin(PI*u),.43);
    const y=-68+8.2*sq(x/32)+.87*sin(x*.064)+(v-.67)*w*14;
    t.setHex(v<.38?0xf8b482:0x803424).multiplyScalar(v===.125?1.35:1.);
    return [x,y,front(x,y)-1.5-1.35*w*sin(PI*v)];
  },true);
  finish(face,'skin');finish(brows,'hair');
  // Smile deforms the cheek and lip together, even in a close-up.
  const smile={value:0},skin=face.children[0].material,base=skin.onBeforeCompile;
  skin.onBeforeCompile=function(shader,renderer){
    base.call(this,shader,renderer);
    shader.uniforms.warmSmile=smile;
    shader.vertexShader='uniform float warmSmile;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 offset=(vec3(abs(position.x),position.yz)-vec3(33.,-62.,-135.))/vec3(27.,26.,31.);
      float lift=warmSmile*exp(-dot(offset,offset));
      transformed.xy+=vec2(1.66*clamp(position.x/24.,-1.,1.),4.75)*lift;
    `);
  };
  const skinKey=skin.customProgramCacheKey();
  skin.customProgramCacheKey=()=>skinKey+'|smile';
  // Convex eye patches. The lid slides across the cornea independently of
  // the iris, so blinking does not squash the pupil. One draw for both eyes.
  const gaze={value:new T.Vector3(0,0,1)};
  for(const s of [-1,1]){
    grid(eyes,18,14,(u,v)=>{
      const x=(u-.5)*74,y=(v-.5)*62,px=61*s+x;
      return [px,y,front(px,y)-1.6-10*max(0,1-sq(x/37)-sq(y/31)),x/33,y/25];
    },true);
  }
  kit.batch(eyes);
  const cornea=eyes.children[0],glass=cornea.material;
  cornea.castShadow=false;
  glass.roughness=.47;
  glass.onBeforeCompile=shader=>{
    shader.uniforms.eyeMotion=gaze;
    shader.vertexShader='varying vec3 aperture;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n aperture=vec3(uv,sign(position.x));');
    shader.fragmentShader=`
      varying vec3 aperture;
      uniform vec3 eyeMotion;
      float bead(vec2 v){return exp(-dot(v,v));}
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      vec2 area=aperture.xy;
      float sx=area.x*aperture.z;
      float arc=sqrt(max(.0,1.-sx*sx));
      float lid=eyeMotion.z;
      float mid=-.06+.084*sx+.15*(1.-lid)*arc;
      float upper=mid+(.94+.08*sx)*lid*arc-area.y;
      float lower=area.y-mid+.86*lid*arc;
      float bias=max(.015,.37*fwidth(area.y));
      if(min(upper+.096,lower+.052)<0.||abs(sx)>1.) discard;
      vec2 p=vec2((area.x+.078*aperture.z-eyeMotion.x)*1.35,area.y-.048-eyeMotion.y);
      float r=length(p),a=atan(p.y,p.x+.00001);
      float spokes=sin(23.*a+2.*sin(11.*a)+r*6.)+.58*sin(51.*a+17.*r);
      vec3 honey=mix(vec3(.124,.034,.007),vec3(.84,.377,.078),1.-smoothstep(-.78,.29,p.y));
      honey*=1.+.165*spokes*(1.-smoothstep(.031,.119,bias));
      honey+=vec3(.11,.048,.008)*exp(-abs(r-.59)*33.);
      vec3 pupil=vec3(.018,.006,.005);
      vec3 iris=mix(pupil,honey,smoothstep(.49-bias,.53+bias,r));
      iris=mix(iris,pupil,smoothstep(.77-bias,.90+bias,r));
      vec3 white=mix(vec3(.55,.35,.29),vec3(1.,.91,.76),smoothstep(.0,.5,min(upper,lower+.1)));
      vec3 dye=mix(iris,white,smoothstep(.935-bias,.94+bias,r));
      float rim=min(upper-.074,lower+.01);
      float sclera=smoothstep(-bias,bias,rim);
      diffuseColor.rgb=mix(pupil,dye*(.57+.43*smoothstep(.0,.67,upper)),sclera);
    `).replace('#include <opaque_fragment>',`
      vec2 sparkle=p+.16*normalize(vViewPosition).xy;
      float gloss=bead((sparkle-vec2(.30,.409))/vec2(.148,.165))
                 +.84*bead((sparkle-vec2(.48,.173))/.075)
                 +.38*bead((sparkle+vec2(.294,.492))/.083);
      outgoingLight=outgoingLight*.86+diffuseColor.rgb*.16;
      outgoingLight+=sclera*(vec3(1.8,1.73,1.59)*gloss+
        vec3(.033,.065,.091)*bead((p-vec2(-.2,.418))/vec2(.71,.247)));
      #include <opaque_fragment>
    `);
  };

  // The swept locks have their own longitudinal UVs. A continuous darker
  // undercoat closes gaps when the tips move in the breeze.
  grid(hair,48,17,(u,v,t)=>{
    const a=(u-.5)*tau,c=cos(a),nape=82-180*smooth((.96-c)/1.54);
    const y=176+(nape-176)*v,r=sqrt(1-sq((y-21)/194));
    t.setHex(0x59291d).multiplyScalar(.49+.37*sin(v*PI)+.14*cos(15*a));
    return [175*r*sin(a),y,15-177*r*c+6*max(0,c)];
  },false,true);
  function lock(points,w,d,hex,angle){
    const [x,,z]=points[0];
    const path=new T.CatmullRomCurve3([V(x*.81,158,z*.93),...points.map(p=>V(...p))]);
    const sa=sin(angle),ca=cos(angle),p=V();
    const detail=ca>.16&&w>10;
    grid(hair,detail?12:10,detail?17:12,(u,v,t)=>{
      path.getPoint(v,p);
      const taper=.01+(.71+.29*sin(PI*v))*(1-pow(v,3.7));
      const across=cos(tau*u)*w*taper,depth=sin(tau*u)*d*taper;
      t.setHex(hex).multiplyScalar(.60+.46*bell((v-.48)/.28)+.16*bell((u-.33)/.12)
        -.21*sq(cos(tau*u)));
      return [p.x+ca*across+sa*depth,p.y,p.z+sa*across-ca*depth];
    },true,true);
  }
  const chestnut=[0x773c26,0x843f24,0x683322,0x71331d,0x8f4727];
  for(let i=0;i<13;i++){
    const a=(.535+.93*i/12)*PI,b=a+.078*sin(1.3*i);
    const arc=(theta,r,y)=>[r*sin(theta),y,16-r*cos(theta)];
    const len=84-28*cos(a)+11*cos(4*i);
    lock([arc(a,136,118),arc(a,172,47),arc(b,177,-41),arc(b+.16,163,-len)],
      36+6*sin(i),19,chestnut[i%5],a);
  }
  for(const s of [-1,1]){
    lock([[121*s,131,-74],[142*s,85,-90],[159*s,47,-67],[171*s,20,-49]],22,15,0x6d331f,s*1.15);
    lock([[101*s,120,-61],[140*s,75,-67],[161*s,16,-56],[137*s,-67,-68]],31,19,0x68321c,s*1.13);
    lock([[106*s,119,-89],[136*s,64,-83],[150*s,2,-74],[153*s,-39,-63]],18,14,0x854123,s*1.04);
    lock([[103*s,121,-84],[129*s,75,-98],[139*s,34,-93],[126*s,0,-115]],14,12,0x9b4b2b,s*.95);
  }
  lock([[-55,127,-99],[-88,97,-122],[-114,65,-112],[-143,17,-73]],33,21,0x72331c,-.8);
  lock([[-29,122,-121],[-62,94,-145],[-83,69,-139],[-119,43,-115]],27,18,0x884625,-.55);
  lock([[47,123,-109],[81,92,-134],[115,60,-116],[138,17,-91]],35,22,0x73351e,.7);
  lock([[18,128,-109],[47,98,-148],[78,77,-144],[111,47,-116]],35,22,0x874324,.42);
  lock([[-13,129,-118],[7,96,-149],[38,77,-157],[78,58,-146]],34,17,0x9a4b29,.17);
  lock([[-13,123,-126],[-31,99,-148],[-47,70,-159],[-59,48,-149]],24,16,0x703116,-.3);
  lock([[-32,125,-129],[-24,92,-157],[-3,67,-161],[31,42,-150]],29,17,0x874227,0);
  // Finer wisps break up the silhouette without transparent cards.
  lock([[-30,126,-141],[-40,98,-160],[-31,76,-165],[-10,54,-163]],7,5,0x8e4423,-.16);
  lock([[-20,129,-141],[1,98,-166],[22,84,-172],[58,61,-159]],8,6,0x994927,.13);
  lock([[62,128,-135],[91,90,-151],[111,71,-133],[122,37,-113]],7,6,0x894024,.67);
  lock([[-88,137,-108],[-117,97,-128],[-140,60,-95],[-155,37,-83]],6,5,0x843d20,-.86);
  lock([[-57,129,-134],[-69,108,-151],[-82,89,-153],[-110,69,-140]],8,6,0x974927,-.52);
  finish(hair,'hair');

  // Turned straw brim, shallow pinched crown, bound edge and two-colour braid.
  const profile=[[.01,1],[147,2],[183,0],[223,-8],[268,-16],[304,-19],[333,-17],[345,-12],
    [345,-6],[337,-3],[308,-7],[271,-5],[226,4],[207,10],[198,17],[196,37],
    [193,66],[189,99],[182,123],[173,140],[158,151],[134,158],[110,157],[85,150],[63,146],[.01,146]];
  // Preserve the width of each braid over both rounded and flat sections.
  const seam=[0];
  for(let j=1;j<profile.length;j++){
    const [r,y]=profile[j],[s,z]=profile[j-1];
    seam.push(seam[j-1]+Math.hypot(r-s,y-z)/156);
  }
  function polar(a,r,y){
    const bend=sq(r/345)*(8*sin(2*a+.4)+19*cos(a)+4*cos(5*a)+8);
    return [sin(a)*r,y+bend,-cos(a)*r];
  }
  grid(straw,64,profile.length-1,(u,v,t,j)=>{
    const [r,y]=profile[j],a=(u-.5)*tau;
    t.setHex(j<8?0xc28944:0xf3bd65).multiplyScalar(
      (.95+.045*cos(3*a)+.026*sin(21*a))*(1-.39*bell((j-14)/1.6)-.15*bell((j-24)/2)));
    return [...polar(a,r,y),u*2,seam[j]];
  },true,true);
  function trim(g,r,y,colour,radius){
    piping(g,colour,Array.from({length:40},(_,i)=>polar(i/40*tau,r,y)),radius,64,true);
  }
  trim(straw,344,-8,0x9b5621,6);
  trim(straw,335,-3,0xfcd378,2.6);
  trim(straw,325,-4,0xbf8038,2.2);
  trim(straw,152,154,0xdf9f49,2.1);
  finish(straw,'straw');
  grid(band,56,6,(u,v,t)=>{
    t.setHex(0x197279).multiplyScalar(.88+.13*sin(v*10)-.23*sq(cos(v*PI)));
    return [...polar((u-.5)*tau,202-v*9,19+58*v+2*cos(4*u*tau)),u*4,v*.26];
  },true,true);
  trim(band,202,21,0x103f48,4);
  trim(band,195,75,0x14535b,4);
  trim(band,197,68,0xffce75,2.1);
  trim(band,203,29,0xd6a854,1.6);
  // A brass rosette anchors two barbed feathers above the band.
  const pin=joint(band,-168,53,-116);
  pin.rotation.y=-.61;
  for(let i=0;i<8;i++){
    const a=tau*i/8;
    oval(pin,0xf3b745,0,15*sin(a),15*cos(a),6,5,12,8).rotation.x=-a;
  }
  oval(pin,0x86431e,-1,0,0,9,14,14);
  oval(pin,0x55c8bd,-7,0,0,8,10,10);
  finish(band,'cloth');
  function feather(len,w,slant,back,base,tip){
    const shaft=v=>[-1-slant*v, -12+len*(v-.21*v*v),-5+back*sq(v)+22*v];
    const c=C(tip);
    grid(plume,4,36,(u,v,t,j)=>{
      const [x,y,z]=shaft(v),k=2*u-1;
      const width=w*pow(max(.001,sin(PI*v)),.62)*(1-.43*v);
      const notch=(j===15||j===26||j===29)&&k>0||j===20&&k<0;
      const n=k*width*(notch?.51:1);
      t.setHex(base).lerp(c,smooth((v-.51)/.36)).multiplyScalar(.92-.26*abs(k)+.085*sin(49*v));
      return [x+n*.87+abs(k)*4,y+n*.22,z+n*.57];
    });
    piping(plume,0xffda84,Array.from({length:8},(_,i)=>shaft(i/7)),1.55,14);
  }
  feather(115,20,111,104,0xc34928,0xffad49);
  feather(176,24,80,65,0x126376,0x76d8d5);
  finish(plume,'cloth');
  for(const o of plume.children)o.material.side=T.DoubleSide;

  function update(t,drive=0,look=0,effort=0,calm=false){
    const wave=sin(2*t)+.48*sin(4.8*t+.7),step=drive*sin(10*t);
    const beat=t%10.6,blink=bell((beat-1.65)*18)+bell((beat-6.8)*16)+bell((beat-7.08)*21);
    smile.value=(calm?.67:.19)+.245*(1+sin(1.23*t))+.24*abs(look)-.46*effort;
    const opening=(calm?.9:1)-effort*.12-.085*smile.value;
    gaze.value.set(-.24*look+.035*wave,-.082*effort-.074*abs(look),opening*(1-.99*blink));
    brows.position.y=1.24*wave-1.9*effort-blink;
    brows.rotation.z=.022*look+.009*sin(t*1.7);
    hair.rotation.set(.009*wave+.017*step,.016*sin(t*2.3)+.008*look,.01*step);
    crown.rotation.set(.028+.01*sin(2*t-.5)+.017*step-.03*effort,0,.015+.011*wave);
    plume.rotation.set(.048*wave+.035*step,.038*sin(3*t),.032*wave+.036*drive*sin(10*t-.5));
  }
  update(0);
  return {root,update};
};
