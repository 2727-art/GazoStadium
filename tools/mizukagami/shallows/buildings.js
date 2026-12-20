// Village at the south shore. All dimensions are in metres, Y up, north -Z.
(() => {
  'use strict';
  window.createVillage = function createVillage(scene, kit) {
    const T = THREE, pi = Math.PI, rnd = kit.rng(32712);
    const root = new T.Group(), fixed = new T.Group();
    root.name = '灯りの浅瀬・南岸';
    scene.add(root);
    root.add(fixed);
    const vec = (x, y, z) => new T.Vector3(x, y, z);
    const axis = vec(0, 1, 0), cube = new T.BoxGeometry();
    const boulder = new T.DodecahedronGeometry(1);
    const colors = new Map(), cylinders = new Map(), lights = [];
    const pick = xs => xs[Math.floor(rnd() * xs.length)];
    const iron = 0x302727, sand = 0xc7a370, gold = 0xfac476;
    const timber = kit.wood(0x905937), oak = kit.wood(0xbf8753);
    const dark = kit.wood(0x50332a), board = kit.wood(0xb37948);
    const cuts = new Map();
    for(const m of [timber,oak,dark,board])m.vertexColors=true;
    const rock = [0x907a68, 0x736356, 0xb49e7f, 0x9c8d77, 0x827568];
    const jade = [0x455e66,0x234651,0x364a5b,0x3c5c66,0x375568,0x2a5358];
    const red = [0x862e24,0x933427,0x913727,0x703229,0xa74536];
    // Local frosted glass and a second layer of silhouetted objects behind
    // the window lattice. The light source has a hot core and a cooler edge.
    const glass=kit.paint(512,256,(ctx,w,h)=>{
      const r=kit.rng(432);
      ctx.fillStyle='#77300e';ctx.fillRect(0,0,w,h);
      ctx.globalCompositeOperation='lighter';
      for(const [x,y,radius] of [[112,132,163],[340,153,185],[393,160,82],[187,185,112]]){
        const gr=ctx.createRadialGradient(x,y,1,x,y,radius);
        gr.addColorStop(0,'#ffffea');gr.addColorStop(.23,'#ffd782a9');gr.addColorStop(1,'#fd850300');
        ctx.fillStyle=gr;ctx.fillRect(0,0,w,h);
      }
      ctx.globalCompositeOperation='source-over';
      for(let i=0;i<2250;i++){
        ctx.fillStyle=r()<.43?'#431a080a':'#fff4c30c';ctx.fillRect(r()*w,r()*h,r()*6,r()*12);
      }
      for(let i=0;i<26;i++){
        ctx.fillStyle='#fff4c311';ctx.fillRect(r()*w,0,r()*9,h);
      }
      const shade=ctx.createLinearGradient(0,0,0,h);
      shade.addColorStop(0,'#230c07ab');shade.addColorStop(.2,'#230c0710');
      shade.addColorStop(.75,'#11050100');shade.addColorStop(1,'#120700bc');
      ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
    });
    const pane = new T.MeshStandardMaterial({map:glass,color:0xffdda3,emissiveMap:glass,emissive:0xffbf69,emissiveIntensity:.4,roughness:.29});
    const bulb = new T.MeshStandardMaterial({color:0xffdf9d, emissive:0xffaf42, emissiveIntensity:1.5});
    const coals = new T.MeshStandardMaterial({color:0xff5213, emissive:0xff4500, emissiveIntensity:1});
    function mat(m) {
      if (m.isMaterial) return m;
      if (!colors.has(m)) colors.set(m, new T.MeshStandardMaterial({color:m, roughness:.84}));
      return colors.get(m);
    }
    function part(g, m, x, y, z, w=1, h=1, d=1, node=fixed) {
      const o = new T.Mesh(g, mat(m));
      o.position.set(x,y,z);
      o.scale.set(w,h,d);
      o.castShadow = o.receiveShadow = true;
      node.add(o);
      return o;
    }
    // Round off the exposed boards in metres before batching. Their UVs
    // still follow the long axis of each cut. Pale worn corners catch the
    // actual low sun and the porch light; the underside stays in shadow.
    function planed(w,h,d){
      const code=[w,h,d].map(n=>Math.round(n*100)).join('/');
      if(cuts.has(code))return cuts.get(code);
      const g=new T.BoxGeometry(1,1,1,3,3,3);
      const a=g.attributes.position,n=g.attributes.normal,c=[];
      const radius=Math.min(.011,w*.078,h*.078,d*.078);
      const corner=vec(),normal=vec(),scale=vec(w,h,d);
      for(let i=0;i<a.count;i++){
        corner.fromBufferAttribute(a,i);
        for(const axis of ['x','y','z']){
          const v=corner[axis];
          normal[axis]=Math.abs(v)>.4?Math.sign(v):0;
          corner[axis]=Math.sign(v)*(.5-radius/scale[axis]);
        }
        const edge=normal.lengthSq()>1;
        normal.normalize();
        for(const axis of ['x','y','z'])corner[axis]+=radius*normal[axis]/scale[axis];
        a.setXYZ(i,corner.x,corner.y,corner.z);
        const worn=edge?1.36+.32*normal.y:1.;
        c.push(worn,worn*(edge?1.08:1),worn*(edge?1.14:1));
        normal.multiply(scale).normalize();
        n.setXYZ(i,normal.x,normal.y,normal.z);
      }
      g.setAttribute('color',new T.Float32BufferAttribute(c,3));
      cuts.set(code,g);
      return g;
    }
    function box(m,x,y,z,w,h,d){
      const edge=m.map===timber.map&&Math.min(w,h,d)>=.065;
      return part(edge?planed(w,h,d):cube,m,x,y,z,w,h,d);
    }
    const blob = (...args) => part(boulder, ...args);
    function round(n) {
      if (!cylinders.has(n)) cylinders.set(n,new T.CylinderGeometry(1,1,1,n));
      return cylinders.get(n);
    }
    const post = (m,x,y,z,r,h,n=8) => part(round(n),m,x,y,z,r,h,r);
    function join(m,a,b,r,depth=0) {
      const p = vec(...a), v = vec(...b).sub(p);
      p.addScaledVector(v,.5);
      const o = part(depth ? cube : round(7),m,p.x,p.y,p.z,r,v.length(),depth || r);
      o.quaternion.setFromUnitVectors(axis,v.normalize());
      return o;
    }
    function halo(x,y,z,size,strength,color=0xffa43e) {
      const o = kit.glow(color,size,strength);
      o.position.set(x,y,z);
      root.add(o);
      lights.push([o,strength]);
      return o;
    }
    function lantern(x,y,z,s=1) {
      const r=.131*s;
      post(bulb,x,y,z,r,.31*s,6);
      post(iron,x,y-.171*s,z,1.13*r,.05*s,6);
      part(new T.ConeGeometry(1,1,6),iron,x,y+.225*s,z,1.48*r,.17*s,1.48*r);
      post(gold,x,y+.16*s,z,1.23*r,.03*s,6);
      for(let i=0;i<6;i++) box(iron,x+Math.sin(i*pi/3)*r,y,z+Math.cos(i*pi/3)*r,.018*s,.32*s,.018*s);
      for(let i=0;i<6;i++){
        const v=(j,h)=>[x+Math.sin(j*pi/3)*r*1.007,y+h*s,z+Math.cos(j*pi/3)*r*1.007];
        for(const h of [-.151,.151])join(iron,v(i,h),v(i+1,0),.004*s);
      }
      post(gold,x,y-.212*s,z,.026*s,.065*s,8);
      halo(x,y,z,1.5*s,.54);
    }
    function cord(a,b,h=.13) {
      let p=a;
      for(let i=1;i<=6;i++){
        const f=i/6, q=a.map((v,j)=>v+(b[j]-v)*f-(j===1?4*h*f*(1-f):0));
        join(0xb98e52,p,q,.022);
        p=q;
      }
    }
    const twine=kit.paint(512,128,(c,w,h)=>{
      const r=kit.rng(6832);const p=c.createImageData(w,h);
      for(let i=0;i<w;i++)for(let j=0;j<h;j++){
        const wave=Math.abs(Math.sin(pi*(i*18/w+j*3/h)));
        const v=124+wave**.5*116+r()*21,base=(i+j*w)*4;
        p.data[base]=v;p.data[base+1]=v;p.data[base+2]=v;p.data[base+3]=255;
      }
      c.putImageData(p,0,0);
    });
    const ropeMat=new T.MeshStandardMaterial({color:0xeeb979,map:twine,bumpMap:twine,bumpScale:.005,roughness:.86});
    const wrap=new T.TorusGeometry(.117,.022,7,28);
    const cuff=new T.MeshStandardMaterial({color:0x584434,roughness:.48,metalness:.56});
    const brassTrim=new T.MeshStandardMaterial({color:0xc78741,metalness:.48,roughness:.31});
    const ferrule=new T.TorusGeometry(.117,.0048,5,24);
    function dock(x,shop) {
      // Separate floating-level planks, iron-tipped piles down to the bed.
      for (let i=0;i<26;i++) {
        const z=1-(i+.5)*6/26;
        box(pick([oak,board,board,timber]),x,.49,z,1.97+rnd()*.06,.12,.221).rotation.y=(rnd()-.5)*.009;
        for(const s of [-1,1]) post(iron,x+s*.78,.552,z,.018,.01,6);
      }
      for (const s of [-1,1]) {
        box(dark,x+s*.78,.353,-2,.22,.16,6);
        // Leave the end of each pier clear for a diagonal gangway.
        for(const z of [s>0?-4.02:-4.85,-2.96,-1.06,.84]) {
          const xx=x+s*.91, y=z===-4.85&&s===-1?1.09:.954;
          post(timber,xx,(y-2)/2,z,.112,y+2,13);
          post(cuff,xx,y-.088,z,.114,.076,13);
          for(const dy of [-.038,.038]){
            post(0x30251e,xx,y-.088+dy,z,.116,.009,13);
            part(ferrule,brassTrim,xx,y-.088+.73*dy,z).rotation.x=pi/2;
          }
          post(oak,xx,y,z,.107,.014,13);
          for(let j=0;j<4;j++){
            const hoop=part(wrap,ropeMat,xx,.619+.037*j,z);
            hoop.rotation.x=pi/2+.038*Math.cos(j*3);
          }
          for(let n=0;n<6;n++){
            const a=n*pi/3;
            const pin=(m,r,d)=>blob(m,xx+Math.sin(a)*d,y-.087,z+Math.cos(a)*d,r,r,r);
            pin(iron,.017,.108);pin(gold,.012,.116);
          }
          if(y>1){
            // The crook projects over the lake so the lamp clears the landing.
            const bx=xx-.048;
            const brass=new T.MeshStandardMaterial({color:0xe3ae56,metalness:.32,roughness:.38,emissive:0x583114,emissiveIntensity:.52});
            post(brass,bx,1.658,z,.028,1.27,10);
            post(iron,bx,1.14,z,.072,.17,10);
            const hook=new T.TorusGeometry(.247,.024,6,20,pi);
            const turn=1.17,dx=Math.cos(turn),dz=-Math.sin(turn);
            const lx=bx+.492*dx,lz=z+.492*dz;
            part(hook,brass,bx+.247*dx,2.275,z+.247*dz).rotation.y=turn;
            part(new T.TorusGeometry(.06,.017,5,12),brass,lx,2.224,lz);
            part(new T.TorusGeometry(.065,.017,5,12),brass,lx,2.148,lz).rotation.y=.82;
            join(brass,[bx,1.976,z],[bx+.144*dx,2.497,z+.144*dz],.014);
            post(brass,lx,2.080,lz,.011,.122);
            for(const y of [1.237,1.267,1.975])post(iron,bx,y,z,.036,.017);
            lantern(lx,1.798,lz,.946);
          }
        }
      }
      for(const j of [0,2]) cord([x-.91,j?.82:1.03,-4.85+j*1.9],[x-.91,.82,-2.95+j*1.9],.18);
      for(let i=0;i<4;i++){
        const rope=part(new T.TorusGeometry(.125+i*.032,.017,5,20),0xd4aa70,x-.54,.578,-3.98);
        rope.rotation.x=pi/2;
      }
      if (shop) barrel(x-.66,.55,.39,.8);
    }
    function barrel(x,y,z,k=1){
      post(board,x,y+.325*k,z,.278*k,.65*k,10);
      for(let j=0;j<10;j++) {
        const a=j*pi/5;
        box(j%3?timber:board,x+Math.sin(a)*.271*k,y+.33*k,z+Math.cos(a)*.271*k,.168*k,.65*k,.035*k).rotation.y=a;
      }
      for(let dy of [.078,.319,.57])post(iron,x,y+dy*k,z,.31*k,.055*k,10);
      post(oak,x,y+.656*k,z,.245*k,.022*k,10);
      box(dark,x,y+.67*k,z,.47*k,.015*k,.017*k);
    }
    function crate(x,y,z,k) {
      box(dark,x,y+.29*k,z,.83*k,.55*k,.69*k);
      for(let i=0;i<3;i++)box(board,x,y+(.11+.2*i)*k,z,.91*k,.17*k,.73*k);
      for(const s of [-1,1])box(oak,x+s*.381*k,y+.3*k,z,.092*k,.62*k,.78*k);
      join(oak,[x-.34*k,y+.08*k,z-.38*k],[x+.34*k,y+.51*k,z-.38*k],.085*k,.035*k);
    }
    // The tiled eaves sweep up at both corners. Every pan has a rounded
    // crown, cast lip and darkened overlap, including the small front roof.
    const glaze=kit.paint(256,256,(ctx,w,h)=>{
      const r=kit.rng(485);
      ctx.fillStyle='#edeee9';ctx.fillRect(0,0,w,h);
      for(let i=0;i<1900;i++){
        ctx.fillStyle=r()<.4?'#4734221e':'#edefed6b';
        ctx.fillRect(r()*w,r()*h,r()*3,r()*7);
      }
      const edge=ctx.createLinearGradient(0,0,0,h);
      edge.addColorStop(0,'#101416b5');edge.addColorStop(.18,'#10141600');
      edge.addColorStop(.94,'#fee6aa0d');edge.addColorStop(.99,'#fff8d8a0');
      ctx.fillStyle=edge;ctx.fillRect(0,0,w,h);
    });
    const tileMat=new T.MeshStandardMaterial({map:glaze,vertexColors:true,metalness:.1,roughness:.38,
      bumpMap:glaze,bumpScale:.002,side:T.DoubleSide});
    function roof(x,z,length,run,top,drop,palette,dormer=false) {
      const p=(a,h,b)=>dormer?[x+b,h,z-a]:[x+a,h,z+b];
      const cols=Math.ceil(length/.339),rows=Math.ceil(Math.hypot(run,drop)/.402);
      const pitch=length/cols, tileRng=kit.rng(144+cols);
      const pos=[],uv=[],color=[],ix=[];
      for(const s of [-1,1]){
        const pt=(a,f,high=0)=>p(a,top+.08-drop*f*(1.43-.43*f)+high+
          .29*Math.pow(Math.abs(a)*2/length,6)*f*f,s*run*f);
        const rail=(a,f,b,g,h,r,m)=>join(m,pt(a,f,h),pt(b,g,h),r,r*.87);
        for(let j=0;j<rows;j++){
          const f=j/rows,e=(j+1)/rows;
          const A=pt(0,f),B=pt(0,e);
          const plank=box(dark,...pt(0,(f+e)/2),length,.114,Math.hypot(run/rows,A[1]-B[1])+.048);
          plank.rotation.set(Math.atan2(A[1]-B[1],run/rows),(dormer?pi/2:0)+(s<0?pi:0),0,'YXZ');
          for(let i=0;i<cols;i++){
            const base=pos.length/3;
            const tint=new T.Color(palette[Math.floor(tileRng()*palette.length)]).multiplyScalar(.84+tileRng()*.32);
            for(let k=0;k<3;k++)for(let m=0;m<=6;m++){
              const v=m/6,a=pitch*(i+v-cols*.5);
              const crown=.045*Math.cos(v*pi*2);
              const h=[.12,.179,.116][k]+crown;
              const u=k?e+.15/rows:f;
              pos.push(...pt(a,u,h));uv.push(v,k?.968:.017);
              const shade=(k===2?.24:k===1?1.55:.53)*(1+crown*9.3);
              color.push(tint.r*shade,tint.g*shade,tint.b*shade);
              if(k&&m){
                const n=base+k*7+m;
                ix.push(n-8,n-1,n,n,n-7,n-8);
              }
            }
          }
        }
        for (const side of [-1,1]){
          const a=(length/2+.026)*side;
          for(let j=0;j<rows;j++){
            const f=j/rows,g=(j+1)/rows;
            rail(a,f,a,g,.026,.19,timber);
            rail(a+side*.084,f,a+side*.084,g,.055,.052,oak);
            join(palette[3],pt(a,f,.171),pt(a,g,.171),.107);
          }
          post(gold,...pt(a,1.02,.174),.059,.18);
        }
        for(let j=0;j<cols;j++){
          const a=pitch*(j-cols*.5);
          rail(a,1,a+pitch,1,-.041,.174,timber);
          rail(a,1.028,a+pitch,1,-.113,.044,oak);
          join(oak,pt(a,.92,-.148),pt(a,1.02,-.148),.063,.072);
          // A small glazed end cap covers each raised joint along the eave.
          const rim=1+.15/rows;
          join(palette[1],pt(a,rim-.025,.198),pt(a,rim+.008,.198),.048);
          if(j%3===1)blob(brassTrim,...pt(a,rim+.009,.198),.025,.024,.025);
        }
      }
      const sheet=new T.BufferGeometry();
      sheet.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      sheet.setAttribute('color',new T.Float32BufferAttribute(color,3));
      sheet.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      sheet.setIndex(ix);sheet.computeVertexNormals();
      part(sheet,tileMat,0,0,0);
      const n=Math.ceil(cols/4);
      for(let i=0;i<=n;i++){
        const a=length*(i/n-.5);
        post(dark,...p(a,top+.32,0),.054,.475);
        post(gold,...p(a,top+.548,0),.065,.038);
        if(i===n)continue;
        join(palette[1],p(a,top+.192,0),p(a+length/n,top+.192,0),.142);
        for(const h of [.38,.475])join(oak,p(a,top+h,0),p(a+length/n,top+h,0),.032);
      }
    }
    function gable(x,y,z,w,h,d,acrossZ) {
      const shape=new T.Shape();
      shape.moveTo(-w/2,0);shape.lineTo(w/2,0);
      shape.quadraticCurveTo(w*.21,h*.29,0,h);shape.quadraticCurveTo(-w*.21,h*.29,-w/2,0);
      shape.closePath();
      const g=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false});
      g.translate(0,0,-d/2);
      const face=part(g,acrossZ?sand:dark,x,y,z);
      if(acrossZ) face.rotation.y=pi/2;
    }
    function windowFrame(x,y,z,w,h,turn=0,glass=pane){
      function local(m,px,py,pz,dx,dy,dz){
        box(m,x+Math.cos(turn)*px+Math.sin(turn)*pz,y+py,z-Math.sin(turn)*px+Math.cos(turn)*pz,dx,dy,dz).rotation.y=turn;
      }
      local(dark,0,0,0,w+.22,h+.2,.12);
      local(glass,0,0,-.08,w,h,.022);
      for (const s of [-1,1]){
        local(timber,s*w/2,0,-.12,.087,h+.13,.118);
        local(oak,0,s*h/2,-.137,w+.23,.087,.183);
      }
      const n=Math.max(2,Math.round(w/.296)),steps=Math.floor(h/.26);
      for (let j=1;j<n;j++) local(dark,(j/n-.5)*w,0,-.135,j%3?.026:.042,h,.042);
      for(let i=1;i<steps;i++)local(dark,0,h*(i/steps-.5),-.137,w,.023,.04);
      local(oak,0,-h*.5+.046,-.144,w,.03,.044);
      if(!turn&&w>3){
        // Bottles, teapots and books occupy the recess between frame and glass.
        const r=kit.rng(4573);
        for(let i=0;i<32;i++){
          const a=(r()-.5)*(w-.27),s=.052+r()*.064,b=y-h/2;
          if(i%4===0){
            local(timber,a,s*1.54-h/2,-.116,s*.71,s*3,.036);
          }else{
            blob(i%3?dark:iron,x+a,b+s*.84,z-.11,s,s*.905,.023);
            local(iron,a,s*1.879-h/2,-.111,s*.66,s*.96,.028);
          }
        }
        for(let i=0;i<3;i++){
          const a=(i-1)*w*.315;
          local(iron,a,.4,-.106,.012,.87,.017);
          local(iron,a,.023,-.106,.182,.041,.019);
          local(bulb,a,-.066,-.109,.141,.162,.022);
          local(iron,a,-.158,-.109,.201,.031,.018);
          halo(x+a,y-.048,z-.29,1.53,.42);
        }
      }
    }
    const pots=[];
    function flowerpot(x,y,z,s=1){
      pots.push([x,y,z,s]);
      post(0x9f4933,x,y+.16*s,z,.219*s,.3*s);
      post(0xcc6946,x,y+.295*s,z,.246*s,.064*s);
      for(let i=0;i<10;i++){
        const a=i*2.4, px=x+Math.sin(a)*s*.18, pz=z+Math.cos(a)*s*.18;
        blob(pick([0x6c9034,0x446226,0x548032]),px,y+s*.367,pz,.078*s,.11*s,.072*s);
        if(i%2)blob(pick([0xffce74,0xff8070,0xf2ebe2]),px,y+s*(.48+rnd()*.06),pz,.036*s,.043*s,.038*s);
      }
    }
    // Chunky stone revetment and stacked capstone on the flue.
    const masons=kit.rng(743);
    const ashlar=kit.paint(256,256,(ctx,w,h)=>{
      ctx.fillStyle='#eeeae3';ctx.fillRect(0,0,w,h);
      for(let i=0;i<8200;i++){
        ctx.fillStyle=masons()>.37?'#292a2c22':'#fffaff8a';
        ctx.beginPath();ctx.ellipse(masons()*w,masons()*h,masons()**3*9+.72,masons()*2.38,-.5,0,2*pi);ctx.fill();
      }
    });
    const masonMat=rock.map(color=>new T.MeshStandardMaterial({map:ashlar,bumpMap:ashlar,bumpScale:.006,color,roughness:.93}));
    function cabin(x,z,w,d,shop){
      const front=z-d/2, ridge=shop?4.84:5.63, wall=shop?3.07:3.35;
      const palette=shop?red:jade;
      box(timber,x,wall*.5+.29,z,w,wall-.58,d);
      for(let i=0;i<12;i++){
        const h=(wall-.62)/12;
        box(pick([oak,board,board]),x,.62+h*(i+.5),z,w+.034,h-.013,d+.034);
      }
      for(const s of [-1,1]){
        const end=x+s*w/2;
        for(let j=0;j<3;j++) {
          const zz=front+d*j*.5;
          box(dark,end,(wall+.56)/2,zz,.19,wall-.5,.19);
        }
        for(let j of [-1,1]){
          windowFrame(end+s*.055,1.97,z+j*d/4,1.17,1.24,-s*pi/2);
          box(timber,x+j*1.73,1.94,z+d/2,.23,2.76,.18);
          windowFrame(x+j*w*.29,1.96,z+d/2+.04,1.37,1.22,pi);
        }
        box(dark,end,wall,z,.18,.2,d+.29);
        join(dark,[end,wall,z],[end,ridge,z],.12,.13);
        for(let a of [-1,1]){
          join(timber,[end,wall,z+a*d*.45],[end,ridge,z],.15,.13);
          join(timber,[end,wall,z+a*d*.48],[end,wall+.8,z+a*d*.22],.09,.09);
        }
        box(dark,x,wall,z+s*d/2,w+.31,.2,.17);
        box(timber,x,.79,z+s*d/2,w+.15,.22,.22);
      }
      gable(x,wall,z,d,ridge-wall,w,true);
      roof(x,z,w+1.02,d/2+.68,ridge,ridge-wall+.21,palette);
      for(let i=0;i<=Math.floor(w);i++){
        const px=x-w/2+i;
        join(timber,[px,wall-.59,front],[px,wall-.29,front-.59],.11,.1);
      }
      // Narrow gable above the bay, facing approaching boats.
      const cx=x+(shop?.1:-1.09),half=shop?1.45:1.92;
      const gf=front-.93, peak=ridge-.43;
      gable(cx,wall-.19,gf+1.25,2*half,peak-wall+.19,2.5,false);
      roof(cx,gf+1.23,3.04,half+.24,peak,peak-wall+.28,palette,true);
      box(dark,cx,wall-.17,gf-.02,2*half,.186,.147);
      for(const s of [-1,1]){
        // Inlaid beading and capped pegs frame the carved gable.
        for(let i=0;i<5;i++){
          const f=i/5,next=(i+1)/5;
          const bead=t=>[cx+s*t*half,peak-(peak-wall+.19)*t*(1.58-.58*t),gf-.074];
          join(brassTrim,bead(f),bead(next),.014);
        }
        for(const q of [.32,.73,.94])
          blob(brassTrim,cx+half*s*q,wall-.17,gf-.096,.028,.028,.017);
        join(timber,[cx+s*half,wall-.17,gf-.036],[cx,peak,gf-.036],.14,.15);
        join(oak,[cx+s*half*.81,wall-.13,gf-.094],[cx+s*half*.81,wall+.18,gf-.094],.1,.132);
        box(dark,cx+half*s,(wall+.51)*.5,gf+.06,.143,wall-.43,.15);
        join(oak,[cx+half*s,wall-.67,gf+.07],[cx+(half-.57)*s,wall-.151,gf+.07],.115,.11);
      }
      const ry=wall+.47,r=shop?.282:.412;
      for(const [m,rad,offset] of [[dark,r+.113,0],[oak,r+.036,-.045],[pane,r,-.079]]){
        post(m,cx,ry,gf+offset,rad,.138,24).rotation.x=pi/2;
      }
      if(shop) {
        // Relief on the shop pediment, readable from the water.
        post(0x265758,cx,ry,gf-.16,r,.038,24).rotation.x=pi/2;
        blob(gold,cx,ry,gf-.244,.453,.176,.076);
        blob(0xffdf73,cx+.034,ry+.01,gf-.291,.377,.121,.055);
        for(const s of [-1,1]){
          blob(gold,cx-.473,ry+.072*s,gf-.243,.084,.172,.052).rotation.z=s*.69;
          join(0x764226,[cx-.09,ry+s*.1,gf-.343],[cx-.145,ry,gf-.343],.016);
        }
        blob(iron,cx+.207,ry+.033,gf-.344,.037,.036,.019);
      } else {
        // A looped brass emblem and acanthus scrolls in the pediment.
        const gilded=new T.MeshStandardMaterial({color:0xf5b950,metalness:.47,roughness:.31,
          emissive:0x804417,emissiveIntensity:.94});
        post(dark,cx,ry,gf-.145,r,.024,24).rotation.x=pi/2;
        for(let i=0;i<8;i++){
          const a=i*pi/4;
          const petal=part(new T.TorusGeometry(.136,.019,4,14),gilded,
            cx+.169*Math.sin(a),ry+.169*Math.cos(a),gf-.192);
          petal.scale.set(.65,1.126,1);
          petal.rotation.z=-a;
        }
        part(new T.TorusGeometry(r-.041,.023,5,28),gilded,cx,ry,gf-.181);
        blob(gilded,cx,ry,gf-.205,.069,.069,.038);
        for(const s of [-1,1]){
          for(const [dx,dy,size] of [[.545,-.125,.189],[.853,-.163,.084]]){
            part(new T.TorusGeometry(size,.022,4,20),gilded,cx+dx*s,ry+dy,gf-.175);
          }
          join(gilded,[cx+s*.317,ry+.231,gf-.19],[cx+s*1.162,ry-.293,gf-.19],.021);
          join(gilded,[cx+s*.811,ry-.226,gf-.18],[cx+s*1.162,ry-.293,gf-.18],.018);
          blob(gilded,cx+.538*s,ry-.149,gf-.191,.062,.068,.041);
          blob(gilded,cx,ry+.615,gf-.196,.157,.195,.087);
        }
      }
      box(dark,x,1.79,z+d/2+.06,1.26,2.37,.108);
      box(timber,x,1.74,z+d/2+.14,1.03,2.18,.082);
      windowFrame(x,2.11,z+d/2+.19,.7,.722,pi);
      for (let j=0;j<Math.floor(w/.57);j++){
        box(pick(masonMat),x-w/2+j*.57+.28,.614,front-.06,.545,.29,.24).rotation.z=(rnd()-.5)*.09;
      }
    }
    function decking(x,w,d){
      const count=Math.round(d/.2);
      for(let k=0;k<count;k++)box(pick([oak,board]),x,.493,1+(k+.5)*d/count,w,.112,d/count-.009);
      box(dark,x,.363,1,w,.16,.17);
      for(let i=0;i<=w;i++) {
        const px=x-w/2+i;
        post(dark,px,-.29,1.09,.115,1.59);
        box(timber,px,.33,1+d/2,.145,.225,d);
      }
    }
    // Climbing shoots stay attached to the lintels; leaves are modelled on both sides.
    const leafGeo=new T.OctahedronGeometry();
    function ivy(x,y,z,count) {
      for(let i=0;i<count;i++){
        let px=x+.105*i;
        const l=3+Math.floor(4*rnd()+2*Math.cos(i*.57));
        for(let j=0;j<l;j++){
          px+=.048*(rnd()-.5);
          const c=pick([0x457130,0x5c8734,0x799c3a,0x3c6438]);
          const a=j%2?1:-1, py=y-j*.098;
          part(leafGeo,c,px+a*.04,py,z-.03*Math.sin(i),.102,.153,.04).rotation.set(-.12,.4*Math.cos(i),a*.63);
          if(rnd()<.14)blob(pick([0xffb4a5,0xffbc43,0xffceab]),px,py,z-.081,.04,.045,.042);
        }
      }
    }
    cabin(-6,6,8,6,false);
    decking(-6,8,2);
    dock(-4,false);
    // Sliding doors, bay glass and the two chairs on the lake terrace.
    const doorPanels=[];
    for(const px of [-4.32,-3.68]){
      const first=fixed.children.length;
      box(dark,px,1.692,2.91,.636,2.28,.12);
      box(board,px,1.06,2.836,.558,.898,.033);
      for(let i=0;i<5;i++)box(i%2?oak:timber,px-.216+i*.108,1.054,2.82,.104,.847,.027);
      for(const y of [.727,1.354])box(timber,px,y,2.79,.563,.058,.048);
      blob(gold,px+(px< -4?.19:-.19),1.424,2.765,.032,.032,.034);
      windowFrame(px,2.109,2.84,.523,1.15);
      const group=new T.Group();root.add(group);
      group.add(...fixed.children.slice(first));kit.batch(group);doorPanels.push(group);
    }
    for(const px of [-9.68,-5.04,-3.1,-2.19]) box(dark,px,1.93,2.896,.136,2.82,.221);
    box(timber,-7.276,1.89,2.937,3.53,2.172,.369);
    windowFrame(-7.276,1.969,2.762,3.314,1.65);
    for(const xx of [-8.125,-7.276,-6.427])box(timber,xx,1.97,2.586,.074,1.682,.114);
    // Two gathered cloth panels between the lattice and the glass.
    const cloth=new T.MeshStandardMaterial({color:0x973e32,emissive:0x4f1309,side:T.DoubleSide});
    for(const s of [-1,1]){
      const xyz=[],indices=[];
      const edge=-7.276+s*1.626;
      for(let i=0;i<=10;i++){
        const f=i/10;
        const width=f<.3?.22-f*.44:.088+(f-.3)*(f-.3)*1.02;
        for(let j=0;j<=12;j++){
          xyz.push(edge-s*width*j/12,1.172+1.573*f,2.653-.006*(j%2));
          if(j&&i){
            const k=xyz.length/3-1;
            indices.push(k-14,k-1,k,k-14,k,k-13);
          }
        }
      }
      const curtain=new T.BufferGeometry();
      curtain.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
      curtain.setIndex(indices);curtain.computeVertexNormals();
      part(curtain,cloth,0,0,0);
      box(gold,edge-s*.054,1.644,2.639,.128,.063,.015);
    }
    box(board,-7.276,1.082,2.65,3.714,.116,.467);
    for(const x of [-9.55,-5.84,-2.53]){
      join(iron,[x,2.876,2.865],[x,2.876,2.453],.029);
      lantern(x,2.551,2.453);
    }
    for (const x of [-9.891,-8.234,-6.592,-5.032,-2.966,-2.113]){
      post(timber,x,.91,1.053,.076,.815);
      post(gold,x,1.29,1.053,.086,.054);
    }
    for (const [sx,l] of [[-9.89,4.86],[-2.97,.86]]) {
      for(let k=0;k<2;k++)box(k?oak:dark,sx+l/2,.791+k*.414,1.053,l,.084,.094);
    }
    for(const x of [-8.24,-7.28]){
      const animal=x<-8;
      const seatY=animal?.862:.934;
      for(const s of [-1,1]) {
        box(timber,x+s*.218,.741,1.58,.059,.38,.061);
        box(dark,x+s*.218,1,1.99,.059,.919,.061);
      }
      for(let i=0;i<3;i++)box(oak,x,1.089+.132*i,1.99,.51,.116,.056);
      box(timber,x,seatY,1.78,.558,.081,.55);
      box(animal?0x2f7b6e:0x973a2e,x,seatY+.063,1.77,.518,.074,.501);
    }
    box(oak,-8.815,.636,1.812,.319,.18,.31);
    post(dark,-6.566,.794,1.725,.08,.512);
    post(oak,-6.566,1.046,1.725,.275,.056,18);
    const mugAt=fixed.children.length;
    post(0x326057,-6.67,1.139,1.734,.062,.127,12);
    post(0x3d271d,-6.67,1.202,1.734,.051,.007,12);
    const mug=new T.Group();mug.name='テラスの湯呑み';
    mug.add(...fixed.children.slice(mugAt));root.add(mug);kit.batch(mug);
    // The path to the beach passes behind the two pots along the rail.
    flowerpot(-2.78,.55,1.371); flowerpot(-2.255,.55,1.357,.92);
    flowerpot(-9.59,.55,2.33,1.31);
    // Hanging wisteria, potted hydrangeas and creepers. The little folded
    // leaves and petals are combined into one wind-facing canopy mesh.
    function garlands(){
      const r=kit.rng(83719),P=[],C=[],I=[];
      const tone=[0x31451a,0x708123,0x51752a,0x91a630,0x82ab3a];
      const violets=[0xaf86e3,0x9678de,0xf3cbff,0xc09dec,0xc8b4f9];
      const sky=[0x6786d6,0x618bda,0x77aaf2,0x989ae5,0xc6bafa];
      function point(x,y,z,c,v){
        P.push(x,y,z);
        C.push(c.r*v,c.g*v,c.b*v);
      }
      function petal(x,y,z,h,w,a,shade,lum,leaf=false){
        const c=new T.Color(shade),b=P.length/3;
        const cs=Math.cos(a),sn=Math.sin(a),bend=h*(r()-.53);
        point(x,y,z,c,lum*.52);
        point(x+w*cs-bend*sn,y+h*.55,z+w*sn+bend*cs,c,lum);
        point(x-bend*sn*1.5,y+h,z+bend*cs*1.5,c,lum*(leaf?1.71:1.16));
        point(x-w*cs-bend*sn,y+h*.55,z-w*sn+bend*cs,c,lum*.77);
        point(x-(bend+w*.62)*sn,y+h*.57,z+(bend+w*.62)*cs,c,lum*1.22);
        I.push(b,b+1,b+4,b+1,b+2,b+4,b+2,b+3,b+4,b+3,b,b+4);
      }
      function leaf(x,y,z,s){
        petal(x,y,z,-s*(.55+r()),s*.34,r()*pi*2,tone[Math.floor(5*r())],.64+r()*.88,true);
      }
      function cluster(x,y,z,size,c){
        const base=c===sky?0x485698:0x633f84;
        blob(base,x,y,z,size*.84,size*.68,size*.82);
        for(let i=0;i<62;i++){
          const a=i*2.399,height=i/62*1.58-.58,d=Math.sqrt(1-height*height);
          const u=x+Math.sin(a)*size*d,v=y+size*height*.8,w=z+Math.cos(a)*size*d;
          petal(u,v,w,size*.32,size*.21,r()*pi,c[Math.floor(r()*5)],.89+height*.54);
        }
        for(let i=0;i<18;i++){
          const a=i*2.4,b=size*(.69+r()*.34);
          leaf(x+b*Math.sin(a),y-size*.21,z+b*Math.cos(a),size);
        }
      }
      function hanging(x,y,z,n){
        for(let i=0;i<n;i++){
          const a=x+i*.178+(.5-r())*.075,j=y+r()*.094,b=z+r()*.18;
          const len=.46+r()**1.3*.83;
          const steps=Math.ceil(len*13);
          const f=t=>a+.083*Math.sin(t*2.41+i);
          join(0x435120,[f(0),j,b],[f(1),j-len*.97,b],.007);
          for(let k=0;k<steps;k++){
            const t=k/steps,px=f(t);
            for(let q=0;q<3;q++){
              const az=k*2.39+2.09*q,d=.075*(1-t);
              petal(px+Math.cos(az)*d,j-len*t,b+Math.sin(az)*d,-.109,.043*(1-t*.57),
                az,violets[Math.floor(r()*5)],.62+.73*t+r()*.68);
            }
          }
          for(let jx=0;jx<20;jx++)leaf(a+r()*.27,j+.13+r()*.17,b-.084+r()*.27,.086+r()*.105);
        }
      }
      hanging(-4.68,3.11,2.033,14);
      hanging(-9.51,3.15,1.827,5);
      box(timber,-5.91,1.079,.938,1.21,.251,.316);
      for(const y of [.979,1.18])box(oak,-5.91,y,.938,1.271,.046,.338);
      for(let i=0;i<5;i++)cluster(-6.38+i*.237,1.293+.166*Math.sin(i*.78),.821,.166+r()*.041,i%2?sky:violets);
      for(let i=0;i<26;i++){
        const x=-6.45+r()*1.08;
        for(let j=0;j<1+4*r();j++)leaf(x,1.215-j*.092,.684+r()*.079,.136);
      }
      for(const [x,y,z] of [[-10.26,.73,1.46],[-1.59,.79,3.25],[-1.02,.89,3.78],[-.46,.82,3.28],[6.32,.76,3.08]]){
        for(let k=0;k<6;k++){
          const a=k*2.38;
          const stem=x+.296*Math.cos(a),depth=z+.242*Math.sin(a);
          blob(0x3b6119,stem,y-.182,depth,.174,.32,.153).rotation.z=Math.sin(a)*.36;
          join(0x425525,[x,.16,z],[stem,y+.16,depth],.019);
          cluster(x+.296*Math.cos(a),y+r()*.28,z+.242*Math.sin(a),.167+r()*.093,k%2?sky:violets);
        }
      }
      for(let i=0;i<640;i++){
        const l=i/640, x=(i%3?-3.189:-9.769)+.719*Math.sin(l*21)+.416*r();
        const z=2.28+r()*.756, y=3.48+(z-2.28)*.342;
        leaf(x,y+(r()-.22)*.19,z,.052+r()*.151);
      }
      for(const [x,y,z,s] of pots){
        for(let i=0;i<54;i++){
          const a=i*2.399,b=s*(.18+r()*.096);
          leaf(x+b*Math.cos(a),y+s*(.395+r()*.13),z+b*Math.sin(a),s*(.088+r()*.113));
        }
        for(let i=0;i<4;i++){
          const a=i*1.57+.47;
          cluster(x+.143*s*Math.cos(a),y+s*(.51+.081*r()),z+.143*s*Math.sin(a),
            (.085+r()*.045)*s,i===1?sky:violets);
        }
      }
      for(let i=0;i<17;i++){
        const x=-9.83+i*.458;
        for(let j=0;j<19;j++)leaf(x+.19*r(),.306+.08*r(),.838+.083*r(),.053+r()*.145);
      }
      const mesh=new T.BufferGeometry();
      mesh.setAttribute('position',new T.Float32BufferAttribute(P,3));
      mesh.setAttribute('color',new T.Float32BufferAttribute(C,3));
      mesh.setIndex(I);mesh.computeVertexNormals();
      part(mesh,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}),0,0,0);
    }
    garlands();
    barrel(-10.54,.52,3.43,.93);
    for(let i=0;i<7;i++) {
      const y=.63+Math.floor(i/3)*.178,x=-1.34+(i%3)*.236;
      join(dark,[x,y,4.95],[x,y,6.30],.117);
      join(pick([0xe0b275,0xc0894e]),[x,y,4.948],[x,y,4.936],.091);
    }
    const stone=(x,y,z,sx,sy,sz)=>{
      const o=blob(masonMat[Math.floor(masons()*masonMat.length)],x,y,z,sx,sy,sz);
      o.rotation.set(masons()*.4,masons()*3,masons()*.47-.22);
    };
    box(0x342d26,-6,.108,1.204,7.92,.44,.356);
    for(let y=0;y<2;y++){
      for(let j=0;j<15;j++){
        const x=-9.84+j*.53+y*.21;
        stone(x,.01+y*.194,1.029,.307+masons()*.077,.144+masons()*.068,.18+masons()*.093);
        if(masons()>.41)blob(0x46521e,x,.301,.969,.09,.035,.071);
      }
    }
    const chimney = [-9.47,5.47];
    box(0x473c34,chimney[0],5.89,chimney[1],.696,2.04,.63);
    for(let j=0;j<9;j++)for(const s of [-1,1]){
      stone(chimney[0]+.199*s,4.96+j*.224,chimney[1]-.283,.262,.153,.161);
      for(const k of [-1,1])stone(chimney[0]+k*.32,4.946+j*.224,chimney[1]+s*.164,.176,.161,.256);
    }
    for(const sx of [-1,1])for(const sz of [-1,1])
      post(dark,chimney[0]+sx*.272,7.043,chimney[1]+sz*.271,.064,.291);
    box(masonMat[2],chimney[0],6.88,chimney[1],.963,.177,.97);
    box(masonMat[4],chimney[0],7.196,chimney[1],.942,.12,.927);

    cabin(11,6.5,6,5,true);
    decking(11,6,3);
    dock(11,true);
    box(dark,11,1.816,3.935,4.915,2.24,.24);
    windowFrame(11,1.967,3.823,3.78,1.681);
    for(const x of [8.57,13.43]) {
      box(timber,x,1.755,2.713,.167,2.467,.167);
      box(dark,x,2.631,3.11,.128,.13,2.02);
      lantern(x,2.112,2.58,.94);
    }
    box(dark,11,2.786,2.3,5.12,.124,.192);
    // A small canvas canopy over the fishmonger.
    for(let i=0;i<15;i++){
      const x=8.614+i*.341, c=i%2?0x2d746e:0xffce81;
      box(c,x,2.892,2.961,.343,.064,1.747).rotation.x=-.195;
      box(c,x,2.663,2.119,.338,.195,.058);
    }
    box(timber,11,1.015,2.964,3.79,.965,.81);
    for(let i=0;i<4;i++)box(i===3?dark:board,11,.723+i*.214,2.541,3.79,.205,.046);
    box(oak,11,1.486,2.964,3.991,.093,.928);
    for(let i=0;i<5;i++){
      const x=9.55+i*.711;
      box(dark,x,1.582,2.803,.66,.123,.541);
      for(let j=0;j<5;j++)blob(pick(i%2?[0xe97826,0xd84517]:[0x9aac4d,0x9bba47]),x+(rnd()-.5)*.417,1.677,2.796+(rnd()-.5)*.261,.087,.092,.082);
    }
    for(let i=0;i<7;i++){
      const x=9.118+i*.59,y=2.157+rnd()*.064;
      join(0x826143,[x,2.81,2.711],[x,y+.138,2.69],.012);
      blob(pick([0x9db6ad,0xc5996d,0x94a59a]),x,y,2.69,.088,.206,.056).rotation.z=-.17;
      for(const s of [-1,1])blob(0x885947,x+s*.038,y+.195,2.687,.044,.078,.027).rotation.z=-s*.5;
      blob(iron,x-.016,y-.118,2.641,.018,.018,.012);
    }
    crate(8.514,.552,3.38,1); barrel(13.484,.552,1.617,.99);
    crate(13.073,.552,2.353,.8); barrel(7.672,.522,3.35,1.24);
    barrel(7.78,.531,4.4);crate(7.23,.538,5.201,1);
    // Coiled lines at the pier, moss on the covered corner of the stall.
    ivy(13.14,2.867,3.094,8);
    ivy(8.12,2.915,3.06,5);
    for(let k=0;k<2;k++) {
      const x=9.67+k*.538,y=1.02;
      for(let n=0;n<3;n++){
        const coil=part(new T.TorusGeometry(.113+n*.026,.016,5,18),0xcf9857,x+n*.015,y-n*.022,2.466+k*.017);
        coil.scale.y=1.28;
      }
      post(iron,x,1.204,2.463,.031,.12,6).rotation.x=pi/2;
      join(0xd2a46e,[x+.094,1.054,2.44],[x+.158,.726,2.448],.016);
    }
    // Low stones, split logs, stools and open hearth.
    const cx=3,cz=4.8;
    post(0x42332c,cx,.557,cz,.883,.072,16);
    for(let i=0;i<15;i++){
      const a=i*2*pi/15;
      blob(pick(rock),cx+.86*Math.cos(a),.68,cz+.86*Math.sin(a),.235,.149+rnd()*.092,.219).rotation.y=-a;
    }
    post(coals,cx,.61,cz,.486,.069);
    for(let i=0;i<6;i++){
      const a=i*pi/3+.2;
      join(dark,[cx+.56*Math.cos(a),.628,cz+.56*Math.sin(a)],[cx+.24*Math.cos(a+.3),.919,cz+.24*Math.sin(a+.3)],.102);
    }
    for(let i=0;i<4;i++){
      const a=pi/2+(i-1.5)*1.19,x=cx+2*Math.cos(a),z=cz+2*Math.sin(a);
      const p=t=>[x+Math.sin(a)*t,.882,z-Math.cos(a)*t];
      join(timber,p(-.61),p(.61),.208);
      for(const s of [-1,1]){
        join(0xd89b55,p(s*.615),p(s*.625),.164);
        const [hx,,hz]=p(s*.44);
        post(dark,hx,.711,hz,.151,.31);
      }
    }
    for(let k=0;k<32;k++) {
      const a=rnd()*pi*2,r=1.02+rnd()*.29;
      blob(pick(rock),cx+Math.cos(a)*r,.554,cz+Math.sin(a)*r,.072,.043,.063);
    }
    kit.batch(fixed);
    // Add these hooks after batching: batching merges by texture and turns
    // the plank colours into vertex attributes. Seasonal variants reuse the
    // hooks, including their snow on the roof and the worn path on the pier.
    function finishSurface(material,tile){
      const name=tile?'glaze':'cedar';
      material.customProgramCacheKey=()=>`lake-joinery-${name}`;
      material.onBeforeCompile=shader=>{
        shader.uniforms.joineryReady=lakeDetail.ready;
        shader.uniforms.joineryRain=lakeDetail.wetness;
        shader.uniforms.joineryMap={value:lakeDetail.map(name)};
        shader.vertexShader='varying vec3 vJoinery;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>','#include <begin_vertex>\nvJoinery=position;');
        const surface=tile?`
          vec3 clay=texture2D(joineryMap,vMapUv*.53+vJoinery.xz*.27).rgb;
          float patina=texture2D(joineryMap,vJoinery.xz*.41+clay.r*.021).b;
          float mossy=smoothstep(.41,.86,patina+.21*clay.g)*smoothstep(.33,.73,vMapUv.y);
          float lip=smoothstep(.87,.963,vMapUv.y);
          vec3 ceramic=diffuseColor.rgb*vec3(1.05,1.18,1.23)
               *(.98+.71*clay.r-.51*clay.g+.31*lip);
          ceramic=mix(ceramic,vec3(.21,.23,.077)*(.38+clay.g),mossy*.61);
          float heightSignal=.36*clay.r+.18*patina;
          float finishRoughness=.23+.24*clay.g+.22*mossy;
          diffuseColor.rgb=mix(diffuseColor.rgb,ceramic,joineryReady);
        `:`
          vec3 grain=texture2D(joineryMap,vMapUv*vec2(1.21,1.14)).rgb;
          float wet=1.-smoothstep(.085,.36,vJoinery.y+grain.r*.075);
          vec3 wood=diffuseColor.rgb*(.47+1.04*grain.r);
          wood*=mix(vec3(1.04,1.,.94),vec3(.97,1.24,1.54),grain.b*.68);
          wood*=mix(vec3(1.),vec3(.39,.53,.48),wet);
          float heightSignal=.39*grain.g+.12*grain.r;
          float finishRoughness=.81-.23*grain.g-.29*wet;
          diffuseColor.rgb=mix(diffuseColor.rgb,wood,joineryReady);
        `;
        shader.fragmentShader=`
          uniform sampler2D joineryMap;
          uniform float joineryReady,joineryRain;
          varying vec3 vJoinery;
        `+shader.fragmentShader
          .replace('#include <color_fragment>','#include <color_fragment>\n'+surface)
          .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
            roughnessFactor=mix(roughnessFactor,finishRoughness,joineryReady);`)
          .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
            vec2 slope=vec2(dFdx(heightSignal),dFdy(heightSignal));
            normal=perturbNormalArb(-vViewPosition,normal,slope*joineryReady,faceDirection);
            float skySide=(vec4(normal,0.)*viewMatrix).y;
            float damp=joineryRain*smoothstep(.22,.96,skySide);
            roughnessFactor*=1.-.31*damp;
            diffuseColor.rgb*=1.-.12*damp;`);
      };
    }
    for(const group of [fixed,...doorPanels]){
      for(const {material} of group.children){
        if(material.map===glaze||material.map===timber.map)
          finishSurface(material,material.map===glaze);
        if(material.map===ashlar)lakeDetail.rock(material);
      }
    }
    // The merged meshes retain separate glazing, tile and foliage materials.
    // Identify surfaces exposed to snow, leaving fire and glass independent.
    fixed.name='湖畔の建物と桟橋';
    for(const mesh of fixed.children){
      if(mesh.material.map===glaze)mesh.name='瓦屋根';
      if(mesh.material.isMeshLambertMaterial)mesh.name='軒下の花';
    }

    const porch=new T.PointLight(0xffb25a,1,7.4,1.75);
    porch.position.set(-6.03,2.467,1.06);
    const fire=new T.PointLight(0xff7421,3,8,1.72);
    fire.position.set(cx,1.444,cz);
    root.add(porch,fire);
    const firemist=halo(cx,1.03,cz,3.51,1,0xff761e);
    const flameColors = [new T.Color(0xff5411),new T.Color(0xffbf28)];
    const flameShape = new T.ConeGeometry(1,1,7,3);
    for(let i=0;i<flameShape.attributes.position.count;i++) {
      const p=flameShape.attributes.position;
      p.setX(i,p.getX(i)+.28*Math.sin(p.getY(i)*7));
    }
    const flames=new T.InstancedMesh(flameShape,new T.MeshBasicMaterial({toneMapped:false}),11);
    const flamePose=new T.Object3D();
    flames.position.set(cx,.798,cz);
    flames.instanceMatrix.setUsage(T.DynamicDrawUsage);
    flames.boundingSphere = new T.Sphere(vec(0,.52,0),1.17);
    for(let i=0;i<flames.count;i++) flames.setColorAt(i,flameColors[i%2]);
    root.add(flames);
    const smoke=[];
    for(let j=0;j<8;j++) {
      const cloud = new T.Sprite(new T.SpriteMaterial({map:kit.halo,transparent:true,depthWrite:false,color:0xfbe4cb}));
      smoke.push(cloud);
      root.add(cloud);
    }
    const sparksGeom=new T.BufferGeometry();
    const p=new T.BufferAttribute(new Float32Array(22*3),3);
    sparksGeom.setAttribute('position',p);
    const sparks=new T.Points(sparksGeom,new T.PointsMaterial({color:0xffcc6f,size:.052,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    sparks.frustumCulled=false;
    root.add(sparks);
    const threshold=kit.paint(128,256,(c,w,h)=>{
      const shade=c.createLinearGradient(0,0,0,h);
      for(const [at,color] of [[0,'#201313'],[.18,'#60331a'],[.6,'#36211e'],[.83,'#693816'],[1,'#ffbe58']])shade.addColorStop(at,color);
      c.fillStyle=shade;c.fillRect(0,0,w,h);
    });
    const inside=new T.Mesh(new T.PlaneGeometry(1.27,2.25),new T.MeshBasicMaterial({map:threshold}));
    inside.rotation.y=pi;inside.position.set(-4,1.69,2.94);root.add(inside);
    return function animateVillage(t,night=0,open=0){
      for(let i=0;i<2;i++)doorPanels[i].position.x=(i?1:-1)*.59*open;
      const pulse=Math.sin(11*t)*.12+Math.sin(t*22+.9)*.07;
      pane.emissiveIntensity=.15+2.75*night;
      bulb.emissiveIntensity=.55+night*2.95;
      coals.emissiveIntensity=1.07+pulse;
      porch.intensity=.095+night*4.71;
      fire.intensity=(.42+night*4.53)*(1+pulse);
      for (const [o,power] of lights) o.material.opacity=power*(.068+.932*night);
      firemist.material.opacity=.52+night*.54+pulse;
      for(let i=0;i<flames.count;i++) {
        const h=.98-.053*i+.145*Math.cos(t*9+i*4)+.055*Math.sin(t*19+i*2);
        const r=.215-.008*i;
        const a=i*2.4;
        flamePose.scale.set(r,h,r);
        flamePose.position.set(i*.034*Math.cos(a),h/2,i*.034*Math.sin(a));
        flamePose.rotation.set(.204*Math.sin(t*5.2+i*.77),t*.54+i,-.12*Math.cos(a));
        flamePose.updateMatrix();
        flames.setMatrixAt(i,flamePose.matrix);
      }
      flames.instanceMatrix.needsUpdate=true;
      for(let i=0;i<p.count;i++){
        const f=(t*(.39+i%6*.081)+i*.635)%1;
        p.setXYZ(i,cx+Math.sin(i*19+f*3)*(.18+f*.31),.926+f*(.83+(i%7)*.156),cz+Math.cos(i*11+f*2)*.28);
      }
      p.needsUpdate=true;
      smoke.forEach((s,i)=>{
        const a=(i/8+t*.154)%1;
        s.position.set(chimney[0]+a*a*1.3+.157*Math.sin(a*9+t),7.294+a*3.6,chimney[1]+a*.435);
        s.scale.setScalar(.71+a*3.31);
        s.material.opacity=.39*Math.sin(pi*a)*(1-night*.42);
      });
    };
  };
})();
