'use strict';
// Local origin = (48, 52) in the design plan. The same height function drives
// the mesh, collision checks, and the small compass chart.
window.lakeWorld = (() => {
  const T=THREE, {sin,cos,max,min,hypot}=Math;
  const clamp=(x,a,b)=>max(a,min(b,x));
  const shallows=(x,z)=>max(z-1+sin(x*.53)*.23+sin(x*1.52)*.08, z>3?z-1:-10,
    -x-22+sin(z*.58)*1.6+sin(z*.18)*2.5,
    x-24+sin(z*.55)*1.5+sin(z*.24)*3,
    -z-44+sin(x*.4)*1.6+cos(x*.16)*2);
  // Cut the northwest pass through the old shoreline, sharing a single
  // bed between both reaches. Signed distances are in lake metres.
  const basin=(x,z)=>hypot((x+20)*1.082,z+55.5)-15.8+.42*sin(x*1.2+z*.52)+.32*sin(z*1.32-x*.8);
  const pass=(x,z)=>hypot(x+16.5,z-clamp(z,-52,-35))-5.7+.32*cos(z*1.24);
  // The eastern cut connects the two basins, leaving a dry ridge between
  // the deep pool and the lower lake. Only the west pass opens to the south.
  // Leave a turnable channel behind the arch and both outer colonnades.
  const pool=(x,z)=>hypot((x-24)*(x>24 ? .872 : .952),(z+68)*(z< -68 ? .73 : 1))-20+.31*sin(.91*x+.41*z)+.28*cos(1.4*z-.53*x);
  const cut=(x,z)=>hypot(x-clamp(x,-15,19),z+54)-5+.27*cos(x*.9);
  const eastern=(x,z)=>min(pool(x,z),cut(x,z));
  const oldBank=(x,z)=>z> -29?shallows(x,z):min(shallows(x,z),basin(x,z),pass(x,z),eastern(x,z));
  // Connected western inlet. Its narrowest bend has room for two oars.
  const coveBed=(x,z)=>min(
    hypot((x+44)*.878,z+14)-13.7+.49*sin(.85*x+.48*z)+.32*cos(1.32*z-.11*x),
    hypot(x-clamp(x,-42,-14),z+10.5+.61*sin((x+23)*.37))-5.7+.27*sin(1.26*x));
  // A wide sand shelf and a meandering cut north of the little white islet.
  const beachBed=(x,z)=>min(
    hypot((x-45)*.795,z+14.5)-14+.52*sin(.56*x-.34*z)+.27*cos(x*.77+z*.97),
    hypot(x-clamp(x,16,41),z+16.4+.79*sin(.34*(x-19)))-5.34+.27*cos(x*1.06));
  // The flooded forest is separated from the falls by a continuous ridge.
  // Its only entrance is the bend beyond the two willows in the cove.
  const hollowBed=(x,z)=>min(
    hypot((x+56)*.94,z+50)-15+.43*sin(.59*x-.28*z)+.36*cos(.81*z+.36*x),
    hypot(x+47.45+.64*cos((z+29)*.46),z-clamp(z,-42,-22))-4.6+.24*sin(z*1.13));
  const inHollow=(x,z)=>x< -37.4&&z<=-31&&z> -80;
  const hollowMix=(x,z)=>smooth(clamp((z+81)/10,0,1))*smooth(clamp((-x-36.5)/5,0,1))*smooth(clamp((-z-23)/13,0,1));
  const hollowObstacles=[];
  // A stone sill in the main lake. The same metres drive the dry rock,
  // pressure waves, chart, hull, route finder and safe casting sectors.
  const straitRocks=[
    [-4.15,-32.85,2.18,2.55],[4.25,-34.5,2.15,1.92],
    [2.89,-31.45,.87,.71],[-3.3,-28,.68,.44],[.4,-40,1.4,1.13],
    [-7.28,-27.15,1.32,1.21],[8.65,-28.72,.87,.68],[6.97,-38.75,1.27,1.08]
  ];
  const inStrait=(x,z)=>z<=-22&&z>=-41.5&&x>=-10.4&&x<=11.3;
  const straitMix=(x,z)=>smooth(clamp((14-Math.abs(x))*.2,0,1))*
    smooth(clamp((-z-19)/6,0,1))*smooth(clamp((z+45)*.2,0,1));
  // The lagoon drains through the existing sandstone gate into a glacial
  // basin. The bends keep the two headlands in silhouette on the approach.
  function channel(x,z,a,b,u,v,w){
    const dx=u-a,dz=v-b,f=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz),0,1);
    return hypot(x-a-dx*f,z-b-dz*f)-w;
  }
  function blueBed(x,z){
    const s=hypot((x-84)*.915,z+49)-28.15+.74*sin(.46*x+.18*z)+.49*sin(.65*z-.32*x)+.21*sin(x*1.22+.63*z);
    const north=4.36-hypot((x-82)*1.05,(z+75)*.59);
    const east=5.58-hypot((x-112)*.7,z+39.5+.27*(x-104));
    const lake=max(s,north+.27*sin(x*1.64+.52*z),east+.31*cos(z*1.76+x*.6));
    if(x>74||z< -51)return lake;
    return min(lake,channel(x,z,48.22,-21.2,54.17,-35.29,3.43),
      channel(x,z,55.47,-36.09,66,-42,4.8));
  }
  const inBlue=(x,z)=>x>48.3&&(z< -32.3||x>64.5);
  const blueMix=(x,z)=>smooth(clamp((x-47.5)/10,0,1))*max(smooth(clamp((-z-26)/13,0,1)),smooth(clamp((x-60)/9,0,1)));
  const blueObstacles=[[46.76,-30.94,1.97],[56.55,-26.82,2.34],[58.31,-26.68,1.77]];
  // The north channel follows the granite divide between the falls and the ruins.
  // Its bend opens onto a sheltered outer ring around the fast central current.
  const eddyRocks=[[-37.6,-104.7,2.07,4.9],[-38.87,-101.9,1.18,1.72],[-13.48,-114.67,2.21,5.82],[-11.06,-112.17,1.27,2.37],[-38.1,-117.9,1.67,2.47],[-23.3,-122.85,1.33,2.05],[-10.91,-102.47,1.17,1.47],[-33.2,-94.09,1.16,1.57]];
  const eddyRadius=(x,z)=>hypot(x+24,z+107);
  const eddyMix=(x,z)=>smooth(clamp((-z-74)/19,0,1))*smooth(clamp((5-x)/8,0,1));
  function eddyBed(x,z){
    if(z> -33||x>5||x< -57)return 20;
    const pool=hypot((x+24)*.875,z+107)-21+.41*sin(.73*x-.46*z)+.37*cos(z*.65+.3*x)+.18*cos(1.74*x+.54*z);
    if(z< -99||x< -22)return pool;
    const pass=channel(x,z,-2.47,-37,-1.65,-77.7,3.36)+.18*sin(.76*z);
    return min(pool,pass,channel(x,z,-1.65,-77.7,-11.6,-92.3,3.64),channel(x,z,-11.6,-92.3,-18,-96,4.12));
  }
  const inEddy=(x,z)=>z< -41.5&&x<2.4&&(z< -84||x> -6.38+min(0,z+77)*.81);
  function bank(x,z){
    let edge=oldBank(x,z);
    if(z< -34&&x<5)edge=min(edge,eddyBed(x,z));
    if(x< -14&&z> -36)edge=min(edge,coveBed(x,z));
    if(x< -34&&z< -18)edge=min(edge,hollowBed(x,z));
    if(x>14&&z> -39)edge=min(edge,beachBed(x,z));
    if(x>41&&z< -13)edge=min(edge,blueBed(x,z));
    return edge;
  }
  const inBeach=(x,z)=>x>23&&z> -34&&!inBlue(x,z);
  const strand=(x,z)=>smooth(clamp((x-19)*.085,0,1))*smooth(clamp((z+39)*.125,0,1))*(1-blueMix(x,z));
  const inCove=(x,z)=>x< -23.5&&z> -31;
  const inDragon=(x,z)=>z< -46&&x>=3&&x<48.3;
  const inFalls=(x,z)=>z< -41.5&&!inEddy(x,z)&&!inDragon(x,z)&&!inHollow(x,z)&&!inBlue(x,z);
  const area=(x,z)=>inEddy(x,z)?'大渦':inBlue(x,z)?'青の深み':inStrait(x,z)?'島間の瀬':inHollow(x,z)?'沈み木の淵':inDragon(x,z)?'竜の淵':inFalls(x,z)?'滝下の瀬':inCove(x,z)?'葦の入江':inBeach(x,z)?'白砂の浜':'灯りの浅瀬';
  const boatLabel=(x,z)=>z< -41.5||inBlue(x,z)||inStrait(x,z)||inHollow(x,z)||inCove(x,z)||inBeach(x,z)?area(x,z)+'・船上':'ボート';
  const smooth=v=>v*v*(3-2*v);
  const twilight=(x,z)=>smooth(clamp((x+2.6)/5.6,0,1))*smooth(clamp((x+6)/22,0,1))*smooth(clamp((-z-39)/12,0,1))*(1-smooth(clamp((x-44)*.125,0,1)));
  // Same safety margin for the keel and the route planner. Stay clear of
  // the breaking water directly under the falls, even where the bed is deep.
  function limits(x,z,pad=0){
    if(z< -35&&x<5&&eddyBed(x,z)< -pad-.72)return eddyRadius(x,z)>8.4+pad;
    if(x>44&&z< -16&&blueBed(x,z)< -pad-(x<57&&z> -35?.36:1.5))return true;
    if(x< -37&&z< -19&&hollowBed(x,z)< -pad)return true;
    if(x< -14&&z> -31&&coveBed(x,z)< -pad)return true;
    if(x>14&&z> -34&&beachBed(x,z)< -pad)return true;
    if(z< -46&&eastern(x,z)< -pad)return true;
    if(x>22-pad||z< -65+pad)return false;
    return (x>=-21+pad&&z>=-39+pad)||min(pass(x,z),basin(x,z))< -pad;
  }
  const islands=[[5,-24,2.53],[-13.7,-18.3,1.65],[16.7,-11.1,1.28],[12,-32,3.25],[-10,-35,3.7]];
  const solids=[[-5,-3,-5,1],[10,12,-5,1],[12.22,13.65,-3.85,-.83]];
  function ground(x,z) {
    const q=bank(x,z);
    const upland=clamp((-z-39)*.13,0,1)*clamp((6-x)*.1,0,1);
    const shade=twilight(x,z);
    const west=clamp((-x-18)*.14,0,1)*clamp((z+36)*.15,0,1);
    const rise=(1-west*.94*(1-clamp((q-.9)/5,0,1)))*(1-.72*shade)*min(28,max(0,Math.abs(x)-17,-z-39,z-14))*clamp(q*.72,0,1)*(1-.65*upland);
    let h=q<0?q*(.23+.46*shade):min(q*.43,.52)+rise*.12*(1+.5*sin(x+z*.43))+.03*sin(x*4*z*.1)*min(1,rise);
    if(west&&q<0){
      const shelf=q*.137+.038*sin(x*1.5+z*.6)*min(1,-q);
      h+=west*(shelf-h);
    }
    if(x< -36&&z< -23){
      const hollow=hollowMix(x,z);
      const floor=q<0?q*(.296+.021*sin(.67*x+.38*z))+.068*sin(.92*x)*cos(z)*min(1,-q):
        q*.25+max(0,q-3)*(.46+.21*sin(.36*x+.51*z))+.17*sin(x*.88+z*.6)*min(1,q);
      h+=(floor-h)*hollow*(1-smooth(clamp((q-7)*.09,0,1)));
    }
    if(x>19&&z> -39){
      const beach=strand(x,z);
      // Dunes slope up gently from the high-water mark. A shallow arc of
      // sand shelves the foreground above the deeper, cooler main channel.
      const slope=q<0?q*(.107+.012*sin(z*.5+x*.27))+.043*sin(.91*z-.34*x)*min(1,-q):
        q*.125+.075*sin(x*.77+z*.34)*cos(z*.8)*min(1,q);
      const soft=1-smooth(clamp((q-4.45)/6.5,0,1));
      // Behind the sand, round off the old steep inland ridge and keep the
      // notch open through the limestone arch toward the distant summits.
      const notch=smooth(clamp((-z-27)/5,0,1))*smooth(clamp((8-Math.abs(x-43+(z+10)*.46))*.26,0,1));
      const dune=.76+max(0,q-4.45)*(.148+.052*sin(x*.33+z*.48)+.036*cos(.43*x-.15*z));
      const inland=min(h,dune*(1-.73*notch));
      h+=(inland+(slope-inland)*soft-h)*beach;
    }
    if(x>46&&z< -29&&z> -55){
      const opening=smooth(clamp((10-Math.abs(x-43+(z+10)*.46))*.23,0,1))*
        smooth(clamp((-z-29)*.14,0,1))*smooth(clamp((z+55)*.17,0,1));
      h+=opening*(min(h,.58+.21*sin(x*.34+z*.61))-h);
    }
    if(x>42&&z< -12){
      const blue=blueBed(x,z);
      const mix=smooth(clamp((x-43)/6,0,1))*
        max(smooth(clamp((-z-20)/8,0,1)),smooth(clamp((x-60)/12,0,1)))*
        (1-smooth(clamp((blue-6)/10,0,1)));
      const deep=blueMix(x,z);
      const floor=q<0?q*(.255+.43*deep)+.08*sin(.7*x+.3*z)*min(-q,1)
        :q*(.27+.067*sin(.68*x+.37*z)+.044*sin(z*1.4-x*.76));
      h+=(floor-h)*mix;
      // The foothills are part of the distant range. Roll the terrain
      // skirt down behind the trees instead of extending the inland hills.
      if(q>2.2){
        const back=deep*smooth(clamp((x-54)/11,0,1))*smooth(clamp((q-2.2)*.135,0,1));
        const shoulder=.64+.27*sin(.158*x+.083*z)+.14*cos(z*.42-.15*x);
        h+=back*(min(h,shoulder)-h);
      }
    }
    if(z< -38&&x<5){
      const e=eddyBed(x,z),mix=smooth(clamp((5-e)/5,0,1))*smooth(clamp((-z-38)/6,0,1));
      if(mix>0){
        const depth=.35+.41*eddyMix(x,z);
        const cliff=q*(.34+.043*cos(.62*x-.79*z));
        h+=mix*((q<0?q*depth:cliff)-h);
      }
    }
    for(const [a,b,r] of islands){
      if(Math.abs(x-a)<r+9&&Math.abs(z-b)<r+9)
        h=max(h,(r-hypot(x-a,z-b)+sin(x*2+z)*.15)*.48);
    }
    if(h<-.48&&Math.abs(x)<14&&z< -19&&z> -45){
      const reach=straitMix(x,z);
      // Shallow gravel bars on the flanks of a sinuous, cooler thalweg.
      const channel=x-.81*sin((z+32)*.5);
      const bar=-1.04-.54/(1+.38*channel*channel)+.127*cos(x*1.3+.57*z)+.081*sin(.77*x-z*2.68);
      h+=reach*(max(h,bar)-h);
    }
    return h;
  }
  // A twig is a cutout across a bent strip. Each strip has its own orientation,
  // light gradient and wind response, including in the mirrored scene.
  function makeSprigs(scene,kit,pine,clock){
    const rnd=kit.rng(pine?963:846);
    const tex=kit.paint(256,256,c=>{
      function stem(x,y,u,v,w){
        c.strokeStyle='#776859';c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
      }
      function leaf(x,y,a,r){
        c.save();c.translate(x,y);c.rotate(a);
        const m=Math.floor(137+rnd()*117),w=r*(pine?.16:.29);
        c.fillStyle='rgb('+m+','+m+','+(m*.87|0)+')';
        c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(w*2,r*.43,0,r);c.quadraticCurveTo(-w*2,r*.43,0,0);c.fill();
        if(!pine){
          c.fillStyle='rgba(32,44,42,.31)';c.beginPath();c.moveTo(0,0);
          c.quadraticCurveTo(w*2,r*.43,0,r);c.fill();
        }
        c.restore();
      }
      stem(128,256,128,24,3);
      const count=pine?30:15;
      for(let j=0;j<count;j++){
        const side=j%2?1:-1,y=227-190*j/count;
        const len=Math.min(94,Math.sqrt(y-24)*10)*(.58+.37*rnd());
        const x=128+len*side,d=Math.min(y-15,22+39*rnd());
        stem(128,y,x,y-d,2.2);
        for(let i=0;i<(pine?25:10);i++){
          const u=rnd();
          leaf(128+side*u*len,y-d*u,Math.PI-side*(.76+(i%2?1:-1)*(.4+.41*rnd())),(pine?12:14)+rnd()*(pine?19:22));
        }
      }
      for(let j=0;j<19;j++)leaf(128,64-2*j,Math.PI+(rnd()-.5)*1.7,20);
    });
    tex.wrapS=tex.wrapT=T.ClampToEdgeWrapping;
    const positions=[],normals=[],colors=[],uv=[],faces=[],wind=[];
    function spray(x,y,z,az,rise,reach,w,c,sag,roll){
      const dx=cos(az),dz=sin(az),id=wind.length;
      for(const f of [0,.53,1]){
        const shade=.48+f*.96;
        for(const side of [-1,1]){
          const width=w*side*(pine&&rise>reach*1.7?1.05-f:f===0?.32:1);
          positions.push(x+reach*f*dx+dz*width,y+rise*f+(f===.53?sag:0)+roll*width,z+reach*f*dz-dx*width);
          normals.push(dx*.64,.54+.39*f,dz*.64);
          colors.push(c.r*shade,c.g*shade,c.b*shade);
          uv.push(side===1?1:0,f);wind.push(f*.048);
        }
      }
      for(const q of [id,id+2])faces.push(q,q+1,q+2,q+1,q+3,q+2);
    }
    function finish(){
      const g=new T.BufferGeometry();
      for(const [name,data,size] of [['position',positions,3],['normal',normals,3],['uv',uv,2],['color',colors,3],['sway',wind,1]])
        g.setAttribute(name,new T.Float32BufferAttribute(data,size));
      g.setIndex(faces);
      const m=new T.MeshLambertMaterial({map:tex,alphaTest:.36,side:T.DoubleSide,vertexColors:true});
      m.onBeforeCompile=s=>{
        s.uniforms.seasonClock=clock;
        s.vertexShader='attribute float sway; uniform float seasonClock;\n'+s.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\ntransformed.xz+=sway*vec2(1.,.48)*(sin(position.z+position.x*.61+seasonClock*1.44)+.32*sin(position.y*4.1+seasonClock*3.1));');
        s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;');
        lakeBotany.canopy(s);
      };
      const mesh=new T.Mesh(g,m);mesh.receiveShadow=true;
      mesh.name=pine?'松の枝葉':'枝先の木の葉';scene.add(mesh);
    }
    return {spray,finish};
  }
  // Split the large static meshes into cells without duplicating vertex
  // buffers. The eye, shadow and mirror cameras cull their own hidden cells.
  function partition(mesh,edge){
    const g=mesh.geometry, p=g.attributes.position, ix=g.index.array;
    const cells=new Map(),point=new T.Vector3();
    for(let i=0;i<ix.length;i+=3){
      const a=ix[i],b=ix[i+1],c=ix[i+2];
      const x=Math.floor(p.getX(a)/edge),z=Math.floor(p.getZ(a)/edge);
      const key=x+z*256;
      if(!cells.has(key))cells.set(key,{indices:[],box:new T.Box3()});
      const cell=cells.get(key);
      cell.indices.push(a,b,c);
      cell.box.expandByPoint(point.fromBufferAttribute(p,a));
      cell.box.expandByPoint(point.fromBufferAttribute(p,b));
      cell.box.expandByPoint(point.fromBufferAttribute(p,c));
    }
    const group=new T.Group();group.name=mesh.name;
    mesh.parent.add(group);mesh.removeFromParent();
    for(const {indices,box} of cells.values()){
      const tile=new T.BufferGeometry();
      for(const [key,attr] of Object.entries(g.attributes))tile.setAttribute(key,attr);
      tile.setIndex(indices);
      tile.boundingBox=box.expandByScalar(.11);
      tile.boundingSphere=tile.boundingBox.getBoundingSphere(new T.Sphere());
      const part=new T.Mesh(tile,mesh.material);
      part.castShadow=mesh.castShadow;part.receiveShadow=mesh.receiveShadow;
      group.add(part);
    }
  }
  function build(scene,kit){
    const clock={value:0},pine=makeSprigs(scene,kit,true,clock),forest=kit.rng(4546);
    const rnd=kit.rng(701), pick=a=>a[Math.floor(rnd()*a.length)], tau=2*Math.PI;
    const staticGroup=new T.Group();scene.add(staticGroup);
    const tex=kit.paint(512,512,(c,w,h)=>{
      c.fillStyle='#e9dfca';c.fillRect(0,0,w,h);
      for(let i=0;i<25000;i++){
        c.fillStyle=rnd()<.4?'rgba(255,255,243,.44)':'rgba(65,36,18,.16)';
        c.beginPath();c.ellipse(rnd()*w,rnd()*h,.4+rnd()**4*8,.6+rnd()**5*4,rnd()*3,0,tau);c.fill();
      }
    });
    const extension=106*84/348,extra=kit.rng(711);
    // Keep the metre grid and lake texture coordinates stable as the eastern
    // shore grows. Independent grain seeds avoid shifting the other reaches.
    const cols=157,w=86*cols/292,western=kit.rng(28911),woods=kit.rng(97812);
    const eastCols=290,e=86*eastCols/292,dunes=kit.rng(45230),alpine=kit.rng(37370);
    tex.repeat.set(20*(86+w+e)/86,27*(106+extension)/106);tex.offset.x=-20*w/86;
    const tg=new T.PlaneGeometry(86+w+e,106+extension,292+cols+eastCols,348+84);
    tg.rotateX(-Math.PI/2);tg.translate((e-w)/2,0,-12-extension/2);
    const attr=tg.attributes.position, colors=[];
    for(let i=0;i<attr.count;i++){
      // Spread the outermost vertices into a continuous skirt beyond the
      // visible mountains. The lake itself retains its dense, regular grid.
      let x=attr.getX(i),z=attr.getZ(i);
      x+=max(0,x-121)*.52+max(0,x-124)**2*5-max(0,-x-83)**2*3;
      // Stretch only the northern strip behind the west bank. Keep the
      // original grid under the ruins and along the glacial lake.
      const northWing=smooth(clamp((6-x)*.2,0,1));
      const skirt=max(0,-z-78)*.85+max(0,-z-87)**2*9;
      z+=max(0,z-32)**2-skirt*(1-northWing)-(max(0,-z-70)*2.36+max(0,-z-89)**2*22)*northWing;
      attr.setX(i,x);attr.setZ(i,z);
      const h=ground(x,z);
      const level=h<.02?1:0;
      const column=i%(293+cols+eastCols);
      const grain=column>=293+cols+118?alpine:column<cols-106?woods:column<cols?western:column>=293+cols?dunes:i<84*(293+cols+eastCols)?extra:rnd;
      attr.setY(i,h+level*(grain()-.5)*.034);
      const m=sin(x*.65+cos(z*.9))+sin(z*2.5+x)+cos(x*2+z*.5)+grain();
      let a=new T.Color(0x9aab4c).lerp(new T.Color(0x467343),clamp(.3+m*.19,0,1));
      if(h<.55)a.lerp(new T.Color(0xf5d489),clamp(1-h*2.4+m*.18,0,1));
      const path=min(hypot((x-3)/1.15,z-5.1)-1.6,Math.abs(z-3.6-.75*sin(x))-.44,Math.abs(x-3-sin(z))-.62);
      if(z>1)a.lerp(new T.Color(0xdbac72),clamp(.78-path*1.65+grain()*.4,0,1));
      if(z< -38&&x<6)a.lerp(new T.Color(0x254f45),clamp((-z-38)*.12,0,1)*clamp((6-x)*.1,0,1)*clamp(.61+.16*m+min(0,h),0,.82));
      if(h<0)a.lerp(new T.Color(0x42867c),clamp(-h*.36+.08*m,0,1));
      if(z< -39&&x> -6)a.lerp(new T.Color(h<0?0x132145:0x203648),twilight(x,z)*clamp(.85+.07*m,0,1));
      if(x< -36&&z< -23){
        const hollow=hollowMix(x,z),wet=clamp(.8-h*2.1,0,1);
        const peat=new T.Color(0x58733a).lerp(new T.Color(0x827056),clamp(wet+.17*m,0,1));
        peat.lerp(new T.Color(0x274443),clamp(-h*.66,0,1));
        a.lerp(peat.multiplyScalar(.77+.08*m),hollow);
      }
      if(x>19&&z> -39){
        const beach=strand(x,z);
        const sand=new T.Color(0xfff7e6).lerp(new T.Color(0xffe9ba),clamp(.28+m*.13,0,1));
        const wash=1-clamp(1.6*Math.abs(h+.078),0,1);
        sand.multiplyScalar((1-.26*wash)*(.99+m*.021));
        a.lerp(sand,beach*(1-smooth(clamp((h-.49+.094*m)/.62,0,1))));
      }
      if(h<0&&Math.abs(x)<14&&z< -19&&z> -45){
        const slate=new T.Color(0x90b6ab).lerp(new T.Color(0x65757c),clamp(.45+.14*m,0,1));
        a.lerp(slate,straitMix(x,z)*smooth(clamp(-h*2,0,1)));
      }
      if(x>47&&z< -15){
        const blue=blueMix(x,z),slate=new T.Color(0x97a792).lerp(new T.Color(0x426d76),clamp(-h*.38+.08*m,0,1));
        if(h>0)slate.lerp(new T.Color(0x425b35),clamp(h*1.33+.18*m,0,1));
        a.lerp(slate,blue);
      }
      if(z< -42&&x<3){
        const stone=new T.Color(h<0?0x124858:0x48655b);
        a.lerp(stone.multiplyScalar(.91+.11*m),smooth(clamp((3-eddyBed(x,z))*.31,0,1)));
      }
      a.multiplyScalar(.82+grain()*.26).toArray(colors,3*i);
    }
    tg.setAttribute('color',new T.Float32BufferAttribute(colors,3));tg.computeVertexNormals();
    const bottom=new T.Mesh(tg,new T.MeshStandardMaterial({map:tex,vertexColors:true,roughness:.96}));
    beachSandMaterial(bottom.material);
    bottom.name='湖床と砂浜';bottom.receiveShadow=true;scene.add(bottom);
    const dode=new T.DodecahedronGeometry(1),ico=new T.IcosahedronGeometry(1);
    const materials=new Map();
    function part(g,x,y,z,a,b,c,col){
      if(!materials.has(col))materials.set(col,new T.MeshStandardMaterial({color:col,roughness:.92}));
      const o=new T.Mesh(g,materials.get(col));o.position.set(x,y,z);o.scale.set(a,b,c);staticGroup.add(o);return o;
    }
    // Tileable fractures, horizontal strata and patina share a single
    // periodic noise basis. Reuse the height signal for surface relief.
    const grit=kit.rng(9854);
    const lattice=Float32Array.from({length:256*256},()=>grit()-.5);
    function noise(x,y,n){
      x=(x+32)*n;y=(y+32)*n;
      let u=x%1,v=y%1;
      const a=Math.floor(x)&(n-1),b=Math.floor(y)&(n-1),c=(a+1)&(n-1),d=(b+1)&(n-1);
      u*=u*(3-2*u);v*=v*(3-2*v);
      return (lattice[a+b*256]*(1-u)+lattice[c+b*256]*u)*(1-v)+(lattice[a+d*256]*(1-u)+lattice[c+d*256]*u)*v;
    }
    const stone=kit.paint(512,512,(ctx,w,h)=>{
      const img=ctx.createImageData(w,h),pixels=img.data;
      for(let i=0,k=0;i<w*h;i++,k+=4){
        const u=(i%w)/w,v=Math.floor(i/w)/h;
        const x=u+noise(u,v,8)*.041+noise(u,v,32)*.018;
        const y=v+noise(u,v,8)*.079+noise(u,v,128)*.009;
        const a=noise(x,y,4),b=noise(x,y,16),c=noise(x,y,64),d=noise(x,y,256);
        const vein=Math.abs(a+.22*b+.096*c+.046*d);
        const crack=clamp(1-vein*31,0,1);
        const structure=noise(x*.25,y,64)*.47+noise(x*.5,y,16);
        const rough=181+76*a+49*b+48*c+51*d+49*structure+31*(grit()-.5)-crack*100;
        pixels[k]=rough+14*structure;pixels[k+1]=rough+5*b;pixels[k+2]=rough-24*structure;pixels[k+3]=255;
      }
      ctx.putImageData(img,0,0);
    });
    const outcrops=new T.Group();scene.add(outcrops);
    const variants=[];
    for(let i=0;i<8;i++){
      const g=new T.IcosahedronGeometry(1,i<4?1:2);
      const p=g.attributes.position,n=g.attributes.normal;
      const color=[];
      const f=grit()*tau;
      for(let j=0;j<p.count;j++){
        const x=p.getX(j),y=p.getY(j),z=p.getZ(j);
        // Displace in object space so duplicate vertices on UV seams agree.
        const d=.14*sin(x*4+z*2+f)*cos(y*4+x*2-f)+.062*cos(z*15+x*4+f);
        const shape=a=>Math.sign(a)*(Math.abs(a)**.78+d*Math.abs(a));
        p.setXYZ(j,shape(x),shape(y),shape(z));
        const k=1.22+.48*y+.36*d;
        color.push(k,k,k);
      }
      g.computeVertexNormals();
      const normal=new T.Vector3(),smooth=new T.Vector3();
      for(let j=0;j<p.count;j++){
        normal.fromBufferAttribute(n,j);smooth.fromBufferAttribute(p,j).normalize();
        normal.lerp(smooth,.61).normalize();n.setXYZ(j,normal.x,normal.y,normal.z);
      }
      g.setAttribute('color',new T.Float32BufferAttribute(color,3));
      variants.push(g);
    }
    function boulder(x,y,z,w,h,d,col){
      const g=variants[(w>.67?4:0)+Math.floor(grit()*4)];
      const mesh=part(g,x,y,z,w,h,d,col);outcrops.add(mesh);
      return mesh;
    }
    const rockColors=[0x665f59,0x8b8169,0xa29174,0x848784,0x475a5c,0xb9a186];
    function rock(x,z,r,top=false){
      const h=ground(x,z),shape=rnd()<.6?dode:ico;
      const a=r*(.35+rnd()*.51),b=r*(.51+rnd()*.48),c=pick(rockColors);
      const m=r>.21?boulder(x,h-r*.17,z,r,a,b,c):part(shape,x,h-r*.1,z,r,a,b,c);
      m.rotation.set(rnd()*.54,rnd()*tau,rnd()*.4);
      if(top&&rnd()<.65)boulder(x,h+m.scale.y*.45,z,r*.65,r*.19,r*.52,pick([0x68803a,0x9b9a50,0x535e30]));
      if(r>.36&&h+r*.6>-.1&&h<.5) rocks.push([x,z,r*.76]);
      if(r>.31&&h+r*.49>.06)landRocks.push([x,z,r*.79]);
    }
    for(let i=0;i<1670;i++){
      const x=rnd()*47-23,z=rnd()*-17+4,h=ground(x,z);
      const r=h<0?.048+rnd()**4*.21:.05+rnd()**4*.115;
      if(z<2||Math.abs(x)>16||h<.35)rock(x,z,r);
    }
    for(let i=0;i<220;i++){
      const x=rnd()*37-19;
      if((x>-10&&x<-2)||(x>9.5&&x<12.5)||Math.abs(x-3)<2.5)continue;
      rock(x,1.42+(rnd()-.5)*1.25,.15+rnd()*.51,true);
    }
    for(const [a,b,r] of islands){
      for(let j=0;j<32;j++){
        const u=rnd()*tau,d=r*(.38+rnd()*.66);
        // Keep a grassy ring for walking; larger rocks frame the waterline.
        const size=.18+.67*rnd(),edge=d/r;
        const radius=edge<.87?.28*size:Math.min(size,r*.21);
        const spread=edge<.87?d:Math.max(d,r*.99);
        rock(a+cos(u)*spread,b+sin(u)*spread,radius,true);
      }
    }
    // Small submerged gravel beds remain clear of the keel, even in
    // the most shallow channels. Each school crosses several clusters.
    const bedRng=kit.rng(848);
    for(const [cx,cz] of [[-.28,-4.27],[1.6,-3.72],[-7,-4.2],[7,-3.4],[3.8,-6.9],[-15.4,-37.7],[-18.45,-39.6],[-12,-2.6]]){
      for(let i=0;i<53;i++){
        const az=bedRng()*tau,d=bedRng()*2.15;
        const x=cx+cos(az)*d,z=cz+sin(az)*d*.66,y=ground(x,z);
        const r=.06+bedRng()**3*.41;
        if(y>-.46)continue;
        const h=min(r*.79,-y-.34);
        const m=boulder(x,y,z,r,h,r*.81,rockColors[i%rockColors.length]);
        m.rotation.y=bedRng()*tau;
      }
    }
    // Three overlapping ridges. Their skirts start below the shoreline mesh,
    // and a shared periodic height field closes the seam of each valley.
    const ridgeColors=[0x295049,0x475e79,0x657ba2];
    const variant=kit.rng(9183);
    const mountain=(ring,angle)=>{
      const a=angle+ring*1.42+1.17;
      const profile=.73+.15*sin(6*a)+.11*sin(13*a+.4)+.072*sin(23*a+1.7)+.045*cos(61*a)+.024*sin(119*a)+.017*cos(253*a);
      const north=1-.105*sin(angle)+.21*cos(angle*4);
      const south=clamp((sin(angle)-.53)*2.8,0,1);
      return [11,20,30][ring]*north*profile+south*[3.5,6.1,8.4][ring];
    };
    for(let ring=0;ring<3;ring++){
      const n=652,rows=14,mesh=new T.PlaneGeometry(1,1,n,rows),pos=mesh.attributes.position,colors=[];
      const slope=new T.Color(ridgeColors[ring]);
      const summit=new T.Color([0x547465,0x677ca0,0x7797bd][ring]);
      for(let i=0;i<=rows;i++)for(let j=0;j<=n;j++){
        const f=(j%n)/n*tau,t=i/rows,a=f+t*.023*sin(7*f+ring);
        const d=[53,74,103][ring]-[12,29,38][ring]*t+sin(17*f+ring)*1.75+sin(f*7-2*t)*3;
        const h=mountain(ring,f);
        const y=h*(1-t)+sin(34*f+3*t)*.25-2*t+sin(f*284+t*9)*.18+sin(359*f+21*t)*.24;
        const id=i*(n+1)+j;
        const stretch=clamp((-sin(a)*.89-cos(a)*.45-.58)*4.1,0,1);
        const east=clamp((-sin(a)*.86+cos(a)*.52-.64)*4.3,0,1);
        const radius=d+max(stretch*59,east*57,clamp((-cos(a)-.68)*4.4,0,1)*54,clamp((cos(a)-.54)*3.2,0,1)*43);
        // Let the eastern cirque open onto its own, more distant summits.
        const alpineArc=smooth(clamp((cos(a)-.22)*2.7,0,1))*smooth(clamp((.54-sin(a))*4.2,0,1));
        const farNorth=smooth(clamp((-sin(a)-.74)*5.3,0,1));
        const outer=radius+alpineArc*89+farNorth*86;
        pos.setXYZ(id,cos(a)*outer,y,-14+sin(a)*outer);
        const col=slope.clone().lerp(summit,1-t).multiplyScalar(1.24);
        if(ring>0)col.lerp(new T.Color(0xfff9f3),clamp((y-[0,19,29][ring]+sin(f*26)+.75*cos(f*50))*.63,0,.96));
        col.multiplyScalar(.94+.08*cos(32*f-t*2)+.06*sin(55*f)).toArray(colors,3*id);
      }
      mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      mesh.computeVertexNormals();
      const granite=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,map:stone});
      const mountainUV=mesh.attributes.uv;
      for(let j=0;j<pos.count;j++)mountainUV.setXY(j,mountainUV.getX(j)*41,mountainUV.getY(j)*2.7);
      // Thin mountain air preserves ridgelines behind the denser shoreline haze.
      granite.onBeforeCompile=s=>{
        s.vertexShader=s.vertexShader.replace('#include <fog_vertex>','#include <fog_vertex>\n vFogDepth*=.48;');
        s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',
          '#include <map_fragment>\n diffuseColor.rgb*=vec3(1.06,1.42,1.67);');
      };
      const ridge=new T.Mesh(mesh,granite);ridge.name='遠山';scene.add(ridge);
    }

    // Loose fans of needles and grass, with a darker base where leaves overlap.
    const leafRand=kit.rng(722), blades={v:[],c:[],ix:[]};
    function leaf(x,y,z,a,w,len,lift,col){
      const n=blades.v.length/3, dx=cos(a),dz=sin(a);
      const px=x+dx*len*.42,pz=z+dz*len*.42,py=y+lift*.6;
      blades.v.push(x,y,z, px+dz*w,py,pz-dx*w, x+dx*len,y+lift,z+dz*len, px-dz*w,py,pz+dx*w);
      for(const s of [.31,.88,1.58,.77])blades.c.push(col.r*s,col.g*s,col.b*s);
      blades.ix.push(n,n+1,n+2,n,n+2,n+3);
    }
    function tuft(x,y,z,s,n,color){
      const col=new T.Color(color);
      for(let i=0;i<n;i++){
        const a=i*2.4+leafRand()*.9;
        leaf(x,y,z,a,s*(.07+.11*leafRand()),s*(.26+leafRand()*.68),s*(.48+leafRand()*.65),col);
      }
    }

    function cliff(x,z,w,h,deep) {
      const rock=boulder(x,(h-2)/2,z,w,h*.57+1,deep,pick([0x68717a,0x7a818b,0x6e7765,0x6e7678,0x928c73]));
      rock.rotation.y=variant()*tau;
      rock.rotation.z=(variant()-.5)*.22;
      const patch=boulder(x,h*.902,z,w*.7,.18+w*.15,deep*.68,pick([0x537635,0x537051,0x2d6553]));
      for(let j=0;j<3;j++){
        const az=j*2.4+x-z,r=w*(.25+.23*grit()),s=h*(.35+grit()*.31);
        boulder(x+cos(az)*w*.81,s*.46,z+sin(az)*w*.81,r,s*.65,r*.87,0x827d6b).rotation.y=az;
      }
      patch.rotation.y=rock.rotation.y*.2;
      for(let i=0;i<5;i++){
        const a=i*2.4,d=.47*leafRand();
        tuft(x+w*d*cos(a),patch.position.y+.09,z+deep*d*sin(a),.31+leafRand()*.65,5,0x62863a);
      }
    }
    for(let i=0;i<218;i++){
      const x=i<162?(i%2?1:-1)*(25+variant()*7):variant()*55-27;
      const z=i<162?12-variant()*56:-48-variant()*5;
      if(x>-28 && x<-13 && z<-37)continue;
      const w=1.1+variant()*2.35;
      const h=1+w*(.6+variant()*.8);
      if(z< -30&&min(pass(x,z),basin(x,z),eastern(x,z))<w*1.38)continue;
      // Reuse the old western bluffs on the far side of the willows.
      const shift=x< -20&&z> -34&&coveBed(x,z)<w*1.64+1.5;
      const sand=x>19&&z> -38&&beachBed(x,z)<w*1.79+4.3;
      const bluff=shift?x-39:sand?x+47:x;
      const overWater=bluff>48&&z< -15&&blueBed(bluff,z)<w*1.64+1;
      const gorgeGap=z< -39&&x> -12&&x<8&&eddyBed(x,z)<w*1.58+1.5;
      cliff(gorgeGap?-81+sin(x)*2:overWater?bluff+52:bluff< -35&&z< -20&&hollowBed(bluff,z)<w*1.9+1.9?bluff-20:bluff,z,w,h,w*.91);
    }
    const trunk=new T.CylinderGeometry(.48,1,1,6);
    function limb(a,b,r){
      const v=b.clone().sub(a),p=a.clone().lerp(b,.5);
      const mesh=part(trunk,p.x,p.y,p.z,r,v.length()+.06,r,0x5d3c28);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
    }
    // Radial branch tiers taper toward the apex. Offset the leader to keep
    // the silhouettes of overlapping spruces distinct on the horizon.
    function evergreen(x,z,size) {
      const h=ground(x,z)-.11;
      const col=new T.Color(pick([0x1e4938,0x18523b,0x2c5435,0x37624c,0x3b6538,0x355638,0x537339]));
      const tip=new T.Color(pick([0x839f47,0x82a467,0x557941,0x91ad49]));
      const az=forest()*tau,lean=(forest()-.5)*.13*size;
      const base=new T.Vector3(x,h-.24,z);
      limb(base,new T.Vector3(x+lean,h+size*.88,z),size*.019);
      const close=bank(x,z)<6||z>11, n=close?37:24;
      const breadth=(.235+forest()*.111)*size;
      for(let j=0;j<n;j++){
        const f=j/n, a=az+j*2.39, y=.27+f*.665;
        const w=(1-f*.87)*breadth;
        const hue=col.clone().lerp(tip,f**3*.47+forest()*.13).multiplyScalar(.59+.95*f+forest()*.44);
        pine.spray(x+lean*y,h+size*y,z,a,size*(-.145+.056*f+forest()*.038),w*(.73+.47*forest()),w*.76,hue,-.024*size,(forest()-.5)*1.79);
      }
      for(let j=0;j<8;j++){
        const f=j/8,dx=lean*(.18+.64*f);
        pine.spray(x+dx,h+size*(.16+f*.64),z,j*2.4,(.265-.07*f)*size,.03*size,(1-f*.89)*breadth*.55,col,.012*size,.12);
      }
      const topY=.949+.034*cos(11*az);
      for(let j=0;j<7;j++){
        const d=(.047+j*.01)*size;
        pine.spray(x+lean*.92,h+size*(topY-j*.014),z,j*2.4+az,-d*.53,d,d*.54,col,-d*.13,.63);
      }
      for(let j=0;j<3;j++)pine.spray(x+lean*.94,h+size*(topY-.052),z,j*2.09,.124*size,.013*size,.038*size,col,.005*size,.16);
    }
    for(let i=0;i<1560;i++){
      const x=variant()*82-41,z=22-variant()*80;
      if(oldBank(x,z)<.94 || Math.abs(x)<21&&z<15&&z>-36 || (x<-15&&x>-25&&z<-41))continue;
      const s=z>12?4.8:6.15;
      const displaced=x< -18&&z> -34&&coveBed(x,z)<3.2;
      const sand=x>19&&z> -38&&beachBed(x,z)<6;
      const behind=displaced?Math.max(-70,x-40):sand?min(77,x+45):x;
      const upper=behind< -35&&z< -22&&hollowBed(behind,z)<3.2;
      const submerged=behind>42&&z< -15&&blueBed(behind,z)<2.85;
      const northGap=z< -39&&behind> -11&&behind<7&&eddyBed(behind,z)<3.8;
      evergreen(northGap?-80:submerged?122+sin(z)*2:upper?-78+sin(z)*3:behind,z,2.2+variant()**1.4*s);
    }
    // Tall trees behind the roofs break the skyline without hiding the eaves.
    for(let i=0;i<62;i++){
      const x=-26+forest()*52;
      evergreen(x,16+forest()*7,5+forest()**2*8);
    }
    const V=(x,y,z)=>new T.Vector3(x,y,z);
    // A leaning, tiered pine on the small island to starboard.
    for(const [x,z,s] of [[5,-24,1],[-13.8,-18.4,.56],[12,-31,.93],[-10,-35,.85]]){
      const v=(a,b,c)=>V(x+a*s,ground(x,z)-.09+b*s,z+c*s);
      const lift=(1.93-s)/s;
      const stem=[v(0,0,0),v(.22,1+lift,0),v(-.55,2.4+lift*.68,-.08),v(-.32,3.5+lift*.56,.03)];
      for(let i=0;i<7;i++){
        const a=i*2.4;
        const root=v(.56*cos(a),-.115,.56*sin(a));
        limb(v(0,.38,0),root,.15*s);
      }
      for(let i=0;i<3;i++)limb(stem[i],stem[i+1],(.26-i*.052)*s);
      for(let j=0;j<13;j++){
        const a=tau*j/4.2,d=(2.05-j*.116)*s, p=stem[1+Math.floor(j/4.4)].clone();
        const u=p.clone().add(V(cos(a)*d,.49*s,sin(a)*d)),mid=p.clone().lerp(u,.64);mid.y-=s*.23;
        limb(p,mid,.082*s);limb(mid,u,.051*s);
        for(let m=0;m<8;m++){
          const k=m*.86;
          const w=(m===0?.92:.49)*s;
          const crown=part(ico,u.x+cos(k)*.54*s,u.y+rnd()*.36*s,u.z+sin(k)*.52*s,w,w*.51,w*.96,pick([0x224c31,0x3e6937,0x547b38,0x2d6037]));
          crown.rotation.y=rnd()*6;
          crown.scale.multiplyScalar(.75);
          for(let i=0;i<9;i++){
            const a=i*2.4+k,d=w*(.59+.67*leafRand());
            const c=new T.Color(leafRand()>.5?0x9fbc3f:0x4b8543).multiplyScalar(.85+.79*leafRand());
            pine.spray(crown.position.x,crown.position.y,crown.position.z,a,(leafRand()-.29)*w*.84,d,w*.5,c,.1*w,leafRand()-.5);
          }
        }
      }
    }
    for(const [cx,cz,r] of islands){
      for(let i=0;i<r*52;i++){
        const a=leafRand()*tau,d=leafRand()*r*.96;
        const x=cx+cos(a)*d,z=cz+sin(a)*d;
        const size=(.14+leafRand()*.37)*(d<r*.76?.43:.82);
        tuft(x,ground(x,z)-.028,z,size,7,leafRand()<.47?0x82a230:0x558432);
      }
    }
    for(let i=0;i<440;i++){
      const x=leafRand()*51-26,z=leafRand()*-43;
      if(bank(x,z)>.42 && bank(x,z)<3.5)tuft(x,ground(x,z)-.06,z,.35+leafRand()*.55,10,0x86a844);
    }
    // Curved clumps along the less sheltered banks break up the sharp
    // sand/grass transition. They stay inland from the navigable channel.
    const grass=kit.rng(488);
    for(let i=0;i<2600;i++){
      const x=grass()*52-26,z=-9-grass()*37;
      if(bank(x,z)<.23||bank(x,z)>2.92)continue;
      for(let j=0;j<11;j++){
        const a=grass()*tau,r=grass()*1.38;
        const X=x+r*cos(a),Z=z+r*sin(a),Y=ground(X,Z);
        if(Y<.02)continue;
        const hue=[0x828d31,0x355524,0x56843e,0x60833a][j%4];
        tuft(X,Y-.045,Z,.15+grass()**2*.49,6,hue);
      }
      if(ground(x,z)<.93){
        const r=.14+grass()*.45;
        boulder(x,ground(x,z)-r*.1,z,r,r*.85,r*.68,rockColors[i%6]).rotation.y=grass()*tau;
      }
    }
    for(let i=0;i<265;i++){
      const a=western()*tau,r=17.4+western()*8;
      const x=-44+cos(a)*r*1.11,z=-14+sin(a)*r;
      if(coveBed(x,z)>3.4&&bank(x,z)>2.2)evergreen(x,z,3.1+western()**1.6*6.9);
    }
    // Break the silhouette behind the dunes, keeping an open window of
    // mountain and sky through the natural arch.
    for(let i=0;i<315;i++){
      const a=dunes()*tau,r=19.4+dunes()*8;
      const x=45+cos(a)*r*1.24,z=-14.5+sin(a)*r;
      if(x>42&&z< -16&&blueBed(x,z)<2.35)continue;
      if(x>47&&z< -29&&Math.abs(x-43+(z+10)*.46)<6)continue;
      if(beachBed(x,z)>5.6&&bank(x,z)>3.4&&z> -39){
        const size=1.68+dunes()**1.8*6.44;
        evergreen(x,z,size);
      }
    }
    for(let i=0;i<395;i++){
      const a=woods()*tau,r=18.6+woods()*9.3;
      const x=-56+cos(a)*r*1.058,z=-50+sin(a)*r;
      if(bank(x,z)<2.7||x> -36.9||z> -30)continue;
      const gap=Math.abs(x+55)<3.6&&z< -64;
      evergreen(x,z,(3.9+woods()**1.27*9.7)*(gap?.43:1));
    }
    // The upper lip of the channel sits in front of the dark firs.
    // Low, wind-swept crowns leave glimpses of the high ridgeline.
    const shrub=kit.rng(372914),boughs=makeSprigs(scene,kit,false,clock);
    for(const [x,z,s,c] of [[-5.8,-45.14,3.6,0x729636],[-3.1,-44.64,4.5,0xadac30],
        [.27,-43.64,2.83,0x6a9533],[3.73,-42.3,3.4,0x9c982a],[6.89,-43.84,5.83,0xcf7626],
        [9.93,-44.05,4.2,0x929326],[12.42,-44.1,3.1,0x6d9e29],[-8.82,-44.03,4.15,0x689a40]]){
      const base=V(z< -39&&eddyBed(x,z)<1.2?-81:x,ground(x,z)-.14,z);
      const knee=base.clone().add(V(.057*s,.36*s,-.06*s));
      limb(base,knee,s*.057);
      for(let j=0;j<15;j++){
        const f=j/15,az=shrub()*.4+j*2.4,d=(.35-.26*f)*s*(.8+.43*shrub());
        const mid=knee.clone().add(V(cos(az)*d*.58,.42*s*f+.03*s,sin(az)*d*.67));
        const tip=mid.clone().add(V(cos(az)*d*.5,s*.133,sin(az)*d*.49));
        limb(knee,mid,.025*s);limb(mid,tip,.011*s);
        const hue=new T.Color(c).multiplyScalar(.63+f*.65+.26*shrub());
        for(let k=0;k<44;k++){
          const a=k*2.4,r=(.11+.17*shrub())*s;
          boughs.spray(tip.x,tip.y,tip.z,a,(shrub()-.45)*r*1.46,r,r*.66,hue,r*.17,shrub()-.5);
        }
      }
    }
    boughs.finish();
    // Frame the main channel with low grasses, leaving the existing islands walkable.
    for(const [u,v,r] of [[-10,-35,3.7],[12,-32,3.25],[5,-24,2.53]]){
      for(let i=0;i<90;i++){
        const theta=shrub()*tau,d=r*(.37+.57*shrub());
        const x=u+d*cos(theta),z=v+d*sin(theta);
        for(let j=0;j<4;j++){
          const a=x+.36*shrub()-.18,b=z+.32*shrub()-.16,h=ground(a,b);
          if(h>.07)tuft(a,h-.043,b,.09+shrub()*.21,7,[0x7f9420,0x9ca73d,0x3c7121,0x538533][j]);
        }
      }
    }
    const fans=new T.BufferGeometry();
    fans.setAttribute('position',new T.Float32BufferAttribute(blades.v,3));
    fans.setAttribute('color',new T.Float32BufferAttribute(blades.c,3));
    fans.setIndex(blades.ix);fans.computeVertexNormals();
    const tufts=new T.Mesh(fans,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
    tufts.material.onBeforeCompile=s=>lakeBotany.canopy(s,true);
    tufts.name='島と岸辺の草';scene.add(tufts);

    // Bake contact shading under each crown and at the foot of the rock face.
    for(const mat of materials.values())mat.vertexColors=true;
    kit.batch(outcrops);
    outcrops.name='花崗岩の岸壁';
    for(const mesh of outcrops.children){
      const {position:p,uv}=mesh.geometry.attributes;
      for(let j=0;j<p.count;j++)uv.setXY(j,p.getX(j)*.38+p.getZ(j)*.29,p.getY(j)*.36-p.getZ(j)*.18);
      const mat=mesh.material;
      mat.map=stone;mat.bumpMap=stone;mat.bumpScale=.028;
      mat.onBeforeCompile=s=>{
        s.vertexShader='varying vec3 cliffPoint;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncliffPoint=position;');
        s.fragmentShader='varying vec3 cliffPoint;\n'+s.fragmentShader
          .replace('#include <map_fragment>',`
            // Triplanar projection keeps the grain at the same scale on
            // horizontal shelves and steep walls, even at grazing angles.
            vec3 n=abs(normalize(cross(dFdx(cliffPoint),dFdy(cliffPoint))));
            n=pow(n,vec3(3.));
            n/=max(.001,dot(n,vec3(1.)));
            vec3 uvw=cliffPoint*.42;
            vec3 granite=n.x*texture2D(map,uvw.zy).rgb
                        +n.y*texture2D(map,uvw.xz).rgb
                        +n.z*texture2D(map,uvw.xy).rgb;
            diffuseColor.rgb*=granite;`)
          .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
            float fleck=texture2D(map,(uvw.xy+uvw.z*vec2(.59,-.31))*4.11).g;
            float moss=smoothstep(.61,.85,(vec4(normal,0.)*viewMatrix).y*.77+fleck*.4)*smoothstep(.05,.65,cliffPoint.y);
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.g*vec3(.62,1.,.27),moss*.9);
            float wet=1.-smoothstep(-.05,.48,cliffPoint.y+(fleck-.5)*.16);
            roughnessFactor=mix(roughnessFactor,.19,wet);
            diffuseColor.rgb*=mix(.82+fleck*.44,.42+fleck*.33,wet);
          `);
      };
      lakeDetail.rock(mat,.84,.396);
    }
    for(const g of [dode,ico,trunk]){
      const pos=g.attributes.position;
      const colors=[];
      for(let i=0;i<pos.count;i++){
        const t=pos.getY(i),k=.82+.43*t+.13*leafRand();
        colors.push(k,k,k);
      }
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    }
    kit.batch(staticGroup);
    pine.finish();
    for(const mesh of staticGroup.children){
      const {position:p,uv}=mesh.geometry.attributes;
      for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)*.47+p.getZ(i)*.38,p.getY(i)*.52+p.getZ(i)*.21);
      mesh.material.map=stone;
    }
    staticGroup.name='湖岸・山林・一本松';
    const grove=scene.getObjectByName('松の枝葉');
    for(const mesh of [bottom,grove,...outcrops.children,...staticGroup.children]){
      if(mesh?.geometry?.index?.count>192000)partition(mesh,22);
    }
    const gorge=createGorge(scene,kit,ground,stone);
    const cascade=createCascade(scene,kit);
    const cliffs=createDragonCliffs(scene,kit,ground,stone);
    const ruins=createDragonRuins(scene,kit,stone,(x,z,r)=>ruinFootprints.push([x,z,r]));
    const serpent=createLeviathan(scene,kit);
    const veil=createPoolMist(scene,kit);
    return (t,night,wet=false,focus=null,passage=t,pose=null)=>{
      lakeDetail.rain(scene.userData.skyBlend?.rain??wet);
      const amount=focus?twilight(focus.x,focus.z):0;
      cliffs(t,night,amount);
      ruins(t,night,amount);
      scene.userData.serpent=serpent(passage,night,amount,pose);
      veil(t,amount,night);
      clock.value=t;
      gorge(t,night);
      cascade(t,night,wet);
    };
  }
  const rocks=[],landRocks=[],ruinFootprints=[];
  // Hull sampled as a rounded capsule. The oars are lifted next to the dock.
  function blocked(x,z,r,fishing=false) {
    if(z< -81&&x<4){
      // The hull stays on the shoulder. The fishing line can cross the outer rip.
      if(eddyRadius(x,z)<(fishing?3.66:8.4)+r)return true;
      for(const [a,b,size] of eddyRocks)if((x-a)**2+(z-b)**2<(r+size+.19)**2)return true;
    }
    if(ground(x,z)>-.216||(!limits(x,z)&&!(fishing&&eddyRadius(x,z)<8.41)))return true;
    for(const [a,b,c,d] of solids)if((x-clamp(x,a,b))**2+(z-clamp(z,c,d))**2<r*r)return true;
    if(z< -45&&x>0)for(const [a,b,size] of ruinFootprints)if((x-a)**2+(z-b)**2<(r+size)**2)return true;
    if(x>40)for(const [a,b,size] of blueObstacles)
      if((x-a)**2+(z-b)**2<(r+size)**2)return true;
    if(Math.abs(x)<13&&z< -23&&z> -44)for(const [a,b,size] of straitRocks)
      if((x-a)**2+(z-b)**2<(r+size+.09)**2)return true;
    if(x< -36&&z< -24)for(const [a,b,size] of hollowObstacles)
      if((x-a)**2+(z-b)**2<(r+size)**2)return true;
    for(const [a,b,size] of rocks)if((x-a)**2+(z-b)**2<(r+size)**2)return true;
    return false;
  }
  return {build,ground,limits,inEddy,eddyRocks,eddyMix,eddyBed,eddyRadius,inBlue,blueMix,blueBed,blueObstacles,inStrait,straitMix,straitRocks,inHollow,hollowBed,hollowMix,hollowObstacles,inBeach,beachBed,strand,inCove,coveBed,inFalls,inDragon,area,boatLabel,twilight,ruinFootprints,solids,islands,blocked,makeSprigs,landRocks};
})();
