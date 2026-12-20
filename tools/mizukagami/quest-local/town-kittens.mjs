// Live miniatures on the same depth-sorted layer as the adventurers.
// One transparent WebGL canvas for the whole town. Each visible seat keeps
// just its last frame, never a copy of another player's save or their rig.
import '../vendor/three.min.js';
import '../kit.js';
import '../kitten.js';

const {sin,cos,PI,min,max}=Math;
const ease=x=>{x=max(0,min(1,x));return x*x*(3-2*x);};
const bearings={up:PI,down:0,right:PI/2,left:-PI/2};
const span=1, foot=.705;
const speeds=[1.74,2.04,1.29], durations=[3.25,2.96,4.04];
const tiles=new Map(), models=new Map();
let lens, sun, fill, rim, scene, renderer, kit;

function studio(){
  const T=window.THREE,canvas=document.createElement('canvas');
  const context=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true});
  if(!context)return false;
  renderer=new T.WebGLRenderer({canvas,context,alpha:true});
  renderer.setSize(320,320,false);
  renderer.setClearColor(0,0);
  canvas.addEventListener('webglcontextlost',()=>tiles.clear());
  scene=new T.Scene();
  lens=new T.OrthographicCamera(-span/2,span/2,span/2,-span/2,.1,6);
  const h=(foot-.5)/cos(.36);
  lens.position.set(0,h+2*sin(.36),2*cos(.36));lens.lookAt(0,h,0);
  fill=new T.HemisphereLight(0xfff8f1,0xc2a58f,1.7);
  sun=new T.DirectionalLight(0xffeed7,2.35);sun.position.set(-3,5,4);
  rim=new T.DirectionalLight(0xffe7b8,2.5);rim.position.set(3,4,-3);
  scene.add(fill,sun,rim);
  kit=window.makeKit();
  return true;
}

function model(coat,walking){
  const key=coat*2+(walking?1:0);
  if(!models.has(key))models.set(key,window.createTownKitten(kit,coat,walking));
  return models.get(key);
}

// The first response belongs to the more eager cat. The second cat
// follows the other face, then takes its turn. At contact the paws and
// noses share an explicit target in the lens, even for kitten/adult pairs.
function faceFriend(rig,cat,t){
  const m=cat.meet,{side,nose,paw,answer,listen,phase,weight}=m;
  const notice=m.waiting||m.reduced;
  const meeting=m.stage==='hello'||m.stage==='reply';
  const angle=notice?bearings[m.facing]:side*(1.01+.26*nose+.055*paw-.16*answer);
  const start=notice?restingAngle(m.homeFacing,cat.idle%16):angle;
  rig.root.rotation.y=start+(angle-start)*weight;
  const gaze=notice?0:side*(.29+.092*nose-.12*answer);
  const lookUp=(m.otherForm-cat.form)*.117;
  const width=57+cat.form*2;
  const reach=9.17+.79*cat.form;
  const gesture={
    kind:'greeting',phase,weight,side,
    hello:meeting?nose:0,paw:meeting?paw:0,
    x:side*.26*sin(phase*PI),y:-.56*sin(phase*PI),
    answer,listen,otherCoat:m.otherCoat,otherForm:m.otherForm,
    // Draw the nose tip just at the meeting point; give paws room
    // for their pads. The lens looks down by .36 radians.
    contactX:side*reach/width,
    contactY:(13.3+1.59*(m.otherForm+cat.form))/width,
    pawX:side*10.31/width,pawY:(6.1+.49*(m.otherForm+cat.form))/width,
    pitch:.36
  };
  rig.update(t,2,{lake:true,busy:true,gesture,
    yaw:gaze+.046*sin(2.14*t),lift:notice?.19:.085+lookUp+.048*cos(t*1.43)});
}

function restingAngle(facing,elapsed,turn=ease((elapsed-.7)*1.36)*ease((15.65-elapsed)*1.1)){
  const inspect=ease((elapsed-5.1)*1.8)*ease((10.9-elapsed)*1.2);
  const glance=facing==='left'?-1:facing==='down'?0:1;
  return bearings[facing]*(1-turn)+glance*(.78-.52*inspect)*turn;
}

