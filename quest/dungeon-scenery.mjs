import {COLS, ROWS, TILE} from './game-core.mjs?v=quest-cavern-1';
import {paintLimestone} from './cave-light.mjs?v=quest-cavern-1';
import {paintForms,withoutForms} from './cave-forms.mjs?v=quest-cavern-1';

const WIDTH = COLS * TILE, HEIGHT = ROWS * TILE;
// The silhouette and lighting are sampled on the same two-pixel grid as the town.
const U = 2, W = WIDTH / U, H = HEIGHT / U, CELL = TILE / U;
const WALL = 1, FACE = 2, FACE_HEIGHT = 10, NEAR_LIP = 4;
const atlasCache = new WeakMap();
const scenery = new WeakMap();

function canvasOf(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  return canvas;
}

function atlasPixels(atlas) {
  let pixels = atlasCache.get(atlas);
  if (!pixels) {
    const ctx = canvasOf(atlas.width, atlas.height).getContext('2d');
    ctx.drawImage(atlas, 0, 0);
    pixels = ctx.getImageData(0, 0, atlas.width, atlas.height).data;
    atlasCache.set(atlas, pixels);
  }
  return pixels;
}

function hash(x, y, seed) {
  let n = Math.imul(x+1, 0x1f123bb5) ^ Math.imul(y+1, 0x5f356495) ^ seed;
  n = Math.imul(n ^ (n >>> 15), 0x27d4eb2d);
  return (n ^ (n >>> 16)) >>> 0;
}

function rockProfile(grid, seed) {
  const surface = new Uint8Array(W * H), faceY = new Uint8Array(W * H);
  const lip = new Uint8Array(W * H);
  // Blend only close to cell boundaries. The centre of a one-tile corridor
  // stays clear even at an inside corner. Irregularities follow world space.
  const clamp = t => Math.max(0, Math.min(1, t));
  const weights = Array.from({length:CELL}, (_,i)=>clamp((i + .5 - CELL * .19) / (CELL * .62)));
  const rock = (x,y) => (grid[y]?.[x] ?? 'wall') === 'wall' ? 1 : 0;
  for (let x = 0; x < W; x++) {
    const gx = Math.floor((x-CELL/2)/CELL), fx = weights[(x+CELL/2)%CELL];
    let start = -1;
    for (let y = 0; y <= H; y++) {
      let solid = false;
      if (y < H) {
        const gy = Math.floor((y-CELL/2)/CELL), fy = weights[(y+CELL/2)%CELL];
        const above = rock(gx,gy)*(1-fx) + rock(gx+1,gy)*fx;
        const below = rock(gx,gy+1)*(1-fx) + rock(gx+1,gy+1)*fx;
        const rough = ((hash(x>>2,y>>2,seed)>>>26)-31)/450;
        const fracture = ((hash(x>>3,y>>3,seed^0x7b12)>>>26)-26)/240;
        solid = above*(1-fy) + below*fy > .5 + rough + fracture;
      }
      if (solid && start < 0) start = y;
      if (solid || start < 0) continue;
      const top = Math.max(0, start-NEAR_LIP);
      // A weathered ledge can lose part of its upper courses. Its toe still
      // meets the original wall boundary; the middle of a passage stays clear.
      const course = hash(x>>3,y>>3,seed^0x81f3)>>>26;
      const height = FACE_HEIGHT-(course<13?4:course<28?2:0);
      const front = y === H ? H : Math.max(top+1, y-height);
      for (let row = top; row < y; row++) {
        const i = row*W+x;
        surface[i] = row < front ? WALL : FACE;
        faceY[i] = Math.max(0,Math.floor((row-front)*FACE_HEIGHT/height));
        if (start && row < start) lip[i] = 1;
      }
      start = -1;
    }
  }
  return {surface, faceY, lip};
}

