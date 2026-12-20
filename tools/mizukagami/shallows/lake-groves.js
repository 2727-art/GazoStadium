'use strict';
// A north-up, oblique miniature layer. All canopy and rock positions are
// generated in lake metres and projected onto the chart only at draw time.
window.paintLakeGroves=function(ctx,world){
 const {sin,cos,PI,abs,min,max,floor,sqrt,exp}=Math;
 const clamp=x=>min(1,max(0,x));
 let seed=748301;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const range=(a,b)=>a+(b-a)*rand(),pick=a=>a[floor(rand()*a.length)];
 const queue=[];
 function shape(c,color,xy){
   c.beginPath();c.moveTo(xy[0],xy[1]);
   for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);
   c.closePath();c.fillStyle=color;c.fill();
 }
 function dab(c,color,x,y,w,h,a=0){
   c.beginPath();c.ellipse(x,y,w,h,a,0,PI*2);c.fillStyle=color;c.fill();
 }
 function wash(c,x,y,u,v,a,b){
   const g=c.createLinearGradient(x,y,u,v);
   g.addColorStop(0,a);g.addColorStop(1,b);return g;
 }
 // Small reusable painted stamps keep the individual needles, flecks and
 // broken edges affordable even in the densest stands on the western bank.
 const atlas=document.createElement('canvas');
 const tile=96,cols=8;
 atlas.width=cols*tile;atlas.height=5*tile;
 const brush=atlas.getContext('2d');
 const fir=[
   ['#153738','#1a4741','#266051','#4c8056','#85ad6b','#d1d881'],
   ['#103941','#194848','#266457','#467c66','#75a583','#c9d999'],
   ['#1d4035','#27523b','#3e7144','#75a44c','#9fba5c','#e1df83'],
   ['#1a3543','#194553','#226266','#3b7976','#74ac90','#c1da9b']
 ];
 const green=[
   ['#204735','#305d37','#5e8445','#8aa546','#b4c354','#efdf77'],
   ['#17403e','#215843','#357551','#64a060','#95bb62','#d4d677'],
   ['#14413a','#235847','#3a7350','#638d4e','#92b35c','#d4d478']
 ];
 const gold=[
   ['#56382b','#75482d','#a66035','#cc8137','#eda642','#ffdb6a'],
   ['#44402a','#65542b','#9c732c','#ca9b3a','#e4b544','#fadd76']
 ];
 function spruce(c,p,slant){
   const bent=t=>45+slant*(1-t);
   shape(c,'#44382c',[bent(0),7,48,91,43,91]);
   const width=range(19,29);
   for(let j=8;j>=0;j--){
     const t=j/8,y=8+t*55,x=bent(t),wide=width*(.16+.84*t);
     const low=16+t*7;
     shape(c,p[0],[x,y-5,x-wide,y+low-4,x-.49*wide,y+low-5,x-2,y+low,x+.16*wide,y+low-4,x+wide,y+low-4]);
     for(const dir of [1,-1]){
       const hue=dir<0?3:1;
       const u=x+dir*wide*range(.72,1.21),h=y+low-4;
       shape(c,p[hue],[x+dir*3,y-5,x,h-1,u,h+2,u-3*dir,h-4]);
       for(let k=0;k<9;k++){
         const a=k/10,b=x+(u-x)*a,v=y+(h-y)*(a*.74+.1);
         const tint=hue+floor(range(-.42,1.74));
         shape(c,p[tint],[b-dir*2,v-6,b-dir*2,v+5,b+dir*range(3,10),v+range(4,10)]);
       }
     }
   }
   for(let i=0;i<37;i++){
     const t=rand(),x=bent(t)-width*(.1+.67*t)*rand(),y=6+t*70;
     dab(c,p[rand()<.7?4:5],x,y,range(1,3.5),range(.55,1.4),-.82);
   }
 }
 function grove(c,p){
   shape(c,'#55412b',[35,40,46,76,61,43,48,80,49,91,42,91,43,79]);
   for(let i=0;i<12;i++){
     const a=i*2.4;
     dab(c,p[0],45+21*cos(a),50+20*sin(a),15,14);
   }
   // Each branch carries its own shaded cloud of foliage.
   for(let j=0;j<=15;j++){
     const a=j*2.4,x=43+21*cos(a),y=46+24*sin(a);
     const u=j===15?38:x,v=j===15?37:y;
     const r=range(11.7,17.5),light=clamp((99-u-v)/59+.29);
     for(let k=0;k<18;k++){
       const theta=2.4*k,d=rand()*.86;
       const b=d*cos(theta),w=d*sin(theta);
       const hue=floor(min(4,max(0,1.37+light*2.5-b-w+range(-.55,.55))));
       dab(c,p[hue],u+b*r,v+w*r,r*range(.28,.54),r*range(.23,.43),-.42);
     }
     for(let k=0;k<8;k++){
       dab(c,p[light>.66?5:3],u-r*rand(),v-r*rand(),range(1,3.6),range(.8,2.1),-.4);
     }
   }
 }
 function boulder(c){
   const palettes=[
     ['#32454a','#55615e','#788878','#a4ad89','#d4d2a6'],
     ['#2a474c','#40575a','#677877','#92a09a','#cbc6aa']
   ];
   for(let i=0;i<4;i++){
     const p=pick(palettes),w=[31,22,17,12][i],h=w*range(1.14,2.21),x=[44,29,66,48][i],y=69+i*5;
     const l=x-w*.88,r=x+w,f=y-h;
     shape(c,p[0],[l,y,l+3,f+h*.41,x-w*.53,f,x+w*.32,f+1,r,f+h*.29,r-3,y-2,x,y+3]);
     shape(c,p[1],[x+1,y,x-w*.14,f+h*.19,r-3,f+h*.24,r-5,y-6]);
     shape(c,p[3],[l,y-5,l+3,f+h*.41,x-w*.53,f,x+2,f+h*.21,x-3,y-2]);
     shape(c,p[4],[l+3,f+h*.41,x-w*.53,f,x+w*.32,f+2,x,f+h*.18]);
     for(let k=0;k<12;k++){
       const a=x+range(-.77,.67)*w,b=y-h*range(.21,.64);
       dab(c,p[k%3],a,b,range(1,3.5),range(.35,1.2),-.31);
     }
   }
 }
 for(let i=0;i<40;i++){
   brush.save();brush.translate(i%cols*tile,floor(i/cols)*tile);
   if(i<16)spruce(brush,fir[i%4],range(-7,8));
   else if(i<32)grove(brush,i<27?green[i%3]:gold[i%2]);
   else boulder(brush);
   brush.restore();
 }
 // Keep the open grounds beside the cabin and the pale sand apron clear.
 function reserved(x,z){
   return x>84&&z> -5||abs(x-1)<15&&z> -2.4;
 }
 function plant(x,z,size,id){
   // Scale the footprint against the shoreline, including the projected
   // treetop. This leaves the two narrow cuts and their banks readable.
   let s=size;
   const width=id<16?.35:.46;
   if(world.ground(x,z)<.09||reserved(x,z))return;
   for(let i=0;i<3;i++){
     const r=s*width;
     if(world.ground(x,z-.95*s)>.05&&world.ground(x+r,z-s*.41)>.05&&
        world.ground(x-r,z-s*.41)>.05&&world.ground(x+.67*s,z+.14*s)>.05&&
        world.ground(x-r,z+.05*s)>.05&&world.ground(x+r*.76,z-.73*s)>.05&&
        world.ground(x-r*.76,z-.73*s)>.05){
       queue.push({x,z,s,id});
       return;
     }
     s*=.64;
   }
 }
 // Patchy woods follow the valleys. A few sunny clearings interrupt the
 // contour to prevent the groves reading as a continuous green border.
 for(let j=0;j<9950;j++){
   const x=range(-89,130),z=range(-138,22);
   const h=world.ground(x,z);
   if(h<.16||reserved(x,z))continue;
   const bank=x>25&&x<66&&z> -30;
   if(bank&&h<.46)continue;
   const crop=sin(x*.24+sin(z*.19)*1.34)+.64*cos(z*.39-x*.21)+.42*sin(x*.91+z*.53);
   const north=z< -82||x>56&&z< -68,west=x< -30&&z> -82;
   const density=clamp(.41+.32*crop+(west?.18:0)-(north?.19:0));
   if(rand()>density)continue;
   const cold=z< -69||x>42&&z< -39;
   const scale=(cold?1.17:1)*range(1.62,4.04)*(rand()<.08?1.54:1);
   if(rand()<(cold?.82:west?.43:.36)){
     plant(x,z,scale,4*floor(rand()*4)+pick(cold?[0,1,1,3,3]:[0,1,2]));
   }else{
     const ember=sin(.132*x-.57*z)+cos(z*.32+x*.31)>1.49;
     plant(x,z,scale*.88,floor(ember?range(27,32):range(16,27)));
   }
 }
 // A few bands of angular wet stones at exposed shores.
 for(let j=0;j<5700;j++){
   const x=range(-86,127),z=range(-137,18),h=world.ground(x,z);
   if(h<.11||h>1.18||x>25&&x<66&&z> -30||reserved(x,z))continue;
   if(sin(x*.41-.12*z)+cos(.45*z)<-.39)continue;
   const id=floor(range(32,40)),s=range(1.36,3.67);
   plant(x,z,s,id);
   for(let k=0;k<2;k++)plant(x+range(-1.2,1.2),z+range(-.66,.66),s*range(.37,.74),32+floor(rand()*8));
 }
 // A distant chain wraps around the two upper corners. Every summit has
 // broken ridgelines and folds fanning out from a single snow-lit crown.
 function summit(x,z,w,h,snow){
   queue.push({x,z,w,h,snow});
 }
 for(const [x,z,w,h,snow] of [
   [-84,-110,18,23,.39],[-72,-116,17,21,.51],[-57,-121,12,15,.26],
   [-80,-101,13,18,.28],[-66,-103,16,26,.54],[-56,-103,6,11,.25],
   [-75,-90,16,20,.21],[-60,-88,14,17,.22],[-51,-81,12,13,.13],
   [-84,-78,16,22,.29],[-69,-74,10,12,.1],[-83,-55,9,13,0],
   [-81,-33,10,16,0],[-74,-19,10,11,0],[-81,-10,11,13,0],
   [-76,6,12,16,0],[-60,15,13,12,0],[-42,18,10,7,0],
   [8,-112,7,10,.15],[19,-112,16,16,.17],[31,-118,14,21,.41],
   [49,-108,23,26,.49],[63,-117,15,15,.39],[78,-114,19,19,.37],
   [96,-109,26,29,.51],[115,-112,19,20,.51],[130,-96,21,34,.49],
   [9,-102,8,13,.14],[27,-102,13,16,.15],[41,-99,12,14,.2],
   [59,-102,17,23,.32],[71,-99,13,17,.18],[85,-103,18,22,.17],
   [110,-91,13,21,.33],[119,-78,12,17,.26],[125,-59,9,12,.09],
   [123,-27,10,14,.14],[115,-17,11,12,.08],[78,9,8,9,0]
 ])summit(x,z,w,h,snow);
 function mountain({x,z,w,h,snow}){
   const n=19,cols=[];
   const high=snow>.22;
   const palette=high?['#254855','#385763','#557577','#6e8981','#99a48f','#c3c3a9']:
     ['#174349','#285252','#396259','#647f69','#8b9c75','#b5ba82'];
   const ice=['#628e9f','#87aabb','#a3c5ca','#c8d7cc','#ebead9','#fffbe6'];
   const lean=range(-.31,.25);
   ctx.save();ctx.translate(x,z);ctx.scale(w,h);
   for(let j=0;j<=n;j++){
     const u=2*j/n-1;
     cols.push({u,curve:range(.04,.24)*cos(u*6),base:-.17*(u*u)+range(-.071,.091),
       tone:clamp(.56-.28*u+.16*cos(16*u)+range(-.21,.17)),
       snow:snow>0?snow*range(.39,1.23)*(1-.41*u):0});
   }
   let prev=cols.map(()=>[lean,-1]);
   const rows=25;
   const shoulder=range(.24,.64),axis=range(-.48,.43),crease=rand()*PI*2;
   for(let j=1;j<=rows;j++){
     const t=j/rows;
     const rough=sin(t*26+crease)*.022+.02*sin(t*9-crease);
     const jut=.126*exp(-((t-shoulder)**2)/.007)+range(-.043,.043);
     const bend=axis*t*(t-1)+cos(t*17+crease)*.019*sin(PI*t);
     const path=cols.map(c=>{
       const wobble=sin(PI*t);
       const u=c.u,side=u<0?-1:1;
       const x=lean*(1-t)+bend+u*(t+.078*wobble)+wobble*
         (c.curve*.29+range(-.031,.031)+u*(jut+rough)+side*.057*sin(t*14+u*3+crease));
       return [x,-1+t*(1+c.base)+wobble*(.043*cos(u*19+t*6)+range(-.036,.036))];
     });
     for(let i=0;i<n;i++){
       const c=cols[i],v=cols[i+1],dark=c.tone+range(-.12,.12)+.074*cos(t*17+c.u*12);
       const a=prev[i],b=prev[i+1],d=path[i],e=path[i+1];
       const color=(f,s)=>((t<s+range(-.069,.069))?ice:palette)[floor(clamp(f)*5.99)];
       const rock=color(dark,c.snow);
       const gem=color(dark+range(-.22,.17),v.snow);
       shape(ctx,rock,[...a,...b,...e,...d]);
       shape(ctx,gem,[...b,...e,...d]);
       if(t<.94){
         const lift=t<c.snow?'#fffbe67a':dark>.5?'#eee6b935':'#143c4433';
         shape(ctx,lift,[...a,...d,d[0]+.013*t,d[1]-.034]);
         const stream=t<c.snow?'#eef5e59c':dark>.48?'#c7d5ac4a':'#233e543d';
         shape(ctx,stream,[...b,...e,e[0]+.024,e[1]-.011]);
       }
     }
     prev=path;
   }
   const fade=wash(ctx,0,-.6,0,.04,'#44786f00','#37654cc9');
   const fan=[lean,-1];
   for(const p of prev)fan.push(...p);
   shape(ctx,fade,fan);
   ctx.restore();
 }
 for(const peak of queue.slice()){
   if(!peak.w)continue;
   for(let k=0;k<20;k++){
     const x=peak.x+range(-.94,.94)*peak.w,z=peak.z+range(-.04,.12)*peak.h;
     if(rand()<.32)plant(x,z,range(1.26,3.56),32+floor(rand()*8));
     else plant(x,z,range(1.84,4.34),pick([0,1,3,5,6,9]));
   }
 }
 ctx.save();ctx.scale(9,9);ctx.translate(86,137);
 queue.sort((a,b)=>a.z-b.z);
 for(const item of queue){
   if(item.w){mountain(item);continue;}
   const {x,z,s,id}=item;
   dab(ctx,'#092d344c',x+.192*s,z-.034*s,s*.48,s*.112,.151);
   dab(ctx,'#102e367f',x+.06*s,z-.074*s,s*.28,s*.083);
   ctx.drawImage(atlas,id%cols*tile,floor(id/cols)*tile,tile,tile,x-.47*s,z-.956*s,s,s);
 }
 ctx.restore();
};
