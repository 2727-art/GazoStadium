// The bow-seat companion. Body, head, ears, eyes and tail have independent pivots.
(() => {
  'use strict';
  const T = window.THREE;
  const { PI, sin, cos, exp, abs, sqrt, max, min } = Math;
  const vec = (x, y, z) => new T.Vector3(x, y, z);
  function joint(parent,x,y,z) {
    const g = new T.Group();
    g.position.set(x,y,z);
    parent.add(g);
    return g;
  }
  function mesh(parent,geometry,mat,x=0,y=0,z=0) {
    const m = new T.Mesh(geometry,mat);
    m.position.set(x,y,z);
    parent.add(m);
    return m;
  }
  function oval(parent,mat,x,y,z,w,h,d,n=12) {
    return mesh(parent,new T.SphereGeometry(1,n,n/2).scale(w,h,d),mat,x,y,z);
  }
  function curve(parent,mat,r,points,n=9,slices=5) {
    const path = new T.CatmullRomCurve3(points.map(p=>vec(...p)));
    return mesh(parent,new T.TubeGeometry(path,n,r,slices),mat);
  }
  function color(c) { return new T.MeshStandardMaterial({color:c,roughness:.82}); }
  function pulse(x,center,width) { return exp(-((x-center)*(x-center))/(width*width)); }

  // Fine undercoat visible between the individual guard hairs. Mipmapping
  // fades this texture into a continuous fleece at a distance.
  let undercoat;
  function makeNap(kit){
    if(undercoat)return undercoat;
    const random=kit.rng(210);
    undercoat=kit.paint(256,256,c=>{
      c.fillStyle='#bbb';c.fillRect(0,0,256,256);
      for(let i=0;i<12800;i++){
        const x=random()*256,y=random()*256,bend=(random()-.5)*2.8,length=7+random()*19;
        c.lineWidth=.5+.89*random();
        c.strokeStyle=random()>.44?'#ffffffb2':'#2424248e';
        for(let j=0;j<=(y+length>=256?1:0);j++){
          const k=y-j*256;
          c.beginPath();c.moveTo(x,k);c.quadraticCurveTo(x+bend,k+.69*length,x+.24*bend,k+length);c.stroke();
        }
      }
    });
    undercoat.colorSpace=T.NoColorSpace;
    return undercoat;
  }

  window.createKitten = kit=>createKitten(kit,false);
  window.createDiningKitten = (kit,preview=false)=>createKitten(kit,false,true,undefined,preview);
  window.createWalkingKitten = kit=>createKitten(kit,true);
  window.createPierKitten=(kit,index,pierMaps)=>createKitten(kit,false,false,index,false,undefined,pierMaps);
  // Visitors have a public coat of their own. Never consult or change the
  // viewer's companion selection when drawing one of these miniatures.
  window.createTownKitten=(kit,coat,walking)=>createKitten(kit,walking,false,undefined,false,coat);
  function createKitten(kit,walking,dining=false,pierIndex,preview=false,townCoat,pierMaps) {
    const town=townCoat!==undefined;
    const pier=pierIndex!==undefined;
    const glint={value:new T.Vector2()};
    const bedsideLight={value:0};
    // Positive for light reflected off a tank, negative for the brass frames.
    const galleryLight={value:new T.Vector2()};
    const furLight={value:new T.Vector3(1.,.548,.212)};
    // Only the dining rig can sit by the hearth. Other meals leave the
    // fourth component at zero. Position and eye reflections use world cm.
    const hearth=dining?{value:new T.Vector4(0,0,0,0)}:null;
    function firelight(t,intensity,position){
      if(!hearth)return;
      hearth.value.set(position?.x??19+.94*sin(4.6*t),position?.y??13.85+.65*sin(8.2*t),
        position?.z??0,min(1.5,max(0,intensity/1770)));
    }
    if(!pier)furLight.value.set(.31,.31,.31);
    const choice=town?townCoat:pier?pierIndex:window.lakeLink?.coat?.();
    const coatId=Number.isInteger(choice)&&choice>=0&&choice<6?choice:0;
    const signature=['nuzzle','doze','follow','tilt','pat','call'][coatId];
    const white=coatId===1, black=coatId===2, silver=coatId===3, calico=coatId===4, tux=coatId===5;
    // Model in centimetres; local +Z points towards the whiskers.
    const mount=new T.Group(),root=walking||pier?joint(mount,0,0,0):mount;
    mount.name=(walking?'散策する':'')+['茶トラ','白猫','黒猫','サバトラ','三毛猫','ハチワレ'][coatId]+'の子猫';
    if(!walking&&!pier&&!town)root.position.set(-.246,.355,-.81);
    root.scale.setScalar(walking&&!town?.011:.01);
    root.rotation.y=town?0:walking?PI:pier?0:1.45;

    const tau=2*PI, rnd=kit.rng(6901), clamp=x=>min(1,max(0,x));
    const C=hex=>new T.Color(hex);
    // Skin, moving tufts, paws and tail share this palette across every rig.
    const ivory=C(black?0x373644:white?0xfffcfc:0xfff3e5),coal=C(black?0x2b2a38:0x24222e);
    const copper=C(silver?0x736e73:0xcd682d),saffron=C(silver?0xc8c4c1:0xffa14a);
    const chestnut=C(silver?0x39323a:0x893815),umber=C(silver?0x27232c:0x672410);
    const rose=C(black||tux?0x944e59:0xee958b),sand=C(black?0x716675:silver?0xa69890:0xffc495);
    const coffee=color(black?0x0d0913:0x552b24), paw=color(black?0x85788a:0xfff1df);
    const irisColor=C([0xfab33d,0x73cbff,0xffb525,0xb6c466,0xb6a849,0x41d892][coatId]);
    function jacket(c,p,chest=0) {
      if(white||black)return ivory.clone();
      if(tux)return coal.clone().lerp(ivory,chest);
      if(calico){
        const {x,y,z}=p;
        const patch=.67*sin(.46*x+.26*y)+.89*cos(.43*z+.22*y)+.23*sin(x*1.12-z*.77);
        return coal.clone().lerp(saffron,clamp(.48+.82*patch-.28*x))
          .lerp(ivory,max(chest,clamp(2.7*(.48-abs(patch)))));
      }
      return c;
    }
    function tailPigment(u,band){
      if(black||tux)return coal.clone();
      if(white)return ivory.clone();
      if(calico)return coal.clone().lerp(saffron,clamp(1.53*cos(u*15.4))).lerp(ivory,clamp((u-.87)*18));
      return saffron.clone().lerp(chestnut,band).lerp(silver?umber:ivory,clamp((u-.89)*22));
    }
    const coatAge={value:0};
    let form=0,grown=0,pad,young=0,adult=0;
    if(!walking&&!pier&&!town){
      const gold=color(0xdca25a);
      pad=joint(root,0,0,0);
      // Woven indigo seat with traditional asanoha stitching.
      const cloth=kit.paint(512,512,(c,w,h)=>{
        c.fillStyle='#182c4f';c.fillRect(0,0,w,h);
        for(let i=0;i<512;i+=2){
          c.fillStyle='rgba(245,238,224,.11)';c.fillRect(0,i,w,1);
          c.fillStyle='rgba(3,12,24,.27)';c.fillRect(i,0,1,h);
        }
        c.strokeStyle='#b18c57';c.lineWidth=1.4;c.setLineDash([3,1.4]);
        for(let i=0;i<=16;i++)for(let j=-1;j<10;j++){
          const x=i*32,y=j*64+(i%2)*32;
          c.beginPath();
          for(let k=0;k<4;k++){
            const a=k*PI/2;
            c.moveTo(x,y);c.lineTo(x+cos(a)*31,y+sin(a)*31);
            c.lineTo(x+cos(a+PI*.25)*15,y+sin(a+PI*.25)*15);
            c.lineTo(x,y);
            c.moveTo(x+cos(a)*31,y+sin(a)*31);
            c.lineTo(x-sin(a)*31,y+cos(a)*31);
          }
          c.stroke();
        }
      });
      const seat=oval(pad,new T.MeshStandardMaterial({map:cloth,roughness:.96,vertexColors:true}),0,1.24,0,16.1,2,15.2,48);
      const cp=seat.geometry.attributes.position,cc=[];
      for(let i=0;i<cp.count;i++){
        const x=cp.getX(i),y=cp.getY(i),z=cp.getZ(i);
        const a=Math.atan2(z,x), d=Math.hypot(x,z);
        const k=.18+.82*clamp((d-8)*.15);
        cp.setY(i,y-clamp(y)*(.56*(1-k)+.16*k*cos(17*a)));
        cc.push(k,k,k);
      }
      seat.geometry.setAttribute('color',new T.Float32BufferAttribute(cc,3));
      const piping=mesh(pad,new T.TorusGeometry(16,.18,6,64),gold,0,1.2);
      piping.rotation.x=PI/2;piping.scale.y=.95;
      kit.batch(pad);
    }

    // Guard hairs grow out from the same parametrised skins as the undercoat.
    // Independent buffers let each joint keep its own motion without skinning.
    const coat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.97});
    // Every rig shares the same coat. Beyond the pier, the light follows
    // the sun and moon as the camera turns.
    coat.defines={...coat.defines,LAKE_COAT:pier?0:1};
    if(pierMaps)coat.defines.PIER_FLEECE=1;
    if(hearth)coat.defines.DINING_COAT=1;
    const press={value:new T.Vector4(0,0,0,0)};
    coat.onBeforeCompile=shader=>{
      // Soft contact in the outer coat, in world metres. Displace only
      // the surface under the fingertips without affecting ears or eyes.
      shader.uniforms.crownTouch=press;
      if(hearth)shader.uniforms.hearth=hearth;
      shader.uniforms.napTex={value:pierMaps?.fleece??makeNap(kit)};
      shader.vertexShader=`
        attribute vec2 tuft; varying vec2 coatPart; uniform vec4 crownTouch; varying vec3 furPos; varying float contactShade;
        #ifdef DINING_COAT
        varying float pinna;
        #endif
      `+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        furPos=position;coatPart=tuft;
        #ifdef DINING_COAT
        // Ear-local thickness follows the ear pivot through every twitch.
        // Keep the thick base and the rolled outer seam opaque.
        pinna=0.;
        if(tuft.x>2.5){
          coatPart.x=0.;
          float ridge=abs(position.x)+.54*position.y;
          pinna=smoothstep(1.1,5.6,position.y)*(1.-smoothstep(5.1,6.2,ridge));
        }
        #endif
        vec3 fromFinger=(modelMatrix*vec4(position,1.)).xyz-crownTouch.xyz;
        float r2=dot(fromFinger,fromFinger);
        contactShade=crownTouch.w*(1.-smoothstep(.00003,.0048,r2));
        transformed-=normal*.37*contactShade;
      `);
      shader.uniforms.coatAge=coatAge;shader.uniforms.furLight=furLight;shader.uniforms.galleryLight=galleryLight;
      shader.fragmentShader=`
        uniform float coatAge; uniform sampler2D napTex; uniform vec3 furLight; uniform vec2 galleryLight;
        varying vec2 coatPart; varying vec3 furPos; varying float contactShade;
        #ifdef DINING_COAT
        uniform vec4 hearth;
        varying float pinna;
        #endif
      `+shader.fragmentShader;
      // The ribbon normals follow the coat on both sides of the blade.
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          // On the forehead the fleece parts above the nose. The chest and
          // limbs are combed downwards with a gentle curl around the bone.
          vec2 radial=furPos.xy+vec2(.04,1.85);
          float comb=atan(radial.y,radial.x)*.63661977+.007*sin(.96*length(radial));
          vec2 locks=vec2(comb,length(radial)*.089);
          vec2 strand=vec2(furPos.x*.094+furPos.z*.031+.008*sin(.96*furPos.y+.48*furPos.x),furPos.y*.072);
          vec2 groom=mix(strand,locks,min(1.,coatPart.x));
          // On a walking cat the nap follows the spine towards the tail.
          if(coatPart.x>1.5){
            float turn=atan(furPos.x,furPos.y-19.28);
            groom=vec2(.63661977*turn+.008*sin(.77*furPos.z),furPos.z*.078);
          }
          // Silky juvenile guard hairs lie flatter and form finer locks.
          float sleek=4.*coatAge*(1.-coatAge);
          groom*=vec2(1.+.16*sleek,.96+.10*coatAge);
          #ifdef PIER_FLEECE
          // One full turn at the brow. A lower frequency layer carries
          // the underlying locks across many individual geometry hairs.
          vec2 flow=groom*vec2(.50,.52);
          if(coatPart.x<.5)flow.x*=1.82;
          // The coat grows around the eye sockets and down the bridge of
          // the nose. Break the polar convergence into two short cheek fans.
          float muzzle=step(.5,coatPart.x)*smoothstep(5.1,8.3,furPos.z)
            *(1.-smoothstep(2.15,5.84,length(radial*vec2(.81,1.))));
          flow.x+=.011*sin(13.*flow.y+2.*sin(furPos.x*.76))+.006*sin(furPos.y*.82+furPos.x*.61);
          vec3 nap=texture2D(napTex,flow).rgb;
          vec3 lock=texture2D(napTex,flow*vec2(.5,.58)+vec2(.057,.18)).rgb;
          if(muzzle>.001){
            vec2 faceUV=furPos.xy*vec2(.165,.143);
            faceUV.x+=.061*sin(faceUV.y*4.+.7*furPos.x);
            vec3 shortHair=texture2D(napTex,faceUV).rgb;
            nap=mix(nap,shortHair,muzzle);
            lock=mix(lock,shortHair,.91*muzzle);
          }
          float down=lock.r;
          float fleece=nap.r;
          float fibers=(.68*(fleece-.5)+.47*(down-.5)+.44*(lock.b-.5))*(1.-.5*muzzle);
          float velvetBlack=1.-smoothstep(.029,.14,diffuseColor.r);
          diffuseColor.rgb*=max(.42,1.02+fibers*(1.+.57*velvetBlack));
          diffuseColor.rgb+=vec3(.018,.022,.033)*down*(.36+velvetBlack);
          vec2 combDir=coatPart.x>.5?normalize(radial+vec2(.0001)):vec2(0.,-1.);
          float slope=((nap.g-.5)*.41+(lock.g-.5)*.26)*(1.-.64*muzzle);
          #else
          float fleece=texture2D(napTex,groom).r;
          float down=texture2D(napTex,groom*vec2(.47,.61)+.004*fleece).r;
          diffuseColor.rgb*=.688+.298*fleece+.17*down+.071*coatAge*(fleece-.46);
          diffuseColor.rgb+=vec3(.016,.019,.025)*(1.-coatAge)*down;
          #endif
        `)
        .replace('#include <normal_fragment_begin>', `
          #include <normal_fragment_begin>
          normal *= faceDirection;
          #ifdef PIER_FLEECE
          normal=normalize(normal+vec3(combDir.y,-combDir.x,0.)*slope);
          #endif
        `)
        .replace('#include <opaque_fragment>', `
          float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
          float top=smoothstep(-.65,.75,normal.y);
          outgoingLight*=1.-contactShade*.34;
          vec3 tip=mix(vec3(.38,.47,.7),vec3(1.,.63,.32),smoothstep(.01,.32,diffuseColor.r));
          // The sun and moon turn with the camera. Keep the pier's fixed
          // key light and let the lake's ambient sheen fade at night.
          vec3 keyDir=vec3(-.77,.63,-.095);
          #if LAKE_COAT && NUM_DIR_LIGHTS > 0
            keyDir=directionalLights[0].direction;
          #endif
          float backlight=smoothstep(-.1,.97,dot(normal,keyDir));
          float flicker=.55+.58*down+.22*fleece;
          float velvet=(1.-smoothstep(.02,.12,diffuseColor.r))*max(0.,.72*down+.28*fleece-.36);
          float skyLight=max(furLight.r,max(furLight.g,furLight.b));
          outgoingLight+=skyLight*vec3(.048,.062,.079)*sleek*rim*top*fleece;
          outgoingLight+=skyLight*vec3(.016,.017,.026)*velvet*(.69+top);
          outgoingLight+=skyLight*rim*(.018+.17*top)*mix(tip,vec3(1.,.88,.75),diffuseColor.b);
          outgoingLight+=furLight*backlight*(.008+rim*(.54+.84*coatPart.y))*flicker*(1.-contactShade);
          #ifdef PIER_FLEECE
          // A cool sheen across the nap, warm light at the tips. Give
          // dark coats room for a contour and retain detail on white ones.
          float rake=dot(combDir,vec2(-.79,.61));
          float sheen=(.17+.83*rake*rake)*(.32+.68*top);
          outgoingLight+=vec3(.029,.038,.067)*sheen*(.38+down+2.*slope)*(.47+velvetBlack);
          outgoingLight+=vec3(.038,.035,.024)*fleece*coatPart.y;
          outgoingLight*=1.-.19*velvetBlack;
          outgoingLight*=1.-.14*smoothstep(.58,1.,diffuseColor.b);
          #endif
          if(galleryLight.x>0.){
            // World-space ripples continue across the moving ears and coat.
            vec3 pos=cameraPosition-vViewPosition*mat3(viewMatrix);
            float wave=sin(25.*pos.x+13.*pos.z+6.*pos.y+galleryLight.y)+.65*cos(21.*pos.z-18.*pos.y-.78*galleryLight.y);
            float pool=galleryLight.x*(.19+.81*smoothstep(.67,1.53,wave));
            outgoingLight+=furLight*pool*(.049+.19*rim+.096*diffuseColor.g)*(.18+.82*top)*flicker;
          }
          #ifdef DINING_COAT
          if(hearth.w>0.){
            // The point light already shades the undercoat. Separate the
            // thin tips against the sky without bleaching the lit flank.
            vec3 toFire=(viewMatrix*vec4(hearth.xyz,1.)).xyz+vViewPosition;
            float incidence=dot(normal,normalize(toFire));
            float flux=hearth.w*min(1.42,1810./(dot(toFire,toFire)+370.));
            float strandLight=smoothstep(-.33,.65,incidence)*(.23+.77*rim);
            float tips=(.064*rim+.31*coatPart.y)*flicker*strandLight;
            float headroom=1./(1.+1.58*max(outgoingLight.r,outgoingLight.g));
            outgoingLight+=vec3(1.,.45,.117)*flux*headroom*tips*(1.-contactShade);
            // Grazing fire shines through the thin part of a turned ear.
            float wrap=1.-smoothstep(-.6,.46,incidence);
            outgoingLight+=vec3(.29,.047,.014)*pinna*flux*wrap*headroom*(.83+.26*down);
          }
          #endif
          #include <opaque_fragment>
        `);
    };
    const levels=[],clumps=[];
    function brush(parent,acrossBack=false,part=null){
      const verts=[],normals=[],colors=[],indices=[],distant=[],strands=[],fiberNormals=[],fiberColors=[];
      let radial=false;
      function vertex(p,n,c){
        verts.push(p.x,p.y,p.z);normals.push(n.x,n.y,n.z);colors.push(c.r,c.g,c.b);
      }
      function blade(p,n,d,c,l,w){
        const tangent=d.addScaledVector(n,-d.dot(n)).normalize();
        const side=vec().crossVectors(n,tangent).normalize();
        const hue=.83+rnd()*.24,twist=rnd()-.5;
        // Sweep neighbouring hairs in loose locks. A few longer fibres catch
        // the light over the shorter down at the cheeks, crown and chest.
        const lock=sin(2.27*p.x+.69*p.z+.63*p.y)+.62*sin(3.23*p.y+.88*p.z-.47*p.x);
        const loft=.36+.108*lock+.23*rnd();
        l*=1+.14*lock;
        if(radial){
          const crest=clamp((p.y-3)*.25);
          l*=1+.62*crest+.38*clamp((abs(p.x)-6.3)*.43);
          tangent.x+=crest*(.31+.17*lock);
          tangent.y-=.22*clamp((abs(p.x)-6.5)*.4);
          tangent.normalize();
        }
        const end=p.clone().addScaledVector(tangent,l*.92).addScaledVector(side,l*(.245*twist+.084*lock))
          .addScaledVector(n,l*loft);
        if(pierMaps)w*=.67;
        side.multiplyScalar(w).addScaledVector(n,twist*w);
        const nn=n.clone().addScaledVector(tangent,.072*lock+.138*twist).normalize();
        strands.push(p.x-side.x,p.y-side.y,p.z-side.z,p.x+side.x,p.y+side.y,p.z+side.z,end.x,end.y,end.z);
        for(const k of [.816,.871,1.146]){
          fiberNormals.push(nn.x,nn.y,nn.z);
          fiberColors.push(c.r*hue*k,c.g*hue*k,c.b*hue*k);
        }
      }
      // 'patch' samples a continuous surface. The outer fibres use a different
      // sampling sequence than the skin mesh to avoid a visible row pattern.
      function patch(nu,nv,count,fn){
        // Match the distribution of tufts on each rig,
        // concentrating the shared geometry budget on the face.
        if(nu<80){nu=Math.ceil(nu*.76);nv=Math.ceil(nv*.76);}
        count=Math.floor(count*(radial?1.06:.54));
        if(pierMaps)count=Math.ceil(count*(radial?1.49:1.25));
        // A town cat occupies about one tile. Keep the markings, joints
        // and shader, but group the hairs into wider locks at that scale.
        if(town){
          nu=Math.max(8,Math.ceil(nu*.54));nv=Math.max(5,Math.ceil(nv*.54));
          count=Math.ceil(count*(radial?.22:.105));
        }
        const base=verts.length/3;
        for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
          const {p,n,c}=fn(i/nu,j/nv);
          vertex(p,n,c.multiplyScalar(.866+.055*rnd()));
          if(i&&j){
            const k=base+j*(nu+1)+i;
            indices.push(k-nu-2,k-nu-1,k,k-nu-2,k,k-1);
          }
        }
        // The map reuses the skin vertices but connects alternate rows.
        const stride=nu>=40?3:2;
        for(let j=0;j<nv;j+=stride)for(let i=0;i<nu;i+=stride){
          const a=base+j*(nu+1)+i,b=a+min(stride,nu-i);
          const delta=(nu+1)*min(stride,nv-j);
          distant.push(a,b,b+delta,a,b+delta,a+delta);
        }
        for(let i=0;i<count;i++){
          const {p,n,c,d,l}=fn(rnd(),rnd());
          if(l>.02){
            const length=.56+rnd()*.58;
            const width=(.036+.038*rnd())*(town?2.15:1);
            blade(p,n,d,c,l*length,width*min(1,l*1.6));
          }
        }
      }
      function ball(center,radii,count,fn,res=24,shape=null){
        const [x,y,z]=center,[a,b,c]=radii;
        // The broad ellipsoid around the head pivot is groomed radially.
        if(x===0&&y===0&&z===0&&a>7)radial=true;
        patch(res,Math.ceil(res*.62),count,(u,v)=>{
          const phi=PI*(v-.5),th=u*tau;
          const dx=sin(th)*cos(phi),dy=sin(phi),dz=cos(th)*cos(phi);
          const n=vec(dx/a,dy/b,dz/c).normalize();
          const p=vec(x+dx*a,y+dy*b,z+dz*c);
          if(shape)shape(p,n);
          return {p,n,...fn(p,n)};
        });
      }
      function finish(ear=false){
        const build=(pos,norm,tint)=>{
          const g=new T.BufferGeometry();
          g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
          g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
          g.setAttribute('color',new T.Float32BufferAttribute(tint,3));
          const part=new Uint8Array(2*pos.length/3);
          const region=ear&&hearth?3:acrossBack?2:radial?1:0;
          if(region)for(let i=0;i<part.length;i+=2)part[i]=region;
          if(pos===strands)for(let i=5;i<part.length;i+=6)part[i]=1;
          g.setAttribute('tuft',new T.BufferAttribute(part,2));
          return mesh(parent,g,coat);
        };
        const skin=build(verts,normals,colors);skin.geometry.setIndex(indices);
        skin.castShadow=true;
        const mapGeometry=new T.BufferGeometry();
        for(const [key,attr] of Object.entries(skin.geometry.attributes))mapGeometry.setAttribute(key,attr);
        mapGeometry.setIndex(distant);
        // A prefix of the index list keeps one in four hairs across the
        // entire animal on a slower device, including ears, feet and paws.
        const hairs=build(strands,fiberNormals,fiberColors);
        const order=[];
        for(let j=0;j<4;j++)
          for(let i=j*3;i<strands.length/3;i+=12)order.push(i,i+1,i+2);
        hairs.geometry.setIndex(order);
        if(!pier&&(radial||acrossBack||part))clumps.push({
          geometry:hairs.geometry,position:hairs.geometry.attributes.position,
          part:radial?'face':acrossBack?'back':part
        });
        levels.push([hairs,strands.length/3,skin,skin.geometry,mapGeometry]);
      }
      return {ball,patch,finish};
    }

    const body=joint(root,0,pier?.16:2.63,0);
    const mitten=(p,n)=>({c:ivory.clone().multiplyScalar(.62+.31*max(0,n.y)),d:vec(n.x,-1,1),l:.42});
    // Evaluate each sleeve in the kitten's resting coordinates. Bent limbs
    // keep the same rings and the same side-specific calico socks.
    function sleeveCoat(p,s){
      const q=p.x*s-3;
      const bend=.42*q+.54*cos(2.31*p.x+.47*p.z)+.23*sin(p.y+p.x*1.7);
      const band=clamp((cos(1.92*p.y-bend+1.78)-.12)*1.56);
      const height=calico?(s<0?13.5:8.2):tux?6.2:6.9;
      const sock=clamp(.46*(height-p.y)+.21*bend);
      const c=jacket(saffron.clone().lerp(umber,band*(silver?.86:.64)),p,sock).lerp(ivory,sock);
      c.multiplyScalar(.99-.37*clamp((p.y-9)*.22));
      return {c,d:vec(.16*q,-1,.18+.42*sock),l:1.09-.43*band+.12*sin(2.64*p.x+p.y*.65)};
    }
    function tailCoatAt(v,a){
      const c=tailPigment(v,clamp(1.6*cos(v*27+.44*cos(3*a))));
      return {c,l:1.58+.22*cos(9*a+29*v)};
    }
    let tail,lean,haunch,foreleg,feet,hind,walkForm,arm;
    const toes=[],lids=[];
    if(!walking){
      // Long bones lengthen much more than the face and mittens. Keep the
      // haunches and feet anchored while the neck leans over the dish.
      lean=joint(body,0,0,0);
      haunch=joint(body,0,0,0);foreleg=joint(body,0,0,0);feet=joint(body,0,0,0);
      const trunk=brush(lean,false,'bib');
      hind=joint(feet,0,0,0);
      const hips=brush(haunch),legs=brush(foreleg),paws=brush(hind);
      function bodyCoat(p,n) {
        const {x,y,z}=p;
        const ripple=.26*sin(x*2.1+y*.7)+.11*cos(3*z-y);
        const w=y+z*.245+.25*sin(z)+ripple;
        const chest=clamp((z-3.6-.42*abs(x)+ripple)*.89);
        const c=copper.clone().lerp(saffron,.54+.39*sin(z*.57+y*.46));
        const bars=clamp((sin(1.39*w+.59*sin(y*.47))-.14)*1.82);
        c.lerp(umber,bars*.91).lerp(ivory,chest);
        c.copy(jacket(c,p,chest));
        c.multiplyScalar(.49+.48*clamp(y*.22)-.26*clamp((y-17)*.27));
        // A soft ruff flows down from either side of the chin. The silver
        // tabby's dark bands split before they reach the pale lower bib.
        const ruff=clamp((z-5)*.4)*clamp((y-7)*.6);
        const ribs=cos(1.52*y-.49*abs(x)+ripple);
        const part=clamp(.85*abs(x)+.24*(y-12)+ripple-.8);
        if(silver)c.lerp(umber,ruff*part*.76*clamp((ribs-.20)*1.9));
        if(coatId===0)c.lerp(chestnut,ruff*.42*part*clamp(1.22*ribs));
        c.multiplyScalar(1-.28*ruff*clamp((y-12)*.27));
        const locks=sin(2.3*x+.38*y+.47*z);
        return {c,d:vec(-.025*x+.13*locks,-1,-.35+.61*ruff),
          l:1.37+.24*locks+ruff*(.12-.44*part)+.11*sin(1.82*y)};
      }
      trunk.ball([0,11,-1.65],[8.14,12.42,8.11],11600,bodyCoat,68,p=>{
        const f=clamp((p.y-7)/12);
        p.x*=1-.138*f;p.z=p.z*(1-.21*f)+f*4.9;
      });
      // Chest ruff blending into the two white mittens.
      trunk.ball([0,16.4,5.3],[5.8,8.25,4.47],7450,bodyCoat,44,p=>{
        p.z-=.19*max(0,12-p.y);
        const collar=clamp((p.y-10)*.106);
        p.z+=clamp((p.z-5.2)/3)*(.87+.18*sin(p.x*1.51+.47*p.y));
        p.x*=1+.14*clamp((16-p.y)*.22)+collar*.19;
      });
      // The pier is flat. Keep a small soft shadow on the boards below each
      // front paw as it reaches, fading it out when the kitten lifts a foot.
      const footprint=pier&&new T.MeshBasicMaterial({
        color:0x321706,transparent:true,depthWrite:false,
        map:kit.paint(64,64,c=>{
          const g=c.createRadialGradient(32,32,0,32,32,32);
          g.addColorStop(0,'#fff');g.addColorStop(.4,'#fff9');g.addColorStop(1,'#fff0');
          c.fillStyle=g;c.fillRect(0,0,64,64);
        })
      });
      for(const s of [-1,1]){
        hips.ball([5*s,5.77,-3.34],[5.06,6.38,6.03],3200,bodyCoat,46);
        paws.ball([6*s,1.57,2.43],[2.69,1.91,4.3],300,mitten);
        const mobile=s<0&&(!dining||preview);
        if(mobile)arm=joint(foreleg,0,0,0);
        const sleeve=mobile?brush(arm):legs;
        sleeve.ball([s*3,8.24,7.11],[2.64,8.12,2.49],3120,p=>sleeveCoat(p,s),42,(p,n)=>{
          const ankle=clamp((7.2-p.y)*.29);
          p.z+=1.48*ankle;
          p.x+=(p.x-s*3)*.13*ankle;
          n.y+=.41*ankle;
          n.normalize();
        });
        if(mobile)sleeve.finish();
        const toe=joint(feet,0,0,0),front=brush(toe);
        const shadow=pier&&mesh(root,new T.PlaneGeometry(9.55,11.9),footprint.clone());
        if(shadow)shadow.rotation.x=-PI/2;
        const pads=s<0&&pierMaps?pierMaps.pads(kit,toe,coatId):null;
        toes.push({toe,s,shadow,pads});
        const softPaw=pierMaps?(p,n)=>{
          const m=mitten(p,n);
          const below=clamp(-n.y*1.6);
          const x=abs(p.x-s*3.15);
          const heel=pulse(x,0,1.95)*pulse(p.z,7.9,1.84);
          const toes=pulse(x,.68,.73)*pulse(p.z,10.51,1.12)+pulse(x,2.05,.74)*pulse(p.z,9.68,1.06);
          m.c.multiplyScalar(1-.57*below*max(heel,toes));
          m.d.set(n.x,-.67,1.08+.23*cos(4*p.x));
          return m;
        }:mitten;
        front.ball([3.15*s,1.91,8.37],[3.02,2.54,3.65],970,softPaw,24,(p,n)=>{
          p.z+=.28*clamp((p.y-2)*.62);
          n.y*=1-.65*clamp((p.y-2)*.53);
          n.normalize();
        });
        if(pierMaps){
          for(const k of [-1.5,-.5,.5,1.5])front.ball([3.15*s+k*1.32,1.35,10.83-.47*k*k],[.99,1.58,1.49],175,softPaw,20);
        }else for(const k of [-1,0,1])front.ball([3.15*s+k*1.44,1.35,10.6-.43*abs(k)],[1.25,1.57,1.56],152,mitten,16);
        front.finish();
      }
      trunk.finish();hips.finish();legs.finish();paws.finish();
      tail=joint(body,0,4.1,-6.8);
      const tailCoat=brush(tail,false,'tail');
      const tailUp=pier&&(coatId===0||calico||tux);
      const path=new T.CatmullRomCurve3(tailUp?[
        vec(0,0,0),vec(-6,2,-4.5),vec(-10.7,9,-4),vec(-12,18,-4),
        vec(-10.8,24,-4),vec(-7.7,26,-3),vec(-5.9,25.55,-2.4)
      ]:[
        vec(0,0,0),vec(-6,-1,-2.5),vec(-11.35,-2.2,1),vec(-12.1,-2.6,7.8),
        vec(-10.64,-2.45,13.47),vec(-7.3,-2.05,15.87)
      ]);
      tailCoat.patch(20,90,5460,(u,v)=>{
        const d=path.getTangent(v),a=u*tau;
        const side=vec().crossVectors(tailUp?vec(0,0,1):vec(0,1,0),d).normalize();
        const n=side.clone().multiplyScalar(sin(a)).addScaledVector(vec().crossVectors(d,side),cos(a));
        const r=(pier?2.15-.14*v:1.99-.26*v)*sqrt(clamp((1-v)*15));
        const p=path.getPoint(v).addScaledVector(n,r);
        return {p,n,d,...tailCoatAt(v,a)};
      });
      tailCoat.finish();
    }

    // Walking uses the same mask, ear joints, coat and paws as the seated
    // companion. The head turns independently of the spine and shoulder roll.
    function walkingRig(){
      const thorax=joint(body,0,0,0),spine=brush(thorax,true),legs=[],tailBones=[];
      function backCoat(p,n){
        const {x,y,z}=p;
        const flow=z*.91+.34*sin(x*.77+y*.41)+.43*cos(y*.84)+.28*sin(z*.82);
        const stripe=clamp(1.81*(cos(flow*1.41)-.13))*clamp(.36+.11*(y-16));
        const line=clamp(1.35-.53*abs(x))*clamp((y-22)*.45);
        const chest=clamp((z-11.45-.43*abs(x)+.35*cos(1.35*y))*.82);
        const belly=clamp((14.31-y)*.65);
        const c=copper.clone().lerp(saffron,.51+.32*sin(z*.36+y*.22));
        c.lerp(umber,.93*max(line,stripe)).lerp(ivory,max(chest,belly));
        c.copy(jacket(c,p,max(chest,belly)));
        const ruff=chest*clamp((23-y)*.43);
        if(silver||coatId===0){
          const ribs=cos(1.52*y-.49*abs(x)+.21*sin(2*x+.7*y));
          c.lerp(silver?umber:chestnut,ruff*(silver?.78:.42)*clamp(abs(x)-.59)*clamp(1.64*(ribs-.16)));
        }
        c.multiplyScalar((.59+.42*clamp((y-12)/10))*(1-.19*chest*clamp((y-16)*.32)));
        const locks=sin(x*2.41+z+.32*y);
        return {c,d:vec(n.x*.45+.12*locks,-.77-.3*chest,-1.15+1.36*chest),
          l:1.48+.31*locks+ruff*.37};
      }
      spine.ball([0,19.28,-.22],[7.42,7.59,17.92],15800,backCoat,76,p=>{
        p.x*=1-.12*pulse(p.z,-2.2,4.8);
        p.y+=.85*pulse(p.z,-9,5.3)+.50*pulse(p.z,9,4.5);
      });
      spine.ball([0,21.66,11.6],[6.48,7.89,6.08],6200,backCoat,48);
      spine.finish();
      // Each tail section overlaps the next. Its markings continue along
      // one length coordinate, with a lighter tuft at the tip.
      let base=joint(body,0,22.7,-13.55);
      const sections=5,span=5.2;
      for(let j=0;j<sections;j++){
        const band=brush(base,false,'tail');
        band.patch(21,17,1160,(u,v)=>{
          const a=u*tau,y=v*(span+1)-.5,q=clamp((y/span+j)/sections);
          const r=(2.05-.27*q)*sqrt(clamp((1-q)*15));
          const n=vec(sin(a),0,cos(a));
          const p=vec(r*n.x,y,r*n.z);
          return {p,n,d:vec(0,1,0),...tailCoatAt(q,a)};
        });
        band.finish();tailBones.push(base);
        base=joint(base,0,span,0);
      }
      // Nominal bones point down. Their lengths are adapted to the ground
      // contact so that the foot does not slide when the shoulder rises.
      const downward=vec(0,-1,0),axis=vec();
      function bone(parent,length,rad,type,rear){
        const pivot=joint(parent,0,0,0),coat=brush(pivot);
        const side=Math.sign(parent.position.x);
        // Offsets unfold the thigh, shin and heel into a single continuous
        // length coordinate, so the stripes don't repeat at the knee.
        const origin=(rear?21.55:19.8)-[0,9.8,18.6][type];
        coat.ball([0,-length*.50,0],[rad,length*.51+rad*.42,rad*(type===0?1.22:.95)],
          type===0?2160:1180,(p,n)=>{
            const o=sleeveCoat(vec(3*side+p.x,origin+p.y,7.11+p.z),side);
            o.d.z=type===0?-.43:-.15;
            o.l*=type===0?1.54:1.03;
            return o;
          },32,p=>{
            const s=1.08+.12*clamp(p.y*.29+.5)-.12*clamp(-p.y/length);
            p.x*=s;p.z*=s;
          });
        coat.finish();
        function connect(x,y,z,ex,ey,ez){
          axis.set(ex-x,ey-y,ez-z);
          pivot.position.set(x,y,z);
          const girth=1+.18*grown-.035*young+.051*adult;
          pivot.scale.set(girth,axis.length()/length,girth);
          pivot.quaternion.setFromUnitVectors(downward,axis.normalize());
        }
        return connect;
      }
      for(const rear of [false,true])for(const side of [-1,1]){
        const jointRoot=joint(root,side*(rear?4.35:3.56),0,0);
        const thigh=bone(jointRoot,9.8,rear?3.42:2.72,0,rear);
        const shin=bone(jointRoot,8.8,rear?2.14:1.95,1,rear);
        const ankle=rear?bone(jointRoot,4.55,1.78,2,true):null;
        const foot=joint(jointRoot,0,0,0),toes=brush(foot);
        toes.ball([0,.21,.48],[2.36,1.75,2.83],690,mitten,24);
        for(const j of [-1,0,1])
          toes.ball([j*1.24,-.21,2.32-.41*abs(j)],[.99,1.22,1.21],134,mitten,16);
        toes.finish();
        legs.push({rear,side,jointRoot,foot,thigh,shin,ankle});
      }
      walkForm=g=>{
        thorax.position.y=2.05*g+1.29*young-.59*adult;
        thorax.scale.set(1+.27*g-.092*young+.081*adult,1+.23*g-.047*young+.032*adult,1+.33*g);
        tailBones[0].position.set(0,22.7+7.24*g,-13.55*(1+.33*g));
        tailBones[0].scale.set(1+.19*g+.13*adult,1+.32*g,1+.19*g+.13*adult);
        for(const {side,rear,jointRoot,foot} of legs){
          jointRoot.position.x=side*(rear?4.35:3.56)*(1+.24*g);
          foot.scale.setScalar(1+.16*g);
        }
      };
      let step=0,motion=0;
      const smooth=q=>clamp(q)**2*(3-2*clamp(q));
      return (t,dt,speed,jump,head,tap,swingTail,reply,trail)=>{
        const v=abs(speed),gallop=smooth((v-1.8)*.83),trot=smooth((v-.67)*1.26);
        const hz=(1.22+1.22*v)/(1+.21*grown-.066*young+.045*adult),stance=.61-.14*trot-.15*gallop;
        step=(step+dt*hz*clamp(v/.25))%1;
        motion+=(clamp(v/.24)-motion)*(1-exp(-dt*12));
        // Travel is local to this adventurer. Sharing a town rig between
        // identical coats must never transfer another cat's gait phase.
        const sitDown=town?trail?.settle??0:0;
        if(town){
          step=((trail?.stride??0)/(38+14*grown))%1;
          motion=clamp(v/.24);
        }
        const stride=min(10.9*(1+.24*grown),v/root.scale.x/hz*stance*.5);
        const wave=tau*step,roll=.61*sin(wave)*motion*(1-gallop);
        const bob=motion*((.48+.24*young-.16*adult)*cos(wave*2)+gallop*1.32*sin(wave))+.16*sin(t*(2.85-.57*grown));
        body.position.set(roll,bob,0);
        body.rotation.set((-.017*cos(wave)+.066*gallop*sin(wave))*motion-.052*jump,
          .036*sin(wave)*motion,-.023*roll,'YXZ');
        head.position.set(0,26.73+8.61*grown-.51*bob-1.84*motion+1.1*jump,14.95+5.87*grown+.61*motion);
        head.rotation.order='YXZ';
        head.rotation.x=-.36+(town?.158:.31)*motion+.043*sin(t*2.33)-.19*jump;
        head.rotation.y=(.24-.20*motion)*sin(t*1.43)-.026*sin(wave)*motion;
        head.rotation.z=.089*cos(t*1.57)*(1-motion)+.12*pulse(t%8.3,3.33,.48);
        if(town){
          // At rest the pelvis lowers first, the front feet stay planted
          // and the shoulders rotate up above them. Finish on the seat rig.
          const drop=4.36*sitDown,tilt=.78*sitDown;
          thorax.rotation.x=-tilt;
          thorax.position.set(0,2.05*grown+1.29*young-.59*adult-drop+19.28*(1-cos(tilt)),19.28*sin(tilt));
          thorax.scale.z=(1+.33*grown)*(1-.17*sitDown);
          head.position.z-=(11.83+4.84*grown)*sitDown;
          head.position.y+=(-.2+2.24*grown)*sitDown-1.12*sin(PI*sitDown);
          head.rotation.x+=.18*sitDown;
          tailBones[0].position.set(-3*sitDown,22.7+7.24*grown-(17.1+6*grown)*sitDown,(-13.55+6.31*sitDown)*(1+.33*grown));
        }
        const strideLift=2.75+.62*young-.29*adult+1.42*trot+1.2*gallop;
        for(const leg of legs){
          const {rear,side,thigh,shin,ankle,foot}=leg;
          // A lateral four-beat walk closes to a diagonal trot, then a
          // bounding gallop as the kitten runs to catch up.
          const phase=(step+(side>0?.5-.39*gallop:0)+(rear?0:.73-.23*trot-.08*gallop))%1;
          const swing=clamp((phase-stance)/(1-stance));
          const lift=sin(PI*swing)*motion;
          const offset=phase<stance?1-2*phase/stance:-cos(PI*swing);
          const hip=(rear?-10.5:10.23)*(1+.33*grown)+sitDown*(rear?6.82+2.8*grown:-2.36-2.17*grown);
          const pawLift=!rear&&side<0?tap:0;
          const footY=3.27*pawLift+1.64*(1+.16*grown)+lift*strideLift+jump*(rear?3.16:5.15);
          const footZ=2.41*pawLift+hip+(rear?-.33:.58)+stride*offset*(1-jump)+jump*(rear?-7.9:6.4);
          // The hind paw passes just outside the forepaw during a full stride.
          const passing=smooth((6-(rear?-footZ:footZ))/5);
          const fx=side*(rear?2.58:-1.43)*passing;
          foot.position.set(fx,footY,footZ);
          foot.rotation.x=-.24*pawLift+lift*.41*cos(swing*PI)+jump*.47;
          const hY=((rear?19.8:18.63)-(rear?9.67:1.19)*sitDown)*(1+.34*grown)+bob+side*.32*sin(wave)*motion;
          const hZ=hip+.55*motion*cos(tau*phase);
          const y=footY+(rear?5.43:1.37)*(1+.3*grown),z=footZ-(rear?2.05+lift*1.36:.52);
          const dy=y-hY,dz=z-hZ,d=Math.hypot(dy,dz);
          // Fore elbows bend back, hind knees forward; the hock bends back.
          const along=rear?.54:.48;
          const radius=(rear?8.55:8.92)*(1+.37*grown);
          const flex=(rear?.82:-(.38+.46*motion))*sqrt(max(.49,radius**2-.25*d*d));
          const kY=hY+along*dy+dz*flex/d,kZ=hZ+along*dz-dy*flex/d;
          const kX=fx*.4,x=rear?fx*.72:fx;
          thigh(0,hY,hZ,kX,kY,kZ);shin(kX,kY,kZ,x,y,z);
          if(ankle)ankle(x,y,z,fx,footY+.67,footZ-.14);
        }
        for(let i=0;i<sections;i++){
          const section=tailBones[i];
          const bend=i===0?(town?-.69:-1.07)-.26*motion-.48*jump-.17*grown+.19*young:.37+.13*cos(i*1.53)-.22*jump;
          section.rotation.x=bend+(i===0?.24*reply:.016*reply)+.081*sin((2.24+.48*young-.37*adult)*t-.57*i)+.035*motion*sin(wave-.25*i);
          section.rotation.z=((i===0?.23:.12)+swingTail)*sin(t*2.04-i*.65)+.025*sin(wave-.66*i)*motion;
          if(sitDown){
            // Pass around the near flank before curling across the toes.
            section.rotation.x+=((i===0?1.68:0)-section.rotation.x)*sitDown;
            section.rotation.z+=((i===0?.99:-.4)-section.rotation.z)*sitDown;
            if(!i)section.rotation.z+=1.25*sin(PI*sitDown);
          }
        }
      };
    }

    const stridePose=walking?walkingRig():null;
    const head=joint(body,0,24.63,3.1), muzzle=joint(head,0,0,0), skull=joint(muzzle,0,0,0);
    const mask=brush(head),browHair=joint(head,0,0,0);
    function maskPigment(c,x,y,z,noise){
      if(white)return ivory.clone().lerp(C(0xe1d9de),clamp((-y+1)/13));
      if(black)return coal.clone().lerp(ivory,clamp(.32-.085*y+.21*noise));
      if(tux||calico){
        // Chevron begins on the forehead and opens to the moustache. Only
        // the calico has a broken orange right temple and black left cheek.
        const cheek=clamp((-.7-y+.1*z+noise)*.94);
        const blaze=clamp((1.32-abs(x+.29*sin(y*.52))-.35*y+noise)*1.31);
        const spot=calico?clamp(.6+x*.64+.71*sin(.84*y-.23*z)+noise):0;
        return coal.clone().lerp(saffron,spot).lerp(ivory,max(blaze,cheek)*clamp(.34*z+.3));
      }
      return c;
    }
    const brow=(p,n)=>{
      const {x,y,z}=p,a=abs(x),irregular=.22*sin(2*x+.5*y)+.11*cos(z*4+2*x);
      const bib=clamp((-3.85-y+.19*z+.3*cos(x*.44)+irregular)*1.5);
      const c=saffron.clone().lerp(copper,clamp((3-z)/8+.22*sin(x*1.12)));
      const streak=clamp(1.85*cos(2.05*x-.09*x*y+.15*z+irregular));
      const crown=clamp((y-2.8+.35*abs(x))*1.42)*clamp(1.03-.13*a)*streak;
      const cheek=clamp((a-.46*z-2.92)*.71)*clamp(1.95*cos(y*2.3+z*.92+irregular));
      const socket=pulse(y,.03,1.86)*pulse(a,4.07,1.92)*clamp(z*.3);
      const blaze=clamp(1.55-abs(x*.9)-.187*y+irregular)*clamp(2.6-.45*y)*clamp(z*.19);
      c.lerp(umber,clamp(.97*max(crown,cheek)+socket)).lerp(ivory,max(bib,blaze));
      c.copy(maskPigment(c,x,y,z,irregular)).multiplyScalar(1-.49*socket);
      if(z>5){
        const chin=clamp((z-6.2)*.6)*clamp((-y-1.24)*1.3);
        c.lerp(ivory,chin*.92).multiplyScalar(1-.18*clamp(-y-4.4));
      }
      const d=vec(x*.49, y-.08*z,-3.95+.18*y);
      return {c,d,l:(1-.84*socket)*(.49+1.03*clamp(.98-z*.135)+.43*pulse(a,8.4,1.6)*pulse(y,-2.5,1.7))};
    };
    mask.ball([0,0,0],[9.47,8.4,8.27],19700,brow,112,(p,n)=>{
      p.x*=1+.057*pulse(p.y,-2.2,2.63);
      if(p.z>0)p.z+=1.6*pulse(p.x,0,2.25)*pulse(p.y,-1.86,2.64)-.34*pulse(abs(p.x),4,2)*pulse(p.y,0,2)
        +1.29*pulse(abs(p.x),3.52,3.52)*pulse(p.y,-3.55,1.86);
      if(p.z>0){
        // Carry the cheek up to the whisker bed and over the nasal bridge.
        p.z+=.91*pulse(abs(p.x),3.88,2.68)*pulse(p.y,-3.61,1.88)
          +.28*pulse(p.x,0,1.43)*pulse(p.y,-.57,1.94);
        // Sculpt both whisker pads and the jaw into one continuous skin.
        const a=abs(p.x),q=p.y+3.28;
        const pad=9.77-.103*(a-1.7)**2-.40*q*q;
        const jaw=9.31-.122*p.x*p.x-.36*(q+1.04)**2;
        const round=(u,v,r)=>max(u,v)+r*.25*clamp(1-abs(u-v)/r)**2;
        // Ease into the whisker bed from the sides, so a profile view
        // doesn't stretch the last row of skin at the cheek silhouette.
        const cheek=clamp((p.z-.43)*.31);
        p.z+=(round(p.z,round(pad,jaw,.35),.73)-p.z)*cheek*cheek*(3-2*cheek);
        const soft=clamp((p.z-8.6)*1.25)*clamp(-p.y-1);
        n.lerp(vec((a-1.7)*Math.sign(p.x)*.22,q*.46,1).normalize(),.57*soft).normalize();
      }
    });
    // The filaments narrow along a curved spine. Keep them as geometry so
    // that they catch the side light as the kitten turns its head.
    function vibrissa(points,r){
      const path=new T.CatmullRomCurve3(points.map(p=>vec(...p)));
      const g=new T.TubeGeometry(path,14,r,4),a=g.attributes.position;
      const core=vec(),v=vec();
      for(let i=0;i<=14;i++){
        const u=i/14;path.getPointAt(u,core);
        for(let j=0;j<5;j++){
          const k=i*5+j;
          v.fromBufferAttribute(a,k).lerp(core,.88*u*u);
          a.setXYZ(k,v.x,v.y,v.z);
        }
      }
      mesh(skull,g,paw);
    }
    for(const s of [-1,1]){
      const edge=black?coffee:color(0x653637);
      const lip=curve(skull,edge,.071,[[0,-3,10.04],[.035*s,-3.51,9.82],[.62*s,-3.94,9.83],[1.16*s,-4.09,9.88],
        [1.83*s,-4.085,9.68],[2.39*s,-3.98,9.63],[2.78*s,-3.79,9.57]],16);
      if(pierMaps)lip.position.z=.108;
      for(let i=0;i<7;i++){
        const j=i-3,y=-3.41+.274*j,x=2.36+.54*(i%3);
        const z=9.81-.103*(x-1.7)**2-.4*(y+3.28)**2;
        oval(skull,coffee,s*x,y,z,.064,.059,.056,8);
        const sag=.65+.86*rnd();
        vibrissa([[x*s,y,z],[(5.6+rnd())*s,y+j*.19+.36,z+.74],
          [(9.35+.63*rnd())*s,y+j*.5+.57,z+1.63],[(14.85-abs(j)+1.16*rnd())*s,y+1.16*j-sag,z+1.95]],.039-.003*abs(j));
      }
      // The brow vibrissae are anchored to the forehead, not the growing muzzle.
      for(let i=0;i<3;i++)curve(browHair,paw,.023,[[4.3*s,2,6.41],[6*s,4.6,8],[s*(7+i*.55),5.6+i*.75,8.23]],8,4);
    }
    mask.finish();
    const noseMat=pierMaps?pierMaps.skin([0xf58b90,0xf69eaa,0x713d52,0xc07873,0xf18f8b,0xed9396][coatId],true):color(black?0x603746:0xe28986);
    if(!pierMaps){noseMat.roughness=.39;noseMat.emissive.setHex(0x0d0101);}
    const nose=oval(skull,noseMat,0,-2.46,10.11,1.04,.76,.61,pierMaps?64:42);
    const noseTint=[];
    const attr=nose.geometry.attributes.position;
    for(let i=0;i<attr.count;i++){
      const x=attr.getX(i),y=attr.getY(i);
      attr.setX(i,x*(.92+.76*y));
      attr.setY(i,y*.84-.092*pulse(x,0,.21)*clamp(y*4));
      attr.setZ(i,attr.getZ(i)-.061*pulse(x,0,.086));
      if(pierMaps){
        const v=attr.getX(i),h=attr.getY(i),s=abs(v);
        const groove=pulse(s,.56,.209)*pulse(h,.28*(s-.56)-.064,.135)*clamp(attr.getZ(i)*3);
        attr.setZ(i,attr.getZ(i)-.15*groove+.045*pulse(h,.21,.105));
        nose.geometry.attributes.uv.setXY(i,.5+.51*v,.5+.58*h);
        const tint=(.94+.34*h-.23*pulse(v,0,.055))*(1-.84*groove);
        noseTint.push(tint,tint,tint);
      }
    }
    if(pierMaps)nose.geometry.setAttribute('color',new T.Float32BufferAttribute(noseTint,3));
    nose.geometry.computeVertexNormals();
    for(const s of [-1,1]){
      if(pierMaps)oval(skull,coffee,.545*s,-2.536,10.475,.165,.097,.067,22).rotation.z=s*.46;
      else oval(skull,coffee,.54*s,-2.53,10.54,.193,.144,.12,12).rotation.z=s*.36;
    }
    kit.batch(skull);kit.batch(browHair);
    // The opening sits just behind the two whisker pads. The tongue can
    // slide past the lower lip as the kitten licks its nose after a bite.
    const jaw=(dining||walking&&tux)?joint(muzzle,0,-3.94,9.47):null;
    let tongue;
    if(jaw){
      jaw.visible=false;
      const throat=oval(jaw,color(0x52202e),0,-.61,.11,1.68,.87,.43,32);
      const a=throat.geometry.attributes.position;
      for(let i=0;i<a.count;i++){
        const y=a.getY(i);
        a.setXYZ(i,a.getX(i)*(1+.29*y),y,a.getZ(i)+.19*y);
      }
      throat.geometry.computeVertexNormals();
      const enamel=color(0xffedde);
      for(const sign of [-1,1]){
        const fang=mesh(jaw,new T.ConeGeometry(.158,.48,12),enamel,sign*1.15,-.264,.47);
        fang.rotation.z=PI-.2*sign;
      }
      kit.batch(jaw);
      tongue=oval(jaw,new T.MeshStandardMaterial({color:0xf78d95,roughness:.48}),0,-.58,.48,1.02,.55,.33,32);
      const t=tongue.geometry.attributes.position;
      for(let i=0;i<t.count;i++){
        const x=t.getX(i),y=t.getY(i);
        t.setXYZ(i,x*(1-.16*y),y-.28,t.getZ(i)+.31*y*y-.08*pulse(x,0,.122)*clamp(1+2*y));
      }
      tongue.geometry.computeVertexNormals();
    }
    const ears=[],eyes=[],pupils=[];
    // The same convex cornea and stroma follow the gaze in all four rigs.
    // Sky and water glints follow the reflected ray.
    function fineEye(pupil,{lid,lightTime},s){
      const glass=new T.MeshStandardMaterial({roughness:.48});
      if(pierMaps)glass.defines={...glass.defines,PIER_IRIS:1};
      if(!pier)glass.defines={...glass.defines,LAKE_CORNEA:1};
      if(hearth)glass.defines={...glass.defines,DINING_EYE:1};
      glass.onBeforeCompile=shader=>{
        if(pierMaps)shader.uniforms.irisTissue={value:pierMaps.iris};
        if(hearth)shader.uniforms.hearth=hearth;
        Object.assign(shader.uniforms,{
          pigment:{value:irisColor},innerTint:{value:C([0xff8c36,0x98afff,0xff7a26,0xc49444,0xbd7733,0xb2ca45][coatId])},
          gazeCentre:{value:pupil.position},dilation:{value:pupil.scale},lidOpen:lid,eyeSide:{value:s},lightTime,furLight,bedsideLight,galleryLight,glint,coatAge
        });
        shader.vertexShader='varying vec2 aperture;\n'+shader.vertexShader
          .replace('#include <begin_vertex>','#include <begin_vertex>\n aperture=position.xy/vec2(2.29,2.23);');
        shader.fragmentShader=`
          varying vec2 aperture;
          uniform vec3 pigment,innerTint,gazeCentre,dilation,furLight;
          uniform float lidOpen,eyeSide,lightTime,bedsideLight,coatAge;
          uniform vec2 galleryLight,glint;
          #ifdef DINING_EYE
          uniform vec4 hearth;
          #endif
          #ifdef PIER_IRIS
          uniform sampler2D irisTissue;
          #endif
          float softSpot(vec2 p){return exp(-dot(p,p));}
        `+shader.fragmentShader
          .replace('#include <color_fragment>',`
            float x=aperture.x*eyeSide;
            float mid=.087-.079*x*x+.031*x;
            float arc=sqrt(max(0.,1.-x*x));
            float top=mid+lidOpen*(.869-.051*x*x)*arc-aperture.y;
            float bottom=aperture.y-mid+lidOpen*(.994-.113*x*x)*arc;
            float rim=min(top,bottom);
            float edge=length(aperture);
            float aa=clamp(fwidth(aperture.x)*.66,.013,.065);
            if(rim<0.)discard;
            float openEye=smoothstep(-aa,aa,min(min(top-.115,bottom-.068),.908-edge));
            float shade=smoothstep(.09,.68,top);
            vec2 uv=aperture*(1.-.058*(1.-edge*edge))-gazeCentre.xy*.42+vec2(.061*eyeSide,0.);
            float angle=atan(uv.y,uv.x);
            float r=length(uv);
            float blackEdge=length(uv*vec2(.914/dilation.x,.852));
            float w=sin(9.*angle+2.*r)+.46*sin(18.*angle-4.*r);
            float ridges=sin(27.*angle+w*1.8+4.*r);
            float detail=cos(63.*angle+w*3.-5.*r)*.14+sin(93.*angle+6.*w+r)*.09;
            float fibers=.94+.126*w+.14*ridges+detail*(1.-smoothstep(.023,.045,aa));
            float irisMask=smoothstep(.535-aa,.555+aa,blackEdge);
            float collarette=blackEdge+.022*w+.013*ridges;
            vec3 iris=mix(innerTint,pigment,smoothstep(.556,.782,collarette));
            iris*=fibers*(.30+.91*(1.-smoothstep(-.83,.37,uv.y)));
            iris+=vec3(.19,.108,.048)*exp(-850.*pow(abs(collarette-.622),2.));
            // Each eye keeps its own pigment under a soft juvenile veil.
            // The fine spokes and the limbal ring sharpen as the veil clears.
            float spokes=sin(54.*angle-8.*r+1.7*w)*sin(33.*angle+9.*r);
            iris*=1.+coatAge*(.16*spokes+.09*ridges);
            iris=mix(iris,sqrt(max(iris,vec3(0.)))*vec3(.82,.96,1.17),.126*(1.-coatAge));
            iris*=1.-(.87+.095*coatAge)*smoothstep(.73-.042*coatAge,.925,edge);
            #ifdef PIER_IRIS
            // Fibres live behind the moving lens. Mirror each iris and
            // offset the stroma slightly as the eye looks to either side.
            vec2 tissueUV=uv+(.92-edge)*gazeCentre.xy*.067;
            vec3 tissue=texture2D(irisTissue,.5+.5*vec2(eyeSide,1.)*tissueUV).rgb;
            iris*=max(.31,.99+1.02*(tissue.r-.5)+.63*(tissue.g-.5));
            iris+=tissue.b*(.17+.8*shade)*mix(pigment,vec3(1.,.89,.56),.44);
            iris+=vec3(.033,.06,.065)*(1.-smoothstep(.76,.92,edge));
            #endif
            vec3 pupil=mix(vec3(.013,.008,.012),vec3(.105,.049,.024),smoothstep(.04,.69,-uv.y));
            vec3 stroma=mix(pupil,iris,irisMask)*(.19+.81*shade);
            diffuseColor.rgb=stroma;
          `)
          .replace('#include <opaque_fragment>',`
            vec3 reflected=reflect(-normalize(vViewPosition),normal);
            vec2 p=aperture*.69+.33*reflected.xy;
            // Broken canopy and a bright opening above the shaded horizon.
            float bushes=.074*sin(18.*p.x)+.045*cos(31.*p.x);
            float sky=smoothstep(.055,.26,p.y+bushes);
            float gap=.62+.38*sin(p.x*18.+sin(p.y*9.));
            vec3 gloss=vec3(.058,.068,.089)*sky*gap;
            vec2 sun=p-vec2(-.237,.39);
            gloss+=vec3(2.37,2.43,2.55)*softSpot(vec2(sun.x+.33*sun.y,sun.y)/mix(vec2(.085,.105),vec2(.062,.083),coatAge));
            gloss+=vec3(.32,.48,.54)*(.28+coatAge)*softSpot((p-vec2(.275,-.32))/vec2(.081,.032));
            gloss+=vec3(.53,.62,.86)*softSpot((p-vec2(.014,.491))/vec2(.038,.056));
            gloss+=vec3(.056,.116,.18)*softSpot((p-vec2(.445,.252))/vec2(.058,.189));
            // A moving band of rippled turquoise below the pupil's horizon.
            float ripple=.5+.5*cos(37.*p.y+1.6*sin(12.*p.x+lightTime*1.76)-lightTime*2.11);
            ripple*=.54+.46*cos(23.*p.x+sin(p.y*15.+lightTime)+lightTime*.61);
            gloss+=vec3(.047,.068,.079)*ripple*softSpot((p-vec2(.087,-.23))/vec2(.35,.184));
            gloss+=vec3(.85,.65,.39)*softSpot((p-vec2(.29,-.424+.024*sin(lightTime*1.8)))/vec2(.052,.034));
            #ifdef PIER_IRIS
            vec2 windowGlint=p-vec2(-.324,.27);
            gloss+=vec3(.19,.37,.48)*softSpot((windowGlint+vec2(.15*windowGlint.y,0.))/vec2(.13,.214));
            gloss+=vec3(1.2,1.16,.98)*softSpot((p-vec2(-.064,.315))/.039);
            gloss+=vec3(.35,.49,.57)*softSpot((p-vec2(.363,-.311))/vec2(.034,.042));
            gloss+=vec3(.17,.125,.08)*smoothstep(.32,.71,-uv.y)*exp(-973.*(edge-.789)*(edge-.789));
            #endif
            // At the daybed the cornea catches a small lamp and a divided
            // window. Its reflection brightens as the shutters fill with sun.
            if(bedsideLight>.5){
              float dawn=bedsideLight-1.;
              vec2 uv=p-vec2(-.203,.317);
              uv.x+=.21*uv.y;
              vec2 panes=abs(uv)-vec2(.068,.093);
              float glass=softSpot(panes/vec2(.051,.073));
              vec2 lamp=p-vec2(.268,-.16+.015*sin(lightTime*3.3));
              gloss=mix(vec3(.62,.76,1.1),vec3(2.31,2.22,1.86),dawn)*glass;
              gloss+=vec3(2.5,1.52,.65)*softSpot(lamp/vec2(.056,.082))*(1.-.78*dawn);
              gloss+=vec3(.87,.91,.99)*softSpot((p-vec2(-.245,.435))/.056);
            }
            if(abs(galleryLight.x)>.001){
              // The blue pane breaks into moving bands. The print wall
              // reflects the two warm brass lamps above the paper instead.
              vec2 pane=p-vec2(-.21,.312);
              float paneLight=softSpot(vec2(pane.x+.16*pane.y,pane.y)/vec2(.195,.127));
              float stripe=.5+.5*cos(31.*pane.y+1.8*sin(10.*p.x+lightTime));
              vec3 arc=vec3(.16,.67,.98)*paneLight*(.69+.57*stripe);
              vec3 lamp=vec3(1.68,.96,.45)*softSpot(pane/vec2(.071,.14));
              gloss=mix(lamp,arc,step(0.,galleryLight.x));
              gloss+=vec3(2.2,2.29,2.36)*softSpot((p-vec2(-.24,.374))/.066);
              gloss+=vec3(.45,.89,1.11)*softSpot((p-vec2(.31,-.24))/vec2(.04,.065));
              gloss+=abs(galleryLight.x)*vec3(.33,.46,.57)*ripple*softSpot((p-vec2(.05,-.32))/vec2(.33,.094));
            }
            float wet=exp(-1080.*pow(abs(bottom-.071),2.))*smoothstep(.16,.56,top);
            vec3 liner=mix(vec3(.021,.008,.009),vec3(.125,.043,.031),smoothstep(.67,.99,-x));
            #ifdef LAKE_CORNEA
              // Tint the light scattered inside the iris and the sky reflected
              // on the surface. Direct light already comes from the lake scene.
              stroma*=.115+.885*furLight;
              gloss*=.26+.74*furLight;
              liner*=.32+.68*furLight;
              wet*=.22+.78*furLight.g;
            #endif
            #ifdef DINING_EYE
            if(hearth.w>0.){
              // Project the reflected ray onto a vertical patch of flame.
              // Each convex lens finds its own reflection as the head turns.
              vec3 toFire=(viewMatrix*vec4(hearth.xyz,1.)).xyz+vViewPosition;
              float distanceToFire=max(1.,length(toFire));
              vec3 aim=toFire/distanceToFire;
              vec3 across=normalize(cross(aim,viewMatrix[1].xyz));
              vec2 q=vec2(dot(reflected,across),dot(reflected,cross(across,aim)));
              q*=clamp(distanceToFire/40.,.72,1.56);
              float seen=smoothstep(.80,.95,dot(reflected,aim));
              float sway=.024*sin(4.6*lightTime)+.011*sin(9.31*lightTime);
              q.x-=sway*(1.+3.5*q.y);
              float heat=softSpot(q/vec2(.185,.246));
              vec2 flame=vec2(.064,.132)+.72*aa;
              float core=softSpot(q/flame);
              float tongue=softSpot((q-vec2(.11,.067+sway))/(.66*flame));
              float coal=softSpot((q+vec2(.022,.18))/vec2(.17,.039));
              vec3 reflection=vec3(.31,.073,.012)*heat+vec3(1.85,1.09,.38)*core
                +vec3(1.,.41,.092)*tongue+vec3(.54,.123,.023)*coal;
              gloss+=reflection*seen*hearth.w*smoothstep(.05,.25,top);
            }
            #endif
            if(glint.x>.001){
              // A warm spark crossing the dome. Leave the animal's iris colour intact.
              vec2 spark=p-vec2(.27-.16*glint.y,.17+.07*glint.y);
              gloss+=vec3(1.,.74,.32)*glint.x*(.42*softSpot(spark/.146)
                +1.32*(softSpot(spark/vec2(.036,.119))+softSpot(spark/vec2(.10,.037))));
            }
            outgoingLight=mix(liner,.65*outgoingLight+.31*stroma+gloss,openEye);
            outgoingLight+=vec3(.25,.152,.077)*wet*(.4+.5*abs(x));
            #ifdef LAKE_CORNEA
              // The lake's filmic pass lifts the darks. Retain a dark pupil
              // and the iris detail without dimming the sharpest catchlights.
              outgoingLight*=.57+.43*smoothstep(vec3(.12),vec3(.95),outgoingLight);
            #endif
            #include <opaque_fragment>
          `);
      };
      return glass;
    }
    for(const s of [-1,1]){
      const ear=joint(head,5.54*s,4.79,-.46);
      const pinna=brush(ear);
      pinna.patch(44,33,2650,(u,v)=>{
        const a=u*tau,b=cos(a),f=sin(a),r=(1-v)**.64;
        const p=vec(f*r*4.86,9.1*v,2.65*r*b-.59*v);
        const inside=clamp((b-.68)*6.2)*clamp((v-.11)*9)*clamp((.86-v)*8);
        p.z-=inside*1.08*r*b;
        const n=vec(f,.34+.22*inside,b).normalize();
        const outer=white?ivory:black||tux||calico&&s<0?coal:copper;
        const c=outer.clone().lerp(outer===coal?C(0x4b3d45):white?ivory:sand,clamp(b*1.6)).lerp(rose,inside);
        c.multiplyScalar(.64+v*.84-.18*inside);
        // A folded outer helix curls around a warm, thin inner pinna.
        const rim=pulse(b,.667,.128)*clamp(v*6)*clamp((1-v)*6);
        p.x+=s*r*.54*v-.44*f*inside*r;
        p.z+=rim*.45*r-.34*inside*r;
        c.multiplyScalar(1+.28*rim);
        c.lerp(C(0xffaa86),inside*.45*clamp(v*1.7-.31));
        c.lerp(C(0x9f494e),clamp(.72-v)*inside*.65);
        return {p,n,c,d:vec(-1.27*f,.93,.38),l:.98-.81*inside};
      });
      pinna.finish(true);
      const hairs=joint(ear,0,0,0),down=tux||calico&&s<0?color(0xa39696):paw;
      for(let i=0;i<15;i++){
        const x=(rnd()-.5)*5,y=rnd()*1.67;
        curve(hairs,down,.036,[[x,y,1.42],[x*.94,y+1,2.16],[.45*x,y+1.95+rnd()*1.2,2.25]],5,3);
      }
      for(let i=0;i<44;i++){
        const k=i%2?-1:1,y=1+rnd()*5.2,r=(1-y/9.1)**.64,x=k*r*(3.57-.63*rnd());
        curve(hairs,down,.017+.014*rnd(),[[x,y,1.65*r],[x*.82,y+.29,2.06*r],[x*(.39+.42*rnd()),y+.34+rnd()*1.15,2.44*r]],4,3);
      }
      kit.batch(hairs);ears.push({ear,s});
      const eye=joint(head,3.99*s,.02,6.91);
      eye.rotation.y=.35*s;
      const pupil=joint(eye,-.13*s,.18,.78);
      eye.userData.lid={value:1};
      eye.userData.lightTime={value:0};
      const lens=fineEye(pupil,eye.userData,s);
      oval(eye,lens,0,.02,.15,2.29,2.23,1.21,48);
      pupils.push(pupil);
      eyes.push(eye);
      const lid=curve(head,coffee,.143,[[-1.95,-.13,.43],[-1.18,.24,.87],[0,.41,1.03],[1.15,.23,.87],[1.95,-.13,.42]],18,6);
      lid.visible=false;lids.push(lid);
    }
    // Only the free end of each hair changes. Preserve the original tip
    // once, so switching back and forth never accumulates rounding errors.
    function comb(stage){
      for(const lock of clumps){
        const {position,part}=lock,a=position.array;
        if(!lock.tips){
          const tips=lock.tips=new Float32Array(a.length/9*4);
          for(let i=6,j=0;i<a.length;i+=9,j+=4){
            const x=abs(a[i]),y=a[i+1],z=a[i+2];
            const bib=part==='back'?clamp((z-8)/6):clamp((z-3.4)/4)*clamp((y-5)/7);
            const cheek=clamp((x-5.6)*.39)*clamp((3-y)*.31);
            tips[j]=a[i];tips[j+1]=y;tips[j+2]=z;
            tips[j+3]=part==='face'?cheek:part==='tail'?.69:bib;
          }
        }
        const ref=lock.tips;
        for(let i=6,j=0;i<a.length;i+=9,j+=4){
          const feather=ref[j+3];
          // A sleek first coat, then longer cheek fans and a full ruff.
          const stretch=stage===1?-.17-.094*feather:stage===2?.021+.42*feather:0;
          for(let k=0;k<3;k++){
            const base=(a[i+k-6]+a[i+k-3])*.5,tip=ref[j+k];
            a[i+k]=tip+stretch*(tip-base);
          }
        }
        position.needsUpdate=true;
        lock.geometry.boundingSphere=null;
      }
    }
    // One set of skins, whiskers and guard hairs stays attached to the same
    // skeleton at every age. No assets are re-created during a form change.
    function setForm(index){
      if(!Number.isInteger(index)||index<0||index>2||index===form)return;
      form=index;young=+(index===1);adult=+(index===2);
      coatAge.value=index*.5;comb(index);
      const g=grown=index*.5;
      // The cranium broadens as the jaw extends. The young cat still has
      // large ears and rounder eyes than the fully grown cat.
      head.scale.set(1+.112*g-.035*young,1+.04*g,1+.093*g-.017*young);
      muzzle.scale.set(1+.065*g-.021*young,1+.13*g,1+.154*g);
      muzzle.position.set(0,.108*g,-.806*g);
      for(const {ear,s} of ears){
        ear.position.set((5.54+.41*g)*s,4.79-.22*g,-.46-.39*g);
        ear.scale.set(1-.066*g+.033*young,1-.117*g*g+.039*young,1-.03*g);
      }
      for(const pupil of pupils)pupil.scale.x=1-.34*g;
      for(const eye of eyes){
        const sign=Math.sign(eye.position.x);
        eye.position.set((3.99+.13*g)*sign,.02+.15*g,6.91-.047*g);
        eye.scale.set(1.016-.102*g,1.031-.296*g+.028*young,1-.1*g);
        eye.rotation.z=sign*(.137*g+.037*young);
      }
      if(walking){walkForm(g);return;}
      pad?.scale.set(1+.075*g,1,1+.076*g);
      feet.scale.set(1+.189*g,1+.14*g,1+.101*g);
      tail.scale.set(1+.165*g,1+.251*g+.116*adult-.04*young,1+.173*g);
      tail.position.set(0,4.1+.49*g,-6.8-.91*g);
      sit(0);
      head.position.set(0,24.63+10.95*g,3.1+.74*g);
    }
    function sit(b){
      const g=grown;
      // Fold the long spine a little more on the way down. The front paws
      // stay rooted and the dish is in the same world position at every age.
      lean.matrixAutoUpdate=false;
      lean.matrix.set(1+.246*g-.079*young+.083*adult,0,0,0,
        0,1+.437*g-(.24+.419*g)*b,0,.35*b,
        0,.46*b,1+.125*g-.052*young+.036*adult,-.81*b,0,0,0,1);
      lean.matrixWorldNeedsUpdate=true;
      // Bend at the shoulders and flex the hind legs during the crouch.
      // Seated paws remain in contact with the cushion.
      haunch.scale.set(1+.255*g-.04*young+.041*adult,(1+.28*g)*(1-.145*b),1+.146*g);
      haunch.position.z=.74*b;
      foreleg.matrixAutoUpdate=false;
      foreleg.matrix.set(1+.21*g-.038*young+.017*adult,0,0,0,
        0,1+.405*g-(.24+.383*g)*b,0,.35*b,
        0,.36*b,1+.12*g,-.63*b,0,0,0,1);
      foreleg.matrixWorldNeedsUpdate=true;
    }
    // The seated cat uses one independently movable foreleg. Its original
    // fur stays attached to the lower limb, even as the elbow folds back.
    let bendPierLeg;
    function quietRig(){
      const shoulder=vec(-3,15.3,7.11),elbow=vec(),wrist=vec(),axis=vec();
      const base=vec(-3,8.63,7.11),down=vec(0,-1,0);
      const toe=toes[0].toe,ankle=vec(-3.15,1.91,8.37),center=vec(),target=vec();
      const inverse=new T.Matrix4(),upper=joint(foreleg,0,0,0);
      const coat=brush(upper);
      coat.ball([0,-3.5,0],[2.56,4.8,2.42],720,(p,n)=>{
        const band=clamp(1.75*cos(1.8*p.y+.5*p.z+.3*sin(2*p.x)));
        return {c:jacket(saffron.clone().lerp(chestnut,.85*band),p,calico?1:0),d:vec(n.x*.24,-1,-.28),l:.75};
      },26);
      coat.finish();upper.visible=false;
      function reach(amount,x,y,z,angle){
        // Elbow, wrist and paw are solved in the resting leg's coordinate
        // frame so the same motion reaches the mouth at each age and crouch.
        center.copy(ankle).add(toe.position);
        target.set(x,y,z).divide(feet.scale);
        center.lerp(target,amount);
        toe.rotation.set(angle*amount,-.22*amount,.095*amount,'YXZ');
        target.copy(ankle).applyQuaternion(toe.quaternion);
        toe.position.subVectors(center,target);
        bendLeg(amount);
      }
      if(pierMaps)bendPierLeg=amount=>{
        center.copy(ankle).applyQuaternion(toe.quaternion).add(toe.position);
        bendLeg(amount);
      };
      function bendLeg(amount){
        inverse.copy(foreleg.matrix).invert();
        wrist.set(0,-.35,-1.77).applyQuaternion(toe.quaternion).add(center)
          .multiply(feet.scale).applyMatrix4(inverse);
        // The wrist bends behind the upright palm at the pier. Leave
        // clearance for the full coat on the end of the foreleg.
        if(pierMaps)wrist.z-=3.36*amount;
        elbow.set(-5.22,8.77,6.18).lerp(shoulder,1-amount);
        upper.visible=true;
        upper.position.copy(shoulder);
        axis.subVectors(elbow,shoulder);
        upper.scale.set(min(1,amount*3),axis.length()/7,min(1,amount*3));
        upper.quaternion.setFromUnitVectors(down,axis.normalize());
        axis.subVectors(wrist,elbow);
        arm.scale.y=(axis.length()+2*amount)/13.7;
        arm.quaternion.setFromUnitVectors(down,axis.normalize());
        target.copy(base).multiply(arm.scale).applyQuaternion(arm.quaternion);
        arm.position.lerpVectors(elbow,wrist,.5).sub(target);
      }

      const mouth=joint(muzzle,0,-3.81,9.69),lip=joint(mouth,0,0,0);
      const dark=oval(lip,color(0x562033),0,-2.12,-.1,2.14,2.39,.69,36);
      const verts=dark.geometry.attributes.position;
      for(let i=0;i<verts.count;i++){
        const y=verts.getY(i);
        verts.setXYZ(i,verts.getX(i)*(1+.093*y),y,verts.getZ(i)+.18*y);
      }
      dark.geometry.computeVertexNormals();
      const chin=brush(lip);
      chin.ball([0,-3.86,-2.82],[2.32,1.29,2.97],386,mitten,26,(p,n)=>{
        p.y-=.209*(p.z+2.5);
      });
      const teeth=color(0xffecd2);
      for(const s of [-1,1]){
        const fang=mesh(lip,new T.ConeGeometry(.20,.76,12),teeth,1.26*s,-.88,.57);
        fang.rotation.z=PI-.14*s;
      }
      kit.batch(lip);
      chin.finish();
      // A rounded tongue with a center groove and a turned-up tip.
      const pink=oval(mouth,new T.MeshStandardMaterial({vertexColors:true,roughness:.46}),0,0,0,1,1,1,36);
      const v=pink.geometry.attributes.position,colors=[];
      for(let i=0;i<v.count;i++){
        const x=v.getX(i),y=v.getY(i),z=v.getZ(i);
        const groove=pulse(x,0,.108)*clamp(z*3)*clamp((y+.87)*2);
        v.setXYZ(i,x*(1+.16*y),y,z+.38*y*y-.18*groove);
        const c=C(0xff9a9c).lerp(C(0xa02e47),clamp(.23+.72*y+.38*groove));
        colors.push(c.r,c.g,c.b);
      }
      pink.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      pink.geometry.computeVertexNormals();
      mouth.visible=false;
      function open(wide,lick){
        mouth.visible=true;lip.visible=wide>.008;
        lip.scale.set(.67+.33*wide,wide,.8+.2*wide);
        pink.position.set(-.12*lick,-2.75*wide-1.64*lick,.41+.64*lick);
        pink.scale.set(1.45*wide+.94*lick,1.28*wide+1.77*lick,.48*wide+.43*lick);
        pink.rotation.x=.10*wide-.29*lick;
      }
      const smooth=a=>clamp(a)**2*(3-2*clamp(a));
      const windowed=(p,a,b,c,d)=>smooth((p-a)/(b-a))*smooth((d-p)/(d-c));
      // Town companions use one orthographic lens. Convert the shared
      // contact point into this animal's own shoulder/neck coordinates.
      const touch=vec(),tip=vec();
      function targetOnPlane(x,y,z,pitch){
        touch.set(x,(y+z*sin(pitch))/cos(pitch),z);
        return body.worldToLocal(touch);
      }
      return (gesture,weight,call)=>{
        mouth.visible=upper.visible=false;
        toe.quaternion.identity();
        arm.position.setScalar(0);arm.quaternion.identity();arm.scale.y=1;
        for(let i=0;i<2;i++)pupils[i].position.set(i?-.13:.13,.18,.78);
        if(call>0)open(.38*call,0);
        if(!weight)return 0;
        const friend=town&&gesture.kind==='greeting'?gesture:null;
        const kind=friend?signature:gesture.kind,p=gesture.phase;
        const g=grown,w=friend?weight*friend.answer:weight;
        let blink=0,earsBack=0,twitch=0;
        if(kind==='groom'){
          const lift=w*windowed(p,.045,.28,.76,.95);
          const licking=max(pulse(p,.326,.048),pulse(p,.499,.048),pulse(p,.678,.048))*w;
          const bow=lift*(.58+.42*licking);
          head.rotation.x+=(.07-head.rotation.x)*bow;
          head.rotation.y+=(-.258-head.rotation.y)*lift;
          head.rotation.z+=(-.126+.061*licking+.068*sin(tau*2*p))*lift;
          head.position.y-=bow*(1.08+1.82*g);
          head.position.z+=.84*bow;
          if(lift>.001){
            const high=head.position.y-10.08-1.33*g+.29*licking;
            const forward=head.position.z+9.34+1.95*g+.31*licking;
            reach(lift,-3.67-.47*g+.38*sin(tau*2*p),high,forward,-.9+.11*cos(tau*3*p));
            if(licking>.05)open(0,licking);
          }
          blink=lift*(.81+.19*licking);
          earsBack=lift*.17;
          tail.rotation.x-=lift*(.16+.09*sin(tau*3*p));
        }else if(kind==='yawn'){
          const a=w*windowed(p,.14,.41,.582,.82);
          const peak=a*(.88+.12*sin(PI*p));
          head.rotation.x+=(-.434*peak+.097*w*pulse(p,.846,.075));
          head.rotation.z-=.14*peak;
          head.position.y+=peak*(.68+.52*g);
          body.scale.y+=.013*peak;
          blink=w*windowed(p,.06,.25,.77,.94);
          if(peak>.025)open(peak,0);
          earsBack=peak*.29;
          tail.rotation.x-=peak*.19;
        }else if(kind==='tilt'){
          const tilt=w*windowed(p,.022,.25,.72,.93);
          const other=young*windowed(p,.4,.59,.83,.96);
          head.rotation.z+=tilt*(.356-.132*g-.65*other);
          head.rotation.y-=.22*adult*tilt;
          for(const q of pupils)q.position.x+=.23*w*(1-2*other);
          head.rotation.x-=.075*tilt;
          blink=w*windowed(p,.255,.411,.525,.715);
          twitch=w*pulse(p,.72,.053);
        }else if(kind==='doze'){
          const nod=w*windowed(p,.028,.34,.775,.977);
          const listen=young*w*pulse(p,.60,.13);
          const dip=nod*(.83+(.17-.15*adult)*cos(tau*2*p))-.51*listen;
          head.rotation.x+=.396*dip;
          head.rotation.z-=.106*nod;
          head.position.y-=dip*(1.05+.64*g);
          body.scale.y+=.016*nod*sin(tau*2*p);
          earsBack=.23*nod;
          blink=w*windowed(p,.011,.181,.823,.953)-.79*listen;
          twitch=w*pulse(p,.851,.037)+.81*listen;
          tail.rotation.x+=nod*.063;
        }else if(kind==='nuzzle'){
          // The ginger leans towards the angler, kneads once and rubs a cheek.
          const lean=w*windowed(p,.04,.31,.67,.98);
          const rub=sin(tau*(p-.16))*lean;
          head.position.x-=(.86+.52*adult)*lean+.51*rub;
          head.position.z+=1.57*lean;
          head.rotation.x-=.137*lean;
          head.rotation.z+=.25*lean+.114*rub;
          blink=windowed(p,.23,.44,.595,.77)*w;
          if(lean>.001)reach(lean,-4.28-.47*g,3.43+.81*g+1.14*rub+2.86*young*lean,14.65+1.5*g+1.39*young,-.18);
          if(!form)toes[1].toe.position.y+=1.48*lean*pulse(p,.63,.141);
          head.rotation.z+=.096*adult*lean;
          earsBack=.13*lean;
          tail.rotation.y-=.26*lean;
        }else if(kind==='pat'){
          // A calico pauses over the seam of the cushion, then taps twice.
          const lean=w*windowed(p,.018,.206,.76,.972);
          const tap=w*(pulse(p,.41,.075+.033*adult)+(.72+.23*young)*(1-adult)*pulse(p,.68,.065));
          const lift=lean*(1-.94*tap);
          head.rotation.x+=.32*lean+.079*tap;
          head.rotation.y-=.189*lean;
          head.rotation.z-=.142*lean;
          head.position.y-=.65*lean;
          for(const pupil of pupils){pupil.position.x-=.22*lean;pupil.position.y-=.29*lean;}
          if(lean>.001)reach(lean,-5.24-.71*g,2.74+g+(4.21+2.8*young-1.5*adult)*lift,14.28+1.6*g+.81*tap,-.46*lift);
          twitch=w*pulse(p,.71,.07);tail.rotation.x-=.14*lift;
        }else if(kind==='call'){
          // A recorded meow has one syllable. Keep the original silent
          // animation, ear twitch and tail movement in all other scenes.
          const hello=w*windowed(p,.035,.19,.72,.96);
          const syllable=hello*(gesture.syllable?
            pulse((p-.18)*(gesture.seconds||gesture.duration),gesture.syllable==='reply'?.225:gesture.syllable==='sweet'?.197:.3,gesture.syllable==='reply'?.17:.22):
            pulse(p,.298,.112+.061*adult)+.68*(1-adult)*pulse(p,.586,.083));
          if(young&&hello>.001)reach(hello,-6,8+1.49*syllable,14.6,-.78);
          if(adult)head.rotation.y+=.234*hello;
          head.rotation.x-=.096*hello+.126*syllable;
          head.rotation.z+=.17*hello;
          head.position.y+=.38*syllable;
          if(syllable>.04)open(.68*syllable,0);
          blink=.52*w*pulse(p,.755,.092);
          twitch=.76*w*pulse(p,.62,.044);tail.rotation.y+=.28*hello;
        }else if(kind==='landed'){
          // A single raised forepaw and a slow blink towards the angler.
          const paw=w*windowed(p,.08,.38,.65,.93),nod=w*windowed(p,.36,.50,.58,.74);
          head.rotation.z-=.21*paw;
          head.rotation.x+=.104*nod;
          head.position.y+=.54*paw;
          if(paw>.001)reach(paw,-6.23-1.2*g,13.7+4.7*g-.7*nod,14.4+2*g,-1.08-.21*nod);
          blink=.96*nod;earsBack=-.16*paw;twitch=w*pulse(p,.23,.051);
          tail.rotation.x-=.21*paw;
        }else if(kind==='greet'){
          // A returning visitor gets one deliberate answer. At the midpoint
          // the gesture holds long enough for the two photographs to line up.
          const hello=w*windowed(p,.03,.21,.81,.98);
          const lift=w*windowed(p,.11,.37,.61,.89);
          const turn=sin(tau*(p-.48));
          // On the morning after a fire, the ears recognise the visitor
          // before the paw moves. Keep the shared look clear of idle blinks.
          const dawn=gesture.climate;
          const answer=dawn?w*windowed(p,.28,.45,.6,.79):0;
          if(dawn){
            const glance=w*windowed(p,.018,.115,.17,.34);
            head.position.y+=(.84-.17*g)*glance;
            head.rotation.x-=.09*glance;
            for(const {ear,s} of ears){
              const listen=w*windowed(p,.041+s*.037,.16+s*.037,.22,.365);
              ear.rotation.y-=s*.224*listen;
              ear.rotation.x+=.12*listen;
            }
            for(const eye of eyes)eye.userData.lid.value+=(1-eye.userData.lid.value)*answer;
          }
          if(gesture.visitor==='king'){
            // One white mitten rises, turns towards the bird and waits.
            const wave=dawn?sin(tau*(p-.4)*2):0;
            head.rotation.x-=.053*hello;
            head.rotation.y-=.123*lift;
            head.rotation.z-=.197*lift+.087*answer;
            head.position.y+=.47*hello+.48*answer;
            blink=.265*lift-.116*answer+.98*w*windowed(p,.62,.695,.735,.84);
            if(lift>.001)reach(lift,-6.6-1.16*g-.62*turn-.94*wave,
              13.15+4.6*g+1.68*answer,14.5+2.1*g+.91*answer,-1.01-.19*turn-.22*wave);
            earsBack=-.12*hello;
            twitch=w*pulse(p,.15,.046);
            tail.rotation.x-=.21*lift;
          }else if(gesture.visitor==='tit'){
            // Follow two short hops, first with one ear, then the other.
            const tilt=lift-.67*w*windowed(p,.015,.086,.15,.32);
            head.rotation.z-=(.48-.064*g)*tilt+.085*answer;
            head.rotation.y-=.247*tilt;
            head.rotation.x+=.098*lift;
            head.position.x+=1.25*tilt+.54*answer;
            head.position.y-=.83*lift;
            for(const {ear,s} of ears){
              const perk=pulse(p,.195+.071*s,.043)+pulse(p,.604+.078*s,.053);
              ear.rotation.z+=s*w*(.38*perk-.19*tilt);
              ear.rotation.y+=s*(.19*hello-.39*perk*w);
              // One ear follows the bird's tilt. The other swivels back as
              // it hops away, a fraction of a beat later.
              if(dawn){
                const swivel=w*windowed(p,.283+.067*s,.45+.058*s,.54+.049*s,.736+.066*s);
                ear.rotation.x+=.225*swivel;
                ear.rotation.y-=s*.25*swivel;
              }
            }
            blink=.96*w*pulse(p,.791,.063);
            tail.rotation.y-=.226*lift;
          }else if(gesture.visitor==='duck'){
            // A little tap in the air for each duckling and a matching
            // sweep of the tail, with the supporting foot left on the seat.
            const middle=dawn?.98*windowed(p,.337,.461,.565,.662):pulse(p,.48,.081);
            const tap=w*(pulse(p,.241,.071)+middle+pulse(p,.719,.071));
            const step=.37*hello+.63*tap;
            head.rotation.y-=(.17+.29*turn)*hello;
            head.rotation.x+=.139*tap;
            head.rotation.z+=.174*tap;
            head.position.y-=.62*tap+.38*answer;
            if(step>.001)reach(step,-8.55-1.43*g+1.03*turn-.68*answer,
              9.55+3.95*g+2.25*answer,15.4+2.31*g,-.58-.34*answer);
            twitch=tap;
            tail.rotation.x-=.235*tap;
            tail.rotation.y+=.21*hello*sin(4*PI*p)-.125*answer;
          }else if(gesture.visitor==='otter'){
            // Bow to the little offering, then reach out over the cushion.
            const nod=dawn?w*windowed(p,.12,.25,.33,.51):w*windowed(p,.18,.32,.36,.62);
            const offer=w*windowed(p,.25,.45,.68,.9);
            head.position.y-=(1.43+.85*g)*nod-.52*answer;
            head.position.z+=.91*nod+.78*answer;
            head.rotation.x+=.195*nod-.205*offer;
            head.rotation.y-=.46*offer;
            head.rotation.z-=.19*hello;
            blink=dawn?w*windowed(p,.15,.27,.34,.51)+.22*answer:w*windowed(p,.21,.32,.549,.69);
            if(offer>.001)reach(offer,-8.12-1.42*g,13.7+4.46*g+1.34*answer,
              16.61+1.96*g+.92*answer,-.63-.207*answer);
            earsBack=.11*nod-.192*offer;
            tail.rotation.x-=.26*offer;
            tail.rotation.y-=.163*hello;
          }
        }else if(gesture.climate&&gesture.visitor){
          // On the terrace after a camp night, the first look is different
          // for each animal. Let the ears lead, then hold the gaze through
          // the middle of the gesture. Familiar greetings take priority above.
          const watch=w*windowed(p,.02,.22,.71,.96);
          const leanIn=w*windowed(p,.12,.35,.63,.91);
          const bird=gesture.visitor==='king'||gesture.visitor==='tit';
          const rain=gesture.climate.weather===2;
          let glance=0,rise=0;
          if(gesture.visitor==='king'){
            // Tip the head towards the beak, then slowly straighten up.
            const tilt=leanIn-.33*w*pulse(p,.085,.081);
            head.rotation.z+=(.373-.061*g)*tilt;
            head.rotation.x-=.064*leanIn;
            head.position.x-=.72*tilt;
            head.position.z+=.68*leanIn;
            glance=.095*leanIn;
            tail.rotation.y-=.165*watch;
          }else if(gesture.visitor==='tit'){
            // Track the little hop, with the gaze landing just after the bird.
            const hop=w*pulse(p,.19,.062);
            rise=.15*hop;
            head.position.y+=.7*hop-.43*leanIn;
            head.rotation.x+=.07*leanIn-.081*hop;
            head.rotation.z-=(.31-.043*g)*leanIn;
            head.rotation.y-=.055*leanIn;
            tail.rotation.x-=.145*hop;
          }else if(gesture.visitor==='duck'){
            // Three tiny dips and a single sweep, down the line of ducklings.
            const dip=w*(pulse(p,.21,.072)+pulse(p,.476,.077)+pulse(p,.736,.078));
            const track=watch*smooth((p-.09)/.69);
            glance=-.124*track;
            head.rotation.y-=.21*track;
            head.rotation.x+=.079*dip;
            head.rotation.z-=.12*watch;
            head.position.y-=.49*dip;
            tail.rotation.y+=.137*watch-.245*track;
          }else if(gesture.visitor==='otter'){
            // Lift a mitten towards the shell without leaving the cushion.
            const offer=w*windowed(p,.194,.405,.594,.86);
            head.position.z+=.91*leanIn;
            head.rotation.x+=.103*watch-.144*offer;
            head.rotation.z-=.18*offer;
            if(offer>.001)reach(offer,-6.84-1.23*g,11.53+3.47*g,15.46+2.31*g,-.68);
            tail.rotation.y-=.138*offer;
          }
          for(const pupil of pupils){
            pupil.position.x+=glance;
            pupil.position.y+=rise-(bird?0:.105*watch);
          }
          // Move the idle blink past the shared look rather than snapping
          // the eyelids shut in the middle of a photograph.
          for(const eye of eyes)eye.userData.lid.value+=(1-eye.userData.lid.value)*leanIn;
          for(const {ear,s} of ears){
            const perk=w*pulse(p,.167+s*.052,.061);
            const flick=rain?w*pulse(p,.705-s*.043,.04):0;
            ear.rotation.y-=s*(.17*watch+.16*perk-.22*flick);
            ear.rotation.z+=s*(.164*perk-.208*flick);
            ear.rotation.x+=.079*perk;
          }
          earsBack=-.094*watch;
          tail.rotation.x-=.108*leanIn;
          blink=w*pulse(p,.79,.057);
        }else if(kind==='watch'||kind==='listen'){
          const bird=kind==='listen',look=windowed(p,.04,.29,.68,.96)*w;
          head.rotation.z+=look*(bird?.29:-.14);
          head.rotation.x+=.087*look*(bird?-1:1);
          earsBack=-.17*look;twitch=w*(pulse(p,.33,.05)+pulse(p,.58,.048));
          tail.rotation.x-=.1*look*(1+.59*sin(6*PI*p));
          if(!bird)head.rotation.y+=.19*look*sin(PI*3*p);
        }else if(kind==='assist'){
          // Keep the float in sight, with one quick glance towards the
          // angler for a warning. Never pull the camera away from a bite.
          const i=gesture.index,save=i===6,ear=i===0,paw=i===1;
          const slow=i===2,bell=i===3,gold=i===4,wave=i===5;
          const peak=w*windowed(p,.055,.24,.56,.91);
          const first=w*pulse(p,.32,.143),second=w*pulse(p,.654,.122);
          const flick=first+.71*second;
          const look=(ear?.60:save?.85:slow?.33:bell?.28:0)*peak;
          head.rotation.y+=(-.96-head.rotation.y)*look;
          head.rotation.x-=(save?.24:ear?.17:gold?.14:.084)*peak;
          head.position.y+=(save?1.06:ear?.73:.29)*peak;
          if(ear||bell){
            for(const {ear:pin,s} of ears){
              const listen=w*pulse(p,.29+s*.076,.099)+.63*second;
              pin.rotation.y+=s*(.36*listen-.09*peak);
              pin.rotation.z+=s*(bell?-.26*listen:.12*peak);
            }
            if(bell)head.rotation.z+=.19*w*sin(tau*1.5*p);
          }
          if(paw||save){
            const lift=peak*(1-.18*g);
            if(lift>.001)reach(lift,-5.2-g,(save?12:8)+2.2*g+1.1*flick,14.6+g+1.7*second,-.71);
          }
          if(slow){head.rotation.x+=.17*first;blink=.49*second;}
          if(gold){
            head.position.z+=1.32*peak;
            head.rotation.y+=.22*w*sin(tau*p);
          }
          if(wave||save){
            tail.rotation.x-=(wave?.56:.42)*w*(.75-.25*cos(tau*3*p));
            tail.rotation.y+=.43*w*sin(tau*(wave?2:1)*p);
          }
          for(const pupil of pupils){
            pupil.position.x+=gold?.48*w*sin(tau*p):-.28*look;
            pupil.position.y+=(gold?.31:.13)*peak;
          }
          // A familiar manner, even for the same skill.
          if(white){blink=max(blink,.89*second);head.rotation.x+=.092*first;}
          else if(black){head.position.z+=1.47*peak;head.rotation.x-=.096*flick;twitch=.77*flick;}
          else if(silver){head.rotation.z+=.33*first-.24*second;twitch=.75*second;}
          else if(calico){
            toes[1].toe.position.y+=1.74*flick;toes[1].toe.position.z+=1.09*flick;
            head.rotation.z-=.18*second;tail.rotation.y+=.21*flick;
          }else if(tux){
            head.position.y+=.73*flick;
            if(flick>.05)open(.63*flick,0);
          }else{
            head.position.x-=.89*peak;head.rotation.z+=.22*peak;
            tail.rotation.y+=.18*w*sin(tau*p);
          }
        }else if(kind==='stamp'){
          // Reach across the mat on the same beat as the enlarged paw on the paper.
          const lean=w*windowed(p,.01,black?.26:.36,.69,.98);
          const press=w*windowed(p,white?.34:.405,.49,white?.658:.602,white?.728:.69);
          const test=calico?.77*w*pulse(p,.257,.052):0;
          const bend=press+test,tip=lean*(1-.94*bend);
          head.position.x-=(black?1.76:1.14)*lean;
          head.position.z+=1.82*lean;
          head.position.y-=(white?1.33:.91)*bend;
          head.rotation.x+=.195*lean+.113*bend;
          head.rotation.z+=(silver?.37:.086)*tip-.078*bend;
          for(const pupil of pupils){pupil.position.x-=.24*lean;pupil.position.y-=.19*bend;}
          if(lean>.001)reach(lean,-7.92-g-(tux?1.49*sin(8*PI*p)*tip:0),
            2.34+g+6.68*tip,16.31+1.5*g+.7*press,-.58*tip);
          blink=(white?.94:coatId===0?.79:.26)*press;
          twitch=lean*pulse(p,.64,.051);
          tail.rotation.x-=(black?.42:.21)*lean;
        }else if(kind==='exhibit'){
          // The gallery steers the neck. Lead with the eyes, then let the
          // ears and shoulders catch up as the fish passes the glass.
          const {exhibit,x=0,y=0,calm}=gesture;
          const paper=exhibit==='print'||exhibit==='dragon';
          const giant=exhibit==='dragon'||exhibit==='memory';
          const motion=w*(calm?.28:1),look=motion*windowed(p,.02,.19,.73,.96);
          const peak=motion*windowed(p,.16,.34,.53,.83),lean=peak*(1-.14*g);
          const rise=giant?lean:0;
          for(const pupil of pupils){
            pupil.position.x+=(black?.36:.21)*x*look;
            pupil.position.y+=.19*y*look+.096*rise;
          }
          head.rotation.z-=paper?.148*x*lean:.056*x*lean;
          head.rotation.x-=.12*rise;
          head.position.y+=.87*rise;
          earsBack=-.14*look;
          twitch=motion*pulse(p,paper?.64:.21,.054);
          tail.rotation.x-=.13*look+.12*rise;
          tail.rotation.y-=(paper?.12:.26)*x*peak;
          if(coatId===0){
            // The angler sits on the cat's +X side at both kinds of exhibit.
            head.position.x+=1.33*lean;
            head.rotation.y+=(.82-head.rotation.y)*.72*lean;
            head.rotation.z+=.23*lean;
            blink=w*windowed(p,.45,.56,.62,.77);
            tail.rotation.y+=.29*lean;
          }else if(white){
            const nod=lean*(.75-.25*cos(tau*p));
            head.position.y-=1.07*nod;
            head.rotation.x+=.19*nod;
            earsBack+=.28*nod;
            blink=w*windowed(p,.27,.414,.498,.69);
          }else if(black){
            head.position.z+=2.17*lean;
            head.rotation.y+=.13*x*look;
            head.rotation.x-=.096*y*look;
            earsBack-=.102*peak;
            tail.rotation.x-=.13*lean;
          }else if(silver){
            const tilt=look*(.34-.59*smooth((p-.39)/.3));
            head.rotation.z+=tilt*(1-.19*g);
            for(const {ear,s} of ears){
              const listen=look*pulse(p,.43+s*.132,.11);
              ear.rotation.y-=s*.49*listen;
              ear.rotation.z+=s*.32*listen;
            }
          }else if(calico){
            // Two little pats in the air, higher for the dragon's silhouette.
            const tap=look*(pulse(p,.346,.091)+.87*pulse(p,.612,.075));
            if(look>.001)reach(look,-6.24-g+1.16*x,6.4+2.2*g+3.37*tap+2.53*rise,
              13.1+1.58*g+3.3*tap,-.47-.36*tap);
            head.rotation.x+=.128*tap;
            tail.rotation.y+=.25*tap;
          }else{
            const chirp=look*(pulse(p,.376,.083)+.61*pulse(p,.589,.068));
            head.rotation.y+=(.95-head.rotation.y)*.78*lean;
            head.rotation.x-=.123*chirp;
            head.position.y+=.78*chirp;
            if(chirp>.04)open(.72*chirp,0);
            twitch+=.66*chirp;
          }
        }else if(kind==='follow'){
          const x=gesture.x||0,y=gesture.y||0;
          head.rotation.y+=.47*x*w;
          head.rotation.x-=.327*y*w;
          head.rotation.z-=.126*x*w;
          for(const pupil of pupils){
            pupil.position.x+=.29*x*w;
            pupil.position.y+=.23*y*w;
          }
          const swipe=w*(1-.91*adult)*windowed(p,.32,.481,.547,.767);
          if(swipe>.001)reach(swipe,-5.4+2.12*x,9.8+2.1*y+g*3.2+3.2*young,16.2+1.8*g,-.73);
          earsBack=-.122*w;
          twitch=w*pulse(p,.254,.049);
          tail.rotation.x-=.13*w*(1+.49*sin(4*PI*p));
        }
        // Keep the visitor's own movement, then let the cat answer it.
        // The camera and the photo shutter both use this same phase.
        if(gesture.visitor){
          const known=kind==='greet',bird=gesture.visitor==='king'||gesture.visitor==='tit';
          const calm=gesture.calm?.28:1;
          const interest=calm*w*windowed(p,.025,.235,.63,.94)*(1-.12*g);
          const reply=calm*w*windowed(p,.22,.39,.59,.764);
          if(coatId===0){
            // A little lean towards the angler before looking back at a friend.
            const rub=known?reply:interest*.62;
            head.rotation.y-=.24*rub;
            head.rotation.z+=.18*rub;
            head.position.z+=1.39*rub;
            tail.rotation.y+=.16*interest*cos(p*tau);
            blink=max(blink,.84*w*pulse(p,.722,.066));
          }else if(white){
            head.position.y-=.94*interest;
            head.rotation.x+=.109*interest;
            earsBack+=.19*interest;
            blink=max(blink,w*windowed(p,.013,.13,.199,.345),
              (known?.97:.63)*w*windowed(p,.59,.694,.746,.884));
          }else if(black){
            // Eyes lead the head. Turn towards the rail, or down to the water.
            head.position.z+=1.74*interest;
            head.position.y+=(bird?.94:-.52)*interest;
            head.rotation.x+=(bird?-.116:.097)*interest;
            for(const pupil of pupils){
              pupil.position.x+=.189*interest*sin(8.5*p);
              pupil.position.y+=(bird?.129:-.171)*interest;
            }
            earsBack-=.16*interest;
            tail.rotation.x-=(known?.24:.144)*interest;
          }else if(silver){
            const tilt=interest*(.28-.5*smooth((p-.37)/.27));
            head.rotation.z+=tilt;
            for(const {ear,s} of ears){
              const turn=interest*pulse(p,.319+.124*s,.116);
              ear.rotation.y-=s*.43*turn;
              ear.rotation.z+=s*.32*turn;
            }
            twitch+=reply*.45;
          }else if(calico){
            // Tap with the other mitten. The left one may already be
            // reaching towards an otter or waving at a familiar bird.
            const tap=interest*(pulse(p,.241,.063)+.88*pulse(p,.491,.068));
            toes[1].toe.position.y+=1.42*tap;
            toes[1].toe.position.z+=.88*interest;
            head.rotation.x+=.093*tap;
            tail.rotation.y-=.26*interest*sin(tau*p);
          }else{
            const chirp=interest*(pulse(p,.254,.081)+(known?.94:.55)*pulse(p,.548,.078));
            head.position.y+=.77*chirp;
            head.rotation.x-=.143*chirp;
            head.rotation.y-=.192*reply;
            if(chirp>.04)open(.69*chirp,0);
            tail.rotation.x-=.151*chirp;
            twitch+=.51*reply;
          }
        }
        if(friend){
          const {hello,paw,side,listen,otherCoat,otherForm,pitch}=friend;
          // Read the other cat's action: watch a playful paw, return a
          // slow blink, or turn one ear towards a call. Younger cats lean in.
          const attention=listen*(1+.19*young-.21*adult);
          const down=otherCoat===2||otherCoat===4;
          const slow=otherCoat<2;
          head.rotation.x+=attention*(down?.25:slow?.13:-.084)+.24*paw;
          head.rotation.z+=side*attention*(silver?.32:slow?.15:.095);
          head.position.z+=(black?1.36:.61)*attention;
          tail.rotation.y-=.23*attention;
          tail.rotation.x-=.15*paw+.084*hello;
          earsBack-=.116*weight;
          twitch+=listen*(otherCoat===5?.94:.33)+.34*hello;
          blink=max(blink,(slow?.98:.24)*listen,.68*hello);
          for(const pupil of pupils){
            pupil.position.x+=side*.16*weight;
            pupil.position.y+=.058*(otherForm-form)-.23*paw-(down?.18:0)*attention;
          }
          if(hello>0){
            // Bow or stretch to meet at the same height, then fine-tune
            // the neck using the actual nose tip after the age transforms.
            head.rotation.x+=hello*((form-otherForm)*.102+.036);
            muzzle.localToWorld(tip.set(0,-2.46,10.62));
            const dest=targetOnPlane(friend.contactX,friend.contactY,tip.z,pitch);
            head.position.addScaledVector(dest.sub(body.worldToLocal(tip)),hello);
          }
          if(paw>0){
            const yaw=root.rotation.y;
            const depth=(friend.pawX*cos(yaw)+.025)/sin(yaw);
            const pad=targetOnPlane(friend.pawX,friend.pawY,depth,pitch);
            reach(paw,pad.x,pad.y,pad.z,-.67);
          }
        }
        for(const {ear,s} of ears){
          ear.rotation.z-=s*(earsBack+(s<0?.31:.065)*twitch);
          ear.rotation.x-=earsBack*.58;
        }
        return blink;
      };
    }
    const gesturePose=arm?quietRig():null;
    // Keep the same skins and joint pivots on the daybed. Roll the spine
    // over the folded hind legs while the two mittens slide under the chin.
    // These transforms are absolute, so seeking to morning also works.
    const ramp=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u);};
    const hold=(x,a,b,c,d)=>ramp(a,b,x)*(1-ramp(c,d,x));
    function bedtimePose(t,bed){
      const p=clamp(bed.p??0);
      const q=bed.stage==='settle'?p*9:9;
      const w=bed.stage==='wake'?p*6.5:bed.stage==='morning'||bed.stage==='rise'?6.5:0;
      const g=grown,wide=1+.23*g,long=1+.21*g;
      const motion=bed.calm?.28:1;
      const ginger=coatId===0,settling=hold(q,0,.42,1.67,2.12);
      // Keep the fold and stretch in sync with the mattress shadows. Time
      // the small movements from the scene clocks so skipping is stateless.
      const curl=ramp(6.12,8.19,q)*(1-ramp(1.24,3.31,w));
      const fold=ramp(6.24,8.55,q)*(1-ramp(3.87,5.47,w));
      const stretch=hold(w,1.67,3.11,3.58,4.96);
      const sleepTime=(bed.breath??t)+w;
      const breath=sin(tau*sleepTime/2.9);
      const doze=ramp(7.54,8.88,q)*(1-ramp(.29,1.86,w));
      const dream=sleepTime%8.9;
      const twitch=doze*motion*(pulse(dream,2.56,.19)+.76*pulse(dream,3.09,.143));
      const awake=white?hold(w,1.24,1.97,2.14,2.85):hold(w,.55,1.54,1.77,2.8);
      const look=ramp(4.68,5.91,w);
      // The ginger shifts weight between the two paws. The calico watches
      // one stitch and puts the same paw on it twice, with a pause between.
      const knead=ginger?hold(q,0,.25,1.72,2.13):0;
      const kneadAgain=ginger?hold(w,5.13,5.44,5.92,6.36):0;
      const tap=calico?hold(q,.18,.62,.69,.915)+.87*hold(q,1.02,1.43,1.52,1.765)
        +.79*hold(w,5.13,5.46,5.51,5.73)+.68*hold(w,5.79,6.02,6.09,6.31):0;
      const press=motion*(knead*sin(tau*(q-.065)/.85)+.78*kneadAgain*sin(tau*(w-5.37)/.87)-1.19*tap);
      const shift=5.62*wide*curl;
      const slowBlink=white?hold(q,.31,.96,1.49,2.09)+hold(w,4.72,5.32,5.62,6.37):0;
      const watchThread=calico?settling+hold(w,5.04,5.41,6.04,6.44):0;
      const listen=black||silver?hold(q,.04,.45,1.48,2.11)+hold(w,.29,.96,1.46,2.36)+hold(w,4.57,5.2,5.86,6.4):0;
      const glance=black?hold(q,.17,.52,.76,1.11)-hold(q,.88,1.21,1.61,2.08)
        +hold(w,.65,1.19,1.52,2.2)-hold(w,4.72,5.27,5.81,6.33):0;
      const tilt=silver?hold(q,.31,.91,1.43,2.14)-hold(w,1.02,1.62,1.87,2.65)+hold(w,4.99,5.61,5.95,6.47):0;
      const call=tux?hold(q,.72,1.02,1.11,1.44)+1.2*hold(w,5.49,5.78,5.93,6.21):0;
      const curious=motion*look*pulse(t%8.3,6.72,.69);
      // The mattress replaces the boat's indigo cushion.
      body.position.y=pad.visible?2.63:0;
      body.scale.y=1+(body.scale.y-1)*(1-fold)*motion;
      body.rotation.x*=(1-fold)*motion;
      // Pitch around the middle of the ribs. Pivoting at the base of the
      // spine would swing the bib up through the chin on the way down.
      const pitch=1.415*fold+.505*stretch;
      const turn=.814*curl,a=sin(turn),b=cos(turn);
      const dx=(1+.246*g)*(1+.18*fold+.023*breath*doze);
      const dy=1+.437*g-(.042+.212*g)*fold;
      const dz=(1+.125*g)*(1+.147*fold+.02*doze*breath);
      const axis=11*dy*sin(pitch);
      const x=-2.02*wide*curl-.55*press-axis*a;
      const y=11*(1+.437*g)*(1-fold)+(7.33+.73*g)*fold+.12*breath*doze+
        (3.43+.52*g)*stretch-11*dy*cos(pitch);
      const z=(-1.15*fold-1.31*stretch)*long-axis*b;
      lean.matrix.set(
        b*dx,a*sin(pitch)*dy,a*cos(pitch)*dz,x,
        0,cos(pitch)*dy,-sin(pitch)*dz,y,
        -a*dx,b*sin(pitch)*dy,b*cos(pitch)*dz,z, 0,0,0,1);
      lean.matrixWorldNeedsUpdate=true;
      haunch.position.set(-.82*shift,.17*stretch,(-.86*fold-2.59*stretch)*long);
      haunch.scale.y*=1+(.025+.015*breath*doze)*fold+.21*stretch;
      haunch.rotation.y=-.35*curl;
      hind.position.set(-3.29*curl,0,.55*fold-2.3*stretch);
      hind.rotation.y=-.35*curl;
      const pawZ=(4.96+1.58*g)*fold+(2.06-.34*g)*stretch;
      // Bend both wrists down to the mattress, then extend the shoulders
      // forwards on waking. Keep the paw bones independent of the fur.
      const bend=fold*1.042+.208*stretch;
      const legY=(1+.405*g)*(1-.29*fold+.1*stretch),legZ=1+.12*g;
      const sy=legY*cos(bend),sz=-legY*sin(bend);
      const zy=legZ*sin(bend),zz=legZ*cos(bend);
      const weight=press*abs(press);
      foreleg.matrix.set(1+.21*g,-.14*curl,0,shift,
        .28*weight,sy,zy,1.5*(1+.405*g-sy)-7.11*zy+.84*abs(weight),
        .16*weight,sz,zz,pawZ-1.5*sz+7.11*(legZ-zz)+.48*abs(weight),0,0,0,1);
      foreleg.matrixWorldNeedsUpdate=true;
      for(const {toe,s} of toes){
        const lift=max(0,press*s)**2;
        // A sleeping kitten flexes the tips of the paws without lifting
        // its weight off the bed. The calico tucks one paw under her cheek.
        const flex=ginger?motion*doze*pulse(dream,2.91+s*.34,.23):calico&&s<0?twitch:0;
        const tuck=calico&&s<0?.67*doze:0;
        toe.position.set(shift/feet.scale.x,lift*2.22-.166*fold+.39*flex,(pawZ+1.37*lift+.56*flex-tuck)/feet.scale.z);
      }
      const reach=1-ramp(7.7,8.58,q);
      const nod=motion*.93*pulse(q,8.23,.31);
      const sleepy=white?slowBlink+.4*hold(q,6.1,6.55,7.24,7.88):0;
      const dip=motion*(.79*sleepy+.65*watchThread+.58*knead+.42*kneadAgain);
      const seatHeight=24.63+10.95*g;
      head.position.set(shift-.64*press-1.08*motion*watchThread,seatHeight-(seatHeight-11.36-.91*g)*fold+
        fold*(.096*breath*doze+1.7*reach+3.8*awake-.22*nod)-dip+.52*motion*call,
        3.1+.74*g+(4.4+.77*g)*fold+3.09*stretch+.81*dip);
      head.rotation.x+=(.179-head.rotation.x)*fold+.43*dip+.059*nod-.35*awake-.22*stretch-motion*(.164*call+.119*listen);
      head.rotation.y+=(.124-.38*curl-head.rotation.y)*fold+.114*press+motion*(.38*glance-.17*watchThread);
      head.rotation.z+=(-.143*curl+.05*stretch-head.rotation.z)*fold-.105*press+
        motion*((.36-.077*g)*tilt-.153*call-.123*sleepy);
      // Each kitten has a resting side. Keep the chin supported by the
      // paws at every age and lift the nose very slightly during a dream.
      const cheek=white?1:calico?-.9:silver?-.5:black?.32:0;
      head.position.x+=1.67*wide*cheek*doze;
      head.rotation.z-=.217*cheek*doze+(silver?.088*twitch:0);
      head.rotation.y+=doze*(black?.23:-.12*cheek);
      head.rotation.x-=doze*(tux?.084:white?.041:0)+(tux?.061*twitch:0);
      // Turn towards the angler before the morning call. Keep this gaze
      // through the choice of staying inside or heading for the pier.
      head.rotation.y-=look*(.39+.054*cos(t*1.6))-.31*curious;
      head.rotation.x-=look*(.205-.079*g+.026*sin(t*1.52));
      head.rotation.z+=.167*curious;
      // Anchor the tail at the rump. The white tip comes around behind
      // the near mitten, with an occasional small twitch in sleep.
      const flick=motion*(white?.28:1)*(pulse(dream,5.22,.16)+.42*pulse(dream,5.59,.11));
      tail.position.set(-.756*shift,4.1+.49*g+1.26*stretch,(-6.8-.91*g)-2.71*long*fold);
      tail.scale.z=(1+.173*g)*(1+.268*curl);
      tail.rotation.y+=(.512*curl-.87*stretch-tail.rotation.y)*fold;
      tail.rotation.x+=(-.015-.016*breath-.049*flick-tail.rotation.x)*fold-.128*stretch;
      tail.rotation.y+=motion*(.19*call+.105*glance-.08*tilt);
      for(const {ear,s} of ears){
        const tick=motion*pulse(sleepTime%6.3,3.38+s*.67,white?.23:.093);
        const swivel=motion*listen*(.73+.27*s*sin(6*(q+w)));
        ear.rotation.z+=(-s*(.486+.087*g+(white?.075:black?.37:.225)*tick)-ear.rotation.z)*doze;
        ear.rotation.z+=s*(.228*swivel+.104*motion*call);
        ear.rotation.x+=.087*look-.18*doze+.168*swivel;
        ear.rotation.y+=s*(.225*doze-.14*awake-.129*look-.344*swivel);
        if(black&&s>0)ear.rotation.y-=.26*doze+.31*twitch;
        if(silver&&s<0)ear.rotation.z-=.31*twitch;
      }
      let gesture;
      if(q>=2.1&&q<4.4)gesture={kind:white?'doze':'groom',phase:(q-2.1)/2.3};
      if(q>=4.4&&q<6.55)gesture={kind:'yawn',phase:(q-4.4)/2.15};
      const blink=gesturePose(gesture,gesture?1:0,call*(.91+.47*motion));
      for(const pupil of pupils){
        pupil.position.x+=motion*(.36*glance-.19*watchThread+.16*tilt);
        pupil.position.y+=motion*(.17*listen-.36*watchThread);
      }
      const resting=ramp(6.57,7.95,q)*(1-(white?ramp(1.27,2.05,w):ramp(.38,1.43,w)));
      const content=ginger?hold(q,.39,.91,1.43,1.93):tux?hold(q,1.39,1.62,1.76,2.03):0;
      return max(blink,slowBlink,content,resting,hold(w,1.71,2.39,3.68,4.62));
    }
    function leaveBed(){
      body.position.y=2.63;
      haunch.position.setScalar(0);haunch.rotation.y=0;
      hind.position.setScalar(0);hind.rotation.y=0;
      tail.position.set(0,4.1+.49*grown,-6.8-.91*grown);
      tail.scale.z=1+.173*grown;
    }
    // The landing uses the same articulated kitten at floor level. Give each
    // kitten its own resting posture, rhythm and response to a gentle stroke.
    // One short reach, measured from the shoulder down to the wrist.
    // The foreleg lengthens as it swings, keeping the sock on the paw.
    const shoulder=vec(-3,15.46,7.11),offset=vec();
    const padPivot=vec(-3.15,1.91,8.37);
    const playFlower=calico&&pier?joint(root,0,0,0):null;
    function pierPose(time,{yaw=0,lift=.035,focus=0,contact=0,stroke=.5,side=0,step=0,joy=0,lookX=0,lookY=0,group=1,paw=0,pawRoom=0}={}){
      const t=time*(1+.019*coatId)+coatId*1.74+(calico?.43:0);
      const pet=clamp(contact),answer=clamp(joy),attention=clamp(focus+pet+answer*.7);
      const idle=1-attention,approach=clamp(step),breath=sin(t*2.64);
      const ginger=coatId===0;
      const blink=white?hold(t%8.94,3.13,3.51,5.48,5.84)*idle:0;
      const slow=white?hold(t%12.31,7.11,7.8,8.13,8.86)*idle:0;
      const find=black?idle*group:0, hunt=calico?idle*group:0;
      const liftPaw=pulse(t%5.23,2.6,.49)*hunt;
      const tap=hold(t%5.23,2.41,2.99,3.64,4.55)*hunt;
      const tuck=(white?.94-.51*attention+.024*blink:calico?.53-.33*attention:0);
      const stretch=ginger?.34+.035*sin(t*1.4):tux?.22:0;
      const bend=(tuck+stretch)*(1-.57*paw)+.054*pet+.034*answer;
      const tilt=[.206,-.21,.092,-.29,-.104,.207][coatId];
      const turn=sin(time*1.55),curiosity=silver?.233*hold(t%7,1.43,2.21,3.41,4.35):0;
      const inspect=ginger?.64*pulse(t%6.14,3.4,.6)*idle:0;
      const call=tux?(.41+.61*pulse(t%4.6,1.93,.39)+.27*pulse(t%4.6,2.68,.21))*(1-pet):0;
      const noseUp=find*(.294+.072*sin(time*2.71))+(white?.057+.063*idle:0)
        +(ginger?.066*idle:0)-.28*hunt+.072*call;
      const nod=sin(t*2.44)*.023+answer*.082*cos(6.3*t)+.11*inspect;
      root.position.z=approach*.067;
      sit(bend);
      body.scale.set(1.035,1+.009*breath,1);
      body.rotation.x=.004*sin(t*1.42);
      head.position.set(.87*pet*side-.81*pet+curiosity*.82-.49*hunt,24.63-13.47*bend+.42*pet-.56*stroke*pet+answer*.53-.48*blink,
        3.1+11.16*bend+.91*attention+1.43*liftPaw+inspect+.38*pet+(white?.78*idle:0));
      head.rotation.set(-lift-noseUp+nod-.153*pet+.063*liftPaw+.061*blink,
        yaw+.032*sin(t*1.48)+idle*.083*sin(t*.85)+.083*side*pet+find*(.128+.22*turn)-.16*hunt+.11*inspect,
        (tilt+curiosity)*(1-.53*attention)+.042*cos(t*1.34)+pet*(.147-.17*side)+.12*answer,'YXZ');
      head.position.x+=paw*.92;
      head.rotation.z+=paw*(.069+.04*sin(t*2.24));
      for(const {ear,s} of ears){
        const twitch=.25*pulse(t%5.87,2.7+s*.31,.117)+.17*pulse(t%7.61,6.3+s*.19,.09);
        ear.rotation.set(.062*sin(t*1.72)-.29*pet,
          s*(.224+.17*pet+.059*cos(t*1.04+s))+.072*find*turn,
          -s*(.258+.12*tuck+.054*hunt+.04*cos(t*1.21+s)+twitch+.36*pet-.113*answer-.075*find));
      }
      const meow=call*2.22+.44*answer;
      gesturePose(null,0,meow>.16?meow:0);
      const reach=(ginger?4.82+1.85*idle+.91*inspect:tux?3.09:0)+
        3.32*hunt+2.88*tap+1.21*liftPaw;
      if(playFlower){
        // The blossom slides just as the lifted mitten comes down upon it.
        const push=hold(t%5.23,2.89,3.34,4.32,5.12);
        playFlower.position.set(-3.57-1.47*push,.59+.52*liftPaw,21.46+3.47*push);
        playFlower.rotation.set(.09+.24*liftPaw,.64*push+.064*sin(t*3.1),.016+.26*liftPaw);
      }
      foreleg.matrix.elements[14]+=4.92*bend;
      foreleg.matrixWorldNeedsUpdate=true;
      for(const {toe,s,shadow,pads} of toes){
        const footfall=sin(PI*clamp(approach*2+(s<0?0:-1)));
        const show=s<0?paw:0;
        const forward=s<0?reach*(1-show)+show*(9.89+.39*breath):0;
        const up=(s<0?liftPaw*2.85:0)+footfall*1.48+show*(9.48+3.34*pawRoom+.42*cos(t*2.13));
        const out=show*(3.73+2.57*pawRoom+.41*sin(3*t));
        toe.position.set(s*.48*tuck-out,up,5.48*bend+forward);
        if(pads)pads.visible=show>.025;
        if(show>0){
          // Rotate at the wrist, keeping the pad in front of the chest.
          toe.rotation.set(-1.76*show,show*(.19+.11*breath),show*(.29+.1*sin(3*t)),'YXZ');
          toe.position.add(padPivot).sub(offset.copy(padPivot).applyQuaternion(toe.quaternion));
        }
        if(show>0&&bendPierLeg)bendPierLeg(show);
        else if(s<0){
          arm.rotation.x=-Math.atan2(forward,13.5-up);
          arm.scale.y=Math.hypot(forward,13.5-up)/13.5;
          arm.position.copy(shoulder).sub(offset.copy(shoulder).multiply(arm.scale).applyQuaternion(arm.quaternion));
        }
        shadow.position.set(s*3.15+toe.position.x,.27,9.84+toe.position.z);
        shadow.material.opacity=clamp(.85-.26*up);
      }
      const wave=sin(t*2.13)+.47*answer*cos(t*4.42);
      if(ginger||calico||tux){
        tail.rotation.set(.11*wave,.092*cos(t*1.31),.049+.074*wave-.08*pet);
        tail.scale.y=calico?.924:1.073;
      }else tail.rotation.set(-.05-.047*wave-.16*pet,.043*sin(1.68*t),0);
      // Pupils lead a turn of the head, then settle as the gaze catches up.
      const glance=Math.tanh(4*sin(t*1.27+.15));
      const follow=sin(time*1.55+.35);
      const horiz=.108*glance+.51*lookX+find*(.191+.29*follow)-.264*hunt;
      const vert=.041*cos(t*1.1)+.38*lookY+.40*find-.32*hunt-.18*liftPaw;
      const easeEyes=white?.16*idle+.52*slow:calico?.18*hunt:ginger?.065*inspect:0;
      const close=max(maxBlink(t%10.84),pet*(.947+.04*breath),blink,easeEyes);
      eyes.forEach((eye,i)=>{
        eye.userData.lid.value=max(.02,1-close);
        eye.visible=close<.72;
        const lid=lids[i];lid.visible=!eye.visible;
        if(lid.visible){lid.position.copy(eye.position);lid.rotation.copy(eye.rotation);}
        eye.userData.lightTime.value=time;
        pupils[i].scale.x=.764+.076*attention+.064*find+.028*sin(t*1.82);
        pupils[i].position.x+=horiz;
        pupils[i].position.y+=vert;
      });
    }
    // The same small habits show up on the bow and in a lap. A strike, a
    // tracked fish or an authored gesture always has priority over idle motion.
    // Expose the accent of the existing idle pose to the narrator, even with sound off.
    let manner=false;
    function lakeManner(t,watch,weight,love,side,lap){
      const u=t*(1.04+.14*young-.24*grown)+.68*coatId;
      const beat=sin(2.4*u),near=!!watch.close,attention=weight*(1-love);
      const turn=attention*hold(u%7.4,.4,1.36,3.07,4.27);
      const eyeX=near?.23*side:.104*sin(1.47*u);
      let blink=0,gazeX=eyeX*weight,gazeY=0;
      const soft=love*(1-.18*grown);
      if(coatId===0){
        manner=turn>.56;
        head.rotation.z+=.16*turn+.128*soft;
        head.position.x-=.52*turn+soft*(.64+.34*beat);
        head.position.z+=.51*turn+.48*soft;
        tail.rotation.y+=.148*weight*sin(2.03*u);
        if(lap)for(const {toe,s} of toes)toe.position.y+=.59*lap*weight*max(0,s*sin(4.2*u))**2;
        blink=.742*attention*hold(u%7.4,1.7,2.16,2.42,2.86);
      }else if(white){
        const nod=attention*hold(u%8.6,1.91,3.02,4.31,5.34);
        manner=nod>.58;
        head.position.y-=.84*nod+.48*soft;
        head.rotation.x+=.176*nod;
        head.rotation.z-=.128*weight;
        for(const {ear,s} of ears)ear.rotation.z-=s*(.107*weight+.094*soft);
        blink=.14*attention+.83*nod;
      }else if(black){
        const follow=.218*sin(1.63*u)*attention;
        manner=abs(follow)>.15;
        head.rotation.y+=follow+.07*soft*side;
        head.rotation.x-=.116*attention+.08*turn+.11*soft;
        gazeX+=.32*sin(1.63*u+.41)*attention;
        gazeY=.146*attention+.091*turn;
        for(const {ear,s} of ears)ear.rotation.y+=.115*s*attention*cos(3.92*u+s);
      }else if(silver){
        const tilt=attention*(.301*hold(u%7.43,.25,.94,2.53,3.33)-.167*hold(u%7.43,3.31,4.06,5.37,6.43));
        manner=tilt>.18;
        head.rotation.z-=tilt+.163*soft;
        gazeX-=.78*tilt;
        for(const {ear,s} of ears)if(s<0)ear.rotation.z+=.177*turn+.16*soft;
      }else if(calico){
        const tap=attention*(pulse(u%5.67,1.52,.196)+.63*pulse(u%5.67,2.04,.15));
        head.rotation.x+=.127*turn;
        head.rotation.y-=.084*turn;
        head.rotation.z+=.116*soft*sin(3.28*u);
        manner=tap>.4;
        toes[0].toe.position.y+=1.11*tap;
        toes[0].toe.position.z+=.86*turn;
        tail.rotation.y-=.14*tap+.12*weight*cos(u*2.04);
        gazeY=-.164*turn;
      }else{
        manner=turn>.56;
        head.rotation.z+=.197*turn+.087*soft;
        head.rotation.x-=.105*turn;
        head.position.y+=.41*turn;
        tail.rotation.y+=.153*weight*sin(2.97*u);
        blink=.56*attention*pulse(u%7.4,3.3,.204);
      }
      for(const p of pupils){p.position.x+=gazeX;p.position.y+=gazeY;}
      return blink;
    }
    // The gait solver takes the paw lift before solving the elbow. The
    // same eased beat drives the eyes, ears and tail, without changing speed.
    const tailSwing=[.13,.043,.16,.08,.14,.17][coatId];
    function trailPose(t,dt,speed,jump,trail){
      const u=(trail?.idle||0)*(1.04+.165*young-.21*grown)%7.45;
      const exhibit=trail?.exhibit;
      const interest=exhibit?(1-jump)*exhibit.weight*(exhibit.calm?.35:1):0;
      const free=trail&&!exhibit?.calm?1-jump:0,step=free*clamp(speed*.83);
      const rest=free*hold(u,.22,.86,3.34,4.07),sway=sin(2.48*t+.7*coatId);
      const nod=rest*hold(u,.97,1.58,2.57,3.27)*(1+.11*young-.16*adult);
      const reply=tux?rest*(pulse(u,1.3,.21)+.66*pulse(u,1.96,.17)):0;
      const tap=calico?rest*(1-.98*pulse(u,1.43,.15)-.97*pulse(u,2.15,.18))*hold(u,.63,1.1,2.5,2.91):0;
      const wave=(rest+.36*step+.46*interest)*tailSwing*(1+.36*young-.25*adult);
      stridePose(t,dt,speed,jump,head,tap,wave,reply,trail);
      if(jaw){
        jaw.visible=reply>.044;
        jaw.scale.y=.09+.63*reply;
      }
      let blink=0,dx=0,dy=0;
      if(coatId===0){
        // Look up at the angler, then offer one cheek.
        head.position.z+=.71*nod;
        head.rotation.z+=.28*rest+.04*step*sway;
        head.rotation.x-=.26*rest+.085*step;
        head.rotation.y-=.15*nod;
        blink=.91*rest*pulse(u,1.92,.43);dy=.21*rest;
      }else if(white){
        head.rotation.x+=.35*nod;
        head.rotation.z-=.166*rest+.054*step;
        head.position.y-=.82*nod;
        blink=.95*nod+.08*step;
      }else if(black){
        // Follow a ripple in the open air, or a mote by the window.
        const high=trail?.room;
        dx=.31*rest*sin(2.26*u+.13)+.095*step*sway;
        dy=(high?.31:-.27)*rest;
        head.rotation.y+=.53*rest*sin(2.26*u-.25)+.16*step*sway;
        head.rotation.x+=(high?-.25:.49)*rest+.11*rest*cos(2.18*u);
      }else if(silver){
        const tilt=rest*(.35-.58*hold(u,1.62,2.22,2.91,3.77));
        head.rotation.z-=tilt+.068*step*sway;
        head.rotation.y+=.44*tilt;
        dx=-.69*tilt;dy=.09*rest;
      }else if(calico){
        head.rotation.x+=.53*rest+.19*tap;
        head.rotation.z+=.114*rest;
        head.rotation.y-=.15*rest;
        dx=-.21*rest;dy=-.29*rest;
      }else{
        head.rotation.x-=.25*rest+.16*reply+.077*step;
        head.rotation.z+=.177*rest;
        head.position.y+=.63*reply;
        blink=.65*rest*pulse(u,2.59,.22);dy=.156*rest;
      }
      if(interest>0){
        // Glance sideways without steering the gait. The eyes can travel
        // a little farther than the neck while running to the next window.
        const {kind,x,y}=exhibit,dragon=kind==='dragon'||kind==='memory';
        const note=interest*(1-.14*grown),beat=sin((1-.14*grown)*t*2.1);
        const scan=kind==='print'?.19*sin(t*1.38):0;
        const look=interest*(1-.34*step);
        head.rotation.y+=look*(.88*x+scan-head.rotation.y);
        head.rotation.x-=look*(.12+.46*y+(dragon?.14:0)+head.rotation.x);
        dx+=interest*(.35*x+scan-dx);
        dy+=interest*(.26*y+(dragon?.093:0)-dy);
        if(coatId===0){
          head.rotation.z+=.19*note;
          head.position.z+=.73*note;
        }else if(white){
          const slow=note*hold(t%6.8,1.6,2.23,2.53,3.12);
          head.rotation.x+=.122*slow;
          blink=max(blink,.94*slow);
        }else if(black){
          head.position.z+=1.26*note;
          head.position.y+=.8*note;
          dy+=.11*note;
        }else if(silver){
          head.rotation.z-=note*(.22*beat+.11*x);
        }else if(calico){
          // A pair of small nods in step with the paw once the cat stops.
          head.rotation.x+=note*(.07+.07*beat+.16*tap);
          head.rotation.z+=.15*note;
        }else{
          head.rotation.x-=note*(.105+.09*reply);
          head.rotation.z-=.13*note;
        }
      }
      for(const {ear,s} of ears){
        const listen=(silver?s<0?1:.21:black?.57:.25)*rest;
        if(interest>0){
          const near=.5+.5*s*exhibit.x;
          ear.rotation.y+=s*interest*near*(silver?.48:black?.35:.24);
          ear.rotation.z+=s*interest*(white?-.13:.16*near);
        }
        ear.rotation.z+=s*(listen*.21+.081*step-.18*blink);
        ear.rotation.y+=s*(.23*listen*sin(5*t+s)+.096*reply);
      }
      for(const p of pupils){p.position.x+=dx;p.position.y+=dy;}
      return blink;
    }
    function closeEyes(shut){
      for(let i=0;i<lids.length;i++){
        const eye=eyes[i],lid=lids[i];
        eye.userData.lid.value*=1-.975*clamp(shut*1.32);
        eye.visible=shut<.67;
        lid.visible=!eye.visible;
        if(lid.visible){
          lid.position.copy(eye.position);lid.rotation.copy(eye.rotation);
          lid.scale.set(eye.scale.x,1,eye.scale.z);
        }
      }
    }
    // Only the underlying skin casts a solid shadow.
    // All three levels share the coloured skins, including the tabby markings.
    let lastLevel=-1,listenFrom=-1,alertness=0,lastTime=0,wasClose=false,wasInBed=false;
    const gaze = t => .5 + .5*Math.tanh(4.4*sin(.545*t-1.89));
    function pose(t,detail,dt,speed,jump,watch) {
      manner=false;
      if(lastLevel!==detail){
        for(const [strands,total,skin,full,map] of levels){
          skin.geometry=detail>0?full:map;
          strands.visible=detail>0;
          strands.geometry.setDrawRange(0,detail===2?total:Math.floor(total/12)*3);
        }
        lastLevel=detail;
      }
      if(pier){pierPose(t,watch);return;}
      galleryLight.value.set(watch?.exhibit?.glow??0,watch?.exhibit?.calm?0:t);
      const assist=gesturePose&&watch?.assist;
      const power=assist?.weight||0;
      const glimmer=assist?(assist.index===4||assist.index===6?1.6:.56)*power:watch?.meal?.shine||0;
      glint.value.set(glimmer,assist?2*assist.phase-1:watch?.meal?.track||0);
      const nightPose=watch?.bedtime;
      bedsideLight.value=nightPose?1+(nightPose.stage==='wake'?ramp(0,.77,nightPose.p):
        nightPose.stage==='morning'||nightPose.stage==='rise'?1:0):0;
      for(let i=0;i<2;i++){
        eyes[i].userData.lightTime.value=t;
        pupils[i].position.set(i?-.13:.13,.18,.78);
        pupils[i].scale.x=(.817+.023*sin(1.62*t)-.077*furLight.value.x+.115*(nightPose?2-bedsideLight.value:0))*(1.032-.307*grown+.024*young);
      }
      const lake=gaze(t);
      const listening=pulse(t%7.64,4.1,.37);
      const eyesOpen=1-.973*maxBlink(t%10.84);
      if(!walking){
        if(dining&&!watch?.meal){
          closeEyes(0);
          for(const {toe} of toes)toe.position.setScalar(0);
          sit(0);head.position.set(0,24.63+10.95*grown,3.1+.74*grown);jaw.visible=false;
        }
        body.scale.y=1+.009*sin((2.85-.52*grown)*t);
        body.rotation.x=.01*sin(1.29*t);
        head.rotation.order='YXZ';
        head.rotation.y=-1.213+1.31*lake+.082*sin(t*1.97);
        head.rotation.x=-.420+.384*lake+.076*sin(t*1.71)-.144*listening;
        head.rotation.z=.058*cos(.92*t)+.17*pulse(t%11.2,1.65,.55);
        if(watch&&((!watch.lake&&!watch.follow)||watch.yaw!==undefined)){
          head.rotation.y=(watch.yaw??0)+.026*sin(1.8*t);
          head.rotation.x=-(watch.lift??0)+.024*sin(2.12*t);
          head.rotation.z=.051*cos(t*1.8)+.18*pulse(t%6.5,3.62,.47);
        }
        if(watch?.follow){
          head.rotation.y+=(watch.bearing-head.rotation.y)*watch.follow;
          head.rotation.x+=(.12-(watch.trackHeight||0)-head.rotation.x)*watch.follow;
          head.rotation.z+=.13*watch.follow;
        }
        head.rotation.z*=1-.42*grown;
        tail.rotation.x=-.111-.081*sin(t*(2.1-.49*grown))-.20*listening;
        tail.rotation.y=-.04+.061*sin(t*2.42);
      }
      const alert=!!watch?.alert&&!walking&&!dining;
      if(alert&&listenFrom<0)listenFrom=t;
      if(!alert)listenFrom=-1;
      const age=t-listenFrom,interval=max(0,min(.1,t-lastTime));lastTime=t;
      alertness+=(+alert-alertness)*(1-exp(-(alert?22:8)*interval));
      if(alertness>.001&&!walking&&!dining){
        head.rotation.z*=1-alertness;
        head.rotation.x-=.075*alertness;
        tail.rotation.x-=.11*alertness;
      }
      for(const {ear,s} of ears) {
        ear.rotation.x=0;
        ear.rotation.z=-s*(.255+.17*grown+.028*cos(t*1.85+s)+.24*pulse(t%7.64,4.05+s*.29,.158));
        ear.rotation.y=s*(.251+.16*listening);
        if(!walking&&!dining){
          // Cock the ears a fraction apart, then hold them forward towards the float.
          const beat=age%1.69,flick=alert?pulse(beat,.115+s*.044,.064)+.58*pulse(beat,.44-s*.061,.071):0;
          ear.rotation.z+=(-s*(.038+.32*flick)-ear.rotation.z)*alertness;
          ear.rotation.y+=(s*(.082+.16*flick)-ear.rotation.y)*alertness;
          ear.rotation.x=alertness*(.22-.38*flick);
        }
      }
      for(const eye of eyes) eye.userData.lid.value=eyesOpen;
      if(walking){
        closeEyes(trailPose(t,dt,speed,jump,watch));
        return;
      }
      // The same neck and shoulders follow the fingertips at every age.
      // Relax the haunches, with alternating weight on the white mittens.
      const close=watch?.close;
      const gesture=gesturePose&&watch?.gesture;
      const bed=gesturePose&&watch?.bedtime;
      if(wasInBed&&!bed)leaveBed();
      wasInBed=!!bed;
      const aboard=watch?.lake;
      if(aboard||close||wasClose||gesture||bed||assist){
        const {lap=0,contact=0,stroke=0,leap=0,side=0,rest=0}=close||{};
        const love=contact*(1-alertness);
        const bend=.28*lap+.23*leap+.081*love;
        sit(bend);
        head.position.set(-.84*love+.74*side*love,24.63+10.95*grown-(9+8*grown)*bend+love*(.36-.5*stroke),
          3.1+.74*grown+5.5*bend+love*.55);
        head.rotation.x-=love*(.135-.1*stroke);
        head.rotation.z+=love*(.135-.16*side)+leap*.065;
        for(const {toe,s} of toes){
          const paw=lap*max(0,s*sin(5.1*t))**2;
          toe.position.set(0,paw*.78+leap*(1.94+s*.61),paw*.9+lap*.42);
        }
        for(const {ear,s} of ears){
          ear.rotation.z-=s*love*(.34+.17*stroke-.08*s*side);
          ear.rotation.x-=love*.36;
          ear.rotation.y+=s*love*.25;
        }
        tail.rotation.x-=love*(.24+.18*sin(4*t));
        tail.rotation.y+=lap*.095*sin(2.34*t);
        const strength=power||(gesture&&!alert?clamp(gesture.weight??1)*(1-clamp(2*love+leap)):0);
        const free=aboard&&!alert&&!watch.busy?(1-alertness)*(1-strength)*(1-clamp(watch.follow||0))*(1-clamp(leap)):0;
        const answer=tux&&free?free*(.78*love+1.36*pulse(t%7.4,2.14,.264)+.83*pulse(t%7.4,2.79,.147)):0;
        const gestureBlink=bed?bedtimePose(t,bed):gesturePose?gesturePose(power?assist:gesture,strength,answer):0;
        const habit=free?lakeManner(t,watch,free,love*free,side,lap):0;
        const shut=max(love,rest*(1-alertness)*(1-strength),gestureBlink,habit);
        closeEyes(shut);
        wasClose=!!(aboard||close||gesture||bed||assist);
      }
      if(dining&&watch?.meal){
        const m=watch.meal,b=m.bend;
        for(const {toe,s} of toes){
          const tap=s>0?(m.pat||0):(m.knead||0);
          toe.position.set(.59*tap,1.18*tap,1.46*tap);
        }
        // Anchor the mittens on the cushion as the spine folds and reaches forward.
        sit(b);
        body.scale.y=1+.006*sin(2.85*t);
        body.rotation.x=0;
        head.position.set(m.dx,24.63-10.06*b+m.rise+grown*(10.95-8.82*b),3.1+14.27*b+grown*(.74-1.51*b));
        head.rotation.set(m.pitch,m.yaw,m.roll,'YXZ');
        jaw.visible=m.open>.012||m.lick>.03;jaw.scale.y=.04+m.open;
        tongue.scale.set(1,1+m.lick,1+m.lick*.9);
        tongue.position.set(m.lick*.41,-.58+m.lick*1.43,.48+m.lick*.73);
        closeEyes(m.blink);
        for(const {ear,s} of ears)ear.rotation.z-=s*m.flick;
        tail.rotation.x-=m.wag;
        if(m.gaze){
          for(const pupil of pupils){
            pupil.position.x+=m.gaze.x;pupil.position.y+=m.gaze.y;
          }
          for(const {ear,s} of ears)ear.rotation.y+=m.gaze.turn*(s<0?1:-.46);
        }
      }
    }
    function maxBlink(t) {
      return Math.max(pulse(t,2.08,.126),pulse(t,6.52,.084),pulse(t,6.97,.062),pulse(t,9.7,.101));
    }
    let watchAtShutter;
    const update=walking
      ? (t,dt=0,speed=0,jump=0,detail=2,trail)=>pose(t,detail,dt,speed,clamp(jump),trail)
      : (t,detail=2,watch)=>{watchAtShutter=watch;pose(t,detail,0,0,0,watch);};
    update(0);
    return {root:mount,head,pad,press,playFlower,coatId,signature,light:furLight.value,firelight,update,setForm,get manner(){return manner;},get watch(){return watchAtShutter;},get form(){return form;}};
  }
})();

