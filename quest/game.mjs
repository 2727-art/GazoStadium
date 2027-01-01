import {TERRAIN,createGame,maxHp,setGearLoadout,restoreExpedition,resumeFishingShore,getInteraction,interact,step,tickPath,TOWN_TARGETS,walkTo,walkToLandmark,visibleDungeonChest,activeStatueTargets} from './game-core.mjs?v=quest-cavern-1';
import {createBattle,lootText,restoredCompanionNotice} from './battle.mjs?v=quest-cavern-1';
import {GEAR_SLOTS} from './gear-catalog.mjs?v=quest-cavern-1';
import {equippedLook,legacyHand} from './wardrobe-look.mjs?v=quest-cavern-1';
import {createDungeonSfx} from './dungeon-sfx.mjs?v=quest-cavern-1';
import {createRiverSfx} from './river-sfx.mjs?v=river-sfx-v1';
import {loadImages, loadTownSeasonImages, makeField, paintAvatarPreview, paintPortrait} from './field.mjs?v=quest-cavern-1';
import {withCavern} from './cavern/stage.mjs?v=quest-cavern-1';
import {drawStair} from './dungeon-scenery.mjs?v=quest-cavern-1';
import {townNow,townLightAt,townPeriodAt,townSeasonAt} from './town-time.mjs?v=town-seasons-v1';
import {getRiverEvent} from './river-event.mjs';
import {paintGlyph} from './glyphs.mjs?v=quest-music-v1';
import {createBgmLibrary} from './bgm-cache.mjs';
import {createDungeonMusic} from './dungeon-music.mjs?v=goddess-v1';
import {QUEST_MUSIC_TRACKS} from './quest-music-tracks.mjs?v=goddess-v1';
import {createTownLobby} from './town-lobby.mjs?v=quest-cavern-1';
import {createQuestShop} from './quest-shop.mjs?v=quest-cavern-1';
import {createDungeonWalk} from './dungeon-walk.mjs?v=quest-cavern-1';
import {displayGear,visualGear} from './forge.mjs?v=quest-cavern-1';
import {installTownNotices} from './noticeboard.mjs?v=quest-cavern-1';
import {createGoddessRift} from './goddess-rift.mjs?v=quest-cavern-1';
import {installGoddessUI} from './goddess-ui.mjs?v=quest-cavern-1';
import {createGoddessStore} from './goddess-network.mjs?v=quest-cavern-1';
import {createNewYearUI} from './new-year-ui.mjs?v=ny27-1';
import {newYearDay,todayFortune} from './new-year.mjs?v=ny27-1';

const $ = id => document.getElementById(id);
const canvas = $('field');
const periodLabel = $('town-period');
const periodNames = {morning:'朝',day:'昼',dusk:'夕暮れ',night:'夜'};
const seasonNames = {spring:'春',summer:'夏',autumn:'秋',winter:'冬'};
let displayedTownPeriod = null, displayedTownLight = null, lastTownSecond = null;
let displayedTownSeason = 'summer', lastTownMinute = null, loadingSeason = false;
const forgeDialog = $('forge-dialog');
const innDialog = $('inn-dialog');
const campfireDialog = $('campfire-dialog');
const helpDialog = $('help-dialog');
const characterDialog = $('character-dialog');
const fishingDialog=$('fishing-dialog'),boardDialog=$('board-dialog');
const notices=installTownNotices({onGoddessBoard(container,board){
  rememberSeal(board);goddess.renderBoard(container,board);
}});
const enableHarbor=!window.lakeLink&&(['localhost','127.0.0.1'].includes(location.hostname)
  ? new URLSearchParams(location.search).has('firebaseEmulators') : location.protocol==='https:');
let dock;
let openDialogs=[];
for(const dialog of [fishingDialog,innDialog])dialog.addEventListener('close',()=>lobby?.publish());
const characterOptions = [...characterDialog.querySelectorAll('[data-avatar]')];
const gradeAppearance = $('grade-appearance');
const gradeCanvases = [...gradeAppearance.querySelectorAll('[data-grade-avatar]')];
const appearanceGrade = $('appearance-grade'), appearanceFacing = $('appearance-facing');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const previewStrides = [0, 1, 0, 2];
let lastPreviewFrame = -1;
const saveKey = 'hariai.quest.v1';
const keyboard = {ArrowUp:'up',w:'up',ArrowLeft:'left',a:'left',ArrowDown:'down',s:'down',ArrowRight:'right',d:'right'};
const duration = 150;

