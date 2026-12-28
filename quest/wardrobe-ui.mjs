import {adventureProgress,combatStats} from './game-core.mjs?v=quest-cavern-1';
import {gradeAt} from './grades.mjs?v=grades-v1';
import {GEAR_CATALOG,gearAbilities,abilityText,GEAR_ABILITIES} from './gear-catalog.mjs?v=quest-cavern-1';
import {paintAvatarPreview} from './field.mjs?v=quest-cavern-1';
import {displayGear,gearIcon,stats} from './forge.mjs?v=quest-cavern-1';
import {drawGrove} from './wardrobe-grove.mjs?v=wardrobe-v1';
import {slots,slotNames,series,seriesSkins,choices,wornItems,appearanceOrder,gearOrder,uniqueLimitReached} from './wardrobe-state.mjs?v=quest-cavern-1';

const $=id=>document.getElementById('wr-'+id);
const directions=['down','right','up','left'],labels=['正面','右向き','背面','左向き'];
const format=new Intl.NumberFormat('ja-JP',{maximumFractionDigits:2});
const paths={
  head:'M4 17V10a8 8 0 0 1 16 0v7l-5 4v-7l3-3H6l3 3v7zM12 3v10',
  body:'M3 5l5-3q4 7 8 0l5 3-1 6-3-1 1 10-6 2-6-2 1-10-3 1z M7 13l5 3 5-3M12 6v10',
  legs:'M5 3h9v10l6 3 1 5H4l2-7zM5 7h9m-9 11h15M6 13h8',
  weapon:'M5 19l-2 2m1-6 5 5m-3-3 3-3m-1-1L18 3l4-1-1 5-10 9M6 11l7 7',
  shield:'M4 5l8-3 8 3v6q0 7-8 11-8-4-8-11zM12 6v11',
  arms:'M6 3l12 1-1 8 3 2-3 6-7 1-5-4 3-5zM7 9l10 1M8 12h9M10 16l1 4',
  hp:'M12 21L3 12C-3 3 9 0 12 7c3-7 15-4 9 5z'
};
function node(tag,content,cls) {
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(content!=null)el.textContent=content;
  return el;
}
function button(key,value,label) {
  const b=node('button');
  b.type='button';b.dataset[key]=value;
  if(label){b.title=label;b.setAttribute('aria-label',label);}
  return b;
}
function canvas(w=96,h=104) {
  const c=node('canvas');c.width=w;c.height=h;c.setAttribute('aria-hidden','true');return c;
}
function glyph(key) {
  const el=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const path=document.createElementNS(el.namespaceURI,'path');
  el.setAttribute('viewBox','0 0 24 24');el.setAttribute('aria-hidden','true');
  path.setAttribute('d',paths[key]);el.append(path);return el;
}
function token(slot,id,item) {
  if(!id)return glyph(slot);
  const el=node('img');el.alt='';el.src=item?.nameless?.icon || gearIcon(id);return el;
}
const pressed=(el,on)=>el.setAttribute('aria-pressed',String(Boolean(on)));
const optionId=entry=>entry.item?.id ?? entry.gearId;

