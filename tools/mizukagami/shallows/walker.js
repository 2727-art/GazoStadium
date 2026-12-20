// Shore rig. Dimensions in metres, local -Z is the direction of travel.
// Each joint carries a static batch. The stance foot stays planted while
// its parent travels forward, and both knee angles are solved from the ankle.
(() => {
  'use strict';
  const T=window.THREE;
  const {PI,sin,cos,max,min,exp,sqrt}=Math;
  const tau=2*PI, sides=[-1,1], v=(x,y,z)=>new T.Vector3(x,y,z);
  const clamp=(a,l=0,h=1)=>max(l,min(a,h));
  function joint(parent,x=0,y=0,z=0){
    const o=new T.Group();
    parent.add(o);o.position.set(x,y,z);return o;
  }
  function mesh(g,m,geo,x=0,y=0,z=0){
    const o=new T.Mesh(geo,m);
    g.add(o);o.position.set(x,y,z);return o;
  }
  const oval=(g,m,x,y,z,a,b=a,c=a,n=12)=>mesh(g,m,new T.SphereGeometry(1,n,Math.ceil(n/2)).scale(a,b,c),x,y,z);
  const post=(g,m,x,y,z,a,b,h,n=14)=>mesh(g,m,new T.CylinderGeometry(a,b,h,n),x,y,z);
  const box=(g,m,x,y,z,a,b,c)=>mesh(g,m,new T.BoxGeometry(a,b,c),x,y,z);
  function arc(g,m,points,r,steps=9){
    return mesh(g,m,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>v(...p))),steps,r,5));
  }
  function hoop(g,m,x,y,z,r,wire){
    const o=mesh(g,m,new T.TorusGeometry(r,wire,5,32),x,y,z);o.rotation.x=PI/2;return o;
  }
  // A flared cloth panel with seams following its ripples.
  function panel(g,m,shape,nu=16,nv=14){
    const geo=new T.PlaneGeometry(1,1,nu,nv),p=geo.attributes.position;
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++)p.setXYZ(j*(nu+1)+i,...shape(i/nu,j/nv));
    geo.computeVertexNormals();
    const fabric=m.clone();fabric.side=T.DoubleSide;
    mesh(g,fabric,geo);
  }

  // The same jacket is worn in the boat and on land. Keep the belt and
  // bracers in separate batches so leather and woven cloth take different light.
  const fabric=color=>new T.MeshStandardMaterial({color,roughness:.82});
  const teal=fabric(0x1c696e),sea=fabric(0x36918c),cape=fabric(0x174751);
  const pants=fabric(0x303950),leather=fabric(0x6c3928),sole=fabric(0x351f24);
  const brass=fabric(0xf4b75e),amber=fabric(0xffd995),copper=fabric(0xb56739);
  const scarf=fabric(0xf98730),rust=fabric(0xc65329),skin=fabric(0xffbc82);
  function bake(kit,group,kind='cloth'){
    kit.batch(group);
    window.lakeTailor.finish(group,kind);
  }
  // Pattern rings from hem to shoulder. Vary the depth of each pleat
  // independently along the body, pinching it under the belt and cuffs.
  function drape(group,mat,pattern,depth=1,n=28){
    const g=new T.LatheGeometry(pattern.map(([y,r])=>new T.Vector2(r,y)),n);
    const pos=g.attributes.position;
    for(let i=0;i<pos.count;i++){
      const [y,r,fold=0]=pattern[i%pattern.length],a=g.attributes.uv.getX(i)*tau;
      const d=r+fold*(.72*cos(7*a+3*y)+.28*sin(5*a-14*y));
      pos.setXYZ(i,d*sin(a),y+fold*.52*cos(3*a),depth*d*cos(a));
    }
    g.computeVertexNormals();
    const normal=g.attributes.normal,edge=v(),end=v();
    for(let i=0;i<pattern.length;i++){
      const j=i+n*pattern.length;
      edge.fromBufferAttribute(normal,i).add(end.fromBufferAttribute(normal,j)).normalize();
      normal.setXYZ(i,...edge);normal.setXYZ(j,...edge);
    }
    mesh(group,mat,g);
  }
  window.createAnglerCoat=function createAnglerCoat(kit){
    const chest=new T.Group(),torso=joint(chest),belt=joint(chest);
    chest.name='湖の旅装';
    drape(torso,teal,[
      [-.057,.213,.008],[-.037,.223,.009],[.004,.21,.009],[.067,.185,.002],
      [.115,.179],[.137,.187,.005],[.156,.181,.003],[.196,.184,.004],
      [.279,.19,.005],[.332,.199,.004],[.388,.202,.002],[.43,.16],[.467,.099]
    ],.834,40);
    drape(torso,cape,[[-.062,.215,.008],[-.052,.223,.009],[-.03,.226,.009]],.849,40);
    drape(torso,brass,[[-.037,.228,.009],[-.031,.228,.009]],.855,40);
    oval(torso,sea,0,.391,-.008,.208,.116,.145,24);
    for(const s of sides){
      const seam=[[0,.178,-.152],[.032*s,.235,-.154],[.065*s,.295,-.152],[.126*s,.387,-.132]];
      arc(torso,cape,seam,.014);
      arc(torso,amber,seam.map(([x,y,z])=>[x,y,z-.013]),.0029);
      arc(torso,teal,[[s*.142,.412,-.102],[s*.17,.446,-.015],[s*.152,.403,.098]],.008);
      box(torso,brass,.061*s,-.01,-.174,.016,.016,.006).rotation.set(0,-s*.29,PI/4);
    }
    for(let i=0;i<4;i++){
      const y=.177+i*.053,z=-.158-i*.0036;
      oval(torso,cape,0,y,z,.015,.014,.006);
      oval(torso,amber,0,y,z-.005,.009,.009,.004);
    }

    // Crossed, rolled scarf with a sun clasp above the placket.
    oval(torso,rust,0,.447,-.002,.186,.067,.18,26);
    oval(torso,scarf,0,.485,.005,.193,.061,.187,28).rotation.z=-.085;
    hoop(torso,scarf,0,.457,0,.155,.032).rotation.x+=.11;
    arc(torso,brass,[[-.155,.467,-.105],[-.09,.455,-.169],[0,.443,-.183],[.11,.427,-.145]],.0027);
    oval(torso,scarf,-.108,.469,.138,.058,.062,.057);
    oval(torso,brass,.1,.436,-.153,.027,.027,.012).rotation.y=-.49;
    oval(torso,sea,.104,.436,-.162,.018,.018,.01).rotation.y=-.49;
    bake(kit,torso);

    post(belt,leather,0,.093,0,.189,.196,.063,32).scale.z=.88;
    for(const side of sides){
      hoop(belt,copper,0,.093+side*.026,0,.193-.003*side,.0036).scale.y=.88;
      box(belt,copper,side*.083,.094,-.154,.021,.078,.014).rotation.y=-side*.4;
      oval(belt,brass,side*.085,.106,-.161,.004);
    }
    box(belt,brass,0,.094,-.169,.081,.052,.016);
    box(belt,sole,0,.095,-.179,.051,.03,.006);
    box(belt,brass,.017,.095,-.184,.033,.006,.006);
    const pouch=joint(belt,-.164,.057,-.105);
    pouch.rotation.set(.08,.72,-.08);
    oval(pouch,sole,0,0,0,.072,.082,.048,16);
    oval(pouch,leather,0,-.005,-.006,.071,.08,.049,16);
    oval(pouch,copper,0,.027,-.023,.072,.047,.037,16);
    arc(pouch,brass,[[-.054,.016,-.046],[0,-.011,-.049],[.054,.016,-.046]],.0024);
    oval(pouch,sole,0,.003,-.053,.016,.03,.008);
    oval(pouch,brass,0,.009,-.061,.01);
    bake(kit,belt,'leather');

    const mantle=joint(chest,0,.431,.111);
    function pleat(u,f){
      const x=u*2-1;
      const fold=(1-exp(-30*x*x))*.021*f*cos(18*u);
      const shoulder=.042*(1-exp(-24*f))*exp(-3.6*f);
      return [x*(.134+.086*f),-f*(.518-.046*x*x),.038+.064*f-.045*x*x+shoulder+fold];
    }
    panel(mantle,cape,pleat,28,15);
    for(const f of [.9,.971]){
      const row=Array.from({length:25},(_,i)=>pleat(i/24,f));
      arc(mantle,f>.94?brass:sea,row,.007,24);
    }
    for(const u of [0,1]){
      const edge=Array.from({length:5},(_,i)=>pleat(u,i/4));
      arc(mantle,brass,edge,.005);
    }
    // Sun emblem also found on the seated character's cloak.
    const seal=joint(mantle,0,0,0);
    hoop(seal,amber,0,0,0,.057,.0046).rotation.x=0;
    box(seal,brass,0,0,.005,.047,.047,.006).rotation.z=PI*.25;
    for(let i=0;i<8;i++){
      const a=i*PI/4;
      oval(seal,amber,.078*sin(a),.078*cos(a),.004,.004,.01,.003).rotation.z=-a;
    }
    seal.traverse(o=>{
      if(!o.isMesh)return;
      o.updateMatrix();
      const pos=o.geometry.attributes.position,a=v();
      for(let i=0;i<pos.count;i++){
        a.fromBufferAttribute(pos,i).applyMatrix4(o.matrix);
        const f=(.227-a.y)/.518;
        const u=(1+a.x/(.134+.086*f))*.5;
        const [x,y,z]=pleat(u,f);
        pos.setXYZ(i,x,y,z+.002+a.z);
      }
      o.position.set(0,0,0);o.rotation.set(0,0,0);o.geometry.computeVertexNormals();
    });
    bake(kit,mantle);
    const tie=joint(chest,-.117,.468,.167);
    panel(tie,scarf,(u,f)=>[(u-.5)*.078-.125*f,.039*sin(f*5)-.226*f,.13*f+.02*sin(f*5+u)],8,10);
    panel(tie,rust,(u,f)=>[(u-.5)*.071-.027*f,.026*sin(f*5)-.137*f,.064*f+.006*sin(u*6)],5,8);
    bake(kit,tie);

    mantle.rotation.x=-.1;tie.rotation.x=-.23;
    // Two phase-shifted displacements yield a travelling wave. Embroidery
    // and edging use the same local coordinates as the fabric underneath.
    const ripples=[];
    for(const panel of [mantle,tie])for(const obj of panel.children){
      if(!obj.isMesh)continue;
      const g=obj.geometry,p=g.attributes.position,isTie=panel===tie;
      g.morphTargetsRelative=true;
      g.morphAttributes.position=[0,PI/2].map(offset=>{
        const d=new T.BufferAttribute(new Float32Array(p.count*3),3);
        for(let i=0;i<p.count;i++){
          const f=clamp(-p.getY(i)/(isTie?.245:.518));
          const angle=offset-5.7*f+7*p.getX(i),width=f*f*(isTie?.026:.021);
          d.setXYZ(i,.23*width*cos(angle),.31*width*sin(angle),width*sin(angle));
        }
        return d;
      });
      obj.updateMorphTargets();
      ripples.push(obj.morphTargetInfluences);
    }
    function flutter(t,drive=0){
      const a=t*4.9+.47*sin(2.3*t),strength=.34+.66*drive;
      const x=strength*cos(a),y=strength*sin(a);
      for(const weight of ripples){weight[0]=x;weight[1]=y;}
    }
    return {root:chest,mantle,tie,flutter};
  };

  window.createWalker=function createWalker(kit){
    const root=new T.Group();root.name='湖畔の釣り人';
    const {root:chest,mantle,tie,flutter}=window.createAnglerCoat(kit);
    const portrait=window.createAnglerHead(kit),head=portrait.root;
    root.add(chest);chest.add(head);
    head.position.set(0,.652,-.018);
    const legs=[],arms=[];
    const L=.351;
    for(const s of sides){
      const upper=joint(root),lower=joint(root),shoe=joint(root);
      drape(upper,pants,[[-L,.078],[-.317,.081,.004],[-.293,.078],[-.27,.085,.005],
        [-.219,.084,.003],[-.11,.095,.004],[-.029,.096],[-.014,.088]],1,20);
      oval(upper,pants,0,-.018,0,.089,.065,.089);
      oval(upper,pants,0,-L,0,.08,.082,.083,16);
      bake(kit,upper);

      post(lower,pants,0,-.065,0,.078,.068,.131);
      drape(lower,leather,[[-L,.062],[-.323,.066,.004],[-.292,.064],[-.267,.074,.004],
        [-.244,.071],[-.164,.085],[-.103,.081],[-.068,.078]],1,20);
      post(lower,sole,0,-.095,0,.09,.085,.053,20);
      post(lower,copper,0,-.103,0,.091,.089,.019,20);
      post(lower,brass,0,-.074,0,.091,.092,.009,20);
      post(lower,copper,0,-.294,0,.071,.068,.029,20);
      box(lower,brass,s*.067,-.29,0,.013,.022,.033);
      box(lower,sole,s*.074,-.29,0,.004,.012,.021);
      arc(lower,copper,[[s*.084,-.117,0],[s*.084,-.179,0],[s*.071,-.26,0]],.0035);
      bake(kit,lower,'leather');
      oval(shoe,sole,0,-.062,-.05,.088,.027,.151,24);
      oval(shoe,copper,0,-.053,-.05,.088,.015,.151,20);
      oval(shoe,leather,0,-.024,-.056,.085,.054,.14,20);
      oval(shoe,leather,0,.001,0,.077,.066,.082,16);
      arc(shoe,copper,[[-.071,-.017,-.126],[0,.024,-.12],[.071,-.017,-.126]],.003);
      for(const d of sides){
        arc(shoe,sole,[[d*.045,.011,-.101],[0,.031,-.092],[-d*.04,.027,-.067]],.004);
        oval(shoe,brass,d*.042,.015,-.098,.005);
      }
      bake(kit,shoe,'leather');
      legs.push({s,upper,lower,shoe});

      const shoulder=joint(chest,.191*s,.388,-.004);
      const sleeve=joint(shoulder);
      oval(sleeve,teal,0,-.022,0,.088,.101,.093,18);
      drape(sleeve,teal,[[-.246,.073],[-.199,.078],[-.146,.083,.003],[-.127,.079,.002],
        [-.109,.089,.005],[-.083,.082,.003],[-.04,.09,.002],[-.018,.081]],1,24);
      post(sleeve,sea,0,-.175,0,.087,.082,.067,20);
      post(sleeve,cape,0,-.178,0,.087,.085,.035,20);
      for(const y of [-.152,-.203])hoop(sleeve,amber,0,y,0,y<-.17?.083:.086,.0035);
      for(let j=-2;j<=2;j++){
        const band=joint(sleeve);
        band.rotation.y=j*.45*s;
        box(band,j?sea:amber,s*.087,-.177,0,.004,.015,.015).rotation.x=PI/4;
      }
      oval(sleeve,teal,0,-.237,0,.076);
      bake(kit,sleeve);
      const wrist=joint(shoulder,0,-.237,0);
      drape(wrist,leather,[[-.235,.04],[-.174,.054],[-.112,.069],[-.075,.072],[-.04,.071],[-.011,.065]],1,20);
      post(wrist,copper,0,-.048,0,.076,.077,.043,20);
      post(wrist,sole,0,-.197,0,.056,.052,.044,20);
      post(wrist,brass,0,-.214,0,.056,.055,.017,20);
      for(const y of [-.036,-.063])hoop(wrist,brass,0,y,0,.076,.0025);
      for(let i=0;i<3;i++)oval(wrist,copper,s*(.071-.005*i),-.083-.035*i,0,.004,.007,.007);
      bake(kit,wrist,'leather');

      // Independent hand pivot at the bracelet. Fingers curl inward with
      // progressively shorter tips, leaving the thumb forward of the index.
      const palm=joint(wrist,0,-.224,0);
      oval(palm,skin,0,-.034,0,.036,.058,.047,18);
      for(let i=0;i<4;i++){
        const z=-.032+.021*i,length=[.056,.063,.058,.047][i];
        oval(palm,skin,s*.006,-.067,z,.014,length*.57,.012).rotation.z=-s*.16;
        oval(palm,skin,-s*.012,-.055-length*.66,z,.024,.013,.011).rotation.z=s*.36;
      }
      oval(palm,skin,-s*.017,-.045,-.038,.019,.038,.017).rotation.z=-s*.46;
      oval(palm,skin,-s*.038,-.068,-.036,.021,.014,.014).rotation.z=s*.44;
      bake(kit,palm,'skin');
      arms.push({s,shoulder,wrist,palm});
    }

    // The same two-bone solve keeps knees joined when climbing, folding
    // onto a mat, or turning on a step with the planted boot off-axis.
    const down=v(0,-1,0),hip=v(),knee=v(),foot=v(),delta=v(),line=v(),pole=v();
    function aim(joint,a,b){
      joint.quaternion.setFromUnitVectors(down,delta.subVectors(b,a).normalize());
    }
    function bendLeg({upper,lower,shoe}){
      line.subVectors(foot,hip);
      const d=line.length();
      line.multiplyScalar(1/d);
      pole.addScaledVector(line,-pole.dot(line)).normalize();
      knee.lerpVectors(hip,foot,.5).addScaledVector(pole,sqrt(max(0,L*L-d*d*.25)));
      upper.position.copy(hip);lower.position.copy(knee);shoe.position.copy(foot);
      upper.scale.y=lower.scale.y=max(1,d/(2*L));
      aim(upper,hip,knee);aim(lower,knee,foot);
    }
    function ease(x){x=clamp(x);return x*x*(3-2*x);}
    let phase=.25,amount=0,tail=0,turn=0,heading=0,drop=0;
    function update(t,dt,speed=0,jump=0,terrainHeight){
      const pace=Math.abs(speed),stride=1.09+clamp(pace/2.5)*.24;
      const h=root.rotation.y,c=cos(h),b=sin(h);
      const yaw=dt>0?clamp(sin(h-heading)/dt*.14,-1,1):0;
      heading=h;
      phase=(phase+pace*dt/stride)%1;
      const drive=clamp(pace/.68),a=phase*tau;
      amount+=(drive-amount)*(1-exp(-dt*17));
      turn+=(yaw-turn)*(1-exp(-dt*10));
      tail+=(amount-tail)*(1-exp(-dt*6));
      const walking=amount*(1-jump),idle=1-amount;
      const sway=-sin(a)*.027*walking-.012*turn;
      const top=.752+.003*sin(t*2.42)-(.015+.023*cos(2*a-.22))*walking-.066*jump;
      const gaze=.43*sin(.82*t)*idle+.6*turn;
      let height=top;
      chest.rotation.set(-.025-.074*walking-.08*jump,.106*cos(a-.12)*walking+.083*turn,
        -.024*walking*sin(a-.27)+.064*turn,'YXZ');
      head.rotation.set(.021*sin(t*2.63)+.056*walking+.016*walking*cos(2*a-.69),
        .31*gaze-chest.rotation.y*.78,-.7*chest.rotation.z,'YXZ');
      portrait.update(t,walking,gaze,jump);
      flutter(t,tail);
      // The heavier cloth lags behind the body on turns and settles after
      // a stop. The ends of the scarf respond faster to each footfall.
      mantle.rotation.set(-.097-.258*tail-.42*jump+.039*sin(t*3.22)+.059*sin(2*a-.9)*tail,
        .052*sin(t*2.87)-.19*turn,.087*sin(a-.55)*tail-.084*turn);
      tie.rotation.set(-.21-.28*amount-.18*tail-.36*jump+.089*tail*sin(2*a-.42),
        .068*sin(t*3.4)-.3*turn,.131*sin(t*3.8)+.16*tail*sin(a-1.2));

      for(const {s,shoulder,wrist,palm} of arms){
        const swing=walking*s*cos(a-.16),relax=.018*idle*sin(t*3.12+s);
        shoulder.position.set(.191*s,.388+.009*swing,-.004-.014*swing);
        shoulder.rotation.set(-.068+.44*swing+.36*jump+relax,-.065*s,s*(.18+.9*jump+relax+(s<0?.058:0)));
        wrist.rotation.set(.204+.175*walking*(1+s*cos(a-.45))+.52*jump,.046*s*swing,0);
        palm.rotation.set(.055+.14*s*walking*sin(a-.48),s*(.14+.105*swing),-.144*s+relax);
      }

      for(const leg of legs){
        const {s,shoe}=leg;
        const f=(phase+(s>0?.5:0))%1;
        const step=max(0,2*f-1),lift=sin(PI*step);
        // Linear stance, then a cubic return matching both touchdown and
        // toe-off velocity. Ease heel -> sole -> toe around the ankle.
        const travel=f<=.5?f-.25:.25-.5*ease(step)+.5*step*(1-step)*(1-2*step);
        const roll=f<=.5?.184*(1-ease(f/.116))-.4*ease((f-.38)/.12):
          -.4+.584*ease((step-.09)/.81)-.057*sin(PI*step);
        const pitch=walking*roll-jump*.29;
        // Support radius of the elliptical sole after rotating the boot.
        const cp=cos(pitch),sp=sin(pitch);
        let y=.062*cp-.05*sp+sqrt((.151*sp)**2+(.027*cp)**2)+walking*.104*lift+.14*jump;
        const x=s*(.112+.014*lift*walking);
        const z=walking*travel*stride+.153*s*jump;
        if(typeof terrainHeight==='function'&&jump<.01){
          const level=terrainHeight(root.position.x+x*c+z*b,root.position.z+z*c-x*b);
          if(Number.isFinite(level))y+=clamp(level-root.position.y,-.08,.085);
        }
        const px=s*.083+sway,pz=.018*s*walking*cos(a);
        leg.upper.position.set(px,top,pz);
        shoe.position.set(x,y,z);
        shoe.rotation.set(pitch,-s*(.09+.03*walking*lift),0,'YXZ');
        // Ease the hips down to meet the lower step rather than stretching
        // the boot. On the ascent, straighten over the new support foot.
        height=min(height,y+sqrt(max(0,4*L*L-(x-px)**2-(z-pz)**2)));
      }
      drop=max(top-height,drop*exp(-dt*15));
      chest.position.set(sway,top-drop,0);
      for(const leg of legs){
        hip.copy(leg.upper.position);hip.y=chest.position.y;
        foot.copy(leg.shoe.position);
        pole.set(.085*leg.s,0,-1);
        bendLeg(leg);
      }
    }
    // A sitting instance shares all the assembled walking joints. The seat
    // faces +Z, with its origin at the cushion, while the rig faces -Z.
    // Build the seat pivot only for the close view.
    let seated;
    function settle(){
      const pivot=new T.Group();
      pivot.rotation.y=PI;
      pivot.add(chest);
      for(const {upper,lower,shoe} of legs)pivot.add(upper,lower,shoe);
      root.add(pivot);
      head.position.set(0,.661,-.033);
      const shade=new T.MeshBasicMaterial({color:0x210f05,map:kit.halo,transparent:true,opacity:.69,depthWrite:false});
      mesh(pivot,shade,new T.PlaneGeometry(.69,.57),0,.007,0).rotation.x=-PI/2;
      const elbow=v(),hand=v(),start=v(),inv=new T.Quaternion();
      return function sit(t,seat,look,calm,stand){
        const rug=seat==='rug',a=calm?.18:1;
        const breath=a*sin(1.83*t),wind=a*(.65*sin(t*2.1)+.35*sin(t*3.93));
        const gaze=clamp(look,-1,1),fond=Math.abs(gaze);
        // stand blends the hips forward over the boots as the angler
        // rises from the daybed. The knee and elbow solvers remain active.
        const height=.661*stand;
        chest.position.set(0,.091+height+.003*breath,0);
        head.position.set(0,.661-.009*stand,-.033+.015*stand);
        chest.rotation.set((rug?-.15:-.065)+.04*stand-.16*sin(PI*stand)+.011*breath-.015*fond,.138*gaze,.015*gaze,'YXZ');
        head.rotation.set(-.265*fond+.027*breath,1.018*gaze+.069*a*sin(.63*t),.076*gaze+.011*wind,'YXZ');
        portrait.update(t,0,gaze,0,calm);
        flutter(t);
        mantle.rotation.set(-.085+.046*wind,.045*wind-.058*gaze,.025*wind);
        tie.rotation.set(-.19+.116*wind,.089*breath,.14*wind);

        for(let i=0;i<legs.length;i++){
          const {s,shoe}=legs[i],{shoulder,wrist,palm}=arms[i];
          hip.set(.093*s,.089+height,0);
          // One boot slightly ahead of the other. On the mat both feet
          // are drawn in and the knees open out to make room for the coat.
          foot.set((rug?.158:.131)*s,.089-(rug?.046:.42),(rug?-.455:-.401)+(rug?.045:.024)*s);
          if(stand>0){foot.x-=.019*s*stand;foot.y+=.42*stand;foot.z*=1-stand;}
          pole.set((rug?.355:.08)*s,1,-.42);
          bendLeg(legs[i]);
          shoe.rotation.set(0,-s*(rug?.26:.145),0);

          // Work in the chest frame. Each relaxed hand stays on the
          // corresponding knee even while the shoulders turn to the cat.
          shoulder.position.set(.191*s,.388,-.004);
          start.copy(shoulder.position);
          inv.copy(chest.quaternion).invert();
          hand.copy(knee);
          hand.x-=s*(rug?.096:.004);
          hand.y+=rug?.08:.131;
          hand.z-=rug?.236:.015;
          hand.sub(chest.position).applyQuaternion(inv);
          line.subVectors(hand,start);
          const span=line.length();
          line.multiplyScalar(1/span);
          const u=.237,f=.272;
          const along=(span*span+u*u-f*f)/(2*span);
          // Let the forearms drape over the knees on the lower seat.
          // Raise the outer elbow as the chest turns away from that hand.
          if(rug)pole.set(s,3*(span-.43),.3);
          else pole.set(.58*s,-1,.7);
          pole.addScaledVector(line,-pole.dot(line)).normalize();
          elbow.copy(start).addScaledVector(line,along).addScaledVector(pole,Math.sqrt(max(0,u*u-along*along)));
          aim(shoulder,start,elbow);
          aim(wrist,elbow,hand);
          wrist.quaternion.premultiply(inv.copy(shoulder.quaternion).invert());
          palm.rotation.set(.016*breath,s*(.32-.17*stand),-.13*s);
        }
      };
    }
    function rest(t,seat='bench',look=0,calm=false,stand=0){
      seated??=settle();seated(t,seat,look,calm,clamp(stand));
    }
    update(0,0);
    return {root,head,chest,update,rest};
  };
})();
