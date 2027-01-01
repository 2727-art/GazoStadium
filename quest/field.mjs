import {COLS, ROWS, TILE, TOWN_OBJECTS, TOWN_TARGETS, activeStatueTargets, getFishingWater, isWalkable, normalizeAvatar,visibleDungeonChest} from './game-core.mjs?v=quest-cavern-1';
import {GEAR_CATALOG,GEAR_SLOTS} from './gear-catalog.mjs?v=quest-cavern-1';
import {WardrobeActor} from './wardrobe-actors.mjs?v=quest-cavern-1';
import {buildGround, drawGoldenWater, drawWaterGlints} from './terrain.mjs?v=quest-cavern-1';
import {drawCaveEmbers,drawCaveForeground,paintCaveSprite} from './dungeon-scenery.mjs?v=quest-cavern-1';
import {makeTownLight} from './town-light.mjs?v=campfire-v1';
import {makeTownShadowLayer,drawTownActorShadow} from './town-shadows.mjs?v=guild-v1';
import {receivePeerWalk,samplePeerWalk,samplePeerCompanion} from './peer-walk.mjs?v=quest-cavern-1';
import {companionFrame,companionStep,localCompanionTrail} from './companion-trail.mjs?v=rare-cave-v1';
import {townLight} from './town-time.mjs?v=town-seasons-v1';
import {loadScenery,townGround,paintDusk,occlude,footShadow,townAtmosphere} from './komorebi.mjs?v=quest-cavern-1';
import {goldenRipple,drawHearth,drawBronze,stadiumExit,drawStadiumExit} from './town-landmarks.mjs?v=quest-cavern-1';
import {getStamp} from '../stamps.js';
import {mochi,drawPixelOffering} from './new-year.mjs?v=ny27-1';

const mapWidth = COLS * TILE;
const mapHeight = ROWS * TILE;
const actorRow = {down:0, left:1, right:2, up:3};
const assetGroups = {
  town: ['smithy','cottage','guild','item-shop','gate','tree','pine','cart','fountain','noticeboard','ranch-gate','town-shadows','doll-liberator-sword-ground','doll-liberator-shield-ground','statue-challenge','statue-harvest','statue-dual','campfire','campfire-flames'],
  actors: ['hero-wood','blade-wood','smith'],
  props: ['flowers','lamp','boulder'],
  dungeon: ['cavern'],
  gear: ['traveler','coffer'],
};
const seasonalSprites = {
  spring: ['tree-spring'],
  summer: [],
  autumn: ['tree-autumn','tree-autumn-gold'],
  winter: ['tree-winter','pine-winter','smithy-winter','cottage-winter','guild-winter','item-shop-winter','ranch-gate-winter'],
};
// Columns published by relics_source.py. Every column contains three strides.
const relicBlades=['bronze-edge','hunting-saber','crystal-rapier','crescent-saber','ember-brand','frost-fang','star-ring','dawn-brand','marlin-sword'];
const relicShields=['oak-round','rim-buckler','silver-wing','ore-kite','drake-scale','mirror-ice','astral-crown','sun-disc','pearl-shield'];

async function loadSprite(images,directory,name) {
  const version={weapons:'?v=fishing-v1',shields:'?v=fishing-v1',cavern:'?v=cavern-ruins-v2','town-shadows':'?v=guild-v1'}[name] || '';
  const ext=directory==='relics'?'.webp':'.png';
  const url=(images.resolveAsset ?? assetURL)(directory+'/'+name+ext+version);
  const img = new Image();
  img.src=url;
  try {await img.decode();}
  catch {
    await new Promise(resolve=>setTimeout(resolve,250));
    img.src=url;await img.decode();
  }
  images[name]=img;
}

export function loadTownSeasonImages(images,season) {
  const missing=seasonalSprites[season].filter(name=>!images[name]);
  return Promise.all(missing.map(name=>loadSprite(images,'town',name)));
}

const assetURL=file=>new URL('./assets/'+file,import.meta.url);
export async function loadImages(season='summer',{classic=false,initialPeriod='day',initialSeason=season,resolveAsset=assetURL}={}) {
  const images={resolveAsset};
  const scenery=classic?null:loadScenery(initialPeriod,resolveAsset,initialSeason);
  const sprites=Object.entries(assetGroups).flatMap(([directory,names])=>names.map(name=>({directory,name})));
  for(let i=0;i<sprites.length;i+=4) {
    await Promise.all(sprites.slice(i,i+4).map(({directory,name})=>loadSprite(images,directory,name)));
  }
  await loadTownSeasonImages(images,season);
  return Object.assign(images,await scenery);
}

// All canvases using the same atlas share a request. A failed optional layer
// may be tried again on a later draw without restarting the field.
const spriteLoads=new WeakMap();
function spriteForDraw(images,directory,name,waiting) {
  if(images[name])return images[name];
  let loads=spriteLoads.get(images);
  if(!loads){loads=new Map();spriteLoads.set(images,loads);}
  let entry=loads.get(name);
  if(!entry || (!entry.promise && performance.now()>=entry.retryAt)) {
    entry={};
    loads.set(name,entry);
    entry.promise=loadSprite(images,directory,name).then(()=>loads.delete(name)).catch(()=>{
      entry.promise=null;
      entry.retryAt=performance.now()+30000;
    });
  }
  if(entry.promise)waiting?.add(entry.promise);
  return null;
}

// Portraits and paused previews are drawn on demand, unlike the map. Paint
// the newest selection again when its layers arrive, even without movement.
const latestCanvasPaint=new WeakMap();
function paintWithLayers(canvas,paint) {
  const waiting=new Set();
  latestCanvasPaint.set(canvas,paint);
  paint(waiting);
  if(waiting.size)void Promise.all(waiting).then(()=>{
    if(latestCanvasPaint.get(canvas)===paint)paint();
  });
}

const facingNames=['down','left','right','up'];
const wardrobeFrames=new WeakMap();
function wardrobeLook(outfit) {
  if(!outfit)return null;
  const look={hideHead:outfit.hideHead===true,effects:outfit.effects!==false,t:outfit.t || 0};
  let dressed=look.hideHead;
  for(const slot of GEAR_SLOTS) {
    const design=GEAR_CATALOG[outfit[slot]];
    if(design?.slot===slot && design.origin==='wardrobe'){
      look[slot]=design.style;dressed=true;
    }
    const art=outfit.art?.[slot];
    if(design?.slot===slot && design.origin==='nameless' && !(slot==='head' && look.hideHead) &&
       typeof art==='string' && /^[a-f0-9]{32}(?:[a-f0-9]{32})?$/.test(art)) {
      (look.art??={})[slot]=art.slice(0,32);
      if(slot==='head' && art.length===64)look.aura=art.slice(32);
      dressed=true;
    }
  }
  if(!dressed)return null;
  if(look.art && outfit.glow)look.glow=outfit.glow;
  look.legacyShield=Boolean(outfit.shield && outfit.shield!=='none' && !look.shield && !look.art?.shield);
  return look;
}

