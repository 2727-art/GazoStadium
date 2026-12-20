'use strict';
// A single orthographic space in metres, shared by the fish and both models.
// The camera framing never changes a specimen's physical scale.
window.createAtlasStage=function(renderer,post,kit){
 const T=THREE,{max,min,abs,sin,cos,exp,PI,hypot}=Math;
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.01,180);
 cam.position.z=80;
 const key=new T.DirectionalLight(0xffe6b8,2.7),rim=new T.DirectionalLight(0x9bdfff,2.15);
 key.position.set(6,10,9);rim.position.set(-6,8,-6);
 scene.add(key,rim,new T.HemisphereLight(0xf1faff,0xf7d5b8,1.25));
 const random=kit.rng(252);
 const grain=new T.DataTexture(Uint8Array.from({length:256*256},()=>random()*256),256,256,T.RedFormat);
 grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.minFilter=grain.magFilter=T.LinearFilter;grain.needsUpdate=true;
 // The fronds live on the far wall of the gallery, well behind the scale.
 const fronds=kit.paint(2048,768,(c,w,h)=>{
   for(let i=0;i<240;i++){
     const x=random()*w,len=(.06+.4*random())*h*(.44+abs(x/w-.5)**2*3);
     c.save();c.translate(x,h);c.rotate((random()-.5)*.97);c.globalAlpha=.15+.48*random();
     const drift=random()*.58-.29;
     const bx=u=>sin(u*5+i)*len*.044+drift*len*u*u,by=u=>-len*u;
     c.lineWidth=1+len*.004;c.strokeStyle=c.fillStyle='#fff';c.beginPath();
     for(let j=0;j<=25;j++)c.lineTo(bx(j/25),by(j/25));
     c.stroke();
     for(let j=2;j<20;j++){
       const u=j/20,a=j%2?1:-1;
       c.save();c.translate(bx(u),by(u));c.rotate(a*(.22+random()*.84+(.85-u)*.45));
       const l=len*(.06+.18*random())*(1-u*.59),r=l*(.08+.15*random());
       c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-r,-l*.34,-r,-l*.66,0,-l);c.bezierCurveTo(r,-l*.7,r,-l*.35,0,0);c.fill();c.restore();
     }
     c.restore();
   }
 });
 const uniforms={noiseTex:{value:grain},leaves:{value:fronds},tick:{value:0},aspect:{value:1},centre:{value:.55},depth:{value:0}};
 const background=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
   uniforms,depthWrite:false,depthTest:false,
   vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,.999,1.);}',
   fragmentShader:`
   varying vec2 q;uniform sampler2D noiseTex,leaves;uniform float tick,aspect,centre,depth;
   float g(vec2 p){return texture2D(noiseTex,(p+.5)/256.).r;}
   float fb(vec2 p){return g(p)*.52+g(p*2.13)*.28+g(p*4.33)*.14+g(p*9.13)*.06;}
   void main(){
     float t=tick*.21,h=1.-q.y;
     vec2 p=vec2((q.x-centre)*aspect,h);
     float a=p.x/(h+.55)+.29;
     float k=fb(vec2(14.*a,t*.67))*.57+fb(vec2(47.*a,t*.37))*.31+g(vec2(110.*a,t))*.12;
     float ray=pow(k,3.)*1.55+smoothstep(.49,.68,k)*.084;
     float sun=exp(-2.6*abs(p.x-.29))*exp(-h*3.45);
     float focus=exp(-3.*dot(p-vec2(.03,.39),p-vec2(.03,.39)));
     vec3 sea=mix(vec3(.005,.023,.036),vec3(.007,.102,.12),focus);
     sea+=vec3(.005,.113,.139)*sun+vec3(.043,.28,.28)*ray*exp(-h*3.4);
     vec2 uv=vec2(2.2*p.x,.6)/(h+.032);
     float caustic=fb(uv*.91+vec2(t*.34,t*.57))+.21*fb(-uv*1.8-t*.15);
     sea+=vec3(.135,.416,.39)*exp(-24.*abs(caustic-.61))*exp(-h*19.)*(.15+.85*sun);
     float cloud=fb(vec2(p.x*4.,p.y*4.+.1*t));
     sea*=.82+.32*cloud;
     sea=mix(sea,sea.bgr*vec3(.06,.56,19.)+vec3(.002,.012,.04),depth*.57);
     float leaf=texture2D(leaves,vec2(q.x+.006*sin(t*2.+q.y*9.+q.x*13.),1.-h*.995)).a;
     sea*=1.-.58*leaf*smoothstep(.46,.91,h);
     sea*=1.-.77*smoothstep(.55,1.,h);
     gl_FragColor=vec4(sea,1.);
   }`
 }));
 background.frustumCulled=false;background.renderOrder=-100;scene.add(background);
 const dustG=new T.BufferGeometry(),dust=[];
 for(let i=0;i<660;i++)dust.push(random(),random(),random());
 dustG.setAttribute('position',new T.Float32BufferAttribute(dust,3));
 const plankton=new T.Points(dustG,new T.ShaderMaterial({
   uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
   vertexShader:`
   uniform float tick;varying float shine,seed;
   void main(){
     seed=position.z;shine=.3+.7*pow(.5+.5*cos(seed*553.+tick*1.18),2.);
     vec2 p=vec2(position.x+.012*cos(seed*82.+tick*.28),fract(position.y+tick*(.005+.008*seed)));
     gl_Position=vec4(p*2.-1.,.98,1.);
     gl_PointSize=2.+seed*seed*9.;
   }`,
   fragmentShader:`
   varying float shine,seed;
   void main(){
     float d=length(gl_PointCoord-.5);
     float glow=.13*exp(-9.*d)+exp(-31.*d);
     vec3 c=mix(vec3(.32,1.13,1.4),vec3(2.3,1.52,.41),step(.73,seed));
     gl_FragColor=vec4(c,shine*glow);
   }`
 }));
 plankton.frustumCulled=false;scene.add(plankton);
 // Small illustrations in the index are actual renders of the captured forms.
 const thumbScene=new T.Scene(),thumbCam=cam.clone(),w=256,h=128,pixels=new Uint8Array(4*w*h);
 const thumbnail=new T.WebGLRenderTarget(w,h);
 function icon(canvas,r){
   const fish=createAtlasSpecimen(kit,r),dragon=r.species===5;
   const span=dragon?fish.length*.41:max(fish.length*1.04,fish.height*2.12);
   const l=dragon?fish.length*.302:0;
   thumbCam.left=l-span/2;thumbCam.right=l+span/2;thumbCam.top=span/4;thumbCam.bottom=-span/4;
   thumbCam.updateProjectionMatrix();
   const old=renderer.getClearColor(new T.Color()),a=renderer.getClearAlpha();
   thumbScene.add(fish.root);
   try{
     renderer.setClearColor(0,0);renderer.setRenderTarget(thumbnail);renderer.render(thumbScene,thumbCam);
     renderer.readRenderTargetPixels(thumbnail,0,0,w,h,pixels);
   }finally{renderer.setRenderTarget(null);renderer.setClearColor(old,a);fish.dispose();}
   canvas.width=w;canvas.height=h;
   const ctx=canvas.getContext('2d'),img=ctx.createImageData(w,h);
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     const src=((h-y-1)*w+x)*4,dst=(y*w+x)*4;
     for(let k=0;k<3;k++)img.data[dst+k]=255*(pixels[src+k]/255)**.47;
     img.data[dst+3]=pixels[src+3]*(dragon?min(1,x/41):1);
   }
   ctx.putImageData(img,0,0);
 }
 const scale=document.getElementById('atlasScale'),ctx=scale.getContext('2d');
 const pivot=new T.Group();scene.add(pivot);
 let fish=null,pair=null,ref=null,clock=0,poseTime=0,angle=0,pitch=0;
 let rect,W,H,X,Y,ppm=1,fit=1,ox=0,oy=0,previous='',snap=true;
 const clamp=(v,l,r)=>max(l,min(r,v));
 const zoom=v=>clamp(v,.59,50);
 const goal={zoom:1,x:0,y:0};
 let locked=false,lens=0;
 function reset(){
   angle=pitch=0;lens=0;goal.zoom=1;goal.x=goal.y=0;
 }
 function choose(record,comparing,form){
   if(fish)fish.dispose();
   fish=record?createAtlasSpecimen(kit,record):null;
   uniforms.depth.value=record?.species===5?1:0;
   if(fish)pivot.add(fish.root);
   locked=!!fish&&comparing;
   if(locked&&!pair){
     pair=createAtlasPair(kit);scene.add(pair.player.root,pair.cat.root);
   }
   if(pair)pair.player.root.visible=pair.cat.root.visible=locked;
   poseTime=0;reset();snap=true;previous='';
   ref=null;
   if(locked){
     pair.update(0,form);
     const {player,cat}=pair;
     const base=fish.length/2;
     cat.root.position.x=base+max(.11,fish.length*.016)+cat.width/2;
     player.root.position.x=cat.root.position.x+cat.width/2+.23+player.width/2;
     const level=max(.20,fish.height*.5+.048);
     pivot.position.set(0,level,0);
     // Take the viewing angle from the measured models in metres, so the
     // cat still looks at the fish when the player pans or changes lenses.
     const reach=cat.root.position.x-base+fish.length*.09;
     const lift=clamp(Math.atan2(level+fish.height*.09-cat.height*.67,reach),-.4,.71);
     ref={left:-base,right:player.root.position.x+player.width/2,playerX:player.root.position.x,
       top:max(player.height,level+fish.height*.5),player,cat,subject:{dragon:record.species===5,lift}};
   }else pivot.position.set(0,0,0);
   return pair;
 }
 function frameRect(box){
   W=innerWidth;H=innerHeight;rect=box;
   const stamp=[W,H,rect.x,rect.y,rect.width,rect.height].join(',');
   if(stamp===previous)return;
   previous=stamp;
   const d=min(2,devicePixelRatio);
   scale.width=Math.round(W*d);scale.height=Math.round(H*d);ctx.setTransform(d,0,0,d,0,0);
   X=rect.x+rect.width/2;Y=rect.y+rect.height/2;
   uniforms.aspect.value=W/H;uniforms.centre.value=X/W;
   if(!fish)return;
   const w=rect.width,h=rect.height;
   fit=ref?min(w*.90/(ref.right-ref.left),h*.83/ref.top):
     min(w*.89/fish.length,h*.83/fitHeight());
   snap=true;
 }
 function fitHeight(){return max(fish.height,fish.length*.216);}
 function compose(){
   let cx=ref?(ref.left+ref.right)/2:0,cy=ref?ref.top/2:0,p=fit;
   const dragon=fish.length>2;
   if(lens&&ref){
     // Frame the complete snout and eye, even with the smallest kitten.
     const actor=lens===1?ref.player:ref.cat;
     const h=dragon?(lens===1?2.75:2.42):max(actor.height+(lens===2?.029:0),pivot.position.y+fish.height/2);
     const left=dragon?fish.length/2-(lens===1?5.6:3.18):-fish.length/2;
     const right=actor.root.position.x+actor.width/2;
     p=min(rect.width*.88/(right-left),rect.height*.86/h);
     cx=(left+right)/2;cy=h/2;
   }else if(lens){
     const span=fish.length*(dragon?.235:.415);
     const height=fish.length*(dragon?.119:.252);
     p=max(fit*1.49,min(rect.width*.92/span,rect.height*.84/height));
     cx=(lens===1?1:-1)*max(0,fish.length/2-rect.width*.43/p);
     if(lens===1&&dragon)cy=-.10;
   }
   return {cx,cy,p};
 }
 function focus(n){
   reset();lens=n;
   if(!ref)return;
   const {player,cat}=ref;
   player.root.visible=lens!==2;cat.root.visible=lens!==1;
   player.root.position.x=lens===1?cat.root.position.x+(player.width-cat.width)/2:ref.playerX;
 }
 function shift(dx,dy){
   if(!fish)return;
   const {cx,cy}=compose();
   const left=ref?.left??-fish.length*.5,right=ref?.right??fish.length*.5;
   goal.x=clamp(goal.x-dx/ppm,left-cx,right-cx);
   goal.y=clamp(goal.y+dy/ppm,(ref?0:-fish.length*.52)-cy,(ref?.top??fish.length*.52)-cy);
 }
 function magnify(f,x=X,y=Y){
   if(!fish)return;
   const old=goal.zoom;goal.zoom=zoom(goal.zoom*f);
   if(f>1)shift((X-x)*(1-old/goal.zoom),(Y-y)*(1-old/goal.zoom));
   else{goal.x*=goal.zoom/old;goal.y*=goal.zoom/old;}
 }
 function rotate(dx,dy){
   if(!fish)return;
   if(locked){shift(dx,dy);return;}
   // Orbit about the selected feature, so the eye stays in frame on a close view.
   angle+=dx*4.2/max(300,rect.width);pitch=clamp(pitch+dy*3.65/max(290,rect.height),-1.56,1.56);
 }
 const px=x=>X+(x-ox)*ppm,py=y=>Y-(y-oy)*ppm;
 const format=m=>(m*100).toFixed(1)+' cm';
 function line(x,y,u,v){
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
 }
 function jewel(x,y,r){
   ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath();ctx.fill();
 }
 function drawRuler(){
   ctx.clearRect(0,0,W,H);
   const {x,y,width:w,height:h}=rect,b=y+h;
   const L=x+w*.047,R=x+w*.953;
   const raw=(w<500?61:96)/ppm;
   const pow=10**Math.floor(Math.log10(raw));
   const unit=pow*[1,2,5,10].find(n=>n*pow>=raw);
   ctx.save();ctx.beginPath();ctx.rect(x,y-8,w,h+43);ctx.clip();
   ctx.font='12px Georgia,serif';ctx.textAlign='center';
   if(ref){
     const base=py(0),top=y+h*.012;
     const step=unit*ppm;
     ctx.strokeStyle='rgba(155,229,229,.15)';
     for(let j=base%step;j<b;j+=step)if(j>=top&&j<base)line(L,j,R,j);
     if(base<b+5&&base>top){
       ctx.strokeStyle='#92d8d0a8';line(L,base,R,base);
     }
     // A measured height line lives on the same projection as the object.
     for(const item of [ref.player,ref.cat]){
       const a=px(item.root.position.x),d=item.width*ppm*.5;
       if(!item.root.visible||a+d<L||a-d>R||item.height*ppm<31)continue;
       const at=py(item.height),u=a-d-7;
       ctx.strokeStyle='#e5cd928c';line(u,base,u,at);line(u-3,base,u+3,base);line(u-3,at,u+3,at);
       const s=(item===ref.player?'帽子込み ':'座高 ')+format(item.height);
       ctx.fillStyle='#ffebba';ctx.shadowBlur=5;ctx.shadowColor='#071b29';
       const gap=ctx.measureText(s).width/2+4;
       const below=fish.length>2&&base+20<b&&w<540;
       const labelY=at-9-(item===ref.cat?min(19,ppm*.022):0);
       if(at>top+9&&at<b-15&&a<R+18&&a>L-18)ctx.fillText(s,clamp(a,x+gap,x+w-gap),below?base+17:max(top+5,labelY));
     }
     ctx.shadowBlur=0;
   }
   // Stable ruler scale while zooming and panning. Zero is the tail in profile.
   const origin=px(-fish.length/2),delta=unit*ppm/5;
   const start=Math.ceil((L-origin)/delta);
   ctx.strokeStyle='#e3d6a576';line(L,b,R,b);
   ctx.fillStyle='#f0d69c';jewel(L,b,3);jewel(R,b,3);
   ctx.font=(w<550?'11':'12')+'px Georgia,serif';
   const tip=px(fish.length/2),profile=locked||(abs(sin(angle))<.015&&cos(angle)>0);
   const cm=fish.length<1||unit<.1;
   const label=m=>+(m*(cm?100:1)).toFixed(3);
   const from=profile&&origin>=L-1&&origin<=R;
   const to=profile&&tip>=L&&tip<=R+1;
   if(profile&&origin<R&&tip>L){
     ctx.strokeStyle='#f8cf83';line(max(L,origin),b,min(R,tip),b);
   }
   for(let i=start;i<start+w/delta+1;i++){
     const u=origin+i*delta;if(u>R)break;
     const large=i%5===0;
     ctx.strokeStyle=large?'#f2dca4c9':'#beece675';
     line(u,b,u,b+(large?8:4));
     if(large&&u>L+9&&u<R-9&&i>=0&&(!from||u-origin>35)&&(!to||abs(u-tip)>37)){
       ctx.fillStyle='#d4eae5';
       ctx.fillText(label(i*unit/5),u,b+21);
     }
   }
   ctx.fillStyle='#ffdf9b';
   if(from){jewel(origin,b,3);ctx.fillText('0',origin,b+21);}
   if(to&&(!from||tip-origin>33)){jewel(tip,b,3);ctx.fillText(label(fish.length),tip,b+21);}
   ctx.fillStyle='#ffe8b2';ctx.font='italic 13px Georgia,serif';
   if(w<540){
     ctx.textAlign='right';ctx.fillText(cm?'cm':'m',R,b-7);
   }else ctx.fillText(cm?'cm':'m',R+16,b+5);
   ctx.restore();
 }
 function render(dt,box,mode){
   frameRect(box);clock+=dt;uniforms.tick.value=clock;
   if(fish){
     if(!mode.paused)poseTime+=dt;
     if(mode.spinning&&!locked)angle+=dt*.42;
     fish.update(locked?0:poseTime);
     if(locked)pair.update(poseTime,mode.form,ref.subject,mode.calm);
     const {cx,cy,p}=compose();
     if(!locked){
       fish.root.position.set(-cx,-cy,0);pivot.position.set(cx,cy,0);
       pivot.rotation.set(pitch,angle,0,'XYZ');
     }else pivot.rotation.set(0,0,0);
     const k=snap?1:1-exp(-13*dt);
     ppm+=(p*goal.zoom-ppm)*k;
     ox+=(cx+goal.x-ox)*k;oy+=(cy+goal.y-oy)*k;snap=false;
     cam.left=ox-X/ppm;cam.right=ox+(W-X)/ppm;
     cam.top=oy+Y/ppm;cam.bottom=oy-(H-Y)/ppm;
     cam.updateProjectionMatrix();
   }
   post.interior(scene,cam);
   if(!fish||mode.clean)ctx.clearRect(0,0,W,H);
   else drawRuler();
 }
 return {choose,icon,render,rotate,shift,magnify,focus,reset,
   get metrics(){return {metres:fish?.length,ppm,ox,oy,angle,pitch,ref,cam,fish};}};
};
