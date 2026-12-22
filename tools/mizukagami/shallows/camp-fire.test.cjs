"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const THREE=require("./vendor/three.min.js");

function fixture(){
  const maps=[];
  const scope=vm.createContext({THREE:{...THREE,TextureLoader:class{
    load(file,ok,progress,fail){maps.push({file,ok,fail});}
  }}});
  scope.window=scope;
  for(const f of ["kit.js","camp-fire.js"])
    vm.runInContext(fs.readFileSync(path.join(__dirname,f),"utf8"),scope,{filename:f});
  // No document/canvas is needed for the numerical tests.
  scope.document={createElement(){return {getContext(){return new Proxy({},{
    get:(_,k)=>k==="createImageData"?()=>({data:new Uint8Array(0)}):
      k==="createRadialGradient"?()=>({addColorStop(){}}):()=>{}
  });}}}};
  scope.createPrizeFish=()=>({
    root:new THREE.Mesh(new THREE.BoxGeometry(),new THREE.ShaderMaterial()),dispose(){}
  });
  const kit=scope.makeKit(),fire=scope.createCampFire(kit);
  const layers=fire.root.children.filter(o=>o.isInstancedMesh&&o.material.isShaderMaterial);
  return {maps,fire,layers,u:layers[0].material.uniforms,shore:()=>scope.createCampFire(kit,true)};
}
test("oil flashes follow the three impacts and disappear when there is no food",()=>{
  const {fire,u}=fixture();
  function sample(t,serve=0){
    fire.update(t,.83,serve,false);
    return u.flare.value.toArray();
  }
  const hits=[1.76*1.93,2.18*1.54,2.6*1.15];
  fire.start({cm:21});
  for(const [i,t] of hits.entries()){
    assert.equal(sample(t-.01)[i],0);
    const flash=sample(t+.064);
    assert.equal(flash[i],1);
    assert.equal(sample(t+.4)[i],0);
    assert.deepEqual(sample(t+.064),flash);
    assert.deepEqual(sample(t+.064,1),[0,0,0]);
  }
  fire.start(null);
  assert.deepEqual(sample(hits[0]+.064),[0,0,0]);
  assert.equal(fire.root.children.find(o=>o.isInstancedMesh&&o.count===3).visible,false);
});
test("the shore and the brazier share convection data but have independent clocks",()=>{
  const {maps,fire,u,shore}=fixture(),bank=shore();
  fire.update(2,.7,1,false);
  const wind=new THREE.Vector2(-.9,1.4);
  const pulse=bank.update(28,wind);
  assert.equal(maps.length,2);
  assert.equal(bank.root.children.length,2);
  for(const o of bank.root.children){
    assert.equal(o.material.uniforms.flowAtlas,u.flowAtlas);
    assert.equal(o.material.uniforms.pulse.value,pulse);
    assert.equal(o.material.uniforms.tm.value,28);
    assert.ok(o.material.uniforms.draft.value.x<0);
  }
  assert.equal(u.tm.value,2);
});
test("both periodic fields have a working noise fallback, including a partial load",()=>{
  const {maps,u,fire}=fixture();
  assert.equal(maps.length,2);
  assert.equal(u.charAtlas.value,u.cloud.value);
  assert.equal(u.flowAtlas.value,u.cloud.value);
  for(const {file} of maps){
    const png=fs.readFileSync(path.join(__dirname,file));
    const size=file.includes("charcoal")?768:512;
    assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);
    assert.equal(png[24],8);assert.equal(png[25],2);
  }
  maps[0].fail();
  const loaded=new THREE.Texture();maps[1].ok(loaded);
  assert.equal(u.charAtlas.value,u.cloud.value);
  assert.equal(u.flowAtlas.value,loaded);
  assert.equal(loaded.wrapS,THREE.RepeatWrapping);
  assert.equal(loaded.wrapT,THREE.RepeatWrapping);
  assert.equal(loaded.colorSpace,THREE.NoColorSpace);
  fire.start(null);fire.weather({time:3});
  assert.ok(Number.isFinite(fire.update(100,1,1,false)));
  assert.equal(u.sizzle.value,0);
});
test("fixed meal clock reproduces the flame, smoke, sparks and original cat illumination",()=>{
  const {fire,layers,u}=fixture();
  fire.weather({time:3});
  function state(t,light){
    const k=fire.update(t,1,1,light);
    const v=1+.081*Math.sin(9.31*t)+.048*Math.sin(17.6*t)+.052*Math.sin(3.58*t);
    assert.equal(k,1900*v);
    return [k,u.tm.value,u.pop.value,...u.draft.value.toArray()];
  }
  const a=state(4.5,false),counts=layers.map(l=>l.count);
  assert.equal(layers.length,3);
  assert.notDeepEqual(state(4.9,false),a);
  assert.deepEqual(state(4.5,true),a);
  assert.ok(layers.every((l,i)=>l.count>0&&l.count<counts[i]));
  assert.deepEqual(state(4.5,false),a);
  assert.deepEqual(layers.map(l=>l.count),counts);
  fire.root.traverse(o=>{
    if(!o.geometry)return;
    for(const a of Object.values(o.geometry.attributes))assert.ok(a.array.every(Number.isFinite));
  });
});
