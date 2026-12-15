// A sunlit clearing, drawn once at native pixel resolution.
export function drawGrove(ctx) {
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  let seed = 0x84d269fc;
  const rnd = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
  const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
  const {round, sqrt, cos, sin, PI} = Math;
  function box(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(round(x), round(y), round(w), round(h));
  }
  const dot = (x, y, color) => box(x, y, 1, 1, color);
  function line(x, y, u, v, color, w = 1) {
    const n = Math.ceil(Math.max(Math.abs(u-x), Math.abs(v-y))) || 1;
    for (let i = 0; i <= n; i++) box(x + (u-x)*i/n, y + (v-y)*i/n, w, w, color);
  }
  function oval(x, y, a, b, color) {
    for (let j = -b; j <= b; j++) {
      const r = round(a * sqrt(1 - (j / (b + 0.35)) ** 2));
      box(x-r, y+j, 2*r+1, 1, color);
    }
  }
  function poly(color, ...pts) {
    const heights = pts.filter((_, i) => i%2);
    for (let y = Math.min(...heights); y < Math.max(...heights); y++) {
      const row = [];
      for (let i = 0, j = pts.length-2; i < pts.length; j = i, i += 2) {
        const top = pts[i+1], bottom = pts[j+1];
        if ((top > y) !== (bottom > y)) row.push(round(pts[i] + (y-top)*(pts[j]-pts[i])/(bottom-top)));
      }
      row.sort((a, b) => a-b);
      for (let i = 0; i < row.length; i += 2) box(row[i], y, row[i+1]-row[i], 1, color);
    }
  }
  function wash(gradient, stops) {
    for (const [pos, color] of stops) gradient.addColorStop(pos, color);
    box(0, 0, 240, 200, gradient);
  }

  const haze = ['#559e91','#68b398','#8ac9a0','#b6df9c'];
  const pine = ['#175861','#20756d','#389774','#6eb677'];
  const jade = ['#0b414c','#135b55','#27805e','#59a755'];
  const moss = ['#164a43','#286a49','#599642','#a6c447'];
  const sun = ['#346443','#548d40','#a2bc45','#e7e675'];
  const dusk = ['#081f31','#0a343c','#10514d','#237052'];
  const dark = ['#061627','#082332','#0b3441','#105052'];

  // Foliage grows in tiers of uneven, sunlit leaf clusters.
  function leaves(x, y, radius, colors, light = 1) {
    const h = Math.ceil(radius * .57);
    oval(x, y, radius, h, colors[0]);
    for (let row = 0; row < 3; row++) {
      const count = Math.ceil(radius * 1.25);
      for (let i = 0; i < count; i++) {
        const dx = int(-radius, radius), rise = sqrt(1-(dx/radius)**2);
        const dy = round((.52-.65*row)*h*rise) + int(-1,1);
        const xx = x+dx, yy = y+dy;
        const tint = row === 0 ? 0 : row === 1 ? 1 : rnd() < light*.32 ? 3 : 2;
        box(xx-1, yy, int(2,4), 1, colors[tint]);
        box(xx, yy-1, int(1,2), 1, colors[tint]);
        if (rnd() < .4) dot(xx+2, yy-2, colors[tint]);
      }
    }
  }
  function vine(x, y, length, colors) {
    let u = x;
    for (let j = 0; j < length; j++) {
      if (rnd() < .16) u += int(-1,1);
      dot(u, y+j, colors[1]);
      if (j%4 === 1 && rnd() < .83) {
        const s = j%8 === 1 ? 1 : -1;
        line(u, y+j, u+2*s, y+j+2, colors[2]);
        dot(u+s, y+j+2, colors[1]);
        dot(u+2*s, y+j+1, colors[3]);
      }
    }
  }

  wash(ctx.createRadialGradient(135, 57, 3, 135, 57, 127), [
    [0,'#e2f5bc'],[.37,'#9ee1b1'],[.69,'#54bca1'],[1,'#167b79']
  ]);
  for (let layer = 0; layer < 3; layer++) {
    const color = ['#5fafa668','#34928b80','#20737794'][layer];
    for (let x = -3; x < 240; x += int(10,20) + layer*10) {
      const w = int(2,4)+layer*2, a = int(-8,8), b = int(-5,5), y = int(40,79);
      const base = 106+layer*6+int(-3,3);
      poly(color, x+a,0, x+w+a,0, x+w+b,y, x+w+2,base-7, x+w+9,base,
        x-7,base, x,base-12, x+b,y);
      const d = rnd() < .5 ? -1 : 1;
      poly(color, x+b,y, x+b+d*12,y-14, x+b+d*19,y-32, x+b+d*14,y-12, x+w+b,y+6);
      if (layer < 2 || x < 71 || x > 164) {
        ctx.globalAlpha = .5;
        leaves(x+b+d*15, y-24, int(7,16), haze);
        ctx.globalAlpha = 1;
      }
    }
  }
  wash(ctx.createLinearGradient(0, 30, 0, 118), [[0,'#6cd6b000'],[.7,'#73dac05c'],[1,'#a1efd6']]);
  for (let i = 0; i < 54; i++) {
    const x = int(0,240);
    leaves(x, 109-Math.abs(x-120)*.15+int(-5,4), int(4,13), i < 26 ? haze : pine);
  }

  // The spring behind the steps reflects the far bank and the sky.
  const water = ctx.createLinearGradient(0,107,0,142);
  water.addColorStop(0,'#309888');
  water.addColorStop(.44,'#55c6ad');
  water.addColorStop(1,'#14626b');
  box(0,107,240,40,water);
  for (let i = 0; i < 175; i++) {
    const x = int(0,234), y = int(107,143);
    box(x,y,int(1,9),1,rnd() < .6 ? '#1565674f' : '#a1f2c989');
  }
  for (const side of [-1,1]) {
    const x = side < 0 ? 60 : 179;
    for (let i = 0; i < 5; i++) {
      const px = x+side*i*12, py = 104-i*3;
      box(px-20,py,40,14,'#155660');
      box(px-17,py,35,3,'#489782');
      leaves(px,py-2,int(9,16),jade);
    }
    for (let i = 0; i < 9; i++) {
      const px = x + i - 4;
      box(px,105,1,int(9,14),['#68ccb4','#85dcb8','#3cb7a6'][i%3]);
      box(px,int(105,113),1,int(1,4),'#d0f9ce');
      box(px+int(-3,3),int(117,120),int(2,6),1,'#bcf5c9');
    }
  }

  // Broad trunks, roots and bent boughs framing the clearing.
  function tree(mirror) {
    ctx.save();
    if (mirror) {
      ctx.translate(240,-6);
      ctx.scale(-1,1);
    }
    poly('#10434a', -10,0, 28,0, 40,23, 38,50, 26,80, 28,110, 48,128,
      61,134, 18,132, -10,151);
    poly('#0c343f', 13,45, 4,10, 33,13, 58,28, 78,24, 107,2,
      85,29, 57,36, 35,35, 33,59, 24,47);
    poly('#226251', 15,0, 22,0, 32,24, 48,31, 34,31, 27,46, 19,60, 26,37);
    poly('#36765a', 35,37, 39,34, 35,56, 24,83, 26,110, 45,127, 21,114, 18,82);
    poly('#0a303c', -4,67, 9,53, 6,79, 19,68, 8,91, 15,114, 34,131, 0,146);
    for (const pts of [[23,41,11,74],[14,86,20,110],[24,66,33,42],[30,68,23,86],
        [20,106,31,124],[30,25,56,30],[56,32,75,28]]) line(...pts,'#54844f',2);
    for (let i = 0; i < 54; i++) {
      const y = int(34,110), x = int(1,20);
      line(x,y,x+int(-2,2),y+int(2,8),i%3 ? '#0c3740' : '#2c5b47');
    }
    for (const [x,y,r] of [[16,56,11],[34,48,6],[26,78,5],[18,92,9],[11,119,17],
      [42,31,11],[59,28,7],[72,26,10],[31,112,6]]) leaves(x,y,r,x>30 ? jade : dusk);
    for (const x of [35,44,55,58,70,79]) vine(x,26,int(14,39),x>54 ? jade : dusk);
    ctx.restore();
  }
  tree(false);
  tree(true);
  for (let i = 0; i < 45; i++) {
    const x = int(-4,244);
    leaves(x, 2+Math.abs(x-129)*.21+int(-8,14), int(9,25), i%3 ? jade : pine);
  }
  for (let i = 0; i < 26; i++) {
    const x = int(0,240);
    leaves(x, 3+Math.abs(x-120)*.14+int(-6,7), int(11,24), dusk);
  }
  for (const [x,y,h] of [[9,41,38],[48,21,24],[66,21,36],[85,17,28],[92,12,12],
    [157,19,19],[169,24,30],[184,22,21],[213,23,55],[229,40,38]]) vine(x,y,h,jade);

  const clearingSeed = seed;
  for (const [x,y,r] of [[15,40,9],[29,39,11],[47,34,7],[56,28,6],[83,26,8],
    [105,20,8],[139,22,7],[158,25,8],[170,30,10],[184,34,9],[200,40,10],[228,39,14]]) {
    leaves(x,y,r,jade);
    for (let i = 0; i < 8; i++) {
      const u = x+int(-r,r), v = y+int(2,Math.ceil(.7*r)+4);
      box(u,v,2,1,'#60a458');
      dot(u+1,v-1,'#a8c865');
    }
  }
  for (const x of [38,73,78,149,186,221]) vine(x,27,int(14,38),moss);
  for (const s of [-1,1]) {
    const x = s < 0 ? 60 : 179;
    for (let i = 0; i < 5; i++) {
      const u = x-s*(8+i*4), v = 111+int(-3,3);
      oval(u,v,6,4,'#226662');
      oval(u,v-1,5,3,'#39826f');
      box(u-3,v-3,5,1,'#95c886');
      if (i%2 === 0) leaves(u,v-4,4,pine);
    }
    for (let i = 0; i < 5; i++) {
      const u = x-s*(9+i*2), v = 118+int(-2,2);
      oval(u,v,4,2,'#17505a');
      box(u-3,v-1,6,1,'#478c78');
      box(u-2,v-2,3,1,'#76c88b');
    }
    for (let i = 0; i < 28; i++) dot(x+int(-6,6),int(114,120),'#dcffd0');
    box(x-11,121,14,1,'#aff3c7');
    box(x+1,123,7,1,'#7bdeb3');
    for (let i = 0; i < 6; i++) {
      const u = x+int(-5,8), v = int(124,137);
      box(u,v,6,1,'#26695b');
      box(u+1,v-1,3,1,'#b0c963');
    }
  }
  seed = clearingSeed;

  // Worn shrine masonry. Its inset stones echo the diamonds on the ring.
  function pillar(x,y,height,broken) {
    const top = y-height;
    box(x-10,top,21,height,'#113c48');
    box(x-8,top,15,height,'#54746a');
    box(x-8,top,3,height,'#8da579');
    box(x-4,top,2,height,'#719174');
    box(x+5,top,4,height,'#315762');
    box(x+8,top,1,height,'#4b786f');
    for (let j = top+6; j < y-6; j+=int(7,13)) {
      const dx = int(-8,2);
      box(x+dx,j,int(3,7),1,'#3d635f');
      box(x+dx-1,j+1,int(2,5),1,'#94a47a');
    }
    for (const j of [y-7,y-4,top+6]) {
      const w = j === y-4 ? 14 : 11;
      box(x-w,j,w*2+1,4,'#123e47');
      box(x-w+1,j,w*2-2,2,'#648675');
      box(x-w+1,j,w+4,1,'#b8bd83');
    }
    if (broken) {
      poly('#76977d',x-9,top+4,x+2,top-4,x+7,top-4,x+10,top+5,x+3,top+8,x-10,top+7);
      line(x-9,top+4,x+2,top-4,'#d4d68a',2);
    } else {
      box(x-13,top,27,6,'#103c4c');
      box(x-12,top+1,25,3,'#658679');
      box(x-11,top,18,2,'#bac78c');
      box(x-6,top+12,12,25,'#35555a');
      box(x-5,top+13,10,23,'#75907a');
      box(x-4,top+14,8,21,'#234552');
      const v = top+23;
      poly('#a7b977',x,v-8,x+5,v,x,v+9,x-5,v);
      poly('#194b4d',x,v-6,x+4,v,x,v+7,x-4,v);
      poly('#55f3cc',x,v-4,x+2,v,x,v+5,x-2,v);
      dot(x,v-1,'#fffbba');
      box(x,v+10,1,2,'#ccce80');
    }
    line(x+8,y-30,x+2,y-24,'#183d46');
    line(x+2,y-24,x+4,y-20,'#183d46');
    line(x+4,y-20,x+1,y-18,'#183d46');
    for (const dx of [-9,6,10]) vine(x+dx,top+2,int(9,28),moss);
    leaves(x-7,top,7,moss);
    leaves(x+6,top-2,9,sun);
    leaves(x+10,y-6,8,moss);
  }
  pillar(44,132,50,true);
  pillar(199,134,66,false);
  for (let i = 0; i < 18; i++) {
    const x = i%2 ? int(-5,48) : int(191,244);
    leaves(x,int(112,138),int(5,14),i%3 ? jade : moss);
  }
  box(0,138,240,62,'#134448');
  for (let i = 0; i < 110; i++) {
    const x = int(0,240), y = int(133,172), w = int(5,20);
    box(x,y,w,4,'#103840');
    box(x+1,y,w-2,2,i%3 ? '#23605a' : '#2c7060');
    box(x+3,y,int(2,w-2),1,i%3 ? '#478675' : '#7b995d');
  }
  for (let i = 0; i < 32; i++) {
    const x = i%2 ? int(-2,68) : int(172,242);
    leaves(x,int(137,155),int(5,12),i%4 === 0 ? sun : moss);
  }
  // Raking light in the mist. Deliberately leave a quiet area behind the face.
  for (const [start,width,opacity] of [[136,6,.13],[146,3,.11],[154,22,.18],
    [179,4,.26],[187,12,.24],[204,2,.15],[210,8,.12]]) {
    for (let y = 0; y < 155; y++) {
      ctx.globalAlpha = Math.sin(PI*y/155)*opacity;
      box(start-y*.68,y,width+y*.035,1,'#fff9ac');
    }
  }
  ctx.globalAlpha = 1;
  wash(ctx.createRadialGradient(155,48,1,155,48,74), [[0,'#fff2946b'],[1,'#ffea8200']]);

  function platform() {
    const x = 120, y = 151;
    oval(x,y+9,66,16,'#062d35');
    oval(x,y+8,64,15,'#184348');
    oval(x,y+6,64,15,'#4c7267');
    oval(x,y+5,64,15,'#74907a');
    oval(x,y+4,62,15,'#203e49');
    oval(x,y+5,59,14,'#416764');
    oval(x,y+2,59,14,'#21454c');
    for (let i = 0; i <= 24; i++) {
      const t = i * PI/24;
      const u = round(x+60*cos(t)), v = round(y+14*sin(t));
      box(u,v,1,7,'#173b4a');
      box(u+1,v,1,6,'#70907d');
      if (i%2 === 0) box(u-3,v+3,2,1,'#abc37c');
    }
    oval(x,y+1,60,14,'#132f40');
    oval(x,y,60,14,'#dbc583');
    oval(x,y,59,13,'#91a37e');
    oval(x,y,56,12,'#53766b');
    oval(x,y,52,11,'#1e555c');
    oval(x,y,48,10,'#bbbc85');
    oval(x,y,46,9,'#709487');
    for (let i = 0; i < 105; i++) {
      const t = rnd()*2*PI, r = sqrt(rnd());
      box(x+43*r*cos(t),y+8*r*sin(t),int(1,3),1,i%3 ? '#829d81' : '#5f837f');
    }
    for (let i = 0; i < 24; i++) {
      const t = i * PI/12, a = cos(t), b = sin(t);
      line(x+49*a,y+10*b,x+58*a,y+13*b,'#395f60');
      const u = x+53*cos(t+PI/24), v = y+11.5*sin(t+PI/24);
      box(u,v,2,1,i%2 ? '#e7d588' : '#a3ffcc');
      if (i%3 === 0) {
        line(x+40*a,y+8*b,x+32*cos(t+PI/4),y+6*sin(t+PI/4),'#b8cd87');
        dot(x+40*a,y+8*b,'#fff1ab');
      }
    }
    for (const [a,b,color] of [[36,7,'#b8e3a8'],[29,6,'#b9be85'],[15,3,'#dcdf92']]) {
      for (let i = 0; i < 280; i++) dot(x+a*cos(i*PI/140),y+b*sin(i*PI/140),color);
    }
    for (const s of [-1,1]) {
      const u = x+s*42;
      poly('#33635b',u-8,y,u,y-3,u+8,y,u,y+4);
      poly('#f6da84',u-6,y,u,y-2,u+6,y,u,y+3);
      box(u-2,y,5,1,'#50a692');
      dot(u,y,'#fdffe9');
    }
    for (const off of [-34,0,34]) {
      const u = x+off, v = off ? y+13 : y+16;
      poly('#9c9c60',u-5,v,u,v-2,u+5,v,u,v+5);
      poly('#173c44',u-4,v,u,v-1,u+4,v,u,v+4);
      box(u-1,v,3,2,'#62f5c3');
      dot(u,v,'#efffbf');
    }
  }
  platform();
  for (let i = 0; i < 58; i++) {
    const x = int(0,240), y = int(158,177)+round(14*sin(PI*x/240));
    const lowerEdge = round(172 + 9*sqrt(Math.max(0,1-((x-120)/65)**2)));
    leaves(x,Math.abs(x-120)<65 ? Math.max(y,lowerEdge) : y,int(5,14),i%3 ? jade : dusk);
  }

  function fern(x, y, dx, dy, colors) {
    const n = Math.max(Math.abs(dx), Math.abs(dy)), side = Math.sign(dx);
    for (let j = 0; j <= n; j++) {
      const t = j/n, u = x+dx*t, v = y+dy*(2*t-t*t);
      dot(u,v,colors[2]);
      if (j%3 || j < 3) continue;
      const w = round((1-t)*n*.18+1);
      line(u,v,u+side*w,v-w-1,colors[2],2);
      line(u,v,u+side*w,v+w-1,colors[1],2);
      line(u+side,v-1,u+side*w,v-w-1,colors[3]);
    }
  }
  for (const s of [-1,1]) {
    const x = s === 1 ? 0 : 240;
    for (let i = 0; i < 12; i++) {
      const xx = x+s*int(0,52);
      fern(xx,int(160,185),s*int(-12,32),-int(11,29),i%3 ? dusk : jade);
    }
    for (let i = 0; i < 18; i++) {
      const u = x+s*int(15,58), v = int(150,171);
      line(u,v,u-s*2,v+6,'#419066');
      const c = i%3 ? '#f59765' : '#68dec6';
      box(u-1,v,3,1,c);
      dot(u,v-1,c);
      dot(u,v+1,'#ebd788');
      dot(u,v,'#fff7a2');
    }
  }
  for (let i = 0; i < 44; i++) {
    const x = int(-2,242), y = int(175,196)+round(9*sin(PI*x/240));
    leaves(x,y,int(6,18),dark);
  }
  wash(ctx.createLinearGradient(0,0,0,200), [
    [0,'#041524fa'],[.11,'#051c2cbb'],[.25,'#07233600'],
    [.78,'#061f3300'],[.89,'#06192da3'],[1,'#041221fa']
  ]);
  ctx.restore();
}
