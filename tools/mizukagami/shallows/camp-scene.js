'use strict';
// A sheltered seat at the water's edge. The deck and both meals share
// centimetres with the cat's skeleton, the skewer, and the player's hand.
window.createCampScene=function(kit,post,shore){
  const T=THREE,{sin,cos,PI,min,max,exp,sqrt}=Math,rnd=kit.rng(37051);
  const vec=(...args)=>new T.Vector3(...args),col=n=>new T.Color(n);
  const sat=x=>min(1,max(0,x)),smooth=x=>sat(x)**2*(3-2*sat(x));
  const bump=(x,c,d)=>exp(-(((x-c)/d)**2)),lerp=(a,b,u)=>a+(b-a)*u;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.62,2950);
  function add(parent,obj,x=0,y=0,z=0){
    parent.add(obj);obj.position.set(x,y,z);return obj;
  }
  const group=(p,...at)=>add(p,new T.Group(),...at);
  function shape(p,g,m,...at){
    const o=add(p,new T.Mesh(g,m),...at);
    o.castShadow=o.receiveShadow=!m.transparent;return o;
  }
  const ball=(p,m,x,y,z,w,h,d,n=14)=>shape(p,new T.SphereGeometry(1,n,n*.65).scale(w,h,d),m,x,y,z);
  function block(p,m,x,y,z,w,h,d){
    const g=new T.BoxGeometry(w,h,d);
    if(m.map){
      const uv=g.attributes.uv;
      const shift=rnd(),ofs=rnd();
      g.type='BufferGeometry';
      for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w/60+shift,uv.getY(i)*max(h,d)/26+ofs);
    }
    return shape(p,g,m,x,y,z);
  }
  const band=(p,m,y,r,t)=>shape(p,new T.TorusGeometry(r,t,8,72),m,0,y).rotateX(PI/2);
  const bowl=(p,m,points)=>shape(p,new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),72),m);
  const cord=(p,m,r,pts)=>shape(p,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(v=>vec(...v))),18,r,9),m);
  const mat=(color,roughness=.66,metalness=.03)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const lit=(color,gain=1)=>new T.MeshBasicMaterial({color:col(color).multiplyScalar(gain)});
  const gold=mat(0xf8be55,.29,.49),brass=mat(0xaa642c,.54,.42);
  const teal=mat(0x166475,.55),ink=mat(0x102333,.48),cream=mat(0xfff1ca,.54);
  const walnut=kit.wood(0x69331f),cedar=kit.wood(0xb57345),rosewood=kit.wood(0x59251c);
  const beam=kit.wood(0x332124),candle=lit(0xffbe60,3.1);
  const shadowTex=kit.paint(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    for(const [r,a] of [[0,1],[.55,.93],[.82,.51],[1,0]])g.addColorStop(r,'rgba(18,4,17,'+a+')');
    c.fillStyle=g;c.fillRect(0,0,128,128);
  });
  function shadow(p,x,z,w,d,y=.045){
    const shade=shape(p,new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,opacity:.85}),x,y,z);
    shade.rotation.x=-PI/2;return shade;
  }
  const deck=group(scene),seat=group(scene,-24,0,-10.5),kitty=createDiningKitten(kit);
  seat.rotation.y=.213;
  add(seat,kitty.root,0,.27,0);kitty.root.scale.setScalar(1);kitty.root.rotation.y=0;
  shadow(seat,0,0,43,39);
  const decor=createCampDecor(kit,scene,seat,kitty.pad,shadow);
  const fire=createCampFire(kit);
  const flamePosition=vec();
  add(scene,fire.root,19,.65,0);
  shadow(scene,19,0,66,61);
  const base=group(deck,19,.015,0);
  bowl(base,ink,[[.01,0],[24.2,0],[24.85,.28],[24.6,.68],[0,.68]]);
  band(base,brass,.54,24.6,.2);band(base,gold,.71,23.6,.096);
  for(let i=-3;i<=22;i++){
    const z=i*10.7;
    block(deck,i%3?cedar:kit.wood(0xab6538),0,-1.78,z,320,3.56,10.58);
    block(deck,beam,0,-.85,z-5.37,320,1.05,.7);
    // A continuous caulk joint stays legible at glancing angles.
    block(deck,walnut,0,-.04,z-5.35,320,.12,.49);
    for(const x of [-78,-39,0,39,78])for(const dz of [-3.33,3.33]){
      ball(deck,beam,x,.008,z+dz,.24,.044,.24,8);
      ball(deck,brass,x,.028,z+dz,.17,.036,.17,8);
    }
  }
  // Low railing with knotted cords, hand-turned finials and a paper lamp.
  for(let i=-2;i<=2;i++){
    const x=i*51;
    block(deck,walnut,x,-3,-35,5.2,23,5.2);
    const foot=group(deck,x,7.7,-35);
    bowl(foot,brass,[[3.8,0],[3.8,.62],[3.06,1.17],[2.89,1.7],[0,1.74]]);
    ball(foot,gold,0,1.98,0,1.18,1.56,1.18);
    for(let j=0;j<5;j++)band(foot,j%2?walnut:brass,-2.3-.51*j,3.36,.27);
    if(i!==2)cord(deck,brass,.41,[[x,4.6,-35],[x+25,-1.5,-35],[x+51,4.6,-35]]);
  }
  function lamp(x,z,scale){
    const mount=group(scene,x,0,z);
    const a=group(mount);a.scale.setScalar(scale);a.rotation.y=-.26;
    shadow(mount,0,0,23*scale,23*scale);
    for(let i=0;i<2;i++){
      const y=1+16.35*i;
      block(a,ink,0,y,0,12.6,1.6,12.6);
      block(a,gold,0,y+.86,0,12,.14,12);
      block(a,brass,0,y-.77,0,12.9,.34,12.9);
    }
    block(a,candle,0,9.32,0,9.25,14.9,9.25);
    for(let i=0;i<4;i++){
      const face=group(a);face.rotation.y=i*PI/2;
      block(face,rosewood,4.88,9.3,4.88,.89,15,.89);
      block(face,brass,4.88,9.3,5.3,.28,14.79,.2);
      for(const y of [3.08,4.37,14.16,15.54])block(face,rosewood,0,y,4.86,9.7,.31,.34);
      for(const y of [5.11,13.53])block(face,brass,0,y,4.86,9.7,.19,.34);
      for(let s=0;s<4;s++){
        const rib=group(face,0,9.3,4.86);rib.rotation.z=s*PI/2;
        block(rib,walnut,1.95,1.95,0,5.56,.24,.19).rotation.z=-PI/4;
        ball(rib,brass,0,1.65,0,.61,1.24,.17);
      }
    }
    shape(a,new T.ConeGeometry(9.9,4.2,4),ink,0,20.41,0).rotation.y=PI/4;
    for(let i=0;i<4;i++){
      const side=group(a,0,18.42,0);side.rotation.y=(i+.5)*PI/2;
      cord(side,brass,.17,[[0,0,9.78],[0,1.09,5.91],[0,4.21,.3]]);
    }
    band(a,gold,22.15,1.37,.24);
    shape(a,new T.TorusGeometry(2.56,.31,8,40),brass,0,24.22,0);
    kit.batch(a);
    return add(mount,kit.glow(0xff9e3c,40*scale,.7),0,9*scale,6.9*scale);
  }
  const lights=[lamp(-48,-8,1.15),lamp(47,-16,.88)];
  for(let i=0;i<2;i++){
    const x=i?66:-64;
    block(deck,walnut,x,44,-30,8,99,8);
    for(const y of [1,5,7,35,36,37,45,46])block(deck,brass,x,y,-30,8.7,.68,8.7);
  }
  const flora=createCampFlora(kit,scene);
  kit.batch(deck);
  const key=add(scene,new T.DirectionalLight(0xffdfb1,1.91),28,74,42);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-77,right:77,top:66,bottom:-66,near:1,far:215});
  key.shadow.bias=-.0003;key.shadow.normalBias=.047;
  const skyLight=add(scene,new T.HemisphereLight(0xdbeaff,0xeac3b4,1.18));
  const rimLight=add(scene,new T.DirectionalLight(0x94c7ff,2.8),-11,31,-63);
  const glow=add(scene,new T.PointLight(0xffae43,2290,89),-40,14,.5);
  const wash=add(scene,new T.PointLight(0xff8c46,1260,66),43,12,-10);

  // The cat's shallow dish and the angler's blue-glazed plate.
  const food=group(scene),dishes=group(seat,0,0,21.12);
  const dishShadow=shadow(seat,0,21.12,23,22);
  bowl(dishes,teal,[[0,.06],[3.7,.06],[4,.46],[4.2,1.5],[5.1,1.59],[6.8,2.38],[7.61,3.26],[8.11,4.4],[8.03,4.56],[7.9,4.63]]);
  bowl(dishes,cream,[[7.9,4.63],[7.53,4.26],[7.01,3.46],[6.22,2.95],[4.1,2.64],[0,2.62]]);
  for(const [m,y,r,t] of [[gold,4.53,7.98,.14],[brass,.72,4,.1],[gold,1.53,5.1,.09],[teal,3.31,6.81,.09]])band(dishes,m,y,r,t);
  for(let i=0;i<30;i++){
    const side=group(dishes);side.rotation.y=i*2*PI/30;
    for(const dir of [-1,1])ball(side,dir>0?gold:cream,.34*dir,3.39,7.71,.22,.72,.12,10).rotation.set(.47,0,-dir*.65);
  }
  kit.batch(dishes);
  const player=group(food,-7,0,24.8);
  const plateTexture=kit.paint(512,128,(c,w,h)=>{
    c.fillStyle='#297880';c.fillRect(0,0,w,h);
    for(let i=0;i<2000;i++){
      c.fillStyle=i%2?'#dbf8e824':'#03182a33';
      c.fillRect(rnd()*w,rnd()*h,.5+rnd()*1.2,2+rnd()*24);
    }
    for(let i=0;i<13;i++){
      c.strokeStyle=i%3?'#debd7048':'#05455480';c.lineWidth=i%3?1.2:2.4;
      c.beginPath();
      for(let j=0;j<=512;j++)c.lineTo(j,8*i+11+sin(j/21+i)*.43+.57*rnd());
      c.stroke();
    }
  });
  const glaze=new T.MeshStandardMaterial({map:plateTexture,bumpMap:plateTexture,bumpScale:.025,roughness:.45});
  shadow(player,0,0,26,26);
  bowl(player,ink,[[0,.1],[6.2,.1],[6.31,.71],[8.9,.82],[10.1,1.56],[11,2.23]]);
  bowl(player,glaze,[[11,2.23],[10.26,2.09],[8.7,1.43],[7.41,1.21],[0,1.08]]);
  band(player,gold,2.24,10.89,.114);band(player,gold,1.54,8.84,.058);
  const herb=mat(0x367439),vein=mat(0xb0bf47),lemon=mat(0xffcc37,.27);
  for(let i=0;i<3;i++){
    const leaf=group(player,-2-i,1.55,-1+i);leaf.rotation.y=.93-.39*i;
    ball(leaf,herb,0,0,0,2.24,.19,5.97);
    cord(leaf,vein,.062,[[0,0,-5.9],[0,.21,0],[0,0,5.87]]);
    for(let j=0;j<5;j++)for(const s of [-1,1]){
      block(leaf,vein,.76*s,.14,1.5*j-3,.061,.034,2.32).rotation.y=.81*s;
    }
  }
  for(const i of [0,1]){
    const slice=group(player,-4+i*1.7,1.93+i*.84,4.12-i*.41);
    slice.rotation.x=-.11-.31*i;
    shape(slice,new T.CylinderGeometry(2.66,2.72,.58,32),lemon);
    shape(slice,new T.CylinderGeometry(2.38,2.42,.64,32),cream);
    for(let j=0;j<9;j++)shape(slice,new T.CylinderGeometry(2.17,2.16,.756,5,1,false,j*.698,.61),lemon);
  }
  const rice=group(food,-33,.04,25.7);
  shadow(rice,0,0,19,18);
  const lacquer=mat(0x8d2d1e,.28);
  bowl(rice,lacquer,[[0,0],[3.61,0],[3.61,1.52],[4.52,1.69],[6.21,3.31],[7.37,5.33],[7.46,7.11],[7.25,7.37],[7.1,6.92],[6.28,5.52],[0,5.05]]);
  band(rice,gold,7.21,7.42,.097);band(rice,ink,6.14,7.42,.24);
  band(rice,gold,.86,3.57,.13);band(rice,brass,4.44,6.87,.134);
  ball(rice,cream,0,6.07,0,6.9,2.8,6.9);
  for(let i=0;i<340;i++){
    const r=6.75*sqrt(rnd()),a=2.41*i;
    ball(rice,i%63===0?ink:cream,cos(a)*r,6.07+2.83*sqrt(1-(r/7.08)**2)+rnd()*.22,sin(a)*r,.34,.18,.23,7).rotation.y=rnd()*PI;
  }
  const cup=group(scene,-41.11,.01,9.33);
  shadow(cup,0,0,14,14);
  bowl(cup,teal,[[0,0],[3.38,0],[3.47,1.13],[4.46,1.66],[4.83,8.77],[4.38,8.86],[3.91,7.02],[0,6.85]]);
  band(cup,gold,8.79,4.68,.156);
  for(let i=0;i<14;i++){
    const fin=group(cup);fin.rotation.y=i*PI/7;
    ball(fin,cream,0,5.31,4.61,.24,2.02,.09).rotation.z=.39;
  }
  shape(cup,new T.CylinderGeometry(4.1,4.11,.21,48),mat(0x635421,.17),0,7.61);
  kit.batch(cup);kit.batch(rice);kit.batch(player);
  // Slide the dishes and paper lanterns out of the occupied spaces.
  // Their shadows and steam stay attached even during a layout preview.
  let furnished=false,restOnly=false,calledAt=null,welcoming=false;
  function decorate(layout){
    const slots=decor.place(layout)?.slots;
    furnished=!!slots;
    cup.position.set(...(slots?.[0]||slots?.[2]?[-34.4,.01,10.4]:[-41.11,.01,9.33]));
    rice.position.set(...(slots?.[0]?[-25.9,.04,29.5]:[-33,.04,25.7]));
    lights[0].parent.position.set(...(slots?.[2]?[-64,0,-13]:[-48,0,-8]));
    lights[1].parent.position.set(...(slots?.[3]?[63,0,-13]:[47,0,-16]));
    glow.position.set(...(slots?.[2]?[-56,16,-9]:[-40,14,.5]));
    wash.position.set(...(slots?.[3]?[59,15,-8]:[43,12,-10]));
  }
  // Broken flakes of warm fish. Char and citrus stay on the angler's plate.
  const flesh=mat(0xffb374,.51),flake=mat(0xffdfaa,.43),char=mat(0x713417,.58);
  const roast=kit.paint(256,128,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);
    for(const [y,v] of [[0,'#75361e'],[.26,'#b65822'],[.5,'#f19744'],[1,'#ffe7aa']])g.addColorStop(y,v);
    c.fillStyle=g;c.fillRect(0,0,w,h);
    for(let i=0;i<2600;i++){
      c.fillStyle=i%3?'#69260841':'#ffe59073';
      c.fillRect(rnd()*w,rnd()*h,.4+rnd()*4,.6+rnd()*1.8);
    }
  });
  const crisp=new T.MeshStandardMaterial({map:roast,bumpMap:roast,bumpScale:.02,roughness:.58});
  // Keep a single colour-adjustable material for all cut faces after batching.
  flesh.emissive.set(0x100404);
  function portion(parent,seared){
    const root=group(parent);
    for(let j=0;j<6;j++){
      const x=(j-2.5)*.52,y=rnd()*.18-.088*x*x;
      const fl=group(root,x,y,rnd()*.41-.21);
      fl.rotation.set((rnd()-.5)*.24,-.23+.07*sin(j),.2+(rnd()-.5)*.39);
      fl.scale.set(1,1-.09*x*x,.97+.22*rnd()-.12*x*x);
      const filet=ball(fl,flesh,0,0,0,.57,.92,1.74,19);
      const v=filet.geometry.attributes.position;
      for(let i=0;i<v.count;i++){
        const n=.92+rnd()*.16;
        v.setXYZ(i,v.getX(i)*n,max(-.7,v.getY(i)*n),v.getZ(i)*n);
      }
      ball(fl,flake,-.16,.28,.01,.45,.71,1.61,14);
      if(seared){
        ball(fl,crisp,.13,.715,.04,.41,.33,1.37,20);
        if(j%3===0)ball(fl,char,-.04,.933,-.03,.123,.12,1.09).rotation.y=.08;
        for(let n=0;n<11;n++)ball(fl,n%4===0?flake:char,.13+rnd()*.43-.24,1.026-rnd()*.041,rnd()*1.65-.82,.044,.047,.088,7);
      }
    }
    kit.batch(root);return root;
  }
  const bites=Array.from({length:3},(_,i)=>{
    const piece=portion(dishes,false);
    piece.position.set(3.08*(i-1),3.63,.83-i*1.03);
    return piece;
  });
  const biteShadows=bites.map(({position:p})=>shadow(dishes,p.x,p.z,5.56,4.45,2.73));
  const morsels=[],grillShade=shadow(player,.45,-2.12,15.68,6.73,1.48);
  grillShade.rotation.z=.38;
  const pickupShade=shadow(player,2.19,1.95,5.84,5.66,1.29);
  for(let i=0;i<3;i++){
    const piece=portion(player,true);
    piece.rotation.y=.27+.17*i;
    piece.position.set(-4.33+i*3.96,2.46,-.52-i*1.59);
    morsels.push(piece);
  }
  const handle=group(scene),pinch=group(handle);
  const mouthful=portion(scene,true);
  const sticks=[];
  const bamboo=kit.wood(0xe6b370);
  for(let j=0;j<2;j++){
    const rod=group(pinch);
    function taper(m,x,h,r1,r2){
      shape(rod,new T.CylinderGeometry(r2,r1,h,16),m,x,0,0).rotation.z=-PI/2;
    }
    taper(bamboo,6.5,13,.135,.242);
    taper(lacquer,17.95,10,.244,.303);
    for(const x of [12.95,13.56,21.49,22.71])taper(gold,x,.19,.32,.32);
    kit.batch(rod);sticks.push(rod);
  }
  // Short leather glove, thumb and index bent around the lacquered ends.
  const glove=group(handle,17,.85,.23),hide=mat(0x844428),skin=mat(0xffb47e),tip=mat(0xffd2b4);
  const cotton=kit.paint(512,384,(c,w,h)=>{
    c.fillStyle='#1f6367';c.fillRect(0,0,w,h);
    for(let i=0;i<=w;i+=2){
      c.fillStyle='#003e4e45';c.fillRect(i,0,1,h);
      c.fillStyle='#86b89739';c.fillRect(0,i,w,1);
    }
    for(const y of [h-14,h-24,h-107,h-116]){
      c.fillStyle='#f1bf6f';c.fillRect(0,y,w,3);
      c.fillStyle='#173033';c.fillRect(0,y+3,w,4);
    }
    for(let i=0;i<8;i++){
      c.save();c.translate(i*64,h-65);
      c.lineWidth=3;c.strokeStyle='#ffd888';c.fillStyle='#e8ae57';
      c.beginPath();c.moveTo(0,-29);c.lineTo(31,0);c.lineTo(0,29);c.lineTo(-31,0);c.closePath();c.stroke();
      c.beginPath();c.arc(0,0,5,0,PI*2);c.fill();
      for(let i=0;i<4;i++){
        c.rotate(PI*.5);
        c.beginPath();c.ellipse(0,13,3.6,6.25,0,0,PI*2);c.fill();
      }
      c.restore();
    }
  });
  cotton.flipY=false;
  const cuff=new T.MeshStandardMaterial({map:cotton,bumpMap:cotton,bumpScale:.01,roughness:.82});
  ball(glove,hide,4.6,.08,-.33,4.96,2.76,4.31,18);
  for(let i=0;i<4;i++){
    const x=i*1.37,base=-3.9+i*.54;
    const near=i*.61-.29;
    cord(glove,hide,.94,[[4+x*.65,.02,base],[x+1.37,1.81,base],[x-.78,1.53,near-.6]]);
    cord(glove,skin,.86,[[x-.84,1.53,near-.64],[x-1.31,.44,near-.22],[x-.66,-1.35,near-.52]]);
    ball(glove,skin,x-.66,-1.35,near-.52,.84,.83,.83);
  }
  cord(glove,hide,1.27,[[5.02,.16,2.36],[1.65,1.39,3.32],[-.73,1.4,2.75]]);
  cord(glove,brass,.054,[[5,.96,3.6],[1.72,2.28,4.2],[-.62,2.29,3.72]]);
  cord(glove,skin,1.02,[[.1,1.51,2.95],[-2.47,.8,1.71],[-2.94,.39,.66]]);
  ball(glove,skin,-2.94,.39,.66,.96,.87,1.04);
  ball(glove,tip,-3.44,.69,1.1,.66,.26,.63).rotation.z=.96;
  shape(glove,new T.CylinderGeometry(4.32,5.33,23,24),cuff,18,0,.2).rotation.z=PI/2;
  shape(glove,new T.CylinderGeometry(5.32,6.08,31,24),mat(0x1e5e64),44.8,0,.2).rotation.z=PI/2;
  for(const x of [7.35,8.2,9.72]){
    shape(glove,new T.TorusGeometry(4.54,x===8.2?.47:.16,8,24),x===8.2?hide:gold,x,0,.16).rotation.y=PI/2;
  }
  kit.batch(glove);
  // The lake camera supplies a linear render before the common bloom pass.
  scene.background=shore.texture;
  // Keep the falling snow or rain beyond the shelter, behind the hand and cat.
  const fallCount=286;
  const drift=Float32Array.from({length:fallCount*3},()=>rnd());
  const drops=kit.paint(32,64,c=>{
    c.strokeStyle='rgba(213,245,255,.55)';c.lineWidth=2;
    c.beginPath();c.moveTo(12,0);c.lineTo(20,64);c.stroke();
  });
  // Rain and snow travel at different speeds. A sleet transition can show
  // both without swapping a live texture or teleporting the particles.
  function precipitation(snow){
    const cloud=new T.BufferGeometry();
    const flakes=new T.BufferAttribute(new Float32Array(drift.length),3);
    cloud.setAttribute('position',flakes);
    const fall=add(scene,new T.Points(cloud,new T.PointsMaterial({
      map:snow?kit.halo:drops,color:0xeaf8ff,size:snow?2.16:4.17,transparent:true,depthWrite:false
    })));
    fall.frustumCulled=false;
    return (t,amount)=>{
      fall.visible=amount>.001;
      if(!fall.visible)return;
      fall.material.opacity=.97*amount;
      for(let i=0;i<fallCount;i++){
        const k=i*3;
        const elapsed=(drift[k+1]+t*(snow ? .19 : 1.39))%1;
        flakes.setXYZ(i,drift[k]*252-126+7*elapsed+(snow?sin(i+t)*3:0),98-112*elapsed,-41-drift[k+2]*107);
      }
      flakes.needsUpdate=true;
    };
  }
  const raining=precipitation(false),snowing=precipitation(true);

  const flecks=Array.from({length:32},(_,i)=>{
    const spark=add(scene,kit.glow(i%2?0xffac48:0xffefa2,1),120*rnd()-60,rnd()*44,-36+rnd()*32);
    return {spark,x:spark.position.x,y:spark.position.y};
  });
  const mist=Array.from({length:18},(_,i)=>{
    const p=add(scene,kit.glow(0xfff3db,4,.09));
    const [x,y,z]=[[-41,8,9],[-33,9,26],[-7,3,24]][i%3];
    return {p,x,y,z};
  });
  const skylight=vec(),emberTint=vec(.57,.244,.063);
  const direct=[0xffe3c8,0xffeecf,0xffb26f,0xe4ecff].map(col),amber=col(0xffc472);
  const daylight=[.64,1,.24,.03];
  let day=0,climate,panorama=0,wide=0;
  function start(record,form,environment,timeline){
    kitty.setForm(form);
    calledAt=Number.isFinite(timeline?.calledAt)?timeline.calledAt:null;
    welcoming=false;
    restOnly=!record;
    dishShadow.visible=dishes.visible=food.visible=!restOnly;
    fire.start(record);
    const body=window.lakeSpecies?.[record?.species]?.body??record?.species;
    flesh.color.set([0xffac8b,0xff8b65,0xffdeab,0xffad78,0xffbe69][body]??0xffcc92);
    decorate(timeline?.decor);
    panorama=timeline?.panorama??0;weather(environment,timeline);
  }
  function weather(environment,timeline){
    shore.start(environment,Number.isFinite(timeline?.water-timeline?.since)?timeline:undefined);
    flora.start(environment);fire.weather(environment);
    climate=environment;
  }
  function lightScene(t,live){
    const {time,season,weather}=climate;
    const from=live?.from??time,to=live?.to??time,u=live?.amount??0;
    const mist=live?.mist??+(weather===1),cloud=live?.cloud??+(weather===4);
    const rain=live?.rain??+(weather===2),snow=live?.snow??+(weather===3);
    const shade=mist+rain+snow+.79*cloud;
    day=lerp(daylight[from],daylight[to],u)*(1-.24*shade);
    const warm=lerp(+(from===2),+(to===2),u);
    skylight.set(.12+.63*day+.22*warm,.13+.53*day+.065*warm,.158+.42*day);
    key.intensity=(.88+day*2.22+.42*warm)*(1-.26*shade);
    rimLight.intensity=2.5+day*.82;
    rimLight.color.set(0x98cafe).lerp(amber,warm);
    skyLight.intensity=.68+day*.91+.22*mist+.13*cloud;
    skyLight.color.set([0xffefec,0xdbeaff,0xffdac2,0xb9dbff][season]);
    key.color.copy(direct[from]).lerp(direct[to],u);
    snowing(t,snow);raining(t,rain);
  }
  function atmosphere(t,u){
    glow.intensity=1440+96*sin(9*t)+49*cos(15*t);
    wash.intensity=1360+81*sin(11*t);
    lights.forEach((s,i)=>s.material.opacity=.62-.38*day+.049*sin(i+t*8.1));
    flecks.forEach(({spark,x,y},i)=>{
      spark.position.setX(x+3*cos(i+t*.47));
      spark.position.y=(y+1.8*t)%46;
      spark.scale.setScalar(2.1+1.37*sin(t*1.83+i));
      spark.material.opacity=.17+.3*sin(t+i)**2;
    });
    mist.forEach(({p,x,y,z},i)=>{
      const a=(u*.43+.161*i)%1;
      const source=i%3===0?cup.position:i%3===1?rice.position:null;
      p.position.set((source?.x??x)+1.1*sin(i+5*a),y+10.7*a,(source?.z??z)+sin(i+2*a));
      p.material.opacity=restOnly&&i%3!==0?0:.093*sin(PI*a)*(i%3===2?smooth(u-6):1);
      p.scale.set(3+3*a,5+3*a,1);
    });
  }
  function answer(t){
    const d=t-calledAt;
    return calledAt===null?0:smooth(d/.86)*(1-smooth((d-3.5)/1.42));
  }
  // All motion is sampled from the two existing clocks. Holding a photo still
  // also holds the pose. Leave the head on its authored path for all three bites.
  function manner(m,t,u,swallow){
    const near=answer(t),d=t-calledAt;
    const idle=smooth((u-14.5)/1.7)*(1-near);
    const cycle=(t*(1-.064*kitty.form)+.53*kitty.coatId)%8.6;
    const waiting=1-smooth((u-7.77)/.37);
    const watch=max(waiting*bump(u,1.46,.88),waiting*bump(u,7.23,.35),idle*bump(cycle,2.2,1.07));
    const reply=near*bump(d,1.63,.86);
    const pleased=smooth((u-12.15)/.52)*bump(u,13.47,.51);
    const notice=watch+reply+pleased;
    switch(kitty.coatId){
      case 0: // The ginger kitten leans towards a familiar hand.
        m.bend+=.084*reply;
        m.dx+=.89*notice;
        m.roll-=.19*notice;
        m.blink=max(m.blink,.79*near*bump(d,1.83,.43));
        m.pat=max(m.pat||0,.81*near*bump(d,1.03,.29));
        m.wag+=.12*notice*cos(4.1*t)+.077*swallow;
        break;
      case 1: { // White: a long blink and a sleepy nod.
        const nod=.86*notice+.81*idle*bump(cycle,6.03,.96);
        m.pitch+=.14*nod;
        m.rise-=.72*nod;
        m.blink=max(m.blink,nod);
        m.flick+=.106*nod;
        m.open*=1-.49*near-.18*swallow;
        m.wag*=.57;
        break;
      }
      case 2: { // Black: track sparks upwards and prick the ears.
        const follow=watch+.58*reply+.46*pleased;
        m.yaw+=follow*(.14+.16*sin(2.31*t));
        m.pitch-=.34*follow;
        m.rise+=.57*follow;
        m.flick-=.112*follow+.104*swallow;
        m.roll+=.086*follow*cos(3.12*t);
        break;
      }
      case 3: { // Silver: study the sound from each side before settling.
        const tilt=watch-.67*idle*bump(cycle,4.21,.76)+reply-.64*near*bump(d,2.98,.47);
        m.roll-=.272*tilt+.13*pleased;
        m.yaw-=.09*tilt;
        m.flick+=.13*tilt+.085*swallow;
        m.open*=1-.66*near;
        break;
      }
      case 4: { // Calico: two soft taps on the cushion.
        const tap=x=>bump(x,0,.17)+.68*bump(x,.53,.15);
        const paw=max(waiting*tap(u-1.19),waiting*tap(u-6.92),smooth(u-12.15)*tap(u-13.32),idle*tap(cycle-1.88),near*tap(d-1.14));
        m.pat=max(m.pat||0,paw);
        m.pitch+=.164*watch+.089*paw;
        m.wag-=.14*paw+.12*swallow;
        m.flick+=.087*paw;
        break;
      }
      case 5: { // Tuxedo: look up and answer in two short chirps.
        const chirp=max(near*bump(d,1.68,.145),.64*bump(u,1.41,.17),.51*bump(u,13.74,.16));
        m.open=max(m.open,.72*chirp);
        m.pitch-=.126*notice;
        m.rise+=.41*notice+.41*chirp;
        m.flick+=.13*chirp;
        m.wag+=.176*notice*sin(4.73*t)+.139*swallow;
        break;
      }
    }
  }
  function feed(t,u,lightweight,serve,reward,calm){
    const watch=1-smooth((u-5.91)/1.23),cheer=bump(u,13.1,.37);
    const reach=smooth((u-8.14)/.96)-smooth((u-11.3)/.85);
    const aim=smooth((u-9.34)/.61)+smooth((u-10.24)/.61)-1;
    let pitch=0,swallow=0,chew=0,close=0;
    for(let i=0;i<3;i++){
      const s=u-(9.22+i*.91),bite=bites[i];
      const size=serve*(1-smooth((s-.028)/.16));
      bite.visible=size>.002;bite.scale.setScalar(size);
      biteShadows[i].material.opacity=.49*size;
      pitch+=bump(s,0,.163);swallow+=bump(s,.32,.181);
      chew+=bump(s,.21,.23)*(.57+.43*cos(30*s));close+=bump(s,.08,.21);
    }
    const lick=bump(u,12.3,.097)+bump(u,12.66,.094);
    const sleepy=bump((u+1.48)%5.13,4.2,.18);
    const meal={
      bend:reach*(.847+.166*pitch-.093*swallow),
      dx:2.38*aim*reach,
      rise:-(2.64+kitty.form*.42)*pitch+.54*cheer+.24*sin(2.9*t)+chew*.39,
      yaw:.68*watch+.14*aim*reach+.055*sin(t*2.03)-.12*smooth(u-12),
      pitch:-.19+.032*sin(t*2)+reach*(.864+.166*pitch-.078*chew)+.36*watch+.27*bump(u,7.82,.34)-.17*cheer,
      roll:.068*cos(1.8*t)+.21*bump(u,1.54,.59)-.19*bump(u,12.7,.44),
      blink:smooth(.94*close+.17*reach+1.42*cheer+1.12*sleepy),
      open:1.02*chew+.41*cheer+.79*lick,
      lick,flick:.09*swallow+.12*bump(u,12.94,.29),
      wag:.058*cos(4.2*t)+.24*cheer
    };
    if(u>14.5&&(restOnly||furnished||calledAt!==null)){
      const d=t-calledAt,near=answer(t),idle=smooth((u-14.5)/2.3)*(1-near);
      const doze=idle*bump(t%13.8,8.6,1.88);
      meal.yaw+=idle*(.27+.42*sin(t*.55))-.12*near;
      meal.pitch+=.31*doze+.12*idle*cos(t*.73)-near*.077;
      meal.blink=max(meal.blink,doze,near*bump(d,2.4,.61));
      meal.roll+=.27*near*sin(1.2*d)+.15*doze;
      meal.flick+=.18*near*sin(d*8.3)+idle*.11*bump(t%6,2.2,.26);
      meal.open+=near*.69*bump(d,1.17,.21);
      meal.wag+=near*.19*cos(3.8*d);
    }
    if(welcoming){
      const tick=t%8.4,pat=bump(tick,1.24,.29)+.86*bump(tick,1.94,.27);
      const look=smooth(tick/.73)*(1-smooth((tick-2.4)/.91));
      meal.yaw=-.24+.54*look+.04*sin(t*1.67);
      meal.pitch=-.29+.49*look-.07*sin(t*2);
      meal.roll=.16*cos(t*1.59)+.11*pat;
      meal.bend=.08*look;meal.pat=pat;meal.rise+=.33*pat;
      meal.blink=max(sleepy,bump(tick,4.58,.54));
      meal.flick=.14*bump(tick,3.26,.21);
      meal.open=.66*bump(tick,3.58,.21);
    }
    manner(meal,t,u,swallow);
    if(reward&&u>=14.5&&u<17.25&&reward.after.level>reward.before.level){
      catMealManner(kitty,meal,u-14.5+4.6,true,reward.learned.at(-1),calm);
    }
    kitty.update(t,lightweight?1:2,{yaw:0,lift:0,meal});
  }
  const eye=vec(),aim=vec(),mouthAngle=new T.Quaternion();
  function compose(t,u,aspect,frame){
    const maturity=kitty.form/2;
    const push=smooth((u-.18)/5.54),turn=smooth((u-5.94)/1.71);
    const bow=smooth((u-8.08)/1.18),rest=smooth((u-11.16)/1.74);
    const up=rest*maturity;
    const tall=maturity*(1-bow);
    // One continuous move from the glowing coals to the two plates.
    eye.set(lerp(8,31,push),lerp(36+8*tall,30,push),lerp(94+16*tall,54,push));
    aim.set(lerp(3,18.9,push),lerp(18.4+6.27*tall,15,push),0);
    eye.lerp(vec(-4-6*bow-3*rest,44-5*bow-7*rest+8*up+8*tall,101-19*bow-5*rest+14*up+17*tall),turn);
    aim.lerp(vec(-14.2-2.5*bow-5*rest,17.1-7.2*bow+8.5*rest+6.7*up+5.1*tall,5+4*bow-13*rest),turn);
    // Let the whole shore breathe at the beginning and after the meal.
    // The wide lens can also stay on throughout the meal.
    wide=panorama+(1-panorama)*(.42*(1-push)+.60*smooth((u-14.7)/2.3));
    eye.lerp(vec(4,35+5*maturity,125+18*maturity),wide);
    aim.lerp(vec(1,37+4*maturity,1),wide);
    let width=lerp(lerp(lerp(83,41,push),49-8*rest+6*up,turn),99,wide);
    // Photo lenses sit at different points around the meal. Keep the two
    // dishes in the composition when the cat leans forward for a bite.
    const eating=bow*(1-rest);
    let lift=.078*(1-.65*bow);
    if(!frame||frame.lens==='now'){
      const lounge=(furnished||restOnly)?smooth((u-14.5)/2.75)*(1-panorama):0;
      eye.lerp(vec(0,45+4*maturity,132+9*maturity),lounge);
      aim.lerp(vec(0,19+4*maturity,0),lounge);
      width=lerp(width,122,lounge);
      const near=answer(t);
      eye.lerp(vec(-10,32+8*maturity,77+14*maturity),near);
      aim.lerp(vec(-21,19+6*maturity,-3),near);
      width=lerp(width,53+7*maturity,near);
    }
    if(welcoming){
      const a=smooth(t/2.96);
      eye.set(-4,39+7*maturity-7*a,116+10*maturity-28*a);
      aim.set(-10-5*a,19+5*maturity,-2);
      width=92-28*a;wide=.35;
    }
    switch(frame?.lens){
      case 'arrange':
        wide=.56;
        eye.set(1,71,133);
        aim.set(0,15,2);
        width=140/(1-frame.right);lift=0;break;
      case 'wide':
        wide=1;
        eye.set(4,35+5*maturity,125+18*maturity);
        aim.set(1,37+4*maturity,1);
        width=99;lift=.078;break;
      case 'pair':
        wide=.33;
        eye.set(7,38+8*up+6*tall+5*eating,102+15*maturity);
        aim.set(-2,19+6.4*maturity-4.5*eating,1+6*eating);
        width=89;lift=.064;break;
      case 'cat':
        wide=.08;
        eye.set(-10,30+7*maturity+9*eating,73+15*maturity);
        aim.set(-22,21.4+5.6*maturity-10.6*eating,-4+11*eating);
        width=41+8*maturity;lift=.025;break;
      case 'fire':
        wide=.03;
        eye.set(25,27,45);
        aim.set(19,13,0);
        width=48;lift=.035;break;
    }
    const minDistance=width/(2*Math.tan(camera.fov*PI/360)*aspect);
    eye.sub(aim).setLength(max(eye.length()/(1-(frame?.bottom||0)),minDistance)).add(aim);
    eye.x+=.82*cos(t*.65);eye.y+=.36*sin(t*.92);
    camera.position.copy(eye);camera.lookAt(aim);
    // Frame the water above the meal on tall phones. The extra planks
    // extend below the near edge of even the narrowest field of view.
    camera.rotateX(lift*smooth((.84-aspect)/.39));
    // The chopsticks must not change course when aiming a paused photograph.
    mouthAngle.copy(camera.quaternion);
    camera.zoom=frame?.zoom??1;
    if(frame?.x||frame?.y){
      const span=.38*Math.tan(camera.fov*PI/360);
      camera.rotation.reorder('YXZ');
      camera.rotation.y-=Math.atan((frame.x??0)*span*min(2,aspect)/cos(camera.rotation.x));
      camera.rotation.x+=Math.atan((frame.y??0)*span);
    }
    if(frame?.lens==='arrange'){
      camera.setViewOffset(aspect,1,aspect*frame.right*.5,frame.bottom*.5,aspect,1);
    }else if(camera.view?.enabled)camera.clearViewOffset();
    camera.aspect=aspect;camera.updateProjectionMatrix();
  }
  function dine(u,serve){
    for(const piece of morsels){
      piece.visible=serve>.001;piece.scale.setScalar(serve*1.13);
    }
    const approach=smooth((u-7.65)/.81),lift=smooth((u-8.74)/1.44),leave=smooth((u-10.37)/1.27);
    grillShade.material.opacity=.75*serve;
    pickupShade.material.opacity=.6*serve*(1-smooth((u-8.74)/.23));
    const close=smooth((u-8.4)/.31)-smooth((u-10.19)/.33);
    const home=vec(-4.8,2.54,26.8);
    const lips=vec(1.84+1.1*smooth(.95-camera.aspect),-4.74,-8.2).applyQuaternion(mouthAngle).add(eye);
    const at=home.clone().lerp(lips,lift);
    at.y+=5.72*sin(PI*lift);
    at.x+=2.3*sin(PI*lift);
    mouthful.position.copy(at);mouthful.rotation.set(lift*.32,.33-lift*.77,-lift*.31);
    mouthful.visible=serve>.002&&u<10.2;
    mouthful.scale.setScalar(serve*1.14);
    handle.visible=u>7.65&&u<11.64;
    handle.position.copy(at);
    handle.position.addScaledVector(vec(36,21,27),1-approach);
    handle.position.addScaledVector(vec(33,-7,-22),leave);
    handle.rotation.set(0,-.53+.31*lift,.63-.53*lift-.14*leave,'YXZ');
    pinch.rotation.x=-.55;
    for(let i=0;i<2;i++){
      const sign=i*2-1,spread=2.35-1.03*close;
      sticks[i].position.z=sign*spread;
      sticks[i].rotation.y=sign*(spread-.78)/17;
    }
  }
  function draw(t,dt,aspect,lightweight,elapsed,scenic,frame=null,reward=null,calm=false){
    const cook=sat((elapsed-.3)/5.5),serve=smooth(elapsed-6.1);
    panorama+=((scenic?1:0)-panorama)*(1-exp(-4.5*dt));
    compose(t,elapsed,aspect,frame);
    const live=window.lakeSkyBlend();
    lightScene(t,live);
    flora.update(t,lightweight,live);
    decor.update(t,1-day);
    atmosphere(t,elapsed);
    // Use the actual light on the spit for the cornea and guard hairs too.
    const intensity=fire.update(t,cook,serve,lightweight,live,shore.wind(live));
    kitty.light.copy(skylight).addScaledVector(emberTint,intensity/1770);
    kitty.firelight(t,intensity,fire.light.getWorldPosition(flamePosition));
    feed(t,elapsed,lightweight,serve,reward,calm);
    dine(elapsed,serve);
    const cooking=smooth((elapsed-1.1)/2.4)*(1-smooth((elapsed-5.9)/1.8));
    const focus={wide:0,pair:.15,cat:.85,fire:1}[frame?.lens]??cooking;
    camera.updateMatrixWorld();
    flamePosition.project(camera);
    shore.draw(aspect,wide,focus,eye,aim,frame,undefined,flamePosition.x,intensity);
    post.interior(scene,camera,calm?null:fire);
  }
  function end(){decorate(null);shore.end();}
  return {start,weather,draw,decorate,end,setForm:kitty.setForm,
    welcome(){welcoming=true;},
    callCat(t){if(welcoming&&t!==null)t-=1;welcoming=false;if(t===null||!answer(t))calledAt=t;},
    // Keep the current seat and animation phase if a meal transaction fails.
    snapshot:()=>({panorama,calledAt,decor:decor.snapshot(),...shore.snapshot()})};
};
