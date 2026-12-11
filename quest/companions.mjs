import {RARE_MONSTERS} from './rare-monsters.mjs?v=rare-cave-v1';

export const COMPANIONS={
  gel:{name:'しずくスライム',chance:3},
  bat:{name:'洞窟コウモリ',chance:3},
  rat:{name:'大ネズミ',chance:3},
  toadstool:{name:'毒キノコ',chance:3},
  spider:{name:'洞窟グモ',chance:2},
  beetle:{name:'鉄殻甲虫',chance:2},
  wolf:{name:'灰色オオカミ',chance:2},
  skeleton:{name:'骸骨兵',chance:2},
  golem:{name:'石のゴーレム',chance:1},
  mage:{name:'洞窟魔導士',chance:1},
  wyvern:{name:'飛竜',chance:1},
  dragon:{name:'古竜',chance:1},
  leviathan:{name:'リヴァイアサン',source:'fishingBoss'},
  ...Object.fromEntries(Object.entries(RARE_MONSTERS).map(([kind,{name}])=>
    [kind,{name,source:'rareCave',chance:25,guaranteedKills:5}])),
};
export const COMPANION_COLORS=['通常','蒼紋','紅蓮','宵闇'];
// The first pair also renders correctly in clients that know only the lead.
export function companionAppearance(lead,support) {
  if(!lead)return '';
  const first=lead.kind+':'+lead.variant;
  return support && support.kind!==lead.kind ? first+':'+support.kind+':'+support.variant : first;
}
const milestones=[[1,0],[10,30],[30,220],[50,650],[75,1400],[99,2400]];
const thresholds=[0];
for(let i=1;i<milestones.length;i++) {
  const [start,base]=milestones[i-1], [end,target]=milestones[i];
  for(let level=start+1;level<=end;level++)
    thresholds.push(base+Math.round((target-base)*(level-start)/(end-start)));
}
export const MAX_COMPANION_WINS=thresholds.at(-1);
export function companionProgress(value=0) {
  const wins=Number.isSafeInteger(value)?Math.max(0,Math.min(MAX_COMPANION_WINS,value)):0;
  const level=thresholds.findLastIndex(threshold=>wins>=threshold)+1;
  return {level,wins,nextWins:thresholds[level]??null};
}
