'use strict';
// AM受信機。船首の舫い綱をまたぐ小さな台に載せ、目盛りを船内に向ける。
window.createBoatRadio = function createBoatRadio(skiff,kit) {
  const T=THREE, vec=(...p)=>new T.Vector3(...p);
  const radio=new T.Group();
  radio.name='水鏡放送 AM 1350';
  radio.position.set(.047,.484,-1.067);
  radio.rotation.set(-.163,-.054,0,'YXZ');
  radio.scale.setScalar(.001); // 以下は mm
  skiff.root.add(radio);

  const finish=(color,metalness=0,roughness=.63)=>new T.MeshStandardMaterial({color,metalness,roughness});
  const walnut=kit.wood(0xb66a39),brass=finish(0xffc873,.43,.32),bronze=finish(0xa35f28,.43);
  const enamel=finish(0x164545),rubber=finish(0x241c1b),leather=finish(0x7a3520);
  function part(geometry,material,x,y,z){
    const mesh=new T.Mesh(geometry,material);
    mesh.position.set(x,y,z);radio.add(mesh);return mesh;
  }
  function panel(material,x,y,z,w,h,d,r,bevel=1) {
    const a=w/2-r,b=h/2-r,s=new T.Shape();
    s.absarc(a,b,r,0,Math.PI/2);
    s.absarc(-a,b,r,Math.PI/2,Math.PI);
    s.absarc(-a,-b,r,Math.PI,Math.PI*1.5);
    s.absarc(a,-b,r,Math.PI*1.5,Math.PI*2);
    const g=new T.ExtrudeGeometry(s,{depth:d,curveSegments:2,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1});
    if(material===walnut){
      const {uv,position:p}=g.attributes;
      for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)+p.getZ(i)*.25)/660,(p.getY(i)+p.getZ(i))/420);
    }
    return part(g,material,x,y,z-d/2);
  }
  function disc(m,x,y,z,r,d){
    part(new T.CylinderGeometry(r,r,d,r>50?40:r>10?20:12),m,x,y,z).rotation.x=Math.PI/2;
  }
  function bar(m,a,b,r){
    const axis=b.clone().sub(a);
    const post=part(new T.CylinderGeometry(r,r,axis.length(),8),m,...a.clone().lerp(b,.5).toArray());
    post.quaternion.setFromUnitVectors(vec(0,1,0),axis.normalize());
  }
  for(const x of [-98,107]){
    panel(rubber,x,-11,0,25,24,68,3);
    panel(walnut,x,-41,0,32,36,76,4).rotation.x=.163;
  }
  panel(walnut,0,80,0,276,148,86,16,5);
  panel(bronze,0,80,48,271,144,3,16);
  panel(brass,0,80,51,266,139,2,14);
  panel(enamel,0,80,54,258,131,2,11);
  for(const x of [-118,118])for(const y of [25,135])disc(brass,x,y,57,2.4,2);

  // 小さな編み目や文字を面に焼き込み、格子一つずつの描画を避ける。
  const cloth=kit.paint(384,384,(c,w,h)=>{
    c.fillStyle='#674329';c.fillRect(0,0,w,h);
    const rnd=kit.rng(1350);
    for(let j=0;j<h;j+=12)for(let i=0;i<w;i+=12){
      c.fillStyle=rnd()>.44?'#d1a467':'#bc8958';c.fillRect(i,j,7,12);
      c.fillStyle='#f9dc9c';c.fillRect(i,j+1,12,4);
      c.fillStyle='#e6c588';c.fillRect(i+1,j,2,11);
    }
    const g=c.createRadialGradient(192,192,50,192,192,192);
    g.addColorStop(0,'#35190760');g.addColorStop(.81,'#35190728');g.addColorStop(1,'#351907ba');
    c.fillStyle=g;c.fillRect(0,0,w,h);
  });
  disc(brass,-64,80,58,59,5);
  disc(rubber,-64,80,61,56,2);
  part(new T.CircleGeometry(54,32),new T.MeshStandardMaterial({map:cloth,roughness:.96}),-64,80,63);
  for(const offset of [-15,0,15]){
    const w=offset?104:108;
    panel(brass,-64,80+offset,65,w,2,2,1,.5);
  }
  disc(bronze,-64,80,67,14,3);
  disc(brass,-64,80,69,11,2);
  disc(enamel,-64,80,71,7,2);

  const dial=kit.paint(512,192,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#8b5427');g.addColorStop(.22,'#f4c675');g.addColorStop(.72,'#fff3c3');g.addColorStop(1,'#d39149');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    c.fillStyle='#421c0c';
    for(let i=0;i<=40;i++)c.fillRect(16+12*i,20,i%5?3:6,i%5?21:42);
    c.font='bold 60px Georgia';c.fillText('AM',23,154);
    c.font='bold 100px Georgia';c.fillText('1350',145,155);
    c.font='bold 39px Georgia';c.fillText('kHz',398,155);
    c.fillStyle='#b73011';c.fillRect(378,0,10,h);
  });
  const scale=finish(0xffffff,0,.37);
  scale.map=scale.emissiveMap=dial;scale.emissive.set(0xffad42);
  panel(brass,61,105,59,112,46,5,6);
  panel(rubber,61,105,63,107,41,2,4);
  part(new T.PlaneGeometry(104,39),scale,61,105,66);
  for(const x of [28,94]){
    disc(rubber,x,47,60,23,7);
    disc(brass,x,47,66,21,8);
    disc(bronze,x,47,71,17,3);
    disc(rubber,x,47,76,15,9);
    disc(brass,x,47,81,11,2);
    disc(enamel,x,47,83,8,2);
    bar(brass,vec(x,47,85),vec(x+(x<60?-5:5),54,85),1.35);
  }
  disc(brass,61,49,60,7,5);
  const lamp=finish(0xd35c18);
  lamp.emissive.set(0xff7d10);
  disc(lamp,61,49,64,5,4);

  // 革の持ち手と留め金。アンテナは釣り糸から離して短く畳む。
  for(const x of [-85,85]){
    panel(bronze,x,161,0,34,5,28,2);
    panel(brass,x,169,0,24,13,21,3);
    disc(bronze,x,170,13,4,3);
  }
  panel(leather,0,179,0,179,11,20,5,2);
  panel(bronze,0,180,12,160,1,1,.5,.3);
  const base=vec(-113,157,-24),joint=vec(-128,209,-24),tip=vec(-142,258,-24);
  bar(bronze,base,joint,4);
  bar(brass,joint,tip,2.5);
  part(new T.SphereGeometry(5,10,6),brass,...tip.toArray());
  kit.batch(radio);

  function setPower(on){
    scale.emissiveIntensity=on?1.38:0;
    lamp.emissiveIntensity=on?4:0;
  }
  setPower(false);

  // 湖では正射影と透視投影を補間するので、両クリップ面を逆投影して判定。
  const box=new T.Box3(vec(-148,-4,-54),vec(148,185,85));
  function hit(camera,x,y){
    if(!skiff.root.visible||!radio.visible)return false;
    const at=z=>radio.worldToLocal(vec(x,y,z).unproject(camera));
    const from=at(-1),to=at(1);
    return new T.Ray(from,to.sub(from).normalize()).intersectsBox(box);
  }
  return {setPower,hit};
};
