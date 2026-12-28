// Flat picture of everything a floor plan puts in place of rock: a chasm and
// its river, lake water, terraces, bridges, columns and great dripstones.
// The cave is painted first as if plain floor lay there.
import {COLS,ROWS,TILE,GAP,bareTiles} from './floor-plans.mjs?v=quest-cavern-1';

const U=2,W=COLS*TILE/U,H=ROWS*TILE/U,CELL=TILE/U;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
function hash(x,y,seed) {
  let n=Math.imul(x+1,0x1f123bb5)^Math.imul(y+1,0x5f356495)^seed;
  n=Math.imul(n^(n>>>15),0x27d4eb2d);return (n^(n>>>16))>>>0;
}
// The dungeon as the cave painter should see it: rock only where rock is.
export function withoutForms(dungeon) {
  if(!dungeon.form)return dungeon;
  const bare=bareTiles(dungeon);
  return {...dungeon,grid:dungeon.grid.map((row,y)=>row.map((tile,x)=>tile==='wall'&&bare[y][x]?'floor':tile))};
}
// Blend a value of each tile into the next one near their common edge.
const weights=Array.from({length:CELL},(_,i)=>clamp((i+.5-CELL*.19)/(CELL*.62),0,1));
function blend(value) {
  const out=new Float32Array(W*H),at=(x,y)=>x<0||y<0||x>=COLS||y>=ROWS?0:value(x,y);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++) {
    const gx=Math.floor((x-CELL/2)/CELL),gy=Math.floor((y-CELL/2)/CELL),fx=weights[(x+CELL/2)%CELL],fy=weights[(y+CELL/2)%CELL];
    out[y*W+x]=(at(gx,gy)*(1-fx)+at(gx+1,gy)*fx)*(1-fy)+(at(gx,gy+1)*(1-fx)+at(gx+1,gy+1)*fx)*fy;
  }
  return out;
}
function repaint(ctx,colour) {
  const image=ctx.getImageData(0,0,W*U,H*U),dest=image.data,now=[0,0,0];
  for(let y=0;y<H;y++)for(let x=0;x<W;x++) {
    const first=(y*U*W*U+x*U)*4;now[0]=dest[first];now[1]=dest[first+1];now[2]=dest[first+2];
    const next=colour(x,y,now);if(!next)continue;
    // Keep the grain of the painted floor wherever its light only changes.
    for(let dy=0;dy<U;dy++)for(let dx=0;dx<U;dx++) {
      const i=((y*U+dy)*W*U+x*U+dx)*4;
      if(next.length===4){dest[i]*=next[0];dest[i+1]*=next[1];dest[i+2]*=next[2];}
      else {dest[i]=next[0];dest[i+1]=next[1];dest[i+2]=next[2];}
    }
  }
  ctx.putImageData(image,0,0);
}

function paintPaving(ctx,dungeon) {
  const bare=bareTiles(dungeon),rock=blend((x,y)=>bare[y][x]?0:1);
  repaint(ctx,(x,y,[r,g,b])=>{
    const wall=rock[y*W+x]>.5,tall=wall?5:8,wide=wall?9:12,row=Math.floor(y/tall),shift=row%2*Math.floor(wide/2)+(hash(row,0,7)>>>30);
    const joint=y%tall===0||(x+shift)%wide===0,lit=!joint&&(y%tall===1||(x+shift)%wide===1);
    const tone=1+((hash(Math.floor((x+shift)/wide),row,3)>>>28)-7)/60,k=wall?(joint?.62:lit?1.16:1):(joint?.60:lit?1.14:1),mean=(r+g+b)/3;
    // Lamps and crystals keep their colour.
    if(Math.max(r,g,b)-Math.min(r,g,b)>70)return null;
    // Worked stone is greyer and paler than the living rock.
    return [r,g,b].map((v,i)=>clamp((v*.45+mean*.55+(wall?4:14)*[1,.97,.88][i])*k*tone,0,255));
  });
}

