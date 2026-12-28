// WebGL 2 view of the dungeon with the same draw/resize/toTile surface as the
// flat field. The game state is only read. makeCavern returns null when the
// device cannot provide WebGL 2 with half-float targets.
import {COLS,ROWS,visibleDungeonChest,isWalkable} from '../game-core.mjs?v=quest-cavern-1';
import {avatarSoles,paintAvatarPreview} from '../field.mjs?v=quest-cavern-1';
import {companionFrame,companionStep,localCompanionTrail} from '../companion-trail.mjs?v=rare-cave-v1';
import {DEEP,DROP,LAMPS,WIDE,buildLand,generator,sampler} from './land.mjs?v=quest-cavern-1';
import * as glsl from './shaders.mjs?v=quest-cavern-1';

const PITCH=50*Math.PI/180,FOV=27,STRETCH=1/Math.cos(PITCH);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;

function parseModels(buffer) {
  const data=new DataView(buffer),bytes=new Uint8Array(buffer),models=new Map();
  if(data.getUint32(0,false)!==0x43415645)throw Error('Unexpected cavern models');
  let at=8;
  for(let left=data.getUint32(4,true);left>0;left--) {
    const name=String.fromCharCode(...bytes.subarray(at,at+12)).replace(/\0+$/,'');
    const vertices=data.getUint32(at+12,true),indices=data.getUint32(at+16,true),scale=data.getFloat32(at+20,true);at+=24;
    const position=new Float32Array(vertices*3),normal=new Float32Array(vertices*3),occlusion=new Float32Array(vertices),wear=new Float32Array(vertices),material=new Float32Array(vertices);
    for(let i=0;i<vertices;i++,at+=12) {
      for(let k=0;k<3;k++){position[i*3+k]=data.getInt16(at+k*2,true)/32767*scale;normal[i*3+k]=data.getInt8(at+6+k)/127;}
      occlusion[i]=bytes[at+9]/255;wear[i]=bytes[at+10]/255;material[i]=bytes[at+11];
    }
    const index=new Uint16Array(indices);
    for(let i=0;i<indices;i++,at+=2)index[i]=data.getUint16(at,true);
    at=(at+3)&~3;
    models.set(name,{position,normal,occlusion,wear,material,index});
  }
  return models;
}

export async function loadCavern(resolve) {
  const names=['slab','strata','rubble','bedrock'].flatMap(n=>[n+'-colour',n+'-detail']),pictures={};
  const [buffer]=await Promise.all([fetch(resolve('models.bin')).then(r=>{if(!r.ok)throw Error('models.bin');return r.arrayBuffer();}),
    ...names.map(async name=>{const image=new Image();image.src=resolve(name+'.webp');await image.decode();pictures[name]=image;})]);
  return {models:parseModels(buffer),pictures};
}

function noiseTexture(THREE) {
  const size=256,out=new Uint8Array(size*size*4),random=generator(90210);
  for(let channel=0;channel<3;channel++) {
    const field=new Float32Array(size*size);
    for(let cells=8,weight=1;cells<=64;cells*=2,weight*=.5) {
      const grid=Float32Array.from({length:cells*cells},random);
      for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
        const u=x/size*cells,v=y/size*cells,i=Math.floor(u),j=Math.floor(v);let a=u-i,b=v-j;a=a*a*(3-2*a);b=b*b*(3-2*b);
        const at=(p,q)=>grid[((j+q)%cells)*cells+(i+p)%cells];
        field[y*size+x]+=weight*((at(0,0)*(1-a)+at(1,0)*a)*(1-b)+(at(0,1)*(1-a)+at(1,1)*a)*b);
      }
    }
    let low=9,high=-9;for(const v of field){low=Math.min(low,v);high=Math.max(high,v);}
    for(let i=0;i<field.length;i++)out[i*4+channel]=255*(field[i]-low)/(high-low);
  }
  const texture=new THREE.DataTexture(out,size,size);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
  texture.generateMipmaps=true;texture.needsUpdate=true;return texture;
}

