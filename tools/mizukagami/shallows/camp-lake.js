'use strict';
// Fixed waterside seats in the same world coordinates as the fishing boat.
// Eye XYZ in metres, heading and pitch in radians, vertical angle in degrees.
// Keep the principal landmark above the food, with room for the reflected shore.
window.createCampLake=function(env){
 const {post,renderer,land,flora,village,tender,settings,life}=env;
 const {sin,cos,min,max,tan,PI}=Math;
 const banks={
   '葦の入江':[-40,1.42,-8.22,-1.014,-.309,51],
   '灯りの浅瀬':[-1,1.6,-11,3.36,-.111,54],
   '白砂の浜':[43,1.65,-10,.30,-.176,51],
   '沈み木の淵':[-55,1.56,-44.3,-.713,-.225,54],
   '島間の瀬':[-1.53,1.37,-22.43,-.40,-.127,54],
   '青の深み':[78,1.62,-42,.70,-.058,54],
   '滝下の瀬':[-19,1.85,-44,-.16,-.041,54],
   '大渦':[-20,7,-96,-.493,-.836,54],
   '竜の淵':[24,1.7,-54,-.126,-.117,54]
 };
 const cam=new THREE.PerspectiveCamera(54,1,.045,300);
 const focus={x:0,z:0,heading:0,speed:0,turn:0};
 const buffer=post.makeWindow(),soft=post.makeWindow();
 const screen=new THREE.OrthographicCamera(-1,1,1,-1,0,2);
 // Circular defocus in linear light. The view opens into focus as the
 // camera rises, leaving highlights and reflections for the common bloom.
 const pixel={value:new THREE.Vector2()},defocus={value:0};
 const lens=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
   uniforms:{source:{value:buffer.texture},pixel,defocus},
   vertexShader:`varying vec2 q;
    void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`varying vec2 q;
    uniform sampler2D source;uniform vec2 pixel;uniform float defocus;
    void main(){
      vec3 sum=texture2D(source,q).rgb;
      vec2 radius=pixel*defocus;
      for(int i=0;i<12;i++){
        float k=float(i),a=k*2.4;
        vec2 d=vec2(cos(a),sin(a))*sqrt((k+.5)/12.)*radius;
        sum+=texture2D(source,q+d).rgb;
      }
      gl_FragColor=vec4(sum/13.,1.);
    }`,
   depthTest:false,depthWrite:false
 }));
 lens.frustumCulled=false;
 let config,dirty=true,last=-100,startTime=0;
 const breeze=new THREE.Vector2(),bankWind=new THREE.Vector2();
 const glint=new THREE.Vector4(),ray=new THREE.Vector3();
 function wind(live){
   const yaw=banks[config.habitat][3];
   window.lakeBreeze(env.now(),live?.rain??+(config.weather===2),breeze);
   return bankWind.set(breeze.x*cos(yaw)+breeze.y*sin(yaw),breeze.y*cos(yaw)-breeze.x*sin(yaw));
 }
 const hidden=[];
 function start(next,timeline){
   if(timeline)startTime=timeline.water-timeline.since;
   else if(!config||config.habitat!==next.habitat)startTime=env.now();
   config=next;dirty=true;
 }
 // Frame changes must reach the water and its reflection even when the
 // meal clock is stopped or the shore normally skips a rendering pass.
 let lastLens,lastX,lastY;
 function draw(aspect,wide,close,eye,aim,frame=null,t=env.now(),fireX=0,power=0){
   const light=settings.quality;
   const lensName=frame?.lens,panX=frame?.x??0,panY=frame?.y??0,zoom=frame?.zoom??1;
   const changed=lastLens!==lensName||lastX!==panX||lastY!==panY||cam.zoom!==zoom;
   if(!dirty&&!changed&&t>=last&&t-last<(light?1/20:1/32)&&aspect===cam.aspect)return;
   lastLens=lensName;lastX=panX;lastY=panY;
   const dt=dirty||t<last?4:min(.16,t-last);
   const {habitat,time,weather,season}=config;
   const [x,y,z,bearing,tilt,fov]=banks[habitat];
   const narrow=max(0,min(1,(1.35-aspect)/.92));
   const angle=fov+14*narrow+3*wide;
   const shift=.126-Math.atan(.14*min(1.78,aspect)*tan(angle*PI/360));
   const delta=Math.atan2(aim.x-eye.x,eye.z-aim.z)*.29;
   const yaw=bearing+shift+delta;
   const side=(eye.x-6)*.012,forward=(eye.z-100)*.005;
   focus.x=x+side*cos(bearing)-forward*sin(bearing);
   focus.z=z+side*sin(bearing)+forward*cos(bearing);
   focus.heading=yaw;
   cam.position.set(focus.x,y+(eye.y-36)*.006,focus.z);
   const span=.38*tan(angle*PI/360);
   // Yaw around world up, just as the lake's clip-plane mirror does.
   // Tilting its horizon locally would skew the reflection over the eddy.
   const pitch=tilt+.06*wide-.047*close-.063*narrow;
   const pan=Math.atan(panX*span*min(2,aspect)/cos(pitch));
   cam.rotation.set(pitch+Math.atan(panY*span),-yaw-pan,0,'YXZ');
   cam.zoom=zoom;
   cam.aspect=aspect;cam.fov=angle;cam.updateProjectionMatrix();cam.updateMatrixWorld();
   const wet=weather===2,sky=weather===1||weather===3||weather===4?weather:undefined;
   const night=post.lighting(t,dt,time,wet,undefined,sky,focus,season);
   village(t,night,0);flora(t,night);
   tender.root.position.set(12.94,.024*sin(2.07*t)+.012*cos(t*3.04),-2.34);
   tender.root.rotation.set(.014*sin(t*1.5),.019*cos(t),-.026*cos(t*1.74),'YXZ');
   tender.update(t,0,0,night,true,1);
   life.waterfront(habitat==='灯りの浅瀬'?null:focus,time,weather,season,yaw+pan);
   land(t,night,weather!==0&&weather!==4,focus,t-startTime+1.2,null,season,null,yaw);
   life.campAir(t,dt,focus,night,wet);
   env.seasons(season,t,cam,weather);
   const h=max(2,Math.round(min(renderer.domElement.height,light?480:900,(light?910:1750)/aspect)));
   const w=max(2,Math.round(aspect*h));
   buffer.setSize(w,h);soft.setSize(w,h);pixel.value.set(1/w,1/h);
   defocus.value=(.95+2.25*close)*(1-.73*wide)*min(1.25,h/680);
   // Only mask the play session in the auxiliary render. Never detach,
   // reparent or reset the current fishing rig, catch, lap or character.
   try{
     for(const item of env.foreground()){
       if(item?.visible){item.visible=false;hidden.push(item);}
     }
     // Project the foreground fire into the different lens of the lake
     // camera. Confine the warm response to the near, wind-ruffled water.
     ray.set(fireX,-.43,.5).unproject(cam).sub(cam.position).normalize();
     const reach=min(8,(cam.position.y+.54)/max(.09,-ray.y));
     const edge=max(0,min(1,1.45-Math.abs(fireX)));
     glint.set(focus.x+ray.x*reach,.54,focus.z+ray.z*reach,power/1770*edge);
     post.draw(cam,focus,0,buffer,0,glint);
   }finally{
     for(const item of hidden)item.visible=true;
     hidden.length=0;
   }
   renderer.setRenderTarget(soft);renderer.render(lens,screen);
   last=t;dirty=false;
 }
 function end(){
   config=null;env.restore();
 }
 return {start,draw,end,wind,texture:soft.texture,snapshot:()=>({water:last,since:last-startTime})};
};
