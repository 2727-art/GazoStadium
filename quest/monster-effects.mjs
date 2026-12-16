// Each motif is drawn in the same 120-pixel-tall coordinate system as the weapons.
const tau=2*Math.PI;
const palettes={
  gel:['#326579','#68ccce','#dcffeb'],bat:['#4c416e','#ad88c1','#f8d2fa'],
  rat:['#6f5149','#d7a17e','#fff3be'],toadstool:['#644965','#ce839e','#eff4b9'],
  spider:['#44455d','#a7b5cc','#f6fffc'],beetle:['#584331','#bb9254','#ffe9a3'],
  wolf:['#3c5062','#94b4c9','#fff1d1'],skeleton:['#565165','#c7c2ad','#fff8cd'],
  golem:['#5a4940','#b48561','#e4c793'],mage:['#493867','#b47fe2','#f5d8ff'],
  wyvern:['#34575d','#74c7be','#d9fff0'],dragon:['#95372c','#f48c41','#fff0a0'],
  viper:['#572368','#dd76e3','#fff0da'],fairy:['#327a67','#99e8bb','#fff29e'],
  leviathan:['#225572','#4fc3c7','#d7fff0'],
  'bell-crab':['#71452d','#e6ba64','#fff3c3'],
  'mirror-moth':['#63578e','#83d6dc','#effff9'],
  'star-stag':['#584b87','#e0bb79','#ffefc1'],
};
function line(ctx,points,color,width=1,close=false){
  ctx.beginPath();ctx.moveTo(...points[0]);
  for(const point of points.slice(1))ctx.lineTo(...point);
  if(close)ctx.closePath();
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
function shape(ctx,points,color){
  ctx.beginPath();ctx.moveTo(...points[0]);
  for(const point of points.slice(1))ctx.lineTo(...point);
  ctx.closePath();ctx.fillStyle=color;ctx.fill();
}
function oval(ctx,x,y,rx,ry,color,solid=true){
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,tau);
  if(solid){ctx.fillStyle=color;ctx.fill();}
  else {ctx.lineWidth=1;ctx.strokeStyle=color;ctx.stroke();}
}
function ringPoints(count,r,angle=0){
  return Array.from({length:count},(_,i)=>[r*Math.cos(angle+i*tau/count),r*Math.sin(angle+i*tau/count)]);
}
const motifs={
  viper(c,[shade,mid,lit],p,intent){
    const y=6*Math.sin(p*Math.PI);
    for(const side of [-1,1]){
      const x=side*9;
      shape(c,[[x-6,y-14],[x+6,y-14],[x+4,y-4],[x,y+7],[x-4,y-4]],shade);
      shape(c,[[x-4,y-12],[x+4,y-12],[x,y+5]],lit);
      line(c,[[x+3,y-12],[x,y+3]],mid,2);
      if(intent!=='attack'){
        const drop=y+5+9*p;
        oval(c,x,drop,3.5,4.5,shade);
        oval(c,x,drop,2.5,3.5,'#c8fd56');
        oval(c,x-1,drop-1,1,1,lit);
      }
    }
  },
  fairy(c,[shade,mid,lit],p){
    const radius=4+13*p;
    for(const [x,y] of ringPoints(5,radius,p*Math.PI)){
      oval(c,x,y,5,4,shade);oval(c,x,y-1,4,3,mid);
      line(c,[[x-2,y],[x+2,y-2]],lit);
    }
    const r=5+6*Math.sin(p*Math.PI);
    shape(c,[[0,-r],[2,-2],[r,0],[2,2],[0,r],[-2,2],[-r,0],[-2,-2]],lit);
  },
  'bell-crab'(c,[shade,mid,lit],p){
    for(let i=0;i<3;i++){
      const x=-18+i*12,r=5+i*2+4*p;
      oval(c,x,0,r*.43,r,shade,false);
      oval(c,x+1,-1,r*.43,r,mid,false);
      line(c,[[x+1,-r],[x+3,-r+2],[x+4,-r+4]],lit);
    }
  },
  'mirror-moth'(c,[shade,mid,lit],p){
    const bend=Math.round(6*Math.sin(p*Math.PI)),tip=[21,-3-bend];
    shape(c,[[-11,0],[-4,-12],[1,-3],[-4,6]],shade);
    shape(c,[[-4,-10],[-1,-3],[-5,2]],mid);
    line(c,[[-24,7],[-6,-2],[2,5],tip],mid,3);
    line(c,[[-24,6],[-6,-3],[2,4],tip],lit);
    line(c,[[1,6],[11,2],[21,4]],shade);
  },
  'star-stag'(c,[shade,mid,lit],p){
    const stars=[[-21,5],[-12,-7],[-2,1],[9,-9],[20,0]];
    line(c,stars,shade,3);line(c,stars,mid);
    for(const [i,[x,y]] of stars.entries()){
      const r=2+2*Math.max(0,Math.cos((p-i*.16)*tau));
      shape(c,[[x,y-r],[x+1,y-1],[x+r,y],[x+1,y+1],[x,y+r],[x-1,y+1],[x-r,y],[x-1,y-1]],lit);
    }
  },
  leviathan(c,[shade,mid,foam],p,intent){
    const surge=intent==='wave',s=surge?1.45:1;
    c.scale(s,s);
    const lift=5*Math.sin(p*Math.PI),crest=-9-lift;
    shape(c,[[-24,7],[-16,3],[-10,-4],[-5,crest],[2,crest-4],[9,crest-3],[13,crest+2],[9,crest+1],[5,crest+4],[4,-2],[12,3],[23,2],[16,8],[4,11],[-10,10]],shade);
    shape(c,[[-22,6],[-13,1],[-6,crest+3],[0,crest-1],[7,crest-2],[12,crest+1],[6,crest+1],[2,crest+5],[2,-2],[8,3],[17,5],[7,7],[-4,5],[-12,6]],mid);
    line(c,[[-13,1],[-6,crest+3],[1,crest-2],[7,crest-2],[11,crest+1],[6,crest]],foam,2);
    for(let i=0;i<4;i++)oval(c,7+i*4,-5-lift-(i%2)*4+p*4,1.4,1.8,foam);
    line(c,[[-20,9],[-9,7],[-1,8],[7,10],[17,7]],foam);
  },
  gel(c,[shade,mid,lit],p){
    const bounce=Math.sin(p*Math.PI),y=-10*bounce;
    oval(c,-2,y,8+4*p,5+4*bounce,shade);oval(c,-3,y-2,7,4,mid);oval(c,-5,y-3,2,1,lit);
    for(let i=0;i<4;i++)oval(c,(i-1.5)*(7+7*p),y-5-(i%2)*5,2,3,mid);
    oval(c,1,7,9+8*p,2,lit,false);
  },
  bat(c,[shade,mid,lit],p){
    const lift=6*Math.cos(p*Math.PI*2);
    shape(c,[[-21,lift-6],[-8,-5],[0,0],[7,-7],[17,lift-10],[13,1],[8,-1],[4,6],[-2,3],[-8,5],[-11,0]],mid);
    shape(c,[[-4,-6],[-1,-4],[2,-7],[3,1],[-2,3]],shade);
    for(let i=0;i<2;i++)line(c,[[8+i*5,-7],[13+i*5,-2],[14+i*5,3],[10+i*5,8]],lit,1);
  },
  rat(c,[shade,mid,lit],p){
    for(const y of [-5,2]){line(c,[[-24,y+3],[-12,y],[0,y]],mid);shape(c,[[0,y-3],[14,y-4],[5,y+5]],shade);shape(c,[[3,y-2],[12,y-3],[5,y+3]],lit);}
    for(let i=0;i<4;i++)oval(c,-13-i*3,7+(i%2)*2-i*p,2,1,mid);
  },
  toadstool(c,[shade,mid,lit],p){
    for(let i=0;i<8;i++){
      const angle=i*2.4,x=Math.cos(angle)*(3+17*p),y=Math.sin(angle)*(3+15*p)-p*3,r=2+i%3;
      oval(c,x,y,r+1,r+1,shade);oval(c,x,y-1,r,r,mid);oval(c,x-1,y-2,1,1,lit);
    }
  },
  spider(c,[shade,mid,lit],p){
    const r=8+15*p,outer=ringPoints(7,r,.2);
    for(const point of outer)line(c,[[0,0],point],mid);
    for(const scale of [.42,.76,1]){
      const web=[];
      outer.forEach(([x,y],i)=>{const [nx,ny]=outer[(i+1)%outer.length];web.push([x*scale,y*scale],[(x+nx)*.42*scale,(y+ny)*.42*scale]);});
      line(c,web,scale===1?lit:mid,1,true);
    }
    oval(c,0,0,3,2,shade);
  },
  beetle(c,[shade,mid,lit],p){
    line(c,[[-27,-3],[-12,-3]],mid,2);line(c,[[-23,4],[-10,4]],mid);
    shape(c,[[-10,-6],[2,-6],[8,-11],[7,-4],[20,-8],[12,-1],[0,3],[-9,6]],shade);
    shape(c,[[-5,-4],[2,-4],[9,-9],[6,-2],[17,-6],[10,-1],[-5,3]],mid);
    line(c,[[2,-4],[8,-6],[10,-9]],lit);line(c,[[16,-2],[19+3*p,1]],lit);
  },
  wolf(c,[shade,mid,lit],p){
    for(let i=0;i<3;i++){
      const x=-14+i*8;
      shape(c,[[x,13],[x+3,-1],[x+10,-12-3*p],[x+6,0]],shade);
      shape(c,[[x+1,11],[x+4,-1],[x+10,-12-3*p],[x+5,1]],i===1?lit:mid);
    }
  },
  skeleton(c,[shade,mid,lit],p){
    for(let i=0;i<2;i++){
      c.save();c.rotate((i?-.9:.9)+(p-.5)*.65);
      line(c,[[-14,0],[13,0]],shade,5);line(c,[[-13,-1],[12,-1]],mid,3);
      for(const x of [-13,13])for(const y of [-2,2])oval(c,x,y,2.6,2.4,lit);c.restore();
    }
  },
  golem(c,[shade,mid,lit],p){
    line(c,[[-24,7],[-12,6],[-8,11],[0,6],[4,14],[10,7],[21,9]],shade,3);
    for(let i=0;i<5;i++){
      const x=(i-2)*(5+4*p),y=1-(i%2?10:6)*Math.sin(p*Math.PI);
      shape(c,[[x-4,y],[x-2,y-5],[x+3,y-6],[x+6,y-2],[x+3,y+3]],mid);
      line(c,[[x-3,y-2],[x-1,y-5],[x+2,y-5]],lit);
    }
  },
  mage(c,[shade,mid,lit],p){
    const angle=p*Math.PI;
    line(c,ringPoints(6,15,angle),mid,1,true);line(c,ringPoints(3,13,-angle),mid,1,true);
    line(c,[[-15,11],[-5,2],[-8,0],[6,-5],[1,-1],[16,-12]],shade,4);
    line(c,[[-15,11],[-5,2],[-8,0],[6,-5],[1,-1],[16,-12]],lit,2);
  },
  wyvern(c,[shade,mid,lit],p){
    for(let i=0;i<3;i++){
      const y=i*5-7;
      shape(c,[[-26+i*3,y-6],[-10,y+3],[2,y+4],[18+i*2,y-8-3*p],[6,y+6],[-4,y+8]],i===2?shade:mid);
      line(c,[[-12,y+2],[1,y+4],[14,y-4]],lit);
    }
  },
  dragon(c,[shade,mid,lit],p){
    const tongue=Math.sin(p*tau)*3;
    shape(c,[[-25,1],[-14,-3],[-19,-7],[-6,-5],[1,-12],[4,-7],[16,-15+ tongue],[13,-7],[26,-4],[18,0],[24,5],[10,7],[15,13],[-1,8],[-13,6]],shade);
    shape(c,[[-23,1],[-9,-1],[-13,-5],[0,-2],[12,-9],[9,-3],[21,-4],[14,1],[18,5],[3,4],[7,9],[-10,4]],mid);
    shape(c,[[-20,1],[-3,0],[4,-3],[3,0],[13,1],[3,3],[-6,3]],lit);
  },
};
export function drawMonsterImpact(ctx,canvas,strike,age,{ally=false,targetY=.57,still=false}={}){
  const paint=motifs[strike?.kind];
  if(!paint || age<=0 || age>=1)return;
  const foe=[canvas.width*.5,canvas.height*targetY],hero=[canvas.width*.35,canvas.height*.84];
  const [start,end]=ally?[hero,foe]:[foe,hero];
  const travel=still?1:Math.min(1,age/.62);
  const x=Math.round(start[0]+(end[0]-start[0])*travel),y=Math.round(start[1]+(end[1]-start[1])*travel);
  ctx.save();ctx.translate(x,y);
  const scale=still ? .72 : strike.intent==='heavy' ? 1.15 : 1;
  ctx.scale(ally?scale:-scale,scale);
  ctx.globalAlpha=still ? .85 : Math.min(1,age/.10,(1-age)/.24);
  const hue=[0,76,173,277][strike.variant] ?? 0;
  if(hue)ctx.filter='hue-rotate('+hue+'deg)';
  paint(ctx,palettes[strike.kind],still ? .55 : age,strike.intent);ctx.restore();
}