// Compose on an integer grid before scaling. Reuse idle sprites across players
// and redraw particle animations at 10 fps, independently of map scrolling.
function wardrobeSprite(images,style,gearRow,grade,frame,weapon,waiting) {
  let cache=wardrobeFrames.get(images);
  if(!cache){cache=new Map();wardrobeFrames.set(images,cache);}
  const look={...style,grade,frame,avatar:gearRow>=4?'heroine':'hero',facing:facingNames[gearRow%4]};
  if(!weapon)look.weapon='';
  const layers={};
  if(look.art) {
    // A sheet is one piece, never an atlas of future finishes. Missing layers
    // can be drawn later, including on a paused inspect/portrait canvas.
    for(const [slot,id] of Object.entries(look.art)) {
      if(slot==='weapon' && !weapon)continue;
      const image=spriteForDraw(images,'relics',id,waiting);
      if(image)layers[slot]=image;
    }
    // Substitute the same traveler's plain clothes only where a slot is
    // empty. Keep selected skins and a visible promotion headdress intact.
    for(const slot of ['head','body','arms','legs']) {
      if(look[slot] || look.art[slot] || (slot==='head' && grade && !look.hideHead))continue;
      const image=spriteForDraw(images,'relics','traveler-'+slot,waiting);
      if(image)layers[slot]=image;
    }
    if(look.aura && weapon && Object.keys(look.art).length===GEAR_SLOTS.length) {
      const image=spriteForDraw(images,'relics',look.aura,waiting);
      if(image && Object.keys(layers).length===GEAR_SLOTS.length)layers.aura=image;
    }
  }
  const animated=look.effects && (layers.aura || look.glow || look.weapon || look.head || ['asura','gold'].includes(look.arms) ||
    ['ghost','wind'].includes(look.legs) || look.body==='phoenix' || look.shield==='fudo');
  look.t=!look.effects?0:animated?Math.floor(look.t*10)/10:(look.t+.7*(gearRow>=4))%4.8>4.66?(gearRow>=4?4:4.7):0;
  const grades=images['grade-travelers'];
  const key=JSON.stringify([look,Boolean(grades),Object.keys(layers)]);
  if(cache.has(key))return cache.get(key);
  const canvas=document.createElement('canvas');
  const scale=look.art?4:1;
  canvas.width=48*scale;canvas.height=52*scale;
  const ctx=canvas.getContext('2d');
  if(scale>1)ctx.scale(scale,scale);
  WardrobeActor.draw(ctx,look,{grades,traveler:images.traveler,layers});
  if(cache.size>=96)cache.delete(cache.keys().next().value);
  cache.set(key,canvas);
  return canvas;
}
function adventurerAppearance(images,avatar,shield,row,grade,waiting,gear) {
  const actor=normalizeAvatar(avatar);
  const style=wardrobeLook(gear);
  const gearRow=actor==='heroine'?row+4:row;
  const oldShield=shield==='wood'||shield==='wood-shield'?'wood':shield==='iron'||shield==='iron-shield'?'iron':null;
  // Each grade contains four facings per traveler, with the original hand anchors.
  const promoted=Number.isInteger(grade) && grade>=1 && grade<=5;
  const bakedShield=!style && !promoted && oldShield;
  const outfit=promoted?'grade-travelers':bakedShield?actor+'-'+oldShield:null;
  const loaded=outfit && spriteForDraw(images,'actors',outfit,waiting);
  const body=loaded || images.traveler;
  let bodyRow=gearRow;
  if(loaded)bodyRow=promoted?(grade-1)*8+gearRow:row;
  return {body,bodyRow,row,gearRow,shield,oldShield,promoted,bakedShield,style,grade};
}

function drawAdventurer(c,images,appearance,weapon,frame,x,y,width,height,shieldLevel=0,weaponLevel=0,waiting) {
  const {body,bodyRow,row,gearRow,shield,oldShield,promoted,bakedShield}=appearance;
  const oldSword=weapon==='wood'||weapon==='wood-sword'?'wood':weapon==='iron'||weapon==='iron-sword'?'iron':null;
  const shieldColumn=relicShields.indexOf(shield);
  const swordColumn=relicBlades.indexOf(weapon);
  if(appearance.style) {
    const sprite=wardrobeSprite(images,appearance.style,gearRow,appearance.grade,frame,weapon,waiting);
    const scale=width/48;
    const smoothing=c.imageSmoothingEnabled;
    if(appearance.style.art)c.imageSmoothingEnabled=true;
    c.drawImage(sprite,x,y,width,height);
    if(appearance.style.art)c.imageSmoothingEnabled=smoothing;
    x+=Math.round(6*scale);y+=Math.round(8*scale);
    width=Math.round(36*scale);height=Math.round(40*scale);
  }else c.drawImage(body,frame*36,bodyRow*40,36,40,x,y,width,height);
  function drawLayer(directory,name,column,sheetRow) {
    const sprite=spriteForDraw(images,directory,name,waiting);
    if(sprite)c.drawImage(sprite,column*108+frame*36,sheetRow*40,36,40,x,y,width,height);
  }
  // Each finish tier has eight pose rows: four facings for each traveler.
  function drawFinish(name,level,starter,relicColumn) {
    if(!Number.isInteger(level) || level<1 || level>3)return;
    const column=starter==='wood'?0:starter==='iron'?1:relicColumn+2;
    drawLayer('gear',name,column,(level-1)*8+gearRow);
  }
  if(bakedShield)drawFinish('shield-finishes',shieldLevel,oldShield,-1);
  const drawShield=()=>{
    if(shield==='doll-liberator-shield') {
      drawLayer('gear','doll-liberator-shield-walk',0,gearRow);
      return;
    } else if((promoted || appearance.style) && oldShield) {
      drawLayer('gear','smithy-shields',oldShield==='wood'?0:1,gearRow);
    } else if(shieldColumn>=0) {
      drawLayer('gear','shields',shieldColumn,gearRow);
    } else return;
    drawFinish('shield-finishes',shieldLevel,oldShield,shieldColumn);
  };
  if(row!==1)drawShield();
  if(oldSword)drawLayer('actors','blade-'+oldSword,0,gearRow);
  else if(weapon==='doll-liberator-sword')drawLayer('gear','doll-liberator-sword-walk',0,gearRow);
  else if(swordColumn>=0)drawLayer('gear','weapons',swordColumn,gearRow);
  if(oldSword || swordColumn>=0)drawFinish('sword-finishes',weaponLevel,oldSword,swordColumn);
  if(row===1)drawShield();
}

