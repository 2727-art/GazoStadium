"use strict";

const {randomInt}=require("node:crypto");
const {COMPANIONS,COMPANION_COLORS,COMPANION_RANKS,companionProgress,MAX_COMPANION_WINS,
  companionRankBonus,rollCompanionRank}=require("./quest-engine/companions.mjs");
const {companionSkill}=require("./quest-engine/companion-skills.mjs");
const COMPANION_ACTIONS=new Set(["recruitCompanion","selectCompanion","claimLeviathanCompanion"]);
const isKind=kind=>typeof kind==="string" && Object.hasOwn(COMPANIONS,kind);
const isVariant=variant=>Number.isInteger(variant) && variant>=0 && variant<COMPANION_COLORS.length;

function initialCompanions() {
  return {members:{},active:null,support:null,pending:null,firstWins:0};
}
// Pre-rank saves, including offers waiting for an answer, always resume at B.
function savedRank(rank) {
  return typeof rank==="string" && Object.hasOwn(COMPANION_RANKS,rank)?rank:"B";
}
function loadCompanions(book) {
  if(!book)return initialCompanions();
  for(const member of Object.values(book.members)) {
    member.rank=savedRank(member.rank);
    const target=COMPANION_RANKS[member.rank].bond;
    if(!Number.isInteger(member.bond) || member.bond<0 || member.bond>=target)member.bond=0;
  }
  if(book.pending)book.pending.rank=savedRank(book.pending.rank);
  if(book.leviathanRank!=null)book.leviathanRank=savedRank(book.leviathanRank);
  for(const offer of book.queuedOffers ?? [])offer.rank=savedRank(offer.rank);
  return book;
}
function activeCompanion(book,slot="active") {
  if(!book[slot])return null;
  const {kind,variant}=book[slot];
  const member=book.members[kind];
  const {level,wins}=companionProgress(member.wins);
  return {kind,variant,level,wins,colors:[...member.colors],rank:savedRank(member.rank)};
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
function parseSelection(value,invalid) {
  if(!isKind(value?.kind) || !isVariant(value.variant) || (COMPANIONS[value.kind].source && value.variant!==0))invalid();
  return {kind:value.kind,variant:value.variant};
}
function parseCompanionOrder(data,invalid) {
  if(data.action==="claimLeviathanCompanion")return {action:data.action};
  if(data.action==="recruitCompanion") {
    if(typeof data.offerId!=="string" || !/^[0-9a-f]{32}$/.test(data.offerId) || typeof data.accept!=="boolean")invalid();
    return {action:data.action,offerId:data.offerId,accept:data.accept};
  }
  const order={action:data.action,...(data.kind===null?{kind:null}:parseSelection(data,invalid))};
  if(data.expectedSequence!==undefined) {
    if(!Number.isSafeInteger(data.expectedSequence) || data.expectedSequence<0)invalid();
    order.expectedSequence=data.expectedSequence;
  }
  if(Object.hasOwn(data,"support")) {
    order.support=data.support===null?null:parseSelection(data.support,invalid);
    if(order.support && (!order.kind || order.kind===order.support.kind))invalid();
  }
  return order;
}
function applyCompanionOrder(state,order,requireState) {
  const book=state.companions;
  if(order.action==="claimLeviathanCompanion") {
    requireState(!state.run && state.leviathan?.wins>0 && !book.members.leviathan,
      "街のギルドで初討伐後にリヴァイアサンを迎えられます。");
    const first=!Object.keys(book.members).length;
    const rank=savedRank(book.leviathanRank);
    book.members.leviathan={wins:0,colors:[0],rank,bond:0};
    delete book.leviathanRank;
    if(first)book.active={kind:"leviathan",variant:0};
    return {event:{type:order.action,kind:"leviathan",variant:0,rank}};
  }
  if(order.action==="selectCompanion") {
    requireState(!state.run,"なかまの同行と姿は街のギルドで選んでください。");
    requireState(order.expectedSequence===undefined || state.sequence===order.expectedSequence,
      "編成が更新されています。ギルドで現在のなかまを確認してください。");
    const {kind,variant}=order;
    requireState(kind===null || book.members[kind]?.colors.includes(variant),"このなかまの姿はまだ図鑑に登録されていません。");
    // Older clients only submit the primary. Keep a compatible support slot.
    const support=Object.hasOwn(order,"support")?order.support:
      kind && kind!==book.support?.kind?book.support ?? null:null;
    requireState(!support || (kind && support.kind!==kind && book.members[support.kind]?.colors.includes(support.variant)),
      "相棒は主力と異なる種の、図鑑に登録した姿から選んでください。");
    book.active=kind===null?null:{kind,variant};
    book.support=support;
    return {event:{type:order.action,active:book.active,support}};
  }
  const offer=book.pending;
  requireState(offer && order.offerId===offer.id,"このなかまの申し出は解決済みです。");
  const {kind,variant}=offer;
  const rank=savedRank(offer.rank);
  const event={type:order.action,accepted:order.accept,kind,variant,rank};
  if(order.accept) {
    const first=Object.keys(book.members).length===0;
    requireState(!first || !state.run?.snapshot?.battle,"戦闘を終えてから最初のなかまを迎えてください。");
    requireState(!book.members[kind],"このなかまはすでに図鑑に登録されています。");
    book.members[kind]={wins:0,colors:[variant],rank,bond:0};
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
  for(const [slot,key] of [["active","companionLevel"],["support","supportCompanionLevel"]]) {
    if(!book[slot])continue;
    const activeKind=book[slot].kind, member=book.members[activeKind];
    const before=companionProgress(member.wins);
    if(before.wins>=MAX_COMPANION_WINS)continue;
    if(slot==="support" && !member.supportHalf) {
      member.supportHalf=true;
      continue;
    }
    if(slot==="support" || before.wins+1===MAX_COMPANION_WINS)delete member.supportHalf;
    member.wins=before.wins+1;
    const {level}=companionProgress(member.wins);
    if(level>before.level) {
      event[key]={kind:activeKind,level};
      event.messages.push(COMPANIONS[activeKind].name+"がなかまLv."+level+"に上がった！");
      const skill=companionSkill({kind:activeKind,level:before.level,colors:member.colors});
      if(level===skill.nextLevel)event.messages.push("固有特技「"+skill.name+"」が強くなった！");
    }
  }
}
function updateCompanionRank(book,kind,event,rolledRank) {
  const member=book.members[kind];
  const previousRank=savedRank(member.rank);
  const current=COMPANION_RANKS[previousRank];
  if(!current.next)return;
  const higher=companionRankBonus(rolledRank)>current.bonus;
  const bond=(member.bond ?? 0)+1;
  const name=COMPANIONS[kind].name;
  if(higher || bond>=current.bond) {
    member.rank=higher?rolledRank:current.next;
    member.bond=0;
    event.messages.push(name+(higher?"の個体ランクが上がった！":"が絆の力で昇格！")+" "+previousRank+" → "+member.rank+
      "（特技＋"+companionRankBonus(member.rank)+"%）");
  } else {
    member.bond=bond;
    event.messages.push(name+"（"+rolledRank+"）と出会い、絆＋1！ あと"+(current.bond-bond)+"ptで"+current.next+"に昇格。");
  }
  event.companionRank={kind,previousRank,rolledRank,rank:member.rank ?? previousRank,bond:member.bond};
}
function recordLeviathanVictory(book,event,rankRoll) {
  trainActiveCompanion(book,event);
  const rank=rollCompanionRank(rankRoll);
  if(book.members.leviathan)updateCompanionRank(book,"leviathan",event,rank);
  else if(event.firstWin) {
    book.leviathanRank=rank;
    event.messages.push("個体ランク"+rank+"のリヴァイアサンをギルドで迎えられる。");
  }
}
function recordCompanionVictory(book,battle,event,offerId,roll=randomInt(100),rankRoll=randomInt(100)) {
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
    if(species.source==="rareCave" || roll<(battle.golden?50:10)) {
      updateCompanionRank(book,kind,event,rollCompanionRank(rankRoll,battle.golden));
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
  const offer={id:offerId,kind,variant,rank:rollCompanionRank(rankRoll,battle.golden)};
  if(book.pending) {
    book.queuedOffers ??= [];
    book.queuedOffers.push(offer);
  } else book.pending=offer;
}
module.exports={COMPANION_ACTIONS,initialCompanions,loadCompanions,activeCompanion,parseCompanionOrder,applyCompanionOrder,
  recordCompanionVictory,recordLeviathanVictory,trainActiveCompanion};
