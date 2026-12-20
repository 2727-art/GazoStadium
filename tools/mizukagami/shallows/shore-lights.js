'use strict';
// Additional spill from the practical lights in buildings.js. Work in the
// same metres as the dock and the shore; use the resolved surface, so a
// foreground reed or an intervening hull never receives a screen-space halo.
window.shoreLightsShader=`
 float porchFalloff(vec3 ray,vec3 N){
   float r2=dot(ray,ray);
   float diffuse=max(0.,dot(N,ray)*inversesqrt(.01+r2));
   return (.1+.9*diffuse)*(1.-smoothstep(2.,10.,r2))/(.68+r2);
 }
 // Intersect a ray to the hanging lamp with a short wooden pile. The
 // shadow is darker near its foot and softens with distance from the pile.
 float pileShadow(vec3 p,vec3 ray,vec3 pole){
   vec2 d=pole.xz-p.xz;
   float t=clamp(dot(d,ray.xz)/max(.001,dot(ray.xz,ray.xz)),0.,1.);
   float r=length(d-t*ray.xz);
   float penumbra=.018+.14*t;
   float cover=1.-smoothstep(.113-penumbra,.113+penumbra,r);
   return cover*(1.-smoothstep(-penumbra,penumbra,p.y+t*ray.y-pole.y));
 }
 // Back-project the lattice in front of the two large windows, including
 // the lower sill. Coordinates and pane counts follow windowFrame().
 float windowSpill(vec3 p,vec3 N,vec3 frame,float width,float columns){
   float z=frame.z-p.z;
   float f=.92/(.92+max(0.,z));
   vec2 uv=vec2((p.x-frame.x)*f/width,((p.y-frame.y)*f+1.24*(1.-f))/1.65)+.5;
   vec2 edge=min(uv,1.-uv);
   vec2 bar=abs(fract(uv*vec2(columns,6.)+.5)-.5);
   float blur=.13+.11*max(0.,z)+.10*aerial;
   float pane=smoothstep(.01,blur,bar.x)*smoothstep(.01,blur,bar.y);
   float lit=smoothstep(.0,.046,min(edge.x,edge.y))*smoothstep(.10,.44,z);
   float reach=1.-smoothstep(1.4,3.44,z);
   return lit*reach*(.46+.54*pane)*max(0.,dot(N,vec3(.0,.79,.61)));
 }
 vec3 shoreLight(vec3 rgb,vec3 pt,vec3 eye,vec3 worldNormal,float onWater){
   if(night<.12||pt.x< -13.||pt.x>17.||pt.y>5.8||pt.z< -9.||pt.z>10.)return rgb;
   // Keep the boat and companion under their own lantern.
   vec2 local=pt.xz-hull.xy;
   vec2 axis=vec2(dot(local,hull.zw),dot(local,vec2(-hull.w,hull.z)));
   float outside=smoothstep(.0,.36,length(max(abs(axis)-vec2(1.47,.69),vec2(.0))));
   float dusk=smoothstep(.12,.92,night)*outside;
   if(dusk<.001)return rgb;
   bool shop=pt.x>3.5;
   float pier=shop?11.:-4.;
   // The hook projects 49.2 cm past its post, toward the lake.
   vec3 lamp=vec3(pier-.766,1.798,-5.303);
   vec3 toLamp=lamp-pt;
   float beam=porchFalloff(toLamp,worldNormal);
   if(onWater>.5){
     // Local highlights break up on the current surface slope. Retain the
     // reflected camera image and its broad columns of orange light.
     if(beam<.001)return rgb;
     vec3 L=normalize(toLamp);
     vec3 reflected=reflect(-normalize(eye-pt),worldNormal);
     float gleam=pow(max(0.,dot(reflected,L)),115.);
     return rgb+vec3(1.,.414,.087)*dusk*beam*(.19+1.36*gleam);
   }
   float occlusion=0.;
   if(beam>.001&&pt.y<.61&&detail>.5){
     occlusion=pileShadow(pt,toLamp,vec3(pier-.91,1.09,-4.85));
     occlusion=max(occlusion,pileShadow(pt,toLamp,vec3(pier+.91,.954,-4.02)));
   }
   float warm=2.04*beam*(1.-.95*occlusion);
   if(pt.z>-.8&&pt.z<5.9){
     float lamps;
     if(shop){
       lamps=porchFalloff(vec3(8.57,2.112,2.58)-pt,worldNormal)
            +porchFalloff(vec3(13.43,2.112,2.58)-pt,worldNormal);
       warm+=.62*windowSpill(pt,worldNormal,vec3(11.,1.967,3.69),3.78,13.);
     }else{
       lamps=porchFalloff(vec3(-9.55,2.551,2.453)-pt,worldNormal)
            +porchFalloff(vec3(-5.84,2.551,2.453)-pt,worldNormal)
            +porchFalloff(vec3(-2.53,2.551,2.453)-pt,worldNormal);
       warm+=.61*windowSpill(pt,worldNormal,vec3(-7.276,1.969,2.627),3.314,11.);
     }
     warm+=lamps*(1.-smoothstep(shop?3.54:2.98,shop?3.9:3.24,pt.z));
   }
   vec2 hearth=pt.xz-vec2(3.,4.8);
   float reach=length(hearth);
   if(reach<4.7&&pt.y<1.74){
     float pulse=1.+.12*sin(11.*clock)+.07*sin(22.*clock+.9);
     float rim=smoothstep(.74,1.23,reach)*(1.-smoothstep(1.2,4.7,reach));
     warm+=.36*rim*pulse*max(0.,worldNormal.y);
     if(detail>.5&&reach>1.73&&pt.y<.85){
       // The four log seats lie tangent to a two-metre circle.
       float angle=atan(-hearth.x,hearth.y);
       float seat=clamp(floor(angle/1.19)+.5,-1.5,1.5)*1.19;
       vec2 dir=vec2(-sin(seat),cos(seat));
       float along=dot(hearth,dir);
       float across=abs(dot(hearth,vec2(dir.y,-dir.x)));
       float lengthwise=smoothstep(1.74,2.05,along)*(1.-smoothstep(2.,4.38,along));
       float cover=lengthwise*(1.-smoothstep(.51,.81,across*2./reach));
       occlusion=max(occlusion,cover*(1.-smoothstep(.58,.84,pt.y)));
       warm*=1.-.9*cover;
     }
   }
   // Estimate the diffuse response from the resolved linear colour so
   // pale rope, timber and blackened iron react differently to the spill.
   vec3 albedo=min(vec3(.57),sqrt(max(rgb,vec3(.0))));
   vec3 amber=vec3(1.,.435,.112)*albedo;
   float damp=1.+.16*rain*max(0.,worldNormal.y);
   rgb=rgb*(1.-.29*dusk*occlusion)+amber*dusk*warm*damp;
   // Wet planks see the rows of windows from below, at a grazing angle.
   // Trace back to the vertical facade. Preserve plank seams and the
   // silhouettes of the pier fittings, including when looking down.
   if(rain>.01&&abs(pt.x-pier)<1.04&&pt.z> -5.02&&pt.z<1.&&abs(pt.y-.55)<.024&&worldNormal.y>.85){
     vec3 v=normalize(eye-pt);
     vec2 fibre=noise2d(pt.xz*vec2(4.,38.));
     vec2 ripple=noise2d(pt.xz*27.+vec2(.13,1.69)*clock);
     vec2 tilt=.08*fibre+.017*ripple;
     vec3 r=reflect(-v,normalize(vec3(tilt.x,1.,tilt.y)));
     float gloss=.13+.65*pow(1.-max(v.y,0.),3.);
     vec2 hit=pt.xy+r.xy*((shop?3.69:2.63)-pt.z)/max(.02,r.z);
     float offset=abs(hit.x-(shop?11.:-7.276));
     float pane=(1.-smoothstep(.62,1.06,abs(hit.y-1.97)))*
       (1.-smoothstep(1.45,2.,offset))*smoothstep(.02,.32,r.z);
     float flash=pow(max(0.,dot(normalize(toLamp),r)),86.);
     float film=rain*dusk*(.83+.41*fibre.x)*(1.-occlusion);
     rgb+=film*gloss*(vec3(1.,.37,.062)*(pane+2.*flash)+vec3(.084,.165,.29));
   }
   return rgb;
 }
`;
