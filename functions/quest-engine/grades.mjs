// The first promotion keeps the original Lv.99 attributes. Higher grades grow
// only their own bonuses, reaching the listed endpoint at that grade's Lv.99.
export const MAX_GRADE=5;
const stages=[
  {name:'冒険者',hp:0,attack:0,defense:0,ability:'',description:''},
  {name:'正規冒険者',hp:5,attack:5,defense:5,endHp:15,endAttack:25,endDefense:25,xpCap:870000,
    ability:'戦後の手当',description:'戦闘に勝つとHPが2回復する。',victoryHeal:2},
  {name:'熟練冒険者',hp:20,attack:30,defense:30,endHp:35,endAttack:50,endDefense:50,xpCap:1140000,
    ability:'急所の心得',description:'剣の各打の会心率が2ポイント上がる。',critical:2},
  {name:'精鋭冒険者',hp:40,attack:55,defense:55,endHp:55,endAttack:75,endDefense:75,xpCap:1390000,
    ability:'盾の心得',description:'盾を装備していると盾受け率が3ポイント上がる。',block:3},
  {name:'勇者候補',hp:60,attack:80,defense:80,endHp:65,endAttack:85,endDefense:85,xpCap:1440000,
    ability:'毒への備え',description:'敵から毒を受ける確率が15%下がる。',poisonResist:15},
  {name:'勇者',hp:80,attack:100,defense:100,ability:'勇者の加護',description:'敵の直接攻撃で受けるダメージが10%下がる。',directResist:10},
];
const passive={victoryHeal:0,critical:0,block:0,poisonResist:0,directResist:0};
export const GRADES=Object.freeze(stages.map((stage,id)=>{
  for(const key of Object.keys(passive))if(stage[key]!==undefined)passive[key]=stage[key];
  return Object.freeze({...stage,id,...passive});
}));
export function gradeAt(value) {
  return Number.isInteger(value) && value>=0 && value<=MAX_GRADE ? GRADES[value] : GRADES[0];
}
export function baseStats(level,grade) {
  const stage=gradeAt(grade);
  const growth=level-1;
  if(!stage.id)return {hp:20+2*growth,attack:Math.floor(.85*growth),defense:Math.floor(.47*growth)};
  const bonus=(start,end=start)=>start+Math.floor((end-start)*growth/98);
  return {hp:216+bonus(stage.hp,stage.endHp),attack:83+bonus(stage.attack,stage.endAttack),
    defense:46+bonus(stage.defense,stage.endDefense)};
}