export function createWardrobe({game,assets,trade}) {
  const dialog=document.getElementById('wardrobe-dialog');
  const ground=canvas(240,200),actor=canvas(288,312),ctx=$('hero').getContext('2d');
  drawGrove(ground.getContext('2d'));
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let view,gear,busy,trial=null,slot='head',skin=false,walking=false,facing=0;
  let appearance,options=[],frame=0,last=0,order=null;
  function baseSkins() {
    return {...view.wardrobe.skins};
  }
  function look(skins,hideHead,effects) {
    const visual={avatar:game.avatar,grade:game.grade,hideHead,effects,art:{}};
    for(const s of slots) {
      visual[s]=skins[s] || gear[s]?.gearId || null;
      if(GEAR_CATALOG[visual[s]]?.origin==='nameless') {
        const piece=view.gear.find(item=>item.gearId===visual[s]);
        if(piece?.nameless?.look)visual.art[s]=piece.nameless.look;
        if(!trial && piece?.nameless?.rings?.hp)visual.glow=piece.nameless.rings.combat?2:1;
      }
    }
    for(const s of ['shield','weapon'])visual[s+'Level']=skins[s] || gear[s]?.nameless?0:gear[s]?.level || 0;
    return visual;
  }
  function draw(t) {
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(ground,0,0,720,600);
    if(appearance.effects && !reduce.matches) {
      for(let i=1;i<=32;i++) {
        const phase=(i*.347+t*.00006)%1;
        const x=(i*427)%720+Math.sin(i+t*.001)*12,y=(i*91)%360+128-105*phase;
        ctx.fillStyle='rgba(255,249,154,'+(Math.sin(phase*Math.PI)**2*.92)+')';
        ctx.fillRect(Math.round(x),Math.round(y),i%3?3:5,3);
      }
    }
    ctx.fillStyle='#0d1e27a1';ctx.beginPath();ctx.ellipse(360,454,84,13,0,0,2*Math.PI);ctx.fill();
    paintAvatarPreview(actor,assets,{...appearance,facing:directions[facing],
      frame:walking?1+Math.floor(t/185)%2:0,t:reduce.matches?0:t/1000});
    ctx.drawImage(actor,216,177);
  }
  function animate(t) {
    if(!dialog.open)return;
    if(appearance && t-last>=50) {last=t;draw(t);}
    frame=requestAnimationFrame(animate);
  }
  function portrait(style) {
    const el=canvas();
    paintAvatarPreview(el,assets,look(style.skins,style.hideHead,false));
    return el;
  }
  function shortcuts() {
    $('series').replaceChildren(...Object.entries(series).map(([id,name])=>{
      const b=button('wrSet',id,name+'シリーズを試着');
      const skins=seriesSkins(id);
      b.append(portrait({skins,hideHead:false}),node('span',name));
      pressed(b,slots.every(s=>appearance[s]===skins[s]));
      return b;
    }));
  }
  function closet() {
    const w=view.wardrobe;
    $('saved').replaceChildren(...w.styles.map((style,i)=>{
      const row=node('div'),save=button('wrSave',i),load=button('wrLoad',i);
      save.textContent=style?'上書き':'保存';load.textContent='着替える';
      save.disabled=busy || Boolean(view.run);
      load.disabled=save.disabled || !style;
      row.append(style?portrait(style):glyph('body'),node('b','コーデ '+(i+1)),save,load);
      return row;
    }));
  }
  function stage() {
    $('name').textContent=document.getElementById('town-self-name').textContent;
    $('grade').textContent=gradeAt(game.grade).name+'　Lv.'+adventureProgress(game.xp,game.grade).level;
    $('slots').replaceChildren(...slots.map(s=>{
      const id=appearance[s],def=GEAR_CATALOG[id];
      const b=button('wrSlot',s,slotNames[s]+'　'+(def?.name || '装備なし'));
      b.append(token(s,id,view.gear.find(item=>item.gearId===id)),node('small',slotNames[s]));
      if(view.wardrobe.skins[s] && view.wardrobe.skins[s]!==gear[s]?.gearId && !trial)b.append(node('b','✦'));
      b.classList.toggle('wr-unique',Boolean(def?.unique));
      b.classList.toggle('wr-hidden',s==='head' && appearance.hideHead);
      pressed(b,s===slot);return b;
    }));
    const values=combatStats(game);
    $('stats').replaceChildren(...[['hp','HP','hp'],['attack','攻撃','weapon'],['defense','守備','shield']].map(([key,label,icon])=>{
      const el=node('span');
      el.append(glyph(icon),label,node('b',format.format(values[key])));return el;
    }));
    $('facing').textContent=labels[facing];
    pressed($('walk'),walking);$('walk').querySelector('span').textContent=walking?'停止':'歩行';
    draw(performance.now());
  }
  function details(current) {
    const info=$('info'),w=view.wardrobe;
    const def=GEAR_CATALOG[current?.gearId];
    const name=current?.item?displayGear(current.item):def?.name || slotNames[slot]+'は装備なし';
    const title=node('div',null,'wr-id');
    const icon=node('div',null,'wr-icon');
    icon.classList.toggle('wr-unique',Boolean(def?.unique));
    icon.append(token(slot,current?.gearId,current?.item));
    const copy=node('div');
    const badges=node('div',null,'wr-badges');
    if(def?.rank)badges.append(node('em',def.unique?'UNIQUE':def.rank,def.unique?'wr-special':''));
    if(def && !skin)badges.append(node('span',stats(current.item || current)));
    if(current?.item?.foundFloor)badges.append(node('span','地下'+current.item.foundFloor+'階'));
    if(view.run?.finds?.includes(current?.item?.id))badges.append(node('span','未帰還'));
    if(!trial && def)badges.append(node('span',skin && w.skins[slot]?'外見変更中':'装備中'));
    if(trial)badges.append(node('span','試着中'));
    copy.append(node('h4',name),badges);
    title.append(icon,copy);info.replaceChildren(title);
    if(def?.description)info.append(node('p',def.description,'wr-trait'));
    const abilities=skin?[]:gearAbilities(current?.item);
    if(abilities.length) {
      const descriptions=node('details'),ops=node('summary',null,'wr-ops');
      descriptions.append(ops);
      for(const op of abilities) {
        const detail=node('span',abilityText(op));
        const {name,description}=GEAR_ABILITIES[op.id];
        detail.title=description;ops.append(detail);
        const line=node('p');line.append(node('b',name),description);
        descriptions.append(line);
      }
      ops.append(node('small','効果を見る'));
      info.append(descriptions);
    }
    if(!skin && trial?.item && trial.item.id!==gear[slot]?.id) {
      // Set thresholds are private. A hypothetical trial must not carry the
      // active loadout's set bonuses into an unrelated combination.
      if(trial.item.nameless || gear[slot]?.nameless) {
        info.append(node('p','組み合わせによる効果は、装備後に確認できます。','wr-hint'));
      } else {
      const before=combatStats(game);
      const after=combatStats({...game,gearLoadout:{...gear,[slot]:trial.item}});
      const comparison=node('div',null,'wr-comparison');
      const changes=node('div','装備後');
      for(const [key,label] of [['hp','最大HP'],['attack','攻撃'],['defense','守備']]) {
        const delta=after[key]-before[key];
        const change=node('span',label+' '+format.format(after[key]));
        if(Math.abs(delta)>=.005)change.append(node('b',' ('+(delta>0?'+':'')+format.format(delta)+')',delta>0?'wr-better':'wr-lower'));
        changes.append(change);
      }
      comparison.append(changes);
      const worn=gear[slot];
      if(worn) {
        const abilities=gearAbilities(worn).map(abilityText);
        const summary=node('details');
        summary.append(node('summary','装備中の「'+displayGear(worn)+'」と比較'));
        const trait=GEAR_CATALOG[worn.gearId].description;
        if(trait)summary.append(node('p',trait));
        summary.append(node('p',abilities.join(' ／ ') || '追加能力なし'));
        comparison.append(summary);
      }
      info.append(comparison);
      }
    }
    let hint='';
    if(skin)hint='性能は変更しません。実際の装備　'+displayGear(gear[slot]);
    else if(!trial && w.skins[slot] && w.skins[slot]!==gear[slot]?.gearId)hint='外見は「'+GEAR_CATALOG[w.skins[slot]].name+'」。装備を替えると元の姿に戻ります。';
    else if(!def)hint='絵を選ぶと試着できます。';
    else if(def.origin==='nameless')hint='死亡時も保持。ユニークの装備制限には含まれません。';
    else if(def.unique)hint='死亡時も保持。ユニークは2点まで装備できます。';
    else if(!trial && !abilities.length)hint='装備の絵を選ぶと、変更前に試着できます。';
    if(trial?.series) {
      const n=Object.values(seriesSkins(trial.series)).filter(id=>w.unlocked.includes(id)).length;
      hint=series[trial.series]+'シリーズ　外見登録 '+n+' / 6。'+(n<6?'全6点を持ち帰ると一括で変更できます。':'見た目だけを6部位まとめて変更します。');
    } else if(trial && !current.available) {
      hint=skin?'未登録の外見です。洞窟から持ち帰ると使えます。':'試着のみ。装備するには道具袋にこの品が必要です。';
    } else if(trial?.item && uniqueLimitReached(view,trial.item)) {
      hint='ユニークは2点までです。先にほかの部位のユニークを外してください。';
    }
    if(view.run && skin)hint='探索中は試着のみ。外見の変更と保存は街でできます。';
    if(hint)info.append(node('p',hint,'wr-hint'));
  }
  function list(current) {
    const selected=current && (skin?current.gearId:optionId(current));
    const panel=$('list'),scroll=panel.scrollTop;
    panel.replaceChildren(...options.map(option=>{
      const {gearId,item,available}=option,def=GEAR_CATALOG[gearId];
      const id=optionId(option),active=id===selected;
      const name=item?displayGear(item):def.name;
      const b=button('wrPick',id,name+(available?'':'（試着のみ）'));
      b.classList.toggle('wr-unique',Boolean(def.unique));
      b.classList.toggle('wr-locked',!available);
      const tile=node('span',null,'wr-icon');
      tile.append(token(slot,gearId,item));
      const flag=active?'✓':!available?'未':item?.id===view.equipped[slot]?'装':def.unique?'U':'';
      if(flag)tile.append(node('b',flag));
      const count=item?.abilities?.length;
      b.append(tile,node('small',(series[def.style] || name)+(count && series[def.style]?' '+count+'枠':'')));
      pressed(b,active);
      return b;
    }));
    panel.scrollTop=scroll;
  }
  function paint() {
    if(!view?.wardrobe)return;
    const w=view.wardrobe;
    const skins=trial?.series?seriesSkins(trial.series):baseSkins();
    if(trial)skins[slot]=trial.gearId;
    const reveal=trial && (slot==='head' || trial.series);
    appearance=look(skins,reveal?false:w.hideHead,w.effects && !reduce.matches);
    options=choices(view,slot,skin);
    const current=trial || (skin && w.skins[slot]?{gearId:w.skins[slot]}:gear[slot] && {gearId:gear[slot].gearId,item:gear[slot]});
    order=null;
    if(trial)order=skin?appearanceOrder(view,{...w,skins,hideHead:appearance.hideHead}):gearOrder(view,slot,trial.item);
    const apply=$('apply');
    apply.disabled=busy || !order;
    apply.textContent=trial?(order?(skin?'見た目を適用':'装備する'):'試着のみ'):skin?'現在の見た目':gear[slot]?'装備中':'装備なし';
    $('reset').disabled=!trial;
    $('slot').textContent=slotNames[slot];
    const total=options.filter(o=>o.available).length;
    $('count').textContent=skin?'外見登録 '+total+' / '+options.length:'所持 '+total+' 点';
    $('clear').textContent=skin?'装備の姿に戻す':'装備を外す';
    $('clear').disabled=busy || (skin ? Boolean(view.run) || !w.skins[slot] : !gearOrder(view,slot,gear[slot],true));
    for(const b of dialog.querySelectorAll('[data-wr-mode]'))pressed(b,b.dataset.wrMode===(skin?'skin':'gear'));
    for(const b of [$('helmet'),$('effects'),$('outfits')])b.disabled=busy || Boolean(view.run);
    $('helmet').textContent=w.hideHead?'兜を表示':'兜を隠す';pressed($('helmet'),!w.hideHead);
    $('effects').textContent='演出 '+(w.effects?'ON':'OFF');pressed($('effects'),w.effects);
    stage();list(current);details(current);shortcuts();
    if(!$('closet').hidden)closet();
  }
  function render(snapshot,disabled) {
    if(!dialog.open)return;
    if(snapshot?.run?.snapshot?.battle) {dialog.close();return;}
    if(view?.ownerUid!==snapshot?.ownerUid || snapshot?.run)showCloset(false);
    if(view?.ownerUid!==snapshot?.ownerUid || view?.sequence!==snapshot?.sequence)trial=null;
    busy=disabled;view=snapshot;
    $('loading').hidden=Boolean(view?.wardrobe);
    $('room').hidden=!view?.wardrobe;
    if(!view?.wardrobe) {
      appearance=null;
      $('outfits').disabled=true;
      $('closet').hidden=true;
      $('loading').textContent=view?'装備室の記録を更新してください。':'装備を確認中…';
      return;
    }
    gear=wornItems(view);
    paint();
  }
  function showCloset(show) {
    $('closet').hidden=!show;
    $('outfits').setAttribute('aria-expanded',String(show));
    if(show){trial=null;dialog.scrollTop=0;paint();}
  }
  function applyAppearance(patch) {
    const next=appearanceOrder(view,{...view.wardrobe,...patch});
    if(next && !busy)trade(next);
  }
  dialog.addEventListener('click',event=>{
    const b=event.target.closest('button');
    if(!b || b.disabled || !view?.wardrobe)return;
    const d=b.dataset;
    if(d.rotate) {
      facing=(facing+Number(d.rotate)+4)%4;$('facing').textContent=labels[facing];draw(performance.now());return;
    }
    if(b===$('outfits'))return showCloset($('closet').hidden);
    if(d.wrSave!==undefined) {
      if(!view.run && !busy)trade({action:'saveOutfit',index:Number(d.wrSave),expectedUid:view.ownerUid});
      return;
    }
    if(d.wrLoad!==undefined) {
      const style=view.wardrobe.styles[Number(d.wrLoad)];
      if(style){showCloset(false);skin=true;applyAppearance(style);}
      return;
    }
    if(b===$('apply')) {
      if(order && !busy)trade(order);
      return;
    }
    if(b===$('clear')) {
      if(skin){const skins=baseSkins();delete skins[slot];applyAppearance({skins});}
      else {const remove=gearOrder(view,slot,gear[slot],true);if(remove && !busy)trade(remove);}
      return;
    }
    if(b===$('helmet'))return applyAppearance({hideHead:!view.wardrobe.hideHead});
    if(b===$('effects'))return applyAppearance({effects:!view.wardrobe.effects});
    if(d.wrSlot || d.wrMode) {
      if(d.wrSlot)slot=d.wrSlot;
      if(d.wrMode)skin=d.wrMode==='skin';
      trial=null;$('list').scrollTop=0;
    } else if(d.wrPick) {
      const picked=options.find(o=>optionId(o)===d.wrPick);
      if(!picked)return;
      const same=skin?view.wardrobe.skins[slot]===picked.gearId:picked.item && picked.item.id===view.equipped[slot];
      trial=same?null:picked;
    } else if(d.wrSet) {
      skin=true;
      trial={gearId:seriesSkins(d.wrSet)[slot],series:d.wrSet};
    } else if(b===$('walk'))walking=!walking;
    else if(b===$('reset'))trial=null;
    else return;
    if(trial)showCloset(false);
    paint();
    // Series controls sit below the fold on a phone. Bring the result into view.
    if(d.wrSet && $('hero').getBoundingClientRect().top < dialog.getBoundingClientRect().top)dialog.scrollTop=0;
    if(d.wrPick || d.wrSet || d.wrSlot) {
      const key=d.wrPick?'wrPick':d.wrSet?'wrSet':'wrSlot';
      Array.from(dialog.querySelectorAll('button')).find(other=>other.dataset[key]===d[key])?.focus({preventScroll:true});
    }
  });
  dialog.addEventListener('close',()=>{cancelAnimationFrame(frame);trial=null;appearance=null;});
  return {render,open() {
    slot='head';skin=false;walking=false;facing=0;trial=null;
    $('list').scrollTop=0;showCloset(false);
    cancelAnimationFrame(frame);frame=requestAnimationFrame(animate);
  }};
}
