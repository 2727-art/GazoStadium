import {GODDESS_SKILLS_START,GODDESS_REPEATING_SKILLS_START,GODDESS_RANKS_START} from './companion-skills.mjs?v=companion-skills-v2';

const GODDESS_TURNS=10;

const source=new URL('./assets/goddess/goddess.png',import.meta.url).href;
const stylesheet=new URL('./goddess.css?v=quest-cavern-1',import.meta.url).href;
const number=value=>Number(value || 0).toLocaleString('ja-JP');
const resultTitles={complete:'十の刻を戦い抜いた',defeated:'女神の光に包まれた',retreated:'異空間を離脱した',expired:'異空間が閉じた'};

function element(tag,className,text) {
  const node=document.createElement(tag);
  if(className)node.className=className;
  if(text!==undefined)node.textContent=text;
  return node;
}

function button(label,action,style='') {
  const node=element('button','gd-button '+style,label);
  node.type='button';
  node.dataset.goddessAction=action;
  return node;
}

function stat(label,value) {
  const node=element('div','gd-stat');
  node.append(element('span','',label),element('b','',value));
  return node;
}

function communityDisplay(community) {
  const node=element('div','gd-seal');
  const rings=element('div','gd-rings');
  rings.setAttribute('aria-hidden','true');
  for(let i=0;i<community.maxRings;i++)rings.append(element('i',i<community.rings?'lit':''));
  const content=element('div');
  const complete=community.rings===community.maxRings;
  content.append(element('h3','',complete?'今週の封印・完成':'今週の封印'),element('p','',number(community.damage)+' / '+number(community.goal)+' ダメージ'));
  if(!complete && community.goals)content.append(element('p','gd-threshold','次の封印まで '+number(community.goals[community.rings]-community.damage)+'　欠片 ＋'+number(community.rewards[community.rings])));
  node.append(content,rings);
  node.setAttribute('aria-label','今週の封印　金環 '+community.rings+' / '+community.maxRings+'個');
  return node;
}

function forecast(combat) {
  if(combat.intent==='judgment')return ['黄昏の審判','大技が来る。「防御」で受ければ、次のターンに金環が開く。','danger'];
  if(combat.opening)return ['金環が開いた','このターンの与ダメージは1.5倍。攻める好機だ。','opening'];
  if(combat.intent==='magic')return ['紫炎','女神の法具に紫の火が集まる。魔法攻撃に備えよう。',''];
  return ['金の光矢','女神の腕が光の矢を放つ。',''];
}

function battleImage(combat,action) {
  const stage=element('figure','gd-art');
  const img=element('img');
  img.src=source;img.width=720;img.height=405;
  img.alt='紫に染まった廃墟の祭壇で、黄金の輪を背に法具を掲げる無名の女神';
  stage.append(img);
  if(combat.opening)stage.classList.add('gd-open-ring');
  if(combat.intent==='judgment')stage.classList.add('gd-judgment');
  if(combat.last && action && action!=='retreat') {
    const fx=element('div','gd-fx '+(action==='guard'?'guard':action==='tideCall'?'tide':'slash'));
    fx.setAttribute('aria-hidden','true');stage.append(fx);
    if(combat.last.damage>0) {
      const hit=element('span','gd-damage','−'+number(combat.last.damage));
      hit.setAttribute('aria-hidden','true');stage.append(hit);
    }
  }
  return stage;
}

function logList(messages) {
  const log=element('div','gd-log');
  for(const line of messages || [])log.append(element('p','',line));
  return log;
}

