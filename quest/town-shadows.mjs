import {townShadowFrame} from './town-shadow-frames.mjs?v=town-shadows-v1';

// For characters and small props without a baked mesh projection, derive the
// support from the painted soles/posts rather than the transparent PNG margin.
const light = {
  morning: {dx:-.90,dy:.34,cast:48,contact:66},
  day: {dx:.38,dy:.14,cast:40,contact:66},
  night: {dx:0,dy:0,cast:0,contact:38},
};
const sourceMasks=new WeakMap();
function canvasOf(width,height) {
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  return canvas;
}
function readOpacity(sprite,sx,sy,w,h) {
  const ctx=canvasOf(w,h).getContext('2d');
  ctx.drawImage(sprite,sx,sy,w,h,0,0,w,h);
  const pixels=ctx.getImageData(0,0,w,h).data;
  const alpha=new Uint8Array(w*h);
  for(let i=0;i<alpha.length;i++)alpha[i]=pixels[i*4+3];
  return alpha;
}
function sourceMask(sprite,sx,sy,sw,sh) {
  let frames=sourceMasks.get(sprite);
  if(!frames){frames=new Map();sourceMasks.set(sprite,frames);}
  const key=[sx,sy,sw,sh].join('/');
  if(frames.has(key))return frames.get(key);
  const mask=readOpacity(sprite,sx,sy,sw,sh),bottoms=new Int16Array(sw).fill(-1);
  let bottom=-1;
  for(let y=0;y<sh;y++) {
    for(let x=0;x<sw;x++) {
      const i=y*sw+x;
      if(mask[i]>=128) {bottoms[x]=y;bottom=y;}
    }
  }
  const result={mask,bottoms,bottom,sw,sh};
  frames.set(key,result);
  return result;
}

function projectedMask(source,w,h,kind,sun,flip=false) {
  const {mask,bottoms,bottom,sw,sh}=source;
  const low=kind==='flowers' || kind==='boulder';
  const base=Math.round((bottom+1)*h/sh)-1;
  const depth=low ? Math.ceil(h*.22) : 0;
  const nearFoot=Math.max(2,Math.round(h*(low ? .21 : .085)));
  const left=Math.min(0,Math.floor(sun.dx*h))-1,top=base-Math.max(depth,nearFoot)-2;
  const width=w+Math.ceil(Math.abs(sun.dx)*h)+3,height=h-top+Math.ceil(sun.dy*h)+3;
  const alpha=new Uint8Array(width*height);
  function mark(x,y,opacity) {
    const i=(y-top)*width+(x-left);
    if(opacity>alpha[i])alpha[i]=opacity;
  }
  for(let x=0;x<w;x++) {
    const column=Math.floor(((flip?w-1-x:x)+.5)*sw/w);
    if(bottoms[column]<0)continue;
    const foot=Math.round((bottoms[column]+1)*h/sh)-1;
    const ground=Math.max(base-depth,foot);
    if(sun.cast)for(let y=0;y<=foot;y++) {
      const sourceY=Math.min(sh-1,Math.floor((y+.5)*sh/h));
      if(mask[sourceY*sw+column]<128)continue;
      const elevation=Math.max(0,ground-y)*(low ? .54 : 1);
      const px=x+Math.round(sun.dx*elevation),py=ground+Math.round(sun.dy*elevation);
      // Projected tips are less opaque than the obstruction at ground level.
      mark(px,py,Math.round(sun.cast*(1-.20*elevation/h)));
    }
    if(foot<base-nearFoot)continue;
    // A narrow contact line follows each actual support, preserving the gap
    // between the boots or between the two posts of the noticeboard.
    mark(x,foot,sun.contact);
    mark(x,foot+1,Math.round(sun.contact*.77));
    mark(x,foot+2,Math.round(sun.contact*.27));
  }
  return {alpha,width,height,left,top};
}
function tint(alpha,width,height) {
  const canvas=canvasOf(width,height),ctx=canvas.getContext('2d');
  const pixels=ctx.createImageData(width,height);
  for(let i=0;i<alpha.length;i++) {
    if(!alpha[i])continue;
    const p=i*4;
    pixels.data[p]=46;pixels.data[p+1]=61;pixels.data[p+2]=81;pixels.data[p+3]=alpha[i];
  }
  ctx.putImageData(pixels,0,0);
  return canvas;
}

const atlasOpacity=new WeakMap();
export function makeTownShadowLayer(width,height,period,town,images,spriteNameFor) {
  const sun=light[period] || light.day;
  const floor=new Uint8Array(width*height),atlas=images['town-shadows'];
  let baked=atlas && atlasOpacity.get(atlas);
  if(atlas && !baked) {
    baked=readOpacity(atlas,0,0,atlas.width,atlas.height);atlasOpacity.set(atlas,baked);
  }
  // Multiple objects can occlude the same light only once. Merge coverage at
  // the world pixel before tinting the terrain, including across atlas frames.
  function merge(alpha,stride,sx,sy,sw,sh,left,top,w,h) {
    const xMin=Math.max(0,-left),xMax=Math.min(w,width-left);
    const yMin=Math.max(0,-top),yMax=Math.min(h,height-top);
    for(let y=yMin;y<yMax;y++) {
      const row=(top+y)*width+left;
      const sourceRow=(sy+Math.floor((y+.5)*sh/h))*stride+sx;
      for(let x=xMin;x<xMax;x++) {
        const value=alpha[sourceRow+Math.floor((x+.5)*sw/w)];
        if(value>floor[row+x])floor[row+x]=value;
      }
    }
  }
  for(const item of town) {
    const name=spriteNameFor(item),sprite=images[name];
    if(!sprite)continue;
    const scale=item.scale??1,w=Math.round(sprite.width*scale),h=Math.round(sprite.height*scale);
    const frame=baked && townShadowFrame(name,period || 'day',Boolean(item.flip));
    if(frame) {
      const [sx,sy,sw,sh,dx,dy]=frame;
      // The mesh was mirrored before baking. Keep the world light direction.
      merge(baked,atlas.width,sx,sy,sw,sh,Math.round(item.x+dx*scale),Math.round(item.y+dy*scale),
        Math.round(sw*scale),Math.round(sh*scale));
      continue;
    }
    const source=sourceMask(sprite,0,0,sprite.width,sprite.height);
    const cast=projectedMask(source,w,h,item.kind,sun,item.flip);
    const left=Math.round(item.x)-(item.flip?Math.ceil(w/2):Math.floor(w/2))+cast.left;
    const top=Math.round(item.y)-h+cast.top;
    merge(cast.alpha,cast.width,0,0,cast.width,cast.height,left,top,cast.width,cast.height);
  }
  return tint(floor,width,height);
}

const strides=new WeakMap();
export function drawTownActorShadow(ctx,period,x,y,body,bodyRow,frame,visitor=false) {
  if(!body)return;
  const sun=light[period] || light.day,w=visitor?42:44,h=visitor?46:48;
  const key=[bodyRow,frame,period,w].join('/');
  let frames=strides.get(body);
  if(!frames){frames=new Map();strides.set(body,frames);}
  let tile=frames.get(key);
  if(!tile) {
    const source=sourceMask(body,36*frame,40*bodyRow,36,40);
    const cast=projectedMask(source,w,h,'actor',sun);
    tile={image:tint(cast.alpha,cast.width,cast.height),left:cast.left,top:cast.top};
    frames.set(key,tile);
  }
  ctx.drawImage(tile.image,Math.round(x)-w/2+tile.left,Math.round(y)-h+tile.top);
}
