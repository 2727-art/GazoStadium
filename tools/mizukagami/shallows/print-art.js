'use strict';
// A single neutral broadside of the recorded fish supplies the colour plate
// and a relief map. None of the lake, HUD, or aquarium is photographed.
window.createGyotakuArt=function(kit,renderer,names){
 const T=THREE,{max,min,sin,cos,abs,sqrt,PI}=Math;
 const muralScale=renderer.capabilities.maxTextureSize>=4096?2:1;
 const clip=x=>min(1,max(0,x));
 const stamps=['墨摺り','藍染め','彩色','朱金','夜光','竜箔'];
 const palettes=[
   ['#21221c','#786047','#ad2b19'],['#14345d','#366081','#ba3924'],
   ['#392d29','#8d5039','#b52e1c'],['#532415','#9d4b24','#b82911'],
   ['#e5fff9','#9ae6ea','#ff976b'],['#ffecb6','#efc278','#fa603d']
 ];
 const inkFont='"HGP行書体","HG行書体","Yu Mincho","Hiragino Mincho ProN","Noto Serif JP",serif';
 const bodyFont='"Yu Mincho","Hiragino Mincho ProN","Noto Serif JP",serif';
 const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
 const size=r=>r.species===5?(r.cm/100).toFixed(1)+' m':r.cm.toFixed(1)+' cm';
 const date=r=>lakeCycle.catchStamp(r.at,'print');
 function plate(r,mini,mural=false){
   const width=mural?1664*muralScale:mini?232:1540,height=mural?640*muralScale:mini?94:624;
   const m=createAtlasSpecimen(kit,r),scene=new T.Scene();
   const dragon=r.species===5;
   m.root.rotation.z=dragon?.105:.042;
   const s=max(m.length*1.016/width,(m.height+.042*m.length)*1.04/height);
   const a=s*width/2,b=s*height/2;
   const cam=new T.OrthographicCamera(-a,a,b,-b,.01,140);
   cam.position.z=60;scene.add(m.root);
   const target=new T.WebGLRenderTarget(width,height);
   const old=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha(),prior=renderer.getRenderTarget();
   const pixels=new Uint8Array(width*height*4);
   try{
     renderer.setClearColor(0,0);renderer.setRenderTarget(target);renderer.render(scene,cam);
     renderer.readRenderTargetPixels(target,0,0,width,height,pixels);
   }finally{
     renderer.setRenderTarget(prior);renderer.setClearColor(old,alpha);target.dispose();m.dispose();
   }
   const data=new Uint8Array(pixels.length),L=new Uint8Array(width*height);
   for(let y=0;y<height;y++){
     let j=(height-y-1)*width*4;
     for(let x=0,i=y*width;x<width;x++,i++,j+=4){
       if(pixels[j+3]<20)continue;
       const k=i*4;
       data[k]=sqrt(255*pixels[j]);data[k+1]=sqrt(255*pixels[j+1]);data[k+2]=sqrt(255*pixels[j+2]);
       data[k+3]=255;L[i]=(data[k]*3+data[k+1]*5+data[k+2]*2)/10;
     }
   }
   return {width,height,L,data};
 }
 let master=null,source=null,small=null;
 function sourceFor(r,mini){
   if(source?.id!==r.id||source?.seed!==r.seed||source?.species!==r.species){
     if(mini)return plate(r,true);
     master=plate(r,false);source=r;small=null;
   }
   if(!mini)return master;
   if(small)return small;
   const width=308,height=125,data=new Uint8Array(width*height*4),L=new Uint8Array(width*height);
   for(let i=0;i<L.length;i++){
     const j=(Math.floor(i/width)*5+2)*master.width+i%width*5+2;
     data.set(master.data.subarray(4*j,4*j+4),i*4);L[i]=master.L[j];
   }
   return small={width,height,data,L};
 }
 // Multiple sampling radii preserve both fine scale ridges and the broad
 // pressure changes along the spine of an actual rubbing.
 function pigment(r,index,mini,mural=false){
   const {width:w,height:h,L,data}=mural?plate(r,false,true):sourceFor(r,mini);
   const out=canvas(w,h),ctx=out.getContext('2d'),im=ctx.createImageData(w,h),p=im.data;
   const rand=kit.rng(r.seed+17),wide=w>600,step=mural?5*muralScale:wide?5:2,v=step*w;
   let x0=w,x1=0,y0=h,y1=0;
   for(let y=0;y<h;y++){
     const fibre=rand()*.04;
     let bleed=0;
     for(let x=0,i=y*w;x<w;x++,i++){
       const k=i*4;
       if(!data[k+3])continue;
       if(!(x%9))bleed=rand()*.073;
       const a=data[k],b=data[k+1],c=data[k+2],l=L[i];
       const edge=!data[k+7]||!data[k-1]||!data[k+3+w*4]||!data[k+3-w*4];
       const near=(L[i+w]+L[i-w]+L[i+1]+L[i-1])*.25;
       const far=((L[i+step]||0)+(L[i-step]||0)+(L[i+v]||0)+(L[i-v]||0))*.25;
       const score=clip((l-22)/238+(l-near)*.022+(l-far)*.010);
       const relief=clip(abs(l-near)*.029+abs(l-far)*.009);
       const grain=(rand()+rand()-.98)*.23+bleed+fibre-.06;
       const dry=rand()<.013+.057*score&&wide;
       const fade=(dry?.31:.99)-abs(grain)*.38;
       let f=clip(.06+.87*score+grain);
       if(edge)f=.035;
       let rr,gg,bb,opacity=fade;
       if(index===0){
         rr=9+f*65;gg=13+f*63;bb=15+f*61;
         opacity*=1-.87*f*f;
       }else if(index===1){
         rr=5+f*15;gg=23+f*91;bb=55+f*124;
         opacity*=1-.95*f*f*f;
       }else if(index===2){
         const shadow=grain*140+(l-near)*2.5+(l-far)*.64;
         rr=a*1.12-20+shadow;gg=b*1.11-23+shadow;bb=c*1.06-19+shadow;
         if(edge){rr=37;gg=26;bb=21;}
         opacity*=.96;
       }else if(index===3){
         const gold=clip((f-.4)*2.9+relief*.35);
         rr=72+min(1,f*2.1)*153+gold*28;gg=10+f*52+gold*131;bb=8+f*24+gold*48;
         opacity*=1-.47*f*f;
       }else{
         const z=.5+.5*sin(.023*x+.041*y+sin(y*.019)*2);
         f=clip((edge?1:f*1.15-.08+relief*.44)+grain*.18);
         if(index===4){
           rr=18+f*f*211+z*21;gg=64+f*161+z*36;bb=129+f*121+z*26;
         }else{
           const g=clip(f*.89+z*.21+grain*.26);
           rr=84+min(1,g*1.59)*171;gg=44+g*182;bb=13+g*g*138;
         }
         opacity=fade*(.78+.28*f);
       }
       p[k]=rr;p[k+1]=gg;p[k+2]=bb;p[k+3]=clip(opacity)*255;
       if(p[k+3]){
         x0=min(x0,x);x1=max(x1,x+1);y0=min(y0,y);y1=max(y1,y+1);
       }
     }
   }
   ctx.putImageData(im,0,0);return {ink:out,x0,x1,y0,y1};
 }
 function stroke(c,color,w,x,y,a,b){
   c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.strokeStyle=color;c.lineWidth=w;c.stroke();
 }
 function seal(c,x,y,color,paper){
   c.save();c.translate(x,y);c.rotate(-.064);
   c.fillStyle=color;c.beginPath();c.roundRect(-42,-67,84,134,10);c.fill();
   c.strokeStyle=paper;c.lineWidth=2;c.strokeRect(-36,-61,72,122);
   c.fillStyle=paper;c.font='bold 55px '+inkFont;c.textAlign='center';c.textBaseline='middle';
   c.fillText('水',0,-27);c.fillText('鏡',0,29);c.restore();
 }
 function words(c,r,style){
   const [ink,trim,red]=palettes[style];
   c.save();c.textAlign='center';c.textBaseline='middle';c.fillStyle=ink;
   const letters=Array.from(names[r.species]),n=letters.length;
   const step=min(103,535/n),y=88+(535-step*n)*.35+step*.5;
   c.font=(n>6?'80':'106')+'px '+inkFont;
   letters.forEach((ch,i)=>{
     c.save();c.translate(1960+sin(2*i)*2,y+step*i);
     if(ch==='ー')c.rotate(PI/2);
     c.fillText(ch,0,0);c.restore();
   });
   c.font='600 30px '+bodyFont;c.fillStyle=trim;
   const text=r.species===5?'竜の淵　伝説の主':'水鏡の大水域';
   Array.from(text).forEach((a,i)=>c.fillText(a,1798,125+i*42));
   stroke(c,trim,1.7,1860,93,1860,652);
   c.save();c.translate(1798,139+text.length*42);c.rotate(PI/4);
   c.fillRect(-5,-5,10,10);c.restore();
   seal(c,1798,563,red,style===4?'#182c3c':style===5?'#1d1610':'#fff3d7');
   c.font='bold 35px '+bodyFont;c.fillStyle=ink;c.fillText('全　長',1934,710);
   c.font='bold 56px Georgia,'+bodyFont;c.fillText(size(r),1934,776,284);
   stroke(c,trim,1.6,1750,664,2072,664);
   c.textAlign='left';c.font='600 38px '+bodyFont;
   c.fillStyle=ink;c.fillText(r.spot,122,786,480);
   const dx=122+min(c.measureText(r.spot).width,480)+53;
   stroke(c,trim,2,dx,763,dx,808);
   c.fillText(date(r),dx+53,786);
   const z=dx+105+c.measureText(date(r)).width;
   if(r.species===5){stroke(c,trim,2,z,763,z,808);c.fillText('釣り時間  '+r.seconds.toFixed(1)+' 秒',z+53,786);}
   c.restore();
 }
 // A pressure print with a three-lobed pad, four toes and dry fibres.
 const pawX=1550,pawY=735;
 // Keep the old boolean recipe intact. A new seal remembers which
 // forepaw touched the paper, even when the cat grows up later.
 function sealOf(page){
   if(!page?.paw)return false;
   const s=page.seal;
   return Number.isInteger(s?.coat)&&s.coat>=0&&s.coat<6&&
     Number.isInteger(s.form)&&s.form>=0&&s.form<3?s:true;
 }
 const sealKey=s=>typeof s==='object'?s.coat+'-'+s.form:String(s);
 function sealPaw(c,r,index,paw){
   const rand=kit.rng(r.seed+501),color=palettes[index][2];
   const mark=canvas(240,240),g=mark.getContext('2d',{willReadFrequently:true});
   g.translate(120,120);g.rotate(-.34+rand()*.12);
   const personal=paw!==true;
   const id=personal?paw.coat:0;
   const spread=personal?[1.04,.92,1.07,.96,1.08,1][id]:1;
   if(personal){
     const scale=.84+.065*paw.form;
     g.scale(scale,scale);
     g.rotate([.02,.12,-.09,-.18,.16,-.03][id]);
   }
   g.fillStyle=color;
   for(const [x,y,a,b,t] of [[-69,0,18,28,-.56],[-26,-39,21,31,-.19],[25,-43,21,31,.23],[68,-8,18,28,.5]]){
     g.beginPath();g.ellipse(x*spread,y+(personal?4.6*sin(id*1.51+x):0),a,b,t,0,2*PI);g.fill();
   }
   g.beginPath();g.moveTo(-51,31);g.bezierCurveTo(-36,12,-23,-9,-5,-4);
   g.bezierCurveTo(19,-10,36,14,47,25);g.bezierCurveTo(76,56,45,77,20,68);
   g.bezierCurveTo(6,64,-10,63,-22,69);g.bezierCurveTo(-52,82,-72,56,-51,31);g.fill();
   g.globalCompositeOperation='destination-out';
   for(let i=0;i<2400;i++){
     g.globalAlpha=rand()*.89;g.fillRect(rand()*193-97,rand()*160-80,rand()*4+.5,rand()*2+.52);
   }
   for(let i=0;i<10;i++)stroke(g,'#fff',rand()*2,rand()*120-60,rand()*100-50,rand()*120-60,rand()*100-50);
   c.save();c.globalAlpha=.96;c.drawImage(mark,pawX-111,pawY-111,222,222);c.restore();
 }
 function make(r,style,paw=false,width=2160,fish=pigment(r,style,width<600)){
   const el=canvas(width,Math.round(width/2.4)),c=el.getContext('2d',{willReadFrequently:true});
   c.scale(el.width/2160,el.height/900);
   paintPrintPaper(c,style,r.seed);
   c.save();c.globalAlpha=.65;c.strokeStyle=palettes[style][1];
   c.lineWidth=2.3;c.strokeRect(28,28,2104,844);
   c.lineWidth=.92;c.strokeRect(38,38,2084,824);
   for(const [x,y] of [[38,38],[38,862],[2122,38],[2122,862]]){
     c.save();c.translate(x,y);c.rotate(PI/4);c.fillStyle=c.strokeStyle;c.fillRect(-7,-7,14,14);c.restore();
   }
   c.restore();
   c.save();
   if(style<4)c.globalCompositeOperation='multiply';
   else{c.shadowBlur=(style===4?22:11)*width/2160;c.shadowColor=style===4?'#32dbff99':'#c1882d7c';}
   c.drawImage(fish.ink,123,92,1540,624);c.restore();
   words(c,r,style);
   if(paw)sealPaw(c,r,style,paw);
   return el;
 }
 // The long wall has its own unrolled composition. Keep the seal, moon,
 // disc and calligraphy circular by extending the paper at both ends.
 function panorama(r,style,paw,fish){
   const [ink,trim,red]=palettes[style],dark=style>=4;
   const sheet=canvas(2048*muralScale,560*muralScale),c=sheet.getContext('2d');
   c.scale(muralScale,muralScale);
   c.save();
   // The foil disc stays intact at full paper height. Place the moon and
   // autumn sun above the tail, below the upper rail of the case.
   if(style===5){
     const paper=canvas(1344*muralScale,560*muralScale),p=paper.getContext('2d');
     p.scale(paper.height/900,paper.height/900);paintPrintPaper(p,style,r.seed);
     const edge=1024-896*560/900;
     c.drawImage(paper,edge,0,1344,560);
     c.scale(-1,1);
     c.drawImage(paper,-edge,0,1344,560);c.drawImage(paper,-edge-2688,0,1344,560);
   }else{
     c.translate(0,[-79,-118,-63,-22,-45][style]);
     c.scale(2048/2160,2048/2160);
     paintPrintPaper(c,style,r.seed);
   }
   c.restore();
   const tint=dark?'#071120':'#fff2d9';
   const edge=c.createLinearGradient(0,0,2048,0);
   for(const u of [0,.085,.2])for(const x of [u,1-u]){
     edge.addColorStop(x,tint+(u===0?'fc':u<.15?'bd':'00'));
   }
   c.fillStyle=edge;c.fillRect(0,0,2048,560);
   // Bands of shallow waves beneath the legend and the two cartouches.
   c.save();c.strokeStyle=trim;c.globalAlpha=.30;c.lineWidth=1.35;
   for(let j=0;j<3;j++){
     for(let i=0;i<32;i++){
       const x=64*i+32*(j%2),y=504+21*j;
       for(let l=0;l<4;l++){
         c.beginPath();c.arc(x,y,31-5*l,PI,2*PI);c.stroke();
       }
     }
   }
   c.restore();
   c.strokeStyle=trim;
   for(const [m,w] of [[13,1.4],[18,.7]]){
     c.lineWidth=w;c.strokeRect(m,m,2048-2*m,560-2*m);
   }
   for(const x of [176,1872]){
     stroke(c,trim,1,x,47,x,513);
     for(const y of [47,513]){
       c.save();c.translate(x,y);c.rotate(PI/4);c.fillStyle=trim;c.fillRect(-4,-4,8,8);c.restore();
     }
   }
   c.textAlign='center';c.textBaseline='middle';c.fillStyle=ink;
   function title(text,x,centre,gap){
     const letters=Array.from(text);
     c.font=(gap*.9)+'px '+inkFont;
     letters.forEach((letter,i)=>{
       c.save();c.translate(x,centre+gap*(i-(letters.length-1)*.5));
       if(letter==='ー')c.rotate(PI/2);
       c.fillText(letter,0,0);c.restore();
     });
   }
   title(names[r.species],1950,280,61);
   title('竜の淵',96,165,56);title('伝説の主',96,328,28);
   c.save();c.translate(96,448);c.scale(.58,.58);seal(c,0,0,red,tint);c.restore();
   c.save();
   c.fillStyle=tint;c.globalAlpha=dark?.82:.86;c.fillRect(538,458,972,57);c.restore();
   stroke(c,trim,1,538,458,1510,458);stroke(c,trim,1,538,515,1510,515);
   c.font='600 23px '+bodyFont;
   c.fillText(r.spot,665,487,224);c.fillText(date(r),916,487);
   c.fillText('釣り時間　'+r.seconds.toFixed(1)+' 秒',1178,487,228);
   c.font='bold 27px Georgia,'+bodyFont;c.fillText('全長　'+size(r),1410,487,188);
   for(const x of [790,1046,1302])stroke(c,trim,1,x,472,x,502);
   if(paw){
     c.save();c.translate(1690,439);c.scale(.68,.68);c.translate(-pawX,-pawY);
     sealPaw(c,r,style,paw);c.restore();
   }
   const w=fish.x1-fish.x0,h=fish.y1-fish.y0,target=1600*h/w;
   c.save();
   if(!dark)c.globalCompositeOperation='multiply';
   else{
     c.shadowColor=style===4?'#32dbffac':'#f8bf4c98';
     c.shadowBlur=(style===4?16:12)*muralScale;
   }
   c.drawImage(fish.ink,fish.x0,fish.y0,w,h,224,244-target/2,1600,target);c.restore();
   return sheet;
 }
 function impression(r,style,paw,large){
   return large?panorama(r,style,paw,pigment(r,style,false,true)):make(r,style,paw,1008);
 }
 return {make,impression,stamps,size,date,pawX,pawY,sealOf,sealKey};
};
