"use strict";

const {randomInt}=require("node:crypto");
const {activeCompanion,trainActiveCompanion}=require("./quest-companions");
const {addAccessory}=require("./quest-accessory-inventory");
const {activeShrinePrayer}=require("./quest-shrine");

// A new transaction attempt gets the same dice for each step of the same turn.
function replayableBattleRoll(draws) {
  let index=0;
  return max=>{
    const i=index++;
    if(draws[i]?.max!==max)draws[i]={max,value:randomInt(max)};
    return draws[i].value;
  };
}

function parseLeviathan(data,requestPattern,invalid) {
  if(typeof data.encounterId!=="string" || !requestPattern.test(data.encounterId) ||
      !Number.isSafeInteger(data.revision) || data.revision<0 ||
      !["challenge","release","attack","guard","herb"].includes(data.command))invalid();
  return {action:"leviathanAction",encounterId:data.encounterId,revision:data.revision,command:data.command};
}

function applyLeviathan(state,order,context,{core,catalog,townGame,wipe,requireState}) {
  const history=state.leviathan,encounter=history?.encounter;
  requireState(!state.run && encounter && encounter.id===order.encounterId && encounter.revision===order.revision,
    "川の状況が変わりました。最新の釣果・戦闘を確認してください。");
  const command=order.command;
  if(command==="release") {
    history.encounter=null;
    return {event:{type:"leviathan",outcome:"released",messages:["糸を緩めると、リヴァイアサンは川の奥へ去った。"]}};
  }
  if(command==="challenge") {
    requireState(encounter.phase==="offer","この戦闘は始まっています。");
    requireState(!state.recovery && state.equipped.weapon && state.equipped.shield,"挑むには剣と盾の両方を装備してください。");
    encounter.phase="battle";
    encounter.battle=core.createLeviathanBattle();
    encounter.endureUsed=false;
    encounter.revision++;
    return {event:{type:"leviathan",outcome:"started",messages:["リヴァイアサンが水面から姿を現した！"]}};
  }
  requireState(encounter.phase==="battle","挑戦してから戦闘の行動を選んでください。");
  const game=townGame(state);
  game.activeCompanion=activeCompanion(state.companions);
  game.battle=encounter.battle;game.endureUsed=encounter.endureUsed;
  const prayer=activeShrinePrayer(state.shrinePrayer,context.receivedAt);
  game.challengeGrace=prayer?.kind==="challenge" || prayer?.kind==="dual";
  if(command==="herb") {
    requireState(state.inventory.herb>0 && game.hp<core.maxHp(game),"HPが減ったときに所持している薬草を使えます。");
    state.inventory.herb--;
  }
  const roll=context.battleRoll ?? randomInt;
  const event=core.leviathanTurn(game,command,roll,roll);
  event.type="leviathan";
  state.adventure.hp=game.hp;
  if(event.outcome==="ongoing") {
    encounter.revision++;
    encounter.battle=game.battle;encounter.endureUsed=game.endureUsed;
  } else {
    history.encounter=null;
    if(event.outcome==="lost") {
      const count=wipe(state,encounter.id);
      state.lastOutcome={runId:encounter.id,kind:"lost",count};
      state.adventure.hp=1;
      event.messages.push("川辺で倒れ、通常の携行装備"+count+"個を失った。HP1で街に戻った。");
    } else if(event.outcome==="victory") {
      trainActiveCompanion(state.companions,event);
      history.wins++;
      event.firstWin=history.wins===1;
      if(event.firstWin) {
        addAccessory(state.accessories,"leviathan-pearl",1,requireState);
        event.accessoryId="leviathan-pearl";
        event.messages.push("海竜の真珠を手に入れた！ ギルドのなかま図鑑でリヴァイアサンを迎えられる。");
      } else {
        const designs=catalog.LOOT_GEARS.filter(design=>design.rank==="LR");
        const gearId=designs[roll(designs.length)].id;
        const item={id:"leviathan-"+encounter.id,gearId,origin:"leviathan",level:0};
        const abilities=catalog.rollGearAbilities(gearId,roll);
        if(abilities.length)item.abilities=abilities;
        state.gear.push(item);
        event.loot={gearId,itemId:item.id,...(abilities.length?{abilities}:{})};
        event.messages.push("LRの"+catalog.GEAR_CATALOG[gearId].name+"を手に入れた！");
      }
    }
  }
  return {event};
}

module.exports={parseLeviathan,applyLeviathan,replayableBattleRoll};
