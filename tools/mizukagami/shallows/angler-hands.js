'use strict';
// Both grips share the reel's scale and the rod's recoil. Dimensions below
// are in mm, +Z runs along the rod; on the left it runs along the crank pin.
window.createAnglerHands=function(kit,rig){
 const T=THREE,{sin,cos,PI,min,max}=Math,unit=x=>min(1,max(0,x));
 const V=(x,y,z)=>new T.Vector3(x,y,z),Y=V(0,1,0),Z=V(0,0,1);
 const leather=0x80472e,welt=0xa5663a,dark=0x48231e,brown=0x653225;
 const honey=0xd39653,gold=0xffcf75,teal=0x236d72,ink=0x113537;
 const skin=0xffc18b,pink=0xf99f76,shadow=0xc3704e;
 const mat=(roughness,metalness=0)=>new T.MeshStandardMaterial({roughness,metalness,vertexColors:true});
 const metal=mat(.32,.54),hide=mat(.67),cloth=mat(.91),flesh=mat(.55);
 function group(parent,name){
   const g=new T.Group();g.name=name;parent.add(g);return g;
 }
 function hand(name){
   const root=group(rig.hand,name);root.visible=false;root.scale.setScalar(.001);
   return {root,guard:group(root,'半指手袋'),sleeve:group(root,'刺繍の袖'),
     fingers:group(root,'指先'),thumb:group(root,'親指')};
 }
 const right=hand('竿を支える右手'),left=hand('糸を巻く左手');
 function add(parent,g,m,hex){
   if(hex!==undefined){
     const c=new T.Color(hex),rgb=new Float32Array(3*g.attributes.position.count);
     for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i);
     g.setAttribute('color',new T.BufferAttribute(rgb,3));
   }
   parent.add(new T.Mesh(g,m));
 }
 // Elliptical hoops perpendicular to each joint. Carry the same hoop
 // through the nail bed so the curved nail fits even around a bent joint.
 function sweep(parent,m,rows,ref=Y,n=16,warp=null,nail=null){
   const p=[],rgb=[],uv=[],idx=[],centres=rows.map(([x,y,z])=>V(x,y,z));
   const tangent=V(),normal=V(),side=V(),q=V(),tint=new T.Color();
   const last=rows.length-1;
   for(let j=0;j<=last;j++){
     const [, , ,r,w,color]=rows[j],base=centres[j];
     const next=j===last&&nail?nail.after:centres[min(j+1,last)];
     const prev=j===0&&nail?nail.before:centres[max(0,j-1)];
     tangent.subVectors(next,prev).normalize();
     if(ref===Z)normal.crossVectors(tangent,Z).normalize();
     else normal.copy(ref).addScaledVector(tangent,-ref.dot(tangent)).normalize();
     side.crossVectors(tangent,normal);
     function vertex(theta,h,hex,brightness,u){
       q.copy(base).addScaledVector(normal,(r+h)*cos(theta)).addScaledVector(side,(w+h)*sin(theta));
       p.push(q.x,q.y,q.z);tint.setHex(hex).multiplyScalar(brightness);
       rgb.push(tint.r,tint.g,tint.b);uv.push(u,j/last);
     }
     for(let i=0;i<=n;i++){
       const u=i/n,a=2*PI*(u-.5);
       const shade=.87+.13*cos(a),bump=warp?warp(a,j):0;
       if(nail){
         const [span,hex]=nail.rows[j];
         vertex(nail.angle+span*(2*u-1),.21+.38*sin(PI*u),hex,.85+.15*sin(PI*u),u);
       }else vertex(a,bump,color,shade+.052*bump,u);
       const k=j*(n+1)+i;
       if(i<n&&j)idx.push(k-n-1,k-n,k,k,k-n,k+1);
     }
   }
   const g=new T.BufferGeometry();
   for(const [attr,data,d] of [['position',p,3],['color',rgb,3],['uv',uv,2]])
     g.setAttribute(attr,new T.Float32BufferAttribute(data,d));
   g.setIndex(idx);g.computeVertexNormals();add(parent,g,m);
 }
 function seam(parent,m,color,points,r,n=12){
   const path=new T.CatmullRomCurve3(points.map(v=>V(...v)));
   add(parent,new T.TubeGeometry(path,n,r,5),m,color);
 }
 function gem(parent,m,color,point,r,y=r){
   add(parent,new T.SphereGeometry(r,14,9).scale(1,y/r,1).translate(...point),m,color);
 }
 function digit(part,rows,ref=Z,angle=0){
   sweep(part,flesh,rows,ref);
   const at=i=>V(...rows[rows.length-i]);
   sweep(part,flesh,rows.slice(-7,-1),ref,10,null,{angle,before:at(8),after:at(1),
     rows:[[.24,0xcf826e],[.6,0xffb091],[.68,0xffb49c],[.61,0xffc0a8],[.5,0xffcfb2],[.32,0xffe5c5]]});
 }
 // The palm is hollow towards the shaft. Rolled finger openings cover the
 // root of each bare finger, with the index independently lifting on release.
 sweep(right.guard,hide,[
   [-75,-10,-40,22,19,dark],[-65,-9,-26,31,24,leather],[-56,-7,-12,32,22,brown],
   [-49,-4,0,34,22,welt],[-46,-3,9,35,22,leather],[-44,-3,21,36,21,brown],
   [-43,-4,36,37,20,leather],[-42,-4,55,37,19,leather],[-41,-5,70,35,19,leather],
   [-39,-7,84,32,18,welt],[-38,-9,93,26,16,leather],[-37,-10,99,17,11,brown],
   [-36,-11,102,.1,.1,dark]],Y,32,(a,j)=>.6*sin(5*a+.6*j)+.35*sin(11*a-j));
 const index=group(right.root,'人差し指');
 for(let i=0;i<4;i++){
   const z=[89,66,43,22][i],r=[10.3,10.8,10,8.8][i],s=r/10;
   const row=(x,y,d,c,dz=0)=>[x,y,z+dz,s*d,s*d,c];
   sweep(right.guard,hide,[row(-39,-9,13,brown),row(-35,-22,13,leather),
     row(-27,-31,12.7,leather),row(-22,-34,12,dark),row(-20,-35,12.6,welt),
     row(-18,-35.5,12.6,brown),row(-16,-36,12.3,honey),row(-15,-36,10,dark)],Z);
   const tip=[23,26,23,18][i];
   digit(i?right.fingers:index,[row(-25,-31,10,shadow),row(-16,-35,10,shadow),
     row(-10,-36,10,skin),row(0,-36,10.7,pink),row(11,-34,10.6,skin),
     row(23,-28,10,pink),row(31,-19,9.7,skin),row(35,-8,9.6,pink),
     row(35,0,9,skin),row(34,tip-15,8.7,pink),row(32,tip-10,8.6,skin),
     row(30,tip-6,8.2,skin),row(28,tip-3,7.4,pink),row(26,tip-1,5.6,pink),
     row(25,tip,3.7,pink),row(24,tip+1,.15,pink)],Z,.48);
 }
 // The thumb crosses the grip diagonally. Its cut leather saddle sits
 // beneath the pad so the two pieces stay joined as pressure changes.
 const saddle=[
   [-53,11,-5,11,10,brown],[-49,15,3,17,18,brown],[-45,17,10,19,20,leather],
   [-41,19,17,19.5,20.5,leather],[-37,22,25,18,19.5,welt],[-34,24,32,17.5,18.5,leather],
   [-31,26,39,16,17,brown],[-28,27,44,15,15,leather],[-26,28,48,15,15.5,welt],
   [-24,29,51,14.5,14,brown],[-23,30,52,15,14.5,dark],[-22,31,54,15.6,15.5,welt],
   [-21,32,56,15.3,15,honey],[-20,32,57,11.5,12,dark]];
 sweep(right.guard,hide,saddle,Y,32);
 // The cobbler's stitches follow the same bent surface as the leather,
 // with alternating lengths of the thread tucked below the welt.
 function trim(a,j,h){
   const [x,y,z,r,w]=saddle[j],point=i=>V(...saddle[i]);
   const t=point(j+1).sub(point(j-1)).normalize();
   const n=Y.clone().addScaledVector(t,-t.y).normalize();
   return V(x,y,z).addScaledVector(n,(r+h)*cos(a)).addScaledVector(t.cross(n),w*sin(a)).toArray();
 }
 for(const a of [-.8,.23]){
   const curve=[2,3,4,5,6,7,8,9,10].map(j=>trim(a,j,.1));
   seam(right.guard,hide,dark,curve,.95,24);
   for(let j=1;j<curve.length;j++){
     const p=V(...curve[j-1]),q=V(...curve[j]);
     seam(right.guard,hide,honey,[p.clone().lerp(q,.18).toArray(),p.clone().lerp(q,.5).addScaledVector(Y,.99).toArray(),
       p.lerp(q,.82).toArray()],.57,4);
   }
 }
 for(const [r,h,c,m] of [[7,.6,dark,hide],[6,1.6,gold,metal],[4.7,2.4,ink,hide],[3.7,3.3,0x37afa8,metal]])
   gem(right.guard,m,c,trim(-.28,4,h),r,2.35);
 for(const j of [3,6])gem(right.guard,metal,gold,trim(-.28,j,1),1.48);
 digit(right.thumb,[
   [-27,28,45,12,13,shadow],[-20,32,56,12,12.5,shadow],[-17,34,60,12,12,pink],
   [-12,36,66,11,11.3,skin],[-6,37.4,73,11.3,11.7,skin],[-2,38,77,11.8,12,pink],
   [0,38.2,79,11.4,11.9,0xf8ab86],[1,38.2,80.3,11.1,11.6,0xe58c65],
   [2,38.1,81.6,11.3,11.6,0xf8ab86],[4,37.8,84.5,11.1,11.5,skin],
   [6,37.5,88,10.6,11.3,pink],[8,37.1,92,10.8,11.5,skin],
   [10,36.2,97,11,11.8,skin],[11,35.6,102,10.4,11,skin],[12,35,106,9,10,pink],
   [12.7,34.5,109,7.6,8,pink],[13,34,111,5,6,pink],[13,33.6,112,.1,.1,pink]],Y,-.5);
 // The left thumb and forefinger oppose one another across the 20 mm
 // knob. Other fingers fold in behind, leaving the face of the reel clear.
 sweep(left.guard,hide,[
   [8,-48,112,21,20,dark],[2,-40,95,29,25,leather],[-4,-33,77,32,26,brown],
   [-12,-26,62,34,24,leather],[-19,-22,48,36,22,leather],[-24,-21,37,34,20,welt],
   [-29,-21,27,29,16,brown],[-31,-22,21,23,13,leather],[-32,-23,18,1,1,dark]],Y,28);
 sweep(left.guard,hide,[
   [-7,-24,84,22,21,brown],[5,-13,68,23,20,leather],[14,-6,53,20,18,leather],
   [18,1,39,16.5,16,brown],[19,4,34,16.6,16,welt],[19,6,32,16.8,16.5,honey],
   [19,7,31,13,12,dark]],Y,24);
 digit(left.thumb,[
   [18,2,39,13,13,shadow],[19,7,31,13.5,13.5,shadow],[19,11,26,13,13,skin],
   [18,15,20,12.3,12,pink],[16,18,13,11.8,12,skin],[13,20,8,12,12.5,pink],
   [10,21,5,11.6,12,skin],[7,21,2,11.8,12.2,skin],[3,21,-1,12,12.6,skin],
   [-3,20.8,-4,11,12,skin],[-7,20,-6,9.8,10.7,pink],[-10,19,-7,8,9,pink],
   [-12,18,-7.5,5,6,pink],[-13,17,-8,.1,.1,pink]],Y,.4);
 for(let i=0;i<4;i++){
   const dy=[0,-16,-30,-42][i],dz=[0,13,27,39][i],s=1-.049*i;
   const row=(x,y,z,r,c)=>[x,y+dy,z+dz,r*s,r*s,c];
   sweep(left.guard,hide,[row(-23,0,38,13,leather),row(-30,0,27,13,leather),
     row(-32,-2,18,12,brown),row(-32,-3,14,12.5,welt),row(-32,-4,12,12.3,honey),
     row(-32,-4,11,10,dark)]);
   digit(left.fingers,[row(-32,-1,19,10.5,shadow),row(-32,-4,11,10.4,shadow),
     row(-30,-7,6,10.6,skin),row(-25,-12,1,10.5,pink),row(-18,-17,-2,10,skin),
     row(-10,-20,-3,10.3,pink),row(0,-21,-4,10,skin),row(7,-20,-4,9.8,skin),
     row(12,-17,-4,9.5,pink),row(16,-14,-4,9.2,skin),row(19,-10,-3,9,skin),
     row(21,-6,-2,8.5,skin),row(22,-3,-1,7.5,pink),row(22,0,0,5,pink),
     row(22,2,1,.1,pink)],Z,-.84);
 }
 // Twin bands of couched gold thread following the folds at the cuff.
 function cuff(o,origin,axis){
   axis.normalize();
   const u=Y.clone().addScaledVector(axis,-axis.y).normalize(),v=V().crossVectors(axis,u);
   const row=([d,r,w,c])=>[...origin.clone().addScaledVector(axis,d).toArray(),r,w,c];
   const at=(d,a,r,w=r)=>origin.clone().addScaledVector(axis,d).addScaledVector(u,r*cos(a))
     .addScaledVector(v,w*sin(a)).toArray();
   sweep(o.guard,hide,[
     [-5,23,24,dark],[-3,34,30,welt],[0,35,31,leather],[3,34,30,dark],
     [5,34,30,welt],[9,34,30,leather],[21,35,31,brown],[32,37,34,leather],
     [33,36,34,dark],[35,39,35,welt],[38,39,35,brown],[40,34,30,dark]].map(row),Y,36);
   sweep(o.guard,metal,[[6,34,30,brown],[7,35,31,gold],[9,35.6,31.4,honey],
     [11,36,32,gold],[12,35,31,honey]].map(row),Y,36);
   for(const [r,d,c,m] of [[10,35,dark,hide],[8.4,36,gold,metal],[6.8,37,brown,hide],
     [5.8,38,0x128889,metal],[3.6,39,0x7addc8,metal]])gem(o.guard,m,c,at(23,.18,d),r,3);
   for(const a of [-.49,.87])gem(o.guard,metal,gold,at(23,a,35,32),2.35);
   sweep(o.sleeve,cloth,[
     [36,29,26,ink],[39,41,38,ink],[42,46,43,teal],[47,47,44,teal],
     [49,46,44,ink],[50,47,45,honey],[51,48,46,gold],[53,48,46,ink],
     [62,48,46,teal],[71,48,46,ink],[73,48,46,gold],[75,48,46,ink],
     [78,45,43,ink],[82,52,50,teal],[94,56,53,teal],[106,54,53,0x195158],
     [112,50,49,ink],[120,56,53,teal],[149,57,54,teal],[180,59,56,teal],
     [230,60,57,0x1b5959],[315,65,62,ink]].map(row),Y,40,(a,j)=>{
       const k=sin(7*a+.2*j)+.5*cos(11*a-.17*j);
       return (j>=4&&j<=11?.25:1.65)*k;
     });
   for(let i=-4;i<=4;i++){
     const a=PI*i/6;
     for(const d of [-1,1]){
       const points=[];
       for(const [w,h] of [[-.26,7],[-.14,4],[0,1],[.14,4],[.26,7]])
         points.push(at(62+d*h,a+w,48.38,46.38));
       seam(o.sleeve,cloth,d===1?gold:0x88c7b4,points,.76,8);
     }
   }
 }
 cuff(right,V(-58,-7,-13),V(-.58,-.24,-.78));
 cuff(left,V(0,-40,91),V(.16,-.41,.9));
 function finish(part,kind){
   kit.batch(part);
   for(const mesh of part.children)mesh.castShadow=mesh.receiveShadow=false;
   lakeTailor.finish(part,kind);
 }
 for(const hand of [right,left]){
   finish(hand.guard,'leather');finish(hand.sleeve,'cloth');
   finish(hand.fingers,'skin');finish(hand.thumb,'skin');
 }
 finish(index,'skin');
 // Independent joints, with a fixed pivot inside the opening of the glove.
 function pivot(part,x,y,z){
   part.position.set(x,y,z);
   for(const mesh of part.children)mesh.position.sub(part.position);
 }
 pivot(index,-18,-35,89);pivot(right.thumb,-20,32,56);pivot(left.thumb,19,7,31);
 const crank=rig.wheel.parent,contact=V(),pin=V(-.034,.037,.081);
 let reach=0,grip=0;
 function update(t,dt,camera,params){
   const {stage,phase=0,tension=0,focus=0,still=0}=params;
   right.root.visible=rig.hand.visible&&!rig.deck&&still<.997;
   if(!right.root.visible){left.root.visible=false;reach=grip=0;return;}
   const fight=stage==='fight',bite=stage==='bite',lift=stage==='lift';
   const cast=stage==='casting',release=cast?sin(PI*unit((phase-.21)/.58)):0;
   const flex=fight?.4+.6*unit(tension):bite?.66+.28*sin(17*t):lift?.85:cast?1-release:0;
   grip+=(flex-grip)*(1-Math.exp(-dt*19));
   const rest=(1-grip)*(.5+.5*cos(2.4*t));
   index.rotation.set(.02*rest+.24*release,-.09*rest-.55*release,-.05*rest-.35*release+.015*grip);
   right.thumb.rotation.set(-.049*rest-.115*release,.065*rest+.176*release-.056*grip,.047*rest);
   // Move the hand along the actual axis of the reel, tracking the pin
   // without inheriting its spin. During a run the angler eases the pinch.
   const take=(fight||lift||bite)&&focus<.08&&!still;
   if(!take&&!fight&&!bite&&!lift)reach=0;
   reach=unit(reach+dt*(take?4.8:-6));
   left.root.visible=reach>0;
   if(!left.root.visible)return;
   const spin=rig.wheel.rotation.z,travel=1-reach*reach*(3-2*reach);
   contact.copy(pin).applyQuaternion(rig.wheel.quaternion).add(rig.wheel.position);
   contact.z+=.15*travel;contact.y-=.29*travel;
   left.root.position.copy(contact).applyQuaternion(crank.quaternion).add(crank.position);
   left.root.quaternion.copy(crank.quaternion);
   left.root.rotateZ(.15*cos(spin)+.09*grip);
   left.root.rotateX(.124*sin(spin)+.18*travel);
   left.thumb.rotation.x=.08+.23*travel-(params.reeling?.12:.01)*grip;
 }
 return {update};
};
