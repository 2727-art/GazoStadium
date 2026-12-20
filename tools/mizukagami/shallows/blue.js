'use strict';
window.createBlue=function(scene,kit,world,post,life){
 const range=createBlueRange(scene,kit,world);
 const shore=createBlueShores(scene,kit,world);
 const leap=createBlueLeap(scene,kit,world,post,life);
 function update(t,focus,night,quality,season,yaw){
   range.update(t,focus,night,quality,season);
   shore.update(t,focus,night,quality,season);
   leap.update(t,focus,night,quality,season,yaw);
 }
 return {update,range,shore,leap};
};
