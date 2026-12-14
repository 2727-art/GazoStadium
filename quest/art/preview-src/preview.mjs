import {loadImages,makeField,loadTownSeasonImages} from '../../field.mjs';
import {createGame,beginExpedition,step,tickPath,walkTo,isWalkable,getFishingWater,TOWN_TARGETS,activeStatueTargets} from '../../game-core.mjs?v=goddess-v1';
import {createGoddessRift} from '../../goddess-rift.mjs';
import {paintGlyph} from '../../glyphs.mjs';
import {townSeasonAt} from '../../town-time.mjs';

const by=id=>document.getElementById(id);
const canvas=by('field');
paintGlyph(by('logo'),'crest');paintGlyph(by('pin'),'pin');
let season=townSeasonAt(),mode='new';
const all=await loadImages(season,{initialPeriod:'day',initialSeason:season,resolveAsset:name=>art[name.split('?')[0]]});
await Promise.all(['spring','autumn','winter'].map(name=>loadTownSeasonImages(all,name)));
const regular={...all,limestone:null,village:null};
const rings=by('rings');
const landmark=createGoddessRift(()=>Number(rings.value));
let field=makeField(canvas,all,{landmark});
const hint=by('info').textContent;
const locations=[[2,10],[3,10],[4,11],[6,12],[7,12],[8,13],[9,14]].map(([x,y])=>({x,y}));
locations.forEach((_,i)=>by('spot').add(new Option((i+1)+' / 7',i)));
by('spot').add(new Option('なし','off'));
by('spot').value='0';
function showcase(){
 g.statues=by('bronze').value==='pair'?[{kind:'challenge',name:'リン'},{kind:'harvest',name:'アオ'}]:
   by('bronze').value==='dual'?[{kind:'dual',name:'リン'}]:[];
 const spot=locations[by('spot').value];
 riverEvent=spot?{water:spot}:null;
 by('route').querySelector('[value="fish"]').disabled=!spot;
 by('route').querySelector('[value="statue"]').disabled=!g.statues.length;
}
function navigate(target){
 if(!target)return;
 held=queued='';fishing=false;
 goal=walkTo(g,target.x,target.y)?target:null;
 by('info').textContent=goal?hint:'ここには移動できません。';
}
by('route').onchange=()=>{
 const id=by('route').value;
 by('route').value='';
 navigate(id==='fish'?riverEvent?.water:id==='statue'?activeStatueTargets(g)[0]:TOWN_TARGETS[id]);
};
by('bronze').onchange=()=>{
 reset();g.path=[];showcase();
 // If a new plinth occupies the old tile, step to the plaque below it.
 if(!isWalkable(g,g.player.x,g.player.y))g.player.y++;
};
by('spot').onchange=()=>{fishing=false;by('info').textContent=hint;showcase()};
const notices={
 goddess:'無名の女神　森の異空間に到着しました。',
 campfire:'川辺の焚き火　ここで釣った魚を焼けます。',
 stadium:'この先は貼り合いスタジアムです。',
 statue:'牧場の銅像　首位の冒険者の名が刻まれています。',
};
function arrival(evt){
 if(evt?.type==='fishing') {
   const w=getFishingWater(g.player);
   return riverEvent && w?.x===riverEvent.water.x && w?.y===riverEvent.water.y?'金色の釣り場に到着しました。':'川に釣り糸を垂らしました。';
 }
 return notices[evt?.type] || hint;
}
const peers=[
 {id:'1',name:'リン',x:8,y:8,facing:'right',avatar:'heroine',grade:3,weapon:'frost-fang',shield:'astral-crown'},
 {id:'2',name:'アオ',x:14,y:9,facing:'left',avatar:'hero',grade:5,weapon:'dawn-brand',shield:'mirror-ice'},
 {id:'3',name:'ナギ',x:5,y:12,facing:'right',avatar:'heroine',grade:1,shield:'wood',fishing:true}
];
let period='day',moving=null,goal=null,held='',queued='',last=0,next=0,leg=1,party=false,fishing=false;
let g=createGame({seed:6}),riverEvent=null;
showcase();
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
const keys={ArrowRight:'right',ArrowLeft:'left',ArrowUp:'up',ArrowDown:'down',w:'up',a:'left',s:'down',d:'right'};
function select(kind,value){
 for(const el of document.querySelectorAll('[data-'+kind+']'))el.setAttribute('aria-pressed',el.dataset[kind]===value);
}
function sync(){
 select('zone',g.zone);
 select('time',period);
 select('season',season);
 const cave=g.zone==='dungeon';
 by('details').hidden=cave;
 for(const btn of document.querySelectorAll('[data-time],#party'))btn.disabled=cave;
 for(const btn of document.querySelectorAll('[data-season]'))btn.disabled=cave;
 by('where').textContent=cave?'鉱石の洞窟　地下'+g.floor+'階':'こもれびの街';
 field.setPeers(party && !cave?peers:[]);
}
function reset(){
 held=queued='';moving=goal=null;next=0;fishing=false;by('info').textContent=hint;
}
for(const el of document.querySelectorAll('[data-mode]'))el.onclick=()=>{
 mode=el.dataset.mode;
 select('mode',mode);
 field=makeField(canvas,mode==='new'?all:regular,{landmark});
 sync();
};
for(const el of document.querySelectorAll('[data-season]'))el.onclick=()=>{season=el.dataset.season;sync()};
for(const el of document.querySelectorAll('[data-time]'))el.onclick=()=>{period=el.dataset.time;sync()};
for(const el of document.querySelectorAll('[data-zone]'))el.onclick=()=>{
 reset();g=createGame({seed:6});showcase();if(el.dataset.zone==='dungeon')beginExpedition(g,6);
 sync();
};
by('party').onclick=()=>{party=!party;by('party').setAttribute('aria-pressed',party);sync()};
window.onkeydown=e=>{
 if(e.target.tagName==='SELECT')return;
 const k=keys[e.key];if(!k||e.metaKey||e.altKey||e.ctrlKey)return;
 e.preventDefault();if(e.repeat)return;
 g.path=[];goal=null;queued=held=k;
};
window.onkeyup=e=>{if(keys[e.key]===held)held=''};
window.onblur=()=>{held=queued=''};
canvas.onclick=e=>{
 canvas.focus({preventScroll:true});held=queued='';
 navigate(field.toTile(e.clientX,e.clientY));
};
function draw(t){
 if(!canvas.isConnected)return;
 requestAnimationFrame(draw);
 if(t-last<23)return;
 last=t;
 if(t>=next && (queued||held||g.path.length)){
  const {x,y}=g.player,zone=g.zone,level=g.floor;
  g.stepsToEncounter=Infinity;
  const evt=queued||held?step(g,queued||held):tickPath(g);
  queued='';fishing=evt?.type==='fishing';
  if(!g.path.length)by('info').textContent=arrival(evt);
  if(zone!==g.zone || level!==g.floor){reset();sync()}
  else if(x!==g.player.x || y!==g.player.y){
   moving={x,y,t};leg=3-leg;
  } else moving=null;
  next=t+150;
 }
 const p=moving&&!reduced?Math.min(1,(t-moving.t)/150):1;
 const x=moving?moving.x+(g.player.x-moving.x)*p:g.player.x;
 const y=moving?moving.y+(g.player.y-moving.y)*p:g.player.y;
 field.draw(g,{x,y,frame:p<.87?leg:0,walking:p<1,townPeriod:period,townSeason:season,fishing,riverEvent,goal,flash:0},t);
 if(p===1)moving=null;
}
new ResizeObserver(()=>field.resize()).observe(canvas);
sync();requestAnimationFrame(draw);
