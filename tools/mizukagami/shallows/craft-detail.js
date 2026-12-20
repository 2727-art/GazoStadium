'use strict';
// Each finish adds one packed, mipmapped non-colour texture. Geometry, fog,
// direct and lantern light, shadows and the existing rod/bump maps stay live.
window.lakeCraft=(()=>{
 const T=THREE,ready={value:0},loader=new T.TextureLoader(),finished=new WeakSet();
 const fields={},light={};
 if(window.mizukagamiMaterialRoot)loader.setPath(window.mizukagamiMaterialRoot);
 let loaded=0;
 for(const name of ['plank','bronze','braid','polish']){
   const field=loader.load('./craft-detail/'+name+'.png',()=>{
     if(++loaded===4)ready.value=1;
   },undefined,()=>console.warn('船と釣り具の標準描画を使用します',name));
   field.flipY=false;field.colorSpace=T.NoColorSpace;
   field.wrapS=field.wrapT=T.RepeatWrapping;
   field.anisotropy=4;
   fields[name]={value:field};
 }
 function bind(u){
   light.caSky=u.upper;light.caHorizon=u.horizon;light.caRain=u.rain;
   light.caTint=u.sunTint;light.caNight=u.night;
 }
 // The sampler's first two channels perturb the normal in the local UV
 // frame. This works for merged timbers and tapered sections of a bent rod.
 const declarations=`
   varying vec2 caUV;
   uniform sampler2D caField;
   uniform float caHD, caRain, caNight;
   uniform vec3 caSky, caHorizon, caTint;
   vec3 caBump(vec3 n,vec2 d){
     vec3 dp0=dFdx(-vViewPosition),dp1=dFdy(-vViewPosition);
     vec2 st0=dFdx(caUV),st1=dFdy(caUV);
     vec3 a=cross(dp1,n),b=cross(n,dp0);
     vec3 tangent=a*st0.x+b*st1.x;
     vec3 crosswise=a*st0.y+b*st1.y;
     tangent*=inversesqrt(max(1.e-23,dot(tangent,tangent)));
     crosswise*=inversesqrt(max(1.e-23,dot(crosswise,crosswise)));
     return normalize(n+tangent*d.x+crosswise*d.y);
   }
 `;
 // Channel choices reflect the UV convention of each part. Scarfed hull
 // boards run along U. Cylinders on the rod turn around U and run along V.
 const finishes={
   wood:['plank','vec2(.91,1.31)',.21,.51,`
     float latewood=smoothstep(.08,.77,ca.z);
     diffuseColor.rgb*=mix(vec3(.48,.34,.23),vec3(1.35,1.39,1.36),latewood);
     diffuseColor.rgb*=1.-.12*caRain;
   `],
   metal:['bronze','vec2(1.,1.)',.135,.279,`
     float oxide=1.-smoothstep(.28,.57,ca.z);
     diffuseColor.rgb=mix(diffuseColor.rgb*(.70+.54*ca.z),vec3(.048,.11,.088),.42*oxide);
   `],
   rope:['braid','vec2(3.,.61)',.36,.72,`
     diffuseColor.rgb*=.38+1.18*ca.z;
   `],
   wrap:['braid','vec2(2.,4.)',.32,.59,`
     diffuseColor.rgb*=.44+1.24*ca.z;
   `],
   rod:['polish','vec2(1.,1.)',.111,.255,`
     diffuseColor.rgb*=.68+.76*ca.z;
   `],
   lacquer:['polish','vec2(1.,1.)',.092,.254,`
     diffuseColor.rgb*=.76+.53*ca.z;
   `]
 };
 function coat(m,kind){
   if(!m?.isMeshStandardMaterial||finished.has(m))return m;
   finished.add(m);
   const [map,tile,strength,rough,colour]=finishes[kind];
   const previous=m.onBeforeCompile,key=m.customProgramCacheKey();
   const metal=kind==='metal',silk=kind==='wrap'||kind==='rope';
   const reflection=metal?.68:silk?.018:kind==='wood'?.079:.19;
   m.customProgramCacheKey=()=>key+'|lakeCraft1|'+kind;
   m.onBeforeCompile=function(shader,renderer){
     previous.call(this,shader,renderer);
     Object.assign(shader.uniforms,light,{caField:fields[map],caHD:ready});
     shader.vertexShader='varying vec2 caUV;\n'+shader.vertexShader.replace('#include <uv_vertex>',
       '#include <uv_vertex>\ncaUV=uv*'+tile+';');
     shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+declarations)
       .replace('#include <color_fragment>',`
         #include <color_fragment>
         vec3 ca=texture2D(caField,caUV).rgb;
         vec3 caBase=diffuseColor.rgb;
         ${colour}
         diffuseColor.rgb=mix(caBase,diffuseColor.rgb,caHD);
       `)
       .replace('#include <roughnessmap_fragment>',`
         #include <roughnessmap_fragment>
         float caR=clamp(${rough}+.35*(.56-ca.z)-.125*caRain,.16,.93);
         roughnessFactor=mix(roughnessFactor,caR,caHD);
       `)
       .replace('#include <normal_fragment_maps>',`
         #include <normal_fragment_maps>
         normal=caBump(normal,(2.*ca.rg-1.)*(caHD*${strength}));
       `)
       .replace('#include <opaque_fragment>',`
         // Analytic reflection of the lake horizon on curved polished edges.
         vec3 caView=normalize(vViewPosition);
         vec3 caRay=inverseTransformDirection(reflect(-caView,normal),viewMatrix);
         float caEdge=pow(1.-clamp(dot(normal,caView),0.,1.),3.);
         vec3 caAir=mix(caHorizon,caSky,smoothstep(.015,.68,caRay.y));
         caAir*=.26+.74*smoothstep(-.17,.06,caRay.y);
         caAir+=caHorizon*(1.-smoothstep(.018,.126,abs(caRay.y-.065)))*1.45;
         caAir+=caTint*vec3(.28,.19,.083)*(1.-smoothstep(.03,.11,abs(caRay.y+.24)));
         vec3 caColour=${metal?'mix(sqrt(max(diffuseColor.rgb,vec3(.0))),vec3(1.),.21)':'vec3(1.)'};
         outgoingLight+=caHD*caAir*caColour*(.27+.73*(1.-caNight))*
            (${reflection}+.094*caRain)*(.28+.86*caEdge+.32*ca.z);
         #include <opaque_fragment>
       `);
   };
   return m;
 }
 function finish(group){
   group.traverse(o=>{
     const m=o.material;
     if(!m?.isMeshStandardMaterial||m.transparent)return;
     coat(m,m.map?'wood':m.metalness>=.25?'metal':'lacquer');
   });
 }
 return {bind,coat,finish,ready};
})();