function pose(rig,cat,walking,{time,reduced,period,season}){
  const {coat,form,facing}=cat;
  const night=period==='night',cool=season==='winter';
  sun.color.setHex(night?0xffdfaa:period==='morning'?0xffdfbf:0xffeed7);
  sun.intensity=night?2.13:2.38;
  fill.color.setHex(night?0xd3e0ff:cool?0xdcedff:0xfff8f1);
  rim.color.setHex(night||cool?0xb9e2ff:0xffe7b8);
  rim.intensity=night?4.25:2.36;
  rig.light.set(night?.68:.96,night?.71:.88,night?1.:.78);
  rig.setForm(form);
  const g=form*.5;
  const t=reduced?0:time*.001+.68*coat;
  // Slightly larger faces keep the pier's expression legible at tile scale.
  rig.head.scale.set(1.19+.066*g-.045*(form===1),1.15+.016*g,1.12+.079*g);
  const heading=bearings[facing];
  const side=facing==='left'?-1:facing==='right'?1:0;
  if(walking){
    const pace=speeds[form];
    const settle=reduced?0:ease((cat.idle-.24)/.46);
    rig.root.rotation.y=heading-side*.18*(1-settle);
    rig.update(t,0,reduced||!cat.moving?0:pace,0,1,{stride:reduced?0:cat.stride,idle:0,settle});
    // Lift the eyes into the slightly elevated town camera.
    rig.head.rotation.x-=.115;
    rig.head.rotation.y-=side*.17;
  }else if(cat.meet&&!cat.meet.home){
    faceFriend(rig,cat,t);
  }else{
    const elapsed=reduced?0:cat.idle%16;
    const start=1.04+coat*.048;
    const duration=durations[form];
    const phase=(elapsed-start)/duration;
    let gesture;
    if(phase>=0 && phase<=1){
      gesture={kind:rig.signature,phase,weight:ease(phase*6)*ease((1-phase)*5),
        x:-.83*sin(6.4*phase-1.63),y:.6+.5*cos(5.5*phase)};
    }else if(elapsed>6 && elapsed<8.65){
      gesture={kind:'groom',phase:(elapsed-6)/2.65};
    }else if(elapsed>11.2 && elapsed<14.1){
      gesture={kind:coat===1?'doze':'yawn',phase:(elapsed-11.2)/2.9};
    }
    // Sit towards the owner, then look out across the square. Even a cat
    // initially facing north can peek over a shoulder before raising a paw.
    const turn=reduced?1:ease((elapsed-.7)*1.36)*ease((15.65-elapsed)*1.1);
    const glance=side||+(facing==='up');
    rig.root.rotation.y=restingAngle(facing,elapsed,turn);
    rig.update(t,2,{lake:true,busy:true,gesture,
      yaw:-.34*glance*turn+.11*sin(1.8*t),lift:.24+.06*cos(t*1.4)});
  }
}

function paint(ctx,cat,opts){
  const portrait=ctx.canvas.id==='tabby-art';
  const slot=portrait?'portrait':cat.seat??0;
  const walking=!portrait&&(cat.moving||(!opts.reduced&&cat.idle<.7));
  const frame=tiles.get(slot),dock=typeof slot==='string'&&slot.startsWith('dock');
  const key=[cat.coat,cat.form,cat.facing,walking,cat.moving,opts.period,opts.season,opts.reduced,cat.meet?.stage,cat.meet?.side,cat.meet?.otherForm].join('/');
  // Sampling by distance in the rig keeps the paws planted even if the
  // town skips a frame. Let quiet cats breathe at a lower cadence.
  if(frame?.key===key&&(opts.reduced||opts.time-frame.time<(dock?108:cat.moving||cat.meet?23:portrait?32:48)))return frame.image;
  const rig=model(cat.coat,walking);
  pose(rig,cat,walking,opts);
  const size=portrait?320:dock?80:160;
  renderer.setViewport(0,0,size,size);
  scene.add(rig.root);
  try{renderer.render(scene,lens);}finally{scene.remove(rig.root);}
  let image=frame?.image;
  if(!image){
    image=document.createElement('canvas');
    image.width=image.height=size;
  }
  const c=image.getContext('2d');
  c.globalCompositeOperation='copy';
  c.drawImage(renderer.domElement,0,320-size,size,size,0,0,size,size);
  // A glint crosses the black cat's line of sight. The same target steers
  // its gaze and reaching paw. Never put the glint on another player's HUD.
  const g=rig.watch?.gesture;
  if(!walking&&g?.kind==='follow'&&g.weight>0){
    const x=size*(.5+.284*g.x),y=size*(.39-.126*g.y-.051*cat.form);
    c.save();
    c.globalCompositeOperation='source-over';
    c.globalAlpha=g.weight;
    const r=size*.09,glow=c.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,'#fffbe0');glow.addColorStop(.21,'#ffde87');glow.addColorStop(1,'#ffcc4500');
    c.fillStyle=glow;c.fillRect(x-r,y-r,2*r,2*r);
    c.restore();
  }
  tiles.set(slot,{image,key,time:opts.time});
  return image;
}

export function makeTownPainter(){
  if(!studio())return null;
  let warming=false;
  return (ctx,cat,opts)=>{
    if(renderer.getContext().isContextLost())return false;
    // On a first visit the six dock kittens share the field. Spread their
    // geometry builds across frames instead of blocking a movement tick.
    if(cat.seat==='dock'+cat.coat&&!models.has(cat.coat*2)){
      if(warming)return false;
      warming=true;
      requestAnimationFrame(()=>{warming=false;});
    }
    const image=paint(ctx,cat,opts);
    const width=57+cat.form*2,spread=(cat.moving?13:10)+cat.form;
    ctx.save();
    ctx.translate(cat.x,cat.y);
    ctx.save();
    ctx.scale(spread,4+cat.form*.48);
    const shadow=ctx.createRadialGradient(0,0,0,0,0,1.1);
    shadow.addColorStop(0,'#170f17d1');shadow.addColorStop(.65,'#27131c70');shadow.addColorStop(1,'#1a121700');
    ctx.fillStyle=shadow;ctx.fillRect(-1.1,-1.1,2.2,2.2);
    ctx.restore();
    ctx.imageSmoothingEnabled=true;
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,-width/2,-foot*width,width,width);
    ctx.restore();
    return true;
  };
}
