'use strict';
// During a visit, borrow the lake and its real lighting/render passes.
// A place contains no screenshot or duplicate copy of the world.
window.createRestScene=function(env,places){
 const T=THREE,{scene,kit,settings,skiff,tender,cat,petting,quiet,life,post,stroll,goal,creel,land,village,flora}=env;
 const {PI,cos,sin,abs,min,max,exp,atan2,hypot}=Math;
 const v=()=>new T.Vector3(),clamp=(n,a=0,b=1)=>min(b,max(a,n)),smooth=n=>clamp(n)**2*(3-2*clamp(n));
 const angle=n=>atan2(sin(n),cos(n));
 const deck=createRestTerrace(kit),assets=createRestFurniture(kit),goods=new Map();
 const group=new T.Group(),sitter=createWalker(kit),eye=new T.PerspectiveCamera(41,1,.038,300);
 group.name='いつもの場所';group.add(deck.root,sitter.root);group.visible=false;scene.add(group);
 const restHand=createStrokingHand(kit,true);
 restHand.root.visible=false;scene.add(restHand.root);
 const lamp=new T.PointLight(0xffaf5a,0,2.1,1.68);
 group.add(lamp);
 const up=new T.Vector3(0,1,0);
 const pos=v(),aim=v(),tmp=v(),contact=v(),reach=v(),start=v(),target=v(),perch=v(),local=v();
 const shaft=new T.Quaternion();
 const padMat=new T.MeshBasicMaterial({map:kit.halo,color:0x2d130d,transparent:true,depthWrite:false,opacity:.69});
 const shadow=new T.Mesh(new T.PlaneGeometry(.83,.57),padMat);
 shadow.rotation.x=-PI*.5;group.add(shadow);
 const shore={mode:'walk',hero:{speed:0,x:0,z:0},hideRower:true,paths:stroll.paths};
 const actionLength={tilt:3.2,groom:4.3,follow:5.4,doze:7.8,yawn:3.7};
 let current,items,editing,restore,props,cam,dirty,half,offset;
 let primary,bed=false,leap=1,phase=0,gesture=null,delay=0,seq=0;
 let arrival=null;
 let yaw=0,pitch=0,radius=0,turn=0,incline=0,zoom=1,focus=0,hand=0,petTime=0,holding=false,sweep=0,drag=0;
 function open(site,layout,mode){
   const root=cat.root,parent=root.parent,visible=root.visible,pad=cat.pad.visible;
   const position=root.position.clone(),rotation=root.quaternion.clone(),scale=root.scale.clone();
   const hidden=[goal,...Object.values(stroll.actors),stroll.ramp].filter(o=>o.visible);
   const moored=skiff.root.position.clone(),facing=skiff.root.quaternion.clone();
   restore=()=>{
     parent.add(root);root.position.copy(position);root.quaternion.copy(rotation);root.scale.copy(scale);
     root.visible=visible;cat.pad.visible=pad;cat.press.value.w=0;
     for(const obj of hidden)obj.visible=true;
     skiff.root.position.copy(moored);skiff.root.quaternion.copy(facing);
   };
   current=site;group.visible=true;
   group.position.set(site.cx,site.y,site.cz);group.rotation.set(0,site.turn,0,'YXZ');
   Object.assign(shore.hero,{x:site.cx,z:site.cz});
   deck.place({kind:site.kind,height:(x,z)=>places.height(site,x,z)-site.y});
   for(const o of hidden)o.visible=false;
   stroll.clearSight();
   props={...petting.props(true),hand:restHand};group.add(root);
   root.visible=true;root.scale.setScalar(.0124);cat.pad.visible=false;
   editing=mode;bed=false;leap=1;seq=0;phase=0;gesture=null;delay=1.25;
   updateItems(layout);
   view(0,true);life.quiet(.76);
 }
 function end(){
   if(!current)return;
   finishArrival();
   restore();restore=null;current=null;
   group.visible=false;quiet.glimmer.visible=false;
   hand=petTime=holding=0;props.hand.root.visible=false;props.fill.intensity=0;
   life.purr(0);life.quiet(0);
 }
 function updateItems(layout){
   items=layout;
   for(const [id,obj] of goods)obj.root.visible=!!items[id];
   for(const [id,p] of Object.entries(items)){
     if(!goods.has(id)){
       const obj=assets.make(id);goods.set(id,obj);
       group.add(obj.root);
     }
     const m=goods.get(id).root;
     m.visible=true;m.position.set(p.x,0,p.z);
   }
   if(!items.basket)bed=false;
   primary=items.bench?'bench':'rug';
   const seat=items[primary],h=items.bench?.42:.046;
   sitter.root.position.set(seat.x-.32,h,seat.z+.04);
   perch.set(seat.x+.27,h-.016,seat.z+.03);
   if(items.lamp)lamp.position.set(items.lamp.x,.205,items.lamp.z);
 }
 function view(kind,snap=false){
   if(kind!==1){heldOff();hand=0;}
   cam=kind;turn=kind===2?PI-.41:kind===1?-.26:.115;
   incline=kind===2?.32:kind===1?.23:.225;
   zoom=1;
   if(snap){yaw=turn;pitch=incline;focus=kind===1?1:0;radius=0;}
   dirty=true;
 }
 function edit(on){
   finishArrival();
   editing=on;view(0,true);
   bed=holding=false;leap=1;hand=petTime=0;gesture=null;delay=.9;
   life.purr(0);
 }
 function orbit(dx,dy){
   turn-=dx*.006;
   incline=clamp(incline+dy*.004,.02,1.24);
 }
 function zoomBy(ratio){zoom=clamp(zoom*ratio,.70,1.65);}
 // A journey borrows the walking rig for takeoff and the seat rig for
 // the landing. Both use the current coat and age. The original actors
 // must also survive closing the scene halfway through the jump.
 function arrive(){
   if(!current||editing||arrival)return;
   const seat=items[primary],k=stroll.actors.k,m=current.mooring;
   const parent=k.parent,p=k.position.clone(),r=k.rotation.clone(),scale=k.scale.clone();
   const afloat=current.kind==='boat';
   const from=afloat?v().set(m.x+.81*sin(m.heading)-.246*cos(m.heading),.355,
     m.z-.81*cos(m.heading)-.246*sin(m.heading)):v().copy(stroll.cat);
   group.worldToLocal(from);
   if(!afloat){
     // The portable deck has just unfolded. Use the clear strip in front
     // of the cushion, even if the trail ended under a table or lantern.
     from.x=seat.x+clamp(from.x-seat.x,-.35,primary==='rug'?.44:-.14);
     from.y=primary==='rug'?.038:.015;
     from.z=seat.z+(primary==='rug'?.395:.457);
   }
   const dx=perch.x-from.x,dz=perch.z-from.z;
   const distance=hypot(dx,dz),flight=.48+distance*.115;
   const direction=atan2(dx,!afloat&&primary==='bench'?dz*.52:dz);
   group.add(k);k.scale.setScalar(.0124/.011);
   cat.root.visible=false;
   arrival={from,distance,flight,direction,sitting:sitter.root.position.clone(),
     beat:'leap',time:0,joined:0,release(){
     parent.add(k);k.visible=false;k.position.copy(p);k.rotation.copy(r);k.scale.copy(scale);
     cat.root.visible=true;this.release=null;
   }};
   delay=Infinity;
 }
 function join(){
   if(arrival?.beat!=='waiting')return;
   arrival.beat='joined';life.cue('content');
 }
 function finishArrival(){
   if(!arrival)return;
   arrival.release?.();
   sitter.root.position.copy(arrival.sitting);
   arrival=null;gesture=null;delay=1.9;seq=1;
   life.purr(0);
 }
 function approach(t,dt){
   const a=arrival;
   a.time+=dt;
   const elapsed=a.time-.32,air=clamp(elapsed/a.flight);
   const landed=elapsed-a.flight;
   if(air<1){
     // Ease out of the crouch, then let the paws tuck up and the
     // outstretched tail counterbalance the turn before touchdown.
     const k=stroll.actors.k,arc=4*air*(1-air);
     const crouch=sin(PI*clamp(a.time/.32));
     const rise=(settings.calm?.115:.245)+.117*a.distance;
     local.lerpVectors(a.from,perch,air);local.y+=arc*rise+.018;
     const turn=a.direction+angle(-.48-a.direction)*smooth((air-.38)/.62);
     stroll.poseCat(local.x,local.y,local.z,PI-turn,arc,t,settings.quality,dt,0);
     k.visible=true;k.rotation.x=-.098*crouch+.235*sin(2*PI*air)-.12*arc;
   }else{
     if(a.release)a.release();
     if(landed>.37&&a.beat==='leap'){a.beat='waiting';life.cue('content');}
   }
   if(a.beat==='joined'){
     a.joined+=dt;
     if(a.joined>=1.65){finishArrival();return;}
   }
   // Pause on the empty cushion and glance from it to the arriving
   // angler. A slow blink, ear flick and purr repeat if they linger.
   const waiting=max(0,landed-.37),loop=waiting%6.84;
   a.glance=smooth((loop-2.28)/.75)*smooth((5.27-loop)/.88);
   a.land=smooth(landed/.51);
   a.hold=1-smooth((a.joined-1.06)/.59);
   a.relax=sin(PI*clamp(landed/.32));
   const phase=loop/2.53,reach=(loop-2.55)/1.68;
   const weight=a.hold*smooth(waiting/.28)*(1-smooth(a.joined/.4));
   gesture=phase<1?{kind:'tilt',phase,weight}:null;
   if(reach>0&&reach<1){
     // A small invitation with the inside paw towards the vacant seat.
     gesture={kind:'follow',phase:reach,x:-.67,y:-.42,weight:weight*.81*sin(PI*reach)};
   }
 }
 function pointCamera(t,dt,aspect){
   if(dirty||eye.aspect!==aspect){
     const bar=document.getElementById('restEditBar').getBoundingClientRect();
     const top=document.getElementById('restHeading').getBoundingClientRect();
     const bottom=max(0,innerHeight-bar.y);
     half=clamp((innerHeight-bottom-top.bottom-14)/innerHeight,.34,.88);
     offset=(bottom-top.bottom)*.5;
     eye.aspect=aspect;dirty=false;
   }
   const k=settings.calm?1:1-exp(-6.1*dt);
   yaw+=angle(turn-yaw)*k;pitch+=(incline-pitch)*k;
   focus+=((cam===1?1:0)-focus)*k;
   const blend=focus;
   const seat=items[primary],catPos=cat.root.position;
   let elev=pitch,orbitAngle=yaw,dist;
   if(editing){
     elev=1.13;orbitAngle=0;
     dist=max(3.06/half,3.69/aspect)+.34;
     aim.set(0,.21,-.028);eye.fov=39;
     eye.setViewOffset(innerWidth,innerHeight,0,offset,innerWidth,innerHeight);
   }else{
     if(eye.view?.enabled)eye.clearViewOffset();
     const h=cat.form*.5;
     const together=max(3.24,2.15/aspect),near=max(1.04+.17*h,.78/aspect);
     const desired=((cam===2?.99:1)*together*(1-blend)+near*blend)/zoom;
     radius=radius?radius+(desired-radius)*k:desired;
     dist=radius;
     aim.set(seat.x*.5,(primary==='bench'?.65:.47)+.21*(1-min(1,aspect)),seat.z*.23);
     aim.lerp(tmp.copy(catPos).add(pos.set(0,.255+.094*h,.04)),blend);
     if(arrival){
       const a=arrival,seatTime=a.time-.32-a.flight;
       // Follow the jump, keep the spare place visible, then briefly
       // frame the kitten at eye level while the angler sits down.
       const lead=1-smooth((seatTime+a.flight*.9)/(a.flight+.62));
       const pull=smooth((a.joined-.46)/1.19);
       const close=settings.calm?0:smooth(a.joined/.46);
       const wide=max(1.48+.14*h,1.64/aspect);
       const start=max(2.58,1.88/aspect,(a.distance+.89)*1.63/aspect);
       const near=max(.676+.117*h,.565/aspect);
       const target=wide+(start-wide)*lead;
       dist+=(target+(near-target)*close-dist)*(1-pull);
       tmp.copy(perch).lerp(a.from,.47*lead);
       tmp.x-=.245*(1-close)*(1-lead);
       tmp.y+=.174+.063*h+.24*lead+(.125+.069*h)*close;
       aim.lerp(tmp,1-pull);
       elev+=(.155+.205*lead-.071*close-elev)*(1-pull);
       orbitAngle+=(-.19-.15*lead-.24*close*smooth((aspect-.7)/.65)-orbitAngle)*(1-pull);
     }
     if(!settings.calm)orbitAngle+=.012*sin(t*.32);
     eye.fov=41;
   }
   pos.set(sin(orbitAngle)*cos(elev),sin(elev),cos(orbitAngle)*cos(elev)).multiplyScalar(dist).add(aim);
   group.localToWorld(pos);group.localToWorld(aim);
   eye.position.copy(pos);eye.lookAt(aim);eye.updateProjectionMatrix();eye.updateMatrixWorld();
 }
 function hop(){
   if(!items.basket||editing)return;
   start.copy(cat.root.position);bed=!bed;leap=0;hand=petTime=0;holding=false;
   delay=.56;gesture=null;life.cue('content');
 }
 function action(kind){
   gesture={kind,weight:0,phase:0,x:0,y:0,seconds:actionLength[kind]};phase=0;
   if(kind==='follow'){heldOff();delay=1.3;}
 }
 function heldOff(){holding=false;petTime=0;drag=0;}
 function pet(){
   if(cam!==1||abs(angle(turn))>.55||incline>.52)view(1);
   holding=true;petTime=1.92;gesture=null;delay=1.6;
 }
 function release(){holding=false;drag=0;}
 function pose(t,dt){
   if(arrival)approach(t,dt);
   const a=arrival;
   leap=min(1,leap+dt*1.21);
   const leapY=sin(PI*leap)*(settings.calm?.065:.235);
   if(bed&&items.basket)target.set(items.basket.x,.10,items.basket.z);
   else target.copy(perch);
   const root=cat.root;
   if(leap<1)root.position.lerpVectors(start,target,smooth(leap));
   else root.position.copy(target);
   root.position.y+=leapY;
   shadow.visible=leap===1&&root.visible;shadow.position.copy(target);shadow.position.y+=.022;
   if(!holding)petTime=max(0,petTime-dt);
   const stroking=petTime>0&&leap===1&&focus>.90;
   hand=clamp(hand+(stroking?dt*3.6:-dt*3.2));
   if(!a&&!hand&&!holding&&!petTime&&leap>=1){
     if(!gesture){
       delay-=dt;
       if(delay<=0)action((bed?['doze','yawn','groom','tilt']:['tilt','follow','groom','yawn','doze'])[seq++%(bed?4:5)]);
     }
     if(gesture){
       phase+=dt/actionLength[gesture.kind];gesture.phase=clamp(phase);
       gesture.weight=smooth(min(phase,1-phase)*7);
       if(gesture.kind==='follow'){
         gesture.x=.79*cos(PI*(1.62*phase-.42));gesture.y=.12+.72*cos(3.2*PI*phase-.87);
       }
       if(phase>=1){gesture=null;delay=1.58;}
     }
   }
   const love=smooth(clamp((hand-.56)/.44));
   const look=(1-love)*(1-(gesture?.weight||0))*(.5+.5*cos(t*.71))**3;
   const meet=a?.hold||0;
   const seek=a?max(a.glance,smooth((a.joined-.38)/.6)):0;
   const attention=look*(1-meet)+(.212+.788*seek)*meet;
   root.rotation.set(0,-.18-.34*attention+.26*focus-(a ? .228*(1-a.land) : 0),0);
   sweep+=(drag-sweep)*(1-exp(-dt*10));
   const stroke=clamp(.48-.45*cos(t*3.72)+sweep*.21);
   const purr=max(love,gesture?.kind==='doze'?.47*gesture.weight:0,a?a.land*meet*.69:0);
   cat.update(t,settings.quality?1:2,{yaw:-.47*attention+.07*sin(t*1.17),
      lift:.24+.23*attention-meet*(.079+.36*seek*(1-smooth(a?.joined||0))),gesture,
      close:{lap:0,contact:love,stroke,side:sweep,leap:leapY*4+(a?.relax||0)*.51,rest:0}});
   sitter.root.visible=!editing&&focus<.84&&(!a||a.joined>=.46);
   if(a&&sitter.root.visible){
     const lower=1-smooth((a.joined-.46)/.52);
     sitter.root.position.x=a.sitting.x-.28*(1-smooth((a.joined-.46)/.27));
     sitter.root.position.y=a.sitting.y+.122*lower;
     sitter.root.position.z=a.sitting.z+.085*lower;
   }
   if(!editing)sitter.rest(t,primary,.73+.205*cos(t*.74),settings.calm);
   life.purr(purr);
   const palm=props.hand;
   palm.root.visible=hand>0;
   if(hand){
     cat.head.updateWorldMatrix(true,false);
     const z=6.6-5.15*stroke,x=.72+1.3*sweep;
     const y=8.4*Math.sqrt(max(.1,1-(x/9.47)**2-(z/8.27)**2));
     contact.set(x,y-.26,z).applyMatrix4(cat.head.matrixWorld);
     const fly=1-smooth(hand);
     shaft.setFromAxisAngle(up,current.turn);
     palm.root.position.copy(contact).add(reach.set(-1.25*fly,.22*fly,.26*fly).applyQuaternion(shaft));
     palm.root.rotation.set(-.19+.08*stroke,current.turn+.8+.10*stroke,.35+.1*fly,'YXZ');
     palm.pose(.29+.52*hand+.09*stroke);
     cat.press.value.set(contact.x,contact.y,contact.z,love);
   }else cat.press.value.w=0;
   root.getWorldPosition(pos);
   if(a?.release)stroll.actors.k.getWorldPosition(pos);
   props.fill.position.copy(pos).add(tmp.set(.14,.54,.44).applyQuaternion(group.quaternion));
   props.fill.intensity=.15+.16*focus;
 }
 function draw(t,dt,aspect,hour){
   const c=current,m=c.mooring;
   const climate=window.lakeClimate?.current();
   const wet=climate?climate.weather===2:settings.rain;
   const forward=eye.getWorldDirection(tmp);
   life.waterfront(m,climate?.time??hour,climate?.weather??(wet?2:0),climate?.season,Math.atan2(forward.x,-forward.z));
   const night=post.lighting(t,dt,climate?.time??hour,wet,undefined,climate?.weather,m,climate?.season);
   land(t,night,wet,m,0,null,climate?.season);village(t,night,0);flora(t,night);
   const bob=.023*sin(t*2.07)+.012*cos(t*3.04);
   const afloat=c.kind==='boat'&&!editing&&!settings.calm;
   group.position.y=c.y+(afloat?bob*.56:0);
   group.rotation.x=afloat?.006*sin(t*1.45):0;group.rotation.z=afloat?.009*cos(t*1.29):0;
   group.updateMatrixWorld();
   tender.root.position.set(12.94,bob*.85,-2.34);
   tender.update(t,0,0,night,true,1);
   skiff.root.position.set(m.x,bob,m.z);skiff.root.rotation.set(.01*sin(t*1.9),-m.heading,.018*sin(t*1.33),'YXZ');
   skiff.update(t,0,0,night,true,1);
   if(cat.form!==creel.form)cat.setForm(creel.form);
   deck.update(t,night);
   for(const obj of goods.values())if(obj.root.visible)obj.update(t,night);
   lamp.intensity=items.lamp?(.38+night*.68)*(.98+.028*sin(t*7.4)):0;
   pose(t,dt);pointCamera(t,dt,aspect);quiet.flight(eye,aspect,arrival?null:gesture);
   if(climate&&env.getSeasons){
     const scenery=env.getSeasons();
     if(climate.season===1)scenery.clear();
     else scenery.apply(climate.season,t,eye,settings.quality,settings.calm,climate.weather,true);
   }
   life.update(t,dt,m,night,wet,shore);
   post.draw(eye,m,0,null,0);
 }
 function catHit(x,y){
   if(!current||editing)return false;
   cat.head.getWorldPosition(pos);
   const radius=max(32,.13*innerHeight*eye.projectionMatrix.elements[5]/pos.distanceTo(eye.position));
   pos.project(eye);
   return hypot((pos.x+1)*innerWidth/2-x,(1-pos.y)*innerHeight/2-y+radius*.29)<radius;
 }
 return {open,end,draw,updateItems,edit,view,orbit,zoomBy,hop,pet,release,catHit,
   arrive,join,finishArrival,get arriving(){return !!arrival;},get beat(){return arrival?.beat||'';},
   stroke:n=>drag=clamp(n,-1,1),play:()=>action('follow'),resize:()=>dirty=true,
   get camera(){return eye;},get group(){return group;},get bed(){return bed;},get gesture(){return hand?'pet':gesture?.kind||'';},
   get cam(){return cam;},get active(){return !!current;}};
};
