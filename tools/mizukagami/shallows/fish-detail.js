'use strict';
// Linear material and motion fields. A single set of GPU textures is shared
// between the live shoals, the catch, the atlas, the aquarium and the dragon.
window.lakeFishDetail=(()=>{
 const T=THREE,ready={value:0},loader=new T.TextureLoader();
 let loaded=0;
 function data(name,cyclic=true){
   const tex=loader.load('./fish-detail/'+name+'.png',()=>{
     if(++loaded===3)ready.value=1;
   },undefined,()=>console.warn('魚の標準描画を使用します',name));
   tex.flipY=false;tex.colorSpace=T.NoColorSpace;
   tex.wrapS=T.RepeatWrapping;
   tex.wrapT=cyclic?T.RepeatWrapping:T.ClampToEdgeWrapping;
   tex.generateMipmaps=cyclic;
   tex.minFilter=cyclic?T.LinearMipmapLinearFilter:T.LinearFilter;
   tex.magFilter=T.LinearFilter;
   return {value:tex};
 }
 const uniforms={fishHD:ready,scaleField:data('scales'),finField:data('fin'),swimField:data('swim',false)};
 const shader=`
   uniform float fishHD;
   uniform sampler2D scaleField,finField;
   vec3 fishScales(vec2 rows){
     vec3 tex=texture2D(scaleField,rows*.125).rgb;
     return mix(vec3(0.,0.,.55),vec3(tex.rg*2.-1.,tex.b),fishHD);
   }
 `;
 const motion=`
   uniform float fishHD;
   uniform sampler2D swimField;
   // Arc length s, phase in radians. Lateral, longitudinal and tangent
   // relative to the backbone at the centre of mass (s = .33).
   vec3 fishStroke(float s,float beat){
     s=clamp(s,0.,1.);
     vec3 curve=textureLod(swimField,vec2(beat*.159154943,s),0.).rgb;
     vec3 decoded=(curve*255.-vec3(128.,0.,128.))/vec3(600.,3315.,128.);
     float f=beat-6.4*s;
     vec3 simple=vec3(.097*s*s*sin(f),0.,.194*s*sin(f)-.621*s*s*cos(f));
     return mix(simple,decoded,fishHD);
   }
 `;
 return {uniforms,shader,motion,ready};
})();
