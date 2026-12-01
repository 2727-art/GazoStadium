"use strict";

const {COMPANIONS,COMPANION_COLORS,companionProgress,MAX_COMPANION_WINS}=require("./quest-engine/companions.mjs");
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
  return {kind,variant,level,wins};
}
function parseCompanionOrder(data,invalid) {
  if(data.action==="claimLeviathanCompanion")return {action:data.action};
  if(data.action==="recruitCompanion") {
    if(typeof data.offerId!=="string" || !/^[0-9a-f]{32}$/.test(data.offerId) || typeof data.accept!=="boolean")invalid();
    return {action:data.action,offerId:data.offerId,accept:data.accept};
  }
  if(data.kind===null)return {action:data.action,kind:null};
  if(!isKind(data.kind) || !isVariant(data.variant))invalid();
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
  if(order.accept) {
    const first=Object.keys(book.members).length===0;
    book.members[kind]={wins:0,colors:[variant]};
    if(first) {
      book.active={kind,variant};
      if(state.run)state.run.revision++;
    }
  }
  book.pending=null;
  return {event:{type:order.action,accepted:order.accept,kind,variant}};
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
    }
  }
}
function recordCompanionVictory(book,battle,event,offerId,roll) {
  const {kind,variant}=battle;
  if(!isKind(kind) || !isVariant(variant))return;
  trainActiveCompanion(book,event);
  const owned=book.members[kind];
  if(owned) {
    if(!owned.colors.includes(variant)) {
      owned.colors.push(variant);
      owned.colors.sort((a,b)=>a-b);
      event.companionColor={kind,variant};
      event.messages.push(COMPANIONS[kind].name+"の「"+COMPANION_COLORS[variant]+"」の姿を図鑑に登録した！");
    }
    return;
  }
  if(book.pending)return;
  const firstOffer=book.firstWins<10;
  if(firstOffer)book.firstWins++;
  if((firstOffer && book.firstWins===10) || roll<COMPANIONS[kind].chance) {
    book.firstWins=10;
    book.pending={id:offerId,kind,variant};
  }
}
module.exports={COMPANION_ACTIONS,initialCompanions,activeCompanion,parseCompanionOrder,applyCompanionOrder,recordCompanionVictory,trainActiveCompanion};
