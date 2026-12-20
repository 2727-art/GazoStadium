'use strict';
// Three r160, global build. All textures are local material maps made from scratch.
window.makeKit = function () {
  const T = THREE;
  function rng(seed) {
    return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  }
  function paint(w,h,fn) {
    const el=document.createElement('canvas');
    el.width=w; el.height=h;
    fn(el.getContext('2d'),w,h);
    const texture=new T.CanvasTexture(el);
    texture.colorSpace=T.SRGBColorSpace;
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.anisotropy=4;
    return texture;
  }
  // Heartwood and weathered sapwood. Bend the growth lines organically
  // around knots and use the same relief for the reflected highlights.
  const timber=paint(1024,512,(ctx,w,h)=>{
    const rnd=rng(918);
    const image=ctx.createImageData(w,h), pixel=image.data;
    const noise=Float32Array.from({length:65536},()=>rnd()-.5);
    function sample(x,y){
      const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;
      const i=(a+b*256)&65535;
      return (noise[i]*(1-u)+noise[(i+1)&65535]*u)*(1-v)+
             (noise[(i+256)&65535]*(1-u)+noise[(i+257)&65535]*u)*v;
    }
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const sweep=sample(x*.003,y*.024)*13+sample(x*.011,y*.051)*3;
      const k=y+sweep;
      const grain=sample(x*.005,k*.145)*42+sample(x*.027,k*.6)*39+sample(x*.051,k)*33;
      const pore=Math.max(0,sample(x*.022,k*.77)-.18)*193;
      const silver=Math.max(0,sample(x*.006,k*.052))*30;
      const tint=224+grain+(rnd()-.5)*32-pore;
      const at=(x+y*w)*4;
      pixel[at]=tint+silver*.3; pixel[at+1]=tint-5+silver;
      pixel[at+2]=tint-8+silver*1.65;pixel[at+3]=255;
    }
    ctx.putImageData(image,0,0);
    for(let i=0;i<39;i++){
      const x=rnd()*w,y=rnd()*h,s=.09+rnd()**3;
      ctx.save();ctx.translate(x,y);ctx.scale(s,s);
      ctx.rotate((rnd()-.5)*.28);
      for(let j=0;j<7;j++){
        ctx.beginPath();ctx.ellipse(0,0,6+j*6.4,3+j*1.2,0,0,Math.PI*2);
        ctx.lineWidth=.55+rnd()*2;
        ctx.strokeStyle='rgba(67,39,25,'+(.42-j*.055)+')';ctx.stroke();
        if(!j){ctx.fillStyle='rgba(64,29,16,.7)';ctx.fill();}
      }
      ctx.restore();
    }
    for(let i=0;i<550;i++){
      const a=rnd()*w,b=rnd()*h,l=8+rnd()**3*230;
      ctx.strokeStyle=rnd()<.25?'rgba(255,255,238,.5)':'rgba(57,24,18,'+(.05+rnd()*.43)+')';
      ctx.lineWidth=.38+rnd()**4*1.94;ctx.beginPath();ctx.moveTo(a,b);
      for(let j=1;j<=20;j++)ctx.lineTo(a+l*j/20,b+.62*Math.sin(j*.4+a)+rnd()*.72);
      ctx.stroke();
    }
  });
  const wood=(color=0xffffff)=>new T.MeshStandardMaterial({
    color,map:timber,bumpMap:timber,bumpScale:.0065,roughnessMap:timber,roughness:.88
  });
  const halo=paint(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    for(const [stop,a] of [[0,1],[.08,.83],[.22,.41],[.47,.13],[.77,.032],[1,0]]) g.addColorStop(stop,'rgba(255,255,255,'+a+')');
    c.fillStyle=g;c.fillRect(0,0,128,128);
  });
  function glow(color,size,opacity=.55){
    const light=new T.Sprite(new T.SpriteMaterial({map:halo,color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending}));
    light.scale.setScalar(size);light.renderOrder=5;return light;
  }
  // Bake local transforms, normals and colors once. Keep animated children out of these batches.
  const saw=rng(901);
  function batch(group){
    group.updateWorldMatrix(true,true);
    const inv=new T.Matrix4().copy(group.matrixWorld).invert();
    const groups=new Map();
    group.traverse(o=>{
      if(!o.isMesh||o.isInstancedMesh||Array.isArray(o.material)||o.material.transparent||!o.visible) return;
      const m=o.material, g=o.geometry;
      if(!g.attributes.normal) g.computeVertexNormals();
      const keyed=m.emissive?.getHex() || m.emissiveMap || m.isShaderMaterial || m.alphaTest;
      const key=keyed?m:[m.type,m.map?.uuid||'-',m.side,Math.round((m.metalness||0)*2),m.flatShading].join(':');
      if(!groups.has(key)){
        const mat=keyed?m:m.clone();
        if(!keyed){mat.color?.set(0xffffff);mat.vertexColors=true;}
        groups.set(key,{mat,keyed,meshes:[],nv:0,ni:0});
      }
      const b=groups.get(key);
      b.meshes.push(o);b.nv+=g.attributes.position.count;b.ni+=g.index?g.index.count:g.attributes.position.count;
    });
    const vec=new T.Vector3(), norm=new T.Matrix3(), matrix=new T.Matrix4();
    for(const {mat,keyed,meshes,nv,ni} of groups.values()){
      const pos=new Float32Array(nv*3),normals=new Float32Array(nv*3),colors=new Float32Array(nv*3),uvs=new Float32Array(nv*2);
      const indices=nv>65535?new Uint32Array(ni):new Uint16Array(ni);
      let v=0,k=0;
      for(const obj of meshes){
        matrix.multiplyMatrices(inv,obj.matrixWorld);norm.getNormalMatrix(matrix);
        const g=obj.geometry, a=g.attributes, m=obj.material;
        const flip=matrix.determinant()<0, n=g.index?g.index.count:a.position.count;
        for(let i=0;i<n;i++){
          const j=flip&&i%3?i+(i%3===1?1:-1):i;
          indices[k++]=v+(g.index?g.index.getX(j):j);
        }
        const cut=m.map===timber&&(g.type==='BoxGeometry'||g.type==='CylinderGeometry');
        const size=obj.scale, alongZ=size.z>Math.max(size.x,size.y),alongY=size.y>size.x;
        const shift=cut?saw():0, slice=cut?saw():0, grade=cut?.79+.32*saw():1;
        for(let i=0;i<a.position.count;i++,v++){
          vec.fromBufferAttribute(a.position,i).applyMatrix4(matrix).toArray(pos,v*3);
          vec.fromBufferAttribute(a.normal,i).applyNormalMatrix(norm).toArray(normals,v*3);
          if(cut){
            const x=a.position.getX(i)*size.x,y=a.position.getY(i)*size.y,z=a.position.getZ(i)*size.z;
            const axial=alongZ?z:alongY?y:x;
            const cross=g.type==='CylinderGeometry'?a.uv.getX(i)*size.x*5:
              alongZ?x+y:alongY?x+z:y+z;
            uvs[v*2]=shift+(axial+cross*.07)*.53;
            uvs[v*2+1]=slice+cross*.96;
          } else if(a.uv){uvs[v*2]=a.uv.getX(i);uvs[v*2+1]=a.uv.getY(i);}
          if(a.color&&m.vertexColors) vec.fromBufferAttribute(a.color,i);
          else vec.setScalar(1);
          if(!keyed&&m.color) {vec.x*=m.color.r;vec.y*=m.color.g;vec.z*=m.color.b;}
          if(cut)vec.multiplyScalar(grade);
          vec.toArray(colors,v*3);
        }
        obj.removeFromParent();
      }
      const merged=new T.BufferGeometry();
      for(const [name,arr,len] of [['position',pos,3],['normal',normals,3],['color',colors,3],['uv',uvs,2]])merged.setAttribute(name,new T.BufferAttribute(arr,len));
      merged.setIndex(new T.BufferAttribute(indices,1));
      const mesh=new T.Mesh(merged,mat);mesh.castShadow=mesh.receiveShadow=true;
      group.add(mesh);
    }
    return group;
  }
  return {rng,wood,paint,glow,batch,halo};
};
