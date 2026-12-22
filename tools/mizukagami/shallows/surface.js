'use strict';
// The two nearest sites of a periodic Voronoi field give us a curved ridge
// network. Store the distances once, not a repeating still of the lake bed.
window.lakeCaustics = function(kit){
  const res=512,cells=10,rng=kit.rng(824);
  const field=new Uint8Array(res*res),centres=[];
  for(let i=0;i<cells*cells;i++)centres.push([.1+.8*rng(),.1+.8*rng()]);
  for(let y=0;y<res;y++)for(let x=0;x<res;x++){
    const u=x*cells/res,v=y*cells/res;
    let first=9,second=9;
    for(let j=Math.floor(v)-1;j<=Math.floor(v)+1;j++)for(let i=Math.floor(u)-1;i<=Math.floor(u)+1;i++){
      const c=centres[(j+cells)%cells*cells+(i+cells)%cells];
      const d=(i+c[0]-u)**2+(j+c[1]-v)**2;
      if(d<first){second=first;first=d;}else if(d<second)second=d;
    }
    field[x+res*y]=Math.min(255,Math.round(540*(Math.sqrt(second)-Math.sqrt(first))));
  }
  const texture=new THREE.DataTexture(field,res,res,THREE.RedFormat);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.generateMipmaps=true;
  texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  return texture;
};

