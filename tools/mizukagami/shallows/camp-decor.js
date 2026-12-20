'use strict';
// The deck uses centimetres. Fit the portable furniture between the bowls
// and the rail and keep the three seat surfaces level with the cat's paws.
window.createCampDecor=function(kit,scene,seat,pad,shadow){
  const T=THREE,{PI,sin,cos,pow,sign,abs}=Math,tau=2*PI;
  const furniture=createRestFurniture(kit),cache=new Map();
  const seats=['rug','cushion','basket'];
  // Scale, width and depth of contact shadow for each portable piece.
  const props={tea:[32,17,16],flowers:[39,15,13],book:[37,19,13],
    yarn:[60,14,13],lamp:[36,13,13],shell:[1,16,11]};
  // Left / right in the foreground, then left / right along the rail.
  const spots=[[-44.5,27,.36],[27,32,-.29],[-47.5,-7,.52],[51,6,-.55]];
  const group=()=>new T.Group();
  function mesh(parent,geometry,material,x=0,y=0,z=0){
    const o=new T.Mesh(geometry,material);parent.add(o);
    o.position.set(x,y,z);return o;
  }
  const brass=new T.MeshStandardMaterial({color:0xffcd74,metalness:.42,roughness:.3});
  function trim(parent,material,pts,radius,closed=true){
    const curve=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)),closed);
    mesh(parent,new T.TubeGeometry(curve,pts.length*2,radius,6,closed),material);
  }
  // Seigaiha cotton with nested waves, a dark selvedge, and gold thread.
  function cushion(){
    const root=group(),rnd=kit.rng(6703);
    const cloth=kit.paint(768,640,(c,w,h)=>{
      c.fillStyle='#125265';c.fillRect(0,0,w,h);
      for(let j=0;j<22;j++)for(let i=0;i<10;i++){
        const x=i*90+(j%2)*45,y=j*34;
        c.beginPath();c.arc(x,y,45,PI,tau);c.fillStyle=j%2?'#127281':'#09556e';c.fill();
        for(let k=1;k<=5;k++){
          c.beginPath();c.arc(x,y,k*8.7,PI,tau);c.lineWidth=k===5?3.6:2.3;
          c.strokeStyle=k===5?'#efd894':'#83d9ca';c.stroke();
        }
      }
      function border(d,width,color){
        c.strokeStyle=color;c.lineWidth=width;c.strokeRect(d,d,w-2*d,h-2*d);
      }
      border(23,46,'#122443');border(12,5,'#ecb06a');border(41,3,'#fbedb9');
      border(53,3,'#fcea9a');c.setLineDash([7,6]);border(29,3,'#f8b776');
      for(let i=0;i<w;i+=3){
        c.fillStyle='#0125394f';c.fillRect(i,0,1,h);
        c.fillStyle='#ffffff26';c.fillRect(0,i,w,1);
      }
      for(let i=0;i<14500;i++){
        c.fillStyle=i%2?'#00204535':'#fff7b629';
        c.fillRect(rnd()*w,rnd()*h,1+rnd()*6,1.2);
      }
    });
    const geo=new T.SphereGeometry(1,80,36),pos=geo.attributes.position;
    const round=v=>sign(v)*pow(abs(v),.32);
    for(let i=0;i<pos.count;i++){
      const a=round(pos.getX(i)),b=round(pos.getZ(i)),v=pos.getY(i);
      const pleat=.14*(sin(27*a+3*b)*b**8+cos(31*b+6*a)*a**8);
      const lift=sign(v)*pow(abs(v),.48)*(1.39+.29*(a*a+b*b));
      pos.setXYZ(i,15.2*a,1.47+pleat+lift,13.7*b);
      geo.attributes.uv.setXY(i,.5+.495*a,.5-.495*b);
    }
    geo.computeVertexNormals();
    mesh(root,geo,new T.MeshStandardMaterial({map:cloth,bumpMap:cloth,bumpScale:.018,roughness:.93}));
    trim(root,brass,Array.from({length:96},(_,i)=>{
      const a=round(cos(tau*i/96)),b=round(sin(tau*i/96));
      return [15.26*a,1.47+.14*(sin(27*a+3*b)*b**8+cos(31*b+6*a)*a**8),13.76*b];
    }),.14);
    const silk=new T.MeshStandardMaterial({color:0xe64424,roughness:.7});
    for(const a of [-1,1])for(const b of [-1,1]){
      mesh(root,new T.SphereGeometry(.45,12,8),brass,13.68*a,1.51,12.14*b);
      for(let j=-3;j<=3;j++)trim(root,j%2?silk:brass,[
        [13.72*a,1.53,12.18*b],[14.45*a,1.08,12.6*b],[a*(15.3+j*.18),.24,b*(13.6-j*.16)]
      ],.13,false);
    }
    return {root:kit.batch(root)};
  }
  // Two fluted valves, enamel foot and a pearlescent bead. Model the
  // corrugations on the valves so that the fire catches the raised ribs.
  function shell(){
    const root=group();
    const jade=new T.MeshStandardMaterial({color:0x155464,roughness:.29});
    for(const [y,r,h,m] of [[.31,4.98,.62,jade],[.22,5.08,.14,brass],[.72,4.75,.22,brass]]){
      mesh(root,new T.CylinderGeometry(r,r,h,48),m,0,y).scale.z=.74;
    }
    const nacre=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.25,metalness:.16});
    for(const lid of [false,true]){
      const geo=new T.PlaneGeometry(1,1,96,20),pos=geo.attributes.position,colors=[],rim=[];
      for(let i=0;i<pos.count;i++){
        const a=(i%97/96-.5)*2.57,v=Math.floor(i/97)/20;
        const rib=.5+.5*cos(36.68*a);
        const r=.32+v*(7.1-1.43*a*a+.25*rib),s=sin(a),q=cos(a);
        const bend=(1.39*sin(PI*v)-1.05*v*s*s+(.57*rib-.48)*v)*(lid?1:-1);
        const d=r*q;
        const point=[1.23*r*s,2.32+(lid?.968*d+.25*bend:bend),-3.07+(lid?.25*d-.968*bend:d)];
        pos.setXYZ(i,...point);
        if(v===1)rim.push(point);
        const glow=.62+.38*rib;
        colors.push((.44+.56*v)*glow,(.85-.42*v**5)*glow,(1.06-.48*v**3)*glow);
      }
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
      mesh(root,geo,nacre);trim(root,brass,rim,.078,false);
    }
    const pearl=new T.MeshStandardMaterial({color:0x91c6de,roughness:.18,metalness:.37,emissive:0x2e9ed5});
    mesh(root,new T.SphereGeometry(1.82,32,24),pearl,0,2.97,1.55);
    kit.batch(root);
    const light=kit.glow(0x67e7ff,12);
    light.position.set(.1,3.66,3.81);root.add(light);
    return {root,update(t,night){
      const pulse=.5+.5*cos(1.75*t);
      light.material.opacity=.12+.23*pulse+.13*night;
      pearl.emissiveIntensity=.42+.25*pulse+.32*night;
    }};
  }
  // Reuse the same assembly when the player moves it or changes grounds.
  function piece(id){
    if(cache.has(id))return cache.get(id);
    const model=id==='shell'?shell():id==='cushion'?cushion():furniture.make(id);
    const mount=group(),object=model.root;
    mount.add(object);
    if(seats.includes(id)){
      seat.add(mount);
      if(id==='rug')object.scale.set(24,61,32);
      if(id==='basket')object.scale.set(47,25,52);
      object.position.z=id==='rug'?-1.4:-.37;
      shadow(mount,0,1,29,26,2.99).material.opacity=.61;
    }else{
      scene.add(mount);
      const [scale,w,d]=props[id];
      object.scale.setScalar(scale);
      shadow(mount,0,0,w,d);
    }
    const entry={mount,update:model.update};
    cache.set(id,entry);return entry;
  }
  let layout=null;
  function snapshot(){
    return layout&&{seat:layout.seat,slots:[...layout.slots]};
  }
  function place(next){
    for(const {mount} of cache.values())mount.visible=false;
    layout=null;pad.visible=true;
    if(!seats.includes(next?.seat))return null;
    pad.visible=false;
    piece(next.seat).mount.visible=true;
    const ids=Array.isArray(next.slots)?next.slots:[];
    const slots=spots.map(([x,z,angle],index)=>{
      const id=ids[index];
      if(typeof id!=='string'||!Object.hasOwn(props,id)||ids.indexOf(id)!==index)return null;
      const {mount}=piece(id);mount.visible=true;
      mount.position.set(x,0,z);mount.rotation.y=angle;
      return id;
    });
    layout={seat:next.seat,slots};return snapshot();
  }
  function update(t,night){
    if(layout)for(const {mount,update} of cache.values())if(mount.visible)update?.(t,night);
  }
  return {place,update,snapshot};
};
