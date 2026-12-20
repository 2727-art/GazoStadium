'use strict';
// Watercolour ground for the sailing chart. The coast is the zero contour
// of the playable height field, including its inlets, sand bars and islands.
window.paintLakeRelief=function(ctx,world){
 const {abs,max,min,floor}=Math;
 const {width:w,height:h}=ctx.canvas;
 const scale=9,step=6,cols=Math.ceil(w/step)+3,rows=Math.ceil(h/step)+3;
 const field=()=>new Float32Array(cols*rows);
 const level=field(),distance=field(),relief=field(),wash=field(),ice=field();
 const red=field(),green=field(),blue=field(),strand=field(),depth=field();
 const pixels=ctx.createImageData(w,h),out=pixels.data;
 const fade=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
 let seed=282193;
 function rand(){
   seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
   return (seed>>>0)/4294967296;
 }
 const ink=Float32Array.from({length:65536},()=>rand()*2-1);
 function noise(x,y){
   const i=floor(x),j=floor(y),l=i&255,r=(i+1)&255,a=(j&255)<<8,b=((j+1)&255)<<8;
   const u=fade(x-i),v=fade(y-j);
   return (ink[a+l]*(1-u)+ink[a+r]*u)*(1-v)+(ink[b+l]*(1-u)+ink[b+r]*u)*v;
 }
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const k=j*cols+i,x=(i-1)*step/scale-86,z=(j-1)*step/scale-137;
   level[k]=world.ground(x,z);
   const warm=world.strand(x,z),chill=world.blueMix(x,z),hollow=world.hollowMix(x,z);
   const deep=world.twilight(x,z),inlet=fade((-x-18)/15)*fade((z+33)/11);
   const eddy=world.eddyMix(x,z),falls=fade((-z-33)/17)*fade((-x+1)/14)*(1-eddy)*(1-hollow);
   // Tint adjacent catchments gradually, even in the straits between them.
   red[k]=16-6*chill+8*inlet+7*deep+4*hollow-5*falls;
   green[k]=101-38*chill-49*deep-22*hollow+17*inlet+43*warm+20*falls-13*eddy;
   blue[k]=128+15*chill-13*deep-53*hollow-27*inlet+28*warm+3*falls-10*eddy;
   strand[k]=warm;
   depth[k]=fade(-level[k]/(3.3+4.6*chill+2.9*deep+3*eddy));
   const u=x+6*noise(x*.058,z*.068),v=z+5*noise(x*.077+6,z*.056);
   const grain=noise(u*.17,v*.14),broad=noise(u*.052+21,v*.067);
   wash[k]=.59*broad+.39*grain+.28*noise(x*.28,z*.48);
   ice[k]=fade((-z-72+8*broad+3.6*grain)/37)*fade((abs(x+4)-28)/29);
   // Only the relief above the water is exaggerated. Low, sunlit foothills
   // give way to branching ridges under the illustrated ranges in the north.
   const ridge=1-abs(noise(.094*u+.046*v,.114*v-.069*u));
   relief[k]=.84*broad+.63*ridge+.32*grain+.18*noise(.37*x,.34*z)
     +.09*noise(.81*x+.1*z,.68*z)+.29*fade(level[k]/1.6);
 }
 // Signed distance in pixels keeps the pale tide line even at steep cliffs.
 // Seed fractional crossings before sweeping the interior in both directions.
 function crossing(k,i){
   const a=level[k],b=level[i];
   return (a<0)===(b<0)?1e4:abs(a/(a-b))*step;
 }
 distance.fill(1e4);
 const diagonal=step*Math.SQRT2;
 for(let y=1;y<rows-1;y++)for(let x=1;x<cols-1;x++){
   const i=y*cols+x;
   distance[i]=min(crossing(i,i-1),crossing(i,i+1),crossing(i,i-cols),crossing(i,i+cols),
     distance[i-1]+step,distance[i-cols]+step,distance[i-cols-1]+diagonal,distance[i-cols+1]+diagonal);
 }
 for(let y=rows-2;y>0;y--)for(let x=cols-2;x>0;x--){
   const i=y*cols+x;
   distance[i]=min(distance[i],distance[i+1]+step,distance[i+cols]+step,
     distance[i+cols-1]+diagonal,distance[i+cols+1]+diagonal);
 }
 // A bank facing the northwest catches light. Its opposite casts a wash
 // on the water and the narrow strip of sand beneath the bluff.
 for(let i=0;i<distance.length;i++)if(level[i]<0)distance[i]*=-1;
 const light=field(),shelter=field();
 for(let i=cols+1;i<distance.length-cols-1;i++){
   const d=distance[i];
   const flank=(distance[i+cols+1]-distance[i-cols-1])/(2*step);
   light[i]=relief[i+cols+1]-relief[i-cols-1]+.45*flank*(1-fade(abs(d)/23));
   shelter[i]=fade(-flank)*(1-fade(abs(d)/29));
 }
 function sample(f,i,u,v){
   return (f[i]*(1-u)+f[i+1]*u)*(1-v)+(f[i+cols]*(1-u)+f[i+cols+1]*u)*v;
 }
 // A sheet of dry pigment for the finest two frequencies.
 const strokes=new Float32Array(512*512);
 for(let y=0,i=0;y<512;y++)for(let x=0;x<512;x++){
   strokes[i++]=noise(.091*x-.031*y,.18*y+.057*x)+.61*noise(.27*x+.09*y,.32*y-.1*x);
 }
 for(let y=0,b=0;y<h;y++){
   const j=floor(y/step),v=y/step-j,row=(j+1)*cols+1;
   for(let x=0;x<w;x++,b+=4){
     const col=floor(x/step),u=x/step-col,i=col+row;
     const fleck=rand()-.5;
     const brush=strokes[(y&511)*512+(x&511)];
     const mark=brush+.41*fleck;
     const coast=sample(distance,i,u,v)+.91*mark;
     const beach=sample(strand,i,u,v);
     const cloud=sample(wash,i,u,v);
     const shade=sample(shelter,i,u,v);
     let r,g,a;
     if(coast>0){
       const slope=sample(light,i,u,v),frost=sample(ice,i,u,v);
       const hill=sample(relief,i,u,v)+.22*mark;
       const sun=fade(.51+.97*slope+.17*cloud+.157*mark);
       const meadow=fade(.38+.49*cloud+.19*hill+.12*mark+.25*(1-fade(coast/45)));
       const fog=frost*(.48+.39*fade(hill+.43));
       const brushwork=mark*8+fleck*16;
       r=29+sun*51+meadow*56+fog*36+brushwork;
       g=67+sun*53+meadow*42+fog*23+brushwork;
       a=56+sun*19+meadow*4+fog*80+brushwork;
       const dune=1-fade((coast+mark*(1.8+beach*2.1)-2.95-beach*9.8)/(4.3+beach*10));
       const sand=(sun-.5)*63+brushwork-48*shade;
       r+=dune*(207+beach*31+sand-r);
       g+=dune*(177+beach*43+sand-g);
       a+=dune*(113+beach*62+sand-a);
       const rim=1-fade(coast/1.69);
       r-=rim*85;g-=rim*68;a-=rim*36;
     }else{
       const d=-coast,under=sample(depth,i,u,v);
       const far=fade((d+.71*mark-4)/(38+12*beach)+.31*under);
       const shoal=1-fade((d+.74*mark-1.73)/(10.4+beach*13.7));
       const ripple=noise(x*.076+cloud*.44,y*.67+brush*.53);
       const stria=fade((ripple-.39)*3.8)*fade((cloud+mark*.3+.12)*1.8);
       const line=1-fade(abs(d-6.4-2*cloud+mark*.6)/1.77);
       const foam=1-fade((d-.6+.72*mark)/2.3);
       const shimmer=cloud*15+mark*3+fleck*7+ripple*5+stria*39+line*27+foam*85-(57+11*mark)*shade;
       const shelf=1-far;
       r=sample(red,i,u,v)+shelf*19+shoal*77+shimmer*1.05;
       g=sample(green,i,u,v)+shelf*62+shoal*36+shimmer-9*under;
       a=sample(blue,i,u,v)+shelf*43+shoal*17+shimmer;
     }
     out[b]=r;out[b+1]=g;out[b+2]=a;out[b+3]=255;
   }
 }
 ctx.putImageData(pixels,0,0);
};
