'use strict';
// The ridges are fixed to the lake bottom. Two sets of currents leave
// asymmetric ripple marks, bifurcating at changes in the grain direction.
// Light rippling across them, and the view through moving water, come later.
window.beachSandMaterial=function(material){
 material.onBeforeCompile=s=>{
   s.vertexShader='varying vec3 sandPoint;\n'+s.vertexShader
     .replace('#include <begin_vertex>','#include <begin_vertex>\n sandPoint=position;');
   s.fragmentShader='varying vec3 sandPoint;\n'+s.fragmentShader
     .replace('#include <color_fragment>',`#include <color_fragment>
       vec2 bedUV=sandPoint.xz;
       float coast=smoothstep(20.,30.,bedUV.x)*smoothstep(-37.,-29.,bedUV.y);
       float bottom=coast*(1.-smoothstep(.12,.48,sandPoint.y));
       if(bottom>.0){
         vec2 p=vec2(dot(bedUV,vec2(.55,-.836)),dot(bedUV,vec2(.836,.55)));
         float curve=1.71*sin(.92*p.y+.43*p.x)+.81*sin(2.32*p.y-.22*p.x)
             +.32*cos(3.1*p.y+1.4*p.x)+1.44*sin(.6*p.x-.18*p.y);
         float stream=sin(.43*p.x+.37*p.y)+.68*sin(.73*p.y-.27*p.x);
         float field=.43+.57*smoothstep(-.95,.57,stream);
         float phase=14.1*p.x+curve+3.65*stream+1.48*sin(.67*p.x-.89*p.y);
         float tide=.52+.39*sin(.83*p.x+.71*p.y);
         float r=mix(sin(phase),sin(phase*1.233+sin(p.y*1.4)),tide);
         float slope=mix(cos(phase),cos(phase*1.233+sin(p.y*1.4)),tide);
         float wave=(.42*slope+.205*r+.197*smoothstep(.39,1.,r));
         float softness=1.-smoothstep(.65,2.47,fwidth(phase));
         float ripple=wave*softness*field*(1.-.66*smoothstep(-.18,.19,sandPoint.y));
         float grain=fract(52.982*fract(dot(floor(bedUV*249.),vec2(.06711,.005837))))-.5;
         diffuseColor.rgb*=1.+bottom*(ripple+.087*grain);
         // Damp ribbon and the ragged seam where the last wave receded.
         float line=sandPoint.y+.013*sin(2.7*p.y+curve)+.009*sin(6.7*p.x);
         diffuseColor.rgb*=1.-.175*bottom*(1.-smoothstep(.035,.077,abs(line-.052)));
       }`);
 };
};
window.createBeach=function(scene,kit,world,post,life){
 const headland=createBeachHeadland(scene,kit,world);
 const shore=createBeachDetail(scene,kit,world);
 const fish=createBeachFish(scene,kit,world,post,life);
 let previous=0;
 function update(t,boat,night,quality,season,tip){
   if(!boat)return;
   const dt=Math.max(0,Math.min(.1,t-previous));previous=t;
   headland.update(t,dt,boat,night,quality,season);
   shore.update(t,dt,boat,night,quality,season);
   fish.update(t,dt,boat,night,quality,tip);
 }
 return {update,headland,shore,fish};
};
