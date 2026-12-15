// One tapered centreline drives the live bend, fittings and the guild miniature.
// The five materials run in acquisition order, from bamboo to Taikobo.
const metal={
  brass:['#52341b','#ae6927','#ffcf65','#fff7be','#a05c22'],
  ice:['#17254a','#4676ae','#b1e6ff','#ffffff','#6885ad'],
  gold:['#542207','#ce690a','#ffcb2d','#ffffc0','#dd8b11']
};
const rods=[
  {shaft:['#372519','#957232','#ddb65a','#ebdd87','#fff3c7','#a68a3e'],grip:'#753e24',thread:'#e3ac5f',trim:metal.brass},
  {shaft:['#221a23','#592415','#a54a24','#e08341','#ffca71','#8c381b'],grip:'#57201c',thread:'#bd6a39',trim:metal.brass},
  {shaft:['#112035','#065555','#009779','#4debaf','#eaffdd','#188374'],grip:'#074749',thread:'#4fc5a9',trim:metal.brass},
  {shaft:['#100d31','#292a79','#284bbd','#45a9ff','#c4fbff','#6633a1'],grip:'#211743',thread:'#8861e0',trim:metal.ice},
  {shaft:['#441512','#ae4b09','#ec8b0f','#ffd246','#fffdd0','#d77916'],grip:'#681423',thread:'#fa3c2f',trim:metal.gold}
];
const {sin,cos,PI}=Math;

// The same small set of engravings is reused for every animation frame.
const shapes=new Map();
function path(g,d,fill,edge,width=1.6){
  let p=shapes.get(d);
  if(!p){p=new Path2D(d);shapes.set(d,p)}
  if(fill){g.fillStyle=fill;g.fill(p)}
  if(edge){g.strokeStyle=edge;g.lineWidth=width;g.stroke(p)}
}
function dot(g,x,y,r,fill,edge,width=1.6){
  g.beginPath();g.arc(x,y,r,0,PI*2);
  if(fill){g.fillStyle=fill;g.fill()}
  if(edge){g.strokeStyle=edge;g.lineWidth=width;g.stroke()}
}
function gradient(g,y1,y2,colors){
  const a=g.createLinearGradient(0,y1,0,y2);
  colors.forEach((color,i)=>a.addColorStop(i/(colors.length-1),color));
  return a;
}
function shine(g,x,y,r,color){
  if(r<.25)return;
  const glow=g.createRadialGradient(x,y,0,x,y,r*2.2);
  glow.addColorStop(0,color);glow.addColorStop(1,'transparent');
  dot(g,x,y,r*2.2,glow);
  g.save();g.translate(x,y);g.scale(r,r);
  path(g,'M0 -1.45 Q.1 -.1 1 0 Q.1 .1 0 1.45 Q-.1 .1 -1 0 Q-.1 -.1 0 -1.45','#fffedf');
  g.restore();
}

