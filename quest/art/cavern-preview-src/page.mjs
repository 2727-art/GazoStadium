import THREE from '../../cavern/vendor/three.min.js';
import {loadImages,makeField} from '../../field.mjs?v=quest-cavern-1';
import {equippedLook} from '../../wardrobe-look.mjs?v=quest-cavern-1';
import {createGame,step,tickPath,walkTo} from '../../game-core.mjs?v=quest-cavern-1';
import {FORMS,makeLayout} from './layouts.mjs';
import {loadCavern,makeCavern} from '../../cavern/view.mjs';

const by=id=>document.getElementById(id),query=new URLSearchParams(location.search);
const stage=by('stage'),say=text=>{by('say').textContent=text;};
const blank='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const images=await loadImages('summer',{initialPeriod:'day',initialSeason:'summer',resolveAsset:name=>art[name.split('?')[0]]??blank});
const flat=makeField(by('flat'),images,{});
const assets=await loadCavern(name=>art['cavern/'+name]);
let quality=query.get('quality')||'high',deep=null;
function openDeep() {
  const old=by('deep'),canvas=old.cloneNode();old.replaceWith(canvas);
  deep?.renderer.dispose();deep?.renderer.forceContextLoss();
  deep=makeCavern(canvas,{THREE,assets,images,quality,power:query.get('power')||'high-performance'});
  if(!deep)say('この端末はWebGL 2に対応していないため、今の表示だけを出しています。');
  listen(canvas,()=>deep);
}
const pet={kind:'gel',variant:0};
const game=createGame({seed:Number(query.get('seed')||4)});
// The live game hands over the worn gear as well, which selects another sheet.
game.visibleGear=equippedLook({weapon:{gearId:'wood-sword'},shield:{gearId:'wood-shield'}});
let tour=0,goal=null,motion=null,leg=0,nextStep=0,turned=-1000,frames=[],zoomed=false;
const tours={rooms:[[4,5],[77,5],[12,3],[901,8],[33,6]],cave:[[11,2],[12,2],[13,2],[14,2],[15,2]],nest:[[21,5],[22,5],[23,5],[24,5],[25,5]],chasm:[[31,9],[32,9],[33,9],[34,9],[35,9]],
  lake:[[41,4],[42,4],[43,4],[44,4],[45,4]],funnel:[[51,6],[52,6],[53,6],[54,6],[55,6]],hollow:[[61,7],[62,7],[63,7],[64,7],[65,7]],temple:[[71,10],[72,10],[73,10],[74,10],[75,10],[76,10]]};
const words={rooms:'今の形：四角い部屋6つを通路でつないだ、本編と同じ地形です。',cave:'自然の洞窟：部屋の区切りがなく、広さが場所ごとに変わります。',
  nest:'蟻の巣：小部屋を細い道がつなぎ、輪になって戻れます。',chasm:'大きな裂け目：向こう岸へは2本の橋のどちらかで渡ります。',
  lake:'地底湖：岸が2つに分かれ、島づたいに向こう岸へ渡ります。',funnel:'すり鉢の縦穴：石段で2段下りた底に、次の階段があります。',
  hollow:'大空洞：仕切りのない広い空間に、大きな石筍と水晶が立ちます。',temple:'沈んだ神殿：左右対称の遺跡です。広間は4種類あり、崩れ方は毎回変わります。'};
