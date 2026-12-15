"use strict";

// Visual records only hold design keys. Combat, sales and storage always use
// the individual gear instances from the authoritative inventory.
const WARDROBE_ACTIONS=new Set(["setWardrobe","saveOutfit"]);
const STYLE_COUNT=3;
const MAX_UNIQUES=2;

function wardrobeRules({GEAR_CATALOG:catalog,GEAR_SLOTS:slots},requireState,invalid) {
  function validSkins(value,unlocked) {
    return value && typeof value==="object" && !Array.isArray(value) &&
      Object.entries(value).every(([slot,id])=>slots.includes(slot) && typeof id==="string" &&
        catalog[id]?.origin==="wardrobe" && catalog[id].slot===slot && (!unlocked || unlocked.has(id)));
  }
  function parse(data) {
    const {action,index,skins,hideHead,effects}=data;
    if(action==="saveOutfit"){
      if(!Number.isInteger(index) || index<0 || index>=STYLE_COUNT)invalid();
      return {action,index};
    }
    if(!validSkins(skins) || typeof hideHead!=="boolean" || typeof effects!=="boolean")invalid();
    return {action,skins:Object.fromEntries(slots.filter(s=>Object.hasOwn(skins,s)).map(s=>[s,skins[s]])),hideHead,effects};
  }
  function load(saved) {
    if(saved==null)return {unlocked:[],skins:{},hideHead:false,effects:true,styles:Array(STYLE_COUNT).fill(null)};
    const unlocked=new Set(Array.isArray(saved.unlocked)?saved.unlocked:[]);
    const validStyle=style=>style && typeof style.hideHead==="boolean" && validSkins(style.skins,unlocked);
    requireState(Array.isArray(saved.unlocked) && unlocked.size===saved.unlocked.length &&
      saved.unlocked.every(id=>typeof id==="string" && catalog[id]?.origin==="wardrobe") &&
      validStyle(saved) && typeof saved.effects==="boolean" &&
      Array.isArray(saved.styles) && saved.styles.length===STYLE_COUNT &&
      saved.styles.every(style=>style===null || validStyle(style)),"装備室の保存状態を確認できません。");
    // raw is also the baseline used to decide what belongs in a compact reply.
    return {unlocked:[...unlocked],skins:{...saved.skins},hideHead:saved.hideHead,
      effects:saved.effects,styles:saved.styles.slice()};
  }
  function apply(state,order) {
    requireState(!state.run,"街に戻ってから装備室を利用してください。");
    const w=state.wardrobe;
    if(order.action==="saveOutfit") {
      const skins={...w.skins};
      for(const {id,gearId} of state.gear){
        const slot=catalog[gearId].slot;
        if(state.equipped[slot]===id && w.unlocked.includes(gearId))skins[slot]??=gearId;
      }
      w.styles[order.index]={skins,hideHead:w.hideHead};
      return {event:{type:order.action,index:order.index}};
    }
    requireState(validSkins(order.skins,new Set(w.unlocked)),"未登録の外見です。洞窟から装備を持ち帰ってください。");
    w.skins={...order.skins};
    w.hideHead=order.hideHead;
    w.effects=order.effects;
    return {event:{type:order.action}};
  }
  function registerReturn(state,event) {
    const known=new Set(state.wardrobe.unlocked);
    const ids=[];
    for(const {gearId} of state.gear) {
      if(catalog[gearId].origin!=="wardrobe" || known.has(gearId))continue;
      known.add(gearId);
      ids.push(gearId);
    }
    if(ids.length){
      state.wardrobe.unlocked.push(...ids);
      event.registered=ids;
    }
  }
  function checkUniqueLimit(gear,equipped) {
    const count=gear.filter(item=>{
      const design=catalog[item.gearId];
      return design.unique && item.id===equipped[design.slot];
    }).length;
    requireState(count<=MAX_UNIQUES,"ユニーク装備を同時に装備できるのは2点までです。");
  }
  return {parse,load,apply,registerReturn,checkUniqueLimit};
}

module.exports={WARDROBE_ACTIONS,wardrobeRules};
