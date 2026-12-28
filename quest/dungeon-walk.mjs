import {step} from './game-core.mjs?v=quest-cavern-1';

// A cleared golden floor has no encounter to bound the walk packet.
const maxWalkDirections=24;
export function createDungeonWalk(game,{showStep,flush,stage}) {
  let directions=[],guidedSteps=0,wallTurn=null;

  function command() {
    if(!directions.length && !wallTurn)return null;
    const steps=[...directions];
    let guided=guidedSteps;
    if(wallTurn) {
      if(wallTurn.guided)guided|=1<<steps.length;
      steps.push(wallTurn.direction);
    }
    return {type:'walk',directions:steps,...(guided?{guidedSteps:guided}:{})};
  }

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
    if(!event) {
      // A blocked turn changes only the facing. The next input sets it again,
      // so only the final turn matters when saving before an interaction.
      const originalFacing=wallTurn?.originalFacing ?? before.facing;
      wallTurn=direction===originalFacing?null:{originalFacing,direction,guided};
    } else {
      wallTurn=null;
      if(guided)guidedSteps|=1<<directions.length;
      directions.push(direction);
    }
    const pending=command();
    stage?.(pending);
    if(pending?.directions.length===maxWalkDirections || event && (!ordinary || event.discoveredChest))flush();
  }

  function take() {
    const saved=command();
    directions=[];guidedSteps=0;wallTurn=null;
    return saved?{action:'runTurn',command:saved}:null;
  }
  return {add,take};
}
