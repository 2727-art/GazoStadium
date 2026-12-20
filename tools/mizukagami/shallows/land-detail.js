'use strict';
// Numerical texture fields for outdoor materials. Their units and the seed
// are independent of the camera, the season, and the lake's mirror pass.
window.lakeDetail=(()=>{
  const T=THREE,ready={value:0},wetness={value:0};
  const fields=new Map();
  function init(renderer){
    if(fields.size)return;
    const loader=new T.TextureLoader(),names=['bark','leaf','cedar','glaze','strata','mineral'];
    const taps=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    let count=0;
    for(const name of names){
      const tex=loader.load('./land-detail/'+name+'.png',()=>{
        if(++count===names.length)ready.value=1;
      },undefined,()=>console.warn('湖岸の標準素材を使用します',name));
      tex.colorSpace=T.NoColorSpace;tex.flipY=false;
      tex.wrapS=tex.wrapT=T.RepeatWrapping;
      tex.minFilter=T.LinearMipmapLinearFilter;
      tex.anisotropy=taps;
      fields.set(name,tex);
    }
  }
  function map(name){return fields.get(name);}
  function rain(wet){wetness.value=Number(wet);}

  // Apply the same underlying relief after each area's moss, wet line,
  // shell limestone or snow shader. Keep their colour and shadow terms.
  function rock(mat,strength=1,frequency=.275){
    const before=mat.onBeforeCompile,key=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>key+'-outdoor-rock';
    mat.onBeforeCompile=(shader,renderer)=>{
      before.call(mat,shader,renderer);
      Object.assign(shader.uniforms,{
        landReady:ready,landRain:wetness,landStrata:{value:map('strata')},
        landMineral:{value:map('mineral')},landStone:{value:new T.Vector2(strength,frequency)}
      });
      shader.vertexShader='varying vec3 landPoint;\n'+shader.vertexShader
        .replace('#include <project_vertex>',`
          #include <project_vertex>
          landPoint=(modelMatrix*vec4(transformed,1.)).xyz;
        `);
      shader.fragmentShader=`
        uniform sampler2D landStrata,landMineral;
        uniform float landReady,landRain;
        uniform vec2 landStone;
        varying vec3 landPoint;
      `+shader.fragmentShader.replace('#include <lights_physical_fragment>',`
        if(landReady>.5){
          // The three tangent frames follow the cliff in world space.
          // On overhangs the same bed snakes continuously around the edge.
          vec3 N=normalize((vec4(normal,0.)*viewMatrix).xyz);
          vec3 weight=N*N;weight*=weight;
          weight/=max(.001,dot(weight,vec3(1.)));
          vec3 pt=landPoint*landStone.y;
          pt.y+=.127*pt.x-.084*pt.z;
          vec3 a=texture2D(landStrata,pt.zy).rgb;
          vec3 b=texture2D(landStrata,pt.xz).rgb;
          vec3 c=texture2D(landStrata,pt.xy).rgb;
          vec3 veins=a*weight.x+b*weight.y+c*weight.z;
          vec3 patina=texture2D(landMineral,(pt.xy+vec2(.81,-.67)*pt.z)*1.49).rgb;
          vec3 grit=texture2D(landMineral,(pt.zy+vec2(.63,.93)*pt.x)*5.61).rgb;
          float bank=1.-smoothstep(.01,.32,landPoint.y+.07*patina.b);
          float moist=max(bank,landRain*.83);
          float farFade=1.-smoothstep(21.,73.,length(vViewPosition));
          float amount=landStone.x*mix(.43,1.,farFade);
          // In snow retain hints of the large joint pattern but soften pits.
          amount*=1.-.68*smoothstep(.62,.90,min(diffuseColor.r,diffuseColor.b));
          float shadowLine=smoothstep(.045,.39,veins.r);
          float lichen=smoothstep(.57,.93,patina.g+.17*grit.b)*
            smoothstep(-.42,.77,N.y)*(1.-bank);
          float mica=smoothstep(.68,.92,grit.r+veins.r*.18);
          float tone=1.+1.35*(veins.r-.52)+.36*(patina.r-.5)+.34*(grit.b-.5);
          vec3 hue=mix(vec3(.86,.89,.94),vec3(1.07,1.026,.974),patina.b);
          hue*=mix(vec3(.72,.61,.54),vec3(1.),shadowLine);
          hue=mix(hue,vec3(.70,.90,.42),.71*lichen);
          diffuseColor.rgb*=mix(vec3(1.),hue*clamp(tone,.21,1.57),amount);
          diffuseColor.rgb*=1.-.12*landRain*(1.-bank);
          roughnessFactor=clamp(roughnessFactor+amount*(.14*lichen-.25*mica-.09*moist),.13,1.);
          // Remove the axial component before transforming back into the
          // view frame. This also keeps the normals consistent in the mirror.
          vec3 slope=vec3(0.,a.b-.5,a.g-.5)*weight.x+
            vec3(b.g-.5,0.,b.b-.5)*weight.y+vec3(c.g-.5,c.b-.5,0.)*weight.z;
          slope-=N*dot(N,slope);
          normal=normalize(normal+mat3(viewMatrix)*slope*(.84-.23*moist)*amount);
        }
        #include <lights_physical_fragment>
      `);
    };
  }
  return {map,ready,wetness,init,rock,rain};
})();
