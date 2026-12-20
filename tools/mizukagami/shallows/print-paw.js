'use strict';
// Local +Y runs down the paw towards the toes. The camera looks down on
// the sheet, with the wrist pivot about one palm radius behind the seal.
window.createPrintPaw=function(kit,renderer,coatId=window.lakeLink?.coat?.()){
  const T=THREE,{PI,sin,cos,max,min}=Math;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-200,200,200,-200,1,950);
  camera.position.z=600;
  const random=kit.rng(93871),V=(...p)=>new T.Vector3(...p);
  const clamp=x=>max(0,min(1,x));
  function ease(a,b,x){const u=clamp((x-a)/(b-a));return u*u*(3-2*u);}
  const mix=(a,b,u)=>a.map((x,k)=>x+(b[k]-x)*u);
  if(!Number.isInteger(coatId)||coatId<0||coatId>5)coatId=0;
  const white=coatId===1,black=coatId===2,silver=coatId===3,calico=coatId===4,tux=coatId===5;
  // The offscreen shader takes sRGB bytes. Match the sleeve and mittens
  // of the walking rig, including dark toes on the black cat alone.
  const ivory=black?[55,54,68]:white?[255,252,252]:[255,243,229],coal=[36,34,46];
  const base=silver?[174,171,177]:[246,152,63],sun=silver?[200,196,193]:[255,196,149];
  const bandColor=silver?[39,35,44]:[103,36,16];
  const toeShade=black?[23,21,32]:white?[175,166,180]:[171,126,93];
  const coat=new T.ShaderMaterial({
    vertexColors:true,side:T.DoubleSide,
    vertexShader:`
      varying vec3 hue;
      void main(){
        vec3 n=normalize(normalMatrix*normal);
        float sun=dot(n,normalize(vec3(-.61,.82,.78)));
        float edge=1.-abs(n.z);
        vec3 key=vec3(.39,.29,.25)+vec3(.61,.69,.75)*smoothstep(-.87,.96,sun);
        float rim=edge*edge*smoothstep(-.85,.8,sun);
        hue=color*key+vec3(.26,.215,.15)*rim+vec3(.04,.067,.09)*edge;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 hue;
      void main(){gl_FragColor=vec4(hue,1.);}
    `
  });
  const leg=new T.Group(),paw=new T.Group(),digits=[];
  scene.add(leg);leg.add(paw);
  const wrist=-36;
  paw.position.y=wrist;
  // Sample each surface both for the undercoat and for its tapered guard hairs.
  function pelt(parent,point,dye,rows,columns,hairs,length){
    const n=(rows+1)*(columns+1),count=n+3*hairs;
    const xyz=new Float32Array(3*count),norm=new Float32Array(3*count),rgb=new Float32Array(3*count);
    const faces=new (count>65535?Uint32Array:Uint16Array)(6*rows*columns+3*hairs);
    let i=0,f=0;
    function add(p,N,c,k){
      p.toArray(xyz,i);N.toArray(norm,i);
      for(let j=0;j<3;j++)rgb[i++]=c[j]*k/255;
    }
    const at=(u,a)=>{
      const p=point(u,a);
      const d=point(u-.0005,a).sub(point(u+.0005,a)).normalize();
      const side=point(u,a+.001).sub(point(u,a-.001)).normalize();
      const N=V().crossVectors(d,side).normalize();
      return {p,d,side,N,c:dye(p,a,u)};
    };
    for(let j=0;j<=rows;j++)for(let k=0;k<=columns;k++){
      const {p,N,c}=at(.0001+.9998*j/rows,2*PI*k/columns);
      add(p,N,c,.92+.14*random());
      if(j&&k){
        const a=j*(columns+1)+k,b=a-columns-1;
        faces[f++]=b-1;faces[f++]=b;faces[f++]=a;
        faces[f++]=a;faces[f++]=a-1;faces[f++]=b-1;
      }
    }
    for(let k=0;k<hairs;k++){
      const {p,N,d,side,c}=at(.006+.988*random(),2*PI*random());
      const grain=sin(.16*p.x+sin(p.z*.19)+p.y*.034);
      const l=length*(.24+random()*.83),s=.34*grain+.59*(random()-.5);
      const tip=p.clone().addScaledVector(d,l).addScaledVector(side,l*s).addScaledVector(N,l*(.26+random()*.42));
      const w=.38+.73*random(),shade=.76+.38*random();
      N.addScaledVector(side,(random()-.5)*.53).normalize();
      add(p.clone().addScaledVector(side,-w),N,c,shade*.8);
      add(p.addScaledVector(side,w),N,c,shade);
      add(tip,N,c,shade*1.22);
      faces[f++]=n+3*k;faces[f++]=n+3*k+1;faces[f++]=n+3*k+2;
    }
    const geo=new T.BufferGeometry();
    for(const [name,arr] of [['position',xyz],['normal',norm],['color',rgb]])geo.setAttribute(name,new T.BufferAttribute(arr,3));
    geo.setIndex(new T.BufferAttribute(faces,1));
    parent.add(new T.Mesh(geo,coat));
  }
  function sleeve(p,a){
    if(white||black)return ivory;
    const {x,y,z}=p;
    // Only the last few centimetres of the sleeve cross the lower edge of
    // the paper. Keep the cuff and tabby rings visible above the wrist.
    const cuff=y-5*cos(3*a)-4*sin(x*.23)-9*cos(a);
    if(tux)return mix(coal,ivory,ease(-42,-20,cuff));
    if(calico){
      const patch=.67*sin(.047*x-.012*y)+.89*cos(.024*z-.006*y)+.23*sin(.07*x-.043*z);
      const orange=ease(-.36,.49,patch-.038*x);
      const bib=max(ease(-30,-6,cuff),ease(.46,.11,Math.abs(patch)));
      return mix(mix(coal,base,orange),ivory,bib);
    }
    const band=y+10*sin(a*2+.82)+4*cos(a*4+y*.019)+1.4*sin(x*.32+cos(.13*y));
    const centre=sin(.091*band+.24+.004*y*cos(.03*y));
    const warm=mix(base,sun,.24+.21*cos(2*a)+.1*sin(y*.15));
    const marked=mix(warm,bandColor,ease(.34,.98,centre)*(.79-.17*sin(a*3+y*.05)));
    return mix(marked,ivory,max(ease(-23,12,cuff),ease(-.15,-.84,z/40)*.83));
  }
  // The leg tapers into the wrist. Off-axis bands follow its curvature.
  pelt(leg,(u,a)=>{
    const y=-350+346*u,r=36+24*(1-u)+2*sin(14*u);
    const tuck=1-ease(.905,1,u);
    return V(sin(a)*r*tuck+4*cos(u*4.8),y,cos(a)*r*tuck+23*(1-u)-8*ease(.88,1,u));
  },sleeve,137,88,15300,15);
  pelt(paw,(u,a)=>{
    const v=(u-.5)*PI,y=60*sin(v)-10;
    return V((51+3*sin(v))*cos(v)*sin(a),y-wrist,(40+3*sin(v))*cos(v)*cos(a)+1);
  },(p,a)=>sleeve(V(p.x,p.y+wrist,p.z),a),56,74,6300,9);
  for(const x of [-38,-13.2,13.2,38]){
    const outer=Math.abs(x)>20,toe=new T.Group();
    paw.add(toe);digits.push({toe,x,outer});
    pelt(toe,(u,a)=>{
      const v=PI*(u-.5);
      return V((outer?17:18)*cos(v)*sin(a),(outer?26:29)*sin(v),22*cos(v)*cos(a));
    },(p,a)=>mix(toeShade,ivory,.37+.63*ease(-16,7,p.y)*(.72+.28*cos(a))),24,36,1040,5.5);
  }
  const size=400;
  const layer=createCatLayer(renderer,size);
  function draw(canvas,t,form=0){
    const ctx=canvas.getContext('2d');
    ctx.clearRect(0,0,canvas.width,canvas.height);
    if(t<=0||t>=1)return;
    const grown=clamp(form*.5),width=1+.15*grown,length=1+.11*grown;
    // All six trajectories plant the pads on the same seal at t=.49.
    // The calico tests the spot before committing, the black cat reaches
    // early, and the white cat rests its weight for a little longer.
    const arrive=ease(0,black?.285:calico?.246:white?.445:.39,t);
    const leave=ease(white?.734:black?.643:.675,1,t);
    const press=ease(white?.34:.405,.49,t)-ease(white?.658:.602,white?.728:.69,t);
    let lift=1-ease(.32,.474,t)+ease(white?.66:.605,white?.81:.77,t);
    let h=390*(1-arrive+leave),roll=0,spread=0;
    if(calico){
      const tap=ease(.16,.257,t)-ease(.257,.338,t);
      lift-=.88*tap;h+=23*(ease(.25,.337,t)-ease(.337,.452,t));
      spread=.58*tap;
    }else if(black){
      const chase=ease(.09,.235,t)-ease(.25,.439,t);
      h-=19*chase;roll=-.19*chase;spread=chase;
    }else if(silver){
      // Pause over the paper and angle the wrist before lowering it.
      h+=37*(ease(.08,.28,t)-ease(.31,.451,t));
      roll=.27*sin(5*PI*t)*lift;
    }else if(tux){
      roll=.29*sin(8*PI*t)*lift;
      spread=lift*(.5-.5*cos(13*PI*t));
    }else if(!white){
      // A small kneading motion distributes the weight from side to side.
      roll=.12*sin(5*PI*t)*lift;
      spread=.34*sin(9*PI*t)*lift;
    }
    const twist=.665+(white?.072:.17)*sin(2*PI*t)*lift+roll*(1-.19*grown);
    const x=h*sin(twist)+lift*7,y=-h*cos(twist)+lift*8;
    leg.scale.set(width,length,width);
    leg.position.set(x,y,lift*64);leg.rotation.z=twist;
    paw.rotation.x=.49*lift-.055*press;
    paw.rotation.y=-.22*lift;
    paw.scale.set(1+.07*press,1+.036*press,1-.24*press);
    for(const {toe,x,outer} of digits){
      const flex=coatId===0?sin((t-.49)*PI*10)*press*x/38:0;
      toe.position.set(x*(1+.044*press+.15*spread),(outer?17:33)-wrist+1.5*press+3*flex,-1);
      toe.rotation.z=-.005*x*(1+.44*press+.66*spread);
      toe.rotation.x=.38*lift+.23*flex;
    }
    layer.paint(scene,camera,ctx);
    ctx.save();ctx.globalCompositeOperation='destination-over';
    ctx.translate(200+x+4+lift*23,200-y+6+lift*25);ctx.rotate(-twist);ctx.scale(width,length);
    function shadow(y,w,h,opacity){
      ctx.save();ctx.translate(0,y);ctx.scale(w,h);
      const gradient=ctx.createRadialGradient(0,0,0,0,0,1);
      gradient.addColorStop(0,'rgba(45,18,6,'+opacity+')');
      gradient.addColorStop(.62,'rgba(45,18,6,'+opacity*.7+')');
      gradient.addColorStop(1,'rgba(45,18,6,0)');
      ctx.fillStyle=gradient;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    shadow(-8,73+25*lift,82+24*lift,.53-.31*lift);
    shadow(173,78+17*lift,215,.29-.1*lift);
    ctx.restore();
  }
  return {draw,dispose(){scene.traverse(o=>o.geometry?.dispose());coat.dispose();layer.dispose();}};
};
