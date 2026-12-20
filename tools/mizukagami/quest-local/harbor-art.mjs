import {drawTabby} from './town-tabby.mjs';

// Coordinates are in the town's 768 × 512 map, before camera translation.
// The skiff is built in boat coordinates. Only horizontal surfaces are
// foreshortened; fittings, the lantern and the passenger stay upright.
const pierX=260,pierY=413,boatX=240,boatY=443;
const angle=.714, scale=.475, depth=.76;
const tau=Math.PI*2;
function wash(c,x,y,r,color){
 const g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
 c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
}
function oval(c,x,y,w,h,color){
 c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fill();
}
function gradient(c,x,y,u,v,...colors){
 const g=c.createLinearGradient(x,y,u,v);
 colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;
}
function stroke(c,d,color,width=1){
 c.strokeStyle=color;c.lineWidth=width;c.stroke(new Path2D(d));
}
function shape(c,d,color){
 c.fillStyle=color;c.fill(new Path2D(d));
}
function lamp(c,x,y,on){
 c.save();c.translate(x,y);
 const brass=gradient(c,-5,0,5,0,'#452c20','#e6a658','#614128','#32251c');
 c.fillStyle=brass;c.fillRect(-4,-1,8,2);
 c.fillStyle='#442c20';c.fillRect(-4,-10,8,9);
 c.fillStyle=on?'#fff1ce':'#e6c183';c.fillRect(-3,-9,6,8);
 c.fillStyle=on?'#fffdfa':'#fff2ca';c.fillRect(-2,-8,3,6);
 shape(c,'M-6 -9L-5 -11L-1 -15H1L5 -11L6 -9Z',brass);
 oval(c,0,-14,1.2,1.2,'#5a4021');
 if(on){
   wash(c,0,-5,16,'#ff993b66');wash(c,0,-5,7,'#ffedbddf');
 }
 c.restore();
}

