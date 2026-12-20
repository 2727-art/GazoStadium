'use strict';
// North, piers and shoreline use the same axes as the boat. The chart rotates
// with the map, and remains north-up when looking around from the boat.
window.createChart = function(mini,scale,world){
 const {PI,sin,cos}=Math;
 const c=mini.getContext('2d'),s=scale.getContext('2d');
 const atlas=document.createElement('canvas');
 atlas.width=1440;atlas.height=1104;
 const g=atlas.getContext('2d');
 const north='#ffcc73',ink='#fff2cf';
 for(let i=0;i<atlas.width;i+=2)for(let j=0;j<atlas.height;j+=2){
   const x=i/6-100,z=j/6-152,y=world.ground(x,z);
   g.fillStyle=world.inEddy(x,z)?(y>.3?'#414f48':y>-.29?'#789295':y>-1.3?'#39989e':y>-4?'#16627a':'#0b435b'):world.inBlue(x,z)?(y>.27?'#335844':y>-.23?'#92b6a2':y>-1?'#3893a7':y>-3?'#226495':y>-7?'#163f83':'#102a5d'):world.inStrait(x,z)&&y<-.36?(y>-1.23?'#398a94':'#196171'):world.inHollow(x,z)?(y>.17?'#395335':y>-.18?'#9eab73':y>-.86?'#35645c':y>-1.8?'#1a4b45':'#112f35'):
     x>23&&z> -34?
     (y>1?'#446349':y>.62?'#8ba16a':y>-.08?'#fff0bc':y>-.4?'#80d4bf':y>-.84?'#3aa599':'#197d7f'):
     y>.6?'#516547':y>.15?'#7b905e':y>-.11?'#e3c589':y>-.4?'#498882':y>-.85?'#306d74':i<462&&j>724?'#347471':j<631&&i>620?'#182e51':y>-1.6?'#205460':'#123b49';
   g.fillRect(i,j,2,2);
 }
 g.translate(600,912);g.scale(6,6);
 for(const [x,z,r] of world.eddyRocks){arc(g,x,z,r+.31,'#bfede9');arc(g,x,z,r,'#576367');}
 arc(g,-24,-107,8.35,'#073251');
 for(let k=0;k<3;k++){
   g.strokeStyle='#a5f8f3';g.lineWidth=.52;g.beginPath();
   for(let j=0;j<=60;j++){
     const a=k*PI*2/3+j*.064,r=8.5-.12*j;
     g.lineTo(-24+r*cos(a),-107+r*sin(a));
   }
   g.stroke();
 }
 for(const [x,z,r] of world.blueObstacles)arc(g,x,z,r,'#86a28f');
 for(const [x,z,r] of world.straitRocks){
   arc(g,x,z,r+.31,'#98d6cd');arc(g,x,z,r,'#56676b');arc(g,x-.14,z+.13,r*.78,'#c7b99d');
 }
 const pine=world.straitRocks[0];arc(g,pine[0],pine[1],1.33,'#467049');
 for(const [x,z,r] of world.hollowObstacles)arc(g,x,z,r,'#8a9959');
 g.lineCap='round';g.lineWidth=.77;g.strokeStyle='#baa270';
 g.beginPath();g.moveTo(-68,-55.9);g.quadraticCurveTo(-60,-48,-49,-47.45);g.stroke();
 for(const [x,z] of [[-49,-19],[-41,-21],[-36,-13],[-45,-11],[-50,-8],[-34,-9]]){
   arc(g,x,z,1.34,'#699e65');arc(g,x+.92,z-.61,.97,'#93ab63');arc(g,x-.37,z-.33,.52,'#ffc5b7');
 }
 for(const [x,z,r] of [[48,-28,2.1],[55,-26.2,1.9],[62,-11,2.18]])arc(g,x,z,r,'#aa9e80');
 // Trace actual flooded obstructions, leaving the approach to the gate open.
 for(const [x,z,r] of world.ruinFootprints)arc(g,x,z,r,'#748baa');
 g.lineWidth=.4;g.strokeStyle='#c7f4fd';
 g.beginPath();g.arc(24,-80,2.46,0,2*PI);g.stroke();
 arc(g,24,-80,.97,'#61f4ff');
 // Mark the foam line and the three mouths of the falls.
 g.fillStyle='#36797e';g.beginPath();g.ellipse(-20,-67,10,3.1,0,0,2*PI);g.fill();
 for(const [x,y,w] of [[-28,-70,2],[-20,-73,11],[-12,-70,3]]){
   g.fillStyle='#a4e6e9';g.fillRect(x-w/2,y,w,5);
   g.fillStyle='#eefcf7';
   for(let i=0;i<w;i++)g.fillRect(x-w/2+i,y,.42,4+cos(i)*.8);
   g.beginPath();g.ellipse(x,y+5,w*.6,1.06,0,0,2*PI);g.fill();
 }
 g.fillStyle='#d9ae67';
 for(const [x,r,z,b] of world.solids)g.fillRect(x,z,r-x,b-z);
 g.strokeStyle='#f2db9c';g.lineWidth=.35;
 g.fillStyle='#296465';g.fillRect(-10,3,8,6);g.strokeRect(-10,3,8,6);
 g.fillStyle='#b3603c';g.fillRect(8,4,6,5);g.strokeRect(8,4,6,5);
 g.fillStyle='#ffd17d';g.beginPath();g.arc(3,4.8,.94,0,2*PI);g.fill();
 function arc(ctx,x,y,r,fill){
   ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,PI*2);ctx.fill();
 }
 const words=['N','NE','E','SE','S','SW','W','NW'];
 return function(boat,yaw,fp,target,moored,places=[],route=[]){
   // The last few metres to a seat would otherwise be covered by the
   // player's arrow. Keep every symbol at its usual screen size.
   const h=fp?0:yaw,px=moored&&route.length?16:6;
   c.save();c.translate(150,150);
   c.fillStyle='#123b49';c.fillRect(-150,-150,300,300);
   c.rotate(-h);c.translate(-boat.x*px,-boat.z*px);
   c.drawImage(atlas,-100*px,-152*px,240*px,184*px);
   if(route.length){
     c.save();c.lineCap='round';c.lineJoin='round';
     c.beginPath();c.moveTo(boat.x*px,boat.z*px);
     for(const p of route)c.lineTo(p.x*px,p.z*px);
     c.lineWidth=9;c.strokeStyle='#132222bc';c.stroke();
     c.lineWidth=5;c.strokeStyle='#fab849';c.stroke();
     c.setLineDash([5,11]);c.lineWidth=4;c.strokeStyle='#fff7d6';c.stroke();
     c.restore();
     const end=route[route.length-1],x=end.x*px,z=end.z*px;
     arc(c,x,z,15,'#42270dbb');arc(c,x,z,12,ink);arc(c,x,z,9,'#c48123');
   }
   for(const site of places){
     const x=site.x*px,z=site.z*px;
     c.save();c.translate(x,z);c.rotate(h+PI/4);
     c.fillStyle='#f7cd7a';c.strokeStyle='#382015';c.lineWidth=3;
     c.fillRect(-6,-6,12,12);c.strokeRect(-6,-6,12,12);c.restore();
   }
   if(moored){
     c.save();c.translate(moored.x*px,moored.z*px);c.rotate(moored.heading);
     c.beginPath();c.ellipse(0,0,7,12,0,0,PI*2);
     c.fillStyle='#f5bc63';c.fill();c.lineWidth=3;c.strokeStyle='#412712';c.stroke();c.restore();
   }
   if(target)arc(c,target.x*px,target.z*px,8,north);
   c.restore();
   c.save();c.translate(150,150);
   if(fp){
     c.save();c.rotate(yaw);
     const beam=c.createRadialGradient(0,0,10,0,0,128);
     beam.addColorStop(0,'#fff4b080');beam.addColorStop(1,'#ffd17300');
     c.fillStyle=beam;c.beginPath();c.moveTo(0,0);c.arc(0,0,128,-2.37,-.77);c.fill();
     c.restore();
   }
   if(moored)c.scale(.49,.49);
   arc(c,0,0,28,'#071f2b99');c.save();c.rotate(boat.heading-h);
   c.beginPath();c.moveTo(0,-27);c.lineTo(15,18);c.lineTo(0,11);c.lineTo(-15,18);c.closePath();
   c.strokeStyle='#1b292b';c.lineWidth=4;c.stroke();c.fillStyle=ink;c.fill();c.restore();
   if(moored)c.scale(1/.49,1/.49);
   c.textAlign='center';c.font='bold 25px Georgia';
   for(let i=0;i<4;i++){
     const a=PI*i/2-h,x=sin(a)*122,y=-cos(a)*122;
     arc(c,x,y,18,'#0b2636a6');c.fillStyle=i?ink:north;c.fillText(words[2*i],x,y+9);
   }
   c.restore();
   s.clearRect(0,0,600,104);s.save();s.translate(300,0);s.textAlign='center';
   const tick=yaw*24/PI;
   for(let i=Math.floor(tick)-12;i<=Math.ceil(tick)+12;i++){
     const x=(i-tick)*25,k=(i%48+48)%48;
     s.globalAlpha=Math.max(0,1-Math.pow(x/301,2));
     s.fillStyle=k===0?north:ink;
     if(k%6===0){
       s.font=k%12?'20px Georgia':'bold 30px Georgia';s.fillText(words[k/6],x,46);
     }
     s.fillRect(x-1,61,2,k%3?6:14);
   }
   s.globalAlpha=1;s.fillStyle=north;
   s.beginPath();s.moveTo(-9,88);s.lineTo(9,88);s.lineTo(0,74);s.fill();
   s.restore();
 };
};
