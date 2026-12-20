'use strict';
// The same camera flies from a waterside tracking shot to the bow, then
// matches the onboard projection before the normal gangway camera takes over.
window.createHomeLens=function({boat,skiff,cat,state,settings}){
 const {min,max,exp,sin,cos,hypot,atan2,tan,PI}=Math;
 const clamp=x=>max(0,min(1,x)),mix=(a,b,u)=>a+(b-a)*u;
 const fade=x=>{const k=clamp(x);return k*k*(3-2*k);};
 const angle=x=>atan2(sin(x),cos(x));
 const eye=new THREE.Vector3(),aim=new THREE.Vector3();
 // The first shot tracks the skiff against a point in the actual lake.
 // Landmark XZ, setback, eye height, look height, FOV and initial orbit.
 const views={
   '葦の入江':[-46,-16,4.9,2.46,1.18,52,-.43],
   '灯りの浅瀬':[-6,6,5.1,2.04,1.26,49,.33],
   '白砂の浜':[50,-23,4.7,2.27,1.14,54,-.43],
   '沈み木の淵':[-59,-49,3.6,1.56,1,61,-.66],
   '島間の瀬':[-4.15,-32.85,5.1,2.12,1.31,54],
   '青の深み':[109,-77,3.42,1.49,1.02,61,.65],
   '滝下の瀬':[-20,-69,5.4,2.08,1.53,57,.31],
   '大渦':[-24,-107,5.1,7.6,3.61,60],
   '竜の淵':[24,-81,5.4,2.15,1.46,55,.35]
 };
 // Positions in the level skiff frame, in metres. Easing at an extremum
 // prevents a camera sweeping through the gunwale between authored poses.
 // distance fraction, eye xyz, point of interest xyz, vertical field of view
 const rail=[
  [0,    3.7,  2.75, 4.62,   .14, .94,-.11,  39],
  [.16,  3.55, 1.68, 2.26,   .12, .77,-.17,  43],
  [.27,  2.9,  1.34,  .91,   .05, .73,-.36,  45],
  [.36,  1.38, 1.28, -.08,  -.11, .594,-.716,46],
  [.44,   .37,  .933,-.132, -.16, .561,-.83, 42],
  [.53,   .11,  .76, -.161, -.158,.559,-.821,42],
  [.645,  .01,  .717,-.155, -.116,.565,-.822,44],
  [.72,  -.041, .791,-.062, -.074,.604,-.82, 48],
  [.86,  -.047, .931, .137,  .014,.805,-.99, 56],
  [1,    -.013,1.032, .329,  .025,.857,-1.31,62]
 ];
 const slope=(a,b,n)=>(b[n]-a[n])/(b[0]-a[0]);
 function tangent(i,n){
   if(i===0||i===rail.length-1)return 0;
   const l=slope(rail[i-1],rail[i],n),r=slope(rail[i],rail[i+1],n);
   return l*r<=0?0:2*l*r/(l+r);
 }
 function sample(p,i,n){
   const a=rail[i],b=rail[i+1],d=b[0]-a[0],f=clamp((p-a[0])/d);
   return mix(a[n],b[n],fade(f))+d*f*(1-f)*((1-f)*tangent(i,n)-f*tangent(i+1,n));
 }
 let bearing=null,rise=0,shot='',showRower=false,compact=false;
 let view=null,length=0,meetsPier=null,lastProgress=0;
 function reset(metres,site){
   bearing=null;rise=0;shot='';showRower=false;
   length=metres??hypot(boat.x+4,boat.z+6.8);
   compact=length<8;
   view=compact?null:views[site?.habitat];
   meetsPier=view&&createCampLandings().pierWorld(site).meetsPier;
 }
 function world(v,a){
   const x=v.x,z=v.z;
   v.x=boat.x+x*cos(a)-z*sin(a);
   v.z=boat.z+x*sin(a)+z*cos(a);
 }
 function draw(camera,t,dt,aspect,progress,stage){
   const dock=stage==='dock',u=dock?1:clamp(progress),end=dock?fade(progress):0;
   // Spend the extra distance on the lake and the approach, keeping
   // the close view of the cat centred around its head tilt.
   const p=view?u-.105*fade((length-38)/62)*sin(2*PI*u):u;
   const h=boat.heading,age=cat.form*.5,portrait=clamp((1.22-aspect)/.65);
   const onboardFov=aspect>1.23?64:aspect>.8?69:81;
   const y=1.16+skiff.root.position.y*(settings.calm?.12:1);
   const stern=aspect<.8?.52:.423;
   const close=fade((p-.29)/.18)*(1-fade((p-.65)/.22));
   // Motion reduction holds the ordinary seated view, with no camera rail.
   if(settings.calm){shot='bow';showRower=false;return;}
   let i=0;while(i<rail.length-2&&p>rail[i+1][0])i++;
   const key=n=>sample(p,i,n);
   eye.set(key(1),key(2),key(3));
   aim.set(key(4),key(5),key(6));
   let fov=key(7);
   const wide=1-fade((p-.22)/.19);
   // Keep the lens out of overhanging branches on narrow screens.
   const scale=1+wide*min(view ? .28 : 1.35,max(0,1.13/aspect-1)*.65);
   eye.multiplyScalar(scale);
   eye.y+=.081*age*close;
   aim.y+=.056*age*close;
   aim.x-=portrait*(.094*close+.019);
   // Pass above the moving oar before pulling back for a tall screen.
   eye.y+=portrait*.083*fade((p-.32)/.1)*(1-fade((p-.44)/.055));
   eye.z+=portrait*(.191*close+.13*(1-wide))*fade((p-.423)/.108);
   fov+=portrait*(9+7*(1-close))+close*(1.8+age*5.4);
   // Reacquire from the current position after a free-look interval.
   const first=bearing===null||view&&u-lastProgress>.02;
   lastProgress=u;
   let course=h,reveal=0;
   if(view){
     const [x,z,r,high,look,field,bias=0]=view;
     const span=min(33,length*.33);
     reveal=1-fade((u*length/span-.34)/.66);
     if(reveal>0){
       // Orbit about the hull without cutting through it, even when
       // the boat reverses course to clear the end of the gangway.
       const a=atan2(x-boat.x,boat.z-z)+atan2(eye.x,eye.z)+bias*(1-fade(u*length/9))*(1-.43*portrait);
       const radius=hypot(eye.x,eye.z),k=mix(1,r/radius,reveal);
       eye.x*=k;eye.z*=k;eye.y=mix(eye.y,high*(1+.16*portrait),reveal);
       aim.x*=1-reveal;aim.z*=1-reveal;aim.y=mix(aim.y,look,reveal);
       fov=mix(fov,field+19*portrait,reveal);
       course=a+angle(h-a)*(1-reveal);
     }
   }
   // Let the skiff turn in frame while leaving a mooring. The camera
   // picks up its new course as soon as the oars start moving it away.
   if(first)bearing=course;
   const limit=dt*(view ? .47+.21*clamp(boat.speed) : .25+.58*clamp(boat.speed));
   bearing+=max(-limit,min(limit,angle(course-bearing)*(1-exp(-dt*2.8))));
   const yaw=h+angle(bearing-h)*(1-fade(view?(p-.30)/.115:(p-.14)/.2));
   showRower=p<.429;
   shot=p<.36?'outside':p<.73?'cat':'bow';
   if(compact){
     eye.set(.021,.85+.08*age,.105+.19*portrait);
     aim.set(-.098-.082*portrait,.61+.05*age,-.8);
     const k=fade((p-.14)/.86);
     eye.y+=k*.19;aim.set(mix(aim.x,0,k),mix(aim.y,.952,k),mix(aim.z,-1.27,k));
     fov=50+8*k+12*portrait;showRower=false;shot=p<.48?'cat':'bow';
   }
   const bob=skiff.root.position.y;
   eye.y+=bob*(.28+.67*(1-wide));
   aim.y+=bob*(.11+.8*close);
   if(end>0){
     eye.x*=1-end;eye.y=mix(eye.y,y,end);eye.z=mix(eye.z,stern,end);
     aim.x*=1-end;aim.y=mix(aim.y,y+(1.31+stern)*tan(state.pitch+.005*sin(t*1.92)),end);
     aim.z=mix(aim.z,-1.31,end);
     fov=mix(fov,onboardFov,end);
   }
   world(eye,compact?h:yaw);world(aim,compact?h:yaw);
   // Near a bank, lift the exterior tracking view over foreground foliage.
   let lift=0;
   if(!compact&&wide>0){
     for(let j=1;j<=12;j++){
       const x=mix(boat.x,eye.x,j/12),z=mix(boat.z,eye.z,j/12);
       const bank=lakeWorld.ground(x,z);
       lift=max(lift,fade((bank+.55-.49*reveal)/.65));
       // Some detours pass the hearth a second time. Rise before
       // crossing the rail so the lanterns do not obscure the cat.
       if(meetsPier&&meetsPier(x,z,1.02))lift=max(lift,.59);
     }
   }
   rise=first?lift:rise+max(-dt*.51,min(dt*.57,(lift-rise)*(1-exp(-dt*3.4))));
   const clearance=rise*wide;
   eye.x=mix(eye.x,boat.x,.72*clearance);
   eye.z=mix(eye.z,boat.z,.72*clearance);
   eye.y+=clearance*3.7;
   camera.position.copy(eye);camera.lookAt(aim);
   const half=camera.near*tan(fov*PI/360),side=half*aspect;
   camera.projectionMatrix.makePerspective(-side,side,half,-half,camera.near,camera.far);
   camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
 }
 return {reset,draw,get shot(){return shot;},get showRower(){return showRower;}};
};
