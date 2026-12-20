// Komorebi landing. Distances from the dock surface are metres. Keep distant
// scenery out of the kitten shadow map and join static meshes by material.
export function createPier(scene,kit){
  const T=window.THREE, rnd=kit.rng(61988), {PI,sin,cos,sqrt}=Math, tau=2*PI;
  const v=(x,y,z)=>new T.Vector3(x,y,z), up=v(0,1,0);
  const sea=-.145, clock={value:0};
  function put(group,part,x=0,y=0,z=0){
    part.position.set(x,y,z);group.add(part);return part;
  }
  const root=put(scene,new T.Group()), far=put(root,new T.Group()), close=put(root,new T.Group());
  root.name='春の船着き場';
  const unit=new T.BoxGeometry(), rock=new T.IcosahedronGeometry(1,0), orb=new T.SphereGeometry(1,10,7);
  const palette=new Map();
  function col(tint){
    if(typeof tint!=='number')return tint;
    if(!palette.has(tint))palette.set(tint,new T.MeshStandardMaterial({color:tint}));
    return palette.get(tint);
  }
  function object(group,shape,tint,x,y,z,w=1,h=1,d=1){
    const o=put(group,new T.Mesh(shape,col(tint)),x,y,z);o.scale.set(w,h,d);return o;
  }
  function box(group,tint,...p){return object(group,unit,tint,...p);}
  function ball(group,tint,x,y,z,w,h=w,d=w){return object(group,orb,tint,x,y,z,w,h,d);}
  function pin(group,tint,x,y,z,r,h,n=10,rt=r){
    return object(group,new T.CylinderGeometry(rt,r,h,n),tint,x,y,z);
  }
  function bar(group,tint,a,b,r,r1=r,n=7){
    const v0=v(...a),v1=v(...b),m=v0.clone().lerp(v1,.5);
    const o=pin(group,tint,m.x,m.y,m.z,r,v0.distanceTo(v1),n,r1);
    o.quaternion.setFromUnitVectors(up,v1.sub(v0).normalize());return o;
  }
  function cord(group,tint,path,r,n=20){
    const spline=new T.CatmullRomCurve3(path.map(p=>v(...p)));
    return object(group,new T.TubeGeometry(spline,n,r,6),tint);
  }
  function ring(group,tint,x,y,z,r,w){
    const m=object(group,new T.TorusGeometry(r,w,6,24),tint,x,y,z);m.rotation.x=PI/2;return m;
  }
  function glow(x,y,z,col,r,k){
    return put(root,kit.glow(col,r,k),x,y,z);
  }
  const wood=kit.wood(0x88532f),bronze=new T.MeshStandardMaterial({color:0xa35d2d,metalness:.36,roughness:.45});
  const brass=new T.MeshStandardMaterial({color:0xffbf63,metalness:.4,roughness:.36});
  const iron=new T.MeshStandardMaterial({color:0x4a3330,metalness:.26,roughness:.56});
  const sunGlass=new T.MeshBasicMaterial({color:0xffc159}), lampCore=new T.MeshBasicMaterial({color:0xfff3ba});

  // Round over each shoulder separately, keeping dark caulk in the gaps.
  const deck=put(root,new T.Group());
  const planks=[0xbf8055,0xca8859,0xb7724a,0xb5784d,0xc18455].map(color=>kit.wood(color));
  box(deck,0x3d231c,0,-.051,.89,2.76,.044,2.49);
  for(let i=0;i<15;i++){
    const z=-.293+i*.154, h=rnd()*.00068;
    const m=planks[Math.floor(rnd()*planks.length)];
    box(deck,m,0,-.023-h,z,2.78,.046,.139);
    for(const s of [-1,1]){
      box(deck,m,0,-.004-h,z+.069*s,2.78,.0066,.008).rotation.x=.78*s;
      for(const x of [-1.287,-.71,.71,1.287]){
        const zz=z+s*(.047+rnd()*.008);
        pin(deck,0x472618,x,-.00072-h,zz,.006,.0023);
        pin(deck,bronze,x,.0001-h,zz,.0044,.0012);
      }
    }
  }
  kit.batch(deck);
  // Dapple the full timber material, including the fine glints between shadows.
  const canopy=kit.paint(512,512,(c,w,h)=>{
    c.fillStyle='#fff';c.fillRect(0,0,w,h);
    c.filter='blur(2.3px)';
    for(let i=0;i<66;i++){
      const x=rnd()*w,y=rnd()*h;
      c.fillStyle='rgba(0,0,0,.4)';
      for(let k=0;k<13;k++){
        const u=x+rnd()*100-50,v=y+rnd()*100-50;
        const r=4+rnd()*17, a=rnd()*PI;
        for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
          const X=u+dx*w,Y=v+dy*h;
          if(X<-40||X>552||Y<-40||Y>552)continue;
          c.beginPath();c.ellipse(X,Y,r,r*.54,a,0,tau);c.fill();
        }
      }
    }
  });
  canopy.colorSpace=T.NoColorSpace;
  for(const o of deck.children){
    o.castShadow=false;
    const material=o.material;
    if(!material.map)continue;
    material.roughness=.43;
    material.addEventListener('dispose',()=>canopy.dispose());
    material.onBeforeCompile=s=>{
      s.uniforms.pierTime=clock;
      s.uniforms.dapple={value:canopy};
      s.vertexShader='varying vec2 pierXZ;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\npierXZ=position.xz;');
      s.fragmentShader='varying vec2 pierXZ; uniform float pierTime; uniform sampler2D dapple;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
        vec2 dUV=pierXZ*vec2(.74,.89)+vec2(.012*sin(pierTime*1.29+pierXZ.y*3.),.008*cos(pierTime*.77));
        float light=texture2D(dapple,dUV).r;
        float grain=texture2D(map,vMapUv).r;
        outgoingLight*=mix(vec3(.36,.405,.62),vec3(1.09,1.07,1.02),light)*(.45+.74*grain);
        float chips=texture2D(map,vMapUv*vec2(3.,4.)).r;
        float shine=1.3*exp(-5.*pow(abs(pierXZ.x+.27),2.))+.28;
        outgoingLight+=light*light*vec3(.8,.411,.144)*grain*chips*chips*shine;
        outgoingLight*=.2+chips;
        float board=(pierXZ.y+.293)/.154+.5;
        float edge=abs(fract(board)-.5);
        // Grain follows the growth rings around the knots, curving back into
        // fine fibres toward the ends of each timber.
        float seed=floor(board);
        vec2 knot=vec2(fract(pierXZ.x*1.12+.28*seed)-.5,fract(board)-.45-.17*sin(seed*7.21));
        float dist=length(knot*vec2(5.,1.15));
        float growth=exp(-dist*dist*24.);
        float bend=knot.y*(1.+.93*growth)+sin(7.6*pierXZ.x+seed)*.049+grain*.039;
        float fiber=texture2D(map,vec2(pierXZ.x*.74+seed*.36,bend*.31)).r;
        float knotBark=smoothstep(.38,.64,.5+.5*cos(113.*dist+grain*6.));
        outgoingLight*=.58+.51*fiber+.056*sin(161.*bend);
        outgoingLight*=1.-growth*(.31+.52*knotBark);
        outgoingLight*=.55+.45*smoothstep(0.,.043,dist);
        outgoingLight+=vec3(.21,.128,.066)*light*smoothstep(.71,.93,fiber);
        float wet=texture2D(map,vMapUv*vec2(1.5,4.77)).r;
        float lightshaft=pow(smoothstep(.34,.94,light*wet),3.)*shine;
        outgoingLight+=lightshaft*vec3(1.024,.57,.235);
        outgoingLight*=mix(vec3(1.),vec3(.19,.14,.095),smoothstep(.41+.036*chips,.5,edge));
        outgoingLight=mix(outgoingLight,vec3(.081,.093,.008),
            smoothstep(.618,.935,wet)*smoothstep(.364,.47,edge)*step(.59,chips)*.83);
        outgoingLight*=.45+.55*smoothstep(.11,.165,distance(pierXZ,vec2(-.86,.365)));
        #include <opaque_fragment>`);
    };
  }
  // Three wound strands reveal the twist on the eye, coils and mooring line.
  const hemp=kit.paint(256,128,(c,w,h)=>{
    const fiber=kit.rng(137);
    c.fillStyle='#cfb489';c.fillRect(0,0,w,h);
    for(let i=0;i<710;i++){
      const x=fiber()*w,y=fiber()*h;
      c.lineWidth=.23+fiber()*.89;
      c.strokeStyle=i%3?'#6341246b':'#fff4c79a';
      for(const dx of [0,-w]){
        c.beginPath();c.moveTo(x+dx,y);
        c.quadraticCurveTo(x+dx+31,y+1,x+dx+56,y-1);c.stroke();
      }
    }
  });
  hemp.wrapS=hemp.wrapT=T.RepeatWrapping;
  const twine=[0xd59b6e,0xffd38a,0xc38c51].map(color=>new T.MeshStandardMaterial({map:hemp,color,roughness:.89}));
  function braid(points,r,turns){
    const axis=new T.CatmullRomCurve3(points.map(p=>v(...p)));
    const n=Math.ceil(turns*8), frames=axis.computeFrenetFrames(n,false);
    for(let j=0;j<3;j++){
      const strand=[];
      for(let i=0;i<=n;i++){
        const a=tau*(j/3+turns*i/n);
        const q=axis.getPointAt(i/n).addScaledVector(frames.normals[i],r*.42*cos(a))
          .addScaledVector(frames.binormals[i],r*.42*sin(a));
        strand.push(q.toArray());
      }
      const cordage=cord(close,twine[j],strand,r*.51,n);
      const uv=cordage.geometry.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*turns*.49);
      ball(close,twine[j],...strand[0],r*.51);
    }
  }
  function loop(x,y,z,start,n,r,step){
    const path=[];
    for(let i=0;i<=n*24;i++){
      const a=start+tau*i/24,r0=r+step*i/24;
      path.push([x+r0*cos(a),y+.0008*sin(a*2),z+r0*sin(a)]);
    }
    return path;
  }
  const coil=loop(-.86,.011,.365,.2,3.5,.063,.022);
  coil.push([-.98,.013,.222],[-1.19,.029,.191],[-1.166,.048,-.19]);
  braid(coil,.011,40);
  const lx=-1.176,lz=-.315;
  pin(close,wood,lx,.37,lz,.084,1.36,22,.077);
  for(const y of [.045,.432,.887])ring(close,bronze,lx,y,lz,.081,.009);
  for(let i=0;i<3;i++)braid(loop(lx,.286+.022*i,lz,0,1,.087,0),.012,9);
  const mx=.478,mz=-.338;
  pin(close,wood,mx,.07,mz,.049,.702,16,.046);
  for(const y of [.06,.406])ring(close,bronze,mx,y,mz,.046,.005);
  for(let i=0;i<2;i++)braid(loop(mx,.35+.018*i,mz,0,1,.05,0),.011,7);
  braid([[mx-.047,.351,mz],[.388,.212,-.315],[.263,.064,-.352],[.134,-.039,-.409],[.16,-.143,-.371]],.009,12);
  braid([[mx+.042,.348,mz],[.641,.206,-.606],[.839,.164,-1.297],[1.054,.329,-2.004]],.009,14);

  // Lacquered six-pane lantern. Fretwork, cap, bail and a tipped flame.
  const X=-.941,Y=.616,Z=-.256;
  box(close,iron,lx+.081,.844,lz,.021,.191,.085);
  bar(close,iron,[lx+.07,.899,lz],[X+.017,.899,Z],.012);
  cord(close,bronze,[[lx+.074,.787,lz],[X-.076,.859,Z],[X-.01,.898,Z]],.007);
  for(const y of [.78,.912])ball(close,brass,lx+.08,y,lz+.047,.012);
  pin(close,brass,X,.791,Z,.007,.126);
  ring(close,bronze,X,.876,Z,.033,.005).rotation.x=.18;
  pin(close,brass,X,.85,Z,.011,.053);
  for(const d of [-1,1]){
    pin(close,iron,X,Y+.105*d,Z,.101,.018,12,.103);
    pin(close,brass,X,Y+.112*d,Z,.097,.006,12);
    for(const k of [.093,.063])ring(close,bronze,X,Y+k*d,Z,.089,.004);
  }
  pin(close,iron,X,Y+.14,Z,.126,.062,12,.024);
  pin(close,brass,X,Y+.167,Z,.019,.019);
  ring(close,brass,X,Y+.109,Z,.125,.003);
  const glass=new T.MeshBasicMaterial({map:kit.paint(64,128,c=>{
    const gradient=c.createLinearGradient(0,0,0,128);
    for(const [v,k] of [[0,'#b04c17'],[.17,'#ff841f'],[.4,'#ffcc40'],[.59,'#ffda52'],[.85,'#f57318'],[1,'#b1460c']])gradient.addColorStop(v,k);
    c.fillStyle=gradient;c.fillRect(0,0,64,128);
  })});
  pin(close,glass,X,Y,Z,.081,.19,10);
  for(let i=0;i<10;i++){
    const a=tau*(i+.25)/10, b=a+tau/10;
    const point=(t,h)=>[X+.087*cos(t),Y+h,Z+.087*sin(t)];
    bar(close,iron,point(a,-.1),point(a,.1),.0042);
    for(const s of [-1,1])bar(close,bronze,point(a,s*.063),point(b,-s*.063),.00195);
    ball(close,brass,...point(a,.099),.006);
  }
  ball(close,lampCore,X+.044,Y,Z+.058,.017,.057,.018);
  const flame=glow(X+.062,Y,Z+.096,0xff9d15,.62,.86);
  glow(X+.057,Y,Z+.103,0xffda59,.185,.94);
  kit.batch(close);

  const moored=window.createSkiff(kit,true),skiff=moored.root;
  root.add(skiff);skiff.scale.setScalar(.85);skiff.rotation.y=1.05;
  skiff.position.set(2.13,sea,-1.386);
  skiff.traverse(o=>o.castShadow=false);
  // Animate several octaves of ripples in river space; short glints track
  // the view vector and the low sunset shaft between the bridge and the dock.
  const mirror=new T.PerspectiveCamera(),reflected=new T.Matrix4(),direction=v(0,0,0);
  const riverView=new T.WebGLRenderTarget(640,360);
  mirror.layers.set(1);
  let lastView=-10;
  function reflect(renderer,camera,t){
    // The reflected village moves slowly. Keep projecting the last capture
    // between updates, but animate the normal field on every single frame.
    const shift=mirror.position.distanceToSquared(direction.copy(camera.position).setY(2*sea-camera.position.y));
    if(t-lastView<.72&&shift<.001&&Math.abs(mirror.fov-camera.fov)<1.5&&mirror.aspect===camera.aspect)return;
    lastView=t;
    mirror.position.copy(direction);
    camera.getWorldDirection(direction);direction.y*=-1;
    mirror.lookAt(direction.add(mirror.position));
    mirror.fov=camera.fov;mirror.aspect=camera.aspect;mirror.far=40;mirror.near=.04;
    mirror.updateProjectionMatrix();mirror.updateMatrixWorld();
    reflected.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    const prev=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate;
    try{
      renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(riverView);
      renderer.render(scene,mirror);
    }finally{
      renderer.shadowMap.autoUpdate=auto;
      renderer.setRenderTarget(prev);
    }
  }
  const water=new T.ShaderMaterial({
    uniforms:{uTime:clock,bankView:{value:riverView.texture},bankProjection:{value:reflected}},vertexShader:`
      varying vec3 w;
      void main(){
        w=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
      }`,
    fragmentShader:`
      varying vec3 w;
      uniform float uTime;
      uniform sampler2D bankView;
      uniform mat4 bankProjection;
      float hash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
        q+=dot(q,q.yzx+19.19);return fract((q.x+q.y)*q.z);
      }
      float n(vec2 q){
        vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
          mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      float band(float x){return exp(-x*x);}
      void main(){
        vec2 p=w.xz;float t=uTime*.47;
        vec2 q=p*vec2(5.23,5.19)+vec2(t*.63,-t);
        float broad=n(q*.65)+.53*n(q*1.25-t*.57)+.25*n(q*2.3+t*.7);
        float detail=n(q*4.4+1.2*broad-t*1.73);
        float tracer=n(q*vec2(5.85,8.65)+vec2(-broad,broad)-t*.682);
        float h=broad+.197*detail+.094*tracer-1.;
        float bank=smoothstep(3.,8.6,-p.y);
        vec3 view=normalize(cameraPosition-w);
        float sun=band((view.x-.224)*7.3);
        float lane=band((view.x-.224)*16.);
        float caustic=pow(1.-abs(sin(6.*h)),3.);
        vec3 col=mix(vec3(.008,.078,.104),vec3(.014,.473,.463),
          clamp(.59+1.07*h-bank*.73+caustic*.19,0.,1.));
        float column=n(vec2(view.x*29.+h*.66,3.92));
        col=mix(col,vec3(.195,.269,.415),.13+column*.21);
        col=mix(col,vec3(.026,.093,.129),smoothstep(.4,.65,column+.4*h)*.79);
        col=mix(col,vec3(.4,.204,.094),smoothstep(.1,.57,bank*column)*.6);
        col+=vec3(.82,.45,.19)*pow(max(0.,column+h),4.)*.37;
        float leaf=n(vec2(p.x*3.3+h,p.y*.41+tracer*.24));
        col=mix(col,mix(vec3(.025,.042,.04),vec3(.185,.32,.092),leaf),bank*smoothstep(.25,.65,leaf+column*.33)*.63);
        col+=vec3(.057,.16,.174)*pow(caustic,3.)*smoothstep(.36,.58,tracer);
        float shade=smoothstep(.18,.62,length((p-vec2(2.13,-1.37))*vec2(.41,1.)+h*.13));
        col*=.54+.46*shade;
        vec4 reflected=bankProjection*vec4(w,1.);
        vec2 uv=reflected.xy/reflected.w*.5+.5;
        uv+=vec2((detail-.5)*.018+h*.016,h*.069+.022*(tracer-.5));
        vec3 village=texture2D(bankView,uv).rgb;
        float fresnel=.068+.49*pow(1.-clamp(view.y,0.,1.),3.);
        float shore=smoothstep(.03,.38,bank);
        col=mix(col,village*vec3(.68,.87,.99),fresnel*(.64+.36*shore));
        col+=vec3(.94,.59,.18)*max(0.,village.r-.72)*(.29+tracer*.51);
        float k=band((h-.31)*31.);
        float spec=smoothstep(.42,.75,detail*.61+.49*tracer)*k;
        col+=vec3(1.,.8,.58)*(.04*sun+.095*lane+.033*k+spec*(.39+2.4*sun+6.*lane));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  object(root,new T.PlaneGeometry(44,28),water,0,sea,-13.1).rotation.x=-PI/2;

  // A tributary runs under the humpback bridge. Handrails follow the arch.
  const bridge=put(far,new T.Group(),-2.42,.131,-6.84);
  bridge.rotation.y=-.14;
  const pine=kit.wood(0xc2844a),bark=kit.wood(0x68412e),pastel=0xf2cca2;
  const arch=x=>.35+.38*(1-(x/2.17)**2);
  for(let i=0;i<26;i++){
    const x=(i-12.5)*.169;
    box(bridge,pine,x,arch(x),0,.169,.149,1.22).rotation.z=-.16*x;
  }
  for(const side of [-1,1]){
    const z=side*.542;
    for(let i=0;i<=7;i++){
      const x=(i-3.5)*.583, y=arch(x);
      box(bridge,wood,x,y+.235,z,.092,.649,.092);
      box(bridge,iron,x,y+.566,z,.13,.085,.13);
      ball(bridge,brass,x,y+.624,z,.052);
      if(i<7)for(const [dy,r,m] of [[-.084,.104,bark],[.21,.035,pine],[.415,.047,pine]]){
        bar(bridge,m,[x,y+dy,z],[x+.583,arch(x+.583)+dy,z],r);
      }
    }
    box(bridge,bark,side*2.03,0,0,.24,.94,1.19);
  }

  // Split timber gables, staggered ceramic shingles and latticed window frames.
  const tile=new T.BoxGeometry(1,1,1,3,1,1);
  const tilePos=tile.attributes.position;
  for(let i=0;i<tilePos.count;i++){
    tilePos.setY(i,tilePos.getY(i)+(Math.abs(tilePos.getX(i))>.3?.5:0));
  }
  tile.computeVertexNormals();
  function cottage(x,y,z,angle,k,roof){
    const g=put(far,new T.Group(),x,y,z);
    g.rotation.y=angle;g.scale.setScalar(k);
    box(g,pastel,0,.82,0,2.6,1.65,1.94);
    box(g,0x786554,0,.14,.022,2.78,.31,2.05);
    for(const u of [-1.27,-.49,.34,1.27])box(g,bark,u,.906,.997,.1,1.55,.108);
    for(const h of [.31,1.32,1.63])box(g,wood,0,h,1.022,2.72,.09,.085);
    box(g,bark,-.13,.679,1.042,.63,1.33,.095);
    box(g,wood,-.13,.66,1.097,.485,1.215,.03);
    box(g,lampCore,-.13,.993,1.124,.3,.37,.02);
    for(const u of [-.88,.808]){
      box(g,bark,u,.89,1.068,.742,.814,.085);
      for(const side of [-1,1]){
        box(g,pine,u+.323*side,.89,1.135,.067,.761,.076);
        box(g,bark,u+.29*side,.387,1.249,.056,.215,.164).rotation.x=.55;
      }
      box(g,bark,u,1.304,1.122,.797,.09,.211);
      box(g,pine,u,1.361,1.131,.821,.056,.293);
      box(g,bark,u,.523,1.297,.693,.129,.044);
      for(let i=0;i<16;i++){
        const dx=(i-7.5)*.041;
        object(g,rock,i%3?0x4f822e:0x2d4831,u+dx,.617+.041*sin(i),1.264,.064,.082,.078);
        object(g,rock,i%2?0xff6880:0xffc2bc,u+dx,.627+.051*sin(i),1.329,.028,.043,.043);
      }
      box(g,sunGlass,u,.89,1.129,.564,.65,.08);
      for(const d of [-1,1])box(g,bark,u+d*.164,.896,1.178,.024,.655,.038);
      for(const dy of [-.113,.113])box(g,bark,u,.89+dy,1.17,.61,.028,.04);
      box(g,bark,u,.89,1.18,.033,.67,.05);
      box(g,pine,u,.542,1.145,.8,.105,.24);
      if(rnd()<.64)glow(x+u*k,y+.96*k,z+1.4*k,0xff9837,1.45,.4);
    }
    for(let i=0;i<12;i++)box(g,pastel,0,1.64+i*.072,0,2.53,.088,1.91-i*.153);
    for(const sign of [-1,1]){
      const pitch=put(g,new T.Group(),0,2.59,0);pitch.rotation.x=sign*.746;
      box(pitch,bark,0,-.067,sign*.89,3.12,.131,1.84);
      const slate=Array.from({length:8},(_,i)=>new T.Color(roof).multiplyScalar(.48+i*.087).getHex());
      for(let row=0;row<(sign>0?9:0);row++)for(let i=0;i<17;i++){
        const tint=slate[Math.floor(rnd()*8)];
        object(pitch,tile,tint,(i-8)*.188+row%2*.052,.025+.013*rnd(),
          sign*(.124+row*.205),.19,.041,.245).rotation.x=-sign*.179;
      }
      for(let i=0;i<9;i++){
        box(pitch,bark,(i-4)*.352,-.151,sign*1.491,.092,.115,.632);
      }
      box(pitch,wood,0,-.113,sign*1.791,3.19,.136,.105);
      box(pitch,pine,0,-.078,sign*1.846,3.19,.048,.036);
      for(const end of [-1,1])box(pitch,bark,end*1.568,-.044,sign*.913,.088,.15,1.894);
      for(const end of [-.928,.928]){
        box(g,bark,sign*1.302,.851,end,.093,1.598,.096);
        const angle=Math.sign(end);
        box(g,bark,sign*1.325,1.263,end*.657,.116,.895,.096).rotation.x=angle*.79;
        box(g,bark,sign*1.325,1.288,end*.77,.12,.769,.107).rotation.x=-angle*.56;
      }
      box(g,bark,sign*1.319,1.508,0,.152,.132,2.198);
      box(g,bark,sign*1.319,.324,0,.13,.129,2.054);
      for(let j=0;j<7;j++)box(g,0x785742,sign*1.325,.13,(j-3)*.29,.163,.251,.269);
      box(g,wood,sign*1.274,1.03,0,.143,1.59,.13);
      box(g,wood,sign*1.274,1.64,0,.143,.12,2.012);
      box(g,wood,sign*1.286,1.98,0,.104,.83,.12);
    }
    bar(g,roof,[-1.61,2.63,0],[1.61,2.63,0],.08);
    box(g,0x88664f,.88,2.41,-.338,.385,1.24,.38);
    box(g,0x644637,.88,3.017,-.338,.457,.146,.46);
    box(g,0x558775,.804,1.414,1.35,.9,.08,.702).rotation.x=.28;
    for(let i=0;i<7;i++){
      const shade=i%2?0x2c6d69:0x669578;
      box(g,shade,.41+i*.132,1.448,1.35,.134,.046,.73).rotation.x=.28;
      box(g,shade,.41+i*.132,1.265,1.714,.131,.166,.041);
      ball(g,shade,.41+i*.132,1.197,1.714,.065,.047,.024);
    }
    for(let i=0;i<4;i++)box(g,0x926452,.88,2.68+i*.083,-.338,.396,.074,.396);
  }
  cottage(1.25,.43,-9.75,.316,.915,0xa54532);
  cottage(4.64,.74,-12.76,-.2,.925,0x366663);
  cottage(7.36,.46,-10.95,-.124,1.027,0x996582);
  cottage(-6.51,.38,-10.63,-.135,.995,0x609280);
  const aqua=new T.MeshBasicMaterial({color:0x8effff}),pool=new T.MeshBasicMaterial({color:0x50c1cd});
  const fountain=put(far,new T.Group(),3.352,.313,-7.59);
  for(const [r,h,y,m] of [[1.52,.13,.053,0x907466],[1.29,.15,.139,0xdfbd92],[.91,.24,.294,0xc49e80],
    [.95,.093,.427,0xf9e0bd],[.825,.04,.463,pool],[.11,.459,.608,0xdbbb95],[.464,.093,.819,0xffddbc]]){
    pin(fountain,m,0,y,0,r,h,18);
  }
  for(const [r,y,t,c] of [[.859,.275,.034,0x765948],[.967,.393,.028,0xaa7753],
    [.948,.459,.031,0xffd69e],[.192,.719,.024,0xe7b174],[.42,.862,.033,0xe5ac6e]]){
    ring(fountain,c,0,y,0,r,t);
  }
  for(let i=0;i<22;i++){
    const a=tau*i/22;
    const stone=[0xd3b68e,0xbe916d,0xf3c896,0xdab89d][i%4];
    box(fountain,stone,.878*sin(a),.316,.878*cos(a),.262,.142,.163).rotation.y=a;
  }
  for(let n=0;n<8;n++){
    const a=n*PI*.25,b=cos(a),d=sin(a);
    cord(fountain,aqua,[[.286*b,.868,.286*d],[.441*b,.923,.441*d],[.622*b,.775,.622*d],[.698*b,.444,.698*d]],.015,9);
  }
  object(fountain,new T.OctahedronGeometry(.15),aqua,0,1.237,0,1,1.63,1);
  ring(fountain,aqua,0,1.19,0,.203,.016).rotation.x=1.31;
  glow(3.35,1.529,-7.4,0x48ffff,1.72,.66);

  function streetlamp(x,y,z){
    pin(far,wood,x,y+.615,z,.051,1.23);
    pin(far,bronze,x,y+1.23,z,.142,.062,6);
    pin(far,sunGlass,x,y+1.365,z,.106,.265,6,.152);
    pin(far,iron,x,y+1.552,z,.213,.157,6,.042);
    ball(far,brass,x,y+1.688,z,.05);
    glow(x,y+1.39,z+.126,0xffbd51,1.29,.675);
  }
  for(const x of [-5.23,.44,2.19,5.24,7.064])streetlamp(x,.37,-6.73-rnd()*1.447);
  box(far,0x619441,5.799,-.097,-10.798,13.12,.748,9.19);
  box(far,0x63924c,-8.2,-.11,-10.51,8.03,.769,8.46);
  box(far,0x54783d,1.92,.14,-17.91,28,1.044,7.78);
  for(let i=0;i<19;i++)box(far,0xd9ac81,3.19,.337+i*.019,-6.13-i*.403,1.05,.067,.398);
  for(let i=0;i<6;i++){
    const y=.282-i*.071,z=-6.1+i*.143;
    box(far,0x665d52,3.18,y,z,1.157,.099,.17);
    box(far,0xe4bd8f,3.18,y+.036,z,1.16,.044,.187);
    for(const s of [-1,1])box(far,0x978170,3.18+s*.63,y+.082,z,.142,.172,.14);
  }
  // Twig clusters. Leaflets are cut from a procedural atlas, carried by
  // folded planes at different depths. Each whorl has its own sun-facing tips.
  const card=new T.PlaneGeometry(1,1,2,2);
  const cPos=card.attributes.position;
  for(let i=0;i<cPos.count;i++){
    const x=cPos.getX(i),y=cPos.getY(i);
    cPos.setZ(i,.15-.41*x*x-.22*y*y+.045*sin(20*x+15*y));
  }
  function foliage(palette,flowers=false){
    const rand=kit.rng(flowers?5583:772);
    const map=kit.paint(384,384,(ctx,w,h)=>{
      const base=palette.map(color=>new T.Color(color));
      const hue=new T.Color(), petal=new Path2D();
      if(flowers){
        petal.moveTo(0,1);petal.bezierCurveTo(-1,.2,-.63,-.97,-.21,-1);
        petal.lineTo(.03,-.73);petal.lineTo(.22,-.99);
        petal.bezierCurveTo(.74,-.77,.67,.25,0,1);
      }else{
        petal.moveTo(0,1);petal.quadraticCurveTo(-.79,.34,0,-1);
        petal.quadraticCurveTo(.63,.14,0,1);
      }
      function tone(t){
        const s=Math.min(2.999,Math.max(0,t)*3),i=Math.floor(s);
        return hue.copy(base[i]).lerp(base[i+1],s-i).getStyle();
      }
      const twigs=[];
      for(let i=0;i<38;i++){
        const a=i*2.391,r=40+88*rand();
        const x=192+r*cos(a),y=195+r*sin(a)*.96;
        twigs.push([x,y,a]);
        ctx.beginPath();ctx.moveTo(186,215);
        ctx.quadraticCurveTo(162+x*.13,200,x+cos(a)*22,y+sin(a)*22);
        ctx.strokeStyle=flowers?'#643635':'#343524';ctx.lineWidth=1.8;ctx.stroke();
      }
      twigs.sort((a,b)=>b[1]-a[1]);
      for(const [x,y,a] of twigs){
        const value=.52+(192-y)*.0019+(rand()-.5)*.44;
        for(let k=0;k<(flowers?13:23);k++){
          const r=rand()*48,t=a+k*2.389;
          const px=x+r*cos(t),py=y+r*sin(t);
          const light=value+(rand()-.49)*.57;
          const sz=flowers?3+rand()*5:6+rand()*12;
          const count=flowers?5:2;
          for(let j=0;j<count;j++){
            const q=j*tau/count+t-.57;
            ctx.save();ctx.translate(px+sin(q)*sz*.62,py-cos(q)*sz*.62);
            ctx.rotate(q);ctx.scale(sz*(flowers?.89:.83),sz);
            ctx.fillStyle=tone(light+rand()*.233-.104);ctx.fill(petal);
            ctx.restore();
          }
          if(flowers){
            ctx.fillStyle='#f3c772';
            ctx.fillRect(px-1,py-1,2,2);
          }
        }
      }
    });
    const mat=new T.MeshBasicMaterial({map,alphaTest:.35,side:T.DoubleSide});
    mat.onBeforeCompile=shader=>{
      shader.uniforms.pierTime=clock;
      shader.vertexShader='uniform float pierTime; varying vec3 coord;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        coord=position;
        float sway=sin(pierTime*1.7+coord.y*2.+coord.z)*.013+cos(coord.x*3.+pierTime*.87)*.011;
        transformed.x+=sway*uv.y;
        transformed.y+=sway*.21*uv.x;`);
      shader.fragmentShader='varying vec3 coord;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float broken=sin(coord.x*5.+coord.z*3.)*sin(coord.y*6.+coord.x*2.);
        float light=clamp(.2+vMapUv.y*.64+.46*broken-.25*vMapUv.x,0.,1.);
        outgoingLight*=mix(vec3(.28,.36,.52),vec3(1.57,1.25,1.01),light);
        outgoingLight+=vec3(.24,.16,.028)*pow(light,7.);
        #include <opaque_fragment>`);
    };
    return mat;
  }
  const sakura=foliage(['#542644','#a34a72','#ff96ad','#ffead6'],true);
  const greens=foliage(['#051524','#123245','#28594e','#a9b829']);
  const young=foliage(['#162526','#335b1b','#7b9916','#ebea4e']);
  const yellow=foliage(['#859a18','#e69f22','#ffeb77','#fff7db'],true);
  const violet=foliage(['#5c3b95','#ff448a','#ff93ce','#fff8ef'],true);
  function bush(g,x,y,z,r,m){
    const o=object(g,card,m,x,y,z,r,r*(.82+rnd()*.36),r);
    o.rotation.z=(rnd()-.5)*1.34;o.rotation.y=(rnd()-.5)*.95;return o;
  }
  function tree(x,y,z,h,material){
    const bough=material===sakura,base=[x,y-.36,z],fork=[x+h*.05,y+h*.432,z];
    bar(far,bark,base,fork,h*.048,h*.031);
    for(let i=0;i<8;i++){
      const a=i*2.444, X=x+h*cos(a)*(.216+rnd()*.17),Y=y+h*(.48+rnd()*.425),Z=z+sin(a)*h*.24;
      const bend=[(X+x)*.5,y+h*.51,(z+Z)*.5];
      bar(far,bark,fork,bend,h*.023,h*.013);
      bar(far,bark,bend,[X,Y,Z],h*.013,h*.0045);
      if(bough){
        const dx=(rnd()-.5)*.468*h;
        bar(far,bark,[X,Y,Z],[X+dx,Y+.13*h,Z+h*.078],h*.008,h*.002);
        for(let k=0;k<7;k++){
          const t=k/6;
          bush(far,X+dx*t,Y+h*(t*.13+rnd()*.101),Z+h*.078*t,h*(.058+.126*rnd()),k===1?young:sakura);
        }
      }
      for(let j=0;j<(bough?8:6);j++){
        bush(far,X+h*(rnd()-.5)*.33,Y+h*(rnd()-.5)*.281,Z+(rnd()-.5)*h*.323,
          h*(bough?.124+rnd()*.247:.23+rnd()*.46),material);
      }
    }
  }
  for(let i=0;i<17;i++)tree(i*1.54-12,.342,-14-rnd()*5,3.37+rnd()*5.4,i%7===0?sakura:greens);
  tree(-3.621,.29,-8.38,2.792,sakura);
  tree(5.635,.31,-8.72,2.887,sakura);
  tree(-5.916,.23,-6.032,3.63,young);
  tree(-1.096,.21,-9.126,3.28,greens);
  tree(8.006,.24,-7.68,3.2,young);
  tree(-2.68,.148,-11.922,4.944,young);
  // Worn river stones have a dark waterline and moss under the flowers.
  const stone=new T.IcosahedronGeometry(1,1),sp=stone.attributes.position;
  for(let i=0;i<sp.count;i++){
    const x=sp.getX(i),y=sp.getY(i),z=sp.getZ(i);
    const f=1+.17*sin(x*6+z*3)*cos(y*8);
    sp.setXYZ(i,x*f,Math.min(.79,y)*f,z*f);
  }
  stone.computeVertexNormals();
  const banks=new T.MeshStandardMaterial({color:0xffffff,roughness:.72,alphaTest:.01});
  banks.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 bankXYZ;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nbankXYZ=position;');
    s.fragmentShader='varying vec3 bankXYZ;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 g=bankXYZ;
      float w=sin(g.x*38.+sin(g.z*7.)*4.+g.y*5.)*sin(g.z*17.+g.y*35.-cos(g.x*21.));
      float l=sin(g.x*14.+g.z*15.)*.5+.5;
      vec3 stone=mix(vec3(.012,.017,.023),vec3(.185,.174,.163),smoothstep(-.13,.43,g.y+w*.073+.095*l));
      stone=mix(stone,vec3(.038,.097,.015),smoothstep(.16,.28,g.y+.085*w-.147*l));
      outgoingLight*=stone*(.96+.282*w);
      #include <opaque_fragment>`);
  };
  for(let i=0;i<116;i++){
    const x=i*.114-6.4;
    if(x>-4.18&&x<-.694 || Math.abs(x-3.209)<.58)continue;
    const z=-6.247+.29*cos(2*x)+.472*rnd();
    for(let j=0;j<3;j++){
      const w=.072+rnd()*.335;
      const o=object(far,stone,banks,x,.051-rnd()*.118,z+rnd()*.366,w,w*(.61+rnd()*.57),w*.9);
      o.rotation.set(rnd(),rnd(),rnd());
      if(j===0){
        object(far,stone,banks,x,-.136,z+.655,rnd()*.184,.064+rnd()*.109,.202);
        bush(far,x,.157+rnd()*.127,z+.478,.326,greens);
        bush(far,x,.208+rnd()*.121,z+.498,.178,i%3?young:violet);
      }
    }
    for(let j=0;j<6;j++){
      const h=rnd();
      bush(far,x,.29+h*.25,z+.26-rnd()*.689,.118+.348*h,j===3?yellow:j===4&&i%6<3?violet:j%2?young:greens);
    }
  }
  for(let i=0;i<2;i++){
    const offset=i?3.99:.462;
    for(let j=0;j<4;j++){
      const x=offset+.714*j;
      box(far,wood,x,.704,-6.266,.124,.648,.124);
      box(far,bronze,x,.976,-6.266,.145,.079,.145);
      if(j<3)box(far,wood,x+.333,.787,-6.266,.713,.089,.098);
    }
  }
  for(let i=0;i<130;i++){
    const bank=i<65?1:-1, u=i%65,z=-7.17-u*.103,x=-2.31+bank*(1.4+.284*sin(u*.182));
    const r=.15+rnd()*.4;
    object(far,stone,banks,x,.026,z,r,r*.89,r);
    bush(far,x,.387+rnd()*.29,z,r*1.53,u%7?greens:young);
    if(i%3===0)bush(far,x,.715,z,.282,u%4?sakura:yellow);
  }
  for(let i=0;i<12;i++){
    const x=-4.47+i*.109;
    const o=object(far,stone,banks,x,.046,-6.29-i*.122,.463,.263+(11-i)*.028,.477);
    o.rotation.set(rnd(),rnd(),rnd());
  }
  for(let i=0;i<16;i++){
    const x=i*.219-3.844;
    object(far,stone,banks,x,.038,-12.97,.47,.33+rnd()*.232,.459);
    bush(far,x,.689,-12.19,.91,i%3?sakura:greens);
  }
  for(let i=0;i<7;i++){
    const x=-3.56+.39*i;
    glow(x,.465+rnd()*.19,-11.84,0xffda85,1.213,.288);
  }
  kit.batch(far);
  far.traverse(o=>{o.castShadow=false;o.receiveShadow=false;});
  for(const group of [far,skiff])group.traverse(o=>o.layers.enable(1));
  scene.traverse(o=>{if(o.isLight)o.layers.enable(1);});
  water.addEventListener('dispose',()=>riverView.dispose());

  // A flowering bough immediately above the dock. Each corolla is made of
  // five cupped petals; sunlight comes through the young leaves.
  const bloom=put(root,new T.Group());
  const petal=new T.SphereGeometry(1,8,5);
  // Veins branch outward from the midrib; a folded surface catches the light.
  const leafPaint=kit.paint(128,256,(ctx,w,h)=>{
    const g=ctx.createLinearGradient(0,0,w,0);
    for(const [at,color] of [[0,'#d5e833'],[.482,'#7b9c12'],[.5,'#f8fa9f'],[.531,'#8eae0b'],[1,'#ddeb50']])g.addColorStop(at,color);
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    for(let i=0;i<170;i++){
      const y=12+i*1.61;
      ctx.strokeStyle=i%14?'#43610d44':'#f4f273ba';ctx.lineWidth=i%14?.84:2.5;
      for(const s of [-1,1]){
        ctx.beginPath();ctx.moveTo(64,y);ctx.quadraticCurveTo(64+s*42,y-15,64+s*67,y-76);ctx.stroke();
      }
    }
  });
  const leafMat=new T.MeshBasicMaterial({map:leafPaint,side:T.DoubleSide});
  const leafShape=new T.PlaneGeometry(1,1,6,14),bladePos=leafShape.attributes.position;
  for(let k=0;k<bladePos.count;k++){
    const x=bladePos.getX(k),y=bladePos.getY(k);
    bladePos.setXYZ(k,x*Math.pow(Math.max(0,cos(y*PI)),.67)*(k%2?.97:1),y,
      (.12*cos(y*PI)-Math.abs(x)*.34)*cos(y*PI));
  }
  const curled=new T.SphereGeometry(1,14,8),cupped=curled.attributes.position;
  for(let k=0;k<cupped.count;k++){
    const x=cupped.getX(k),y=cupped.getY(k);
    cupped.setXYZ(k,x*(1+.41*y),y-.25*Math.pow(Math.max(0,y),6)*Math.exp(-44*x*x),
      cupped.getZ(k)+.93*y*y+.43*x*x);
  }
  curled.computeVertexNormals();
  function blossom(g,x,y,z,r,flat=false){
    const q=put(g,new T.Group(),x,y,z);
    q.rotation.set(flat?-PI/2:(rnd()-.5)*1.3,(flat?0:rnd()-.5),rnd()*tau);
    for(let k=0;k<5;k++){
      const a=k*tau/5;
      object(q,curled,k%2?0xffb5cd:0xff8c9d,sin(a)*r*.512,cos(a)*r*.512,0,r*.319,r*.508,r*.087).rotation.set(.018,.024,-a);
      if(!flat){
        const anther=[sin(a)*r*.29,cos(a)*r*.29,r*.248];
        bar(q,0xffc442,[0,0,r*.131],anther,r*.013);
        ball(q,0xffbf15,...anther,r*.047);
      }
    }
    ball(q,0xff9e25,0,0,r*.107,r*.15);
  }
  cord(bloom,bark,[[-2.1,1.37,-1.04],[-1.42,1.18,-.845],[-.97,1.162,-.745],[-.298,1.115,-.677]],.047);
  for(let i=0;i<88;i++){
    const x=-1.572+rnd()*1.27,z=-.792+rnd()*.302,y=.959+rnd()*.21+(.674+x)*.093;
    const l=object(bloom,leafShape,leafMat,x,y,z,.106,.214,.13);
    l.rotation.set(rnd()*.62,rnd()*.472,(rnd()-.5)*2.25);
    if(i%8===0)blossom(bloom,x,y-.107,z+.109,.058+rnd()*.022);
  }
  blossom(bloom,-.829,.879,-.637,.084);
  blossom(bloom,-.742,.828,-.615,.064);
  for(let i=0;i<39;i++){
    const part=object(bloom,curled,i%3===1?0xff9ab9:0xffc3d2,rnd()*2.2-1.1,.0038,rnd()*.88-.221,.012,.019,.003);
    part.rotation.set(-1.492,.066,rnd()*tau);
  }
  const playFlower=new T.Group();
  blossom(playFlower,0,0,0,.028,true);
  kit.batch(playFlower);
  blossom(bloom,.558,.005,.369,.023,true);
  blossom(bloom,-.58,.005,.316,.032,true);
  kit.batch(bloom);
  const falling=new T.InstancedMesh(petal,new T.MeshStandardMaterial({color:0xffb4d3}),64);
  root.add(falling);
  const leaf=new T.Object3D();
  function update(t){
    clock.value=t;
    moored.update(t,0,0,.37);
    flame.material.opacity=.76+.093*cos(t*6.244)+.072*sin(t*13.);
    skiff.position.y=sea+.012*sin(t*1.51);
    skiff.rotation.z=.012*sin(t*1.76);
    skiff.rotation.x=.009*sin(t*1.949);
    for(let i=0;i<falling.count;i++){
      const a=t*(.917+i%6*.079)+i*1.986;
      const y=2.644-((t*.119+i*.671)%2.49)*1.145;
      const d=.017+i%4*.002;
      leaf.position.set(sin(i*21.736)*3.56+.44*cos(a*.68),y,-.211-(i*.465)%5.672);
      leaf.rotation.set(a*.525,1.54*a,a);leaf.scale.set(d,.643*d,d*.088);leaf.updateMatrix();
      falling.setMatrixAt(i,leaf.matrix);
    }
    falling.instanceMatrix.needsUpdate=true;
  }
  update(0);
  return {update,reflect,playFlower};
}
