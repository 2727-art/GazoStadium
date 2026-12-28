// GLSL ES 3.00 for the 2.5D cavern. Colours are linear HDR until the final
// pass. The alpha channel of the scene target carries the view distance.
import {DEEP,DEPTH,FINE,LAMPS,MARGIN,WIDE} from './land.mjs?v=quest-cavern-1';

const head='precision highp float;precision highp sampler2D;\n';
const world=`
uniform float uFlip,uTime,uLevel;
out vec3 vP,vN;out float vDepth;
void place(vec4 w,vec3 n){
  vP=w.xyz;if(uFlip<0.)vP.y=2.*uLevel-vP.y;vN=n;vN.y*=uFlip;
  vec4 v=viewMatrix*w;vDepth=-v.z;gl_Position=projectionMatrix*v;
}`;

const light=head+`
#define LAMPS ${LAMPS}
uniform float uFlip,uTime,uLevel;
uniform vec4 uLamp[LAMPS];uniform vec3 uLampColour[LAMPS];
uniform vec4 uShaft[2];
uniform sampler2D uVisA,uVisB,uZones,uNoise;
uniform vec3 uFocus,uTint;uniform float uShade;
in vec3 vP,vN;in float vDepth;
out vec4 result;
const vec2 MAP=vec2(${WIDE/FINE}.,${DEEP/FINE}.);
vec2 mapUV(vec2 p){return (p+${MARGIN}.)/MAP;}
// Where the picture is seen from: for a reflection, from below the water.
vec3 eye(){return uFlip<0.?vec3(cameraPosition.x,2.*uLevel-cameraPosition.y,cameraPosition.z):cameraPosition;}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 ambient(vec3 n){return mix(vec3(.030,.030,.040),vec3(.060,.098,.150),n.y*.5+.5);}
float beam(vec3 p,vec4 s,out float fall){
  vec2 c=s.xy+vec2(.23,-.10)*p.y;
  float d=length((p.xz-c)*vec2(1.,1.12));
  fall=exp(-d*d/(s.z*s.z));
  float cookie=texture(uNoise,p.xz*.21+s.xy+vec2(uTime*.0035,0.)).r;
  return smoothstep(.10,.86,fall*(.55+.9*cookie))*s.w;
}
// A rough dielectric lobe, cheap enough for eight lamps on a phone.
vec3 shade(vec3 p,vec3 n,vec3 flatN,vec3 albedo,float rough,float ao,float gloss){
  vec3 v=normalize(eye()-p);
  vec2 uv=mapUV(p.xz+flatN.xz*.24);
  vec4 va=texture(uVisA,uv),vb=texture(uVisB,uv);
  vec3 total=ambient(n)*albedo*ao*uShade;
  float a=max(rough*rough,.03),a2=a*a;
  for(int i=0;i<LAMPS;i++){
    vec3 l=uLamp[i].xyz-p;float d2=dot(l,l),range=uLamp[i].w;
    if(d2>range*range)continue;
    float edge=1.-d2/(range*range);
    float reach=edge*edge/(d2+.72);
    float sight=i<4?va[i]:vb[i-4];
    // Light spilling around corners is broad and never fully shadowed.
    float spill=edge*edge*.050*(.35+.65*sight);
    l*=inversesqrt(d2);
    float nl=dot(n,l),lit=max(nl*.84+.16,0.);
    vec3 h=normalize(l+v);float nh=max(dot(n,h),0.),k=nh*nh*(a2-1.)+1.;
    float spec=min(a2/(k*k)*.25/(.3+.7*rough),14.)*max(nl,0.)*gloss;
    total+=uLampColour[i]*(reach*sight*(albedo*lit+spec*.16)+albedo*spill)*mix(ao,1.,.35*sight);
  }
  for(int i=0;i<2;i++){float f;float b=beam(p,uShaft[i],f);
    total+=vec3(.42,.78,1.05)*b*albedo*(1.25*max(n.y*.8+.2,0.))+vec3(.10,.17,.24)*f*f*uShaft[i].w*albedo*ao;}
  return total;
}
vec3 mist(vec3 colour,vec3 p){
  vec4 va=texture(uVisA,mapUV(p.xz)),vb=texture(uVisB,mapUV(p.xz));
  float bank=texture(uNoise,p.xz*.055+vec2(uTime*.004,uTime*.0021)).g*texture(uNoise,p.xz*.13-vec2(uTime*.006,0.)).r;
  float low=smoothstep(.10,.42,bank)*exp(-max(p.y-uLevel+(uLevel<-.5?.30:0.),0.)*3.0)*.30;
  vec3 glow=vec3(.050,.085,.125);
  for(int i=0;i<LAMPS;i++){vec3 l=uLamp[i].xyz-p;float d2=dot(l,l),r=uLamp[i].w;
    float e=max(1.-d2/(r*r),0.);glow+=uLampColour[i]*e*e*.050*(i<4?va[i]:vb[i-4]);}
  float far=1.-exp(-pow(max(length(p.xz-uFocus.xz)-5.5,0.)*.085,1.6));
  colour=mix(colour,glow,low);
  return mix(colour,vec3(.005,.010,.019),far*.62);
}
`;

