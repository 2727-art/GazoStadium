import {step} from './game-core.mjs?v=adventure-xp-v2';

const maxSteps=5;
const idleMs=450;

export function createDungeonWalk(game,{showStep,flush}) {
  let directions=[],timer;

  function add(direction,time) {
    // Stepping onto a staircase or taking fatal damage can clear a run. Only
    // the ordinary move (or a turn to face a wall) may reach the display here.
    const preview={...game,player:{...game.player},path:[],
      minedFloors:new Map(game.minedFloors),lootedSources:new Set(game.lootedSources)};
    const event=step(preview,direction);
    const before=game.player;
    if(!event && before.facing===preview.player.facing) {
      showStep(null,before,time);
      return;
    }
    const ordinary=event?.type==='move' && event.damage===undefined;
    if(ordinary || !event) {
      game.player=preview.player;
      game.stepsToEncounter=preview.stepsToEncounter;
      showStep(event,before,time);
    }
    directions.push(direction);
    clearTimeout(timer);
    if(!ordinary || directions.length>=maxSteps)flush();
    else timer=setTimeout(flush,idleMs);
  }

  function take() {
    clearTimeout(timer);
    if(!directions.length)return null;
    const command={type:'walk',directions};
    directions=[];
    return {action:'runTurn',command};
  }
  return {add,take};
}