export function paintPortrait(canvas, images, shield, avatar, weapon='wood', outfit={}) {
  const {shieldLevel=0,weaponLevel=0,grade=0}=outfit;
  paintWithLayers(canvas,waiting=>{
    const c = canvas.getContext('2d');
    c.clearRect(0,0,canvas.width,canvas.height);
    c.imageSmoothingEnabled = false;
    c.fillStyle = '#263936';
    c.fillRect(11,55,37,3);
    const appearance=adventurerAppearance(images,avatar,shield,0,grade,waiting,{...outfit,shield,weapon});
    if(appearance.style)drawAdventurer(c,images,appearance,weapon,0,2,2,56,61,shieldLevel,weaponLevel,waiting);
    else drawAdventurer(c,images,appearance,weapon,0,5,1,51,57,shieldLevel,weaponLevel,waiting);
  });
}

// Where the traveler stands inside a canvas. Below the soles both sheets keep
// empty rows, or wisps that run along the ground.
function avatarBox(canvas,styled) {
  const [cw,ch,soles]=styled?[48,52,46]:[36,40,38];
  const fit=Math.min(canvas.width/cw,canvas.height/ch);
  const scale=fit>=1?Math.floor(fit):fit;
  const w=Math.round(cw*scale), h=Math.round(ch*scale);
  const x=Math.floor((canvas.width-w)/2), y=Math.floor((canvas.height-h)/2);
  return {x,y,w,h,soles:y+Math.round(soles*scale)};
}
export const avatarSoles=(canvas,outfit)=>avatarBox(canvas,Boolean(wardrobeLook(outfit))).soles;

export function paintAvatarPreview(canvas, images, outfit={}) {
  const {grade=0, avatar='hero', shield=null, weapon=null, shieldLevel=0, weaponLevel=0, facing='down', frame=0}=outfit;
  paintWithLayers(canvas,waiting=>{
    const c=canvas.getContext('2d');
    c.clearRect(0,0,canvas.width,canvas.height);
    c.imageSmoothingEnabled=false;
    const appearance=adventurerAppearance(images,avatar,shield,actorRow[facing]??0,grade,waiting,outfit);
    const {x,y,w,h}=avatarBox(canvas,appearance.style);
    const pose=Number.isInteger(frame) && frame>=0 && frame<=2?frame:0;
    drawAdventurer(c,images,appearance,weapon,pose,x,y,w,h,shieldLevel,weaponLevel,waiting);
  });
}

function shadow(c, x, y, w, h, color) {
  c.fillStyle = color;
  for(let i=0;i<h;i++) {
    const width = Math.round(w*Math.sqrt(1-((i+.5)/h*2-1)**2));
    c.fillRect(Math.round(x-width/2), Math.round(y-h/2+i), width, 1);
  }
}

function scenerySpriteName(images,item,season) {
  const {kind}=item;
  if(kind==='flowers' && season==='winter')return null;
  let name=kind;
  if(season==='winter')name=kind+'-winter';
  else if(kind==='tree' && season==='spring')name='tree-spring';
  else if(kind==='tree' && season==='autumn')name=item.gold?'tree-autumn-gold':'tree-autumn';
  return images[name] ? name : kind;
}

// Keep every sprite anchored at its feet so characters can walk behind tall scenery.
function scenery(c, sprite, item) {
  if(!sprite)return;
  const {x, y, scale=1, flip=false} = item;
  const w = Math.round(sprite.width*scale), h = Math.round(sprite.height*scale);
  c.save();
  c.translate(Math.round(x),Math.round(y));
  if(flip) c.scale(-1,1);
  c.drawImage(sprite,-Math.floor(w/2),-h,w,h);
  c.restore();
}

function makeTownScenery() {
  const objects = TOWN_OBJECTS.map((obj,i) => {
    if(obj.kind !== 'tree') {
      const sizes = {smithy:1.26, cottage:1.1, guild:1, 'item-shop':1.12, gate:1.2, fountain:1.14, noticeboard:1, 'ranch-gate':1};
      return {...obj, x:obj.x*TILE, y:obj.y*TILE, scale:sizes[obj.kind] ?? 1};
    }
    return {...obj, kind:i%4===1 || i%7===0 ? 'pine':'tree', x:obj.x*TILE, y:obj.y*TILE, scale:.98+((i*7)%9)*.055, flip:i%2===1, gold:i%5<2};
  });
  // A distant row fills the forest beyond the walkable northern edge.
  for(let i=0;i<26;i++) objects.push({kind:i%3?'pine':'tree',x:i*32-8,y:18+(i*7)%19,scale:1.34,flip:i%2===0,gold:i%2===1});
  const props = [
    ['flowers',8.2,3.95,.82],['flowers',18.85,4.85,.9],['flowers',16.12,4.97,.78],
    ['flowers',11.02,8.55,.55],['flowers',11.95,8.52,.55],['cart',7.48,6.72,.98],
    ['lamp',9.36,6.83,.86],['lamp',14.55,9.74,.86],['lamp',4.01,6.92,.85],
    ['boulder',21.04,8.52,.78], ['smith',5.22,7.03,.88],
  ];
  props.forEach(([kind,x,y,scale])=>objects.push({kind,x:x*TILE,y:y*TILE,scale}));
  return objects;
}

function marker(c,x,y,width,text) {
  const left=Math.round(x-width/2);
  c.fillStyle='#334033'; c.fillRect(left+1,y+2,width,19);
  c.fillStyle='#aa9365'; c.fillRect(left,y,width,17);
  c.fillStyle='#27382f'; c.fillRect(left+1,y+1,width-2,15);
  c.fillStyle='#e7c783'; c.fillRect(left+4,y+7,2,2); c.fillRect(left+width-6,y+7,2,2);
  c.fillStyle='#fbefce';
  c.font='bold 11px "BIZ UDGothic","Yu Gothic",sans-serif';
  c.textAlign='center'; c.textBaseline='middle'; c.fillText(text,x,y+9);
}

function plaque(c,sign) {
  const {x,y,text,width}=sign;
  const left=Math.round(x-width/2);
  c.save();
  c.translate(left,y);
  c.fillStyle='#100e0a68';
  c.fillRect(1,3,width,17);
  c.fillStyle='#211b15ef';
  c.fillRect(0,0,width,18);
  c.strokeStyle='#eac27f';
  c.lineWidth=1;
  c.strokeRect(1.5,1.5,width-3,15);
  c.fillStyle='#f6d487';
  for(const i of [5,width-5]) {
    c.beginPath();
    c.moveTo(i,7);c.lineTo(i+1.5,9);c.lineTo(i,11);c.lineTo(i-1.5,9);c.fill();
  }
  c.fillStyle='#fff4d6';
  c.font='bold 11px "BIZ UDGothic","Yu Gothic",sans-serif';
  c.textAlign='center';c.textBaseline='middle';c.fillText(text,width/2,9.5);
  c.restore();
}