export const stoneVertex=world+`
in float occlusion,wear,material;
uniform float uBase;
flat out float vMaterial,vTone,vBase;out float vAO,vWear;out vec3 vLocal;
void main(){
  vLocal=position;vBase=uBase;
  vAO=occlusion;vWear=wear;vMaterial=material;
  #ifdef USE_INSTANCING
  mat4 m=modelMatrix*instanceMatrix;
  vTone=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9898,78.233)))*43758.5453);vBase=min(instanceMatrix[3].y+.05,0.);
  #else
  mat4 m=modelMatrix;vTone=.5;
  #endif
  place(m*vec4(position,1.),normalize(mat3(m)*normal));
}`;
export const stoneFragment=light+`
uniform sampler2D uStrata,uStrataDetail,uRubble,uRubbleDetail,uSlab,uSlabDetail;
uniform float uProp,uDeep,uHewn;uniform vec2 uFlow;
flat in float vMaterial,vTone,vBase;in float vAO,vWear;in vec3 vLocal;
void main(){
  if(uFlip<0.&&vP.y<uLevel)discard;
  vec3 p=vP,g=normalize(vN);float y=p.y-vBase;
  bool timber=vMaterial>4.5&&vMaterial<6.5,hewn=vMaterial>6.5&&vMaterial<8.5,lime=vMaterial>8.5,rock=vMaterial<1.5||hewn||lime;
  vec3 w=pow(abs(g),vec3(5.));w/=w.x+w.y+w.z;
  // Offset each sculpted block so neighbours never share the same seam.
  vec3 q=p*.29+vec3(vTone*3.7,vTone*1.9,vTone*2.3)*uProp;
  vec4 cx=texture(uStrata,vec2(q.z,-q.y)),cz=texture(uStrata,vec2(q.x,-q.y)),cy=texture(uRubble,q.xz);
  vec4 dx=texture(uStrataDetail,vec2(q.z,-q.y)),dz=texture(uStrataDetail,vec2(q.x,-q.y)),dy=texture(uRubbleDetail,q.xz);
  if(uProp>.5){vec4 side=texture(uStrata,q.xz);cy=mix(cy,side,.6);dy=mix(dy,texture(uStrataDetail,q.xz),.6);}
  else if(uHewn>.5) {
    // Walls laid in courses of the same stone as the floor.
    vec2 a=vec2(p.z,-p.y)*.5+.12,b=vec2(p.x,-p.y)*.5+.12,c=p.xz*.42;
    cx=texture(uSlab,a);cz=texture(uSlab,b);cy=texture(uSlab,c);dx=texture(uSlabDetail,a);dz=texture(uSlabDetail,b);dy=texture(uSlabDetail,c);
  }
  vec3 albedo=(cx.rgb*w.x+cz.rgb*w.z+cy.rgb*w.y)*uTint;
  vec4 d=dx*w.x+dz*w.z+dy*w.y;
  vec2 ax=dx.xy*2.-1.,az=dz.xy*2.-1.,ay=dy.xy*2.-1.;
  float strength=uProp>.5?.62:.86;
  vec3 n=normalize(g+strength*(w.x*vec3(0.,-ax.y,ax.x)+w.z*vec3(az.x,-az.y,0.)+w.y*vec3(ay.x,0.,ay.y)));
  float ao=d.b,rough=d.a,gloss=1.;
  vec4 zone=texture(uZones,mapUV(p.xz));
  float inside=(zone.r-.5)*4.;
  if(uProp>.5){
    ao*=vAO;
    albedo*=mix(.80,1.22,vTone);
    albedo=mix(albedo,vec3(.42,.40,.355),clamp((vWear-.55)*2.1,0.,.62));
    albedo*=mix(.42,1.,smoothstep(.12,.47,vWear));
  }else if(uDeep<.5)ao*=mix(.40,1.,smoothstep(-.02,.55,y))*mix(1.,.72,smoothstep(.55,1.,texture(uNoise,p.xz*.17).b));
  if(vMaterial>1.5&&vMaterial<2.5){albedo=vec3(.055,.052,.055);rough=.36;gloss=3.2;}
  if(hewn){
    // Pale dressed stone, darker where dirt has settled in the carving.
    float grain=texture(uNoise,vLocal.xz*.9+vLocal.y*.7+vTone).r*.6+texture(uNoise,vLocal.zy*2.7+vTone).g*.4;
    vec3 stone=mix(vec3(.20,.195,.17),vec3(.50,.465,.385),grain)*uTint;
    albedo=mix(albedo,stone,.72)*mix(.45,1.08,smoothstep(.20,.52,vWear))*mix(.86,1.12,vTone);
    albedo=mix(albedo,vec3(.60,.56,.47),clamp((vWear-.56)*2.2,0.,.55));
    n=normalize(mix(n,g,.55));rough=mix(rough,.72,.5);ao=mix(ao,vAO,.6);
  }
  if(lime){
    // Dripstone of an age: pale lime in growing rings, darker near the ground.
    float ring=texture(uNoise,vec2(p.y*1.7+texture(uNoise,p.xz*.5).r*.5,vTone)).r,grain=texture(uNoise,vLocal.xz*1.3+vLocal.y*.6).g;
    albedo=mix(albedo,mix(vec3(.24,.21,.18),vec3(.62,.57,.49),ring*.6+grain*.4)*mix(.55,1.1,smoothstep(.18,.5,vWear)),.74);rough=mix(rough,.42,.6);gloss=1.8;ao=mix(ao,vAO,.5);
  }
  if(vMaterial>3.5&&vMaterial<4.5){vec4 s=texture(uSlab,p.xz*.25+vec2(.13,p.y*1.7));albedo=mix(s.rgb,albedo,.35)*1.12;albedo=mix(albedo,vec3(.5,.47,.40),clamp((vWear-.55)*2.,0.,.7));}
  if(timber){
    // Grain runs the length of each plank; rope is pale and rough.
    float plank=floor(vLocal.x*5.+.5),grain=texture(uNoise,vec2(vLocal.x*2.6+plank*.37,vLocal.z*.22+vTone+plank*.61)).r*.65+texture(uNoise,vec2(vLocal.x*7.,vLocal.z*.7+plank*.29)).g*.35;
    albedo=vMaterial>5.5?vec3(.30,.225,.135)*(.75+.5*grain):mix(vec3(.105,.062,.034),vec3(.30,.190,.105),grain)*(.72+.55*hash(vec2(plank,vTone*9.)));
    albedo=mix(albedo,vec3(.46,.35,.23),clamp((vWear-.56)*2.4,0.,.65));
    n=normalize(g+vec3(grain-.5,0.,0.)*.35);rough=.78;ao=vAO;gloss=.5;
  }
  // Feet and weather have bared the rim of each terrace.
  if(vBase<-.1&&uProp<.5)albedo*=1.+.75*smoothstep(.46,.62,y)*smoothstep(.97,.70,g.y);
  // Seepage stains the foot of the rock; moss settles where light reaches it.
  float wet=smoothstep(.34,-.02,y+.35*(texture(uNoise,p.xz*.4).r-.5))*(rock?1.:0.);
  albedo*=mix(1.,.56,wet);rough=mix(rough,rough*.42,wet);
  float moss=smoothstep(.52,.86,n.y)*smoothstep(.44,.62,texture(uNoise,p.xz*.33+.3).g)*smoothstep(.75,.0,inside)*(rock?1.:0.);
  if(hewn)moss*=.45;
  albedo=mix(albedo,vec3(.060,.100,.030)*(1.+.8*(texture(uNoise,p.xz*3.1).b-.5)),moss*.82);
  rough=mix(rough,.95,moss);
  // Unexplored mass falls into darkness away from the walkable cave.
  albedo*=mix(1.,.26,smoothstep(.55,1.9,inside));
  vec3 colour=shade(p,n,g,albedo,rough,ao,gloss*mix(.7,2.1,wet));
  if(vMaterial>2.5&&vMaterial<3.5)colour=vec3(3.4,.72,.10)*(.35+1.5*smoothstep(.35,.75,texture(uNoise,p.xz*2.7+uTime*.05).r));
  // Something still watches from the eyes of the guardians.
  if(vMaterial>7.5&&vMaterial<8.5)colour=vec3(.10,1.30,1.75)*(1.25+.55*sin(uTime*.9+vTone*20.));
  // The way down breathes warm light out of the deeper floor.
  if(uDeep>.5){
    // The river lights the lower rock from beneath through standing mist.
    float down=clamp(-p.y/${DEPTH.toFixed(1)},0.,1.),pulse=texture(uNoise,p.xz*.17-uFlow*uTime*.045).r;
    colour*=mix(1.35,.55,smoothstep(.02,.7,down));
    colour+=albedo*(vec3(.030,.060,.085)+vec3(.12,1.25,1.70)*pow(down,1.7)*(.55+1.1*pulse))*(.80-.35*n.y)*ao*ao;
    colour=mix(colour,vec3(.006,.045,.066)*(.7+.6*pulse),smoothstep(.45,1.1,down)*.42);
  }else if(timber)colour*=mix(.35,1.,smoothstep(-.12,-.01,y));
  else if(y<-.02&&!hewn){float deep=clamp(-y/.92,0.,1.),tread=smoothstep(.55,.9,g.y);float step_=floor(clamp(-y-.03,0.,.6)/.115);colour*=vMaterial>3.5?.90*pow(.56,step_)*mix(.55,1.,tread):mix(.9,.2,deep);if(vMaterial>3.5)colour+=albedo*(vec3(.40,.29,.19)*tread+vec3(.46,.31,.17)*smoothstep(.54,.72,vWear))*pow(.56,step_);colour+=albedo*vec3(3.6,1.30,.34)*smoothstep(.45,1.,deep)*(.35+.65*tread)*(.9+.1*sin(uTime*2.3));}
  result=vec4(mist(colour,p),vDepth);
}`;

