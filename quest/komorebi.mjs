import {COLS,ROWS,TILE} from './game-core.mjs?v=quest-cavern-1';

const width=COLS*TILE, height=ROWS*TILE;

// Summer uses the original filenames and doubles as the fallback for a
// missing seasonal bake. All twelve views share the same depth buffer.
function sceneName(period,season) {
  return season==='summer' ? period : season+'-'+period;
}

export async function loadScenery(initialPeriod,resolveAsset,initialSeason='summer') {
  async function load(file) {
    const image=new Image();
    image.src=resolveAsset(file);
    try { await image.decode();return image; }
    catch { return null; }
  }
  const village={request,view:(period,season)=>village[sceneName(period,season)]};
  const pending=new Map();
  let festiveDepth;
  function request(period,season='summer') {
    if(period==='dusk')return Promise.all([request('day',season),request('night',season)]);
    const key=sceneName(period,season);
    if(!pending.has(key)) {
      const festive=season==='new-year';
      if(festive)festiveDepth??=load('komorebi/new-year/depth.png').then(decodeDepth);
      const name=festive?'new-year/winter-'+period:key;
      const task=load('komorebi/'+name+'.webp').then(async image=>{
        if(festive) {
          // Never display a plate using the other village's occlusion mask.
          village.festiveDepth=await festiveDepth;
          village[key]=village.festiveDepth ? image : null;
          return;
        }
        if(!image && season!=='summer') {
          await request(period);
          image=village[period];
        }
        village[key]=image;
      });
      pending.set(key,task);
    }
    return pending.get(key);
  }
  const details=['hearth','sanctuary','statue-challenge','statue-harvest','statue-dual'];
  const [limestone,depth]=await Promise.all([
    load('cave/limestone.webp'),load('komorebi/depth.png'),
    ...details.map(async name=>{village[name]=await load('komorebi/'+name+'.webp');}),
    ...(initialPeriod ? [initialPeriod] : ['morning','day','night']).map(period=>request(period,initialSeason)),
  ]);
  const result={limestone};
  village.depths=decodeDepth(depth);
  if(village.depths)result.village=village;
  return result;
}

function decodeDepth(depth) {
  if(depth?.width!==width || depth.height!==height)return null;
  const buffer=document.createElement('canvas');
  buffer.width=width;buffer.height=height;
  const c=buffer.getContext('2d');
  c.drawImage(depth,0,0);
  const pixels=c.getImageData(0,0,width,height).data;
  const depths=new Uint16Array(width*height);
  for(let i=0;i<depths.length;i++)depths[i]=pixels[i*4]*2;
  return depths;
}

// Resample once per light change at the actual backing resolution. Keep the
// pixel-art characters nearest-neighbour even on high-density phones.
export function townGround(image,density,overlay,light,buffer) {
  const w=width*density,h=height*density;
  if(!overlay && !light?.warmth && image.width===w && image.height===h)return image;
  const canvas=buffer??document.createElement('canvas');
  if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
  const c=canvas.getContext('2d');
  c.imageSmoothingQuality='high';
  c.drawImage(image,0,0,w,h);
  if(overlay){
    c.globalAlpha=light.blend;
    c.drawImage(overlay,0,0,w,h);
    c.globalAlpha=1;
  }
  if(light?.warmth)paintDusk(c,w,h,light.warmth);
  return canvas;
}

// Low western light warms the riverbank while the far forest keeps cool shadows.
export function paintDusk(c,w,h,warmth) {
  c.save();
  const sky=c.createLinearGradient(0,h*.65,w,0);
  sky.addColorStop(0,'#ff963c');
  sky.addColorStop(.46,'#ec855f');
  sky.addColorStop(1,'#9d6ead');
  c.globalAlpha=warmth*.79;
  c.globalCompositeOperation='soft-light';
  c.fillStyle=sky;c.fillRect(0,0,w,h);
  const sun=c.createRadialGradient(.06*w,.64*h,0,.06*w,.64*h,.57*w);
  sun.addColorStop(0,'#ffb5386b');
  sun.addColorStop(1,'#ed704000');
  c.globalCompositeOperation='screen';
  c.fillStyle=sun;c.fillRect(0,0,w,h);
  c.restore();
}

// Compare only the small rectangle just painted, with no per-frame readback.
// Partially reveal a traveller behind a tree so the player can find them.
export function occlude(c,ground,depths,item) {
  const x=Math.round(item.x),y=Math.round(item.y);
  const left=Math.max(0,x-23),right=Math.min(width,x+33);
  let mask;
  for(let row=Math.max(0,y-49);row<Math.min(height,y+14);row++) {
    const start=row*width;
    let col=left;
    while(col<right) {
      if(depths[start+col]<=y){col++;continue;}
      const first=col++;
      while(col<right && depths[start+col]>y)col++;
      mask??=new Path2D();
      mask.rect(first,row,col-first,1);
    }
  }
  if(!mask)return;
  c.save();
  c.clip(mask);
  c.globalAlpha=item.kind==='hero' ? .57 : .82;
  c.drawImage(ground,0,0,width,height);
  c.restore();
}

export function footShadow(c,x,y,period) {
  c.save();
  c.translate(x,y-3);
  const dawn=period==='morning',night=period==='night';
  c.rotate(dawn ? .21 : .41);
  c.scale(dawn ? 1.52 : 1,.47);
  const cast=c.createRadialGradient(8,0,1,9,0,20);
  cast.addColorStop(0,night?'#070d1d99':'#261a0c91');
  cast.addColorStop(.62,'#1e201c62');
  cast.addColorStop(1,'#16211b00');
  c.fillStyle=cast;
  c.fillRect(-12,-20,42,40);
  c.restore();
  c.save();
  c.translate(x,y-2);c.scale(1,.32);
  const contact=c.createRadialGradient(0,0,2,0,0,15);
  contact.addColorStop(0,'#0c0e0ede');contact.addColorStop(1,'#0c0e0e00');
  c.fillStyle=contact;c.fillRect(-15,-15,30,30);
  c.restore();
}

