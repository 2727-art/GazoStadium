'use strict';
// The four ranges are nested, eroded reliefs in lake space. Both the main
// camera and its mirror look at the same slopes, glaciers and saddles.
window.createBlueRange=function(scene,kit,world){
 const T=THREE,{floor,abs,sin,cos,min,max,PI}=Math;
 const rand=kit.rng(77351),field=Float32Array.from({length:65536},()=>rand());
 const mix=(a,b,s)=>a+(b-a)*s;
 function noise(x,y,n=256){
   const i=floor(x),j=floor(y),a=i&(n-1),b=(i+1)&(n-1),c=(j&(n-1))*256,d=((j+1)&(n-1))*256;
   let u=x-i,v=y-j;
   u*=u*(3-2*u);v*=v*(3-2*v);
   return mix(mix(field[c+a],field[c+b],u),mix(field[d+a],field[d+b],u),v);
 }
 const positions=[],attributes=[],indices=[],coarseIndices=[];
 // Each summit has its own elevation, side angles, spur direction and
 // depth. The slopes are a radial height field, intersecting in gullies.
 const peaks=[
   [[-.09,6,.74,.38,.29],[.16,8,.39,.78,-.21],[.61,4,.46,.38,.34],
    [.87,5,.57,.79,-.56],[1.25,7.9,.39,.58,.35],[1.79,5,.4,.69,.2],[2.22,9,.69,.68,.5]],
   [[-.27,11,.56,.52,-.42],[.22,14.7,.69,.51,.27],[.46,9.3,.73,.57,-.14],
    [.73,7.2,.65,.66,.33],[1.04,12.5,.84,.75,-.55],[1.25,9.5,.44,.69,.6],
    [1.59,15,.75,.54,.19],[2.21,16,.68,.61,.33],[2.45,13,.8,.48,-.32]],
   [[-.36,24,.91,.79,.11],[-.047,29,.72,1.,.27],[.194,26,.78,.91,-.51],
    [.258,32,.86,1.17,.24],[.361,21,.76,.72,.2],[.62,21,.77,.79,-.2],
    [.709,29,.69,.74,-.3],[.829,43.4,1.21,1.58,-.49],[.866,37,1.56,1.12,.3],
    [.926,29,1.31,.94,.25],[1.065,19,.77,1.,-.05],[1.31,24,.84,.83,-.5],
    [1.435,34,1.02,.97,.33],[1.528,29,.78,.98,.39],[1.814,19,.91,.86,.3],
    [2.07,34,.63,.87,-.41],[2.43,29,1.,.77,.15]],
   [[-.2,20,.66,.49,.22],[.36,24,.58,.74,.1],[.57,17,.48,.76,.43],
    [.77,23,.36,.77,-.21],[1.01,24,.68,.73,.17],[1.29,17,.39,.44,.1],
    [1.595,34.3,.61,.57,-.44],[1.71,29,.46,.73,-.32],[2.04,21,.83,.64,.13],[2.34,27,.43,.47,-.42]]
 ];
 function range(layer,depth,relief,cols,rows){
   const main=layer===2,close=layer<2,start=positions.length/3;
   const f=[.21,.45,1.,.71][layer];
   const summits=peaks[layer].map(([theta,top,left,right,tilt],i)=>({
     theta,top,left,right,tilt,
     back:main&&top>40?9:(.07+.18*rand())*relief,
     grade:1.04+.33*rand()+.14*sin(i)
   }));
   for(let i=0;i<=cols;i++){
     const u=i/cols,a=u*3.21-.51;
     const s=a*depth+157.21*layer;
     const end=min(1,u*14,(1-u)*14);
     for(let j=0;j<=rows;j++){
       const t=j/rows,r=depth-relief*t;
       // Warp the watershed before evaluating its planes. Short-wavelength
       // incisions run diagonally into the larger tributaries.
       const tangent=5.7*(noise(.12*s,.081*r)-.5)+1.54*(noise(.34*s,.19*r)-.5);
       const radial=6.4*(noise(.082*s,.099*r)-.5)+1.5*(noise(.28*s,.41*r)-.5);
       let top=-3;
       for(let k=0;k<summits.length;k++){
         const p=summits[k],x=(a-p.theta)*depth+f*tangent;
         if(abs(x)>p.top*3+6)continue;
         const d=t*relief-p.back+f*radial;
         const y=x+d*p.tilt;
         const hip=max(-y*p.left,y*p.right);
         const face=max(hip+.37*d,.53*hip+max(d*p.grade,-d*2.3));
         const ridge=.78*p.grade*d+abs(x-.44*d)*1.16+3.8;
         const z=p.top-min(face,max(ridge,-2.31*d+hip));
         top=max(top,z);
       }
       const vein=s+f*tangent-.23*r;
       const ridge=1-2*abs(noise(vein*.22,r*.13)-.5);
       const spur=1-2*abs(noise(vein*.42,7+r*.28)-.5);
       const seam=1-2*abs(noise(vein*.89,3+r*.57)-.5);
       const reliefNoise=3.1*(ridge-.58)+1.77*(spur-.56)+1.24*(seam-.57)+.41*(rand()-.5);
       const drop=Math.min(1,(1-t)*6,t*24);
       const height=mix(-2,top+f*reliefNoise,end*end*(3-2*end)*drop);
       const k=positions.length/3;
       positions.push(84+r*sin(a),height,-49-r*cos(a));
       attributes.push(layer,vein,t,.36*ridge+.38*spur+.26*seam);
       if(i&&j){
         const b=k-rows-1;
         if((i+j)%2)indices.push(b-1,b,k-1,b,k,k-1);
         else indices.push(b-1,b,k,b-1,k,k-1);
       }
     }
   }
   // Keep the same ridges and shading when thinning the grid. Both
   // geometries use the same vertex buffers, only their indices differ.
   const step=main?2:3;
   for(let i=0;i<cols;i+=step)for(let j=0;j<rows;j+=step){
     const a=start+i*(rows+1)+j,b=a+min(step,cols-i)*(rows+1);
     const width=min(step,rows-j);
     coarseIndices.push(a,a+width,b,b,a+width,b+width);
   }
 }
 range(3,138,32,485,16);
 range(2,110,47,871,59);
 range(1,77,25,433,21);
 range(0,56,15,310,13);
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('relief',new T.Float32BufferAttribute(attributes,4));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 const coarse=new T.BufferGeometry();
 for(const [key,attr] of Object.entries(geometry.attributes))coarse.setAttribute(key,attr);
 coarse.setIndex(coarseIndices);
 geometry.computeBoundingSphere();coarse.boundingSphere=geometry.boundingSphere;
 // Keep four independent scales of the fracture field in one tiled map.
 const data=new Uint8Array(256*256*4);
 for(let i=0;i<65536;i++){
   const x=i%256,y=i>>8;
   for(let k=0;k<4;k++){
     const period=4**(k+1);
     data[i*4+k]=255*noise(x*period/256,y*period/256,period);
   }
 }
 const grit=new T.DataTexture(data,256,256);
 grit.wrapS=grit.wrapT=T.RepeatWrapping;
 grit.magFilter=T.LinearFilter;grit.minFilter=T.LinearMipmapLinearFilter;
 grit.generateMipmaps=true;grit.needsUpdate=true;
 const sun=scene.children.find(o=>o.isDirectionalLight);
 const vars={
   grit:{value:grit},clock:{value:0},night:{value:0},winter:{value:0},
   lightDir:{value:new T.Vector3()},tint:{value:new T.Color()},
   mist:{value:scene.fog.color},fogRate:{value:.009}
 };
 const mat=new T.ShaderMaterial({
   side:T.DoubleSide,uniforms:vars,
   vertexShader:`
     attribute vec4 relief;
     varying vec4 hills;
     varying vec3 rock;
     varying vec3 slope;
     void main(){
       rock=position;slope=normal;hills=relief;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }
   `,
   fragmentShader:`
     varying vec4 hills;
     varying vec3 rock;
     varying vec3 slope;
     uniform sampler2D grit;
     uniform float clock,night,winter,fogRate;
     uniform vec3 lightDir,tint,mist;
     void main(){
       float layer=hills.x;
       float high=smoothstep(1.1,1.9,layer);
       float farBank=smoothstep(2.1,2.8,layer);
       float altitude=rock.y;
       vec2 bed=vec2(hills.y+.56*altitude,altitude-hills.y*.27);
       vec4 fault=texture2D(grit,bed*vec2(.038,.064))-.5;
       vec2 cut=vec2(hills.y*.121,altitude*.042)+fault.xy*.084;
       vec4 chips=texture2D(grit,cut)-.5;
       vec4 plates=texture2D(grit,bed*vec2(.012,.143)+.07*fault.xy)-.5;
       float vein=.32*fault.x+.37*fault.y+.21*fault.z+.10*fault.w;
       float striae=.8*plates.y+.56*plates.z+.38*plates.w;
       float furrow=.45*chips.x+.49*chips.y+.27*chips.z+.13*chips.w;
       vec3 face=normalize(cross(dFdx(rock),dFdy(rock)));
       vec3 N=normalize(mix(normalize(slope),face,.29)+.37*vec3(furrow,vein,striae*.52));
       float sun=max(0.,dot(N,lightDir));
       float shelf=clamp(N.y,0.,1.);
       float groove=clamp(.79*hills.w+.3*vein+.36*furrow,0.,1.);
       float visibility=smoothstep(.35,.77,sun+.49*groove+.23*vein-.29);
       // Broken bands of darker gneiss on the exposed faces. The offset
       // changes with each buttress so the seams stop at the ravines.
       float stratum=altitude*.69-hills.y*.34+1.45*fault.x+1.95*chips.x+.68*chips.z;
       float cleft=1.-smoothstep(.016,.29,abs(sin(stratum*2.14)));
       float glint=smoothstep(.72,.995,cos(6.6*stratum+.42*striae));
       float bedrock=clamp(.62-.51*shelf+.34*chips.y,.0,.86);
       float grade=1.+bedrock*(.32*glint-.46*cleft+.52*plates.z+.38*chips.z);
       float shade=(.79+.39*groove+.53*vein+.34*striae+.36*furrow)*grade;
       float frost=altitude+16.*(shelf-.68)+14.5*vein+7.1*furrow+8.9*striae
                   -4.8*groove+10.*winter-3.92*bedrock*cleft;
       float cap=smoothstep(22.,26.,frost)*high;
       float top=smoothstep(33.,40.,altitude+12.*vein+5.*striae);
       float talus=smoothstep(.48,.87,shelf+vein+.17*striae);
       float snow=max(cap,top*.93);
       snow=max(snow,smoothstep(12.,29.,altitude+9.*winter)*talus*.87);
       vec3 granite=mix(vec3(.027,.051,.103),vec3(.093,.117,.159),visibility);
       vec3 pine=mix(vec3(.005,.029,.044),vec3(.021,.083,.086),visibility);
       float trees=smoothstep(7.,16.,altitude+6.9*vein+5.*chips.w-2.*talus);
       vec3 crag=mix(pine,granite,trees)*shade;
       vec3 blue=vec3(.187,.352,.618)*(.77+.19*shelf+.21*groove+.37*vein);
       vec3 diffuse=mix(crag,blue,snow);
       vec3 diffuseSun=mix(vec3(.106,.094,.103)*shade*(.39+.61*trees),vec3(1.3,1.14,1.04)*(.92+.12*shade),snow);
       vec3 c=diffuse*mix(vec3(1.),vec3(.13,.16,.245),night*night);
       c+=diffuseSun*sun*(.08+.92*visibility)*tint;
       // Blue air sits deep in the valleys while the summits stay lit.
       float dist=length(rock-cameraPosition);
       float vapour=dist*fogRate*mix(.54,.27,smoothstep(.0,35.,altitude));
       float haze=1.-exp(-vapour*vapour);
       float evening=smoothstep(.14,.57,night)*(1.-smoothstep(.59,.93,night));
       vec3 sky=mix(vec3(.13,.294,.546),vec3(.32,.104,.152),evening);
       sky=mix(sky,vec3(.014,.035,.103),smoothstep(.63,.98,night));
       vec3 atmosphere=mix(mist,sky,.66);
       c=mix(c,atmosphere,clamp(.014+.36*farBank+.043*layer+haze,0.,.97));
       // Wind moves narrow veils through the saddles.
       vec2 wind=vec2((hills.y-.31*clock)*.008,altitude*.061);
       vec3 cloud=texture2D(grit,wind+.09*fault.xy).rgb;
       float band=altitude-10.6-4.25*fault.x-3.5*cloud.x;
       float veil=exp(-.31*band*band)*smoothstep(.37,.79,dot(cloud,vec3(.6,.3,.1)));
       c=mix(c,mix(mist,atmosphere,.36),veil*high*.71);
       gl_FragColor=vec4(c,1.);
     }
   `
 });
 const mesh=new T.Mesh(geometry,mat);
 mesh.name='青の深み・白銀の連峰';scene.add(mesh);
 function update(t,focus,night,quality,season){
   mesh.geometry=quality||!focus||focus.x<40?coarse:geometry;
   vars.clock.value=t;vars.night.value=night;vars.winter.value=season===3?1:0;
   vars.lightDir.value.copy(sun.position).sub(sun.target.position).normalize();
   vars.tint.value.copy(sun.color).multiplyScalar(sun.intensity*.31);
   vars.fogRate.value=scene.fog.density;
 }
 return {update,mesh};
};
