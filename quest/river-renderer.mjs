import {drawRiverRod,baitColors} from './rod-art.mjs?v=angler-v1';

// All positions use the 900 × 600 river painting. Time and age are in seconds.
// The fishing controller owns game state, scene selection and the animation clock.
const {sin,cos,PI,abs,round,pow,min,max}=Math;
const rand=Math.random;
const mix=(a,b,u)=>a+(b-a)*u;
const clamp=v=>max(0,min(v,1));
const ease=v=>v*v*(3-2*v);

export function createRiverRenderer(scene) {
  const surface=scene.querySelector('canvas.river-effects');
  const flow=scene.querySelector('canvas.river-flow');
  const g=surface?.getContext?.('2d');
  if(!g || typeof Path2D!=='function') {
    // A static painting and the accessible fishing controls remain usable.
    const noop=()=>{};
    return {setView:noop,render:noop,splash:noop,ripple:noop,reset:noop,dispose:noop};
  }
  const calm=window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? {matches:false};
  const grain=[];
  let rings=[],clock=0,season=0,daytime=0,scenery=null;
  let disposed=false,dirty=true,lastPaint=-1,lastPhase='',lastCalm=false,lastStatic='';
  let glInitialized=false,releaseWater=null;

  // The distant bank varies with the three backgrounds. Clip wave reflections to water.
  function shoreline(t){
    const far=[
      'M0 192 L182 184 L337 176 L565 170 L836 158 L858 165 L804 204 L793 238 L834 267 L900 284',
      'M0 216 L198 204 L380 198 L560 193 L835 181 L851 189 L815 214 L783 263 L831 289 L900 303',
      'M0 186 L173 177 L351 171 L589 165 L839 154 L856 170 L819 199 L807 245 L853 267 L900 284'
    ];
    return new Path2D(far[t]+' L900 334 L825 362 L759 418 L714 478 L657 523 L598 556 L535 600 L384 600 L309 563 L243 550 L268 517 L279 447 L271 396 L210 392 L171 428 L123 414 L68 385 L35 359 L0 329 Z');
  }
  let shore=shoreline(daytime);

  // Repeatable slopes and heights from smooth multiscale noise, calculated once per context.
  function makeNormals(){
    const n=256,h=new Float32Array(n*n),rgba=new Uint8Array(n*n*4);
    let seed=5723;
    const hash=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296-.5};
    for(const cells of [6,12,24,48,96]){
      const lattice=Float32Array.from({length:cells*cells},hash);
      const w=6/cells;
      for(let y=0;y<n;y++){
        const fy=y*cells/n,b=Math.floor(fy),b0=b*cells,b1=(b+1)%cells*cells,v=ease(fy-b);
        for(let x=0;x<n;x++){
          const fx=x*cells/n,i=Math.floor(fx),k=(i+1)%cells,u=ease(fx-i);
          h[y*n+x]+=w*mix(mix(lattice[b0+i],lattice[b0+k],u),mix(lattice[b1+i],lattice[b1+k],u),v)
        }
      }
    }
    for(let j=0;j<n*n;j++){
      const x=j%n,row=j-x,j4=j*4,xc=h[row+((x+1)&255)],xp=h[row+((x+255)&255)],yc=h[(j+256)&65535],yp=h[(j+65280)&65535];
      rgba[j4]=round(255*clamp(.5+(xc-xp)*3.4));
      rgba[j4+1]=round(255*clamp(.5+(yc-yp)*3.4));
      rgba[j4+2]=round(255*clamp(.5+h[j]*.81));
      rgba[j4+3]=round(255*clamp(.5+(xc+xp+yc+yp-4*h[j])*4.1))
    }
    return rgba
  }

  let river=null,gilt=null;
  function buildRiver(){
    const gl=flow.getContext('webgl',{antialias:false,alpha:true,depth:false,stencil:false,premultipliedAlpha:false,powerPreference:'low-power'});
    if(!gl)return null;
    const prog=gl.createProgram(),quad=gl.createBuffer(),textures=[];
    releaseWater=()=>{
      for(const texture of textures)gl.deleteTexture(texture);
      gl.deleteBuffer(quad);
      gl.deleteProgram(prog);
    };
    function addShader(type,source){
      const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){
        const info=gl.getShaderInfoLog(sh);
        gl.deleteShader(sh);
        throw Error(info);
      }
      gl.attachShader(prog,sh);gl.deleteShader(sh);
    }
    addShader(gl.VERTEX_SHADER,`
     attribute vec2 a;
     varying vec2 uv;
     void main(){
       uv=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);
     }`);
    addShader(gl.FRAGMENT_SHADER,`
     precision highp float;
     varying vec2 uv;
     uniform sampler2D field,mask,scene;
     uniform float t,crown;
     uniform vec2 sky;
     uniform vec4 hit[6];
     float sq(float x){return x*x;}
     float sat(float x){return clamp(x,0.,1.);}
     void main(){
       float wet=texture2D(mask,uv).a;
       if(wet<.002){gl_FragColor=vec4(0.);return;}
       vec2 p=uv*vec2(900.,600.);
       float d=(p.y-140.)/430.;
       float z=1./(.42+1.12*d);
       vec2 world=vec2((p.x-460.)*z,-z*842.);
       vec2 f=world/vec2(924.,518.);
       f+=.016*sin(f.yx*vec2(5.1,8.2)+t*vec2(.34,.29));
       f=mat2(.951,.309,-.309,.951)*f;
       vec2 drift=vec2(t*.034,t*-.024);
       vec4 a=texture2D(field,f+drift);
       vec4 b=texture2D(field,mat2(.72,-.694,.694,.72)*f*vec2(1.93,1.56)+vec2(t*.051,t*.073)+.039*a.ba);
       vec4 c=texture2D(field,f*vec2(.63,.97)+vec2(-t*.016,t*.062)+.06*b.br);
       vec2 normal=(a.rg-.5)*1.09+(b.rg-.5)*.72+(c.rg-.5)*.94;
       normal.x*=.76;
       float v=.54*a.b+.26*b.b+.20*c.b;
       vec2 fine=texture2D(field,f*vec2(4.9,4.6)+drift*2.5).rg-.5;
       normal+=fine*.26;
       vec2 swell=vec2(0.);
       float flashes=0.;
       for(int i=0;i<6;i++){
         vec4 e=hit[i];
         if(e.w>.001){
           vec2 rel=p-e.xy;rel.y/=.22+e.y*.00032;
           float dist=length(rel);
           float delta=dist-e.z+v*4.-2.;
           float envelope=e.w*max(0.,1.-abs(delta+8.)*.037);
           if(envelope>.0){
             float wave=cos(.337*delta)*envelope;
             swell+=wave*rel/max(1.,dist);
             flashes+=max(wave,0.)*.14;
           }
         }
       }
       normal+=swell*.73;
       vec3 deep=texture2D(scene,uv).rgb;
       float dawn=1.-step(.5,sky.x),night=step(1.5,sky.x),day=1.-night-dawn;
       float winter=step(2.5,sky.y);
       float autumn=1.-step(.5,abs(sky.y-2.));
       vec3 water=deep*(.94+.16*(v-.45)+.097*normal.y);
       water*=mix(vec3(1.),vec3(1.08,.92,1.04),winter);
       water*=mix(vec3(1.),vec3(1.09,.99,.94),autumn);
       vec2 reflected=vec2(uv.x+.028*normal.x,.267+.046*day-(p.y-157.)*.00066+.068*normal.y);
       vec3 trees=texture2D(scene,clamp(reflected,.002,.998)).rgb;
       water=mix(water,trees,.215*(1.-smoothstep(.0,.44,d)));
       float skyLight=.43*normal.y+v*.77+normal.x*.14;
       water+=mix(vec3(.057,.135,.19),vec3(.179,.103,.049),dawn)*(smoothstep(.30,.92,skyLight)+.32*(v-.5));
       float ref=(p.x-785.+day*12.+48.*d)/(25.+d*110.);
       float moon=exp(-sq(ref+normal.x*1.9)*1.16)*sat(1.16-d*1.38);
       float shine=smoothstep(.06,.49,normal.y+v*.21);
       float glint=smoothstep(.31,.56,normal.y+.29*fine.x+(v-.35)*.27);
       vec3 reflection=mix(vec3(.64,.96,1.),vec3(1.,.68,.29),dawn+.43*autumn*night);
       water+=reflection*(moon*(shine*.82+glint*.61-.135));
       float gold=0.;
       float x=p.x+normal.x*(29.+d*49.);
       gold=.83*exp(-sq((x-99.)/(16.+38.*d)))+.62*exp(-sq((x-25.)/(9.+30.*d)))+.71*exp(-sq((x-164.)/(18.+36.*d)))+.53*exp(-sq((x-249.)/(12.+25.*d)));
       gold*=1.-smoothstep(.0,.47,d);
       water+=mix(vec3(1.,.54,.13),vec3(.56,.78,.66),day)*(gold*(.79*shine+.61*glint-.103))*(1.-day*.53);
       float rim=exp(-sq((p.x-227.+normal.x*13.)/32.)-sq((p.y-463.)/65.));
       water+=vec3(1.,.6,.18)*rim*(.032+.55*shine)*(1.-day);
       float nearBank=smoothstep(.29,.94,d)*smoothstep(.09,.6,abs(uv.x-.55)+.38*d);
       vec2 rock=mat2(.85,.53,-.53,.85)*world*.0037+normal*.014;
       vec2 net=texture2D(field,rock*.6+vec2(.008,-.012)*t).br-.5;
       float caustic=texture2D(field,rock+net*.078+vec2(.012,.006)*t).b;
       float veins=1.-smoothstep(.004,.078,abs(caustic-.43));
       water+=vec3(.19,.67,.64)*nearBank*(veins*(.084+.15*v)+.037)*(.87+day*.58);
       water+=vec3(.35,.74,.88)*flashes;
       water+=vec3(.42,.79,.87)*glint*(.18+.07*normal.y);
       if(crown>.5){
         // Follow the rippled surface, retaining the riverbed and reflections.
         float band=exp(-sq((x-455.+89.*sin(d*6.+t*.29))/(98.+d*150.)));
         float light=dot(water,vec3(.25,.6,.15))+.14*band+.08*shine;
         vec3 amber=mix(vec3(.08,.23,.29),vec3(1.,.62,.15),smoothstep(.09,.67,light));
         amber+=vec3(.40,.48,.72)*smoothstep(.55,1.,light);
         water=mix(water,amber,.58+.32*band);
         water+=vec3(1.,.81,.36)*(glint*.52+band*(shine*.28+flashes));
       }
       gl_FragColor=vec4(water,wet);
     }`);
    gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER,quad);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const attr=gl.getAttribLocation(prog,'a');gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,2,gl.FLOAT,false,0,0);
    const get=name=>gl.getUniformLocation(prog,name),timeLoc=get('t'),waveLoc=get('hit[0]'),skyLoc=get('sky'),crownLoc=get('crown');
    function texture(index,name,src){
      if(!textures[index])textures[index]=gl.createTexture();
      gl.activeTexture(gl.TEXTURE0+index);gl.bindTexture(gl.TEXTURE_2D,textures[index]);
      for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,param,index?gl.CLAMP_TO_EDGE:gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,index?gl.LINEAR:gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      if(index)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);
      else {gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,src);gl.generateMipmap(gl.TEXTURE_2D)}
      gl.uniform1i(get(name),index);
    }
    const mask=document.createElement('canvas');mask.width=900;mask.height=600;
    const pen=mask.getContext('2d');
    texture(0,'field',makeNormals());
    const values=new Float32Array(24);
    let drawnAt=-1,fixed=false,prior=null,priorPeriod=-1,priorSeason=-1,priorSrc,priorCrown;
    return (t,crown)=>{
      if(crown!==priorCrown){
        gl.uniform1f(crownLoc,crown?1:0);
        priorCrown=crown;fixed=false;drawnAt=-1;
      }
      const source=scenery.currentSrc||scenery.src;
      if(scenery!==prior || source!==priorSrc || priorPeriod!==daytime || priorSeason!==season){
        pen.clearRect(0,0,900,600);pen.filter='blur(6px)';pen.fill(shore);
        texture(1,'mask',mask);texture(2,'scene',scenery);
        gl.uniform2f(skyLoc,daytime,season);
        prior=scenery;priorSrc=source;priorPeriod=daytime;priorSeason=season;fixed=false;drawnAt=-1;
      }
      const w=surface.width<1100?720:1080;
      if(flow.width!==w || flow.height!==w*2/3){
        flow.width=w;flow.height=w*2/3;drawnAt=-1;fixed=false;
      }
      if(calm.matches&&fixed)return;
      if(!calm.matches&&!fixed&&t>=drawnAt&&t-drawnAt<.031&&drawnAt>=0)return;
      fixed=calm.matches;drawnAt=t;
      gl.viewport(0,0,flow.width,flow.height);
      values.fill(0);let j=0;
      if(!fixed){
        for(let i=rings.length-1;i>=0&&j<24;i--){
          const r=rings[i],u=(clock-r.b)/r.life;
          if(r.scale<.42||u<0||u>1)continue;
          values[j++]=r.x;values[j++]=r.y;values[j++]=radius(r,u);values[j++]=r.scale*(1-u);
        }
      }
      gl.uniform4fv(waveLoc,values);gl.uniform1f(timeLoc,t);gl.drawArrays(gl.TRIANGLES,0,3)
    }
  }

  function stopWater() {
    river=null;
    releaseWater?.();
    releaseWater=null;
    if(flow)flow.hidden=true;
  }

  function bootRiver() {
    if(!flow || disposed || !scenery)return;
    glInitialized=true;
    try {
      river=buildRiver();
      flow.hidden=!river;
      dirty=true;
    }catch {
      stopWater();
    }
  }

  function contextLost(event) {
    event.preventDefault();
    river=releaseWater=null;
    flow.hidden=true;
    dirty=true;
  }
  flow?.addEventListener('webglcontextlost',contextLost);
  flow?.addEventListener('webglcontextrestored',bootRiver);

  function setView(img,s,t) {
    if(disposed || !img?.naturalWidth)return;
    gilt=null;
    scenery=img;
    season=s;
    if(daytime!==t)shore=shoreline(t);
    daytime=t;
    dirty=true;
    if(!glInitialized)bootRiver();
  }

  // Impact layers: spreading ripples, a short crown, foam and ballistic drops.
  const crowns=[],wakeTrail=[],froth=[];
  const aspectAt=y=>.22+y*.00032;
  const radius=(p,u)=>p.scale*(9+164*u-39*u*u);
  function ripple(x,y,scale=1,gold=false,delay=0){
    if(disposed)return;
    dirty=true;
    if(rings.length>=66)rings.shift();
    rings.push({x,y,scale,gold,b:clock+delay,life:.58+min(scale,1.55)*.95,seed:rand()*6.28})
  }

  function foam(x,y,size,life,px=0,py=0){
    if(froth.length>=155)froth.shift();
    froth.push({x,y,b:clock,size,life,px,py})
  }

  function splash(x,y,m=15,s=1,gold=false,dir=0){
    if(disposed)return;
    ripple(x,y,s,false);
    if(calm.matches)return;
    const n=round(7+s*6);
    if(s>.61){
      if(crowns.length>=10)crowns.shift();
      crowns.push({x,y,s,b:clock,dir,life:.296+s*.135,tips:Array.from({length:n},(_,i)=>({
        a:(i+rand()*.68)*PI*2/n,jet:.15+.98*rand(),bend:rand()*21-10,r:46+rand()*33,wide:8+rand()*13
      }))});
      ripple(x,y,s*.74,false,.13)
    }
    for(let j=0;j<m;j++){
      const a=rand()*PI*2,h=s*(125+rand()*226),speed=(120+rand()*168)*min(1.25,s);
      const vx=cos(a)*speed-dir*48*s,vz=sin(a)*speed*aspectAt(y);
      const life=2*h/1030,sz=(.76+pow(rand(),2)*2.98)*Math.sqrt(s);
      grain.push({x,y,b:clock+rand()*.04,vx,vz,h,life,sz,gold:gold&&j%8===0,secondary:j%4===0&&sz>1.4});
      if(j%2===0)foam(x+cos(a)*s*9,y+sin(a)*s*3,rand()*3+.9,.33+rand()*.59,vx*.72,vz*.56)
    }
    if(grain.length>190)grain.splice(0,grain.length-190);
  }

  function traceMotion(fishX,fishY,run,winding){
    if(calm.matches)return;
    const prev=wakeTrail[wakeTrail.length-1];
    if(prev&&clock-prev.b<.024)return;
    const d=prev?Math.hypot(fishX-prev.x,fishY-prev.y):0;
    const power=run?1:winding?.7:.35;
    wakeTrail.push({x:fishX,y:fishY,b:clock,power});
    if(d>2||winding||run){
      for(let j=0;j<(run?6:2);j++)foam(fishX+rand()*20-10,fishY+rand()*5-2,1+rand()*2.7,rand()*.54+.25,(rand()-.5)*79*power,(rand()-.5)*38*power);
    }
  }
  const ringX=new Float32Array(65),ringY=new Float32Array(65);
  function ringLight(x,y,R,alpha,t,gold=false,depth=1){
    if(R<2||alpha<.016)return;
    g.save();g.translate(x,y);g.scale(1,aspectAt(y));
    const lit=gold?'#fff8be':'#ddfffe',edge=gold?'#ffcb48':'#76e4f7';
    const n=R<35?32:64;
    const pX=ringX,pY=ringY;
    for(let i=0;i<=n;i++){
      const a=i*PI*2/n,v=R+min(R/21,1.3)*(sin(a*4+t)+.5*cos(9*a-t*1.2)+1.16*sin(a*2-t*.5)+.48*cos(a*19+2*t));
      pX[i]=v*cos(a);pY[i]=v*sin(a);
    }
    g.beginPath();g.moveTo(pX[0],pY[0]);
    for(let j=1;j<=n;j++)g.lineTo(pX[j],pY[j]);
    g.closePath();g.globalAlpha=alpha*.58;g.lineWidth=(R<25?3.25:5.3)*depth;g.strokeStyle=gold?'#b2821f':'#003449';g.stroke();
    g.globalAlpha=alpha*.57;g.lineWidth=(R<25?2.3:2.6)*depth;g.strokeStyle=edge;g.stroke();
    g.lineCap='round';
    for(let j=0;j<n;j++){
      const a=(j+.5)*PI*2/n,strong=pow(abs(sin(a+.29)),2.8);
      const b=.58+.32*sin(a*7+t)+.26*sin(a*13-t*2.1)+.28*sin(a*23+t*.69);
      if(b<.22)continue;
      const u=1-(R>29?1.54:.74)/R;
      g.globalAlpha=clamp(alpha*b*(.57+strong*1.45));
      seg(pX[j]*u,pY[j]*u,pX[j+1]*u,pY[j+1]*u,lit,(.88+b*(.62+3*strong))*depth);
      if(b>.72&&R>36){
        const scale=1+(.064+.029*sin(a*5+t));
        g.globalAlpha*=.68;seg(pX[j]*scale,pY[j]*scale,pX[j+1]*scale,pY[j+1]*scale,edge,2.15*depth)
      }
    }
    g.restore()
  }

  function pearl(x,y,r,dx,dy,gold){
    g.save();g.translate(x,y);g.rotate(Math.atan2(-dx,dy));
    const h=r*(1.08+min(1.68,Math.hypot(dx,dy)*.0027));
    oval(0,0,r*1.03,h,gold?'#ffd665':'#76e2f5');
    oval(-.15*r,-.36*h,r*.6,h*.55,'#f6ffff');
    if(r>2)oval(0,.53*h,r*.7,h*.18,'#ffffffad');
    g.restore()
  }

  function spray(c,u){
    const t=sin(PI*pow(u,.81)),s=c.s,du=1-(1-u)**2;
    g.save();g.translate(c.x,c.y);g.scale(s,s);
    const R=7+du*44;
    g.globalAlpha=clamp(1.1-u*1.07);oval(0,2,R*1.12,R*.36,'#cefaff7a');
    g.save();g.scale(1,.38);gleam(0,1,R*1.86,'#bdfcffdc');g.restore();
    const fill=g.createLinearGradient(0,6,0,-44*t);
    fill.addColorStop(0,'#2ac0db48');fill.addColorStop(.46,'#64dff6a3');fill.addColorStop(1,'#e3ffffed');
    for(const side of [-1,1]){
      const v=side*(R*.58+du*5),far=side*(R*1.11+du*15)-c.dir*du*13;
      g.beginPath();g.moveTo(side*3,4);g.quadraticCurveTo(v,-t*7,far,-t*30);
      g.bezierCurveTo(far*.8,-t*31,far*.56,-t*14,v*.75,-t*37);
      g.quadraticCurveTo(v*.83,-t*14,side*4,-t*5);
      g.closePath();g.fillStyle=fill;g.fill()
    }
    for(const o of c.tips){
      const dx=cos(o.a),dy=sin(o.a)*.28;
      const h=(37*o.jet+6)*t*(.64+.49*abs(dx));
      const x=dx*R*.71,y=dy*R;
      const endX=(dx*o.r+o.bend-c.dir*16)*du,endY=dy*o.r*du-h;
      const bendX=x+(endX-x)*.22,bendY=y-h*.61;
      const w=o.wide*(1-.72*u);
      g.beginPath();g.moveTo(x-w,y);
      g.quadraticCurveTo(bendX-w*.15,bendY,endX-1.43,endY);
      g.quadraticCurveTo(endX,endY-4.4,endX+1.55,endY);
      g.quadraticCurveTo(bendX+w*.17,bendY+1.5,x+w,y+.45);g.closePath();
      g.fillStyle=fill;g.fill();
      g.lineCap='round';g.strokeStyle='#dfffffc7';g.lineWidth=1.3;
      g.beginPath();g.moveTo(x+w*.58,y-1);g.quadraticCurveTo(bendX+w*.25,bendY,endX,endY);g.stroke();
      oval(endX,endY,1.69,2.35,'#f3ffff',dx*.83);
      if(o.jet>.56)oval(endX+dx*9*t,endY-7*t,1.43,2.36,'#e3fcff',dx*.92);
    }
    for(let k=0;k<43;k++){
      const a=k*2.39,r=R*(.61+.54*sin(k*8.3));
      const x=cos(a)*r,y=sin(a)*r*.31-t*(2+6*(1+sin(k*23)));
      oval(x,y,1.4+1.4*cos(k*8),1.5,'#eaffffe6')
    }
    g.restore()
  }

  function wakeRidge(){
    while(wakeTrail.length&&clock-wakeTrail[0].b>.85)wakeTrail.shift();
    const n=wakeTrail.length;
    if(n<3)return;
    for(const side of [-1,1]){
      let x,y,dx=0,dy=0;
      for(let j=n-1;j>=0;j--){
        const a=wakeTrail[j],b=wakeTrail[max(0,j-5)],c=wakeTrail[min(n-1,j+3)],u=(clock-a.b)/.85;
        const ang=Math.atan2((c.y-b.y)/aspectAt(a.y),c.x-b.x);
        dx=mix(dx,-sin(ang),j===n-1?1:.3);dy=mix(dy,cos(ang),j===n-1?1:.3);
        const span=side*(9+u*77)*a.power;
        const X=a.x+dx*span,Y=a.y+dy*span*aspectAt(a.y);
        if(j<n-1&&Math.hypot(x-X,y-Y)<45){
          g.globalAlpha=(1-u)*.51*a.power;
          seg(x,y,X,Y,'#7fefff',4.8*(1-u)+.3);
          g.globalAlpha=clamp(g.globalAlpha*1.4);
          seg(x,y-1,X,Y-1,'#ecffff',1.3+sin(j*1.53)*.58);
          if(j%2===0)oval(X+sin(j*8)*3,Y+sin(j*55)*3,2.4,1.4,'#eaffff')
        }
        x=X;y=Y
      }
    }
  }

  function impactPass(t){
    g.save();g.lineCap='round';
    g.save();g.clip(shore);
    rings=rings.filter(p=>clock-p.b<p.life);
    for(const p of rings){
      const u=(clock-p.b)/p.life;if(u<0)continue;
      const R=radius(p,u),a=pow(1-u,.9)*min(1,.41+.71*p.scale);
      ringLight(p.x,p.y,R,a,p.seed+t*1.88,p.gold,p.scale<.4?.65:1);
      if(p.scale>.55&&R>29)ringLight(p.x,p.y,R-17,a*.68,p.seed+t*1.55,false,.83)
    }
    wakeRidge();g.restore();
    for(let j=crowns.length-1;j>=0;j--){
      const c=crowns[j],u=(clock-c.b)/c.life;
      if(u>=1){crowns.splice(j,1);continue}
      spray(c,u)
    }
    for(let j=froth.length-1;j>=0;j--){
      const p=froth[j],u=(clock-p.b)/p.life;
      if(u>=1){froth.splice(j,1);continue}
      const d=p.life*u*(1-u*.52),x=p.x+p.px*d,y=p.y+p.py*d;
      g.globalAlpha=1-u;oval(x,y,p.size*1.57,p.size*.69,'#b5faff');
      oval(x,y-.6,p.size,.68,'#ffffff')
    }
    g.globalAlpha=1;
    for(let i=grain.length-1;i>=0;i--){
      const p=grain[i],u=clock-p.b;if(u<0)continue;
      if(u>p.life){
        if(p.secondary)ripple(p.x+p.vx*p.life,p.y+p.vz*p.life,.11+.041*p.sz);
        grain.splice(i,1);continue
      }
      const x=p.x+p.vx*u,base=p.y+p.vz*u,h=u*(p.h-515*u),y=base-h;
      if(p.sz>2&&h<63){
        g.globalAlpha=.33*(1-h/63);
        oval(x,base+2+h*.31,p.sz*1.24,p.sz*.53,'#a3ffff');
        g.globalAlpha=1
      }
      pearl(x,y,p.sz,p.vx,1030*u-p.h+p.vz,p.gold)
    }
    g.restore()
  }

  // Cache the tinted riverbed once per scene on devices without WebGL.
  function gildedWater(){
    if(gilt)return gilt;
    gilt=document.createElement('canvas');gilt.width=900;gilt.height=600;
    const pen=gilt.getContext('2d');
    pen.drawImage(scenery,0,0,900,600);
    pen.globalCompositeOperation='color';
    const tint=pen.createRadialGradient(415,335,40,415,335,366);
    tint.addColorStop(0,'#ff9d2af0');tint.addColorStop(.62,'#ffa730af');tint.addColorStop(1,'#ffb64000');
    pen.fillStyle=tint;pen.fillRect(0,140,900,460);
    return gilt;
  }

  function drawBreeze(t,blessing){
    const gold=blessing==='crown';
    if(river){
      try {river(t,gold)} catch {stopWater()}
    }
    g.save();g.clip(shore);
    if(gold && !river && scenery){
      g.drawImage(gildedWater(),0,0);
      g.save();g.globalCompositeOperation='screen';gleam(430,350,339,'#ffb41d8a');
      g.restore();
    }else if(blessing==='abyss'){
      g.save();g.translate(450,350);g.scale(1,.68);
      gleam(0,0,570,'#7a58ff9c');
      g.restore();
    }
    const limit=river?166:surface.width<1100?256:410;
    for(let i=0;i<limit;i++){
      const y=147+(i*72.3491)%401,d=(y-120)/469;
      const x=((i*113.13+1906-(3+d*14)*t+sin(t*1.68+i*7)*7)%978+978)%978-32;
      const b=pow(.5+.5*sin(t*(1.78+sin(i)*.51)+i*74),2);
      const warm=x<289&&y<314,moon=abs(x-781)<42+29*d;
      const a=gold?.48:moon?.59:warm?.43:river?.105:.17;
      const c=gold?'#fff4ae':warm?'#ffd388':moon?'#b9ffff':'#7bddf1';
      g.globalAlpha=a*b;
      const size=2.6+12*d+(i%7)*.69;
      oval(x,y,size,.48+d*.63,c,.046*sin(i*77+t));
      if(moon||warm)oval(x-6,y+2.36,size*.38,.82,c)
      if(gold && !river){
        const reflected=455-89*sin(d*6+t*.29)+(x-450)*(.14+.25*d)+32*sin(i*61.6+t*1.4);
        oval(reflected,y,size*1.45,.9+d,'#fffaa4',.066*sin(i*37+t));
      }
    }
    if(blessing){
      for(let i=0;i<(gold?44:24);i++){
        const u=(i*.618+t*(.16+.024*(i%4)))%1;
        const x=35+i*193%790+sin(5*u+i)*17,y=260+i*89%302-93*u;
        const light=sin(u*PI);
        g.globalAlpha=light;
        if(i%3===0)star(x,y,light*(5+i%5),gold);
        else oval(x,y,1.1+i%2,2.1,gold?'#fff5b4':'#cefdff');
      }
    }
    g.restore()
  }

  function oval(x,y,w,h,col,tilt=0,line=0){
    g.beginPath();g.ellipse(x,y,w,h,tilt,0,PI*2);
    if(line){g.lineWidth=line;g.strokeStyle=col;g.stroke()}
    else{g.fillStyle=col;g.fill()}
  }

  function seg(x,y,u,v,color,w){
    g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.strokeStyle=color;g.lineWidth=w;g.stroke()
  }

  function gleam(x,y,r,shade){
    const f=g.createRadialGradient(x,y,0,x,y,r);f.addColorStop(0,shade);f.addColorStop(1,'transparent');
    g.fillStyle=f;g.fillRect(x-r,y-r,2*r,2*r)
  }

  function star(x,y,r,gold){
    if(r<.25)return;
    g.save();g.translate(x,y);g.scale(r,r);
    gleam(0,0,2.3,gold?'#ffb129ed':'#81efffa3');
    g.fillStyle=gold?'#fff7ba':'#edfcff';g.beginPath();g.moveTo(0,-1.4);
    g.quadraticCurveTo(.1,-.1,1,0);g.quadraticCurveTo(.1,.1,0,1.4);g.quadraticCurveTo(-.1,.1,-1,0);g.quadraticCurveTo(-.1,-.1,0,-1.4);g.fill();g.restore()
  }

  // Above the trophy, clear of the tallest fish. Stars fan out once on
  // landing, then settle into an arc around the illustration.
  const diadem=new Path2D('M-43 22L-57 -22Q-23 15 -29 -24Q-18 -5 0 -39Q18 -5 29 -24Q23 15 57 -22L43 22Q0 33 -43 22Z');
  function blessingReveal(t,age,gold){
    const u=calm.matches?1:ease(clamp(age/1.05)),rise=1-(1-u)**3;
    const light=gold?'#fff5c0':'#c8f6ff',glow=gold?'#ffb31cde':'#8864ffcf';
    g.save();g.translate(450,265);
    g.globalAlpha=rise;
    for(let j=0;j<28;j++){
      const a=PI*(j/27*1.23-.115),r=rise*(320+sin(j*39)*43);
      const x=r*cos(a),y=-(r*.63-44*(1-rise))*sin(a)+6*cos(t+j);
      star(x,y,3+3*sin(2*t+j*7)+7*(1-u)+(j%4===0?5:0),gold);
    }
    g.translate(0,-201+39*(1-rise));
    const scale=.56+.44*rise+.075*sin(u*PI);
    g.scale(scale,scale);
    gleam(0,0,100,'#001237ef');
    g.lineJoin='round';
    for(const side of [-1,1]){
      g.save();g.scale(side,1);
      const edge=gold?55:31;
      g.beginPath();g.moveTo(edge,13);g.quadraticCurveTo(103,28,151,0);
      g.quadraticCurveTo(103,20,edge,8);
      g.fillStyle=light;g.fill();
      star(158,0,9,gold);star(180,-5,4,gold);
      g.restore();
    }
    gleam(0,0,73,glow);
    if(gold){
      const metal=g.createLinearGradient(0,-30,0,30);
      metal.addColorStop(0,'#fffbd1');metal.addColorStop(.47,'#ffe076');
      metal.addColorStop(.76,'#e27e08');metal.addColorStop(1,'#fffda8');
      g.lineWidth=9;g.strokeStyle='#693007';g.stroke(diadem);
      g.fillStyle=metal;g.fill(diadem);
      g.lineWidth=3;g.strokeStyle=light;g.stroke(diadem);
      g.beginPath();g.moveTo(-42,11);g.quadraticCurveTo(0,20,42,11);g.stroke();
      for(const x of [-57,0,57])star(x,x?-24:-40,x?8:11,true);
    }
    // A sapphire set into the crown, or the larger violet abyss pearl.
    const r=gold?13:26;
    oval(0,5,r+4,r+5,'#542a31');
    oval(0,4,r+3,r+3,light);
    const gem=g.createRadialGradient(-r*.3,4-r*.4,1,0,4,r);
    gem.addColorStop(0,'#eaffff');gem.addColorStop(.29,gold?'#00e8f5':'#bc94ff');
    gem.addColorStop(.8,'#0c276e');gem.addColorStop(1,'#4ce3ff');
    oval(0,4,r,r,gem);
    star(-r*.57,4-r*.67,6+sin(t*3),false);
    g.restore();
  }

  function maple(x,y,s,angle,tilt,variant){
    g.save();g.translate(x,y);g.scale(s,s*tilt);g.rotate(angle);
    g.fillStyle=['#ffac39','#ff6029','#e83818','#f98322'][variant%4];
    g.beginPath();g.moveTo(0,4);
    for(let i=-3;i<=3;i++){
      const a=i*.59,r=10-abs(i)*1.56;
      g.lineTo(sin(a-.29)*3,2-cos(a-.29)*3);
      g.lineTo(sin(a)*r,1-cos(a)*r)
    }
    g.closePath();g.fill();
    seg(0,7,.2,-4,'#ffce65',.76);
    g.restore()
  }

  function glowbug(x,y,t,scale){
    const u=.5+.5*sin(t);
    g.save();g.translate(x,y);g.scale(scale,scale);
    gleam(0,0,18+u*10,'rgba(195,255,39,'+(.21+.55*u)+')');
    oval(0,0,1.6+1.4*u,1.6+1.4*u,'#f6ff9f');g.restore()
  }

  function dragonfly(x,y,s,a,t){
    g.save();g.translate(x,y);g.rotate(a);g.scale(s,s);
    const l=.71+.25*cos(t*34);
    for(const k of [-1,1]){
      oval(-1,k*8*l,9*l,2.7,'#defffea8',k*1.22);
      oval(5,k*8*l,8.3*l,2.3,'#fafec3bd',k*.9)
    }
    seg(-4,0,14,0,'#132e36',2.6);seg(-3,-.5,12,-.5,'#71dfbd',1.3);
    oval(-5,0,2.7,2.9,'#142937');oval(-5,-1,1.4,.85,'#e8e567');g.restore()
  }

  function ambient(t){
    if(daytime===0){
      for(let k=0;k<7;k++){
        const x=110+k*114+sin(t*.14+k*7.3)*62,y=192-k*3+sin(t*.2+k*3.71)*6;
        g.save();g.translate(x,y);g.scale(1,.099+.026*cos(k*7));gleam(0,0,211,'#fff8e63c');g.restore()
      }
      gleam(810,65,116,'#ffef9652');
    }
    const sun=daytime===0||daytime===2&&season===2;
    g.save();g.clip(shore);
    for(let i=0;i<46;i++){
      const x=769+sin(i*39.3)*(19+i*.98)+10*cos(.5*t+i),y=146+(i*97%291);
      const a=pow(.5+.5*sin(i*41+t*2.9),3);
      g.globalAlpha=.7*a;oval(x,y,3+i%14,.46+i%3*.3,sun?'#fff5be':'#c9ffff');
      if(i%3===0)star(x,y,4.5*a,sun)
    }
    g.restore();
    g.globalAlpha=1;
    if(season===3){
      for(let i=0;i<128;i++){
        const z=.4+(i%11)*.16;
        const y=(i*96.845+t*(20+z*18))%635-18,x=(i*47.4632+100+sin(t*.69+32*i)*12+y*.148)%940-20;
        g.globalAlpha=.44+.2*z;
        if(i%11===0)gleam(x,y,5.7,'#ecfcffbc');
        oval(x,y,z,z*1.21,'#f0fbff',-.18)
      }
    }else if(season===1){
      if(daytime===2){
        for(let j=0;j<39;j++){
          const v=(j%3)/2;
          const x=80+((j*879.17)%749)+cos(t*.58+j*63)*51,y=238+v*193+sin(t*.54+8*j)*61;
          glowbug(x,y,t*1.85+j*7,.68+v*.38)
        }
      }else{
        for(let j=0;j<3;j++){
          const a=t*.56+j*4.91,x=114+j*301+88*cos(a),y=320+46*j+29*sin(t*.92+j*17);
          dragonfly(x,y,.69+.16*j,sin(a)<0?PI-.14:.14,t+j)
        }
      }
    }
    else for(let j=0;j<(season===2?14:24);j++){
      const u=(j*.371+t*.057)%1;
      const landing=.61+.17*(j%5)/4,w=min(u,landing),d=u-w;
      const x=(j*133%216)+w*360+sin(j+t-d/.057+w*16)*24-d*203,y=w*380-8+d*42;
      g.globalAlpha=clamp((1-u)*5)*.88;
      if(d>0&&d<.063)ringLight(x,y,3+d*339,(1-d/.063)*.61,t+j,false,.62);
      if(season===2)maple(x,y,.68+(j%4)*.13,t*.62+j*5.6,d>0?.37:.82+.18*cos(t+j),j);
      else oval(x,y,1.6+j%4,d>0?1.13:.65+abs(sin(t*1.7+j))*1.65,'#ffd0d5',d>0?.11*sin(t+j):t*1.5+j)
    }
    g.globalAlpha=1;
  }

  // The hooked outline is one closed polygon in a 256 × 112 viewBox. Bend
  // progressively toward its tail, caching only poses for the current shape.
  let outline,vertices;
  const poses=new Map();
  function swimPose(d,beat){
    if(d!==outline){
      outline=d;
      vertices=d.slice(1,-1).trim().split(/\s+/).map(Number);
      poses.clear();
    }
    const bend=round(beat*2)/2;
    if(poses.has(bend))return poses.get(bend);
    const path=new Path2D();
    for(let i=0;i<vertices.length;i+=2){
      const x=(vertices[i]-128)*110/256;
      const y=(vertices[i+1]-56)*110/256+bend*clamp((x+5)/60)**2;
      if(i)path.lineTo(x,y);else path.moveTo(x,y);
    }
    path.closePath();
    poses.set(bend,path);
    return path;
  }

  function shadow(x,y,size,turn,t,gold=false,silhouette){
    g.save();g.translate(x,y);g.rotate(turn);g.scale(size/110,size/110);
    if(silhouette&&turn>PI/2)g.scale(1,-1);
    const beat=sin(t*5.4)*9;
    g.globalAlpha=gold?.58:.72;
    const body=g.createLinearGradient(0,-18,0,22);
    body.addColorStop(0,gold?'#b19343':'#10546a');body.addColorStop(.29,gold?'#726125':'#07324c');body.addColorStop(1,'#021b30');
    g.fillStyle=body;
    if(silhouette){
      const path=swimPose(silhouette,calm.matches?0:beat);
      g.fill(path);g.clip(path);
    }else{
      g.beginPath();g.moveTo(-48,0);
      g.bezierCurveTo(-44,-13,-25,-16,-15,-15);
      g.lineTo(-6,-23);g.lineTo(-3,-14);
      g.quadraticCurveTo(11,-14,36,beat*.36-3);
      g.quadraticCurveTo(44,beat*.8-4,56,beat-14);g.lineTo(52,beat+1);g.lineTo(56,beat+14);
      g.quadraticCurveTo(43,beat*.75+5,36,beat*.36+3);
      g.quadraticCurveTo(7,17,-6,14);g.lineTo(-5,21);g.lineTo(-18,14);
      g.quadraticCurveTo(-41,13,-48,0);g.fill();
      g.clip();
    }
    g.globalAlpha=.24;oval(-19,-8,18,1.8,gold?'#f8d65d':'#46a4b3',-.09);
    for(let j=0;j<21;j++){
      g.globalAlpha=.127+.11*cos(j*13+t*3);
      oval(40*sin(j*13+t*.55),((j*7)%31)-15,12+j%11,.65+sin(j+t)*.28,j%4===1?'#88ebff':'#068398',-turn)
    }
    g.restore();
  }

  function gathering(i,t,pts){
    const [x,y]=pts[i];
    const count=season===1?(daytime===2?18:5):season===0?34:18;
    for(let j=0;j<count;j++){
      const u=(t*.048+j*.381966)%1;
      const a=u*2*PI,r=93+24*cos(j*44.5);
      const px=x+r*cos(a),py=y+.37*r*sin(a)+sin(t+j*18)*4;
      if(season===1){
        if(daytime===2)glowbug(px,py-3+sin(t+j)*6,t*3+3.42*j,1.16);
        else dragonfly(px,py-7,1.16,a+PI*.48,t+j);
        continue
      }
      if(season===2){maple(px,py,1.57,a+t*.33,.61,j);continue}
      if(season===3){
        g.save();g.translate(px,py);g.rotate(.15*sin(j+t*.67));g.scale(1.08+j%3*.18,.74);
        g.beginPath();g.moveTo(-12,0);g.lineTo(-3,-6);g.lineTo(13,-3);g.lineTo(5,6);g.lineTo(-8,4);g.closePath();
        g.fillStyle='#b6ebffbf';g.fill();g.strokeStyle='#ecffffea';g.lineWidth=1.44;g.stroke();
        if(j%3===0)star(2,-4,3+1.6*sin(t*3+j),false);
        g.restore();continue
      }
      g.save();g.translate(px,py);g.rotate(a+sin(j*13.1+t*.56)*.54);g.scale(.79+(j%4)*.12,.69+(j%3)*.11);
      if(j%4===0)gleam(0,0,20,'#ffabceaa');
      g.beginPath();g.moveTo(-9,0);g.quadraticCurveTo(3,-9,9,-2);g.lineTo(6,0);
      g.lineTo(9,2);g.quadraticCurveTo(3,9,-9,0);g.fillStyle=j%3===0?'#ff91b1':'#ffd4e6';g.fill();
      g.restore()
    }
  }

  function pool(i,t,pts,blossom,golden){
    const [x,y]=pts[i],gold=i===2&&golden;
    g.save();g.translate(x,y);
    if(gold){g.save();g.scale(1,.44);gleam(0,0,124,'#ffe552a8');g.restore()}
    if(!i){
      shadow(-27+sin(t*1.1)*15,5+6*cos(.7*t),blossom===i?104:66,.2+.2*sin(t),t);
      shadow(26+sin(t*1.1)*19,-12,45,.17+.16*sin(t),t+.5);
      shadow(14+sin(t*1.2)*15,19,49,.05+.23*sin(t),t+.1)
    }else shadow(15*sin(t*.78),3*cos(t),blossom===i?190:gold?127:157,(gold?.19:-.16)+sin(t*.8)*.18,t,gold);
    g.restore();
    for(let r=0;r<3;r++){
      const u=(r/3+t*(gold?.39:.31)+i*.134)%1,R=24+u*(i===1?99:84);
      ringLight(x,y,R,sin(u*PI)*(gold?.92:.62),t+r*4,gold,gold?1.1:.93);
    }
    g.save();g.translate(x,y);
    for(let j=0;j<(gold?16:5);j++){
      const a=j*2.4+t*.17,R=(gold?52:58)+j%4*11;
      const b=.5+.5*sin(3*t+j*9);
      star(cos(a)*R,sin(a)*R*.36-b*(gold?11:0),gold?1.5+7.2*b:1+b*2.8,gold);
    }
    g.restore();
  }

  function rod(tx,ty,bend,lx,ly,slack,red,index,t){
    g.save();g.lineJoin='round';g.lineCap='round';
    g.strokeStyle=red?'#ffb6a0':'#fffae6da';g.lineWidth=red?2.8:1.55;
    g.beginPath();g.moveTo(tx,ty);g.quadraticCurveTo((tx+lx)*.5-9*slack,(ty+ly)/2+47*slack,lx,ly);g.stroke();
    drawRiverRod(g,index,tx,ty,bend,t);
    g.restore();
  }

  function bob(x,y,tilt,s,color){
    g.save();g.translate(x,y);g.rotate(tilt);g.scale(s,s);
    g.shadowColor='#061721';g.shadowBlur=4;
    seg(0,-31,0,13,'#212129',4);oval(0,-9,11,17,'#452119');g.shadowBlur=0;
    oval(0,-9,10,16,'#fff3c3');g.beginPath();g.ellipse(0,-10,10,15,0,PI,2*PI);g.fillStyle=color;g.fill();
    const sheen=g.createLinearGradient(-10,0,10,0);
    sheen.addColorStop(0,'#52303788');sheen.addColorStop(.25,'#fffbd833');
    sheen.addColorStop(.52,'#fff2e500');sheen.addColorStop(1,'#411b257d');
    oval(0,-9,10,16,sheen);
    seg(-10,-9,10,-9,'#70251a',2.2);oval(-4,-18,2,4,'#fff5b4',.46);
    oval(0,-31,3.1,4.1,color);g.restore()
  }

  function tackle(t,{phase,age,fishX=450,fishY=300,grab=0,rodIndex=0,specialBait}){
    const idle=phase==='aim',flight=phase==='throw',w=clamp(age/.63),u=idle?0:flight?ease(w):1;
    const kick=calm.matches?0:flight?sin(w*PI):0;
    const running=phase==='dash',fighting=['dash','reel','rest'].includes(phase);
    const dip=phase==='nibble'?pow(sin(age*PI*3),4)*15:0;
    const hit=phase==='hook',lift=hit?22:0;
    const onWater=phase==='wait'||phase==='nibble',wave=onWater?sin(t*5.7)*1.53:0;
    const x=mix(552+sin(t*1.6)*9,fishX,u),y=mix(472+sin(t*2.2)*4,fishY,u)-kick*214+dip+wave;
    const tx=mix(550,688+(fishX-600)*.21,u)+kick*116-38*grab;
    const ty=mix(309+4*sin(t*2.2),157+(fishY-265)*.32,u)-kick*141+dip+lift+grab*97;
    const visible=!hit&&!fighting;
    rod(tx,ty,grab*166+kick*94+lift,x,y-(visible?31:0),fighting||hit?0:flight?kick*.8:.42,running,rodIndex,t);
    const color=baitColors[specialBait]||'#ff4825';
    if(visible){
      if(onWater){
        const level=fishY+1+wave;
        for(let j=0;j<10;j++){
          g.globalAlpha=.46*(1-j*.077)*clamp(1-dip/18);
          oval(x+sin(j*3+t*4)*3.5,level+4+j*2.44,10-j*.79,1.13,j<3?'#ffedac':color);
        }
        g.globalAlpha=1;
        oval(x,level+2,15,3,'#07233275');
        g.save();g.beginPath();g.rect(x-21,level-71,42,73);g.clip();bob(x,y,.065*sin(3.7*t),1,color);g.restore();
        ringLight(x,level+2,14+sin(t*5),.92,t,false,.86);
        const w=(t*.79)%1;ringLight(x,level+2,18+38*w,.51*sin(w*PI),t);
      }else bob(x,y,idle?.09*sin(t*1.6):kick*.9, idle?1.14:1,color);
    }
    if(hit)ringLight(x,y,17+sin(t*5)*2,.85,t);
  }

  function paintFrame(frame) {
    const {phase,age,spot,aimX,aimY,fishX,fishY,drawn=0,dash=1,grab=0,pts,blossom=-1,bonus,golden,bite=.8}=frame;
    const t=calm.matches?1:clock;
    g.setTransform(surface.width/900,0,0,surface.height/600,0,0);
    g.clearRect(0,0,900,600);
    drawBreeze(t,frame.blessing);
    ambient(t);
    const atRest=phase==='catch'||phase==='leviathan'||phase==='miss';
    if(phase==='aim'){
      for(let i=0;i<pts.length;i++)pool(i,t,pts,blossom,golden);
      if(pts[blossom])gathering(blossom,t,pts);
    }else if(!atRest){
      if(bonus&&pts[spot])gathering(spot,t,pts);
      const chase=phase==='wait'?1-clamp(age/max(.01,bite)):phase==='throw'?1:0;
      const frenzy=phase==='dash',fighting=frenzy||phase==='reel'||phase==='rest';
      const ang=frenzy?(dash===1?PI-.26:.26):.14+cos(2*t)*.16;
      if(fighting)traceMotion(fishX,fishY,frenzy,phase==='reel'&&grab>.25);
      const silhouette=fighting&&frame.silhouette;
      shadow(fishX+chase*100+17,fishY+5+sin(3*t)*4,silhouette?138:spot?128+drawn*61:66,ang,frenzy?t*2:t,spot===2&&golden,silhouette);
      if(chase>0||phase==='nibble')ringLight(aimX,aimY,41+9*cos(3*t),.47,t);
    }
    impactPass(t);
    if(!atRest)tackle(t,frame);
    if(phase==='catch'&&frame.reveal)blessingReveal(t,age,frame.reveal==='crown');
  }

  function render(frame) {
    if(disposed)return;
    if(frame.clock<clock)reset();
    clock=frame.clock;
    const idle=frame.phase==='aim'||frame.phase==='miss'||frame.phase==='catch'||frame.phase==='leviathan';
    // Lower the cost of the two composited canvases on small screens. Keep strikes immediate.
    const width=scene.clientWidth<480?900:1350;
    if(surface.width!==width||surface.height!==width*2/3){
      surface.width=width;
      surface.height=width*2/3;
      dirty=true;
    }
    const still=idle&&calm.matches&&!rings.length&&!crowns.length&&!grain.length&&!froth.length&&!wakeTrail.length;
    const key=still?[frame.phase,frame.golden,frame.blessing,frame.reveal,frame.blossom,frame.pts,frame.rodIndex,frame.specialBait].join(':'):'';
    if(!dirty&&frame.phase===lastPhase&&lastCalm===calm.matches){
      if(still&&lastStatic===key)return;
      if(clock-lastPaint<(idle?.031:.015))return;
    }
    lastStatic=key;
    lastPhase=frame.phase;
    lastCalm=calm.matches;
    lastPaint=clock;
    dirty=false;
    paintFrame(frame);
  }

  function reset() {
    clock=0;
    lastPaint=-1;
    dirty=true;
    for(const particles of [grain,rings,crowns,wakeTrail,froth])particles.length=0;
    g.setTransform(1,0,0,1,0,0);
    g.clearRect(0,0,surface.width,surface.height);
  }

  function dispose() {
    if(disposed)return;
    disposed=true;
    flow?.removeEventListener('webglcontextlost',contextLost);
    flow?.removeEventListener('webglcontextrestored',bootRiver);
    reset();
    stopWater();
    scenery=gilt=null;
  }

  return {setView,render,splash,ripple,reset,dispose};
}