function boat(c,a,owned,night,small=false,coat=0,form=0){
 const s=Math.sin(a),r=Math.cos(a);
 const exterior='M-96 0 Q-52 -54 81 -28 Q90 0 81 28 Q-52 54 -96 0Z';
 c.save();c.lineJoin='round';c.lineCap='round';
 // Nested clinker strakes with their underside shadow and a sunlit edge.
 for(let j=4;j>=0;j--){
   c.save();c.translate(0,j*3.4);c.transform(r,depth*s,-s,depth*r,0,0);
   c.scale(1-.026*j,1-.051*j);
   shape(c,exterior,gradient(c,-96,0,81,0,'#643922','#c7803a','#a85321','#582b1b'));
   stroke(c,exterior,'#39180f',2.8);
   stroke(c,exterior,'#f6b360',.9);c.restore();
 }
 c.save();c.transform(r,depth*s,-s,depth*r,0,0);
 shape(c,exterior,gradient(c,0,-36,0,34,'#4c2917','#9d4f20','#692d12'));
 c.save();c.clip(new Path2D(exterior));
 for(let y=-22;y<26;y+=8){
   c.fillStyle=gradient(c,-70,0,83,0,'#492411','#bd7531','#da9952','#7b3919');
   c.fillRect(-82,y,156,7.2);
   stroke(c,'M-70 '+(y+2)+'q25 -1 60 .6t77 -.3','#58230766',.75);
 }
 for(let x=-61;x<=69;x+=25){
   c.fillStyle='#3d1c1499';c.fillRect(x,-36,4,72);
   c.fillStyle='#ce853d';c.fillRect(x,-36,2.1,72);
 }
 for(const x of [-46,1,49]){
   c.fillStyle='#27130cb8';c.fillRect(x-5,-38,18,80);
   c.fillStyle=gradient(c,x-8,0,x+7,0,'#ffda8a','#d6974f','#b0622b');
   c.fillRect(x-8,-36,15,72);
   c.fillStyle='#ffc77c';c.fillRect(x-8,-30,1.7,60);
   for(const y of [-26,25]){oval(c,x,y,1.4,1.2,'#60412e');oval(c,x-.2,y-.4,.8,.6,'#ffde83');}
   for(let j=0;j<3;j++)stroke(c,'M'+(x-4+j*3)+' -30q1.6 20 .6 28t-.2 32','#6740184d',.45);
 }
 c.restore();
 stroke(c,exterior,'#381f17',7);
 stroke(c,exterior,gradient(c,0,-35,0,37,'#d18b41','#f8bf71','#fff0ad'),4.5);
 stroke(c,exterior,'#ffde8a',1);
 for(const [x,y,h] of [[-65,0,19],[-89,0,8],[76,0,31]]){
   stroke(c,'M'+x+' '+(-h)+'v'+2*h,'#342822',5);
   stroke(c,'M'+(x-1)+' '+(-h)+'v'+2*h,'#bba172',2);
 }
 // Coiled rope, a pair of oars and a brass rowlock.
 stroke(c,'M-53 -6Q-61 -6 -68 1','#ffda8e',1.8);
 for(let j=0;j<4;j++){
   c.beginPath();c.ellipse(-45,0,3+j*2.3,3+j*2.8,.4,0,tau);
   c.strokeStyle='#623615';c.lineWidth=2.7;c.stroke();
   c.strokeStyle='#f7cc84';c.lineWidth=1.65;c.stroke();
 }
 if(owned){
   const seat=small?1:49;
   c.fillStyle='#1527248a';c.fillRect(seat-11,-10,24,31);
   c.fillStyle='#176f73';c.fillRect(seat-12,-12,24,30);
   c.strokeStyle='#e4ae52';c.lineWidth=.9;c.strokeRect(seat-10,-10,20,26);
 }
 for(const y of [-2,4]){
   c.save();c.translate(-38,17+y);c.rotate(-.06);
   stroke(c,'M0 0H84','#472710',5);stroke(c,'M0 -1H84','#f9c169',2.8);
   shape(c,'M76 -2L84 -4H108L111 0L108 4H84L76 1Z','#8c451c');
   stroke(c,'M79 -1L86 -3H107','#ffcf80',1.5);c.restore();
 }
 stroke(c,'M19 14q4 2 0 13M22 14q4 2 0 13','#492715',2.7);
 stroke(c,'M19 14q4 2 0 13M22 14q4 2 0 13','#edac58',1.7);
 c.restore();
 const lx=-66*r+10*s,ly=depth*(-66*s-10*r);
 c.save();c.translate(lx,ly);c.scale(1.38,1.38);lamp(c,0,0,night);c.restore();
 // On the map the cat is walking with its owner. Show it aboard only in the preview.
 if(owned&&!small && coat!==-1){
   c.save();
   c.translate(48*r,depth*48*s+2);c.scale(1.68,1.68);
   drawTabby(c,{x:0,y:0,facing:'down',form,coat,seat:'boat',moving:false,stride:0,idle:2},
     {time:0,period:'night',season:'summer',reduced:true});
   c.restore();
 }
 if(night){wash(c,lx,ly-6,36,'#ffaf446f');wash(c,lx,ly-6,6,'#ffffc7f0');}
 c.restore();
}
export function paintBoat(canvas,owned=false,coat=0,form=0){
 const c=canvas.getContext('2d'),{width:w,height:h}=canvas;
 // Downsample once to keep the fine brass trim smooth in the purchase view.
 const art=surface(420,210,p=>{
   p.translate(218,110);p.scale(1.9,1.9);
   p.save();p.translate(-1,23);p.scale(1,.29);
   wash(p,0,0,103,'#041525af');p.restore();
   oval(p,3,29,79,15,'#05162657');
   for(let i=0;i<4;i++){
     p.beginPath();p.ellipse(0,12,91+i*2.7,31+i*1.8,-.06,.06+i*.45,1.23+i*.48);
     p.strokeStyle='#b0f6ed55';p.lineWidth=.5;p.stroke();
   }
   boat(p,-.09,owned,true,false,coat,form);
 });
 c.save();c.clearRect(0,0,w,h);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
 const k=Math.min(w/art.width,h/art.height);
 c.drawImage(art,(w-art.width*k)/2,(h-art.height*k)/2,art.width*k,art.height*k);c.restore();
}

