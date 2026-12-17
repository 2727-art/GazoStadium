import {drawMonsterImpact} from './monster-effects.mjs?v=rare-cave-v1';
import {WardrobePalette} from './wardrobe-palette.mjs?v=wardrobe-v1';

// Local coordinates are native sprite pixels around the point of impact.
// Each palette runs from the coloured underside to the bright cutting edge.
const palettes={
  'wood-sword':['#744728','#bd8250','#e5b977','#fff0bc'],
  'iron-sword':['#475e71','#829bb2','#d0e3ed','#fffce6'],
  'bronze-edge':['#8c482d','#ce8150','#f2bc72','#fff2c8'],
  'hunting-saber':['#405b49','#849a61','#d4ce84','#faf4bf'],
  'crystal-rapier':['#286b96','#52bad2','#aff4f3','#f5ffff'],
  'crescent-saber':['#504a91','#8a8cd2','#c9c9fb','#fff0cd'],
  'ember-brand':['#9f3838','#ed642d','#ffad3d','#fff3ac'],
  'frost-fang':['#345e9f','#629edb','#a6e4fa','#f3ffff'],
  'star-ring':['#695189','#ab88cf','#ffce78','#fff7d3'],
  'dawn-brand':['#af5535','#ee8e48','#ffcf75','#fff9cc'],
  'marlin-sword':['#266586','#429aa9','#8cddd2','#e1fff1'],
  'doll-liberator-sword':['#683d66','#cc9b59','#f9deac','#fff5ec'],
  'weapon-nameless':['#352048','#8950c6','#dea9ff','#fffce6'],
};
// Reuse the blade paths with each deep weapon's actual sprite colours.
const deepPaths={
  'weapon-holy':'dawn-brand','weapon-dragon':'doll-liberator-sword','weapon-frost':'crystal-rapier',
  'weapon-flame':'ember-brand','weapon-moon':'crescent-saber','weapon-leaf':'hunting-saber',
  'weapon-star':'star-ring','weapon-beast':'bronze-edge','weapon-blood':'ember-brand','weapon-twin':'frost-fang',
};
for(const id of Object.keys(deepPaths)){
  const [,shade,base,light,shine]=WardrobePalette[id.slice(7)];
  palettes[id]=[shade,base,light,shine];
}
const clamp01=n=>Math.max(0,Math.min(1,n));
const TAU=Math.PI*2;
const strikeMs=480;
export const repeatMs=252;
// Twin blades and two multi-hit rolls can strike four times per action.
// A preemptive strike and a single extra action can triple that burst.
export const maxStrikes=12;
export const strikeInterval=count=>repeatMs*Math.min(1,3/Math.max(1,count-1));

// Fill on pixel centres so tapered blades and small highlights have hard,
// stepped silhouettes even when their angles don't follow the pixel grid.
function polygon(ctx,points,ink){
  ctx.fillStyle=ink;
  const top=Math.min(...points.map(p=>p[1])),bottom=Math.max(...points.map(p=>p[1]));
  for(let y=Math.ceil(top-.5);y<bottom-.5;y++){
    const row=y+.5, crossings=[];
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const a=points[j],b=points[i];
      if((a[1]>row)!==(b[1]>row))crossings.push(a[0]+(row-a[1])*(b[0]-a[0])/(b[1]-a[1]));
    }
    crossings.sort((a,b)=>a-b);
    for(let i=0;i+1<crossings.length;i+=2){
      const left=Math.ceil(crossings[i]-.5),right=Math.ceil(crossings[i+1]-.5);
      if(right>left)ctx.fillRect(left,y,right-left,1);
    }
  }
}

function curve(ax,ay,bx,by,cx,cy){
  return t=>{const u=1-t;return [u*u*ax+2*u*t*bx+t*t*cx,u*u*ay+2*u*t*by+t*t*cy];};
}
function orbit(rx,ry,tilt,start,turns){
  const cos=Math.cos(tilt),sin=Math.sin(tilt);
  return t=>{
    const angle=start+TAU*turns*t,x=rx*Math.cos(angle),y=ry*Math.sin(angle);
    return [x*cos-y*sin,x*sin+y*cos];
  };
}
const paths={
  wood:curve(-33,19,-14,-10,25,-16),
  iron:curve(-43,23,-8,-8,33,-23),
  ironEcho:curve(-29,22,-13,8,3,2),
  bronze:curve(-34,8,-5,3,32,-7),
  hunter:curve(-35,-27,-24,21,33,14),
  quartz:curve(-49,18,-5,4,44,-16),
  moon:curve(-26,18,24,20,26,-26),
  moonEcho:curve(-29,19,-12,29,5,22),
  ember:curve(-37,24,-9,3,35,-27),
  iceFirst:curve(-35,22,-10,4,26,-23),
  iceSecond:curve(-23,-19,-5,3,29,18),
  stars:orbit(32,13,-.46,1.9,.98),
  starsRear:orbit(22,7,-.46,5.6,.63),
  sun:curve(-9,31,-3,1,13,-39),
  sea:curve(-47,6,3,2,43,-6),
  breaker:curve(-44,8,-26,-15,-16,-6),
  dollBlade:curve(-35,23,-7,0,30,-27),
  dollHalo:orbit(17,6,-.16,2.3,.98),
};

