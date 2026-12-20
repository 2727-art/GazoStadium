// The three linear textures are baked by native/coat.cpp. Nothing is
// uploaded or compiled on the player's machine. One set for all six cats.
export async function pierMaterials(T){
  const images=new T.TextureLoader();
  const load=async name=>{
    const tex=await images.loadAsync(new URL(name+'.png',import.meta.url).href);
    tex.colorSpace=T.NoColorSpace;
    tex.flipY=false;
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    return tex;
  };
  const [fleece,iris,leather]=await Promise.all(['fleece','iris','leather'].map(load));

  function skin(color,nose=false){
    // Tiny embossed grooves follow the turning paw or nose. Emissive tint
    // holds a little warm light along the thin outer edge of the pad.
    const mat=new T.MeshStandardMaterial({color,normalMap:leather,roughness:nose?.289:.47,
      emissive:nose?0x120204:0x100305,vertexColors:true});
    mat.normalScale.setScalar(nose?.5:.32);
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        vec3 reflected=reflect(-normalize(vViewPosition),normal);
        vec2 sky=reflected.xy-vec2(-.23,.54);
        float softbox=exp(-7.*sky.x*sky.x-41.*sky.y*sky.y);
        vec2 spot=reflected.xy-vec2(.36,.28);
        outgoingLight+=vec3(1.,.68,.56)*(.16*softbox+.17*exp(-83.*dot(spot,spot)));
        outgoingLight+=vec3(.165,.042,.027)*edge*edge;
        #include <opaque_fragment>
      `);
    };
    return mat;
  }

  // Four digital pads sit above one lobed metacarpal pad. Feet are modelled
  // in centimetres in the same frame as the foreleg, with the sole facing -Y.
  function pads(kit,toe,id){
    const group=new T.Group();
    const salmon=0xf49393,mauve=0x714758,plum=0x643e52;
    const colors=[
      [salmon,salmon,0xf59d9d,salmon,0xef8989],
      [0xf5aeaf,0xf6aaaa,0xffb8b3,0xffb4ac,0xf59f9f],
      [plum,plum,mauve,plum,plum],
      [mauve,0xae727e,mauve,0x82576a,0x966271],
      [plum,salmon,salmon,plum,salmon],
      [0x8b5566,salmon,0xf69696,salmon,0xdc838a]
    ][id];
    const material=skin(0xffffff);
    function bean(x,y,z,w,h,d,tilt,col,heel=false){
      const geo=new T.SphereGeometry(1,heel?48:28,heel?30:18);
      const {position:p,uv}=geo.attributes;
      const tint=[];
      for(let i=0;i<p.count;i++){
        let a=p.getX(i),b=p.getY(i),c=p.getZ(i);
        // Broad at the wrist, narrower towards the toes, with two clefts.
        if(heel){
          a*=1.-.34*c;
          c-=.117*Math.cos(6.9*a)*Math.max(0,-c)+.12*Math.cos(5.6*a)*Math.max(0,c);
        }
        const color=new T.Color(col).multiplyScalar(.52-.61*b+.14*c);
        tint.push(color.r,color.g,color.b);
        p.setXYZ(i,w*a,h*b,d*c);
        uv.setXY(i,.32*a*w+.5,.32*c*d+.5);
      }
      geo.setAttribute('color',new T.Float32BufferAttribute(tint,3));
      geo.computeVertexNormals();
      const pad=new T.Mesh(geo,material);
      pad.rotation.y=tilt;
      pad.position.set(-3.15+x,y,z);
      group.add(pad);
    }
    for(let i=0;i<4;i++){
      const x=i-1.5,outer=Math.abs(x)>1;
      bean(x*1.35,outer?.05:-.23,outer?9.67:10.54,.598,.68,.825,x*.24,colors[i]);
    }
    bean(0,-.48,7.82,1.61,.76,1.35,0,colors[4],true);
    kit.batch(group);
    group.visible=false;toe.add(group);
    return group;
  }
  return {fleece,iris,skin,pads,dispose(){fleece.dispose();iris.dispose();leather.dispose();}};
}