// Each collar sits perpendicular to the local tangent, even on a hard strike.
function collar(g,i,large){
  const {trim,grip}=rods[i];
  const width=large?21:i===0?7:13;
  const rim=gradient(g,-12,12,trim);
  g.fillStyle=trim[0];g.fillRect(-width/2-1,-12,width+2,24);
  g.fillStyle=rim;g.fillRect(-width/2,-11,width,22);
  if(i===0){
    g.fillStyle='#543a1d';g.fillRect(-2,-11,2.5,22);
    return;
  }
  g.fillStyle=grip;g.fillRect(-width/2+2,-10,width-4,20);
  g.fillStyle=rim;g.fillRect(-1,-10,2,20);
  if(i>=2)path(g,'M-6 1 L0 -6 L6 1 L0 8Z',rim,'#2a2033',1.1);
}
function crest(g,i){
  if(i===0){
    // A fresh pair of bamboo leaves, tied with red cord.
    path(g,'M-2 8 Q-13 29 -32 27 Q-18 12 -2 8M-5 10 Q-24 22 -39 13 Q-20 10 -5 10','#91bd42','#293d1e',2);
    path(g,'M-6 11 L-24 24 M-4 11 L-28 15',null,'#e8f49c',1.2);
    path(g,'M-7 -10 L-3 11 M-3 -10 L1 11 M1 -10 L4 11',null,'#bc4222',3);
    return;
  }
  if(i===1){
    // Burnished, open-spoke brass reel.
    const bronze=gradient(g,-14,14,metal.brass);
    path(g,'M-14 8 L-9 20 L8 20 L15 8Z',bronze,'#321817',2);
    dot(g,0,20,15,'#412521','#241d20',3);
    dot(g,0,20,13,gradient(g,7,33,metal.brass));
    dot(g,0,20,10,'#593427');
    for(let n=0;n<6;n++)dot(g,7*cos(n*PI/3),20+7*sin(n*PI/3),2,'#151c2a','#bb743f',1);
    path(g,'M0 20 L-10 26',null,'#ffc360',4);
    dot(g,-11,26,3.6,'#9b4328','#432125');
    dot(g,0,20,4,'#ffe88e','#653e1f');
    return;
  }
  if(i===2){
    const bronze=gradient(g,-14,14,metal.brass);
    const jade=gradient(g,-13,16,['#2c806d','#afffc9','#11d7a1','#036356']);
    for(const sign of [-1,1]){
      g.save();g.scale(1,sign);
      path(g,'M22 2 Q-13 3 -34 26 Q-9 27 22 2',bronze,'#1a3329',2);
      path(g,'M10 5 Q-13 9 -28 24 Q-11 22 10 5',jade);
      path(g,'M-12 12 Q-8 24 5 19 Q21 13 26 19',null,'#463419',4);
      path(g,'M-12 12 Q-8 24 5 19 Q21 13 26 19',null,'#ffe99b',2);
      g.restore();
    }
    path(g,'M-27 0 L-4 -13 L24 0 L-4 13 Z',bronze,'#382620',2);
    path(g,'M-19 0 L-4 -9 L15 0 L-4 9 Z',jade,'#126756',1.4);
    path(g,'M-12 2 L-4 7 L7 2 L-4 4 Z','#ceffec');
    shine(g,-7,5,3.3,'#9bfcd1e0');
    return;
  }
  if(i===3){
    // Overlapping sapphire fins with an opalescent spine.
    const crystal=gradient(g,-10,26,['#482196','#4b52ec','#1abfff','#dbffff']);
    for(const sign of [-1,1]){
      g.save();g.scale(1,sign);
      path(g,'M-12 3 L-44 14 L-24 15 L-38 32 L-1 16 L-5 24 L27 0Z',crystal,'#180d45',3);
      path(g,'M19 3 L-3 19 L1 13 L-33 28 L-12 12 L-35 13',null,'#a5faff',2);
      path(g,'M-25 23 L-4 9 L-3 13Z M-14 8 L-31 13 L-8 12Z','#202053');
      g.restore();
    }
    path(g,'M-27 0 L-2 -12 L34 0 L-2 12 Z',gradient(g,-12,12,metal.ice),'#112253',2);
    path(g,'M-22 0 L-2 -8 L21 0 L-2 8 Z','#3c1fa1');
    path(g,'M-10 0 L-2 -6 L7 0 L-2 6 Z','#80ffff');
    shine(g,-1,0,4.2,'#8cfff3ee');
    return;
  }

  // Gilt dragon, with branching antlers, scarlet mane, whiskers and a jade eye.
  const ochre='#531c0a',gold=gradient(g,-14,14,metal.gold);
  path(g,'M6 8 Q-8 28 -37 26 L-24 18 L-47 16 L-25 7 L-46 -3 L-19 -6 L-28 -17 Q1 -11 6 8Z','#bb2117',ochre,3);
  path(g,'M-32 23 L-8 10 L-35 14 L-12 4 L-35 0',null,'#ff8432',2.8);
  const horns='M3 10 Q-28 32 -46 24 M-27 24 L-38 32 M4 14 Q-8 38 -31 33 M-12 28 L-21 40';
  path(g,horns,null,ochre,5);
  path(g,horns,null,'#ffe878',2.6);
  path(g,'M-11 -2 L6 -18 L29 -11 L32 -6 L11 -8 L17 -4 L35 -4 L40 4 L32 9 L22 6 L10 14 L-3 16 L-26 13 L-14 6 L-32 4 Z',gold,ochre,2.6);
  path(g,'M-21 2 L-5 3 L-16 10 L9 10 L-7 -3Z','#c66a0c');
  path(g,'M-5 7 L15 9 Q15 -6 -5 7Z','#6affdc',ochre,2.4);
  dot(g,10,6,1.8,'#2e1808');
  path(g,'M-8 5 L9 11 L21 10 L8 17Z','#fff9a6',ochre,1.3);
  path(g,'M23 -3 L27 -10 L29 -3 M10 -4 L13 -11 L16 -4','#fffdeb',ochre,1);
  dot(g,32,3,2.3,ochre);
  const curl='M23 0 Q12 -28 -17 -15 Q-31 -8 -39 -17 M26 3 Q21 22 4 23 Q-6 22 -1 17';
  path(g,curl,null,ochre,4.3);path(g,curl,null,'#ffe999',2.2);
  dot(g,48,2,6,'#27e5bc',ochre,1.8);
  shine(g,50,4,3.7,'#a5fff0f5');
}