function ribbon(ctx,path,width,colors,age){
  if(age<=0 || age>=.85)return;
  const end=Math.min(1,age/.46), start=clamp01((age-.33)/.52);
  const stations=[];
  for(let i=0;i<=22;i++){
    const ratio=i/22,t=start+(end-start)*ratio;
    const [x,y]=path(t);
    const [xb,yb]=path(t+.003);
    const length=Math.hypot(xb-x,yb-y)||1;
    const taper=Math.pow(Math.sin(Math.PI*ratio),.65);
    const depth=width*(.48+.52*Math.sin(Math.PI*t))*taper;
    stations.push({x,y,dx:-(yb-y)*depth/length,dy:(xb-x)*depth/length});
  }
  function face(low,high,ink){
    const edge=(v,f)=>[v.x+v.dx*f,v.y+v.dy*f];
    const shape=stations.map(v=>edge(v,low));
    for(let i=stations.length-1;i>=0;i--)shape.push(edge(stations[i],high));
    polygon(ctx,shape,ink);
  }
  face(-1,1,colors[0]);face(-.87,.62,colors[1]);face(-.59,-.08,colors[2]);
  if(width>3)face(-.57,-.36,colors[3]);
}

// Small facets read as sparks, splinters, ice crystals, or drops depending
// on the length of their axis and the width of their two side faces.
function facet(ctx,x,y,dx,dy,width,colors){
  const size=Math.hypot(dx,dy)||1,nx=width*dy/size,ny=-width*dx/size;
  const back=[x-dx*.56,y-dy*.56],tip=[x+dx*.68,y+dy*.68];
  polygon(ctx,[back,[x-nx,y-ny],tip,[x+nx,y+ny]],colors[1]);
  polygon(ctx,[back,[x+nx,y+ny],tip],colors[2]);
}
function gleam(ctx,x,y,r,colors){
  if(r<2)return;
  polygon(ctx,[[x,y-r],[x+1.4,y-1.5],[x+r*.78,y],[x+1.4,y+1.4],
    [x,y+r],[x-1.3,y+1.4],[x-r*.78,y],[x-1.3,y-1.5]],colors[2]);
  ctx.fillStyle=colors[3];ctx.fillRect(Math.round(x)-1,Math.round(y)-1,2,2);
}
const scatter=[
  [-1,-.44],[-.37,-1],[.49,-.84],[1,-.19],[.78,.57],[-.65,.68]
];
function scatterFacets(ctx,phase,colors,{reach=19,length=5,width=2,count=6,fall=6}={}){
  if(phase<=0 || phase>=1)return;
  const expansion=Math.sqrt(phase),taper=1-phase*.65;
  for(let i=0;i<count;i++){
    const [dx,dy]=scatter[i];
    const distance=(.73+(i%3)*.17)*reach*expansion;
    facet(ctx,dx*distance,dy*distance+fall*phase*phase,dx*length*taper,dy*length*taper,width*taper,colors);
  }
}
function flame(ctx,x,y,size,colors){
  const flamePoints=[[-.6,.1],[-.7,-.27],[-.33,-.15],[-.15,-.88],[.12,-.63],[.29,-1.34],[.46,-.47],[.66,-.60],[.54,.1],[.09,.33]];
  polygon(ctx,flamePoints.map(([dx,dy])=>[x+size*dx,y+size*dy]),colors[1]);
  polygon(ctx,[[x-size*.3,y],[x-size*.08,y-size*.57],[x+size*.04,y-size*.32],[x+size*.38,y-size*.69],[x+size*.22,y],[x,y+size*.15]],colors[2]);
}
function slash(ctx,id,age,critical){
  const colors=palettes[id],impact=clamp01((age-.27)/.73);
  const envelope=Math.sin(Math.PI*impact);
  switch(deepPaths[id] || id){
    case 'wood-sword':
      ribbon(ctx,paths.wood,3.6,colors,age);
      scatterFacets(ctx,impact,colors,{count:5,reach:15,length:7,width:2.3,fall:13});
      break;
    case 'iron-sword':
      ribbon(ctx,paths.iron,5.3,colors,age);ribbon(ctx,paths.ironEcho,1.7,colors,age-.07);
      scatterFacets(ctx,impact,colors,{reach:24,length:8,width:1.6,fall:4});
      gleam(ctx,1,-1,5*envelope,colors);
      break;
    case 'bronze-edge':
      ribbon(ctx,paths.bronze,5,colors,age*1.13);
      if(impact>0 && impact<1){
        facet(ctx,4+impact*22,-2-impact*5,11*(1-impact),-2,3*envelope,colors);
        facet(ctx,-10-impact*6,7+impact*7,-4,4,1.8*envelope,colors);
      }
      break;
    case 'hunting-saber':
      ribbon(ctx,paths.hunter,7,colors,age);
      if(impact>0 && impact<1){
        for(let i=0;i<3;i++)facet(ctx,-16+i*8+impact*3,1+i*2+impact*9,4,8-i,2*envelope,colors);
      }
      break;
    case 'crystal-rapier':
      ribbon(ctx,paths.quartz,3.5,colors,age*1.08);
      scatterFacets(ctx,impact,colors,{reach:23,length:12,width:3.7,fall:3});
      gleam(ctx,25,-10,5*envelope,colors);
      break;
    case 'crescent-saber':
      ribbon(ctx,paths.moon,8,colors,age);ribbon(ctx,paths.moonEcho,2,colors,age-.06);
      gleam(ctx,-24,15,4*envelope,colors);gleam(ctx,20,-19,7*envelope,colors);
      break;
    case 'ember-brand':
      ribbon(ctx,paths.ember,7,colors,age);
      if(impact>0 && impact<1){
        for(let i=0;i<5;i++){
          const [x,y]=paths.ember(.23+i*.13);
          flame(ctx,x+impact*(i-2)*2,y-impact*(8+i%3*3),(5+(i%3)*2)*envelope,colors);
        }
      }
      scatterFacets(ctx,impact,colors,{reach:22,length:4,width:2,fall:-15});
      break;
    case 'frost-fang':
      ribbon(ctx,paths.iceFirst,4.8,colors,age*1.06);
      ribbon(ctx,paths.iceSecond,4.6,colors,(age-.12)*1.1);
      scatterFacets(ctx,impact,colors,{reach:22,length:11,width:2.7,fall:9});
      break;
    case 'star-ring':
      ribbon(ctx,paths.starsRear,2.2,colors,age+.035);
      ribbon(ctx,paths.stars,4,colors,age);
      for(const t of [.08,.39,.72]){
        const [x,y]=paths.stars((t+impact*.16)%1);
        gleam(ctx,x,y,(t===.39?8:5)*envelope,colors);
      }
      break;
    case 'dawn-brand':
      ribbon(ctx,paths.sun,6.5,colors,age);
      if(impact>0 && impact<1){
        for(let i=0;i<7;i++){
          const angle=Math.PI+i*Math.PI/6,dx=Math.cos(angle),dy=Math.sin(angle);
          const distance=9+impact*17;
          facet(ctx,dx*distance,dy*distance-1,dx*11*envelope,dy*11*envelope,2.4*envelope,colors);
        }
        gleam(ctx,0,-2,8*envelope,colors);
      }
      break;
    case 'marlin-sword':
      ribbon(ctx,paths.breaker,3.5,colors,age);ribbon(ctx,paths.sea,5.6,colors,age);
      if(impact>0 && impact<1){
        for(let i=0;i<6;i++){
          const x=(i-2.5)*10*impact-5;
          const y=-(11+(i%3)*7)*Math.sin(Math.PI*impact)+5*impact;
          facet(ctx,x,y,(i-2.5)*1.2,5.7*(2*impact-1),2.4*envelope,colors);
        }
      }
      break;
    case 'weapon-nameless': {
      ribbon(ctx,paths.moon,4.5,colors,age);
      ribbon(ctx,paths.moonEcho,2.4,colors,(age-.12)*1.15);
      if(impact>0 && impact<1) {
        facet(ctx,0,-2,0,16*envelope,5.4*envelope,colors);
        gleam(ctx,0,-2,8*envelope,palettes['dawn-brand']);
      }
      break;
    }
    case 'doll-liberator-sword': {
      ribbon(ctx,paths.dollBlade,5.4,colors,age);
      ribbon(ctx,paths.dollHalo,2,colors,(age-.1)*1.1);
      if(impact>0 && impact<1) {
        const amethyst=['#3f2a46','#855599','#d5a1d9','#ffdef4'];
        facet(ctx,0,-4-impact*5,0,13*envelope,4.6*envelope,amethyst);
        for(const t of [.24,.50,.75]) {
          const [x,y]=paths.dollHalo(t);
          gleam(ctx,x,y,4.8*envelope,colors);
        }
      }
      break;
    }
  }
  // A critical adds just a compact gold burst to the equipped blade's own silhouette.
  if(critical){
    const gold=palettes['dawn-brand'];
    gleam(ctx,0,-1,12*envelope,gold);
    scatterFacets(ctx,impact,gold,{reach:31,length:7,width:1.8,count:4,fall:2});
  }
}
function weaponKey(id){
  if(id==='iron')return 'iron-sword';
  return Object.hasOwn(palettes,id)?id:'wood-sword';
}
function fit(canvas){
  const {width,height}=canvas.getBoundingClientRect();
  if(!width || !height)return false;
  const nativeWidth=Math.max(1,Math.round(width*120/height));
  if(canvas.width!==nativeWidth || canvas.height!==120){
    canvas.width=nativeWidth;canvas.height=120;
  }
  return true;
}
function layer(ctx,canvas,id,progress,critical,direction,targetY){
  if(progress<=0 || progress>=1)return;
  ctx.save();
  ctx.translate(Math.round(canvas.width*.5),Math.round(canvas.height*targetY));
  ctx.scale(direction<0?-1:1,1);
  ctx.globalAlpha=1-clamp01((progress-.65)/.35);
  slash(ctx,id,progress,critical);
  ctx.restore();
}

