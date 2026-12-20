/* South shore. All crowns, twigs, grass and water flowers are built in world space. */
(() => {
  'use strict';
  const T = THREE, tau = 2 * Math.PI;
  const point = (x,y,z) => new T.Vector3(x,y,z);
  const up = point(0,1,0);
  const step = (p,a,r,h=0) => point(p.x+Math.cos(a)*r,p.y+h,p.z+Math.sin(a)*r);
  const colour = hex => new T.Color(hex);
  const tint = (c,f) => c.clone().multiplyScalar(f);

  // Shared by the shore, the willow grove, the hollow and the island pines.
  // Keep the old silhouette, wind, seasonal colours and shadow programs.
  function field(s,name,coord) {
    s.uniforms.botanyField={value:lakeDetail.map(name)};
    s.uniforms.botanyReady=lakeDetail.ready;
    s.fragmentShader='uniform sampler2D botanyField;uniform float botanyReady;\n'+s.fragmentShader;
    if(coord){
      const varying='varying vec2 botanicalUv;\n';
      s.vertexShader=varying+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nbotanicalUv='+coord+';');
      s.fragmentShader=varying+s.fragmentShader;
    }
  }
  function barkDetail(s,orchard=false) {
    field(s,'bark');
    if(orchard){
      // The opaque crown centres shade the inner twigs. Give them leafy
      // mottling instead of projecting vertical trunk grain into the canopy.
      s.uniforms.botanyLeaf={value:lakeDetail.map('leaf')};
      s.fragmentShader='uniform sampler2D botanyLeaf;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        if(vMapUv.x<0.){
          float clump=texture2D(botanyLeaf,vMapUv*1.5).b;
          float detailLeaf=texture2D(botanyLeaf,vMapUv.yx*5.8).b;
          float lightLeaf=.34+.61*clump+.59*detailLeaf;
          diffuseColor.rgb=vColor.rgb*mix(.79,lightLeaf*lightLeaf,botanyReady);
        }
      `);
    }
    // The cambium runs along V. Orient the relief across the rings even
    // as a branch curls back, including in the mirrored camera.
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 rind=texture2D(botanyField,vMapUv).rgb;
      float woodWeight=botanyReady${orchard?'*step(0.,vMapUv.x)':''};
      vec2 sx=dFdx(vMapUv),sy=dFdy(vMapUv);
      vec3 across=(dFdy(vViewPosition)*sx.y-dFdx(vViewPosition)*sy.y)*sign(sx.x*sy.y-sx.y*sy.x);
      across*=inversesqrt(max(dot(across,across),1.e-14));
      normal=normalize(normal-across*(rind.g-.5)*woodWeight*.94);
      float lichen=smoothstep(.19,.83,rind.b)*.53;
      vec3 woodTint=mix(vec3(1.),vec3(.68,1.44,.71),lichen);
      diffuseColor.rgb*=mix(vec3(1.),woodTint*(.45+1.15*rind.r),woodWeight);
    `);
  }
  function canopyDetail(s,grass=false) {
    // Use the unswayed coordinates so the flecks stay on the material
    // while the leaves bend. The diffuse light includes the live shadows.
    field(s,'leaf','(position.xz+position.y*vec2(.51,.77))*'+(grass?'1.63':'.47'));
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      float fleck=texture2D(botanyField,botanicalUv).b;
      vec3 patina=mix(vec3(.58,.71,.81),vec3(1.51,1.31,1.14),smoothstep(.12,.88,fleck));
      diffuseColor.rgb*=mix(vec3(1.),patina,botanyReady);
    `).replace('#include <opaque_fragment>',`
      float rimLeaf=1.-min(1.,abs(dot(normal,geometryViewDir)));
      outgoingLight+=reflectedLight.directDiffuse*vec3(1.13,1.,.67)*rimLeaf*rimLeaf
                     *botanyReady*(.26+.76*fleck)${grass?'*.54':''};
      #include <opaque_fragment>
    `);
  }
  function bladeDetail(s,pad=false) {
    field(s,'leaf','uv');
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec2 lamina=botanicalUv;
      ${pad?`
      vec2 disc=botanicalUv-.5;
      float radius=length(disc)*2.;
      // Petals sharing a batch with pads have U in [2,3].
      if(botanicalUv.x<=1.)lamina=vec2(atan(disc.y,disc.x+.000001)*(16./6.283185)+.5,radius);
      `:''}
      vec3 tissue=texture2D(botanyField,lamina).rgb;
      float veins=tissue.g*botanyReady;
      diffuseColor.rgb*=1.+(tissue.r-.54)*botanyReady+.31*veins;
      diffuseColor.rgb+=vec3(.088,.084,.034)*veins;
    `).replace('#include <opaque_fragment>',`
      float wax=1.-min(1.,abs(dot(normal,geometryViewDir)));
      outgoingLight+=reflectedLight.directDiffuse*botanyReady*
                    (vec3(.55,.44,.29)*wax*wax+vec3(.18,.2,.16)*veins);
      #include <opaque_fragment>
    `);
  }
  window.lakeBotany={bark:barkDetail,canopy:canopyDetail,blade:bladeDetail};

  // Keep normals on both sides of the foliage pointing out from the crown.
  // Each vertex carries its own flexibility. The bases of grass stems never slide.
  function layer(scene, name, clock, floating=false, bark=null) {
    const pos=[], rgb=[], normals=[], flex=[], faces=[], uv=[];
    function v(p,c,n,w=0,u=.22,t=.19) {
      pos.push(p.x,p.y,p.z);
      rgb.push(c.r,c.g,c.b);
      normals.push(n.x,n.y,n.z);
      uv.push(u,t);
      return flex.push(w)-1;
    }
    function finish(shadow) {
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setAttribute('sway',new T.Float32BufferAttribute(flex,1));
      g.setIndex(faces);
      g.computeBoundingSphere();
      g.boundingSphere.radius+=.2;
      const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
      if(bark)m.map=bark;
      const mesh=new T.Mesh(g,m);
      mesh.name=name;
      mesh.receiveShadow=true;
      mesh.castShadow=shadow;
      const animate = shader => {
        shader.uniforms.foliageTime=clock;
        shader.vertexShader='uniform float foliageTime; attribute float sway;\n'+shader.vertexShader
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n'+
            (floating ?
              'transformed.y += 0.009*sin(position.x*1.7 + position.z*2.2 + foliageTime*1.85);' :
              'float gust=sin(position.x*.83 + position.z*.5 + foliageTime*1.3) + .28*sin(position.y*2.9 - position.z*2.7 + foliageTime*2.8); transformed.xz += vec2(.97,.31)*sway*gust;'));
        shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\n normal *= faceDirection;');
      };
      m.onBeforeCompile=s=>{
        animate(s);
        if(bark)barkDetail(s,true);else bladeDetail(s,floating);
      };
      m.customProgramCacheKey=()=>floating?'waterlily':bark?'orchard':'meadow';
      if (shadow) {
        mesh.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
        mesh.customDepthMaterial.onBeforeCompile=animate;
        mesh.customDepthMaterial.customProgramCacheKey=()=> 'groveDepth';
      }
      scene.add(mesh);
      pos.length=rgb.length=normals.length=flex.length=faces.length=uv.length=0;
    }
    // A negative U distinguishes the crown cores in this combined material.
    function core(p,c,n,w){
      return v(p,c,n,w,p.x*.76+p.z*.41-32.,p.y*.43+p.z*.25);
    }
    return {v,core,tri:(a,b,c)=>faces.push(a,b,c),finish};
  }

  window.createFlora=function createFlora(scene,kit,ground) {
    const random=kit.rng(718293);
    const r=(a,b)=>a+(b-a)*random(), angle=()=>random()*tau;
    const clock={value:0};
    const bark=kit.paint(256,256,c=>{
      const b=kit.rng(3575);
      c.fillStyle='#e1dcc9';c.fillRect(0,0,256,256);
      for(let i=0;i<1300;i++){
        const x=b()*256,y=b()*256;
        c.lineWidth=.7+4*b()**2;
        c.strokeStyle=b()<.55?'rgba(42,28,23,.43)':'rgba(255,239,201,.51)';
        c.beginPath();c.moveTo(x,y);
        for(let j=1;j<7;j++)c.lineTo(x+Math.sin(y*.17+j*.6)*2.2+b()*3,y+j*7);
        c.stroke();
      }
    });
    const branch=lakeWorld.makeSprigs(scene,kit,false,clock);
    const grove=layer(scene,'Shore • orchard',clock,false,bark);
    const grass=layer(scene,'Shore • meadow',clock);
    const pond=layer(scene,'Shore • waterlilies',clock,true);
    const {core:v,tri}=grove;
    const palettes=[
      [0x174338,0x338044,0x92bf3a],
      [0x143f41,0x207960,0x75b646],
      [0x384e27,0x79a532,0xe2ce51],
      [0x662314,0xdb5929,0xffbb64],
      [0x17403a,0x296c43,0x6e9d31]
    ].map(row=>row.map(colour));

    function limb(path,radii,sides,base) {
      const axis=path.at(-1).clone().sub(path[0]).normalize();
      const first=point(.3,0,1).cross(axis).normalize();
      const second=axis.clone().cross(first);
      const start=angle();
      let travel=0;
      const repeats=Math.max(1,Math.round(radii[0]*5));
      const rings=path.map((p,i)=>{
        if(i)travel+=p.distanceTo(path[i-1]);
        const ring=[];
        let seam;
        for(let j=0;j<sides;j++){
          const a=start+j/sides*tau;
          const n=first.clone().multiplyScalar(Math.cos(a)).addScaledVector(second,Math.sin(a));
          const c=tint(base,r(.72,1.12)*(i===0?.57:1));
          const side=p.clone().addScaledVector(n,radii[i]*r(.91,1.1));
          ring.push(grove.v(side,c,n,0,j/sides*repeats,travel*.58));
          if(!j)seam=[side,c,n];
        }
        ring.push(grove.v(...seam,0,repeats,travel*.58));
        return ring;
      });
      for(let i=1;i<rings.length;i++) for(let j=0;j<sides;j++){
        const a=rings[i-1], b=rings[i], k=j+1;
        tri(a[j],a[k],b[j]);tri(a[k],b[k],b[j]);
      }
    }

    // A scalloped core blocks the light. The silhouette is built from sprays
    // of individual blades with darker roots and lighter, curling tips.
    function crown(p,rad,palette,hero,small=false) {
      const [deep,mid,light]=palettes[palette];
      const sx=rad*r(.93,1.18), sy=rad*r(.58,.82), sz=rad*r(.83,1.1);
      const shade=r(.82,1.12), phase=angle(), wave=small ? .013 : .061;
      const n=hero?7:5, rows=hero?4:3;
      const form=(az,y,f)=>{
        const w=Math.sqrt(1-y*y)*f*(.97+.12*Math.cos(az*4+phase));
        return point(p.x+Math.cos(az)*sx*w*.58,p.y+sy*y*f*.6,p.z+Math.sin(az)*sz*w*.58);
      };
      const tone=y=>y<0?mid.clone().lerp(deep,-y):mid.clone().lerp(light,Math.min(1,y));
      const top=v(form(0,1,1),tint(light,shade),up,wave);
      const bottom=v(form(0,-1,1),deep,point(0,-1,0));
      let last;
      for (let i=1;i<rows;i++) {
        const ring=[];
        for(let j=0;j<n;j++) {
          const a=phase+(j+.42*(i%2))*tau/n, y=Math.cos(i/rows*Math.PI)+r(-.09,.09);
          const norm=point(Math.cos(a)*.8,y+.24,Math.sin(a)*.8).normalize();
          ring.push(v(form(a,y,r(.88,1.09)),tint(tone(y),shade*r(.71,1.08)),norm,wave*(.52+.48*y)));
        }
        for(let j=0;j<n;j++){
          const k=(j+1)%n;
          if(i===1) tri(top,ring[j],ring[k]);
          else {tri(last[j],ring[j],last[k]);tri(last[k],ring[j],ring[k]);}
          if(i===rows-1)tri(ring[k],ring[j],bottom);
        }
        last=ring;
      }
      const sprays=hero?57:small?26:30;
      for(let j=0;j<sprays;j++) {
        const a=j*2.39996+phase,y=(j+.5)/sprays*1.88-.9;
        const foot=form(a,y,.91),hue=tint(tone(y+.18),shade*r(.89,2.11));
        const reach=rad*r(.52,.88)*Math.sqrt(1-y*y*.53);
        const lift=sy*(y*.74+r(-.24,.25));
        branch.spray(foot.x,foot.y,foot.z,a+r(-.39,.39),lift,reach,rad*r(.26,.5),hue,rad*r(-.04,.28),r(-.95,.95));
      }
    }
    function tree(x,z,h,palette,hero) {
      const p=point(x,ground(x,z)-.06,z), drift=angle(), base=colour(0x875339);
      if(p.y<-.08)return;
      const foot=step(p,drift,h*.009,h*.12);
      const fork=step(p,drift,h*.045,h*.34);
      const top=step(p,drift-.93,h*.086,h*.76);
      limb([p,foot,fork,step(fork,drift+1.8,h*.056,h*.17),top],
        [.067,.046,.038,.029,.01].map(a=>a*h),hero?14:9,base);
      for(let i=0;i<(hero?6:4);i++) {
        const a=drift+i*2.4;
        limb([foot,step(p,a,.056*h,.042*h),step(p,a,.157*h,-.02*h)],
          [.028*h,.026*h,.004*h],4,base);
      }
      for(let i=0;i<(hero?8:6);i++) {
        const a=i*2.4+drift;
        const elevation=.47+i*(hero?.041:.051)+r(-.06,.06);
        const b=step(fork,a,h*r(.108,.16),h*(elevation-.45));
        const q=step(fork,a,h*r(.18,.295),h*(elevation-.34));
        limb([fork,b,step(q,a+2,h*.036,-h*.068),q],[.025*h,.022*h,.011*h,.003*h],hero?6:4,base);
        if(hero && i%2===0) {
          const bud=step(b,a-1.32,h*.118,h*.071);
          limb([b,step(b,a-1.04,.064*h,.028*h),bud],[.014*h,.008*h,.002*h],4,base);
          crown(bud,h*r(.09,.14),palette,false);
        }
        crown(q,h*r(.125,.185),palette,hero);
      }
      crown(step(top,0,0,h*.068),h*.203,palette,hero);
    }
    // Keep the two roof ridges and fire circle legible from the overhead view.
    for(const spec of [
      [-18.3,3,5.8,1,true],[-13.15,4.8,5.7,2,true],[-15.6,8.6,8,4],
      [-11.3,9.7,4.9,0],[.16,8,5.9,3,true],[6.3,7.8,4.25,0,true],
      [16.8,4.4,6.5,0,true],[20.2,6.7,5.1,2],[16.8,9.1,7,1],
      [-19,13,8,4],[-13,14.1,7.9,1],[-9,13.8,6.2,3],[-4.1,14,7.4,0],
      [.2,14.4,8,1],[5.8,12.8,5,2],[8,14,7.3,4],[13,14,7.9,0],
      [17.2,14.5,5.7,3],[20,12,8,4]
    ]) tree(...spec);

    // Broad leaves along the edge and clumps in the gaps between trees.
    function clear(x,z) {
      if(z<11 && ((x>-10.3 && x< -1.8) || (x>7.4 && x<14.8 && z>3.4))) return true;
      if(z<4.2 && x>9.55 && x<12.45)return true;
      if(x>.7 && x<5.4 && z<8.4)return true;
      if(Math.abs(x-3-Math.sin(z))<.84 && z>7)return true;
      if(Math.abs(z-3.6-.75*Math.sin(x))<.75 && Math.abs(x)<16)return true;
      return false;
    }
    for(let i=0;i<95;i++){
      const x=r(-20.8,21),z=r(1.65,13);
      if(clear(x,z) || clear(x-.62,z) || clear(x+.62,z))continue;
      const h=r(.25,.79);
      const pz=offPath(x,z,h);
      crown(point(x,ground(x,pz)+h*.42,pz),h,Math.floor(r(0,3)),false,true);
    }
    for (const [x,z,h] of [[-11.3,6.7,1.1],[-15.6,4,1.2],[.65,9.4,1.6],[1.94,9.8,1.2],
                           [4.6,9,1.55],[6.5,8.9,1.42],[6.8,6,.79],[15.7,5,1],[18.2,2.8,.6]]){
      for(let i=0;i<3;i++){
        const p=point(x,ground(x,z)+h*.46,z);
        crown(step(p,i*2.4,.42*h,i*.14*h),h*r(.42,.75),i===2?1:i,false,true);
      }
    }
    // Wind-swept maple at the end of the shore path. Its crown reaches
    // over the inner corner of the bay while leaving the pier clear.
    {
      const base=point(6.94,ground(6.94,3.46)-.08,3.46);
      const lower=point(7.12,1.18,3.24),fork=point(7.54,2.66,2.82);
      const upper=point(7.52,3.58,2.12),high=point(6.86,4.17,1.18);
      const wood=colour(0x7e4b2a);
      limb([base,lower,point(7.28,2,3.09),fork,upper,high],[.36,.23,.22,.17,.12,.063],12,wood);
      for(let i=0;i<6;i++){
        const a=i*2.4;
        limb([lower,step(base,a,.32,.25),step(base,a,.81,-.1)],[.136,.13,.02],6,wood);
      }
      for(let j=0;j<10;j++){
        const p=j<5?high:fork,a=j*2.38;
        const q=step(p,a,r(.92,1.97),r(.71,1.43));
        const b=step(p,a+.23,.7,.35);
        limb([p,b,step(q,a+.7,-.33,-.33),q],[.115,.083,.044,.012],8,wood);
        crown(q,r(.77,1.14),j<5?2:0,true);
        const e=step(b,a-.61,r(.67,.94),r(.35,.68));
        limb([b,e],[.052,.01],5,wood);
        crown(e,.68,2,false);
      }
    }
    branch.finish();
    grove.finish(true);

    function petals(set,p,rad,amount,c,w) {
      // Fold each blade around its midrib and lift a small pollen crown
      // above the larger blooms. The centre shares its stem's flexibility.
      const start=angle(),gold=colour(0xffb93a);
      const mid=set.v(p,gold,up,w,2.5,.012);
      const pollen=rad>.063?set.v(step(p,0,0,rad*.34),colour(0xffe28b),up,w,2.26,.45):null;
      let first,last;
      for(let i=0;i<amount;i++) {
        const a=start+tau*i/amount;
        const e=step(p,a,rad,rad*r(.22,.55));
        const face=point(-.32*Math.cos(a),.94,-.32*Math.sin(a));
        const l=set.v(step(p,a-.57,.68*rad,.26*rad),c,face,w,2.02,.58);
        const f=set.v(e,tint(c,1.46),face,w,2.5,.97);
        const b=set.v(step(p,a+.57,.68*rad,.26*rad),tint(c,.81),face,w,2.98,.58);
        const fold=set.v(step(p,a,.52*rad,.099*rad),tint(c,1.13),up,w,2.5,.52);
        set.tri(mid,l,fold);set.tri(mid,fold,b);
        set.tri(fold,l,f);set.tri(fold,f,b);
        if(pollen!==null){
          const id=set.v(step(p,a,.225*rad,.085*rad),gold,up,w,2.26,.45);
          if(i)set.tri(last,pollen,id);else first=id;
          last=id;
        }
      }
      if(pollen!==null)set.tri(last,pollen,first);
    }
    // Slide clumps off the two crossings without rerolling the planting.
    function offPath(x,z,radius) {
      const path=x>=-4-radius&&x<=1+radius?2.15:x>=6.4-radius&&x<=11.2+radius?1.92:null;
      if(path===null||Math.abs(z-path)>.46+radius)return z;
      return path+.46+radius+(z-path+.46+radius)*.24;
    }
    function tuft(x,z,h,flower,reed=false) {
      if(reed){if(x>-.98&&x<.85)z=Math.min(z,1.266);}
      else z=offPath(x,z,h*.58+.09);
      const p=point(x,ground(x,z)-.025,z);
      const blades=reed?13:8, spread=reed?.08:.055;
      const c=colour(reed?0x649338:0x78a746);
      c.multiplyScalar(.83+.16*Math.sin(x*3.9+z*2.2)+.13*Math.cos(17*x+z*4));
      const base=colour(0x254629);
      for(let i=0;i<blades;i++) {
        const a=angle(),q=step(p,a,random()*spread),f=h*r(.39,1.1);
        const u=step(q,a,f*(reed?.23:.53),f);
        const n=point(.76*Math.cos(a),.65,.76*Math.sin(a));
        const e=step(q,a,f*.06,f*.65);
        const left=grass.v(step(e,a+1.57,.021),c,n,f*.048,.02,.61);
        const right=grass.v(step(e,a-1.57,.021),tint(c,.78),n,f*.048,.98,.61);
        grass.tri(grass.v(q,base,n,0,.5,.01),left,right);
        grass.tri(left,right,grass.v(u,tint(c,r(.74,1.52)),n,f*.107,.5,.98));
      }
      const tip=step(p,angle(),.07,h*1.1);
      if(flower || reed) {
        const c=colour(0x6e9a3a);
        const a=grass.v(step(tip,0,-.009),c,up,.11*h), b=grass.v(step(tip,0,.009),c,up,.11*h);
        grass.tri(grass.v(p,c,up),a,b);
        if(reed) {
          // Rounded cinnamon seed heads with a sunlit tuft. Unlike flat
          // billboards these stay visible when the player turns the boat.
          let prev;
          for(const [y,radius,hue] of [[0,.011,0x552c1f],[.025,.028,0x844021],
              [.147,.026,0xa04a21],[.171,.014,0xc17c36],[.213,.002,0xffcf7d]]){
            const ring=[],center=step(tip,x,y*.12,y);
            for(let i=0;i<6;i++){
              const a=i*tau/6;
              const n=point(Math.cos(a),y>.15?.67:.1,Math.sin(a)).normalize();
              ring.push(grass.v(step(center,a,radius),colour(hue),n,(.11+y*.1)*h,.22,y*4.5));
            }
            if(prev)for(let i=0;i<6;i++){
              const j=(i+1)%6;
              grass.tri(prev[i],ring[i],ring[j]);grass.tri(prev[i],ring[j],prev[j]);
            }
            prev=ring;
          }
        } else petals(grass,tip,r(.052,.096),5,flower,h*.11);
      }
    }
    const colors=[0xffc22e,0xf4ebd1,0xe86668,0xb192ff].map(colour);
    for(let i=0;i<135;i++){
      const px=r(-20,21),pz=r(1.3,10.5),flower=colors[i%4];
      for(let j=0;j<10;j++){
        const x=px+r(-.78,.78),z=pz+r(-.46,.46);
        if(!clear(x,z) && ground(x,z)>.06)tuft(x,z,r(.14,.43),random()<.21?flower:null);
      }
    }
    // Small banks of flowers between the rocks, just above the waterline.
    for(const [cx,cz,type] of [[-11.6,2.05,1],[-12.4,2.2,3],[-13.1,2.8,0],[-1.3,1.92,2],
                             [-.5,1.96,1],[.3,1.78,0],[5.62,2.3,1],[6.1,2.08,2],
                             [7.1,2.15,0],[8.4,2.65,3],[13.6,1.97,1],[15.2,2.1,2]]){
      for(let i=0;i<15;i++){
        const x=cx+r(-.51,.51),z=cz+r(-.37,.37);
        if(clear(x,z) || ground(x,z)<.13)continue;
        tuft(x,z,r(.24,.64),i%3?colors[type]:null);
      }
    }
    for(let i=0;i<230;i++){
      const x=r(-21,22),z=r(.08,2.1),y=ground(x,z);
      if((x< -10.6 || x>14 || (x>-.98 && x<.85)) && y>-.47 && y<.24)
        tuft(x,z,r(.66,1.24),null,true);
    }
    // Low mounds of hydrangeas. Dozens of small florets follow each dome.
    for(const [x,z] of [[.03,4.31],[-.87,3.8],[-1.28,3.24],[6.33,3.26],[7.03,3.82],[-11.6,3.21],[-13.6,1.66]]){
      for(let j=0;j<11;j++){
        const px=x+r(-.53,.53),pz=z+r(-.23,.23),h=r(.38,.76);
        tuft(px,pz,h*.95,null);
        const cap=point(px,ground(px,pz)+h,pz);
        const color=colour([0xb799ef,0x6654c7,0xeae1ff,0xc276af][j%4]);
        for(let k=0;k<23;k++){
          const v=k/23,q=step(cap,k*2.4,.155*Math.sqrt(1-v*v),v*.16);
          petals(grass,q,.043,4,tint(color,.68+.53*v),.027);
        }
      }
    }
    grass.finish(false);

    // A notch and slightly cupped rim keep the pads readable from above.
    const pads=[];
    for(const [x,z,reach] of [[-12.5,-1.8,2.24],[-16,-4.6,3],[-18.6,-.25,1.8],[-10.4,-6.2,1.4]]){
      for(let j=0;j<80;j++) {
        const q=step(point(x,r(.029,.052),z),angle(),Math.sqrt(random())*reach);
        const rad=r(.105,.343),h=ground(q.x,q.z);
        if(h>-.084 || h< -2.5 || pads.some(p=>p.point.distanceTo(q)<(p.rad+rad)*.91))continue;
        pads.push({point:q,rad});
        const a=angle(),c=colour([0x719c31,0x8fba4c,0x388950][j%3]);
        const center=pond.v(q,tint(c,.59),up,0,.5,.5);
        let prev;
        for(let i=0;i<=14;i++) {
          const u=a+i*(tau-.47)/14;
          const idx=pond.v(step(q,u,rad*r(.89,1.06),r(.003,.033)),tint(c,i%2?.9:1.22),up,0,
            .5+.49*Math.cos(u),.5+.49*Math.sin(u));
          if(i) pond.tri(center,idx,prev);
          prev=idx;
        }
        if(rad>.25 && random()<.45){
          const bud=step(q,a+2,.06,.032);
          petals(pond,bud,.176,10,colour(0xde518b),0);
          petals(pond,step(bud,0,0,.022),.116,8,colour(0xffb4bd),0);
          petals(pond,step(bud,0,0,.052),.056,7,colour(0xffcb46),0);
        }
      }
    }
    pond.finish(false);
    return time=>{clock.value=time;};
  };
})();
