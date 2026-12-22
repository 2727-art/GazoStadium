'use strict';
// The calendar owns both clocks. Render the same instant when joining partway
// through a transition, switching lenses, or returning from a hidden tab.
window.lakeSkyBlend=function(){
 const b=window.lakeClimate?.blend();
 if(!b)return null;
 const weight=k=>(b.fromWeather===k?1-b.weatherMix:0)+(b.weather===k?b.weatherMix:0);
 return {from:b.fromTime,to:b.time,amount:b.timeMix,
   mist:weight(1),rain:weight(2),snow:weight(3),cloud:weight(4)};
};

// Metres per second in lake XZ. Sample the same continuous gust at both
// cameras, even when the background shore is throttled or a photo is held.
window.lakeBreeze=function(t,rain,out){
 const speed=(1.03+.39*Math.sin(.53*t)+.21*Math.cos(1.13*t)+.08*Math.sin(2.73*t))*(1+.70*rain);
 const angle=.61+.63*Math.sin(.21*t)+.24*Math.sin(.83*t);
 return out.set(-Math.cos(angle)*speed,-Math.sin(angle)*speed);
};

// The lake is composed from two live camera renders. No panorama, baked reflection
// or screen backdrop. The main pass also supplies the underwater depth and color.
window.createLakeRenderer = function(renderer,scene,kit) {
 const T=THREE, v3=(...args)=>new T.Vector3(...args), col=hex=>new T.Color(hex);
 const half=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float');
 const data=half?T.HalfFloatType:T.UnsignedByteType;
 const target=(depthBuffer=true)=>new T.WebGLRenderTarget(2,2,{type:data,depthBuffer});
 const raw=target(),mirror=target(),equator=target(false),bloom=target(false);
 raw.depthTexture=new T.DepthTexture(2,2,T.UnsignedIntType);
 const high=renderer.capabilities.isWebGL2;
 const sun=new T.DirectionalLight(0xffe5c2,3.15),hemi=new T.HemisphereLight(0xe5f8ff,0xf7d1a2,1.12);
 sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
 Object.assign(sun.shadow.camera,{top:21,bottom:-21,left:-24,right:24,near:1,far:103});
 sun.shadow.bias=-.00022;sun.shadow.normalBias=.027;sun.shadow.radius=2;
 sun.target.position.set(0,0,-4);scene.add(sun,sun.target,hemi);
 scene.fog=new T.FogExp2(0xf1dabb,.016);
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.shadowMap.autoUpdate=false;
 const rnd=kit.rng(4114), noiseData=new Uint8Array(256*256*4);
 for(let i=0;i<noiseData.length;i++)noiseData[i]=rnd()*256;
 const noise=new T.DataTexture(noiseData,256,256);
 noise.wrapS=noise.wrapT=T.RepeatWrapping;noise.magFilter=noise.minFilter=T.LinearFilter;noise.needsUpdate=true;
 const un=value=>({value});
 const footprints=Array.from({length:16},()=>new T.Vector4(80,80,-20,0));
 const U={clock:un(0),waterTint:un(v3(1,1,1)),night:un(0),rain:un(0),grain:un(noise),sunDir:un(v3()),sunTint:un(col(0xffffff)),
    upper:un(col(0x4996c5)),horizon:un(col(0xfed49d)),mist:un(scene.fog.color),cloud:un(col(0xffcf90)),
    photo:un(raw.texture),zBuffer:un(raw.depthTexture),reflection:un(mirror.texture),
    toWorld:un(new T.Matrix4()),toMirror:un(new T.Matrix4()),rings:un(footprints),
    pixel:un(new T.Vector2()),hull:un(new T.Vector4()),velocity:un(0),fogAmount:un(.015),aerial:un(0)};
 U.sanctum=un(0);U.serpent=un(v3(24,-64,0));
 U.lakeWind=un(new T.Vector2());U.campGlint=un(new T.Vector4(0,0,0,0));
 scene.userData.lakeWind=U.lakeWind.value;
 U.bankGlow=un(new T.Vector4(3,1.23,4.8,1));scene.userData.bankGlow=U.bankGlow.value;
 U.cells=un(lakeCaustics(kit));U.detail=un(1);U.evening=un(0);
 // Only numerical fields are precomputed. The lake, sky, reflections and
 // underwater objects come from the two live renders below. Keep the
 // procedural path available while loading, including on a missing file.
 const loader=new T.TextureLoader();
 function fields(folder,ready,keys){
   let n=0;
   U[ready]=un(0);
   for(const [key,file,clamp] of keys){
     const tex=loader.load('./'+folder+'-detail/'+file+'.png',()=>{
       if(++n===keys.length)U[ready].value=1;
     },undefined,()=>console.warn('標準描画を使用します',folder,file));
     tex.colorSpace=T.NoColorSpace;tex.flipY=false;
     if(!clamp)tex.wrapS=tex.wrapT=T.RepeatWrapping;
     tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
     U[key]=un(tex);
   }
 }
 fields('water','fieldsReady',[['windField','wave'],['fluxField','flux'],['impulse','ripple',true]]);
 fields('light','lightReady',[['wisps','mist'],['leafGaps','canopy'],['airLut','air',true]]);
 const air=target(false);
 air.texture.minFilter=air.texture.magFilter=T.NearestFilter;
 U.airLayer=un(air.texture);U.airSize=un(new T.Vector2());
 U.vapour=un(0);U.snowfall=un(0);U.dawnLight=un(0);U.woodLight=un(0);
 U.overcast=un(0);U.weatherVeil=un(0);
 U.occMap=un(null);U.dayProjection=un(sun.shadow.matrix);U.keyRay=un(v3());
 U.toScreen=un(new T.Matrix4());
 const sky=new T.Mesh(new T.SphereGeometry(183,40,22),new T.ShaderMaterial({uniforms:U,side:T.BackSide,
    fog:false,depthWrite:false,
    vertexShader:`
      varying vec3 dir;
      void main(){ dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w*.999995; }
    `,
    fragmentShader:lakeAtmosphere}));
 sky.frustumCulled=false;sky.renderOrder=-100;scene.add(sky);
 const flat=new T.OrthographicCamera(-1,1,1,-1,0,2);
 const vertex=`varying vec2 q;
 void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}`;
 const geo=new T.PlaneGeometry(2,2);
 function screen(uniforms,fragmentShader){
    const screenMesh=new T.Mesh(geo,new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader,depthTest:false,depthWrite:false}));
    screenMesh.frustumCulled=false;return screenMesh;
 }
 const scatter=screen(U,lakeVolumeShader);
 const water=screen(U,lakeSurfaceShader);
 // Keep the live calendar on a single shader program so that the first fog
 // bank or snowfall never triggers recompilation in the middle of a cast.
 const outdoorSky=sky.material;
 let morningSky,morningWater,dawn=false;
 function terrace(on){
   if(dawn===on)return;
   dawn=on;
   if(on&&!morningSky){
     function variant(base){
       const m=new T.ShaderMaterial({uniforms:U,vertexShader:base.vertexShader,fragmentShader:base.fragmentShader,
         side:base.side,depthWrite:base.depthWrite,depthTest:base.depthTest,defines:{LAKE_MORNING:1}});
       return m;
     }
     morningSky=variant(outdoorSky);morningWater=variant(water.material);
   }
   sky.material=on?morningSky:outdoorSky;
   if(!on){U.vapour.value=0;U.snowfall.value=0;}
 }
 const regularWater=water.material;
 // Accumulate the low sun's rays in the alpha channel of the bloom pass.
 const shafts=un(v3());
 const blur=screen({layer:un(equator.texture),pixel:U.pixel,zBuffer:U.zBuffer,shafts},`
    varying vec2 q;uniform sampler2D layer,zBuffer;uniform vec2 pixel;uniform vec3 shafts;
    void main(){
      vec3 c=vec3(0.);
      for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
        vec3 l=texture2D(layer,q+vec2(float(i),float(j))*pixel*3.5).rgb;
        c+=max(vec3(0.),l-.83)*.04;
      }
      float haze=0.;
      if(shafts.z>.001){
        vec2 delta=shafts.xy-q;
        float dist=length(delta*vec2(pixel.y/pixel.x,1.));
        float falloff=exp(-5.*dist)*smoothstep(.34,.68,q.y);
        if(falloff>.004){
          float j=fract(dot(gl_FragCoord.xy,vec2(.618,.435)));
          for(int i=0;i<22;i++){
            float u=(float(i)+j)*.04545;
            float depth=texture2D(zBuffer,q+delta*u).r;
            haze+=step(.999996,depth)*(1.-u);
          }
          haze*=falloff*shafts.z*.09;
        }
      }
      gl_FragColor=vec4(c,haze);
    }
 `);
 const portrait=un(0);
 // Bound the shimmer in projected hearth coordinates. The opaque depth
 // buffer rejects both ends of a displacement at the fish/utensil edges.
 const plume=un(new T.Vector4()),refraction=un(new T.Vector4()),cutoff=un(new T.Vector4());
 const airFlow=un(noise),base=v3(),tip=v3();
 function hotAir(cam,fire){
   plume.value.z=0;
   if(!fire)return;
   base.set(0,8,0).applyMatrix4(fire.root.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
   tip.set(0,39,0).applyMatrix4(fire.root.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
   if(base.z>=-1||tip.z>=-1)return;
   const m=cam.projectionMatrix.elements;
   const z=x=>.5*(1-m[10]-m[14]/x);
   cutoff.value.set(z(base.z-1),z(base.z-6),z(tip.z-1),z(tip.z-6));
   const radius=-5.2*m[0]/base.z;
   base.applyMatrix4(cam.projectionMatrix);tip.applyMatrix4(cam.projectionMatrix);
   if(tip.y-base.y<.008)return;
   plume.value.set(.5+.5*base.x,.5+.5*base.y,radius,.5*(tip.y-base.y));
   refraction.value.set(fire.clock.value,fire.draft.value.x*.119,fire.heat.value*(U.detail.value ? .014 : .009),
     .5*(tip.x-base.x)/radius);
   airFlow.value=fire.flow.value;
 }
 const final=screen({plume,refraction,cutoff,airFlow,zBuffer:U.zBuffer,portrait,layer:un(equator.texture),bloom:un(bloom.texture),pixel:U.pixel,night:U.night,aerial:U.aerial},`
   varying vec2 q;uniform sampler2D layer,bloom,zBuffer;uniform vec2 pixel;uniform float night,aerial,portrait;
   uniform sampler2D airFlow;
   uniform vec4 plume,refraction,cutoff;
   vec2 throughHeat(){
     if(plume.z<=0.)return q;
     vec2 p=(q-plume.xy)/plume.zw;
     float h=p.y;
     if(h<=0.||h>=1.)return q;
     p.x-=h*(refraction.w+refraction.y*h);
     if(abs(p.x)>1.24)return q;
     vec2 depth=mix(cutoff.xy,cutoff.zw,h);
     float gate=smoothstep(depth.x,depth.y,texture2D(zBuffer,q).r);
     vec2 uv=p*vec2(.41,1.04)-vec2(.032,.62)*refraction.x;
     vec2 a=texture2D(airFlow,uv).rg-.5;
     vec2 b=texture2D(airFlow,uv*1.82+.22*a+vec2(.21,.31)*refraction.x).gr-.5;
     float density=smoothstep(0.,.23,h)*(1.-smoothstep(.38,1.,h))*
       (1.-smoothstep(.12,1.16,abs(p.x+.43*a.x)+.22*h));
     vec2 shift=(a+.46*b)*vec2(1.,.49*pixel.y/pixel.x)*plume.z*refraction.z;
     shift=clamp(shift,-pixel*2.8,pixel*2.8)*density*gate;
     float safe=smoothstep(depth.x,depth.y,texture2D(zBuffer,q+shift).r);
     return q+shift*safe;
   }
   void main(){
     vec4 b=texture2D(bloom,q);
     for(int i=0;i<8;i++){
       vec2 dir=vec2(cos(float(i)*.7854),sin(float(i)*.7854));
       b+=texture2D(bloom,q+dir*pixel*7.);
     }
     vec3 c=texture2D(layer,throughHeat()).rgb;
     float focus=aerial*smoothstep(.29,.52,abs(q.y-.485));
     if(focus>.01){
       vec3 edge=c;
       for(int i=0;i<8;i++){
         float a=float(i)*2.4;
         edge+=texture2D(layer,q+vec2(cos(a),sin(a))*sqrt(float(i+1))*pixel*focus).rgb;
       }
       c=mix(c,edge/9.,.89*focus);
     }
     // Distance-dependent lens softness in quiet mode. The boat, hands
     // and guard hairs are sharp; the opposite shore falls out of focus.
     if(portrait>.005){
       float coc=portrait*smoothstep(.978,.997,texture2D(zBuffer,q).r);
       if(coc>.01){
         vec3 farColor=c;
         float total=1.;
         for(int i=0;i<14;i++){
           float a=float(i)*2.4;
           vec2 v=q+vec2(cos(a),sin(a))*sqrt(float(i)+.5)*pixel*coc*1.12;
           float farWeight=smoothstep(.974,.991,texture2D(zBuffer,v).r);
           vec3 sampleColor=texture2D(layer,v).rgb;
           float w=farWeight*(1.+min(2.5,dot(sampleColor,vec3(.22,.53,.16))));
           farColor+=w*sampleColor;
           total+=w;
         }
         c=mix(c,farColor/total,.95*coc);
       }
       c*=1.-.15*portrait*pow(length(q-.5)*1.38,2.);
     }
     c+=b.rgb*(.031+.038*night+.021*portrait);
     c+=vec3(1.,.37,.088)*b.a*.065;
     c*=1.-.22*pow(length(q-.5)*1.38,2.);
     c=c*(2.28*c+.20)/(c*(2.25*c+.66)+.19);
     c=mix(vec3(dot(c,vec3(.23,.67,.10))),c,1.09);
     gl_FragColor=vec4(max(c,vec3(.0)),1.);
     #include <colorspace_fragment>
   }
 `);
 // Keep the light-space texel grid stable while panning on the boat.
 const right=v3(),up=v3();
 function snapShadow(axis,step){
   const offset=axis.dot(dir);
   dir.addScaledVector(axis,Math.round(offset/step)*step-offset);
 }
 const eye=v3(),dir=v3(),mirrorCam=new T.PerspectiveCamera();
 const plane=new T.Plane(v3(0,1,0),0),clip=new T.Vector4(),corner=new T.Vector4();
 function reflection(camera){
    // Mirror eye and look direction in lake Y=0. Replace the near plane with
    // the waterline in mirror-camera space so submerged geometry is clipped.
    eye.copy(camera.position);eye.y=-eye.y;
    camera.getWorldDirection(dir);dir.y=-dir.y;
    // Invert the reflected up axis as well, preserving roll during turns.
    mirrorCam.up.setFromMatrixColumn(camera.matrixWorld,1).negate();
    mirrorCam.up.y*=-1;
    mirrorCam.position.copy(eye);mirrorCam.lookAt(eye.add(dir));mirrorCam.updateMatrixWorld(true);
    mirrorCam.projectionMatrix.copy(camera.projectionMatrix);
    const e=mirrorCam.projectionMatrix.elements;
    plane.setComponents(0,1,0,.025).applyMatrix4(mirrorCam.matrixWorldInverse);
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
    corner.set(Math.sign(clip.x),Math.sign(clip.y),1,1).applyMatrix4(camera.projectionMatrixInverse);
    clip.multiplyScalar(2/clip.dot(corner));
    e[2]=clip.x-e[3]; e[6]=clip.y-e[7];e[10]=clip.z-e[11];e[14]=clip.w-e[15];
    mirrorCam.projectionMatrixInverse.copy(mirrorCam.projectionMatrix).invert();
    U.toMirror.value.multiplyMatrices(mirrorCam.projectionMatrix,mirrorCam.matrixWorldInverse);
    sky.position.copy(mirrorCam.position);
    renderer.setRenderTarget(mirror);renderer.render(scene,mirrorCam);
 }
 const phases=[
   [0x6fbad0,0xffd7a1,0xffedd0,0xffe3bc,0xf9d6a5,0xe2feff,0xd2bea5, 1.4,2.98, 24,13,-5,.016,.08],
   [0x0067bd,0xb2defb,0xfbf7f6,0xfff7df,0x8bbfdf,0xe0f2ff,0xcabab2, 1.27,3.83, 13,22,-12,.0096,.0],
   [0x4f497c,0xff9056,0xff956b,0xffad5e,0xe6917e,0xffe1cf,0xc7a19d, 1.29,4.45,-17,10,15,.013,.56],
   [0x030724,0x345ea4,0x284881,0x9bceff,0x335886,0x86bffc,0x927c8b, .53,1.23,7,15,17,.016,1.]
 ];
 // The same sky, low fog, sunlight and lake shaders drive seasonal photos.
 // These palettes only apply while using the four-season camera.
 const seasonSkies=[
   [0x67bad8,0xffdebc,0xfff0ea,0xffe9da,0xffdad1,0xfff4f4,0xe5caad, 1.55,3.22, 23,14,-8,.016,.065],
   [0x006ecb,0xa0edff,0xf8fbff,0xfffbdf,0xb5e4ed,0xd5f2ff,0xb7d5a7, 1.34,3.95, 12,25,-14,.011,.012],
   phases[2],
   [0x6586ba,0xb3cae3,0xeff8ff,0xe9efff,0xb5cee9,0xd2e6ff,0xbacfe1, 1.15,2.05, 5,14,-9,.029,.44]
 ];
 const waterTints=[[1.25,.98,1.07],[.76,1.33,1.43],[1.25,.87,.79],[1.45,.77,1.55]];
 // Warm low key light with a cooler skylight on the shadowed shore.
 const daybreak=[
   [0x6bb7dc,0xffc696,0xffdcce,0xffd4a3,0xfdd2b8,0xfff5f2,0xf2ced0,1.57,3.78, 4,7.4,-20,.0125,.068],
   [0x0078bd,0xffe9b3,0xfff7e9,0xffe4ae,0xb6e5e5,0xe7fdff,0xc3def3,1.46,4.19, 5,8.3,-20,.0099,.028],
   [0x5c97ce,0xffb875,0xffc081,0xffc674,0xfcd2a5,0xfff4ef,0xe5b189,1.49,3.98, 3,6.8,-20,.0124,.108],
   [0x7197c5,0xffb9b7,0xffced2,0xffd2b2,0xd0d8f1,0xe1efff,0xd8d6fc,1.21,2.77, 2,6.4,-20,.016,.084]
 ];
 const dawnWater=[[1.1,1.13,1.19],[.76,1.31,1.56],[1.17,.94,.99],[1.37,.88,1.71]];
 const silver=col(0xc9dfec),ice=col(0xaabfdd),veil=col(0xffeddc);
 const cloudDeck=[0x7992ad,0xc9d6e2,0xb0c2d7,0xe5ecff,0x9eb5c9,0xd6e7fa,0xa4b8cb].map(col);
 const regionalTones=[
   [0x0a93b9,0xc0efe1,0xffffde,0xffedb4,0xa5dec9,0xc6eeff,0x88a381],
   [0x349acc,0xbee4e7,0xfcf3d2,0xffdfa0,0x81beae,0xc2e2f4,0x7a997e],
   [0x047abe,0xc2eded,0xfff8e5,0xffedc8,0x8fd5df,0xc9edf6,0x92c6c0],
   [0x166eb4,0xc5f6ff,0xfffff0,0xffedce,0x8ac4d6,0xc7e6ff,0x84a1a9],
   [0x075bcb,0xcbeaff,0xffffff,0xfff3df,0x90cded,0xd2eeff,0xb1bfc8],
   [0x007bc7,0xabe6ff,0xffffff,0xfff7e2,0x90d4ed,0xd4f8fc,0xe6ddc9]
 ].map(colors=>colors.map(col));
 const blueLight=[[20,12,-1],[2,22,22],[23,9,-9.6],[23,16,-7]].map(p=>v3(...p));
 const eddyLight=[[20,14,12],[-15,25,14],[-7,10.1,-20],[-7,11.7,-20]].map(p=>v3(...p));
 const mapFog=()=>Math.max(.0022,scene.fog.density*.15);
 let first=true,rain=0,next=0;
 const poolSkies=[
   [0x263069,0xbb95c9,0xaf92c5,0xffdfb8,0x888ece,0xc8dbff,0x73648f],
   [0x0b2654,0x82bdd5,0x6784ae,0xbdd9ff,0x688db5,0xbce8ff,0x627fa7],
   [0x161942,0xd079a6,0x915991,0xffc494,0x806eab,0xb6b7ff,0x875588],
   [0x030421,0x39428a,0x213164,0x93c6ff,0x304477,0x88c5ff,0x514982]
 ];
 // Work in linear light. Each endpoint has its own local palette and sun
 // direction, so even a crossing from blue water to a wooded shore is continuous.
 const tones=[U.upper.value,U.horizon.value,U.cloud.value,sun.color,scene.fog.color,hemi.color,hemi.groundColor];
 const begin=tones.map(()=>col(0)),end=tones.map(()=>col(0)),rayStart=v3(),rayEnd=v3();
 const paint=col(0);
 function lighting(t,dt,idx,wet,season,weather,focus,calendarSeason,holdDawn=false){
    const live=window.lakeSkyBlend();
    scene.userData.skyBlend=live;
    const to=live&&!holdDawn?live.to:idx;
    const from=live&&!holdDawn&&live.amount<1?live.from:to;
    const mix=from===to?0:live.amount;
    const weight=i=>(from===i?1-mix:0)+(to===i?mix:0);
    const veranda=season!==undefined&&weather!==undefined;
    const misty=live?.mist??+(weather===1),snow=live?.snow??+(weather===3);
    const cloudy=live?.cloud??+(weather===4);
    const layer=veranda?1:misty+snow;
    const layered=!!live||layer>0;
    const a=first||layered!==dawn?1:1-Math.exp(-dt*4.8);first=false;
    terrace(layered);
    U.vapour.value=misty;U.snowfall.value=snow;U.overcast.value=cloudy;U.weatherVeil.value=layer;
    if(live)rain=live.rain;
    else rain+=((wet?1:0)-rain)*a;
    U.rain.value=rain;
    window.lakeBreeze(t,rain,U.lakeWind.value);
    const eddy=focus?lakeWorld.eddyMix(focus.x,focus.z):0;
    const deep=focus?lakeWorld.twilight(focus.x,focus.z):0;
    const strait=focus?lakeWorld.straitMix(focus.x,focus.z):0;
    const blue=focus?lakeWorld.blueMix(focus.x,focus.z):0;
    const forest=focus?lakeWorld.hollowMix(focus.x,focus.z):0;
    const coast=focus?lakeWorld.strand(focus.x,focus.z):0;
    U.sanctum.value=deep;
    const grove=focus?Math.max(0,Math.min(1,(-focus.x-18)/15,(focus.z+34)/9)):0;
    const palette=i=>veranda?(i===0?daybreak[season]:phases[i]):seasonSkies[season]||phases[i];
    const start=palette(from),finish=palette(to);
    const phase=i=>start[i]+(finish[i]-start[i])*mix;
    if(waterTints[season])U.waterTint.value.fromArray((veranda?dawnWater:waterTints)[season]);
    else U.waterTint.value.set(1,1,1);
    // Seasonal tints retain the free lake's sun direction and exposure.
    if(calendarSeason!==undefined&&calendarSeason!==1){
      const tint=waterTints[calendarSeason];
      U.waterTint.value.set(...tint.map(v=>1+.55*(v-1)));
    }
    U.woodLight.value=Math.max(grove,forest);
    U.dawnLight.value+=(weight(0)-U.dawnLight.value)*a;
    U.evening.value+=(weight(2)-U.evening.value)*a;
    U.clock.value=t;U.night.value+=(phase(13)-U.night.value)*a;
    function sample(idx,p,colors,dir){
     for(let i=0;i<colors.length;i++){
      const end=colors[i].setHex(p[i]);
      if(idx<2&&season===undefined){
        if(grove)end.lerp(regionalTones[0][i],grove*.49);
        if(forest)end.lerp(regionalTones[1][i],forest*.77);
        if(strait)end.lerp(regionalTones[2][i],strait*.81);
        if(eddy)end.lerp(regionalTones[3][i],eddy*.79);
        if(blue)end.lerp(regionalTones[4][i],blue*(idx===0?.28:.85));
        if(coast)end.lerp(regionalTones[5][i],coast*.68);
      }
      if(deep>0)end.lerp(paint.setHex(poolSkies[idx][i]),deep*(season===undefined?1:.69));
      if(i<5&&rain)end.lerp(paint.setHex(i===0?0x39516b:0x7a9cbc).multiplyScalar(1-p[13]*.85),rain*(i===3?.72:.87));
      if(calendarSeason!==undefined&&calendarSeason!==1&&i<5&&idx<2)end.lerp(paint.setHex(seasonSkies[calendarSeason][i]),.19);
      if(misty&&i<5)end.lerp(i===1||i===4?veil:silver,misty*(i===3?.19:.51)*(1-p[13]*.82));
      if(snow&&i<5)end.lerp(i===0?ice:silver,snow*(i===3?.76:.83)*(1-p[13]*.89));
      if(i===5||i===6){
        const sky=i===5;
        // Skylight in shadow stays cooler than the sun on exposed faces.
        if(idx===0||idx===2)end.lerp(paint.setHex(sky?0xbad7ff:0xb694a2),sky?.32:.27);
        if(idx===3)end.lerp(paint.setHex(sky?0x89adff:0x58649c),.42);
        if(rain)end.lerp(paint.setHex(sky?0xc9e5ff:0x8497b4).multiplyScalar(1-p[13]*.64),rain*.58);
        if(snow)end.lerp(paint.setHex(sky?0xf4fbff:0xc6ddf9).multiplyScalar(1-p[13]*.72),.53*snow);
      }
      if(i===3&&idx===0)end.lerp(paint.setHex(0xffbf79),.44*(1.-rain)*(1.-snow));
      if(cloudy)end.lerp(paint.copy(cloudDeck[i]).multiplyScalar(1-p[13]*.89),cloudy*(i<5?.69:.39));
     }
     // The midday sun picks out the strata on the seaward faces of the arch.
     dir.set(p[9],p[10],p[11]);
     if(idx===1&&season===undefined){
       dir.x+=3*strait-21*coast;
       dir.z+=25*coast+17*forest+18*strait;
     }
     if(blue)dir.lerp(blueLight[idx],blue);
     if(eddy)dir.lerp(eddyLight[idx],eddy);
     dir.normalize();
    }
    sample(from,start,begin,rayStart);
    if(mix)sample(to,finish,end,rayEnd);
    for(let i=0;i<tones.length;i++)tones[i].lerp(mix?begin[i].lerp(end[i],mix):begin[i],a);
    hemi.intensity+=(phase(7)*(1+.15*deep+.085*rain+.06*snow+.13*cloudy)-hemi.intensity)*a;
    sun.intensity+=(phase(8)*(1-.34*deep)*(1-.72*rain-.31*misty-.58*snow-.55*cloudy)-sun.intensity)*a;
    if(mix)rayStart.lerp(rayEnd,mix).normalize();
    sun.position.lerp(rayStart.multiplyScalar(48).add(sun.target.position),a);
    U.sunDir.value.copy(sun.position).sub(sun.target.position).normalize();
    U.keyRay.value.copy(U.sunDir.value);
    U.sunDir.value.y*=.75-.12*U.evening.value-.22*Math.max(0,U.night.value*2-1);U.sunDir.value.normalize();
    U.sunTint.value.copy(sun.color);
    scene.fog.density+=((phase(12)+deep*.009+forest*.011+strait*.012+rain*.016+misty*.010+snow*.009+cloudy*.004)-scene.fog.density)*a;U.fogAmount.value=scene.fog.density;
    return U.night.value;
 }
 lakeCraft.bind(U);lakeTailor.bind(U);
 return {
   lighting,
   // Use the lake's interpolated key light, including rain, fog and moonlight.
   companionLight(out){
     const power=Math.min(1.08,.115+.248*sun.intensity);
     const c=sun.color;
     out.set(.085+.915*c.r,.098+.902*c.g,.105+.895*c.b).multiplyScalar(power);
   },
   ripple(x,z,t,power){footprints[next++%footprints.length].set(x,z,t,power);},
   clearRipples(){for(const r of footprints)r.w=0;},
   resize(w,h,quality){
     U.detail.value=quality?1:0;
     raw.samples=high&&quality>0?Math.min(4,renderer.capabilities.maxSamples):0;
     for(const target of [raw,equator])target.setSize(w,h);
     // Native resolution on desktop, cap large/high-DPI framebuffers.
     const reflectScale=quality?Math.min(1,Math.sqrt(2073600/(w*h))):.38;
     mirror.setSize(Math.max(2,Math.floor(w*reflectScale)),Math.max(2,Math.floor(h*reflectScale)));
     const scale=quality?Math.min(.5,Math.sqrt(640000/(w*h))):.32;
     air.setSize(Math.max(2,Math.ceil(w*scale)),Math.max(2,Math.ceil(h*scale)));
     U.airSize.value.set(air.width,air.height);
     bloom.setSize(Math.floor(w*.25),Math.floor(h*.25));U.pixel.value.set(1/w,1/h);
   },
   makeWindow:()=>new T.WebGLRenderTarget(1152,448,{type:data,depthBuffer:false}),
   // Share the outdoor linear-light pipeline, including multisampling,
   // bloom and colour grading. No water plane is composited indoors.
   interior(room,cam,fire=null){
     portrait.value=0;
     shafts.value.set(0,0,0);U.aerial.value=0;
     renderer.shadowMap.needsUpdate=true;
     renderer.setRenderTarget(raw);renderer.render(room,cam);
     hotAir(cam,fire);
     blur.material.uniforms.layer.value=final.material.uniforms.layer.value=raw.texture;
     renderer.setRenderTarget(bloom);renderer.render(blur,flat);
     renderer.setRenderTarget(null);renderer.render(final,flat);
     blur.material.uniforms.layer.value=final.material.uniforms.layer.value=equator.texture;
   },
   draw(cam,boat,speed,windowTarget=null,focus=0,hearth=null) {
     plume.value.z=0;
     if(hearth&&windowTarget)U.campGlint.value.copy(hearth);
     else if(!windowTarget&&scene.userData.pierGlow)U.campGlint.value.copy(scene.userData.pierGlow);
     else U.campGlint.value.w=0;
     portrait.value=U.detail.value*focus;
     const density=scene.fog.density;
     U.aerial.value=Math.min(1,Math.max(0,(cam.position.y-4)/17));
     scene.fog.density+=(mapFog()-density)*Math.min(1,Math.max(0,(cam.position.y-2)/15));
     U.fogAmount.value=scene.fog.density;
     cam.updateMatrixWorld(true);U.toWorld.value.multiplyMatrices(cam.matrixWorld,cam.projectionMatrixInverse);
     U.toScreen.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
     const shadow=scene.userData.serpent;
     if(shadow)U.serpent.value.set(shadow.x,shadow.z,shadow.power);
     U.hull.value.set(boat.x,boat.z,Math.sin(boat.heading),-Math.cos(boat.heading));U.velocity.value=speed;
     // Keep the shadow footprint on the navigable part of the lake.
     const wood=lakeWorld.hollowMix(boat.x,boat.z);
     const ravine=Math.max(0,Math.min(1,(-boat.z-33)/15))*(1.-.5*wood);
     const west=Math.max(0,Math.min(1,(-boat.x-17)/12,(boat.z+39)/8));
     const shore=lakeWorld.strand(boat.x,boat.z);
     dir.set(boat.x*(.64+.36*Math.max(ravine,west,shore,wood,lakeWorld.blueMix(boat.x,boat.z))),0,Math.min(-4,boat.z*.92-ravine*12));
     const axis=U.keyRay.value;
     right.set(axis.z,0,-axis.x).normalize();up.crossVectors(axis,right);
     snapShadow(right,48/sun.shadow.mapSize.x);snapShadow(up,42/sun.shadow.mapSize.y);
     dir.sub(sun.target.position);
     sun.target.position.add(dir);sun.position.add(dir);
     const screenSun=shafts.value;
     screenSun.copy(cam.position).addScaledVector(U.sunDir.value,110).project(cam);
     const factor=screenSun.z<1&&screenSun.z>0?Math.min(1,Math.max(0,(1.-Math.max(Math.abs(screenSun.x),Math.abs(screenSun.y)))*7)):0;
     const rays=.81*U.weatherVeil.value-.46*U.snowfall.value+U.evening.value*(1-U.weatherVeil.value);
     screenSun.set(.5+screenSun.x*.5,.5+screenSun.y*.5,factor*rays*U.detail.value*(1-rain-.86*U.overcast.value)*(1-U.aerial.value));
     renderer.shadowMap.needsUpdate=true;
     sky.position.copy(cam.position);
     renderer.setRenderTarget(raw);renderer.render(scene,cam);
     reflection(cam);
     U.occMap.value=sun.shadow.map.texture;
     if(U.lightReady.value){
       renderer.setRenderTarget(air);renderer.render(scatter,flat);
     }
     scene.fog.density=density;
     water.material=dawn?morningWater:regularWater;
     renderer.setRenderTarget(windowTarget||equator);renderer.render(water,flat);
     if(windowTarget)return;
     renderer.setRenderTarget(bloom);renderer.render(blur,flat);
     renderer.setRenderTarget(null);renderer.render(final,flat);
   }
 };
};
