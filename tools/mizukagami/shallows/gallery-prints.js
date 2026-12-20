'use strict';
// Two bays on the stair wall. Only the paper and caption change with the book.
window.createGalleryPrints=function(kit,scene,prints,creel){
 const T=THREE,{PI,sin}=Math,art=prints.art,slots=[];
 const vec=(...a)=>new T.Vector3(...a),unit=new T.PlaneGeometry(1,1),cube=new T.BoxGeometry();
 const fixed=new T.Group();scene.add(fixed);
 const wood=kit.wood(0x592115),black=kit.wood(0x291920);
 const gold=new T.MeshStandardMaterial({color:0xffd987,emissive:0x633607,roughness:.28,metalness:.32});
 const jade=new T.MeshStandardMaterial({color:0x8ef2da,emissive:0x12a6a7,roughness:.23});
 const silk=kit.paint(512,512,(c,w,h)=>{
   c.fillStyle='#17404c';c.fillRect(0,0,w,h);
   c.strokeStyle='#b4e8cb54';c.lineWidth=1.2;
   for(let j=-1;j<10;j++)for(let i=-1;i<6;i++){
     const x=128*i+64*(j&1),y=j*64;
     c.fillStyle='#163845';c.beginPath();c.arc(x,y,64,PI,PI*2);c.fill();
     for(let k=1;k<7;k++){c.beginPath();c.arc(x,y,k*10,PI,PI*2);c.stroke();}
   }
   for(let x=0;x<w;x+=3){c.fillStyle='#ebc58c10';c.fillRect(x,0,1,h);}
 });
 silk.repeat.set(6,3);
 const cloth=new T.MeshStandardMaterial({map:silk,roughness:.9});
 function mesh(parent,geo,mat,x,y,z,w,h,d=1){
   const o=new T.Mesh(geo,mat);o.position.set(x,y,z);o.scale.set(w,h,d);parent.add(o);return o;
 }
 const font='"Yu Mincho","Hiragino Mincho ProN",serif';
 function legendEmpty(){
   return kit.paint(2048,560,(c,w,h)=>{
     const sky=c.createLinearGradient(0,0,0,h);
     sky.addColorStop(0,'#061934');sky.addColorStop(.7,'#136480');sky.addColorStop(1,'#021329');
     c.fillStyle=sky;c.fillRect(0,0,w,h);
     const rand=kit.rng(112);
     for(let i=0;i<580;i++){
       c.fillStyle='rgba(201,247,255,'+rand()+')';c.fillRect(rand()*w,rand()*h*.7,2,2);
     }
     for(let j=0;j<6;j++){
       c.strokeStyle='#f5cf8d';c.lineWidth=2;
       c.beginPath();c.arc(1024,271,176+j*6,0,2*PI);c.stroke();
     }
     c.fillStyle='#09203f';c.beginPath();c.arc(1024,271,175,0,2*PI);c.fill();
     for(let i=0;i<3;i++)for(const side of [0,1]){
       c.save();c.translate(w*side,0);c.scale(1-2*side,1);
       c.fillStyle=['#144560','#0d314e','#061d35'][i];
       c.beginPath();c.moveTo(0,h);let y=70+i*90;
       for(let x=0;x<1020;x+=7){y+=(rand()-.48)*27;c.lineTo(x,Math.min(467,y+x*.28));}
       c.lineTo(1050,h);c.fill();c.restore();
     }
     for(let i=0;i<1300;i++){
       const y=471+rand()*90;
       c.fillStyle=i%3?'#e0f8ff3a':'#e6b965aa';
       c.fillRect(rand()*w,y,rand()*60,1.8);
     }
     c.textAlign='center';c.fillStyle='#ffe6b3';c.font='68px '+font;c.fillText('竜 の 淵',1024,257);
     c.fillStyle='#8de2ea';c.font='27px '+font;c.fillText('伝説の主を待つ',1024,333);
   });
 }
 // An unoccupied mount carries a moon reflected in the lake, never an unearned fish.
 function emptyBay(i){
   return kit.paint(432,216,(c,w,h)=>{
     const ink='#cba571',lake='#70bcbc';
     c.translate(w/2,h/2);c.strokeStyle=ink;c.fillStyle=ink;c.lineWidth=2;
     c.save();c.rotate(Math.PI/4);c.strokeRect(-60,-60,120,120);c.strokeRect(-55,-55,110,110);c.restore();
     c.beginPath();c.arc(0,-13,32,0,2*PI);c.fill();
     c.globalCompositeOperation='destination-out';
     c.beginPath();c.arc((i%5-2)*9,-20,29,0,2*PI);c.fill();
     c.globalCompositeOperation='source-over';
     c.strokeStyle=lake;
     for(let j=0;j<5;j++){
       c.beginPath();
       for(let x=-96+j*12;x<96-j*12;x++)c.lineTo(x,24+j*6+2*sin(x*.08+j));
       c.stroke();
     }
     for(const d of [-1,1]){
       c.fillStyle=ink;c.fillRect(d*97,-1,d*93,2);
       for(let j=0;j<3;j++){c.beginPath();c.arc(d*(108+j*13),0,5-j,0,2*PI);c.fill();}
     }
   });
 }
 function mount(i){
   const big=i===0,ry=PI,x=big?-4.76:4.76+(i%2?1.09:-1.09);
   const W=big?4.31:2.09,H=big?2.02:1.04,y=big?2.48:i<3?3.125:1.75;
   const z=5.25,u=big?1.42:1;
   const base=new T.Group();base.position.set(x,0,z);base.rotation.y=ry;
   fixed.add(base);
   function bar(m,x,b,z,w,h,d){return mesh(base,cube,m,x,b+y,z,w,h,d);}
   bar(black,0,0,.034,W,H,.065);
   mesh(base,unit,cloth,0,y,.067,W,H);
   for(const s of [-1,1]){
     for(const [m,inset,w,d] of [[wood,.028,.056,.09],[gold,.005,.008,.115],[black,.049,.021,.122],[gold,.039,.004,.137],[gold,.058,.004,.139],[gold,.079,.002,.069]]){
       bar(m,0,s*(H/2-inset*u),d,W-2*inset*u+w*u,w*u,.026);
       bar(m,s*(W/2-inset*u),0,d,w*u,H-2*inset*u,.026);
     }
     for(const t of [-1,1]){
       const a=s*(W*.5-.031*u),b=t*(H*.5-.031*u);
       bar(gold,a-s*.067*u,b,.126,.18*u,.006*u,.026);
       bar(gold,a,b-t*.068*u,.126,.006*u,.18*u,.026);
       bar(gold,a,b,.141,.052*u,.052*u,.022).rotation.z=PI/4;
       bar(black,a,b,.155,.041*u,.041*u,.006).rotation.z=PI/4;
       bar(jade,a,b,.163,.022*u,.022*u,.009).rotation.z=PI/4;
     }
     const a=s*(W*.5-.031*u);
     for(let j=-3;j<4;j++)bar(j?gold:jade,a,j*.055*u,.148,(j?.013:.033)*u,(j?.013:.033)*u,.021).rotation.z=PI/4;
   }
   const paper=mesh(scene,unit,new T.ShaderMaterial({
     uniforms:{ink:{value:null},now:{value:0},shine:{value:0}},
     vertexShader:`varying vec2 st;varying vec3 viewDir;
       void main(){st=uv;vec4 v=modelMatrix*vec4(position,1.);viewDir=cameraPosition-v.xyz;gl_Position=projectionMatrix*viewMatrix*v;}`,
     fragmentShader:`uniform sampler2D ink;uniform float now,shine;varying vec2 st;varying vec3 viewDir;
       void main(){
         vec4 sampleInk=texture2D(ink,st);
         if(sampleInk.a<.35)discard;
         vec3 c=sampleInk.rgb*.974;
         vec3 a=2.28-2.25*c,b=.20-.66*c;
         c=min(vec3(2.3),(sqrt(b*b+.76*a*c)-b)/(2.*a));
         vec2 edge=min(st,1.-st)*vec2(2.4,1.);
         c*=.65+.35*smoothstep(0.,.011,min(edge.x,edge.y));
         float f=.57+.58*sin(now*.46+2.*normalize(viewDir).x)-st.x-.29*st.y;
         c+=c*shine*exp(-f*f*90.)*vec3(.72,.56,.32);
         gl_FragColor=vec4(c,1.);
       }`
   }),x,y,z-.086,1,1);
   paper.rotation.y=ry;
   const w=big?3.6:1.94,h=big?.265:.196,dy=-H/2-h/2-.037;
   bar(black,0,dy,.063,w+.06,h+.036,.103);
   bar(gold,0,dy,.119,w+.015,h+.013,.01);
   const plaque=mesh(scene,unit,new T.MeshBasicMaterial(),x,y+dy,z-.128,w,h);
   plaque.rotation.y=ry;
   slots.push({i,big,paper,plaque,W,H});
 }
 for(let i=0;i<5;i++)mount(i);
 kit.batch(fixed);
 function caption(a,page){
   return kit.paint(a.big?1536:960,96,(c,w,h)=>{
     c.fillStyle='#09232a';c.fillRect(0,0,w,h);
     c.textAlign='center';c.textBaseline='middle';c.fillStyle='#ffe4aa';
     c.font='bold 55px '+font;
     const name=page?creel.speciesNames[page.r.species]+'　'+art.size(page.r)+'　·　'+art.stamps[page.i]
          :a.big?'リヴァイアサン　　竜の淵':'水鏡　　月のしるべ';
     c.fillText(name,w/2,h/2,w-42);
   });
 }
 function hang(a,page){
   const key=page?[page.r.id,page.i,art.sealKey(art.sealOf(page)),page.r.cm,page.r.seed].join('/'):'empty';
   if(a.key===key)return;
   const u=a.paper.material.uniforms;
   const tex=page?new T.CanvasTexture(art.impression(page.r,page.i,art.sealOf(page),a.big))
                 :a.big?legendEmpty():emptyBay(a.i);
   tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
   u.ink.value?.dispose();u.ink.value=tex;
   u.shine.value=page?.i===5?1:page?.i===4?.58:.085;
   const ratio=tex.image.width/tex.image.height;
   const w=Math.min(a.W-(a.big?.31:.19),(a.H-.19)*ratio);
   a.paper.scale.set(w,w/ratio,1);
   a.plaque.material.map?.dispose();a.plaque.material.map=caption(a,page);
   a.key=key;
 }
 function bay(index,name,x){
   const hit=new T.Box3(vec(x-2.18,1,5.06),vec(x+2.18,3.74,5.25));
   return {index,name,x,yaw:PI,station:vec(x+.36,0,1.05),seat:vec(x-.76,0,2.36),
     subjects:[],display:new Map(),pick:r=>r.intersectsBox(hit)};
 }
 const bays=[bay(3,'大物の魚拓',4.76),bay(4,'竜の額',-4.76)];
 let book;
 function sync(){
   const pages=prints.exhibits(),dragon=pages[0],count=pages.filter((p,i)=>i&&p).length;
   slots.forEach((a,i)=>hang(a,pages[i]));
   // Give the cat the world positions of the framed catches, not empty mats.
   bays[0].subjects=slots.slice(1).filter(a=>pages[a.i]).map(a=>a.paper.position);
   bays[1].subjects=dragon?[slots[0].paper.position]:[];
   bays[0].caption=count?'全長順　'+count+' / 4 点':'魚拓帳に記録すると飾られます';
   bays[1].caption=dragon?(dragon.preview?'釣果からの仮展示　':'全長　')+art.size(dragon.r):'竜の淵の主を待つ';
   book=prints.pages;
 }
 function update(t){
   if(book!==prints.pages)sync();
   for(const a of slots)a.paper.material.uniforms.now.value=t;
 }
 return {bays,sync,update};
};
