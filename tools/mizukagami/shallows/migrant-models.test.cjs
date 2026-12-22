"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");

const ctx=vm.createContext({console,lakeFishDetail:{uniforms:{},shader:"",motion:""},
  createGalleryWater:()=>({update(){}})});
ctx.window=ctx;
for(const file of ["vendor/three.min.js","species.js","aquarium.js","atlas-specimens.js","gallery-tanks.js"]){
  vm.runInContext(readFileSync(join(__dirname,file),"utf8"),ctx,{filename:file});
}
const T=ctx.THREE,kit={
  rng:seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296),
  batch(){},wood:color=>new T.MeshBasicMaterial({color})
};
const migrants=ctx.lakeSpecies.filter(f=>f?.migrant).map(({id,hi})=>Object.freeze({
  id:"specimen-"+id,species:id,cm:hi,seed:id*137
}));

test("all 22 migrant species retain their full length in the atlas",()=>{
  assert.equal(migrants.length,22);
  for(const record of migrants){
    const model=ctx.createAtlasSpecimen(kit,record);
    const mesh=model.root.children[0];
    assert.equal(mesh.material.defines.MIGRANT,1);
    assert.equal(mesh.material.defines.RARE,undefined);
    assert.equal(mesh.material.uniforms.fishId.value,record.species);
    assert.equal(mesh.material.uniforms.motion.value,0);
    const box=new T.Box3().setFromObject(model.root);
    assert.ok(Math.abs(box.max.x-box.min.x-record.cm/100)<1e-5,mesh.name);
    assert.ok(model.height>0&&model.depth>0);
    model.dispose();
  }
  const old=ctx.createPrizeFish(kit,{species:32,id:"original",seed:12});
  assert.equal(old.root.material.defines.RARE,1);
  assert.equal(old.root.material.defines.MIGRANT,undefined);
  old.dispose();
});

const box=new T.Box3();
function checkLane(o,bounds){
  o.updateMatrix();
  box.copy(o.geometry.boundingBox).applyMatrix4(o.matrix);
  assert.ok(bounds.containsBox(box),o.name+" "+JSON.stringify(box));
}

test("maximum size migrants stay inside the cottage display and gallery tanks at turns",()=>{
  const scene=new T.Scene(),room=ctx.createAquarium(scene,kit);
  const stocks=[migrants.slice(0,12),migrants.slice(12,18),migrants.slice(18)];
  const hall=ctx.createGalleryTanks(kit,scene,{
    galleryNames:["central","shallows","cave"],galleryStock:i=>stocks[i],legends:[]
  });
  hall.sync();
  const V=(x,y,z)=>new T.Vector3(x,y,z);
  const bounds=new T.Box3(V(-1.75,.66,1.692),V(1.75,2.33,2.756));
  for(let i=0;i<migrants.length;i+=6){
    const group=migrants.slice(i,i+6);
    room.setCatch(group);
    const fish=room.root.children.filter(o=>o.userData.catchId);
    assert.equal(fish.length,group.length);
    for(let j=0;j<210;j++){
      room.update(j*.1,.1,false,false);
      for(const o of fish)checkLane(o,bounds);
    }
  }
  for(const tank of hall.tanks){
    const {width:w,height:h}=tank;
    const glass=new T.Box3(V(-w/2,0,-4.5),V(w/2,h,-.05));
    assert.equal(tank.display.size,stocks[tank.index].length);
    for(let j=0;j<840;j++){
      tank.update(j*.1,.1,false);
      for(const {root} of tank.display.values())checkLane(root,glass);
    }
  }
  room.setCatch([]);
  stocks.forEach(s=>s.length=0);
  hall.sync();
  for(const tank of hall.tanks)assert.equal(tank.display.size,0);
});
