"use strict";

const {COMPANIONS,COMPANION_COLORS,companionProgress,MAX_COMPANION_WINS}=require("./quest-engine/companions.mjs");
const {companionSkill}=require("./quest-engine/companion-skills.mjs");
const COMPANION_ACTIONS=new Set(["recruitCompanion","selectCompanion","claimLeviathanCompanion"]);
const isKind=kind=>typeof kind==="string" && Object.hasOwn(COMPANIONS,kind);
const isVariant=variant=>Number.isInteger(variant) && variant>=0 && variant<COMPANION_COLORS.length;

function initialCompanions() {
  return {members:{},active:null,pending:null,firstWins:0};
}
function activeCompanion(book) {
  if(!book.active)return null;
  const {kind,variant}=book.active;
  const {level,wins}=companionProgress(book.members[kind].wins);
  return {kind,variant,level,wins,colors:[...book.members[kind].colors]};
}
function announceColor(event,kind,variant,member) {
  event.companionColor={kind,variant};
  event.messages ??= [];
  const name=COMPANIONS[kind].name;
  if(variant===0) {
    event.messages.push(name+"の通常の姿を図鑑に初登録！");
    return;
  }
  const {colors}=member;
  const {level}=companionProgress(member.wins);
  const before=companionSkill({kind,level,colors:colors.filter(color=>color!==variant)});
  const after=companionSkill({kind,level,colors});
  const missing=COMPANION_COLORS.filter((_,id)=>id!==0 && !colors.includes(id));
  event.messages.push(
    COMPANION_COLORS[variant]+"の"+name+"を図鑑に初登録！",
    "「"+after.name+"」の色違い強化 ＋"+before.colorBonus+"% → ＋"+after.colorBonus+"%",
    missing.length ? "あと"+missing.length+"色（"+missing.join("・")+"）で最大強化" : "3色そろって最大強化！",
  );
}
function parseCompanionOrder(data,invalid) {
  if(data.action==="claimLeviathanCompanion")return {action:data.action};
  if(data.action==="recruitCompanion") {
    if(typeof data.offerId!=="string" || !/^[0-9a-f]{32}$/.test(data.offerId) || typeof data.accept!=="boolean")invalid();
    return {action:data.action,offerId:data.offerId,accept:data.accept};
  }
  if(data.kind===null)return {action:data.action,kind:null};
  if(!isKind(data.kind) || !isVariant(data.variant) || (COMPANIONS[data.kind].source && data.variant!==0))invalid();
  return {action:data.action,kind:data.kind,variant:data.variant};
}
function applyCompanionOrder(state,order,requireState) {
  const book=state.companions;
  if(order.action==="claimLeviathanCompanion") {
    requireState(!state.run && state.leviathan?.wins>0 && !book.members.leviathan,
      "街のギルドで初討伐後にリヴァイアサンを迎えられます。");
    const first=!Object.keys(book.members).length;
    book.members.leviathan={wins:0,colors:[0]};
    if(first)book.active={kind:"leviathan",variant:0};
    return {event:{type:order.action,kind:"leviathan",variant:0}};
  }
  if(order.action==="selectCompanion") {
    requireState(!state.run,"なかまの同行と姿は街のギルドで選んでください。");
    const {kind,variant}=order;
    requireState(kind===null || book.members[kind]?.colors.includes(variant),"このなかまの姿はまだ図鑑に登録されていません。");
    book.active=kind===null?null:{kind,variant};
    return {event:{type:order.action,active:book.active}};
  }
  const offer=book.pending;
  requireState(offer && order.offerId===offer.id,"このなかまの申し出は解決済みです。");
  const {kind,variant}=offer;
  const event={type:order.action,accepted:order.accept,kind,variant};
  if(order.accept) {
    const first=Object.keys(book.members).length===0;
    book.members[kind]={wins:0,colors:[variant]};
    if(variant!==0)announceColor(event,kind,variant,book.members[kind]);
    if(first) {
      book.active={kind,variant};
      if(state.run)state.run.revision++;
    }
  }
  book.pending=book.queuedOffers?.shift() ?? null;
  if(!book.queuedOffers?.length)delete book.queuedOffers;
  return {event};
}
function trainActiveCompanion(book,event) {
  if(book.active) {
    const activeKind=book.active.kind, member=book.members[activeKind];
    const before=companionProgress(member.wins);
    member.wins=Math.min(MAX_COMPANION_WINS,before.wins+1);
    const {level}=companionProgress(member.wins);
    if(level>before.level) {
      event.companionLevel={kind:activeKind,level};
      event.messages.push(COMPANIONS[activeKind].name+"がなかまLv."+level+"に上がった！");
      const skill=companionSkill({kind:activeKind,level:before.level,colors:member.colors});
      if(level===skill.nextLevel)event.messages.push("固有特技「"+skill.name+"」が強くなった！");
    }
  }
}
function recordCompanionVictory(book,battle,event,offerId,roll) {
  const {kind,variant}=battle;
  if(!isKind(kind) || !isVariant(variant))return;
  const species=COMPANIONS[kind];
  if(species.source==="fishingBoss" || (species.source && variant!==0))return;
  trainActiveCompanion(book,event);
  const owned=book.members[kind];
  if(owned) {
    if(!owned.colors.includes(variant)) {
      owned.colors.push(variant);
      owned.colors.sort((a,b)=>a-b);
      announceColor(event,kind,variant,owned);
    }
    return;
  }
  // A different tab can win another encounter before the current offer is answered.
  // Keep at most one ordinary offer and one for each as-yet-unrecruited rare species.
  const offers=book.pending?[book.pending,...(book.queuedOffers ?? [])]:[];
  if(species.source==="rareCave") {
    const counts=book.rareWins ??= {};
    counts[kind]=Math.min(species.guaranteedKills,(counts[kind] ?? 0)+1);
    if(offers.some(offer=>offer.kind===kind))return;
    if(counts[kind]<species.guaranteedKills && roll>=species.chance)return;
  } else {
    if(offers.some(offer=>!COMPANIONS[offer.kind].source))return;
    const firstOffer=book.firstWins<10;
    if(firstOffer)book.firstWins++;
    if(!(firstOffer && book.firstWins===10) && roll>=species.chance)return;
    book.firstWins=10;
  }
  const offer={id:offerId,kind,variant};
  if(book.pending) {
    book.queuedOffers ??= [];
    book.queuedOffers.push(offer);
  } else book.pending=offer;
}
module.exports={COMPANION_ACTIONS,initialCompanions,activeCompanion,parseCompanionOrder,applyCompanionOrder,recordCompanionVictory,trainActiveCompanion};
