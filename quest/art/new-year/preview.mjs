import {mochi} from '../../new-year.mjs';
import {loadImages,makeField} from '../../field.mjs';
import {createGame,step,tickPath,walkTo,walkToLandmark,TOWN_TARGETS} from '../../game-core.mjs?v=quest-cavern-1';
import {createGoddessRift} from '../../goddess-rift.mjs';
import {loadScenery} from '../../komorebi.mjs?v=quest-cavern-1';

const $=id=>document.getElementById(id);
const canvas=$('field'), dialog=document.querySelector('dialog'), info=$('info'), hint=info.textContent;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile=matchMedia('(max-width:569px)');
const asset=file=>art[file.split('?')[0]];
const festive=file=>art[file.replace(/^komorebi\/(winter-|depth)/,'festive/$1')] || asset(file);

// Both versions use the same winter snow and clock. Keep each depth pass with
// its own scenery so the walker can pass behind the torii and the plum trees.
async function load() {
  const [images,newYear]=await Promise.all([
    loadImages('summer',{initialPeriod:'day',initialSeason:'winter',resolveAsset:asset}),
    loadScenery('day',festive,'winter')
  ]);
  for (const scene of [images.village,newYear.village]) {
    await Promise.all(['morning','night'].map(period=>scene.request(period,'winter')));
    if (!['morning','day','night'].every(p=>scene.view(p,'winter'))) throw Error('Missing winter plate');
  }
  return {normal:images,new:{...images,village:newYear.village}};
}

const wishes=[
  ['大吉','今年いちばんの宝箱は、\nいつもの道の、もう一歩先。'],
  ['中吉','迷ったら、焚き火のそばへ。\n話の合う旅人に会える予感。'],
  ['吉','橋の上で少しひと休み。\n川面に金のうろこが光るかも。'],
  ['小吉','急がず、盾を磨くと吉。\n次の一撃をしのぐお守りに。'],
  ['大吉','新しい仲間と歩けば、\n見慣れた森にも宝あり。'],
  ['吉','朝一番の扉を開こう。\n宿屋に焼きたてのパンの香り。'],
];
let lastWish=-1;
function fortune(){
  const index=lastWish<0 ? Math.floor(Math.random()*wishes.length) :
    (lastWish+1+Math.floor(Math.random()*(wishes.length-1)))%wishes.length;
  lastWish=index;
  [$('rank').textContent,$('wish').textContent]=wishes[index];
  dialog.showModal();
}

const sites={
  inn:'宿屋',shop:'道具屋',forge:'鍛冶屋',guild:'ギルド',board:'掲示板',enter:'洞窟の入口',
  ranch:'お貢ぎ牧場',stadium:'貼り合いスタジアムへの道',goddess:'森の異空間',relics:'川辺の遺物',
  fountain:'噴水広場',campfire:'川辺の焚き火',fishing:'川辺の釣り場'
};
const keys={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',
            w:'up',s:'down',a:'left',d:'right'};