let form='rooms';
// The live rules move the traveler; only the plan of the floor is replaced.
function lay(stair) {
  if(form!=='rooms')game.dungeon=makeLayout(form,game.seed,game.floor);
  game.player={...game.dungeon[stair],facing:'down'};game.arrivalStair=stair;
}
function enter(seed,floor,stair='up') {
  Object.assign(game,{zone:'dungeon',seed:seed+FORMS.findIndex(f=>f.id===form)*100000,floor,entryFloor:1,path:[],battle:null});
  game.discoveredChests=new Set();game.lootedSources=new Set();
  game.dungeon=makeLayout(form,game.seed,floor);lay(stair);
  motion=goal=null;turned=performance.now();
}
function arrive(event) {
  if(!event)return;
  if(event.type==='return'){enter(game.seed-FORMS.findIndex(f=>f.id===form)*100000,Math.max(1,game.floor||1));say('ここから先は街です。試作では同じ階に戻ります。');return;}
  if(event.type==='descend'||event.type==='ascend'){lay(event.type==='descend'?'up':'down');motion=goal=null;turned=performance.now();say('地下'+game.floor+'階に着いた。');return;}
  if(event.discoveredChest||event.type==='discoverChest'){goal=null;say('宝箱を見つけた。隣でタップすると開きます。');}
  else if(event.type==='loot')say('宝箱を開けた。試作なので中身は手に入りません。');
}
const held=new Map(),keys={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',w:'up',s:'down',a:'left',d:'right'};
addEventListener('keydown',e=>{const d=keys[e.key];if(!d||e.ctrlKey||e.metaKey)return;e.preventDefault();held.set(e.key,d);game.path.length=0;goal=null;});
addEventListener('keyup',e=>held.delete(e.key));addEventListener('blur',()=>held.clear());
function listen(canvas,view) {
  canvas.addEventListener('click',e=>{
    canvas.focus({preventScroll:true});const target=view()?.toTile(e.clientX,e.clientY);if(!target)return;
    held.clear();goal=walkTo(game,target.x,target.y)?target:null;
    if(!goal)say('そこへは歩いて行けません。');
  });
}
listen(by('flat'),()=>flat);openDeep();
function loop(time) {
  requestAnimationFrame(loop);
  if(time>=nextStep) {
    const direction=[...held.values()].at(-1);
    if(direction||game.path.length) {
      const before={x:game.player.x,y:game.player.y},floor=game.floor;
      game.stepsToEncounter=9999;
      const event=direction?step(game,direction):tickPath(game);
      if(game.floor===floor&&(before.x!==game.player.x||before.y!==game.player.y)){motion={...before,start:time};leg=leg===1?2:1;}
      arrive(event);nextStep=time+150;
      if(!game.path.length&&!direction)goal=null;
    }
  }
  const p=motion?Math.min(1,(time-motion.start)/150):1;
  const view={x:motion?motion.x+(game.player.x-motion.x)*p:game.player.x,y:motion?motion.y+(game.player.y-motion.y)*p:game.player.y,
    frame:motion&&p<.87?leg:0,walking:Boolean(motion&&p<1),flash:Math.max(0,.62-(time-turned)/340),goal};
  const shown=stage.dataset.view;
  if(shown!=='new')flat.draw(game,view,time);
  if(shown!=='old')deep?.draw(game,view,time);
  if(p===1)motion=null;
  frames.push(time);if(frames.length>90)frames.shift();
  if(frames.length===90&&Math.floor(time/600)!==Math.floor(frames.at(-2)/600)) {
    const s=deep?.stats,fps=89000/(frames.at(-1)-frames[0]);
    by('meter').textContent=fps.toFixed(0)+' コマ/秒'+(s&&shown!=='old'?'　2.5Dの描画 '+s.width+'×'+s.height+'　三角形 約'+Math.round(s.triangles/1e4)+'万枚':'');
  }
}
const fit=()=>{flat.resize();deep?.resize();};
new ResizeObserver(fit).observe(stage);
function choose(name,value) {
  stage.dataset[name]=value;
  for(const button of document.querySelectorAll('[data-'+name+']'))if(button!==stage)button.setAttribute('aria-pressed',String(button.dataset[name]===value));
  frames=[];requestAnimationFrame(fit);
}
for(const name of ['view','device','quality'])for(const button of document.querySelectorAll('button[data-'+name+']'))
  button.addEventListener('click',()=>{choose(name,button.dataset[name]);if(name==='quality'&&quality!==button.dataset.quality){quality=button.dataset.quality;openDeep();deep?.setZoom(zoomed?1.75:1);}});
by('wide').onclick=()=>{zoomed=!zoomed;deep?.setZoom(zoomed?1.75:1);by('wide').setAttribute('aria-pressed',String(zoomed));};
by('pet').onclick=()=>{game.activeCompanion=game.activeCompanion?null:pet;by('pet').setAttribute('aria-pressed',String(Boolean(game.activeCompanion)));};
by('next').onclick=()=>{tour=(tour+1)%tours[form].length;enter(...tours[form][tour]);say('地下'+game.floor+'階　同じ形でも、地形は毎回変わります。');};
function shape(id,seed,floor) {
  form=id;tour=0;enter(seed??tours[id][0][0],floor??tours[id][0][1]);say(words[id]);
  for(const button of by('forms').children)button.setAttribute('aria-pressed',String(button.dataset.form===id));
}
for(const f of FORMS) {
  const button=document.createElement('button');button.dataset.form=f.id;button.textContent=f.name;button.onclick=()=>shape(f.id);by('forms').append(button);
}
choose('view',query.get('view')||'both');choose('device',query.get('device')||(innerWidth<830?'phone':'pc'));choose('quality',quality);
game.activeCompanion=pet;
if(query.has('zoom'))deep?.setZoom(Number(query.get('zoom')));
const first=FORMS.find(f=>f.id===query.get('form'))?.id??'cave',asked=name=>query.has(name)?Number(query.get(name)):undefined;
shape(first,asked('seed'),asked('floor'));
if(query.has('at')){const [x,y]=query.get('at').split(',').map(Number);game.player={x,y,facing:'down'};}
globalThis.trial={game,shape,get form(){return form;},get deep(){return deep;},flat,enter};
requestAnimationFrame(loop);
