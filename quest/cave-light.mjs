import {COLS, ROWS, TILE, tileAt} from './game-core.mjs?v=quest-cavern-1';

const WIDTH=COLS*TILE, HEIGHT=ROWS*TILE;
const AZURE='#3ad9ff', FIRE='#ff8c32';

// The atlas is baked by art/cave_source.py. Keep the full walkable centre
// of each tile clear; shadows may extend farther than the solid stone.
function sprite(ctx, image, slot, x, y, size) {
  ctx.drawImage(image,slot%8*96,528+Math.floor(slot/8)*96,96,96,
    x-size/2,y-size*2/3,size,size);
}

function glow(ctx,x,y,radius,color,alpha=1) {
  const light=ctx.createRadialGradient(x,y,0,x,y,radius);
  light.addColorStop(0,color);
  light.addColorStop(.3,color+'7a');
  light.addColorStop(.67,color+'29');
  light.addColorStop(1,color+'00');
  ctx.globalAlpha=alpha;
  ctx.fillStyle=light;
  ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
  ctx.globalAlpha=1;
}

function spark(ctx,x,y,size,color) {
  ctx.fillStyle=color;
  ctx.globalAlpha=.25;
  ctx.fillRect(x-1.5,y-1.5,3,3);
  ctx.globalAlpha=.85;
  ctx.fillRect(x-size/2,y-size/2,size,size);
  ctx.globalAlpha=1;
}

// A single silhouette casts soft shadows onto the entire floor, including
// the sides of one-tile corridors. Upsampling keeps this cheap on mobile.
function shadows(ctx,walls) {
  const mask=document.createElement('canvas');
  mask.width=WIDTH/8;
  mask.height=HEIGHT/8;
  const c=mask.getContext('2d');
  c.fillStyle='#03091a';
  for (const {x,y} of walls) c.fillRect(x/8,y/8,TILE/8,TILE/8);
  for (const [dx,dy,alpha] of [[7,14,.18],[5,9,.32],[2,3,.57]]) {
    ctx.globalAlpha=alpha;
    ctx.drawImage(mask,dx,dy,WIDTH,HEIGHT);
  }
  ctx.globalAlpha=1;
}

function skylight(ctx,random) {
  ctx.save();
  ctx.globalCompositeOperation='screen';
  ctx.transform(1,0,-.47,1,0,0);
  for (const src of [185+random(100),550+random(220)]) {
    const fade=ctx.createLinearGradient(0,0,0,238+random(158));
    fade.addColorStop(0,'#79e4ff0d');
    fade.addColorStop(.6,'#8af7ff04');
    fade.addColorStop(1,'#b9fdff00');
    ctx.fillStyle=fade;
    for (const offset of [-38,-24,-8,28,41]) {
      const left=src+offset, right=left+4+random(23);
      for (const spread of [0,2,5]) {
        ctx.beginPath();
        ctx.moveTo(left-spread,0);
        ctx.lineTo(right+spread,0);
        ctx.lineTo(right+spread+14,HEIGHT);
        ctx.lineTo(left-spread-14,HEIGHT);
        ctx.fill();
      }
    }
    glow(ctx,src,24,201,'#57ccff',.23);
    for (let i=0;i<36;i++) {
      const x=src+random(133)-66, y=random(222);
      spark(ctx,x,y,.5+random(10)/10,'#bdfaffaa');
    }
  }
  ctx.restore();
}

function stairs(ctx,image,point,up) {
  const x=(point.x+.5)*TILE,y=(point.y+.5)*TILE;
  const tint=up ? AZURE : FIRE;
  glow(ctx,x,y,30,'#040817');
  sprite(ctx,image,up?23:24,x,y+4,42);
  ctx.globalCompositeOperation='screen';
  for (const side of [-1,1]) glow(ctx,x+14*side,y-13,15,tint,.73);
  ctx.globalCompositeOperation='source-over';
  // Preserve the chevrons for players who cannot distinguish the lights.
  ctx.save();
  ctx.translate(x,y+(up?-16:16));
  if (!up) ctx.scale(1,-1);
  ctx.beginPath();
  ctx.moveTo(-5,2);ctx.lineTo(0,-2);ctx.lineTo(5,2);
  ctx.lineWidth=5;ctx.strokeStyle='#101225';ctx.stroke();
  ctx.lineWidth=2;ctx.strokeStyle=up?'#bbffff':'#ffdf95';ctx.stroke();
  ctx.restore();
}

