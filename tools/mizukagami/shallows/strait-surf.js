'use strict';
// The same waterline footprints drive the curling trains of bubbles,
// the raised breakers, and the launch points of the spray.
window.straitWashShader=`
 vec4 straitWash(vec2 p,float t,float pix){
   // Combine the flow envelopes first. Where two wakes meet, both use
   // the same advected film so there's no seam between their eddies.
   const vec3 sites[${lakeWorld.straitRocks.length}]=vec3[](
     ${lakeWorld.straitRocks.map(r=>'vec3('+r.slice(0,3).map(n=>n.toFixed(4)).join(',')+')').join(',\n     ')}
   );
   vec2 drift=vec2(0.);
   float rim=0.,tail=0.,curl=0.;
   vec2 base=p-vec2(0.,1.69*t);
   vec2 gust=noise2d(base*vec2(3.72,2.16));
   vec2 churn=noise2d(base*vec2(11.3,7.7)+gust);
   vec2 warped=p+.34*gust+.15*churn;
   for(int i=0;i<${lakeWorld.straitRocks.length};i++){
     vec3 a=sites[i];
     vec2 d=warped-a.xy;
     float r=a.z;
     if(abs(d.x)>r+1.65||d.y< -r-1.55||d.y>2.+2.85*r)continue;
     float lee=max(0.,d.y)/(2.+2.85*r);
     float m=length(d);
     vec2 outward=d/max(.001,m);
     float ridge=m-r-.12;
     float weight=exp(-ridge*ridge*5.7)*(1.-.57*smoothstep(.16,1.,outward.y));
     float path=d.y*(1.+r/(m+.001));
     float swirl=sin(4.*path-3.76*t+gust.y*2.4);
     float w=abs(d.x)-r*(1.-.79*lee*lee)+swirl*(.04+lee*.27);
     float downstream=smoothstep(-.1,.67,d.y/r)*(1.-smoothstep(.21,.98,lee));
     float wake=exp(-w*w*3.75)*downstream;
     rim=max(rim,weight);
     tail=max(tail,wake);
     drift+=outward*(.21*weight+.36*swirl*wake);
     curl+=cos(19.*w+swirl*1.4)*(wake+weight);
   }
   if(rim+tail<.003)return vec4(0.);
   float fine=1.-smoothstep(.035,.15,pix);
   vec2 raft=(base+drift+.32*gust)*vec2(1.76,1.04);
   vec2 foam=detail>.5?foamRaft(raft,fine):noise2d(raft*vec2(9.,6.));
   float stipple=foam.x+.41*foam.y+.52*churn.x+.41*gust.y;
   float lace=smoothstep(.06,.48,stipple+.19*curl);
   float fizz=smoothstep(.21,.48,noise2d(raft*vec2(26.,19.)+churn).x);
   float white=rim*(.31+.46*stipple+.55*lace)+tail*(.08+.27*stipple+.77*lace);
   white+=sqrt(max(rim,tail))*(.13+.14*fine)*fizz;
   vec2 slope=(gust*.12+churn*.09)*(rim+tail*.81)+drift*.22*curl;
   return vec4(slope,clamp(white,0.,1.),.37*rim+.26*tail);
 }
`;
window.createStraitSurf=function(scene,kit,world){
 const T=THREE,{max,min,hypot,sin,cos}=Math,rand=kit.rng(31896);
 const root=new T.Group();root.name='島間の瀬・砕ける瀬波';scene.add(root);
 const clock={value:0},tint={value:new T.Color()},detail={value:1};
 const noise=new Uint8Array(128*128*4);
 for(let i=0;i<noise.length;i++)noise[i]=rand()*256;
 const texture=new T.DataTexture(noise,128,128);
 texture.wrapS=texture.wrapT=T.RepeatWrapping;
 texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
 texture.generateMipmaps=true;texture.needsUpdate=true;
 const buffers=()=>({p:[],uv:[],seed:[],index:[]}),ridges=buffers(),spray=buffers();
 const periods=[];
 function quad(b,a,c){
   b.index.push(a,a+1,c,c,a+1,c+1);
 }
 function add(name,b,vertexShader,fragmentShader){
   const geometry=new T.BufferGeometry();
   geometry.setAttribute('position',new T.Float32BufferAttribute(b.p,3));
   geometry.setAttribute('seed',new T.Float32BufferAttribute(b.seed,4));
   if(b===spray)geometry.setAttribute('period',new T.Float32BufferAttribute(periods,1));
   geometry.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
   geometry.setIndex(b.index);
   geometry.computeBoundingSphere();geometry.boundingSphere.radius+=1.5;
   const material=new T.ShaderMaterial({
     uniforms:{clock,tint,detail,grain:{value:texture}},
     vertexShader:'uniform float clock,detail;attribute vec4 seed;\n'+vertexShader,
     fragmentShader:'uniform vec3 tint;uniform sampler2D grain;\n'+fragmentShader,
     side:T.DoubleSide
   });
   const mesh=new T.Mesh(geometry,material);mesh.name=name;root.add(mesh);
 }
 // Two continuous ribbons per stone. The rims are folded across their
 // width; crests break apart, run along the sides and sink in the lee.
 for(const [x,z,r] of world.straitRocks)for(const side of [-1,1]){
   const phase=26+x*.8-z*.5,span=2.57+rand()*.22,count=Math.ceil(span*r*36);
   const size=.62+.22*r;
   for(let i=0;i<=count;i++){
     const a=i/count*span,dx=side*sin(a),dz=-cos(a),offset=r*a;
     for(let j=0;j<=12;j++){
       const k=ridges.p.length/3;
       ridges.p.push(x+dx*r,0,z+dz*r);
       ridges.uv.push(j/6-1,offset);
       ridges.seed.push(dx,dz,size,phase+.17*dx);
       if(i&&j)quad(ridges,k-14,k-1);
     }
   }
   // Groups of drops leave one point on the rock together, then spread
   // ballistically. Each group has an independent collision period.
   for(let i=0;i<Math.ceil(18*r);i++){
     const az=.19+rand()*2.15,start=rand(),period=.68+rand()*.67;
     const impulse=(1.53+rand()*1.42)*Math.sqrt(size);
     for(let j=0;j<13;j++){
       const a=az+rand()*.13-.065,dx=side*sin(a),dz=-cos(a);
       const drift=.36+rand()*.93,lift=impulse*(.51+rand()*.63);
       const push=.42+rand()*.82,d=start+.076*rand(),k=spray.p.length/3;
       const speedX=dx*push+side*cos(a)*drift,speedZ=dz*push+sin(a)*drift;
       for(const v of [-1,1])for(const u of [-1,1]){
         spray.p.push(x+dx*(r+.11),.076,z+dz*(r+.11));
         spray.uv.push(u,v);spray.seed.push(speedX,lift,speedZ,d);periods.push(period);
       }
       quad(spray,k,k+2);
     }
   }
 }
 add('岩を回り込む波頭',ridges,`
   varying vec2 flow;
   varying float height;
   void main(){
     float band=uv.x;
     float along=uv.y+seed.w;
     float size=seed.z;
     float advance=along-clock*1.54;
     float crest=.48*sin(advance*5.13+sin(along*6.2))
        +.32*sin(advance*11.28+1.7*clock)+.2*cos(along*26.-clock*11.);
     float bank=1.-smoothstep(.13,.89,seed.y);
     float lobe=.47+.23*sin(along*4.4)+.3*cos(advance*3.13+along);
     float lift=(.08+.15*lobe+.119*crest)*size*bank;
     float bend=.17+.053*crest+.071*sin(along*3.46-clock*2.22);
     float across=(bend+band*(.38+.072*crest))*size;
     float lip=band+.104*sin(advance*12.)+.066*sin(advance*32.+band*4.1);
     height=lift*exp(-lip*lip*4.67)-.012-.065*band*band
       +(.031*sin(advance*31.+band*6.3)+.024*cos(advance*46.-band*9.8))*bank;
     vec3 at=position;
     at.xz+=seed.xy*(across-height*.34);
     at.y=height;
     flow=vec2(across,advance);
     gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
   }
 `,`
   varying vec2 flow;
   varying float height;
   void main(){
     if(height<.002)discard;
     // A second projection up the face breaks the stretched texels of a
     // near-vertical crest. The fine spray dissolves into the surface below.
     vec2 uv=vec2(flow.x-.58*height,flow.y+.31*height);
     vec2 q=texture2D(grain,uv*vec2(.104,.066)).rg;
     vec2 cell=vec2(height+.36*flow.x,flow.y-.23*flow.x);
     vec2 froth=texture2D(grain,.245*cell+.026*q).ba;
     vec2 spray=texture2D(grain,uv*.66+(froth-.5)*.026).rg;
     float bubbles=texture2D(grain,cell*1.24+.013*q).r;
     float white=.18*q.x+.31*froth.x+.29*spray.x+.22*bubbles;
     float edge=smoothstep(.0,.09,height);
     float porous=.09*smoothstep(.127,.25,height);
     if(white<.619-.24*edge+porous+.19*(q.y-.5)+.14*(spray.y-.5))discard;
     float foam=smoothstep(.36,.69,white+.036*edge);
     vec3 color=mix(vec3(.16,.46,.49),vec3(.96,1.19,1.21),foam);
     gl_FragColor=vec4(color*tint*(.46+.32*froth.y+.48*bubbles+.36*spray.y),1.);
   }
 `);
 add('岩肌から跳ね返る飛沫',spray,`
   attribute float period;
   varying vec2 local;
   varying float flash;
   void main(){
     vec3 speed=seed.xyz;
     float age=fract(clock/period+seed.w)*period;
     vec3 point=position+speed*age;
     point.y-=4.905*age*age;
     speed.y-=9.81*age;
     vec4 eye=viewMatrix*vec4(point,1.);
     float range=-eye.z;
     float size=detail*(1.-smoothstep(14.,25.,range));
     if(size<.01||point.y<.018||cameraPosition.y<0.){
       gl_Position=vec4(2.,2.,2.,1.);
       return;
     }
     vec2 motion=(viewMatrix*vec4(speed,0.)).xy;
     vec2 tangent=normalize(motion+vec2(.00001));
     vec2 crosswise=vec2(-tangent.y,tangent.x);
     float radius=.004+.010*fract(seed.w*971.3);
     eye.xy+=size*(crosswise*uv.x*radius+tangent*uv.y*(radius+.008*length(motion)));
     gl_Position=projectionMatrix*eye;
     local=uv;
     flash=.61+.66*fract(seed.w*564.5)+.31*cos(12.*clock+seed.y*7.);
   }
 `,`
   varying vec2 local;
   varying float flash;
   void main(){
     float d=dot(local,local);
     if(d>1.)discard;
     gl_FragColor=vec4(tint*vec3(1.,1.21,1.39)*flash*(1.25-.61*d),1.);
   }
 `);
 const cold=new T.Color(.09,.21,.36),warm=new T.Color(1.28,.77,.51);
 function update(t,focus,night,quality){
   root.visible=!!focus&&hypot(focus.x,focus.z+33)<39;
   if(!root.visible)return;
   clock.value=t;
   tint.value.setRGB(1,1,1).lerp(warm,min(1,night/.56)).lerp(cold,max(0,(night-.56)/.44));
   detail.value=quality?.73:1;
 }
 return {update};
};
