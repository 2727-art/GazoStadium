'use strict';
// The companion watches from the edge of the scroll. Only ink is copied
// to the saved print; the live model uses its own transparent layer.
window.createPrintCompanion=function(kit,renderer,canvas,settings,life){
 const T=THREE,{sin,cos,min,max}=Math;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-25,25,25,-25,.1,230);
 const cat=createKitten(kit),ctx=canvas.getContext('2d');
 const layer=createCatLayer(renderer,canvas.width,true);
 const sun=new T.DirectionalLight(0xffe1b2,2.28),rim=new T.DirectionalLight(0xc5f4ff,2.39);
 sun.position.set(-6,8,8);rim.position.set(5,6,-5);
 // This camera and the model both use centimetres.
 cat.root.scale.setScalar(1);
 scene.add(cat.root,sun,rim,new T.HemisphereLight(0xfff6ee,0xd2a887,1.37));
 // Six finishes, from cool indigo to the light of gold leaf.
 const bounce=[0xffe7c8,0xc8e9ff,0xffe5bf,0xffce99,0x9beaff,0xffcb72].map(hex=>new T.Color(hex));
 const gesture={kind:cat.signature,phase:0,weight:0};
 const watch={lake:true,busy:true,gesture,exhibit:{glow:-.76}};
 let elapsed=0,action=0,renderIn=0,wasPressing=false,last=-1;
 const ease=v=>{const u=min(1,max(0,v));return u*u*(3-2*u);};
 function inspect(){
   action=0;renderIn=0;last=-1;
 }
 function draw(dt,form,style,stamp){
   const pressing=stamp!==null;
   if(wasPressing&&!pressing)inspect();
   wasPressing=pressing;
   elapsed+=dt;action+=dt;renderIn-=dt;
   if(!pressing&&renderIn>0&&cat.form===form)return;
   renderIn=settings.quality?1/20:1/30;
   if(last!==form){
     cat.setForm(form);last=form;
     const mid=20.5+2.59*form,half=23.9+2.73*form;
     camera.left=camera.bottom=-half;camera.right=camera.top=half;
     camera.position.set(0,mid+22,99);camera.lookAt(0,mid,0);camera.updateProjectionMatrix();
   }
   const calm=settings.calm,beat=action%(9.6+.21*cat.coatId);
   const u=pressing?stamp:min(1,beat/(3.61+.11*form));
   const before=gesture.phase;
   gesture.kind=pressing?'stamp':cat.signature;
   gesture.weight=(calm?.26:1)*ease(u*6)*ease(5-5*u);gesture.phase=u;
   gesture.x=-.39-.56*sin(u*6);gesture.y=.28*cos(u*4.5);
   const turn=pressing?0:ease(beat*1.37)*ease((4.4-beat)*.82);
   cat.root.rotation.y=-.46;
   watch.yaw=-.28+.69*turn+.063*sin(elapsed*.86);
   watch.lift=pressing?-.024:.034+.17*turn+.063*cos(elapsed*.75);
   const tint=bounce[style];
   sun.color.lerp(tint,1-Math.exp(-dt*11));
   cat.light.set(.54+.5*tint.r,.45+.43*tint.g,.42+.36*tint.b);
   if(gesture.kind==='call'&&u>=.244&&before<.244&&action<4)life.cue('reply');
   cat.update(elapsed,settings.quality?1:2,watch);
   layer.paint(scene,camera,ctx);
 }
 return {draw,inspect,coat:cat.coatId};
};
