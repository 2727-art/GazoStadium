'use strict';
// Both exhibits keep their in-game skeleton and scale. The outer groups are
// layout anchors, so changing the cat's form never shifts the comparison row.
window.createAtlasPair=function(kit){
 const T=THREE;
 const walker=createWalker(kit),companion=createKitten(kit);
 const player={root:new T.Group()},cat={root:new T.Group()};
 player.root.name='釣り人・帽子を含む';
 cat.root.name='猫・耳を含む座高';
 player.root.add(walker.root);
 cat.root.add(companion.root);
 walker.root.rotation.y=Math.PI-.35;
 companion.root.rotation.y=-.16;
 companion.pad.visible=false;

 // Rest dimensions are measured from visible vertices, including the brim,
 // plume, ear tips and fur. A transformed bounding box would overestimate
 // these oblique parts. Ignore the gallery transforms and the boat cushion.
 const matrix=new T.Matrix4(),inv=new T.Matrix4(),point=new T.Vector3();
 function measure(item,rig){
   rig.root.position.set(0,0,0);
   item.root.updateWorldMatrix(true,true);
   inv.copy(item.root.matrixWorld).invert();
   const bounds=new T.Box3();
   rig.root.traverseVisible(node=>{
     if(!node.isMesh||!node.material.visible)return;
     const g=node.geometry,positions=g.attributes.position;
     if(!positions.count||!g.drawRange.count)return;
     matrix.multiplyMatrices(inv,node.matrixWorld);
     for(let i=0;i<positions.count;i++){
       bounds.expandByPoint(point.fromBufferAttribute(positions,i).applyMatrix4(matrix));
     }
   });
   const {x:width,y:height,z:depth}=bounds.getSize(point);
   const {x,z}=bounds.getCenter(point);
   return {width,height,depth,origin:new T.Vector3(-x,-bounds.min.y,-z)};
 }
 walker.update(0,0);
 const human=measure(player,walker);
 walker.root.position.copy(human.origin);
 player.width=human.width;player.height=human.height;player.depth=human.depth;
 const sizes=[];
 let current=-1;
 // Keep one neutral pose for the ruler. Never measure a paw reaching for
 // a fish or the raised ears of a cat looking up at the dragon.
 const gesture={kind:'exhibit',weight:0,phase:0};
 const watch={lake:true,busy:true,gesture,exhibit:{glow:0}};
 const ease=x=>{const a=Math.max(0,Math.min(1,x));return a*a*(3-2*a);};
 function sit(t,subject,calm){
   const dragon=subject?.dragon;
   const beat=t%(8.1+.28*companion.coatId);
   const phase=Math.min(1,beat/(3.5+.19*current));
   const weight=ease(phase*6)*ease((1-phase)*5);
   // Facing the viewer, the catch is on the left and the angler on the right.
   // Look across to the snout and back, keeping the hips on the baseline.
   const look=ease(beat*1.75)*ease((5.15-beat)*.72)*(calm?.45:1);
   const lift=subject?.lift??.086;
   watch.yaw=-.16-.76*look-.042*Math.sin(.94*t);
   watch.lift=.086+(lift-.086)*look+.039*Math.sin(t*1.34);
   gesture.exhibit=dragon?'memory':'tank';
   gesture.phase=phase;gesture.weight=weight;gesture.calm=calm;
   gesture.x=-look;gesture.y=lift;
   watch.exhibit.calm=calm;watch.exhibit.glow=dragon?.88:.49;
   // The warm key shines through turquoise water; in the deep, a cooler
   // reflection from the luminous dragon crosses the guard hairs and iris.
   const shimmer=calm?1:1+.043*Math.sin(t*1.73);
   companion.light.set(dragon?.57:.94,dragon?.82:.89,dragon?1.07:.79).multiplyScalar(shimmer);
   companion.update(t,2,watch);
 }
 function update(t,form=companion.form,subject,calm=false){
   if(form!==current){
     companion.setForm(form);
     current=companion.form;
     if(!sizes[current]){
       sit(0);
       sizes[current]=measure(cat,companion);
     }
     const size=sizes[current];
     companion.root.position.copy(size.origin);
     cat.width=size.width;cat.height=size.height;cat.depth=size.depth;
   }
   walker.update(t,0);
   if(cat.root.visible)sit(t,subject,calm);
 }
 update(0,0);
 return {player,cat,update};
};