function start(scenes){
  const game=createGame({seed:6});
  let look='new',period='day',follow=mobile.matches;
  let held='',queued='',goal=null,moving=null,leg=1,next=0,last=0,fishing=false;
  const landmark=createGoddessRift(()=>2);
  // At phone sizes the full view is optional. The walk view follows each step.
  const frameWidth=width=>follow ? Math.min(455,Math.max(330,Math.round(width*1.08))) : 768;
  const make=()=>makeField(canvas,scenes[look],{landmark,frameWidth,plaza:look==='new'?mochi:null});
  let field=make();
  function resize(){
    canvas.dataset.follow=String(follow);
    $('zoom').querySelector('span').textContent=follow?'全景':'拡大';
    $('plus').style.display=follow?'none':'';
    field.resize();
  }
  resize();
  new ResizeObserver(()=>field.resize()).observe(canvas);
  $('zoom').onclick=()=>{follow=!follow;resize();};
  mobile.addEventListener('change',()=>{follow=mobile.matches;resize();});
  function release(){held=queued='';}
  function select(group,value){
    for(const el of document.querySelectorAll('[data-'+group+']')) {
      el.setAttribute('aria-pressed',String(el.dataset[group]===value));
    }
  }
  for(const el of document.querySelectorAll('[data-period]'))el.onclick=()=>{
    period=el.dataset.period;
    select('period',period);
  };
  for(const el of document.querySelectorAll('[data-look]'))el.onclick=()=>{
    look=el.dataset.look;
    select('look',look);
    $('seal').textContent=look==='new'?'迎春':'冬景';
    $('fortune').querySelector('span').textContent=look==='new'?'おみくじ':'噴水へ';
    $('bridge').querySelector('span').textContent=look==='new'?'鳥居へ':'橋へ';
    field=make();
    info.textContent=hint;
  };
  function go(tile){
    release();fishing=false;
    const plaza=tile.x===TOWN_TARGETS.fountain.x && tile.y===TOWN_TARGETS.fountain.y;
    const ok=plaza ? walkToLandmark(game,'fountain') : walkTo(game,tile.x,tile.y);
    goal=ok?tile:null;
    info.textContent=ok ? hint : 'ここには移動できません。';
    canvas.focus({preventScroll:true});
  }
  canvas.onclick=e=>go(field.toTile(e.clientX,e.clientY));
  $('fortune').onclick=()=>go(TOWN_TARGETS.fountain);
  $('bridge').onclick=()=>go({x:5,y:13});
  window.addEventListener('keydown',e=>{
    const direction=keys[e.key];
    if(dialog.open||!direction||e.ctrlKey||e.altKey||e.metaKey)return;
    e.preventDefault();
    if(e.repeat)return;
    game.path.length=0;goal=null;
    held=queued=direction;
  });
  window.addEventListener('keyup',e=>{if(keys[e.key]===held)held='';});
  window.addEventListener('blur',release);
  function advance(t){
    const {x,y}=game.player;
    const event=queued||held?step(game,queued||held):tickPath(game);
    queued='';
    const action=event?.type;
    // Keep the trial inside town, with no dungeon session or external route.
    if(action==='enter'){
      Object.assign(game,createGame({seed:6}));
      game.player={x:TOWN_TARGETS.gate.x,y:TOWN_TARGETS.gate.y+1,facing:'up'};
      release();
    }
    fishing=action==='fishing';
    if(!game.path.length) {
      info.textContent=sites[action]?sites[action]+'に着きました。':hint;
      if(goal?.x===5 && goal.y===13)info.textContent=look==='new'?'雪をかぶった鳥居をくぐりました。':'川にかかる橋に着きました。';
      if(look==='new' && action==='fountain'){
        release();
        info.textContent='鏡餅のある広場に着きました。';
        fortune();
      }
      goal=null;
    }
    if(x!==game.player.x || y!==game.player.y){
      moving={x,y,t};leg=3-leg;
    } else moving=null;
    next=t+150;
  }
  function draw(t) {
    requestAnimationFrame(draw);
    if(t-last<23)return;
    last=t;
    if(!dialog.open && t>=next && (held||queued||game.path.length)) advance(t);
    const p=moving&&!reduced?Math.min(1,(t-moving.t)/150):1;
    const x=moving?moving.x+(game.player.x-moving.x)*p:game.player.x;
    const y=moving?moving.y+(game.player.y-moving.y)*p:game.player.y;
    field.draw(game,{x,y,frame:p<.87?leg:0,walking:p<1,townPeriod:period,townSeason:'winter',fishing,goal,flash:0},t);
    if(p===1)moving=null;
  }
  draw(performance.now()+25);
  $('loading').hidden=true;
}

load().then(start).catch(error=>{
  console.error(error);
  $('loading').textContent='街の読み込みに失敗しました。もう一度ファイルを開いてください。';
});