function readSave() {
  try { return JSON.parse(localStorage.getItem(saveKey)) || {}; }
  catch { return {}; }
}
const saved = readSave();
const game = createGame({shield:saved.shield,weapon:saved.weapon,avatar:saved.avatar,seed:saved.seed});
let armoryOwner=saved.armoryOwner || '';
let legacyShield=saved.armoryVersion===1?saved.legacyShield===true:(saved.shield==='iron' || saved.forge===true);
const localIron=uid=>legacyShield && (!uid || !armoryOwner || armoryOwner===uid);
const record = {forge:saved.forge===true,cave:saved.cave===true};
let soundOn=saved.sound===true, audio, assets, field;
const soundButtons=document.querySelectorAll('[data-sfx-toggle]');
const dungeonSfx=createDungeonSfx({getContext:soundContext,isEnabled:()=>soundOn && !document.hidden});
const riverSfx=createRiverSfx({getContext:soundContext,isEnabled:()=>soundOn && fishingDialog.open && !document.hidden,fallback:dungeonSfx});
let bgmOn=saved.bgm!==false, bgmPlayback='idle';
const bgmButtons=document.querySelectorAll('[data-bgm-toggle]');
const bgmLibrary=createBgmLibrary(QUEST_MUSIC_TRACKS);
const music=createDungeonMusic({library:bgmLibrary,onStatus(status){
  bgmPlayback=status;
  updateMusicButtons();
}});
const battleDialog=$('battle-dialog');
let lobby, commerce;
const newYearUI=createNewYearUI({openDialog});
let festival=todayFortune(townNow()),fortuneDay=newYearDay(townNow());
newYearUI.sync(festival);
function syncFortune(now,view) {
  const previous=festival;
  fortuneDay=newYearDay(now);
  festival=todayFortune(now,view?.newYear);
  game.newYearRank=festival?.rank ?? null;
  if(previous?.day===festival?.day && previous?.rank===festival?.rank)return;
  newYearUI.sync(festival);
  if(previous && previous.day!==festival?.day && $('message-source').textContent==='新春のご利益') {
    if(festival)message('日付が変わりました。広場で今日のおみくじを引けます。','新春のご利益');
    else message('新春の催しが終わり、広場に噴水が戻りました。');
  }
  paintTownPeriod();
  if(field && game.zone==='town')renderPlaces();
  updateAction();
}
function checkNewYear(now=townNow()) {
  if(fortuneDay===newYearDay(now))return;
  syncFortune(now,commerce?.current());
  commerce?.render();
}
async function visitOffering() {
  stopWalking();
  const day=festival?.day;
  const pending=commerce.syncing();
  if(pending)await pending;
  checkNewYear();
  if(!festival || festival.day!==day || game.zone!=='town' || dialogOpen())return;
  if(!commerce.send({action:'newYear',day})){
    message('街との通信を確認して、もう一度鏡餅を調べてください。','新春のご利益');
    return;
  }
  message(festival.rank?'鏡餅に手を合わせた。':'今日のおみくじを引いています…','新春のご利益');
}
let sealRings=0,sealWeek=null;
function rememberSeal(view) {
  if(view?.community){sealRings=view.community.rings;sealWeek=view.weekStart;}
}
const goddessStore=createGoddessStore();
const rift=createGoddessRift(()=>sealWeek===null || goddessStore.now()>=sealWeek+7*86400000?0:sealRings);
function setGoddessActivity(active) {
  if(Boolean(game.goddessBattle)===active)return;
  game.goddessBattle=active;
  if(active){stopWalking();game.player={...TOWN_TARGETS.goddess,facing:'up'};}
  lobby?.refreshActivity();lobby?.syncZone();syncTownOffer();syncMusicScene();
}
const goddess=installGoddessUI({store:goddessStore,getPlayer:()=>({id:commerce?.current()?.ownerUid}),openDialog,
  visitAltar:command=>commerce.atAltar(command),
  knownActive:()=>Boolean(game.goddessBattle),onScene:scene=>setGoddessActivity(scene==='battle'),
  onRender(view){if(view){rememberSeal(view);setGoddessActivity(Boolean(view.active));}syncTownOffer();},
  onReturn(){openDialogs=openDialogs.filter(other=>other.open);syncTownOffer();}});
goddessStore.onChange(activity=>{
  if(activity && !goddess.dialog.open)void commerce?.refresh();
});
let motion=null, leg=0, transitionAt=-1000, nextStep=0, goal=null, lastFrame=0, loopId=0;
const held=new Map();
let navigating=false;
let queuedDirection=null;
const battle=createBattle({game,trade:command=>commerce.send(command),open:openDialog,sfx:dungeonSfx,onSelect:selectDungeonCommand});
const dungeonWalk=createDungeonWalk(game,{
  showStep(event,before,time){act(event,before,time);finishStep(event,time);},
  stage:command=>commerce?.stageWalk(command),
  flush:()=>commerce.flushWalk(),
});

function clearInput() {
  held.clear();
  queuedDirection=null;
}
function stopWalking() {
  clearInput(); game.path.length=0; goal=null; navigating=false;
  lobby?.cancelApproach();
  updateAction();
}
const dialogOpen=()=>Boolean(document.querySelector('dialog[open]'));

