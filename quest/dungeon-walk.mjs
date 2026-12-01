import {step} from './game-core.mjs?v=fishing-accessories-v1';

const maxSteps=5;
const idleMs=450;

export function createDungeonWalk(game,{showStep,flush}) {
  let directions=[],guidedSteps=0,timer;

  function add(direction,time,guided=false) {
    // Stepping onto the return staircase can clear a run. Only
    // the ordinary move (or a turn to face a wall) may reach the display here.
    const preview={...game,player:{...game.player},path:[],
      lootedSources:new Set(game.lootedSources)};
    const event=step(preview,direction,guided);
    const before=game.player;
    if(!event && before.facing===preview.player.facing) {
      showStep(null,before,time);
      return;
    }
    const ordinary=event?.type==='move';
    if(ordinary || !event) {
      game.player=preview.player;
      game.stepsToEncounter=preview.stepsToEncounter;
      game.footprints=preview.footprints;
      game.discoveredChests=preview.discoveredChests;
      showStep(event,before,time);
    }
    if(guided)guidedSteps|=1<<directions.length;
    directions.push(direction);
    clearTimeout(timer);
    if(!ordinary || event.discoveredChest || directions.length>=maxSteps)flush();
    else timer=setTimeout(flush,idleMs);
  }

  function take() {
    clearTimeout(timer);
    if(!directions.length)return null;
    const command={type:'walk',directions,...(guidedSteps?{guidedSteps}:{})};
    directions=[];guidedSteps=0;
    return {action:'runTurn',command};
  }
  return {add,take};
}