function timber(c,night,snow){
 c.save();c.translate(pierX,pierY);
 // Shore end is flush with the player's feet on tile (9,13).
 for(const x of [0,21]){
   c.fillStyle=gradient(c,x,34,x+8,34,'#492115','#90512a','#231713');
   c.fillRect(x,36,8,9);oval(c,x+4,45,4,1.7,'#291718');
 }
 c.fillStyle='#1a1616';c.fillRect(0,0,62,39);
 c.fillStyle=gradient(c,0,0,62,0,'#382119','#a15527','#562f1c','#372319');
 c.fillRect(1,33,61,4);
 for(let i=0;i<10;i++){
   const x=i*6.3;
   c.fillStyle=gradient(c,0,0,0,34,'#582e1d',i%3?'#bb7540':'#ab6033','#ce8952','#784529');
   c.fillRect(x,0,5.95,34);
   c.fillStyle='#ffe5a957';c.fillRect(x,1,.65,32);
   stroke(c,'M'+(x+2.2)+' 5q1 6 0 12t.6 14','#471d1766',.4);
   stroke(c,'M'+(x+4.4)+' 2q-1 7 0 16t.4 11','#fcedb83b',.35);
   for(const y of [3,31])oval(c,x+3,y,.65,.65,'#4d3026');
 }
 // Rail shadows, posts, tarred bindings and a hanging hawser.
 shape(c,'M0 0H63L64 4H27L0 10Z','#4a1f175a');
 c.fillStyle='#482419';c.fillRect(1,-8,57,3);
 c.fillStyle=snow?'#dde6e9':'#d39158';c.fillRect(1,-8,57,1.45);
 for(const [x,y,h] of [[1,0,28],[31,0,14],[59,0,14],[1,34,12],[23,34,12]]){
   oval(c,x+1,y+2,5,2,'#271f2088');
   c.fillStyle=gradient(c,x-3,0,x+3,0,'#713a1a','#ca8244','#70341b','#371d12');
   c.fillRect(x-3,y-h,6,h+3);
   c.fillStyle='#362b25';c.fillRect(x-3.1,y-h+2,6.2,2.2);
   oval(c,x,y-h,3.1,1.65,snow?'#e8f3ff':'#e8ac68');
   if(y===34){
     for(let i=0;i<3;i++)stroke(c,'M'+(x-3)+' '+(y-7+i*1.3)+'q3 1 6 0','#efc388',.85);
   }
 }
 stroke(c,'M1 26Q12 34 23 26','#c19151',1.5);
 lamp(c,1,-27,night);
 c.restore();
}
function surface(w,h,draw){
 const canvas=document.createElement('canvas');
 canvas.width=w*3;canvas.height=h*3;
 const c=canvas.getContext('2d');c.scale(3,3);draw(c);return canvas;
}
// Reuse the detail layers at native high resolution. Only light, mooring,
// bobbing and reflections change each frame.
let cached;
function prepare(period,season,owned){
 const night=period==='night',tint=night?'#0c173b78':period==='morning'?'#631c0b1c':'#52261113';
 function tone(c){c.globalCompositeOperation='source-atop';c.fillStyle=tint;c.fillRect(0,0,160,124);}
 const dock=surface(90,100,c=>{
   c.save();c.translate(-250,-360);timber(c,night,season==='winter');c.restore();tone(c);
 });
 const hull=surface(122,110,c=>{
   c.save();c.translate(61,55);c.scale(scale,scale);boat(c,angle,owned,night,true);c.restore();tone(c);
 });
 cached={period,season,owned,dock,hull};
}
export function harborHit(x,y){
 if((x>=254&&x<=323&&y>=406&&y<=451) || (x>=252&&x<=270&&y>=369&&y<=412))return true;
 const dx=x-boatX,dy=(y-boatY)/depth,s=Math.sin(angle),r=Math.cos(angle);
 return ((dx*r+dy*s)/49)**2+((dy*r-dx*s)/25)**2<=1;
}
export function drawHarbor(c,{time=0,period='day',season='summer',owned=false,waiting=false,reduced=false}={}){
 if(!cached||cached.period!==period||cached.season!==season||cached.owned!==owned)prepare(period,season,owned);
 const night=period==='night',t=reduced?0:time*.001;
 const bob=Math.sin(t*1.65)*.9,sway=Math.cos(t*1.31)*.62;
 c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
 c.save();c.translate(290,442);c.scale(1,.44);wash(c,0,0,46,'#140d0ccd');c.restore();
 c.drawImage(cached.dock,250,360,90,100);
 if(night){
   wash(c,261,395,56,'#ff770c90');wash(c,261,380,16,'#ffbd6286');wash(c,261,380,5,'#ffffd3fa');
 }
 // Broken vertical light trails stay oriented to the current as the boat moves.
 for(const [x,y] of [[261,455],[219+sway,445+bob]]){
   for(let i=0;i<12;i++){
     const phase=i*1.9+t*2.5;
     const u=x+Math.sin(phase)*3,v=y+i*2.6+Math.sin(i+t);
     const len=(1-i*.052)*(5+2*Math.cos(t*3-i));
     c.globalAlpha=(night?.83:.32)*(.8+.2*Math.sin(phase))*(1-i/14);
     c.strokeStyle=night?'#ffcc84':'#eafffc';c.lineWidth=1.25;
     c.beginPath();c.moveTo(u-len,v);c.quadraticCurveTo(u-len+3,v-1,u+len,v+.2);c.stroke();
   }
 }
 c.globalAlpha=1;
 c.save();c.translate(boatX+sway,boatY+bob);
 c.save();c.rotate(.558);
 c.save();c.translate(2,9);c.scale(1,.41);wash(c,0,0,53,'#041125ef');c.restore();
 for(let j=0;j<3;j++){
   c.globalAlpha=.52-.14*j;c.strokeStyle=night?'#73a6d9':'#e2ffff';c.lineWidth=.82;
   for(let i=0;i<4;i++){
     const at=i*.88+.12+.2*Math.cos(i+t*.5+j);
     c.beginPath();c.ellipse(0,4,42+3*j,16+3*j+Math.sin(t*2+j),0,at,at+.52+.26*Math.sin(i+t*1.3-j));c.stroke();
   }
 }
 c.restore();
 c.rotate(.018*Math.sin(t*1.4));
 c.drawImage(cached.hull,-61,-55,122,110);
 if(night){
   wash(c,-20,-25,29,'#ffaa4a8d');wash(c,-20,-25,5,'#fffacbe0');
 }
 c.restore();
 // The stern tether meets the side of the hull, clear of the cat's face.
 c.beginPath();c.moveTo(283,439);c.quadraticCurveTo(277,455,267+sway,448+bob);
 c.strokeStyle='#3c2015';c.lineWidth=2.2;c.stroke();
 c.strokeStyle=night?'#cda171':'#efd2a9';c.lineWidth=1.1;c.stroke();
 // Before the first meeting, the two little rows on the map are part of
 // the pier hit area. The chosen kitten then joins the walking actors.
 if(waiting){
   for(let coat=0;coat<6;coat++){
     c.save();c.translate(pierX+13+17*(coat%3)+(coat<3?1:-1),pierY+(coat<3?12:29));c.scale(.77,.77);
     drawTabby(c,{x:0,y:0,facing:'down',form:0,coat,seat:'dock'+coat,moving:false,stride:0,idle:1+t+coat*2.4},
       {time:time+coat*732,period,season,reduced});
     c.restore();
   }
 }
 c.restore();
}