function paintGap(ctx,mask,seed,water) {
  const over=blend((x,y)=>mask[y][x]?1:0),pit=(x,y)=>over[y*W+x]>.5+((hash(x>>2,y>>2,seed)>>>26)-31)/330;
  const depth=new Uint8Array(W);
  repaint(ctx,(x,y)=>{
    if(!pit(x,y)){depth[x]=0;return null;}
    const d=depth[x]=Math.min(255,depth[x]+1),grain=(hash(x>>1,y>>2,seed^0x51)>>>28)/15,wave=(hash((x+(y&3)*3)>>3,y>>1,seed^0x77)>>>27)/31;
    if(water) {
      // A dark lip, a pale shallow rim and slow bands of light.
      if(d<3)return [34+10*grain,46+12*grain,54+12*grain];
      const shallow=over[y*W+x]<.86?1:0;
      return wave>.88?[92,176,190]:shallow?[34+14*wave,104+22*wave,118+22*wave]:[14+6*wave,66+24*wave,92+28*wave];
    }
    // The far wall falls into shadow; the river glows at the bottom.
    if(d<14){const shade=Math.max(.18,1-d/15);return [88*shade+14*grain,88*shade+18*grain,92*shade+24*grain];}
    return wave>.86?[58,150,170]:[12,58+22*wave,82+26*wave];
  });
}
function paintBridges(ctx,bridges,seed) {
  for(const {x,y,length,axis,stones} of bridges) {
    const along=axis==='x';
    if(stones) {
      for(let i=0;i<length;i++) {
        const left=(x+(along?i:0))*TILE,top=(y+(along?0:i))*TILE,n=hash(left,top,seed)>>>30;
        ctx.fillStyle='#142c38';ctx.fillRect(left+4,top+10,25,17);ctx.fillStyle='#565c5e';ctx.fillRect(left+4,top+7+n%2*2,24,16);ctx.fillRect(left+8,top+5,16,20);
        ctx.fillStyle='#868a83';ctx.fillRect(left+8,top+7,14,2);ctx.fillRect(left+6,top+9,18,8);ctx.fillStyle='#6f756f';ctx.fillRect(left+10+n*2,top+13,8,4);
      }
      continue;
    }
    const size=length*TILE+16,left=x*TILE-(along?8:0),top=y*TILE-(along?0:8);
    for(let n=0;n<size;n+=6) {
      ctx.fillStyle=(n/6)%3?'#8a6440':'#76543a';
      if(along)ctx.fillRect(left+n,top+7,5,20);else ctx.fillRect(left+5,top+n,22,5);
    }
    ctx.fillStyle='#c5a878';
    if(along){ctx.fillRect(left,top+5,size,2);ctx.fillRect(left,top+27,size,2);}
    else {ctx.fillRect(left+3,top,2,size);ctx.fillRect(left+27,top,2,size);}
  }
}

function paintTerraces(ctx,{tiers,ramps},seed) {
  // The slope tile belongs to the lower side, so each edge runs along its rim
  // and the rock face fits into it.
  const level=new Uint8Array(W*H),FACE=11;
  for(const tier of [0,1]) {
    const low=blend((x,y)=>tiers[y][x]>tier?1:0);
    for(let i=0;i<level.length;i++)if(low[i]>.5+((hash((i%W)>>2,Math.floor(i/W)>>2,seed^tier)>>>26)-31)/330)level[i]=tier+1;
  }
  repaint(ctx,(x,y)=>{
    const here=level[y*W+x];let up=0,down=0,side=0;
    for(let k=1;k<=FACE&&!up;k++)if(y-k>=0&&level[(y-k)*W+x]<here)up=k;
    for(let k=1;k<=6&&!down;k++)if(y+k<H&&level[(y+k)*W+x]<here)down=k;
    for(let k=1;k<=3&&!side;k++)if(x>=k&&level[y*W+x-k]<here||x+k<W&&level[y*W+x+k]<here)side=k;
    const dim=1-.13*here,cool=1-.05*here;
    // The rock of the edge above, then the shade the edge throws on the floor.
    if(up){const grain=(hash(x>>1,y>>2,seed^0x91)>>>28)/15,k=up<3?1.25:1-.055*up;return [(92+26*grain)*k*dim,(84+24*grain)*k*dim,(72+22*grain)*k*dim];}
    const shade=down?.42+.07*down:side?.52+.12*side:1;
    // A bright rim marks the edge from above.
    const rim=here<2&&(y+1<H&&level[(y+1)*W+x]>here||y>0&&level[(y-1)*W+x]>here||x>0&&level[y*W+x-1]>here||x+1<W&&level[y*W+x+1]>here);
    return rim?[1.5,1.42,1.25,1]:[dim*shade,dim*shade*(1+(1-cool)*.6),dim*shade*(2-cool),1];
  });
  for(const {x,y,dx,dy,top} of ramps)for(let i=0;i<4;i++) {
    const k=dx+dy>0?i:3-i,tone=(1.06-.13*top-.09*k),colour=c=>'rgb('+c.map(v=>Math.round(v*tone)).join()+')',left=x*TILE,head=y*TILE;
    ctx.fillStyle=colour([146,137,118]);if(dy)ctx.fillRect(left,head+i*8,TILE,8);else ctx.fillRect(left+i*8,head,8,TILE);
    ctx.fillStyle=colour([184,174,150]);if(dy)ctx.fillRect(left,head+i*8+(dy>0?6:0),TILE,2);else ctx.fillRect(left+i*8+(dx>0?6:0),head,2,TILE);
    ctx.fillStyle=colour([82,76,66]);if(dy)ctx.fillRect(left,head+i*8+(dy>0?0:6),TILE,2);else ctx.fillRect(left+i*8+(dx>0?0:6),head,2,TILE);
  }
}