function drawShaft(g,index,sx,sy,cx,cy,tx,ty,t,preview=false){
  if(!Number.isInteger(index)||!rods[index])index=0;
  const {shaft,trim,grip,thread}=rods[index];
  const point=u=>{
    const v=1-u,dx=(cx-sx)*v+(tx-cx)*u,dy=(cy-sy)*v+(ty-cy)*u;
    const radius=preview?6*v**1.1+1.1:12*v**1.47+1.65;
    const normal=radius/Math.max(.001,Math.hypot(dx,dy));
    return {x:v*v*sx+2*u*v*cx+u*u*tx,y:v*v*sy+2*u*v*cy+u*u*ty,nx:-dy*normal,ny:dx*normal};
  };
  const points=Array.from({length:33},(_,n)=>point(n/32));
  // Follow the full curve for the shadow, reflective material and sunlit rim.
  function band(a,b,color){
    g.beginPath();
    for(const p of points)g.lineTo(p.x+p.nx*a,p.y+p.ny*a);
    for(let j=points.length-1;j>=0;j--){
      const p=points[j];g.lineTo(p.x+p.nx*b,p.y+p.ny*b);
    }
    g.fillStyle=color;g.fill();
  }
  band(-1.17,1.17,shaft[0]);band(-1,1,shaft[1]);band(-.56,.95,shaft[2]);
  band(.09,.83,shaft[3]);band(.41,.64,shaft[4]);band(.84,.97,shaft[5]);
  if(index===1)band(-.22,-.12,'#682814');
  function at(u,paint){
    const p=point(u);
    g.save();g.transform(p.ny/10,-p.nx/10,p.nx/10,p.ny/10,p.x,p.y);
    paint();g.restore();
  }
  if(index>2){
    const count=preview?12:20;
    for(let j=0;j<count;j++){
      const u=.27+.47*(1-(1-j/count)**1.45);
      at(u,()=>{
        path(g,'M-7 -9 L1 -7 Q8 0 1 7 L-7 9 L-2 5 Q1 0 -7 -9',index===3?'#251576c4':'#be3508bd');
        path(g,'M1 -7 Q11 0 1 7',null,index===3?'#8defff':'#fff790',1.5);
      });
    }
  }
  const start=preview?.253:.202;
  for(const u of [start,.414,.614,.79,.96])at(u,()=>collar(g,index,u===start));
  const end=point(start-.018),len=Math.hypot(end.x-sx,end.y-sy),r=preview?8.8:16.5;
  g.save();g.translate(sx,sy);g.rotate(Math.atan2(end.y-sy,end.x-sx));
  g.fillStyle='#161422';g.fillRect(-2,-r-1,len+3,r*2+2);
  g.fillStyle=gradient(g,-r,r,['#1f1922',grip,grip,thread,grip]);g.fillRect(0,-r,len,r*2);
  g.beginPath();
  for(let j=r*.45;j<len-r*.3;j+=r*.8){
    g.moveTo(j-r*.4,-r*.9);g.lineTo(j+r*.4,r*.9);
    if(index>0){g.moveTo(j+r*.4,-r*.9);g.lineTo(j-r*.4,r*.9)}
  }
  g.lineWidth=r*.25;g.strokeStyle='#190d2075';g.stroke();
  g.lineWidth=r*.17;g.strokeStyle=thread;g.stroke();
  g.lineWidth=r*.058;g.strokeStyle=index===4?'#ffcf46':'#ffffbd88';g.stroke();
  g.fillStyle=gradient(g,-r,r,trim);
  for(const left of [0,len-r*.47]){
    g.fillRect(left,-r*1.09,r*.47,2.18*r);
    g.fillRect(left+(left?-1:1)*r*.65,-r,r*.12,r*2);
  }
  g.restore();
  at(start,()=>{
    if(index===4&&preview)g.scale(1,-1);
    crest(g,index);
  });

  const tip=preview?2.7:4.4;
  dot(g,tx,ty,tip,null,shaft[0],tip*.93);
  dot(g,tx,ty,tip,null,trim[2],tip*.53);
  if(index>=3){
    const glow=index===4?'#ffb02adb':'#40ffffde';
    shine(g,tx,ty,tip*1.35,glow);
    if(index===4)for(let j=0;j<9;j++){
      const a=(j*.615+t*.36)%1,p=point(.24+(j*.29)%.74);
      const size=sin(a*PI)*(preview?2.4:4.4);
      shine(g,p.x+(preview?5:14)*sin(j*4+a*3),p.y+(preview?14:34)*(.45-a),size,glow);
    }
  }
}

export function drawRiverRod(g,index,tx,ty,bend,t){
  const sx=833,sy=640,cx=sx+(tx-sx)*.44,cy=sy+(ty-sy)*.65-27-bend;
  g.save();g.lineCap=g.lineJoin='round';
  drawShaft(g,index,sx,sy,cx,cy,tx,ty,t);
  g.restore();
}

