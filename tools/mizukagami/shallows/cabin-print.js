'use strict';
// The mount projects out from the south transom, just above the aquarium.
// It follows the wall cutaway and leaves both photo displays untouched.
window.createCabinPrint=function(kit,walls,ceiling,display){
 const T=THREE,{PI,max,sin,cos}=Math,south=walls[3];
 const w=1.548,h=w/2.4,W=w+.126,H=h+.126;
 const level=2.903,depth=.562;
 const frame=new T.Group();
 frame.name='水槽の上の魚拓額';frame.position.set(0,level,depth);
 frame.visible=false;south.add(frame);
 const printMap={value:null};
 function build(){
   const nut=kit.wood(0x6d321e),cedar=kit.wood(0xb86932),black=kit.wood(0x391d18);
   const gold=new T.MeshStandardMaterial({color:0xffce75,metalness:.48,roughness:.32,emissive:0xba6416,emissiveIntensity:.33});
   const enamel=new T.MeshStandardMaterial({color:0x14555b,metalness:.16,roughness:.32});
   const jade=new T.MeshStandardMaterial({color:0x55e0cf,emissive:0x14655e,metalness:.19,roughness:.26});
   const cube=new T.BoxGeometry(),orb=new T.SphereGeometry(1,14,9);
   function mesh(g,m,x,y,z,a=1,b=1,c=1){
     const item=new T.Mesh(g,m);
     item.position.set(x,y,z);item.scale.set(a,b,c);frame.add(item);return item;
   }
   const bar=(...args)=>mesh(cube,...args),bead=(...args)=>mesh(orb,...args);
   // Two corbels sit over the aquarium hood and carry the walnut back.
   for(const s of [-1,1]){
     const x=s*.669;
     bar(black,x,.003,-.271,.064,.65,.504);
     bar(cedar,x,.003,-.478,.111,.708,.048);
     bar(gold,x,-.272,-.16,.069,.023,.028);
   }
   bar(black,0,0,-.012,W,H,.053);
   function rails(m,inset,r,z,d){
     const a=W-2*inset,b=H-2*inset;
     for(const s of [-1,1]){
       bar(m,0,s*(b-r)*.5,z,a,r,d);
       bar(m,s*(a-r)*.5,0,z,r,b-r*2,d);
     }
   }
   rails(nut,0,.059,.019,.038);
   rails(cedar,.003,.023,.043,.015);
   rails(gold,.006,.003,.051,.006);
   rails(nut,.011,.011,.051,.011);
   rails(gold,.024,.003,.049,.006);
   rails(enamel,.028,.027,.036,.012);
   rails(gold,.051,.004,.041,.009);
   rails(black,.055,.008,.027,.02);
   rails(gold,.061,.002,.035,.004);
   // Corners are pinned through the moulding. The crest of each wave is
   // made from three fine wires, echoing the brass sea on the transom.
   for(const sx of [-1,1])for(const sy of [-1,1]){
     const x=sx*(W*.5-.024),y=sy*(H*.5-.024);
     bar(gold,x-sx*.042,y,.059,.105,.01,.009);
     bar(gold,x,y-sy*.042,.059,.01,.105,.009);
     bar(gold,x,y,.064,.035,.035,.011).rotation.z=PI/4;
     bar(enamel,x,y,.07,.026,.026,.005).rotation.z=PI/4;
     bead(jade,x,y,.074,.009,.009,.006);
     for(let j=0;j<4;j++)for(let i=1;i<=3;i++){
       const arc=mesh(new T.TorusGeometry(.0058*i,.001,5,16,PI),gold,x-sx*(.117+j*.036),y-sy*.025,.044);
       if(sy<0)arc.rotation.z=PI;
     }
   }
   for(const s of [-1,1]){
     // A five-petal water lily on dark enamel, one per end of the frame.
     const x=s*(W/2-.031);
     bar(gold,x,0,.059,.05,.05,.009).rotation.z=PI/4;
     bar(enamel,x,0,.065,.044,.044,.006).rotation.z=PI/4;
     for(let i=0;i<5;i++){
       const a=2*PI*i/5;
       bead(gold,x+sin(a)*.013,cos(a)*.013,.07,.004,.009,.002).rotation.z=-a;
     }
     bead(jade,x,0,.074,.006,.006,.004);
     for(const side of [-1,1])for(let i=0;i<5;i++){
       const a=side*(.047+i*.016);
       bar(gold,x,a,.058,.007,.007,.003).rotation.z=PI/4;
     }
   }
   kit.batch(frame);
   // Recover the pigment colour before the cabin's filmic pass. The dark
   // margin is the real rabbet's shadow. Glass catches the window at a rake.
   const paper=new T.ShaderMaterial({
     uniforms:{printMap},
     vertexShader:`varying vec2 q;varying vec3 eye;
       void main(){
         q=uv;
         vec4 world=modelMatrix*vec4(position,1.);
         eye=cameraPosition-world.xyz;
         gl_Position=projectionMatrix*viewMatrix*world;
       }`,
     fragmentShader:`uniform sampler2D printMap;varying vec2 q;varying vec3 eye;
       void main(){
         vec3 c=texture2D(printMap,q).rgb;
         c=mix(vec3(dot(c,vec3(.23,.67,.10))),c,.94)*vec3(.974,.951,.91);
         vec3 a=2.28-2.25*c,b=.20-.66*c;
         c=min(vec3(1.9),(sqrt(b*b+.76*a*c)-b)/(2.*a));
         vec2 edge=min(q,1.-q)*vec2(2.4,1.);
         c*=.73+.27*smoothstep(0.,.026,min(edge.x,edge.y));
         vec3 v=normalize(eye);
         float shimmer=smoothstep(1.05,1.4,q.y+.53*q.x-.71*v.x+.29*v.y);
         c+=vec3(.025,.038,.041)*shimmer;
         gl_FragColor=vec4(c,1.);
       }`
   });
   mesh(new T.PlaneGeometry(w,h),paper,0,0,.019);
 }
 function show(canvas){
   if(canvas===printMap.value?.image)return;
   printMap.value?.dispose();
   printMap.value=null;
   if(!canvas){frame.visible=false;return;}
   if(!frame.children.length)build();
   const tex=new T.CanvasTexture(canvas);
   tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
   printMap.value=tex;frame.visible=true;
 }
 const centre=3-depth-.019;
 const bounds=new T.Box3(new T.Vector3(-W/2,level-H/2,centre-.057),new T.Vector3(W/2,level+H/2,centre+.016));
 function pick(ray){
   return frame.visible&&south.visible&&ray.intersectsBox(bounds);
 }
 // Blend the inspection shot with a wider view of the nearby lamps and
 // aquarium. Slide the near plane with the camera to clear the aisle.
 function view(cam,aspect,pullback=0){
   if(!frame.visible)return;
   const f=Math.min(1,max(0,pullback)),dist=2.78+2.26*f,near=dist-2.28;
   const detail=max(.60,.947/aspect),wide=max(1.94,Math.min(2.37,3.31/aspect),1.13/aspect);
   const half=(detail+(wide-detail)*f)*near/dist;
   const tight=aspect<1?Math.min(.5,.27/aspect):.014;
   const drop=tight+(.98-tight)*f;
   // Step sideways on portrait screens to place the cat under the print.
   const side=Math.min(1,max(0,(.95-aspect)*2.65))*1.89*f;
   cam.position.set(side,level-drop-.113+.46*f,centre-dist);
   cam.lookAt(0,level-drop,centre);
   cam.projectionMatrix.makePerspective(-half*aspect,half*aspect,half,-half,near,12);
   cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();cam.updateMatrixWorld();
   south.visible=ceiling.visible=true;
   for(const piece of display)piece.visible=true;
   walls[2].visible=false;
 }
 return {show,pick,view,get visible(){return frame.visible;}};
};
