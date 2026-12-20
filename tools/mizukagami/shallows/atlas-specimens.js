'use strict';
// Calibrate a fresh copy of the catch model in its neutral pose. Measure the
// outermost vertices, including the fork of the tail, rather than the torso.
// All species share the same unit as the lake and comparison figures.
window.createAtlasSpecimen=function(kit,record){
 const length=record.cm/100;
 const model=record.species===5?createLeviathan(null,kit,true):createPrizeFish(kit,record,true);
 const mesh=model.root,root=new THREE.Group();
 const geo=mesh.geometry;
 geo.computeBoundingBox();
 const size=geo.boundingBox.getSize(new THREE.Vector3());
 const scale=length/size.x;
 geo.center();
 mesh.scale.setScalar(scale);
 root.name=mesh.name;root.add(mesh);
 root.userData.catchId=record.id;
 model.update(0);
 return {root,update:model.update,length,height:size.y*scale,depth:size.z*scale,
   dispose(){root.removeFromParent();model.dispose();}};
};