const signs = [
  {id:'inn',x:307,y:25,width:43,text:'宿屋'},
  {id:'guild',x:432,y:20,width:57,text:'ギルド'},
  {id:'forge',x:176,y:82,width:51,text:'鍛冶屋'},
  {id:'shop',x:563,y:54,width:51,text:'道具屋'},
  {id:'gate',x:624,y:164,width:76,text:'洞窟の入口'},
  {id:'board',x:432,y:142,width:53,text:'掲示板'},
  {id:'ranch',x:528,y:329,width:79,text:'お貢ぎ牧場'},
  {id:'stadium',x:222,y:485,width:87,text:'↓ スタジアム'},
];

const plaqueTop={inn:8,guild:8,forge:65,shop:24,gate:170,board:140,ranch:316,stadium:486};
const villageSigns=signs.map(s=>s.id==='stadium'
  ? {...s,x:278,width:142,y:plaqueTop.stadium,text:'↙ 貼り合いスタジアム'}
  : {...s,y:plaqueTop[s.id]});

function statuePlaque(site,resolution) {
  const plate=document.createElement('canvas'),ctx=plate.getContext('2d');
  const type={challenge:'番付加算 首位',harvest:'貢がれ総額 首位',dual:'牧場の二冠'}[site.kind];
  const font='bold 10px "BIZ UDGothic","Yu Gothic",sans-serif';
  ctx.font=font;
  const lines=[];
  let line='';
  for(const glyph of Array.from(site.name)) {
    if(line && ctx.measureText(line+glyph).width>97){lines.push(line);line='';}
    line+=glyph;
  }
  lines.push(line);
  const w=Math.ceil(Math.max(80,...lines.map(s=>ctx.measureText(s).width+14)));
  const h=16+lines.length*11;
  plate.width=w*resolution;
  plate.height=h*resolution;
  ctx.scale(resolution,resolution);
  ctx.fillStyle='#171510';ctx.fillRect(1,1,w-2,h-1);ctx.fillRect(0,2,w,h-3);
  ctx.fillStyle=site.kind==='dual'?'#d9b46a':'#ac936b';ctx.fillRect(1,1,w-2,h-3);
  ctx.fillStyle='#30261e';ctx.fillRect(2,2,w-4,h-5);
  ctx.fillStyle='#bca174';ctx.fillRect(3,5,2,2);ctx.fillRect(w-5,5,2,2);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 9px "Yu Gothic",sans-serif';
  ctx.fillStyle='#f5d493';ctx.fillText(type,w/2,8);
  ctx.font=font;ctx.fillStyle='#fff0d9';
  lines.forEach((s,i)=>ctx.fillText(s,w/2,19+11*i));
  return {canvas:plate,width:w,height:h};
}

function drawRod(c,x,y,angler,time,still) {
  const water=getFishingWater(angler);
  if(!water)return;
  const px=Math.round(x), py=Math.round(y);
  const bob=still?0:Math.round(Math.sin(time/470)*1.5);
  const side=water.x<angler.x?-1:1;
  const floatX=((water.x+.5)*TILE-px)*side,floatY=(water.y+.5)*TILE-py+bob;
  const tipX=water.x===angler.x?18:32,tipY=water.y<angler.y?-42:water.y>angler.y?-20:-31;
  c.save();
  c.translate(px,py);c.scale(side,1);
  c.lineCap='square';
  c.strokeStyle='#5b4c38';c.lineWidth=3;
  c.beginPath();c.moveTo(9,-18);c.quadraticCurveTo(tipX-5,tipY-2,tipX,tipY);c.stroke();
  c.strokeStyle='#d8ae70';c.lineWidth=1;
  c.stroke();
  c.strokeStyle='#bed2be';c.beginPath();c.moveTo(tipX,tipY);c.lineTo(floatX,floatY-3);c.stroke();
  c.fillStyle='#94b9a7';c.fillRect(floatX-3,floatY,8,1);
  c.fillStyle='#ffdb97';c.fillRect(floatX-1,floatY-4,3,2);
  c.fillStyle='#c5654a';c.fillRect(floatX-2,floatY-2,5,3);c.restore();
}

function drawCampfire(c,sheet,item,time,still) {
  const x=Math.round(item.x),y=Math.round(item.y);
  const width=sheet.width/4,height=sheet.height;
  const frame=still?0:Math.floor(time/160)%4;
  shadow(c,x,y-6,width-6,11,'#4b403e55');
  c.drawImage(sheet,frame*width,0,width,height,x-width/2,y-height,width,height);
  if(still)return;
  for(let i=0;i<3;i++) {
    const rise=(time/(1550+i*210)+i/3)%1;
    if(rise>.82)continue;
    const dx=Math.round(3*Math.sin(7*rise+i*3)+rise*8);
    c.fillStyle=rise<.38?'#ffe19a':'#dc9a5f';
    c.fillRect(x+dx-2,y-25-Math.round(rise*23),rise<.38?2:1,1);
  }
}

function drawAccessoryTracks(c,game,x,y,time,still) {
  if(game.equippedAccessories.includes('track-shell')) {
    const trail=game.footprints;
    c.save();c.fillStyle='#c6c4a9';
    for(const [i,key] of trail.entries()) {
      const px=(key%COLS+.5)*TILE,py=(Math.floor(key/COLS)+.7)*TILE;
      const next=trail[i+1] ?? (game.player.y*COLS+game.player.x);
      c.save();c.translate(px,py);
      c.rotate(Math.atan2(Math.floor(next/COLS)-Math.floor(key/COLS),next%COLS-key%COLS));
      c.globalAlpha=.22+.42*(i+1)/trail.length;
      c.fillRect(-5,-4,5,3);c.fillRect(-7,-4,1,3);
      c.fillRect(1,2,5,3);c.fillRect(-1,2,1,3);
      c.restore();
    }
    c.restore();
  }
  if(!game.battle && game.stepsToEncounter<=3 && game.equippedAccessories.includes('tide-earring')) {
    const pulse=still ? .5 : (time%1100)/1100;
    c.save();c.strokeStyle='#8fd9ec';c.globalAlpha=.8-.45*pulse;c.lineWidth=2;
    c.beginPath();c.ellipse(x,y-3,13+pulse*11,4+pulse*4,0,0,Math.PI*2);c.stroke();c.restore();
  }
}

function townEffects(c,time) {
  // The forge and fountain stay lively even while the player is standing still.
  for(let i=0;i<3;i++) {
    const phase=(time/1950+i/3)%1;
    const x=213+Math.round(phase*9+Math.sin(phase*8)*2);
    const y=94-Math.round(phase*17);
    const size=2+Math.floor(phase*4);
    c.fillStyle='rgba(236,227,198,'+(.55*(1-phase))+')';
    c.fillRect(x,y,size+1,size-1);c.fillRect(x+1,y-1,size-1,size+1);
  }
  const beat=Math.floor(time/220)%4;
  for(let i=0;i<3;i++){
    const x=368+[-14,9,15][i], y=244+[0,3,-2][i];
    if((i+beat)%3===0) {c.fillStyle='#d8eee0';c.fillRect(x,y,3,1);c.fillRect(x+1,y-1,1,3);}
  }
}

