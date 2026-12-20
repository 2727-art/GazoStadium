'use strict';
// Small, non-targeted fish under the pier, lilies and fallen trees. One
// deforming instance per fish, so a tail never separates from its body.
window.createMinnows=function(scene,capacity){
 const T=THREE,{sin,cos,PI}=Math;
 const xyz=[],indices=[],uvs=[],pigment=[],fin=[];
 function patch(n,m,kind,fn){
   const base=xyz.length/3;
   for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
     const u=i/n,v=j/m,[x,y,z,r,g,b]=fn(u,v);
     xyz.push(x,y,z);pigment.push(r,g,b);uvs.push(u,v);fin.push(kind);
     const k=base+j*(n+1)+i;
     if(i*j)indices.push(k-n-2,k-1,k,k,k-n-1,k-n-2);
   }
 }
 patch(20,12,0,(u,v)=>{
   const a=2*PI*v,r=Math.pow(sin(PI*u),.6)*(1.49-1.09*u)*.108+.014*u;
   const y=cos(a),h=.23+.79*(1.-y*y*.41-.51*y);
   return [sin(a)*r,1.21*r*y+.019*sin(4*u),-.44+u*.76,.82*h,.99*h,1.07*h];
 });
 for(const side of [-1,1]){
   for(const [r,d,c] of [[.032,.09,[1.6,1.25,.5]],[.024,.102,[.006,.014,.027]],[.009,.122,[2,2.5,3]]]){
     patch(6,4,2,(u,v)=>[side*(d+r*.5*cos(v*PI)),.056+r*sin(v*PI)*sin(2*PI*u),
      -.313+r*sin(v*PI)*cos(2*PI*u),...c]);
   }
   patch(4,5,1,(u,v)=>[side*(.087+u*(.135-.05*v)),-.012-.052*u-.027*v,
      -.17+.076*v+u*(.142+.05*v),.73,.86,.98]);
 }
 patch(6,12,1,(u,v)=>{
   const a=2*v-1,r=Math.abs(a);
   return [.009*sin(a*3)*u,a*(.021+.157*u),.286+u*(.14+.127*r*r),1,.78,.47];
 });
 patch(4,6,1,(u,v)=>[.007*u*sin(v*5.),.109-.085*v+u*(.118-.05*v),-.14+.29*v+.078*u,.65,.81,.88]);
 const geo=new T.BufferGeometry();
 for(const [key,data,n] of [['position',xyz,3],['uv',uvs,2],['finPart',fin,1],['color',pigment,3]])
   geo.setAttribute(key,new T.Float32BufferAttribute(data,n));
 geo.setIndex(indices);geo.computeVertexNormals();
 const stroke=new T.InstancedBufferAttribute(new Float32Array(2*capacity),2);
 geo.setAttribute('glide',stroke.setUsage(T.DynamicDrawUsage));
 const mat=new T.MeshPhongMaterial({side:T.DoubleSide,vertexColors:true,specular:0x668497,shininess:48});
 const detail=window.lakeFishDetail;
 mat.onBeforeCompile=s=>{
   Object.assign(s.uniforms,detail.uniforms);
   s.vertexShader=detail.motion+`
     attribute vec2 glide;
     attribute float finPart;
     varying vec3 flankUV;
   `+s.vertexShader.replace('#include <beginnormal_vertex>',`
     float station=clamp(position.z+.44,0.,1.);
     vec3 gait=fishStroke(station,glide.x);
     float a=gait.z*glide.y;
     mat2 pivot=mat2(cos(a),-sin(a),sin(a),cos(a));
     vec3 objectNormal=normal;
     objectNormal.xz=pivot*objectNormal.xz;
   `).replace('#include <begin_vertex>',`
     flankUV=vec3(uv,finPart);
     vec3 transformed=position;
     transformed.xz=vec2(0.,position.z)+pivot*vec2(position.x,0.)+
          vec2(gait.x,-gait.y*glide.y)*glide.y;
     if(finPart==1.&&position.z<.13)
       transformed.y+=.038*sin(glide.x*.63+uv.y)*max(0.,abs(position.x)-.082)*7.;
   `);
   s.fragmentShader=detail.shader+'varying vec3 flankUV;\n'+s.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec2 p=flankUV.xy;
     float h=cos(6.283185*p.y);
     vec2 grid=vec2(p.x*18.,p.y*16.);
     vec3 plate=fishScales(grid);
     vec3 rays=texture2D(finField,p.yx).rgb;
     if(flankUV.z<.5){
       float stripe=1.-smoothstep(.026,.19,abs(h-.085*sin(p.x*5.)));
       float gill=1.-smoothstep(.002,.023,abs(p.x-.229+.052*h*h));
       float mask=fishHD*smoothstep(.19,.32,p.x)*(1.-smoothstep(.32,1.4,length(fwidth(grid))));
       diffuseColor.rgb*=1.-.53*gill+.26*stripe+mask*(.85*(plate.b-.55)+.19*plate.r);
       diffuseColor.rgb+=vec3(.12,.26,.27)*stripe+.062*mask*max(0.,plate.g);
     }else if(flankUV.z<1.5){
       diffuseColor.rgb*=.83+.36*p.x+fishHD*(.49*rays.r+.21*rays.g-.16);
     }else diffuseColor.rgb=mix(diffuseColor.rgb,vColor.rgb*.47+.043,step(1.4,diffuseColor.g));
   `);
 };
 const mesh=new T.InstancedMesh(geo,mat,capacity);
 mesh.name='水中の魚群';mesh.frustumCulled=false;mesh.receiveShadow=true;
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);
 const pose=new T.Object3D(),tint=new T.Color();
 mesh.setColorAt(0,tint);mesh.instanceColor.setUsage(T.DynamicDrawUsage);
 let count=0;
 return {
   add(f,i,x,y,z,heading,bank,beat,amplitude){
     pose.position.set(x,y,z);pose.rotation.set(0,heading,bank,'YXZ');
     pose.scale.setScalar(f.size);pose.updateMatrix();
     mesh.setMatrixAt(count,pose.matrix);
     tint.setHex(f.gold?0xffac30:[0x40988d,0x2c6a87,0xc3e5db,0x32657d][i%4]);
     mesh.setColorAt(count,f.gold?tint.multiplyScalar(2.65):tint);
     stroke.setXY(count++,beat,amplitude);
   },
   finish(){
     mesh.count=count;mesh.visible=count>0;
     if(count)mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=stroke.needsUpdate=true;
     count=0;
   }
 };
};