function persist() {
  try { localStorage.setItem(saveKey,JSON.stringify({shield:game.shield,weapon:game.weapon,armoryVersion:1,armoryOwner,legacyShield,avatar:game.avatar,seed:game.seed,sound:soundOn,bgm:bgmOn,...record})); return true; }
  catch { return false; }
}
function updateSound() {
  for(const button of soundButtons) {
    button.setAttribute('aria-pressed',String(soundOn));
    button.title='効果音'+(soundOn?'オン':'オフ');
    paintGlyph(button.querySelector('canvas'),soundOn?'sound':'mute');
  }
}
function updateMusicButtons() {
  const status={loading:'（読み込み中）',blocked:'（画面を操作すると再生します）',error:'（曲を読み込めませんでした）'};
  const description='BGM'+(bgmOn?'オン':'オフ')+(bgmOn?status[bgmPlayback] || '':'');
  for(const button of bgmButtons) {
    button.setAttribute('aria-pressed',String(bgmOn));
    button.title=description;
    button.dataset.playback=bgmPlayback;
  }
}
function syncMusicScene() {
  const scene=game.goddessBattle?'goddess':battleDialog.open && (game.zone==='dungeon' || game.leviathanBattle)?'battle':game.zone==='dungeon'?'dungeon':'town';
  music.setScene(scene);
}
function unlockMusic(event) {
  if(bgmOn && event.isTrusted && !event.repeat && !event.target.closest?.('[data-bgm-toggle]'))music.unlock();
}
function soundContext() {
  try {
    const Context=window.AudioContext || window.webkitAudioContext;
    if(Context)audio ??= new Context();
  } catch { /* Text and visuals also convey every interaction. */ }
  return audio;
}
function unlockSound() {
  if(!soundOn)return;
  const context=soundContext();
  if(context?.state==='suspended')void context.resume().catch(()=>{});
}
function selectDungeonCommand() {
  if(!soundOn || document.hidden)return;
  unlockSound();
  void dungeonSfx.prepare();
  dungeonSfx.select();
}
function chime(notes) {
  if(!soundOn || audio?.state!=='running') return;
  notes.forEach((frequency,i)=>{
    const start=audio.currentTime+i*.082;
    const oscillator=audio.createOscillator(), gain=audio.createGain();
    oscillator.type='triangle';
    oscillator.frequency.value=frequency;
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(.095,start+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,start+.18);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start); oscillator.stop(start+.19);
  });
}
function message(body,source='旅の手帳') {
  $('message-source').textContent=source;
  $('message').textContent=body;
}
function equippedAppearance() {
  if(game.visibleGear)return game.visibleGear;
  const worn=game.gearLoadout;
  return {
    weapon:worn?visualGear('weapon',worn.weapon):game.weapon,
    shield:worn?visualGear('shield',worn.shield):game.shield,
    weaponLevel:worn?.weapon?.level ?? 0,
    shieldLevel:worn?(worn.shield?.level ?? 0):(game.shieldLevels?.[game.shield] ?? 0),
  };
}
function paintLocalPortrait(canvas,avatar) {
  const gear=equippedAppearance();
  paintPortrait(canvas,assets,gear.shield,avatar,gear.weapon,{...gear,grade:game.grade});
}
function drawGradePreviews(frame) {
  if(!assets || !characterDialog.open || !gradeAppearance.open)return;
  const {weapon,shield,weaponLevel,shieldLevel}=equippedAppearance();
  const appearance = {weapon,shield,weaponLevel,shieldLevel,grade:Number(appearanceGrade.value),facing:appearanceFacing.value,frame};
  for(const canvas of gradeCanvases) {
    paintAvatarPreview(canvas,assets,{...appearance,avatar:canvas.dataset.gradeAvatar});
  }
  lastPreviewFrame=frame;
}
const updateOutfitDescription = () => {
  $('grade-outfit').textContent=appearanceGrade.selectedOptions[0].dataset.outfit;
};
updateOutfitDescription();
appearanceGrade.addEventListener('change',()=>{
  updateOutfitDescription();
  drawGradePreviews(0);
});
appearanceFacing.addEventListener('change',()=>drawGradePreviews(0));
gradeAppearance.addEventListener('toggle',()=>drawGradePreviews(0));
function updateJournal() {
  for(const slot of ['shield','weapon']) {
    $(slot+'-name').textContent=game.gearLoadout?displayGear(game.gearLoadout[slot]):'確認中…';
  }
  $('mark-forge').classList.toggle('done',record.forge);
  $('mark-cave').classList.toggle('done',record.cave);
  $('mark-forge').setAttribute('aria-label',(record.forge?'達成済み　':'未達成　')+'鍛冶屋で盾を替える');
  $('mark-cave').setAttribute('aria-label',(record.cave?'達成済み　':'未達成　')+'ダンジョンに入る');
  $('count').textContent=Number(record.forge)+Number(record.cave)+' / 2';
  if(assets) paintLocalPortrait($('portrait'),game.avatar);
  drawGradePreviews(0);
}
function currentInteraction(){
  const action=getInteraction(game);
  if(festival && action?.id==='fountain')return {...action,label:festival.rank?'鏡餅で全回復':'おみくじを引く'};
  return action?.id==='fishing'?action:dock?.interaction(game)??action;
}
function updateAction() {
  const action=currentInteraction();
  const peer=action?.id==='campfire' || action?.id==='harbor'?null:lobby?.nearby();
  const label=peer?'話しかける':action?.label || '調べる';
  $('interact').hidden=!action && !peer;
  if($('interact').textContent!==label)$('interact').textContent=label;
  if($('touch-action').getAttribute('aria-label')!==label)$('touch-action').setAttribute('aria-label',label);
  const touchLabel=peer?'話す':action?.id==='fishing'?'釣る':action?.id==='campfire'?'焼く':action?.id==='chest'?'開ける':'調べる';
  if($('touch-action').textContent!==touchLabel)$('touch-action').textContent=touchLabel;
}
function paintTownPeriod() {
  periodLabel.hidden=displayedTownPeriod===null;
  periodLabel.textContent=displayedTownPeriod ? (festival?'正月':seasonNames[displayedTownSeason])+'・'+periodNames[displayedTownPeriod] : '';
}
function visibleRiverEvent() {
  return game.zone==='town' ? getRiverEvent(commerce?.fishingNow() ?? Date.now()) : null;
}
function syncTownPeriod() {
  const now=townNow();
  const second=game.zone==='town' ? Math.floor(now/1000) : -1;
  if(second===lastTownSecond)return displayedTownPeriod;
  lastTownSecond=second;
  displayedTownLight=game.zone==='town' ? townLightAt(now) : null;
  const minute=Math.floor(second/60);
  if(minute===lastTownMinute)return displayedTownPeriod;
  lastTownMinute=minute;
  displayedTownPeriod=game.zone==='town' ? townPeriodAt(now) : null;
  $('river-scene').dataset.period=displayedTownPeriod || '';
  $('battle-scene').dataset.period=displayedTownPeriod || '';
  paintTownPeriod();
  if(displayedTownPeriod && assets) {
    const season=townSeasonAt(now);
    if(season!==displayedTownSeason && !loadingSeason) {
      // Switch ground, trees and HUD together after the seasonal sprites decode.
      // A failed download leaves the previous scenery in place until the next check.
      loadingSeason=true;
      void Promise.all([
        loadTownSeasonImages(assets,season),
        assets.village?.request(displayedTownPeriod,season),
      ]).then(()=>{
        if(townSeasonAt()===season){displayedTownSeason=season;paintTownPeriod();}
      }).catch(()=>{}).finally(()=>{loadingSeason=false;});
    }
  }
  return displayedTownPeriod;
}
function renderGoldenSwarm() {
  const remaining=game.dungeon?.goldenRemaining;
  const status=$('golden-swarm-status');
  status.hidden=remaining==null;
  status.textContent=remaining==null?'':remaining?'金色の群れ 残り'+remaining+'体':'群れは去った';
}
function floorNotice(fallback) {
  const remaining=game.dungeon?.goldenRemaining;
  if(remaining==null)return fallback;
  if(!remaining)return '地下'+game.floor+'階に着いた。金色の群れは去り、辺りは静かだ。';
  return '金色の群れは残り'+remaining+'体。経験値3倍！ なかまになるとA以上、加入済みなら50%で再抽選。';
}
// The first square of the fire animation also serves as its still icon.
function placeIcon(image) {
  const icon=document.createElement('canvas');
  icon.height=image.height;
  icon.width=Math.min(image.width,image.height);
  icon.style.imageRendering='auto';
  icon.getContext('2d').drawImage(image,0,0);
  return icon;
}
function renderPlaces() {
  const town=game.zone==='town';
  syncTownPeriod();
  $('location').textContent=town?'こもれびの街':'鉱石の洞窟　地下'+game.floor+'階';
  renderGoldenSwarm();
  canvas.setAttribute('aria-label',$('location').textContent+'のフィールド。矢印キーで移動、Enterで調べる。案内板からも移動できます。');
  $('waypoint-title').textContent=town?'街の案内板':'洞窟の案内板';
  const places=town?[
    ...(festival?[{id:'fountain',name:'新春の鏡餅',detail:festival.rank?'何度でもHP全回復':'1日1回のおみくじ・HP全回復',glyph:'crest'}]:[]),
    {id:'forge',name:'鍛冶屋',detail:'装備の強化・売買',icon:'town/smithy'},
    {id:'inn',name:'広場の宿屋',detail:'泊まってHPを全回復',icon:'town/cottage'},
    {id:'shop',name:'道具屋',detail:'旅の道具・釣り餌・魚の買取',icon:'town/item-shop'},
    ...(dock?.visible()?[dock.place]:[]),
    {id:'campfire',name:'川辺の焚き火',detail:'広場の南西で魚を焼く',icon:'town/campfire',model:'hearth'},
    {id:'board',name:'街の掲示板',detail:'大物釣り・到達階・女神戦の週間順位',icon:'town/noticeboard'},
    {id:'goddess',name:'奥の森の異空間',detail:'道具屋の北東 · 無名の女神',glyph:'compass',model:'sanctuary'},
    {id:'guild',name:'冒険者ギルド',detail:'依頼・昇級・加護・釣具・倉庫・なかま',icon:'town/guild'},
    {id:'relics',name:'川辺の遺物',detail:'橋の南西にある剣と盾を調べる',icon:'gear/doll-liberator-sword'},
    {id:'stadium',name:'貼り合いスタジアム',detail:'橋を南に渡って対戦へ',glyph:'sign'},
    {id:'ranch',name:'お貢ぎ牧場',detail:'街の南東にある牧場へ（18歳以上）',icon:'town/ranch-gate'},
    ...activeStatueTargets(game).map(s=>({id:s.id,name:s.kind==='dual'?'二冠の銅像':s.kind==='challenge'?'番付加算の銅像':'貢がれ総額の銅像',detail:s.name,icon:'town/statue-'+s.kind,model:'statue-'+s.kind,x:s.x,y:s.y})),
    {id:'gate',name:'洞窟の入口',detail:'地下へ降りる',icon:'town/gate'},
  ]:[
    {id:'down',name:'下り階段',detail:'地下'+(game.floor+1)+'階へ'},
    {id:'up',name:'上り階段',detail:game.floor===game.entryFloor?'街へ戻る':'地下'+(game.floor-1)+'階へ'},
  ];
  const list=$('destinations');
  list.replaceChildren();
  for(const place of places) {
    const button=document.createElement('button');
    button.className='destination';button.type='button';button.dataset.place=place.id;
    button.disabled=!field || (place.id==='gate' && !commerce?.current());
    button.innerHTML='<span class="dest-icon" aria-hidden="true"></span><span class="dest-text"><strong></strong><small></small></span><span class="chevron" aria-hidden="true">›</span>';
    const icon=button.querySelector('.dest-icon');
    const miniature=town && assets?.village?.[place.model];
    if(miniature) {
      icon.append(placeIcon(miniature));
    } else if(place.glyph) {
      const symbol=document.createElement('canvas');
      paintGlyph(symbol,place.glyph);icon.append(symbol);
    } else if(town) {
      const image=new Image();
      image.alt='';image.src='./assets/'+place.icon+'.png';icon.append(image);
    } else {
      const stair=document.createElement('canvas');
      stair.width=32;stair.height=32;
      drawStair(stair.getContext('2d'),{x:0,y:0},place.id==='up');
      icon.append(stair);
    }
    button.querySelector('strong').textContent=place.name;
    button.querySelector('small').textContent=place.detail;
    button.addEventListener('click',()=>{
      if(!field) return;
      unlockSound();
      stopWalking();
      if(game.zone==='dungeon' && commerce.locked())return;
      const pier=dock && place.id==='harbor';
      if(pier?dock.walk(game):walkToLandmark(game,place.id)) {
        if(!town)selectDungeonCommand();
        goal=pier?dock.target:town?(TOWN_TARGETS[place.id] ?? place):game.dungeon[place.id];
        navigating=true;
        message(place.name+'へ向かっている。');
        updateAction();
        canvas.focus({preventScroll:true});
      }
    });
    list.append(button);
  }
}
function syncTownOffer() {
  const active=openDialogs.at(-1);
  notices.placeTownOffer(game.zone==='town' && !game.leviathanBattle && !game.goddessBattle && active!==battleDialog?active:null);
}
function openDialog(dialog) {
  stopWalking();
  if(dialog.open)return;
  if(game.zone==='dungeon')commerce?.flushWalk();
  openDialogs=openDialogs.filter(other=>other.open);
  dialog.showModal();
  openDialogs.push(dialog);
  syncTownOffer();
}
function act(event,previous,time) {
  if(!event) {lobby?.publish();updateAction();return;}
  if(event.discoveredChest || event.type==='discoverChest') {
    stopWalking();
    message('宝箱を見つけた。隣から調べよう。','宝箱');
  }
  if(event.type==='move') {
    motion={x:previous.x,y:previous.y,start:time};leg=leg===1?2:1;
    if(event.encounterWarning) {
      stopWalking();chime([784,988,784]);
      message((event.discoveredChest?'宝箱を見つけた。':'')+'耳飾りが鳴った。魔物との遭遇まであと3歩。','潮騒の耳飾り');
    }
  } else if(event.type==='recall') {
    motion=null;stopWalking();
    if($('bag-dialog').open)$('bag-dialog').close();
    message('地下'+game.floor+'階に到着した階段へ戻った。','引き潮の腕輪');
    chime([659,523,392]);
  } else if(event.type==='discoverChest') {
    motion=null;
  } else if(event.type==='forge') {
    motion=null; openDialog(forgeDialog); commerce.openForge(); chime([330,440]);
    void commerce.refreshFacility();
    message('剣と盾が並んでいる。気になる装備を選んでみよう。','鍛冶屋');
  } else if(event.type==='encounter' || event.type==='battle') {
    motion=null;stopWalking();
    renderGoldenSwarm();
    const report=event.type==='encounter'?event.name+'が現れた！':event.messages.join(' ');
    message(report+(event.loot?' '+lootText(event.loot):''),'戦闘');
    if(event.outcome==='victory')chime([330,440,660]);
    else if(!event.attack)chime([330,185]);
  } else if(event.type==='loot') {
    motion=null;goal=null;navigating=false;clearInput();
    message(lootText(event.loot),'宝箱');chime([440,554,659,880]);
  } else if(event.type==='inn') {
    motion=null;openDialog(innDialog);
    commerce.render();void commerce.refreshFacility();
    message('広場の宿屋に着いた。','宿屋');
  } else if(event.type==='shop') {
    motion=null;openDialog($('shop-dialog'));void commerce.refreshFacility();chime([392,494]);
    message('旅の道具と釣り餌を販売中。魚籠の魚はここで売れます。','道具屋');
  } else if(event.type==='fishing') {
    motion=null;openDialog(fishingDialog);void riverSfx.prepare();commerce.render();
    void commerce.refreshFacility();lobby?.publish();
    message('ここで釣りながら対戦相手を待てます。','街の川辺');
  } else if(event.type==='campfire') {
    motion=null;openDialog(campfireDialog);commerce.render();
    void commerce.refreshFacility();
    message('焚き火を囲んで、釣った魚を焼けます。','川辺の焚き火');
  } else if(event.type==='statue') {
    motion=null;openDialog($('shrine-dialog'));commerce.openShrine(event.kind);
  } else if(event.type==='relics') {
    motion=null;openDialog($('relic-dialog'));void commerce.openRelics();
  } else if(event.type==='guild') {
    motion=null;openDialog($('guild-dialog'));void commerce.openGuild();
    message('依頼と補給は受付へ。ランキングの報酬は「証と加護」で受け取れます。','冒険者ギルド');
  } else if(event.type==='board') {
    motion=null;openDialog(boardDialog);void notices.readBoard();
    message('大物釣り、洞窟探検、女神戦の記録が貼り出されている。','街の掲示板');
  } else if(event.type==='goddess') {
    motion=null;goddess.open();
    message('木立の裂け目に金の輪が浮かんでいる。','奥の森');
  } else if(event.type==='stadium') {
    motion=null;openDialog($('stadium-dialog'));
  } else if(event.type==='ranch') {
    stopWalking();
    const ranch=new URL('../',location.href);
    ranch.searchParams.set('questRanch','1');
    if(new URLSearchParams(location.search).has('firebaseEmulators'))ranch.searchParams.set('firebaseEmulators','1');
    location.assign(ranch.href);
    return;
  } else if(event.type==='heal') {
    message((event.item==='highHerb'?'上薬草':'薬草')+'でHPが'+event.amount+'回復した。','道具袋');
    chime([440,587]);commerce.renderHealth();
  } else if(event.type==='fountain') {
    checkNewYear();
    if(festival)void visitOffering();
    else {
      message('澄んだ水が石の縁をこぼれている。東の小道は洞窟へ続いている。','広場の噴水');
      chime([523,659]);navigating=false;
    }
  } else {
    motion=null;goal=null;navigating=false;clearInput();transitionAt=time;
    if(event.type==='return') {
      let text='こもれびの街に帰ってきた。';
      if(event.reason==='scroll')text='帰還の巻物で、こもれびの街へ戻った。';
      if(event.reason==='exhausted') {
        const lastHit=event.name?event.name+'との戦いで倒れた。':'HPが尽きた。';
        text=lastHit+'通常の携行装備を失った。ユニーク装備、解放の遺物、倉庫の装備、経験値、Payと道具は残っている。';
      } else {
        const count=commerce.current()?.lastOutcome?.count || 0;
        if(count)text+=' 戦利品を'+count+'点持ち帰った。';
        if(event.registered?.length)text+=' 装備室に新しい外見を'+event.registered.length+'点登録した。';
      }
      if(event.reason==='exhausted')text+=' HP1で街に戻った。';
      const injured=game.hp<maxHp(game);
      if(injured)text+=festival?' 広場の鏡餅でHPを全回復しよう。':' 北の宿屋で休むか、道具袋で回復しよう。';
      message(text,injured && festival?'新春のご利益':'旅の手帳');
    } else {
      if(!record.cave) {record.cave=true;persist();}
      let notice='地下'+game.floor+'階にたどり着いた。';
      if(event.type==='enter')notice=game.entryFloor>1
        ? '地下'+game.entryFloor+'階から出発した。宝箱は次の階から探そう。'
        : '宝箱と魔物から装備が手に入る。持ち帰るなら上り階段か帰還の巻物だ。';
      message(floorNotice(notice));
    }
    chime(event.type==='return'?[392,494,587]:[392,330,262]);
    renderPlaces();updateJournal();commerce.renderHealth();lobby?.syncZone();
  }
  lobby?.publish();
  if(event.type==='move')lobby?.arrival();
  updateAction();
}
function finishStep(event,time) {
  nextStep=time+duration;
  if(!game.path.length && navigating) {navigating=false;goal=null;if(event?.type==='move')message('目的地に着いた。まわりを調べてみよう。');}
}
function townAction(operation,time) {
  const previous={...game.player};
  const town={...game,player:{...game.player},path:[...game.path]};
  const event=operation(town);
  if(event?.type==='enter' || event?.type==='needsGear') {
    stopWalking();
    const view=commerce.current();
    if(!view || commerce.locked()){message('探索記録を確認してから入場してください。');return;}
    if(!view.equipped.weapon || !view.equipped.shield) {
      message(view.recovery?'洞窟に入るには剣と盾が必要です。ギルドの倉庫か西の鍛冶屋で用意しましょう。':'洞窟に入るには剣と盾が必要です。道具袋で装備しましょう。','洞窟の入口');return;
    }
    if(view.adventure?.checkpointFloor>=10) {
      const maxFloor=view.adventure.checkpointFloor;
      $('checkpoint-floor').max=maxFloor;
      $('checkpoint-floor').value=maxFloor;
      const range=maxFloor===10?'地下10階':'地下10～'+maxFloor+'階の節目（10階ごと）';
      $('checkpoint-hint').textContent=range+'から出発できます。指定した出発階には宝箱が出ません。';
      openDialog($('entry-dialog'));
    } else enterAt(1);
    return;
  }
  game.player=town.player;game.path=town.path;
  act(event,previous,time);finishStep(event,time);
}
function runStep(direction,time) {
  if(!commerce)return;
  if(game.zone==='town') {
    if(dock && !direction && game.path[0]==='harbor'){stopWalking();void dock.enter();return;}
    townAction(town=>direction?step(town,direction):tickPath(town),time);return;
  }
  if(commerce.locked() || game.battle)return;
  const next=direction || game.path.shift();
  if(!next)return;
  if(typeof next==='object' || next==='interact') {
    commerce.send({action:'runTurn',command:next==='interact'?{type:'interact'}:next});
  } else dungeonWalk.add(next,time,!direction && game.path.at(-1)==='interact');
}
function enterAt(floor) {
  if(!commerce.send({action:'startRun',floor,terrain:TERRAIN}))return;
  selectDungeonCommand();
  if($('entry-dialog').open)$('entry-dialog').close();
  message('装備を確認して洞窟へ向かっている。');
}
$('entry-first').addEventListener('click',()=>enterAt(1));
$('checkpoint-form').addEventListener('submit',event=>{
  event.preventDefault();enterAt($('checkpoint-floor').valueAsNumber);
});
function immediateAction() {
  if(!field || dialogOpen()) return;
  unlockSound();
  stopWalking();
  const action=currentInteraction();
  const peer=action?.id==='campfire' || action?.id==='harbor'?null:lobby?.nearby();
  if(peer){lobby.approach(peer.id);return;}
  if(action?.id==='harbor'){void dock.enter();return;}
  if(game.zone==='town')townAction(interact,performance.now());
  else if(action) {
    if(commerce.send({action:'runTurn',command:{type:'interact'}}))selectDungeonCommand();
  }
  else message('宝箱や階段のそばで調べられます。');
}
function beginWalk(key,direction) {
  if(!field || held.has(key) || dialogOpen()) return;
  unlockSound();
  lobby?.cancelApproach();
  held.set(key,direction);game.path.length=0;goal=null;navigating=false;
  if(performance.now()>=nextStep && (game.zone==='town' || !commerce?.locked())) {queuedDirection=null;runStep(direction,performance.now());}
  else queuedDirection=direction;
}
function drawLoop(time) {
  loopId=requestAnimationFrame(drawLoop);
  if(time-lastFrame<field.interval(dialogOpen())) return;
  lastFrame=time;
  checkNewYear();
  if(characterDialog.open && gradeAppearance.open) {
    const frame=reducedMotion.matches?0:previewStrides[Math.floor(time/200)%previewStrides.length];
    if(frame!==lastPreviewFrame)drawGradePreviews(frame);
  }
  if(!dialogOpen() && time>=nextStep && (game.zone==='town' || !commerce?.locked())) {
    const direction=queuedDirection || Array.from(held.values()).at(-1);
    queuedDirection=null;
    if(direction || game.path.length)runStep(direction,time);
  }
  const p=motion?Math.min(1,(time-motion.start)/duration):1;
  const view={
    townPeriod:syncTownPeriod(),townLight:displayedTownLight,townSeason:displayedTownSeason,newYear:Boolean(festival),
    fishing:fishingDialog.open,riverEvent:visibleRiverEvent(),
    x:motion?motion.x+(game.player.x-motion.x)*p:game.player.x,
    y:motion?motion.y+(game.player.y-motion.y)*p:game.player.y,
    frame:motion&&p<.87?leg:0, walking:Boolean(motion&&p<1),
    flash:Math.max(0,.62-(time-transitionAt)/340),goal,
  };
  field.draw(game,view,time);
  if(p===1) motion=null;
}
document.querySelectorAll('canvas[data-glyph]').forEach(c=>paintGlyph(c));
music.setVisible(!document.hidden);
music.setEnabled(bgmOn);
updateMusicButtons();
for(const button of bgmButtons)button.addEventListener('click',()=>{
  bgmOn=!bgmOn;
  music.setEnabled(bgmOn);
  if(bgmOn)music.unlock();
  persist();updateMusicButtons();
});
for(const type of ['pointerup','keydown','click'])document.addEventListener(type,unlockMusic,{capture:true});
battleDialog.addEventListener('close',syncMusicScene);
updateSound();updateJournal();renderPlaces();updateAction();
for(const button of soundButtons)button.addEventListener('click',()=>{
  soundOn=!soundOn;
  if(soundOn){
    selectDungeonCommand();
    if(fishingDialog.open)void riverSfx.prepare();
  }
  else {dungeonSfx.stop();riverSfx.stop();}
  persist();updateSound();
});
$('help').addEventListener('click',()=>openDialog(helpDialog));
$('bag-button').addEventListener('click',()=>{
  if(game.zone==='dungeon')selectDungeonCommand();
  openDialog($('bag-dialog'));void commerce.refreshFacility();
});
$('character-button').addEventListener('click',()=>{
  for(const option of characterOptions) {
    paintLocalPortrait(option.querySelector('canvas'),option.dataset.avatar);
    option.setAttribute('aria-pressed',String(option.dataset.avatar===game.avatar));
  }
  openDialog(characterDialog);
  drawGradePreviews(0);
  characterDialog.querySelector('[aria-pressed="true"]').focus();
});
for(const option of characterOptions) {
  option.addEventListener('click',()=>{
    for(const choice of characterOptions) choice.setAttribute('aria-pressed',String(choice===option));
  });
}
$('character-apply').addEventListener('click',()=>{
  const selected=characterDialog.querySelector('[aria-pressed="true"]');
  game.avatar=selected.dataset.avatar;
  const stored=persist();
  updateJournal();
  lobby?.publish();
  characterDialog.close();
  message(stored?selected.textContent.trim()+'で冒険を続けよう。':'キャラクターを変更した。このブラウザでは記録の保存ができない。');
});
$('interact').addEventListener('click',immediateAction);
$('touch-action').addEventListener('click',immediateAction);
function adoptJourney(view,prior,command) {
  goddessStore.bind(view.ownerUid);
  const before={...game.player}, zone=game.zone, floor=game.floor, tail=[...game.path];
  const run=view.run, sameRun=Boolean(run && prior?.run?.id===run.id);
  const expected=command?.runId && command.runId===prior?.run?.id && command.revision===prior.run.revision;
  const nextTurn=expected && (sameRun?run.revision===command.revision+1:view.lastOutcome?.runId===command.runId);
  const event=command?.action==='startRun' && run && !prior?.run?{type:'enter'}:nextTurn && ['runTurn','use'].includes(command?.action)?view.event:null;
  const loadout={};
  for(const slot of GEAR_SLOTS)loadout[slot]=view.gear.find(item=>item.id===view.equipped[slot]) || null;
  game.xp=view.adventure?.xp ?? 0;
  game.grade=view.adventure?.grade ?? 0;
  if(run) {
    if(zone==='town') {
      for(const dialog of [forgeDialog,innDialog,campfireDialog,$('shop-dialog'),$('guild-dialog'),$('relic-dialog'),$('shrine-dialog'),$('stadium-dialog'),fishingDialog,boardDialog,$('town-talk'),$('town-name-dialog')])if(dialog.open)dialog.close();
    }
    restoreExpedition(game,run.snapshot);
    if(sameRun && floor===game.floor && (nextTurn || prior.run.revision===run.revision))game.path=tail;
    else {game.path=[];clearInput();motion=null;goal=null;navigating=false;}
  } else if(zone==='dungeon') {
    if($('bag-dialog').open)$('bag-dialog').close();
    Object.assign(game,createGame({avatar:game.avatar,seed:game.seed,xp:game.xp,grade:game.grade}),{player:{x:19,y:9,facing:'down'}});
    motion=null;clearInput();navigating=false;goal=null;
  }
  game.relicClaims=view.relicClaims;
  game.equippedAccessories=view.equippedAccessories ?? [];
  game.activeCompanion=view.activeCompanion ?? null;
  game.supportCompanion=view.supportCompanion ?? null;
  game.blessings=view.blessings ?? {};
  syncFortune(townNow(),view);
  game.xpRemainder=view.adventure?.xpRemainder ?? 0;
  setGearLoadout(game,loadout);
  game.wardrobe=view.wardrobe;
  game.visibleGear=equippedLook(loadout,view.wardrobe);
  if(Number.isSafeInteger(view.adventure?.hp))game.hp=view.adventure.hp;
  const seaDragon=view.leviathan?.encounter;
  if(view.goddessActive && !goddess.dialog.open){
    setGoddessActivity(true);
    for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
    goddess.open();
  }
  const wasFighting=game.leviathanBattle;
  game.leviathanBattle=seaDragon?.phase==='battle';
  if(zone!==game.zone || wasFighting!==game.leviathanBattle)syncTownOffer();
  if(game.leviathanBattle && !wasFighting){
    for(const dialog of document.querySelectorAll('dialog[open]'))if(dialog!==battleDialog)dialog.close();
    void dungeonSfx.prepare();
  }
  if(!prior && seaDragon)game.player=resumeFishingShore(seaDragon.shore);
  if(wasFighting!==game.leviathanBattle)lobby?.refreshActivity();
  if(zone==='dungeon' && !run)dungeonSfx.stop();
  if(zone==='town' && run)void dungeonSfx.prepare();
  const bossEvent=command?.action==='leviathanAction' && view.event?.type==='leviathan'?view.event:null;
  battle.receive(view,bossEvent || event,command);
  if(bossEvent?.outcome==='released')message('リヴァイアサンをリリースした。','川辺');
  if(bossEvent?.outcome==='lost')message('リヴァイアサンに敗れ、HP1で街の川辺に戻った。','川辺');
  if(command?.action==='newYear' && festival && game.zone==='town' && festival.day===command.day) {
    const result=view.event;
    if(result?.type==='newYear' && result.day===festival.day && result.rank===festival.rank) {
      newYearUI.show(result);
      message(result.amount?'鏡餅の光に包まれ、HPが全回復した！':'鏡餅のご利益で、HPは満タンです。','新春のご利益');
    } else message('今日のおみくじとHPの記録を確認しました。','新春のご利益');
  }
  syncMusicScene();
  armoryOwner=view.ownerUid;legacyShield=false;
  const time=performance.now();
  if(command?.action==='equipGear') {
    if(prior?.equipped.shield!==view.equipped.shield)record.forge=true;
    if(forgeDialog.open)forgeDialog.close();
    const item=view.gear.find(i=>i.id===command.itemId);
    if(item)message(displayGear(item)+'を装備した。');
    chime([440,554]);
  }
  if(command?.action==='use' && event && $('bag-dialog').open)$('bag-dialog').close();
  const walk=command?.command?.type==='walk';
  const alreadyShown=walk && event?.type==='move' &&
    before.x===game.player.x && before.y===game.player.y && before.facing===game.player.facing;
  if(event && !alreadyShown){act(event,before,time);finishStep(event,time);}
  else if(run && (!sameRun || floor!==game.floor)) {
    renderPlaces();
    const notice=restoredCompanionNotice(view,prior,command);
    if(notice)message(notice,'なかま');
    else message(floorNotice('地下'+game.floor+'階で中断した探索を再開した。'));
    lobby?.syncZone();
  } else if(!run && (zone==='dungeon' || !prior && view.recovery)) {
    renderPlaces();message(view.lastOutcome?.kind==='lost'?'HP1で街に戻った。ユニーク装備は残っている。道具袋を確認しよう。':'街へ生還した。');lobby?.syncZone();
  } else if(sameRun && !nextTurn && prior.run.revision!==run.revision)renderPlaces();
  else if(expected && command.action==='runTurn' && !walk)finishStep(null,time);
  if(!run && !(dock && view.fishing?.lake?.away) && !battleDialog.open && (seaDragon?.phase==='offer' || !prior && view.fishing?.cast)) {
    if(!seaDragon)game.player=resumeFishingShore(view.fishing.cast.shore);
    openDialog(fishingDialog);
  }
  if(!prior || command?.action!=='runTurn' || zone!==game.zone) {
    updateJournal();persist();lobby?.publish();
  }
  if(!prior && !run && !view.recovery)renderPlaces();
  if(event?.type==='return' && view.adventure?.checkpointFloor>(prior?.adventure?.checkpointFloor || 1)) {
    message($('message').textContent+'　次回は地下'+view.adventure.checkpointFloor+'階からも出発できる。');
  }
  $('expedition-risk').textContent=run?'未帰還の戦利品 '+run.finds.length+'点。倒れると通常の携行装備を失います。ユニーク装備は残ります。':view.recovery?'鍛冶屋かギルドの倉庫で再出発の装備を用意できます。':'洞窟で倒れると通常の携行装備を失います。ユニーク装備、解放の遺物、海竜の真珠、倉庫に預けた装備は残ります。';
  dock?.receive(view,prior,command);
  updateAction();
}
function afterDialogClose(){
  openDialogs=openDialogs.filter(other=>other.open);
  syncTownOffer();clearInput();
  if(!openDialogs.length)canvas.focus({preventScroll:true});
}
for(const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close')?.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',afterDialogClose);
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog || dialog.id==='battle-dialog' || dialog===goddess.dialog ||
      dialog===fishingDialog && commerce?.current()?.leviathan?.encounter?.phase==='offer') return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dialog.close();
  });
}
// Finish the tap before opening a dialog so the same touch cannot dismiss its backdrop.
canvas.addEventListener('click',e=>{
  if(!field || e.button!==0) return;
  unlockSound();stopWalking();
  canvas.focus({preventScroll:true});
  const id=field.peerAt(e.clientX,e.clientY);
  if(id && lobby){lobby.approach(id);return;}
  const target=field.toTile(e.clientX,e.clientY);
  if(dock && target===dock.target){document.querySelector('[data-place="harbor"]')?.click();return;}
  if(game.zone==='dungeon' && commerce.locked())return;
  const offering=festival && game.zone==='town' && target===TOWN_TARGETS.fountain;
  goal=(offering?walkToLandmark(game,'fountain'):walkTo(game,target.x,target.y))?target:null;
  navigating=Boolean(goal && game.path.length);
  if(!goal) {
    const chest=visibleDungeonChest(game);
    if(chest && chest.x===target.x && chest.y===target.y) {
      message(chest.opened?'この宝箱は空だ。':'宝箱の隣まで歩くと開けられる。','宝箱');
    } else message('そこへは歩いて行けない。近くの道を選んでみよう。');
  }
  updateAction();
});
for(const button of document.querySelectorAll('[data-dir]')) {
  button.addEventListener('pointerdown',e=>{
    e.preventDefault();button.setPointerCapture(e.pointerId);beginWalk('pointer'+e.pointerId,button.dataset.dir);
  });
  const release=e=>held.delete('pointer'+e.pointerId);
  button.addEventListener('pointerup',release);button.addEventListener('lostpointercapture',release);
  button.addEventListener('click',e=>{if(e.detail===0 && field)runStep(button.dataset.dir,performance.now());});
}
window.addEventListener('keydown',e=>{
  if(e.altKey || e.ctrlKey || e.metaKey || dialogOpen()) return;
  const key=e.key.length===1?e.key.toLowerCase():e.key;
  if(Object.hasOwn(keyboard,key)) {
    e.preventDefault();if(!e.repeat)beginWalk(key,keyboard[key]);
  } else if((key==='Enter' || key===' ') && !e.target.closest?.('button,a')) {
    e.preventDefault();if(!e.repeat)immediateAction();
  }
});
window.addEventListener('keyup',e=>held.delete(e.key.length===1?e.key.toLowerCase():e.key));
window.addEventListener('blur',clearInput);
window.addEventListener('pagehide',event=>{
  dungeonSfx.stop();
  riverSfx.stop();
  music.setVisible(false);
  if(!event.persisted)bgmLibrary.dispose();
  commerce?.flushWalk();
});
window.addEventListener('pageshow',()=>{checkNewYear();music.setVisible(!document.hidden);});
document.addEventListener('visibilitychange',()=>{
  music.setVisible(!document.hidden);
  clearInput();
  if(document.hidden) {dungeonSfx.stop();commerce?.flushWalk();cancelAnimationFrame(loopId);loopId=0;}
  else if(field && !loopId) {checkNewYear();loopId=requestAnimationFrame(drawLoop);}
});
try {
  const arrivalSeason=townSeasonAt();
  const classic=new URLSearchParams(location.search).get('graphics')==='pixel';
  assets=await loadImages('summer',{classic,initialPeriod:townPeriodAt(),initialSeason:arrivalSeason});
  if(festival)void assets.village?.request(townPeriodAt(),'new-year');
  try {
    await loadTownSeasonImages(assets,arrivalSeason);
    displayedTownSeason=arrivalSeason;
    paintTownPeriod();
  } catch { /* The base town is playable while a seasonal download retries. */ }
  if(assets.village?.hearth) {
    const icon=placeIcon(assets.village.hearth);
    icon.style.width=icon.style.height='64px';
    campfireDialog.querySelector('.campfire-hearth img').replaceWith(icon);
  }
  if(enableHarbor){
    try {
      const {createHarbor}=await import('./harbor.mjs?v=quest-cavern-1');
      dock=createHarbor({game,openDialog,message,stopWalking,chime,updateAction,renderPlaces});
      for(const id of ['harbor-dialog','meeting','my-tabby-dialog'])$(id).addEventListener('close',afterDialogClose);
    } catch(error){console.warn('船着き場の読み込みに失敗しました。',error);}
  }
  field=withCavern(canvas,makeField(canvas,assets,{landmark:rift,dock}),assets,{enabled:!classic});updateJournal();
  lobby=createTownLobby({game,message,openDialog,stopWalking,onChange:updateAction,
    away:()=>Boolean(dock && commerce?.current()?.fishing?.lake?.away),seat:id=>dock?.seat(id),
    onSafetyChange:()=>commerce?.refreshShrines(),
    showStamp:field.showStamp,clearStamps:field.clearStamps,
    equipment:()=>{
      const look=equippedAppearance();
      return {weapon:legacyHand(look.weapon),shield:legacyHand(look.shield),weaponLevel:look.weaponLevel,
        shieldLevel:look.shieldLevel,outfit:look.outfit,fishing:fishingDialog.open};
    },showPeers:peers=>field.setPeers(peers),
    preview:(canvas,look)=>paintAvatarPreview(canvas,assets,look),
    copyAppearance:order=>commerce?.send(order),
    portrait:(canvas,peer)=>paintPortrait(canvas,assets,peer.shield,peer.avatar,peer.weapon,peer)});
  commerce=createQuestShop({game,openDialog,assets,legacyInfo:uid=>({legacyIron:localIron(uid),legacyLoadout:!armoryOwner || armoryOwner===uid?{shield:saved.shield==='iron'?'iron':'wood',weapon:saved.weapon==='iron'?'iron':'wood'}:{} }),
    statueArt:kind=>assets.village?.['statue-'+kind]?.src,
    updateShrines:()=>{renderPlaces();updateAction();},
    fishingAudio:riverSfx,
    takeWalk:dungeonWalk.take,onSnapshot:adoptJourney,renderBattle:battle.paint,onBagChoice:selectDungeonCommand,onProblem:text=>{stopWalking();message(text);}});
  dock?.connect({commerce,field,lobby});
  renderPlaces();updateAction();
  $('bag-button').disabled=false;
  $('character-button').disabled=false;
  $('wardrobe-button').disabled=false;
  if(lobby.returned)message('こもれびの街に戻ってきた。','街の冒険者');
  else if(lobby.returnedFromRanch)message('お貢ぎ牧場から街に戻った。','牧場の入口');
  else if(lobby.returnedFromStadium)message('橋のたもとに戻った。今日の三戦証明を達成したら、ギルドで補給品を受け取ろう。','スタジアムからの帰り道');
  else if(festival)message('あけましておめでとう！ 広場の鏡餅で毎日おみくじ、何度でもHP全回復。1月7日まで。','新春のご利益');
  else if(record.forge) message('北東の道具屋で旅支度ができる。洞窟の入口は東だ。');
  void commerce.refresh().finally(()=>{syncMusicScene();lobby.syncZone();void notices.connectCounts();});
  new ResizeObserver(()=>field.resize()).observe(canvas);
  field.draw(game,{...game.player,townPeriod:syncTownPeriod(),townLight:displayedTownLight,townSeason:displayedTownSeason,newYear:Boolean(festival),riverEvent:visibleRiverEvent(),frame:0,goal:null,flash:0},performance.now());
  $('loading').hidden=true;
  if(!document.hidden) loopId=requestAnimationFrame(drawLoop);
} catch(error) {
  console.error(error);
  $('loading').textContent='フィールドを開けませんでした。ページを再読み込みしてください。';
}
