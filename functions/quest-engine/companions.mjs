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
  viper:{name:'猛毒ヘビ',chance:2},
  fairy:{name:'癒しの妖精',chance:1},
  leviathan:{name:'リヴァイアサン',source:'fishingBoss'},
  ...Object.fromEntries(Object.entries(RARE_MONSTERS).map(([kind,{name}])=>
    [kind,{name,source:'rareCave',chance:25,guaranteedKills:5}])),
};
export const COMPANION_COLORS=['通常','蒼紋','紅蓮','宵闇'];
export const COMPANION_RANKS={
  C:{bonus:0,next:'B',bond:5},
  B:{bonus:3,next:'A',bond:10},
  A:{bonus:6,next:'S',bond:20},
  S:{bonus:10,next:'SS',bond:50},
  SS:{bonus:15,next:null,bond:0},
};
export function companionRankBonus(rank) {
  return COMPANION_RANKS[rank]?.bonus ?? 0;
}
export function rollCompanionRank(roll,golden=false) {
  if(golden)return roll<75?'A':roll<95?'S':'SS';
  return roll<50?'C':roll<80?'B':roll<95?'A':roll<99?'S':'SS';
}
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
