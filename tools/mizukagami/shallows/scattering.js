'use strict';
// One moving light frame for filtered sun patches, shadows and the path
// through the air. The shadow camera is orthographic, so its w stays 1.
const lakeLightFrame=`
 #include <packing>
 uniform sampler2D occMap,leafGaps,wisps;
 uniform mat4 dayProjection;
 uniform vec3 keyRay;
 uniform float woodLight,dawnLight,vapour,snowfall,lightReady,overcast;
 float dayVisible(vec3 u){
   vec3 rim=.5-abs(u-.5);
   float mask=smoothstep(.0,.048,min(min(rim.x,rim.y),rim.z));
   float z=unpackRGBAToDepth(textureLod(occMap,u.xy,0.));
   return mix(1.,step(u.z-.00053,z),mask);
 }
 vec2 crownST(vec3 p){
   vec2 uv=p.xz+(6.8-p.y)*keyRay.xz/max(.16,keyRay.y);
   vec2 sway=vec2(sin(uv.y*.84+clock*.84),cos(uv.x*1.23+clock*.64));
   return (uv+sway*vec2(.093,.069))/11.;
 }
`;

window.lakeVolumeShader=`
 varying vec2 q;
 uniform mat4 toWorld;
 uniform sampler2D zBuffer;
 uniform float clock,rain,detail,aerial;
 ${lakeLightFrame}
 vec3 pointAt(float z){
   vec4 p=toWorld*vec4(q*2.-1.,z*2.-1.,1.);
   return p.xyz/p.w;
 }
 void main(){
   vec3 eye=pointAt(0.);
   vec3 hit=pointAt(texture2D(zBuffer,q).r);
   // Stop the integral at the surface. The lake shader already accounts
   // for transmission through the column of water below that point.
   if(hit.y<0.)hit=mix(eye,hit,clamp(eye.y/max(.001,eye.y-hit.y),0.,1.));
   float len=length(hit-eye);
   vec3 ray=(hit-eye)/max(.001,len);
   float a=1.65,b=min(len,mix(36.,72.,aerial));
   if(ray.y<-.001)a=max(a,(11.-eye.y)/ray.y);
   if(ray.y>.001)b=min(b,(11.-eye.y)/ray.y);
   float span=max(0.,b-a);
   vec3 total=vec3(0.);
   if(span>.001){
     float taps=mix(10.,mix(20.,44.,woodLight),detail);
     float ds=span/taps;
     float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
     float d=a+ds*(.06+.88*jitter);
     vec3 pos=eye+ray*d;
     vec3 proj=(dayProjection*vec4(pos,1.)).xyz;
     vec3 du=(dayProjection*vec4(ray*ds,0.)).xyz;
     vec2 wind=clock*vec2(-.0035,.0019);
     for(int i=0;i<44;i++){
       if(float(i)>=taps)break;
       float h=max(0.,pos.y);
       float light=dayVisible(proj);
       if(woodLight>.001){
         float leaves=textureLod(leafGaps,crownST(pos),1.).b;
         light*=mix(1.,(.03+smoothstep(.67,.96,leaves)*3.5),woodLight*(1.-smoothstep(6.,9.,h)));
       }
       vec3 field=textureLod(wisps,pos.xz*vec2(.026,.045)+h*vec2(.018,.038)+wind,.55).rgb;
       float low=(h-.23-.41*field.g-.22*(field.b-.5))/(.24+.95*field.r+.29*vapour);
       float bank=exp(-low*low*1.74)*max(0.,dot(field,vec3(.89,.62,.22))-.41);
       float weight=smoothstep(1.65,5.,d)*(1.-smoothstep(6.,11.,h));
       // Separate extinction, sunlit droplets and higher suspended dust.
       float dust=(.35+.92*field.r+.32*field.g)*exp(-.095*h);
       total+=vec3(bank,bank*light,dust*light)*weight;
       d+=ds;pos+=ray*ds;proj+=du;
     }
     total*=ds/36.;
   }
   gl_FragColor=vec4(total,min(len/80.,1.));
 }
`;

