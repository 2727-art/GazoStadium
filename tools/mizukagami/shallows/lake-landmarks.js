'use strict';
// Miniatures are drawn at their actual lake coordinates, looking slightly
// north across the terrain. All dimensions inside a vignette are chart pixels.
window.paintLakeLandmarks=function(c,world){
 const {PI,sin,cos,abs}=Math,turn=2*PI;
 let seed=17611;
 const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
 const rand=(a,b)=>a+(b-a)*random();
 function place(x,z,draw){
   c.save();c.translate((86+x)*9,(137+z)*9);draw();c.restore();
 }
 function shades(g,colors){
   colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
   return g;
 }
 const grad=(a,b,u,v,...colors)=>shades(c.createLinearGradient(a,b,u,v),colors);
 function glow(x,y,r,...colors){
   dot(x,y,r,r,shades(c.createRadialGradient(x,y,0,x,y,r),colors));
 }
 function dot(x,y,w,h,col,angle=0){
   c.beginPath();c.ellipse(x,y,w,h,angle,0,turn);
   c.fillStyle=col;c.fill();
 }
 function path(p,fill,line,width){
   if(typeof p==='string')p=new Path2D(p);
   if(fill){c.fillStyle=fill;c.fill(p);}
   if(line){c.strokeStyle=line;c.lineWidth=width;c.stroke(p);}
 }
 function stroke(color,w,...v){
   c.beginPath();c.moveTo(v[0],v[1]);
   for(let i=2;i<v.length;i+=2)c.lineTo(v[i],v[i+1]);
   c.lineWidth=w;c.strokeStyle=color;c.stroke();
 }
 function flecks(x,y,w,h,count,color){
   for(let i=0;i<count;i++){
     const a=rand(0,turn),d=Math.sqrt(random());
     dot(x+cos(a)*w*d,y+sin(a)*h*d,rand(1,6),rand(.3,1.2),color);
   }
 }
 function sparkle(x,y,r){
   glow(x,y,2*r,'#fff8bc95','#fff1a300');
   path('M'+x+' '+(y-r)+'l'+r*.19+' '+r*.75+' '+r*.68+' '+r*.22+' '+(-r*.68)+' '+r*.2+' '+(-r*.19)+' '+r*.88+' '+(-r*.19)+' '+(-r*.88)+' '+(-r*.68)+' '+(-r*.2)+' '+r*.68+' '+(-r*.22)+'Z','#fffde3');
 }
 // Interleaving clipped planes give the stone a broken, sunlit top edge.
 function stone(x,y,w,h,warm=false){
   c.save();c.translate(x,y);c.scale(w,h);
   const front=warm?'#d4a776':'#748583',side=warm?'#916853':'#394d56';
   path('M-1 0L-.92 -.38 -.59 -.93 -.03 -1 .57 -.81 .88 -.55 1 -.02 .48 .11 -.43 .08Z',front,'#233b3a',.078);
   path('M.33 -.71L.64 -.76 .88 -.55 1 0 .49 .11 .1 .07Z',side);
   path('M-1 0L-.88 -.38 -.61 -.91 -.49 -.6 -.57 -.2Z',warm?'#ffe9b5':'#8e9d88');
   path('M-.8 -.66L-.59 -.93 -.05 -1 .57 -.81 .3 -.64 -.07 -.58 -.47 -.7Z',warm?'#fff4cc':'#cad1aa');
   path('M-.36 -.62L-.1 -.58 -.19 -.22 -.51 -.3Z','#f7f0bc52');
   for(let i=0;i<7;i++){
     const u=rand(-.68,.67),v=rand(-.67,-.21);
     stroke('#3c37344c',.04,u,v,u-.03,v+rand(.04,.21));
   }
   c.restore();
 }
 function mound(x,y,w,amber=false){
   const a=amber?['#893f20','#ca621c','#f69a2a','#ffe577']:['#183d34','#32754b','#7f9e39','#cee469'];
   dot(x+1,y+2,w,w*.41,a[0]);
   for(let j=1;j<4;j++)for(let k=0;k<9;k++){
     const f=rand(-.78,.78);
     dot(x+(f-.064*j)*w,y+w*(rand(-.15,.14)-.078*j+.27*f*f),w*(.285-.054*j),w*(.295-.069*j),a[j]);
   }
 }
 function pine(x,y,w){
   c.save();c.translate(x,y);c.scale(w,w);
   const tree='M0 0Q-10 -10 0 -19T-1 -40M-1 -16L12 -23 16 -29M1 -28L-8 -32 -19 -30';
   path(tree,null,'#2e271e',4.5);
   path(tree,null,'#bc9255',1.4);
   mound(-15,-30,14);mound(16,-28,12);mound(6,-35,13);mound(-3,-40,15);
   c.restore();
 }
 c.save();c.lineCap='round';c.lineJoin='round';
 // Lamp cove. Jade lodge, scarlet tackle shop, piers and fire.
 function cabin(shop){
   c.save();if(shop)c.scale(.78,.83);
   const dark='#452719';
   dot(6,4,57,12,'#172620ad');
   path('M-36 -32H38V1H-36Z',grad(-34,-5,0,-34,'#ba7132','#693212','#331e17'),dark,3);
   for(let j=0;j<6;j++)stroke('#4e271c',1,-35,-j*4,36,-j*4);
   for(const x of [-35,-11,11,36])stroke(dark,3,x,-26,x,0);
   stroke('#ffd079',2.4,-41,0,39,0);
   for(const x of [-24,0,23]){
     c.save();c.translate(x,-13);
     path('M-6 -8H6V7H-6Z',grad(-2,-9,0,8,'#fff694','#ff9b1a'),dark,2);
     stroke('#6c3519',1.4,0,7,0,-8);stroke('#6c3519',1.4,-6,-2,6,-2);
     glow(-1,-3,17,'#fff069aa','#ff7d1400');c.restore();
   }
   path('M20 -41V-61H31V-36Z','#6b3a27',dark,2);
   stroke('#dc9562',3.9,18,-61,33,-61);
   for(let i=1;i<14;i++)dot(25+i*.85+sin(i*.73)*2,-63-i*1.94,1.9+i*.4,2+i*.15,'#fff9de56');
   const tile=shop?['#ffab52','#cc4a19','#802918']:['#80cbbb','#317a78','#123e50'];
   path('M-41 -54L32 -54Q35 -38 46 -23H-46L-36 -51Z',grad(0,-53,0,-23,...tile),dark,3.5);
   for(let j=0;j<6;j++){
     const y=-52+j*5;
     stroke('#292c36aa',1,-34-j*1.5,y,31+j*2,y);
     for(let k=-5;k<6;k++){
       const x=6*k+j%2*3;
       stroke('#fcffe069',1.35,x,y-1,x+k*.23,y+2);
     }
   }
   stroke('#ffdf8f',2.9,-42,-54,34,-54);
   stroke('#f3b96e',2.3,-45,-24,44,-24);
   path('M-20 -21L-1 -44 17 -21Z',dark,'#542a18',4);
   stroke('#f7c683',3,-21,-22,-1,-44,18,-22);
   dot(-1,-29,4,4,'#ffdc5a');
   glow(-1,-29,11,'#fff898a0','#ee781800');
   c.restore();
 }
 for(const [a,b,u,v] of world.solids){
   place(a,u,()=>{
     const w=(b-a)*9,h=(v-u)*9;
     for(let i=0;i<h;i+=4)stroke(i%8?'#bf8547':'#d9aa60',3.7,0,i,w,i);
     for(const x of [1,w-1]){
       stroke('#5b3421',2,x,-1,x,h);
       for(let j=0;j<h;j+=19){
         dot(x,j,2.65,2.8,'#592f1b');dot(x-.6,j-1,2.2,2.3,'#ffd280');
       }
     }
   });
 }
 place(-6,6,()=>cabin(false));place(11,6.5,()=>cabin(true));
 place(3,4.8,()=>{
   dot(0,1,15,8,'#59331c');
   for(let i=0;i<11;i++)stone(cos(i*.57)*14,sin(i*.57)*7,3.6,4);
   glow(0,-4,31,'#ffdb55','#ff8014a0','#ff611500');
   path('M-8 -1 Q-14 -8 -3 -17L0 -11 5 -27 Q17 2 2 3Z','#ff983e');
   path('M-5 0 L0 -15 6 -1Z','#fff4ac');sparkle(7,-18,3);
 });
 // White limestone bridge. Let the real narrows show through the arch.
 place(51.5,-28.9,()=>{
   dot(-40,3,31,9,'#17534499');dot(43,5,31,10,'#17534499');
   flecks(0,7,63,12,59,'#fffde1a3');
   path('M-62 1 L-58 -18 -35 -42 -11 -43 7 -51 39 -42 60 -13 65 0 34 0 27 -12 21 -21 9 -28 -9 -28 -23 -16 -31 1Z','#855136','#794a29',2);
   path('M-61 -4 L-58 -24 -38 -40 -24 -46 -6 -42 8 -50 34 -44 53 -35 60 -22 61 -2 34 -4 31 -16 23 -28 2 -34 -13 -31 -28 -22 -34 -5Z',grad(-27,-49,6,-5,'#fffed7','#fddc98','#bc7f57'));
   for(let j=0;j<11;j++){
     const a=j*PI/10;
     const x=cos(a),y=sin(a);
     stroke('#7c523863',1.8,34*x,-32*y,43*x,-39*y,47*x,-43*y);
     stroke('#fff8cc98',2.8,36*x-1,-32*y,45*x-1,-39*y);
   }
   for(const sign of [-1,1]){
     stone(49*sign,1,17,23,true);stone(60*sign,4,13,13,true);
     mound(47*sign,-28,14);mound(30*sign,-41,12);
     for(let i=0;i<4;i++)stroke('#507136',1.6,sign*(38+i*2),-30,sign*(35+i*2),rand(-27,-9));
   }
   mound(9,-48,16);sparkle(-21,-43,4);
 });
 // Reeds, pads and miniature pink water-lilies.
 for(const [x,z] of [[-55,-16],[-50,-20],[-51,-10],[-36,-15]]){
   place(x,z,()=>{
     flecks(0,0,28,16,23,'#c6f5c77d');
     for(let i=0;i<14;i++){
       const a=i*2.4,r=rand(8,25),u=cos(a)*r,v=sin(a)*r*.68;
       const size=rand(5,10);
       dot(u,v+2,size,size*.63,'#113f32');
       dot(u,v,size,size*.63,grad(u-3,v-4,u,v+4,'#daec69','#518842'));
       stroke('#3b6930',1.15,u,v,u+size*.82,v-2);
     }
     for(let i=0;i<15;i++){
       const u=rand(-17,-6),v=rand(-35,-14),d=i%5-2;
       stroke('#4c5622',2,u,-6,u+d*2,v);
       stroke(i%2?'#eecf55':'#89aa3b',1.4,u-1,-6,u+d*2-1,v);
       if(i%4===1)stroke('#7f4124',3,u+d*2,v,u+d*2+d,v-6);
     }
     for(const [u,v,w] of [[-4,8,.62],[13,-4,1]]){
       for(let j=0;j<9;j++){
         const a=j*turn/9;
         dot(u+cos(a)*6*w,v+sin(a)*4*w,7*w,3.4*w,'#a33d5a',a);
         dot(u+cos(a)*6*w,v+sin(a)*4*w-1,6.2*w,2.8*w,j%2?'#ffbbe5':'#fff0df',a);
       }
       dot(u,v,4*w,3*w,'#ffe759');
     }
   });
 }
 // Rock pinnacles in the strait, with trailing wakes and a bent pine.
 for(const [i,[x,z,r,h]] of world.straitRocks.entries())place(x,z,()=>{
   const w=9*r;
   const fill=grad(-w,0,-w,w*2,'#f9ffffa8','#b3f5fd00');
   for(const s of [-1,1])for(let j=0;j<4;j++){
     const u=s*(w+rand(1,5));
     path('M0 '+(-w*.63)+'Q'+u+' '+(-w*.64)+' '+u+' 3l'+s*w*.24+' '+w*1.6,null,fill,1.75);
   }
   flecks(0,1,w*1.2,w*.5,17,'#fefce1bd');
   stone(0,2,w,h*8.5+3);mound(-.15*w,-h*8.5,w*.85);
   if(i===0)pine(0,-h*8.5,1.14);
   if(i===1)mound(-w*.21,-h*8.5,w*.59,true);
 });
 // Shaft of the old oak, dark roots, crooked forks under rippling water.
 place(-68,-55.9,()=>{
   c.rotate(.405);
   const limb=(points,w)=>{
     for(const [offset,color,k] of [[4,'#051e2a96',1.42],[0,'#422722',1],[-1,'#936237',.68],[-w*.21,'#e2b772',.27]]){
       c.save();c.translate(0,offset);stroke(color,w*k,...points);c.restore();
     }
   };
   for(let j=0;j<11;j++){
     const v=rand(-35,36);
     limb([17,0,-5,v*.41,-12,v*.85,-21,v],rand(3,8));
   }
   limb([5,0,46,5,112,-4,146,1],19);
   limb([62,0,72,-22,99,-32,115,-47],8);
   limb([71,-20,66,-34,72,-43],5);
   limb([103,-5,137,18,156,20,164,33],7);
   limb([134,-1,155,-6,169,-18,194,-19],12);
   limb([168,-16,167,-31,174,-40],4);
   limb([138,0,174,5,193,1],6);
   for(let j=0;j<9;j++){
     const d=rand(-5,5);
     stroke('#4b291cb3',1,14,d,46,d+4,72,d+2,117,d-5);
   }
   for(const x of [3,11,37,46,104])mound(x,-4,10);
   glow(115,0,74,'#0b868678','#0c797900');
   glow(166,0,43,'#0b868690','#0c797900');
   c.rotate(-.405);
   flecks(91,40,74,32,82,'#bdfff275');sparkle(69,34,4);
 });
 // A whirlpool with individual ribbons tapering into the eye.
 place(-24,-107,()=>{
   glow(0,0,89,'#061436','#062b5b','#006d976b','#24dce000');
   for(let n=0;n<108;n++){
     const phase=n%3*turn/3+rand(-.39,.39),r=rand(65,91),width=rand(.5,2.3);
     const start=rand(0,.29),end=rand(.62,1.01);
     const fill=grad(-12,-51,8,80,'#c7ffffbd','#2bd8edab','#8be3e6bd');
     const color=n%5===0?'#f4ffffc2':n%4===1?'#08377668':fill;
     const p=new Path2D();
     for(let t=start;t<end;t+=.012){
       const d=r*(1-t)+rand(-1,1),a=phase+4.23*t*t+.81*t;
       p.lineTo(cos(a)*d,sin(a)*d);
       if(random()<.06)dot(cos(a)*d+rand(-4,4),sin(a)*d+rand(-4,4),rand(.6,1.55),rand(.6,1.35),'#cbffffc7');
     }
     path(p,null,color,width);
   }
   glow(0,0,18,'#061c37','#143e6990','#143d6400');
   flecks(0,0,86,82,82,'#d6ffffb8');
 });
 for(const [x,z,r,h] of world.eddyRocks)place(x,z,()=>{
   flecks(0,0,r*11,8,15,'#fff3cfba');
   stone(0,0,r*7,h*6.3+5);
   mound(-2,-h*6.3-4,r*5);
 });
 // Water curtains, mist and a rainbow at the lip of the gorge.
 place(-20,-66.4,()=>{
   for(let i=-4;i<=4;i++){
     const h=rand(65,95)-4*abs(i);
     stone(i*19,1,19,h);mound(i*19,-h,18);
     if(i%2)pine(i*19,-h,.55);
   }
   for(const [x,w,h] of [[-68,10,53],[66,11,53],[0,45,78]]){
     c.save();c.translate(x,0);
     path('M'+(-w)+' '+(-h)+'h'+w*2+'l6 '+h+'h'+(-w*2-12)+'Z',grad(0,-h,0,0,'#daf7f0','#2d8da9','#afefff','#fffde3'));
     for(let j=0;j<w*1.4;j++){
       const u=rand(-w,w);
       stroke(j%2?'#fffef3ba':'#abf8ff9c',rand(.5,2.5),u,-h,u,-h*.83,u*1.09,rand(-h*.69,2));
     }
     for(let i=0;i<w*2;i++){
       dot(rand(-w-6,w+6),rand(-6,2),rand(4,12),rand(2,8),'#dfffffb0');
     }
     flecks(0,6,w+14,14,38,'#faffebbb');
     c.restore();
   }
   for(const [i,col] of ['#ff8983','#ffc36c','#fffc85','#a5f398','#98e8ff','#c4adff'].entries()){
     c.beginPath();c.arc(-3,29,65-3*i,PI+.29,turn-.29);
     c.strokeStyle=col+'db';c.lineWidth=3.4;c.stroke();
   }
   sparkle(-41,-17,6);sparkle(14,-23,4);
 });
 // Timeless gate. The gold fillets and pearl repeat the 3D ruin's structure.
 place(24,-80,()=>{
   glow(0,0,104,'#10d9ff','#052247','#132e5c00');
   for(let i=0;i<5;i++){
     const w=69+3*i;
     stroke('#243446',8,-w,20+6*i,w,20+6*i);
     stroke('#597a86',3,-w,18+6*i,w,18+6*i);
   }
   for(const [r,color,w] of [[46,'#182640',21],[46,'#788394',16],[45,'#d9a850',13],[45,'#193055',10],[35,'#8bfaff',2]]){
     c.beginPath();c.arc(0,-13,r,0,turn);c.strokeStyle=color;c.lineWidth=w;c.stroke();
   }
   for(let i=0;i<24;i++){
     const a=i*turn/24,u=cos(a),v=sin(a);
     stroke('#84fafa',i%4?2:4,u*43,-13+v*43,u*48,-13+v*48);
     stroke('#253c53',2,u*51,-13+v*51,u*56,-13+v*56);
   }
   glow(0,-13,38,'#efffff','#34e7ff','#117dff7d','#72faff00');
   path('M0 -40L14 -14 0 11 -14 -14Z','#d4ffff','#30eaff',3);
   path('M0 -38L11 -14 0 7Z','#52c2ff');
   for(const [x,y,h] of [[-86,48,39],[82,51,45],[-61,37,99],[61,37,99]]){
     c.save();c.translate(x,y);
     const material=grad(-10,0,10,0,'#9facb4','#4a677f','#1d3049','#527084');
     stroke('#142d43',25,0,0,0,-h);
     stroke(material,21,0,0,0,-h);
     for(const v of [-h-6,-h+3,-h+12,-11,0]){
       stroke('#322827',7,-14,v,14,v);stroke('#daac61',3,-13,v-1,13,v-1);
     }
     for(let i=20;i<h-14;i+=9)stroke('#61faff',2,-5,-i,1,-i-4,2,-i+2);
     if(h>80)mound(-9,-h-8,8);
     c.restore();
   }
   flecks(0,51,92,11,65,'#6bd8f699');
   sparkle(-5,-21,8);
 });
 // Several snow lines, always lit from the upper left. Eroded gullies
 // extend the snow down the shaded face in broken, tapering strips.
 function summit(x,z,w,h){
   c.save();c.translate(x,z);c.scale(w,h);
   const top='M-1 0L-.78 -.25 -.71 -.3 -.57 -.55 -.49 -.52 -.36 -.71 -.31 -.68 -.12 -.91 -.094 -.89 0 -1 .1 -.84 .17 -.86 .27 -.66 .35 -.65 .45 -.44 .51 -.48 .62 -.24 .69 -.23 1 0Z';
   path(top,grad(0,-1,0,0,'#fffce5','#7694aa','#2d5763'),'#345568',.02);
   c.clip(new Path2D(top));
   path('M0 -1L-.08 -.67 .01 -.56 -.17 -.24 -.09 -.33 -.15 0 1 0 1 -1Z','#385779');
   for(let i=0;i<155;i++){
     const x=rand(-.8,.8),y=rand(-1,-.2);
     const k=x<0?-.16:.14;
     stroke(i%3?'#d4e1de40':'#1d42545e',rand(.004,.025),x,y,x+k*.45,y+.16,x+k,y+.23);
   }
   path('M-1 -1H1V-.26L.54 -.31 .4 -.52 .33 -.49 .19 -.69 .29 -.41 .1 -.66 .073 -.58 -.04 -.73 -.07 -.6 -.19 -.71 -.45 -.31 -.42 -.46 -.53 -.39 -.55 -.48 -.76 -.23Z','#ffffee');
   path('M0 -1L.14 -.7 .13 -.79 .38 -.5 .33 -.55 .5 -.42 .29 -.78 .32 -.66 .21 -.9 .18 -.79 .1 -.93Z','#a9ccdf');
   path('M-.07 -.86L-.23 -.5 -.21 -.64 -.39 -.41 -.17 -.79Z','#e9faff');
   for(let i=0;i<158;i++){
     const x=rand(-.72,.72),y=rand(-1,-.21);
     const d=x<0?-.15:.11;
     c.beginPath();c.moveTo(x,y);c.lineTo(x+rand(-.082,.09),y+rand(.024,.11));
     c.lineTo(x+d*random(),y+rand(.05,.19));c.closePath();
     c.fillStyle=i%2?'#274d602d':'#faf9cf3b';c.fill();
   }
   c.restore();
 }
 place(82,-73,()=>{
   c.save();
   c.beginPath();c.moveTo(-238,-214);c.lineTo(255,-214);
   for(let i=250;i>=-235;i-=6)c.lineTo(i,-24+15*cos(i*.034)+6*sin(i*.15)+rand(-6,6));
   c.clip();
   summit(-106,0,116,107);summit(138,-10,113,137);
   summit(0,0,149,196);summit(-128,0,87,69);summit(88,3,83,91);
   c.restore();
   for(let j=0;j<56;j++){
     const x=-203+j*7.6+rand(-7,7),y=rand(-17,-4)+12*cos(x*.034)+10*sin(x*.15);
     stone(x,y,rand(13,26),rand(16,34));mound(x,y,rand(15,31));
     if(j%4===0)pine(x,y-4,rand(.57,1.03));
   }
   for(let j=0;j<18;j++)dot(rand(-155,172),rand(-77,-42),rand(12,51),rand(1,4),'#ddfafb55');
 });
 c.restore();
};