function wallDecorations(game, profile, seed) {
  const sites = [];
  const {grid,up,down} = game.dungeon;
  const {surface} = profile;
  for (let y = 0; y < ROWS-1; y++) for (let x = 1; x < COLS-1; x++) {
    if (grid[y][x] !== 'wall' || grid[y+1][x] === 'wall') continue;
    const cx = x*CELL + CELL/2;
    let foot = (y+1)*CELL-4;
    while (foot+1 < H && surface[(foot+1)*W+cx] === FACE) foot++;
    if (surface[foot*W+cx] !== FACE) continue;
    const wide = surface[(foot-3)*W+cx-9] === FACE && surface[(foot-3)*W+cx+9] === FACE;
    sites.push({x,y,cx:cx*U,base:(foot+1)*U,wide,rank:hash(x,y,seed)});
  }
  sites.sort((a,b)=>a.rank-b.rank);
  const placed = [];
  const apart = (a,b) => Math.abs(a.x-b.x) + Math.abs(a.y-b.y);
  const available = (s,space) => placed.every(p=>apart(s,p)>=space);
  // Separated wall lights leave whole rooms in their natural darkness.
  const lampLimit = 3+(seed & 1);
  for (const stair of [up,down]) {
    const nearby = sites.filter(s=>available(s,5) && apart(s,stair)<=5);
    nearby.sort((a,b)=>apart(a,stair)-apart(b,stair));
    if (nearby.length) placed.push({...nearby[0],kind:'sconce'});
  }
  for (const s of sites) {
    if (placed.length >= lampLimit) break;
    if (available(s,6)) placed.push({...s,kind:'sconce'});
  }
  const lamps=placed.slice();
  function ruin(site,kind) {
    if (!site.wide && kind==='ivyCanopy') kind='ivyTrail';
    if (!site.wide && kind==='collapse') kind='brokenPier';
    placed.push({...site,kind,flip:(site.rank&1)===1});
  }
  // Put some surviving masonry and ivy at the edge of a torch's light.
  // Place the rest on unused wall sections, including the unlit rooms.
  lamps.forEach((lamp,i)=>{
    const near=sites.filter(s=>s.y===lamp.y && Math.abs(s.x-lamp.x)<=2 && available(s,1));
    near.sort((a,b)=>apart(lamp,a)-apart(lamp,b));
    if(near.length)ruin(near[0],i%2?'collapse':'ivyCanopy');
  });
  const remains=['collapse','ivyCanopy','ivyTrail','brokenPier','ivyCanopy','niche','collapse','roots','relief'];
  let count=0;
  for(const s of sites) {
    if(count>=11)break;
    if(!available(s,2))continue;
    ruin(s,remains[count%remains.length]);count++;
  }
  return placed.sort((a,b)=>a.base-b.base);
}

function firelight(grid, profile, decorations) {
  const heat = new Float32Array(W*H);
  // Trace floor light from just in front of each brazier. Even a narrow bend
  // blocks direct light; the supporting rock receives its own reflected glow.
  for (const s of decorations) {
    if (s.kind !== 'sconce') continue;
    const cx=s.cx/U, base=s.base/U, reach=44;
    for(let y=Math.max(0,base-reach);y<Math.min(H,base+reach);y++) {
      for(let x=Math.max(0,cx-reach);x<Math.min(W,cx+reach);x++) {
        const i=y*W+x, onWall=profile.surface[i]!==0;
        const dx=x-cx, dy=y-base;
        const d=Math.hypot(dx/(onWall?31:reach),(dy+(onWall?9:0))/(onWall?24:reach*.82));
        if(d>=1)continue;
        if(onWall) {
          if(dy>0 || grid[s.y]?.[Math.floor(x/CELL)]!=='wall')continue;
          // A break in the run of mounting rock also breaks the wall glow.
          if(grid[s.y]?.[Math.floor((cx+dx*.5)/CELL)]!=='wall')continue;
        } else {
          if(dy<0)continue;
          let blocked=false;
          const samples=Math.ceil(Math.max(Math.abs(dx),dy)/2);
          for(let j=1;j<samples;j++){
            const rx=Math.round(cx+dx*j/samples), ry=Math.round(base+(dy*j/samples));
            if(profile.surface[ry*W+rx]){blocked=true;break;}
          }
          if(blocked)continue;
        }
        heat[i]=Math.max(heat[i],(1-d)*(1-d*.40));
      }
    }
  }
  return heat;
}

