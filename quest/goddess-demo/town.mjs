import {createGame,isWalkable,maxHp,route,TOWN_TARGETS} from '../game-core.mjs?v=rare-cave-v1';
import {loadImages,makeField,paintPortrait} from '../field.mjs?v=rare-cave-v1';
import {paintGlyph} from '../glyphs.mjs?v=quest-music-v1';
import {townPeriodAt,townSeasonAt} from '../town-time.mjs?v=town-seasons-v1';
import {createDungeonMusic} from '../dungeon-music.mjs';
import {createBgmLibrary} from '../bgm-cache.mjs';
import {QUEST_MUSIC_TRACKS} from '../quest-music-tracks.mjs?v=town-fish-v1';
import {GEAR_CATALOG} from '../gear-catalog.mjs?v=doll-relic-v1';
import {COMPANIONS} from '../companions.mjs?v=rare-cave-v1';
import {createGoddessDemoStore,createGoddessDemoPlayer} from '../goddess-demo-state.mjs';
import {installGoddessUI} from '../goddess-ui.mjs';
import {createGoddessRift} from '../goddess-rift.mjs';

const $=id=>document.getElementById(id);
const prefsKey='hariai-quest:goddess-demo:town:v1';
function readPrefs() {
  try{return JSON.parse(localStorage.getItem(prefsKey)) || {};}catch{return {};}
}
const prefs=readPrefs(), store=createGoddessDemoStore();
const game=createGame({seed:1477});
const vectors={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
const keys={ArrowUp:'up',w:'up',ArrowDown:'down',s:'down',ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right'};
const season=townSeasonAt(), seasonNames={winter:'冬',spring:'春',summer:'夏',autumn:'秋'}, periodNames={day:'昼',morning:'朝',night:'夜'};
let preset=prefs.preset==='hero'?'hero':'adventurer', player, images, field, rings=0;
let motion=null,goal=null,arrival=null,stride=0,due=0,held='',queued='',raf=0,lastDraw=0;
const rift=createGoddessRift(()=>rings);
const landmarks={rift:rift.target,board:TOWN_TARGETS.board};
const board=$('raid-board'), bgm=$('bgm'), canvas=$('field');
let bgmOn=prefs.bgm!==false;
const library=createBgmLibrary({town:QUEST_MUSIC_TRACKS.town,goddess:new URL('../assets/goddess/goddess.mp3',import.meta.url).href});
const music=createDungeonMusic({library,onStatus(status){
  bgm.dataset.playback=status;
  bgm.title=bgmOn?'BGMオン'+(status==='error'?'（読み込み失敗）':''):'BGMオフ';
}});
function savePrefs(){
  try{localStorage.setItem(prefsKey,JSON.stringify({preset,position:game.player,bgm:bgmOn}));}catch{/* Read-only browser storage. */}
}
if(prefs.position && Object.hasOwn(vectors,prefs.position.facing) && isWalkable(game,prefs.position.x,prefs.position.y))game.player=prefs.position;
function say(line){$('message').textContent=line;}
const near=target=>Math.abs(game.player.x-target.x)+Math.abs(game.player.y-target.y)<=1;
function updateInspect(){
  const focus=Object.keys(landmarks).find(id=>near(landmarks[id]));
  $('inspect').disabled=!field || !focus;
  $('inspect').textContent=focus==='rift'?'異空間を調べる':focus==='board'?'掲示板を読む':'調べる';
}
function stopWalking(){
  game.path.length=0;held='';queued='';arrival=null;goal=null;motion=null;
}
function applyPlayer(){
  player=createGoddessDemoPlayer(preset);
  Object.assign(game,{grade:player.grade,gearLoadout:player.gearLoadout,equippedAccessories:player.equippedAccessories,
    activeCompanion:player.activeCompanion,supportCompanion:player.supportCompanion,avatar:preset==='hero'?'heroine':'hero'});
  const gear=player.gearLoadout;
  const gearText=piece=>GEAR_CATALOG[piece.gearId].name+' +'+piece.level;
  $('preset').value=preset;
  $('equipment').textContent=gearText(gear.weapon)+' ／ '+gearText(gear.shield);
  $('companion').textContent='主力　'+COMPANIONS[player.activeCompanion.kind].name+' ／ 相棒　'+COMPANIONS[player.supportCompanion.kind].name;
  // A wounded traveler makes the separation between town and raid HP visible in the demo.
  game.hp=Math.ceil(maxHp(game)*.75);
  $('town-health').textContent='街のHP　'+game.hp+' / '+maxHp(game);
  if(images)paintPortrait($('portrait'),images,gear.shield.gearId,game.avatar,gear.weapon.gearId,{grade:game.grade,shieldLevel:gear.shield.level,weaponLevel:gear.weapon.level});
  rings=store.view(player).community.rings;
}
const raid=installGoddessUI({store,getPlayer:()=>player,onScene(scene) {
  const fighting=scene==='battle';
  $('in-town').textContent=fighting?'0':'1';$('in-raid').textContent=fighting?'1':'0';
  music.setScene(fighting?'goddess':'town');
  rings=store.view(player).community.rings;
},onReturn(){
  rings=store.view(player).community.rings;
  say('森の入口に立っている。街の掲示板で今週の記録を読める。');
  updateInspect();
}});
const modalOpen=()=>raid.dialog.open || board.open;
function inspect(id) {
  stopWalking();savePrefs();
  if(id==='rift')raid.open();
  if(id==='board'){raid.renderBoard($('raid-board-content'));board.showModal();}
}
function resumeActive() {
  if(store.view(player).active){
    game.player={...rift.target,facing:'up'};inspect('rift');
  }
}
function navigate(target,id=null){
  if(!field || modalOpen())return;
  stopWalking();
  const path=route(game,target.x,target.y);
  if(!path){say('そこへは歩けない。木立の間や道を選ぼう。');return;}
  game.path=path;goal=target;arrival=id;
  if(id)say(id==='rift'?'道具屋の右手から、奥の森へ向かっている。':'広場の掲示板へ向かっている。');
  if(!path.length && id)inspect(id);
}
function move(dir,time){
  const [dx,dy]=vectors[dir],p=game.player;
  p.facing=dir;
  const x=p.x+dx,y=p.y+dy;
  if(!isWalkable(game,x,y))return;
  motion={x:p.x,y:p.y,start:time};stride=stride===1?2:1;
  p.x=x;p.y=y;updateInspect();
}
function draw(time){
  raf=requestAnimationFrame(draw);
  if(time-lastDraw<28 || document.hidden || modalOpen())return;
  lastDraw=time;
  if(time>=due){
    const dir=queued || held || game.path.shift();
    queued='';
    if(dir){move(dir,time);due=time+135;}
    else if(arrival){inspect(arrival);return;}
    else goal=null;
  }
  const p=motion?Math.min(1,(time-motion.start)/135):1;
  const period=townPeriodAt();
  $('town-period').textContent=seasonNames[season]+'・'+periodNames[period];
  field.draw(game,{townPeriod:period,townSeason:season,x:motion?motion.x+(game.player.x-motion.x)*p:game.player.x,
    y:motion?motion.y+(game.player.y-motion.y)*p:game.player.y,frame:p<.88?stride:0,walking:p<1,goal},time);
  if(p===1)motion=null;
}
$('to-rift').onclick=()=>navigate(rift.target,'rift');
$('to-board').onclick=()=>navigate(landmarks.board,'board');
$('inspect').onclick=()=>inspect(Object.keys(landmarks).find(id=>near(landmarks[id])));
$('close-board').onclick=()=>board.close();
$('preset').onchange=()=>{
  stopWalking();preset=$('preset').value;applyPlayer();savePrefs();resumeActive();
  say(player.name+'に切り替えた。冒険者ごとに1日1回挑戦できる。');
};
canvas.addEventListener('click',event=>{
  if(!field || modalOpen())return;
  const tile=field.toTile(event.clientX,event.clientY);
  for(const [id,target] of Object.entries(landmarks)){
    if(tile.x===target.x && tile.y===target.y){navigate(target,id);return;}
  }
  if(tile.x===20 && tile.y===2){navigate(rift.target,'rift');return;}
  navigate(tile);
});
window.addEventListener('keydown',event=>{
  if(!field || modalOpen() || event.altKey || event.ctrlKey || event.metaKey || event.target.closest('select'))return;
  const key=event.key.length===1?event.key.toLowerCase():event.key;
  if(keys[key]) {
    event.preventDefault();
    if(!event.repeat){held=queued=keys[key];game.path.length=0;arrival=goal=null;}
  }else if((key==='Enter' || key===' ') && !event.repeat && !event.target.closest('button') && !$('inspect').disabled){
    event.preventDefault();$('inspect').click();
  }
});
window.addEventListener('keyup',event=>{if(keys[event.key.toLowerCase()]===held || keys[event.key]===held)held='';});
window.addEventListener('blur',()=>{held=queued='';});
bgm.setAttribute('aria-pressed',String(bgmOn));
bgm.onclick=()=>{bgmOn=!bgmOn;bgm.setAttribute('aria-pressed',String(bgmOn));music.setEnabled(bgmOn);if(bgmOn)music.unlock();savePrefs();};
for(const type of ['pointerdown','keydown'])window.addEventListener(type,event=>{if(event.isTrusted && bgmOn)music.unlock();},{capture:true});
document.addEventListener('visibilitychange',()=>{music.setVisible(!document.hidden);if(document.hidden){held=queued='';savePrefs();}});
window.addEventListener('storage',()=>{rings=store.view(player).community.rings;if(board.open)raid.renderBoard($('raid-board-content'));});
window.addEventListener('pagehide',()=>{savePrefs();music.setVisible(false);cancelAnimationFrame(raf);});
window.addEventListener('pageshow',event=>{if(event.persisted && field){music.setVisible(!document.hidden);raf=requestAnimationFrame(draw);}});
try {
  for(const node of document.querySelectorAll('canvas[data-glyph]'))paintGlyph(node);
  applyPlayer();
  images=await loadImages(season);
  field=makeField(canvas,images,{landmark:rift});applyPlayer();
  new ResizeObserver(()=>field.resize()).observe(canvas);
  $('loading').hidden=true;$('to-rift').disabled=false;$('to-board').disabled=false;updateInspect();
  music.setScene('town');music.setVisible(!document.hidden);music.setEnabled(bgmOn);
  draw(performance.now());resumeActive();
} catch(error) {
  $('loading').hidden=false;$('loading').textContent='街を開けませんでした。ブラウザの保存を許可して、再読み込みしてください。';
  console.error(error);
}
