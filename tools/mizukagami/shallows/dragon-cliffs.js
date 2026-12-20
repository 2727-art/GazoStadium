'use strict';
// The basin and the pass share a waterline. Rock fans are fitted to that
// contour rather than to an ideal circle so every inlet stays navigable.
window.createDragonCliffs=function(scene,kit,ground,stone){
  const T=THREE,{sin,cos,min,max,abs,PI}=Math,tau=2*PI;
  const rng=kit.rng(32941),rand=(a,b)=>a+rng()*(b-a),pick=a=>a[Math.floor(rng()*a.length)];
  const group=new T.Group(),clock={value:0},dusk={value:0};
  group.name='竜の淵・藤の峡門';scene.add(group);
  const pines=lakeWorld.makeSprigs(group,kit,true,clock);
  const leaves=lakeWorld.makeSprigs(group,kit,false,clock);
  const batch=()=>({positions:[],colors:[],uv:[],indices:[]});
  const rock=batch(),reed=batch(),flowers=batch(),blossom=batch();
  function point(buf,x,y,z,c,light,u=0,v=0){
    const index=buf.positions.length/3;
    buf.positions.push(x,y,z);buf.colors.push(c.r*light,c.g*light,c.b*light);buf.uv.push(u,v);
    return index;
  }
  function join(buf,name,material,cast=false){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(buf.positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(buf.colors,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(buf.uv,2));
    g.setIndex(buf.indices);g.computeVertexNormals();
    const m=new T.Mesh(g,material);
    m.name=name;m.receiveShadow=true;m.castShadow=cast;group.add(m);return m;
  }

  // Folded blue slate. A cluster of narrow parallel cleavage planes breaks
  // the sunlit rim as it rises, then weathers away to leave a ledge.
  const slate=[0x586475,0x57687b,0x4f536d,0x405374,0x5c6381,0x626383];
  function spire(x,z,r,h,far=false){
    const top=ground(x,z)+h,base=far?0:-.82;
    const tint=new T.Color(far?pick([0x505c94,0x444c82,0x465688]):pick(slate));
    const count=far?17:r<.68?7:12;
    const phase=rand(0,tau),lean=rand(-.26,.26),pitch=rand(-.19,.19),depth=rand(.69,.99);
    const normal=[],notch=rand(.32,.68),peak=rand(.88,1);
    const rings=far?[[0,1.06,.34],[.29,.88,.51],[.52,.67,.64],[.69,.68,.8],[.85,.43,.96],[1,.24+.12*sin(x),1.19]]:
      r<.68?[[0,.81,.24],[.62,1,.65],[.96,.61,1.17]]:
      [[0,.95,.3],[notch-.05,.92,.72],[notch,.79,.43],[notch+.036,.92,.85],[.84,.81,1.06],[1,.57,1.21]];
    for(let i=0;i<count;i++){
      const a=phase+tau*(i+rand(-.24,.24))/count;
      const b=rand(.73,1);
      normal.push([b*cos(a),b*sin(a),rand(-.066,.034),rand(.66,1.28)]);
    }
    let prev;
    for(const [f,w,light] of rings){
      const first=rock.positions.length/3;
      for(const [sx,sz,offset,value] of normal){
        const radius=r*w*rand(.9,1.035)*(far?1+.19*sin(11*sx+16*f+phase):1);
        const u=x+lean*r*f+sx*radius,v=z+pitch*r*f+sz*radius*depth;
        const y=base+(top-base)*(f*peak+offset)+sx*f*min(r,h)*.14;
        point(rock,u,y,v,tint,light*value*rand(.79,1.13),.41*u+.23*v,.34*y+.18*v);
      }
      if(prev!==undefined)for(let i=0;i<count;i++){
        const j=(i+1)%count;
        rock.indices.push(prev+i,first+i,prev+j,prev+j,first+i,first+j);
      }
      prev=first;
    }
    const px=x+lean*r,pz=z+pitch*r,py=base+(top-base)*(peak+.033);
    const cap=point(rock,px,py,pz,tint,1.35,.41*px+.23*pz,.34*py+.18*pz);
    for(let i=0;i<count;i++)rock.indices.push(prev+i,cap,prev+(i+1)%count);
    return [px,py,pz];
  }
  function finishSlate(){
    const material=new T.MeshStandardMaterial({map:stone,bumpMap:stone,bumpScale:.038,vertexColors:true,roughness:.84});
    material.onBeforeCompile=s=>{
      s.uniforms.ridgeClock=clock;
      s.vertexShader='varying vec3 cliff;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ncliff=position;');
      s.fragmentShader='varying vec3 cliff;uniform float ridgeClock;\n'+s.fragmentShader
        .replace('#include <map_fragment>',`
          vec3 face=normalize(cross(dFdx(cliff),dFdy(cliff)));
          vec3 weight=pow(abs(face),vec3(3.));
          weight/=max(.001,dot(weight,vec3(1.)));
          vec3 b=cliff*vec3(.34,.18,.34);
          vec3 stone=weight.x*texture2D(map,b.zy).rgb+weight.y*texture2D(map,b.xz).rgb+weight.z*texture2D(map,b.xy).rgb;
          vec2 fold=vec2(cliff.x+cliff.z*.74,cliff.y+cliff.z*.18-cliff.x*.34);
          float fault=texture2D(map,fold*vec2(.28,.66)).r;
          float moss=smoothstep(.49,.98,face.y*.68+stone.g*.41+fault*.4);
          float tide=1.-smoothstep(.1,1.05,cliff.y+.43*stone.r+.26*fault-.45);
          float vein=texture2D(map,fold*vec2(1.42,.092)).g;
          float water=max(tide,(1.-smoothstep(.2,7.,cliff.y))*smoothstep(.45,.86,vein));
          diffuseColor.rgb*=stone*(.62+fault*.81+vein*.49);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.036,.163,.137)*stone*(.48+1.14*vein),moss*.9);
          diffuseColor.rgb+=smoothstep(.63,.95,vein*stone.r)*vec3(.089,.18,.24);
        `)
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          roughnessFactor=mix(.89,.14,water);
          float reflection=pow(max(.0,reflect(normalize(cliff-cameraPosition),face).y),2.);
          float shine=.83+.17*cos(cliff.y*17.+ridgeClock*2.3+vein*7.);
          diffuseColor.rgb*=1.-.47*water;
          diffuseColor.rgb+=vec3(.037,.17,.23)*water*(.21+reflection)*shine;
        `);
    };
    lakeDetail.rock(material,.78,.224);
    join(rock,'花崗岩の岸壁',material,true);
  }
  const branches=new T.Group();branches.name='湖岸・山林・一本松';group.add(branches);
  const bark=new T.MeshLambertMaterial({color:0x423650}),pole=new T.CylinderGeometry(.59,1,1,5,1,true);
  const V=(x,y,z)=>new T.Vector3(x,y,z);
  function twig(a,b,r){
    const m=new T.Mesh(pole,bark),dir=b.clone().sub(a);
    m.position.lerpVectors(a,b,.5);m.scale.set(r,dir.length()+r*.59,r);
    m.quaternion.setFromUnitVectors(V(0,1,0),dir.normalize());branches.add(m);
  }
  function pine(x,y,z,h,near=false){
    const lean=h*rand(-.11,.11),spread=h*rand(.14,.245),phase=rand(0,tau),n=near?25:15;
    const size=y+h*.12<1.61&&!fits(x,z,spread*1.48)?spread*.65:spread;
    const shade=new T.Color(pick([0x15354a,0x142d46,0x193343,0x132d35]));
    const tip=new T.Color(pick([0x337888,0x317764,0x45738d,0x4b5884]));
    twig(V(x,y-.31,z),V(x+lean,y+h*.92,z),h*.018);
    for(let j=0;j<n;j++){
      const f=j/n,d=.24+.74*f,a=phase+j*2.4;
      const width=size*rand(.79,1.25)*(1-.85*f);
      const c=shade.clone().lerp(tip,.15+f*f*.69).multiplyScalar(rand(.63,1.42));
      pines.spray(x+d*lean,y+d*h,z,a,-(.1-.092*f)*h,width,width*.75,c,-h*.054,rand(-.83,.83));
    }
    for(let i=0;i<6;i++){
      const u=.17+.146*i;
      pines.spray(x+u*lean,y+h*u,z,i*2.4,h*.23,.02*h,size*(.74-.59*u),
        shade.clone().lerp(tip,u**3*.64),.014*h,.1);
    }
  }
  function tuft(x,y,z,r,violet=false){
    // A low shrub can spill over the margin, but the tips must not reach
    // the hull. Keep full-sized branches on the higher shelves.
    if(y-r*.58<1.66)while(r>.081&&!fits(x,z,1.22*r))r*=.84;
    const shade=new T.Color(violet?0x294062:0x124133);
    const tip=new T.Color(violet?pick([0x8f76a9,0x628ab4,0x849ab5]):pick([0x52b48a,0x569dad,0x32928a]));
    for(let i=0;i<12;i++){
      const u=i/12;
      leaves.spray(x,y+r*u*.13,z,i*2.4,r*(u-.54),r*rand(.62,1.22),r*.55,
        shade.clone().lerp(tip,u*u*.84),r*.1,rand(-.63,.63));
    }
  }
  // A raceme has a stem, overlapping petals and smaller buds at the tip.
  // Two curved strips grow down from each branch and flex from their root.
  const wisteria=kit.paint(128,384,(c,w,h)=>{
    c.strokeStyle='#62566f';c.lineWidth=2;c.beginPath();c.moveTo(64,0);c.lineTo(64,370);c.stroke();
    for(let i=0;i<94;i++){
      const f=i/94,a=i*2.4,scale=1-f*.72;
      const u=64+42*scale*cos(a),v=13+f*354;
      c.save();c.translate(u,v);c.scale(scale,scale);c.rotate(-.64*cos(a));
      const hue=rand(224,272),value=rand(49,76)+sin(a)*8;
      const g=c.createLinearGradient(0,-9,0,26);
      g.addColorStop(0,'hsl('+hue+',39%,'+(value-31)+'%)');
      g.addColorStop(.78,'hsl('+hue+',70%,'+value+'%)');g.addColorStop(1,'#e6e5ff');
      c.fillStyle=g;c.beginPath();c.moveTo(0,-14);
      c.bezierCurveTo(14,-6,21,18,4,24);c.bezierCurveTo(-17,26,-19,-3,0,-14);c.fill();
      c.restore();
    }
  });
  wisteria.wrapS=wisteria.wrapT=T.ClampToEdgeWrapping;
  function tassel(x,y,z,h){
    const a=rand(0,PI),w=h*rand(.065,.124),hue=new T.Color(pick([0xc7b9ff,0xb2c9ff,0xe1c3ff]));
    for(const az of [a,a+PI*.5]){
      const start=blossom.positions.length/3;
      for(let i=0;i<4;i++){
        const f=i/3;
        for(const s of [-1,1])point(blossom,x+s*w*cos(az)+f*f*h*.05,y-h*f,z+s*w*sin(az),hue,.7+f,(s+1)*.5,1-f);
        const n=start+i*2;
        if(i)blossom.indices.push(n-2,n,n-1,n-1,n,n+1);
      }
    }
  }
  // Branches lean above the channel. The lowest blossom clears the
  // seated player, even where the crown reaches over the water.
  function willow(x,y,z,h,az){
    const local=(u,v,w)=>V(x+h*(u*cos(az)-w*sin(az)),y+h*v,z+h*(u*sin(az)+w*cos(az)));
    const main=[local(0,-.09,0),local(.13,.32,.03),local(.07,.51,.01),local(.42,.72,-.06),local(.46,.91,.01)];
    for(let i=1;i<5;i++)twig(main[i-1],main[i],h*(.079-.014*i));
    for(let j=0;j<7;j++){
      const f=j/7,side=j%2?1:-1;
      const bend=local(.28+f*.38,.44+f*.45,side*.26);
      const tip=local(.66+f*.29,.55+f*.48,side*rand(.24,.44));
      twig(main[j<3?2:3],bend,h*.025);twig(bend,tip,h*.015);
      for(let i=0;i<3;i++){
        const p=tip.clone().lerp(bend,i*.33);
        tuft(p.x,p.y,p.z,h*rand(.19,.31),true);
        const r=h*rand(.17,.54);
        if(p.y>3)tassel(p.x,p.y,p.z,min(r,p.y-2.33));
      }
    }
  }
  function lilies(x,y,z,r,bloom){
    const tone=new T.Color(pick([0x208471,0x326785,0x3a9183]));
    for(let i=0;i<9;i++){
      const a=i*2.4,d=r*rand(.24,.78),u=cos(a),v=sin(a);
      const n=point(reed,x,y-.04,z,tone,.32);
      point(reed,x+d*(.5*u-.15*v),y+r*.4,z+d*(.5*v+.15*u),tone,1.04);
      point(reed,x+d*u,y+r*(.12+.68*i/9),z+d*v,tone,1.54);
      point(reed,x+d*(.5*u+.15*v),y+r*.4,z+d*(.5*v-.15*u),tone,.83);
      reed.indices.push(n,n+1,n+2,n,n+2,n+3);
    }
    if(!bloom)return;
    const gem=new T.Color(0x67fafb);
    for(let j=0;j<4;j++){
      const px=x+rand(-.33,.33)*r,pz=z+rand(-.33,.33)*r,py=y+r*rand(.39,.66);
      for(let i=0;i<6;i++){
        const a=i*tau/6,d=r*rand(.093,.184);
        const n=point(flowers,px,py,pz,gem,1.62);
        point(flowers,px+cos(a-.48)*d*.74,py+d*.37,pz+sin(a-.48)*d*.74,gem,1.12);
        point(flowers,px+cos(a)*d,py+d*.79,pz+sin(a)*d,gem,.65);
        point(flowers,px+cos(a+.48)*d*.74,py+d*.37,pz+sin(a+.48)*d*.74,gem,.96);
        flowers.indices.push(n,n+1,n+2,n,n+2,n+3);
      }
    }
  }
  // The central saddle leaves sky around the top of the sanctuary.
  // Each flanking ridge is cut by narrow, shaded clefts.
  const crowns=[];
  for(let tier=0;tier<2;tier++){
    for(let j=0;j<=35;j++){
      const x=7.4+1.67*j+rand(-1,1),z=-99-14*tier+rand(-3,1.75);
      const shoulder=min(1,abs(x-23)/22);
      const h=(7+shoulder*14+tier*6)*(1+.19*cos(x*1.6)+.11*cos(.53*x));
      const ledge=spire(x,z,rand(3.1,6.36),h,true);
      if(!tier&&j%4!==1)crowns.push(ledge);
    }
  }
  function fits(x,z,r){
    if(ground(x,z)<-.06)return false;
    for(let i=0;i<16;i++){
      const a=tau*i/16;
      if(ground(x+r*1.23*cos(a),z+r*1.23*sin(a))<-.132)return false;
    }
    return true;
  }
  // A site is a point at the water's edge and a unit vector inland.
  function site(x,z,dx,dz,limit){
    for(let d=0;d<limit;d+=.116){
      const u=x+d*dx,v=z+d*dz;
      if(ground(u,v)>-.026)return {x:u,z:v,dx,dz,az:Math.atan2(-dz,-dx)};
    }
  }
  const basin=a=>site(24,-68,sin(a),-cos(a),28.6);
  const inlet=(x,side)=>site(x,-54,0,side,8.2);
  function shelf(s,r,lift,back=0){
    const {x,z,dx,dz}=s;
    for(let n=0;n<9;n++){
      const d=r*.68+n*max(.054,.158*r)+back;
      const u=x+dx*d,v=z+dz*d;
      if(fits(u,v,r))return spire(u,v,r,lift);
    }
  }
  function grove(s,canopy){
    if(!s)return;
    const {x,z,dx,dz}=s;
    const hollow=1-min(1,abs(x-24)*.092);
    const heights=canopy?1-.63*hollow:.67;
    const r=rand(.91,2.84),h=rand(1.7,6.78)*heights;
    const crest=shelf(s,r,h,rand(.1,2.17));
    if(crest){
      if(rng()<.61)pine(...crest,rand(1.96,5.72)*heights,true);
      if(rng()<.72)tuft(...crest,min(1.55,r*rand(.49,1.16)));
    }
    const tier=rand(3.42,6.06);
    if(canopy){
      const radius=rand(1.9,3.45);
      const width=shelf(s,radius,rand(4.4,13.94)*heights,tier);
      if(width&&rng()<.57)pine(...width,rand(2.39,5.8));
    }
    for(let j=0;j<3;j++){
      const back=rand(.87,canopy?11:2.68);
      const xx=x+back*dx+rand(-2,2),zz=z+back*dz+rand(-1,1);
      if(ground(xx,zz)>.27&&fits(xx,zz,.78)){
        pine(xx,ground(xx,zz)-.17,zz,rand(3.72,8.88)*heights);
      }
    }
  }
  function waterline(s){
    if(!s)return;
    const r=rand(.138,.49)+rng()**3*.868;
    const p=shelf(s,r,r*rand(.29,1.98));
    if(!p)return;
    if(rng()<.28)tuft(...p,min(1.23,r*1.36));
    if(rng()<.76)lilies(...p,min(1.18,r*1.26),rng()<.44);
    if(rng()<.22){
      const x=s.x+s.dx*.42,z=s.z+s.dz*.42;
      lilies(x,ground(x,z)-.04,z,rand(.36,.93),true);
    }
  }
  for(let i=0;i<98;i++){
    const a=(i+rng())*tau/98;
    grove(basin(a),cos(a)>-.57);
  }
  for(let i=0;i<375;i++)waterline(basin(rand(0,tau)));
  for(const side of [-1,1]){
    for(let i=0;i<18;i++)grove(inlet(-5.6+(i+rng())*1.22,side),false);
    for(let i=0;i<72;i++)waterline(inlet(rand(-5.8,16.26),side));
  }
  // Overhanging trees mark the entrance. Moss grows where fallen stone
  // meets the roots. The trunk rises on dry bedrock.
  function terrace(s,r,h){
    if(!s)return;
    const q=shelf(s,r,rand(1.21,2.31));
    if(!q)return;
    tuft(...q,r*.91);willow(...q,h,s.az);
  }
  for(const [u,k,r,h] of [[-2,-1,1.18,5.71],[1.32,1,1.21,6.25],[5.9,-1,1.03,5.45],[11.4,1,1.17,4.94]]){
    terrace(inlet(u,k),r,h);
  }
  for(const [u,r,h] of [[-.56,1.45,4.76],[-.93,1.54,6.23],[-1.24,1.26,5.55],[.71,1.41,5.82],[1.06,1.32,6.29],[1.72,1.13,5.14],[2.44,1.61,5.22],[3.13,1.06,4.28]]){
    terrace(basin(u),r,h);
  }

  // Isolated wind-pruned pines give the distant ridgeline a scale cue.
  for(const [x,y,z] of crowns){
    pine(x,y-.32,z,rand(1.45,3.3));
    if(rng()>.66)pine(x+.26,y-.57,z+.12,rand(1.26,2.34));
  }
  finishSlate();kit.batch(branches);pines.finish();leaves.finish();
  join(reed,'Shore • meadow',new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  const bloom=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  bloom.onBeforeCompile=s=>{
    s.uniforms.violetClock=clock;s.uniforms.moon=dusk;
    s.vertexShader='uniform float violetClock,moon;\n'+s.vertexShader.replace('#include <color_vertex>',
      '#include <color_vertex>\nvColor.rgb*=(1.36-.54*moon+.19*sin(violetClock*1.3+position.x+position.z));');
  };
  join(flowers,'竜の淵・星の花',bloom);
  const petals=new T.MeshLambertMaterial({map:wisteria,alphaTest:.34,side:T.DoubleSide,
    vertexColors:true,emissiveMap:wisteria,emissive:0x7154b8,emissiveIntensity:.68});
  petals.onBeforeCompile=s=>{
    s.uniforms.violetClock=clock;
    s.vertexShader='uniform float violetClock;\n'+s.vertexShader.replace('#include <begin_vertex>',
       '#include <begin_vertex>\ntransformed.xz+=vec2(.09,.057)*pow(1.-uv.y,2.)*sin(violetClock*1.7+position.z*.7+position.x*.61);');
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;');
  };
  join(blossom,'竜の淵・風に揺れる山藤',petals);
  return (t,night)=>{clock.value=t;dusk.value=night;};
};
