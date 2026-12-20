'use strict';
// +Z follows the swim path. Each swimmer has its own waterline and upper-body rig.
// Geometry, markings and animation are generated once, locally, in metres.
window.createVisitorWater=function(kit,kind,post,variant=0){
  const T=THREE,{sin,cos,PI,abs,max,min,sqrt,pow}=Math;
  const pale=variant===1;
  const rng=kit.rng(4927),v=(...a)=>new T.Vector3(...a),col=hex=>new T.Color(hex);
  const root=new T.Group(),sides=[-1,1],waterPoint=v();
  root.name=kind==='duck'?'マガモの親子':'貝がらのカワウソ';
  const clamp=x=>min(1,max(0,x)),blink=t=>1-.97*pow(max(0,cos(t*1.33+.49*sin(t*1.6))),190);
  function joint(parent,x=0,y=0,z=0){
    const o=new T.Group();o.position.set(x,y,z);parent.add(o);return o;
  }
  function mesh(parent,g,m,x=0,y=0,z=0){
    const obj=new T.Mesh(g,m);obj.position.set(x,y,z);parent.add(obj);return obj;
  }
  const flat=new T.MeshBasicMaterial({color:0xfff9db});
  const mat=color=>new T.MeshStandardMaterial({color,roughness:.83});
  const skin=new T.MeshStandardMaterial({vertexColors:true,roughness:.79});
  function oval(parent,m,x,y,z,w,h,d,n=14){
    return mesh(parent,new T.SphereGeometry(1,n,n/2).scale(w,h,d),typeof m==='number'?mat(m):m,x,y,z);
  }
  function curve(parent,m,r,pts){
    const path=new T.CatmullRomCurve3(pts.map(a=>v(...a)));
    mesh(parent,new T.TubeGeometry(path,8,r,5),typeof m==='number'?mat(m):m);
  }
  // The base coat and individual tips use the same colour field, keeping the
  // eye stripes and throat markings continuous right to the fuzzy silhouette.
  function pelt(parent,x,y,z,w,h,d,n,strands,paint){
    const g=new T.SphereGeometry(1,n,n/2),p=g.attributes.position,cc=[];
    for(let i=0;i<p.count;i++){
      const c=paint(p.getX(i),p.getY(i),p.getZ(i)).multiplyScalar(.81+.19*rng());
      cc.push(c.r,c.g,c.b);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(cc,3));
    g.scale(w,h,d);mesh(parent,g,skin,x,y,z);
    if(!strands)return;
    const pos=[],norm=[],colors=[],indices=[];
    for(let i=0;i<strands;i++){
      const b=2*rng()-1,q=PI*2*rng(),a=sin(q)*sqrt(1-b*b),c=cos(q)*sqrt(1-b*b);
      const normal=v(a/w,b/h,c/d).normalize();
      const u=v(cos(q),0,-sin(q)).multiplyScalar(.0013+.0016*rng());
      const foot=v(x+w*a,y+h*b,z+d*c),tip=foot.clone().addScaledVector(normal,.002+.006*rng());
      tip.z-=.003+rng()*.005;tip.y-=.003*rng();
      const tint=paint(a,b,c).multiplyScalar(.56+1.13*rng());
      const base=i*3;
      pos.push(foot.x-u.x,foot.y,foot.z-u.z,foot.x+u.x,foot.y,foot.z+u.z,tip.x,tip.y,tip.z);
      for(const gain of [.8,.8,1.22]){
        norm.push(normal.x,normal.y,normal.z);colors.push(tint.r*gain,tint.g*gain,tint.b*gain);
      }
      indices.push(base,base+1,base+2,base+2,base+1,base);
    }
    const fur=new T.BufferGeometry();
    for(const [key,arr] of [['position',pos],['normal',norm],['color',colors]])
      fur.setAttribute(key,new T.Float32BufferAttribute(arr,3));
    fur.setIndex(indices);mesh(parent,fur,skin);
  }
  function eyes(parent,x,y,z,r,yaw){
    const g=joint(parent,0,y,0);
    for(const sign of sides){
      const eye=joint(g,sign*x,0,z);eye.rotation.y=sign*yaw;eye.scale.setScalar(r);
      oval(eye,0x402219,0,0,0,1.13,1.11,.62);
      oval(eye,0x170e0e,0,.03,.16,1,1,.67,20);
      oval(eye,0x9c5827,0,-.21,.2,.89,.77,.66);
      oval(eye,0x120c14,0,.075,.32,.83,.84,.64,20);
      oval(eye,flat,-.29,.36,.91,.201,.21,.093,10);
      oval(eye,flat,.44,-.19,.896,.091,.092,.055,8);
    }
    return kit.batch(g);
  }
  // Narrow daylight catching the two sides of a bow wave. The larger ripples
  // use the lake renderer so the real reflected trees and sun bend with them.
  function wake(parent,depth,width){
    const g=joint(parent),foam=new T.MeshBasicMaterial({color:0xcbe9e1,side:T.DoubleSide});
    for(const s of sides){
      for(let lane=0;lane<2;lane++){
        const vertices=[],index=[];
        for(let j=0;j<=30;j++){
          const u=j/30,angle=.12+1.92*u;
          const x=s*(sin(angle)*width*(1+.16*lane)+u*u*.091);
          const z=depth*cos(angle)*(1+.14*lane)-u*u*u*.31;
          const w=sin(PI*u)*(.0035+.0038*rng())*(lane?.58:1);
          vertices.push(x-w,.002,z-w,x+w,.002,z+w);
          const a=j*2;
          if(j>0&&(lane===0||rng()>.27))index.push(a-2,a-1,a,a-1,a+1,a);
        }
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(index);mesh(g,geo,foam);
      }
      for(let j=0;j<12;j++){
        const u=rng(),r=.003+.007*rng();
        oval(g,foam,s*(width+.088*u+.039*rng()),.002,-u*.41,r,.002,r*1.6,6);
      }
    }
    kit.batch(g);g.children.forEach(c=>{c.castShadow=c.receiveShadow=false;});
    let next=0,last=0;
    return (t,swim,power)=>{
      // Sitting down again can restart the terrace clock on a cached model.
      if(t<last)next=0;
      last=t;
      g.scale.set(1+.039*sin(t*4.7),1,.94+.08*cos(3.39*t)+swim*.25);
      g.visible=swim>.01;
      if(post&&t>=next){
        next=t+(power>.28?1.36-.67*swim:2.71)+.1*rng();
        parent.getWorldPosition(waterPoint);
        post.ripple(waterPoint.x,waterPoint.z,t,power*(.43+.62*swim));
      }
    };
  }
  function feathers(){
    const map=kit.paint(512,512,(ctx,w,h)=>{
      ctx.fillStyle='#643625';ctx.fillRect(0,0,w,h);
      for(let row=-2;row<10;row++)for(let j=-1;j<=18;j++){
        const x=j*32+(row%2)*16,y=row*51;
        ctx.save();ctx.translate(x,y);
        ctx.beginPath();ctx.moveTo(-17,0);ctx.bezierCurveTo(-18,29,-14,55,0,63);
        ctx.bezierCurveTo(15,55,18,29,17,0);
        ctx.fillStyle=rng()>.5?'#d8a571':'#f4c18a';ctx.fill();
        ctx.beginPath();ctx.moveTo(-14,0);ctx.bezierCurveTo(-14,22,-13,48,0,53);
        ctx.bezierCurveTo(13,47,14,27,14,0);
        ctx.fillStyle=rng()>.5?'#643521':'#442620';ctx.fill();
        ctx.lineWidth=1.5;ctx.strokeStyle='#edb97d';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,52);ctx.stroke();
        ctx.lineWidth=.75;ctx.strokeStyle='#eda76f70';
        for(let i=0;i<33;i++){
          ctx.beginPath();ctx.moveTo(0,i+6);ctx.lineTo((i%2?1:-1)*(13+rng()*4),i+13+rng()*7);ctx.stroke();
        }
        ctx.restore();
      }
    });
    return new T.MeshStandardMaterial({map,roughness:.85});
  }
  const plumage=kind==='duck'?feathers():null;
  function bib(parent){
    // A continuous oval cross-section from the breast to the nape.
    const g=new T.LatheGeometry([[.01,-.036],[.087,-.01],[.129,.012],[.158,.06],
      [.157,.094],[.15,.12],[.137,.145],[.119,.17],[.108,.19],[.104,.214],[.104,.24],
      [.104,.266],[.106,.288],[.101,.32],[.074,.356],[0,.381]].map(([r,y])=>new T.Vector2(r,y)),42);
    const p=g.attributes.position,cc=[];
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      p.setZ(i,z+.155+.058*clamp(y*3));
      const h=clamp((y-.042)*3.4),flank=clamp(abs(x)*10.1+max(-z,0)*6.2-.433);
      const tone=col(0xa96840).lerp(col(0xffe2aa),h)
        .lerp(col(0x7a422b),flank*.69)
        .multiplyScalar(.845+rng()*.22);
      if(pale)tone.lerp(col(0xfff5d5),clamp((.048-abs(y-.216+.014*cos(x*20)))*50));
      cc.push(tone.r,tone.g,tone.b);
    }
    g.computeVertexNormals();g.setAttribute('color',new T.Float32BufferAttribute(cc,3));
    mesh(parent,g,skin);
  }
  function mallard(i){
    const chick=i>0,frame=joint(root),body=joint(frame),phase=i*1.66;
    if(chick)frame.scale.setScalar(.58-.027*i);
    const trail=wake(frame,.321,.216);
    const whiteChick=pale&&i===2;
    const brown=whiteChick?0xa4927c:chick?0x774426:0x573327;
    const sand=whiteChick?0xfffdf1:chick?0xffce43:pale?0xf9dbac:0xf0c98b;
    if(chick){
      pelt(body,0,.071,-.031,.194,.181,.26,24,990,(a,b,c)=>col(whiteChick?0xfffdf4:0xffd249)
        .lerp(col(whiteChick?0xdcd3bf:0x8c4d22),clamp((b-.28-c)*4)));
    }else{
      oval(body,plumage,0,.04,-.028,.203,.184,.327,32);
      bib(body);
      for(let j=-3;j<=3;j++){
        const o=oval(body,abs(j)===3?0xffe7bc:brown,j*.026,.113,-.296,.035,.025,.151,12);
        o.rotation.x=.28;o.rotation.y=-j*.095;
      }
    }
    for(const s of sides){
      const wing=joint(body,s*.142,.082,-.067);wing.rotation.set(.12,-s*.235,0);
      if(chick){
        oval(wing,brown,0,.022,0,.071,.102,.162);
        oval(wing,whiteChick?0xfffcf3:0xffdd6c,s*.038,.012,.009,.042,.068,.094);
      }else{
        // Layered coverts over a cream-edged cobalt speculum.
        oval(wing,0x51352a,0,.014,-.014,.076,.103,.242,22);
        for(let j=0;j<5;j++){
          const o=oval(wing,j===0||j===4?0xffefcb:j===1?0x251e26:0x395d9d,
            s*(.028+j*.006),-.049+j*.021,-.119,.024,.02,.118,12);
          o.rotation.x=.20;o.rotation.y=s*.20;
        }
        oval(wing,plumage,s*.036,.043,.04,.064,.093,.16,24).rotation.x=.17;
        for(let j=0;j<5;j++){
          const o=oval(wing,pale?(j%2?0xc5945e:0xffebcc):(j%2?0x9a6037:0xc98a58),s*.041,.105-j*.013,-.066-j*.01,.03,.018,.116,12);
          o.rotation.y=s*.125;o.rotation.x=.13;
        }
      }
    }
    kit.batch(body);
    const skull=joint(body,0,chick?.304:.359,chick?.142:.192);
    const r=chick?.158:.133;
    pelt(skull,0,0,0,r,r*.983,r*1.057,chick?32:48,chick?1450:1630,(a,b,c)=>{
      const ink=col(brown),gold=col(sand);
      const crown=clamp((b-.54+.19*c)*14);
      const bar=clamp((.144-abs(b-.042-.135*c))*19)*clamp((.97-c)*9);
      const cheek=clamp((.094-abs(b+.344-.13*c))*14)*clamp((.61-c)*3);
      gold.lerp(col(whiteChick?0xfffdf5:chick?0xffed9a:0xffe7ba),clamp((-b-.18)*2));
      return gold.lerp(ink,max(crown,bar,cheek*(chick?.81:.54)));
    });
    // The tip of the bill flares, then narrows to a dark nail.
    const mouth=joint(skull,0,-.037,r*.79);mouth.rotation.x=.148;
    if(chick)mouth.scale.set(.89,.89,.62);
    oval(mouth,0x4c231a,0,-.006,.087,.06,.012,.094,20);
    oval(mouth,0xff9527,0,-.012,.086,.058,.014,.09,20);
    oval(mouth,whiteChick?0xf39955:chick?0x8c4626:0xe98329,0,.006,.088,.062,.023,.092,24);
    oval(mouth,0x48211b,0,.015,.167,.024,.009,.016,12);
    for(const s of sides)oval(mouth,0x492117,.027*s,.026,.07,.007,.005,.014,10);
    kit.batch(skull);
    const pupils=eyes(skull,r*.804,r*.134,r*.582,chick?.036:.022,.89);
    // Partly visible through the refracting shallows.
    const feet=sides.map(s=>{
      const leg=joint(body,.095*s,-.035,-.104);
      oval(leg,0xe3892e,0,-.065,0,.015,.078,.015,10);
      oval(leg,0xef8920,0,-.12,.018,.048,.011,.067,10);
      for(let j=-1;j<=1;j++)oval(leg,0xf5932b,j*.021,-.114,.035,.012,.011,.061,8).rotation.y=j*.43;
      return kit.batch(leg);
    });
    return (t,swim,interest,greeting,climate,local)=>{
      const q=t+phase;
      if(chick){
        frame.position.set([0,-.29,.292,-.043][i]+.092*sin(q*1.54),0,-.389-.31*i+.082*cos(q*1.19)+.104*i*greeting);
        frame.rotation.y=.169*sin(q*1.9)+.059*cos(q*2.87)+.56*greeting;
      }
      const reach=pow(max(0,sin(q*.884)),18)*(1-.91*interest);
      body.position.y=.015*sin(q*2.96)-.04*reach;
      body.rotation.set(.055*cos(2.02*q)+.35*reach,.028*sin(t*4.1),.042*sin(q*2.35));
      skull.position.y=(chick?.304:.359)+.008*sin(q*3.4)-.059*reach;
      skull.rotation.set(.06*sin(q*2.36)+.59*reach-.094*interest,.22*cos(q*1.73)+(chick?-.54:.87)*interest,.123*sin(q*2.09)*interest);
      skull.position.y+=greeting*(chick?.023:.039);
      skull.rotation.x-=greeting*(.17+.088*sin(6*q));
      skull.rotation.y+=greeting*(chick?.68:.23);
      // Each duckling tips its bill up in turn to catch the rain. They
      // paddle closer together in the cold but stay clear of one another.
      const rain=climate?.weather===2;
      const quiet=climate?(1-greeting)*(1-reach):0;
      const lift=rain?quiet*pow(max(0,cos((t-.44*i)*1.18)),5):0;
      const shuffle=chick?lift*sin((t-.44*i)*18):0;
      const tuck=(climate?.weather===3||climate?.season===3)?quiet*(1-interest):0;
      if(chick){
        frame.position.x*=1-.21*tuck;
        frame.position.z+=.03*i*tuck;
      }
      skull.rotation.x-=(chick?.49:.2)*lift;
      skull.rotation.z+=.14*shuffle;
      skull.position.y+=(chick?.019:.013)*lift-(chick?.037:.025)*tuck;
      body.rotation.z+=.064*shuffle;
      if(climate&&greeting>0){
        // The three chicks face the terrace in a staggered line. Answer
        // each tap of the cat's paw with a little lift of the bill.
        const tap=.5+.5*cos(PI*clamp(abs(local-(.89+1.014*i))/.43));
        if(chick){
          frame.position.z-=greeting*.054*i;
          frame.rotation.y+=(.825-frame.rotation.y)*greeting;
          body.position.y+=.05*tap*greeting;
          body.rotation.x-=.125*tap*greeting;
          skull.rotation.x+=(-.176-.283*tap-skull.rotation.x)*greeting;
          skull.rotation.y+=(.45-skull.rotation.y)*greeting;
          skull.rotation.z+=((i===2?-.29:.21)-skull.rotation.z)*greeting;
        }else{
          skull.rotation.x+=(-.2-.052*cos((local-2)*5)-skull.rotation.x)*greeting;
          skull.rotation.y+=(1.21-skull.rotation.y)*greeting;
          skull.rotation.z+=(-.17-skull.rotation.z)*greeting;
        }
      }
      const open=blink(q);
      pupils.scale.y=open+(1-open)*(climate?max(interest,greeting):greeting);
      for(let j=0;j<2;j++)feet[j].rotation.x=.18+(.24+swim*.84+.17*lift)*sin(q*6+j*PI);
      trail(t,swim,chick?.129:.355);
    };
  }
  function shell(parent){
    // A fluted scallop with a pale rim and a little nacre at the hinge.
    const pos=[],index=[],colors=[];
    for(let j=0;j<=12;j++)for(let i=0;i<=88;i++){
      const u=i/88,a=(u-.5)*2.14,b=j/12;
      const flute=.5+.5*cos(u*PI*22),r=.116*b*(1+.048*flute);
      pos.push(sin(a)*r,cos(a)*r,.009*flute*b+.024*sin(PI*b)*cos(a));
      const c=col(pale?0x9fefff:0xfca995).lerp(col(pale?0x2781b2:0xce5541),flute*.42+.15)
        .lerp(col(pale?0xf7feff:0xffedb6),max(0,1-b*3,b*7-6));
      colors.push(c.r,c.g,c.b);
      const k=j*89+i;
      if(j&&i)index.push(k-90,k-1,k-89,k-89,k-1,k);
    }
    const g=new T.BufferGeometry();g.setIndex(index);
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    mesh(parent,g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.38}));
    oval(parent,0xffecd3,0,.028,.027,.016,.016,.016);
    oval(parent,flat,-.005,.035,.04,.004,.004,.004,8);
  }
  function otter(){
    const torso=joint(root),trail=wake(root,.326,.213),dark=0x43201b,soft=pale?0x5c3829:0x8b4a31;
    pelt(torso,0,-.036,-.109,.184,.134,.369,32,1790,(x,y,z)=>col(soft)
      .lerp(col(0xb16945),clamp((y-.4)*1.5)).lerp(col(0xdec399),clamp((-y-.54)*2.2)));
    pelt(torso,0,.109,.146,.159,.21,.16,32,1050,(x,y,z)=>col(soft).lerp(col(0xf0ce9b),clamp((z-.547)*5)));
    for(const s of sides){
      oval(torso,dark,s*.106,-.09,-.398,.054,.045,.114).rotation.y=-.23*s;
      for(let i=0;i<4;i++)oval(torso,0x633222,s*(.084+.02*i),-.096,-.491-.013*sin(i),.014,.019,.044,8);
    }
    kit.batch(torso);
    const tail=joint(torso,0,-.063,-.374);
    oval(tail,soft,0,0,-.135,.072,.058,.225);
    oval(tail,dark,0,-.014,-.323,.042,.035,.144);kit.batch(tail);
    const skull=joint(torso,0,.326,.186);
    pelt(skull,0,0,0,.18,.151,.152,46,3900,(a,b,c)=>{
      const cheek=clamp((.066-b-.072*cos(a*6.2))*10)*clamp((c-.13)*6);
      const blaze=pale?clamp((.116+.097*b-abs(a+.025*sin(9*b)))*16)*clamp((c-.09)*4)*clamp(b*12):0;
      return col(pale?0x573224:0x86422b).lerp(col(pale?0x704935:0xa96337),clamp(.5+b*.45+.11*sin(a*12)))
        .lerp(col(0xf5d5a7),max(cheek,blaze));
    });
    for(const s of sides){
      oval(skull,soft,.157*s,.067,-.018,.046,.046,.03,18);
      oval(skull,dark,.163*s,.069,.004,.029,.029,.014);
      oval(skull,0xcd7d5c,.166*s,.062,.013,.019,.015,.009);
      const x=s*.036;
      pelt(skull,x,-.044,.132,.068,.049,.047,24,460,()=>col(0xffe6bb));
      for(let j=0;j<3;j++)oval(skull,0x804d36,x+s*(.045-.01*j),-.038-j*.012,.167+.003*j,.0034,.0034,.0034,8);
      for(let j=0;j<7;j++){
        const height=-.04-j*.004,up=.046-.017*j;
        curve(skull,0xfff0cf,.00091,[[x*1.82,height,.165],[.14*s,height+up*.52,.193],[s*(.22-.011*j),height+up,.216-.008*j]]);
      }
      curve(skull,0x522422,.0031,[[0,-.072,.163],[.021*s,-.078,.166],[.039*s,-.066,.176]]);
      curve(skull,0xf6cca1,.0035,[[.066*s,.085,.111],[.078*s,.089,.103],[.096*s,.081,.097]]);
    }
    oval(skull,0x271616,0,-.015,.174,.039,.023,.022,24);
    oval(skull,0x271616,0,-.025,.177,.024,.022,.017,20);
    oval(skull,0x865a4c,-.006,-.006,.193,.015,.003,.002,12);
    curve(skull,0x522422,.0028,[[0,-.031,.182],[0,-.052,.173],[0,-.076,.16]]);
    kit.batch(skull);
    const pupils=eyes(skull,.081,.035,.132,.0255,.35);
    const arms=joint(torso,0,.089,.332);shell(arms);
    for(const s of sides){
      const arm=oval(arms,soft,.124*s,-.006,-.111,.055,.06,.151,18);
      arm.rotation.y=-s*.49;arm.rotation.x=-.12;
      oval(arms,dark,.082*s,.027,.001,.045,.045,.036,18);
      for(let i=0;i<4;i++)oval(arms,0x623120,(.069+.006*sin(i))*s,.002+.016*i,.029,.029,.012,.017,10).rotation.z=.16*s;
    }
    kit.batch(arms);
    return (t,swim,interest,greeting,climate,local)=>{
      const dive=pow(max(0,sin(.684*t+.56)),24)*(1-interest);
      torso.position.y=.014*cos(3.1*t)-.204*dive+.019*interest;
      torso.rotation.set(.049*sin(t*2.2)+.45*dive-.133*interest,.056*sin(1.78*t),.082*sin(t*1.91));
      tail.rotation.set(.29*cos(t*3.15),(.22+.56*swim)*sin(3.9*t),0);
      const sniff=pow(max(0,sin(1.57*t)),8)*(1-interest*.82);
      skull.rotation.set(-.19+.062*sin(t*2.12)+.42*sniff+.77*dive,
        (.32-.21*interest)*sin(.92*t),-.077*cos(1.22*t)+.24*interest*sin(1.49*t));
      const open=blink(t+1.84)*(1-dive*.97);
      pupils.scale.y=open+(1-open)*(climate?max(interest,greeting):greeting);
      // Extend the paws and tip the shell face-up toward the terrace.
      torso.position.y+=.029*greeting;
      skull.rotation.z+=(-.235-skull.rotation.z)*greeting;
      arms.position.y=.094+.009*sin(t*4.8)+.029*sniff+.024*interest+.038*greeting;
      arms.position.z=.332+.043*greeting;
      arms.rotation.set(-.32-.105*sin(t*3.47),.14*sin(t*2.28),.12*sin(t*4.62)+.23*sniff);
      arms.rotation.x-=.23*greeting;
      // Lift the muzzle and scent the mist, then draw the shell back in.
      // The action is absolute in time so a frozen photograph stays still.
      const calm=climate?(1-greeting)*(1-dive):0;
      const scent=climate?.weather===1?calm*pow(max(0,cos(1.01*t)),3):0;
      const shiver=climate?.weather===2?calm*pow(max(0,cos(.94*t)),23)*sin(23*t):0;
      const hug=(climate?.season===3||climate?.weather===3)?calm*(1-interest):0;
      torso.position.y+=.043*scent;
      torso.rotation.z+=.069*shiver;
      skull.rotation.x-=scent*(.26+.045*sin(13*t));
      skull.rotation.y+=.27*shiver;
      skull.rotation.z+=.18*scent;
      arms.rotation.y+=.31*scent;
      arms.position.y+=.026*hug;
      arms.position.z-=.02*hug;
      if(climate&&greeting>0){
        // Nod first, then rise and present the same coloured shell. Its
        // hinge and both paws move together, facing the cat at the peak.
        const u=clamp((local-1.95)/.76),offer=u*u*(3-2*u);
        torso.position.y+=.033*offer*greeting;
        torso.rotation.x-=.059*offer*greeting;
        skull.rotation.x+=(.12-.386*offer-skull.rotation.x)*greeting;
        skull.rotation.z+=.117*offer*greeting;
        skull.rotation.y+=(.14-skull.rotation.y)*greeting;
        arms.position.y+=.019*offer*greeting;
        arms.position.z+=.014*offer*greeting;
        arms.rotation.x+=(-.57+.36*offer-arms.rotation.x)*greeting;
        arms.rotation.y+=(.17-arms.rotation.y)*greeting;
        arms.rotation.z+=(-.1-arms.rotation.z)*greeting;
      }
      trail(t,swim,.44);
    };
  }
  const swimmers=kind==='duck'?[0,1,2,3].map(mallard):[otter()];
  const coat=[];
  root.traverse(o=>{
    const m=o.material;
    if(m?.isMeshStandardMaterial&&m.roughness>.7)coat.push([m,m.roughness]);
  });
  let sheen=0;
  function update(t,swim,interest,greeting=0,climate=null,local=2.95){
    const gloss=!climate?0:climate.weather===2?.43:climate.weather===1?.31:.2;
    if(gloss!==sheen){
      sheen=gloss;
      for(const [material,dry] of coat)material.roughness=dry-sheen;
    }
    for(const move of swimmers)move(t,swim,interest,greeting,climate,local);
  }
  return {root,update};
};
