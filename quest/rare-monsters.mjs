// Chances are per random encounter, in ten-thousandths. Each floor band has one species.
const pattern=Object.freeze(['attack']);
export const RARE_MONSTERS=Object.freeze({
  'bell-crab':Object.freeze({name:'鈴殻ヤドカリ',firstFloor:5,chancePer10000:100,maxHp:3,attack:2,escapePercent:25,xpMultiplier:6,pattern}),
  'mirror-moth':Object.freeze({name:'鏡羽の蛾',firstFloor:30,chancePer10000:75,maxHp:5,attack:3,escapePercent:30,xpMultiplier:10,pattern}),
  'star-stag':Object.freeze({name:'星環ジカ',firstFloor:80,chancePer10000:50,maxHp:7,attack:4,escapePercent:35,xpMultiplier:16,pattern}),
});
const bands=Object.entries(RARE_MONSTERS);
export function rareEncounterKind(floor,ticket) {
  const band=bands.findLast(([,species])=>floor>=species.firstFloor);
  return band && ticket<band[1].chancePer10000 ? band[0] : null;
}
