// The cottage's personal effects, in metres. Local -Z faces the room.
// Reuse each material across the room and bake the static pieces once.
'use strict';
window.createFurnishings=function(scene,kit){
  const T=THREE,{sin,cos,PI,sqrt,pow,abs,sign}=Math,tau=PI*2;
  const rnd=kit.rng(58311),pick=a=>a[Math.floor(a.length*rnd())];
  const root=new T.Group(),fixed=new T.Group(),boxes=[],glows=[],steam=[];
  root.name='小屋の調度品';scene.add(root);root.add(fixed);
  const cube=new T.BoxGeometry(),orb=new T.SphereGeometry(1,12,8),bud=new T.IcosahedronGeometry(1),round=new Map(),colors=new Map();
  const axis=new T.Vector3(0,1,0);
  const oak=kit.wood(0xc5874c),nut=kit.wood(0x774229),edge=kit.wood(0x4b2c24),cedar=kit.wood(0xa25e30);
  const bronze=0x594134,black=0x292127,teal=0x217473,rust=0x992e1f,bone=0xffebbb;
  const gold=new T.MeshStandardMaterial({color:0xffca6c,roughness:.36,metalness:.42});
  const lamp=new T.MeshStandardMaterial({color:0xffde88,emissive:0xffa338,emissiveIntensity:1.75});
  const paper=0xf3daa6;
  function node(parent,x,y,z,yaw=0){
    const group=new T.Group();parent.add(group);group.position.set(x,y,z);group.rotation.y=yaw;return group;
  }
  function furniture(x,z,w,d,angle=0){
    const [a,b]=angle?[d/2,w/2]:[w/2,d/2];
    boxes.push([x-a,x+a,z-b,z+b]);
    return node(fixed,x,0,z,angle);
  }
  function mesh(g,geo,m,x,y,z,sx=1,sy=1,sz=1){
    if(!m.isMaterial){
      if(!colors.has(m))colors.set(m,new T.MeshStandardMaterial({color:m,roughness:.72}));
      m=colors.get(m);
    }
    const p=new T.Mesh(geo,m);g.add(p);p.position.set(x,y,z);p.scale.set(sx,sy,sz);return p;
  }
  const box=(g,...args)=>mesh(g,cube,...args);
  const oval=(g,...args)=>mesh(g,orb,...args);
  function cyl(g,m,x,y,z,r,h,n=14){
    if(!round.has(n))round.set(n,new T.CylinderGeometry(1,1,1,n));
    return mesh(g,round.get(n),m,x,y,z,r,h,r);
  }
  function rod(g,m,a,b,r,n=7){
    const v=new T.Vector3(...b).sub(new T.Vector3(...a));
    const o=cyl(g,m,a[0]+v.x*.5,a[1]+v.y*.5,a[2]+v.z*.5,r,v.length(),n);
    o.quaternion.setFromUnitVectors(axis,v.normalize());return o;
  }
  function ring(g,m,x,y,z,r,d,flat=false,n=20){
    const o=mesh(g,new T.TorusGeometry(r,d,6,n),m,x,y,z);if(flat)o.rotation.x=PI/2;
    return o;
  }
  function pull(g,x,y,z){
    box(g,bronze,x,y,z,.087,.078,.02).rotation.z=PI/4;
    oval(g,gold,x,y,z-.019,.022,.023,.023);
    ring(g,gold,x,y-.033,z-.028,.038,.007);
  }
  function lantern(g,x,y,z,s=1){
    const p=node(g,x,y,z);p.scale.setScalar(s);
    for(const [h,r,d,m] of [[.028,.148,.056,bronze],[.066,.14,.022,gold],[.087,.126,.024,black],[.245,.114,.306,lamp],[.408,.124,.024,bronze],[.435,.149,.03,gold],[.508,.05,.027,bronze]]){
      cyl(p,m,0,h,0,r,d,8);
    }
    mesh(p,new T.CylinderGeometry(.036,.154,.067,8),black,0,.478,0);
    ring(p,bronze,0,.571,0,.078,.009);
    for(let i=0;i<8;i++){
      const a=i*PI/4,b=a+PI/4;
      cyl(p,bronze,sin(a)*.118,.248,cos(a)*.118,.009,.31,6);
      for(const h of [.098,.399])rod(p,bronze,[sin(a)*.118,h,cos(a)*.118],[sin(b)*.118,.25,cos(b)*.118],.0034,4);
    }
    const light=kit.glow(0xffab48,1.31,.4);p.add(light);light.position.set(0,.26,-.118);glows.push(light);
  }
  function vase(g,x,y,z,r,h,m,flowers=false){
    const p=node(g,x,y,z);
    const profile=[[.1,0],[.66,0],[.72,.058],[.72,.13],[.93,.27],[1,.53],[.96,.66],[.81,.75],[.55,.83],[.52,.955],[.61,.97],[.61,1],[.4,1],[.38,.85]];
    mesh(p,new T.LatheGeometry(profile.map(([a,b])=>new T.Vector2(a*r,b*h)),16),m,0,0,0);
    cyl(p,black,0,.847*h,0,.39*r,.009);
    for(const [f,v,c] of [[.13,.735,gold],[.4,.97,bone],[.485,1,bone],[.99,.61,gold]])ring(p,c,0,f*h,0,v*r,.006,true,16);
    if(!flowers)return;
    const petals=[0xea7e52,0xffb860,0xffedd0,0xeba7a8,0xece2f1];
    for(let i=0;i<12;i++){
      const a=2.4*i,u=i/11,d=(.18+u)*r*1.33;
      const tip=[cos(a)*d,(1.71-u*.42+rnd()*.24)*h,sin(a)*d],petal=pick(petals);
      rod(p,0x668038,[0,.89*h,0],tip,.0045,4);
      for(let j=0;j<2;j++){
        const v=a+PI*j/2;
        const leaf=mesh(p,bud,pick([0x517944,0x8eae4c,0x335d45]),.58*tip[0]+.058*cos(v),h*(1.19+.084*j),.58*tip[2]+.058*sin(v),.092,.014,.032);
        leaf.rotation.order='YXZ';leaf.rotation.set(.05,-v,.61-j*.25);
      }
      for(let j=0;j<5;j++){
        const b=j*tau/5;
        mesh(p,bud,petal,tip[0]+.023*cos(b),tip[1]+.018*sin(b),tip[2]+.016*sin(b),.021,.019,.021);
      }
      mesh(p,bud,0xffc134,tip[0],tip[1]+.01,tip[2]-.017,.016,.016,.016);
    }
  }
  function books(g,x,y,z,n){
    for(let i=0;i<n;i++){
      const w=.048+rnd()*.038,h=.196+rnd()*.119;
      const m=pick([0x98372b,0x245163,0x846038,0x25635f,0x673246,0xbd733a]);
      const p=node(g,x+w/2,y,z+rnd()*.02);
      if(i===n-1)p.rotation.z=-.28;
      box(p,m,0,h*.5,0,w,h,.201);
      box(p,paper,0,h*.5+.003,.01,w-.012,h-.008,.184);
      for(const f of [.1,.78,.867])box(p,gold,0,h*f,-.103,w,.006,.006);
      box(p,bone,0,h*.56,-.103,w*.65,.044,.005);
      x+=w+.003;
    }
  }
  // A stepped cupboard with sunken drawer panels and a miniature clock.
  const shelf=furniture(3.025,2.5,1.51,.8);
  for(const s of [-1,1]){
    for(const z of [-.248,.248])box(shelf,edge,s*.59,.08,z,.131,.16,.125);
    box(shelf,nut,s*.655,1.207,.043,.08,2.09,.55);
    box(shelf,oak,s*.657,1.187,-.252,.092,2.07,.05);
  }
  for(let i=-4;i<=4;i++)box(shelf,i%2?nut:cedar,i*.14,1.173,.332,.138,2.11,.045);
  for(const [h,w,d,m] of [[.163,1.45,.689,nut],[.192,1.45,.691,oak],[.708,1.425,.733,cedar],[.755,1.478,.766,oak],[1.142,1.355,.543,cedar],[1.563,1.355,.543,oak],[1.964,1.355,.543,cedar],[2.262,1.43,.641,nut],[2.31,1.485,.69,oak],[2.351,1.51,.725,nut]]){
    box(shelf,m,0,h,0,w,.043,d);
  }
  for(const sx of [-.327,.327])for(const y of [.33,.568]){
    box(shelf,edge,sx,y,-.039,.65,.225,.53);
    box(shelf,cedar,sx,y,-.321,.608,.194,.036);
    box(shelf,oak,sx,y,-.344,.546,.151,.011);
    pull(shelf,sx,y,-.355);
  }
  books(shelf,-.59,.778,-.117,6);
  vase(shelf,.312,.778,-.053,.136,.289,teal);
  vase(shelf,.076,.778,-.147,.08,.19,rust);
  for(let i=0;i<4;i++){
    const p=node(shelf,-.36,1.166+i*.068,-.076,rnd()*.22-.11);
    box(p,[0x953528,0xa57e47,0x2e6262,0x8a4331][i],0,.033,0,.335,.066,.26);
    box(p,paper,0,.033,-.01,.309,.047,.257);
  }
  lantern(shelf,.406,1.165,-.071,.56);
  books(shelf,-.042,1.585,-.073,8);
  vase(shelf,-.462,1.585,-.055,.092,.19,0x286464,true);
  const clock=node(shelf,.03,2.11,-.098);
  clock.scale.setScalar(.82);
  cyl(clock,nut,0,0,0,.16,.16,28).rotation.x=PI/2;
  cyl(clock,bone,0,0,-.084,.136,.01,28).rotation.x=PI/2;
  ring(clock,gold,0,0,-.097,.136,.013);
  for(let i=0;i<12;i++)box(clock,black,.11*sin(i*PI/6),.11*cos(i*PI/6),-.096,.005,i%3?.015:.026,.006).rotation.z=-i*PI/6;
  rod(clock,black,[0,0,-.1],[.05,.036,-.1],.007);
  rod(clock,black,[0,0,-.1],[-.044,.085,-.1],.005);
  oval(clock,gold,0,0,-.106,.012,.012,.012);
  for(const i of [-1,1])vase(shelf,i*.404,1.986,0,.102,.21,i>0?0xb48040:0x376476);
  // Carved rod stand, bamboo sections, line guides, reels and a landing net.
  const rack=furniture(-3.025,2.48,1.51,.84);
  for(const s of [-1,1]){
    box(rack,edge,.655*s,.894,.146,.098,1.77,.165);
    if(s>0)oval(rack,gold,.655*s,1.784,.146,.075,.056,.075);
    box(rack,nut,.655*s,.07,.012,.143,.14,.546);
  }
  for(const y of [.189,.706,1.374]){
    box(rack,nut,0,y,.121,1.357,.093,.16);
    box(rack,oak,0,y,.03,1.361,.048,.036);
    for(const s of [-1,1])oval(rack,gold,s*.655,y,0,.026,.026,.017);
  }
  for(let i=0;i<4;i++){
    const x=-.35+i*.208,tilt=(1.35-i)*.04;
    const g=node(rack,x,.046,-.114);
    const h=[2.32,2.61,2.21,2.48][i],m=[0xc55227,0x136061,0x753232,0x383543][i];
    g.rotation.x=.028;
    g.rotation.z=tilt;
    for(const y of [.189,.706,1.374]){
      const slot=x-tilt*(y-.046),z=-.114+.028*(y-.046);
      const r=y<.3?.049:.032;
      box(rack,nut,slot,y,z*.43,.079,.036,.036-z);
      ring(rack,gold,slot,y,z,r,.009,true,12);
    }
    cyl(g,bronze,0,.029,0,.044,.058);
    mesh(g,new T.CylinderGeometry(.007,.025,h,9),i%2?oak:0xc77c3c,0,h/2,0);
    cyl(g,m,0,.348,0,.037,.623);
    for(let j=0;j<5;j++)cyl(g,gold,0,.105+.014*j,0,.038,.006);
    for(let j=0;j<6;j++){
      const y=.697+j*(h-.735)/5,r=.024-j*.0029;
      cyl(g,m,0,y,0,r,.061);
      cyl(g,gold,0,y-.023,0,r+.001,.009);
      ring(g,bronze,0,y,-r-.014,.021-j*.0019,.004,false,10).rotation.x=PI/2;
    }
    rod(g,bone,[0,.565,-.048],[0,h-.038,-.021],.0016,4);
    for(const [z,r,m] of [[-.054,.071,bronze],[-.076,.06,gold],[-.096,.042,teal],[-.11,.027,bronze]])
      cyl(g,m,0,.531,z,r,.021).rotation.x=PI/2;
    rod(g,gold,[0,.531,-.118],[.057,.559,-.123],.007);
    oval(g,nut,.057,.559,-.137,.016,.015,.023);
  }
  const net=node(rack,.503,-.008,-.329);
  net.rotation.x=.047;net.rotation.z=.082;
  cyl(net,oak,0,.768,0,.033,1.49);
  cyl(net,teal,0,1.49,0,.042,.25);
  const hoop=node(net,0,1.93,0);hoop.scale.set(.8,1.05,1);
  ring(hoop,oak,0,0,0,.325,.024,false,32);
  for(let i=-7;i<=7;i++){
    const p=i*.042,q=sqrt(.325*.325-p*p);
    for(const s of [-1,1]){
      const graph=t=>[(t+s*p)*.707,(t-s*p)*.707,(.325*.325-p*p-t*t)*1.36];
      for(let j=0;j<5;j++)rod(hoop,0xf6c577,graph(q*(2*j/5-1)),graph(q*(2*(j+1)/5-1)),.003,4);
    }
  }
  lantern(rack,-.655,1.779,.146,.91);
  function creel(g,x,y,z,r,h,depth=.71){
    const p=node(g,x,y,z);p.scale.set(r,h,r*depth);p.rotation.y=-.15;
    cyl(p,0x8e5229,0,.5,0,.945,.96,22);
    for(let i=0;i<12;i++)ring(p,i%2?0xcc8e4e:0xb77d42,0,.039+i*.081,0,.965,.048,true,24);
    for(let i=0;i<18;i++)cyl(p,0xebb46b,.976*sin(i*tau/18),.49,.976*cos(i*tau/18),.031,.91,5);
    ring(p,edge,0,.977,0,.981,.058,true);
    cyl(p,oak,0,1.015,0,.947,.056);
    for(const s of [-1,1]){
      mesh(p,new T.TorusGeometry(.812,.043,6,22,PI),edge,0,1.046,s*.164);
      box(p,edge,s*.388,.524,-.933,.11,1.052,.078);
      box(p,gold,s*.388,.75,-.981,.151,.14,.034);
    }
  }
  creel(rack,-.254,0,-.297,.224,.315,.51);
  // Quilted daybed, stitched welting and pillows with woven patterns.
  const linen=kit.paint(512,256,(c,w,h)=>{
    c.fillStyle='#f1eee9';c.fillRect(0,0,w,h);
    for(let y=0;y<h;y+=3){c.fillStyle='#3f281322';c.fillRect(0,y,w,1)}
    for(let x=0;x<w;x+=3){c.fillStyle='#3f28131c';c.fillRect(x,0,1,h)}
    for(let i=-1;i<=8;i++)for(let j=0;j<=4;j++){
      const x=i*64+(j%2)*32,y=j*64;
      c.fillStyle='#83634c88';c.beginPath();c.moveTo(x-17,y);c.lineTo(x,y+15);c.lineTo(x+17,y);c.lineTo(x,y-15);c.fill();
      c.fillStyle='#fff4dd';c.fillRect(x-4,y-4,8,8);
    }
  });
  const cloth=m=>new T.MeshStandardMaterial({color:m,map:linen,roughness:.9});
  const quilt=new T.SphereGeometry(1,24,16),pos=quilt.attributes.position;
  const squash=x=>sign(x)*pow(abs(x),.42);
  for(let i=0;i<pos.count;i++){
    const x=squash(pos.getX(i)),y=squash(pos.getY(i)),z=squash(pos.getZ(i));
    pos.setXYZ(i,x,y,z);
    quilt.attributes.uv.setXY(i,.5+.54*x,.5+.67*z+.089*y);
  }
  quilt.computeVertexNormals();
  function pillow(parent,x,y,z,w,h,d,color,tilt=0,angle=0){
    const p=node(parent,x,y,z,angle);p.rotation.x=tilt;
    mesh(p,quilt,cloth(color),0,0,0,w,h,d);
    const rim=t=>[w*squash(cos(t)),0,d*squash(sin(t))];
    for(let j=0;j<32;j++)rod(p,0xf4c989,rim(j*tau/32),rim((j+1)*tau/32),.008,5);
  }
  const bed=furniture(-3.365,-.125,2.45,1.07,-PI/2);
  for(const s of [-1,1]){
    for(const z of [-.415,.415]){
      box(bed,nut,s*1.129,.355,z,.125,.71,.119);
      oval(bed,oak,s*1.129,.732,z,.092,.091,.091);
    }
    box(bed,cedar,s*1.129,.643,0,.14,.119,.875);
    for(let i=-2;i<=2;i++)box(bed,nut,s*1.129,.48,i*.147,.084,.33,.075);
  }
  box(bed,edge,0,.203,0,2.403,.18,.976);
  box(bed,oak,0,.263,-.488,2.409,.043,.042);
  for(let i=-6;i<=6;i++)box(bed,i%2?cedar:nut,i*.165,.652,.454,.154,.722,.075);
  box(bed,oak,0,1.019,.454,2.31,.062,.094);
  pillow(bed,0,.424,-.018,1.121,.154,.484,0x206364);
  pillow(bed,-.585,.81,.191,.345,.119,.324,0xcd5630,1.26,.186);
  pillow(bed,.641,.77,.173,.351,.107,.269,0xf8c875,1.35,-.35);
  pillow(bed,.146,.68,.064,.29,.114,.255,0x317c7c,.61,-.146);
  // A tea setting with a brass-handled pot and a steaming cup.
  const tea=furniture(-2.8,-1.99,.88,.88);
  for(let i=0;i<3;i++){
    const a=i*tau/3;
    rod(tea,nut,[.313*sin(a),0,.313*cos(a)],[.23*sin(a),.43,.23*cos(a)],.043);
  }
  cyl(tea,edge,0,.43,0,.408,.078,32);
  cyl(tea,oak,0,.478,0,.44,.054,32);
  ring(tea,gold,0,.508,0,.39,.005,true,32);
  lantern(tea,-.178,.505,-.147,.96);
  const pot=node(tea,-.025,.505,.18,-1.01);
  oval(pot,teal,0,.109,0,.128,.097,.128);
  cyl(pot,gold,0,.187,0,.081,.015);
  oval(pot,teal,0,.202,0,.073,.024,.073);
  oval(pot,gold,0,.236,0,.021,.022,.021);
  rod(pot,teal,[.087,.115,0],[.181,.199,0],.029);
  mesh(pot,new T.TorusGeometry(.124,.009,6,16,PI),bronze,0,.145,0);
  cyl(tea,nut,.18,.522,-.047,.099,.026);
  cyl(tea,bone,.18,.575,-.047,.066,.102);
  cyl(tea,0x80611e,.18,.626,-.047,.055,.005);
  ring(tea,teal,.18,.571,-.047,.067,.005,true);
  for(let i=0;i<5;i++){
    const w=new T.Sprite(new T.SpriteMaterial({color:0xfff2cc,map:kit.halo,transparent:true,depthWrite:false}));
    tea.add(w);steam.push(w);
  }
  // The lure bench and a sewn leaping-carp banner on cedar rollers.
  const bench=furniture(3.515,.1,2.5,.79,PI/2);
  for(const s of [-1,1]){
    for(const z of [-.255,.255])box(bench,edge,s*1.1,.102,z,.122,.204,.11);
    box(bench,nut,s*1.144,.44,0,.119,.642,.65);
    box(bench,nut,0,.452,s*.273,2.273,.561,.09);
  }
  for(const y of [.157,.752])box(bench,edge,0,y,0,2.42,.074,.712);
  box(bench,oak,0,.824,0,2.5,.082,.79);
  for(let i=-2;i<=2;i++)for(const y of [.324,.583]){
    const x=i*.436;
    box(bench,cedar,x,y,-.321,.417,.229,.038);
    box(bench,nut,x,y,-.341,.363,.18,.017);
    pull(bench,x,y,-.358);
  }
  creel(bench,-.959,.867,.071,.209,.29);
  vase(bench,.926,.867,.074,.169,.339,0x16626f,true);
  // A small divided tackle tray, brass weights and striped cork floats.
  const tray=node(bench,-.075,.866,-.047,.08);
  box(tray,edge,0,.034,0,.855,.055,.458);
  for(const s of [-1,1])box(tray,oak,0,.079,.223*s,.855,.072,.025);
  for(let j=-2;j<=2;j++)box(tray,cedar,j*.204,.079,0,.021,.072,.435);
  for(let i=0;i<5;i++)for(const x of [-.301,.297]){
    cyl(tray,i%2?gold:bronze,x,.077,(i-2)*.078,.029,.037,9);
  }
  for(const x of [-.102,.102]){
    rod(tray,oak,[x,.088,-.189],[x,.088,.19],.011);
    oval(tray,x>0?rust:teal,x,.102,.002,.043,.043,.103);
    cyl(tray,bone,x,.102,.001,.044,.054).rotation.x=PI/2;
  }
  // Wall hangings must be cut away together with their supporting wall.
  const banner=node(root,bench.position.x,0,bench.position.z,bench.rotation.y);
  const fabric=kit.paint(512,640,(c,w,h)=>{
    c.fillStyle='#204653';c.fillRect(0,0,w,h);
    const line=(ink,k)=>{c.strokeStyle=ink;c.lineWidth=k;c.stroke()};
    const draw=(cmd,ink,stroke=null,k=3)=>{
      const p=new Path2D(cmd);c.fillStyle=ink;c.fill(p);
      if(stroke){c.lineWidth=k;c.strokeStyle=stroke;c.stroke(p)}
    };
    const corn='#f9d180',ivory='#fff2d5',blue='#193546',red='#c74722';
    c.fillStyle='#cb6842';c.beginPath();c.arc(328,176,110,0,tau);c.fill();
    for(let j=0;j<11;j++){
      c.beginPath();c.moveTo(296-132*rnd(),107+j*15);c.lineTo(435+30*rnd(),107+j*15);
      line('#f4b85442',2);
    }
    for(let y=725,i=0;y>376;y-=43,i++){
      for(let x=i%2?-34:18;x<615;x+=104){
        c.beginPath();c.arc(x,y,52,PI,tau);c.fillStyle=i%2?'#397679':'#34616b';c.fill();
        for(let r=11;r<54;r+=14){c.beginPath();c.arc(x,y,r,PI,tau);line('#82b7a8',4)}
      }
    }
    draw('M189 405 Q214 474 337 448 Q319 491 254 476 Q258 523 211 545 Q224 477 166 447Z',red,corn);
    draw('M166 399 Q46 285 102 176 Q116 207 140 178 Q133 230 191 236Z',red,corn,5);
    draw('M201 448 C8 340 145 131 345 131 Q407 169 360 220 C210 267 157 304 225 443Z',ivory,blue,7);
    draw('M158 354 C90 270 201 185 240 238 Q244 269 178 287 C207 310 180 336 158 354Z',red);
    draw('M260 150 C310 122 363 128 364 176 C341 138 274 204 260 150Z',red);
    for(let j=0;j<5;j++)for(let i=0;i<5;i++){
      const y=202+i*34+(j%2)*9+(4-j)*10,x=123+j*20+73*pow((y-312)/113,2);
      if(y>360&&j>3||y<225&&j>2)continue;
      c.beginPath();c.arc(x,y,10,.1,PI-.1);line('#b47939',3);
    }
    draw('M246 258 Q295 254 321 330 Q246 310 225 276Z',red,corn,4);
    c.beginPath();c.arc(342,176,10,0,tau);c.fillStyle=blue;c.fill();line(corn,4);
    draw('M360 202 C442 215 406 260 375 269 C408 246 412 211 360 209Z',corn);
    for(let i=0;i<33;i++){
      const x=51+rnd()*411,y=88+454*rnd();if(x>118&&x<384&&y<457)continue;
      c.beginPath();c.arc(x,y,1+rnd()*6,0,tau);c.fillStyle=ivory;c.fill();
    }
    for(let i=0;i<h;i+=3){c.fillStyle='#0000001a';c.fillRect(0,i,w,1)}
    for(const [inset,k] of [[12,9],[23,2],[36,4]]){
      c.strokeStyle=corn;c.lineWidth=k;c.strokeRect(inset,inset,w-inset*2,h-inset*2);
    }
  });
  const tapestry=new T.PlaneGeometry(1.484,1.85,48,8),p=tapestry.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i);
    p.setZ(i,.028*sin(x*22+.14)*cos(y*1.57));
  }
  tapestry.computeVertexNormals();
  mesh(banner,tapestry,new T.MeshStandardMaterial({map:fabric,roughness:.94}),0,1.993,.198).rotation.y=PI;
  for(const y of [1.073,2.921]){
    box(banner,oak,0,y,.193,1.68,.069,.082);
    for(const s of [-1,1])oval(banner,gold,.836*s,y,.19,.046,.043,.043);
  }
  const pieces=[shelf,rack,bed,tea,bench];
  for(const piece of pieces)kit.batch(piece);
  kit.batch(banner);
  return {boxes,banner,pieces,update(t,night){
    const f=.955+.028*sin(t*3.27)+.017*sin(t*7.03);
    lamp.emissiveIntensity=(1.59+night*1.05)*f;
    glows.forEach((l,i)=>l.material.opacity=(.37+night*.24)*(f+.058*sin(t*4.63+i)));
    steam.forEach((v,i)=>{
      const q=(t*.67+i/steam.length)%1;
      v.position.set(.18+.045*sin(8*q+t)*q,.634+.31*q,-.047+.038*cos(t+q*6)*q);
      v.scale.set(.068+.108*q,.12+.146*q,1);v.material.opacity=.24*sin(PI*q);
    });
  }};
};
