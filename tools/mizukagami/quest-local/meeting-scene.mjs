import {createPier} from './meeting-pier.mjs';
import {pierMaterials} from '../kitten-detail/pier.mjs';
const {PI,sin,cos,min,max,exp}=Math;
const clamp=x=>max(0,min(1,x));
const lerp=(a,b,f)=>a+(b-a)*f;

// A small depth-aware lens pass. The entire pier, including distant trees,
// is rendered from the same moving camera as the kittens.
function makeLens(T,renderer){
  const target=new T.WebGLRenderTarget(2,2,{
    depthTexture:new T.DepthTexture(2,2),
    type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
    samples:min(renderer.capabilities.maxSamples,4)
  });
  const frame=new T.Scene(),quadCamera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const shader=new T.ShaderMaterial({
    uniforms:{picture:{value:target.texture},depth:{value:target.depthTexture},
      texel:{value:new T.Vector2()},focus:{value:1},closeUp:{value:0}},
    depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 v;
      uniform sampler2D picture,depth;
      uniform vec2 texel;
      uniform float focus,closeUp;
      void main(){
        float z=1.2/(40.-texture2D(depth,v).x*39.97);
        float farBlur=smoothstep(.076,mix(.87,.46,closeUp), z-focus);
        float b=max(farBlur,closeUp*smoothstep(.19,.53,abs(z-focus)));
        vec3 rgb=texture2D(picture,v).rgb;
        if(b>.008){
          vec2 radius=texel*min(10.,(.00164+closeUp*.0074)/texel.y)*b;
          vec2 d=vec2(.0,1.);
          float w=1.;
          for(int i=0;i<18;i++){
            d=mat2(-.737,.676,-.676,-.737)*d;
            vec2 u=v+d*radius*sqrt((float(i)+.5)/18.);
            vec3 sampleColor=texture2D(picture,u).rgb;
            float weight=1.+min(1.6,dot(sampleColor,vec3(.27,.56,.17))*.9);
            rgb+=sampleColor*weight;
            w+=weight;
          }
          rgb/=w;
        }
        float light=max(0.,1.-length((v-vec2(.23,1.02))*vec2(1.6,1.45)));
        rgb+=vec3(.29,.125,.039)*pow(light,3.);
        rgb*=vec3(1.09,1.055,1.01);
        rgb=mix(vec3(dot(rgb,vec3(.24,.65,.11))),rgb,1.09);
        rgb*=1.-.16*smoothstep(.23,.73,length(v-.5));
        rgb=max(vec3(0.),rgb-.004);
        rgb=pow(rgb,vec3(1.07));
        vec3 bright=max(rgb-.67,vec3(0.));
        rgb=min(rgb,vec3(.67))+.33*(1.-exp(-bright/.33));
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }`
  });
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),shader);
  frame.add(quad);
  return {
    size(w,h){target.setSize(w,h);shader.uniforms.texel.value.set(1/w,1/h);},
    render(scene,camera,d,k){
      renderer.setRenderTarget(target);
      renderer.render(scene,camera);
      renderer.setRenderTarget(null);
      shader.uniforms.focus.value=d;shader.uniforms.closeUp.value=k;
      renderer.render(frame,quadCamera);
    },
    dispose(){target.dispose();quad.geometry.dispose();shader.dispose();}
  };
}

export async function meetingScene(canvas){
  await import('../vendor/three.min.js');
  // In town the document URL differs from the lake asset root. The same
  // finishes are used on the moored skiff and on the stroking hand.
  window.mizukagamiMaterialRoot=new URL('../',import.meta.url).href;
  await Promise.all([import('../kit.js'),import('../craft-detail.js'),import('../tailor.js'),
    import('../boat.js'),import('../hand.js'),import('../kitten.js')]);
  const T=window.THREE,kit=window.makeKit();
  const daylight={rain:{value:0},night:{value:0},upper:{value:new T.Color(0x8acfee)},
    horizon:{value:new T.Color(0xffe6bb)},sunTint:{value:new T.Color(0xffe1ac)}};
  window.lakeCraft.bind(daylight);
  window.lakeTailor.bind(daylight);
  const context=canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'});
  if(!context)throw Error('WebGL 2');
  const renderer=new T.WebGLRenderer({canvas,context});
  // A partial copy of the optional maps must not strand a new player at
  // the pier. The original procedural materials still support adoption.
  const detail=await pierMaterials(T).catch(()=>{
    console.warn('船着き場の追加素材を読み込めないため標準の毛並みで表示します。');
    return undefined;
  });
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const lens=makeLens(T,renderer);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(49,1,.03,40);
  scene.background=new T.Color(0xffeac0);
  scene.fog=new T.FogExp2(0xffe6bb,.037);
  scene.add(new T.HemisphereLight(0xfff4eb,0xf2ac88,1.54));
  const key=new T.DirectionalLight(0xffe1ac,3.05),fill=new T.DirectionalLight(0xfff6ea,1.05);
  key.position.set(-3,4,-3);fill.position.set(2,3,4);scene.add(key,fill);
  key.castShadow=true;key.shadow.mapSize.set(1536,1536);
  Object.assign(key.shadow.camera,{left:-1.64,right:1.64,top:1.45,bottom:-1.45,near:2,far:9});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias=-.00026;key.shadow.normalBias=.002;
  const pier=createPier(scene,kit);
  const hand=window.createStrokingHand(kit,true);
  hand.root.scale.setScalar(.9);
  scene.add(hand.root);
  const aoTexture=kit.paint(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'#241210f7');g.addColorStop(.42,'#271015c0');g.addColorStop(1,'#25130e00');
    c.fillStyle=g;c.fillRect(0,0,128,128);
  });
  const shade=new T.MeshBasicMaterial({map:aoTexture,transparent:true,depthWrite:false});
  const castShadow=new T.PlaneGeometry(.399,.532);
  const cats=Array.from({length:6},(_,i)=>{
    const cat=window.createPierKitten(kit,i,detail);
    if(cat.playFlower){
      pier.playFlower.scale.setScalar(100);
      cat.playFlower.add(pier.playFlower);
    }
    const shadow=new T.Mesh(castShadow,shade);
    shadow.rotation.x=-PI/2;shadow.position.set(0,.004,.018);
    cat.root.add(shadow);scene.add(cat.root);
    return {...cat,shadow,focus:0,step:0,aim:new T.Vector3(),crown:new T.Vector3()};
  });
  const glow=kit.glow(0xffbb26,.167,1);
  const insect=new T.Group();
  insect.add(glow);
  const body=new T.Mesh(new T.SphereGeometry(.0053,10,6),new T.MeshBasicMaterial({color:0xfff5ae}));
  insect.add(body);
  const wings=[];
  for(const s of [-1,1]){
    const wing=new T.Mesh(new T.SphereGeometry(.01,10,6),new T.MeshBasicMaterial({color:0xffe4a4,transparent:true,opacity:.84}));
    wing.scale.set(.46,1.12,.12);wing.position.set(s*.007,.006,0);
    insect.add(wing);wings.push(wing);
  }
  scene.add(insect);
  let width=0,height=0,k=0,center=0,row=0,depth=0,previous=0,quality=1,frames=0,slow=0,close=0;
  const v=new T.Vector3(),mouse={x:0,y:0};
  function size(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w===width&&h===height)return;
    width=w;height=h;
    camera.aspect=w/h;
    const dpr=min(max(window.devicePixelRatio||1,1.18),2,Math.sqrt(2650000/(w*h)))*quality;
    const rw=Math.round(w*dpr),rh=Math.round(h*dpr);
    renderer.setSize(rw,rh,false);lens.size(rw,rh);
    const compact=camera.aspect<.95;
    cats.forEach((cat,i)=>{
      cat.root.position.set(compact?(i%3-1)*.32:[-.684,-.398,-.14,.143,.377,.683][i],0,compact?(i<3?-.096:.386):[.012,.025,-.071,-.052,.082,.011][i]);
      cat.base=cat.root.position.clone();
    });
  }
  function draw(t,{index,hover,pet,side,stroke,joy,home,reduced,paw=false}){
    size();
    const elapsed=t-previous,dt=min(.14,elapsed);previous=t;
    const selected=cats[index];
    const transition=reduced?1:1-exp(-dt*7.6);
    const narrow=camera.aspect<.95;
    k=lerp(k,selected?1:0,transition);
    close=lerp(close,paw&&selected?1:0,reduced?1:1-exp(-dt*5.2));
    if(close<.001)close=0;
    if(selected){
      const pos=selected.base;
      center=lerp(center,pos.x,transition);
      row=lerp(row,index<3?-1:1,transition);
      depth=lerp(depth,pos.z,transition);
    }
    // In portrait, unfold the two rows into a line as the camera moves in.
    const spread=narrow?k*.59:0;
    const x=center*k+spread*row;
    const near=narrow?.77:.75;
    const focusW=lerp(narrow?.49:min(1.12,camera.aspect*.598),narrow?.36:max(.375,camera.aspect*.466),close);
    const groupW=narrow?1.22:max(1.76,camera.aspect*.851);
    const d=lerp(narrow?1.65:1.37,near,k);
    camera.position.set(x,lerp(narrow?1.34:.371,.302,k),d+k*depth);
    camera.fov=Math.atan(lerp(groupW,focusW,k)/(2*camera.aspect*(d-lerp(narrow?-.15:.075,.132,k))))*360/PI;
    camera.updateProjectionMatrix();
    const low=index===1?.095:index===0||index===4?.121:.144;
    camera.lookAt(x-.007*close,lerp(narrow?.21:.192,lerp(low,index===1?.153:.181,close),k),lerp(narrow?.17:0,depth,k));
    camera.updateMatrixWorld();
    const clock=reduced?.45:t;
    pier.update(clock);
    pier.reflect(renderer,camera,clock);
    cats.forEach((cat,i)=>{
      const here=i===index,lean=here?1:i===hover?.48:0;
      cat.focus=lerp(cat.focus,lean,transition);
      cat.step=lerp(cat.step,here?1:0,transition*.83);
      const pos=cat.root.position;
      pos.x=cat.base.x+spread*(i<3?-1:1)+.127*k*Math.tanh((cat.base.x-center)*10);
      pos.z=cat.base.z-(k-cat.step)*.205;
      const size=lerp(narrow?1.027:1.126,1.028,cat.step);
      cat.root.scale.set(size*1.055,size,size);
      const direction=Math.atan2(camera.position.x-pos.x,camera.position.z-pos.z);
      cat.root.rotation.y=direction*.61+.18*sin(i*2.63+.18)*(1-cat.focus);
      const pitch=Math.atan2(camera.position.y-.20,camera.position.z-pos.z);
      cat.update(clock,here||(k<.5&&quality===1)?2:1,{
        yaw:direction-cat.root.rotation.y+mouse.x*.24*cat.focus,
        lift:min(.61,pitch*.87+.074-mouse.y*.21*cat.focus),
        group:1-k,lookX:mouse.x*cat.focus,lookY:-mouse.y*cat.focus,
        focus:cat.focus,step:cat.step,contact:here?pet:0,stroke,side,paw:here?close:0,
        pawRoom:clamp((camera.aspect-.56)*2.6),
        joy:here?max(joy,home?.42:0):0
      });
      cat.shadow.position.z=.028+.067*cat.step;
      cat.root.updateMatrixWorld(true);
      cat.head.getWorldPosition(cat.aim);
      cat.crown.copy(cat.aim);cat.crown.y+=size*.078;cat.crown.z+=size*.043;
      cat.press.value.w=0;
      cat.aim.project(camera);
    });
    hand.root.visible=!!selected&&pet>.001&&!home;
    if(hand.root.visible){
      // Follow the curved crown even through the kitten's head tilt.
      const reach=1-pet, u=.22+side*2.65, z=4.4-stroke*4;
      const y=8.34*Math.sqrt(max(.1,1-(u/9.47)**2-(z/8.27)**2));
      const at=hand.root.position.set(u,y,z).applyMatrix4(selected.head.matrixWorld);
      selected.press.value.set(at.x,at.y,at.z,pet);
      at.add(v.set(-.37*reach,.22*reach-.004*pet,.17*reach));
      hand.root.rotation.set(-.16,.63+.086*stroke,-.39-.13*stroke,'YXZ');
      hand.pose(.38+pet*.27+.11*stroke);
    }
    const black=cats[2].root.position;
    insect.position.set(black.x+.048+.079*sin(clock*1.55),(narrow?.529:.401)+.031*sin(clock*2.71),black.z+.227+.043*sin(clock*.76));
    wings.forEach((w,i)=>{w.rotation.z=(i?1:-1)*(.74+.51*cos(clock*35));});
    insect.rotation.set(.103,.158*cos(clock),.42*sin(clock*1.9));
    insect.visible=index<0;
    lens.render(scene,camera,d-.028-k*.158+(narrow?.31*(1-k):0),k);
    // Exclude initial shader compilation and tab restores. A sustained
    // series of slow frames, not a single stall, lowers the render scale.
    if(++frames>6&&quality===1&&elapsed<.5&&!document.hidden){
      slow=dt>.044?slow+1:max(0,slow-1);
      if(slow>=12){quality=.862;width=0;}
    }
  }
  function point(i){const p=cats[i].aim;return {x:(p.x*.5+.5)*width,y:(.5-p.y*.5)*height};}
  function hit(x,y){
    mouse.x=clamp(x/width)*2-1;mouse.y=clamp(y/height)*2-1;
    let nearest=-1,best=1;
    cats.forEach((cat,i)=>{
      const p=point(i);
      v.copy(cat.crown);v.x+=.123;v.project(camera);
      const size=max(24,Math.abs(v.x-cat.aim.x)*width*.55);
      const score=Math.hypot((x-p.x)/size,(y-p.y)/(size*(y<p.y?1.12:1.8)));
      if(score<best){best=score;nearest=i;}
    });
    return nearest;
  }
  function dispose(){
    const resources=new Set();
    scene.traverse(o=>{
      if(o.geometry)resources.add(o.geometry);
      if(o.isInstancedMesh)resources.add(o);
      if(o.material)for(const m of [].concat(o.material)){
        resources.add(m);
        for(const q of Object.values(m))if(q?.isTexture)resources.add(q);
      }
    });
    resources.forEach(o=>o.dispose());
    detail?.dispose();key.shadow.dispose();lens.dispose();renderer.dispose();
  }
  return {draw,point,hit,dispose,canShowPaw:!!detail};
}
