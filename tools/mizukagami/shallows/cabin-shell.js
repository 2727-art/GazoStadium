'use strict';
// Fishing cottage. Wall-local +Z points inward. A wall owns its joinery,
// fittings and glass, so cutting it away leaves no floating trim.
window.createCabinShell=function(scene,kit){
  const T=THREE, {sin,cos,PI,hypot}=Math, tau=2*PI;
  const rnd=kit.rng(39148),pick=a=>a[Math.floor(rnd()*a.length)];
  const boxGeo=new T.BoxGeometry(),ballGeo=new T.SphereGeometry(1,10,7);
  const circleGeo=new T.CylinderGeometry(1,1,1,24),peg=new T.CylinderGeometry(1,1,1,7);
  const vec=(...a)=>new T.Vector3(...a), up=vec(0,1,0);
  const materials=new Map();
  function group(name,parent=scene){
    const g=new T.Group();g.name=name;parent.add(g);return g;
  }
  function mesh(g,shape,mat,x,y,z,a=1,b=1,c=1){
    if(typeof mat==='number'){
      if(!materials.has(mat))materials.set(mat,new T.MeshStandardMaterial({color:mat,roughness:.76}));
      mat=materials.get(mat);
    }
    const m=new T.Mesh(shape,mat);m.position.set(x,y,z);m.scale.set(a,b,c);
    g.add(m);return m;
  }
  const box=(g,...args)=>mesh(g,boxGeo,...args);
  const ball=(g,...args)=>mesh(g,ballGeo,...args);
  const disc=(g,m,x,y,z,r,h)=>mesh(g,circleGeo,m,x,y,z,r,h,r);
  const ring=(g,m,x,y,z,r,w)=>mesh(g,new T.TorusGeometry(r,w,5,28),m,x,y,z);
  function brace(g,m,v,w,width,depth=width){
    const a=vec(...v), d=vec(...w).sub(a);a.addScaledVector(d,.5);
    const obj=box(g,m,a.x,a.y,a.z,width,d.length(),depth);
    obj.quaternion.setFromUnitVectors(up,d.normalize());return obj;
  }
  const dark=kit.wood(0x512c20),post=kit.wood(0x764125),chestnut=kit.wood(0x99512a);
  const cedar=kit.wood(0xbb7142),oak=kit.wood(0xd39457),maple=kit.wood(0xd8a970);
  const bronze=new T.MeshStandardMaterial({color:0xcc8f4e,metalness:.52,roughness:.42});
  const gilt=new T.MeshStandardMaterial({color:0xffce78,metalness:.35,roughness:.41,emissive:0xbc5f13,emissiveIntensity:.35});
  const paper=kit.paint(512,512,(c,w,h)=>{
    c.fillStyle='#f3ebdb';c.fillRect(0,0,w,h);
    for(let j=0;j<31000;j++){
      c.fillStyle=pick(['#7842220c','#fffff752','#794e3311']);
      c.fillRect(w*rnd(),h*rnd(),.8+2*rnd(),1+4*rnd());
    }
  });
  paper.repeat.set(2,2);
  const limewash=kit.paint(512,512,(c,w,h)=>{
    c.drawImage(paper.image,0,0);
    // Slightly darkened limewash where the sill, beam and posts meet it.
    const edge=c.createLinearGradient(0,0,0,h);
    for(const [f,a] of [[0,.6],[.1,.09],[.3,0],[.53,0],[.66,.16],[.7,.56],[1,.52]])
      edge.addColorStop(f,'rgba(76,37,8,'+a+')');
    c.fillStyle=edge;c.fillRect(0,0,w,h);
    for(const x of [0,w]){
      const side=c.createLinearGradient(x,0,x?456:56,0);
      side.addColorStop(0,'#652c0363');side.addColorStop(1,'#7e441400');
      c.fillStyle=side;c.fillRect(0,0,w,h);
    }
  });
  const plaster=new T.MeshStandardMaterial({color:0xeac696,map:limewash,bumpMap:paper,bumpScale:.006,roughness:.93});
  const rice=kit.paint(512,512,(c,w,h)=>{
    c.drawImage(paper.image,0,0);
    const fade=c.createRadialGradient(w*.42,h*.52,38,w*.47,h*.49,348);
    fade.addColorStop(0,'#ffffee');fade.addColorStop(.7,'#f3cea7');fade.addColorStop(1,'#976538');
    c.globalCompositeOperation='multiply';c.fillStyle=fade;c.fillRect(0,0,w,h);
    c.globalCompositeOperation='source-over';
    c.filter='blur(8px)';
    for(let i=0;i<4;i++){
      c.save();c.translate(i%2?w+18:-18,h*.53+38*i);c.rotate(-.55-i*.26);
      c.strokeStyle='#39281e3c';c.lineWidth=6;c.beginPath();c.moveTo(0,0);c.lineTo(180,0);c.stroke();
      for(let k=0;k<18;k++){
        c.beginPath();c.ellipse(26+10*k,k%2?25:-26,38,9,k%2?.75:-.75,0,tau);
        c.fillStyle='#42362052';c.fill();
      }
      c.restore();
    }
  });
  const honey=new T.MeshStandardMaterial({color:0xffdfa4,map:paper,emissive:0xff9f42,emissiveIntensity:.9});
  const silk=new T.MeshStandardMaterial({color:0xffcb86,map:paper,emissive:0xffa542,emissiveIntensity:2.1});
  const shoji=new T.MeshStandardMaterial({color:0xffeabb,map:rice,emissive:0xffdcb0,emissiveMap:rice,emissiveIntensity:.55});
  const floor=group('飴色の床板'),ceiling=group('小屋組みと吊り灯籠');
  box(floor,dark,0,-.119,0,8.22,.18,6.2);
  // Board ends stagger naturally at the joists. Tiny oak pegs sit flush.
  for(let i=0;i<29;i++){
    const z=-3.045+(i+.5)*.21;
    let left=-4.08;
    while(left<4.079){
      let right=Math.min(4.08,left+1.6+rnd()*2.4);
      if(4.08-right<.68)right=4.08;
      box(floor,pick([cedar,oak,cedar,maple,oak]),(left+right)*.5,-.021,z,right-left-.004,.042,.207);
      for(const x of [left+.045,right-.045])for(const side of [-1,1])mesh(floor,peg,post,x,0,z+.063*side,.008,.001,.008);
      left=right;
    }
  }
  for(const side of [-1,1]){
    box(floor,post,3.85*side,.002,0,.245,.007,6.04);
    box(floor,post,0,.002,2.85*side,7.46,.007,.245);
    box(floor,oak,3.735*side,.005,0,.012,.005,5.47);
    box(floor,oak,0,.005,2.735*side,7.46,.005,.012);
  }

  // A hand-drawn woven pattern, two brocade carp following a circle of water.
  const carpet=kit.paint(1792,1232,(c,w,h)=>{
    const gold='#efbf75',cream='#ffe4ad',indigo='#103448',lagoon='#155867';
    const rect=(m,ink)=>{ c.fillStyle=ink;c.fillRect(m,m,w-2*m,h-2*m); };
    function line(col,b=4){c.strokeStyle=col;c.lineWidth=b;c.stroke();}
    function circle(x,y,r,ink){c.fillStyle=ink;c.beginPath();c.arc(x,y,r,0,tau);c.fill();}
    function fan(x,y,a,b,r,ink){
      c.strokeStyle=ink;
      for(let j=0;j<4;j++){
        c.beginPath();c.arc(x,y,r*(1-j*.22),a,b);line(ink,3);
      }
    }
    rect(0,'#803826');rect(7,gold);rect(14,indigo);rect(24,'#9f442a');
    rect(31,'#dab175');rect(36,lagoon);rect(82,gold);rect(89,indigo);rect(103,cream);rect(108,lagoon);
    c.save();c.beginPath();c.rect(108,108,w-216,h-216);c.clip();
    for(let i=0;i<21;i++)for(let j=-1;j<12;j++){
      const x=j*165+i%2*82.5,y=148+i*55;
      c.fillStyle=lagoon;c.beginPath();c.arc(x,y,82.5,PI,tau);c.fill();
      fan(x,y,PI,tau,82.5,'#246e72');
    }
    function bloom(x,y,s){
      c.save();c.translate(x,y);c.scale(s,s);
      for(let j=0;j<5;j++){
        c.fillStyle=j%2?gold:cream;
        c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(21,-23,5,-33);c.lineTo(0,-27);c.lineTo(-5,-33);c.quadraticCurveTo(-21,-23,0,0);c.fill();
        c.rotate(tau/5);
      }
      circle(0,0,7,'#b55b37');c.restore();
    }
    for(const side of [0,1]){
      c.save();if(side){c.translate(w,h);c.rotate(PI);}
      for(const [x,y,s] of [[192,175,1.2],[291,239,.64],[417,181,.53],[212,327,.56],[277,971,.87],[193,1048,.59],[1537,944,.53]])bloom(x,y,s);
      for(const r of [90,113,137,156]){
        c.beginPath();c.arc(108,108,r,0,PI/2);line(gold,3);
      }
      for(const r of [123,142,172,212]){
        c.beginPath();c.arc(117,616,r,-1.26,1.26);line('#ceaa70',4);
      }
      c.restore();
    }
    c.translate(w/2,h/2);
    for(const [r,col] of [[452,indigo],[447,gold],[441,indigo],[429,'#96bda3'],[424,'#164452']])circle(0,0,r,col);
    for(let i=0;i<32;i++){
      c.rotate(tau/32);c.beginPath();c.ellipse(0,390,19,25,.6,0,tau);line('#568b85',3);
    }
    for(const r of [355,346]){c.beginPath();c.arc(0,0,r,0,tau);line('#d9bc78',4);}
    // Each fish curves around the central rosette and has separate fins,
    // barbels, scales and forked tail stitching.
    for(let i=0;i<2;i++){
      c.rotate(PI);
      const skin=i?'#e88740':'#fce3a9',accent=i?'#a73629':'#b66d37';
      function silkPath(d,col){
        const p=new Path2D(d);
        c.fillStyle=col;c.fill(p);c.strokeStyle=gold;c.lineWidth=3;c.stroke(p);return p;
      }
      silkPath('M-101 -209 Q-127 -245 -219 -221 Q-194 -170 -138 -162Z',accent);
      silkPath('M-72 -126 Q-102 -104 -107 -38 Q-62 -40 -44 -127Z',skin);
      silkPath('M142 -152 Q171 -173 208 -229 Q217 -156 199 -140 Q260 -143 295 -96 Q209 -89 151 -129Z',skin);
      const fish=silkPath('M-194 -74 C-216 -141 -122 -231 6 -230 Q91 -229 173 -155 L167 -121 Q63 -166 -20 -116 C-122 -49 -159 -43 -194 -74Z',skin);
      c.save();c.clip(fish);
      for(let j=0;j<8;j++){
        for(let k=0;k<3;k++){
          c.beginPath();c.arc(-76+26*j,(-187+24*k)+Math.pow((j-3)*.8,2)*2.6,14,-1.38,1.38);line(accent,2.7);
        }
      }
      for(const [x,y,r] of [[-115,-113,17],[-49,-192,24],[7,-177,15],[79,-189,13]])circle(x,y,r,accent);
      c.beginPath();c.arc(-173,-117,57,-.91,.89);line(accent,5);
      c.restore();
      circle(-159,-113,12,gold);circle(-159,-113,8,indigo);circle(-161,-116,3,cream);
      c.beginPath();c.moveTo(-183,-76);c.bezierCurveTo(-248,-90,-268,15,-231,30);line(cream,4);
      c.beginPath();c.moveTo(-167,-66);c.bezierCurveTo(-191,-33,-191,-22,-158,-14);line(gold,4);
      for(const [x,y,r] of [[-237,-14,6],[-245,38,13],[-271,32,6],[-286,2,5]])circle(x,y,r,'#69a9a1');
    }
    bloom(0,0,1.24);c.restore();
    for(let i=0;i<4;i++){
      c.save();if(i===1)c.translate(w,0);if(i===2)c.translate(w,h);if(i===3)c.translate(0,h);c.rotate(i*PI/2);
      for(let x=68;x<(i%2?h:w)-42;x+=56){
        c.save();c.translate(x,59);c.rotate(PI/4);c.fillStyle=gold;c.fillRect(-13,-13,26,26);
        c.fillStyle=indigo;c.fillRect(-8,-8,16,16);c.restore();
      }
      c.restore();
    }
    const pixels=c.getImageData(0,0,w,h);
    for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
      const f=1+(rnd()-.5)*.19+((x+y)%4<2?.045:-.045);
      for(let k=0;k<3;k++)pixels.data[i+k]*=f;
    }
    c.putImageData(pixels,0,0);
  });
  const textile=new T.MeshStandardMaterial({map:carpet,bumpMap:carpet,bumpScale:.002,roughness:1});
  box(floor,0x6e3a2b,0,.005,.1,3.7,.01,2.55);
  mesh(floor,new T.PlaneGeometry(3.7,2.55),textile,0,.011,.1).rotation.x=-PI/2;
  for(const s of [-1,1])for(let j=0;j<136;j++){
    box(floor,j%4?0xdcbc8c:0xaa7451,1.882*s,.006,.1-1.26+j*.01866,.058+rnd()*.035,.007,.014).rotation.y=.16*(rnd()-.5);
  }
  kit.batch(floor);
  const west=group('西の壁'),east=group('東の壁'),north=group('湖を望む窓'),south=group('水槽の間');
  const walls=[west,east,north,south];
  west.position.x=-4;west.rotation.y=PI/2;
  east.position.x=4;east.rotation.y=-PI/2;
  north.position.z=-3;south.position.z=3;south.rotation.y=PI;
  function panel(g,a,b,y=0,t=2.54){
    const d=b-a,x=(a+b)/2;
    box(g,plaster,x,(y+t)/2,-.066,d,t-y,.132);
    if(y>0)return;
    const height=Math.min(.76,t),n=Math.ceil(d/.165);
    box(g,dark,x,height*.5,.005,d,height,.01);
    for(let i=0;i<n;i++)box(g,pick([post,chestnut,cedar]),a+(i+.5)*d/n,height*.5,.016,d/n-.004,height,.037);
    box(g,dark,x,.069,.047,d,.138,.075);
    box(g,post,x,height-.052,.034,d,.09,.063);
    box(g,oak,x,height-.01,.055,d,.023,.058);
  }
  for(const g of [west,east,south])panel(g,g===south?-4:-3,g===south?4:3);
  const wx=-1.276,wl=wx-1.675,wr=wx+1.675;
  panel(north,-4,wl);panel(north,wl,wr,0,.62);panel(north,wl,wr,2.31);
  panel(north,wr,1.36);panel(north,1.36,2.64,2.26);panel(north,2.64,4);
  for(const g of walls){
    const side=g===west||g===east,w=side?6:8;
    box(g,dark,0,2.984,-.058,w,.986,.13);
    for(const [y,b,m] of [[2.498,.153,post],[2.591,.036,oak],[3.235,.056,chestnut],[3.375,.224,dark]])
      box(g,m,0,y,.036,w,b,.155);
    const n=side?12:16;
    for(let i=0;i<n;i++){
      const x=(i+.5)*.5-w*.5;
      if(g===south&&Math.abs(x)<2)continue;
      box(g,post,x,2.908,.006,.49,.57,.053);
      for(const f of [-1,1])for(const s of [-1,1]){
        brace(g,cedar,[x+.24*f,2.912,.066],[x,2.912+.266*s,.066],.026,.028);
      }
      box(g,bronze,x,2.912,.057,.066,.066,.037).rotation.z=PI/4;
    }
    for(const x of side?[-2.94,0,2.94]:g===north?[wl-.075,wr+.075,1.275,2.725]:[-3.95,-1.98,1.98,3.95]){
      box(g,post,x,1.724,.018,.141,3.448,.176);
      box(g,cedar,x-.049,1.482,.112,.021,2.93,.019);
      for(const y of [.149,2.36,2.629,3.253]){
        box(g,0x352824,x,y,.117,.161,.08,.032);
        for(const s of [-1,1])ball(g,bronze,x+.048*s,y,.137,.013,.013,.008);
      }
    }
    if(side)for(const x of [-1.5,1.5]){
      box(g,dark,x,1.49,.03,1.24,1.375,.089);
      box(g,shoji,x,1.505,.082,1.096,1.22,.021);
      box(g,cedar,x,.817,.09,1.31,.07,.15);
      for(let j=-3;j<=3;j++)box(g,post,x+j*.181,1.505,.099,j%3?.021:.044,1.254,.034);
      for(let j=-2;j<=2;j++)box(g,post,x,1.505+j*.228,.097,1.104,.018,.026);
      for(let j=0;j<5;j++)box(g,cedar,x,2.106-j*.062,.134,1.143,.058,.02).rotation.x=-.31;
      for(const f of [-.39,.39])box(g,bronze,x+f,1.974,.159,.019,.34,.012);
    }
  }
  // The gilded water crest echoes the carved badge above the terrace.
  box(south,0x17414b,0,2.919,.03,3.81,.588,.039);
  for(const s of [-1,1]){
    for(let i=0;i<5;i++){
      const x=s*(.53+i*.3);
      for(let j=0;j<3;j++){
        const r=.145-.032*j;
        mesh(south,new T.TorusGeometry(r,.008,4,18,PI),bronze,x,2.814,.074);
      }
    }
    for(const y of [2.739,3.074])box(south,gilt,s, y,.071,1.21,.009,.016);
    box(south,gilt,1.736*s,3.048,.078,.071,.071,.013).rotation.z=PI/4;
  }
  disc(south,dark,0,2.905,.097,.349,.1).rotation.x=PI/2;
  ring(south,gilt,0,2.905,.147,.302,.014);
  for(let i=0;i<8;i++){
    const a=i*PI/4,o=ring(south,gilt,.122*sin(a),2.905+.122*cos(a),.165,.088,.012);
    o.scale.set(.75,1.23,1);o.rotation.z=-a;
  }
  ball(south,gilt,0,2.905,.166,.051,.051,.044);
  // Window opening, glazing bars and soft gathered linen with a brocade hem.
  box(north,cedar,wx,.597,.073,3.69,.108,.319);
  box(north,dark,wx,2.349,.051,3.675,.098,.174);
  for(let i=-2;i<=2;i++)box(north,post,wx+.83*i,1.46,-.02,.041,1.742,.101);
  for(const y of [.872,2.072])box(north,post,wx,y,-.013,3.34,.034,.095);
  const drape=kit.paint(256,512,(c,w,h)=>{
    c.fillStyle='#9d3428';c.fillRect(0,0,w,h);
    for(let i=0;i<7600;i++){
      c.fillStyle=pick(['#ea685324','#440f121f']);c.fillRect(w*rnd(),h*rnd(),1,9);
    }
    for(const y of [11,17,466,489,495]){c.fillStyle='#efb350';c.fillRect(0,y,w,3);}
    for(let j=0;j<10;j++){c.save();c.translate(j*26,479);c.rotate(PI/4);c.fillRect(-6,-6,12,12);c.restore();}
  });
  const linen=new T.MeshStandardMaterial({map:drape,side:T.DoubleSide,bumpMap:drape,bumpScale:.002});
  for(const s of [-1,1]){
    const geo=new T.PlaneGeometry(1,1,32,24),{uv,position}=geo.attributes;
    for(let i=0;i<position.count;i++){
      const u=uv.getX(i),v=uv.getY(i),d=(v-.31)**2;
      const x=s*(1.739-u*(.161+1.267*d+Math.max(.32-v,0)*.41));
      position.setXYZ(i,x,.672+v*1.697+.022*sin(20*u)*(1-v),.153+(.021+.088*d)*cos(28*u));
    }
    geo.computeVertexNormals();
    mesh(north,geo,linen,wx,0,0);
    const x=wx+s*1.658;
    disc(north,gilt,x,1.196,.142,.105,.065);
    box(north,bronze,x,1.06,.249,.019,.27,.015);
    ball(north,gilt,x,.99,.25,.033,.032,.028);
    mesh(north,new T.ConeGeometry(.041,.114,9),0xf7bc60,x,.918,.249);
  }
  box(north,dark,2,2.29,.043,1.57,.12,.172);
  box(north,bronze,2,.016,.038,1.42,.03,.136);
  for(const g of walls)kit.batch(g);
  const doors=[];
  for(const s of [-1,1]){
    const g=group('引き戸',north);doors.push([g,s]);
    box(g,post,0,1.132,0,.641,2.24,.069);
    for(let j=-2;j<=2;j++)box(g,j%2?cedar:oak,j*.108,.506,.038,.103,.832,.023);
    for(const y of [.172,.852,2.175])box(g,dark,0,y,.054,.626,.057,.042);
    box(g,honey,0,1.548,.041,.53,1.134,.025);
    for(let j=-2;j<=2;j++)box(g,dark,j*.129,1.548,.063,j%2?.014:.028,1.19,.018);
    for(let j=-3;j<=3;j++)box(g,dark,0,1.548+j*.189,.064,.541,.022,.023);
    disc(g,0x39241b,-s*.202,.842,.094,.049,.037).rotation.x=PI/2;
    ring(g,gilt,-s*.202,.842,.118,.045,.007);
    kit.batch(g);g.position.set(2+s*.32,0,-.069);
  }
  // Pitched roof, exposed rafters and two pairs of amber lanterns.
  for(const s of [-1,1]){
    const angle=s*Math.atan2(1.52,3.08);
    box(ceiling,dark,0,4.238,1.54*s,8.34,.098,3.49).rotation.x=angle;
    for(let i=0;i<16;i++){
      const f=(i+.5)/16;
      box(ceiling,pick([cedar,chestnut,post]),0,4.95-f*1.52,f*s*3.08,8.31,.058,.211).rotation.x=angle;
    }
    for(let j=-4;j<=4;j++){
      brace(ceiling,post,[j,3.324,s*3.06],[j,4.874,0],.139,.174);
    }
    for(let j=0;j<12;j++)box(ceiling,chestnut,4*s,3.493+j*.122,0,.125,.126,6.15-j*.481);
  }
  box(ceiling,dark,0,4.819,0,8.12,.253,.392);
  for(const x of [-3.87,-1.96,1.96,3.87]){
    box(ceiling,post,x,3.34,0,.209,.184,6.117);
    box(ceiling,dark,x,4.112,0,.146,1.499,.147);
    for(const s of [-1,1])brace(ceiling,chestnut,[x,3.39,s*1.668],[x,4.655,0],.093,.099);
  }
  const glows=[];
  for(const s of [-1,1])for(const [x,y,z] of [[2.5*s,2.91,1.88],[3*s,2.94,-1.83]]){
    const iron=0x382120;
    box(ceiling,post,x,3.761,z,.14,.132,1.023);
    box(ceiling,bronze,x,3.477,z,.022,.574,.022);
    disc(ceiling,silk,x,y,z,.159,.364);
    for(const side of [-1,1]){
      disc(ceiling,iron,x,y+.201*side,z,.183,.054);
      disc(ceiling,gilt,x,y+.176*side,z,.168,.018);
      disc(ceiling,bronze,x,y+.243*side,z,.073,.032);
    }
    for(let i=0;i<10;i++){
      const a=tau*i/10;
      box(ceiling,iron,x+.159*sin(a),y,z+.159*cos(a),.012,.38,.012);
    }
    for(const dy of [-.13,-.083,.083,.13])disc(ceiling,post,x,y+dy,z,.164,.009);
    ball(ceiling,gilt,x,y-.29,z,.035,.06,.035);
    const glow=kit.glow(0xff9e2b,1.55,.38);glow.position.set(x,y,z);ceiling.add(glow);glows.push(glow);
  }
  kit.batch(ceiling);
  // No ceiling shadows when the camera crosses a wall cutaway. Keep
  // illumination of the room stable across cameras.
  ceiling.traverse(o=>{o.castShadow=false;});
  function update(t,night,open=0){
    for(const [g,s] of doors)g.position.x=2+s*(.32+.64*open);
    shoji.emissive.setHex(0xffe6c9).lerp(cool,night);
    shoji.emissiveIntensity=.63-.36*night;
    silk.emissiveIntensity=1.65+.69*night+.026*sin(3.2*t);
    for(const glow of glows)glow.material.opacity=.28+.22*night;
  }
  const cool=new T.Color(0x839dc4);
  update(0,0);
  return {update,walls,ceiling};
};
