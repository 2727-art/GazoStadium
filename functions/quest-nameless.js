"use strict";

const {makeNamelessGear,applyNamelessSet}=require("./quest-nameless-effects");
const {GEAR_CATALOG,GEAR_SLOTS}=require("./quest-engine/gear-catalog.mjs");

// Only the currently payable cost and already earned traits leave the service.
const costs=[6000,1000,1500,2000,2500,3000,5000,8000,11000,20000,40000];
const last=costs.length-1;
const NAMELESS_ACTIONS=new Set(["exchangeNameless","temperNameless","dedicateNameless"]);
const isNameless=item=>GEAR_CATALOG[item?.gearId]?.origin==="nameless";
const bySlot=slot=>slot+"-nameless";
function validName(name) {
  return typeof name==="string" && name===name.normalize("NFC").trim() &&
    /^[\p{L}\p{N}々ー・][\p{L}\p{N}々ー・　 ]{0,11}$/u.test(name);
}
function parseNameless(data,invalid) {
  const {action,slot,expectedLevel,expectedCost}=data;
  if(!GEAR_SLOTS.includes(slot) || data.runId!=null || data.revision!=null)invalid();
  if(action==="dedicateNameless") {
    const text=typeof data.text==="string"?data.text.trim().normalize("NFC"):"";
    if(!validName(text))invalid();
    return {action,slot,text};
  }
  if(!Number.isSafeInteger(expectedCost) || expectedCost<=0 ||
     (action==="exchangeNameless"?expectedLevel!==-1:!Number.isSafeInteger(expectedLevel) || expectedLevel<0))invalid();
  return {action,slot,expectedLevel,expectedCost};
}
function validPiece(g) {
  const inscription=g.nameless?.inscription;
  return g.id===g.gearId && Number.isSafeInteger(g.level) && g.level>=0 && g.level<=last &&
    (inscription===undefined || g.level===last && validName(inscription));
}
function restorePiece(item) {
  return isNameless(item)?makeNamelessGear(GEAR_CATALOG[item.gearId].slot,item.level,item.nameless?.inscription):item;
}
function storedGear(items) {
  return items.map(item=>{
    if(!isNameless(item))return item;
    const {id,gearId,level,nameless:{inscription}}=item;
    return {id,gearId,level,...(inscription?{nameless:{inscription}}:{})};
  });
}
function actualLoadout(state,loadout) {
  for(const item of state.gear)if(isNameless(item))delete item.nameless.rings;
  return applyNamelessSet(loadout);
}

function applyNameless(state,order,summary,check) {
  const {slot,action}=order, id=bySlot(slot);
  check(!state.run,"街に戻ってから欠片を捧げてください。");
  check(!summary.relics.includes(id),"この装備はギルドの倉庫にあります。先に引き出してください。");
  const item=state.gear.find(g=>g.gearId===id);
  if(action==="dedicateNameless") {
    check(item?.level===last && !item.nameless.inscription,"この装備には今、刻むことができません。");
    item.nameless.inscription=order.text;
    return {event:{type:action,slot}};
  }
  const level=item?.level ?? -1;
  check((action==="exchangeNameless")===(level===-1) && level===order.expectedLevel && level<last,
    "所持状況が変わりました。もう一度選んでください。");
  const cost=costs[level+1];
  check(cost===order.expectedCost,"必要な欠片の数を再確認してください。");
  check(Number.isSafeInteger(state.namelessShards) && state.namelessShards>=cost,"無名の欠片が足りません。");
  state.namelessShards-=cost;
  const next=makeNamelessGear(slot,level+1);
  if(item)state.gear[state.gear.indexOf(item)]=next;
  else state.gear.push(next);
  return {event:{type:action,slot,level:next.level,cost}};
}

function showGear(items) {
  return items.map(item=>{
    if(!isNameless(item))return item;
    const {namelessArt}=require("./quest-nameless-art");
    const slot=GEAR_CATALOG[item.gearId].slot;
    const nameless={...item.nameless,...namelessArt(slot,item.level,items)};
    if(item.level<last)nameless.cost=costs[item.level+1];
    else if(!nameless.inscription)nameless.invitation={
      title:"銘を刻む",message:"幾度となく、欠片を捧げてきた。誰にも知られず、名も持たなかったこの装備は、今や神々さえ畏れる力を宿している。\n……遠くから、女神の声が聞こえる。\n「どうか、この子に名前を与えてください」",
      hint:"一度だけ、文字と数字・中黒・空白で12文字まで。"
    };
    return {...item,nameless};
  });
}
function altarView(state,summary) {
  const rings=state.gear.find(g=>g.nameless?.rings)?.nameless.rings;
  const effects=[];
  if(rings?.hp)effects.push("生命の環　最大HP ＋"+rings.hp);
  if(rings?.combat)effects.push("闘争の環　攻撃力・守備力 ＋"+rings.combat);
  if(rings?.judgment)effects.push("無名の審判　攻撃"+rings.interval+"回ごとに剣の総ダメージの"+rings.judgment+"％を追加");
  return {shards:state.namelessShards,exchange:costs[0],effects,
    stored:GEAR_SLOTS.filter(slot=>summary.relics.includes(bySlot(slot)))};
}
module.exports={NAMELESS_ACTIONS,isNameless,parseNameless,validPiece,restorePiece,storedGear,actualLoadout,applyNameless,showGear,altarView};
