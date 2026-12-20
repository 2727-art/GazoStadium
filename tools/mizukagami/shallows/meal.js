'use strict';
// A seat on the pier. Model units here are centimetres, as in kitten.js.
window.createKittenMeal=function(kit,renderer,post){
  const T=THREE,{sin,cos,PI,max,min,exp}=Math, rnd=kit.rng(9823);
  const sat=x=>min(1,max(0,x)),S=x=>sat(x)**2*(3-2*sat(x));
  const bump=(x,c,d)=>exp(-(((x-c)/d)**2));
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(36,1,.7,2400);
  const group=(p,x=0,y=0,z=0)=>add(p,new T.Group(),x,y,z);
  function add(p,o,x,y,z){p.add(o);o.position.set(x,y,z);return o;}
  function shape(p,g,m,x=0,y=0,z=0){
    const o=add(p,new T.Mesh(g,m),x,y,z);
    o.castShadow=o.receiveShadow=true;return o;
  }
  const ball=(p,m,x,y,z,w,h,d)=>shape(p,new T.SphereGeometry(1,22,14).scale(w,h,d),m,x,y,z);
  const block=(p,m,x,y,z,w,h,d)=>shape(p,new T.BoxGeometry(w,h,d),m,x,y,z);
  const band=(p,m,y,r,t)=>shape(p,new T.TorusGeometry(r,t,8,90),m,0,y).rotateX(PI/2);
  const vase=(p,m,points)=>shape(p,new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),96),m);
  const mat=(color,roughness=.7,metalness=.05)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const lit=color=>new T.MeshBasicMaterial({color});
  const gold=mat(0xffca68,.27,.44),rim=mat(0xd79740,.32,.52);
  const tea=mat(0x165969,.23,.09),porcelain=mat(0xf2e8c6,.29,.02);
  const blue=mat(0x15253b,.36,.28),bronze=mat(0x744535,.39,.37);
  const wood=kit.wood(0xa76a43),mahogany=kit.wood(0x401e11);
  const hearth=group(scene),stage=group(scene,2,0,-3.4);
  stage.rotation.y=-.47;
  const kitty=createDiningKitten(kit,true);
  add(stage,kitty.root,0,.27,0);kitty.root.scale.setScalar(1);kitty.root.rotation.y=0;
  const dark=kit.paint(128,128,(c,w,h)=>{
    const g=c.createRadialGradient(64,64,1,64,64,64);
    for(const [d,a] of [[0,1],[.58,.85],[.84,.37],[1,0]])g.addColorStop(d,'rgba(24,9,16,'+a+')');
    c.fillStyle=g;c.fillRect(0,0,w,h);
  });
  function shadow(p,x,z,w,d,y=.05){
    const shade=shape(p,new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:dark,transparent:true,depthWrite:false,opacity:.89}),x,y,z);
    shade.castShadow=shade.receiveShadow=false;shade.rotation.x=-PI/2;return shade;
  }
  // Individual planks and pegs. UVs are specified in centimetres.
  for(let i=-3;i<6;i++){
    const z=i*11.25;
    const plank=block(hearth,i%2?kit.wood(0x945634):wood,0,-1.6,z,240,3.2,11.12);
    // Keep the hand-scaled grain when batching centimetre-sized planks.
    plank.geometry.type='BufferGeometry';
    const uv=plank.geometry.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*3.4+i*.31,uv.getY(j)*.47+i*.16);
    block(hearth,mahogany,0,-.74,z-5.6,240,1.34,.41);
    for(const s of [-1,1])for(const dy of [-3.4,3.4])ball(hearth,bronze,37*s,.01,z+dy,.37,.095,.37);
  }
  shadow(stage,0,0,43,39);
  const plateShadow=shadow(stage,0,20.5,24,21);
  // Porcelain dish, a deep celadon outside and a wave of hand-painted gilded petals.
  const dish=group(stage,0,0,21.12);
  vase(dish,tea,[[0,.09],[4,.09],[4.1,.32],[4.2,1.4],[5.4,1.56],[6.57,2.03],[7.58,3.15],[8.04,4.2],[8.08,4.49],[7.9,4.64]]);
  vase(dish,porcelain,[[7.9,4.64],[7.57,4.37],[7.05,3.43],[6.25,2.92],[4.3,2.64],[0,2.62]]);
  band(dish,gold,4.53,7.98,.13);band(dish,rim,1.52,5.25,.12);
  band(dish,gold,3.99,7.99,.058);band(dish,rim,.6,4.16,.11);
  band(dish,tea,3.33,6.91,.084);
  for(let i=0;i<24;i++){
    const a=PI*i/12;
    const wave=group(dish);wave.rotation.y=a;
    for(const s of [-1,1]){
      const petal=ball(wave,gold,.32*s,3.23,7.61,.49,.127,.081);
      petal.rotation.set(-.48,0,s*.75);
    }
    ball(wave,porcelain,0,3.68,7.86,.126,.13,.078);
  }
  const foodShadow=shadow(dish,0,0,12,10,2.69);
  kit.batch(dish);
  const servings=[], flesh=mat(0xffb781,.51),flake=mat(0xffdeb2,.41),bark=mat(0xb95a26,.51);
  // Small boneless portions, scored and seared on top.
  for(let i=0;i<3;i++){
    const bite=group(dish,(i-1)*3.09,3.43,1.11-i*1.05);
    servings.push(bite);
    const grilled=group(bite);
    for(let j=0;j<4;j++){
      const part=group(grilled,(j-1.5)*.71,.19+rnd()*.32,(rnd()-.5)*.41);
      part.rotation.y=-.27;part.rotation.z=.23*(rnd()-.5);
      const filet=ball(bite,flesh,0,0,0,.66,1.22,2.14);
      filet.position.copy(part.position);filet.rotation.copy(part.rotation);
      const verts=filet.geometry.attributes.position;
      for(let v=0;v<verts.count;v++){
        const n=.95+rnd()*.11;
        verts.setXYZ(v,verts.getX(v)*n,max(-.7,verts.getY(v)*n),verts.getZ(v)*n);
      }
      ball(part,flake,-.23,.64,.52,.44,.43,1.33);
      for(let k=0;k<6;k++)ball(part,bark,rnd()*.48-.23,1.115,rnd()*1.2-.6,.12,.11,.22);
    }
    kit.batch(grilled);
  }
  const shimmer=[];
  // Lantern with a scalloped crown, frosted panels and a carry ring.
  const lantern=group(hearth,-30,0,-12);
  lantern.rotation.y=.26;
  shadow(scene,-30,-12,25,24);
  vase(lantern,blue,[[0,.01],[8.4,.01],[8.44,.9],[7.96,1.5],[6.55,2.35],[6.3,3.3],[0,3.3]]);
  band(lantern,rim,1.03,8.29,.19);
  const lamp=lit(0xffc251);lamp.color.multiplyScalar(2.52);
  shape(lantern,new T.CylinderGeometry(5.6,5.6,15,8),lamp,0,10.69);
  for(let n=0;n<8;n++){
    const post=group(lantern);post.rotation.y=PI*n/4;
    block(post,bronze,0,11,5.7,.68,16,.81);
    block(post,gold,0,11,6.13,.27,16,.18);
    const frame=group(lantern);frame.rotation.y=PI*(n+.5)/4;
    for(const dir of [-1,1]){
      block(frame,bronze,0,11,5.53,.25,8.4,.27).rotation.z=.44*dir;
      ball(frame,rim,0,11,5.79,.81,.81,.23);
    }
  }
  for(const y of [3.1,3.7,5,16,17.4,18.1])band(lantern,rim,y,5.81,.2);
  vase(lantern,blue,[[0,18],[8.23,18],[8.43,18.53],[6.76,19.13],[5.46,20.81],[4.14,22.18],[2.31,22.93],[0,22.93]]);
  for(const [y,r] of [[18.55,8.36],[22.2,4.19],[23,2.2],[24,1.5]])band(lantern,gold,y,r,.18);
  ball(lantern,rim,0,23.66,0,1.79,1.64,1.79);
  shape(lantern,new T.TorusGeometry(3.55,.41,9,40),rim,0,27.2,0);
  const glow=add(lantern,kit.glow(0xff9637,48,.63),0,11,6.67);
  const light=add(scene,new T.PointLight(0xffa342,2320,80),-23,13,0);
  const key=add(scene,new T.DirectionalLight(0xffdfb1,1.87),-48,73,47);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-54,right:54,top:56,bottom:-56,near:1,far:194});
  key.shadow.bias=-.00033;key.shadow.normalBias=.07;
  scene.add(new T.HemisphereLight(0xe6eeff,0xfed2bc,1.25));
  add(scene,new T.DirectionalLight(0xb1d6ff,2.42),25,22,-38);
  // Distinct little luminous beads along the far pier, reflected by the waves.
  const distance=new T.Scene();
  const horizon=group(distance);
  // Soft focus on the opposite bank. A small second camera pass keeps
  // the reflections, lane of lights and distant pines moving in parallax.
  const far=new T.WebGLRenderTarget(304,156,{minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  const soft=new T.WebGLRenderTarget(304,156,{depthBuffer:false});
  const blur=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{source:{value:far.texture},pixel:{value:new T.Vector2()}},
    vertexShader:`varying vec2 q;
    void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 q;uniform sampler2D source;uniform vec2 pixel;
    void main(){
      vec3 sum=vec3(0.);
      float f=smoothstep(.38,.75,q.y);
      vec2 radius=pixel*mix(1.7,5.2,f);
      for(int i=0;i<34;i++){
        float k=float(i),a=k*2.4;
        vec2 d=vec2(cos(a),sin(a))*sqrt((k+.5)/34.)*radius;
        sum+=texture2D(source,q+d).rgb;
      }
      gl_FragColor=vec4(sum*vec3(.87,.77,.75)/34.+vec3(.021,.013,.029),1.);
    }`
  }));
  blur.frustumCulled=false;scene.background=soft.texture;
  distance.background=new T.Color(0xde8b79);
  distance.add(new T.HemisphereLight(0xa69eb8,0xe7978d,1.52));
  add(distance,new T.DirectionalLight(0xffb453,2),-120,26,55);
  const clock={value:0};
  const lake=new T.Mesh(new T.PlaneGeometry(2600,1440),new T.ShaderMaterial({
    uniforms:{time:clock},vertexShader:`
    varying vec2 p;
    void main(){
      vec4 world=modelMatrix*vec4(position,1.);
      p=world.xz;
      gl_Position=projectionMatrix*viewMatrix*world;
    }`,
    fragmentShader:`
    uniform float time;
    varying vec2 p;
    void main(){
      vec2 q=p*.026;
      float g=sin(4.*q.x+sin(1.7*q.y)+time)+.34*sin(7.*q.x-time*.65);
      float ripple=sin(12.*q.y+g-time*2.)+.28*sin(21.*q.y+time*1.83+g)+.29*cos(18.*q.x+q.y*5.+time);
      float t=clamp(.45+ripple*.2+.21*sin(q.x+q.y*2.4+g*.52),0.,1.);
      vec3 col=mix(vec3(.01,.057,.10),vec3(.032,.22,.25),t);
      float stripe=pow(abs(sin(1.44*q.x+g*.12+ripple*.24)),10.);
      col+=vec3(1.,.39,.15)*stripe*smoothstep(.21,1.27,ripple)*.69;
      col+=vec3(.67,.7,.95)*pow(smoothstep(.94,1.37,ripple),3.)*.12;
      gl_FragColor=vec4(col,1.);
    }`
  }));
  lake.rotation.x=-PI*.5;lake.position.set(0,-14,-490);distance.add(lake);
  for(let i=0;i<21;i++){
    const x=(i-10)*45,z=-340-rnd()*37;
    ball(horizon,mat(0x254344),x,-29,z,68,33+rnd()*24,49);
    for(let j=0;j<4;j++){
      const tx=x+22*j-47,h=24+rnd()*54,depth=z-30+rnd()*25;
      const fir=mat([0x194348,0x20313c,0x465345,0x27414e][j]);
      for(let k=0;k<4;k++){
        shape(horizon,new T.ConeGeometry(18-2.3*k,h*.6,8),fir,tx,h*(.22+.18*k),depth);
      }
    }
    if(i%3===1||i===11){
      const house=group(horizon,x,-13,z+47);house.scale.setScalar(.7+.35*rnd());house.rotation.y=rnd()-.5;
      block(house,mahogany,0,19,0,59,30,34);
      for(const s of [-1,1])block(house,blue,s*16,39,0,39,3,49).rotation.z=-.47*s;
      for(let j=-2;j<3;j++)block(house,lamp,j*10,20,17.5,5,11,1);
    }
    for(let k=0;k<3;k++){
      const lantern=add(distance,kit.glow(k===1?0xffaf4d:0xffda82,31,.58),x+16*k,4+rnd()*15,z+77);
      shimmer.push(lantern);
      ball(horizon,lamp,lantern.position.x,lantern.position.y,lantern.position.z,1.23,2.35,1.28);
    }
  }
  kit.batch(horizon);
  const bouquet=group(hearth,33,0,-12);
  shadow(scene,33,-12,22,21);
  vase(bouquet,tea,[[0,.1],[6,.1],[8,7],[8,9],[7.4,10],[6,10]]);
  band(bouquet,gold,9.18,7.95,.14);band(bouquet,bronze,.51,6.16,.21);
  const foliage=[0x38754c,0x176e4d,0x669852,0x123c37].map(c=>mat(c,.86,.01));
  const petals=[0xf6baee,0xaf74bf,0xc782f7,0x7174de].map(c=>mat(c));
  for(let i=0;i<59;i++){
    const a=i*2.4,r=rnd()*5+3;
    ball(bouquet,foliage[i%4],cos(a)*r,11+rnd()*4,sin(a)*r,2,.53,6).rotation.set(.24+rnd()*.69,PI*.5-a,0,'YXZ');
  }
  for(let j=0;j<8;j++){
    const a=j*2.4,r=5.2+rnd()*2;
    const x=r*cos(a),z=r*sin(a),h=16.71+rnd()*6;
    block(bouquet,foliage[2],x,h-4,z,.24,9,.24);
    for(let k=0;k<22;k++){
      const angle=k*2.41,u=Math.sqrt(k/22);
      const blossom=group(bouquet,x+3.58*u*cos(angle),h+3.8*Math.sqrt(1-u*u),z+3.58*u*sin(angle));
      blossom.rotation.set(u*1.69,PI*.5-angle,angle,'YXZ');
      for(let l=0;l<4;l++){
        const bud=group(blossom);bud.rotation.y=l*1.57;
        ball(bud,petals[(j+k)%4],0,0,.55,.48,.13,.71).rotation.x=-.21;
      }
      ball(blossom,porcelain,0,.16,0,.21,.21,.21);
    }
  }
  kit.batch(hearth);
  // Four-point glints around the ears, with drifting pollen from the lake.
  const star=kit.paint(96,96,c=>{
    c.fillStyle='#fffadc';c.beginPath();c.moveTo(48,0);
    c.quadraticCurveTo(50,44,89,48);c.quadraticCurveTo(50,52,48,96);
    c.quadraticCurveTo(46,52,7,48);c.quadraticCurveTo(46,44,48,0);c.fill();
  });
  const motes=Array.from({length:65},(_,i)=>{
    const glow=kit.glow(i%2?0xffd43c:0xfff3a1,1);
    add(scene,glow,(rnd()-.5)*120,rnd()*48,-32+rnd()*43);
    if(i<18){
      const a=i*2.41;glow.material.map=star;
      glow.position.set((16+6*cos(a))*Math.sign(sin(a)),0,13);
    }
    return {glow,x:glow.position.x,y:glow.position.y};
  });
  // The dish, muzzle and bite sound all use these three instants.
  const bites=[
    [1.12,1.89,2.8],[1.25,2.13,3],[1.08,1.9,2.67],
    [1.22,2.02,2.86],[1.11,2.14,2.82],[1.15,1.96,2.91]
  ][kitty.coatId];
  const last=bites[2];
  let up=false,maturity=0,learned=null,calm=false;
  const sideResult=matchMedia('(min-width:840px) and (min-aspect-ratio:6/5), (max-height:525px) and (min-aspect-ratio:1/1)');
  function setForm(index){
    kitty.setForm(index);
    maturity=kitty.form/2;
  }
  function start(record,levelUp,skill,still){
    learned=skill;calm=still;
    up=!!levelUp;
    flesh.color.set([0xffac8b,0xff8b65,0xffdeab,0xffad78,0xffbe69][lakeSpecies[record.species]?.body??record.species]);
  }
  // One set of thumbnails per companion, shot with the same fixed lens.
  // A change of age never needs a new skeleton, material or renderer.
  let studio;
  function thumbnail(canvas,form){
    if(canvas.dataset.ready)return;
    if(!studio){
      const room=new T.Scene(),lens=new T.OrthographicCamera(-27,27,27,-27,.1,180);
      lens.position.set(0,48,98);lens.lookAt(0,25,0);
      room.add(new T.HemisphereLight(0xfff5eb,0xf3ceb1,1.49));
      add(room,new T.DirectionalLight(0xffe4bd,2.34),-3,6,7);
      add(room,new T.DirectionalLight(0xd6edff,2.49),4,6,-3);
      studio={room,lens,layer:createCatLayer(renderer,canvas.width,true)};
    }
    const root=kitty.root,previous=kitty.form;
    const angle=root.rotation.y;
    studio.room.add(root);root.rotation.y=-.28;
    try{
      setForm(form);
      kitty.light.set(.94,.81,.75);
      kitty.update(0,2,{yaw:.15,lift:.175});
      studio.layer.paint(studio.room,studio.lens,canvas.getContext('2d'));
      canvas.dataset.ready='true';
    }finally{
      stage.add(root);root.rotation.y=angle;setForm(previous);
    }
  }
  const gesture={kind:kitty.signature,phase:0,weight:0};
  function posePortrait(t,aspect,lightweight,frame){
    const {width,height,cx,cy,w,h,close,elapsed,calm}=frame;
    const period=[7.4,6.65,9.1][kitty.form],cycle=elapsed%period;
    const p=gesture.phase=sat((cycle-.43)/[3.2,2.94,4.18][kitty.form]);
    gesture.weight=S(p*6)*S((1-p)*5)*(calm?.32:1);
    gesture.x=.76*sin(5.8*p-.53);gesture.y=.54+.28*cos(5*p);
    const glance=.049*sin(t*1.48)+.046*cos(t*1.93);
    kitty.update(t,lightweight?1:2,{
      lake:true,busy:true,gesture,
      yaw:.205+glance*(1-.34*maturity),lift:.141+.028*cos(1.23*t),
      exhibit:{glow:-.61,calm}
    });
    // Hold the baseline when comparing the whole body. For a close-up,
    // ease the centre of the lens to the eye line at the selected age.
    const full=max(69*height/h,54*width/w/aspect);
    const detail=max(38*height/h,39*width/w/aspect);
    const distance=(full+(detail-full)*close)/(2*Math.tan(cam.fov*PI/360));
    const y=24+close*(5.6+10.95*maturity),z=-3.4+close*3.4*cos(frame.yaw);
    const x=2+close*3.4*sin(frame.yaw);
    cam.position.set(x,y+distance*.191,z+distance*.982);
    cam.lookAt(x,y,z);
    cam.setViewOffset(width,height,width/2-cx,height/2-cy,width,height);
  }
  function draw(t,u,aspect,lightweight,portrait=null){
    dish.visible=plateShadow.visible=!portrait;
    stage.rotation.y=portrait?portrait.yaw:-.47;
    clock.value=t;
    light.intensity=2420+105*sin(9*t)+62*cos(17*t);
    const lantern=light.intensity/2420;
    const gleam=up&&!portrait?bump(u,5.09,.73)*(calm?.21:1):0;
    kitty.light.set(.46+.51*lantern+.36*gleam,.61+.24*lantern+.27*gleam,.75+.073*lantern+.18*gleam);
    glow.material.opacity=.65+.054*sin(t*7);
    shimmer.forEach((q,i)=>q.material.opacity=.54+.24*cos(i+t*2));
    for(let i=0;i<motes.length;i++){
      const {glow:g,x,y}=motes[i];
      if(i<18){
        g.visible=!portrait&&up&&u>3.73&&u<7.12&&(!calm||i%4===0);
        if(!g.visible)continue;
        const k=u-3.73-i*.102;
        const pulse=max(0,sin(PI*sat(k/1.48)));
        g.scale.setScalar(.001+(calm?1.45:2.51+.84*sin(5*i))*pulse**1.6);
        g.position.set(x*(min(1,aspect+.24)*.81+.025*k)*(1+.15*maturity),14+4*sin(i*2.41)+k*(calm?3:12)+8*maturity,10);
        g.material.opacity=.97*pulse;
      }else{
        g.position.setX(x+3*cos(i+t*.47));
        g.position.y=(y+1.8*t)%46;
        g.scale.setScalar(2.8+1.72*sin(t*1.83+i));
        g.material.opacity=.19+.36*sin(t+i)**2;
      }
    }
    cam.zoom=1;
    if(portrait){
      posePortrait(t,aspect,lightweight,portrait);
    }else{
    if(cam.view?.enabled)cam.clearViewOffset();
    foodShadow.material.opacity=.47*(1-S((u-last+.02)/.21));
    const reach=S((u-.26)/.88)-S((u-last-.09)/.78);
    const cheer=bump(u,4.18,.26);
    let pitch=0,swallow=0,chew=0,close=0;
    const aim=S((u-bites[0]-.13)/(bites[1]-bites[0]-.22))+S((u-bites[1]-.13)/(last-bites[1]-.22))-1;
    for(let i=0;i<3;i++){
      const s=u-bites[i],bite=servings[i];
      bite.scale.setScalar(1-S((s-.028)/.16));bite.visible=s<.185;
      pitch+=bump(s,0,.163);swallow+=bump(s,.32,.181);
      chew+=bump(s,.21,.23)*(.57+.43*cos(30*s));close+=bump(s,.08,.21);
    }
    const lick=bump(u,3.89,.097)+bump(u,4.12,.092);
    const sleepy=bump((u-4.62)%6.06,2.4,.225);
    const meal={
      bend:reach*(.847+.166*pitch-.093*swallow),
      dx:2.38*aim*reach,
      rise:-(2.44+.71*maturity)*pitch+.54*cheer+.24*sin(2.9*t)+chew*.39,
      yaw:.48*(1-reach)+.15*aim*reach+.047*sin(t*2.03),
      pitch:-.23+.033*sin(t*2)+reach*(.904+.166*pitch-.078*chew)+.24*bump(u,.53,.24)-.17*cheer,
      roll:.078*cos(1.8*t)+.21*bump(u,.26,.22)-.18*bump(u,4.3,.4),
      blink:S(.94*close+.17*reach+1.42*cheer+1.12*sleepy),
      open:1.02*chew+.41*cheer+.79*lick,
      lick,flick:.09*swallow+.12*bump(u,4.26,.29),
      wag:.058*cos(4.2*t)+.24*cheer
    };
    catMealManner(kitty,meal,u,up,learned,calm,swallow,reach);
    kitty.update(t,lightweight?1:2,{yaw:0,lift:0,meal});
    const narrow=sat((1-aspect)/.59);
    const push=calm?0:S((u-3.45)/1.07);
    // The dish stays put. Follow the longer neck, easing toward the dish on a bow.
    const rise=maturity*(1-.71*reach);
    const range=max(52+11.5*rise,37*(1+.12*maturity)/aspect)-push*max(4,7*narrow);
    const y=19.8-reach*3.2+push*(1.4-3*narrow)+rise*5.7;
    const x=-1.6-3.3*reach;
    cam.position.set(x+8.1-3*push, y+range*.39,8+range*1.49);
    cam.lookAt(x,y,8);
    // Give the reward its own space. Keep both front paws visible as the
    // cat sits up; portrait phones need a little room underneath the dish.
    const compose=calm?1:S((u-3.46)/1.11);
    const width=innerWidth,height=innerHeight;
    let dx=0,dy=0;
    if(sideResult.matches){
      dx=min(width*.155,170);
      cam.zoom-=.066*compose;
    }else{
      const room=max(.36,1-322/height);
      const fit=min(1,room*range/(44+9*maturity));
      cam.zoom-=compose*(1-fit);
      dy=66;
    }
    cam.setViewOffset(width,height,dx*compose,dy*compose,width,height);
    }
    const h=lightweight?174:294,w=Math.ceil(h*min(3,aspect));
    far.setSize(w,h);soft.setSize(w,h);
    blur.material.uniforms.pixel.value.set(1/w,1/h);
    renderer.setRenderTarget(far);renderer.render(distance,cam);
    renderer.setRenderTarget(soft);renderer.render(blur,cam);
    if(post)post.interior(scene,cam);
    else{renderer.shadowMap.needsUpdate=true;renderer.setRenderTarget(null);renderer.render(scene,cam);}
  }
  return {start,draw,setForm,thumbnail,bites,coat:kitty.coatId};
};

