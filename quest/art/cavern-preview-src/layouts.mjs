// Lays one chosen form on any floor, for the comparison page and the checks.
// The game picks the form itself: see generateFloor in game-core.mjs.
import {generateDungeon} from '../../game-core.mjs?v=quest-cavern-1';
import {makePlan} from '../../floor-plans.mjs?v=quest-cavern-1';
export {staysConnected} from '../../floor-plans.mjs?v=quest-cavern-1';

export const FORMS=[
  {id:'rooms',name:'今までの形'},
  {id:'cave',name:'自然の洞窟'},
  {id:'nest',name:'蟻の巣'},
  {id:'chasm',name:'大きな裂け目'},
  {id:'lake',name:'地底湖'},
  {id:'funnel',name:'すり鉢の縦穴'},
  {id:'hollow',name:'大空洞'},
  {id:'temple',name:'沈んだ神殿'},
];
export const makeLayout=(form,seed,floor)=>form==='rooms'?{...generateDungeon(seed,floor,false,0,1),form}:makePlan(form,seed,floor);