export function paintLimestone(ctx,game,image,seed) {
  const walls=[], lamps=[];
  const random=n=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return Math.floor(seed*n/4294967296);
  };
  // Never inspect chest state here. Discovery and opening are sprite changes
  // and must not reveal a coffer or alter the look of the floor.
  const solid=(col,row)=>tileAt(game,col,row)==='wall';
  for (let row=0;row<ROWS;row++) {
    for (let col=0;col<COLS;col++) {
      if (solid(col,row)) walls.push({x:col*TILE,y:row*TILE,col,row});
    }
  }

  ctx.drawImage(image,0,0,768,512,0,0,WIDTH,HEIGHT);
  ctx.fillStyle='#0b274576';
  ctx.fillRect(0,0,WIDTH,HEIGHT);
  shadows(ctx,walls);
  ctx.fillStyle='#101320';
  ctx.beginPath();
  for (const {x,y} of walls) {
    ctx.moveTo(x+32,y+16);
    ctx.arc(x+16,y+16,16,0,Math.PI*2);
  }
  ctx.fill();
  for (const {x,y,col,row} of walls) {
    const above=solid(col,row-1), below=solid(col,row+1);
    const left=solid(col-1,row), right=solid(col+1,row);
    const inside=above && below && left && right;
    const spire=above && random(4)===0;
    const rock=spire ? (!below && random(2) ? 12:8)+random(4) : random(8);
    const size=above ? 52+random(18) : 47+random(11);
    if (right) sprite(ctx,image,random(8),x+32,y+11+random(7),above?53:47);
    sprite(ctx,image,rock,x+13+random(7),y+17+random(5),size);
    if (inside) glow(ctx,x+16,y+16,51,'#040616',.78);
    if (!below || !left || !right) {
      const px=!below?16:!left?1:31,py=!below?32:16;
      sprite(ctx,image,25+random(7),x+px,y+py,16+random(16));
    }
    if (below || !above || rock>=12) continue;
    const px=x+16,py=y+21;
    if (lamps.some(p=>Math.hypot(px-p.x,py-p.y)<119)) continue;
    const warm=lamps.length%2===0;
    lamps.push({x:px,y:py,col,row,tint:warm?FIRE:AZURE,slot:(warm?18:16)+random(2),rank:seed});
  }
  for (const {x,y,slot,tint} of lamps) {
    const warm=tint===FIRE;
    sprite(ctx,image,slot,x,y+6,warm?54:42);
    ctx.globalCompositeOperation='lighter';
    glow(ctx,x,y-10,108,tint,.31);
    glow(ctx,x,y-10,32,tint,.66);
    glow(ctx,x,y+24,57,tint,.2);
    if (warm) glow(ctx,x,y-14,11,'#ffff9f',.96);
    for (let i=0;i<14;i++) {
      spark(ctx,x+random(48)-24,y-random(42),.5+random(8)/10,warm?'#ffce69':'#9effff');
    }
    ctx.globalCompositeOperation='source-over';
  }

  skylight(ctx,random);
  const vignette=ctx.createRadialGradient(WIDTH/2,HEIGHT/2,140,WIDTH/2,HEIGHT/2,480);
  vignette.addColorStop(0,'#03051800');
  vignette.addColorStop(1,'#02041690');
  ctx.fillStyle=vignette;
  ctx.fillRect(0,0,WIDTH,HEIGHT);
  stairs(ctx,image,game.dungeon.up,true);
  stairs(ctx,image,game.dungeon.down,false);
  // Only warm sconces cast firelight on moving sprites and emit embers.
  return lamps.filter(lamp=>lamp.tint===FIRE).map(({col,row,x,rank})=>({
    kind:'sconce',x:col,y:row,cx:x,base:(row+1)*TILE,rank,
  }));
}
