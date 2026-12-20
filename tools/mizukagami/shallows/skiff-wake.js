'use strict';
// Water displaced by the blades and the bow. The lake shader supplies the
// smooth wave slopes. The small breaking crests and beads here remain where
// the hull passed, even as the player turns or reverses.
window.createSkiffWake=function(scene,kit,post){
  const T=THREE,{sin,cos,abs,hypot,sqrt,min,max}=Math,rand=kit.rng(41177);
  const capacity=768,geo=new T.InstancedBufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, -1,1,0, 1,1,0],3));
  geo.setIndex([0,1,2,2,1,3]);
  function attribute(name){
    const a=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4);
    geo.setAttribute(name,a);a.setUsage(T.DynamicDrawUsage);return a;
  }
  const start=attribute('start'),speed=attribute('initial'),params=attribute('packet');
  const clock={value:0},light={value:new T.Vector3()};
  // The lake is resolved from colour and depth, so every visible droplet
  // must contribute depth. Clip the gaps between the filaments entirely.
  const material=new T.ShaderMaterial({
    uniforms:{clock,tint:light},side:T.DoubleSide,
    vertexShader:`
      attribute vec4 start,initial,packet;
      uniform float clock;
      varying vec2 p;
      varying vec4 phase;
      void main(){
        float age=clock-start.w,life=packet.x;
        bool bead=packet.w<.5;
        if(age<0.||age>life+(bead?.29:0.)){
          gl_Position=vec4(2.,2.,2.,1.);return;
        }
        float size=initial.w;
        p=position.xy;
        phase=vec4(packet.y,packet.z,age/life,packet.w);
        if(bead){
          // A falling bead stretches in its direction of travel. On contact
          // it changes to a capillary ring at its actual landing position.
          float a=min(life,age);
          vec3 at=start.xyz+a*initial.xyz;
          at.y-=4.905*a*a;
          if(age<life){
            vec4 eye=viewMatrix*vec4(at,1.);
            vec2 drift=(mat3(viewMatrix)*(initial.xyz-vec3(0.,9.81*a,0.))).xy;
            vec2 axis=length(drift)>.001?normalize(drift):vec2(0.,1.);
            eye.xy+=size*(vec2(axis.y,-axis.x)*p.x+axis*p.y*(1.+.29*length(drift)));
            gl_Position=projectionMatrix*eye;
          }else{
            float u=(age-life)/.29;
            phase.z=u;phase.w=1.;
            at.xz+=p*(size*1.8+.093*u);
            gl_Position=projectionMatrix*viewMatrix*vec4(at.x,.009,at.z,1.);
          }
        }else{
          float u=age/life;
          vec2 outward=initial.xz;
          vec2 centre=start.xz+outward*(age*(1.-.19*u));
          vec2 d=outward/max(.001,length(outward));
          vec2 tangent=vec2(d.y,-d.x)-d*initial.y;
          float swell=.76+.77*u;
          vec2 at=centre+size*swell*(tangent*p.x+d*.38*p.y);
          float y=.011+.012*(1.-u);
          gl_Position=projectionMatrix*viewMatrix*vec4(at.x,y,at.y,1.);
        }
      }`,
    fragmentShader:`
      uniform vec3 tint;
      varying vec2 p;
      varying vec4 phase;
      void main(){
        float u=phase.z,seed=phase.y;
        float r=dot(p,p);
        if(r>1.)discard;
        vec3 foam=vec3(.57,.92,1.05);
        if(phase.w<.5){
          float glint=max(0.,1.-6.*length(p-vec2(-.21,.37)));
          float rim=smoothstep(.33,1.,r);
          foam*=.65+.66*rim+glint*3.;
        }else if(phase.w<1.5){
          float edge=abs(sqrt(r)-.80);
          if(edge>.21*(1.-u)||cos(6.*p.x+seed)<u-.85)discard;
          foam*=.92-.56*u;
        }else{
          // Interrupted, slightly curled streaks break up into bubbles.
          float x=p.x*6.+seed;
          float centre=p.y+.23*sin(x+u*3.)+.095*sin(2.91*x-u*5.);
          float teeth=.55+.28*cos(x*2.-u*7.)+.17*cos(x*4.4+seed);
          float width=(.12+.54*teeth)*(1.-u*u)*(1.-r);
          if(abs(centre)>width&&abs(centre-.55)>.29*width)discard;
          foam*=.66+.6*teeth-.31*u;
        }
        gl_FragColor=vec4(foam*phase.x*tint,1.);
      }`
  });
  const wash=new T.Mesh(geo,material);
  wash.name='櫂の滴と船首の砕け波';wash.frustumCulled=false;wash.visible=false;
  scene.add(wash);
  const blades=[0,1].map(()=>({last:new T.Vector3(),lastDip:-1,drip:0,next:0}));
  const tip=new T.Vector3();
  let lastT=-1,lastX=0,lastZ=0,lastH=0,lastTrail=-1,travel=0;
  let cursor=0,count=0,until=-1,changed=false;
  function emit(t,x,y,z,vx,vy,vz,r,life,brightness,kind){
    start.setXYZW(cursor,x,y,z,t);
    speed.setXYZW(cursor,vx,vy,vz,r);
    params.setXYZW(cursor,life,brightness,rand()*53,kind);
    cursor=(cursor+1)%capacity;count=min(count+1,capacity);
    until=max(until,t+life+(kind===0?.29:0));changed=true;
  }
  function drop(t,x,y,z,vx,vy,vz,r){
    // Positive root of height(t) = 0, including drips falling off a high blade.
    const flight=(vy+sqrt(vy*vy+19.62*y))/9.81;
    emit(t,x,y,z,vx,vy,vz,r,flight,.94+rand()*.79,0);
  }
  function stroke(t,dt,skiff,i,lite){
    const b=blades[i],last=b.last;
    tip.copy(skiff.blades[i]).applyMatrix4(skiff.root.matrixWorld);
    const vx=(tip.x-last.x)/dt,vy=(tip.y-last.y)/dt,vz=(tip.z-last.z)/dt;
    const dip=tip.y<=0&&last.y>0&&t-b.lastDip>.32;
    const lift=tip.y>0&&last.y<=0;
    if(dip||lift){
      const f=last.y/(last.y-tip.y),stamp=t-dt*(1-f);
      const x=last.x+(tip.x-last.x)*f,z=last.z+(tip.z-last.z)*f;
      const force=min(1,.28+.37*abs(vy)+.086*hypot(vx,vz));
      if(dip){
        b.lastDip=t;
        post.ripple(x,z,stamp,.42+.62*force);
      }else b.drip=t+.21;
      const n=Math.ceil(force*(lite?7:17));
      for(let k=0;k<n;k++){
        const angle=rand()*6.283,cloud=force*(.23+rand()*.98);
        const slip=(lift?.27:.12)*rand();
        drop(stamp,x+.04*cos(angle),.018,z+.04*sin(angle),
          slip*vx+cloud*cos(angle),(.73+rand()*1.61)*force,slip*vz+cloud*sin(angle),.006+rand()*.011);
      }
    }
    if(t>=b.next){
      if(tip.y<=0){
        const a=rand()*6.283;
        emit(t,tip.x,.01,tip.z,.16*vx+.34*cos(a),0,.16*vz+.34*sin(a),.122,.46,1.13,2);
        b.next=t+(lite?.083:.043);
      }else if(t<b.drip){
        drop(t,tip.x,tip.y,tip.z,vx*.74,-.12,vz*.74,.007+.007*rand());
        b.next=t+(lite?.068:.029);
      }
    }
    last.copy(tip);
    return dip;
  }
  return (t,dt,skiff,boat,night,lite,sailing)=>{
    if(!sailing){
      wash.visible=false;lastT=-1;
      return false;
    }
    const {x,z,heading}=boat;
    const moved=hypot(x-lastX,z-lastZ);
    const reset=lastT<0||dt<=0||t<=lastT||t-lastT>.2||moved>.65||abs(heading-lastH)>.48;
    // The main and reflected cameras render after this update.
    skiff.root.updateWorldMatrix(true,false);
    let dip=false;
    if(reset){
      cursor=count=travel=0;until=-1;lastTrail=t;
      for(let i=0;i<2;i++){
        const b=blades[i];b.next=b.drip=t;b.lastDip=t-.32;
        b.last.copy(skiff.blades[i]).applyMatrix4(skiff.root.matrixWorld);
      }
    }else{
      // Use distance travelled, not frame count. Slow turns emit crests
      // along a shorter arc, while the older water continues to spread.
      for(let i=0;i<2;i++)if(stroke(t,dt,skiff,i,lite))dip=true;
      const step=lite?.145:.085;
      if(moved>dt*.21&&abs(boat.speed)>.1){
        const force=min(1,moved/(dt*3.7)),direction=Math.sign(boat.speed);
        travel=min(travel,step)+moved;
        while(travel>=step){
          travel-=step;
          const back=travel/moved,a=heading+(lastH-heading)*back;
          const dx=sin(a),dz=-cos(a),stamp=t-back*dt;
          const cx=x+(lastX-x)*back,cz=z+(lastZ-z)*back;
          for(let side=-1;side<=1;side+=2){
            const width=side*(.55+.058*rand()),nose=(.29+.21*rand())*direction;
            const edgeX=cx+dx*nose-dz*width,edgeZ=cz+dz*nose+dx*width;
            const spill=side*(.16+force*(1.09+.19*rand()));
            emit(stamp,edgeX,.01,edgeZ,-dz*spill,side*direction*.34,dx*spill,
              .036+.104*force,.57+1.32*force,force*(.83+.36*rand()),2);
            if(!lite&&rand()<force*.38){
              drop(stamp,edgeX,.016,edgeZ,-dz*spill,.41+.45*rand(),dx*spill,.006+.006*rand());
            }
          }
        }
        if(t-lastTrail>.23&&force>.1){
          lastTrail=t;
          post.ripple(x-sin(heading)*direction*1.41,z+cos(heading)*direction*1.41,t,.48*force);
        }
      }
    }
    lastX=x;lastZ=z;lastH=heading;lastT=t;
    wash.visible=t<until;
    if(wash.visible){
      post.companionLight(light.value);
      light.value.addScalar(.12+.084*night);
      if(changed){
        start.needsUpdate=speed.needsUpdate=params.needsUpdate=true;
        geo.instanceCount=count;changed=false;
      }
      clock.value=t;
    }
    return dip;
  };
};