const drops=`float ripple(vec2 p,float t){
  // Drops from the roof land at irregular intervals in each half tile.
  vec2 c=floor(p*1.6);float s=0.;
  float seed=hash(c),period=2.4+seed*4.,k=fract(t/period+seed),e=k*period;
  vec2 q=(c+.25+.5*vec2(hash(c+floor(t/period+seed)),hash(c+7.+floor(t/period+seed))))/1.6;
  float d=length(p-q);
  s+=sin((d-e*.42)*52.)*exp(-pow((d-e*.42)*15.,2.))*exp(-e*2.1);
  return s;
}`;
export const floorVertex=world+`void main(){place(modelMatrix*vec4(position,1.),normalize(mat3(modelMatrix)*normal));}`;
export const floorFragment=light+`
uniform sampler2D uGround,uGroundDetail,uSlab,uSlabDetail,uMirror;
uniform vec2 uScreen;uniform vec3 uSteps;uniform float uClear;
${drops}void main(){
  vec3 p=vP,g=normalize(vN),v=normalize(cameraPosition-p);
  vec4 zone=texture(uZones,mapUV(p.xz));
  vec2 uv=p.xz*.25,slip=v.xz/max(v.y,.4)*.25*.075;
  float h=texture(uSlab,uv).a;vec2 a=uv-slip*(1.-h);h=texture(uSlab,a).a;a=uv-slip*(1.-h);
  vec4 slab=texture(uSlab,a),slabD=texture(uSlabDetail,a);
  vec2 b=p.xz*.27+.37;vec4 dirt=texture(uGround,b),dirtD=texture(uGroundDetail,b);
  float paved=smoothstep(.36,.64,zone.g+.42*(slab.a-.55)-.34*(dirt.a-.5)+.24*(texture(uNoise,p.xz*.5).r-.5));
  float slip_=dirt.a;
  vec3 albedo=mix(dirt.rgb*.92*uTint,slab.rgb*mix(vec3(1.),uTint,.4),paved);
  vec4 d=mix(dirtD,slabD,paved);float height=mix(dirt.a*.62,slab.a,paved);
  // Several tiles of slow tone keep the repeating course from being noticed.
  albedo*=.74+.56*texture(uNoise,p.xz*.047+.2).g;
  albedo=mix(albedo,albedo*vec3(.80,.94,1.06),texture(uNoise,p.xz*.071).b);
  vec2 t=d.xy*2.-1.;vec3 n=normalize(g+vec3(t.x,0.,t.y)*1.05);
  float ao=d.b*zone.a,rough=d.a;
  float level=zone.b*1.25-(height-.42)*1.15+.16*(texture(uNoise,p.xz*1.3).r-.5);
  float damp=smoothstep(-.10,.42,level)*smoothstep(.02,.3,zone.b),pool=smoothstep(.42,.60,level)*smoothstep(.2,.5,zone.b);
  // Sand at the edge of a lake is soaked where the ground dips to the water.
  float soaked=uLevel<-.5?0.:smoothstep(.0,-.09,p.y);damp=max(damp,soaked*.85);
  albedo*=mix(1.,.50,damp);rough=mix(rough,.26,damp);
  vec2 drift=vec2(texture(uNoise,p.xz*.9+uTime*.013).r,texture(uNoise,p.xz*.9-uTime*.011+.5).g)-.5;
  float e=.02;vec2 wave=vec2(ripple(p.xz+vec2(e,0.),uTime)-ripple(p.xz-vec2(e,0.),uTime),ripple(p.xz+vec2(0.,e),uTime)-ripple(p.xz-vec2(0.,e),uTime));
  float step_=length(p.xz-uSteps.xy)-uSteps.z*.9;
  wave+=normalize(p.xz-uSteps.xy+1e-4)*sin(step_*40.)*exp(-step_*step_*90.)*max(0.,1.-uSteps.z*1.5)*.8;
  vec3 still=normalize(vec3(drift.x*.05+wave.x*.12,1.,drift.y*.05+wave.y*.12));
  n=normalize(mix(n,still,pool*.96));rough=mix(rough,.085,pool);ao=mix(ao,zone.a,pool);
  // Cave water is ankle deep: the rock beneath stays in plain view.
  albedo=mix(albedo,albedo*mix(vec3(.42,.60,.66),vec3(.95,1.40,1.50),uClear),pool);
  vec3 colour=shade(p,n,vec3(0.,1.,0.),albedo,rough,ao,mix(mix(.55,1.7,damp),.22,pool));
  // Lime-rich water in a natural cave scatters blue from below.
  if(uClear>0.){float a=texture(uNoise,p.xz*.31+vec2(uTime*.011,0.)).r,b=texture(uNoise,p.xz*.43-vec2(0.,uTime*.013)+.4).g;
    float vein=pow(clamp(1.-abs(a-b)*2.6,0.,1.),4.),deep=smoothstep(.50,1.0,level);
    colour+=uClear*pool*(mix(vec3(.004,.022,.026),vec3(.003,.034,.050),deep)*(.5+slip_)+vec3(.010,.055,.062)*vein)*(.55+.45*zone.a);}
  // Planar reflection of the lit cave, visible in pools and faintly on damp stone.
  vec2 screen=gl_FragCoord.xy/uScreen+(still.xz*.55*pool+n.xz*.05*(1.-pool));
  vec3 mirror=texture(uMirror,screen).rgb*smoothstep(.42,.24,abs(p.y-uLevel));
  float graze=pow(1.-clamp(dot(v,n),0.,1.),4.);
  colour+=mirror*(pool*(.40+.60*graze)+damp*(1.-pool)*.10)*mix(ao,1.,pool*.6);
  result=vec4(mist(colour,p),vDepth);
}`;

