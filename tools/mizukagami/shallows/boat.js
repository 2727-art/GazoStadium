// 木製ボート。船体の原点は水面、船首は -Z。長さと水面からの高さはメートル。
(() => {
  'use strict';
  const T = window.THREE;
  const { PI, sin, cos, sqrt, abs, min, max } = Math;
  const TAU = 2 * PI, sides = [-1, 1];
  const vec = (x, y, z) => new T.Vector3(x, y, z);
  const up = vec(0, 1, 0);
  const clamp = n => min(1, max(0, n));

  window.createSkiff = function createSkiff(kit, moored = false) {
    const root = new T.Group();
    root.name = moored ? '店先の舟' : '木製ボート';
    function group(parent, x = 0, y = 0, z = 0) {
      const part = new T.Group();
      part.position.set(x, y, z);
      parent.add(part);
      return part;
    }
    const hull = group(root);
    hull.name='船殻と甲板';
    const material = (color, metalness = 0, roughness = .8) =>
      new T.MeshStandardMaterial({ color, metalness, roughness });
    const cedar = kit.wood(0xad5727), oak = kit.wood(0xd28a46), rail = kit.wood(0xe8a861);
    const walnut = kit.wood(0x653524), pale = kit.wood(0xc6803f);
    const dark = material(0x3d2822), brass = material(0xf3b65e, .32, .38);
    const bronze = material(0xb06533, .36, .47), iron = material(0x34434a, .31, .42);
    const cord = material(0xc89053), cordLight = material(0xe8bb7a);
    const trim = material(moored ? 0x8c3d2a : 0x166767);
    function mesh(parent, geometry, mat, x = 0, y = 0, z = 0) {
      const o = new T.Mesh(geometry, mat);
      o.position.set(x, y, z);
      o.castShadow = o.receiveShadow = true;
      parent.add(o);
      return o;
    }
    const box = (g, m, x, y, z, dx, dy, dz) =>
      mesh(g, new T.BoxGeometry(dx, dy, dz), m, x, y, z);
    function ball(g, m, x, y, z, dx, dy = dx, dz = dx, n = 10) {
      const geometry = new T.SphereGeometry(1, n, max(4, n >> 1));
      return mesh(g, geometry.scale(dx, dy, dz), m, x, y, z);
    }
    // A different cut through the timber on every stave. Use a private
    // sequence here so the rest of the village keeps its original grain.
    const saw = kit.rng(moored ? 4440 : 1319);
    function cyl(g, m, x, y, z, top, bottom, h, n = 12) {
      const shape=new T.CylinderGeometry(top, bottom, h, n);
      if(!m.map)return mesh(g,shape,m,x,y,z);
      // Keep the grain axial even for a narrow, tapered oar shaft. An
      // unscaled cylinder would receive box-projected UVs in kit.batch.
      const geo=new T.BufferGeometry().copy(shape);
      const {uv,position,normal}=geo.attributes,u=saw(),v=saw();
      for(let i=0;i<uv.count;i++){
        const rim=abs(normal.getY(i))<.95;
        uv.setXY(i,u+.68*(rim?position.getY(i):position.getX(i)),
          v+1.95*(rim?uv.getX(i)*PI*(top+bottom):position.getZ(i)));
      }
      return mesh(g,geo,m,x,y,z);
    }
    function between(g, m, a, b, r, rt = r, n = 8) {
      const axis = b.clone().sub(a);
      const o = cyl(g, m, 0, 0, 0, rt, r, axis.length(), n);
      o.position.lerpVectors(a, b, .5);
      o.quaternion.setFromUnitVectors(up, axis.normalize());
      return o;
    }
    function loop(g, m, x, y, z, r, width, n = 20) {
      const o = mesh(g, new T.TorusGeometry(r, width, 5, n), m, x, y, z);
      o.rotation.x = PI / 2;
      return o;
    }
    function line(g, m, points, radius, n, slices = 5) {
      const curve = new T.CatmullRomCurve3(points);
      return mesh(g, new T.TubeGeometry(curve, n, radius, slices, false), m);
    }
    function screw(g,x,y,z,r,angle) {
      // Recess, turned brass head and dark driver's slot.
      cyl(g,iron,x,y,z,r*1.31,r*1.47,.0028,12);
      cyl(g,brass,x,y+.0019,z,r*.87,r*1.13,.0031,12);
      box(g,iron,x,y+.00353,z,r*1.42,.00045,r*.236).rotation.y=angle;
    }

    // Sweep closed sections along the hull. Each face gets a separate UV strip
    // so the grain follows the bend, but the seams between planks stay sharp.
    function plank(g, mat, rings) {
      const pos = [], uv = [], indices = [], count = rings[0].length;
      const u0=saw(),v0=saw();
      let area = 0;
      for (let j = 0; j < count; j++) {
        const p = rings[0][j], q = rings[0][(j + 1) % count];
        area += p.x * q.y - q.x * p.y;
      }
      // Adjacent painted sections share a boundary ring. Keep its original
      // orientation intact on the mirrored blade.
      if (area < 0) rings=rings.map(r=>r.slice().reverse());
      for (let j = 0; j < count; j++) {
        let run = 0;
        for (let i = 0; i < rings.length; i++) {
          const p = rings[i][j], q = rings[i][(j + 1) % count], k = pos.length / 3;
          if (i) {
            run += p.distanceTo(rings[i - 1][j]);
            indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
          }
          pos.push(p.x, p.y, p.z, q.x, q.y, q.z);
          const u=u0+run*.64,v=v0+j*.07;
          uv.push(u,v,u,v+p.distanceTo(q)*2);
        }
      }
      for (const ring of [rings[0].slice().reverse(), rings[rings.length - 1]]) {
        const k = pos.length / 3;
        for (const p of ring) { pos.push(p.x, p.y, p.z); uv.push(p.x, p.y); }
        for (let j = 2; j < count; j++) indices.push(k, k + j - 1, k + j);
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return mesh(g, geo, mat);
    }

    const bow = -1.463, length = 2.91;
    const width = u => .013 + .641 * sin(2.65 * u) ** .69;
    const sheer = u => .356 + .175 * (1 - u) ** 3.7 + .102 * u ** 4;
    function section(s, u, v, offset = 0) {
      const x = width(u) * (.32 + .68 * (1 - (1 - v) ** 1.7));
      const y = -.23 + (sheer(u) + .23) * v;
      const z = bow + length * u + (.37 - .52 * u) * (1 - v);
      return vec(s * (x + offset), y, z);
    }
    const slices=moored?22:35;
    const stations = Array.from({length:slices+1}, (_, i) => (i/slices)**1.22);
    // Solve for the curved inside face at deck level so transverse seats and
    // their supports end inside the planking even where the bow quickly narrows.
    function inside(z,y) {
      let u = clamp((z-bow)/length), v;
      for(let i=0;i<5;++i) {
        v=clamp((y+.23)/(sheer(u)+.23));
        u=clamp((z-bow-.37*(1-v))/(length-.52*(1-v)));
      }
      return max(.015,section(1,u,v,-.021).x);
    }
    function eased(w,h,b) {
      return [[-w+b,-h],[w-b,-h],[w,-h+b],[w,h-b],[w-b,h],[-w+b,h],[-w,h-b],[-w,-h+b]];
    }
    function board(mat, z, depth, y, h, maxWidth) {
      const edge=eased(depth/2,h/2,.0045);
      const b=plank(hull,mat,sides.map(s=>edge.map(([a,b])=>
        vec(a,b,s*min(maxWidth,inside(z-a,y+b))))));
      b.position.set(0,y,z);
      b.rotation.y=PI*.5;
    }
    const at = (s, u, x, y) => vec(s * (width(u) + x), sheer(u) + y, bow + length * u);
    const rimRun = (s, mat, profile) => plank(hull, mat,
      stations.map(u => profile.map(([x, y]) => at(s, u, x, y))));
    for (const s of sides) {
      const bands = [0, .24, .425, .62, .806, 1];
      for (let i = 0; i < bands.length - 1; ++i) {
        const a = bands[i], b = bands[i + 1];
        plank(hull, [walnut, cedar, pale, oak, cedar][i], stations.map(u => [
          section(s, u, a, -.026), section(s, u, a, .014),
          section(s, u, b - .011, .003), section(s, u, b, -.004), section(s, u, b, -.026)
        ]));
      }
      rimRun(s, trim, [[-.008, -.086], [.023, -.085], [.025, -.01], [-.008, -.01]]);
      rimRun(s, brass, [[.021, -.082], [.027, -.082], [.028, -.073], [.021, -.073]]);
      // Narrow brass inlay between the varnished gunwale and its inner edge.
      rimRun(s, brass, [[-.032,.029],[-.025,.029],[-.025,.031],[-.032,.031]]);
      rimRun(s, rail, [[-.044, -.012], [.036, -.012], [.038, .022], [.031, .03], [-.035, .03], [-.044, .023]]);
      rimRun(s, walnut, [[-.027, -.019], [-.044, -.019], [-.045, -.056], [-.027, -.056]]);
      // Ribs and copper nail heads.
      for (const u of [.125, .265, .395, .544, .715, .852, .96]) {
        const p = at(s, u, 0, .032);
        screw(hull,p.x,p.y-.001,p.z,.011,10.78*u*s);
        const end = section(s, u, .963, -.037);
        between(hull, walnut, section(s, u, .465, -.034), section(s, u, .7, -.037), .027);
        between(hull, pale, section(s, u, .7, -.037), end, .027);
        const tangent=s*Math.atan2(width(u+.001)-width(u-.001),length*.002);
        const strap=group(hull,p.x,p.y-.051,p.z);
        strap.rotation.y=tangent;
        box(strap,iron,0,0,0,.098,.038,.051);
        for(const k of sides) {
          box(strap,bronze,k*.049,-.012,0,.005,.055,.044);
          ball(strap,brass,k*.053,-.02,0,.005,.009,.009,8);
        }
      }
    }
    // Keel, stem, transom and raised floor keep the water outside the visible cockpit.
    plank(hull,walnut,stations.map(u => {
      const a=section(1,u,0), b=section(-1,u,0);
      return [a,b,b.clone().setY(-.206),a.clone().setY(-.206)];
    }));
    between(hull, walnut, vec(0, -.24, -1.07), vec(0, .54, -1.465), .041, .035);
    const rear = width(1);
    plank(hull, cedar, [1 - .014, 1].map(u => [
      ...[.02,.35,.65,1].map(v => section(1, u, v)),
      ...[1,.65,.35,.02].map(v => section(-1, u, v))
    ]));
    box(hull, rail, 0, sheer(1)+.01, 1.441, 2*rear+.056, .042, .076);
    plank(hull, walnut, stations.map(u => {
      const v = .323 / (sheer(u) + .23);
      const a = section(1, u, v), b = section(-1, u, v);
      return [a.clone().setY(.073), a, b, b.clone().setY(.073)];
    }));
    for (let i = -3; i <= 3; ++i) {
      const x = i * .129;
      const z0 = -1.16 + .27 * abs(i), z1 = 1.36 - max(0, abs(i) - 2) * .36;
      const edge=eased(.0625,.0125,.003);
      plank(hull,i%2?oak:pale,[z0,z1].map(z=>edge.map(([a,b])=>vec(x+a,.103+b,z))));
      for(const z of [z0+.05,z1-.05])cyl(hull,bronze,x,.1154,z,.008,.009,.0024,10);
    }
    function bench(z, depth, height, w) {
      for (const s of sides) {
        const foot=min(w*.73, inside(z-depth*.5,.105)-.042);
        box(hull, walnut, s*foot, (height+.077)/2, z, .059, height-.10, depth-.046);
        const dz = z + s * (depth/4 + .001);
        board(s===1 ? rail : oak, dz, depth/2-.003, height-.021, .042, w);
        for (const a of sides) screw(hull,a*(min(w,inside(dz,height))-.041),height+.0005,dz,.009,9.1*dz*a);
      }
    }
    bench(-.82, .37, .355, .393);
    bench(.25, .279, .346, .61);
    bench(1.207, .26, .35, .439);
    // Planked foredeck, bridle and bow ring.
    for (let i = 0; i < 5; ++i) {
      const z = -1.39 + i * .085;
      const u = (z - bow) / length;
      board(i%2 ? pale : cedar, z, .084, sheer(u)-.052, .05, width(u));
      if(i)for(const s of sides)screw(hull,s*(width(u)-.082),sheer(u)-.027,z,.008,i*.72*s);
    }
    between(hull, brass, vec(0,.465,-1.445), vec(0,.544,-1.468), .042,.041);
    loop(hull, bronze, 0,.576,-1.462,.046,.011,36).rotation.x=0;
    loop(hull, brass, 0,.576,-1.452,.046,.0024,36).rotation.x=0;
    for(const [y,r] of [[.496,.041],[.519,.043],[.532,.044]])
      loop(hull,bronze,0,y,-1.445-.29*(y-.465),r,.004,24).rotation.x+=.28;
    // Through-bolted cleat with flared horns and a low bronze foot.
    const cleatHeight=sheer((-1.135-bow)/length)-.027;
    box(hull,bronze,0,cleatHeight+.003,-1.145,.125,.008,.065);
    for(const s of sides){
      screw(hull,.045*s,cleatHeight+.007,-1.145,.01,.84*s);
      between(hull,brass,vec(.076*s,.486,-1.145),vec(.107*s,.495,-1.145),.015,.01,12);
      ball(hull,bronze,.108*s,.495,-1.145,.011);
    }
    box(hull, iron, 0, .454, -1.145, .036,.054,.037);
    box(hull, brass, 0,.486,-1.145,.16,.022,.031);
    for (const s of sides) {
      box(hull, iron, s*.363, .489, 1.42, .083,.017,.112);
      cyl(hull, brass, s*.363,.515,1.42,.029,.016,.04,8);
    }
    // Hand-laid hawser and a wicker creel on the starboard side aft.
    const coil = [];
    for (let i=0;i<=65;i++) {
      const a=i*.38, r=.023+i*.00112;
      coil.push(vec(.025+cos(a)*r, .368, -.78+sin(a)*r));
    }
    coil.push(vec(.136,.38,-.85),vec(.088,.46,-1.074),vec(-.037,.47,-1.136),vec(-.115,.442,-1.08));
    if (moored)line(hull,cord,coil,.0085,157);
    else {
      // Three laid strands around a soft core, on a parallel-transport
      // frame. The twist follows the turn where the loop crosses the cleat.
      const rope=group(root);
      rope.name='舫い綱';
      const core = new T.CatmullRomCurve3(coil);
      const steps=330,frames=core.computeFrenetFrames(steps,false);
      const path=core.getSpacedPoints(steps);
      for(let j=0;j<3;j++){
        const strand=path.map((v,i)=>{
          const a=TAU*(i/7.25+j/3);
          return v.clone().addScaledVector(frames.normals[i],.0053*cos(a))
            .addScaledVector(frames.binormals[i],.0053*sin(a));
        });
        line(rope,j===0?cordLight:cord,strand,.0051,steps,5);
      }
      kit.batch(rope);
      for(const part of rope.children)lakeCraft.coat(part.material,'rope');
    }
    const creel = group(hull,.26,.12,.811);
    creel.scale.z=.754;
    cyl(creel, dark, 0,.135,0,.173,.149,.258,14);
    for(let i=0;i<12;++i) {
      const y=.012+.023*i, w=.155+.035*sin(i*.231);
      cyl(creel, i%2 ? cord : pale, 0,y,0,w,w-.003,.02,14);
    }
    for(let i=0;i<14;++i) {
      const a=i*TAU/14, p=(r,h) => vec(r*cos(a),h,r*sin(a));
      line(creel, rail,[p(.152,.005),p(.189,.151),p(.17,.285)],.005,5,4);
    }
    loop(creel, walnut,0,.277,0,.174,.014);
    cyl(creel, cedar,0,.281,0,.159,.171,.02,16);
    loop(creel, cordLight,0,.295,0,.137,.007);
    loop(creel, cord,0,.302,0,.043,.008,12).rotation.x=0;

    // A turned oil reservoir, perforated cap and protective cage. Keep the
    // burner and hand-blown chimney separate so the flame can dance inside.
    const lantern = group(root,.263,.356,-.87);
    const aged=material(0x825130,.61,.37),burnished=material(0xe6a653,.61,.31);
    const blackened=material(0x342c26,.58,.42),vent=material(0x161621,.58,.46);
    const lathe=(pts,n=32)=>new T.LatheGeometry(pts.map(p=>new T.Vector2(...p)),n);
    const spin=(mat,pts)=>mesh(lantern,lathe(pts),mat);
    spin(blackened,[[0,0],[.085,0],[.092,.006],[.092,.014],[.085,.018],[.085,.022],[.082,.026],[0,.026]]);
    spin(aged,[[.082,.019],[.084,.026],[.081,.032],[.075,.04],[.056,.049],[.052,.053],[0,.053]]);
    spin(blackened,[[.053,.05],[.067,.054],[.071,.061],[.071,.064],[.046,.066],[.025,.072],[.024,.077],[0,.077]]);
    spin(burnished,[[.021,.077],[.025,.081],[.024,.084],[.016,.089],[.013,.091],[0,.091]]);
    cyl(lantern,vent,0,.093,0,.006,.006,.01);
    spin(aged,[[0,.211],[.082,.211],[.083,.216],[.075,.22],[.067,.224],[.052,.241],[.038,.25],[0,.25]]);
    spin(blackened,[[.04,.248],[.04,.253],[.035,.257],[.035,.274],[.043,.276],[.045,.28],[.039,.283],[.029,.289],[.018,.293],[0,.293]]);
    for(const [r,y,w] of [[.091,.011,.002],[.085,.022,.0017],[.069,.056,.002],[.071,.063,.0024],
      [.025,.081,.0012],[.074,.135,.0015],[.07,.209,.002],[.083,.214,.0026],[.06,.232,.0013],
      [.04,.251,.0025],[.044,.28,.002],[.024,.291,.0013]])loop(lantern,burnished,0,y,0,r,w,28);
    for(let i=0;i<16;i++){
      const a=TAU*(i+.2)/16;
      const pos=(r,y)=>vec(r*sin(a),y,r*cos(a));
      const slit=ball(lantern,vent,0,0,0,.0037,.008,.0014,6);
      slit.position.copy(pos(.035,.265));slit.rotation.y=a;
      for(const [r,y] of [[.08,.034],[.067,.224]])ball(lantern,burnished,0,0,0,.0026,.0026,.0026,6).position.copy(pos(r,y));
      if(i%2===0){
        line(lantern,blackened,[pos(.059,.052),pos(.071,.078),pos(.074,.148),pos(.068,.195),pos(.062,.213)],.0024,9);
        ball(lantern,burnished,0,0,0,.0036).position.copy(pos(.074,.135));
      }
    }
    for(const s of sides){
      cyl(lantern,burnished,s*.029,.294,0,.007,.009,.014);
      ball(lantern,blackened,s*.029,.302,0,.008);
    }
    const hook=[];
    for(let i=0;i<18;i++){
      const a=-.82+i*(PI+1.64)/17;
      hook.push(vec(.041*cos(a),.333+.045*sin(a),.003*cos(a)));
    }
    line(lantern,blackened,hook,.0046,32,8);
    kit.batch(lantern);
    // Warm reflections underneath the hood, worn metal and silver rain beads.
    for(const part of lantern.children){
      part.material.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 vLamp;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp=position;');
        shader.fragmentShader='varying vec3 vLamp;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          float d=abs(vLamp.y-.138);
          float patina=fract(sin(dot(floor(vLamp*640.),vec3(35.5,8.1,44.4)))*1951.);
          float e=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),2.);
          vec3 col=diffuseColor.rgb;
          outgoingLight*=.42+.38*patina;
          outgoingLight+=e*(.038+col*.52)*vec3(.84,.83,.89);
          outgoingLight+=vec3(1.,.42,.085)*(.45+patina*.59)*
            (col.r*.51+.17)*(1.-smoothstep(.065,.11,d));
          #include <opaque_fragment>
        `);
      };
    }
    const ember = new T.MeshBasicMaterial({vertexColors:true});
    const tongue=lathe([[0,0],[.012,.006],[.015,.023],[.014,.035],[.008,.052],[.005,.064],[0,.087]],13);
    const pts=tongue.attributes.position,tones=[];
    for(let i=0;i<pts.count;i++){
      const y=pts.getY(i)/.087;
      pts.setX(i,pts.getX(i)+y*y*.012-.004*sin(6*y));
      tones.push(4.8,2.9-2.66*y,.19+.88*(1-y)**3);
    }
    tongue.setAttribute('color',new T.Float32BufferAttribute(tones,3));
    const flame=mesh(lantern,tongue,ember,0,.095,0);
    flame.castShadow=flame.receiveShadow=false;

    const glassMat=new T.MeshStandardMaterial({color:0xffcc76,roughness:.21,metalness:.11,transparent:true,opacity:.28,depthWrite:false,emissive:0xff7b15,emissiveIntensity:.55});
    const glass=mesh(lantern,lathe([[.049,.064],[.055,.073],[.063,.098],[.063,.116],[.058,.147],[.049,.178],[.049,.208],[.055,.211]]),glassMat);
    glass.castShadow=glass.receiveShadow=false;
    glassMat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec2 vBead;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBead=uv;');
      shader.fragmentShader='varying vec2 vBead;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
        vec2 grid=vBead*vec2(43.,16.);
        vec2 f=fract(grid);
        vec2 id=floor(grid);
        float v=fract(sin(dot(id,vec2(143.1,77.5)))*2287.);
        vec2 drop=f-.25-.5*vec2(v,fract(v*3.17));
        float bead=(1.-smoothstep(.095,.145,length(drop)))*smoothstep(.05,.44,v);
        float glint=(1.-smoothstep(.025,.085,length(drop+vec2(.035,.054))))*bead;
        outgoingLight+=vec3(1.,.91,.71)*(edge*.88+glint*1.6);
        diffuseColor.a=.27+.49*edge+bead*.36;
        #include <opaque_fragment>
      `);
    };
    const halo=kit.glow(0xff9225,.45,.55);
    halo.position.set(.263,.497,-.87);root.add(halo);
    const lamp = moored ? null : new T.PointLight(0xffa04e,.5,1.84,1.59);
    if (lamp) { lamp.position.set(.178,.675,-.655);root.add(lamp); }
    const blades = [];
    let drive = null;
    if (!moored) drive = makeRowingRig();
    kit.batch(hull);
    lakeCraft.finish(hull,'boat');
    function update(t,speed,turn,night,hidden,tuck = 0,rod = null) {
      const fire = 1+.047*sin(11*t)+.036*sin(7.71*t);
      flame.scale.y=.93+.095*sin(t*7.17)+.047*sin(t*11.23);
      flame.rotation.z=.16*sin(t*5.83)+.066*cos(t*9.19);
      glassMat.emissiveIntensity=(.44+night*.53)*fire;
      halo.material.opacity=(.34+night*.54)*fire;
      if (lamp) lamp.intensity=(.044+night*.491)*fire;
      if (drive) drive(t,speed,turn,hidden,clamp(tuck),rod);
    }
    return {root,update,blades};

    function makeRowingRig() {
      const rower=group(root,0,.344,.25);
      const upper=group(rower,0,.09,0);
      // The landing and rowing rigs share the same portrait and garments.
      const outfit=createAnglerCoat(kit),head=createAnglerHead(kit);
      upper.add(outfit.root,head.root);
      head.root.position.set(0,.652,-.018);
      const legs=group(rower),shoes=group(rower);
      const teal=material(0x1c696e),sea=material(0x36918c);
      const trousers=material(0x303950),boots=material(0x653726),sole=material(0x35201f);
      const skin=material(0xffbf89),seam=material(0xb97942);
      for(const s of sides){
        between(legs,trousers,vec(.113*s,.103,0),vec(.136*s,.082,-.328),.092,.08,16);
        ball(legs,trousers,s*.136,.082,-.324,.082,.081,.079,16);
        between(shoes,boots,vec(.136*s,.081,-.32),vec(.142*s,-.169,-.36),.074,.052,16);
        ball(shoes,boots,s*.142,-.159,-.405,.074,.06,.126,16);
        ball(shoes,sole,s*.142,-.199,-.406,.077,.028,.13,16);
        for(const [y,h,r,m] of [[.008,.039,.078,boots],[.02,.006,.08,seam],[-.121,.025,.065,sole]]){
          cyl(shoes,m,s*.14,y,-.334+y*.16,r,r+.002,h,18).rotation.x=.16;
        }
        box(shoes,brass,s*.195,-.122,-.384,.017,.028,.035).rotation.x=.16;
      }
      kit.batch(legs);kit.batch(shoes);
      lakeTailor.finish(legs,'cloth');lakeTailor.finish(shoes,'leather');
      const arms=group(root), rigs=[];
      for (const s of sides) {
        const anchor=vec(.65*s,.467,-.029);
        const socket=group(hull,anchor.x,anchor.y,anchor.z);
        cyl(socket,iron,0,-.057,0,.023,.026,.066,16);
        cyl(socket,brass,0,-.071,0,.039,.048,.019,16);
        loop(socket,bronze,0,-.064,0,.034,.004,18);
        for(const d of sides) screw(socket,0,-.06,d*.035,.006,.93*d);
        const shaft=group(root,anchor.x,anchor.y,anchor.z);
        shaft.name=s<0?'左舷のオール':'右舷のオール';
        const pole=group(shaft);
        const tip=vec(1.235*s,0,0);
        const stick=(u,v,r,rv,m) => between(pole,m,vec(u*s,0,0),vec(v*s,0,0),r,rv,18);
        stick(-.365,.897,.026,.019,rail);
        stick(-.524,-.36,.025,.027,walnut);
        stick(-.376,-.357,.028,.029,bronze);
        stick(-.531,-.517,.0285,.029,brass);
        ball(pole,walnut,-.528*s,0,0,.014,.025,.025,18);
        // Leather collar turns inside the bronze lock. Its two flanges
        // carry the rubbing load and keep the loom from slipping sideways.
        stick(-.117,.141,.029,.029,dark);
        for(const x of [-.116,-.086,-.07,.076,.127])stick(x,x+.008,.03,.03,bronze);
        stick(-.045,.054,.037,.037,iron);
        for(const x of [-.057,.049])stick(x,x+.013,.039,.04,brass);
        loop(pole,bronze,0,0,0,.038,.007,24).rotation.y=PI*.5;
        stick(.729,.808,.023,.024,trim);
        for(const x of [.732,.753,.793])stick(x,x+.006,.024,.025,brass);
        // A crowned paddle with a thin edge and a slightly cupped face.
        // The painted stripes and the copper shoe follow the same section.
        const blade=group(pole);
        blade.rotation.y=PI*s/2;
        const profile=(z,w,b)=>[
          [-.002,-w],[.002,-w],[.007,-w*.85],[b,0],[.007,w*.85],[.002,w],
          [-.002,w],[-.007,w*.85],[-b*.65,0],[-.007,-w*.85]
        ].map(([x,y])=>vec(s*x,y,z));
        const sections=[
          [.782,.022,.02],[.832,.039,.019],[.89,.059,.017],[.96,.071,.015],
          [1.09,.08,.012],[1.105,.081,.012],[1.119,.081,.012],[1.165,.08,.011],
          [1.176,.079,.011],[1.203,.077,.011],[1.217,.072,.011],[1.23,.061,.01],[1.235,.048,.009]
        ].map(p=>profile(...p));
        for(const [mat,a,b] of [[pale,0,4],[trim,4,5],[rail,5,6],[trim,6,7],
           [brass,7,8],[oak,8,10],[bronze,10,12]])plank(blade,mat,sections.slice(a,b+1));
        stick(.802,1.077,.023,.009,oak);
        for(const side of sides){
          for(const y of [-.05,0,.05]){
            ball(blade,brass,.009*side,y,1.225,.0035,.005,.005,8);
          }
          box(blade,brass,.011*side,0,1.142,.004,.033,.033).rotation.x=.785;
        }
        kit.batch(pole);
        lakeCraft.finish(pole,'boat');
        const arm=group(arms);
        const sleeve=group(arm), fore=group(arm);
        cyl(sleeve,teal,0,0,0,.079,.091,1,10);
        cyl(sleeve,sea,0,.373,0,.082,.083,.116,10);
        cyl(sleeve,seam,0,.317,0,.083,.082,.014,16);
        cyl(sleeve,sea,0,-.337,0,.09,.092,.075,16);
        kit.batch(sleeve);lakeTailor.finish(sleeve,'cloth');
        cyl(fore,boots,0,0,0,.048,.072,1,10);
        cyl(fore,brass,0,.375,0,.055,.056,.081,10);
        for(const y of [-.39,-.32,.28])cyl(fore,seam,0,y,0,.063-y*.025,.064-y*.025,.015,16);
        kit.batch(fore);lakeTailor.finish(fore,'leather');
        const elbow=ball(arm,teal,0,0,0,.082);
        const hand=group(arm);
        hand.name=s<0?'左手':'右手';
        ball(hand,skin,0,.023,.003,.059,.035,.048,12);
        for(let i=0;i<4;i++)
          ball(hand,skin,(i-1.5)*.023*s,.002,-.025,.014,.032,.014,8);
        ball(hand,skin,-.042*s,-.013,.023,.026,.022,.026,10);
        kit.batch(hand);lakeTailor.finish(hand,'skin');
        const current=vec(0,0,0);
        blades.push(current);
        rigs.push({s,shaft,pole,tip,current,hand,sleeve,fore,elbow,anchor,thrust:0});
      }
      let last=0, phase=0, stow=0;
      const ease=x=>{ x=clamp(x);return x*x*(3-2*x); };
      const axis=vec(), shoulder=vec(), bend=vec();
      const bicep=.315,forearm=.324;
      const neutral=new T.Quaternion();
      function posePart(part,from,to) {
        part.position.lerpVectors(from,to,.5);
        axis.subVectors(to,from);
        part.scale.y=axis.length();
        part.quaternion.setFromUnitVectors(up,axis.normalize());
      }
      const inverseGrip=new T.Quaternion();
      return (t,speed,turn,hidden,tuck,rod) => {
        rower.visible=arms.visible=!hidden;
        const dt=clamp((t-last)*10)*.1;
        // Fold quickly on approach, reach out again more slowly in open
        // water. Camera bookmarks can place us alongside a dock in one tick.
        if(!last||t-last>.33)stow=tuck;
        else stow+=(tuck-stow)*(1-Math.exp(-(stow<tuck?21:10)*dt));
        last=t;
        // Keep both palms on the grips through extraction. Release them
        // only when the oars are safely clear and fold against the rails.
        const spread=1-ease(stow),release=ease((stow-.24)/.32);
        const thrust=Math.tanh(1.21*speed);
        let effort=0;
        for(const rig of rigs){
          // The inner oar checks the turn. At zero speed the two oars
          // scull in opposite directions instead of pulling straight ahead.
          const goal=max(-1,min(1,thrust-rig.s*turn*.59));
          rig.thrust+=(goal-rig.thrust)*(1-Math.exp(-8.5*dt));
          effort=max(effort,abs(rig.thrust));
        }
        // A single continuous clock keeps both blades in time even when
        // reversing. The wrists feather only after the blades clear water.
        phase=(phase+dt*(.579+.115*abs(speed)+.053*abs(turn))*ease(effort*3.4))%1;
        const sweep=1-2*(ease((phase-.006)/.499)-ease((phase-.516)/.467));
        const immersion=ease(phase/.103)*(1-ease((phase-.393)/.128));
        const feather=ease((phase-.48)/.154)*(1-ease((phase-.828)/.17));
        const mean=(rigs[0].thrust+rigs[1].thrust)*.5;
        const twist=(rigs[0].thrust-rigs[1].thrust)*.5;
        upper.rotation.set(-.076+.156*mean*sweep*spread+.012*sin(t*2.33),
          .215*sweep*twist*spread,-.037*twist*immersion*spread,'YXZ');
        if(!hidden){
          const row=effort*spread,work=rod?clamp(rod.bend.value):0;
          outfit.flutter(t,row);
          upper.rotation.x-=work*.063;
          head.root.rotation.set(-.07-.053*row*sweep+.018*sin(t*1.8)+work*.11,
            -.195*turn-.087*twist*sweep+.09*cos(t*.87),.023*sin(t*1.23),'YXZ');
          head.update(t,row,-turn,work);
          outfit.mantle.rotation.x=-.10-.132*row+.041*row*sweep;
          outfit.tie.rotation.x=-.23-.29*row+.067*sin(4*t)*row;
          outfit.tie.rotation.z=.143*turn+.067*sin(t*3.9);
        }
        for (const rig of rigs) {
          const {s,shaft,pole,hand,current,tip,anchor,sleeve,elbow,fore}=rig;
          const weight=abs(rig.thrust),active=ease(weight*1.66);
          const yaw=(.574*rig.thrust*sweep-.54*(1-active))*spread-1.555*(1-spread);
          const dip=(.113+active*(.04+(.328+.072*weight)*immersion))*
            (1-ease(stow*1.84))-.046*(1-spread);
          shaft.rotation.set(0,s*yaw,-s*dip,'YXZ');
          pole.rotation.x=s*(1.32-(1.32-feather*1.48)*active*spread);
          current.copy(tip).applyQuaternion(shaft.quaternion).add(anchor);
          if (hidden) continue;
          hand.position.set(-.442*s,0,0).applyQuaternion(shaft.quaternion).add(anchor);
          hand.position.lerp(bend.set(.154*s,.535,-.071),release);
          hand.quaternion.copy(shaft.quaternion).slerp(neutral,release);
          hand.rotateX(.23*pole.rotation.x*(1-release));
          if(rod){
            const grip=s>0?rod.hand:rod.wheel;
            if(s>0)hand.position.set(0,0,.035);
            else hand.position.set(-.034,.037,.081);
            root.worldToLocal(grip.localToWorld(hand.position));
            rod.hand.getWorldQuaternion(hand.quaternion);
            hand.quaternion.premultiply(inverseGrip.copy(root.quaternion).invert());
            hand.rotateY(-s*PI*.5);
          }
          shoulder.set(.191*s,.388,-.004).applyQuaternion(upper.quaternion).add(upper.position).add(rower.position);
          // Solve the elbow with fixed-length upper arm and forearm. The
          // pole vector keeps both elbows outboard of the rower's knees.
          axis.subVectors(hand.position,shoulder);
          const reach=axis.length();
          axis.normalize();
          bend.set(.68*s,-.74,.61);
          bend.addScaledVector(axis,-bend.dot(axis)).normalize();
          const along=(reach*reach+bicep*bicep-forearm*forearm)/(2*reach);
          elbow.position.copy(shoulder).addScaledVector(axis,along)
            .addScaledVector(bend,sqrt(max(0,bicep*bicep-along*along)));
          posePart(sleeve,shoulder,elbow.position);
          posePart(fore,elbow.position,hand.position);
        }
      };
    }
  };
})();