// Also used to compare weapons at exactly the same animation phase in previews.
export function drawWeaponImpact(canvas,weaponId,progress,{critical=false,direction=1,targetY=.57}={}){
  if(!fit(canvas))return;
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  layer(ctx,canvas,weaponKey(weaponId),clamp01(progress),critical,direction,clamp01(targetY));
}

export function createBattleEffects(canvas){
  const ctx=canvas.getContext('2d');
  let animation=0;
  function clear(){
    cancelAnimationFrame(animation);animation=0;
    ctx.clearRect(0,0,canvas.width,canvas.height);
  }
  function playTurn({attack,assist,enemyStrike},{targetY=.57,onEnd}={}){
    clear();
    const strikes=attack?.weaponId && Array.isArray(attack.hits)?attack.hits.slice(0,maxStrikes):[];
    if((!strikes.length && !assist && !enemyStrike) || !fit(canvas)){onEnd?.();return;}
    const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id=weaponKey(attack?.weaponId),y=clamp01(targetY);
    const interval=strikeInterval(strikes.length);
    const bladeMs=strikes.length?(still?150:strikeMs+interval*(strikes.length-1)):0;
    const monsterMs=still?165:410;
    const monsters=[{strike:assist,ally:true},{strike:enemyStrike,ally:false}].filter(part=>part.strike);
    if(assist?.counter)monsters.reverse();
    const start=performance.now(),duration=bladeMs+monsterMs*monsters.length;
    function frame(now){
      const elapsed=now-start;
      ctx.clearRect(0,0,canvas.width,canvas.height);
      if(elapsed<bladeMs){
        if(still){
          ctx.save();ctx.translate(Math.round(canvas.width*.5),Math.round(canvas.height*y));ctx.scale(.65,.65);
          slash(ctx,id,.47,strikes.some(hit=>hit.critical));ctx.restore();
        } else for(let i=0;i<strikes.length;i++){
          layer(ctx,canvas,id,(elapsed-i*interval)/strikeMs,strikes[i].critical,i%2?-1:1,y);
        }
      } else {
        const offset=(elapsed-bladeMs)/monsterMs,part=monsters[Math.floor(offset)];
        if(part)drawMonsterImpact(ctx,canvas,part.strike,offset%1,{ally:part.ally,targetY:y,still});
      }
      animation=elapsed<duration?requestAnimationFrame(frame):0;
      if(!animation)onEnd?.();
    }
    animation=requestAnimationFrame(frame);
  }
  return {playTurn,play:(weaponId,hits,options)=>playTurn({attack:{weaponId,hits}},options),clear};
}
