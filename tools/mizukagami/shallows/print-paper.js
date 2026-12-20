'use strict';
// The same design space is used for the album, framed print and export.
// Only the paper fibre is tiled. Ink, leaves and foil belong to the catch.
(()=>{
 const {PI,sin,cos,pow,abs,max,min,floor}=Math,TAU=PI*2,W=2160,H=900;
 function random(seed){
   let a=seed|0;
   return ()=>{a=Math.imul(a,1664525)+1013904223|0;return (a>>>0)/4294967296;};
 }
 let fibre;
 function paper(){
   if(fibre)return fibre;
   const rnd=random(567321),s=512;
   fibre=document.createElement('canvas');fibre.width=fibre.height=s;
   const c=fibre.getContext('2d'),img=c.createImageData(s,s);
   for(let p=0;p<img.data.length;p+=4){
     const bright=rnd()<.5;
     img.data[p]=bright?255:80;img.data[p+1]=bright?250:60;img.data[p+2]=bright?225:35;
     img.data[p+3]=pow(rnd(),1.7)*37;
   }
   c.putImageData(img,0,0);
   c.lineCap='round';
   for(let j=0;j<2000;j++){
     const x=rnd()*s,y=rnd()*s;
     c.strokeStyle=rnd()<.48?'#ffffe641':'#6f422818';c.lineWidth=.4+rnd();
     c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+7,y+rnd()*12-6,x+rnd()*21,y+rnd()*8-4);c.stroke();
   }
   return fibre;
 }
 window.paintPrintPaper=function(c,style,seed){
   const rand=random(996173^seed),r=(a,b)=>a+(b-a)*rand(),choose=a=>a[floor(rand()*a.length)];
   const place=(x,y,angle,scale,draw)=>{
     c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale);draw();c.restore();
   };
   function linear(x,y,u,v,...colors){
     const g=c.createLinearGradient(x,y,u,v);
     colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;
   }
   function veil(x,y,u,v,...colors){
     c.fillStyle=linear(x,y,u,v,...colors);c.fillRect(0,0,W,H);
   }
   function halo(x,y,w,h,color){
     c.save();c.translate(x,y);c.scale(w,h);
     const g=c.createRadialGradient(0,0,0,0,0,1);
     g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
     c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
   }
   function dot(x,y,a,color){
     c.fillStyle=color;c.beginPath();c.arc(x,y,a,0,TAU);c.fill();
   }
   function ring(x,y,a,color,width=1){
     c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.arc(x,y,a,0,TAU);c.stroke();
   }
   function brush(path,fill,stroke,width=1){
     const p=new Path2D(path);
     if(fill){c.fillStyle=fill;c.fill(p);}
     if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p);}
   }
   const night=style===4,lacquer=style===5,dark=night||lacquer;
   const tones=[
     ['#dfd4bd','#fffae9','#f6edd7','#ddceb0'],['#c5dee3','#f4fcf6','#e3f3ef','#accfdb'],
     ['#ffd8ca','#fff2de','#fff8e8','#e9dace'],['#ebbb77','#ffebbf','#fbe8b9','#e6b66b'],
     ['#080e26','#142344','#0a2742','#061129'],['#100e11','#221d18','#171418','#080709']
   ][style];
   c.save();c.beginPath();c.rect(0,0,W,H);c.clip();
   c.lineCap='round';c.lineJoin='round';
   veil(0,0,0,H,...tones);
   // The ridges fade into a layer of mist. Distant cedars on the broken
   // ridgeline also keep the horizon legible under the silver moon.
   function ridge(y,amp,peak,ink,trees){
     const phase=r(-2,2),points=[];
     c.fillStyle=linear(0,y-amp*.8,0,y+145,ink,ink.slice(0,7)+'00');
     c.beginPath();c.moveTo(0,H);
     let step=0;
     for(let x=0;x<=W;x+=4){
       const a=x/190+phase;
       step=step*.86+r(-2.4,2.4);
       const z=y-amp*(.2*sin(a)+.09*sin(a*3.5)+.042*cos(a*8)
         +.86*pow(max(0,1-abs(x-peak)/360),1.14))+step;
       points.push(z);c.lineTo(x,z);
     }
     c.lineTo(W,H);c.closePath();c.fill();
     if(trees){
       for(let i=0;i<points.length;i+=1){
         const x=i*4,y=points[i]+2,h=trees*r(.36,1.45);
         c.beginPath();c.moveTo(x,y-h);
         for(const k of [1,-1]){
           if(k<0)c.moveTo(x,y-h);
           for(let j=1;j<=4;j++){
             c.lineTo(x+k*h*j*.042,y-h*.22*(4-j));c.lineTo(x+k*h*j*.02,y-h*.22*(4-j));
           }
           c.lineTo(x,y);
         }
         c.fill();
       }
     }
   }
   function ripples(y,range,color){
     c.fillStyle=color;
     for(let i=0;i<250;i++){
       const x=r(0,1770),z=y+r(0,range);
       c.beginPath();c.ellipse(x,z,r(4,91),r(.45,1.7),0,0,TAU);c.fill();
     }
   }
   function flakes(n){
     for(let i=0;i<n;i++){
       const x=r(0,W),y=rand()<.5?r(0,260):r(661,905),size=pow(rand(),3)*9+1;
       c.fillStyle=choose(['#fff5b677','#c69c4aaa','#f9d476dc','#a56a2a63']);
       c.beginPath();
       for(let k=0;k<5;k++){
         const t=k*TAU/5+x;
         c.lineTo(x+size*r(.4,1.3)*cos(t),y+size*r(.4,1.3)*sin(t));
       }
       c.closePath();c.fill();
     }
   }
   function bamboo(){
     ridge(352,262,525,'#716e6143');ridge(454,227,1420,'#39525349',11);
     ridge(657,164,1505,'#30474560',28);ripples(657,135,'#73694c12');
     const leaf='M0 0 Q44 -23 118 24 Q56 13 0 0Z';
     for(const [x,y,a,s] of [[44,570,-.23,1],[81,655,.09,.56],[1630,-59,1.52,.76]]){
       place(x,y,a,s,()=>{
         for(let j=0;j<4;j++){
           const z=-j*188;
           place(0,z,0,1,()=>{
             brush('M-12 0Q-5 -75 -13 -184L12 -184Q5 -115 10 0Z',linear(-12,0,12,0,'#25333387','#233b3933','#28383683'));
             brush('M-16 1Q-7 -6 0 -2T16 1',null,'#33352f91',5);
             if(j>0){
               const color=j%2?'#32413b83':'#22323560';
               brush('M8 -4 Q112 -106 311 -134 Q128 -100 8 3Z',color);
               for(let k=0;k<13;k++){
                 const f=k/14;
                 place(43+249*f,-33-168*f+70*f*f,k%2?r(.05,1.2):r(-1.5,-.3),r(.55,1.32),()=>brush(leaf,color));
               }
             }
           });
         }
       });
     }
     halo(804,481,1040,365,'#fffae7ac');
   }
   function indigo(){
     // Interlocking rows of half-fans, cut into two banks by surf.
     c.save();
     const surf='M-60 343 C189 411 227 645 579 689 S1300 784 1714 605 Q2000 470 2220 683';
     c.clip(new Path2D(surf+'L2220 910H-60Z'));
     veil(0,490,0,900,'#e3f3ef','#70a1b7','#4e84a1');
     const fan=new Path2D();
     for(let j=0;j<5;j++){
       const a=73-14*j;
       fan.moveTo(-a,0);fan.arc(0,0,a,PI,TAU);
     }
     for(let j=0;j<14;j++){
       for(let x=-140+j%2*70;x<W+151;x+=140){
         c.save();c.translate(x,408+42*j);
         c.fillStyle=linear(0,-73,0,0,'#477a93','#143f6e');c.fill(fan);
         c.strokeStyle='#dcf4f1aa';c.lineWidth=4.5;c.stroke(fan);c.restore();
       }
     }
     c.restore();
     brush(surf,null,'#3d7494',23);brush(surf,null,'#e4f7f5',17);brush(surf,null,'#337498',2);
     for(const [x,y,s] of [[-26,480,1],[1380,823,.87],[1080,930,.8],[225,781,.6]]){
       place(x,y,0,s,()=>{
         const swell='M-175 297 C65 159 147 -176 304 -169 C369 -166 381 -86 355 -63 Q339 -139 254 -55 Q76 209 -175 297Z';
         brush(swell,linear(100,-105,100,185,'#f5fffb','#3b809d','#043d6a'),'#f5fffc',5);
         c.save();c.clip(new Path2D(swell));
         for(let i=0;i<15;i++){
           const k=i*6;
           brush('M-175 297 C65 '+(159+k)+' 147 '+(-176+k*.94)+' 304 '+(-169+k)+' Q350 '+(-165+k)+' 355 -63',null,i%2?'#143f6eac':'#e5f8efab',r(1,3));
         }
         c.restore();
         for(let k=0;k<255;k++){
           const a=r(0,PI),d=pow(rand(),2)*84;
           dot(318+(60+d)*cos(a)-d*.8,-87-(68+d)*sin(a),r(1,6),'#ffffffba');
         }
       });
     }
     veil(0,356,0,900,'#eaf6f000','#eaf6f02c','#eaf6f0ed','#d4ebeb53');
     halo(728,780,828,132,'#f0f7ebdd');
     for(let i=0;i<29;i++){
       const x=r(0,1610),y=r(0,145);
       for(let j=0;j<3;j++)ring(x,y,r(9,37)+j*6,'#3f789225',1.7);
     }
   }
   function flora(maple){
     if(maple){
       halo(495,231,381,359,'#ffed9e');
       c.save();c.beginPath();c.arc(495,248,183,0,TAU);c.clip();
       veil(0,62,0,398,'#bf371d','#e76632','#fbba62');
       ripples(183,225,'#ffe6ac4a');c.restore();
       ridge(476,159,760,'#a0441a61');ridge(635,110,186,'#9d471252',17);
       flakes(592);
     }else{
       ridge(644,89,1411,'#72859546',12);ripples(658,213,'#9796a325');
       halo(477,232,575,323,'#fff6d6d5');
     }
     const petal='M0 0C-15 -11 -17 -25 -5 -38L0 -33L6 -38Q24 -19 0 0Z';
     function flower(){
       const pink=choose(['#fc9091','#ffc8c0','#ed747d']);
       const fill=linear(0,0,0,-39,pink,'#ffddd4','#fff9ee');
       for(let i=0;i<5;i++){
         c.rotate(TAU/5);brush(petal,fill,'#df8f834d',.9);
         brush('M0 0 Q-1 -11 -6 -23 M0 0 Q2 -13 6 -19',null,'#e947534a',.8);
       }
       for(let i=0;i<11;i++){
         const x=r(-10,10),y=r(-10,10);
         brush('M0 0L'+x+' '+y,null,'#ca5746',.66);dot(x,y,1.68,'#db941c');
       }
     }
     function autumn(){
       const red=choose(['#9c2317','#c23513','#ed6618','#b74812']);
       for(let i=-3;i<=3;i++){
         const a=i*.61,s=1.36-abs(i)*.237;
         place(0,0,a,s,()=>{
           brush('M0 0 L-8 -15 -6 -14 -9 -24 -6 -22 -7 -34 -5 -31 0 -52 5 -31 7 -34 6 -22 9 -24 6 -14 8 -15 Z',linear(0,-51,0,0,red,'#d84c1d'));
           brush('M0 0L0 -42',null,'#ffdaa777',.9);
         });
       }
       brush('M0 0Q0 15 -17 35',null,red,1.7);
     }
     function bough(x,y,dx,dy,width,n){
       const u=x+dx,v=y+dy,bend=dy*r(-.19,.21)+dx*r(-.24,.24);
       const ink=maple?'#752b1c':'#633c39',w=width*.41;
       c.beginPath();c.moveTo(x,y-w);c.quadraticCurveTo(x+dx*.5,y+dy*.5+bend-w*.78,u,v-w*.64);
       c.quadraticCurveTo(u+w*.6,v,u,v+w*.64);
       c.quadraticCurveTo(x+dx*.5,y+dy*.5+bend+w*.78,x,y+w);c.closePath();
       c.fillStyle=ink;c.fill();
       c.strokeStyle=ink;c.lineWidth=w*.44;
       c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+dx*.5,y+dy*.5+bend,u,v);c.stroke();
       if(n){
         bough(u,v,dx*r(.65,.93),dy*r(.24,.66)+r(-45,65),width*.72,n-1);
         bough(u,v,dx*r(.54,.81),r(-116,128),width*.54,n-1);
       }else{
         place(u,v,r(-2,2),r(.46,1.18),maple?autumn:flower);
         if(!maple)place(u+27,v+r(-42,36),r(-2,2),r(.35,.63),flower);
       }
     }
     bough(-79,348,104,-157,38,4);bough(896,-53,190,57,27,5);
     for(let i=0;i<(maple?18:90);i++){
       const x=r(28,1740),y=r(0,899);
       if(y>590&&x>1390)continue;
       place(x,y,r(-3,3),r(.17,.7),maple?autumn:()=>brush(petal,choose(['#ef9e9b9c','#fff8ed','#e76b715c'])));
     }
     halo(1550,735,242,198,tones[1]+'96');
     halo(860,444,1024,306,maple?'#ffeec7c9':'#fffbe8b6');
   }
   function moonlight(){
     halo(673,329,748,680,'#145a70bb');
     halo(1513,326,594,521,'#29376dd8');
     c.save();c.globalCompositeOperation='lighter';
     for(let i=0;i<4;i++){
       for(let x=0;x<2000;x+=4){
         const k=x/280+i*.18,y=160+i*44+57*sin(k*1.87)+40*sin(1+k*3.77)+20*cos(k*5.7);
         const h=205+sin(k*3.77)*100+r(-28,36);
         c.globalAlpha=(.15+.12*sin(k+4))*(1-i*.19);
         c.fillStyle=linear(x,y-h,x,y,'#00000000','#0a755d54','#109687ae','#2c9c9f00');
         c.fillRect(x,y-h,4,h);
       }
     }
     c.restore();
     for(let i=0;i<1290;i++){
       const x=r(10,2080),y=r(0,633),size=r(.2,2);
       dot(x,y,size,choose(['#c8f7fe77','#c8f8ff','#88b5f452']));
       if(i%23===0){
         halo(x,y,18,18,'#51e7fa91');
         place(x,y,0,size*.62,()=>brush('M0 -15Q0 0 10 0Q0 0 0 15Q0 0 -10 0Q0 0 0 -15','#f7ffff'));
       }
     }
     halo(493,178,206,206,'#adffffb7');
     dot(493,178,77,linear(493,94,493,245,'#fffcd9','#adede6'));
     ridge(642,122,1331,'#316186b3',8);ridge(638,39,213,'#041121ff',16);
     veil(0,643,0,896,'#17365500','#143c551e');
     c.fillStyle=linear(0,644,0,900,'#174957','#0a233a','#071021');c.fillRect(0,644,W,256);
     halo(492,655,310,90,'#76f8ff73');ripples(646,250,'#80cddd21');
     for(let i=0;i<180;i++){
       const f=pow(rand(),2),x=493+r(-1,1)*(41+244*f);
       c.fillStyle=rand()<.5?'#bcfaf584':'#52dcea66';c.globalAlpha=1-f;
       c.fillRect(x,646+f*225,r(4,78),r(.7,2.9));c.globalAlpha=1;
     }
   }
   function gold(){
     const foil=linear(160,11,1650,900,'#856328','#ead080','#fff3bb','#9c6d2c','#f4ce77','#ae7c30','#c99f52');
     halo(916,437,766,661,'#61401870');
     c.save();c.globalAlpha=.62;
     for(const [radius,line] of [[408,2],[397,5],[383,1],[344,1],[331,5],[323,2],[292,1]]){
       ring(896,441,radius,foil,line);
     }
     for(let j=0;j<60;j++){
       const a=j*TAU/60;
       place(896,441,a,1,()=>{
         const tone=j%2?'#caa35b':'#f4d484';
         brush('M0 -389Q-6 -373 -19 -366Q-9 -359 0 -339Q9 -359 19 -366Q6 -373 0 -389Z',null,tone,1.3);
         brush('M0 -382L-7 -365 0 -353 7 -365Z',tone);
         dot(0,-366,3,'#16100d');dot(0,-405,3.2,tone);
         if(j%3===0)brush('M0 -328L-11 -310 0 -260 11 -310Z',null,tone,1.3);
       });
     }
     c.restore();
     function cloud(x,y,s){
       place(x,y,0,s,()=>{
         const band='M-481 53H-198Q-161 53 -165 27Q-113 32 -85 -8C-43 -105 80 -106 124 -26Q195 -56 217 2H374Q388 17 364 19H161Q140 24 158 37H268Q286 49 267 55H70Q48 57 65 72H439Q458 77 445 87H-457Z';
         brush(band,linear(0,-81,0,88,'#b4853995','#61401b43','#120e1393'),'#f1ca748a',2);
         for(let j=0;j<5;j++){
           place(42,3,0,1-j*.14,()=>brush('M-135 37Q-159 11 -93 -8C-57 -92 64 -93 79 -15Q113 -32 143 -7',null,'#eabc647f',2.2));
         }
         for(let i=0;i<8;i++)dot(i*38-106,48,2.5,'#e1bc63af');
       });
     }
     cloud(121,175,.91);cloud(1510,102,.87);cloud(1521,730,1.17);cloud(37,659,.95);
     flakes(1250);
   }
   [bamboo,indigo,()=>flora(false),()=>flora(true),moonlight,gold][style]();
   // Lighten the title field without cutting a hard vertical edge into the landscape.
   const edge=dark?(night?'#09132b':'#161316'):tones[1];
   veil(1570,0,2160,0,edge+'00',edge+'bf',edge+'ed');
   if(!dark)halo(641,785,815,138,tones[1]+'ac');
   else halo(674,793,840,121,edge+'b9');
   c.globalAlpha=dark?.26:.75;
   c.fillStyle=c.createPattern(paper(),'repeat');c.fillRect(0,0,W,H);
   c.restore();
 };
})();