function rockAndFloor(ctx, atlas, profile, seed) {
  const pixels = atlasPixels(atlas);
  const image = ctx.createImageData(WIDTH,HEIGHT), dest = image.data;
  const {surface,faceY} = profile;
  const offsetX = seed & 126, offsetY = (seed>>>10) & 126;
  // Slow changes in ambient light span several tiles of repeating stone.
  const stride=48, latticeWidth=Math.ceil(W/stride)+1;
  function makeLattice(salt) {
    return Float32Array.from({length:latticeWidth*(Math.ceil(H/stride)+1)},
      (_,i)=>(hash(i%latticeWidth,Math.floor(i/latticeWidth),seed^salt)>>>12)/0x100000);
  }
  const light=makeLattice(0x3665), warpX=makeLattice(0x2ccb), warpY=makeLattice(0xb6df);
  function sample(lattice,k,fx,fy) {
    const a=lattice[k]*(1-fx)+lattice[k+1]*fx;
    const b=lattice[k+latticeWidth]*(1-fx)+lattice[k+latticeWidth+1]*fx;
    return a*(1-fy)+b*fy;
  }
  const fade=Array.from({length:stride},(_,i)=>{const t=i/stride;return t*t*(3-2*t);});
  const value = (x,y) => x>=0 && x<W && y>=0 && y<H ? surface[y*W+x] : WALL;
  for (let y=0;y<H;y++) for (let x=0;x<W;x++) {
    const i = y*W+x, material = surface[i];
    const knot=Math.floor(x/stride)+Math.floor(y/stride)*latticeWidth;
    const fx=fade[x%stride],fy=fade[y%stride];
    const ambient=sample(light,knot,fx,fy);
    let tx=x, ty=y;
    if(material===WALL) {
      // Vary the direction and spacing of strata across the whole floor.
      // Round in two-pixel units and wrap the seamless stone sample.
      tx+=Math.round(y*.17+(sample(warpX,knot,fx,fy)-.5)*21);
      ty+=Math.round(-x*.18+(sample(warpY,knot,fx,fy)-.5)*22);
    }
    const sx=((tx*U+offsetX)&127)+(material===WALL?128:0);
    const ny=material===FACE?128+faceY[i]*U:(ty*U+offsetY)&127;
    let gain = 1;
    // Contact darkens the floor below ledges. A cold, narrow rim outlines
    // only the left and rear lips; the front is lit by its painted stone face.
    if (!material) {
      if (value(x,y-1)) gain=.63;
      else if (value(x,y-2)) gain=.73;
      else if (value(x,y-4)) gain=.83;
      else if (value(x,y-7)) gain=.91;
      else if (value(x,y-10)) gain=.96;
      if (value(x-1,y)) gain*=.79;
      else if (value(x-2,y)) gain*=.87;
      else if (value(x-4,y)) gain*=.95;
    } else if (material===WALL) {
      if (!value(x-1,y) || !value(x,y-1)) gain=1.36;
      else if (!value(x-2,y) || !value(x,y-2)) gain=1.14;
      else if (!value(x+1,y)) gain=.61;
      else if (!value(x+2,y)) gain=.73;
      else if (!value(x+3,y)) gain=.84;
    } else if (!value(x-1,y)) gain=1.12;
    gain *= material===WALL ? .76+.37*ambient : .76+.33*ambient;
    for (let dy=0;dy<U;dy++) {
      let src=((ny+dy)*atlas.width+sx)*4, dst=((y*U+dy)*WIDTH+x*U)*4;
      for (let dx=0;dx<U;dx++,src+=4,dst+=4) {
        dest[dst] = pixels[src]*gain;
        dest[dst+1] = pixels[src+1]*gain;
        dest[dst+2] = pixels[src+2]*gain;
        dest[dst+3]=255;
      }
    }
  }
  ctx.putImageData(image,0,0);
}

const ornaments = {
  sconce:[0,160,20,30], niche:[24,160,40,32], roots:[68,160,40,24], relief:[112,160,32,24],
  ivyCanopy:[0,192,64,42], ivyTrail:[64,192,48,48], collapse:[112,192,64,34], brokenPier:[176,192,48,36]
};

