import {TILE,TOWN_TARGETS} from './game-core.mjs?v=quest-cavern-1';

// Each patch is shifted slightly toward midstream, inside its own clickable cell.
// The water surface is lower than the banks, especially at the eastern bends.
const waterOffsets={2:[0,5],3:[-5,8],4:[-2,6],6:[4,6],7:[-5,9],8:[-4,7],9:[-5,7]};
const tau=Math.PI*2;

function pool(c,x,y,width,height,color) {
  c.save();
  c.translate(x,y);
  c.scale(width,height);
  const glow=c.createRadialGradient(0,0,.04,0,0,1);
  glow.addColorStop(0,color);
  glow.addColorStop(1,color.slice(0,7)+'00');
  c.fillStyle=glow;
  c.fillRect(-1,-1,2,2);
  c.restore();
}

function sparkle(c,x,y,r) {
  c.save();
  c.translate(x,y);
  c.scale(r,r*1.38);
  c.beginPath();
  c.moveTo(0,-1);
  for(let i=0;i<4;i++){
    c.quadraticCurveTo(.05,-.05,1,0);
    c.rotate(Math.PI/2);
  }
  c.closePath();
  c.strokeStyle='#ff9c08';c.lineWidth=.38;c.stroke();
  c.fillStyle='#fffed0';c.fill();
  c.restore();
}

export function goldenRipple(c,water,time) {
  const [dx,dy]=waterOffsets[water.x] || [0,0];
  const cx=TILE/2+dx,cy=TILE/2+dy,t=time*.001;
  c.save();
  c.translate(water.x*TILE,water.y*TILE);
  c.beginPath();c.rect(0,0,TILE,TILE);c.clip();
  pool(c,cx,cy,14,7,'#bd6200e0');
  c.globalCompositeOperation='lighter';
  pool(c,cx,cy,13,7,'#ffa600c0');
  c.globalCompositeOperation='source-over';
  // Sunlit rings stretch across the surface. A few tiny reflections rise above it.
  for(let i=0;i<2;i++) {
    const p=(t*.71+.5*i+.27)%1;
    c.globalAlpha=(1-p)*.97;
    c.beginPath();c.ellipse(cx,cy,6+7*p,2+3*p,0,0,tau);
    c.strokeStyle='#ffb51b';c.lineWidth=2;c.stroke();
    c.strokeStyle='#fff8a3';c.lineWidth=.85;c.stroke();
  }
  c.globalAlpha=1;
  for(let i=0;i<10;i++) {
    const p=(t*.61+i*.381)%1;
    const x=cx+Math.cos(i*11.8)*8+p*2-1;
    const y=cy-p*(i%2?12:6);
    const intensity=Math.sin(Math.PI*p)**2;
    pool(c,x,y,3,3,'#ffbc07a0');
    c.fillStyle='#ffed73';c.fillRect(x-1,y,intensity*2,.9);
  }
  for(const [x,y,k] of [[-6,-3,0],[1,-8,1],[7,-2,2]]) {
    const f=.5+.5*Math.cos(t*4.25+k*2.1);
    const px=cx+x,py=cy+y-f*1.3;
    pool(c,px,py,6,6,'#ffc000fa');
    sparkle(c,px,py,1.9+f*2.04);
  }
  c.restore();
}

export function drawHearth(c,sheet,item,time,still,period) {
  const frame=still?0:Math.floor(time/90)%12;
  const t=still?0:time*.001;
  const size=sheet.height;
  const f=.6+.25*Math.sin(t*8)+.15*Math.sin(t*13);
  c.save();
  c.translate(item.x,Math.round(item.y));
  pool(c,1,-7,20,9,'#230f03ef');
  c.globalCompositeOperation='lighter';
  c.globalAlpha=(period==='night'?.72:.3)*f;
  pool(c,0,-11,32,19,'#ff6000');
  c.globalCompositeOperation='source-over';
  c.globalAlpha=1;
  c.imageSmoothingEnabled=true;
  c.drawImage(sheet,frame*size,0,size,size,-17,-34,34,34);
  c.globalCompositeOperation='lighter';
  c.globalAlpha=.21+.31*f;
  pool(c,0,-16,11,14,'#ff871e');
  for(let i=0;i<6;i++){
    const p=(t*(.57+i*.08)+i*.37)%1;
    const x=4*Math.cos(5*p+i*8)+p*6,y=-16-28*p;
    c.globalAlpha=1-p;
    pool(c,x,y,2.5,2.5,'#f45813');
    c.fillStyle='#ffd876';
    c.fillRect(x-.5,y,1.2,1.9);
  }
  c.restore();
}

// Cache the coloured metal once per sunlight change, leaving the name plates clear.
const bronze=new WeakMap();
export function drawBronze(c,image,item,period) {
  let variants=bronze.get(image);
  if(!variants){variants={day:image};bronze.set(image,variants);}
  if(!variants[period]) {
    const plate=document.createElement('canvas');
    plate.width=image.width;plate.height=image.height;
    const ctx=plate.getContext('2d');
    ctx.filter=period==='night'?'brightness(.73) saturate(.86)':'sepia(.26) saturate(1.24)';
    ctx.drawImage(image,0,0);
    ctx.filter='none';
    ctx.globalCompositeOperation='source-atop';
    ctx.fillStyle=period==='night'?'#2d4b9f51':'#ffac4226';
    ctx.fillRect(0,0,plate.width,plate.height);
    variants[period]=plate;
  }
  c.save();
  c.translate(item.x,item.y);
  pool(c,period==='morning'?13:6,-5,period==='morning'?33:25,10,'#17110fc9');
  pool(c,0,-7,22,9,'#15110dfa');
  c.imageSmoothingEnabled=true;
  c.drawImage(variants[period],-21,-56,42,56);
  c.restore();
}

const exitX=TILE*(TOWN_TARGETS.stadium.x+.5);
const exitY=TILE*TOWN_TARGETS.stadium.y;
export function stadiumExit(x,y) {
  return y>=exitY-25 && Math.abs(x-exitX)<25 ||
    y>=exitY-39 && y<=exitY+10 && Math.abs(Math.abs(x-exitX)-35)<12;
}

export function drawStadiumExit(c,time) {
  c.save();
  c.translate(exitX,exitY+6+2*Math.sin(time*.003));
  c.lineJoin='round';
  for(let i=0;i<2;i++){
    c.beginPath();c.moveTo(-7,0);c.lineTo(0,4);c.lineTo(7,0);
    c.lineWidth=4;c.strokeStyle='#432215d9';c.stroke();
    c.lineWidth=2;c.strokeStyle='#ffe4a0';c.stroke();
    c.translate(0,6);
  }
  c.restore();
}