const ripples=[[12,320],[32,336],[48,340],[57,351],[69,363],[83,372],[95,383],
  [115,395],[126,407],[141,412],[209,420],[211,439],[227,446],[234,458],
  [253,454],[263,472],[276,486],[287,477],[297,493],[313,501]];

export function townAtmosphere(c,time,period,season='summer',plaza) {
  const t=time/1000,night=period==='night';
  c.save();
  c.globalCompositeOperation='lighter';
  c.fillStyle=night?'#72c4ff':period==='dusk'?'#ffd596':'#e5ffff';
  for(let i=0;i<ripples.length*2;i++) {
    const [x,y]=ripples[i%ripples.length];
    const phase=(t*.57+i*.382)%1;
    const pulse=Math.sin(Math.PI*phase)**3;
    c.globalAlpha=pulse*(night ? .42 : .71);
    const px=x+phase*6-3,py=y+Math.cos(i*17)*7;
    c.fillRect(px-pulse*3,py,1+pulse*6,1);
    if(i%3===0 && pulse>.55)c.fillRect(px,py-1.4,1,3.8);
  }
  if(season==='summer') {
    // Sunlit pollen over the hedges, or fireflies after sunset.
    c.fillStyle=night?'#ddff65':'#fff0b3';
    for(let i=0;i<38;i++) {
      const p=(t*.104+i*.618)%1;
      const x=(i*347)%width+Math.sin(t*.7+i)*9;
      const y=(i*211)%height+13-p*29;
      const strength=Math.sin(Math.PI*p)**2;
      c.globalAlpha=strength*.14;
      c.beginPath();c.arc(x,y,2.95,0,Math.PI*2);c.fill();
      c.globalAlpha=strength*.78;
      c.fillRect(x-.8,y-.8,1.6,1.6);
    }
  } else fallingParticles(c,t,period,season);
  // Fountain highlights and embers above the furnace.
  for(let i=0;i<8;i++) {
    const phase=(t*1.26+i/8)%1;
    c.globalAlpha=Math.sin(Math.PI*phase)*.72;
    if(!plaza) {
      c.fillStyle='#b9faff';
      c.fillRect(368+Math.sin(i*11)*phase*15,223+phase**2*23,1.4,2.2);
    }
    c.fillStyle='#ff9d37';
    c.fillRect(213+Math.cos(i*19)*6+phase*3,213-phase*13,1.5,1.5);
  }
  c.restore();
  plaza?.draw(c,time,period);
  c.save();
  for(let i=0;i<5;i++) {
    const p=(time/3600+i/5)%1;
    const x=217+p*17+Math.sin(t+i)*2,y=79-p*45;
    const radius=4+p*9;
    const smoke=c.createRadialGradient(x,y,0,x,y,radius);
    smoke.addColorStop(0,'#f9f1e5');smoke.addColorStop(1,'#faf7ef00');
    c.fillStyle=smoke;c.globalAlpha=.46*(1-p);
    c.fillRect(x-radius,y-radius,2*radius,2*radius);
  }
  c.restore();
}

const particles={
  spring:{
    count:20,
    outline:'M0 2.5 C-3.4 .2 -1.6 -3.7 0 -1.75 C1.6 -3.7 3.4 .2 0 2.5 Z',
    morning:['#fff3e3','#ffb4bd'], day:['#ffebf2','#ffa4c3'], night:['#ffd4e5','#e697be'],
  },
  autumn:{
    count:15,
    outline:'M0 -3.8 L.95 -1.2 2.9 -2.1 2 .1 3.4 .5 .25 1.8 0 3.3 -.25 1.8 -3.4 .5 -2 .1 -2.9 -2.1 -.95 -1.2 Z',
    morning:['#ffda69','#ff7e32'], day:['#ffb62d','#ee5221'], night:['#e6a65a','#d26540'],
  },
  winter:{
    count:58,
    morning:['#fff9e9'], day:['#ffffff'], night:['#c6e6ff'],
  },
};

function fallingParticles(c,t,period,season) {
  const snow=season==='winter',autumn=season==='autumn';
  const particle=particles[season];
  if(!particle)return;
  const colors=particle[period] || particle.day;
  if(!snow)particle.shape??=new Path2D(particle.outline);
  const wind=Math.sin(t*.63)*(snow?4:10);
  c.save();
  c.globalCompositeOperation='source-over';
  for(let i=0;i<particle.count;i++) {
    // Stagger the short arcs across the world. Fade at both ends before looping.
    const p=(t*(.078+(i%5)*.009)+i*.618)%1;
    const swing=t*(.85+i%3*.18)+i*2.4;
    const x=(i*347+48)%width+wind+(p-.5)*(autumn?87:36)+Math.sin(swing)*(snow?4:12);
    const y=(i*211+103)%height+(p-.5)*(snow?140:112)+Math.sin(2*swing)*2;
    const size=.66+(i%4)*.15;
    c.globalAlpha=Math.sin(Math.PI*p)*(period==='night' ? .68 : .84);
    c.fillStyle=colors[i%colors.length];
    if(snow) {
      c.beginPath();c.arc(x,y,size*1.32,0,Math.PI*2);c.fill();
      continue;
    }
    c.save();
    c.translate(x,y);
    c.rotate(i+swing*.67+Math.sin(swing)*.58);
    c.scale(size*Math.cos(swing*1.37),size);
    c.fill(particle.shape);
    c.restore();
  }
  c.restore();
}
