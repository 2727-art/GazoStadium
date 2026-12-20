'use strict';
// Directional procedural sky shared by the direct and mirrored cameras.
window.lakeAtmosphere=`
 varying vec3 dir;
 uniform sampler2D grain,airLut;
 uniform float dawnLight,lightReady;
 uniform float night,clock,rain,evening,detail,sanctum,overcast;
 uniform vec3 upper,horizon,cloud,sunDir,sunTint;
 #ifdef LAKE_MORNING
 uniform float vapour,snowfall;
 #endif
 float field(vec2 p){
   vec2 i=floor(p),f=fract(p);
   f=f*f*(3.-2.*f);
   return texture2D(grain,(i+f+.5)/256.).r;
 }
 float clouds(vec2 p){
   float n=0.,amp=.5;
   for(int i=0;i<7;i++){
     n+=amp*field(p);p=mat2(1.62,1.36,-1.36,1.62)*p+17.;amp*=.535;
   }
   return n;
 }
 float starlight(vec2 p,float threshold){
   vec4 r=texture2D(grain,(floor(p)+.5)/256.);
   vec2 st=abs(fract(p)-.2-.6*r.xy);
   float w=.052+min(.12,fwidth(p.x)*.25);
   float lum=exp(-dot(st,st)/(w*w));
   float ray=max(0.,1.-max(st.x,st.y)*2.9)*exp(-min(st.x,st.y)*96.);
   return step(threshold,r.b)*(lum+ray*step(.92,r.a))*(.25+2.5*pow(r.a,7.))*(.87+.13*sin(clock*1.8+44.*r.y));
 }
 void main(){
   vec3 d=normalize(dir);float y=max(.0,d.y);
   float nightMix=smoothstep(.53,.98,night);
   float altitude=1.-exp(-y*mix(4.6,5.9,nightMix));
   vec3 c=mix(horizon,upper,altitude);
   vec2 direction=d.xz/(y+.15);
   float arc=length(sunDir-d),arcDist=1.-clamp(arc,0.,1.);
   float lit=arcDist*arcDist;
   float dawn=dawnLight*(1.-nightMix);
   float lowSun=max(dawn,evening)*(1.-nightMix);
   float cover=rain+.86*overcast;
   float haze=0.;
   #ifdef LAKE_MORNING
   cover=min(1.,cover+snowfall);
   haze=vapour;
   #endif
   float dry=1.-cover;
   float clearAir=dry*(1.-.72*haze);
   // RGB transmission depends on both the sightline and the altitude
   // of the key light. The same sightline in the mirror sees the same sky.
   vec3 trans=texture2D(airLut,clamp(vec2(y,sunDir.y),0.,1.)).rgb;
   float path=lightReady*(1.-dot(trans,vec3(.23,.54,.23)));
   float warm=lightReady*max(0.,trans.r-trans.b);
   float toward=smoothstep(-.36,.84,dot(d.xz,sunDir.xz));
   vec3 rose=mix(vec3(.49,.23,.37),vec3(1.26,.62,.27),toward);
   vec3 edge=mix(vec3(.72,.44,.55),vec3(1.27,.78,.38),toward);
   vec3 air=mix(horizon*vec3(1.06,1.,.98),mix(rose,edge,dawn),lowSun);
   float scatter=(.35*path+.52*warm)*clearAir*(1.-nightMix);
   c=mix(c,air,scatter);
   c+=vec3(1.,.47,.17)*lit*clearAir*(.22*warm+.13*path)*(1.-nightMix);
   // Layered high cloud. The offset density samples shade the sunward edge.
   vec2 p=direction*3.67+vec2(.015*clock,-.009*clock);
   vec2 warp=texture2D(grain,(p*.52+.03*clock)/256.).rg;
   p+=.48*warp;
   float n=clouds(p);
   float shelf=clouds(p*1.032+sunDir.xz*.26);
   float density=smoothstep(.495,.73,n+.10*cover+.036*evening);
   float cloudLayer=density*smoothstep(.022,.17,y)*(1.-.41*nightMix);
   // Higher, wind-sheared filaments travel more slowly than the cumulus.
   // The denser layer below naturally obscures them in wet weather.
   if(detail>.5){
     vec2 wisps=vec2(direction.x*.81+direction.y*.44,direction.y*5.3)
                +vec2(-.008,.015)*clock+warp*.74;
     float ice=smoothstep(.62,.93,.68*field(wisps)+.32*field(wisps*2.77));
     c=mix(c,cloud,ice*.15*smoothstep(.085,.42,y)*clearAir*(1.-nightMix));
   }
   float rim=clamp((n-shelf)*3.3+.49,0.,1.);
   vec3 top=cloud*(.59+.77*rim+.25*(n-.45));
   vec3 veil=mix(top,vec3(.17,.081,.156)+vec3(1.,.395,.14)*lit*.61,evening*dry*.87);
   vec3 glow=mix(top+cloud*.37,vec3(1.48,.49,.155)+lit*vec3(1.58,.56,.26),evening*dry);
   vec3 billow=mix(veil,glow,clamp((1.-density)*(.67+rim*.93),0.,1.));
   float rimLight=rim*(1.-density)*clearAir*(.12+.76*lit);
   billow+=sunTint*rimLight*(.54+.94*lowSun)*(1.-nightMix);
   // A cool shaded underside and a peach-coloured rim in the morning.
   billow=mix(billow,billow*vec3(.88,.82,.89)+vec3(.42,.21,.071)*rim,
              dawn*clearAir*(.45+.55*toward));
   if(nightMix>.001){
     vec2 uv=d.xz/(y+1.);
     float belt=dot(d,normalize(vec3(.62,.55,-.25)));
     float warpBand=.23*(field(uv*16.)-.5);
     float milky=exp(-pow(abs(belt+warpBand)*6.,2.))*nightMix;
     float nebula=clouds(uv*36.)-.48;
     float stars=starlight(uv*138.,.972)+starlight(uv*314.,.984);
     if(detail>.5)stars+=milky*starlight(uv*422.,.879);
     c+=clearAir*nightMix*(vec3(.31,.49,.98)*milky*max(.0,nebula)*.52+vec3(.68,.85,1.)*stars);
     billow=mix(billow,cloud*(.54+.9*rim+1.4*lit),nightMix);
   }
   float gold=evening*clearAir;
   c+=gold*(vec3(.92,.20,.044)*(.18+lit)*exp(-max(0.,y-.17)*3.5));
   // Vary the thickness of the rain deck, retaining a softer horizon
   // and a diffuse patch of light where the sun sits behind the clouds.
   float bank=smoothstep(.22,.9,.57*n+.43*shelf);
   vec3 bankLight=mix(horizon,cloud,smoothstep(.01,.29,y));
   bankLight*=mix(1.15,.56,bank)+.23*rim+.31*lit;
   billow=mix(billow,bankLight,cover*.82);
   cloudLayer=mix(cloudLayer,.68+.32*density,cover*.92);
   #ifdef LAKE_MORNING
   billow=mix(billow,cloud*(.74+.34*rim),.55*snowfall);
   #endif
   c=mix(c,billow,cloudLayer);
   c=mix(c,mix(horizon,cloud,.43),haze*.69*exp(-2.8*y));
   float feather=max(.00125,fwidth(arc)*.62);
   float disk=1.-smoothstep(.03325-feather,.03325+feather,arc);
   float dayHalo=(.52*exp(-4.3*arc)+1.43*exp(-15.*arc)+4.62*exp(-48.*arc)+disk*4.);
   vec3 light=sunTint*dayHalo;
   if(nightMix>.001){
     vec3 right=normalize(cross(vec3(0.,1.,0.),sunDir));
     vec2 u=vec2(dot(d,right),dot(d,cross(sunDir,right)))/.033;
     float terminator=smoothstep(.927,.976,length(u-vec2(.20,.22)));
     float m=.82+.24*field(u*4.)+.13*field(u*14.);
     vec3 lunar=vec3(.043,.071,.153)*m+vec3(2.,2.42,3.)*terminator;
     vec3 skyGlow=sunTint*(exp(-9.*arc)*.21+.43*exp(-31.*arc));
     c*=1.-disk*nightMix*.93*dry;
     light=mix(light,skyGlow+lunar*disk,nightMix);
   }
   // Fog and snow use the same shader variant at every hour. Keep the
   // extra dawn halo tied to dawn, leaving a diffused moon on misty nights.
   light+=sunTint*dawn*(.68+1.06*haze)*exp(-7.2*arc);
   light=mix(light,sunTint*exp(-6.*arc)*mix(.83,.13,nightMix),.66*haze);
   c+=light*dry*(1.-cloudLayer*.59);
   // Bright ice-blue curtains high behind the sanctuary, drifting with
   // the sky. Use the reflected ray as well so the colours meet the lake.
   if(sanctum>.002){
     vec2 az=d.xz/(.6+y);
     float fold=.34+.095*sin(az.x*4.1+1.5*az.y+clock*.074)+.045*cos(az.x*10.5+clock*.14);
     float h=y-fold;
     float silk=exp(-abs(h)*8.6)*smoothstep(-.061,.016,h);
     float thread=field(vec2(az.x*102.-h*2.3,az.y*2.1+clock*.09));
     vec3 glow=mix(vec3(.031,.37,.44),vec3(.31,.067,.47),smoothstep(-.05,.16,h));
     float bloom=starlight(d.xz/(1.+y)*171.,.978)+starlight(az*92.,.985);
     float twilight=(.37+.62*nightMix)*sanctum*clearAir;
     c+=twilight*(silk*glow*(.42+.73*thread)+bloom*vec3(.55,.79,1.1)*smoothstep(.1,.29,y));
   }
   gl_FragColor=vec4(c,1.);
 }
`;
