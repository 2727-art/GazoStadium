'use strict';
// Seven independent mounts, numbered from the tea table to the daybed
// and the workbench. A wall owns its joinery and the prints behind glass.
window.createCabinPhotos=function(kit,walls,props,cat){
 const T=THREE,{PI,cos,sin,atan2,max,min,hypot}=Math;
 const [west,east]=walls,bench=props.pieces[4];
 const along=2.504,level=1.624,depth=.022,glass=.021,scale=.402;
 const base=1.195,sill=1.55;
 const cube=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,14,10);
 function mesh(parent,geo,mat,x,y,z,w=1,h=1,d=1){
   const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(w,h,d);
   parent.add(m);return m;
 }
 const bar=(parent,...a)=>mesh(parent,cube,...a);
 const bead=(parent,...a)=>mesh(parent,sphere,...a);
 function rails(parent,x,y,w,h){
   return (m,inset,t,z,d)=>{
     for(const s of [-1,1]){
       bar(parent,m,x,y+s*(h-2*inset-t)/2,z,w-2*inset,t,d);
       bar(parent,m,x+s*(w-2*inset-t)/2,y,z,t,h-2*(inset+t),d);
     }
   };
 }
 const inks=['#8c3143','#135244','#94371a','#2c456a'];
 // Each piece of paper has its own inked seasonal seal below the photograph.
 function seal(c,i,x,y,r){
   c.save();c.fillStyle=c.strokeStyle=inks[i];c.translate(x,y);c.scale(r,r);
   c.lineWidth=.122;c.lineCap='round';
   if(i===0){
     for(let k=0;k<5;k++){
       c.beginPath();c.moveTo(0,-.09);c.bezierCurveTo(-.63,-.39,-.29,-1.1,-.11,-.97);
       c.lineTo(0,-.82);c.lineTo(.11,-.97);c.bezierCurveTo(.29,-1.1,.63,-.39,0,-.09);c.fill();c.rotate(2*PI/5);
     }
   }else if(i===1){
     for(let j=-1;j<=1;j++){
       c.beginPath();c.moveTo(-1,j*.46);c.bezierCurveTo(-.29,-.7+j*.46,.29,.7+j*.46,1,j*.46);c.stroke();
     }
   }else if(i===2){
     c.fill(new Path2D('M0 .42L-.86 .64L-.64 .14L-1 -.35L-.52 -.22L-.59 -.8L-.21 -.37L0 -1.14L.21 -.37L.59 -.8L.52 -.22L1 -.35L.64 .14L.86 .64Z'));
     c.fillRect(-.07,.34,.14,.66);
   }else for(let k=0;k<6;k++){
     c.beginPath();c.moveTo(0,0);c.lineTo(0,-1);c.moveTo(-.24,-.79);c.lineTo(0,-.55);c.lineTo(.24,-.79);c.stroke();c.rotate(PI/3);
   }
   c.restore();
 }
 // The caption and seal follow the photograph, never the slot number.
 // Fit portraits and landscapes to the mat without cropping the scene.
 function mount(parent,slot,w,h,x,y,z){
   const {entry,img,index,season}=slot;
   const single=index===0,quad=index>=3,px=single?1450:quad?1610:1670;
   const tex=kit.paint(Math.round(w*px),Math.round(h*px),(c,W,H)=>{
     const rnd=kit.rng(3071+index);
     const paper=c.createLinearGradient(0,0,W*.15,H);
     paper.addColorStop(0,'#dcb786');paper.addColorStop(.08,'#fff5da');
     paper.addColorStop(.86,'#fff2d5');paper.addColorStop(1,'#ebcf9f');
     c.fillStyle=paper;c.fillRect(0,0,W,H);
     c.fillStyle='#5a2c1915';
     for(let j=0;j<W*H*.012;j++)c.fillRect(W*rnd(),H*rnd(),1+3*rnd(),.7+rnd());
     c.strokeStyle='#ad8251';c.lineWidth=2;c.strokeRect(11,11,W-22,H-22);
     const cx=W/2;
     if(!img){
       // A small blind-stamped blossom marks a vacant mount.
       c.globalAlpha=.24;seal(c,0,cx,H/2,min(W,H)*.095);
       return;
     }
     const pad=single?104:quad?39:62,offset=single?116:80;
     const fit=min((W-pad)/img.width,(H-pad-offset)/img.height);
     const a=fit*img.width,b=fit*img.height,u=(W-a)/2,v=(H-b-offset)/2;
     c.fillStyle='#bd925b';c.fillRect(u-5,v-5,a+10,b+10);
     c.fillStyle='#4d291a';c.fillRect(u-2,v-2,a+4,b+4);
     c.imageSmoothingQuality='high';c.drawImage(img,u,v,a,b);
     const cy=H-(single?71:quad?49:60),name=lakeCycle.seasons[season];
     c.textAlign='center';c.textBaseline='middle';c.fillStyle='#57341e';
     if(quad&&name){
       c.fillStyle=inks[season];c.font='700 67px "Yu Mincho","Hiragino Mincho ProN",serif';
       c.fillText(name,cx,cy+4);
       for(const s of [-1,1]){
         seal(c,season,cx+s*76,cy,21);
         c.fillStyle='#bf9252';c.fillRect(cx+s*119,cy-1,s*(cx-157),2);
       }
       return;
     }
     const place=entry.spot||entry.title||'湖畔',time=lakeCycle.times[entry.time]||'';
     const age=['子猫','若猫','成猫'][entry.form];
     const label=single?[place,name&&time?name+'の'+time:time].filter(Boolean).join('　·　'):
       quad||!age?place:age+(entry.level?'　Lv.'+entry.level:'');
     const size=min(single?56:52,W/(label.length+3));
     c.font='600 '+size+'px "Yu Mincho","Hiragino Mincho ProN",serif';
     c.fillText(label,cx,cy+3,W-96);
     const margin=(W-c.measureText(label).width)/2;
     if(margin>62)for(const side of [-1,1]){
       c.save();c.translate(side<0?margin:W-margin,cy);c.scale(side,1);
       c.fillStyle='#ae7334';c.fillRect(33,-1,margin-60,2);
       c.translate(24,0);c.rotate(PI/4);c.fillRect(-8,-8,16,16);
       c.fillStyle='#813421';c.fillRect(-4,-4,8,8);c.restore();
     }
   });
   tex.wrapS=tex.wrapT=T.ClampToEdgeWrapping;
   // Undo the room's tone curve on the already developed print. At an
   // oblique angle, light from the window glances off the right of the glass.
   const mat=new T.ShaderMaterial({
     uniforms:{printMap:{value:tex}},
     vertexShader:`varying vec2 q;varying vec3 eye;
       void main(){
         q=uv;
         vec4 world=modelMatrix*vec4(position,1.);
         eye=cameraPosition-world.xyz;
         gl_Position=projectionMatrix*viewMatrix*world;
       }`,
     fragmentShader:`varying vec2 q;varying vec3 eye;
       uniform sampler2D printMap;
       void main(){
         vec3 c=texture2D(printMap,q).rgb;
         c=mix(vec3(dot(c,vec3(.23,.67,.10))),c,.96)*vec3(.986,.968,.939);
         vec3 a=2.28-2.25*c,b=.20-.66*c;
         c=min(vec3(1.9),(sqrt(b*b+.76*a*c)-b)/(2.*a));
         float gleam=smoothstep(1.14,1.63,q.y+.64*q.x+.56*normalize(eye).z);
         gl_FragColor=vec4(c+vec3(.023,.027,.028)*gleam,1.);
       }`
   });
   mesh(parent,new T.PlaneGeometry(w,h),mat,x,y,z);
   // Keep the glass plane's coordinates before batching the hinged leaves.
   const edge=single?.062:quad?.024:.042;
   slot.parent=parent;slot.center=new T.Vector3(x,y,z);
   slot.bounds=new T.Box3(new T.Vector3(x-w/2-edge,y-h/2-edge,z-.018),new T.Vector3(x+w/2+edge,y+h/2+edge,z+.018));
 }
 // A 71 cm gap between the shoji and the west window post.
 function single([slot]){
   const g=new T.Group();
   g.name='茶卓の額縁';
   const nut=kit.wood(0x79351c),dark=kit.wood(0x401c12),oak=kit.wood(0xb36634);
   const brass=new T.MeshStandardMaterial({color:0xffcb78,metalness:.43,roughness:.34,emissive:0xb9701f,emissiveIntensity:.33});
   const enamel=new T.MeshStandardMaterial({color:0x153f45,metalness:.16,roughness:.3});
   const ember=new T.MeshStandardMaterial({color:0xd24c19,emissive:0xc23706,emissiveIntensity:.72});
   const r=slot.ratio||1.6,iw=min(1.332,.872*r),ih=iw/r;
   const w=max(.512,iw+.072),h=max(.58,ih+.148),W=w+.126,H=h+.126;
   const peg=(m,x,y,z,r,d)=>mesh(g,new T.CylinderGeometry(r,r,d,36),m,x,y,z).rotation.x=PI/2;
   // Splayed hanging wire and a bronze pin below the upper beam.
   const hook=.663*H;
   for(const s of [-1,1]){
     const dx=s*W*.346,dy=hook-H/2;
     bar(g,dark,dx/2,hook-dy/2,-.032,.01,Math.hypot(dx,dy),.008).rotation.z=Math.atan2(dx,dy);
   }
   peg(dark,0,hook,-.035,.025,.04);bead(g,brass,0,hook,-.015,.017,.017,.008);
   bar(g,dark,0,0,-.018,W,H,.071);
   const rail=rails(g,0,0,W,H);
   rail(nut,0,.058,.024,.024);
   rail(oak,.002,.028,.039,.015);
   rail(brass,.006,.002,.047,.004);
   rail(nut,.011,.015,.048,.012);
   rail(brass,.028,.004,.044,.007);
   rail(enamel,.033,.019,.037,.009);
   rail(brass,.051,.003,.043,.006);
   rail(dark,.055,.009,.024,.013);
   rail(brass,.06,.002,.032,.003);
   for(const sx of [-1,1])for(const sy of [-1,1]){
     // Pinned corners with inlaid sprigs on both rails.
     const x=sx*(W*.5-.021),y=sy*(H*.5-.021);
     bar(g,brass,x-sx*.041,y,.055,.107,.009,.007);
     bar(g,brass,x,y-sy*.041,.055,.009,.107,.007);
     bar(g,brass,x,y,.059,.032,.032,.006).rotation.z=PI/4;
     bar(g,enamel,x,y,.064,.024,.024,.006).rotation.z=PI/4;
     bead(g,brass,x,y,.069,.008,.008,.005);
     for(const a of [0,1])for(let i=0;i<5;i++){
       const t=.057+i*.022,d=.021+(i%2?.003:-.003);
       const leaf=bead(g,brass,x-sx*(a?d:t),y-sy*(a?t:d),.043,.009,.0023,.002);
       leaf.rotation.z=a*PI/2+sx*sy*(i%2?.38:-.38);
     }
   }
   // One enamel badge for the flame, one for the cat.
   for(const side of [-1,1]){
     const y=side*(H*.5-.029);
     peg(dark,0,y,.051,.05,.025);peg(brass,0,y,.063,.047,.009);peg(enamel,0,y,.069,.042,.007);
     for(const s of [-1,1]){
       bar(g,brass,s*.076,y,.055,.076,.006,.006);
       bar(g,brass,s*.118,y,.057,.013,.013,.005).rotation.z=PI/4;
       bead(g,brass,s*.144,y,.057,.004,.004,.003);
     }
     if(side<0){
       bead(g,brass,0,y-.011,.074,.017,.015,.005);
       for(const s of [-1,1]){
         bead(g,brass,s*.01,y-.016,.075,.011,.01,.004);
         bead(g,brass,s*.01,y+.016,.075,.007,.011,.004).rotation.z=-s*.15;
         bead(g,brass,s*.024,y+.004,.075,.006,.01,.004).rotation.z=-s*.46;
       }
     }else{
       const flame=new T.Shape();
       flame.moveTo(0,-.013);flame.bezierCurveTo(-.019,-.013,-.026,0,-.017,.017);
       flame.quadraticCurveTo(-.016,.009,-.011,.007);flame.bezierCurveTo(-.011,.022,.003,.022,0,.034);
       flame.quadraticCurveTo(.012,.025,.013,.009);flame.quadraticCurveTo(.018,.013,.018,.019);
       flame.bezierCurveTo(.025,.003,.021,-.013,0,-.013);
       const shape=new T.ShapeGeometry(flame,8);
       mesh(g,shape,brass,0,y,.074);mesh(g,shape,ember,0,y-.002,.075,.73,.78,1);
       bead(g,brass,0,y-.003,.076,.005,.008,.001);
       for(const s of [-1,1])bar(g,brass,0,y-.021,.075+s*.001,.043,.004,.002).rotation.z=s*.25;
     }
   }
   kit.batch(g);
   mount(g,slot,w,h,0,0,glass);
   // Soft contact shadow from the deep walnut back against the plaster.
   // The west wall is parallel to the sun and has no useful cast shadow.
   const shade=new T.ShaderMaterial({
     transparent:true,depthWrite:false,uniforms:{edge:{value:new T.Vector2(W*.5,H*.5)}},
     vertexShader:`varying vec2 p;void main(){
       p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
     fragmentShader:`varying vec2 p;uniform vec2 edge;
       void main(){
         vec2 d=abs(p)-edge;
         float s=length(max(d,0.))+min(max(d.x,d.y),0.);
         gl_FragColor=vec4(.047,.011,.003,.59*(1.-smoothstep(-.035,.088,s)));
       }`
   });
   mesh(g,new T.PlaneGeometry(W+.18,H+.18),shade,.009,-.025,-.052);
   g.scale.setScalar(scale);g.position.set(along,level,depth);west.add(g);
   return g;
 }
 function pair(slots){
   const g=new T.Group();
   g.name='二連の額縁';
   const oak=kit.wood(0xb96b36),dark=kit.wood(0x4b2318),nut=kit.wood(0x874120);
   const brass=new T.MeshStandardMaterial({color:0xffd680,metalness:.53,roughness:.33,emissive:0xbd7217,emissiveIntensity:.35});
   const bronze=new T.MeshStandardMaterial({color:0x9e592c,metalness:.42,roughness:.4});
   const enamel=new T.MeshStandardMaterial({color:0x215650,metalness:.19,roughness:.32});
   const ratio=max(...slots.map(s=>s.ratio))||1.6;
   // Hinged leaves always match in height, even for unlike source formats.
   const width=min(.786,max(.398,.68*ratio+.12));
   const height=min(.86,max(.51,(width-.12)/ratio+.168));
   const wing=width+.009;
   const pin=(mat,y,r,h)=>mesh(g,new T.CylinderGeometry(r,r,h,16),mat,0,y,.041);
   // A narrow shelf on two small corbels, high enough for the backrest.
   const half=max(.664,wing+.112);
   bar(g,dark,0,-.043,.038,2*half-.065,.041,.274);
   bar(g,oak,0,-.016,.05,2*half,.032,.299);
   bar(g,nut,0,-.048,.168,2*half-.036,.038,.049);
   bar(g,brass,0,-.035,.193,2*half-.043,.004,.003);
   for(const side of [-1,1]){
     const x=side*(half-.115);
     bar(g,nut,x,-.14,-.151,.064,.252,.15);
     bar(g,dark,x,-.132,.014,.052,.324,.054).rotation.x=.89;
     bar(g,bronze,x,-.071,.12,.079,.025,.088);
     bead(g,brass,x,-.05,.196,.011,.011,.007);
     // Four stepped mouldings, mitred brass lines and turquoise inlay.
     const leaf=new T.Group();leaf.rotation.y=-side*.14;g.add(leaf);
     const cx=side*(width*.5+.009),cy=height*.5;
     bar(leaf,dark,cx,cy,0,width,height,.036);
     const trim=rails(leaf,cx,cy,width,height);
     trim(oak,.001,.032,.023,.023);
     trim(brass,.004,.0023,.036,.005);
     trim(nut,.008,.014,.036,.006);
     trim(bronze,.023,.003,.035,.009);
     trim(enamel,.032,.011,.022,.012);
     trim(brass,.033,.002,.03,.005);
     trim(brass,.041,.002,.029,.004);
     for(const sx of [-1,1])for(const sy of [-1,1]){
       const x=cx+sx*(width*.5-.016),y=cy+sy*(height*.5-.016);
       bar(leaf,brass,x-sx*.027,y,.042,.067,.008,.004);
       bar(leaf,brass,x,y-sy*.027,.042,.008,.067,.004);
       bar(leaf,brass,x,y,.045,.022,.022,.006).rotation.z=PI/4;
       bead(leaf,enamel,x,y,.05,.008,.008,.005);
       bead(leaf,brass,x-.063*sx,y,.043,.006,.006,.004);
       bead(leaf,brass,x,y-.063*sy,.043,.006,.006,.004);
     }
     // The knuckles of each hinge wrap around a single vertical pin.
     const hy=height*(.5+side*.292);
     pin(bronze,hy,.014,.112);
     for(let n=-2;n<=2;n++)pin(brass,hy+n*.023,.017,.021);
     for(const d of [-1,1])bead(g,brass,0,hy+d*.059,.041,.013,.01,.013);
     mount(leaf,slots[side<0?0:1],width-.082,height-.082,cx,cy,.022);
   }
   // The centre seal is a tiny raised brass paw on teal enamel.
   const y=height*.5;
   bar(g,brass,0,y,.055,.055,.055,.009).rotation.z=PI/4;
   bar(g,enamel,0,y,.062,.049,.049,.008).rotation.z=PI/4;
   bead(g,brass,0,y-.006,.069,.011,.009,.004);
   for(const s of [-1,1]){
     bead(g,brass,s*.006,y+.009,.069,.004,.006,.003);
     bead(g,brass,s*.014,y+.002,.069,.004,.005,.003);
   }
   kit.batch(g);
   g.position.set(0,base,.214);west.add(g);
   return g;
 }
 function four(slots){
   const g=new T.Group();
   g.name='四連の額縁';
   const dark=kit.wood(0x4a2219),cedar=kit.wood(0xb86832),nut=kit.wood(0x854126);
   const gold=new T.MeshStandardMaterial({color:0xffdf94,metalness:.43,roughness:.33,emissive:0xd98124,emissiveIntensity:.32});
   const enamel=new T.MeshStandardMaterial({color:0x1a4f4c,metalness:.24,roughness:.39});
   const silk=new T.MeshStandardMaterial({color:0xaa3526,roughness:.71});
   const pearl=(...a)=>bead(g,...a);
   const ratios=slots.map(s=>s.ratio).filter(Boolean).sort((a,b)=>a-b);
   const ratio=ratios[Math.floor((ratios.length-1)/2)]||1.6;
   const cols=ratio<.85?4:2,rows=4/cols;
   const cw=1.482/cols,ch=max(.438,min(1.216/rows,(cw-.058)/ratio+.108));
   const width=cw*cols+.082,height=ch*rows+.082;
   bar(g,dark,0,0,0,width,height,.056);
   const trim=rails(g,0,0,width,height);
   trim(cedar,.003,.033,.036,.035);
   trim(gold,.008,.003,.055,.012);
   trim(nut,.014,.018,.055,.013);
   trim(enamel,.032,.014,.039,.019);
   trim(gold,.0385,.004,.051,.009);
   for(let j=1;j<cols;j++){
     const cx=cw*(j-cols/2);
     bar(g,cedar,cx,0,.035,.026,height-.084,.022);
     bar(g,gold,cx,0,.047,.004,height-.084,.005);
   }
   if(rows===2){
     bar(g,cedar,0,0,.035,width-.084,.026,.022);
     bar(g,gold,0,0,.047,width-.084,.004,.005);
   }
   for(let i=0;i<4;i++){
     const x=(i%cols-(cols-1)/2)*cw,y=((rows-1)/2-Math.floor(i/cols))*ch;
     mount(g,slots[i],cw-.024,ch-.024,x,y,.034);
   }
   // Cherry pegs, lap joints and a small central golden blossom.
   for(const a of [-1,1]){
     for(const b of [-1,1]){
       const x=a*(width/2-.023),y=b*(height/2-.023);
       bar(g,gold,x-.045*a,y,.065,.106,.01,.006);
       bar(g,gold,x,y-.045*b,.065,.01,.106,.006);
       bar(g,gold,x,y,.07,.032,.032,.008).rotation.z=PI/4;
       pearl(enamel,x,y,.075,.011,.011,.006);
       for(const [dx,dy] of [[.108,0],[0,.108]])pearl(gold,x-a*dx,y-b*dy,.071,.008,.008,.005);
     }
     // Brass loops hang from two studs on the plaster bay.
     const x=.53*a,y=height/2;
     bar(g,silk,x,y+.048,.01,.019,.129,.016);
     mesh(g,new T.TorusGeometry(.032,.005,8,22),gold,x,y+.101,.016);
     pearl(gold,x,y+.131,.022,.012,.012,.014);
     bar(g,gold,x,y-.013,.069,.047,.022,.012);
   }
   if(cols===2){
     bar(g,gold,0,0,.059,.042,.042,.012).rotation.z=PI/4;
     bar(g,enamel,0,0,.07,.035,.035,.012).rotation.z=PI/4;
     for(let i=0;i<5;i++){
       const a=i*PI*.4;pearl(gold,.011*sin(a),.011*cos(a),.084,.004,.008,.003).rotation.z=-a;
     }
   }
   kit.batch(g);g.position.set(-.029,sill+height/2,.225);east.add(g);
   return g;
 }
 // Only replace frames whose contents changed. An earlier decode can never
 // overwrite a newer arrangement, even if the other tab removes a picture.
 const frames=[{first:0,size:1,build:single},{first:1,size:2,build:pair},{first:3,size:4,build:four}];
 function cutaway(){
   const visible=east.visible&&bench.visible,g=frames[2].group;
   props.banner.visible=visible&&!g;
   if(g)g.visible=visible;
 }
 function clear(frame){
   if(!frame.group)return;
   frame.group.removeFromParent();
   frame.group.traverse(m=>{
     if(!m.isMesh)return;
     m.material.uniforms?.printMap?.value.dispose();
     m.geometry.dispose();m.material.dispose();
   });
   frame.group=null;
 }
 async function decode(entry,store){
   const blob=await store.photo(entry.id);
   if(blob)try{return await createImageBitmap(blob);}catch{/* Try the album preview. */}
   return entry.thumb?createImageBitmap(entry.thumb):null;
 }
 async function replace(frame,slots,store){
   try{
     await Promise.all(slots.map(async slot=>{
       if(!slot.entry)return;
       const img=await decode(slot.entry,store).catch(()=>null);
       slot.img=img;slot.ratio=img?img.width/img.height:0;
     }));
     if(frame.slots!==slots)return false;
     clear(frame);
     if(slots.some(s=>s.entry)){
       frame.group=frame.build(slots);
       for(const slot of slots){
         slot.parent.localToWorld(slot.center);
         slot.inverse=slot.parent.matrixWorld.clone().invert();
         delete slot.parent;
       }
     }
     frame.displayed=slots;
     cutaway();
     return slots.every(s=>!s.entry||s.img);
   }finally{
     for(const s of slots){s.img?.close();delete s.img;}
   }
 }
 function set(rows,store){
   return Promise.all(frames.map(frame=>{
     const {first,size}=frame;
     if(!frame.slots?.every(s=>s.entry?.id===rows[s.index]?.id)){
       frame.slots=Array.from({length:size},(_,i)=>{
         const index=first+i,entry=rows[index];
         const season=entry?.season??entry?.composition?.climate?.season;
         return {index,entry,season,ratio:0};
       });
       frame.pending=replace(frame,frame.slots,store);
     }
     return frame.pending;
   })).then(results=>results.every(Boolean));
 }
 const local=new T.Ray(),hit=new T.Vector3();
 const visible=frame=>frame.group?.visible&&frame.group.parent?.visible;
 function pick(ray){
   for(const frame of frames)if(visible(frame)){
     for(const slot of frame.displayed){
       local.copy(ray).applyMatrix4(slot.inverse);
       if(local.direction.z<0&&local.intersectBox(slot.bounds,hit))return slot.index;
     }
   }
   return -1;
 }
 // Borrow the aquarium's seated model only for this draw. After a pause
 // beside a frame the cat looks up from the floor and reacts to its season.
 const {root,pad}=cat,home=root.position.clone(),facing=root.quaternion.clone(),size=root.scale.clone();
 const spark=kit.glow(0xffcc70,15);
 const dot=mesh(root,new T.SphereGeometry(.72,12,9),new T.MeshBasicMaterial({color:0xfff9d7}),0,0,0);
 root.add(spark);spark.visible=dot.visible=false;
 const clamp=n=>min(1,max(0,n)),ease=n=>clamp(n)**2*(3-2*clamp(n));
 const kinds=['follow','doze','tilt','yawn'],lengths=[5.24,6.03,3.45,3.68];
 let target,start;
 function watch(t,s,settings){
   let nearest,range=Infinity;
   if(s&&!s.goal&&s.actors.k.visible&&s.cat.speed<.05&&s.hero.speed<.05){
     for(const frame of frames)if(visible(frame))for(const slot of frame.displayed){
       if(!slot.entry)continue;
       const d=hypot(slot.center.x-s.hero.x,slot.center.z-s.hero.z);
       // Close to the workbench the cat looks at the bottom row. From
       // farther back the same upward gaze reaches the top row instead.
       const offset=hypot(d,slot.center.y-(1.27+.57*d));
       if(d<2.1&&offset<range){nearest=slot;range=offset;}
     }
   }
   if(nearest!==target){target=nearest;start=t;}
   if(!target||t-start<.65)return;
   const {k}=s.actors,age=(t-start-.65)%10.4,season=target.season??2;
   const cushion=pad.visible;
   const dx=target.center.x-k.position.x,dz=target.center.z-k.position.z;
   const from=k.rotation.y+PI,turn=atan2(dx,dz)-from;
   const glance=ease((age-.16)/.67)*ease((2.5-age)/.88);
   const delta=atan2(sin(turn),cos(turn))*glance;
   const lift=min(.69,atan2(target.center.y-.32,hypot(dx,dz)));
   const phase=clamp((age-2.47)/lengths[season]);
   const weight=ease(phase*8)*ease((1-phase)*8);
   const x=.73*cos(PI*(1.51*phase-.22)),y=.34+.48*sin(phase*PI*3);
   root.position.copy(k.position);root.scale.setScalar(.011);root.rotation.y=from+delta*.64;
   root.visible=true;pad.visible=k.visible=false;
   cat.update(t,s.near<.37?0:settings.quality?1:2,{
     yaw:delta*.36,lift:.16+(lift-.16)*glance,gesture:{kind:kinds[season],phase,weight,x,y}
   });
   if(season===0&&weight>.01){
     spark.visible=dot.visible=true;
     spark.position.set(-5.4+8*x,22+2*cat.form+10*cos(phase*2*PI)+5*y,19+cat.form);
     dot.position.copy(spark.position);spark.material.opacity=.88*weight;dot.scale.setScalar(weight);
   }
   return ()=>{
     root.position.copy(home);root.quaternion.copy(facing);root.scale.copy(size);
     root.visible=spark.visible=dot.visible=false;pad.visible=cushion;k.visible=true;
   };
 }
 return {set,pick,watch,cutaway};
};