function prepare(canvas,width,height){
  if(!canvas?.getContext||typeof Path2D!=='function')return;
  const dpr=Math.min(2,Math.max(1,globalThis.devicePixelRatio||1));
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  const g=canvas.getContext('2d');
  if(!g)return;
  g.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
  g.lineCap=g.lineJoin='round';
  return g;
}
export function drawRodPreview(canvas,index){
  const g=prepare(canvas,240,64);
  if(g)drawShaft(g,index,10,44,125,16,229,14,1,true);
}

export const baitColors=Object.freeze({giant:'#ff7d27',rare:'#d16eff',gold:'#ffbf26',dragon:'#26efff'});
export function drawBaitIcon(canvas,key){
  const g=prepare(canvas,64,64);
  if(!g||!Object.hasOwn(baitColors,key))return;
  const color=baitColors[key],ink='#10192e';
  const metalHook=gradient(g,4,58,['#e2f6f8','#88a2bc','#edffff','#8599bc']);
  const hook='M28 10 Q17 27 18 43 C19 63 49 62 50 42 L46 46';
  path(g,hook,null,ink,6);path(g,hook,null,metalHook,3);
  dot(g,29,8,4,null,metalHook,2.5);
  if(key==='giant'){
    const copper=gradient(g,15,44,['#ffec79','#ff712e','#bb231d','#ffb935']);
    path(g,'M36 16 L21 9 L18 23 L7 25 L18 33 L15 47 L35 33Z',copper,ink,2.5);
    path(g,'M8 43 Q12 13 37 13 Q55 14 57 30 L46 31 L52 34 Q45 43 20 37 L11 45Z',copper,ink,2.5);
    path(g,'M13 39 Q30 25 47 36 Q39 41 19 37Z','#ffda78');
    path(g,'M28 16 L32 24 M21 20 L25 28 M16 25 L20 30',null,'#982723',3);
    dot(g,43,23,5.5,'#fffda8',ink,2);dot(g,45,23,3.8,ink);dot(g,46,21,1.2,'#fff');
  }else if(key==='rare'){
    const violet=gradient(g,10,42,['#fcefff','#eb93ff','#7836cd','#322870']);
    path(g,'M30 30 Q6 34 5 12 Q7 7 19 12 Q38 15 30 30 M32 29 Q31 6 55 7 Q59 23 32 29',violet,ink,2.5);
    path(g,'M29 29 Q21 16 11 14 M35 25 Q41 16 51 11',null,'#f6c5ff',2);
    path(g,'M32 23 Q27 45 6 45 Q9 21 32 23 M30 24 Q61 15 58 36 Q45 46 30 24',violet,ink,2.5);
    dot(g,17,34,4,'#bdffff','#6934b4',2);
    dot(g,48,31,4,'#bdffff','#6934b4',2);
    path(g,'M27 13 L38 21 L29 46 L21 23Z',gradient(g,14,45,metal.gold),ink,2);
    dot(g,29,24,5,'#891692','#ffed91',2);
    shine(g,30,22,4,color);
  }else if(key==='gold'){
    for(const [x,y] of [[38,20],[46,31],[23,19],[14,33],[33,37],[28,28]]){
      const pearl=g.createRadialGradient(x-3,y-4,1,x,y,11);
      pearl.addColorStop(0,'#fffec4');pearl.addColorStop(.5,'#ffcc22');pearl.addColorStop(1,'#c4480b');
      dot(g,x,y,11,pearl,'#713516',2);
      dot(g,x-3,y-4,2,'#fff');
    }
    shine(g,50,13,6,color);shine(g,13,22,4,color);
  }else{
    const tide=gradient(g,10,44,['#dbffff','#20f3ff','#1684ed','#302578']);
    path(g,'M54 20 Q54 4 42 7 L35 15 L30 7 L29 15 L19 10 L20 20 Q2 31 14 43 Q30 58 41 40 L45 31 L33 34 Q21 42 22 32 Q22 24 38 29 L48 31 L43 26 L57 27Z',tide,ink,2.5);
    path(g,'M27 42 Q15 41 16 32 Q16 22 32 18 M37 18 L27 8 L34 10 L37 5 L40 15 M40 26 Q48 36 56 31',null,'#ffe381',2.5);
    path(g,'M32 29 Q29 41 50 41 L39 44 L39 52 L28 47',tide,ink,2);
    path(g,'M32 18 L46 17 Q47 27 32 18Z','#fff279',ink,1.6);
    dot(g,51,21,1.7,ink);shine(g,15,28,4,color);
  }
}