// Each thing is drawn on its own grid of two-pixel dots from its foot upward.
const stone=['#4b4a48','#6d6b66','#8e8b82','#b3aea0'],dark=['#3b3d47','#565867','#767888','#9da0ac'];
function paintThing(ctx,{x,y,kind,wide=1},seed) {
  const cx=(x+wide/2)*TILE,foot=(y+wide)*TILE-4,n=hash(x,y,seed);
  const dot=(colour,a,b,w,h)=>{ctx.fillStyle=colour;ctx.fillRect(Math.round(cx+a*U),Math.round(foot-(b+h)*U),w*U,h*U);};
  const shadow=(w)=>{ctx.fillStyle='rgba(4,7,14,.45)';ctx.fillRect(cx-w*U/2,foot-6,w*U,8);ctx.fillRect(cx-w*U/2+4,foot-8,w*U-8,12);};
  const cone=(a,w,h,tones)=>{for(let r=0;r<h;r++){const half=Math.max(1,Math.round(w/2*(1-r/h)**.8)),band=(r+n)%5===0?-1:0;
    dot(tones[1+band],a-half,r,half*2,1);dot(tones[2+band],a-half+Math.ceil(half*.5),r,Math.max(1,half-1),1);if(half>2)dot(tones[3+band],a+Math.floor(half*.1),r,1,1);}};
  shadow(wide>1?26:13);
  if(kind==='column') {
    const tall=(n&3)===0?9:15;
    dot(stone[0],-6,0,12,2);dot(stone[2],-6,2,12,1);dot(stone[1],-4,3,8,tall);
    for(let i=0;i<4;i++)dot(i>1?stone[3]:stone[2],-3+i*2,3,1,tall-(tall<12?i%2+1:0));
    if(tall>12){dot(stone[1],-6,18,12,2);dot(stone[3],-6,19,12,1);}
  } else if(kind==='idol') {
    const k=wide;dot(stone[0],-6*k,0,12*k,3*k);dot(stone[2],-6*k,3*k-1,12*k,1);
    dot(stone[1],-4*k,3*k,8*k,7*k);dot(stone[2],-3*k,3*k,2*k,6*k);dot(stone[2],1*k,3*k,2*k,6*k);
    dot(stone[2],-3*k,10*k,6*k,5*k);dot(stone[3],-2*k,11*k,4*k,1*k);dot(stone[1],-4*k,14*k,1*k,3*k);dot(stone[1],3*k,14*k,1*k,3*k);dot(stone[0],-6*k,5*k,2*k,8*k);dot(stone[0],4*k,5*k,2*k,8*k);
    dot('#7be4f2',-2*k,13*k,k,k);dot('#7be4f2',1*k,13*k,k,k);
  } else if(kind==='rubble') {
    dot(stone[0],-7,0,14,3);dot(stone[1],-6,2,6,4);dot(stone[2],-6,5,6,1);dot(stone[1],1,1,6,4);dot(stone[3],1,4,6,1);dot(stone[2],-1,6,4,2);
  } else if(kind==='spire'){cone(-7,12,17,dark);cone(8,11,14,dark);cone(0,15,26,dark);cone(-3,8,9,dark);cone(6,7,7,dark);}
  else if(kind==='drip'){cone(-3,7,8,dark);cone(1,9,18,dark);cone(5,5,6,dark);}
  else if(kind==='boulder'){dot(stone[0],-7,0,14,5);dot(stone[1],-6,3,12,6);dot(stone[2],-5,7,9,3);dot(stone[3],-3,9,5,1);}
  else if(kind==='gem') {
    ctx.save();ctx.globalCompositeOperation='lighter';const glow=ctx.createRadialGradient(cx,foot-16,2,cx,foot-16,64);glow.addColorStop(0,'rgba(120,84,220,.42)');glow.addColorStop(1,'rgba(60,40,140,0)');ctx.fillStyle=glow;ctx.fillRect(cx-64,foot-80,128,128);ctx.restore();
    for(const [a,w,h] of [[-5,3,8],[5,3,9],[-2,3,13],[2,4,17]])for(let r=0;r<h;r++){const half=r>h-3?1:w/2;dot(r>h-4?'#efe2ff':'#8d6be0',a-half,r,half*2,1);dot('#c9aefc',a-half,r,1,1);}
  } else if(kind==='flame') {
    ctx.save();ctx.globalCompositeOperation='lighter';const glow=ctx.createRadialGradient(cx,foot-24,2,cx,foot-24,84);glow.addColorStop(0,'rgba(240,150,60,.46)');glow.addColorStop(1,'rgba(150,70,20,0)');ctx.fillStyle=glow;ctx.fillRect(cx-84,foot-108,168,168);ctx.restore();
    dot(stone[0],-4,0,8,2);dot(stone[1],-2,2,4,5);dot('#2b2a2e',-5,7,10,3);dot('#f0913a',-4,10,8,3);dot('#ffc65e',-3,11,6,5);dot('#ffe9a8',-1,11,3,4);dot('#ffc65e',-1,16,2,2);
  }
}

export function paintForms(ctx,dungeon,seed) {
  const {form,chasm,water,bridges=[],tiers,things=[]}=dungeon;
  if(form==='temple')paintPaving(ctx,dungeon);
  if(chasm??water)paintGap(ctx,chasm??water,seed,!chasm);
  if(tiers)paintTerraces(ctx,dungeon,seed);
  paintBridges(ctx,bridges,seed);
  for(const thing of things.slice().sort((a,b)=>a.y+(a.wide??1)-b.y-(b.wide??1)))paintThing(ctx,thing,seed);
}
