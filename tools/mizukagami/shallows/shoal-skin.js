'use strict';
// Ambient fish in the clear shallows and rapids share one rig. Each school
// still uses a single instanced draw and the same alpha tag in the water pass.
window.createShoalSkin=function(nose){
 const T=THREE,{PI,sin,cos}=Math;
 const material=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:56,specular:0x596977});
 const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
 const varying=`
   varying vec4 anatomy;
   varying vec3 longAxis;
 `;
 // Nose direction differs in the two original meshes. Arclength runs
 // towards the tail in both, with lateral displacement along local X.
 const joints=`
   const float facing=${nose}.;
   float arc=clamp(.44-facing*position.z,0.,1.);
   vec3 path=fishStroke(arc,stroke.x);
   float flex=stroke.y;
   float angle=path.z*flex;
   mat2 frame=mat2(cos(angle),facing*sin(angle),-facing*sin(angle),cos(angle));
   // The paired fins sweep out, cup the water and tuck in during a turn.
   float arm=tissue.x==2.?tissue.z*tissue.z:0.;
   float side=sign(position.x);
   float strokeAngle=.49*stroke.x+side*(.21+stroke.w)+.73*tissue.y;
   float paddle=sin(strokeAngle);
   float hinge=side*arm*(.34*paddle+.57*stroke.w*side);
 `;
 const muscle=`
   #include <begin_vertex>
   transformed.x+=arm*side*(.023*cos(strokeAngle)-.012-.032*stroke.w*side);
   transformed.y+=arm*(.037*paddle+.022*stroke.w*side);
   transformed.z+=arm*facing*.017*cos(strokeAngle);
   // Membranes lag behind the bony rays, particularly at the two tips.
   float sail=(tissue.x==1.||tissue.x==3.)?tissue.z*tissue.z:0.;
   transformed.x+=sail*flex*.023*sin(stroke.x-6.5*arc-.88*tissue.z);
   transformed.xz=frame*vec2(transformed.x,0.)+
      vec2(path.x*flex,transformed.z+facing*path.y*flex*flex);
 `;
 function spine(shader){
   Object.assign(shader.uniforms,lakeFishDetail.uniforms);
   shader.vertexShader=lakeFishDetail.motion+'\nattribute vec4 stroke; attribute vec3 tissue;\n'+shader.vertexShader
     .replace('#include <uv_vertex>', '#include <uv_vertex>\n'+joints)
     .replace('#include <begin_vertex>',muscle);
 }
 depth.onBeforeCompile=spine;
 depth.customProgramCacheKey=()=> 'finDepth'+nose;
 material.customProgramCacheKey=()=> 'finSkin'+nose;
 material.onBeforeCompile=shader=>{
   spine(shader);
   shader.vertexShader='attribute vec3 amberTone;\n'+varying+shader.vertexShader
     .replace('#include <color_vertex>',`#include <color_vertex>
       vColor.xyz=mix(vColor.xyz,amberTone,stroke.z);
       anatomy=vec4(tissue,arc);
       vec2 axis=frame*vec2(0.,-facing);
       longAxis=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*vec3(axis.x,0.,axis.y));`)
     .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
       objectNormal.xy=mat2(cos(hinge),sin(hinge),-sin(hinge),cos(hinge))*objectNormal.xy;
       objectNormal.xz=frame*objectNormal.xz;`);
   shader.fragmentShader=lakeFishDetail.shader+'\n'+varying+shader.fragmentShader
     .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
       // Wrap the rows around the back, placing the seam on the belly.
       // The long axis follows the actual bent body in view space.
       float body=1.-step(.5,anatomy.x);
       float fin=step(.5,anatomy.x)-step(3.5,anatomy.x);
       float flank=body*smoothstep(.19,.25,anatomy.w)*(1.-smoothstep(.62,.77,anatomy.w))
                    *smoothstep(-.94,-.36,anatomy.z);
       vec2 rows=vec2(anatomy.w*20.+.49*anatomy.z,atan(anatomy.y,anatomy.z)*2.54648);
       float closeup=fishHD*flank*(1.-smoothstep(.35,1.16,length(fwidth(rows))));
       vec3 plates=fishScales(rows);
       vec3 crossAxis=cross(normal,longAxis);
       normal=normalize(normal+closeup*.47*(plates.x*longAxis+plates.y*crossAxis));
       float glaze=clamp((plates.z-.61)*1.91,-.39,.34);
       // Iridescent edges of the overlapping scales catch blue-green light.
       diffuseColor.rgb*=1.+closeup*(glaze+vec3(-.13,.03,.18)*plates.y);
       // Pigment and thin, translucent-looking ribs follow the fan mesh.
       vec2 rays=anatomy.yz*vec2(.39,1.);
       vec3 web=texture2D(finField,rays).rgb;
       float fine=fishHD*fin*(1.-smoothstep(.34,1.5,fwidth(rays.x)*16.));
       diffuseColor.rgb*=1.+fine*(1.08*web.r+.53*web.b+.38*web.g-.61);`)
     .replace('#include <opaque_fragment>',`
       // Small, moving flashes on the silver shoulders. Light and viewing
       // vectors are those of the current camera and the actual sun/moon.
       #if NUM_DIR_LIGHTS > 0
         vec3 bisector=directionalLights[0].direction+normalize(vViewPosition);
         float facet=max(0.,dot(normal,bisector)*inversesqrt(.0001+dot(bisector,bisector)));
         float pearl=pow(facet,16.)*(.24+.89*closeup*plates.z);
         float edge=pow(facet,3.)*fin*anatomy.z*(.075+.26*fine*web.r);
         vec3 key=min(vec3(1.),directionalLights[0].color*.37);
         outgoingLight+=key*(vec3(.53,.86,1.)*pearl*flank+vec3(1.,.87,.52)*edge);
       #endif
       #include <opaque_fragment>
       gl_FragColor.a=.22;`);
 };
 function model(){
   const pos=[],colors=[],amber=[],tissue=[],indices=[];
   function point(x,y,z,c,gold,part,u,v){
     const p=pos.length/3;
     pos.push(x,y,z);c.toArray(colors,p*3);gold.toArray(amber,p*3);
     tissue.push(part,u,v);
     return p;
   }
   function ring(x,y,z,sides,i,j,a,c,gold=c){
     const v=point(x,y,z,c,gold,0,-nose*cos(a),sin(a));
     const next=j<sides-1?v+1:v+1-sides;
     if(i)indices.push(v-sides,next-sides,v,v,next-sides,next);
   }
   // A curved, two-span web. The root stays fixed, and the distal span
   // can lag or fold without disconnecting the fin from the fish.
   function fan(base,outline,part,core,tip,coreB=core,tipB=tip){
     const root=point(...base,core,coreB,part,.5,0);
     let prev,prevRim;
     for(let i=0;i<outline.length;i++){
       const u=i/(outline.length-1),p=outline[i];
       const x=.44*base[0]+.56*p[0],y=.44*base[1]+.56*p[1],z=.44*base[2]+.56*p[2];
       const h=.012*sin(PI*u),rim=i%2?.92:.51;
       const mid=point(x+(part===2?0:h),y+(part===2?h:0),z,core,coreB,part,u,.56);
       const end=point(...p,core.clone().lerp(tip,rim),coreB.clone().lerp(tipB,rim),part,u,1);
       if(i)indices.push(root,prev,mid,prev,prevRim,mid,mid,prevRim,end);
       prev=mid;prevRim=end;
     }
   }
   function eye(side,cx,cy,cz,radius){
     // Amber limbus, dark pupil and a small glint on the domed cornea.
     const iris=new T.Color(0xffb842),top=new T.Color(0x572618);
     const dark=new T.Color(0x031527),spark=new T.Color(0xfafef5);
     for(const [r,lift,c] of [[1,0,iris],[.68,.004,dark],[.205,.008,spark]]){
       const glint=r<.3,y=cy+(glint?.011:0),z=cz+(glint?-.006*nose:0);
       const b=point(side*(cx+lift+.004),y,z,c,c,4,1,0);
       for(let j=0;j<=12;j++){
         const a=j*PI/6,dy=radius*r*cos(a),dz=radius*r*sin(a);
         const color=r===1?iris.clone().lerp(top,.46+.45*cos(a)):c;
         const v=point(side*(cx+lift-.28*dy-.33*nose*dz),y+dy,z+dz,color,color,4,1,0);
         if(j)indices.push(b,v-1,v);
       }
     }
   }
   function finish(){
     const g=new T.BufferGeometry();
     for(const [key,values] of [['position',pos],['color',colors],['amberTone',amber],['tissue',tissue]])
       g.setAttribute(key,new T.Float32BufferAttribute(values,3));
     g.setIndex(indices);g.computeVertexNormals();
     return g;
   }
   return {ring,fan,eye,finish};
 }
 return {material,depth,model};
};