// A lake just below the floor: the bed seen through clear water that takes the
// warm colours first, light scattered in the depth, and the cave upside down.
export const lakeFragment=light+`
uniform sampler2D uGround,uSlab,uMirror,uSolid;
uniform vec2 uScreen;uniform vec3 uSteps;uniform float uClear,uHewn;
${drops}
void main(){
  vec3 p=vP,v=normalize(cameraPosition-p);
  vec4 ground=texture(uSolid,mapUV(p.xz));float pit=(ground.g-.5)*4.;
  vec2 a=p.xz*.36+vec2(uTime*.016,uTime*.009),b=p.xz*.61-vec2(uTime*.013,-uTime*.015);
  vec2 drift=vec2(texture(uNoise,a).r+texture(uNoise,b).g,texture(uNoise,a+.37).g+texture(uNoise,b+.61).r)-1.;
  float e=.02;vec2 wave=vec2(ripple(p.xz+vec2(e,0.),uTime)-ripple(p.xz-vec2(e,0.),uTime),ripple(p.xz+vec2(0.,e),uTime)-ripple(p.xz-vec2(0.,e),uTime));
  float ring=length(p.xz-uSteps.xy)-uSteps.z*.9;
  wave+=normalize(p.xz-uSteps.xy+1e-4)*sin(ring*40.)*exp(-ring*ring*90.)*max(0.,1.-uSteps.z*1.5)*.6;
  vec3 up=vec3(0.,1.,0.),n=normalize(vec3(drift.x*.085+wave.x*.12,1.,drift.y*.085+wave.y*.12));
  float bank=texture(uNoise,p.xz*.17+.3).r-.5;
  float depth=uHewn>.5?.62*smoothstep(-.06,.10,pit)+.35*smoothstep(.2,1.6,pit):1.7*smoothstep(-.06,1.9,pit+.7*bank*smoothstep(.1,.8,pit));
  vec2 seen=p.xz-v.xz/max(v.y,.4)*depth*.70+(drift*.16+wave*.10)*min(depth*2.,1.);
  vec3 bed=(uHewn>.5?texture(uSlab,seen*.25):texture(uGround,seen*.27+.37)).rgb*uTint;
  vec3 through=exp(-depth*vec3(3.3,1.02,.70));
  vec3 colour=shade(p,n,up,bed*through*mix(.62,.95,smoothstep(.0,.30,depth))+vec3(.004,.050,.066)*(1.-through.g),.11,1.,.55);
  // Slow threads of light on the bed, fading where it drops out of sight.
  float c=texture(uNoise,seen*.31+vec2(uTime*.011,0.)).r,d=texture(uNoise,seen*.43-vec2(0.,uTime*.013)+.4).g;
  float vein=pow(clamp(1.-abs(c-d)*2.6,0.,1.),4.);
  colour+=uClear*(vec3(.003,.030,.042)*(.4+.9*(1.-through.g))+vec3(.012,.095,.105)*vein*through.g*smoothstep(.02,.25,depth));
  // Tiny creatures glow and fade in the deep water.
  vec2 cell=floor(seen*2.3),spot=fract(seen*2.3)-.5-.32*vec2(hash(cell)-.5,hash(cell+9.)-.5);
  float alive=step(.80,hash(cell+3.))*pow(.5+.5*sin(uTime*(.35+.5*hash(cell+5.))+hash(cell)*6.3),3.);
  colour+=vec3(.05,.62,.60)*exp(-dot(spot,spot)*130.)*alive*smoothstep(.5,1.1,depth)*uClear;
  vec3 mirror=texture(uMirror,gl_FragCoord.xy/uScreen+n.xz*.42).rgb;
  float graze=pow(1.-clamp(dot(v,n),0.,1.),4.);
  colour+=mirror*(.44+.56*graze)*smoothstep(.0,.14,depth);
  // A bright thread laps at the waterline.
  float lap=pit+.035*sin(uTime*.9+texture(uNoise,p.xz*.7).r*9.)+.05*bank;
  colour*=1.+.9*smoothstep(.05,.0,abs(lap-.03))*(1.-uHewn)*.55;
  colour*=1.-.58*ground.a;
  result=vec4(mix(colour,mist(colour,p),.45),vDepth);
}`;