window.lakeScatterShader=`
 ${lakeLightFrame}
 uniform sampler2D airLayer;
 uniform vec2 airSize;
 // Four depth-aware taps keep foreground whiskers, rigging and individual
 // grass blades sharp even with a reduced-resolution scattering buffer.
 vec3 airAt(float distanceToHit){
   vec2 cell=q*airSize-.5;
   vec2 base=floor(cell)+.5;
   vec2 f=fract(cell);
   vec4 accum=vec4(0.);
   for(int i=0;i<4;i++){
     vec2 delta=vec2(float(i-2*(i/2)),float(i/2));
     vec4 path=textureLod(airLayer,(base+delta)/airSize,0.);
     vec2 k=mix(1.-f,f,delta);
     float err=(path.a*80.-min(distanceToHit,80.))/(.23+.065*distanceToHit);
     float w=k.x*k.y/(1.+err*err);
     accum+=vec4(path.rgb,1.)*w;
   }
   return accum.rgb/max(.046,accum.a)*36.;
 }
 vec3 litAir(vec3 rgb,vec3 eye,vec3 pt,float water){
   vec3 path=pt-eye;
   float len=length(path);
   if(len<1.65)return rgb;
   vec3 ray=path/max(.001,len);
   float moon=smoothstep(.59,.98,night);
   float cover=min(1.,rain+snowfall+.73*overcast);
   float clear=(1.-.94*cover)*(1.-.39*vapour);
   float day=clear*(1.-moon);
   float grazing=max(dawnLight,evening);
   vec3 energy=airAt(len);
   float strength=.0015+.092*vapour+.024*woodLight+.005*cover+.003*dawnLight+.002*moon;
   float fog=(1.-exp(-strength*energy.r))*(1.-aerial*.48);
   float sunward=max(0.,dot(ray,keyRay));
   float phase=.38+.58*sunward+1.37*pow(sunward,6.);
   float lit=clamp(energy.g/max(.03,energy.r),0.,1.25);
   vec3 silver=mix(mist*mix(vec3(.63,.86,1.18),vec3(.91,.76,.64),vapour*dawnLight),vec3(.066,.138,.288),moon);
   vec3 honey=mix(vec3(.98,.91,.66),vec3(1.35,.81,.38),grazing);
   vec3 bank=silver+mix(honey,vec3(.23,.38,.66),moon)*lit*phase*(.31+.51*vapour)*clear;
   vec3 beam=mix(sunTint*honey,vec3(.14,.29,.6),moon);
   float amount=.00038+.00072*grazing+.023*woodLight*(1.-.73*moon)+.00048*moon+.004*vapour;
   float shafts=energy.b*(.83+.46*smoothstep(1.3,5.,energy.b));
   float scatter=min(.48,amount*phase*clear*shafts)*(1.-.94*aerial)*(1.-.58*moon);
   if(pt.y<7.&&day>.005){
     float falloff=1.-smoothstep(19.,42.,distance(pt.xz,hull.xy));
     // Wind shadows drift slowly across open water. Smaller breaks only
     // appear near trees and move in the sun's projection, never with q.
     vec2 uv=crownST(pt);
     float shade=texture2D(wisps,uv*.103+clock*vec2(-.0018,.001)).r;
     float leaf=woodLight*(1.-smoothstep(3.7,7.,pt.y));
     vec3 sp=(dayProjection*vec4(pt,1.)).xyz;
     float sun=dayVisible(sp);
     if(detail>.5&&water>.5){
       // A finite emitter softens the shadow of tall branches on the lake.
       vec3 du=vec3(.0016,.00061,0.);
       vec3 dv=vec3(-du.y,du.x,0.);
       sun=.2*(sun+dayVisible(sp-du)+dayVisible(sp+du)+dayVisible(sp-dv)+dayVisible(sp+dv));
     }
     vec3 apertures=texture2D(leafGaps,uv).rgb;
     float spots=dot(apertures,vec3(.20,.49,.31));
     float light=day*falloff*smoothstep(1.65,4.,len);
     float cloudShade=(.09+.09*aerial)*smoothstep(.47,.79,shade);
     rgb*=1.-light*(cloudShade+water*.18*(1.-sun)+leaf*.19*(1.-spots));
     float gap=smoothstep(.62,.96,apertures.b)*(.29+.88*spots);
     rgb+=sunTint*leaf*sun*gap*light*(min(rgb,vec3(.79))*.43+vec3(.122,.096,.038));
   }
   return mix(rgb,bank,fog)+beam*scatter;
 }
`;
