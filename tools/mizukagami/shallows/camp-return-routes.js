'use strict';
// Each detour skirts a local landmark before rejoining the open lake.
// Cruise speed (m/s) and bends [x,z] in lake metres, starting at the berth.
window.createCampReturnRoute=function(site,pilot){
 const tours={
   '葦の入江':[1.37,[-39,-8],[-46,-7],[-50,-8],[-50,-10],[-33,-10]],
   '灯りの浅瀬':[1.13,[11,-18],[11,-11],[6,-7],[-1,-11],[-4,-10]],
   '白砂の浜':[1.7,[42,-6],[48,-8],[51,-15],[49,-21],[44,-22],[38,-18]],
   '沈み木の淵':[1.73,[-46,-40],[-47,-45],[-52,-46],[-55,-44.5],[-59,-43],[-60,-45],[-57,-46],[-46,-46],[-45.5,-41],[-47,-32]],
   '島間の瀬':[1.15,[-10,-25],[-14,-27],[-15,-25],[-11,-23],[-8,-21],[-2,-15]],
   '青の深み':[2.14,[74,-29],[81,-34],[82,-44],[75,-49],[66,-45],[60,-37]],
   '滝下の瀬':[1.67,[-21,-47],[-26,-53],[-24,-60],[-18,-61],[-12,-57],[-11,-50],[-16,-44]],
   '大渦':[2.19,[-13,-91],[-21,-92],[-28,-94],[-30,-91],[-23,-90],[-14,-91],[-10,-89]],
   '竜の淵':[1.95,[27,-54],[31,-61],[30,-67],[24,-69],[17,-67],[15,-60],[11,-55]]
 };
 // Keep the pier solid on departure and when switching to a direct trip.
 // Both plans start at the actual hull pose, never at a saved waypoint.
 const world=createCampLandings().pierWorld(site);
 const {obstructed}=createPilot(world);
 const route=createWaterRoute(world,{...pilot,obstructed});
 const {plan}=route;
 route.plan=(pier,scenic)=>{
   if(!scenic)return plan(pier);
   const [speed,...bends]=tours[site.habitat];
   return plan(pier,bends.map(([x,z])=>({x,z})),speed);
 };
 return route;
};