// Glowing water at the bottom of a chasm, seen through its own haze.
export const riverFragment=light+`
uniform vec2 uFlow;
void main(){
  vec2 q=vec2(dot(vP.xz,uFlow),dot(vP.xz,vec2(-uFlow.y,uFlow.x)));float t=uTime;
  vec2 bend=vec2(0.,texture(uNoise,q*.11).b-.5)*.5;
  float a=texture(uNoise,(q+bend)*vec2(.12,.34)+vec2(-t*.050,0.)).r,b=texture(uNoise,(q-bend)*vec2(.21,.55)+vec2(-t*.081,.37)).g;
  float vein=pow(clamp(1.-abs(a-b)*2.3,0.,1.),5.),foam=smoothstep(.70,1.05,a*b*2.);
  vec3 colour=vec3(.004,.055,.088)+vec3(.022,.36,.52)*vein*(.25+.9*a)+vec3(.20,.62,.74)*foam*.32;
  float fog=texture(uNoise,vP.xz*.09+vec2(t*.006,-t*.004)).b;
  colour=mix(colour,vec3(.010,.060,.085),.25+.5*fog);
  float far=1.-exp(-pow(max(length(vP.xz-uFocus.xz)-5.5,0.)*.085,1.6));
  result=vec4(mix(colour,vec3(.005,.010,.019),far*.62),vDepth);
}`;

