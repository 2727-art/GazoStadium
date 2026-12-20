'use strict';
// Potted branches on the lake side of the veranda. All dimensions are in cm.
// Build each season once, only when visited, and batch each bank into one mesh.
window.createCampFlora=function(kit,scene){
  const T=THREE,{sin,cos,PI}=Math,vec=(...p)=>new T.Vector3(...p),tau=2*PI;
  const seasons=[],palette=new Map(),root=new T.Group();
  root.name='水際の花暦';scene.add(root);
  const unit=new T.SphereGeometry(1,8,6),stem=new T.CylinderGeometry(.65,1,1,6);
  const axis=vec(0,1,0);
  function add(p,obj,x=0,y=0,z=0){
    obj.position.set(x,y,z);p.add(obj);return obj;
  }
  const group=(p,...at)=>add(p,new T.Group(),...at);
  function material(color){
    if(!palette.has(color))palette.set(color,new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.7,vertexColors:true}));
    return palette.get(color);
  }
  function part(p,geo,color,x,y,z,w,h=w,d=w){
    const m=add(p,new T.Mesh(geo,material(color)),x,y,z);
    m.scale.set(w,h,d);return m;
  }
  const oval=(p,...args)=>part(p,unit,...args);
  function twig(p,a,b,r,color=0x783736){
    const d=b.clone().sub(a),at=a.clone().lerp(b,.5);
    const obj=part(p,stem,color,at.x,at.y,at.z,r,d.length(),r);
    obj.quaternion.setFromUnitVectors(axis,d.normalize());
  }
  // Petals have two curved lobes and a red throat. Each blade folds along
  // the central vein, the exposed edges catching light from the lantern.
  function ribbon(petal){
    const shape=new T.PlaneGeometry(1,1,4,6),pos=shape.attributes.position,colors=[];
    for(let i=0;i<pos.count;i++){
      const t=1-i%5*.5,u=Math.floor(i/5)/6,a=Math.abs(t);
      const x=t*(petal ? .42*Math.sin(PI*u*.77) : .18*Math.sin(PI*u))*(.97+.06*cos(25*u));
      const z=petal&&u===1 ? u-(.12+.22*a*a-.24*a) : u;
      pos.setXYZ(i,x,.048*a+.22*(petal?u*u:sin(u*PI)),z);
      if(petal)colors.push(.98,.16+.9*u,.28+.76*u);
      else colors.push(.56+.48*u,.57+.44*u,.54+.47*u);
    }
    shape.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    shape.computeVertexNormals();return shape;
  }
  const petal=ribbon(true),blade=ribbon(false);
  // Seven tapering lobes with tiny serrations and a pale vein in each.
  const maple=new T.BufferGeometry(),points=[],shades=[];
  for(let i=-3;i<=3;i++){
    const a=i*.73,len=1-i*i*.068;
    function vertex(x,y,f){
      points.push((x*cos(a)+y*sin(a))*len,(.1*y*y+.39*Math.abs(x))*len,(y*cos(a)-x*sin(a))*len);
      shades.push(f,f*f,f*.86);
    }
    const width=[.018,.208,.153,.194,.104,.135,.052,.078,0];
    for(const side of [-1,1])for(let j=1;j<width.length;j++){
      const v=j/8,u=v-.125,f=.55+.41*v;
      const left=[side*width[j-1],u,f],right=[side*width[j],v,f];
      vertex(0,u,1.16);vertex(...left);vertex(...right);
      vertex(0,u,1.16);vertex(...right);vertex(0,v,1.16);
    }
  }
  maple.setAttribute('position',new T.Float32BufferAttribute(points,3));
  maple.setAttribute('color',new T.Float32BufferAttribute(shades,3));maple.computeVertexNormals();
  // Shallow lacquer troughs between the lanterns and the rail. Leave
  // the bases fixed while the two banks respond to the lake breeze.
  const troughs=group(root),block=new T.BoxGeometry();
  for(const side of [-1,1]){
    const box=group(troughs,side*51,0,-28.24);
    for(const [y,w,h,d,color] of [[.21,22,.42,7,0x503122],[1.91,22.64,3.21,7.39,0x254a51],
      [.65,22.8,.11,7.55,0xb47340],[3.48,23.6,.61,8.1,0x572e26],[3.86,23.7,.15,8.2,0xd8ab5a],[3.99,22.54,.16,7.15,0x432819]]){
      part(box,block,color,0,y,0,w,h,d);
    }
    for(const x of [-10.24,-8.1,8.1,10.24]){
      part(box,block,0x8f542d,x,1.89,0,.57,3.32,7.58);
      for(const y of [1.07,2.78])oval(box,0xe4b655,x,y,3.82,.14,.14,.087);
    }
  }
  kit.batch(troughs);
  const spice=[0xe32a10,0xff6008,0xffb626,0xbf151d,0xff8721];
  function bloom(p,x,y,z,size,spring,rnd){
    const flower=group(p,x,y,z);flower.scale.setScalar(size);
    flower.rotation.set(1.04+rnd()*.75,rnd()*tau,.72-rnd()*1.44,'ZXY');
    const n=spring?5:9,tone=spring?(rnd()>.42?0xff9cc1:0xffdaed):0xfffee7;
    for(let i=0;i<n;i++){
      const o=part(flower,petal,tone,0,0,0,spring?1.12:.57,1,1.14);
      o.rotation.set(-.21-rnd()*.19,i*tau/n,0,'YXZ');
      if(spring){
        const a=tau*(i+.5)/n;
        oval(flower,0xffed63,.29*cos(a),.32,.29*sin(a),.069);
      }
    }
    oval(flower,spring?0xb02042:0xf89715,0,.18,0,.33,.22,.33);
    oval(flower,0xfdda54,0,.32,0,.23,.13,.23);
  }
  function bank(base,side,s,rnd){
    const b=group(base,side*51,0,-29);
    const green=[0x3e6a36,0x8ebe39,0x297655,0xb5c562];
    for(let j=0;j<86;j++){
      const height=7+11*rnd();
      const c=s===2?0xad641a:s===3?0x1c6b68:green[j%4];
      const g=part(b,blade,c,rnd()*15-7.5,2.8,rnd()*3-1.5,.27*height,height,height);
      g.rotation.set(-.36-.99*rnd(),j*2.4,.4*rnd(),'YXZ');
    }
    if(s===1){
      for(let i=0;i<21;i++){
        const a=vec(rnd()*18-9,0,rnd()*3-1),h=11+rnd()*14;
        const tip=a.clone().add(vec(11*rnd()-5.5,h,3*rnd()-2));
        twig(b,a,tip,.135,0x608435);
        if(i%3)bloom(b,tip.x,tip.y,tip.z,1.18+rnd()*.62,false,rnd);
        else for(let j=0;j<24;j++){
          const k=j*2.4,t=j/24,r=1.5-t,p=tip.clone().lerp(a,.38*(1-t));
          oval(b,t>.67?0xf2b9ff:t>.3?0x8966ef:0x6043b7,p.x+r*cos(k),p.y,p.z+r*sin(k),r*.58,r*.86,r*.61);
        }
      }
    }else for(let j=0;j<6;j++){
      let last=vec(0,-.5,0);
      const h=14+rnd()*10,span=(j-2.7)*5.28,bend=rnd()*5;
      for(let k=1;k<6;k++){
        const u=k/5,q=vec(span*u+sin(PI*u)*bend,h*(1.54*u-.54*u*u),sin(j*2)*u*5);
        twig(b,last,q,.46-u*.31,s===3?0x382a27:0x652434);
        if(k>=2){
          const a=j+.3*k,target=q.clone().add(vec((k%2?1:-1)*(2.57+rnd()*2),2.3+1.94*rnd(),sin(a)*2.74));
          twig(b,q,target,.16);
          const [x,y,z]=target.toArray();
          if(s===0){
            bloom(b,x,y,z,1.48+rnd()*.72,true,rnd);
            if(k>2)bloom(b,q.x,q.y,q.z,1+.57*rnd(),true,rnd);
            oval(b,0xff648b,x+.8,y+.16,z-.89,.58,.79,.58);
            part(b,blade,0x70a03c,x,y,z,2.8,2,4).rotation.set(-.31,k*2+j,0,'YXZ');
          }else if(s===2){
            for(const pos of [q,target]){
              part(b,maple,spice[(k+j+(pos===q?2:0))%5],pos.x,pos.y,pos.z,2.31+rnd()*1.69)
                .rotation.set(.72+rnd()*.87,2.13*k+j,.8*rnd()-.4,'ZXY');
            }
          }else{
            for(let n=0;n<21;n++){
              const point=target.clone().lerp(q,n/21);
              part(b,blade,[0x0b5342,0x32906a,0x215b53][n%3],point.x,point.y,point.z,1.84,1,4.1)
                .rotation.set(-.24-rnd()*.48,n*2.4,0,'YXZ');
            }
            if(k>=4){
              oval(b,0xdcecff,x,y+1.97,z,3.41,1.19,2.47);
              oval(b,0xf9fdff,x-1.38,y+2.51,z+.21,1.91,.95,1.78);
              oval(b,0xe5f1ff,x+1.8,y+1.55,z+1.33,1.11,.77,1.38);
            }
            if((k+j)%3)for(let n=0;n<5;n++){
              const bx=x+.93*cos(n*2.4),by=y+.88*sin(n*2.4),bz=z+1.88+.42*sin(n);
              oval(b,n%2?0xdd1b25:0xa11a20,bx,by,bz,.52);
              oval(b,0x542027,bx,by,bz+.5,.11,.11,.06);
            }
          }
        }
        last=q;
      }
    }
    kit.batch(b);
    return b;
  }
  function build(s){
    const rnd=kit.rng(63825+s),base=group(root);
    const foliage=[bank(base,-1,s,rnd),bank(base,1,s,rnd)];
    if(s===3){
      // Snow rests on the edges of the deck outside the fire's warmth.
      const snow=group(base);
      for(let j=-2;j<=2;j++){
        oval(snow,0xe6f2ff,51*j,10.83,-35,2.45,.96,2.64);
        oval(snow,0xf9fdff,51*j-.3,11.56,-35,1.36,.54,1.49);
      }
      for(let i=0;i<42;i++){
        const x=i*3-63;
        const size=Math.abs(x)>32?1.6:.87;
        oval(snow,0xdaebff,x,.16,-35+rnd()*1.2,size*(1.95+rnd()*3.64),size*(.56+rnd()),size*(1.68+rnd()*1.52));
      }
      kit.batch(snow);
    }
    if(s===0||s===2){
      // A few fallen petals by the plates, leaving the bowls and fire clear.
      const fallen=group(base);
      for(const [x,z] of [[-12,6],[-11,-13],[21,26],[34,22],[48,6],[-35,11],[-43,20],[-18,32],[12,-29]]){
        for(let i=0;i<(s===0?4:1);i++){
          const o=part(fallen,s===0?petal:maple,s===0?0xffbbdb:spice[Math.floor(rnd()*5)],
            x+(rnd()-.5)*3,.08+.05*rnd(),z+(rnd()-.5)*3,(s===0?1.25:2.1)*(.7+.68*rnd()));
          o.rotation.y=rnd()*tau;
          if(s===2){
            const at=o.position;
            const delta=vec(0,.06,-2.2).applyQuaternion(o.quaternion);
            twig(fallen,at,at.clone().add(delta),.046,0x8d4418);
          }
        }
      }
      kit.batch(fallen);
    }
    let drift,fly;
    if(s!==3){
      const count=[42,26,23][s],bug=s===1;
      const m=bug?new T.MeshBasicMaterial({color:0xdfff76,map:kit.halo,opacity:.79,transparent:true,blending:T.AdditiveBlending,depthWrite:false}):
        material(s===0?0xffb7d7:0xffffff);
      // All drifting petals, leaves or glows share one draw call.
      fly=add(base,new T.InstancedMesh(bug?new T.PlaneGeometry():s===0?petal:maple,m,count));
      fly.instanceMatrix.setUsage(T.DynamicDrawUsage);
      const pose=new T.Object3D();
      fly.frustumCulled=false;
      const particles=Array.from({length:count},(_,i)=>{
        if(s===2)fly.setColorAt(i,new T.Color(spice[i%5]));
        return {
          x:rnd()*239-152,y:rnd(),z:-45-93*rnd(),speed:.075+.068*rnd(),
          scale:(.82+.73*rnd())*[1.49,2.4,1.67][s],phase:rnd()*tau
        };
      });
      drift=(t,lightweight,windTime)=>{
        if(!fly.visible)return;
        fly.count=lightweight?Math.ceil(count*.61):count;
        for(let i=0;i<fly.count;i++){
          const {x,y,z,speed,scale,phase}=particles[i];
          if(bug){
            pose.position.set(x+7*sin(t*.52+phase),42*y+5*cos(t*.71+phase),z);
            pose.scale.setScalar(scale*(.2+1.72*Math.pow(.5+.5*cos(t*2.18+phase),3)));
          }else{
            const u=(windTime*speed+y)%1,a=phase+t*2;
            pose.position.set(x+64*u+8*sin(a*.54),91-120*u+2.1*cos(a),z+7*sin(a*.67));
            pose.rotation.set(a,phase-t*1.63,.54*sin(a));
            pose.scale.setScalar(scale);
          }
          pose.updateMatrix();fly.setMatrixAt(i,pose.matrix);
        }
        fly.instanceMatrix.needsUpdate=true;
      };
    }
    return {base,foliage,drift,fly};
  }
  let active,wind,windTime=0,lastTime;
  function start({season,time,weather}){
    if(active)active.base.visible=false;
    const id=season??1;
    active=seasons[id]??=build(id);
    active.base.visible=true;
    if(id===1)active.fly.visible=time>=2&&weather!==2;
    wind=weather===2?1.31:weather===1 ? .72 : 1;
  }
  function update(t,lightweight,live){
    if(!active)return;
    if(live){
      wind=1+.31*live.rain-.28*live.mist;
      if(active===seasons[1]){
        const evening=(live.from>=2?1-live.amount:0)+(live.to>=2?live.amount:0);
        active.fly.material.opacity=.79*evening*(1-live.rain);
        active.fly.visible=active.fly.material.opacity>.001;
      }
    }
    for(let i=0;i<active.foliage.length;i++){
      const b=active.foliage[i];
      b.rotation.z=wind*(.028*sin(t*1.31+i)+.014*cos(t*2.26+i)+.01*sin(t*4+i));
      b.rotation.x=.024*sin(.91*t+i);
    }
    // Integrate wind over elapsed time. A long camp visit must not cause
    // leaves to reverse course as a shower clears.
    windTime=live&&t>=lastTime?windTime+(t-lastTime)*wind:t*wind;
    lastTime=t;
    active.drift?.(t,lightweight,windTime);
  }
  return {start,update};
};