// The pier and the camp share one response to the level chime.
window.catMealManner=function(kitty,m,u,up,learned,calm,swallow=0,reach=0){
  const {max,sin,cos}=Math,maturity=kitty.form/2;
  const bump=(x,c,d)=>Math.exp(-(((x-c)/d)**2));
  // Give the jaw right of way at contact. The first reaction, the
  // look up at the angler and the answer after the chime are separate.
  const notice=bump(u,.31,.26)*(1-reach),savor=bump(u,3.86,.32);
  const attention=bump(u,5.28,.61),idle=bump((u-6.46)%(8+.42*kitty.form),2,.92);
  const weight=(calm?.46:1)*(1-.12*maturity);
  const joy=weight*(savor*.52+attention*(up?1:.63)+idle*.52);
  const look=notice+joy,beat=weight*(bump(u,4.94,.148)+.8*bump(u,5.52,.184));
  const eyes=m.gaze={x:-.21*notice,y:-.31*notice+.13*joy,turn:.13*look};
  m.shine=.15+.36*notice+weight*(up?1.31:.4)*bump(u,5.12,.85);
  m.track=Math.sin(3.1*u);
  switch(kitty.coatId){
    case 0: // Lean into the angler, then knead the cushion.
      m.dx+=1.59*joy;m.roll-=.24*look;m.yaw+=.12*joy;
      m.pat=beat;m.knead=weight*(bump(u,5.22,.15)+.82*bump(u,5.81,.16));
      m.blink=max(m.blink,bump(u,5.73,.18));m.wag+=.17*beat+.09*swallow;
      break;
    case 1: // A long, contented blink, with a second nod after swallowing.
      m.pitch+=.17*look+.061*swallow;m.rise-=.79*joy;
      m.blink=max(m.blink,.96*bump(u,4.98,.39),.61*swallow,.9*idle);
      m.flick+=.17*joy;m.open*=.87;m.wag*=.51;
      break;
    case 2: // Follow a rising point of light.
      eyes.x+=.47*joy*sin(u*3.6);eyes.y+=.28*joy;eyes.turn-=.37*look;
      m.yaw+=.31*joy*sin(u*3.6-.49);m.pitch-=.21*joy;
      m.rise+=.91*joy;m.flick-=.13*look+.14*swallow;
      break;
    case 3: { // Listen with each ear in turn.
      const tilt=notice+joy*cos(4.24*(u-5.04));
      eyes.turn=.55*tilt;m.roll+=.39*tilt;m.yaw-=.094*tilt;
      m.flick+=.16*tilt+.09*swallow;m.wag+=.09*joy;
      break;
    }
    case 4: // Test the cushion twice, watching the nearer paw.
      m.pat=1.54*(notice+beat);m.pitch+=.16*look;
      m.roll+=.17*joy;eyes.y-=.42*beat;m.wag+=.18*beat-.11*swallow;
      break;
    case 5: { // Lift the chin and answer with two little chirps.
      const call=beat+.67*notice;
      m.open=max(m.open,.91*call);m.pitch-=.12*call;
      m.rise+=.87*call;m.flick+=.19*call;m.wag+=.22*joy*sin(5*u)+.13*swallow;
      break;
    }
  }
  if(!learned)return;
  // A short echo of the newly learned action after the level chime.
  const show=weight*bump(u,6.29,.32);
  switch(learned.icon){
    case 'ear':m.flick-=.33*show;eyes.turn+=.45*show;break;
    case 'paw':m.pat=max(m.pat||0,1.62*show);break;
    case 'time':m.blink=max(m.blink,.92*show);break;
    case 'bell':m.roll+=.27*show*sin(10*u);break;
    case 'wave':m.wag+=.41*show*(1+.5*sin(12*u));break;
    case 'eye':case 'star':m.shine+=1.87*show;m.pitch-=.11*show;break;
  }
};
