import {approachPlayer, isWalkable, TOWN_TARGETS} from './game-core.mjs?v=quest-cavern-1';
import {createTownStamps} from './town-stamps.mjs?v=town-stamps-v1';
import {companionAppearance} from './companions.mjs?v=duo-v1';
import {createTownMatchList} from './town-match-list.mjs?v=town-channels-v1';
import {GEAR_CATALOG} from './gear-catalog.mjs?v=quest-cavern-1';
import {createTownOutfit} from './town-outfit.mjs?v=quest-cavern-1';

const $ = id => document.getElementById(id);
const nameKey='hariai.quest.town-name';
const handoffKey='hariai.quest.duel-handoff';
const returnKey='hariai.quest.return-position';
const returnChannelKey='hariai.quest.return-channel';
const duelIdPattern=/^[a-f0-9]{32}$/;
const cleanName=value=>String(value||'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,16);
function stored(key, tab=false) {
  try {return (tab?sessionStorage:localStorage).getItem(key);} catch {return null;}
}
function store(key,value,tab=false) {
  try {(tab?sessionStorage:localStorage).setItem(key,value);} catch { /* private storage may be unavailable */ }
}
function initialName() {
  const chosen=cleanName(stored(nameKey)) || cleanName(stored('hariai-stadium-online-name-v1'));
  if(chosen) return chosen;
  const random=crypto.getRandomValues(new Uint32Array(1))[0];
  const name='旅人'+String(random%10000).padStart(4,'0');
  store(nameKey,name);
  return name;
}
const distance=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const activeInvite=i=>i && (i.state==='pending' || i.state==='accepted');
function appearanceKey(peer) {
  if(!peer)return '';
  const parts=[peer.avatar,peer.shield,peer.weapon];
  if(peer.outfit)parts.push(peer.outfit);
  if(peer.grade)parts.push('grade'+peer.grade);
  if(peer.shieldLevel || peer.weaponLevel)parts.push(peer.shieldLevel || 0,peer.weaponLevel || 0);
  return parts.join('-');
}
function describeGear(id,kind,level) {
  const design=GEAR_CATALOG[id==='wood' || id==='iron'?id+'-'+kind:id];
  if(!design)return kind==='sword'?'剣なし':'盾なし';
  return design.name+(level?' +'+level:'');
}

export function createTownLobby({game, away=()=>false, seat=()=>{}, message, openDialog, stopWalking, showPeers, showStamp, clearStamps, onChange, onSafetyChange, portrait,equipment,preview,copyAppearance}) {
  let name=initialName(), network=null, generation=0, joining=false, status='connecting';
  let peers=new Map(), target=null, talking=null, invite=null, sending=false, leaving=false;
  let running=false, retryTimer, lastSent='', previousRoster='';
  let safetyVersion;
  const peerButtons=new Map();
  const talk=$('town-talk'), nameDialog=$('town-name-dialog');
  const stamps=createTownStamps({openDialog,loadOwned:()=>network.loadOwnedStamps(),sendStamp:id=>network.sendStamp(id)});
  const matchList=createTownMatchList({canInvite,invite:id=>void perform(c=>c.invite(id,'seeking'))});
  const channelLabels=[...document.querySelectorAll('[data-town-channel]')];
  let channelNumber=0,channelText='';
  const startURL=new URL(location.href);
  // Use the isolated demo backend when opening the local prototype directly.
  if(['localhost','127.0.0.1'].includes(startURL.hostname)) startURL.searchParams.set('firebaseEmulators','');
  const returned=startURL.searchParams.get('questReturned');
  const returnedFromRanch=startURL.searchParams.get('fromRanch')==='1';
  const returnedFromStadium=startURL.searchParams.get('fromStadium')==='1';
  let returning=duelIdPattern.test(returned || '') || Boolean(stored(returnChannelKey,true));
  let preferredChannel=Number(stored(returnChannelKey,true)) || undefined;
  if(duelIdPattern.test(returned||'')) {
    store(handoffKey,returned,true);
    try {
      const pos=JSON.parse(stored(returnKey,true));
      if(pos?.id===returned && isWalkable(game,pos.x,pos.y)) Object.assign(game.player,{x:pos.x,y:pos.y});
    } catch { /* a direct return still opens the plaza */ }
  } else if(returnedFromRanch) {
    const {x,y}=TOWN_TARGETS.ranch;
    Object.assign(game.player,{x,y,facing:'up'});
  } else if(returnedFromStadium) {
    const {x,y}=TOWN_TARGETS.stadium;
    Object.assign(game.player,{x,y,facing:'up'});
  }
  startURL.searchParams.delete('questReturned');
  startURL.searchParams.delete('fromRanch');
  startURL.searchParams.delete('fromStadium');
  if(startURL.href!==location.href) history.replaceState(history.state,'',startURL);
  if(startURL.searchParams.has('firebaseEmulators')) {
    const stadium=new URL('../',startURL);
    stadium.searchParams.set('firebaseEmulators','1');
    document.querySelector('.back').href=stadium.href;
  }
  for(const link of document.querySelectorAll('#stadium-dialog a')) {
    if(startURL.searchParams.has('firebaseEmulators')) {
      const url=new URL(link.href);
      url.searchParams.set('firebaseEmulators','1');
      link.href=url.href;
    }
    link.addEventListener('click',()=>rememberReturn());
  }
  function self() {
    const active=game.activeCompanion;
    return {name,x:game.player.x,y:game.player.y,facing:game.player.facing,...equipment(),avatar:game.avatar,
      companion:active===undefined ? undefined : companionAppearance(active,game.supportCompanion)};
  }
  function rememberReturn() {
    returning=true;
    preferredChannel=channelNumber || preferredChannel;
    store(returnChannelKey,String(preferredChannel || 'auto'),true);
  }
  function showChannel(info) {
    if(info) {
      channelNumber=info.channel;
      if(returning && !leaving) {
        returning=false;preferredChannel=undefined;
        store(returnChannelKey,'',true);
      }
    }
    const text=info?'Ch.'+info.channel+'　'+info.channelSize+'/'+info.capacity+'人':'';
    if(text===channelText)return;
    channelText=text;
    for(const label of channelLabels) {
      label.hidden=!info;
      label.textContent=text;
      if(info)label.setAttribute('aria-label','現在地 チャンネル'+info.channel+' 定員'+info.capacity+'人中'+info.channelSize+'人');
    }
  }
  function inTown() {return game.zone==='town' && !game.goddessBattle && !away();}
  function canInvite() {return inTown() && !game.leviathanBattle && network && status==='online' && !activeInvite(invite) && !sending;}
  function nearby() {
    if(game.zone!=='town' || !canInvite()) return null;
    let closest=null;
    for(const peer of peers.values()) {
      if(!peer.leviathan && distance(game.player,peer)<=1 && (!closest || distance(game.player,peer)<distance(game.player,closest))) closest=peer;
    }
    return closest;
  }
  function paintOffer() {
    const pending=invite?.state==='pending', accepted=invite?.state==='accepted';
    const incoming=pending && invite.direction==='incoming';
    const box=$('town-offer');
    box.hidden=!inTown() || game.leviathanBattle || (!pending && !accepted);
    box.classList.toggle('incoming',Boolean(incoming));
    $('town-accept').hidden=!incoming;
    $('town-decline').hidden=!incoming;
    $('town-cancel').hidden=(!pending || incoming) && !accepted;
    $('town-resume').hidden=!accepted;
    const text=incoming?invite.name+'さんから通常1on1のお誘いです。':
      pending?invite.name+'さんのお返事を待っています。':accepted?'お互いの申し込みが成立しました。':'';
    const label=$('town-offer-message');
    if(label.textContent!==text)label.textContent=text;
    for(const button of box.querySelectorAll('button')) button.disabled=sending || !network || status!=='online';
    $('town-accept').disabled ||= Boolean(game.leviathanBattle);
    $('town-invite').disabled=!canInvite() || !peers.has(talking) || peers.get(talking).leviathan;
  }
  function paintRoster() {
    const online=status==='online';
    stamps.setAvailable(inTown(),online && Boolean(network));
    $('town-self-name').textContent=name;
    $('town-count').textContent=online?'オンライン':status==='connecting'?'接続中':'オフライン';
    $('town-status').textContent=online?(peers.size?'相手を選んで話しかける':'このチャンネルにはほかの冒険者が見当たりません。全チャンネルの対戦希望者を探せます。'):
      status==='connecting'?'街に接続しています…':'街との通信が切れました。探索は続けられます。';
    $('town-retry').hidden=status!=='offline';
    const list=$('town-peers');
    const displayed=[...peers.values()].sort((a,b)=>a.name.localeCompare(b.name,'ja') || a.id.localeCompare(b.id));
    const signature=JSON.stringify(displayed.map(p=>[p.id,p.name,p.fishing,p.leviathan]));
    if(signature!==previousRoster) {
      previousRoster=signature;list.replaceChildren();peerButtons.clear();
      for(const peer of displayed) {
        const button=document.createElement('button');
        button.type='button';button.className='town-peer';button.dataset.peer=peer.id;
        const icon=document.createElement('canvas');icon.width=60;icon.height=62;icon.setAttribute('aria-hidden','true');
        const label=document.createElement('span');label.textContent=peer.name+(peer.leviathan?'（リヴァイアサンと交戦中）':peer.fishing?'（釣り中）':'');
        const chevron=document.createElement('b');chevron.setAttribute('aria-hidden','true');chevron.textContent='›';
        button.append(icon,label,chevron);
        button.addEventListener('click',()=>approach(peer.id));
        peerButtons.set(peer.id,button);
        list.append(button);
      }
    }
    for(const button of list.children) {
      const peer=peers.get(button.dataset.peer);
      const appearance=appearanceKey(peer);
      if(button.dataset.appearance!==appearance) {
        portrait(button.querySelector('canvas'),peer);
        button.dataset.appearance=appearance;
      }
      button.disabled=!canInvite() || peer.leviathan;
      button.dataset.x=peer.x;button.dataset.y=peer.y;
    }
    matchList(online && running?network:null);
    paintOffer();onChange();
  }
  function handoff() {
    if(leaving || !inTown() || invite?.state!=='accepted' || !duelIdPattern.test(invite.id)) return;
    leaving=true;
    rememberReturn();
    store(handoffKey,invite.id,true);
    store(returnKey,JSON.stringify({id:invite.id,x:game.player.x,y:game.player.y}),true);
    const url=new URL('../',location.href);
    if(startURL.searchParams.has('firebaseEmulators')) url.searchParams.set('firebaseEmulators','');
    url.searchParams.set('questDuel',invite.id);
    location.assign(url.href);
  }
  function receiveInvite(value) {
    const old=invite;
    invite=value;
    if(value?.state==='accepted' && stored(handoffKey,true)!==value.id) {handoff();return;}
    if(inTown() && !game.leviathanBattle && value?.state==='pending' && value.direction==='incoming' && old?.id!==value.id) {
      stopWalking(); target=null;
      if(talk.open)talk.close();
      message(value.name+'さんから通常1on1のお誘いが届いた。','街の冒険者');
    }
    if(old?.state!==value?.state || old?.id!==value?.id) {
      const ended={declined:'今回は見送りになった。',cancelled:'申し込みを取り消した。',expired:'申し込みの受付時間が過ぎた。'};
      if(ended[value?.state])message(ended[value.state],'街の冒険者');
      else if(!value && old?.state==='pending')message('申し込みの受付が終了した。','街の冒険者');
    }
    paintRoster();
  }
  let details;
  function paintTalkGear(peer) {
    portrait($('town-talk-portrait'),peer);
    const worn=peer.worn ?? peer;
    $('town-talk-gear').textContent=describeGear(worn.weapon,'sword',peer.levels?.weapon ?? peer.weaponLevel)+' ／ '+describeGear(worn.shield,'shield',peer.levels?.shield ?? peer.shieldLevel);
    if(preview && peer.outfit)details??=createTownOutfit(talk,game,preview,copyAppearance);
    details?.render(peer);
  }
  function displayTalk(id) {
    const peer=peers.get(id);
    if(!peer || peer.leviathan || !canInvite())return;
    target=null;talking=id;
    const dx=peer.x-game.player.x,dy=peer.y-game.player.y;
    if(dx || dy) game.player.facing=Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up');
    $('town-talk-name').textContent=peer.name;
    paintTalkGear(peer);
    paintOffer();openDialog(talk);publish();
  }
  function arrival() {
    if(!target) return;
    const peer=peers.get(target);
    if(!peer) {target=null;game.path.length=0;message('相手が街を出た。','街の冒険者');return;}
    if(distance(peer,game.player)<=1) {game.path.length=0;displayTalk(peer.id);return;}
    if(!game.path.length && !approachPlayer(game,peer)) {target=null;message('相手の近くまで行けない。','街の冒険者');}
  }
  function approach(id) {
    const peer=peers.get(id);
    if(!peer || peer.leviathan || !canInvite()) return;
    stopWalking();target=id;
    if(distance(game.player,peer)<=1) {displayTalk(id);return;}
    if(approachPlayer(game,peer)) {message(peer.name+'さんのところへ向かっている。','街の冒険者');$('field').focus({preventScroll:true});}
    else {target=null;message('相手の近くまで行けない。','街の冒険者');}
  }
  function publish() {
    if(!network || !inTown() || !running)return;
    if(talk.open)details?.refresh();
    const pose=self(), key=JSON.stringify(pose);
    if(key===lastSent)return;
    lastSent=key;
    const activeGeneration=generation;
    Promise.resolve(network.update(pose)).catch(()=>{
      if(generation===activeGeneration)lastSent='';
    });
  }
  function losePeers() {
    peers=new Map();showPeers([]);clearStamps();target=null;
    if(talk.open)talk.close();
  }
  async function join() {
    if(!running || !inTown() || joining || network || leaving)return;
    const token=++generation;
    joining=true;status='connecting';paintRoster();
    try {
      const {connectTownLobby}=await import('./lobby-network.mjs?v=quest-cavern-1');
      if(token!==generation)return;
      const connection=await connectTownLobby({self:self(),resumeDuelId:stored(handoffKey,true),returning,preferredChannel,
        onSafetyChange:version=>{
          if(token!==generation)return;
          if(safetyVersion!==undefined && safetyVersion!==version)onSafetyChange?.();
          safetyVersion=version;
        },
        onChannel:info=>{if(token===generation)showChannel(info);},
        onPeers:items=>{
          if(token!==generation)return;
          const old=peers;
          peers=new Map(items.map(p=>[p.id,p]));showPeers(items);
          if(talk.open && !peers.has(talking)) {talk.close();message('相手が街を出た。','街の冒険者');}
          if(talk.open) {
            const peer=peers.get(talking), before=old.get(talking);
            if(appearanceKey(before)!==appearanceKey(peer))paintTalkGear(peer);
            if(before?.name!==peer.name) $('town-talk-name').textContent=peer.name;
          }
          if(target && !peers.has(target))arrival();
          const membersChanged=old.size!==peers.size || items.some(p=>
            old.get(p.id)?.name!==p.name || old.get(p.id)?.fishing!==p.fishing || old.get(p.id)?.leviathan!==p.leviathan || appearanceKey(old.get(p.id))!==appearanceKey(p));
          if(membersChanged) paintRoster();
          else {
            // A walking player changes position frequently. Keep the roster and its focus intact.
            for(const peer of items) {
              const button=peerButtons.get(peer.id), before=old.get(peer.id);
              if(!button)continue;
              if(before?.x!==peer.x)button.dataset.x=peer.x;
              if(before?.y!==peer.y)button.dataset.y=peer.y;
            }
            onChange();
          }
        },
        onInvite:value=>{if(token===generation)receiveInvite(value);},
        onStamp:(sender,stamp,remaining)=>{
          if(token===generation && inTown())
            showStamp(sender,stamp,remaining,sender==='self'?name:peers.get(sender)?.name);
        },
        onStatus:value=>{
          if(token!==generation)return;
          status=value;
          if(status==='offline'){losePeers();lastSent='';}
          paintRoster();
        }});
      if(token!==generation) {await connection.close();return;}
      network=connection;seat(connection.sid);publish();paintRoster();
    } catch {
      if(token!==generation)return;
      status='offline';losePeers();paintRoster();
      clearTimeout(retryTimer);retryTimer=setTimeout(()=>void join(),15000);
    } finally {if(token===generation)joining=false;}
  }
  function leave() {
    generation++;joining=false;clearTimeout(retryTimer);
    const old=network;network=null;lastSent='';seat(null);
    if(old)void Promise.resolve(old.close()).catch(()=>{});
    invite=null;sending=false;losePeers();showChannel(null);matchList(null);
  }
  function syncZone() {
    const present=inTown();
    stamps.setAvailable(present,present && status==='online' && Boolean(network));
    $('town-panel').hidden=!present;
    if(!present) {rememberReturn();if(running)leave();running=false;return;}
    if(!running) {running=true;void join();}
  }
  async function perform(operation) {
    if(sending || !network)return;
    const token=generation;
    sending=true;paintRoster();
    try {await operation(network);}
    catch(error) {
      if(token===generation)message(error?.message || '申し込みを更新できなかった。もう一度試してみよう。','街の冒険者');
    } finally {if(token===generation){sending=false;paintRoster();}}
  }
  $('town-invite').addEventListener('click',()=>{
    if(!talking || !canInvite() || peers.get(talking)?.leviathan)return;
    const id=talking;
    void perform(async connection=>{
      await connection.invite(id);
      if(talk.open)talk.close();
    });
  });
  $('town-accept').addEventListener('click',()=>{if(invite && inTown() && !game.leviathanBattle)void perform(c=>c.respond(invite.id,true));});
  $('town-decline').addEventListener('click',()=>{if(invite)void perform(c=>c.respond(invite.id,false));});
  $('town-cancel').addEventListener('click',()=>{if(invite)void perform(c=>c.cancel(invite.id));});
  $('town-resume').addEventListener('click',handoff);
  $('town-retry').addEventListener('click',()=>{leave();void join();});
  $('town-name-edit').addEventListener('click',()=>{$('town-name').value=name;openDialog(nameDialog);$('town-name').select();});
  $('town-name-form').addEventListener('submit',e=>{
    e.preventDefault();const value=cleanName($('town-name').value);
    if(!value) {$('town-name').setCustomValidity('名前を入力してください。');$('town-name').reportValidity();return;}
    name=value;store(nameKey,name);nameDialog.close();publish();paintRoster();
  });
  $('town-name').addEventListener('input',()=>{ $('town-name').setCustomValidity(''); });
  window.addEventListener('pagehide',()=>{running=false;leave();});
  window.addEventListener('pageshow',e=>{if(e.persisted){leaving=false;syncZone();}});
  return {syncZone,publish,syncCompanion:()=>network?.syncCat(),nearby,approach,arrival,refreshActivity:paintRoster,cancelApproach:()=>{target=null;},
    returned:duelIdPattern.test(returned||''),returnedFromRanch,returnedFromStadium};
}