window.lakeSurfaceShader=`
 varying vec2 q;
 uniform sampler2D grain,photo,zBuffer,reflection,cells;
 uniform mat4 toMirror,toWorld,toScreen;
 uniform sampler2D windField,fluxField,impulse;
 uniform float fieldsReady;
 uniform vec3 waterTint,serpent;
 uniform float clock,night,rain,velocity,fogAmount,detail,aerial,evening,weatherVeil;
 uniform vec3 sunDir,sunTint,mist;
 uniform vec2 pixel;
 uniform vec2 lakeWind;
 uniform vec4 hull,rings[16];
 uniform vec4 campGlint,bankGlow;
 vec3 world(vec2 coord,float z){
   vec4 w=toWorld*vec4(coord*2.-1.,z*2.-1.,1.);
   return w.xyz/w.w;
 }
 vec2 noise2d(vec2 p){return texture2D(grain,p/256.).rg-.5;}
 ${window.shoreLightsShader}
 ${window.lakeScatterShader}
 #ifdef LAKE_MORNING
 // Integrate only between the eye and the first visible point. The low
 // bank drifts laterally through the reeds and thins above the water.
 vec3 throughMist(vec3 src,vec3 origin,vec3 end){
   if(weatherVeil<.001)return src;
   vec3 path=end-origin;
   float limit=length(path);
   if(limit<2.5)return src;
   vec3 ray=path/limit;
   float to=min(limit,48.);
   if(ray.y>.001)to=min(to,max(0.,(3.6-origin.y)/ray.y));
   if(to<2.5)return src;
   float forward=exp(-4.6*length(ray-sunDir));
   vec3 glow=mix(mist*vec3(.85,1.02,1.26),vec3(.97,.89,.85),.24);
   glow+=sunTint*(.84*forward+.12)*(1.-rain*.93-snowfall*.68);
   float sheet=exp(-1.23*abs(end.y-.37))*smoothstep(10.,40.,to);
   src=mix(src,glow,sheet*(weatherVeil-vapour)*(.096+.07*rain+.05*snowfall));
   if(vapour<.002)return src;
   float steps=detail>.5?11.:7.;
   float stride=(to-2.5)/steps;
   float jitter=fract(dot(gl_FragCoord.xy,vec2(.75487767,.56984029)));
   float integral=0.;
   for(int i=0;i<11;i++){
     if(float(i)>=steps)break;
     float dist=2.5+stride*(float(i)+.39+jitter*.22);
     vec3 pt=origin+ray*dist;
     vec2 wind=vec2(-.093,.025)*clock;
     vec2 broad=noise2d(pt.xz*vec2(.21,.47)+wind);
     vec2 wisps=noise2d(pt.xz*.83+vec2(.6,2.24)*pt.y+wind*3.3+broad*.54);
     float plume=.49+broad.x*.99+wisps.y*.69;
     float h=(pt.y-.36-.68*broad.y-.38*wisps.x)/(.29+.71*plume+.008*dist);
     float body=exp(-h*h*1.48);
     integral+=max(0.,plume)*body*smoothstep(2.5,9.,dist);
   }
   return mix(src,glow,.84*vapour*(1.-exp(-stride*integral*.151)));
 }
 #endif
 // These are the same six-metre tiles and propagation phases for slopes
 // and focused light. A gust deflects the wave trains by centimetres, never
 // by wind speed times the age of the session.
 const mat2 crossTurn=mat2(.8,.6,-.6,.8);
 vec2 waveDrift(vec2 p,float t){
   return noise2d(p*.92+vec2(t*.22,-t*.15))-.18*lakeWind;
 }
 vec2 primaryBand(vec2 st,float t){return st-vec2(.023,.058)*t;}
 vec2 crossingBand(vec2 st,float t){return crossTurn*st*1.69+vec2(.032,.073)*t;}
 vec3 rippleSlope(vec2 p,float t,float pix,float breeze){
   vec2 slope=vec2(0.);
   float peak=0.;
   // Anisotropic wind waves grow finer towards their crests. Suppress
   // wavelengths shorter than the local pixel footprint at grazing angles.
   vec2 drift=waveDrift(p,t);
   if(fieldsReady>.5){
     // Counter-moving trains in world metres. Rotate the second gradient
     // back into world space. Mip filtering damps unresolved capillaries.
     vec2 st=(p+.15*drift)/6.;
     vec3 wind=texture2D(windField,primaryBand(st,t)).rgb;
     vec2 crossSea=texture2D(windField,crossingBand(st,t)).rg;
     vec2 a=(wind.xy-128./255.)*.47619;
     vec2 b=(crossSea-128./255.)*crossTurn*.47619;
     vec2 swell=vec2(.009,.015)*sin(dot(p,vec2(2.6,4.2))+t*2.12+1.4*drift.x)
              +vec2(-.011,.007)*cos(dot(p,vec2(-4.1,2.3))-t*2.61);
     // Patches of still water amongst short ripples. The blue channel
     // stores crest phase in quadrature with the actual wave slopes.
     vec2 air=noise2d(p*.39-vec2(.083,.12)*t-.12*lakeWind);
     float gust=smoothstep(-.31,.32,air.x+.36*air.y);
     float fetch=(.47+.52*gust+.29*wind.z)*(.86+.26*breeze);
     peak=(wind.z-.5)*fetch;
     vec2 n=swell+fetch*(.39*a+.23*b);
     if(detail>.5){
       vec2 fine=texture2D(windField,st*4.72+a*.031-vec2(.088,.162)*t).rg;
       n+=(fine-128./255.)*(.026+.062*wind.z+.022*gust)*fetch;
     }
     slope=n*(1.+.13*rain);
   }else{
     vec2 b=p+.24*drift;
     vec2 n=vec2(.014,.024)*sin(dot(p,vec2(3.1,5.3))+t*2.14+drift.x*.5);
     n+=vec2(-.018,.012)*cos(dot(p,vec2(-6.8,4.1))-t*3.4);
     n+=noise2d(b*vec2(2.4,5.3)+vec2(.37,1.03)*t)*vec2(.046,.068);
     float scale=1.-smoothstep(.02,.18,pix);
     vec2 r=vec2(.38*b.x+.92*b.y,.92*b.x-.38*b.y);
     n+=scale*(.024*sin(r*vec2(27.,18.)+t*vec2(5.2,4.4)+drift.yx*2.5)
           +noise2d(r*vec2(12.4,5.5)-vec2(1.84,.87)*t)*vec2(.03,.05));
     float fine=1.-smoothstep(.009,.08,pix);
     if(detail>.5&&fine>.001){
       n+=fine*(noise2d((p+drift*.052)*vec2(12.,34.)+t*vec2(1.4,-2.1))*vec2(.023,.044)
              +.011*cos(r*vec2(62.,81.)-t*vec2(5.2,6.1)));
     }
     slope=n*(.89+.24*breeze);
   }
   // Strengthen slopes facing the gust without rotating the entire lake.
   slope+=.024*dot(slope,lakeWind)*lakeWind;
   return vec3(slope,peak);
 }
 // Backtrace a floating raft of foam through the local velocity field.
 // The fine cellular seams break into bubbles between broader white patches.
 vec2 foamRaft(vec2 uv,float fine){
   vec2 a=noise2d(uv*vec2(2.27,1.26));
   vec2 b=noise2d(uv*vec2(6.9,4.7)+a);
   vec2 fizz=noise2d(uv*vec2(38.,26.)+b*3.7);
   float vein=texture2D(cells,uv*vec2(.58,.37)+a*.14+b*.086+fizz*.024).r;
   float bubble=(1.-smoothstep(.035,.32,vein))*smoothstep(-.4,.31,b.x+fizz.y);
   return vec2(a.x+.58*b.y,(bubble-.12+.64*fizz.x)*fine+.46*b.x);
 }
 ${window.straitWashShader}
 ${window.eddyWaterShader}
 // World-space outflow from the three curtains. xy = surface slope,
 // z = visible foam coverage, w = the plume of entrained air below it.
 vec4 plungePool(vec2 p,float t,float pix){
   vec2 at=p-vec2(-20.,-68.);
   float side=sign(at.x);
   // Two counter-rotating eddies return the flow along the banks.
   vec2 e=vec2(9.-abs(at.x),at.y-5.8);
   float swirl=exp(-dot(e,e)*.049);
   vec2 flow=vec2(.082*at.x,1.58)*exp(-max(0.,at.y)*.082);
   flow+=vec2(-e.y*side,e.x)*.58*swirl;
   vec2 surge=noise2d(at*.61-vec2(.18,.88)*t);
   vec2 warp=surge*1.24+.36*noise2d(at*1.93+surge*.57-vec2(.31,1.63)*t);
   vec2 local=at+warp;
   // Distance to each footprint, with a scalloped line of impact.
   vec2 wall=vec2(max(0.,abs(local.x)-4.82),local.y);
   vec2 branch=vec2(abs(local.x)-8.,local.y-1.);
   float rim=min(length(wall),length(branch)*1.32);
   float boil=exp(-.142*rim*rim);
   float air=exp(-.046*rim*rim);
   float wake=exp(-.013*rim*rim);
   float fine=1.-smoothstep(.02,.16,pix);
   // Crossing wave trains, long swells still visible at grazing angles.
   vec2 centre=vec2(.71*local.x,local.y+1.);
   float radial=length(centre);
   float roll=sin(3.74*radial-4.55*t+.45*sin(1.52*local.x-.87*t));
   float crossWave=cos(5.22*length(branch)-5.67*t);
   vec2 n=(roll*.061*centre/max(.22,radial)
          +crossWave*.043*vec2(branch.x*side,branch.y)/max(.22,length(branch)))*wake;
   n+=surge*(.14*air+.047*swirl);
   float moving=smoothstep(.014,.084,wake+.52*swirl);
   if(moving<.001)return vec4(n,0.,0.);
   // Overlap two staggered lifetimes so the pattern advects continuously
   // without stretching the same patch of foam indefinitely in the eddies.
   vec2 age=fract(t*.32+vec2(0.,.5));
   vec2 uv=at+warp*.45;
   vec2 raft=foamRaft(uv-flow*(age.x-.5)*3.125,fine);
   vec2 other=foamRaft(uv-flow*(age.y-.5)*3.125+17.1,fine);
   raft=mix(other,raft,smoothstep(.0,1.,1.-abs(age.x*2.-1.)));
   float crinkle=raft.x+.31*raft.y;
   float arc=smoothstep(.51,1.31,roll+.41*crossWave+crinkle);
   float lace=smoothstep(.33,.71,crinkle+.27*arc);
   float foam=boil*(.88+.66*crinkle)+air*(.21+.25*raft.y)
              +lace*(.58*wake+.24*swirl)+.15*arc*wake;
   n+=vec2(raft.y,crinkle)*(.006+.045*wake)*fine*moving;
   return vec4(n,clamp(foam,0.,1.)*moving,air*(.54+.26*crinkle)+.21*wake*arc);
 }
 // Narrow, discontinuous streaks along a reflected point light. The
 // half-vector is measured against the local slope for each wet pixel.
 float glint(vec3 w,vec3 v,vec3 n,vec3 light,float width){
   vec3 l=light-w;
   float d=length(l);
   vec3 h=normalize(v+l/d);
   vec2 across=normalize(l.xz+.0001);
   vec2 perp=vec2(across.y,-across.x);
   float a=dot(h.xz-n.xz,perp);
   float b=dot(h.xz-n.xz,across);
   float k=width/max(d,2.)*.56+.03;
   float angle=a*a/(k*k)+b*b*57.;
   float spec=1./(1.+angle);
   return spec*spec/(1.+d*d*.0031);
 }
 // Line for the bright rim, followed by weak secondary rings and a pinprick
 // at the centre where the raindrop made contact.
 vec4 sprinkle(vec2 p,float t){
   vec2 tile=p*1.55;
   vec4 sampleN=texture2D(grain,(floor(tile)+.5)/256.);
   float age=fract(sampleN.z+t*(.82+.48*sampleN.w));
   vec2 delta=fract(tile)-(.34+.32*sampleN.xy);
   float d=length(delta);
   float radius=sqrt(age)*.311;
   float a=d-radius;
   float f=exp(-a*a*640.)*(1.-age)*smoothstep(.0,.12,age);
   float inner=d-.65*radius;
   float crest=f*sin(a*139.)+.51*exp(-inner*inner*1250.)*sin(inner*131.)*(1.-age);
   crest*=smoothstep(.0,.072,age);
   float flash=(1.-smoothstep(.008,.026,d))*(1.-smoothstep(.0,.24,age));
   return vec4(delta/max(.01,d)*crest*.22,max(0.,crest)*.32+flash,.0);
 }
 float rays(vec2 ground,float t,float depth){
   float strength=0.;
   if(fieldsReady>.5){
     // Blend adjacent ray-density slices in linear light. Keep the
     // caustics attached to the bottom when the eye or boat turns.
     vec2 uv=(ground+.15*waveDrift(ground,t))/6.;
     vec3 energy=texture2D(fluxField,primaryBand(uv,t)).rgb;
     vec3 other=texture2D(fluxField,crossingBand(uv,t)).rgb;
     energy=(energy*energy*.72+other*other*.46)/(.31*.31);
     float light=mix(energy.r,energy.g,smoothstep(.14,1.46,depth));
     light=mix(light,energy.b,smoothstep(.94,2.65,depth));
     strength=min(2.6,max(0.,light-.89)*.44)*smoothstep(.005,.145,depth)
             *(1.-smoothstep(2.1,6.,depth));
   }else{
     vec2 p=ground*.187;
     vec2 shift=noise2d(ground*1.13+t*.29)*.04+noise2d(ground*2.06-t*.32)*.015;
     float a=texture2D(cells,p+shift+vec2(.012,.005)*t).r;
     float b=texture2D(cells,p.yx*1.08-shift+vec2(-.01,.014)*t).r;
     strength=1.25*exp(-a*15.)+.78*exp(-b*17.)+3.9*exp(-10.*(a+b));
   }
   return strength;
 }
 // Geometry-aware contact shading around overlapping boards, rocks and foliage.
 float contact(vec3 g,vec3 normal,float span){
   float occ=0.;
   vec2 axis=vec2(.97,.24);
   for(int i=0;i<10;i++){
     vec2 coord=q+axis*pixel*(1.6+span*float(i+1)*.1);
     vec3 delta=world(coord,texture2D(zBuffer,coord).x)-g;
     float d=max(.0004,length(delta));
     occ+=max(dot(normal,delta)/d-.16,0.)*(1.-smoothstep(.04,.73,d));
     axis=mat2(-.7374,-.6755,.6755,-.7374)*axis;
   }
   return max(.43,1.-occ*.145);
 }
 // Project sightlines onto the water along the light direction. Integrate
 // slender shafts analytically, ending at the first opaque surface or lake.
 float shaftsAt(vec2 a,vec2 b,vec2 hole,float span,float r){
   vec2 d=b-a;
   float inv=inversesqrt(.00001+dot(d,d));
   float u=clamp(dot(hole-a,d)*inv*inv,0.,1.);
   vec2 e=(a+d*u-hole)/r;
   float s=dot(e,e);
   return (exp(-s)+.23*exp(-s*.19))*min(4.,span*min(1.,1.78*r*inv));
 }
 // Thin layers of fog close to the far bank. Integrate to the visible
 // surface, so mist disappears behind the rod, the boat and overhanging limbs.
 float stillReach(vec2 p){
   return smoothstep(36.5,41.5,-p.x)*smoothstep(23.,36.,-p.y)*smoothstep(-81.,-71.,p.y);
 }
 vec3 forestAir(vec3 rgb,vec3 eye,vec3 point,float wood){
   vec3 ray=point-eye;
   float span=min(length(ray),33.);
   if(span<3.||aerial>.97)return rgb;
   ray=normalize(ray);
   float haze=0.;
   if(ray.y<.18&&eye.y<6.){
     vec2 gust=clock*vec2(.053,-.026);
     float taps=detail>.5?7.:4.;
     float stepSize=(span-3.)/taps;
     for(int i=0;i<7;i++){
       if(float(i)>=taps)break;
       float d=3.+stepSize*(float(i)+.61);
       vec3 u=eye+ray*d;
       vec2 a=noise2d(u.xz*vec2(.19,.37)+gust);
       vec2 b=noise2d(u.xz*vec2(.56,.75)+gust*1.57+a*.41+u.y*vec2(.92,1.06));
       float dens=.52+a.x+.55*b.x;
       float h=(u.y-.29-a.y*.49-b.y*.32)/(.28+.42*dens);
       haze+=max(0.,dens)*exp(-h*h)*smoothstep(4.,17.,d);
     }
     haze=1.-exp(-stepSize*haze*(.034+.019*night+.026*rain));
   }
   vec3 tint=mix(vec3(.54,.75,.75),vec3(.54,.35,.19),evening);
   tint=mix(tint,vec3(.063,.151,.217),smoothstep(.52,1.,night));
   vec2 slant=sunDir.xz/max(.33,sunDir.y);
   vec2 a=eye.xz-eye.y*slant,b=a+span*(ray.xz-ray.y*slant);
   float shaft=shaftsAt(a,b,vec2(-55.8,-58.2),span,.78)
      +shaftsAt(a,b,vec2(-54.25,-57.9),span,.28)*1.47
      +shaftsAt(a,b,vec2(-51.7,-57.6),span,.53);
   vec3 light=sunTint*vec3(1.,.9,.62)*shaft*.047*(1.-night)*(1.-rain);
   return mix(rgb,mix(rgb,tint,haze)+light,wood*(1.-aerial));
 }
 vec3 groveLight(vec3 rgb,vec3 eye,vec3 point){
   if(abs(hull.x)<14.&&hull.y< -19.&&hull.y> -45.&&aerial<.92){
     // Low sunlit drift where the distant shoulders of the channel meet.
     vec3 path=point-eye;
     float span=length(path);
     vec3 ray=path/max(span,.001);
     float reach=(1.-smoothstep(9.,14.,abs(hull.x)))*smoothstep(19.,25.,-hull.y)*smoothstep(-45.,-40.,hull.y);
     float haze=reach*smoothstep(7.5,21.,span)*(1.-aerial)*(1.-night*.75);
     haze*=1.-smoothstep(.015,.233,abs(ray.y+.017));
     rgb=mix(rgb,mist,haze*.21);
   }
   float wood=stillReach(hull.xy);
   if(wood>.001)rgb=forestAir(rgb,eye,point,wood);
   if(hull.x>=-17.||hull.y< -36.||aerial>.85)return rgb;
   vec3 ray=point-eye;
   float span=min(28.,length(ray));
   ray=normalize(ray);
   vec2 slant=sunDir.xz/max(.36,sunDir.y);
   vec2 a=eye.xz-eye.y*slant;
   vec2 b=a+span*(ray.xz-ray.y*slant);
   vec2 sway=vec2(.09,.06)*sin(.55*clock);
   float shafts=shaftsAt(a,b,vec2(-50.3,-19.3)+sway,span,.67)
      +shaftsAt(a,b,vec2(-43.5,-18.7)-sway,span,.46);
   if(detail>.5)shafts+=shaftsAt(a,b,vec2(-49.,-19.)-sway,span,.21)*1.8
      +shaftsAt(a,b,vec2(-51.9,-18.9)+sway,span,.28)*1.4
      +shaftsAt(a,b,vec2(-42.5,-18.3),span,.15)*1.7
      +shaftsAt(a,b,vec2(-36.,-10.3),span,.69)
      +shaftsAt(a,b,vec2(-30.4,-10.5)-sway,span,.38);
   float amount=smoothstep(17.,31.,-hull.x)*smoothstep(-36.,-26.,hull.y)*(1.-aerial)
       *(1.-.94*rain)*(1.-.91*night)*(.58+.7*max(0.,dot(ray,sunDir)));
   return rgb+vec3(1.,.88,.49)*sunTint*shafts*amount*.105;
 }
 // Fade offsets before the screen boundary, without smearing the outer
 // row of pixels across the water. The flat ray is the stable fallback.
 vec2 bounded(vec2 base,vec2 shift){
   vec2 room=mix(base,1.-base,step(vec2(0.),shift));
   vec2 limit=clamp((room-.002)/max(vec2(.0001),abs(shift)),0.,1.);
   return clamp(base+shift*min(limit.x,limit.y)*smoothstep(.002,.028,min(room.x,room.y)),.0001,.9999);
 }
 vec3 bedAt(vec2 uv){return world(uv,texture2D(zBuffer,uv).x);}
 bool submerged(vec3 pt,vec3 base,float level){
   return pt.y<level-.006&&abs(pt.y-base.y)<1.4;
 }
 // Both polarizations of the dielectric interface. The transmitted
 // cosine is already available from Snell's ray used for refraction.
 float waterReflectance(float air,float water){
   vec2 a=vec2(.75019*air,air),b=vec2(water,.75019*water);
   vec2 reflectance=(a-b)/(a+b);
   return .5*dot(reflectance,reflectance);
 }
 void main(){
   vec3 src=texture2D(photo,q).rgb;
   float depth=texture2D(zBuffer,q).x;
   vec3 ground=world(q,depth);
   vec3 dx=dFdx(ground),dy=dFdy(ground);
   if(ground.y>=0.||depth>.9999999){
     if(detail>.5&&depth<.9999999&&ground.y<10.){
       vec3 norm=normalize(cross(dx,dy));
       float span=clamp(.12/max(.001,length(dx)),4.,18.);
       src*=contact(ground,norm,span);
     }
     // A thin wet band at wood and stone contact points.
     float stain=1.-smoothstep(.0,.15,ground.y+.035*noise2d(ground.xz*5.).r);
     src*=1.-.32*stain;
     if(lightReady>.5){
       vec3 eye=world(q,0.);
       vec3 n=cross(dx,dy);
       n*=inversesqrt(max(dot(n,n),1.e-16));
       src=shoreLight(src,ground,eye,n,0.);
       gl_FragColor=vec4(litAir(src,eye,ground,0.),1.);return;
     }
     #ifdef LAKE_MORNING
     src=throughMist(src,world(q,0.),ground);
     #endif
     gl_FragColor=vec4(groveLight(src,world(q,0.),ground),1.);return;
   }
   vec3 origin=world(q,0.);
   vec3 v=normalize(origin-ground);
   vec3 w=origin-v*(origin.y/max(v.y,.001));
   w=eddyHit(w,v);
   float dist=length(w-origin);
   vec2 p=w.xz;
   float t=clock;
   vec2 waterDx=dFdx(p),waterDy=dFdy(p);
   float footprint=max(length(waterDx),length(waterDy));
   float inlet=smoothstep(18.,32.,-p.x)*smoothstep(-35.,-26.,p.y);
   float vortex=smoothstep(78.,93.,-p.y)*(1.-smoothstep(-4.,2.,p.x));
   float forest=stillReach(p)*(1.-vortex);
   float offshore=smoothstep(47.5,57.5,p.x)*max(smoothstep(26.,39.,-p.y),smoothstep(60.,69.,p.x));
   float shoal=smoothstep(19.,32.,p.x)*smoothstep(-38.,-29.,p.y)*(1.-offshore);
   float strait=(1.-smoothstep(9.,14.,abs(p.x)))*smoothstep(19.,25.,-p.y)*smoothstep(-45.,-40.,p.y);
   // The pattern follows the fast water to the south. Long filaments
   // compress into ridges as the flow narrows, then spread downstream.
   float breeze=smoothstep(.22,2.68,length(lakeWind));
   vec3 waves=rippleSlope(p,t,footprint,breeze);
   vec2 n=waves.xy;
   n*=1.-.36*inlet-.53*shoal-.32*strait;
   if(offshore>.001){
     // Long fetch across the cirque, with short capillary ripples
     // on the shoulders of the swells. The oar wakes come afterwards.
     vec2 swell=vec2(.79,-.613);
     float along=dot(p,swell);
     float crossWind=dot(p,vec2(-swell.y,swell.x));
     float roll=sin(2.42*along+.76*sin(.79*crossWind)+1.69*t);
     vec2 slope=swell*(roll*.013+.006*cos(7.93*along+.42*crossWind+t*3.2));
     n=mix(n,n*mix(.48,.31,night)+slope,offshore);
   }
   if(forest>.001){
     // Sheltered water. Small wind ripples damp out, while the real
     // oars, droplets, falling leaves and float still disturb the mirror.
     vec2 breath=vec2(.00064,.00148)*cos(2.16*p.x+.56*p.y-.62*t)
        +vec2(.0007,-.00125)*sin(p.x*.68+4.32*p.y+.91*t);
     n=mix(n,n*(.071+.24*rain)+breath,forest);
   }
   if(shoal>.0){
     vec2 swell=vec2(.61,-.793);
     float swellPhase=dot(p,swell)*5.83+sin(dot(p,swell.yx)*2.7)-t*2.06;
     n+=swell*.016*shoal*cos(swellPhase);
   }
   #ifdef LAKE_MORNING
   n*=1.-.14*weatherVeil-.34*vapour-.1*snowfall+.27*rain*weatherVeil;
   #endif
   // Fine wavelets break the vertical light columns into glimmers.
   // Allow the broad crests to glint from a distance, but taper the
   // millimetre-scale noise before it strobes when seen edge-on.
   float fineBands=1.-smoothstep(.01,.042,footprint);
   float midBands=1.-smoothstep(.026,.115,footprint);
   vec2 crest=noise2d(p*vec2(9.,69.)+vec2(t*.73,-2.9*t))*fineBands;
   vec2 phase=noise2d(p*vec2(2.4,15.)+t*.63)*midBands;
   float comb=.46*sin(85.*p.y+sin(p.x*6.+t*1.4)+phase.x*11.+t*4.1)*fineBands
             +.71*waves.z;
   float flicker=mix(.89,.075+3.9*smoothstep(.22,.81,comb+crest.x*1.55+phase.y*1.32),
                      .38*midBands+.62*fineBands);
   float froth=0.;
   vec2 fromBoat=p-hull.xy;
   float along=dot(fromBoat,hull.zw);
   float abeam=dot(fromBoat,vec2(-hull.w,hull.z));
   float shade=exp(-1.5*(along*along*.19+abeam*abeam*1.04));
   vec2 moored=(p-vec2(12.94,-2.34))*vec2(1.22,.54);
   shade+=exp(-dot(moored,moored));
   vec2 apron=max(vec2(0.),vec2(min(abs(p.x+4.),abs(p.x-11.)),abs(p.y+2.))-vec2(.8,2.85));
   shade+=.97*exp(-dot(apron,apron)*1.56);
   float wakeZ=-along*sign(velocity);
   float wakeEdge=abs(abeam)-.59-wakeZ*.34+noise2d(p*2.5+t*.32).x*.125;
   float wash=exp(-wakeEdge*wakeEdge*7.)*smoothstep(-1.,.7,wakeZ)*(1.-smoothstep(0.,7.,wakeZ))*min(1.,abs(velocity)*.42);
   vec2 wakeNormal=vec2(-hull.w,hull.z)*sign(abeam)+.34*sign(velocity)*hull.zw;
   float wakePhase=30.*wakeEdge-5.*t;
   n+=wash*wakeNormal*(.078*sin(wakePhase)+.026*sin(1.72*wakePhase+.93*t));
   froth+=wash*(.17+.38*noise2d(p*18.-hull.zw*t*.54).x)*(.55+.45*cos(wakeEdge*14.));
   float lip=0.;
   // The rocking hull pushes out weak, curved fronts even at rest. Keep
   // them local to the waterline so they die away into the travelling wake.
   if(abs(along)<3.9&&abs(abeam)<3.){
     vec2 radial=fromBoat-hull.zw*clamp(along,-.92,.68);
     float range=length(radial);
     float d=max(0.,range-.45+.056*along+.071*phase.y);
     float strength=exp(-1.12*d)*(.68+.32*sin(1.92*t-2.5*d+abeam))
                   *(1.-.65*min(1.,abs(velocity)));
     float u=16.*d-6.65*t+.7*along+.46*sin(5.6*d-2.4*t);
     float crestLine=.5+.5*cos(u);
     n+=radial/max(.03,range)*strength*(.051*sin(u)+.013*sin(1.88*u+along));
     lip+=strength*.153*pow(crestLine,5.)*(.75+.56*phase.x);
   }
   // Surface drift moves the rings only a few centimetres per second.
   // Keep the first splash pinned to the oar or float, even in a squall.
   vec2 driftRate=lakeWind*.021*(1.-.84*forest-.45*inlet);
   for(int i=0;i<16;i++){
     vec4 r=rings[i];float age=t-r.z;
     if(age<0.||age>=2.8||r.w<.0001)continue;
     vec2 delta=p-r.xy-driftRate*age;
     float d2=dot(delta,delta);
     if(d2>10.24)continue;
     float d=sqrt(d2);
     vec2 radial=delta/max(.015,d);
     // The radial bandwidth, not the longer dimension of the pixel,
     // limits visibility of each arc when looking across the water.
     float across=max(abs(dot(radial,waterDx)),abs(dot(radial,waterDy)));
     float resolved=1.-smoothstep(.035,.107,across);
     if(fieldsReady>.5){
       // Filter the radius explicitly so the age axis stays sharp.
       vec2 uv=(vec2(d/3.2,age/2.8)*511.+.5)/512.;
       vec3 packet=textureLod(impulse,uv,0.).rgb;
       vec2 wave=(packet.rg-128./255.)*1.613;
       float front=packet.b*(1.-smoothstep(.067,.21,across));
       n+=radial*r.w*(.209*wave.x*resolved+.034*front);
       lip+=r.w*(max(0.,wave.y)*.32*resolved+.085*front);
     }else{
       float a=d-age*.94;
       float e=exp(-a*a*16.)*max(0.,1.-age*.38)*r.w*resolved;
       n+=.131*delta/max(.1,d)*cos(a*46.)*e;
       froth+=e*.16*max(0.,sin(a*46.));
     }
   }
   if(rain>.001){
     vec4 drop=sprinkle(p,t);
     if(detail>.5)drop+=sprinkle(p*1.24+34.61,t*1.32)*.68;
     drop*=rain*(1.-smoothstep(.019,.21,footprint));
     n+=drop.xy;froth+=drop.z;
   }

   float fp=1.-aerial;
   // The lake mixes gradually with the cooler outflow in the narrows.
   float basin=(1.-vortex)*smoothstep(34.,48.,-p.y)*(1.-smoothstep(14.,19.,abs(p.x+20.)));
   vec4 rapids=vec4(0.);
   if(basin>.001){
     rapids=plungePool(p,t,footprint)*basin;
     n+=rapids.xy;
   }
   float ribbons=0.;
   if(strait>.001){
     vec4 straitFoam=straitWash(p,t,footprint)*strait;
     n+=straitFoam.xy;
     rapids.z=max(rapids.z,straitFoam.z);
     rapids.w+=straitFoam.w;
     vec2 track=vec2(p.x+.154*sin(.9*p.y+.6*sin(p.x)),p.y-1.65*t);
     vec2 jet=noise2d(track*vec2(3.14,.76));
     vec2 seam=noise2d(track*vec2(19.7,2.58)+.88*jet+vec2(0.,-.25*t));
     float wave=cos(9.25*track.y+4.3*sin(track.x*.78)+4.*jet.y);
     n+=strait*(vec2(.042,.029)*jet+vec2(.007,.015)*wave+.017*seam);
     ribbons=strait*smoothstep(.25,.75,jet.x+.58*seam.x)*(1.-smoothstep(.03,.13,footprint));
   }
   n*=mix(1.,.31,smoothstep(9.,55.,dist)*(1.-v.y));
   float abyss=(1.-vortex)*smoothstep(-6.,15.,p.x)*smoothstep(43.,50.,-p.y)*(1.-smoothstep(44.,52.,p.x));
   n*=1.-.29*abyss;
   float bowWave=0.;
   if(serpent.z>.001&&abyss>.001){
     vec2 ahead=p-serpent.xy;
     float fan=length(ahead*vec2(.47,1.))+.41*ahead.x-1.37;
     float current=exp(-.046*dot(ahead,ahead))*serpent.z;
     float breakUp=sin(9.*fan+.85*phase.x)+.48*sin(17.*fan+crest.y*2.);
     bowWave=exp(-1.15*fan*fan)*current;
     n+=vec2(.21,sign(ahead.y))*bowWave*.063*breakUp;
     bowWave*=smoothstep(.46,1.29,breakUp);
   }
   vec4 eddyWave=vec4(0.);
   float radius=length(p+vec2(24.,107.));
   if(vortex>.001&&radius<11.){
     eddyWave=eddyFlow(p,t,footprint);
     n=n*.75+eddyWave.xy*vortex;
   }
   vec3 normal=normalize(vec3(n.x,1.,n.y));
   vec4 clip=toMirror*vec4(w,1.);
   vec2 mirUV=clip.xy/clip.w*.5+.5;
   // Relative to a flat mirror, the reflection moves by the angular
   // difference between two rays. Project through the actual (possibly
   // orthographic) mirror camera, including the roll of the boat.
   float fade=smoothstep(0.,.16,max(0.,w.y-ground.y));
   vec3 incident=vec3(-v.x,v.y,-v.z);
   vec3 tilt=reflect(-v,normal)-incident;
   vec4 shift=toMirror*vec4(tilt,0.);
   vec2 offset=(shift.xy-clip.xy/clip.w*shift.w)*(.5/clip.w);
   offset*=min(6.4,dist*.365)*fade;
   offset/=1.+8.*length(offset);
   vec2 uv=bounded(mirUV,offset);
   vec3 bounce=texture2D(reflection,uv).rgb;
   if(detail>.5){
     // A moving reflected outline stretches where adjacent facets turn
     // through different angles. Filter along that stretch, not across
     // the whole image. Two taps suffice, including at the fishing angle.
     vec2 du=dFdx(offset),dv=dFdy(offset);
     vec2 stretch=dot(du,du)>dot(dv,dv)?du:dv;
     vec2 span=.24*stretch+.031*offset;
     span*=min(1.,3.5/max(.01,length(span/max(pixel,vec2(1.e-6)))));
     vec3 b1=texture2D(reflection,uv+span).rgb;
     vec3 b2=texture2D(reflection,uv-span).rgb;
     bounce=.58*bounce+.21*(b1+b2);
   }
   float ndv=clamp(dot(v,normal),0.,1.);
   vec3 ray=refract(-v,normal,.75019);
   vec3 flatRay=refract(-v,vec3(0.,1.,0.),.75019);
   float fresnel=.018+.964*waterReflectance(ndv,-dot(normal,ray));
   float sheen=(.056+.76*max(0.,v.y-ndv))*aerial*fade;
   fresnel+=sheen;
   // Keep the thin paths from lamps, sunset and moonlight visible across
   // the dark water. Limit the lift to bright grazing reflections.
   float shine=max(0.,bounce.r-bounce.b*1.6);
   float luminous=smoothstep(.045,.26,max(bounce.r,bounce.b));
   float lightPath=.24*luminous*(night+evening)*(1.-ndv)*(1.-ndv);
   bounce*=1.+min(2.,shine*1.2)*(.7*night+.36*evening)+lightPath;
   // Snell's law for air -> water. Retain the art-directed positions of
   // fish and floats under a flat surface, refract the wave perturbation.
   float thickness=max(.0,w.y-ground.y);
   float strength=mix(1.36,.78,max(strait,vortex))*(1.-.44*abyss);
   // Compare both rays at the same depth. Comparing equal-length rays
   // instead would push submerged details off their plane as waves pass.
   vec2 deflection=ray.xz/max(.55,-ray.y)-flatRay.xz/max(.55,-flatRay.y);
   vec2 travel=deflection*min(3.4,thickness)*strength;
   vec4 hit=toScreen*vec4(ground+vec3(travel.x,0.,travel.y),1.);
   vec2 bend=hit.xy/max(.001,hit.w)*.5+.5-q;
   // Keep the fine silhouettes of the sandbar shoal connected to their fins.
   bend*=1.-.49*shoal;
   bend*=fade/(1.+44.*length(bend));
   vec2 refrUV=bounded(q,bend);
   vec3 sw=bedAt(refrUV);
   // A screen-space ray can meet the gunwale or pier. Shorten the step
   // before falling back. Never interpolate the underwater material tag.
   if(!submerged(sw,ground,w.y)){
     if(detail>.5){
       refrUV=mix(q,refrUV,.32);
       sw=bedAt(refrUV);
     }
     if(!submerged(sw,ground,w.y)){refrUV=q;sw=ground;}
   }
   vec4 substrate=texture2D(photo,refrUV);
   vec3 bed=substrate.rgb;
   float h=length(sw-w);
   // A ray entering water bends down, limiting the optical path even
   // at a low viewing angle. Retain extra attenuation in deep water.
   float depthBelow=max(0.,w.y-sw.y);
   float optical=mix(h,min(h,depthBelow/max(.6,-ray.y)),.71);
   // Daylight penetrates the clear margin. As the bed falls away, blue
   // and green outlast the red of wood and stones below the surface.
   float margin=(1.-smoothstep(.17,2.46,depthBelow))*(1.-.81*rain);
   vec3 trans=exp(-optical*(vec3(1.03,.43,.36)-margin*vec3(.16,.062,.042)));
   float dark=smoothstep(.26,1.,night);
   vec3 deep=mix(vec3(.003,.21,.179),vec3(.002,.057,.137),smoothstep(.3,3.3,-sw.y));
   vec3 jade=mix(vec3(.014,.343,.237),vec3(.002,.105,.144),smoothstep(.23,3.3,-sw.y));
   deep=mix(deep,jade,basin)+vec3(.038,.35,.27)*rapids.w;
   deep*=waterTint*vec3(1.-night*.65,1.-dark*.9-evening*.51,1.-dark*.61-evening*.25)*(1.-rain*.36);
   // Back-project a submerged point to where sunlight crossed the surface.
   // At sunset the refracted angle is bounded by the critical angle.
   vec3 sunRay=refract(-sunDir,vec3(0.,1.,0.),.75019);
   float caustic=rays(sw.xz-sunRay.xz*(depthBelow/max(.6,-sunRay.y)),t,depthBelow);
   vec3 bedNormal=cross(dx,dy);
   float exposure=abs(dot(sunRay,bedNormal))*inversesqrt(max(1.e-16,dot(bedNormal,bedNormal)));
   caustic*=mix(.28,1.,smoothstep(.05,.64,exposure));
   float causticLight=(1.-rain*.84-.62*overcast)*(1.-night*.78)*(1.-min(1.,shade)*.79);
   causticLight*=.91+.18*breeze;
   bed*=vec3(.85,1.,.89)*(1.+caustic*causticLight*1.9);
   vec3 lake=mix(deep,bed,trans)*(1.-min(1.,shade)*.66);
   lake+=vec3(.134,.21,.101)*exp(-.65*h)*caustic*causticLight;
   float fringe=1.-smoothstep(.03,.17,-ground.y);
   lake+=fringe*.04*(1.-dark*.92);
   vec3 c=mix(lake,bounce,clamp(fresnel,0.,.97));
   if(strait>.001){
     float fry=1.-smoothstep(.32,.92,substrate.a);
     float clarity=min(h,-sw.y*2.15);
     vec3 river=mix(vec3(.019,.342,.307),vec3(.001,.112,.196),smoothstep(.18,1.64,-sw.y));
     river=(river+rapids.w*vec3(.13,.42,.36))*waterTint*
       vec3(1.-.5*night,1.-.91*dark-.43*evening,1.-.65*dark-.36*evening)*(1.-rain*.47);
     vec3 rock=substrate.rgb*vec3(.81,1.,.97)*(1.+caustic*causticLight*1.3);
     vec3 run=mix(river,rock,exp(-clarity*vec3(1.27,.73,.62)));
     run+=river*(.15*causticLight*caustic+.29*ribbons);
     vec3 scales=substrate.rgb*vec3(.94,1.04,1.05)*(1.-.46*evening-.19*dark);
     run=mix(run,scales*(1.+caustic*causticLight*.42)+river*.043,
         fry*(.72-.34*smoothstep(.21,.63,-sw.y)));
     run*=1.-.52*min(1.,shade);
     float glass=.036+.92*pow(1.-ndv,5.1);
     run=mix(run,bounce,glass*(1.-.52*fry));
     run+=vec3(.21,.36,.4)*ribbons*ribbons*(1.-dark*.93)*(1.-evening*.44);
     c=mix(c,run,strait);
   }
   if(forest>.001){
     // The trunk marks its submerged fragments in alpha in the opaque
     // pass. Keep their real shadows and bark beneath the moving mirror.
     float timber=1.-smoothstep(.49,.93,substrate.a);
     float penumbra=clamp(shade,0.,1.);
     float depthFade=smoothstep(.09,2.85,-sw.y);
     vec3 tea=mix(vec3(.021,.165,.123),vec3(.002,.045,.048),depthFade);
     tea*=waterTint*vec3(1.-night*.81,1.-dark*.9-.51*evening,1.-dark*.64-.36*evening)*(1.-.41*rain);
     float path=min(h,-sw.y*2.23);
     vec3 absorb=exp(-path*vec3(.99,.56,.42));
     vec3 bark=substrate.rgb*vec3(.88,.91,.83)*(1.+caustic*causticLight*.61);
     vec3 pool=mix(tea,bark,absorb);
     pool+=vec3(.018,.079,.071)*caustic*causticLight*exp(-.82*path);
     pool*=1.-.62*penumbra;
     float mirror=.057+sheen+.877*pow(1.-ndv,2.66);
     // As the view grazes the surface, even the shallowest wood gives
     // way to the canopy reflection. The submerged bough appears on approach.
     mirror*=1.-timber*.72*smoothstep(.067,.211,ndv);
     vec3 glass=mix(pool,bounce*vec3(.83,.94,.91),mirror);
     c=mix(c,glass,forest);
   }
   if(shoal>.001){
     // Clear, green scattering water above crushed shell sand. A shorter
     // optical path keeps ripple marks legible at the grazing fishing angle.
     float path=min(7.,mix(h,min(h,-sw.y*1.58),.92))*(1.+.19*aerial);
     float bars=sin(.53*sw.x+.7*sw.z+.83*sin(.5*sw.z))+.67*cos(.36*sw.z-.27*sw.x);
     float depthBand=smoothstep(.06,1.64,-sw.y+.18*bars+.044*sin(1.65*p.x-p.y+.46*phase.x));
     path*=1.+.16*bars;
     float school=1.-smoothstep(.32,.93,substrate.a);
     vec3 dye=mix(vec3(.012,.54,.381),vec3(.002,.226,.186),depthBand);
     dye*=waterTint*vec3(1.-.67*night,1.-.91*dark-.42*evening,1.-.63*dark-.31*evening)*(1.-.43*rain);
     vec3 clear=exp(-path*vec3(1.59,.78,.79));
     vec3 lightBed=substrate.rgb*vec3(.81,.96,.89)*(1.+caustic*causticLight*1.05);
     vec3 lagoon=mix(dye,lightBed,clear);
     lagoon+=vec3(.146,.264,.146)*caustic*causticLight*(1.07-.44*depthBand);
     lagoon=mix(lagoon,substrate.rgb*vec3(.89,1.06,1.08)*(.99+.43*caustic*causticLight)
       +dye*.052,school*(.77-.35*smoothstep(.14,.46,-sw.y)));
     lagoon*=1.-min(1.,shade)*.6;
     float glass=.028+.68*sheen+pow(1.-ndv,5.6)*.92;
     vec3 coast=mix(lagoon,bounce,glass*(1.-.43*school));
     // Curls of shallow white water run parallel to the sand contour.
     float breaker=-ground.y+.023*sin(p.x*1.32+p.y+.9*t)+.012*phase.y;
     float band=.039+.022*sin(t*1.64+sin(p.y*.86+p.x*.43))+.007*crest.x;
     float lace=(1.-smoothstep(.002,.021,abs(breaker-band)))*(.57+.78*phase.x);
     coast+=vec3(.77,.99,.98)*lace*causticLight*(1.-school)*fade*3.;
     c=mix(c,coast,shoal);
   }
   if(inlet>.001){
     // Leaf gaps and the broader patches of light share world coordinates
     // in both cameras. Highlights respond to the instantaneous wave slope.
     vec2 shadeUV=p+vec2(.096*sin(p.y*.81+t*.59),.047*sin(1.24*p.x+t*.47));
     vec2 gaps=noise2d(shadeUV*.67);
     vec2 leaves=noise2d(shadeUV*3.7+gaps*.5+n*1.45);
     float dapple=smoothstep(.055,.34,gaps.x+.57*leaves.y+.24*phase.x);
     float canopy=smoothstep(-.12,.34,gaps.y+.49*gaps.x);
     float day=(1.-rain*.94-.7*overcast)*(1.-dark*.94);
     float shineLeaf=pow(smoothstep(.28,.73,crest.x+.66*leaves.x+.29*phase.y),3.);
     vec3 pool=c*mix(vec3(.56,.76,.68),vec3(1.21,1.09,.94),canopy*day);
     pool+=vec3(.18,.24,.063)*dapple*day*(.35+.82*canopy+.84*caustic);
     pool+=vec3(2.9,2.64,1.38)*shineLeaf*dapple*day;
     pool+=vec3(.01,.075,.036)*canopy*day;
     c=mix(c,pool,inlet*fade*(1.-min(1.,shade)));
   }
   if(offshore>.001){
     // Beer-Lambert absorption at the shelf, blue scattering in clear
     // deep water. Reconstruct from the depth of the actual submerged
     // geometry so a passing trout interrupts the mountain reflection.
     vec2 leeward=p*.118+vec2(-.158,.062)*t;
     vec2 cloud=noise2d(leeward);
     vec2 broken=noise2d(2.81*leeward+cloud*.42);
     float shadow=smoothstep(-.16,.26,cloud.x+.47*broken.y+.12*cloud.y);
     float path=min(h,max(.01,-sw.y*2.28));
     float shelf=smoothstep(.04,3.73,-sw.y);
     float deepBlue=smoothstep(3.,12.1,-sw.y+.68*cloud.x);
     vec3 cobalt=mix(vec3(.012,.35,.406),vec3(.002,.095,.427),shelf);
     cobalt=mix(cobalt,vec3(.0018,.039,.234),deepBlue);
     cobalt*=waterTint*vec3(1.-.69*night,1.-.86*dark-.41*evening,1.-.78*dark-.52*evening)*(1.-.51*rain);
     cobalt*=1.-.37*shadow*(1.-night);
     vec3 beneath=substrate.rgb*vec3(.88,1.02,1.1)*(1.+1.12*caustic*causticLight);
     float trout=(1.-smoothstep(.28,.91,substrate.a))*(1.-smoothstep(.5,3.,-sw.y));
     vec3 azure=mix(cobalt,beneath,exp(-path*vec3(1.04,.52,.32)));
     azure=mix(azure,beneath*.82+cobalt*.18,trout*.68);
     azure*=1.-.6*min(1.,shade);
     float mirror=.044+.91*pow(1.-ndv,4.38);
     mirror*=1.-.19*shadow*(1.-night);
     vec3 reflected=bounce*vec3(.59,.787,1.01);
     float openShade=smoothstep(3.1,13.2,dist)*(1.-smoothstep(15.,32.,dist));
     reflected*=1.-.17*shadow*openShade*(1.-night);
     vec3 openLake=mix(azure,reflected,mirror*(1.-trout*.68));
     // A broken path of sky glints on the windward side of each crest.
     float beam=dot(normal.xz,vec2(.79,-.613))+.012*phase.x;
     float glitter=smoothstep(.036,.064,beam+.012*comb);
     openLake+=vec3(.54,.89,1.)*glitter*(.34+.45*max(crest.x,0.))*
       (1.-shadow*.8)*(1.-min(1.,shade))*(1.-night)*(1.-rain-.74*overcast)*(1.-aerial*.84);
     // Horizontal shards of sunset or moonlight along the swell.
     vec2 ray=normalize(sunDir.xz);
     float streak=dot(v.xz,vec2(-ray.y,ray.x))+.048*phase.y;
     float trail=exp(-streak*streak*107.)*max(0.,-dot(v.xz,ray));
     float fleck=smoothstep(.17,.7,.57*comb+phase.x+.65*crest.y+7.*dot(n,ray));
     openLake+=sunTint*(night+.36*evening)*trail*(.09+2.37*fleck)*(1.-rain-.78*overcast)*fade;
     c=mix(c,openLake,offshore);
   }
   if(abyss>.001){
     // The violet depths remain translucent along the fallen stone ledges.
     // The creature writes its own coverage to the alpha of the colour pass;
     // the fish, keel, rocks, rod and float keep the same depth test.
     float animal=(1.-smoothstep(.045,.94,substrate.a))*(1.-smoothstep(2.1,5.,-sw.y));
     float swell=sin(1.6*p.x+1.12*p.y+.55*t+2.*sin(p.y*.89+.23*t));
     vec3 ink=mix(vec3(.007,.097,.183),vec3(.008,.019,.072),smoothstep(.4,4.,-sw.y));
     vec2 trace=(p-serpent.xy+vec2(1.8,.3))*vec2(.17,.33);
     float halo=exp(-dot(trace,trace))*serpent.z;
     float seep=exp(-.018*pow(length(p-vec2(24.,-67.)),2.));
     ink+=vec3(.003,.065,.118)*(.44+.16*swell)*seep;
     ink*=1.-.46*dark;
     ink+=vec3(.006,.125,.225)*halo*(.8+.16*swell);
     vec3 blue=mix(ink,bed*vec3(.39,.88,1.04),exp(-h*vec3(.96,.57,.35)));
     blue*=1.-.55*min(1.,shade);
     blue=mix(blue,bounce,clamp(.077+fresnel*.78,0.,.84));
     vec3 silhouette=substrate.rgb*.79+vec3(.001,.003,.011)+min(vec3(.18),bounce)*.041;
     blue=mix(blue,silhouette,animal*(.932+.025*swell));
     blue+=vec3(.016,.19,.27)*bowWave*(.47+.45*crest.x);
     // Broken shafts of light reflected by the central jewel and runes.
     float runes=1.14*glint(w,v,normal,vec3(24.,4.,-79.5),1.5)
       +.46*glint(w,v,normal,vec3(13.,3.,-76.),.8)+.46*glint(w,v,normal,vec3(35.,3.,-76.),.8);
     blue+=vec3(.026,.71,1.)*runes*fp*flicker*fade*(1.-animal*.88);
     c=mix(c,blue,abyss);
   }
   if(vortex>.001){
     float whirl=1.-smoothstep(7.,11.,radius);
     float eye=smoothstep(.26,3.15,radius);
     float hole=1.-smoothstep(1.25,4.6,radius);
     vec3 teal=mix(vec3(.012,.285,.283),vec3(.003,.085,.167),smoothstep(.23,5.75,-sw.y));
     teal=mix(teal,vec3(.002,.017,.053),hole);
     vec3 light=waterTint*vec3(1.-.72*night,1.-.88*dark-.46*evening,1.-.74*dark-.41*evening)*(1.-rain*.43);
     vec3 depths=mix(teal*light,bed*vec3(.75,1.,1.04),exp(-1.12*h));
     depths+=vec3(.024,.26,.29)*eddyWave.w*(.48+.52*eye)*light;
     depths*=1.-.65*min(1.,shade);
     float reflectivity=clamp(.052+.84*fresnel,0.,.88)*(1.-.39*whirl)*(1.-.85*hole);
     vec3 current=mix(depths,bounce*vec3(.85,.99,1.),reflectivity);
     float giant=(1.-smoothstep(.06,.79,substrate.a))*(1.-smoothstep(1.55,4.1,-sw.y));
     // The back passes under the foam. The gold scutes fade first as
     // the animal descends, with a much cooler wash over the belly.
     vec3 scales=substrate.rgb*(.88+.68*caustic*causticLight);
     scales*=exp(-vec3(.51,.18,.071)*max(0.,-sw.y-.19));
     float clearView=.83-.18*smoothstep(.33,1.55,-sw.y)-.13*eddyWave.w;
     current=mix(current,scales+vec3(.0,.018,.028),giant*clearView);
     float breakUp=mix(.11,1.,eye)*(1.-.48*giant);
     rapids.z=max(rapids.z,vortex*eddyWave.z*breakUp);
     c=mix(c,current,vortex);
   }
   // The near-surface fish have their own material tag. Keep the wave
   // distortion and a veil of reflected sky over the scales in every biome.
   float resident=1.-smoothstep(.004,.013,abs(substrate.a-.19));
   vec3 iridescence=substrate.rgb*vec3(.94,.97,1.)*(.88+.35*caustic*causticLight);
   vec3 veil=mix(vec3(.002,.017,.022),bounce,.085+.19*fresnel);
   // Keep the surface ripple and reflection. Only the colour beneath the
   // interface loses warmth and contrast as a school dives away from a wake.
   vec3 dyeLoss=exp(-vec3(.99,.44,.27)*max(.0,depthBelow-.16));
   vec3 swimming=mix(deep,iridescence*.85,dyeLoss)+veil;
   c=mix(c,swimming,resident*(.91-.27*fresnel));
   // The light path remains aligned with each real fixture as we turn.
   if(night>.03&&fp>.01){
     float lit=glint(w,v,normal,vec3(-5.9,2.3,2.4),1.52)*1.48;
     lit+=glint(w,v,normal,vec3(11.,2.4,3.7),1.31);
     lit+=glint(w,v,normal,bankGlow.xyz,.41)*bankGlow.w;
     lit+=.84*glint(w,v,normal,vec3(-3.05,1.37,-4.85),.15);
     lit+=.72*glint(w,v,normal,vec3(10.05,1.37,-4.85),.15);
     c+=vec3(1.,.285,.034)*lit*night*fp*1.39*(1.-resident*.83)*fade*flicker*(1.-min(1.,shade));
   }
   vec3 halfDir=normalize(v+sunDir);
   vec3 error=normal-halfDir;
   float err=dot(error,error);
   // Spread an unresolved sun disc into a softer lobe at equal energy.
   // On nearby water retain individual sparkles on the capillary slopes.
   float focus=1./(1.+(1.-fineBands)*(.79+.91*breeze)+.56*rain);
   float spec=exp(-err*1420.*focus)*(4.1*focus)+exp(-err*133.)*.12;
   // Windward facets catch sky light when seen from above. Attenuate
   // unresolved bands in the distance and keep dark pools sheltered.
   float facets=smoothstep(.037,.086,dot(normal.xz,normalize(sunDir.xz))+.018*crest.y);
   float glimmer=facets*facets*max(0.,.57+comb+phase.y);
   c+=vec3(.55,.81,.92)*glimmer*fade*(.35+.49*aerial)*(1.-night*.85)
        *(1.-rain-.71*overcast)*(1.-.92*forest)*(1.-.84*abyss)*(1.-min(1.,shade))
        *(1.-smoothstep(.026,.094,footprint));
   #ifdef LAKE_MORNING
   if(weatherVeil>.001){
     float streak=dot(v.xz,normalize(vec2(sunDir.z,-sunDir.x)));
     float glitter=exp(-streak*streak*136.-abs(v.y-sunDir.y)*5.3)*smoothstep(.21,.94,phase.x+comb+crest.x);
     spec=(spec+.72*glitter*weatherVeil)*(1.-.82*snowfall)*(1.-.44*vapour);
   }
   #endif
   c+=sunTint*spec*(1.-.82*resident)*(1.-.71*forest-.31*strait)*(1.-shoal*(.37+.6*aerial))*(.16+.84*flicker)*(1.-rain*.998-.82*overcast)*(1.-min(1.,shade))*(1.-aerial*.82);
   c+=mix(vec3(.7,.95,1.),sunTint,.44)*lip*(.69+.83*flicker)*(1.-.43*night);
   c+=vec3(.65,.91,1.)*max(0.,froth)*(1.-night*.43);
   vec3 whitewater=mix(vec3(.77,1.08,1.14),vec3(.11,.235,.39),night);
   whitewater*=mix(vec3(1.),sunTint,.42)*(1.-.51*rain)*(1.-min(1.,shade)*.52);
   c=mix(c,whitewater,rapids.z*fade);
   if(campGlint.w>0.&&dist<10.){
     float facets=glint(w,v,normal,campGlint.xyz,.33);
     float pool=glint(w,v,normal,campGlint.xyz,1.16);
     float reach=(1.-smoothstep(5.5,10.,dist))*(.12+.88*night+.34*evening);
     c+=vec3(1.,.32,.056)*reach*campGlint.w*(.54*facets+.062*pool);
   }
   c=mix(c,mist,1.-exp(-dist*dist*fogAmount*fogAmount*.42));
   if(lightReady>.5){
     c=shoreLight(c,w,origin,normal,1.);
     gl_FragColor=vec4(litAir(c,origin,w,1.),1.);return;
   }
   #ifdef LAKE_MORNING
   c=throughMist(c,origin,w);
   #endif
   gl_FragColor=vec4(groveLight(c,origin,w),1.);
 }
`;
