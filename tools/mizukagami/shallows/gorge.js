'use strict';
// The cataract is cut into jointed bedrock. The shelves have real overhangs,
// so the banks, shadows and reflections all survive a change of viewpoint.
window.createGorge=function(scene,kit,ground,stone) {
  const T=THREE, {sin,cos,PI,min,max,abs}=Math,tau=2*PI;
  const rng=kit.rng(87073),rand=(a,b)=>a+(b-a)*rng(),pick=a=>a[Math.floor(a.length*rng())];
  const group=new T.Group();group.name='滝下の瀬・渓谷';scene.add(group);
  const clock={value:0},pine=lakeWorld.makeSprigs(group,kit,true,clock),leaf=lakeWorld.makeSprigs(group,kit,false,clock);
  const granite=[0x7b8589,0x6c8181,0x637478,0x77766a,0x8b8c7c,0x697579,0x7e8873];
  const rocks={p:[],c:[],ix:[]},herbs={p:[],c:[],ix:[],sway:[]};
  function push(buf,x,y,z,col,k,flex=0){
    const id=buf.p.length/3;
    buf.p.push(x,y,z);buf.c.push(col.r*k,col.g*k,col.b*k);
    if(buf.sway)buf.sway.push(flex);
    return id;
  }
  function mesh(name,buf,mat,shadow){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(buf.p,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(buf.c,3));
    if(buf.sway)geo.setAttribute('sway',new T.Float32BufferAttribute(buf.sway,1));
    geo.setIndex(buf.ix);geo.computeVertexNormals();
    const m=new T.Mesh(geo,mat);
    m.name=name;m.castShadow=shadow;m.receiveShadow=true;
    group.add(m);return geo;
  }

  // Weathered cross sections are sheared along the fold and cut back where
  // softer layers have eroded. One ring collapses into a sloping moss cap.
  function crag(x,z,w,d,base,top,tint=pick(granite)) {
    const col=new T.Color(tint),big=w>.85,h=top-base;
    const sides=big?13:7,phase=rand(0,tau),tip=rand(-.16,.16),drift=rand(-.15,.15);
    const tilt=rand(-.15,.15)*min(h,w),falloff=rand(.66,.99);
    const shape=a=>Math.sign(a)*abs(a)**(big?.55:.79);
    const seam=rand(.35,.67);
    const layers=big?[[0,1,.38],[seam-.04,1,.71],[seam,.92,.52],[seam+.04,1,.94],[.87,1,1],[1,.74,1.21]]:
      [[0,.86,.48],[.59,1,.78],[.93,.65,1.24]];
    const rim=[];
    for(let i=0;i<sides;i++){
      const a=phase+tau*(i+rand(-.23,.23))/sides;
      rim.push([shape(cos(a))*rand(.78,1),shape(sin(a))*rand(.78,1),rand(-.063,.063)]);
    }
    let last;
    for(const [f,rad,shade] of layers){
      const row=[];
      for(const [sx,sz,offset] of rim){
        const s=rad*(1-f*(1-falloff))*rand(.87,1.04);
        row.push(push(rocks,x+w*(s*sx+tip*f),base+h*(f+offset)+tilt*sx,
          z+d*(s*sz+drift*f),col,shade*rand(.77,1.24)));
      }
      if(last)for(let i=0;i<sides;i++){
        const j=(i+1)%sides;
        rocks.ix.push(last[i],row[i],last[j],last[j],row[i],row[j]);
      }
      last=row;
    }
    const cap=push(rocks,x+w*tip,top+.035*h,z+d*drift,col,1.47);
    for(let i=0;i<sides;i++)rocks.ix.push(last[i],cap,last[(i+1)%sides]);
    return [x+w*tip,top+.026*h,z+d*drift];
  }
  function finishStone(){
    const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.76,map:stone,bumpMap:stone,bumpScale:.022});
    const geo=mesh('花崗岩の岸壁',rocks,mat,true);
    const uv=[];
    for(let i=0;i<rocks.p.length;i+=3){
      const [x,y,z]=[rocks.p[i],rocks.p[i+1],rocks.p[i+2]];
      uv.push(.31*x+.37*z,.35*y-.11*z);
    }
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    // Apply the existing lake granite at two scales with slope-dependent
    // moss and a polished splash line. The wet stone catches moving glints.
    mat.onBeforeCompile=s=>{
      s.uniforms.gorgeClock=clock;
      s.vertexShader='varying vec3 wall;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nwall=position;');
      s.fragmentShader='varying vec3 wall;uniform float gorgeClock;\n'+s.fragmentShader
        .replace('#include <map_fragment>',`
          vec3 face=normalize(cross(dFdx(wall),dFdy(wall)));
          vec3 wt=pow(abs(face),vec3(4.));
          wt/=max(.001,dot(wt,vec3(1.)));
          vec3 u=wall*.31;
          vec3 grain=wt.x*texture2D(map,u.zy).rgb+wt.y*texture2D(map,u.xz).rgb+wt.z*texture2D(map,u.xy).rgb;
          vec2 cut=vec2(wall.x+wall.z*.61,wall.y-wall.z*.36);
          float fleck=texture2D(map,cut*1.72).g;
          float seam=texture2D(map,cut*vec2(.095,.51)).r;
          float moss=smoothstep(.33,.81,face.y*.61+grain.g*.44+seam*.49+fleck*.33-.27)*smoothstep(-.01,.36,wall.y);
          float wet=1.-smoothstep(.0,1.6,wall.y+grain.g-.8);
          float drip=texture2D(map,cut*vec2(.91,.06)).g;
          wet=max(wet,smoothstep(.42,.77,drip)*(1.-smoothstep(1.,8.,wall.y))*(1.-moss));
          diffuseColor.rgb*=grain*(.55+.63*seam+.46*fleck);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.41,.065)*grain.g*(.32+1.85*fleck),moss*.9);
        `)
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz);
          float sky=pow(max(0.,reflect(normalize(wall-cameraPosition),wn).y),3.);
          float sheen=.78+.22*sin(wall.y*17.+fleck*6.+gorgeClock*2.);
          roughnessFactor=mix(.83,.17,wet);
          diffuseColor.rgb*=1.-wet*.44;
          diffuseColor.rgb+=wet*(.11+sky)*vec3(.07,.19,.24)*sheen;
        `);
    };
    lakeDetail.rock(mat,.95,.19);
  }

  const timber=new T.Group();timber.name='湖岸・山林・一本松';group.add(timber);
  const stem=new T.CylinderGeometry(.58,1,1,6,1,true);
  const wood=new T.MeshLambertMaterial({color:0x5e4130});
  const point=(x,y,z)=>new T.Vector3(x,y,z);
  function limb(a,b,w){
    const dir=b.clone().sub(a),m=new T.Mesh(stem,wood);
    m.position.lerpVectors(a,b,.5);m.scale.set(w,dir.length()+w*.5,w);
    m.quaternion.setFromUnitVectors(point(0,1,0),dir.normalize());
    timber.add(m);
  }
  // Wind-pruned firs catch the light along the lip. The shadowed lower
  // branches droop; the spray at the growing crown points upwards.
  function fir(x,y,z,h,distant=false){
    const lean=h*rand(-.075,.075),breadth=h*rand(.18,.31),phase=rand(0,tau);
    const base=new T.Color(pick([0x164838,0x20523f,0x1f4844,0x224e2d,0x306550]));
    const tips=new T.Color(pick([0x89b54d,0x79ac7d,0x84a054]));
    limb(point(x,y-.35,z),point(x+lean,y+h*.94,z),h*.021);
    const n=distant?14:h>4?30:21;
    for(let j=0;j<n;j++){
      const f=j/n,a=phase+2.4*j,u=.25+.72*f;
      const w=breadth*(1-f*.86)*rand(.76,1.18);
      const col=base.clone().lerp(tips,.5*f*f+.1*rng()).multiplyScalar(.55+f+rand(0,.38));
      pine.spray(x+lean*u,y+u*h,z,a,-(1-f*.61)*h*rand(.06,.14),w,w*.89,col,-.027*h,rand(-.91,.91));
    }
    const leaders=distant?5:9;
    for(let i=0;i<leaders;i++){
      const f=i/leaders,u=.17+.73*f;
      pine.spray(x+lean*u,y+u*h,z,i*2.4,h*.21,h*.036,breadth*(.77-.59*f),
        base.clone().lerp(tips,f**3*.64),h*.017,.14);
    }
  }
  function bunch(x,y,z,r,broad=true,bright=false){
    const deep=new T.Color(pick([0x184a32,0x285c26,0x145541,0x47642d]));
    const lit=new T.Color(bright?0xede859:pick([0xc6d746,0x83ba4e,0x9db764,0x4da772]));
    const arbor=broad?leaf:pine,n=broad?20:26;
    for(let j=0;j<n;j++){
      const a=j*2.4,xz=r*rand(.71,1.3),f=j/(n-1),k=r*(f-.51);
      const col=deep.clone().lerp(lit,f*f*.66).multiplyScalar(.67+f*.56+rand(0,.64));
      arbor.spray(x,y+k*.23,z,a,k*rand(.42,.91),xz*(1-f*.21),r*.69,col,r*.08,rand(-.52,.52));
    }
  }
  function crooked(x,y,z,h,side){
    const v=(a,b,c)=>point(x+side*h*a,y+h*b,z+h*c);
    const path=[v(0,-.15,0),v(.08,.29,.02),v(.02,.49,-.02),v(.18,.74,0),v(.16,.88,.04)];
    for(let i=1;i<path.length;i++)limb(path[i-1],path[i],h*(.065-.012*i));
    for(let i=0;i<5;i++)limb(path[1],v(.19*cos(i*2.4),-.042,.18*sin(i*2.4)),h*.033);
    for(let j=0;j<10;j++){
      const a=j*2.4,sz=.44-j*.034,b=path[1+Math.floor(j/3)],reach=sz*h;
      const elbow=b.clone().add(point(cos(a)*reach*.58,-.033*h,sin(a)*reach*.58));
      const f=b.clone().add(point(cos(a)*reach,.108*h,sin(a)*reach));
      limb(b,elbow,h*.022);limb(elbow,f,h*.012);
      for(let k=0;k<3;k++){
        const r=h*rand(.1,.21);
        bunch(f.x+cos(k*2.4)*r*.56,f.y+rand(-.12,.31)*r,f.z+sin(k*2.4)*r*.46,r,false);
      }
    }
  }

  // Curled blades, trailing vines and flower whorls share one flexible
  // buffer. Each tip moves a little further in the breeze than its root.
  function blade(x,y,z,a,r,lift,w,col,bend=0,flex=.02){
    const u=cos(a),v=sin(a),cx=x+u*r*.47,cy=y+lift*.54+bend,cz=z+v*r*.47;
    const n=push(herbs,x,y,z,col,.46);
    push(herbs,cx+v*w,cy,cz-u*w,col,.91,flex*.46);
    push(herbs,x+u*r,y+lift,z+v*r,col,1.56,flex);
    push(herbs,cx-v*w,cy,cz+u*w,col,1.22,flex*.46);
    herbs.ix.push(n,n+2,n+1,n,n+3,n+2);
  }
  const leaves=[0x749f30,0x498739,0x718a27,0x5c8326,0x42844e];
  function fern(x,y,z,size){
    const col=new T.Color(pick(leaves)),spin=rand(0,tau);
    for(let j=0;j<11;j++){
      const h=size*rand(.58,1.17),f=j/11;
      blade(x,y,z,spin+j*2.4,h*(.24+f),h*(1.-.94*f),size*.108,col,size*.18,size*.06);
    }
  }
  function flowers(x,y,z,r){
    const tint=new T.Color(pick([0x8053ef,0x86adff,0xff8b87,0xffdf86,0xecf7ec]));
    for(let j=0;j<10;j++){
      const a=j*2.39,d=r*rand(.1,.86);
      const px=x+cos(a)*d,pz=z+sin(a)*d;
      const yy=y+r*rand(.34,.76),w=r*rand(.093,.22);
      const col=tint.clone().lerp(new T.Color(0xfff5ec),rand(.03,.76)).multiplyScalar(rand(1.1,2.4));
      for(let i=0;i<5;i++)blade(px,yy,pz,a+i*tau/5,w,w*rand(.04,.91),.59*w,col,.16*w,.012);
    }
  }
  function drape(x,y,z,len){
    const col=new T.Color(pick(leaves)),p=rand(0,tau);
    for(let i=0;i<len*15;i++){
      const f=i/(len*15),d=.21*(1-f*.46);
      const hue=col.clone().multiplyScalar((1.-.56*f)*rand(.72,1.56));
      blade(x+.066*sin(i*.26+p),y-i/15,z+.045*cos(i*.51),i*2.4,d,-d*rand(.35,.94),d*.52,hue,.037,.031);
    }
  }
  function finishHerbs(){
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    mat.onBeforeCompile=s=>{
      s.uniforms.gorgeClock=clock;
      s.vertexShader='uniform float gorgeClock;attribute float sway;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed.xz+=sway*vec2(.82,.48)*sin(position.x+position.z*.84+1.88*gorgeClock);');
      s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal*=faceDirection;');
    };
    mesh('Shore • meadow',herbs,mat,false);
  }

  // Three headwaters. The top of each masonry-free sill is just below
  // the level run-in of the sheet. Fill underneath it all the way to bedrock.
  for(const [x,y,z,width] of [[-20,12.6,-72.8,11],[-28,8,-70,2.4],[-12,9,-70,3]]){
    const tint=new T.Color(0x506364);
    const n=Math.ceil(width*1.6);
    let prev;
    for(let i=0;i<=n;i++){
      const dx=(i/n-.5)*(width+.66);
      const id=push(rocks,x+dx,-1,z-.2,tint,.52);
      push(rocks,x+dx,y-.17,z-.14,tint,.65);
      push(rocks,x+dx,y-.17,z-4.6,tint,.87);
      push(rocks,x+dx,-1,z-4.6,tint,.4);
      if(i)for(let j=0;j<3;j++)
        rocks.ix.push(prev+j,id+j,prev+j+1,id+j,id+j+1,prev+j+1);
      prev=id;
    }
    for(let i=0;i<=n;i++){
      const dx=(i/n-.5)*width;
      crag(x+dx,z-.18,rand(.58,1.04),rand(.62,1.14),-1,y*rand(.65,.88),0x435554);
      crag(x+dx,z-4.93,rand(.9,1.6),rand(.83,1.51),-1,y+rand(.06,1.85));
    }
  }
  // Irregular silhouettes on both sides of the gorge. Most shelves
  // support miniature hanging gardens and a few have rooted trees.
  function perch(x,z,w,d,h,tree=0){
    const [cx,cy,cz]=crag(x,z,w,d,-1,h);
    if(tree)fir(cx,cy-.17,cz,tree);
    const r=min(1.55,w*.68);
    bunch(cx,cy,cz,r,true,rng()<.4);
    if(rng()<.4)flowers(cx,cy,cz,r);
    for(let i=0;i<3;i++){
      const k=rand(-.36,.36)*w;
      fern(cx+k,cy-.09,cz+d*.31,rand(.46,.96));
      drape(cx+k,cy-.033,cz+d*.51,rand(.45,2.36));
    }
  }
  for(const sign of [-1,1]){
    const side=sign===1?1:0;
    // Gateposts between the main sheet and the two stepped side rills.
    perch(-20+sign*6.23,-73.95,1.01,2.46,13.05+side*.49,side?3.54:0);
    perch(-20+sign*6.46,-71.5,.77,1.64,10.92-side*.87);
    perch(-20+sign*6.28,-69.76,.73,.98,5.7+side*1.31);
    perch(-20+sign*6.92,-68.96,.72,.95,2.78-side*.57);
    const x=-20+sign*10.56;
    perch(x,-72.59,1.53,2.48,11.43-side*2.34,3.8);
    perch(x,-69.82,1.36,1.44,8.29+side*2.01);
    perch(x+sign*.32,-68.41,1.67,1.52,5.27+side*1.73,2.33);
    perch(x-sign*.74,-67.5,1.16,1.49,1.74+side*1.1);
    for(let i=0;i<19;i++){
      const dx=rand(11.75,20.35),z=rand(-78.4,-69.1),w=rand(1.26,3.59);
      const h=rand(7.02,11.17)+(-z-69)*.47+sin(dx*.91)*2.36;
      perch(-20+sign*(sign===1?min(dx,10.04):dx),z,min(dx-9.17,w),w*rand(.69,1.19),h,rand(2.63,6.33));
    }
    for(let i=0;i<15;i++){
      const dx=rand(10.38,16.81),z=rand(-69.51,-66.69);
      const w=min(dx-9.24,rand(.88,2.45));
      const h=rand(2.42,6.49)+(-z-67)*.86;
      perch(-20+sign*(sign===1?min(dx,11.12):dx),z,w,min(w,-65.05-z)*.87,h,rng()<.42?rand(2.65,4):0);
    }
    // Spray-polished stones just inside the white water.
    for(let i=0;i<51;i++){
      const dx=rand(5.96,14.64),z=rand(-68.9,-65.76),w=rand(.22,.93);
      const h=rand(.05,.85)*w+max(0,dx-9.54)*rand(.11,.51);
      crag(-20+sign*dx,z,w,w*.69,-.51,h);
    }
    for(let i=0;i<13;i++){
      const dx=rand(5.84,11.4);
      const [x,y,z]=crag(-20+sign*dx,-77-rng()*4,rand(1.33,2.52),2.35,-1,rand(11.19,14.9));
      fir(x,y-.35,z,rand(2.84,5.95));
    }
  }
  // Broken ridges descending towards the lake leave the pass unobstructed.
  // Find the actual waterline on either side of the new pool at this Z.
  function edge(z,sign){
    for(let d=0;d<22;d+=.14){
      const x=-20+sign*d;
      if(ground(x,z)>=-.03)return x;
    }
    return null;
  }
  function clear(x,z,w,d){
    if(ground(x,z)<-.16)return false;
    for(let i=0;i<12;i++){
      const a=tau*i/12;
      if(ground(x+cos(a)*w*1.41,z+sin(a)*d*1.41)<-.165)return false;
    }
    return true;
  }
  for(const sign of [-1,1]){
    for(let i=0;i<90;i++){
      const z=rand(-66.3,-42.55),bank=edge(z,sign);
      if(bank===null)continue;
      const w=rand(.87,3.81),d=w*rand(.71,1.1),x=bank+sign*(w+rand(.39,4.69));
      if(!clear(x,z,w,d))continue;
      const h=ground(x,z)+w*rand(.76,1.86)+max(0,-z-59)*.37;
      const crown=crag(x,z,w,d,-1,h);
      if(i%2)fir(...crown,rand(2.44,6.81));
      if(i%3===0)bunch(...crown,min(w*1.3,1.87));
      if(i%23===0)crooked(...crown,rand(2.11,4.19),-sign);
    }
    for(let i=0;i<185;i++){
      const z=rand(-65.42,-42.4),bank=edge(z,sign);
      if(bank===null)continue;
      const w=.135+1.54*rng()**2,d=w*rand(.62,1.12);
      const x=bank+sign*(w*rand(.54,1.23)+rand(-.31,.53));
      if(!clear(x,z,w,d))continue;
      const h=ground(x,z)+w*rand(.36,.87);
      const [a,b,c]=crag(x,z,w,d,-.57,h);
      if(w>.39&&i%3===0){
        bunch(a,b-.031,c,w*.82);
        if(i%2)flowers(a,b,c,w*.77);
      }
    }
    for(let i=0;i<113;i++){
      const z=rand(-65.03,-42.31),bank=edge(z,sign);
      if(bank===null)continue;
      const x=bank+sign*rand(.06,1.77),y=ground(x,z);
      if(y<.02)continue;
      fern(x,y-.06,z,rand(.39,.91));
      if(i%5===0)bunch(x,y+.071,z,rand(.36,.88));
    }
  }
  for(const sign of [-1,1]){
    const cx=sign<0?-26.47:-13.73,h=sign<0?8:9;
    crag(cx,-70.33,.71,.94,-.24,h+.16,0x486058);
    bunch(cx,h+.02,-70.08,.52);
    drape(cx,h,-69.72,1.38);
    fern(cx,h+.043,-70,.45);
    // Boulder fans where the side channels meet the water. Test the
    // submerged footprint before placing each projecting shelf.
    for(let i=0;i<114;i++){
      const z=rand(-66.34,-54.76),bank=edge(z,sign);
      if(bank===null)continue;
      const w=rand(.39,.85),d=w*rand(.7,1.19);
      let x=bank+sign*(w*.32-rand(.18,.41));
      for(let k=0;k<8&&!clear(x,z,w,d);k++)x+=sign*.116;
      if(!clear(x,z,w,d))continue;
      const peak=clampSlope(z),h=rand(.14,1)*peak;
      const [px,py,pz]=crag(x,z,w,d,-.46,h);
      if(i%4===0&&py>.4){
        bunch(px,py,pz,w*1.05);
        fern(px,py-.03,pz,w*.79);
      }
    }
    // Lower angular detail keeps the distant trees inexpensive.
    for(let i=0;i<165;i++){
      const x=-20+sign*rand(12.9,31.6),z=rand(-85.4,-47.1);
      if(ground(x,z)<.24||!clear(x,z,1.42,1.42))continue;
      const h=rand(4.55,10.11);
      fir(x,ground(x,z)-.32,z,h,true);
    }
  }
  // Blend the western spur back into the older lake forest at the pass.
  for(let i=0;i<56;i++){
    const x=rand(-49.6,-32.8),z=rand(-50,-34.9);
    if(ground(x,z)>.42&&clear(x,z,1.45,1.45))fir(x,ground(x,z)-.38,z,rand(4.36,9.24),true);
  }
  function clampSlope(z){return min(2.61,max(.74,(-z-53)*.34));}
  finishStone();finishHerbs();kit.batch(timber);
  pine.finish();leaf.finish();
  return t=>{clock.value=t;};
};