// Reuse the lake renderer for the square cut-outs. The cat uses lit
// sRGB materials, the paw shader already writes display colours.
window.createCatLayer=function(renderer,size,lit=false){
  const T=THREE;
  const target=new T.WebGLRenderTarget(size,size,{samples:4,colorSpace:lit?T.SRGBColorSpace:T.NoColorSpace});
  const pixels=new Uint8Array(size*size*4),image=new ImageData(size,size),clear=new T.Color();
  const rows=Array.from({length:size},(_,i)=>pixels.subarray(4*size*i,4*size*(i+1)));
  function paint(scene,camera,ctx){
    const prior=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),auto=renderer.autoClear;
    const face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
    renderer.getClearColor(clear);
    try{
      renderer.setRenderTarget(target);renderer.setClearColor(0,0);
      renderer.autoClear=true;renderer.render(scene,camera);
      renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
    }finally{
      renderer.autoClear=auto;renderer.setRenderTarget(prior,face,level);renderer.setClearColor(clear,alpha);
    }
    // The multisampled edge resolves as premultiplied alpha. Canvas ImageData
    // needs straight colour in top-to-bottom row order.
    for(let row=0;row<size;row++){
      image.data.set(rows[size-1-row],row*size*4);
      for(let i=row*size*4;i<(row+1)*size*4;i+=4){
        const a=image.data[i+3];
        if(a>0&&a<255)for(let k=0;k<3;k++)image.data[i+k]*=255/a;
      }
    }
    ctx.putImageData(image,0,0);
  }
  return {paint,dispose(){target.dispose();}};
};