// Apply one light field to the stone, stairs, leaves and fallen rocks. Cold
// ambient illuminance is intentionally low. Bright flame pixels are emissive.
function illuminateGround(ctx, heat) {
  const image=ctx.getImageData(0,0,WIDTH,HEIGHT), pixels=image.data;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++) {
    const h=heat[y*W+x];
    const red=.18+1.21*h, green=.22+.77*h, blue=.30+.40*h;
    for(let dy=0;dy<U;dy++){
      let i=((y*U+dy)*WIDTH+x*U)*4;
      for(let dx=0;dx<U;dx++,i+=4) {
        pixels[i]=pixels[i]*red+11*h;
        pixels[i+1]=pixels[i+1]*green+5*h;
        pixels[i+2]=pixels[i+2]*blue;
      }
    }
  }
  ctx.putImageData(image,0,0);
}

export function drawStair(ctx, point, up) {
  const x=point.x*TILE,y=point.y*TILE;
  const box=(color,px,py,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x+px,y+py,w,h);};
  const trim=up?'#8eb5a5':'#c8ad81';
  box('#252e37',2,3,28,26);
  box('#283540',4,1,24,29);
  box('#181f29',5,5,22,22);
  box('#566262',2,5,3,19); box('#777d71',3,4,2,16);
  box('#39434b',27,5,3,22); box('#646d68',26,4,2,18);
  const edges=up?['#bccebc','#a0b7ab','#90a69d','#839890']:['#c1ab8e','#9f9583','#7c7d77','#616970'];
  const steps=up?['#7a8c86','#70827d','#657873','#586a68']:['#827a6d','#6e6e68','#575d61','#404b54'];
  for (let i=0;i<4;i++) {
    const inset=up?6+Math.floor((3-i)/2):5+i;
    box(steps[i],inset,4+i*5,32-inset*2,4);
    box(edges[i],inset,4+i*5,32-inset*2,1);
  }
  box('#4a5155',3,26,26,2); box(trim,4,25,6,1); box(trim,22,25,6,1);
  box('#26323a',10,23,12,7);
  // Keep the direction chevron inside the tile even in a narrow corridor.
  for(let i=0;i<3;i++){
    const py=up?24+i:26-i;
    box(trim,15-i*2,py,2,2); box(trim,15+i*2,py,2,2);
  }
}

function paintPixelCave(ctx, game, atlas, profile, seed) {
  const decorations=wallDecorations(game,profile,seed);
  const heat=firelight(game.dungeon.grid,profile,decorations);
  rockAndFloor(ctx,atlas,profile,seed);
  for(const {kind,cx,base,flip} of decorations) {
    const [sx,sy,w,h]=ornaments[kind];
    ctx.save();ctx.translate(cx,base);
    if(flip)ctx.scale(-1,1);
    ctx.drawImage(atlas,sx,sy,w,h,-Math.floor(w/2),-h,w,h);
    ctx.restore();
  }
  drawStair(ctx,game.dungeon.up,true);
  drawStair(ctx,game.dungeon.down,false);
  illuminateGround(ctx,heat);
  const lamps=decorations.filter(s=>s.kind==='sconce');
  for(const {cx,base} of lamps){
    const [sx,sy,w,h]=ornaments.sconce;
    // Preserve the flame and glowing coals; the iron bracket shares the wall light.
    ctx.drawImage(atlas,sx,sy,w,17,cx-w/2,base-h,w,17);
  }
  return {lamps,heat};
}

