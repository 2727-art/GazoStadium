'use strict';
// Stations count metres aft from the eyes. The animal and its suspended
// bubbles write depth into the lake pass, never into an overlay on the HUD.
window.createLeviathan=function(scene,kit,atlas=false){
  const T=THREE,{sin,cos,PI,max,min}=Math,rng=kit.rng(361865);
  const tau=2*PI,clamp=x=>min(1,max(0,x)),smooth=x=>clamp(x)**2*(3-2*clamp(x));
  const group=new T.Group();group.name='竜の淵・リヴァイアサン';if(!atlas)scene.add(group);
  const xyz=[],indices=[],tints=[],glow=[],coat=[],hinge=[],features=[];
  // A material chart and a local rig for each appendage. Negative part
  // numbers are rigid fin rays that must follow the membrane they support.
  const hide=1,iris=2,feeler=3,dorsal=4,paired=5,fluke=6,cheek=7,enamel=8;
  let mandible=0;
  // Linear colours, prior to water absorption. Most light stays confined
  // to the small islands along the lateral line and the iris.
  const belly=[.0005,.002,.008],skin=[.001,.006,.017],plate=[.0014,.013,.031],
    edge=[.004,.049,.084],bone=[.003,.028,.056],ink=[0,.0006,.004],
    scale=[.004,.046,.073],teal=[.005,.23,.34],ice=[.024,.87,1.2];
  // The air-side surface uses a separate palette in linear light so sunlit
  // bone and gold do not wash out the dark silhouette seen from a boat.
  const gold=[.003,.021,.039],ivory=[.006,.03,.05],mouth=[0,.0002,.002],
    mane=[.002,.017,.033],gem=[.016,.59,.73],rose=[.003,.002,.008],line=[0,.003,.006];
  const colours=new Map([
    [belly,[.22,.48,.5,.26]],[skin,[.012,.093,.176,.33]],
    [plate,[.015,.172,.25,.49]],[edge,[.19,.61,.62,.55]],
    [bone,[.078,.22,.27,.4]],[scale,[.041,.37,.39,.36]],
    [ink,[.0005,.001,.005,.04]],[teal,[.02,.67,.92,.15]],
    [ice,[.38,2.6,3.4,.04]],[gold,[.89,.429,.081,.92]],
    [ivory,[.94,.78,.51,.2]],[mouth,[.065,.004,.027,0]],
    [mane,[.031,.051,.174,.5]],[gem,[.023,1.1,1.45,.19]],
    [rose,[.48,.043,.11,.09]],[line,[.005,.019,.05,.13]]
  ]);
  function vertex(p,c,l=0,gain=1,part=0,u=0,v=0){
    const id=glow.length;
    const [r,g,b,m]=colours.get(c);
    coat.push(r*gain,g*gain,b*gain,m);hinge.push(mandible);
    // Retain the station even when the atlas centres and turns the model.
    features.push(part,u,v,p[0]);
    xyz.push(...p);tints.push(c[0]*gain,c[1]*gain,c[2]*gain);glow.push(l);return id;
  }
  function join(a,b,n,closed=true){
    for(let i=0;i<n-(closed?0:1);i++){
      const j=(i+1)%n;indices.push(a+i,a+j,b+i,b+i,a+j,b+j);
    }
  }
  function loft(rows,c,n=22){
    let prev;
    for(const [s,y,w,h] of rows){
      const at=glow.length;
      for(let j=0;j<n;j++){
        const a=tau*j/n;
        // Mirror the scale chart around the dorsal keel and belly seam.
        const arc=min(a,tau-a);
        vertex([s,y+h*cos(a),w*sin(a)],c,0,.72+.42*cos(a),
          c===skin||c===belly?hide:0,s*5.6,arc*4.2);
      }
      if(prev!==undefined)join(prev,at,n);
      prev=at;
    }
  }
  function oval(s,y,z,rx,ry,rz,c,l=0,tilt=0,part=0){
    const n=part===iris?32:atlas?20:12,steps=part===iris?20:atlas?12:7;let prev;
    for(let j=0;j<=steps;j++){
      const a=PI*j/steps,at=glow.length;
      for(let i=0;i<n;i++){
        const b=tau*i/n,x=rx*sin(a)*cos(b),u=ry*cos(a);
        vertex([s+x*cos(tilt)-u*sin(tilt),y+u*cos(tilt)+x*sin(tilt),z+rz*sin(a)*sin(b)],c,l,1,part,x/rx,u/ry);
      }
      if(j)join(prev,at,n);
      prev=at;
    }
  }
  // Tapered bone, rays and barbels. Parallel transport keeps narrow tubes
  // from flipping as they curl away from the cheek.
  function tube(path,c,l=0,n=7,part=0,rib=0){
    if(!part&&(c===gold||c===ivory)){
      // Round the horns and cusps while keeping both attachment points.
      const rounded=[path[0]];
      for(let j=1;j+1<path.length;j++){
        const p=path[j];
        for(const t of [-.24,0,.24]){
          const q=path[j+(t<0?-1:1)];
          rounded.push(p.map((x,k)=>t?x+(q[k]-x)*Math.abs(t):x+.06*(path[j-1][k]+path[j+1][k]-2*x)));
        }
      }
      rounded.push(path[path.length-1]);
      path=rounded;part=enamel;n=max(10,n);
    }
    let prev,axis=new T.Vector3(0,0,1);
    for(let j=0;j<path.length;j++){
      const [s,y,z,r]=path[j],at=glow.length;
      const tangent=new T.Vector3().fromArray(path[min(j+1,path.length-1)])
        .sub(new T.Vector3().fromArray(path[max(j-1,0)])).normalize();
      if(Math.abs(tangent.dot(axis))>.998)axis.set(0,1,0);
      const u=tangent.clone().cross(axis).normalize();
      axis=u.clone().cross(tangent).normalize();
      for(let i=0;i<n;i++){
        const a=tau*i/n,p=r*cos(a),q=r*sin(a);
        vertex([s+axis.x*p+u.x*q,y+axis.y*p+u.y*q,z+axis.z*p+u.z*q],c,l,1,
          part,j/(path.length-1),part===enamel?min(a,tau-a)/PI:rib);
      }
      if(j)join(prev,at,n);
      prev=at;
    }
  }
  function barbel(path,c=bone){
    const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
    tube(curve.getSpacedPoints(36).map((p,i)=>[...p.toArray(),.042*(1-i/36)+.008]),c,0,9,feeler);
  }
  // A folded fan between each pair of fin rays.
  function fin(rays,c,kind=dorsal){
    let prev;
    for(let k=0;k<2*rays.length-1;k++){
      const i=k*.5,bridge=k%2;
      const [start,end]=rays[Math.floor(i)],next=rays[Math.ceil(i)];
      const at=glow.length,ray=[];
      for(let j=0;j<=8;j++){
        const f=j/8,bow=sin(PI*f);
        const v=start.map((x,k)=>x*(1-f)+end[k]*f);
        if(bridge){
          for(let b=0;b<3;b++)v[b]=.5*(v[b]+next[0][b]*(1-f)+next[1][b]*f);
          v[0]-=.054*f*f;
          if(kind===dorsal)v[2]-=.024*bow;
          else v[1]-=.044*bow;
        }
        v[0]-=.13*bow;v[1]+=(bridge?.059:i%2?.038:.08)*bow;
        vertex(v,c,0,(bridge?.63:i%2?.68:.94)*(.72+f*.47),kind,f,i);
        ray.push([...v,(i?.024:.058)*(1-.95*f)]);
      }
      if(i)join(prev,at,9,false);
      prev=at;if(!bridge)tube(ray,i?bone:edge,0,5,-kind,i);
    }
  }
  // Lifted snout, independently sculpted lower jaw, orbit and operculum.
  loft([[-2.16,.013,.01,.01],[-2.068,-.051,.34,.176],[-1.61,-.11,.48,.236],
    [-1.1,-.072,.5,.25],[-.64,.01,.64,.37],[-.27,.052,.77,.53],
    [.22,.062,.85,.63],[.69,.06,.79,.64],[1.35,.014,.68,.54]],skin,24);
  mandible=1;
  loft([[-2.012,-.36,.03,.013],[-1.85,-.418,.35,.073],[-1.33,-.51,.39,.115],
    [-.78,-.45,.53,.15],[-.18,-.36,.67,.265],[.52,-.26,.67,.36],[1,-.21,.4,.21]],belly);
  mandible=0;
  tube([[-1.18,.1,0,.08],[-.54,.41,0,.135],[.04,.63,0,.13],
    [.34,.82,0,.092],[1.06,1.21,0,.004]],gold);
  for(const side of [-1,1]){
    const mirror=rows=>rows.map(([s,y,z,r])=>[s,y,z*side,r]);
    oval(-1.82,.043,.35*side,.14,.059,.087,ink,0,.28);
    tube(mirror([[-2.05,.044,.23,.083],[-1.87,.2,.264,.051],[-1.71,.29,.272,.002]]),gold);
    // The swept brow and the forked crown share a root just over the eye.
    tube(mirror([[-.97,.124,.45,.05],[-.57,.317,.56,.133],[-.1,.498,.62,.174],
      [.38,.58,.61,.188],[.94,.81,.87,.112],[1.55,1.043,1.27,.082],[2.46,1.28,1.58,.002]]),gold,0,12);
    tube(mirror([[.74,.73,.81,.092],[.98,.995,.89,.073],[1.49,1.25,1,.005]]),ivory);
    tube(mirror([[1.27,.96,1.13,.076],[1.72,.94,1.56,.04],[2.18,1.01,1.96,.002]]),ivory);
    oval(-.217,.155,.733*side,.359,.193,.117,ink,0,.27);
    oval(-.221,.149,.826*side,.191,.108,.048,ice,1,.28,iris);
    oval(-.239,.15,.871*side,.04,.098,.017,ink,0,.13,-iris);
    oval(-.294,.17,.884*side,.024,.024,.016,ice,1);
    tube(mirror([[-.45,.04,.735,.027],[-.19,.009,.836,.033],[.07,.079,.866,.025],[.33,.227,.88,.002]]),edge);
    for(let i=0;i<4;i++){
      const y=.43-.235*i;
      tube(mirror([[.02,y*.8,.66,.112],[.47,y,.808,.159],
        [.85,y*1.24,.97,.109],[1.64-.087*i,y*1.8,1.48-i*.11,.004]]),i===0?edge:plate);
      oval(.445,y-.057,.966*side,.09,.034,.019,teal,.79,y*.3);
    }
    barbel(mirror([[-1.89,-.09,.34],[-1.96,.009,.59],[-1.61,-.017,.94],
      [-.85,-.223,1.13],[.03,-.55,1.4],[.7,-.67,1.62],[1.37,-.5,1.69],
      [2.07,-.32,1.58]]),gold);
    mandible=1;
    barbel(mirror([[-1.24,-.46,.21],[-.86,-.61,.357],[-.29,-.76,.519],[.23,-.74,.72],
      [.67,-.58,.83],[1.33,-.65,.94]]));
    mandible=0;
    for(let i=0;i<7;i++){
      const s=-1.87+i*.193,h=-.23+.025*i,z=.355+.023*i,size=i===1||i===5?.34:.21;
      tube(mirror([[s,h+.067,z,.078],[s,h-.028,z,.064],[s+.025,h-size*.66,z-.022,.033],
        [s+.098,h-size,z-.042,.001]]),ivory,0,8);
    }
  }
  const shape=[
    [.54,.015,.67,.51],[1.28,-.02,.743,.57],[2.5,-.08,.98,.71],
    [3.58,-.12,1.07,.804],[5.4,-.12,.94,.747],[7.65,-.1,.77,.63],
    [10.1,-.058,.59,.525],[12.3,-.015,.417,.396],
    [14.7,0,.297,.268],[16.12,.034,.142,.152],[17.1,.04,.072,.072],[18,.066,0,0]
  ];
  function profile(s){
    const i=shape.findIndex(v=>v[0]>=s),a=shape[max(0,i-1)],b=shape[i];
    const k=i?(s-a[0])/(b[0]-a[0]):0;
    return a.map((v,j)=>v+(b[j]-v)*k);
  }
  loft(Array.from({length:105},(_,i)=>profile(.54+(18-.54)*i/104)),skin,26);
  for(const side of [-1,1]){
    for(let i=0;i<34;i++){
      const s=1.32+i*.439,[,y,w,h]=profile(s),a=1.18+.138*sin(i*.68);
      // Pearl-sized spots along the line of scales, with lit points spaced
      // apart so the creature stays legible as one dark mass at a distance.
      const p=y+cos(a)*h,d=side*w*sin(a);
      oval(s,p,d,.193*w,.085*h,.039*w,scale,0,-.22);
      oval(s-.028,p+.011,d*1.035,.052*w,.035*h,.021*w,i%4===0?teal:scale,.8);
      for(let j=0;j<3;j++){
        const start=.58+j*.4;
        const ridge=[];
        for(let k=0;k<4;k++){
          const u=s+.104*k,angle=start+.128*k,[,v,r,b]=profile(u);
          ridge.push([u,v+b*cos(angle),side*r*sin(angle),(.028-.0068*k)*w]);
        }
        tube(ridge,j===0?bone:plate,0,4);
      }
    }
    const ribs=(s,reach,spread,dip,scaleY)=>{
      const rays=[];
      for(let i=0;i<11;i++){
        const f=i/10;
        const root=s+1.57*f,[,y,w]=profile(root);
        const u=reach-1.48*f-.17*sin(PI*f)+.23*cos(i*PI)*f;
        rays.push([[root,y+.066,side*w*.84],
          [u,dip+scaleY*sin(f*PI)*.66-.36*f,side*(spread-.92*f-.35*sin(f*PI))]]);
      }
      fin(rays,plate,paired);
    };
    ribs(2.29,6.9,3.02,-.56,.39);
    ribs(9.68,12.95,1.75,-.53,.43);
    // Long twin lobes of the tail fan flex behind the caudal peduncle.
    const rays=[];
    for(let i=0;i<=9;i++){
      const f=i/9;
      rays.push([[15.82+1.32*f,.03,.09*side],
        [20.05-1.8*f+(atlas?.145*(1-f)-.39*sin(PI*f)+.033*cos(i*PI):.145*cos(i*PI)),
          .56-.54*f,side*(1.96*(1-f)**1.38)]]);
    }
    fin(rays,plate,fluke);
    if(atlas){
      // The flukes are usually submerged. In the guide each leading edge
      // carries the same enamel and gilt braid as the pectoral pair.
      for(const k of [0,2,5,8]){
        const [base,end]=rays[k],ray=[];
        for(let j=0;j<=8;j++){
          const f=j/8,r=sin(PI*f),point=base.map((x,i)=>x+(end[i]-x)*f);
          point[0]-=.13*r;
          point[1]+=.038*r+.011;
          point[2]+=side*(k===0?.022:.009);
          ray.push([...point,(k===0?.064:.024)*(1-.93*f)]);
        }
        tube(ray,k===0?gold:gem,k===0?0:.72,7,-fluke,k);
      }
      // Trailing flecks taper towards the fan at the end of the spine.
      for(let j=0;j<10;j++){
        const s=12.15+j*.408,[,y,w,h]=profile(s);
        oval(s,y+.16*h,side*w,.13*w,.089*h,.049*w,gem,.82,-.04);
        oval(s,y+.76*h,side*.66*w,.31*w,.084*h,.057*w,gold,0,-.12);
      }
    }
  }
  for(let i=0;i<24;i++){
    const s=.92+.63*i,[,y,w,h]=profile(s),r=w*.49+.12;
    const tip=y+h+r*(.91+.19*cos(1.94*i));
    fin([[[s,y+h*.78,0],[s+r*1.6,tip,.045]],
         [[s+.28,y+h*.57,0],[s+r*1.36,tip-r*.39,.034]],
         [[s+.43,y+h*.56,0],[s+r*1.87,y+h+r*.29,-.02]],
         [[s+.67,y+h*.54,0],[s+r*2.24,y+h*.89,-.04]]],bone);
  }
  // Close-up details. A single indexed surface and the same skeletal pose
  // keep the line tied to the upper lip even as the lower jaw swings down.
  const cruising=indices.length;
  loft([[-2,-.209,.011,.012],[-1.76,-.273,.371,.085],[-1.23,-.246,.419,.088],
    [-.73,-.207,.485,.141],[-.29,-.18,.53,.16],[.02,-.15,.042,.16]],mouth);
  mandible=1;
  loft([[-1.94,-.402,.034,.012],[-1.83,-.376,.301,.046],[-1.31,-.403,.38,.067],
    [-.73,-.341,.434,.112],[-.227,-.264,.49,.153],[.14,-.23,.21,.09]],mouth);
  loft([[-1.64,-.351,.016,.017],[-1.46,-.348,.165,.048],[-.88,-.323,.28,.072],
    [-.42,-.238,.331,.148],[-.21,-.221,.28,.116]],rose);
  mandible=0;
  // A flexible cheek membrane bridges the jaw, attached to both skull
  // and mandible along a continuous line of muscles.
  for(let i=0;i<2;i++){
    const side=i?1:-1,mirror=rows=>rows.map(([s,y,z,r])=>[s,y,z*side,r]);
    for(let j=0;j<=6;j++){
      const u=j/6,offset=glow.length;
      mandible=u;
      for(let k=0;k<10;k++){
        const f=k/9;
        vertex([-.946+.978*f+.18*sin(PI*u),-.148-.337*u,(.395+.153*f)*side],
          k===0?rose:mouth,0,1+.3*cos(19*f));
      }
      if(j)join(offset-10,offset,10,false);
    }
    tube(mirror([[-1.98,-.377,.063,.029],[-1.8,-.389,.306,.044],[-1.25,-.469,.379,.056],
      [-.78,-.432,.529,.059],[-.32,-.341,.633,.096],[.29,-.245,.625,.054]]),gold);
    for(let j=0;j<7;j++){
      const s=-1.782+j*.156,h=-.409+.009*j,z=.224+.029*j,len=j===0||j===4?.217:.138;
      tube(mirror([[s,h-.05,z,.06],[s,h,z,.046],[s+.026,h+len*.76,z+.029,.016],
        [s+.053,h+len,z+.042,.001]]),ivory,0,7);
    }
    mandible=0;
    tube(mirror([[-2.136,-.059,.1,.026],[-2.042,-.139,.295,.039],[-1.693,-.154,.479,.054],
      [-1.21,-.137,.501,.044],[-.877,-.102,.561,.071],[-.464,-.038,.702,.042],
      [-.129,.014,.78,.018]]),gold,0,9);
    tube(mirror([[-1.88,.056,.179,.024],[-1.37,.109,.248,.062],[-.92,.239,.281,.071],
      [-.38,.48,.381,.095],[.01,.574,.433,.062],[.49,.66,.424,.026]]),plate);
    tube(mirror([[-1.5,.134,.197,.012],[-1.109,.209,.162,.026],[-.753,.349,.235,.035],
      [-.418,.495,.283,.024],[.128,.648,.325,.004]]),gem,.65);
    // Tapered, swept horns, with a fine ridge of cold light over gold.
    tube(mirror([[-.59,.421,.534,.026],[-.161,.59,.64,.067],[.424,.694,.599,.096],
      [.88,.871,.843,.067],[1.464,1.083,1.224,.047],[2.37,1.269,1.55,.003]]),ivory,0,9);
    tube(mirror([[-.459,.387,.698,.009],[.11,.472,.84,.05],[.455,.558,.782,.055],
      [.998,.785,1.009,.035],[1.526,1.041,1.354,.021],[2.156,1.219,1.518,.002]]),gem,.85);
    tube(mirror([[-.355,.011,.772,.021],[-.159,-.038,.827,.033],[.128,.062,.866,.033],
      [.295,.2,.867,.042],[.438,.284,.916,.006]]),gold);
    for(let k=0;k<4;k++){
      const y=.43-.235*k;
      tube(mirror([[.148,y*.88,.833,.012],[.479,y,.971,.036],[.885,y*1.24,1.069,.023],
        [1.63-k*.087,y*1.8,1.47-k*.11,.001]]),k===1?gem:gold,k===1?.91:0);
      // Radiating cheek fins with scalloped membranes behind the eye.
      const j=1.25-.49*k;
      fin([[[.55,y,.86*side],[1.85-k*.119,j,(1.88-.13*k)*side]],
           [[.84,y-.13,.74*side],[1.62-k*.143,j-.25,(1.45-.115*k)*side]],
           [[1.01,y-.26,.613*side],[1.75-k*.181,j-.47,(1.61-.144*k)*side]]],mane,cheek);
    }
    // Chevron-shaped lamellae follow the actual elliptical body sections.
    // Each leading edge tucks under its neighbour and picks up a gilt rim.
    for(let j=0;j<23;j++)for(let k=0;k<7;k++){
      const s=1.24+.473*j+(k%2)*.226,angle=.224+.393*k;
      const point=(u,d,lift)=>{
        const [,y,w,h]=profile(u);
        return [u,y+(h+lift)*cos(d),side*(w+lift)*sin(d)];
      };
      const at=glow.length;
      for(let a=0;a<4;a++)for(let b=-2;b<=2;b++){
        const w=a/3,v=b/2,u=s+w*(.732-.274*v*v);
        const c=k>4?belly:a===3&&k===1?gold:a===3?scale:a===0?line:(k+j)%2?plate:skin;
        vertex(point(u,angle+.243*v,.014+.088*w*(1-.81*v*v)),c,0,.84+.35*w,
          hide,u*5.6,4.2*(angle+.243*v));
      }
      for(let r=0;r<3;r++)join(at+5*r,at+5*r+5,5,false);
      if(k===3&&j%2===0){
        const [x,y,z]=point(s+.579,angle,.085);
        oval(x,y,z,.096,.037,.044,gem,.94,-.25);
      }
    }
    for(let k=0;k<7;k++){
      const f=k/10,at=2.29+1.57*f,[,y,w]=profile(at);
      const end=6.9-1.48*f-.17*sin(PI*f)+.23*cos(k*PI),spread=3.02-.92*f-.35*sin(f*PI);
      const ray=[];
      for(let j=0;j<9;j++){
        const t=j/8,r=sin(PI*t);
        ray.push([at+(end-at)*t-.13*r,.084+y+(-.612+.39*sin(f*PI)*.66-.36*f-y)*t+.099*r,
          side*(w*.84*(1-t)+spread*t),(.049-.038*t)*(k?.64:1.24)]);
      }
      tube(ray,k%3===0?gold:gem,k%3===0?0:.73,6,-paired,k);
    }
  }
  // Broad ventral plates visible from below. Curve their gold hems into
  // the softer flanks, with a recessed glow in the central keel.
  for(let j=0;j<26;j++){
    const s=.616+j*.36,at=glow.length;
    for(let a=0;a<5;a++)for(let b=-7;b<=7;b++){
      const f=a/4,v=b/7,u=s+f*.428+.206*(1-v*v),d=.79*v;
      const [,y,w,h]=profile(u),lift=w*(.029+.086*sin(2.32*f))*(1-.57*v*v);
      const c=a===0?line:a===4?gold:a===3?edge:belly;
      vertex([u,y-(h+lift)*cos(d),(w+lift)*sin(d)],c,0,.65+.6*f);
    }
    for(let k=0;k<4;k++)join(at+k*15,at+(k+1)*15,15,false);
    if(j<12&&j%2===0){
      const u=s+.53,[,y,w,h]=profile(u),d=y-h-.106*w;
      oval(u,d,0,.102,.038,.119,gold);
      oval(u,d-.024,0,.064,.037,.072,gem,1);
    }
  }
  mandible=1;
  for(const side of [-1,1]){
    tube([[-1.94,-.427,.023*side,.026],[-1.755,-.519,.167*side,.036],[-1.29,-.609,.244*side,.045],
      [-.847,-.589,.324*side,.04],[-.51,-.563,.47*side,.026],[-.04,-.516,.516*side,.012]],gold);
    tube([[-1.692,-.554,.152*side,.014],[-1.322,-.625,.195*side,.028],[-.84,-.605,.273*side,.016],
      [-.418,-.61,.334*side,.005]],gem,.86);
  }
  oval(-1.376,-.607,0,.246,.067,.124,gold);
  oval(-1.376,-.647,0,.154,.053,.083,gem,.91);
  mandible=0;
  oval(-.548,.468,0,.219,.13,.124,gold,0,.52);
  oval(-.596,.525,0,.122,.112,.089,ice,1,.52);
  // All parts use the same moving frames, including their shading normals.
  const spine=Array.from({length:96},()=>new T.Vector4());
  const pitch=new Float32Array(96);
  const uniforms={...window.lakeFishDetail.uniforms,spine:{value:spine},elevation:{value:pitch},
    clock:{value:0},moon:{value:0},openJaw:{value:0},breach:{value:0},surge:{value:0}};
  // Work in the undeformed local section of the spine. Use the same
  // kinematics for rib and membrane, including the guide's reference mesh.
  const rig=`
    ${window.lakeFishDetail.motion}
    attribute vec4 feature;
    varying vec4 part;
    uniform float surge;
    void articulate(inout vec3 p,inout vec3 n,float gain){
      part=feature;
      float kind=abs(part.x),f=part.y,rib=part.z,s=part.w;
      float tail=smoothstep(7.,18.,s);
      float beat=1.86*clock+.26*sin(.77*clock)-.627*s;
      float roll=(.094+.089*tail)*sin(beat+.57)*smoothstep(1.,6.,s);
      float side=sign(position.z);
      if(kind==3.){
        // The tip of each barbel trails its root; the free end continues
        // swinging as the head changes direction.
        float wave=2.73*clock-f*5.1+side*.32;
        float stretch=gain*f*f*(1.+.36*surge);
        p.z+=side*stretch*(.144*sin(wave)+.039*cos(1.83*wave));
        p.y+=stretch*(.192*cos(wave*.81)+.052*sin(1.77*wave));
      }else if(kind==4.){
        // Flexible sail tips lag behind the body roll.
        roll+=f*f*(.113+.056*surge)*sin(beat-1.68*f);
      }else if(kind==5.){
        // A short power stroke and a longer recovery. The two paired fins
        // counter the body's roll, with the rear pair half a beat behind.
        float sweep=2.09*clock-.36*s-.96*f-.083*rib+side*.31;
        float lift=.183*sin(sweep)-.052*sin(2.*sweep)+.17*surge;
        roll-=side*f*lift;
      }else if(kind==6.){
        // Apply the native stroke curve to the free third of the flukes.
        // The root is still pinned to the last rigid vertebra.
        vec3 stroke=fishStroke(.67+.33*f,beat+4.3);
        roll+=f*f*(.24+.11*surge)*stroke.z;
        p.y+=gain*f*f*2.55*stroke.x;
      }else if(kind==7.){
        p.z+=gain*side*f*(.079*sin(2.09*clock-1.97*f-.36*rib)+.18*surge);
      }
      roll*=gain;
      mat2 bank=mat2(cos(roll),sin(roll),-sin(roll),cos(roll));
      p.yz=bank*p.yz;n.yz=bank*n.yz;
    }
  `;
  const bend=`
    uniform vec4 spine[96];
    uniform float elevation[96];
    uniform float clock,openJaw,breach;
    vec3 deform(vec3 p,out mat3 frame){
      float u=clamp((p.x+2.5)*4.,0.,94.99);
      int i=int(u);
      vec4 pose=mix(spine[i],spine[i+1],fract(u));
      float a=pose.w,h=mix(elevation[i],elevation[i+1],fract(u));
      vec3 along=vec3(-cos(a)*cos(h),-sin(h),sin(a)*cos(h));
      vec3 up=vec3(-cos(a)*sin(h),cos(h),sin(a)*sin(h));
      vec3 across=vec3(sin(a),0.,cos(a));
      frame=mat3(along,up,across);
      vec3 point=pose.xyz+up*p.y+across*p.z;
      point.y=mix(min(-.125,point.y),point.y,breach);
      return point;
    }
  `;
  const g=new T.BufferGeometry();
  for(const [key,data,n] of [['position',xyz,3],['tint',tints,3],['light',glow,1],['coat',coat,4],['hinge',hinge,1],['feature',features,4]])
    g.setAttribute(key,new T.Float32BufferAttribute(data,n));
  g.setIndex(indices);g.computeVertexNormals();
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms,defines:atlas?{ATLAS:1}:{},
    vertexShader:atlas?`
      attribute vec4 coat;
      attribute float light;
      uniform float clock;
      ${rig}
      varying vec3 dye,N,pt,local;
      varying vec4 polish;
      varying float lum;
      void main(){
        // The display current animates the tail and fins independently.
        // No movement at t=0, and no foreshortening along the measured axis.
        vec3 p=position,n=normal;
        float gain=smoothstep(0.,.8,clock);
        articulate(p,n,gain);
        float station=feature.w;
        float k=smoothstep(.72,20.,station),wave=clock*1.86+.26*sin(.77*clock)-station*.59;
        float amp=1.5*k*(.32+.68*k)*gain;
        p.z+=amp*sin(wave);
        p.y+=.208*amp*cos(.71*wave);
        n.x-=.59*amp*cos(wave)*n.z;
        N=mat3(modelMatrix)*n;
        pt=(modelMatrix*vec4(p,1.)).xyz;local=position;
        lum=light*(.93+.07*sin(clock*2.-station*1.57));
        dye=vec3(0.);polish=coat;
        gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
      }`:bend+rig+`
      attribute vec3 tint;
      attribute vec4 coat;
      attribute float light,hinge;
      varying vec3 dye,N,pt,local;
      varying vec4 polish;
      varying float lum;
      void main(){
        mat3 frame;
        float a=hinge*openJaw*.635;
        mat2 jaw=mat2(cos(a),sin(a),-sin(a),cos(a));
        vec3 p=position,n=normal;
        vec2 hingePoint=vec2(.024,-.266);
        p.xy=jaw*(p.xy-hingePoint)+hingePoint;
        n.xy=jaw*n.xy;
        articulate(p,n,1.);
        pt=deform(p,frame);
        N=frame*n;
        local=position;
        lum=light*(.9+.1*sin(clock*2.-position.x*1.57));
        dye=tint;polish=coat;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);
      }`,
    fragmentShader:`
      ${window.lakeFishDetail.shader}
      uniform float moon,clock;
      varying vec3 dye,N,pt,local;
      varying vec4 polish,part;
      varying float lum;
      void main(){
        vec3 n=normalize(N),v=normalize(cameraPosition-pt);
        #ifdef ATLAS
          if(isOrthographic)v=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
        #endif
        if(dot(n,v)<0.)n=-n;
        // Rebuild directions on the animated surface, including the atlas
        // pose and mirrored sides. The scale rows cover only the hide.
        vec2 uv=part.yz;
        vec3 plate=fishScales(uv);
        vec3 fibre=texture2D(finField,vec2(uv.y*.125,uv.x)).rgb;
        vec3 dx=dFdx(pt),dy=dFdy(pt);
        vec2 du=dFdx(uv),dv=dFdy(uv);
        float sharp=1.-smoothstep(.16,.68,max(length(du),length(dv)));
        float body=1.-step(.35,abs(part.x-1.));
        float fin=step(3.5,part.x)*(1.-step(7.5,part.x));
        float enamel=step(7.5,part.x);
        float detail=fishHD*sharp;
        float groove=(plate.b-.585)*detail*body;
        float rays=detail*fin*(.21*fibre.r+.064*(fibre.g-.5));
        if(body>.5&&detail>.001){
          vec3 a=cross(dy,n),b=cross(n,dx);
          vec3 tangent=a*du.x+b*dv.x,bitangent=a*du.y+b*dv.y;
          float metric=max(dot(tangent,tangent),dot(bitangent,bitangent));
          vec3 tilt=tangent*plate.r+bitangent*plate.g;
          n=normalize(n+.39*detail*sign(dot(a,dx))*tilt*inversesqrt(max(1.e-18,metric)));
        }
        float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
        float incidence=max(0.,dot(n,vec3(-.27,.92,.28)));
        // A faint crest of blue light travels from the gills to the tail.
        float pulse=pow(.5+.5*cos(.85*part.w-2.77*clock),5.);
        float edge=fin*smoothstep(.72,1.,uv.x);
        vec3 iris=vec3(0.);
        if(part.x>1.5&&part.x<2.5){
          float radius=length(uv);
          float angle=atan(uv.y,uv.x+.00001);
          float radial=.5+.5*sin(47.*angle+5.*radius+2.*sin(19.*angle));
          float ring=exp(-94.*(radius-.76)*(radius-.76));
          float core=1.-smoothstep(.69,.995,radius);
          iris=mix(vec3(.002,.046,.16),vec3(.027,.87,1.23),core);
          iris*=.58+.39*radial+.18*pulse;
          iris+=vec3(.68,.87,1.)*exp(-127.*dot(uv-vec2(.38,.31),uv-vec2(.38,.31)));
          iris+=vec3(.32,.78,.79)*ring;
        }
        #ifndef ATLAS
        float light=.24+.83*incidence;
        vec3 deep=dye*light+vec3(.001,.019,.035)*rim;
        // Keep the silhouette dark and lift only the sunward crests, gilt
        // bands and the trailing edge of the translucent fins.
        float glint=pow(incidence,6.)*(.53+.47*pulse);
        float metal=smoothstep(.63,.9,polish.a);
        deep+=polish.rgb*(.04+.088*incidence)*vec3(.18,.55,.74);
        deep*=max(.4,1.+1.13*groove);
        deep+=vec3(.003,.065,.097)*glint*(.42+.68*body+.55*metal);
        deep+=vec3(.014,.236,.31)*(rays+.23*edge)*(.5+.54*pulse);
        deep+=vec3(.019,.06,.084)*metal*(.28+incidence);
        // Stray shafts in the sanctuary sweep across raised enamel, with a
        // break at the edge of every plate and a thin cyan rim in profile.
        float thread=sin(pt.x*4.6+pt.z*2.3+clock*1.51+2.*cos(pt.z*2.8-clock*.64));
        float flecks=pow(.5+.5*thread,7.)*incidence;
        vec3 aurora=mix(vec3(.016,.22,.24),vec3(.36,.245,.091),metal);
        float wet=pow(max(0.,dot(n,normalize(v+vec3(-.48,.88,.25)))),24.);
        deep+=aurora*(.11+.57*flecks+.35*wet)*(.27+.6*metal+.36*enamel+.27*body);
        deep+=polish.rgb*metal*.16*(.16+incidence);
        deep+=vec3(.005,.053,.097)*body*(.38+flecks)*smoothstep(.52,.77,plate.z)*detail;
        deep*=mix(.46,1.,smoothstep(-2.,-.25,pt.y))*(1.-moon*.21);
        // Opaque depth, zero alpha tags submerged animal pixels for the
        // refraction pass. The silhouette fades naturally as depth increases.
        vec3 underwater=mix(deep,dye*(1.+moon*.44),lum)+deep*lum*.47*pulse;
        if(part.x>1.5&&part.x<2.5)underwater=iris*.78;
        if(pt.y<-.12){
          gl_FragColor=vec4(underwater,0.);return;
        }
        #endif
        // Low key from the lake, cool sun and a grazing reflection of the
        // sanctuary lights along the enamelled spines and wet cheeks.
        vec3 key=normalize(vec3(-.52,.84,.51));
        vec3 fill=normalize(vec3(.68,.32,-.65));
        vec3 sky=mix(vec3(.78,.95,1.05),vec3(.37,.62,1.04),moon);
        vec3 lacquer=polish.rgb;
        float metallic=polish.a;
        float fleck=sin(104.*local.x+38.*local.y)*cos(83.*local.z+27.*local.y);
        float iridescence=.5+.5*sin(8.*dot(n,v)+local.x*3.6+4.5*local.y+fleck*.4);
        lacquer*=mix(vec3(.73,1.17,1.02),vec3(1.35,.81,1.32),iridescence);
        lacquer*=1.+.064*fleck+1.03*groove;
        lacquer*=1.+detail*(fin*(.37*(fibre.b-.5)+.48*fibre.r)+enamel*.34*(fibre.g-.5));
        float sheen=pow(max(0.,dot(normalize(key+v),n)),68.);
        float reflection=pow(max(0.,dot(normalize(fill+v),n)),32.);
        vec3 lit=lacquer*(sky*(.33+.84*max(0.,dot(n,key)))+vec3(.08,.33,.49)*max(0.,dot(n,fill)));
        lit+=mix(sky,lacquer,metallic*.82)*sheen*1.8;
        lit+=vec3(.16,.79,1.)*(.92*reflection+rim*.51)*(.32+.98*metallic);
        lit+=vec3(.098,.51,.73)*(.07+.36*metallic)*max(0.,-n.y)+lacquer*.074;
        lit+=lacquer*(.7+.28*moon)*lum;
        lit+=vec3(.054,.51,.74)*(rays+.13*edge)*(.68+.42*pulse+.45*rim);
        if(part.x>1.5&&part.x<2.5)lit=iris+sky*sheen*.74;
        if(part.x< -1.5&&part.x> -2.5)lit=vec3(.001,.005,.022)+sky*sheen*.33;
        #ifdef ATLAS
          // Soft warm rim on gilded ornaments. Fill the shaded belly with
          // reflected light so the ridges also read from below and behind.
          lit+=lacquer*(.082+.28*max(0.,dot(n,normalize(vec3(.1,-.86,-.42)))));
          lit+=vec3(.8,.48,.15)*rim*metallic*.38;
          gl_FragColor=vec4(lit,1.);
          #include <colorspace_fragment>
        #else
          lit+=vec3(.021,.28,.34)*exp(-6.*max(pt.y,0.))*(.68+.19*sin(21.*pt.x-clock*4.));
          gl_FragColor=vec4(mix(underwater,lit,smoothstep(-.12,.04,pt.y)),step(0.,pt.y));
        #endif
      }`
  });
  if(atlas){
    // Bake the rigid reference pose into the actual geometry. The lake rig
    // stores the longitudinal coordinate aft of the eyes, hence the X flip.
    // Set the mandible ajar, and cant the twin flukes for a visible split.
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const a=.126*hinge[i],s=p.getX(i)-.024,h=p.getY(i)+.266;
      const x=.024+s*cos(a)-h*sin(a),y=s*sin(a)+h*cos(a)-.266,z=p.getZ(i);
      const roll=.7*smooth((x-14.94)/3.98);
      p.setXYZ(i,-x,y*cos(roll)-z*sin(roll),y*sin(roll)+z*cos(roll));
    }
    g.computeVertexNormals();
    const root=new T.Mesh(g,material);
    root.name='リヴァイアサン';
    return {root,update(t){uniforms.clock.value=t;},
      dispose(){root.removeFromParent();g.dispose();material.dispose();}};
  }
  const serpent=new T.Mesh(g,material);
  serpent.frustumCulled=false;
  group.add(serpent);
  // Streamers of rising plankton shed from the dorsal fins. A single point
  // draw with a staggered lifetime, broadening behind the animal.
  const traces=new T.BufferGeometry(),seeds=[];
  for(let i=0;i<320;i++)seeds.push(1+rng()*17.9,rng(),rng()*2-1);
  traces.setAttribute('position',new T.Float32BufferAttribute(seeds,3));
  const wake=new T.Points(traces,new T.ShaderMaterial({
    uniforms,vertexShader:bend+`
      varying float shine;
      void main(){
        float life=fract(clock*(.48+.15*position.z)+position.y);
        mat3 frame;
        vec3 p=deform(vec3(position.x+life*1.6,.31,position.z*(1.+life*.73)),frame);
        p.y=min(-.066,p.y+life*(1.2+.19*position.z));
        shine=sin(life*3.14159)*(.56+.44*cos(13.*clock+position.z*848.));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=clamp((9.+15.*shine)/gl_Position.w,1.,3.1);
      }`,
    fragmentShader:`
      varying float shine;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float r=dot(q,q);
        if(r>.24||shine<.21)discard;
        gl_FragColor=vec4(vec3(.035,.4,.65)*shine*(1.-3.89*r),0.);
      }`
  }));
  wake.frustumCulled=false;group.add(wake);
  const head={x:0,z:0,power:0};
  const sink=x=>smooth((Math.abs(x-24)-8.1)/5.8);
  return (t,night,amount,pose=null)=>{
    // The approach uses a short negative lead-in while the boat turns.
    const u=max(0,t)%19;
    head.x=24+(u-6)*2.5;
    head.z=-65.3+.52*cos(u*1.24)+.29*sin(u*.91);
    head.power=amount*(1-sink(head.x));
    group.visible=amount>.005;
    if(!group.visible)return head;
    uniforms.clock.value=u;uniforms.moon.value=night;
    const blend=clamp(pose?.blend??(pose?1:0));
    // At the pool the boat can pass close enough to see the cheek fans,
    // gilt ribs and overlapping plates even before the fish takes a bait.
    // Keep the cheaper silhouette for the distant approach from the falls.
    g.setDrawRange(0,blend>0||amount>.88?indices.length:cruising);
    uniforms.breach.value=blend;
    uniforms.surge.value=blend*clamp(pose?.surge||0);
    uniforms.openJaw.value=blend*clamp(pose?.jaw||0);
    const time=pose?.time??u;
    uniforms.clock.value=u+(time-u)*blend;
    const turn=.191*sin(u*1.24)-.088*cos(u*.91);
    const angle=blend?Math.atan2(sin(pose.yaw-turn),cos(pose.yaw-turn))+turn:turn;
    let x=head.x,z=head.z,ax=0,ay=0,az=0,lastYaw=turn,lastPitch=0,lastSwim=turn;
    for(let i=0;i<spine.length;i++){
      const s=(i-10)*.25,flex=smooth((s-.61)/5.2);
      // A travelling lateral wave picks up amplitude down the backbone.
      // Keep the original head path and integrate in 25 cm segments, so
      // a tail stroke cannot stretch the body or pull the lip off the line.
      const tail=smooth((s-7)/11),beat=.627*s-1.86*u-.26*sin(.77*u);
      const curl=(sin(beat)+.092*tail*sin(beat*2.+.42))*(.47+.34*tail)*(.94+.12*sin(.94*u-.17*s));
      const a=turn*(1-flex)+flex*curl;
      if(i<=10){x=head.x-cos(a)*s;z=head.z+sin(a)*s;}
      else{
        const mid=(lastSwim+a)*.5;
        x-=.25*cos(mid);z+=.25*sin(mid);
      }
      lastSwim=a;
      const y=-1.424+.073*cos(.79*s-u*1.77)+.16*tail*cos(beat-.62)-6.4*sink(x);
      if(!blend){spine[i].set(x,y,z,a);pitch[i]=0;continue;}
      // Keep the skull rigid and integrate arc length aft from the hooked
      // lip (-2.16, .013, 0). A loaded neck curves under its own weight,
      // then the tail beats in deeper water without flattening the horns.
      const curlBack=smooth((s-.64)/5.6),swim=smooth((s-5.4)/6.7);
      const bend=(pose.flex??1)*curlBack;
      const yaw=angle+bend*(.65*sin(.568*s-time*1.93)+.27*cos(.248*s+time*.83));
      let h=pose.pitch;
      if(!i){
        const d=s+2.16;
        const offset=d*cos(h)+.013*sin(h);
        ax=pose.x-cos(angle)*offset;
        ay=pose.y-d*sin(h)-.013*cos(h);
        az=pose.z+sin(angle)*offset;
      }else{
        h+=smooth((s-.46)/3.6)*(clamp((ay+3.36)*.27)*1.13-pose.pitch);
        h+=swim*(.14*sin(s*.61-time*1.33)-.074);
        const p=(lastPitch+h)*.5,q=(lastYaw+yaw)*.5;
        ax-=.25*cos(q)*cos(p);ay-=.25*sin(p);az+=.25*sin(q)*cos(p);
      }
      lastYaw=yaw;lastPitch=h;
      spine[i].set(x+(ax-x)*blend,y+(ay-y)*blend,z+(az-z)*blend,a+(yaw-a)*blend);
      pitch[i]=h*blend;
    }
    if(blend){
      head.x=spine[10].x;head.z=spine[10].z;
      head.power+=(amount*smooth((pose.y+4.2)*.42)-head.power)*blend;
    }
    return head;
  };
};
