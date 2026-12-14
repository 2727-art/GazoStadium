// The sprite's foot is (30,76) in a 60×80 logical frame. The three seal
// sockets and the outer arc are modelled at these same points in sanctuary.py.
// Leave all three seals visible above a traveller on the interaction tile.
export const sanctuaryLift=11;
const sockets=[[-13,-7],[0,-4],[13,-7]];
const tau=Math.PI*2;

function radiance(c,x,y,r,color,alpha) {
  const glow=c.createRadialGradient(x,y,0,x,y,r);
  glow.addColorStop(0,color);
  glow.addColorStop(.52,color+'58');
  glow.addColorStop(1,color+'00');
  c.fillStyle=glow;
  c.globalAlpha=alpha;
  c.fillRect(x-r,y-r,2*r,2*r);
}

function star(c,x,y,r,color) {
  c.fillStyle=color;
  c.beginPath();
  for(let i=0;i<8;i++) {
    const size=i%2===0?r:r*.26,angle=tau*i/8;
    c.lineTo(x+size*Math.cos(angle),y+size*1.48*Math.sin(angle));
  }
  c.closePath();
  c.fill();
}

export function drawSanctuary(c,image,time,still,period,rings) {
  const t=still?0:time/1000, night=period==='night';
  const pulse=.5+.5*Math.sin(t*1.83);
  c.save();
  c.translate(656,90-sanctuaryLift);
  c.save();
  c.translate(6,1);
  c.rotate(period==='morning' ? .24 : .45);
  c.scale(period==='morning' ? 1.65 : 1.2,.44);
  radiance(c,10,-4,29,'#140926',night ? .42 : .76);
  c.restore();
  c.save();
  c.scale(1,.42);
  radiance(c,6,-4,36,'#100a1e',.9);
  c.globalCompositeOperation='lighter';
  radiance(c,0,-8,41,'#bc47ff',night ? .72 : .39);
  c.restore();
  c.globalCompositeOperation='screen';
  radiance(c,0,-39,45,'#b240ff',.47+pulse*.18);
  c.globalAlpha=1;
  c.globalCompositeOperation='source-over';
  c.imageSmoothingEnabled=true;
  c.drawImage(image,-30,-76,60,80);

  c.globalCompositeOperation='lighter';
  for(const side of [-1,1]) {
    radiance(c,20*side,-31,12,'#d557ff',.42+pulse*.24);
    radiance(c,16*side,-44,17,'#9731ff',.23+pulse*.12);
    c.strokeStyle='#ffd56c';
    c.globalAlpha=.57;
    c.lineWidth=.77;
    const angle=t*.73+side*Math.PI/2;
    c.beginPath();
    c.ellipse(0,-38,22.55,28.8,0,angle,angle+1.18);
    c.stroke();
    c.globalAlpha=.94;
    star(c,22.55*Math.cos(angle+1.18),-38+28.8*Math.sin(angle+1.18),2.14,'#ffdb94');
  }
  radiance(c,0,-66,10,'#f695ff',.35+pulse*.16);
  for(let i=0;i<15;i++) {
    const q=(t*.26+i*.618)%1;
    const x=(i%2?-1:1)*(17+9*Math.sin(i*22+t*.96));
    c.globalAlpha=.9*Math.sin(q*Math.PI);
    star(c,x,-12-q*54,.75+(i%4)*.32,i%3?'#e8acff':'#ffcd6b');
  }
  for(let i=0;i<3;i++) {
    const [x,y]=sockets[i], lit=i<rings;
    if(lit)radiance(c,x,y,7.5,'#ff9e27',.66+pulse*.21);
    c.globalAlpha=1;
    c.strokeStyle=lit?'#ffc554':'#8151ab';
    c.lineWidth=lit?1.35:.8;
    c.beginPath();
    c.ellipse(x,y,3.97,2.05,0,0,tau);
    c.stroke();
    if(lit)star(c,x,y,1.65,'#fff5bf');
  }
  c.restore();
}