export function buildDungeonGround(game, atlas, limestone) {
  // Water, terraces and columns are walls to the walking rules only.
  const {dungeon}=game;game={...game,dungeon:withoutForms(dungeon)};
  const seed=(game.seed ^ Math.imul(game.floor,65737))>>>0;
  const ground=canvasOf(WIDTH,HEIGHT), ctx=ground.getContext('2d',{alpha:false});
  const profile=rockProfile(game.dungeon.grid,seed);
  let lamps,heat;
  if (limestone) {
    lamps=paintLimestone(ctx,game,limestone,seed);
    heat=firelight(game.dungeon.grid,profile,lamps);
    // The skylight and blue crystals keep travellers visible between sconces.
    for(let i=0;i<heat.length;i++)heat[i]=.56+.44*heat[i];
  } else {
    ctx.imageSmoothingEnabled=false;
    ({lamps,heat}=paintPixelCave(ctx,game,atlas,profile,seed));
  }
  if(dungeon.form) {
    paintForms(ctx,dungeon,seed);
    drawStair(ctx,dungeon.up,true);drawStair(ctx,dungeon.down,false);
    // Lamps that the cave painter hung where a form now stands are gone.
    lamps=lamps.filter(({cx,base})=>dungeon.grid[Math.floor((base+6)/TILE)]?.[Math.floor(cx/TILE)]!=='wall');
  }
  // Reapply only the back lip of foreground walls to the toes of an actor
  // walking just behind one. The rest of a narrow corridor stays visible.
  const lip=canvasOf(W,H), lc=lip.getContext('2d');
  const mask=lc.createImageData(W,H);
  for(let i=0;i<profile.lip.length;i++) if(profile.lip[i]) mask.data[i*4+3]=255;
  lc.putImageData(mask,0,0);
  const cover=canvasOf(WIDTH,HEIGHT), cc=cover.getContext('2d');
  cc.imageSmoothingEnabled=false;
  cc.drawImage(lip,0,0,WIDTH,HEIGHT);
  cc.globalCompositeOperation='source-in'; cc.drawImage(ground,0,0);
  scenery.set(ground,{cover,lamps,heat});
  return ground;
}

export function drawCaveEmbers(ctx, ground, time) {
  const scene=scenery.get(ground);
  if (!scene) return;
  for (const s of scene.lamps) {
    const phase=(time+(s.rank%3000))%3350;
    if (phase>1200) continue;
    const rise=Math.floor(phase/150);
    const x=s.cx+(rise<3?0:rise<6?1:2), y=s.base-28-rise;
    ctx.fillStyle=rise<4?'#ffcf85':'#c69268';
    ctx.fillRect(x,y,1,2);
  }
}

const spriteFilters=Array.from({length:17},(_,i)=>{
  const t=i/16;
  return 'brightness('+(.43+.70*t)+') sepia('+(.02+.27*t)+')';
});

export function paintCaveSprite(ctx,ground,x,y,w,h,paint) {
  const scene=scenery.get(ground);
  const sx=Math.max(0,Math.min(W-1,Math.floor(x/U)));
  const sy=Math.max(0,Math.min(H-1,Math.floor((y-3)/U)));
  const level=Math.round(scene.heat[sy*W+sx]*16);
  // Sample the light at the feet. A tall sprite touching a distant wall in
  // screen space still receives the light of its actual place on the floor.
  if('filter' in ctx) {
    ctx.save();ctx.filter=spriteFilters[level];paint(ctx);ctx.restore();
    return;
  }
  // Keep the sprite opaque on Canvas implementations without filter support.
  scene.sprite ??= canvasOf(48,48);
  const layer=scene.sprite.getContext('2d'), left=Math.round(x-w/2), top=Math.round(y-h);
  layer.clearRect(0,0,48,48);layer.save();layer.imageSmoothingEnabled=false;
  layer.translate(-left,-top);paint(layer);
  layer.globalCompositeOperation='source-atop';
  layer.fillStyle='rgba(8,15,25,'+(.58*(1-level/16))+')';layer.fillRect(left,top,w,h);
  layer.restore();ctx.drawImage(scene.sprite,0,0,w,h,left,top,w,h);
}

export function drawCaveForeground(ctx, ground, x, y, width) {
  const scene=scenery.get(ground);
  if (!scene) return;
  const left=Math.max(0,Math.round(x-width/2)), top=Math.max(0,Math.floor(y)-NEAR_LIP*U-4);
  const w=Math.min(width,WIDTH-left), h=Math.min(HEIGHT-top,Math.ceil(y)-top+1);
  if (w>0 && h>0) ctx.drawImage(scene.cover,left,top,w,h,left,top,w,h);
}
