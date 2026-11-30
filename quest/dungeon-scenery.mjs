import {COLS, ROWS, TILE} from './game-core.mjs?v=cavern-v1';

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
        const rough = ((hash(x>>2,y>>2,seed)>>>26)-31)/590;
        solid = above*(1-fy) + below*fy > .5 + rough;
      }
      if (solid && start < 0) start = y;
      if (solid || start < 0) continue;
      const top = Math.max(0, start-NEAR_LIP);
      const front = y === H ? H : Math.max(top+1, y-FACE_HEIGHT);
      for (let row = top; row < y; row++) {
        const i = row*W+x;
        surface[i] = row < front ? WALL : FACE;
        faceY[i] = Math.max(0,row-front);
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
  // One light near each staircase, then small separate pools across the map.
  for (const stair of [up,down]) {
    const nearby = sites.filter(s=>available(s,4) && apart(s,stair)<=5);
    nearby.sort((a,b)=>apart(a,stair)-apart(b,stair));
    if (nearby.length) placed.push({...nearby[0],kind:'sconce'});
  }
  for (const s of sites) {
    if (placed.length >= 5) break;
    if (available(s,5)) placed.push({...s,kind:'sconce'});
  }
  const frames = ['niche','roots','relief'];
  let count = 0;
  for (const s of sites) {
    if (count >= 5) break;
    if (s.wide && available(s,3)) placed.push({...s,kind:frames[count++%frames.length]});
  }
  return placed;
}

function firelight(grid, profile, decorations) {
  const heat = new Float32Array(W*H);
  // Trace a ray from the flame to the receiver. Solid intervening rock blocks
  // spill into nearby passages; the mounting wall catches a local halo.
  for (const s of decorations) {
    if (s.kind !== 'sconce') continue;
    const cx = s.cx/U, base = s.base/U, reach = 44;
    for (let y = Math.max(0,base-reach); y < Math.min(H,base+reach); y++) {
      for (let x = Math.max(0,cx-reach); x < Math.min(W,cx+reach); x++) {
        const i = y*W+x, onWall = profile.surface[i] !== 0;
        const dy = y-base, dx = x-cx;
        const distance = Math.hypot(dx/(onWall?20:reach), (dy+(onWall?10:1))/(onWall?18:reach*.74));
        if (distance >= 1 || (!onWall && dy < -1)) continue;
        if (onWall && (Math.abs(dx)>17 || dy>0 || grid[s.y]?.[Math.floor(x/CELL)] !== 'wall')) continue;
        let occluded = false;
        if (!onWall) {
          for (let t = .2; t < 1; t += .19) {
            const rx = Math.round(cx+dx*t), ry = Math.min(H-1,Math.round(base+1+(dy-1)*t));
            if (profile.surface[ry*W+rx] !== 0) {occluded = true; break;}
          }
        }
        if (!occluded) heat[i] = Math.max(heat[i], (1-distance)*(1-distance*.77));
      }
    }
  }
  return heat;
}

function rockAndFloor(ctx, atlas, profile, heat, seed) {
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
    const warm=heat[i];
    for (let dy=0;dy<U;dy++) {
      let src=((ny+dy)*atlas.width+sx)*4, dst=((y*U+dy)*WIDTH+x*U)*4;
      for (let dx=0;dx<U;dx++,src+=4,dst+=4) {
        dest[dst] = pixels[src]*gain + warm*119;
        dest[dst+1] = pixels[src+1]*gain + warm*62;
        dest[dst+2] = pixels[src+2]*gain + warm*13;
        dest[dst+3]=255;
      }
    }
  }
  ctx.putImageData(image,0,0);
}

const ornaments = {
  sconce:[0,160,20,30], niche:[24,160,40,32], roots:[68,160,40,24], relief:[112,160,32,24]
};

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

export function buildDungeonGround(game, atlas) {
  const seed=(game.seed ^ Math.imul(game.floor,65737))>>>0;
  const ground=canvasOf(WIDTH,HEIGHT), ctx=ground.getContext('2d',{alpha:false});
  ctx.imageSmoothingEnabled=false;
  const profile=rockProfile(game.dungeon.grid,seed);
  const decorations=wallDecorations(game,profile,seed);
  rockAndFloor(ctx,atlas,profile,firelight(game.dungeon.grid,profile,decorations),seed);
  for(const {kind,cx,base} of decorations) {
    const [sx,sy,w,h]=ornaments[kind];
    ctx.drawImage(atlas,sx,sy,w,h,cx-Math.floor(w/2),base-h,w,h);
  }
  drawStair(ctx,game.dungeon.up,true);
  drawStair(ctx,game.dungeon.down,false);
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
  scenery.set(ground,{cover,lamps:decorations.filter(s=>s.kind==='sconce')});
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

export function drawCaveForeground(ctx, ground, x, y, width) {
  const scene=scenery.get(ground);
  if (!scene) return;
  const left=Math.max(0,Math.round(x-width/2)), top=Math.max(0,Math.floor(y)-NEAR_LIP*U-4);
  const w=Math.min(width,WIDTH-left), h=Math.min(HEIGHT-top,Math.ceil(y)-top+1);
  if (w>0 && h>0) ctx.drawImage(scene.cover,left,top,w,h,left,top,w,h);
}
