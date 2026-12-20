'use strict';
// The same curved sheets and spray are seen from the boat, the chart camera
// and the reflected eye. Positions are in lake metres, times in seconds.
window.createCascade = function(scene,kit){
  const T=THREE, rng=kit.rng(81761), {cos,sin,sqrt}=Math;
  const falls=new T.Group();falls.name='滝下の瀬・三筋の滝';scene.add(falls);
  // Centre, lip height, upstream Z, span, forward travel to impact.
  const lips=[[-20,12.6,-72.8,11,4.8],[-28,8,-70,2.4,3],[-12,9,-70,3,3]];
  const data=new Uint8Array(256*256*4);
  for(let i=0;i<data.length;i++)data[i]=rng()*256;
  const grain=new T.DataTexture(data,256,256);
  grain.wrapS=grain.wrapT=T.RepeatWrapping;
  grain.magFilter=T.LinearFilter;grain.minFilter=T.LinearMipmapLinearFilter;
  grain.generateMipmaps=true;grain.needsUpdate=true;
  const args={clock:{value:0},night:{value:0},wet:{value:0},grain:{value:grain}};
  const shared=`
    uniform float clock,night,wet;
    varying float height;
  `;
  const shading=`
    uniform sampler2D grain;
    vec4 field(vec2 p){return texture2D(grain,(p+.5)/256.);}
    vec3 ambient(vec3 c){
      float moon=smoothstep(.53,1.,night);
      float warm=smoothstep(.14,.56,night)*(1.-moon);
      c*=mix(vec3(1.),vec3(1.,.74,.58),warm);
      float bounce=1.-smoothstep(0.,1.06,height);
      return c*mix(vec3(1.),vec3(.062,.137,.275)+bounce*vec3(.061,.091,.083),moon);
    }
  `;
  function piece(name,geometry,vert,frag,order=0){
    const material=new T.ShaderMaterial({
      uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),...args},
      fog:true,side:T.DoubleSide,transparent:!!order,depthWrite:!order,
      vertexShader:`#include <fog_pars_vertex>
        ${shared}
        ${vert}
        void main(){
          vec3 p=place();height=p.y;
          vec4 mvPosition=viewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader:`#include <fog_pars_fragment>
        ${shared}
        ${shading}
        ${frag}
        void main(){
          gl_FragColor=shade();
          #include <fog_fragment>
        }`
    });
    material.forceSinglePass=true;
    const mesh=new T.Mesh(geometry,material);
    mesh.renderOrder=order;mesh.name=name;falls.add(mesh);
    return mesh;
  }
  function build(){
    const pos=[],uv=[],params=[],tris=[];
    function vertex(v,u,w,...p){pos.push(...v);uv.push(u,w);params.push(...p);}
    function quad(a,b,c,d){tris.push(a,b,c,b,d,c);}
    function geometry(){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setAttribute('seed',new T.Float32BufferAttribute(params,4));
      g.setIndex(tris);return g;
    }
    return {vertex,quad,geometry,count:()=>pos.length/3};
  }
  // Keep the time of flight affine in V. Gravity stretches the turbulent
  // texture naturally as the trailing edge of a drop accelerates after it.
  const sheets=build(),veil=build();
  function sheet([x,h,z,span,d],offset,width,reach,phase){
    const thin=!!phase, b=thin?veil:sheets;
    const n=thin?6:Math.ceil(width*12), rows=thin?16:33;
    const start=b.count(), duration=sqrt(h/4.905);
    for(let i=0;i<=rows;i++){
      const t=(i-1)/(rows-1)*1.02, f=Math.max(0,t), drop=f*f;
      for(let j=0;j<=n;j++){
        const u=j/n-.5, a=offset+width*u;
        const rib=sin(a*2.3)+.52*sin(5.7*a)+.38*cos(11.3*a);
        const groove=.54*cos(a*2.15)+.29*sin(a*5.51)+.17*sin(a*12.8);
        const left=x+a*(1+.11*drop)+.05*rib*drop+
          (thin?sin(phase*81)*f*.21+u*width*(.52*f+.16*sin(t*13+phase)):0);
        const y=h-h*drop+.052*rib+(thin?.035:0);
        const rake=1-.64*f**12;
        const lead=(i===0?(thin?-.45:-4.2):f*d)+rake*((.11+f*.32)*rib+.33*groove*f);
        b.vertex([left,y,z+lead+reach*f],x+a+phase,t*duration,u,f,groove,phase);
        if(i&&j){
          const k=start+i*(n+1)+j;
          b.quad(k-n-2,k-n-1,k-1,k);
        }
      }
    }
  }
  for(const lip of lips){
    const span=lip[3];
    sheet(lip,0,span,0,0);
    for(let i=0;i<span*2.9;i++){
      const offset=span*((i+.36*rng())/Math.ceil(span*2.9)-.5);
      sheet(lip,offset,.13+rng()**2*.85,.16+.95*rng(),1+rng()*122);
    }
  }
  const streams=`
    attribute vec4 seed;
    varying vec4 info;
    varying vec2 advect;
    vec3 place(){
      info=seed;advect=uv;
      float f=seed.y, t=uv.y-clock, x=uv.x;
      vec3 p=position;
      p.z+=(.03+.21*f)*(sin(t*8.4+x*3.1)+.4*sin(t*18.8-x*7.7));
      p.x+=(.008+.082*f)*sin(t*10.2+x*1.35)+.016*f*cos(t*24.+x*9.1);
      p.y+=.028*cos(x*4.8-t*12.);
      return p;
    }
  `;
  const flux=`
    varying vec4 info;
    varying vec2 advect;
    vec4 shade(){
      float f=info.y;
      vec2 p=advect-vec2(0.,clock*(.78+.05*fract(info.w)));
      vec4 current=field(p*vec2(1.7,3.1));
      p.x+=(current.x-.5)*(.037+.34*f*f)+.025*current.w;
      p.y+=info.z*.028+.014*current.r;
      vec4 mid=field(p*vec2(6.1,7.));
      p.x+=(mid.r-.5)*(.016+.16*f*f);
      vec4 silk=field(p*vec2(26.,12.7));
      vec4 fine=field(p*vec2(63.,37.9));
      vec4 bubbles=field(p*vec2(15.,54.)+mid.xy);
      float grainy=.43*current.b+.27*mid.g+.21*silk.r+.09*fine.a;
      float surf=mix(.23,.44,smoothstep(.04,.87,f));
      float crest=1.-smoothstep(.02,.36,abs(f-.12));
      float churn=(bubbles.g-.5)*smoothstep(.12,.88,f);
      float strand=.44*info.z+.49*(silk.b-.5)+.2*(mid.r-.5);
      float white=smoothstep(.34,1.47,surf+strand+(grainy-.36)*1.41+.65*churn+.13*crest);
      vec3 clear=mix(vec3(.016,.142,.21),vec3(.20,.51,.58),.48+.48*info.z);
      vec3 foam=mix(vec3(.39,.65,.77),vec3(1.29,1.57,1.74),clamp(grainy+.1*churn,0.,1.));
      vec3 c=mix(clear,foam,white)+.08*crest;
      c+=vec3(.48,.54,.65)*smoothstep(.77,.97,silk.a*.48+fine.r*.52);
      float pocket=smoothstep(.1,1.,.37-.54*info.z+.25*cos(advect.x*1.71)+.19*mid.y);
      c*=.69+.39*current.y;
      c*=mix(vec3(1.),vec3(.36,.66,.79),pocket*smoothstep(-.1,.5,f));
      float alpha=1.;
      float edge=.5-abs(info.x);
      #ifdef WISP
        float strength=grainy+.27*churn+.11*(fine.r-.5)-.13;
        alpha=smoothstep(.03,.61,strength)*smoothstep(0.,.34,edge);
        alpha*=smoothstep(0.,.21,f)*(1.-smoothstep(.89,1.04,f))*.57;
        c=mix(c,foam,.77);
      #else
        float breakup=(.65*bubbles.b+.35*fine.g);
        if(edge<(.002+.043*f)*breakup)discard;
        float plunge=height-.23*(breakup-.49)-.24*(mid.r-.5);
        c=mix(vec3(1.05,1.24,1.25),c,smoothstep(.05,.62,plunge));
        c*=.84+.16*smoothstep(.0,.046,edge);
        c+=.31*(1.-smoothstep(.0,.12,height));
        c+=.27*smoothstep(.62,.98,f)*smoothstep(.53,.97,breakup);
      #endif
      return vec4(ambient(c),alpha);
    }
  `;
  piece('滝・瀑流',sheets.geometry(),streams,flux);
  piece('滝・飛び筋',veil.geometry(),streams,'#define WISP\n'+flux,1);
  // Spray is ballistic. Billboards are aligned to each drop's projected
  // velocity in both camera passes, so the streaks shorten near the apex.
  const drops=build(),mist=build();
  function sprite(b,where,...p){
    const a=b.count();
    for(const v of [-1,1])for(const u of [-1,1])b.vertex(where,u,v,...p);
    b.quad(a,a+1,a+2,a+3);
  }
  for(const [x,h,z,span,d] of lips){
    for(let i=0;i<span*92;i++){
      const point=[x+(rng()-.5)*span*1.12,.04,z+d+.78*(rng()-.32)];
      sprite(drops,point,(rng()-.5)*4.4,1.5+6.95*rng()**2,.28+rng()*3.1,rng());
    }
    for(let i=0;i<span*3.4;i++){
      const point=[x+(rng()-.5)*span*1.29,.19,z+d+.77*rng()];
      sprite(mist,point,rng(),1.05+1.48*rng(),.6+rng(),rng());
    }
  }
  const billboard=`
    attribute vec4 seed;
    varying vec2 xy;
    varying vec2 life;
    vec3 rightEye(){return vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x);}
    vec3 upEye(){return vec3(viewMatrix[0].y,viewMatrix[1].y,viewMatrix[2].y);}
  `;
  piece('滝・水煙',mist.geometry(),billboard+`
    vec3 place(){
      float age=fract(clock*(.16+.19*seed.w)+seed.x);
      vec3 p=position+vec3((seed.w-.27)*age*2.3,age*seed.y*(1.6-age*.5),age*seed.z*2.32);
      xy=uv;life=vec2(age,seed.x);
      float size=seed.y*(.55+age*.68);
      p+=size*(xy.x*rightEye()*1.32+xy.y*upEye());
      return p;
    }
  `,`
    varying vec2 xy,life;
    vec4 shade(){
      float age=life.x;
      vec2 p=xy*(1.9+age*.57)+life.y*74.-vec2(.06,.34)*clock;
      vec4 lower=field(p);
      vec4 swirl=field(p*2.5+lower.xy+.2*clock);
      vec4 detail=field(p*7.2+swirl.yz);
      float density=lower.a*.42+swirl.x*.28+detail.r*.2+.1*field(p*17.).a;
      float soft=1.-smoothstep(.01,.99,dot(xy,xy)+(.53-density)*.64);
      float alpha=soft*smoothstep(.03,.28,age)*(1.-smoothstep(.35,1.,age));
      alpha*=smoothstep(.12,.71,density)*.27;
      return vec4(ambient(mix(vec3(.13,.37,.44),vec3(1.09,1.28,1.44),density)),alpha);
    }
  `,2);
  piece('滝・水しぶき',drops.geometry(),billboard+`
    vec3 place(){
      float duration=seed.y/4.905;
      float age=fract(clock/duration+seed.w);
      vec3 v=seed.xyz, p=position+v*(age*duration);
      p.y-=4.905*(age*duration)*(age*duration);
      v.y-=9.81*age*duration;
      xy=uv;life=vec2(age,seed.w);
      vec3 ax=rightEye(), ay=upEye();
      vec2 motion=vec2(dot(ax,v),dot(ay,v));
      vec2 a=normalize(motion+.00001);
      vec2 b=vec2(-a.y,a.x);
      float radius=.011+.025*seed.w*seed.w;
      vec2 offset=b*uv.x*radius+a*uv.y*(radius+.009*length(motion));
      return p+offset.x*ax+offset.y*ay;
    }
  `,`
    varying vec2 xy,life;
    vec4 shade(){
      float alpha=(1.-smoothstep(.08,1.,dot(xy,xy)))*smoothstep(.0,.13,life.x)*(1.-smoothstep(.83,.99,life.x));
      float flash=pow(max(0.,sin(11.*clock+life.y*75.)),9.);
      return vec4(ambient(vec3(1.06,1.46,1.62)+flash*1.8),alpha*(.6+.31*life.y));
    }
  `,4);

  // Spectral scatter across a gently bowed volume of mist. A broad,
  // cool inner rim fades into the drifting spray below the rainbow.
  const bow=build();
  for(let i=0;i<=100;i++){
    const a=(i/100-.5)*2.33;
    for(const u of [-1,1]){
      const r=9.2+u*1.35;
      bow.vertex([-20+r*sin(a),-3.56+r*cos(a),-64+1.1*sin(a)**2],u,a,0,0,0,0);
    }
    if(i)bow.quad(2*i-2,2*i-1,2*i,2*i+1);
  }
  piece('滝・水煙に架かる虹',bow.geometry(),`
    varying vec2 band;
    varying float incidence;
    vec3 place(){
      band=uv;
      vec3 eye=cameraPosition-vec3(-20.,1.,-64.);
      incidence=smoothstep(.12,.78,abs(normalize(eye).z))*smoothstep(1.3,6.,eye.z);
      return position;
    }
  `,`
    varying vec2 band;
    varying float incidence;
    void mainBow(float r,out vec3 spectrum){
      vec3 d=(r-vec3(.31,.0,-.29))*vec3(4.3,4.92,4.2);
      spectrum=exp(-d*d);
      spectrum.r+=.41*exp(-32.*(r+.43)*(r+.43));
    }
    vec4 shade(){
      float r=band.x,a=band.y;
      vec3 spectrum;mainBow(r,spectrum);
      float edge=1.-smoothstep(.65,1.14,abs(a));
      vec4 fog=field(vec2(a*6.-clock*.13,clock*.21+r*.36));
      float power=incidence*edge*(.76+.29*fog.x+.11*sin(clock*.43+a*9.));
      power*=(1.-.82*wet)*(1.-smoothstep(.29,.88,night))*(1.-smoothstep(.56,.97,abs(r)));
      float envelope=exp(-2.51*r*r);
      vec3 color=vec3(.36,.43,.54)+spectrum*2.28;
      return vec4(color,power*.58*envelope);
    }
  `,3);
  return (t,night,wet)=>{
    const sky=scene.userData.skyBlend;
    args.wet.value=sky?sky.rain+sky.cloud*.87+sky.snow+sky.mist*.55:wet?1:0;
    args.clock.value=t;args.night.value=night;
  };
};
