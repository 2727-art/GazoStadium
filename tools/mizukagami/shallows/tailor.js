'use strict';
// Tangent slopes and fibre values from native/angler.cpp. Use the UVs of
// each garment before merging, so that the weave follows its folds.
window.lakeTailor=(()=>{
 const T=THREE,loader=new T.TextureLoader(),ready={value:0},finished=new WeakSet();
 // UV repeat, normal scale, diffuse contrast, roughness, rim, wet darkening.
 const finishes={
   skin:   ['1.8,1.3',.084,.18,.57,.08,.02],
   hair:   ['1.,1.',.24,.89,.43,.15,.16],
   cloth:  ['2.8,1.55',.26,.65,.82,.11,.23],
   leather:['1.52,1.',.17,.61,.50,.046,.13],
   straw:  ['2.,1.',.29,.78,.74,.12,.18]
 };
 const maps={},light={};
 if(window.mizukagamiMaterialRoot)loader.setPath(window.mizukagamiMaterialRoot);
 let count=0;
 for(const name of Object.keys(finishes)){
   const tex=loader.load('./angler-detail/'+name+'.png',()=>{
     if(++count===Object.keys(finishes).length)ready.value=1;
   },undefined,()=>console.warn('釣り人の標準の質感を使用します',name));
   tex.flipY=false;tex.colorSpace=T.NoColorSpace;
   tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;
   maps[name]={value:tex};
 }
 function bind(u){light.atRain=u.rain;light.atSky=u.horizon;light.atNight=u.night;}
 function coat(m,kind){
   if(!m?.isMeshStandardMaterial||finished.has(m))return m;
   if(kind==='metal'||m.metalness>.28)return lakeCraft.coat(m,'metal');
   const [tile,bump,contrast,rough,rim,damp]=finishes[kind];
   finished.add(m);
   const prev=m.onBeforeCompile,key=m.customProgramCacheKey();
   m.customProgramCacheKey=()=>key+'|angler1|'+kind;
   m.onBeforeCompile=function(shader,renderer){
     prev.call(this,shader,renderer);
     Object.assign(shader.uniforms,light,{atField:maps[kind],atHD:ready});
     shader.vertexShader='varying vec2 atUV;\n'+shader.vertexShader.replace('#include <uv_vertex>',
       '#include <uv_vertex>\natUV=uv*vec2('+tile+');');
     shader.fragmentShader=`
       varying vec2 atUV;
       uniform sampler2D atField;
       uniform vec3 atSky;
       uniform float atHD,atRain,atNight;
     `+shader.fragmentShader
       .replace('#include <color_fragment>',`
         #include <color_fragment>
         vec3 atTex=texture2D(atField,atUV).rgb;
         float atTone=(atTex.b-.5)*atHD;
         diffuseColor.rgb*=1.+${contrast}*atTone-${damp}*atRain*atHD;
       `)
       .replace('#include <roughnessmap_fragment>',`
         #include <roughnessmap_fragment>
         roughnessFactor=mix(roughnessFactor,clamp(${rough}-.17*atTone-.16*atRain,.28,.95),.78*atHD);
       `)
       .replace('#include <normal_fragment_maps>',`
         #include <normal_fragment_maps>
         vec3 atA=cross(dFdy(-vViewPosition),normal),atB=cross(normal,dFdx(-vViewPosition));
         vec2 atS=dFdx(atUV),atT=dFdy(atUV);
         vec3 atU=atA*atS.x+atB*atT.x,atV=atA*atS.y+atB*atT.y;
         atU*=inversesqrt(max(1.e-23,dot(atU,atU)));
         atV*=inversesqrt(max(1.e-23,dot(atV,atV)));
         vec2 atSlope=(2.*atTex.rg-1.)*(atHD*${bump});
         normal=normalize(normal+atSlope.x*atU+atSlope.y*atV);
       `)
       .replace('#include <opaque_fragment>',`
         vec3 atView=normalize(vViewPosition);
         float atEdge=pow(1.-clamp(dot(normal,atView),0.,1.),2.5);
         vec3 atLustre=sqrt(max(diffuseColor.rgb,vec3(.0)));
         outgoingLight+=atHD*atSky*atEdge*atLustre*${rim}*(1.-.71*atNight);
         ${kind==='hair'?`
           #if NUM_DIR_LIGHTS > 0
             vec3 atSun=directionalLights[0].direction;
             vec3 atH=normalize(atSun+atView);
             float atArc=dot(atV+normal*.135,atH);
             float atBand=exp(-52.*atArc*atArc)*max(0.,dot(atSun,normal));
             outgoingLight+=atBand*atHD*(.16+.15*atTone)*atLustre*reflectedLight.directDiffuse;
           #endif
         `:kind==='skin'?`
           outgoingLight+=atHD*(.05+.24*atEdge)*vec3(.94,.32,.18)*reflectedLight.indirectDiffuse;
         `:''}
         #include <opaque_fragment>
       `);
   };
   return m;
 }
 function finish(group,kind){group.traverse(o=>coat(o.material,kind));}
 return {bind,coat,finish,ready};
})();