export function installGoddessUI({store,getPlayer,visitAltar,knownActive=()=>false,onScene=()=>{},onRender=()=>{},openDialog=dialog=>dialog.showModal(),onReturn=()=>{}}) {
  if(!document.querySelector('link[data-goddess-style]')) {
    const link=element('link');link.rel='stylesheet';link.href=stylesheet;link.dataset.goddessStyle='';
    document.head.append(link);
  }
  const dialog=element('dialog','gd-dialog');dialog.id='goddess-dialog';
  dialog.setAttribute('aria-labelledby','goddess-title');
  const frameHost=element('div');
  const counts=element('div','dialog-notices');
  const population=document.getElementById('population');
  if(population){
    const live=population.cloneNode(true);live.removeAttribute('id');
    counts.append(live);
  }
  const liveStatus=element('p','gd-sr-status');
  liveStatus.setAttribute('role','status');liveStatus.setAttribute('aria-atomic','true');
  dialog.append(counts,frameHost,liveStatus);
  document.body.append(dialog);
  let panel='portal',view=null,busy=false,error='',deadline=null,fighting=false,confirmRetreat=false,returnFocus=null;
  let refreshing=false,needsRefresh=false,version=0;
  let bgmProxy=null,lastAction=null;
  let altar=null;
  const bgm=document.getElementById('bgm');
  function syncBgm() {
    if(!bgm || !bgmProxy)return;
    const enabled=bgm.getAttribute('aria-pressed')==='true';
    bgmProxy.setAttribute('aria-pressed',String(enabled));
    bgmProxy.title=bgm.title || 'BGM';
    bgmProxy.textContent='♫ '+(enabled?'オン':'オフ');
    bgmProxy.setAttribute('aria-label','BGM '+(enabled?'オン':'オフ'));
  }
  if(bgm)new MutationObserver(syncBgm).observe(bgm,{attributes:true,attributeFilter:['aria-pressed','title']});

  function scene(battle) {
    if(battle===fighting)return;
    fighting=battle;onScene(battle?'battle':'town');
  }

  function read() {
    view=store.view(getPlayer());
    return view;
  }

  function renderBoard(container,board=store.view(getPlayer())) {
    if(!container)return;
    const section=element('section','gd-board');
    const heading=element('h3','','無名の女神');
    heading.append(element('small','','週間 TOP 10'));section.append(heading);
    const list=element('ol');
    for(const record of board.board.slice(0,10)) {
      const row=element('li');
      if(record.id && record.id===getPlayer()?.id)row.className='gd-mine';
      const entry=element('div','record-row');
      entry.append(element('span','',record.name),element('b','',number(record.score)));row.append(entry);list.append(row);
    }
    if(!list.children.length)list.append(element('li','no-record','今週の記録はまだありません。'));
    section.append(list,element('p','gd-board-best',board.best?'あなたの記録　'+board.best.rank+'位　'+number(board.best.score)+' ダメージ':'あなたの今週の記録はまだありません。'));
    const old=container.querySelector('.gd-board');
    if(old)old.replaceWith(section);else container.append(section);
  }

  function shards(body,record) {
    if(!visitAltar || !Number.isSafeInteger(view.namelessShards))return;
    const box=element('section','gd-shards'), label=element('div');
    label.append(element('span','','無名の欠片'),element('strong','',number(view.namelessShards)));
    box.append(label,button('交換・強化','altar'));
    if(record?.shards!=null)box.append(element('p','','今回の与ダメージ報酬　＋'+number(record.shards)));
    if(view.sealAward>0)box.append(element('p','','封印報酬を受け取りました　＋'+number(view.sealAward)));
    else if(view.sealShards>0)box.append(element('p','','今週の封印報酬　'+number(view.sealShards)+' 受取済み'));
    body.append(box);
  }
  function portal(body) {
    const arch=element('div','gd-arch');
    const rift=element('div','gd-rift');
    rift.setAttribute('aria-hidden','true');rift.append(element('i'),element('i'),element('i'));
    const description=element('div','gd-arch-copy');
    description.append(element('h3','','森に開いた裂け目'),element('p','','女神の前に立てるのは十の刻。その一撃が、街の封印を進める。'));
    arch.append(rift,description);body.append(arch,communityDisplay(view.community));
    const stats=element('div','gd-stats');
    stats.append(stat('今週の自己ベスト',view.best?number(view.best.score):'未記録'),stat('今日の挑戦',view.available?'あと1回':view.todayResult?'挑戦済み':'残り0回'));
    body.append(stats);
    shards(body);
    if(view.previousChampion)body.append(element('p','gd-champion','前週の首位　'+view.previousChampion.name+'　'+number(view.previousChampion.score)));
    else if(view.previousPending)body.append(element('p','gd-champion','前週の順位を集計中です。月曜0時10分に確定します。'));
    const notes=element('details','gd-rules');
    notes.append(element('summary','','挑戦と記録のルール'));
    notes.append(element('p','','日本時間の毎日0時に挑戦が1回回復します。異空間では専用のHPで戦い、帰還後の体力・装備は挑戦前のままです。'));
    notes.append(element('p','','週間順位には1戦の自己ベスト、街の封印には毎日の合計ダメージが反映されます。中断した戦いは開始後10分まで再開できます。'));
    if(view.community.goals) {
      notes.append(element('p','','無名の欠片は1戦で1,000ダメージまで1ずつ、超過分は5ダメージごとに1つ獲得。敗北しても獲得でき、順位は影響しません。'));
      notes.append(element('p','','街の週間合計が次の目標に届くと、週の途中で参加した人も含め、参加者全員に欠片が加算されます。'));
      view.community.goals.forEach((goal,i)=>notes.append(element('p','',number(goal)+' ダメージ　＋'+number(view.community.rewards[i])+' 個'+(view.community.rings>i?'　達成':''))));
    }
    if(view.weekStart<GODDESS_SKILLS_START) {
      const start=new Date(GODDESS_SKILLS_START).toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo',month:'long',day:'numeric',weekday:'short'});
      body.append(element('p','gd-note','なかまの固有特技は'+start+'午前0時（日本時間）以降の挑戦で使えます。今週は通常の援護のみです。'));
    } else if(view.weekStart<GODDESS_REPEATING_SKILLS_START) {
      const start=new Date(GODDESS_REPEATING_SKILLS_START).toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo',month:'long',day:'numeric',weekday:'short'});
      body.append(element('p','gd-note','今週の女神戦は主力のみ同行し、固有特技は1戦に1回です。'+start+'午前0時（日本時間）から相棒も参加でき、チームで毎ターン1回まで発動します。'));
    } else {
      notes.append(element('p','','主力と相棒の固有特技は、戦闘終了までチームで毎ターン1回まで発動します。条件が重なると主力を優先します。「先駆け」は1ターン目の剣攻撃、「灼熱の息」は4ターン目に発動します。'));
      if(view.weekStart<GODDESS_RANKS_START) {
        const start=new Date(GODDESS_RANKS_START).toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo',month:'long',day:'numeric',weekday:'short'});
        body.append(element('p','gd-note','女神戦では'+start+'午前0時（日本時間）から、個体ランクによる強化と「猛毒の牙」「癒しの祈り」が有効になります。'));
      } else {
        notes.append(element('p','','個体ランクは挑戦開始時のものが反映されます。女神への毒ダメージは剣の基礎ダメージをもとに計算します。'));
      }
    }
    notes.append(element('p','','女神戦では道具と「逃げる」が使えないため、「癒しのしずく」と「目くらまし」は発動しません。'));
    body.append(notes);
    const actions=element('div','gd-actions');
    if(!view.unlocked)body.append(element('p','gd-note','正規冒険者に初昇級すると、挑戦が解放されます。'));
    else if(view.available)actions.append(button('女神に挑戦する','start','primary'));
    else {
      if(view.todayResult)actions.append(button('今日の戦績を見る','history','primary'));
      if(store.startPractice)actions.append(button('練習する（記録なし）','practice'));
    }
    if(actions.children.length)body.append(actions);
  }

  function fight(body) {
    const active=view.active, combat=active.combat;
    body.append(battleImage(combat,lastAction));
    if(active.weekStart>=GODDESS_SKILLS_START && active.weekStart<GODDESS_REPEATING_SKILLS_START)
      body.append(element('p','gd-note','この挑戦では、なかまの固有特技は1戦に1回です。'));
    const stats=element('div','gd-combat-stats');
    const hp=stat('残りHP',number(combat.hp)+' / '+number(combat.maxHp));
    const meter=element('progress','gd-hp');
    meter.max=combat.maxHp;meter.value=combat.hp;meter.setAttribute('aria-label','戦闘用HP');
    hp.append(meter);
    stats.append(hp,stat('与ダメージ',number(combat.score)));body.append(stats);
    const [intent,detail,kind]=forecast(combat);
    const tell=element('div','gd-tell '+kind);
    tell.append(element('strong','',intent),element('span','',detail));
    if(combat.canForecast && combat.nextIntent) {
      const next={light:'金の光矢',magic:'紫炎',judgment:'黄昏の審判'};
      tell.append(element('small','','次の予兆　'+(next[combat.nextIntent] || combat.nextIntent)));
    }
    body.append(tell);
    if(confirmRetreat) {
      const box=element('div','gd-leave');
      box.append(element('strong','','ここまでの記録で戦いを終えますか？'));
      const actions=element('div','gd-actions');
      actions.append(button('戦いを続ける','stay','primary'),button('離脱を確定','retreat'));
      box.append(actions);body.append(box);
    } else {
      const actions=element('div','gd-actions');
      actions.append(button('攻撃','attack','primary'),button('防御','guard','ward'));
      if(combat.pearlReady)actions.append(button('潮呼び','tideCall','ward'));
      body.append(actions);
    }
    if(combat.messages?.length)body.append(logList(combat.messages));
  }

  let result=null;
  function results(body) {
    if(!result)return;
    const practice=result.mode==='practice';
    const outcome=element('div','gd-outcome');
    outcome.append(element('div','gd-outcome-ring','✦'),element('h3','',resultTitles[result.status] || '戦いの記録'));
    outcome.append(element('p','','合計与ダメージ'),element('b','gd-score',number(result.score)));body.append(outcome);
    if(practice)body.append(element('p','gd-note','練習のため、週間順位と封印には加算されません。'));
    else {
      const stats=element('div','gd-stats');
      stats.append(stat('今週の自己ベスト',view.best?number(view.best.score):'未記録'),stat('現在の順位',view.best?view.best.rank+'位':'—'));body.append(stats,communityDisplay(view.community));
      shards(body,result);
    }
    const details=result.combat?.messages;
    if(details?.length)body.append(logList(details));
    const actions=element('div','gd-actions');
    actions.append(button('森の入口に戻る','close','primary'));
    if(store.startPractice)actions.append(button('練習する（記録なし）','practice'));
    body.append(actions);
  }

  async function refresh() {
    if(!dialog.open || busy || refreshing || panel==='altar')return;
    if(!store.refresh){render();return;}
    const serial=version;
    refreshing=true;clearTimeout(deadline);
    try {
      await store.refresh(getPlayer());
      if(serial===version){needsRefresh=false;error='';}
    } catch(issue) {
      if(serial===version){needsRefresh=true;error=issue?.message || '女神戦の記録を読み込めませんでした。';}
    } finally {
      if(serial===version){refreshing=false;render();}
    }
  }
  function render() {
    if(!dialog.open)return;
    const activeFocus=dialog.contains(document.activeElement)?document.activeElement.dataset?.goddessAction:null;
    clearTimeout(deadline);
    const prev=view?.active;
    read();
    if(view?.active)panel='fight';
    else if(view && panel==='fight') {result=view.lastResult;panel=result?'result':'portal';}
    const isBattle=Boolean(view?.active);
    const now=store.now?.() ?? Date.now();
    if(isBattle && !refreshing && !needsRefresh) {
      const active=view.active;
      deadline=setTimeout(refresh,Math.max(0,active.expiresAt-now)+100);
      if(prev && active.id!==prev.id)confirmRetreat=false;
    } else if(view && !refreshing && !needsRefresh) {
      const next=view.previousPending?Math.min(view.weekStart+600000,view.nextResetAt):view.nextResetAt;
      if(Number.isFinite(next))deadline=setTimeout(refresh,Math.max(0,next-now)+100);
    }
    const frame=element('div','gd-frame');
    const header=element('header','gd-head'), identity=element('div');
    const combat=view?.active?.combat;
    const practice=(isBattle?view.active:panel==='result'?result:null)?.mode==='practice';
    const turn=isBattle?'第'+combat.turn+' / '+GODDESS_TURNS+'ターン':'北東の森';
    identity.append(element('p','gd-eyebrow',(practice?'練習戦　・　':'')+turn));
    const heading=element('h2','',panel==='altar'?'女神の祭壇':panel==='result'?'女神戦の戦績':'無名の女神');heading.id='goddess-title';
    identity.append(heading);header.append(identity);
    const tools=element('div','gd-tools');
    bgmProxy=null;
    if(isBattle && bgm) {
      bgmProxy=button('♫','bgm','utility');syncBgm();tools.append(bgmProxy);
    }
    tools.append(isBattle?button('離脱','leave','utility'):button('閉じる','close','utility'));
    header.append(tools);frame.append(header);
    if(!population){counts.className='gd-counts';counts.textContent=isBattle?'街にいる人 0人　 探索中 1人':'街にいる人 1人　 探索中 0人';}
    frame.append(counts);
    const body=element('div','gd-body');
    if(!view || refreshing && !isBattle) {
      if(!needsRefresh)body.append(element('p','gd-note','女神戦の記録を確認しています…'));
    } else if(isBattle)fight(body);else if(panel==='altar')altar.render(body);else if(panel==='result')results(body);else portal(body);
    if(error){const problem=element('p','gd-error',error);problem.setAttribute('role','alert');body.append(problem);}
    frame.append(body);
    for(const control of frame.querySelectorAll('[data-goddess-action]')) {
      control.disabled=control.disabled || busy || (refreshing || needsRefresh) && !['close','bgm'].includes(control.dataset.goddessAction)
        || control.dataset.goddessAction==='close' && knownActive() && (!view || refreshing || needsRefresh);
    }
    if(needsRefresh)body.append(button('記録を読み込み直す','retry','primary'));
    frameHost.replaceChildren(frame);
    const announcement=isBattle?'第'+combat.turn+'ターン。'+forecast(combat).slice(0,2).join('。')+' 残りHP '+combat.hp+'、与ダメージ '+combat.score+'。':
      panel==='result' && result?(resultTitles[result.status] || '戦闘終了')+'。与ダメージ '+result.score+'。':'';
    if(liveStatus.textContent!==announcement)liveStatus.textContent=announcement;
    if(view && !refreshing && !needsRefresh)scene(isBattle);
    onRender(!refreshing && !needsRefresh?view:null);
    if(activeFocus)frame.querySelector('[data-goddess-action="'+activeFocus+'"]')?.focus({preventScroll:true});
    lastAction=null;
  }

  async function dispatch(action) {
    if(busy || !dialog.open)return;
    if(action==='close'){dialog.close();return;}
    if(action==='bgm'){bgm?.click();syncBgm();return;}
    if(action==='retry'){await refresh();return;}
    if(refreshing || needsRefresh)return;
    if(action==='portal') {panel='portal';altar=null;error='';dialog.scrollTop=0;await refresh();return;}
    if(action==='altar' || panel==='altar') {
      const serial=version;
      busy=true;error='';
      for(const control of dialog.querySelectorAll('button'))control.disabled=true;
      dialog.setAttribute('aria-busy','true');
      try {
        if(!altar) {
          const {createAltar}=await import('./nameless-altar.mjs?v=quest-cavern-1');
          altar=createAltar({visitAltar,element,button,number,dialog});
        }
        panel='altar';
        await altar.act(action);
      } catch(issue) {
        error=issue?.message || '欠片の記録を確認できませんでした。';
      } finally {
        busy=false;dialog.removeAttribute('aria-busy');
        if(serial===version){render();dialog.scrollTop=0;}
      }
      return;
    }
    if(action==='leave' || action==='stay'){confirmRetreat=action==='leave';render();return;}
    if(action==='history') {result=view.todayResult;panel='result';render();return;}
    const active=view?.active;
    const player=getPlayer();
    if(action!=='start' && action!=='practice' && !active)return;
    busy=true;error='';
    dialog.setAttribute('aria-busy','true');
    for(const control of dialog.querySelectorAll('button'))control.disabled=true;
    const wait=element('p','gd-working','記録を保存しています…');wait.setAttribute('role','status');
    dialog.querySelector('.gd-body')?.append(wait);
    try {
      if(action==='start')await store.start(player);
      else if(action==='practice')await store.startPractice(player);
      else await store.act(player,active.id,active.revision,action);
      confirmRetreat=false;
      lastAction=active?action:null;
      if(action==='start' || action==='practice')panel='fight';
    } catch(issue) {
      error=issue?.message || '記録を読み込めませんでした。もう一度お試しください。';
      needsRefresh=Boolean(store.refresh);
    } finally {
      busy=false;dialog.removeAttribute('aria-busy');render();
      if(dialog.open && !dialog.contains(document.activeElement))dialog.querySelector('.gd-actions button')?.focus({preventScroll:true});
    }
  }
  dialog.addEventListener('click',event=>{
    const control=event.target.closest?.('[data-goddess-action]');
    if(control)void dispatch(control.dataset.goddessAction);
  });
  dialog.addEventListener('cancel',event=>{
    if(fighting || busy || knownActive()) {
      event.preventDefault();
      if(!busy){confirmRetreat=!confirmRetreat;render();}
    }
  });
  dialog.addEventListener('close',()=>{
    clearTimeout(deadline);
    version++;refreshing=false;needsRefresh=false;altar=null;
    scene(false);result=null;confirmRetreat=false;error='';lastAction=null;onReturn();
    if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});
    returnFocus=null;
  });
  if(store.onChange)store.onChange(()=>void refresh());
  else window.addEventListener('storage',()=>{if(dialog.open && !busy)render();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden && dialog.open && !busy)void refresh();});
  function open() {
    if(dialog.open){render();return;}
    returnFocus=document.activeElement;
    panel='portal';error='';result=null;confirmRetreat=false;
    openDialog(dialog);
    if(store.refresh){void refresh();render();}else render();
    (dialog.querySelector('.gd-actions button') || dialog.querySelector('button'))?.focus({preventScroll:true});
  }
  return {open,render,renderBoard,dialog,isFighting:()=>fighting};
}
