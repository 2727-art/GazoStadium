// Only the expanded list subscribes to opt-in changes. It never watches a
// remote channel's positions or stamps.
export function createTownMatchList({canInvite,invite}) {
  const details=document.getElementById('town-match-list');
  const toggle=document.getElementById('town-seeking');
  const list=document.getElementById('town-seekers');
  const status=document.getElementById('town-seek-status');
  const retry=document.getElementById('town-seek-retry');
  let network=null,stop=null,epoch=0,timer,loading=false,again=false,loaded=false;
  let enabled=null,setting=false,preferenceVersion=0;
  const buttons=new Map();
  function paint() {
    toggle.disabled=!network || enabled===null || setting;
    toggle.setAttribute('aria-pressed',String(enabled===true));
    toggle.textContent=enabled?'希望を取り下げる':'対戦を希望する';
    for(const button of buttons.values())button.disabled=!canInvite();
  }
  function render(peers) {
    const names=new Set(peers.map(peer=>peer.id));
    for(const [id,button] of buttons) {
      if(!names.has(id)){button.closest('li').remove();buttons.delete(id);}
    }
    for(const peer of peers) {
      let button=buttons.get(peer.id);
      if(!button) {
        const row=document.createElement('li'),info=document.createElement('span');
        info.append(document.createElement('b'),document.createElement('small'));
        button=document.createElement('button');button.type='button';button.dataset.seeker=peer.id;
        button.textContent='申し込む';
        button.addEventListener('click',()=>{if(canInvite())invite(peer.id);});
        row.append(info,button);list.append(row);buttons.set(peer.id,button);
      }
      const info=button.previousElementSibling;
      info.firstElementChild.textContent=peer.name;
      info.lastElementChild.textContent='Ch.'+peer.channel;
      button.setAttribute('aria-label',peer.name+'さんに通常1on1を申し込む');
    }
    paint();
  }
  async function refresh() {
    if(!network || !details.open)return;
    if(loading){again=true;return;}
    const token=epoch,version=preferenceVersion;
    loading=true;retry.hidden=true;
    if(!loaded)status.textContent='対戦希望者を読み込み中…';
    try {
      const {peers,enabled:optedIn}=await network.listSeekers();
      if(token!==epoch)return;
      if(version===preferenceVersion && !setting)enabled=optedIn;
      loaded=true;render(peers);
      status.textContent=peers.length?'対戦希望者 '+peers.length+'人':'ほかに対戦希望者はいません。';
    } catch {
      if(token!==epoch)return;
      status.textContent='対戦希望者の一覧を読み込めませんでした。';
      render([]);retry.hidden=false;
    } finally {
      if(token===epoch){loading=false;if(again){again=false;schedule();}}
    }
  }
  function schedule() {clearTimeout(timer);timer=setTimeout(refresh,150);}
  function subscribe() {
    stop?.();stop=null;clearTimeout(timer);epoch++;loading=false;again=false;loaded=false;
    enabled=null;setting=false;buttons.clear();list.replaceChildren();retry.hidden=true;
    paint();
    if(!details.open)return;
    status.textContent=network?'対戦希望者を読み込み中…':'街への接続を待っています。';
    if(network){stop=network.watchSeekers(schedule);schedule();}
  }
  details.addEventListener('toggle',subscribe);
  retry.addEventListener('click',()=>void refresh());
  toggle.addEventListener('click',async()=>{
    if(!network || setting || enabled===null)return;
    const token=epoch;
    setting=true;preferenceVersion++;paint();
    try {
      const result=await network.setSeeking(!enabled);
      if(token===epoch){enabled=result.enabled;schedule();}
    } catch {
      if(token===epoch){status.textContent='対戦希望を更新できませんでした。';retry.hidden=false;enabled=null;}
    } finally {
      if(token===epoch){setting=false;paint();}
    }
  });
  return connection=>{
    if(connection!==network){network=connection;subscribe();}
    else paint();
  };
}