export function makeCavern(canvas,{THREE,assets,images,quality='high',power='high-performance',still=false}) {
  const high=quality==='high',gl=canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:power});
  if(!gl||!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float')))return null;
  const renderer=new THREE.WebGLRenderer({canvas,context:gl});
  let broken=false;renderer.debug.onShaderError=()=>{broken=true;};
  renderer.outputColorSpace=THREE.LinearSRGBColorSpace;renderer.autoClear=false;renderer.info.autoReset=false;
  const scene=new THREE.Scene(),group=new THREE.Group(),camera=new THREE.PerspectiveCamera(FOV,1.5,2,60);
  scene.add(group);scene.matrixWorldAutoUpdate=true;
  const sharp=(image,srgb)=>{
    const t=new THREE.Texture(image);t.flipY=false;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=high?8:4;
    t.premultiplyAlpha=false;t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.needsUpdate=true;return t;
  };
  const maps=Object.fromEntries(Object.entries(assets.pictures).map(([name,image])=>[name,sharp(image,name.endsWith('colour'))]));
  const plan=()=>{const t=new THREE.DataTexture(new Uint8Array(WIDE*DEEP*4),WIDE,DEEP);t.magFilter=t.minFilter=THREE.LinearFilter;return t;};
  const shared={
    uFlip:{value:1},uTime:{value:0},uLamp:{value:Array.from({length:LAMPS},()=>new THREE.Vector4(0,-50,0,.01))},
    uLampColour:{value:Array.from({length:LAMPS},()=>new THREE.Vector3())},uShaft:{value:[new THREE.Vector4(-99,-99,1,0),new THREE.Vector4(-99,-99,1,0)]},
    uVisA:{value:plan()},uVisB:{value:plan()},uZones:{value:plan()},uNoise:{value:noiseTexture(THREE)},uFocus:{value:new THREE.Vector3()},
    uStrata:{value:maps['strata-colour']},uStrataDetail:{value:maps['strata-detail']},uRubble:{value:maps['rubble-colour']},uRubbleDetail:{value:maps['rubble-detail']},
    uSlab:{value:maps['slab-colour']},uSlabDetail:{value:maps['slab-detail']},uMirror:{value:null},uScreen:{value:new THREE.Vector2()},uSteps:{value:new THREE.Vector3(-9,-9,9)},
    uPixels:{value:800},uTint:{value:new THREE.Vector3(1,1,1)},uShade:{value:1},uClear:{value:0},uGround:{value:maps['rubble-colour']},uGroundDetail:{value:maps['rubble-detail']},uFlow:{value:new THREE.Vector2(1,0)},uDeep:{value:0},uSolid:{value:plan()},
    uLevel:{value:0},uBase:{value:0},uHewn:{value:0},uGem:{value:new THREE.Vector3(.10,.86,1.32)},
  };
  // Blended layers leave the distance in destination alpha untouched.
  const keepDistance={blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,depthWrite:false,transparent:true};
  const add={...keepDistance,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor},over={...keepDistance,blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneMinusSrcAlphaFactor};
  const program=(vertexShader,fragmentShader,uniforms={},options={})=>new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,vertexShader,fragmentShader,
    uniforms:{...shared,...uniforms},blending:THREE.NoBlending,...options});
  const rockMaterial=program(glsl.stoneVertex,glsl.stoneFragment,{uProp:{value:0}}),propMaterial=program(glsl.stoneVertex,glsl.stoneFragment,{uProp:{value:1}});
  const cliffMaterial=program(glsl.stoneVertex,glsl.stoneFragment,{uProp:{value:0},uDeep:{value:1}}),riverMaterial=program(glsl.floorVertex,glsl.riverFragment);
  const lakeMaterial=program(glsl.floorVertex,glsl.lakeFragment),faceMaterials=[1,2].map(k=>program(glsl.stoneVertex,glsl.stoneFragment,{uProp:{value:0},uBase:{value:-DROP*k}}));
  const floorMaterial=program(glsl.floorVertex,glsl.floorFragment),crystalMaterial=program(glsl.crystalVertex,glsl.crystalFragment);
  const flameMaterial=program(glsl.flameVertex,glsl.flameFragment,{},add),haloMaterial=program(glsl.flameVertex,glsl.haloFragment,{},{...add,depthTest:false});
  const shaftMaterial=program(glsl.flameVertex,glsl.shaftFragment,{},{...add,depthTest:false}),moteMaterial=program(glsl.moteVertex,glsl.moteFragment,{},add);
  const signMaterial=program(glsl.flameVertex,glsl.signFragment,{},add);

  const geometry=(source,extra={})=>{
    const g=new THREE.BufferGeometry();
    for(const [name,size] of [['position',3],['normal',3],['occlusion',1],['wear',1],['material',1]])
      if(source[name])g.setAttribute(name,new THREE.BufferAttribute(source[name],size));
    for(const [name,[data,size]] of Object.entries(extra))g.setAttribute(name,new THREE.BufferAttribute(data,size));
    g.setIndex(new THREE.BufferAttribute(source.index,1));return g;
  };
  const modelGeometry=new Map([...assets.models].map(([name,m])=>[name,geometry(m)]));
  let stage=[],land=null,landKey='',dry=[],rise=()=>0;
  const gemLight=new THREE.Vector3();
  function cards(list,material,order) {
    const g=new THREE.InstancedBufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0]),3));
    g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array([0,1,1,1,1,0,0,0]),2));g.setIndex([0,1,2,0,2,3]);
    g.setAttribute('aAt',new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(c=>c.at)),3));
    g.setAttribute('aSize',new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(c=>c.size)),2));
    g.setAttribute('aTint',new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(c=>c.tint)),3));
    g.instanceCount=list.length;const mesh=new THREE.Mesh(g,material);mesh.frustumCulled=false;mesh.renderOrder=order;return mesh;
  }
  // The floors behind both stairs are prepared in a worker while the traveler
  // walks, so taking a stair does not wait for the terrain. Without a worker the
  // terrain is built on arrival instead.
  const nameOf=(seed,floor,dungeon)=>seed+'/'+floor+'/'+(dungeon.form??'rooms');
  const lands=new Map();let worker=null;
  let noWorker=false;
  function hire() {
    try {
      worker=new Worker(new URL('./land-worker.mjs?v=quest-cavern-1',import.meta.url),{type:'module'});
      worker.onmessage=({data})=>{if(lands.has(data.key))lands.set(data.key,data.land);};
      worker.onerror=e=>{e.preventDefault?.();worker?.terminate();worker=null;noWorker=true;lands.clear();};
    } catch {noWorker=true;}
  }
  function prepare(seed,floor,dungeon) {
    const key=nameOf(seed,floor,dungeon);
    if(noWorker||lands.has(key))return;
    if(!worker)hire();
    if(!worker)return;
    lands.set(key,null);while(lands.size>3)lands.delete(lands.keys().next().value);
    // The chest stays behind: the terrain must never tell where one may be.
    const {grid,up,down,form,chasm,water,bridges,tiers,ramps,things}=dungeon;
    worker.postMessage({key,game:{seed,floor,dungeon:{grid,up,down,form,chasm,water,bridges,tiers,ramps,things}}});
  }
  function build(game) {
    for(const mesh of stage){group.remove(mesh);if(mesh.userData.own)mesh.geometry.dispose();mesh.dispose?.();}
    stage=[];dry=[];
    const key=nameOf(game.seed,game.floor,game.dungeon);land=lands.get(key)??buildLand(game);lands.delete(key);
    const put=(mesh,own=true)=>{mesh.userData.own=own;mesh.frustumCulled=false;group.add(mesh);stage.push(mesh);return mesh;};
    const stone=source=>{const count=source.position.length/3;return geometry({...source,occlusion:new Float32Array(count).fill(1),wear:new Float32Array(count).fill(.5),material:new Float32Array(count)});};
    put(new THREE.Mesh(stone(land.rock),rockMaterial));
    shared.uTint.value.fromArray(land.tint);shared.uShade.value=land.shade;shared.uClear.value=land.clear;shared.uGround.value=maps[land.ground+'-colour'];shared.uGroundDetail.value=maps[land.ground+'-detail'];
    shared.uLevel.value=land.level;shared.uHewn.value=land.hewn;shared.uGem.value.fromArray(land.gem);shared.uSolid.value.image.data.set(land.mask);shared.uSolid.value.needsUpdate=true;
    // Light of a crystal: its own colour, washed a little toward white.
    gemLight.fromArray(land.gem).multiplyScalar(1.42).add(new THREE.Vector3(.10,.18,.11));
    rise=land.base?sampler(land.base):()=>0;
    land.faces.forEach((face,k)=>put(new THREE.Mesh(stone(face),faceMaterials[k])));
    if(land.pool) {
      if(land.pool.cliff)dry.push(put(new THREE.Mesh(stone(land.pool.cliff),land.pool.deep?cliffMaterial:rockMaterial)));
      dry.push(put(new THREE.Mesh(geometry(land.pool.surface),land.pool.deep?riverMaterial:lakeMaterial)));
      shared.uFlow.value.fromArray(land.pool.flow);
    }
    dry.push(put(new THREE.Mesh(geometry(land.floor),floorMaterial)));
    const sorted=new Map();for(const p of land.props)sorted.set(p.name,[...(sorted.get(p.name)||[]),p]);
    const dummy=new THREE.Object3D();
    for(const [name,items] of sorted) {
      const crystal=name.startsWith('crystal'),base=modelGeometry.get(name),g=crystal?base.clone():base;
      const mesh=new THREE.InstancedMesh(g,crystal?crystalMaterial:propMaterial,items.length);
      items.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(p.lean,p.turn,p.lean*.7);dummy.scale.set(p.scale,p.scale*p.stretch,p.scale);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
      if(crystal)g.setAttribute('aGlow',new THREE.InstancedBufferAttribute(new Float32Array(items.map(p=>p.glow??1)),1));
      put(mesh,crystal);
    }
    [shared.uVisA,shared.uVisB].forEach((u,i)=>{u.value.image.data.set(land.shadows[i]);u.value.needsUpdate=true;});
    shared.uZones.value.image.data.set(land.zones);shared.uZones.value.needsUpdate=true;
    const fires=land.lamps.filter(l=>l.kind==='fire'),gems=land.lamps.filter(l=>l.kind!=='fire');
    put(cards(fires.map(l=>l.torch?{at:[l.x,.53,l.z+.02],size:[.34,.60],tint:[1,1,1]}:{at:[l.x,l.base+.60,l.z+.01],size:[.62,1.02],tint:[1,1,1]}),flameMaterial,6));
    dry.push(put(cards([...fires.map(l=>({at:[l.x,l.base-.35,l.z],size:[3.2,3.1],tint:[.150,.062,.017]})),...gems.map(l=>({at:[l.x,l.base-.75*(l.grown??1),l.z],size:[2.7*(l.grown??1),2.7*(l.grown??1)],tint:land.gem.map(v=>v*.066+.006)}))],haloMaterial,7)));
    dry.push(put(cards(land.shafts.map(s=>({at:[s.x+.55,-.2,s.z-.3],size:[4.4,6.6],tint:[.075,.125,.165]})),shaftMaterial,8)));
    const {up:climb,down:fall}=game.dungeon;
    dry.push(put(cards([{at:[climb.x+.5,1.30+rise(climb.x+.5,climb.y+.5),climb.y+.2],size:[.42,.62],tint:[.5,1.15,1.35]},{at:[fall.x+.5,.62+rise(fall.x+.5,fall.y+.5),fall.y+.2],size:[.42,.62],tint:[1.7,.95,.38]}],signMaterial,10)));
    shared.uShaft.value.forEach((v,i)=>{const s=land.shafts[i];if(s)v.set(s.x,s.z,1.25,1);else v.set(-99,-99,1,0);});
    const random=generator(land.seed^77),at=[],seed=[],tint=[];
    const mote=(x,y,z,w,c)=>{at.push(x,y,z);seed.push(random(),random(),random(),w);tint.push(...c);};
    for(const l of fires)for(let i=0;i<(high?20:12);i++)mote(l.x,l.base+.72,l.z,1,[3.4,1.15,.22]);
    for(const l of gems)for(let i=0;i<13;i++)mote(l.x+(random()-.5)*1.3,l.base+.15+random()*1.2,l.z+(random()-.3)*.9,0,land.gem.map(v=>v*1.1+.12));
    for(const s of land.shafts)for(let i=0;i<(high?70:40);i++){const y=random()*3;mote(s.x+.23*y+(random()-.5)*2.2,y,s.z-.1*y+(random()-.5)*2,0,[.55,.78,.95]);}
    if(land.pool)for(let i=0;i<(high?150:80);i++){const c=land.pool.cells[Math.floor(random()*land.pool.cells.length)];mote(c.x+random()-.5,land.pool.deep?-3.6+random()*4.4:random()*random()*1.7,c.z+random()-.5,0,[.12,.62,.80]);}
    for(let i=0;i<(high?170:90);i++)mote(random()*COLS,.2+random()*1.8,random()*ROWS,0,[.10,.17,.23]);
    const points=new THREE.BufferGeometry();
    for(const [name,data,size] of [['position',at,3],['aSeed',seed,4],['aTint',tint,3]])points.setAttribute(name,new THREE.BufferAttribute(new Float32Array(data),size));
    const dust=new THREE.Points(points,moteMaterial);dust.renderOrder=9;dry.push(put(dust));
  }

  // One character, chest or companion: a pixel card, its relief, three cast
  // shadows, a contact shadow and an outline that shows through nearer rock.
  // The card stands on the row of its soles; rows below that lie on the ground.
  function makeCard(width,height,tall,{ghost=false}={}) {
    const paper=document.createElement('canvas');paper.width=width;paper.height=height;paper.getContext('2d',{willReadFrequently:true});
    const map=new THREE.CanvasTexture(paper);map.flipY=false;map.magFilter=THREE.NearestFilter;map.minFilter=THREE.LinearFilter;map.generateMipmaps=false;map.colorSpace=THREE.SRGBColorSpace;
    const relief=new THREE.DataTexture(new Uint8Array(width*height*4),width,height);relief.magFilter=relief.minFilter=THREE.LinearFilter;
    const uniforms={uMap:{value:map},uRelief:{value:relief},uFoot:{value:new THREE.Vector3()},uTall:{value:tall},uGhost:{value:0},uLift:{value:1},uSoles:{value:1}};
    const card4=()=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(12),3));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array([0,1,1,1,1,0,0,0]),2));g.setIndex([0,1,2,0,2,3]);return g;};
    const g=card4(),under=card4(),w=tall*width/height/2;
    const body=new THREE.Mesh(g,program(glsl.spriteVertex,glsl.spriteFragment,uniforms,{transparent:true,depthWrite:true,side:THREE.DoubleSide}));body.renderOrder=4;
    const hem=new THREE.Mesh(under,program(glsl.spriteVertex,glsl.spriteFragment,uniforms,{transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-6}));hem.renderOrder=4;
    const meshes=[body,hem];let outline=null;
    if(ghost){outline=new THREE.Mesh(g,program(glsl.spriteVertex,glsl.spriteFragment,{...uniforms,uGhost:{value:1}},{...over,depthFunc:THREE.GreaterDepth,side:THREE.DoubleSide}));outline.renderOrder=3;meshes.push(outline);}
    const flat=(blob,count)=>{
      const s=new THREE.BufferGeometry();
      s.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*12),3));s.setAttribute('strength',new THREE.BufferAttribute(new Float32Array(count*4),1));
      s.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(Array.from({length:count},()=>[0,1,1,1,1,0,0,0]).flat()),2));
      s.setIndex(Array.from({length:count},(_,i)=>[0,1,2,0,2,3].map(k=>k+i*4)).flat());
      const mesh=new THREE.Mesh(s,program(glsl.shadeVertex,glsl.shadeFragment,{uMap:{value:map},uBlob:{value:blob},uSoles:uniforms.uSoles},{...over,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-6}));
      mesh.renderOrder=blob?1:2;meshes.push(mesh);return mesh;
    };
    const cast=flat(0,3),blob=flat(1,1);
    for(const m of meshes){m.frustumCulled=false;m.visible=false;scene.add(m);}
    let key='',again=0,soles=0;
    const card={body,outline,cast,blob,paper,x:0,z:0,tall,
      paint(next,now,draw) {
        if(next===key&&!(again&&now>again))return;
        again=next===key?0:now+500;key=next;draw(paper);map.needsUpdate=true;
        const pixels=paper.getContext('2d').getImageData(0,0,width,height).data,solid=new Float32Array(width*height),puffed=new Float32Array(width*height);
        for(let i=0;i<solid.length;i++)solid[i]=pixels[i*4+3]>127?1:0;
        for(let y=0;y<height;y++)for(let x=0;x<width;x++){let s=0;for(let b=-3;b<=3;b++)for(let a=-3;a<=3;a++)s+=solid[clamp(y+b,0,height-1)*width+clamp(x+a,0,width-1)]*(a*a+b*b<12?1:0);puffed[y*width+x]=s/37;}
        const data=relief.image.data,h=(x,y)=>{const i=clamp(y,0,height-1)*width+clamp(x,0,width-1);return puffed[i]*2.6+(pixels[i*4]+pixels[i*4+1]*2+pixels[i*4+2])/1020*.55*solid[i];};
        for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
          const i=(y*width+x)*4,nx=h(x-1,y)-h(x+1,y),ny=h(x,y-1)-h(x,y+1),l=Math.hypot(nx,ny,1);
          data[i]=(nx/l*.5+.5)*255;data[i+1]=(ny/l*.5+.5)*255;data[i+2]=(1/l*.5+.5)*255;data[i+3]=255;
        }
        relief.needsUpdate=true;
      },
      plant(row) {
        if(row===soles)return;
        soles=row;const v=uniforms.uSoles.value=row/height,top=tall*v*STRETCH,out=tall*(1-v);
        g.attributes.position.array.set([-w,0,0,w,0,0,w,top,0,-w,top,0]);under.attributes.position.array.set([-w,.04,out,w,.04,out,w,.04,0,-w,.04,0]);
        g.attributes.uv.array.set([0,v,1,v]);under.attributes.uv.array.set([1,v,0,v],4);
        for(let i=0;i<3;i++)cast.geometry.attributes.uv.array.set([0,v,1,v],i*8);
        for(const a of [g.attributes.position,under.attributes.position,g.attributes.uv,under.attributes.uv,cast.geometry.attributes.uv])a.needsUpdate=true;
      },
      show(x,z,{lift=0,round=.34}={}) {
        this.x=x;this.z=z;for(const m of meshes)m.visible=true;
        body.position.set(x,lift*STRETCH,z);outline?.position.copy(body.position);uniforms.uFoot.value.set(x,lift,z);
        const p=blob.geometry.attributes.position,s=blob.geometry.attributes.strength,ground=rise(x,z);
        body.position.y+=ground;outline?.position.copy(body.position);hem.position.copy(body.position);uniforms.uFoot.value.y+=ground;
        [[-1,.62],[1,.62],[1,-.62],[-1,-.62]].forEach(([a,b],i)=>{p.setXYZ(i,x+a*round,.035+rise(x+a*round,z+b*round-.03),z+b*round-.03);s.setX(i,.66);});p.needsUpdate=s.needsUpdate=true;
        // Three lamps with the greatest direct contribution cast this sprite.
        const seen=land.lamps.map((l,i)=>{
          const dx=x-l.x,dz=z-l.z,d=Math.hypot(dx,dz),range=l.kind==='fire'?7.5:6;
          const n=(clamp(Math.floor((z+3)*8),0,DEEP-1)*WIDE+clamp(Math.floor((x+3)*8),0,WIDE-1))*4+(i&3);
          const e=Math.max(0,1-d*d/(range*range));return {dx,dz,d,power:e*e/(d*d+.7)*(land.shadows[i>>2][n]/255)*(l.kind==='fire'?1.5:1)};
        }).sort((a,b)=>b.power-a.power).slice(0,3);
        const c=cast.geometry.attributes.position,k=cast.geometry.attributes.strength,total=.13+seen.reduce((sum,l)=>sum+l.power,0);
        seen.forEach((l,i)=>{
          const d=Math.max(l.d,.05),ux=l.dx/d,uz=l.dz/d,long=clamp(.55+.42*d,.6,1.75)*tall*soles/height/1.5,wide=tall*width/height/2*.92,a=Math.min(.74,.95*l.power/total);
          const points=[[-1,0],[1,0],[1,1],[-1,1]];
          points.forEach(([side,far],j)=>{const grow=wide*(1+.28*far),flip=uz<0?-1:1;
            const cx=x-uz*side*grow*-flip+ux*long*far,cz=z+ux*side*grow*-flip+uz*long*far-.02;c.setXYZ(i*4+j,cx,.045+.002*i+(far?rise(cx,cz):ground),cz);k.setX(i*4+j,a);});
        });
        c.needsUpdate=k.needsUpdate=true;
      },
      hide(){for(const m of meshes)m.visible=false;},
      setFlip(reflecting){cast.visible=blob.visible=hem.visible=!reflecting&&body.visible;if(outline)outline.visible=!reflecting&&body.visible;},
    };
    card.plant(height);return card;
  }
  const hero=makeCard(36,40,1.5,{ghost:true}),dressed=makeCard(48,52,1.625,{ghost:true}),chest=makeCard(32,32,.98),friends=[makeCard(32,32,1,{ghost:true}),makeCard(32,32,1,{ghost:true})];
  const cardsAll=[hero,dressed,chest,...friends];
  const markGeometry=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);markGeometry.setAttribute('strength',new THREE.BufferAttribute(new Float32Array(4).fill(1),1));
  // Two accessories leave signs on the ground: a trail of eight footprints and
  // a ring that widens under the traveler shortly before an encounter.
  const quads=count=>{
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*12),3));g.setAttribute('strength',new THREE.BufferAttribute(new Float32Array(count*4),1));
    g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(Array.from({length:count},()=>[0,1,1,1,1,0,0,0]).flat()),2));
    g.setIndex(Array.from({length:count},(_,i)=>[0,1,2,0,2,3].map(k=>k+i*4)).flat());return g;
  };
  const sign=(count,fragment,options)=>{const m=new THREE.Mesh(quads(count),program(glsl.shadeVertex,fragment,{},{...options,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-6}));m.renderOrder=2;m.frustumCulled=false;m.visible=false;scene.add(m);return m;};
  const prints=sign(8,glsl.printFragment,over),ring=sign(1,glsl.ringFragment,add);
  const lay=(mesh,i,x,z,ux,uz,long,wide,strength)=>{
    const p=mesh.geometry.attributes.position,s=mesh.geometry.attributes.strength;
    [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([a,b],k)=>{const px=x+ux*long*a-uz*wide*b,pz=z+uz*long*a+ux*wide*b;p.setXYZ(i*4+k,px,.042+rise(px,pz),pz);s.setX(i*4+k,strength);});
    p.needsUpdate=s.needsUpdate=true;
  };
  function showSigns(game,x,z,now) {
    const worn=game.equippedAccessories??[],trail=worn.includes('track-shell')?game.footprints??[]:[];
    prints.visible=trail.length>0;
    for(let i=0;prints.visible&&i<8;i++) {
      const key=trail[i],next=trail[i+1]??game.player.y*COLS+game.player.x;
      if(key===undefined){lay(prints,i,0,0,1,0,0,0,0);continue;}
      const dx=next%COLS-key%COLS,dz=Math.floor(next/COLS)-Math.floor(key/COLS),d=Math.hypot(dx,dz)||1;
      lay(prints,i,key%COLS+.5,Math.floor(key/COLS)+.72,dx/d,dz/d,.26,.20,.30+.55*(i+1)/trail.length);
    }
    ring.visible=!game.battle&&game.stepsToEncounter<=3&&worn.includes('tide-earring');
    if(ring.visible){const pulse=still?.5:now/1.1%1,size=.46+.40*pulse;lay(ring,0,x,z-.05,1,0,size,size*.8,1-.55*pulse);}
  }
  const mark=new THREE.Mesh(markGeometry,program(glsl.shadeVertex,glsl.markFragment,{},{...add,depthTest:false}));mark.renderOrder=2;mark.visible=false;scene.add(mark);

  const screenScene=new THREE.Scene(),screenCamera=new THREE.Camera(),triangle=new THREE.BufferGeometry();
  triangle.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));
  const screen=new THREE.Mesh(triangle);screen.frustumCulled=false;screenScene.add(screen);
  const pass=(fragment,uniforms)=>new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,vertexShader:glsl.screenVertex,fragmentShader:fragment,uniforms,depthTest:false,depthWrite:false,blending:THREE.NoBlending});
  const texel=()=>({value:new THREE.Vector2()}),slot=()=>({value:null});
  const bright=pass(glsl.brightFragment,{uMap:slot(),uTexel:texel()}),down=pass(glsl.downFragment,{uMap:slot(),uTexel:texel()}),up=pass(glsl.upFragment,{uMap:slot(),uBase:slot(),uTexel:texel(),uMix:{value:1}});
  const blur=pass(glsl.blurFragment,{uMap:slot(),uTexel:texel(),uFocal:texel(),uTaps:{value:high?26:13},uRadius:{value:high?5:3.2}});
  const final=pass(glsl.finalFragment,{uMap:slot(),uBloom:slot(),uBlur:slot(),uTime:shared.uTime,uFade:{value:0},uDof:{value:1},uScreen:shared.uScreen});
  let targets=null,width=0,height=0,cssWidth=0,cssHeight=0,span=15,zoom=1;
  const target=(w,h,options={})=>new THREE.WebGLRenderTarget(Math.max(1,Math.round(w)),Math.max(1,Math.round(h)),{type:THREE.HalfFloatType,depthBuffer:false,...options});
  function resize() {
    const box=canvas.getBoundingClientRect();if(!box.width||!box.height)return;
    cssWidth=box.width;cssHeight=box.height;
    const ratio=Math.min(globalThis.devicePixelRatio||1,high?2:1.75);
    const w=Math.round(box.width*ratio),h=Math.round(box.height*ratio);
    if(w===width&&h===height)return;
    width=w;height=h;renderer.setPixelRatio(1);renderer.setSize(w,h,false);
    if(targets)for(const t of [targets.main,targets.mirror,targets.blur,...targets.bloom,...targets.rise])t.dispose();
    const k=high?.5:.34;
    targets={main:target(w,h,{depthBuffer:true,samples:high?4:ratio>1.4?0:2}),mirror:target(w*k,h*k,{depthBuffer:true}),blur:target(w/2,h/2),bloom:[2,4,8,16,32].map(d=>target(w/d,h/d)),rise:[2,4,8,16].map(d=>target(w/d,h/d))};
    camera.aspect=w/h;
  }
  function run(material,to) {screen.material=material;renderer.setRenderTarget(to);renderer.render(screenScene,screenCamera);}
  const eye=new THREE.Vector3(),centre=new THREE.Vector3(NaN);
  function frame(view,delta) {
    span=(cssWidth<570?clamp(cssWidth/39,8.6,11.5):clamp(cssWidth/66,12,17))*zoom;
    const half=Math.tan(FOV*Math.PI/360),distance=span/2/(half*camera.aspect),x=view.x+.5,z=view.y+.86;
    const reachX=Math.max(0,COLS/2-span/2+.6),deep=span/camera.aspect/Math.sin(PITCH)/2,reachZ=Math.max(0,ROWS/2-deep+.1);
    const tx=COLS/2+clamp(x-COLS/2,-reachX,reachX),tz=ROWS/2+clamp(z-.55-ROWS/2,-reachZ-.9,reachZ),foot=rise(x,z),ty=foot*.85;
    if(!Number.isFinite(centre.x)||Math.hypot(centre.x-tx,centre.z-tz)>5)centre.set(tx,ty,tz);
    else{const k=1-Math.exp(-delta*9);centre.x+=(tx-centre.x)*k;centre.y+=(ty-centre.y)*k;centre.z+=(tz-centre.z)*k;}
    eye.set(centre.x,centre.y+Math.sin(PITCH)*distance,centre.z+Math.cos(PITCH)*distance);
    camera.position.copy(eye);camera.lookAt(centre.x,centre.y,centre.z);camera.near=Math.max(1,distance-14);camera.far=distance+18;camera.updateProjectionMatrix();camera.updateMatrixWorld();
    shared.uFocus.value.set(x,foot,z);shared.uPixels.value=height;
    const feet=((eye.y-foot)*Math.sin(PITCH)+(eye.z-z)*Math.cos(PITCH));
    blur.uniforms.uFocal.value.set(feet,span*.135);
  }
  // Companion sheets arrive on first use, as they do in the flat field.
  const sheets=new Map();
  function sheetFor(name) {
    if(images[name])return images[name];
    if(!sheets.has(name)){const image=new Image();sheets.set(name,image);image.src=images.resolveAsset('actors/'+name+'.png');image.decode().then(()=>{images[name]=image;}).catch(()=>sheets.delete(name));}
    return null;
  }
  let trail=null,last=0,walked='',stepAt=-9,shownGame=null;
  function draw(game,view,time) {
    shownGame=game;
    const key=nameOf(game.seed,game.floor,game.dungeon);
    if(key!==landKey){build(game);landKey=key;trail=null;centre.x=NaN;}
    if(!targets)resize();if(!targets)return;
    const now=time/1000,delta=clamp(now-last,0,.1);last=now;shared.uTime.value=still?12.3:now%3600;
    renderer.info.reset();
    for(let i=0;i<LAMPS;i++) {
      const l=land.lamps[i],p=shared.uLamp.value[i],c=shared.uLampColour.value[i];
      if(!l){p.set(0,-50,0,.01);c.set(0,0,0);continue;}
      if(still){p.set(l.x,l.y,l.z+(l.kind==='fire'?.06:.18),l.kind==='fire'?7.5:6);l.kind==='fire'?c.set(4.35,1.84,.58):c.copy(gemLight);continue;}
      if(l.kind==='fire') {
        const f=1+.075*Math.sin(now*9.1+l.phase)+.055*Math.sin(now*15.7+l.phase*1.7)+.04*Math.sin(now*27+l.phase*.6);
        p.set(l.x+.025*Math.sin(now*7+l.phase),l.y+.03*Math.sin(now*11+l.phase),l.z+.06,7.5);c.set(4.35,1.84,.58).multiplyScalar(f);
      } else {p.set(l.x,l.y,l.z+.18,6);c.copy(gemLight).multiplyScalar(.93+.07*Math.sin(now*1.1+l.phase));}
    }
    frame(view,delta);
    for(const c of cardsAll)c.hide();
    const x=view.x+.5,z=view.y+.86,gear=game.visibleGear,equipped=game.gearLoadout;
    const outfit={...gear,avatar:game.avatar,grade:game.grade,facing:game.player.facing,frame:view.frame||0,
      shield:gear?.shield??(equipped?equipped.shield?.gearId:game.shield),weapon:gear?.weapon??(equipped?equipped.weapon?.gearId:game.weapon),
      shieldLevel:gear?.shieldLevel??(equipped?equipped.shield?.level:game.shieldLevels?.[game.shield]),weaponLevel:gear?.weaponLevel??equipped?.weapon?.level,effects:!still&&gear?.effects!==false};
    const traveler=gear?dressed:hero;
    traveler.paint(JSON.stringify(outfit)+(gear&&!still?Math.floor(now*10):''),time,paper=>paintAvatarPreview(paper,images,{...outfit,t:now}));
    traveler.plant(avatarSoles(traveler.paper,outfit));traveler.show(x,z);
    const tile=Math.round(view.x)+','+Math.round(view.y);if(tile!==walked){walked=tile;stepAt=now;shared.uSteps.value.set(x,z,0);}
    shared.uSteps.value.z=still?9:now-stepAt;
    showSigns(game,x,z,now);
    const found=visibleDungeonChest(game);
    if(found){chest.paint(found.opened?'open':'shut',time,paper=>{const c=paper.getContext('2d');c.clearRect(0,0,32,32);c.drawImage(images.coffer,found.opened?32:0,0,32,32,0,0,32,32);});chest.plant(31);chest.show(found.x+.5,found.y+.86,{round:.44});}
    if(game.activeCompanion) {
      const stand=(a,b)=>isWalkable(game,a,b);trail=localCompanionTrail(trail,game.player,key,stand);
      const progress=1-Math.min(1,Math.abs(trail.x-view.x)+Math.abs(trail.y-view.y));
      [[game.activeCompanion,trail.from,trail.to],[game.supportCompanion,trail.supportFrom,trail.supportTo]].forEach(([pet,from,to],i)=>{
        if(!pet)return;const pose=companionStep(from,to,progress,game.player.facing,view.walking),cut=companionFrame(pet,pose),sheet=cut&&sheetFor(cut.sheet??'companions');
        if(!sheet)return;
        const flying=['bat','wyvern','mirror-moth','fairy'].includes(pet.kind),bounce=(still?0:Math.abs(Math.sin(time/(view.walking?83:215)))*(view.walking?.09:flying?.06:0))+(flying?.12:0);
        friends[i].paint(cut.sheet+'/'+cut.sx+'/'+cut.sy,time,paper=>{const c=paper.getContext('2d');c.clearRect(0,0,32,32);c.drawImage(sheet,cut.sx,cut.sy,32,32,0,0,32,32);});
        friends[i].plant(['rare-companions','leviathan'].includes(cut.sheet)?31:32);friends[i].show(pose.x+.5,pose.y+.86,{lift:bounce,round:.30});
      });
    } else trail=null;
    mark.visible=Boolean(view.goal&&game.path.length);if(mark.visible)mark.position.set(view.goal.x+.5,.05+rise(view.goal.x+.5,view.goal.y+.5),view.goal.y+.5);

    // Render the mirrored cave first. Pools read it with screen coordinates.
    const wasVisible=dry.map(m=>m.visible);dry.forEach(m=>{m.visible=false;});for(const c of cardsAll)c.setFlip(true);const flat=[mark,prints,ring],shown=flat.map(m=>m.visible);flat.forEach(m=>{m.visible=false;});
    shared.uFlip.value=-1;scene.scale.y=-1;scene.position.y=2*land.level;shared.uMirror.value=null;
    renderer.setRenderTarget(targets.mirror);renderer.setClearColor(0x02040a,1);renderer.clear();renderer.render(scene,camera);
    shared.uFlip.value=1;scene.scale.y=1;scene.position.y=0;dry.forEach((m,i)=>{m.visible=wasVisible[i];});for(const c of cardsAll)c.setFlip(false);flat.forEach((m,i)=>{m.visible=shown[i];});
    shared.uMirror.value=targets.mirror.texture;shared.uScreen.value.set(width,height);
    renderer.setRenderTarget(targets.main);renderer.setClearColor(0x010204,1);renderer.clear();renderer.render(scene,camera);

    const size=(u,t)=>u.value.set(1/t.width,1/t.height);
    bright.uniforms.uMap.value=targets.main.texture;size(bright.uniforms.uTexel,targets.main);run(bright,targets.bloom[0]);
    for(let i=1;i<targets.bloom.length;i++){down.uniforms.uMap.value=targets.bloom[i-1].texture;size(down.uniforms.uTexel,targets.bloom[i-1]);run(down,targets.bloom[i]);}
    let from=targets.bloom.at(-1);
    for(let i=targets.rise.length-1;i>=0;i--){up.uniforms.uMap.value=from.texture;up.uniforms.uBase.value=targets.bloom[i].texture;size(up.uniforms.uTexel,from);up.uniforms.uMix.value=1.05;run(up,targets.rise[i]);from=targets.rise[i];}
    blur.uniforms.uMap.value=targets.main.texture;size(blur.uniforms.uTexel,targets.main);run(blur,targets.blur);
    final.uniforms.uMap.value=targets.main.texture;final.uniforms.uBloom.value=targets.rise[0].texture;final.uniforms.uBlur.value=targets.blur.texture;final.uniforms.uFade.value=view.flash||0;
    run(final,null);
  }
  const ray=new THREE.Raycaster(),pointer=new THREE.Vector2(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),0),hit=new THREE.Vector3();
  function toTile(clientX,clientY) {
    const box=canvas.getBoundingClientRect();pointer.set((clientX-box.left)/box.width*2-1,1-(clientY-box.top)/box.height*2);
    ray.setFromCamera(pointer,camera);
    if(chest.body.visible&&ray.intersectObject(chest.body).length)return {x:Math.floor(chest.x),y:Math.floor(chest.z)};
    // On terraces the first ground that lies at its own height is the one seen.
    const {tiers}=shownGame?.dungeon??{};
    for(let level=0;tiers&&level<=2;level+=.5) {
      plane.constant=DROP*level;
      if(ray.ray.intersectPlane(plane,hit)&&tiers[Math.floor(hit.z)]?.[Math.floor(hit.x)]===level)return {x:Math.floor(hit.x),y:Math.floor(hit.z)};
    }
    plane.constant=0;
    return ray.ray.intersectPlane(plane,hit)?{x:Math.floor(hit.x),y:Math.floor(hit.z)}:{x:-1,y:-1};
  }
  function toScreen(x,y) {
    const p=new THREE.Vector3(x+.5,rise(x+.5,y+.5),y+.5).project(camera),box=canvas.getBoundingClientRect();
    return {x:box.left+(p.x+1)/2*box.width,y:box.top+(1-p.y)/2*box.height};
  }
  function close() {
    worker?.terminate();worker=null;lands.clear();
    scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
    if(targets)for(const t of [targets.main,targets.mirror,targets.blur,...targets.bloom,...targets.rise])t.dispose();
    for(const t of Object.values(maps))t.dispose();
    renderer.dispose();if(!gl.isContextLost())renderer.forceContextLoss();
  }
  resize();
  return {draw,resize,toTile,toScreen,renderer,prepare,close,get broken(){return broken;},setZoom(v){zoom=clamp(v,.62,1.8);return zoom;},get land(){return land;},
    get stats(){return {calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,width,height};}};
}
