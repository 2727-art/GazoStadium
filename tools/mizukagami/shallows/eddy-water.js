'use strict';
// The camera ray intersects a depressed free surface. This shifts the far
// wall inside the lip at low viewing angles, including in the mirror pass.
window.eddyWaterShader=`
 float funnel(vec2 at){
   float r2=dot(at,at);
   return 3.96*(1.-smoothstep(7.,23.,r2))/(1.+r2*(.47+.035*r2));
 }
 vec3 eddyHit(vec3 w,vec3 ray){
   vec2 d=w.xz+vec2(24.,107.);
   if(dot(d,d)>23.)return w;
   float lo=0.,hi=min(4./max(.001,ray.y),10./max(.001,length(ray.xz)));
   for(int i=0;i<10;i++){
     float mid=(lo+hi)*.5;
     if(mid*ray.y<funnel(d-mid*ray.xz))lo=mid;else hi=mid;
   }
   return w-ray*lo;
 }
 vec2 wheel(vec2 p,float a){
   return p*cos(a)+vec2(-p.y,p.x)*sin(a);
 }
 // Two staggered flow maps keep individual strands recognizable without
 // winding a single texture tighter and tighter over a long fishing session.
 vec3 eddyLane(vec2 d,float r,float age,float pix,float salt){
   float a=age*3.24;
   vec2 flow=wheel(d*(1.+.48*a/(r+.3)), -4.24*a/(r+1.13)-1.86*log(.86+r));
   flow+=vec2(54.,27.)*salt;
   vec2 warp=noise2d(flow*1.77)+.43*noise2d(flow*4.39);
   flow+=.175*warp;
   vec2 ride=noise2d(flow*2.27)+.58*noise2d(flow*6.5);
   vec2 froth=foamRaft(flow*1.39+ride*.03,1.-smoothstep(.018,.16,pix));
   return vec3(ride.y+.36*warp.x,ride.x+.58*froth.x,froth.y);
 }
 // xy = perturbed normal, z = breaking wave coverage, w = aerated water
 vec4 eddyFlow(vec2 p,float t,float pix){
   vec2 d=p+vec2(24.,107.);
   float r=max(.001,length(d));
   vec2 radial=d/r;
   float angle=atan(d.y,d.x+.00001);
   float phase=fract(t/3.24);
   vec3 f=mix(eddyLane(d,r,phase-.5,pix,0.),eddyLane(d,r,fract(phase+.5)-.5,pix,1.),
           .5+.5*cos(6.283185*phase));
   float arc=angle-1.98*log(.67+r)-.435*t;
   float thrum=sin(3.*arc+.23*sin(8.*angle-3.2*t+.23*r)+.45*f.x);
   float choppy=sin(7.*arc-1.31*t+.33*r+.87*f.x+.5*thrum);
   float ripple=cos(16.*arc+1.54*t-.96*r+.41*choppy+f.y);
   float ring=1.-smoothstep(7.55,10.4,r+thrum*.37);
   float lip=smoothstep(1.1,3.35,r)*(1.-smoothstep(3.9,6.1,r));
   float wall=(funnel(d-.055*radial)-funnel(d+.055*radial))/.11;
   vec2 normal=radial*(-wall+ring*(.089*choppy+.056*ripple+.19*f.x+.048*thrum))
      +vec2(-radial.y,radial.x)*ring*(.094*f.y+.029*thrum+.02*choppy);
   float ridges=.48*thrum+.29*choppy+.17*ripple;
   float aerated=ring*smoothstep(-.78,1.,ridges+.63*f.x+.26*f.y+.37*lip);
   float lace=ridges+.68*f.x+.58*f.y+.67*f.z;
   float white=smoothstep(.59,1.04,lace+.32*lip)*ring;
   float beads=smoothstep(.33,.68,f.z)*aerated;
   return vec4(normal,min(.97,white+beads),aerated);
 }`;