export const crystalVertex=`
in float wear;flat out vec3 vFace;out float vRise,vSeed,vGlow;
`+world+`in float aGlow;
void main(){
  vRise=wear;vSeed=fract(sin(dot(instanceMatrix[3].xz,vec2(41.3,17.7)))*9173.1);vGlow=aGlow;
  mat4 m=modelMatrix*instanceMatrix;vec3 n=normalize(mat3(m)*normal);
  place(m*vec4(position,1.),n);vFace=vN;
}`;
export const crystalFragment=light+`
uniform vec3 uGem;
flat in vec3 vFace;in float vRise,vSeed,vGlow;
void main(){
  if(uFlip<0.&&vP.y<uLevel)discard;
  vec3 n=normalize(vFace),v=normalize(eye()-vP);
  float nv=clamp(dot(n,v),0.,1.),pulse=.88+.12*sin(uTime*1.1+vSeed*20.);
  float veil=texture(uNoise,vP.xy*.9+vSeed).r*.6+texture(uNoise,vP.zy*2.1).g*.4;
  vec3 deep=uGem*vec3(.12,.19,.23),core=uGem,tip=uGem*.5+vec3(.61,1.12,1.06);
  float inner=mix(1.05,.25,smoothstep(0.,.85,vRise))+.65*smoothstep(.7,1.,vRise);
  vec3 colour=mix(deep,core,inner*(.45+.9*veil))*pulse*(.25+1.1*vGlow);
  colour+=tip*pow(1.-nv,3.)*.75*(.4+vGlow);
  vec3 facet=normalize(n+vec3(.35,.7,.6));
  colour+=tip*pow(max(dot(n,normalize(v+vec3(.25,.85,.35))),0.),26.)*1.5;
  colour+=shade(vP,n,n,uGem*.09+vec3(.04,.04,.03),.16,1.,1.8)*.7;
  result=vec4(mist(colour*(.86+.2*facet.y),vP),vDepth);
}`;

// Upright cards keep their depth on the ground while covering the same
// screen height as a character painted facing the camera.
export const spriteVertex=world+`out vec2 vUV;void main(){vUV=uv;place(modelMatrix*vec4(position,1.),vec3(0.,0.,1.));}`;
export const spriteFragment=light+`
uniform sampler2D uMap,uRelief;uniform vec3 uFoot;uniform float uTall,uGhost,uLift,uSoles;in vec2 vUV;
void main(){
  if(uFlip<0.&&vP.y<uLevel)discard;
  vec4 c=texture(uMap,vUV);if(c.a<.5)discard;
  if(uGhost>.5){result=vec4(vec3(.075,.21,.28),.55);return;}
  vec3 r=texture(uRelief,vUV).xyz*2.-1.;
  // Light the character at their feet plus their true height on the card.
  vec3 p=vec3(uFoot.x+(vUV.x-.5)*uTall*.8,uFoot.y+(uSoles-vUV.y)*uTall*.86+.04,uFoot.z+.10);
  vec3 n=normalize(vec3(r.x*1.15,-r.y*.72+.30,.62));
  vec2 uv=mapUV(uFoot.xz+vec2(0.,.05));vec4 va=texture(uVisA,uv),vb=texture(uVisB,uv);
  vec3 lit=vec3(.232,.250,.292)+vec3(.05,.07,.09)*n.y,rim=vec3(0.);
  for(int i=0;i<LAMPS;i++){
    vec3 l=uLamp[i].xyz-p;float d2=dot(l,l),range=uLamp[i].w,e=max(1.-d2/(range*range),0.);
    float reach=e*e/(d2+.55)*(i<4?va[i]:vb[i-4]);l*=inversesqrt(d2);
    lit+=uLampColour[i]*reach*max(dot(n,l)*.72+.28,.0)*.95;
    // A lamp behind the traveler catches only the outline facing it.
    float outline=smoothstep(.25,.9,length(r.xy))*max(dot(normalize(vec3(r.x,-r.y,-.25)),l),0.);
    rim+=uLampColour[i]*reach*outline*.85;
  }
  for(int i=0;i<2;i++){float f;lit+=vec3(.50,.80,1.02)*beam(p,uShaft[i],f)*(.55+.55*max(n.y,0.));}
  lit*=mix(.62,1.,smoothstep(0.,.22,uSoles-vUV.y))*uLift;
  vec3 colour=c.rgb*lit*1.28+rim*(.05+c.rgb*.7);
  result=vec4(mist(colour,p+vec3(0.,.2,0.)),vDepth);
}`;

