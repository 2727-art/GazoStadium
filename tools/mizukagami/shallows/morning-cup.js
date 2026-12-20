'use strict';
// Pottery, tea and the angler's right hand share a local millimetre scale.
// In hand, +Z faces the drinker. On the table, the foot sits exactly on y=0.
window.createMorningCup=function(kit){
 const T=THREE,{sin,cos,exp,PI,max,min,tan,sqrt}=Math,tau=PI*2;
 const root=new T.Group(),rig=new T.Group(),hand=new T.Group(),ware=new T.Group();
 root.name='湖畔の朝・手描きのマグ';root.add(rig);rig.add(hand,ware);
 const V=(...v)=>new T.Vector3(...v),clamp=v=>min(1,max(0,v));
 const fade=(x,a,b)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u);};
 const mix=(a,b,u)=>a+(b-a)*u;
 function add(parent,g,m,x=0,y=0,z=0){
   const o=new T.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o;
 }
 function oval(parent,m,x,y,z,a,b,d){
   return add(parent,new T.SphereGeometry(1,24,16).scale(a,b,d),m,x,y,z);
 }
 function tube(parent,m,r,pts,n=24){
   const line=new T.CatmullRomCurve3(pts.map(p=>V(...p)));
   return add(parent,new T.TubeGeometry(line,n,r,12),m);
 }
 function ring(parent,m,r,y,d){
   return add(parent,new T.TorusGeometry(r,d,10,88).rotateX(-PI/2),m,0,y);
 }
 function lathe(parent,m,profile){
   const g=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),96,-PI);
   const {uv,position}=g.attributes;
   for(let i=0;i<position.count;i++)uv.setY(i,clamp((position.getY(i)+46)/92));
   return add(parent,g,m);
 }
 // The glazes are fired in four colourways. A wash collects at the foot
 // and the drawn motif winds around the body with the throwing marks.
 const glazes=[
   ['#2d6471','#68afa0','#154652','#102633','#19575a'],
   ['#f2be92','#fff6d8','#fff1d5','#c96750','#803249'],
   ['#718d75','#c9dea7','#98b7a1','#497563','#214539'],
   ['#243457','#47537f','#2b385a','#1a2543','#251f3b']
 ];
 const glaze=[],surface=[];
 function pattern(k){
   return kit.paint(1024,320,(ctx,w,h)=>{
     const random=kit.rng(1093+k),g=ctx.createLinearGradient(0,0,0,h);
     glazes[k].forEach((c,i)=>g.addColorStop([0,.16,.46,.84,1][i],c));
     ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
     function line(points,color,width=2,fill=false){
       ctx.strokeStyle=ctx.fillStyle=color;ctx.lineWidth=width;ctx.beginPath();
       for(const p of points){
         if(p.length===2)ctx.lineTo(...p);
         else if(p.length===4)ctx.quadraticCurveTo(...p);
         else ctx.bezierCurveTo(...p);
       }
       if(fill)ctx.fill();else ctx.stroke();
     }
     function disc(x,y,r,c){
       ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
     }
     ctx.lineJoin=ctx.lineCap='round';
     const gold='#fdd688',bronze='#b67533',ivory='#fff7d2';
     for(let i=0;i<760;i++){
       const x=random()*w,y=random()*h;
       line([[x-85,y],[x,y+2*random(),x+85,y]],random()<.5?'#ffefca14':'#11112811',random()*1.85+.22);
     }
     for(let i=0;i<2600;i++)disc(random()*w,random()*h,.35+random()**4*1.86,random()<.5?'#37140736':'#fffbc23b');
     for(let j=0;j<3;j++){
       ctx.save();ctx.translate(163+341*j,137);ctx.scale(1,.95);
       if(k===0){
         // Gilt dawn over successive cedar ridges, and ripples below.
         disc(4,-18,42,'#de933c');disc(4,-19,39,gold);
         disc(4,-17,32,'#ffdd8f');
         for(let m=0;m<3;m++){
           const p=[];
           for(let i=0;i<=45;i++){
             const x=-185+i*8;
             const y=9+22*m+16*sin(x*.051+m)+7*cos(x*.117)+5*random();
             p.push([x,y]);
           }
           line([...p,[175,92],[-185,92]],['#407e78','#205d62','#122f43'][m],2,true);
           line(p,gold,2.1);
         }
         for(let i=0;i<28;i++){
           const x=random()*314-157,y=55+random()*33;
           line([[x,y],[x+5+random()*29,y]],random()<.8?gold:'#4cb7ad',1.3);
         }
         for(const x of [-85,-69,-55,54,69,88,104]){
           const y=x<0?30:27;
           const n=x===69||x===-85?6:4;
           line([[x,y],[x,y-11*n]],gold);
           for(let i=0;i<n;i++){
             const a=y-11*n+10*i,d=6+i*1.5;
             line([[x,a],[x-4,a+7,x-d,a+11],[x,a+8],[x+d,a+11],[x,a]],gold,1,true);
           }
         }
         for(const [x,y] of [[-56,-57],[-31,-69],[47,-37]]){
           line([[x-12,y-5],[x-4,y-4,x,y+1],[x+6,y-6,x+12,y-6]],ivory,2.7);
         }
       }else{
         const twig=k===1?'#864135':k===2?'#225038':gold;
         line([[-170,64],[-71,27,-48,-45,64,-52]],twig,5.2);
         line([[173,75],[88,53,45,2,-70,-8]],twig,3.4);
         for(const [x,y,a] of [[-54,3,-2],[-36,-17,-1.47],[26,-46,-.56],[44,17,.49],[84,39,-.22],[-94,25,.79]]){
           ctx.save();ctx.translate(x,y);ctx.rotate(a);
           for(let m=0;m<2;m++){
             ctx.rotate(.58);const l=(k===2?72:41)+random()*15;
             line([[0,0],[l*.23,-13,l*.68,-12,l,0],[l*.37,6,l*.26,15,0,0]],
               (k===1?['#b39547','#698366']:k===2?['#1e6a50','#527b45']:['#46b09e','#287e64'])[m],1,true);
             line([[0,0],[l*.7,-3,l*.9,0]],gold,1.5);
           }
           ctx.restore();
         }
         for(const [x,y,r] of [[-61,2,27],[7,-38,31],[10,24,21],[76,31,24]]){
           if(k===3){
             disc(x,y,r,'#e58a14');disc(x-1,y-2,r*.94,'#ffbb36');disc(x-6,y-10,r*.23,'#fff481');
           }else if(k===1)for(let i=0;i<5;i++){
             ctx.save();ctx.translate(x,y);ctx.rotate(i*tau/5);
             line([[0,0],[-.48*r,-.36*r,-.41*r,-r,-3,-r],[0,-r*.84],[3,-r],[r*.51,-r,r*.37,-.2*r,0,0]],i%2?'#f49490':'#dc575d',1,true);
             line([[0,0],[0,-r*.48]],ivory);disc(0,-r*.4,1.6,ivory);
             ctx.restore();
           }else{
             line([[x-11,y-6],[x,y+1,x+13,y-6]],gold,4);
             line([[x-12,y+1],[x,y+8,x+12,y+1]],gold,2);
           }
           disc(x,y,4,gold);
         }
       }
       for(let i=0;i<46;i++)disc(random()*336-168,random()*163-82,.6+2*random(),random()<.6?gold:ivory);
       ctx.restore();
     }
     for(const [y,l,c] of [[22,6,bronze],[20,3,gold],[32,1.6,ivory],[237,3,gold],[244,1.6,ivory]]){
       line([[0,y],[w,y]],c,l);
     }
     for(let i=0;i<64;i++)disc(i*16,250,1.7,gold);
   });
 }
 // The coffee cream, rosetta and floating leaf flecks are surface pigment.
 // The liquid itself has a raised meniscus, dynamic normals and small waves.
 function brew(k){
   return kit.paint(512,512,c=>{
     const random=kit.rng(1409+k),g=c.createRadialGradient(256,268,5,256,256,256);
     const palette=[['#562109','#291104','#421605','#b06321','#dec488'],
       ['#ebb874','#c58142','#bf7839','#f5c98a','#fbe1c5'],
       ['#a2b843','#8ba122','#808227','#b8b441','#eeea93'],
       ['#ffc637','#db7406','#d77915','#e29614','#ffda3a']][k];
     palette.forEach((col,i)=>g.addColorStop([0,.45,.80,.967,1][i],col));
     c.fillStyle=g;c.fillRect(0,0,512,512);c.translate(256,256);
     const spot=(x,y,r,col)=>{c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=col;c.fill();};
     for(let i=0;i<1800;i++){
       const a=random()*tau,r=249-(random()**2)*(k===0?79:28);
       spot(cos(a)*r,sin(a)*r,random()**3*4.7+.7,k===0?'#d5a15d6b':'#fff3ad7f');
     }
     if(k===1){
       // Heart-shaped feathers drawn out by the last pass of the pour.
       c.scale(1,.91);
       for(let i=0;i<8;i++)for(const sign of [-1,1]){
         const a=1-i*.085,x=211*a,y=57-i*21;
         c.beginPath();c.moveTo(0,y+139*a);
         c.bezierCurveTo(sign*x*.55,y+115*a,sign*x,y+4,sign*x*.74,y-50*a);
         c.bezierCurveTo(sign*x*.96,y+41*a,sign*x*.34,y+51*a,0,y+89*a);
         c.fillStyle='#fff9de';c.fill();
       }
       c.fillStyle='#fff9e7';
       c.beginPath();c.moveTo(0,-42);c.bezierCurveTo(-105,-161,-37,-201,0,-144);
       c.bezierCurveTo(39,-202,102,-155,0,-42);c.fill();
       c.beginPath();c.moveTo(0,209);c.quadraticCurveTo(-16,-87,0,-94);
       c.quadraticCurveTo(22,-74,0,209);c.fill();
     }
     for(let i=0;i<3900;i++)spot(random()*510-255,random()*510-255,.3+random()**4*1.55,random()<.56?'#fffbce33':'#43120424');
     for(let i=0;i<67;i++){
       const a=random()*tau,r=248-random()**3*89,d=random()**3*7+1,x=r*cos(a),y=r*sin(a);
       spot(x,y,d,'#65370b99');spot(x+.5,y-1,d*.85,palette[3]);spot(x-1,y-2,d*.34,'#fffad8');
     }
   });
 }
 // Local glaze lobes pick out the long reflection of the window and
 // the fine pinstripes, even under the eaves in the overcast palette.
 const dawn={value:new T.Vector2()};
 function ceramic(color,sheen,metal=0,tea=false){
   const m=new T.MeshStandardMaterial({color,roughness:metal?.23:.35,metalness:metal});
   m.onBeforeCompile=shader=>{
     if(tea){
       shader.uniforms.brewDawn=dawn;
       shader.fragmentShader='uniform vec2 brewDawn;\n'+shader.fragmentShader;
     }
     shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
       vec3 v=normalize(vViewPosition);
       vec3 refl=reflect(-v,normal);
       float grazing=pow(1.-abs(dot(v,normal)),3.);
       float keyLight=pow(max(0.,dot(refl,normalize(vec3(-.74,.29,.66)))),23.);
       float strip=pow(abs(refl.x),31.)*(.31+.5*refl.y);
       vec3 gloss=vec3(1.,.79,.52)*(keyLight+strip)+
         vec3(.57,.79,1.)*(.16+.61*grazing);
       outgoingLight+=gloss*${sheen.toFixed(3)}+diffuseColor.rgb*.145;
       ${tea?`
         // The lake and the tea share the same moving sun and skylight.
         // Allow the ripples to break up the highlights as the cup tips.
         #if NUM_DIR_LIGHTS > 0
           float m=clamp(dot(refl,directionalLights[0].direction),0.,1.);
           float gleam=pow(m,32.)*.08+pow(m,318.)*.47;
           outgoingLight+=directionalLights[0].color*gleam*brewDawn.x;
         #endif
         #if NUM_HEMI_LIGHTS > 0
           float sky=smoothstep(-.05,.8,refl.y);
           outgoingLight+=hemisphereLights[0].skyColor*sky*(.026+.12*grazing)*brewDawn.y;
         #endif
       `:''}
       #include <opaque_fragment>
     `);
   };
   m.customProgramCacheKey=()=>String(sheen)+(tea?'-brew':'');
   return m;
 }
 const gold=ceramic(0xf4a43f,.67,.51),ivory=ceramic(0xffebbb,.22);
 const enamel=ceramic(0xffffff,.23),grip=ceramic(0xffffff,.24);
 const liquid=ceramic(0xffffff,.21,0,true);
 // Keep cache use proportional to the number of drinks actually seen.
 function pour(k){
   if(!glaze[k]){glaze[k]=pattern(k);surface[k]=brew(k);}
   enamel.map=glaze[k];grip.color.set(glazes[k][3]);liquid.map=surface[k];
   zest.visible=k===3;
 }
 lathe(ware,enamel,[[0,-46],[31,-46],[33,-45],[34,-41],[38,-40],[42,-38],[47,-34],
   [50,-29],[52,-22],[53,-12],[53.6,18],[54,33],[54.5,38],[56,43],[55.75,44.3],[54.2,45]]);
 lathe(ware,ivory,[[54.6,45],[53,46],[52,45.7],[51.4,45],[51,43],[50.2,39],
   [49.9,31],[49.7,2],[49,-22],[46,-29],[40,-33],[0,-33]]);
 ring(ware,gold,54,44.41,1.78);ring(ware,gold,51.45,42.8,.64);
 ring(ware,gold,37,-40,1.02);ring(ware,gold,54.49,35,.77);
 // A broad oval handle provides room for the fingertips behind it.
 tube(ware,grip,6.5,[[53,26,0],[68,30,0],[82,25,0],[88,11,0],[84,-6,0],[71,-20,0],[53,-28,0]],34);
 tube(ware,gold,.93,[[53,30.4,2.34],[69,35.55,3.3],[85,29.57,3.75],[93.1,11,3.87],[88.6,-8,3.81],[73,-25.5,3.41],[52,-33.25,2.47]],34);
 for(const y of [-27,26]){
   oval(ware,grip,54.3,y,0,3,9.2,8.6);
   oval(ware,gold,54.8,y,0,2.6,10.4,9.7);
 }
 const edge=80,levels=[0,6,11,16,21,26,31,35,39,42,44,46,47,48,48.75,49.6,50,51];
 const disk=new T.BufferGeometry(),pos=[],uv=[],indices=[];
 for(let i=0;i<levels.length;i++)for(let j=0;j<edge;j++){
   const a=tau*j/edge,x=levels[i]*sin(a),z=levels[i]*cos(a);
   pos.push(x,34,z);uv.push(.5+x/100,.5-z/100);
   const n=i*edge+j,b=i*edge+(j+1)%edge;
   if(i)indices.push(n-edge,n,b,b,b-edge,n-edge);
 }
 disk.setIndex(indices);
 const points=new T.Float32BufferAttribute(pos,3);disk.setAttribute('position',points);
 disk.setAttribute('uv',new T.Float32BufferAttribute(uv,2));disk.computeVertexNormals();
 add(rig,disk,liquid);
 // A cut citrus slice has a thick translucent pith, radial sections,
 // and tear-shaped juice vesicles. The rind sits just proud of the tea.
 const zest=new T.Group();rig.add(zest);
 const pulp=kit.paint(320,320,c=>{
   c.translate(160,160);c.fillStyle='#fff6b7';c.fillRect(-160,-160,320,320);
   const rnd=kit.rng(8314),delta=tau/9;
   for(let j=0;j<9;j++){
     c.rotate(delta);c.beginPath();c.moveTo(8,0);
     c.arc(0,0,143,-delta*.465,delta*.465);c.closePath();c.fillStyle=j%2?'#ffb416':'#ff9f07';c.fill();
     for(let i=0;i<400;i++){
       c.save();c.rotate((rnd()-.5)*.60);
       c.beginPath();c.ellipse(21+rnd()*111,0,3+rnd()*10,.4+rnd()*2.4,0,0,tau);
       c.fillStyle=rnd()<.5?'#f88c1048':'#fff3a34c';c.fill();c.restore();
     }
   }
 });
 const juice=ceramic(0xffffff,.17);juice.map=pulp;
 add(zest,new T.CircleGeometry(21.3,64).rotateX(-PI/2),juice,0,1.15);
 ring(zest,ceramic(0xff9605,.31),21.8,.18,1.4);
 const leaf=ceramic(0x4f9f42,.19);
 for(const side of [-1,1]){
   oval(zest,leaf,-21+side*3,2.16,13,4.5,1.43,10.4).rotation.y=side*.55;
   tube(zest,ivory,.22,[[-21,3.39,20],[-21+side*3,3.67,13],[-21+side*8.4,3.11,6]],9);
 }
 function slosh(t,pitch,bob,surge){
   // Keep the surface nearly level as the vessel tips forward.
   const slope=tan(pitch)+surge,level=34.2-max(0,slope*50-8);
   for(let i=0;i<levels.length;i++){
     const r=levels[i],rise=1.65*(r/51)**19;
     const wave=.18*cos(t*4.1-r*.39)+.12*sin(t*6.4-r*.23);
     for(let j=0;j<edge;j++){
       const n=i*edge+j,x=points.getX(n),z=points.getZ(n);
       points.setY(n,level+rise+z*slope+wave+bob*(.29*sin(x*.24+t*3)+.24*sin(.19*z+t*4.1)));
     }
   }
   points.needsUpdate=true;disk.computeVertexNormals();
   if(zest.visible){
     const x=10+1.7*sin(.92*t),z=-9+.98*sin(t*1.19);
     zest.position.set(x,level+z*slope,z);zest.rotation.set(-pitch-surge,.32+.14*sin(t*.66),.024*cos(t),'XYZ');
   }
   return level-5*slope;
 }
 // A translucent steam plume curls up from the rim.
 const vapor=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
   uniforms:{clock:{value:0},power:{value:0},wind:{value:0},light:{value:new T.Vector4(.96,.91,.81,0)}},
   vertexShader:`varying vec2 q;uniform float wind,clock;
     void main(){
       q=uv;vec3 plume=position;
       // Drift increases as the plume rises out from behind the rim.
       plume.x+=wind*q.y*q.y*(.68+.32*sin(clock*1.4-q.y*5.));
       gl_Position=projectionMatrix*modelViewMatrix*vec4(plume,1.);
     }`,
   fragmentShader:`
     varying vec2 q;uniform float clock,power;uniform vec4 light;
     void main(){
       // Edge samples on an MSAA render target can extrapolate past the quad.
       float y=clamp(q.y,0.,1.),x=q.x-.5,stream=0.;
       for(int i=0;i<3;i++){
         float n=float(i),a=clock*(1.25+.18*n)-y*10.+n*4.2;
         float u=x+(n-1.)*.148+.048*sin(a)+y*(.074*cos(a*1.71)+.13*sin(.68*a));
         float w=(.042+.067*y+.017*cos(a*1.13))*(1.-.39*light.a);
         stream+=exp(-u*u/(w*w))*(.65+.35*cos(a*.65));
       }
       float density=smoothstep(0.,.12,y)*pow(1.-y,1.24);
       // Slender, backlit wisps stay legible against a silver lake without
       // veiling the latte pattern at the base of the steam.
       density*=1.+light.a*(.66*smoothstep(.04,.45,y)-.23);
       gl_FragColor=vec4(light.rgb,clamp(power*density*stream*.78,0.,1.));
     }`});
 const steam=add(rig,new T.PlaneGeometry(135,176,1,12),vapor,0,121,-5);
 steam.renderOrder=3;
 // The thumb bears on the upper handle. The fingers wrap in from behind,
 // between the ceramic body and the loop. A leather half-glove covers the palm.
 const cloth=c=>new T.MeshStandardMaterial({color:c,roughness:.85});
 const leather=cloth(0x854528),lining=cloth(0x532826),welt=cloth(0xc37844),teal=cloth(0x186568),sea=cloth(0x143a3f);
 const skin=new T.MeshStandardMaterial({roughness:.64,vertexColors:true});
 // Anatomical rings use the local tangent of each phalanx. The nail is
 // a thin convex cap on those same rings rather than a disk on the tip.
 function finger(rows,thumb=false){
   const P=rows.map(r=>V(...r));
   const up=V(0,thumb?-1:1,0);
   const frames=P.map((p,i)=>{
     const tangent=P[min(i+1,P.length-1)].clone().sub(P[max(0,i-1)]).normalize();
     const n=tangent.clone().cross(up).normalize();
     return [n,n.clone().cross(tangent)];
   });
   function sweep(nail){
     const lines=nail?rows.slice(-7,-1):rows,n=nail?11:18;
     const position=[],color=[],idx=[];
     for(let j=0;j<lines.length;j++){
       const index=nail?j+rows.length-7:j,[x,y,z,r,hex]=lines[j];
       const [nrm,high]=frames[index];
       for(let i=0;i<=n;i++){
         const a=nail?(i*2/n-1)*[.34,.69,.78,.76,.64,.32][j]+(thumb?-.87:.03):tau*i/n;
         const v=P[index].clone().addScaledVector(nrm,(nail?r+.24:r)*cos(a)).addScaledVector(high,(nail?r+.23:r)*sin(a)*.942);
         position.push(v.x,v.y,v.z);
         const tint=new T.Color(nail?[0xe48d6c,0xffb691,0xffc69b,0xffc79d,0xffddb8,0xffdfba][j]:hex);
         tint.multiplyScalar(.92+.08*cos(a-.61));
         color.push(tint.r,tint.g,tint.b);
         const u=j*(n+1)+i;
         if(i<n&&j)idx.push(u-n-1,u,u+1,u-n-1,u+1,u-n);
       }
     }
     const g=new T.BufferGeometry();
     g.setAttribute('position',new T.Float32BufferAttribute(position,3));
     g.setAttribute('color',new T.Float32BufferAttribute(color,3));
     g.setIndex(idx);g.computeVertexNormals();add(hand,g,skin);
   }
   sweep(false);sweep(true);
 }
 const blush=0xf09566,peach=0xffc08d,tanSkin=0xd97848;
 oval(hand,leather,109,-6,9,24,40,31).rotation.z=.38;
 oval(hand,leather,112,-16,28,26,30,25).rotation.z=.62;
 for(let i=0;i<4;i++){
   const y=[14,-2,-19,-34][i],x=[67,66,74,78][i],r=[8.65,8.6,8.2,7.2][i];
   tube(hand,leather,r+2,[[111,y+4,-1],[102,y,-16],[91,y,-19]]);
   tube(hand,lining,r+1.8,[[95,y,-19],[90,y,-19]],3);
   finger([[92,y,-19,r,tanSkin],[x+10,y,-18,r,peach],[x+3,y,-14,r*.98,blush],
     [x,y,-8,r*.97,blush],[x,y,0,r,peach],[x+.5,y,7,r*.89,peach],[x+2,y,12,r*.94,blush],
     [x+5,y,15,r,blush],[x+9,y,17,r*.94,peach],[x+12,y,17,r*.91,peach],
     [x+15,y,17,r*.88,peach],[x+18,y,16,r*.77,blush],[x+20,y,15,r*.55,blush],
     [x+21,y,14,r*.25,peach],[x+21.8,y,13,.1,peach]]);
 }
 tube(hand,leather,17,[[123,-14,31],[110,1,34],[98,13,26]]);
 tube(hand,lining,16,[[105,6,31],[98,13,26]],7);
 tube(hand,welt,16.05,[[103,8,29],[101,10,28]],3);
 finger([[108,4,31,13,tanSkin],[101,10,27,12.5,tanSkin],[96,15,24,12.1,peach],
   [91,20,21,11.4,peach],[88,22,20,11.3,blush],[86,23,19,11.4,blush],
   [83,24.5,18,10.9,peach],[80,26,16,10.5,peach],[77,28,14.5,10.4,peach],
   [74,30,13,10.2,peach],[71,31.3,12,9.8,peach],[68,32.4,11,8.5,blush],
   [65,33.4,10,6.3,blush],[63,34,9,3.3,peach],[62,34,8.7,.1,peach]],true);
 // Raised welt and rivets holding the thumb gusset to the leather cuff.
 tube(hand,lining,1.35,[[96,12,44],[103,1,50],[112,-8,53.5],[122,-15,51.3]]);
 tube(hand,welt,.84,[[96,11,45],[103,0,51],[112,-9,54.4],[122,-16,52.5]]);
 for(let i=0;i<6;i++){
   const a=i/5;
   oval(hand,welt,99+18*a,3-19*a,49+4.5*sin(PI*a),.8,1.55,1.1).rotation.z=-.62;
 }
 const sleeve=new T.Group();hand.add(sleeve);sleeve.position.set(116,-18,26);
 sleeve.quaternion.setFromUnitVectors(V(0,1,0),V(.79,-.72,.44).normalize());
 function cuff(m,r,y,d,h){
   add(sleeve,new T.CylinderGeometry(d,r,h,36),m,0,y);
 }
 cuff(leather,27,14,35,44);
 cuff(lining,31,18,35,14);cuff(gold,33,17,35,4.5);
 cuff(sea,39,29,42,10);
 cuff(teal,41,171,57,280);cuff(sea,42,46,44,21);
 for(const y of [32,37,54,59])ring(sleeve,gold,42.5+(y>49?1.1:0),y,1.2);
 for(let j=0;j<18;j++){
   const a=tau*j/18;
   oval(sleeve,welt,43*sin(a),46,43*cos(a),1.9,5.7,1.9);
 }
 kit.batch(hand);
 hand.traverse(m=>{m.castShadow=m.receiveShadow=false;});
 let drink=-1;
 // Colder air reveals a taller trail of condensed vapour. The sheltered
 // side of the terrace keeps it relatively still on foggy mornings.
 const heat=[1.08,.82,1.19,1.44],moisture=[1,1.14,1.06,1.16,1.05];
 const current=[33,12,45,28,37],shine=[1,.28,.09,.19,.42];
 const daylight=[1,.96,.58,.11],mistLight=[1,.94,.81,.52];
 const mist=[V(1,.91,.81),V(1,.96,.86),V(1,.86,.71),V(.91,.94,1)];
 const cloud=V(.89,.94,1),backlight=V();
 function refresh(t,k,calm,level,tilt,climate,surge=0){
   if(k!==drink){drink=k;pour(k);}
   const u=vapor.uniforms;
   let density=1;
   if(climate){
     const {season,weather,time=0}=climate;
     const b=window.lakeClimate?.blend();
     const sky=a=>b?a[b.fromWeather]+(a[b.weather]-a[b.fromWeather])*b.weatherMix:a[weather];
     const light=a=>b&&!climate.dawn?a[b.fromTime]+(a[b.time]-a[b.fromTime])*b.timeMix:a[time];
     density=heat[season]*sky(moisture);
     const sun=sky(shine)*light(daylight);
     dawn.value.set(sun,.62+.27*(1-sun));
     backlight.copy(mist[season]).lerp(cloud,.63*(1-sun)).multiplyScalar((1.42+.21*density)*light(mistLight));
     u.light.value.set(backlight.x,backlight.y,backlight.z,1);
     u.wind.value=calm?0:sky(current)*(.45+sin(t*.64));
   }else{
     dawn.value.set(0,0);
     u.light.value.set(.96,.91,.81,0);u.wind.value=0;
   }
   const height=slosh(t,tilt,calm?.12:1,surge);
   steam.scale.y=1+.53*(density-1);
   const half=88*steam.scale.y;
   steam.position.y=climate?height+half*cos(tilt):121;
   steam.rotation.x=-tilt;steam.position.z=-5-(climate?half:86)*sin(tilt);
   u.clock.value=t*(calm?.55:1);
   u.power.value=level*.49*density;
 }
 const axis=V(),zero=V(),up=V(0,1,0),basis=new T.Matrix4();
 function update(t,cam,k,p=0,calm=false,visible=true,lower=0,climate=null){
   root.visible=visible;
   if(!visible)return;
   hand.visible=true;
   root.position.copy(cam.position);root.quaternion.copy(cam.quaternion);
   const lift=fade(p,.032,.435)*(1-fade(p,.64,.965));
   const tip=fade(p,.34,.567)*(1-fade(p,.60,.77));
   const aspect=cam.aspect,h=1/cam.projectionMatrix.elements[5];
   const col=fade(aspect,.48,1.45),d=mix(365,mix(178,151,col),lift);
   const scale=min(1.14,max(.48,min(1.04,aspect*.93+.17)))*h/.57735;
   const sway=calm?0:1-lift;
   const x=mix(mix(.158,.185,col),mix(.127,.027,col),lift)+sway*.003*sin(t*1.08);
   const y=mix(.213,.207,col)+lower*(1-lift)-mix(.046,.11,col)*sin(lift*PI)+.075*lift+.079*tip+sway*.004*sin(2.06*t);
   axis.set(x*2*aspect*h*d,-y*2*h*d,-d);
   rig.position.copy(axis).multiplyScalar(.001);rig.scale.setScalar(.001*scale);
   basis.lookAt(zero,axis,up);
   rig.quaternion.setFromRotationMatrix(basis);
   const tilt=.49*tip;
   rig.rotateX(.554+tilt+.009*sway*sin(t*2.49));
   rig.rotateY(-.178+.012*sway*cos(.69*t));
   // A small recoil of the wrist and a damped standing wave in the drink
   // as the hand slows down. Both settle before the next sip is available.
   let surge=0;
   if(climate&&!calm&&p>0){
     const w=clamp((p-.67)/.33);
     rig.rotateZ(-.028*sin(PI*lift)+.012*sin(2*PI*w)*(1-w));
     surge=.034*sin(tau*w*2.3)*(1-w)**2-.014*sin(tau*lift);
   }
   refresh(t,k,calm,1-.87*lift,tilt,climate,surge);
 }
 function place(t,k,calm=false,climate=null){
   root.visible=true;hand.visible=false;
   root.position.set(0,0,0);root.quaternion.identity();
   rig.position.set(0,.046,0);rig.scale.setScalar(.001);rig.quaternion.identity();
   refresh(t,k,calm,1,0,climate);
 }
 return {root,update,place};
};