function fallingLeaf(c,tree,season,time) {
  // A few trees shed at different times. Keep the drift in world coordinates
  // and draw at the tree's depth so nearby buildings and players overlap it.
  const seed=Math.round(tree.x*13+tree.y*17);
  const phase=((time+seed*53)%(8700+seed%3200))/3200;
  if(phase>=1)return;
  const wave=Math.sin(phase*9+seed);
  const x=Math.round(tree.x+8*tree.scale+phase*13+wave*5);
  const y=Math.round(tree.y-(1-phase)*32*tree.scale-3);
  c.fillStyle=season==='spring'?'#b78189':'#9e5938';
  c.fillRect(x,y,3,1);
  c.fillStyle=season==='spring'?'#ffe2dc':tree.gold?'#e9af53':'#d77e49';
  c.fillRect(x+(wave>0?1:0),y-1,2,1);
}

export function makeField(canvas, images, {landmark,dock,plaza,frameWidth}={}) {
  const c = canvas.getContext('2d', {alpha:false});
  let activePlaza=plaza,festive=false;
  const town = makeTownScenery().sort((a,b)=>a.y-b.y);
  const residents=town.filter(o=>o.kind==='smith' || o.relic || o.kind==='campfire');
  const townLights=new Map();
  let statueSource=null, statues=[], statueShadowKey='';
  let shadowLayer, shadowKey='';
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const visitors = new Map();
  let trail=null;
  const stampLayer=document.getElementById('town-stamp-layer'),stamps=new Map();
  let screenWidth=0,screenHeight=0,viewWidth=mapWidth,viewHeight=mapHeight,density=1;
  let backdrop=null,overlay=null,blendBuffer=null,light=null,period=null,season=null;
  function removeStamp(sender) {
    const entry=stamps.get(sender);
    if(!entry)return;
    clearTimeout(entry.timer);entry.bubble.remove();stamps.delete(sender);
  }
  function clearStamps() {
    for(const sender of stamps.keys())removeStamp(sender);
  }
  function showStamp(sender,event,remaining,name) {
    if(event && stamps.get(sender)?.id===event.id)return;
    removeStamp(sender);
    const product=getStamp(event?.stampId);
    if(!product || !name || !(remaining>0))return;
    const bubble=document.createElement('div'),img=document.createElement('img'),label=document.createElement('span');
    bubble.className='town-stamp-bubble';bubble.hidden=true;
    bubble.dataset.stampId=product.id;bubble.dataset.sender=sender;
    bubble.setAttribute('role','img');bubble.setAttribute('aria-label',name+'のスタンプ「'+product.label+'」');
    img.src=product.asset;img.alt='';img.draggable=false;label.textContent=product.label;
    bubble.append(img,label);stampLayer.append(bubble);
    stamps.set(sender,{id:event.id,bubble,timer:setTimeout(()=>removeStamp(sender),remaining)});
  }
  function positionStamp(sender,x,y,occupied) {
    const entry=stamps.get(sender);
    if(!entry)return;
    const {bubble}=entry;
    const px=x-cameraX,py=y-cameraY;
    bubble.hidden=px<0 || px>viewWidth || py<0 || py>viewHeight;
    if(bubble.hidden)return;
    if(!entry.width){entry.width=bubble.offsetWidth;entry.height=bubble.offsetHeight;}
    const {width,height}=entry,anchor=px*screenWidth/viewWidth,scale=screenHeight/viewHeight;
    const rows=[{top:(py-61)*scale-height,below:false},{top:(py+6)*scale,below:true}];
    const positions=[];
    for(const shift of [0,-width-4,width+4]) {
      const left=Math.max(0,Math.min(screenWidth-width,anchor-width/2+shift));
      for(const row of rows) {
        if(row.top>=0 && row.top+height<=screenHeight)positions.push({...row,left,right:left+width,bottom:row.top+height});
      }
    }
    const box=positions.find(p=>occupied.every(o=>p.right+2<=o.left || p.left>=o.right+2 || p.bottom+2<=o.top || p.top>=o.bottom+2)) || positions[0];
    if(!box){bubble.hidden=true;return;}
    occupied.push(box);
    bubble.classList.toggle('below',box.below);
    bubble.style.left=box.left+'px';bubble.style.top=box.top+'px';
    bubble.style.setProperty('--tail-x',Math.max(6,Math.min(width-14,anchor-box.left-5))+'px');
  }
  let chestHit=null;
  let hitAreas = [];
  let ground, groundKey='', cameraX=0, cameraY=0, currentZone='town';
  const clamp = (n, high) => Math.min(Math.max(0,n),high);
  function resize() {
    const rect = canvas.getBoundingClientRect();
    if(!rect.width || !rect.height) return;
    viewWidth = frameWidth?.(rect.width) ?? (rect.width < 570 ? Math.min(540,Math.max(330,Math.round(rect.width*1.10))) : mapWidth);
    if(dock?.zoom())viewWidth=Math.max(238,Math.round(viewWidth*.44));
    viewHeight = Math.min(mapHeight,Math.round(viewWidth*rect.height/rect.width));
    const nextDensity=dock?.zoom()?3:images.village && (window.devicePixelRatio>1 || rect.width>viewWidth) ? 2 : 1;
    if(nextDensity!==density)statueSource=null;
    density=nextDensity;
    const width=viewWidth*density,height=viewHeight*density;
    if(images.village)canvas.style.imageRendering='auto';
    else canvas.style.removeProperty('image-rendering');
    if(canvas.width!==width || canvas.height!==height) {canvas.width=width;canvas.height=height;}
    screenWidth=rect.width;screenHeight=rect.height;
    c.imageSmoothingEnabled=false;
  }
  function worldPoint(clientX,clientY) {
    const bounds=canvas.getBoundingClientRect();
    const x=(clientX-bounds.left)*viewWidth/bounds.width+cameraX;
    const y=(clientY-bounds.top)*viewHeight/bounds.height+cameraY;
    return {x,y};
  }
  function toTile(clientX,clientY) {
    const {x,y}=worldPoint(clientX,clientY);
    if(currentZone==='dungeon') {
      if(chestHit && x>=chestHit.left && x<chestHit.left+28 && y>=chestHit.top && y<chestHit.top+25) {
        return {x:chestHit.chest.x,y:chestHit.chest.y};
      }
    }
    if(currentZone==='town') {
      if(dock?.hit(x,y))return dock.target;
      if(landmark?.contains(x,y,backdrop && images.village.sanctuary))return landmark.target;
      if(activePlaza?.contains(x,y))return TOWN_TARGETS.fountain;
      if(backdrop && stadiumExit(x,y))return TOWN_TARGETS.stadium;
      for(const item of statues) {
        const sprite=images[item.kind],px=Math.abs(x-item.x);
        if((px<=item.plate.width/2 && y>=item.y-6 && y<item.y-6+item.plate.height) ||
          (backdrop && images.village[item.kind] ? px<=21 && y>=item.y-56 && y<=item.y
            : sprite && px<=sprite.width/2 && y>=item.y-sprite.height && y<=item.y))return item.site;
      }
      const sign=(backdrop?villageSigns:signs).find(s=>Math.abs(x-s.x)<=s.width/2 && y>=s.y && y<=s.y+18);
      if(sign) return TOWN_TARGETS[sign.id];
      for (const object of town) {
        if(backdrop && object.kind==='campfire' && Math.abs(x-object.x)<=17 && y>=object.y-34 && y<=object.y)return TOWN_TARGETS.campfire;
        if(object.relic && Math.abs(x-object.x)<=14 && y>=object.y-40 && y<=object.y+2)return TOWN_TARGETS.relics;
        if(!['forge','shop','inn','guild','gate','board','ranch','campfire'].includes(object.id)) continue;
        const w=images[object.kind].width*object.scale, h=images[object.kind].height*object.scale;
        if(Math.abs(x-object.x)<w*.44 && y>object.y-h*.85 && y<object.y) return TOWN_TARGETS[object.id];
      }
    }
    return {x:Math.floor(x/TILE),y:Math.floor(y/TILE)};
  }
  function peerAt(clientX,clientY) {
    const {x,y}=worldPoint(clientX,clientY);
    return hitAreas.findLast(area=>x>=area.left && x<=area.right && y>=area.top && y<=area.bottom)?.id;
  }
  function setPeers(peers) {
    const now=performance.now();
    const live=new Set();
    for(const peer of peers) {
      live.add(peer.id);
      const old=visitors.get(peer.id);
      if(old?.peer===peer)continue;
      visitors.set(peer.id,receivePeerWalk(old,peer,now,reduceMotion));
    }
    for(const id of visitors.keys()) if(!live.has(id)) visitors.delete(id);
    hitAreas=hitAreas.filter(area=>live.has(area.id));
  }
  function draw(game, view, time) {
    const requested=game.zone==='town' && (view.townPeriod || 'day');
    const requestedSeason=view.townSeason || 'summer';
    const village=images.village;
    const next=requested && (view.townLight ?? townLight(requested));
    const holiday=Boolean(requested && view.newYear);
    activePlaza=holiday?mochi:plaza;
    // Keep the regular winter plate ready for midnight, including in an open tab.
    // Never blend across depth maps while the other time of day is downloading.
    let decorated=false;
    if(holiday && village) {
      for(const phase of next.from===next.to?[next.from]:[next.from,next.to]) {
        if(village.view(phase,'new-year')===undefined)village.request(phase,'new-year');
        if(village.view(phase,'winter')===undefined)village.request(phase,'winter');
      }
      decorated=Boolean(village.view(next.from,'new-year') && village.view(next.to,'new-year'));
    }
    const variant=decorated?'new-year':requestedSeason;
    const image=next && village?.view(next.from,variant);
    const overlayImage=next && next.from!==next.to ? village?.view(next.to,variant) : null;
    const waiting=requested && village && (image===undefined || overlayImage===undefined);
    if(waiting){
      if(image===undefined)village.request(next.from,requestedSeason);
      if(overlayImage===undefined)village.request(next.to,requestedSeason);
    }
    // Use the same blended plate for the ground and the depth occlusion pass.
    if(!waiting || !backdrop || festive!==decorated) {
      festive=decorated;
      period=requested;
      season=requestedSeason;
      light=next;
      backdrop=image || overlayImage;
      overlay=image && overlayImage;
    }
    const showDock=dock?.visible();
    if(showDock && currentZone!==game.zone)resize();
    const depths=festive?village.festiveDepth:village?.depths;
    const key=backdrop ? ['town',season,festive,light.from,light.to,density,Math.round(light.blend*255),Math.round(light.warmth*255),Boolean(overlay)].join('/')
      : game.zone+'/'+game.floor+'/'+game.seed+'/'+season;
    currentZone=game.zone;
    if(currentZone==='town' && statueSource!==game.statues) {
      statueSource=game.statues;
      statues=activeStatueTargets(game).map(site=>({site,kind:'statue-'+site.kind,
        x:(site.x+.5)*TILE,y:Math.round((site.y-.14)*TILE),plate:statuePlaque(site,density)}));
      statueShadowKey=statues.map(item=>item.kind).join(',');
    }
    if(key!==groundKey) {
      const blending=backdrop && (overlay || light.warmth);
      ground=backdrop?townGround(backdrop,density,overlay,light,blending?blendBuffer:null):buildGround(game,images,season);
      blendBuffer=blending?ground:null;
      groundKey=key;
    }
    const hasLight=!backdrop && light && (light.from!=='day' || light.to!=='day');
    // Keep names and interaction markers at their original contrast under either light.
    const indicators=[];
    const indicator=paint=>{if(hasLight || backdrop)indicators.push(paint);else paint();};
    const x=(view.x+.5)*TILE, y=(view.y+.86)*TILE;
    cameraX=Math.round(clamp(x-viewWidth*.5,mapWidth-viewWidth));
    cameraY=Math.round(clamp(y-viewHeight*.53,mapHeight-viewHeight));
    c.setTransform(density,0,0,density,-cameraX*density,-cameraY*density);
    if(backdrop)c.drawImage(ground,0,0,mapWidth,mapHeight);
    else c.drawImage(ground,0,0);
    if(backdrop) {
      if(holiday && !festive)drawPixelOffering(c,368,266);
      if(!reduceMotion)townAtmosphere(c,time,period,season,activePlaza);
      drawStadiumExit(c,reduceMotion?0:time);
    } else if (!reduceMotion) {
      if(game.zone==='town') drawWaterGlints(c,game,time/1000);
      else drawCaveEmbers(c,ground,time);
    }
    if(game.zone==='town' && view.riverEvent) {
      const paintWater=backdrop?goldenRipple:drawGoldenWater;
      paintWater(c,view.riverEvent.water,reduceMotion?0:time);
    }
    if(game.zone==='town' && showDock)dock.drawPier(c,{time,period,season,reduced:reduceMotion});
    const equipped=game.gearLoadout;
    const liveLook=outfit=>({...outfit,t:time/1000,effects:!reduceMotion && outfit?.effects!==false});
    const heroGear=game.visibleGear;
    const heroLook=adventurerAppearance(images,game.avatar,heroGear?.shield ?? (equipped?equipped.shield?.gearId:game.shield),
      actorRow[game.player.facing],game.grade,null,liveLook(heroGear));
    const hero = {kind:'hero',x,y};
    const ordered=game.zone==='town' ? [...(backdrop?residents:town),...statues,hero] : [hero];
    if(landmark && game.zone==='town')ordered.push(landmark);
    const canStand=(tx,ty)=>isWalkable(game,tx,ty);
    const addCompanion=(active,pose)=>{
      const frame=companionFrame(active,pose);
      if(frame)ordered.push({kind:'companion',species:active.kind,frame,walking:pose.moving,
        x:(pose.x+.5)*TILE,y:(pose.y+.86)*TILE});
    };
    if(game.activeCompanion) {
      trail=localCompanionTrail(trail,game.player,game.zone+'/'+game.floor+'/'+game.seed,canStand);
      const progress=1-Math.min(1,Math.abs(trail.x-view.x)+Math.abs(trail.y-view.y));
      addCompanion(game.activeCompanion,companionStep(trail.from,trail.to,progress,game.player.facing,view.walking));
      if(game.supportCompanion)
        addCompanion(game.supportCompanion,companionStep(trail.supportFrom,trail.supportTo,progress,game.player.facing,view.walking));
    } else trail=null;
    hitAreas=[];
    chestHit=null;
    if(game.zone==='town') {
      if(!backdrop) {
        const lighting=season+'/'+period+'/'+Number(Boolean(game.relicClaims?.sword))+Number(Boolean(game.relicClaims?.shield))+'/'+statueShadowKey;
        if(lighting!==shadowKey) {
          const standing=town.filter(item=>item.kind!=='campfire' && (!item.relic || !game.relicClaims?.[item.relic]));
          shadowLayer=makeTownShadowLayer(mapWidth,mapHeight,period==='dusk'?'day':period,[...standing,...statues],images,item=>scenerySpriteName(images,item,season));
          shadowKey=lighting;
        }
        c.drawImage(shadowLayer,0,0);
        drawTownActorShadow(c,period,x,y,heroLook.body,heroLook.bodyRow,view.frame);
      } else footShadow(c,x,y,period);
      const perTile = new Map();
      for(const visitor of visitors.values()) {
        const p=samplePeerWalk(visitor,time);
        const peer=visitor.peer;
        if(peer.companion) {
          const [kind,variant,support,color]=peer.companion.split(':');
          addCompanion({kind,variant:Number(variant)},samplePeerCompanion(visitor,time,canStand));
          if(support)addCompanion({kind:support,variant:Number(color)},samplePeerCompanion(visitor,time,canStand,1));
        }
        const tileX=Math.round(p.x),tileY=Math.round(p.y);
        const key=tileX+','+tileY;
        const group=perTile.get(key) || [];
        group.push({kind:'visitor',peer,tileX,tileY,x:(p.x+.5)*TILE,y:(p.y+.86)*TILE,
          facing:p.facing,walking:p.moving,fishing:peer.fishing && p.x===peer.x && p.y===peer.y && !p.moving});
        perTile.set(key,group);
      }
      for(const group of perTile.values()) {
        const same=group[0].tileX===Math.round(view.x) && group[0].tileY===Math.round(view.y);
        group.sort((a,b)=>a.peer.id.localeCompare(b.peer.id));
        group.forEach((item,i)=>{
          if(same || group.length>1) item.x+=same ? (i%2===0?-1:1)*(14+Math.floor(i/2)*5) : (i-(group.length-1)/2)*10;
          const peer=item.peer;
          item.look=adventurerAppearance(images,peer.avatar,peer.shield,actorRow[item.facing]??0,peer.grade,null,liveLook(peer));
          item.frame=item.walking ? (Math.floor(time/130)%2)+1 : 0;
          if(backdrop)footShadow(c,item.x,item.y,period);
          else drawTownActorShadow(c,period,item.x,item.y,item.look.body,item.look.bodyRow,item.frame,true);
          ordered.push(item);
        });
      }
      dock?.walkers({game,view,hero,ordered,visitors,peerPosition:samplePeerWalk,time,reduceMotion});
    } else {
      drawAccessoryTracks(c,game,x,y,time,reduceMotion);
      drawTownActorShadow(c,'night',x,y,heroLook.body,heroLook.bodyRow,view.frame);
      const chest=visibleDungeonChest(game);
      if(chest) {
        const cx=(chest.x+.5)*TILE, cy=(chest.y+.86)*TILE;
        shadow(c,cx,cy-2,23,4,'#15212c85');
        ordered.unshift({kind:'chest',chest,x:cx,y:cy});
      }
    }
    // At a U-turn, and where players gather, keep faces and equipment readable.
    const players=ordered.filter(item=>item.kind==='hero' || item.kind==='visitor');
    for(const item of ordered) {
      if(item.kind!=='companion' && item.kind!=='tabby')continue;
      const nearby=players.filter(player=>Math.abs(player.x-item.x)<20 && Math.abs(player.y-item.y)<16);
      if(nearby.length)item.depth=Math.min(item.y,...nearby.map(player=>player.y-.1));
    }
    ordered.sort((a,b)=>(a.depth??a.y)-(b.depth??b.y));
    if(view.goal && game.path.length) indicator(()=>{
      const gx=view.goal.x*TILE+16, gy=view.goal.y*TILE+21;
      c.fillStyle='#fff1ad';
      [[-8,-3],[3,-3],[-8,4],[3,4]].forEach(([dx,dy])=>c.fillRect(gx+dx,gy+dy,5,2));
    });
    const occupiedStamps=[];
    for(const item of ordered) {
      if(stamps.size && (item.kind==='hero' || item.kind==='visitor'))
        positionStamp(item.kind==='hero'?'self':item.peer.id,item.x,item.y,occupiedStamps);
      if(item.x<cameraX-95 || item.x>cameraX+viewWidth+95 || item.y<cameraY || item.y>cameraY+viewHeight+140) continue;
      if(landmark && item===landmark) {
        landmark.draw(c,time,reduceMotion,period,backdrop && village.sanctuary);
        continue;
      }
      if(item.kind==='tabby'){dock.drawCat(c,item,{time,period,season,reduced:reduceMotion});continue;}
      if(item.kind==='companion') {
        const sheet=spriteForDraw(images,'actors',item.frame.sheet ?? 'companions');
        if(!sheet)continue;
        const px=Math.round(item.x),py=Math.round(item.y);
        const flying=['bat','wyvern','mirror-moth','fairy'].includes(item.species);
        const bounce=reduceMotion?0:Math.abs(Math.sin(time/(item.walking?83:215)))*(item.walking?3:flying?2:0);
        const lift=Math.round(bounce)+(flying?3:0);
        const width=item.walking && item.species==='gel' && lift<2?34:32;
        shadow(c,px,py-1,16,4,game.zone==='town'?'#33433248':'#10151d80');
        const paint=ctx=>ctx.drawImage(sheet,item.frame.sx,item.frame.sy,32,32,
          px-width/2,py-32-lift,width,32);
        if(game.zone==='dungeon') {
          paintCaveSprite(c,ground,px,py,36,40,paint);
          drawCaveForeground(c,ground,px,py,32);
        } else {
          paint(c);
          if(backdrop)occlude(c,ground,depths,item);
        }
        continue;
      }
      if(item.kind==='chest') {
        const left=Math.round(item.x-16),top=Math.round(item.y-30);
        paintCaveSprite(c,ground,item.x,item.y+2,32,32,lit=>{
          lit.drawImage(images.coffer,item.chest.opened?32:0,0,32,32,left,top,32,32);
        });
        drawCaveForeground(c,ground,item.x,item.y,32);
        chestHit={left:left+2,top:top+6,chest:item.chest};
        continue;
      }
      if(item.kind==='visitor') {
        const px=Math.round(item.x), py=Math.round(item.y);
        const {peer,look,frame}=item;
        drawAdventurer(c,images,look,item.fishing?null:peer.weapon,frame,px-(look.style?24:21),py-46,look.style?48:42,look.style?52:46,
          peer.shieldLevel,peer.weaponLevel);
        if(backdrop)occlude(c,ground,depths,item);
        if(item.fishing)drawRod(c,px,py,peer,time,reduceMotion);
        const text=Array.from(peer.name);const label=text.length>8?text.slice(0,7).join('')+'…':peer.name;
        c.font='bold 10px "BIZ UDGothic","Yu Gothic",sans-serif';
        const width=Math.max(21,Math.ceil(c.measureText(label).width)+8);
        const left=px-Math.floor(width/2);
        indicator(()=>{
          c.font='bold 10px "BIZ UDGothic","Yu Gothic",sans-serif';
          c.fillStyle='#284944';c.fillRect(left,py-57,width,13);
          c.fillStyle='#a5dcc6';c.fillRect(left,py-57,width,1);
          c.fillStyle='#f0fff1';c.textAlign='center';c.textBaseline='middle';c.fillText(label,px,py-50);
        });
        hitAreas.push({id:peer.id,left:Math.min(px-16,left),right:Math.max(px+16,left+width),top:py-58,bottom:py});
        continue;
      }
      if(item.kind!=='hero') {
        if(item.kind==='campfire') {
          if(backdrop && village.hearth)drawHearth(c,village.hearth,item,time,reduceMotion,period);
          else drawCampfire(c,images['campfire-flames'],item,time,reduceMotion);
          continue;
        }
        if(backdrop && item.site && village[item.kind]) {
          drawBronze(c,village[item.kind],item,period);
          continue;
        }
        if(item.relic && game.relicClaims?.[item.relic]) {
          // The socket remains visible where this traveler pulled out the relic.
          const px=Math.round(item.x),py=Math.round(item.y)-3;
          shadow(c,px,py,17,4,'#978b79');shadow(c,px,py,10,3,'#554d50');
          c.fillStyle='#d4bf95';c.fillRect(px-8,py,3,1);
          continue;
        }
        if(holiday && item.kind==='fountain') {
          drawPixelOffering(c,item.x,Math.round(item.y));
          continue;
        }
        scenery(c,images[scenerySpriteName(images,item,season)],item);
        if(!reduceMotion && item.kind==='tree' && (season==='spring' || season==='autumn'))fallingLeaf(c,item,season,time);
        continue;
      }
      const paintHero=target=>drawAdventurer(target,images,heroLook,
        view.fishing?null:heroGear?.weapon ?? (equipped?equipped.weapon?.gearId:game.weapon),view.frame,
        Math.round(x-(heroLook.style?24:22)),Math.round(y-48),heroLook.style?48:44,heroLook.style?52:48,
        heroGear?.shieldLevel ?? (equipped?equipped.shield?.level:game.shieldLevels?.[game.shield]),heroGear?.weaponLevel ?? equipped?.weapon?.level);
      if(game.zone==='dungeon'){
        paintCaveSprite(c,ground,x,y,heroLook.style?48:44,48,paintHero);
        drawCaveForeground(c,ground,x,y,heroLook.style?48:44);
      } else {
        paintHero(c);
        if(backdrop)occlude(c,ground,depths,item);
      }
      if(game.zone==='town' && view.fishing)drawRod(c,x,y,game.player,time,reduceMotion);
      if(!view.walking) indicator(()=>{
        const top=Math.round(y-55+(reduceMotion?0:Math.floor(time/450)%2));
        c.fillStyle='#6c5536';c.fillRect(Math.round(x-4),top+1,9,3);
        c.fillStyle='#ffdf8e';c.fillRect(Math.round(x-4),top,9,2);c.fillRect(Math.round(x-3),top+2,7,2);
        c.fillRect(Math.round(x-1),top+4,3,2);
      });
    }
    if(game.zone==='town') {
      if(!backdrop && !reduceMotion)townEffects(c,time);
      if(hasLight){
        for(const [phase,weight] of [[light.from,1-light.blend],[light.to,light.blend]]){
          if(phase==='day'||!weight)continue;
          if(!townLights.has(phase))townLights.set(phase,makeTownLight(phase,mapWidth,mapHeight,town));
          c.globalAlpha=weight;
          c.drawImage(townLights.get(phase),0,0);
        }
        c.globalAlpha=1;
        if(light.warmth)paintDusk(c,mapWidth,mapHeight,light.warmth);
      }
      if(backdrop) {
        for(const sign of villageSigns) {
          const overlaps=Math.abs(x-sign.x)<sign.width/2+13 && y>sign.y && y<sign.y+64;
          if(overlaps)c.globalAlpha=.32;
          plaque(c,sign);
          c.globalAlpha=1;
        }
      } else for(const sign of signs)marker(c,sign.x,sign.y,sign.width,sign.text);
      if(showDock){
        const sign=dock.sign;
        if(Math.abs(x-sign.x)<sign.width/2+13 && y>sign.y && y<sign.y+64)c.globalAlpha=.32;
        plaque(c,sign);
        c.globalAlpha=1;
      }
      for(const item of statues) {
        const overlaps=Math.abs(x-item.x)<item.plate.width/2+14 && y>item.y && y<item.y+item.plate.height+45;
        if(backdrop && overlaps)c.globalAlpha=.32;
        c.drawImage(item.plate.canvas,item.x-Math.floor(item.plate.width/2),item.y-6,item.plate.width,item.plate.height);
        c.globalAlpha=1;
      }
      for(const paint of indicators)paint();
    }
    c.setTransform(1,0,0,1,0,0);
    if(view.flash>0) {c.fillStyle='rgba(15,23,34,'+view.flash+')';c.fillRect(0,0,canvas.width,canvas.height);}
  }
  resize();
  return {draw,resize,toTile,setPeers,peerAt,showStamp,clearStamps};
}