export const shadeVertex=`in float strength;out vec2 vUV,vGround;out float vStrength,vHeight;void main(){vUV=uv;vStrength=strength;vHeight=position.y;vGround=((modelMatrix*vec4(position,1.)).xz+${MARGIN}.)/vec2(${WIDE/FINE}.,${DEEP/FINE}.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
export const shadeFragment=head+`
uniform sampler2D uMap,uSolid;uniform float uBlob,uSoles;in vec2 vUV,vGround;in float vStrength,vHeight;out vec4 result;
void main(){
  float a;
  if(uBlob>.5){vec2 q=vUV*2.-1.;a=smoothstep(1.,.15,dot(q,q));}
  else{
    float far=1.-vUV.y/uSoles,s=.006+.030*far;a=0.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)a+=smoothstep(.2,.8,texture(uMap,vUV+vec2(x,y)*s).a);
    a*=(1./9.)*(1.-.72*far);
  }
  // No shadow hangs in the air past the edge of a terrace.
  vec4 ground=texture(uSolid,vGround);a*=smoothstep(.20,.10,vHeight-(ground.b-1.)*4.);
  result=vec4(.004,.006,.012,a*vStrength*ground.r);
}`;

export const flameVertex=`in vec3 aAt;in vec2 aSize;in vec3 aTint;out vec2 vUV;out vec3 vTint;out float vSeed;uniform float uFlip,uLevel;
void main(){vUV=uv;vTint=aTint;vSeed=fract(aAt.x*3.7+aAt.z*5.3);
  vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
  vec3 p=aAt+right*position.x*aSize.x+vec3(0.,1.,0.)*position.y*aSize.y;if(uFlip<0.)p.y=2.*uLevel-p.y;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
export const flameFragment=head+`
uniform sampler2D uNoise;uniform float uTime;in vec2 vUV;in vec3 vTint;in float vSeed;out vec4 result;
void main(){
  vec2 q=vec2(vUV.x*2.-1.,1.-vUV.y);float t=uTime+vSeed*31.;
  float sway=(texture(uNoise,vec2(vSeed,q.y*.35-t*.42)).r-.5)*.9*q.y;
  float tongues=texture(uNoise,vec2(q.x*.30+vSeed,q.y*.42-t*.95)).g*.62+texture(uNoise,vec2(q.x*.62-vSeed,q.y*.80-t*1.55)).r*.38;
  float wide=mix(.60,.07,pow(q.y,.80))*smoothstep(-.02,.13,q.y);
  float body=1.-abs(q.x+sway)/max(wide,.001);
  float f=smoothstep(.10,.88,body+(tongues-.52)*1.75-q.y*.36);
  f*=smoothstep(1.,.80,q.y);
  vec3 colour=mix(vec3(1.7,.20,.015),vec3(4.2,1.55,.22),smoothstep(.15,.62,f));
  colour=mix(colour,vec3(6.2,4.3,1.7),smoothstep(.62,1.,f)*smoothstep(.7,.05,q.y));
  result=vec4(colour*f*vTint,1.);
}`;
export const haloFragment=head+`
uniform sampler2D uNoise;uniform float uTime;in vec2 vUV;in vec3 vTint;in float vSeed;out vec4 result;
void main(){vec2 q=vUV*2.-1.;float d=dot(q,q);float smoke=.72+.5*texture(uNoise,vUV*.35+vec2(vSeed,-uTime*.018)).r;
  result=vec4(vTint*pow(max(1.-d,0.),2.6)*smoke,1.);}`;
export const shaftFragment=head+`
uniform sampler2D uNoise;uniform float uTime;in vec2 vUV;in vec3 vTint;in float vSeed;out vec4 result;
void main(){
  float y=1.-vUV.y,x=(vUV.x*2.-1.)-(y-.5)*.30;
  float wide=mix(.62,.42,y),edge=smoothstep(wide,wide*.25,abs(x));
  float ray=texture(uNoise,vec2(x*.55/wide+vSeed+uTime*.0045,.31+uTime*.003)).r*texture(uNoise,vec2(x*1.4/wide-vSeed-uTime*.007,.77)).g;
  float dust=.7+.6*texture(uNoise,vec2(x*.5,y*.8-uTime*.012)).b;
  result=vec4(vTint*edge*smoothstep(.10,.52,ray)*dust*smoothstep(0.,.22,y)*mix(.35,1.,y)*smoothstep(1.02,.72,y),1.);
}`;

// Chevrons repeat the way up and down in shape as well as in colour.
export const signFragment=head+`
uniform float uTime;in vec2 vUV;in vec3 vTint;in float vSeed;out vec4 result;
void main(){
  vec2 q=vUV*2.-1.;float way=vTint.b>vTint.r?1.:-1.;q.y=q.y*way;float a=0.;
  for(int i=0;i<2;i++){float y=q.y-float(i)*.62+.34+abs(q.x)*-.62+.12*sin(uTime*2.6-float(i)*.8);a=max(a,smoothstep(.17,.09,abs(y))*step(abs(q.x),.62)*(i==0?1.:.55));}
  result=vec4(vTint*a,1.);
}`;

export const moteVertex=`in vec4 aSeed;in vec3 aTint;uniform float uTime,uPixels;out vec3 vTint;
void main(){
  vec3 p=position;float a;
  if(aSeed.w>.5){float k=fract(uTime*(.24+.22*aSeed.x)+aSeed.y);
    p+=vec3(sin(k*7.+aSeed.z*6.)*.10*k+(aSeed.x-.5)*.30,k*(.75+aSeed.z*.9),(aSeed.z-.5)*.16);a=(1.-k)*smoothstep(0.,.08,k)*(.55+.45*sin(uTime*13.+aSeed.y*40.));}
  else{p+=vec3(sin(uTime*.13+aSeed.x*6.3),sin(uTime*.17+aSeed.y*6.3)*.7,cos(uTime*.11+aSeed.z*6.3))*.42;a=.35+.65*pow(.5+.5*sin(uTime*(.5+aSeed.x)+aSeed.y*6.3),3.);}
  vTint=aTint*a;vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=max(uPixels*(.010+.012*aSeed.z*aSeed.z)/-v.z*8.,1.2);
}`;
export const moteFragment=head+`in vec3 vTint;out vec4 result;void main(){vec2 q=gl_PointCoord*2.-1.;result=vec4(vTint*pow(max(1.-dot(q,q),0.),1.6),1.);}`;
export const markFragment=head+`in vec2 vUV;in float vStrength;out vec4 result;
void main(){vec2 q=abs(vUV*2.-1.);float m=max(q.x,q.y);float corner=step(.80,m)*step(m,.94)*step(.46,min(q.x,q.y));result=vec4(vec3(1.9,1.5,.75)*corner*vStrength,1.);}`;

export const printFragment=head+`uniform sampler2D uSolid;in vec2 vUV,vGround;in float vStrength;out vec4 result;
float foot(vec2 q){return smoothstep(1.,.55,length((q-vec2(.10,0.))/vec2(.30,.22)))+smoothstep(1.,.5,length((q+vec2(.34,0.))/vec2(.13,.17)));}
void main(){vec2 q=vUV*2.-1.;float a=foot(q-vec2(.42,.42))+foot(q-vec2(-.42,-.42));result=vec4(vec3(.20,.195,.155),min(a,1.)*vStrength*texture(uSolid,vGround).r);}`;
export const ringFragment=head+`in vec2 vUV;in float vStrength;out vec4 result;
void main(){float d=length(vUV*2.-1.);result=vec4(vec3(.42,1.25,1.55)*smoothstep(.10,.02,abs(d-.86))*vStrength,1.);}`;

export const screenVertex=`out vec2 vUV;void main(){vUV=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
export const brightFragment=head+`uniform sampler2D uMap;uniform vec2 uTexel;in vec2 vUV;out vec4 result;
void main(){vec3 s=vec3(0.);float w=0.;for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec3 c=texture(uMap,vUV+(vec2(x,y)-.5)*uTexel*2.).rgb;float l=max(c.r,max(c.g,c.b)),k=1./(1.+l);s+=c*k*smoothstep(.62,1.5,l);w+=k;}result=vec4(s/w,1.);}`;
export const downFragment=head+`uniform sampler2D uMap;uniform vec2 uTexel;in vec2 vUV;out vec4 result;
void main(){vec3 s=texture(uMap,vUV).rgb*4.;for(int i=0;i<4;i++)s+=texture(uMap,vUV+(vec2(i&1,i>>1)*2.-1.)*uTexel).rgb;result=vec4(s/8.,1.);}`;
export const upFragment=head+`uniform sampler2D uMap,uBase;uniform vec2 uTexel;uniform float uMix;in vec2 vUV;out vec4 result;
void main(){vec3 s=vec3(0.);for(int i=0;i<4;i++){vec2 o=(vec2(i&1,i>>1)*2.-1.)*uTexel;s+=texture(uMap,vUV+o).rgb*2.;}
s+=texture(uMap,vUV+vec2(uTexel.x*2.,0.)).rgb+texture(uMap,vUV-vec2(uTexel.x*2.,0.)).rgb+texture(uMap,vUV+vec2(0.,uTexel.y*2.)).rgb+texture(uMap,vUV-vec2(0.,uTexel.y*2.)).rgb;
result=vec4(texture(uBase,vUV).rgb+s/12.*uMix,1.);}`;
export const blurFragment=head+`uniform sampler2D uMap;uniform vec2 uTexel,uFocal;uniform int uTaps;uniform float uRadius;in vec2 vUV;out vec4 result;
float coc(float d){float k=d-uFocal.x;return clamp((abs(k)-uFocal.y)*(k<0.?.24:.20),0.,1.);}
void main(){
  float own=coc(texture(uMap,vUV).a);vec3 sum=vec3(0.);float w=0.;
  for(int i=0;i<uTaps;i++){float r=sqrt((float(i)+.5)/float(uTaps)),a=float(i)*2.3999632;
    vec4 c=texture(uMap,vUV+vec2(cos(a),sin(a))*r*uRadius*uTexel*max(own,.12));float k=(coc(c.a)*.96+.04);
    vec3 l=min(c.rgb,vec3(5.));sum+=l*k;w+=k;}
  result=vec4(sum/w,own);
}`;
export const finalFragment=head+`uniform sampler2D uMap,uBloom,uBlur;uniform float uTime,uFade,uDof;uniform vec2 uScreen;in vec2 vUV;out vec4 result;
vec3 film(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec3 c=texture(uMap,vUV).rgb;vec4 soft=texture(uBlur,vUV);
  c=mix(c,soft.rgb,smoothstep(.04,.42,soft.a)*uDof);
  c+=texture(uBloom,vUV).rgb*.115;
  c*=1.34;
  // Cool shadows against warm firelight, then a restrained film curve.
  float l=dot(c,vec3(.25,.60,.15));
  c=mix(c,c*vec3(.86,1.0,1.17),smoothstep(.30,.0,l)*.75);
  c=film(c*.92);
  c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.13);
  vec2 q=vUV-.5;c*=1.-smoothstep(.16,.74,dot(q,q)*1.55)*.62;
  c=pow(clamp(c,0.,1.),vec3(1./2.2));
  c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/190.;
  result=vec4(c*(1.-uFade),1.);
}`;
