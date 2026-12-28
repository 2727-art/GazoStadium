import {GEAR_CATALOG,GEAR_SLOTS,abilityText} from './gear-catalog.mjs?v=quest-cavern-1';
import {stats,displayGear} from './forge.mjs?v=quest-cavern-1';

// The altar has no progression table or artwork. It shows the current item
// and one server-supplied offer. The receipt always precedes the reveal.
export function createAltar({visitAltar,element,button,number,dialog}) {
  let state=null,slot=null,message='',confirm=false,signature='';
  const name=s=>GEAR_CATALOG[s+'-nameless'].name;
  const owned=s=>state.gear.find(g=>g.gearId===s+'-nameless');
  function render(body) {
    const back=button(slot?'装備一覧に戻る':'女神のもとに戻る',slot?'list':'portal','utility');
    if(!state) {
      body.append(back,button('記録を確認する','altar'));
      return;
    }
    const {shards,stored,exchange,effects}=state.nameless;
    const bar=element('div','gd-altar-bar');
    bar.append(back,element('b','','無名の欠片　'+number(shards)));body.append(bar);
    if(message) {
      const status=element('p','gd-reveal',message);status.role='status';body.append(status);
    }
    if(!slot) {
      body.append(element('p','gd-inscription','誰の記憶にも残らなかった、名もなき者の遺物。'));
      const list=element('div','gd-offers');
      for(const s of GEAR_SLOTS) {
        const item=owned(s), held=stored.includes(s);
        const choice=button('','select-'+s,'gd-piece');
        choice.disabled=held;
        const label=element('span','');
        label.append(element('b','',item?displayGear(item):name(s)),element('small','',
          held?'ギルドの倉庫に保管中':item?stats(item)+(state.equipped[s]===item.id?'　装備中':''):'交換　'+number(exchange)+' 個'));
        choice.append(element('span','gd-unknown',item?'◇':'？'),label);
        list.append(choice);
      }
      body.append(list,element('p','gd-note','各部位は１点限り。死亡しても失われません。売却・廃棄はできません。'));
    } else {
      const item=owned(slot), detail=element('section','gd-offer-detail');
      detail.append(element('h3','',item?displayGear(item):name(slot)));
      if(item) {
        detail.append(element('strong','',stats(item)));
        for(const trait of item.abilities)detail.append(element('p','',abilityText(trait)));
      } else detail.append(element('p','','手にするまで、その姿はわからない。'));
      const invitation=item?.nameless.invitation;
      const cost=item?item.nameless.cost:exchange;
      const actions=element('div','gd-actions');
      if(invitation) {
        detail.classList.add('gd-awakening');
        detail.append(element('p','gd-oracle',invitation.message),element('p','gd-note',invitation.hint));
        const input=element('input','gd-name');input.type='text';input.maxLength=24;
        input.value=signature;input.placeholder=invitation.title;input.setAttribute('aria-label',invitation.title);
        input.readOnly=confirm;
        input.addEventListener('input',()=>{signature=input.value;});
        detail.append(input);
        actions.append(button(confirm?'この名前で確定する':invitation.title,confirm?'commit':'confirm','primary'));
      } else if(cost) {
        detail.append(element('p','gd-price','必要な欠片　'+number(cost)+' 個'));
        if(shards<cost)detail.append(element('p','gd-note','あと '+number(cost-shards)+' 個で'+(item?'強化':'交換')+'できます。'));
        else if(confirm)detail.append(element('p','gd-note','欠片を '+number(cost)+' 個捧げます。残り '+number(shards-cost)+' 個'));
        else detail.append(element('p','gd-inscription','この先に何が待つのか、知る者はいない。'));
        const submit=button((confirm?'欠片を捧げて':'')+(item?'強化する':'交換する'),confirm?'commit':'confirm','primary');
        submit.disabled=shards<cost;actions.append(submit);
      }
      if(confirm)actions.append(button('やめる','cancel'));
      else if(item && state.equipped[slot]!==item.id)actions.append(button('装備する','wear'));
      else if(item)detail.append(element('p','gd-note','装備中'));
      if(actions.childElementCount)detail.append(actions);
      body.append(detail);
    }
    if(effects.length) {
      const active=element('section','gd-active');
      active.append(element('b','','発動中のセット効果'));
      for(const effect of effects)active.append(element('p','',effect));
      body.append(active);
    }
  }
  async function act(action) {
    message='';
    if(action==='confirm') {
      if(owned(slot)?.nameless.invitation && !/^[\p{L}\p{N}々ー・][\p{L}\p{N}々ー・　 ]{0,11}$/u.test(signature.trim().normalize('NFC')))
        throw new Error('名前は文字と数字・中黒・空白で１〜12文字にしてください。');
      confirm=true;return;
    }
    if(action==='cancel'){confirm=false;return;}
    if(action==='list' || action.startsWith('select-')) {
      slot=action==='list'?null:action.slice(7);signature='';confirm=false;return;
    }
    let command=null;
    if(slot && state) {
      const item=owned(slot);
      if(action==='wear' && item && !confirm)command={action:'equipGear',itemId:item.id};
      else if(action==='commit' && confirm) {
        command=item?.nameless.invitation?{action:'dedicateNameless',slot,text:signature}:
          {action:item?'temperNameless':'exchangeNameless',slot,expectedLevel:item?.level ?? -1,expectedCost:item?item.nameless.cost:state.nameless.exchange};
      }
    }
    confirm=false;
    try {
      const next=await visitAltar(command);
      if(state && next.ownerUid!==state.ownerUid)throw new Error('冒険者が変わりました。再度確認してください。');
      state=next;
      if(command && owned(slot)) {
        const subject=displayGear(owned(slot));
        message=subject+({equipGear:' を装備しました。',temperNameless:' に強化しました。',exchangeNameless:' を手に入れました。',dedicateNameless:' に名前を与えました。'})[command.action];
        signature='';
      }
    } catch(error) {
      state=null;slot=null;signature='';throw error;
    }
  }
  return {act,render};
}
