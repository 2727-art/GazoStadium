import {GEAR_CATALOG,GEAR_SLOTS,LOOT_GEARS,WARDROBE_GEARS,gearDropRates,equippedPower,loadoutEffects,rollGearAbilities} from './gear-catalog.mjs?v=quest-cavern-1';
import {MAX_HP,MONSTERS,adventureProgress,baseMaxHp,battleTurn,combatStats,createEncounter,herbRecovery,maxAdventureXp,maxHp,newYearGrants} from './dungeon-battle.mjs?v=quest-cavern-1';
import {RARE_MONSTERS} from './rare-monsters.mjs?v=rare-cave-v1';
import {gradeAt} from './grades.mjs?v=grades-v1';
import {COLS,ROWS,TERRAIN,formAt,makePlan} from './floor-plans.mjs?v=quest-cavern-1';
export {MAX_HP,MONSTERS,RARE_MONSTERS,adventureProgress,combatStats,herbRecovery,maxAdventureXp,maxHp};
export {LEVIATHAN,createLeviathanBattle,leviathanTurn} from './dungeon-battle.mjs?v=quest-cavern-1';

export {COLS,ROWS,TERRAIN};
export const TILE = 32;

const DELTAS = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

// The sprite anchors are bottom-center world positions, measured in tile units.
const treeAnchors = [
  [0.5, 2.3], [1.7, 1.8], [2.6, 2.2], [3.6, 1.5], [4.8, 1.9],
  [6.0, 1.65], [7.4, 2.15], [8.5, 1.65], [10.2, 1.65],
  [11.6, 1.9], [13.1, 1.55], [14.3, 2.0], [15.5, 1.6],
  [17.0, 1.75], [18.4, 1.6], [20.15, 2.0], [21.3, 1.95], [22.6, 1.85],
  [23.7, 2.55], [0.55, 4.1], [1.7, 5.4], [0.55, 6.8],
  [22.9, 3.6], [23.6, 5.25], [22.4, 5.65], [23.55, 7.1],
  [22.85, 10.5], [23.7, 11.6], [22.8, 12.6], [21.8, 14.2],
  [23.2, 14.8], [20.55, 15.6], [19.25, 14.7], [17.9, 15.6],
  [15.65, 15.25], [13.9, 15.7], [1.1, 13.2], [2.5, 14.65], [0.5, 15.4],
];

const townRelics = [
  { id: 'relicSword', kind: 'doll-liberator-sword-ground', relic:'sword', x: 1.97, y: 14.97 },
  { id: 'relicShield', kind: 'doll-liberator-shield-ground', relic:'shield', x: 3.12, y: 14.97 },
];

const firePit = {x:8,y:11};

export const TOWN_OBJECTS = [
  { id: 'forge', kind: 'smithy', x: 5.5, y: 6.75 },
  { id: 'inn', kind: 'cottage', x: 9.6, y: 3.95 },
  { id: 'shop', kind: 'item-shop', x: 17.6, y: 4.85 },
  { id: 'gate', kind: 'gate', x: 19.5, y: 8.75 },
  { id: 'fountain', kind: 'fountain', x: 11.5, y: 8.3 },
  { id: 'board', kind: 'noticeboard', x: 13.5, y: 6.45 },
  { id: 'ranch', kind: 'ranch-gate', x: 16.5, y: 12.85 },
  ...treeAnchors.map(([x, y], index) => ({ id: `tree-${index}`, kind: 'tree', x, y })),
  { id: 'guild', kind: 'guild', x: 13.5, y: 3.92 },
  ...townRelics,
  { id:'campfire', kind:'campfire', x:firePit.x+.5, y:firePit.y+.85 },
];

export const TOWN_TARGETS = {
  inn: { x: 9, y: 4, label: '宿屋に入る' },
  forge: { x: 5, y: 7, label: '鍛冶屋と話す' },
  shop: { x: 17, y: 5, label: '道具屋と話す' },
  gate: { x: 19, y: 8, label: 'ダンジョンに入る' },
  fountain: { x: 11, y: 9, label: '噴水を調べる' },
  board: { x: 13, y: 7, label: '掲示板を読む' },
  goddess: { x:20, y:3, label:'森の異空間を調べる' },
  guild: { x: 13, y: 4, label: 'ギルドに入る' },
  relics: { x: 2, y: 15, label: '川辺の遺物を調べる' },
  stadium: { x: 5, y: 15, label: '貼り合いスタジアムへ' },
  ranch: { x: 16, y: 12, label: 'お貢ぎ牧場に入る' },
  campfire: {...firePit, label:'焚き火で魚を焼く'},
};

// The visitor stands below the plinth, clear of the path to the ranch gate.
const statueSites = {
  challenge: {id:'challengeStatue',x:13,y:12,label:'番付加算首位の銅像を調べる'},
  harvest: {id:'harvestStatue',x:19,y:12,label:'貢がれ総額首位の銅像を調べる'},
  dual: {id:'dualStatue',x:13,y:12,label:'二冠の銅像を調べる'},
};
export function activeStatueTargets(game) {
  return (game.statues ?? []).map(({kind,name})=>({...statueSites[kind],kind,name}));
}

function inBounds(x, y) {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < COLS && y < ROWS;
}

function rectangle(x, y, left, top, right, bottom) {
  return x >= left && x <= right && y >= top && y <= bottom;
}

const creekRanges = [[0, 1], [0, 3], [1, 5], [3, 7], [4, 8], [6, 9], [7, 10]];

function townTile(x, y) {
  const creek = creekRanges[y - 9];
  if (creek && x >= creek[0] && x <= creek[1]) return x === 5 ? 'bridge' : 'water';

  // Cut the corners of the stone plaza before joining the four approach paths.
  const plazaRadius = y === 6 || y === 10 ? 2 : 3;
  if (y >= 6 && y <= 10 && Math.abs(x - 11.5) < plazaRadius + 0.1) return 'plaza';
  if (rectangle(x, y, 3, 7, 9, 8) || rectangle(x, y, 14, 9, 20, 9)) return 'path';
  if (rectangle(x, y, 5, 7, 5, 15) || rectangle(x, y, 19, 8, 19, 10)) return 'path';
  if (rectangle(x, y, 9, 4, 9, 7) || rectangle(x, y, 16, 5, 17, 6)) return 'path';
  if (rectangle(x, y, 14, 6, 17, 6) || rectangle(x, y, 14, 6, 14, 9)) return 'path';
  if (rectangle(x,y,13,4,13,5) || (x===14 && y===5)) return 'path';
  if (x === TOWN_TARGETS.ranch.x && y >= 10 && y <= TOWN_TARGETS.ranch.y) return 'path';
  return 'grass';
}

const treeTrunks = new Set(treeAnchors.map(([x, y]) => Math.floor(y - 0.2) * COLS + Math.floor(x)));

function solidTownObject(x, y) {
  return treeTrunks.has(y * COLS + x)
    || (x===firePit.x && y===firePit.y)
    || rectangle(x, y, 4, 4, 7, 6)
    || rectangle(x, y, 8, 2, 10, 3)
    || rectangle(x, y, 12, 2, 14, 3)
    || rectangle(x, y, 16, 3, 18, 4)
    || rectangle(x, y, 18, 6, 20, 7)
    || (x === 13 && y === 6)
    || (y === 8 && (x === 18 || x === 20))
    || (y === TOWN_TARGETS.ranch.y && Math.abs(x - TOWN_TARGETS.ranch.x) === 1)
    || (x === 11 && (y === 7 || y === 8));
}

function numberGenerator(seed, floor, rewindable=false) {
  let state = (seed ^ Math.imul(floor, 0x9e3779b1)) >>> 0;
  const roll = (limit) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);
    return Math.floor(((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296 * limit);
  };
  if(rewindable) {
    roll.checkpoint=()=>state;
    roll.restore=cursor=>{state=cursor;};
  }
  return roll;
}

function carveCorridor(grid, a, b, horizontalFirst) {
  let { x, y } = a;
  const across = () => {
    while (x !== b.x) {
      x += Math.sign(b.x - x);
      grid[y][x] = 'floor';
    }
  };
  const vertical = () => {
    while (y !== b.y) {
      y += Math.sign(b.y - y);
      grid[y][x] = 'floor';
    }
  };
  if (horizontalFirst) { across(); vertical(); }
  else { vertical(); across(); }
}

// Old saves store the seed and coordinates. Preserve the order in which room
// tiles and passage mouths are reserved for alcove and chest placement.
// These markers exist only while carving and both become open floor.
const reservedRoomTile = Symbol('reserved room tile');
const passageMouth = Symbol('passage mouth');

function carvePassages(grid, up, random) {
  const passages = [];
  for (let y = 1; y < ROWS - 1; y++) {
    for (let x = 1; x < COLS - 1; x++) {
      if (grid[y][x] !== 'floor') continue;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const walls = [];
        let nx = x + dx, ny = y + dy;
        while (nx < COLS - 1 && ny < ROWS - 1 && grid[ny][nx] === 'wall') {
          walls.push({x:nx, y:ny});
          nx += dx; ny += dy;
        }
        if (!walls.length || grid[ny][nx] !== 'floor') continue;
        const start = distance({x,y},up), end = distance({x:nx,y:ny},up);
        if (end < start) walls.reverse();
        const score = Math.min(start,end) + walls.length + random(100)/100;
        passages.push({walls,score});
      }
    }
  }
  // Place the first shortcut near the stairs and space out the second.
  let first = null;
  for (const {walls} of passages.sort((a,b)=>a.score-b.score)) {
    const mouth = walls[0];
    if (first && (distance(first,mouth) < 6 || walls.some(p=>grid[p.y][p.x] !== 'wall'))) continue;
    for (const p of walls) grid[p.y][p.x] = 'floor';
    grid[mouth.y][mouth.x] = passageMouth;
    if (first) break;
    first = mouth;
  }
}

// Find connected floor available to the alcove and chest placement passes.
function safeFloor(grid, up, blocked) {
  const start = up.y * COLS + up.x;
  const seen = new Set([start]);
  const queue = [up];
  for (const {x,y} of queue) {
    for (const [dx,dy] of Object.values(DELTAS)) {
      const nx=x+dx, ny=y+dy, key=ny*COLS+nx;
      if (grid[ny]?.[nx]!=='floor' || blocked.has(key) || seen.has(key)) continue;
      seen.add(key);
      queue.push({x:nx,y:ny});
    }
  }
  return seen;
}

// Preserve the two old side alcoves so a returning player standing in one has
// the same floor geometry when loading a save from before random encounters.
function carveAlcoves(grid,up,down,random) {
  const candidates=[];
  for (let y=1;y<ROWS-1;y++) {
    for (let x=1;x<COLS-1;x++) {
      if (grid[y][x]!=='wall') continue;
      const open=Object.values(DELTAS).map(([dx,dy])=>({x:x+dx,y:y+dy})).filter(p=>grid[p.y][p.x]!=='wall');
      if (open.length!==1) continue;
      const mouth=open[0];
      if (grid[mouth.y][mouth.x]!=='floor' || distance(mouth,up)<3 || distance(mouth,down)<3) continue;
      if (Object.values(DELTAS).some(([dx,dy])=>grid[mouth.y+dy]?.[mouth.x+dx] === passageMouth)) continue;
      candidates.push({x,y,mouth,score:distance(mouth,up)+random(300)/100});
    }
  }
  candidates.sort((a,b)=>a.score-b.score);
  const alcoves=[], blocked=new Set();
  let reachable=safeFloor(grid,up,blocked);
  for (const p of candidates) {
    if (alcoves.some(other=>distance(other,p)<5)) continue;
    const mouthKey=p.mouth.y*COLS+p.mouth.x;
    if (!reachable.has(mouthKey)) continue;
    // Reserve an entrance only when the other accessible tiles remain connected.
    blocked.add(mouthKey);
    const remaining=safeFloor(grid,up,blocked);
    if (remaining.size!==reachable.size-1) {blocked.delete(mouthKey);continue;}
    alcoves.push({x:p.x,y:p.y});
    grid[p.y][p.x]='floor';
    blocked.add(p.y*COLS+p.x);
    reachable=remaining;
    if (alcoves.length===2) break;
  }
  return alcoves;
}

// Keep this niche in the terrain even on an empty floor, so the spawn roll
// cannot change passage geometry or invalidate a saved player position.
function carveChestNiche(grid,up,down,alcoves,random) {
  const blocked=new Set();
  for(const m of alcoves) {
    blocked.add(m.y*COLS+m.x);
    for(const [dx,dy] of Object.values(DELTAS)) blocked.add((m.y+dy)*COLS+m.x+dx);
  }
  const reachable=safeFloor(grid,up,blocked);
  let best=null, bestScore=Infinity;
  for(let y=1;y<ROWS-1;y++) {
    for(let x=1;x<COLS-1;x++) {
      if(grid[y][x]!=='wall' || distance({x,y},up)<3 || distance({x,y},down)<3)continue;
      const neighbors=Object.values(DELTAS).map(([dx,dy])=>({x:x+dx,y:y+dy}));
      if(!neighbors.some(p=>reachable.has(p.y*COLS+p.x) && grid[p.y][p.x]==='floor'))continue;
      const score=Math.abs(distance({x,y},up)-7)+random(64)/16+neighbors.filter(p=>grid[p.y][p.x]!=='wall').length;
      if(score<bestScore) {best={x,y,opened:false};bestScore=score;}
    }
  }
  if(best)grid[best.y][best.x]='floor';
  return best;
}

const newSeries=WARDROBE_GEARS.filter(item=>!item.unique);
const uniqueGear=WARDROBE_GEARS.filter(item=>item.unique);
// The same seed, floor and source always yield the same item on retries or re-entry.
export function gearDrop(seed,floor,source) {
  let salt=103;
  if(source!=='chest')for(const ch of source)salt=Math.imul(salt,31)+ch.charCodeAt(0);
  const random=numberGenerator(seed^Math.imul(salt,0x85ebca6b),floor);
  const roll=random(1000);
  const lr=floor>=6?Math.min(90,(floor-5)*8):0;
  // Keep all four classic LR items and their original tickets intact. New LR
  // rolls replace low-tier tickets at the other end of the same 1000 faces.
  const extra=floor>=20?gearDropRates(floor).lr*10-lr:0;
  if(roll>=1000-extra) {
    const pool=random(100)<15?uniqueGear:newSeries;
    const gearId=pool[random(pool.length)].id;
    const abilities=rollGearAbilities(gearId,random,floor);
    return {source:floor+':'+source,gearId,...(abilities.length?{abilities}:{})};
  }
  const ssr=floor>=3?Math.min(200,35+floor*6):0;
  const sr=Math.min(350,150+floor*10);
  const rank=roll<lr?'LR':roll<lr+ssr?'SSR':roll<lr+ssr+sr?'SR':'R';
  const choices=LOOT_GEARS.filter(gear=>gear.rank===rank);
  const gearId=choices[random(choices.length)].id, abilities=rollGearAbilities(gearId,random);
  return {source:floor+':'+source,gearId,...(abilities.length?{abilities}:{})};
}

export function chestSpawnChance(floor,entryFloor=1) {
  // The selected checkpoint stays empty throughout the expedition, including revisits.
  if(entryFloor>1 && floor===entryFloor)return 0;
  return (((floor-1)%10)+1)*10;
}

const GOLDEN_SWARM_SIZE=3;
export function goldenSwarmChance(floor) {
  const percent=floor>=50?2:floor>=20?1:0.5;
  return floor%10===9?4*percent:percent;
}

export function monsterDropChance(lootRank=0,gold=false,newYearRank=null) {
  // Baseline odds of 8:92. Each rank adds 5% of the original winning weight.
  return Math.min(1,(20+lootRank)/(250+lootRank)*(gold?1.5:1)*(newYearGrants(newYearRank,'loot')?1.5:1));
}

function chestAppears(seed,floor,preserveChest=false,chestBonus=0,entryFloor=1) {
  const chance=chestSpawnChance(floor,entryFloor);
  return chance>0 && (preserveChest || numberGenerator(seed^0x6a09e667,floor)(100)<Math.min(100,chance+chestBonus));
}

// Expeditions that started before the natural forms carry no terrain number.
// They keep the plain rooms until they return, on the same seed and position.
export function generateFloor(seed,floor,terrain=0,...chestRules) {
  const plan=terrain===TERRAIN?makePlan(formAt(seed,floor),seed,floor):null;
  if(!plan)return generateDungeon(seed,floor,...chestRules);
  // Empty floors keep the same terrain, and the tile stays ordinary floor.
  return chestAppears(seed,floor,...chestRules)?plan:{...plan,chest:null};
}

export function generateDungeon(seed, floor, preserveChest=false, chestBonus=0, entryFloor=1) {
  const random = numberGenerator(seed, floor);
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill('wall'));
  const rooms = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const width = 4 + random(3);
      const height = 3 + random(3);
      const left = 1 + col * 7 + random(8 - width);
      const top = 1 + row * 7 + random(8 - height);
      for (let y = top; y < top + height; y++) grid[y].fill('floor', left, left + width);
      rooms.push({ x: left + Math.floor(width / 2), y: top + Math.floor(height / 2) });
    }
  }

  // A randomized spanning tree guarantees that both stairwells are reachable.
  const edges = [[0, 1], [1, 2], [3, 4], [4, 5], [0, 3], [1, 4], [2, 5]];
  for (let n = edges.length - 1; n > 0; n--) {
    const j = random(n + 1);
    [edges[n], edges[j]] = [edges[j], edges[n]];
  }
  const groups = rooms.map((_, i) => i);
  for (const [a, b] of edges) {
    if (groups[a] === groups[b]) continue;
    const previous = groups[b];
    for (let i = 0; i < groups.length; i++) if (groups[i] === previous) groups[i] = groups[a];
    carveCorridor(grid, rooms[a], rooms[b], random(2) === 0);
  }
  const start = random(rooms.length);
  const up = rooms[start];
  const down = rooms[5 - start];
  grid[up.y][up.x] = 'up';
  grid[down.y][down.x] = 'down';
  // Reserve one interior tile per room while placing the auxiliary passages.
  for (const room of rooms) {
    const candidates = Object.values(DELTAS).map(([dx, dy]) => ({
      x: room.x + dx, y: room.y + dy,
    })).filter(({x, y}) => grid[y][x] === 'floor'
      && [-1, 0, 1].every(dy => [-1, 0, 1].every(dx => grid[y+dy][x+dx] !== 'wall')));
    if (candidates.length) {
      const {x,y} = candidates[random(candidates.length)];
      grid[y][x] = reservedRoomTile;
    }
  }
  carvePassages(grid, up, random);
  const alcoves=carveAlcoves(grid,up,down,random);
  const niche=carveChestNiche(grid,up,down,alcoves,random);
  let chest=null;
  if(chestAppears(seed,floor,preserveChest,chestBonus,entryFloor)) {
    chest=niche;
    if(!chest) {
      // If no new niche fits, use a leaf of the walkable BFS tree. The other
      // walkways are still connected and the chest can be opened from its parent.
      const key=[...safeFloor(grid,up,new Set())].at(-1);
      chest={x:key%COLS,y:Math.floor(key/COLS),opened:false};
    }
  }
  for (const row of grid) {
    for (let x=0; x<row.length; x++) {
      if (row[x]===reservedRoomTile || row[x]===passageMouth) row[x]='floor';
    }
  }
  return {grid,up,down,monsters:[],chest};
}

export function normalizeAvatar(avatar) {
  return avatar === 'heroine' ? 'heroine' : 'hero';
}

export function createGame({ shield = 'wood', weapon = 'wood', avatar, seed, xp=0, xpRemainder=0, grade=0, blessings={} } = {}) {
  const progress=adventureProgress(xp,grade);
  return {
    zone: 'town', floor: 0, shield: shield === 'iron' ? 'iron' : 'wood', avatar: normalizeAvatar(avatar),
    hp: baseMaxHp(progress.level,grade), xp:progress.xp, xpRemainder, grade:gradeAt(grade).id, blessings,
    battle:null,encounterSerial:0,stepsToEncounter:0,endureUsed:false,entryFloor:1,legacyChestFloor:0,
    equippedAccessories:[],footprints:[],arrivalStair:'up',recallUsed:false,battleMealUsed:false,tideCallUsed:false,
    shieldLevels: {wood:0,iron:0}, weapon:weapon === 'iron' ? 'iron' : 'wood',
    lootedSources:new Set(), discoveredChests:new Set(), goldenVictories:null,gearLoadout:null,
    seed: (Number.isFinite(seed) ? seed : Math.random() * 4294967296) >>> 0,
    player: { x: 11, y: 10, facing: 'down' }, path: [], dungeon: null,
  };
}

function upgradeLevel(value) {
  return Number.isInteger(value) ? Math.min(3, Math.max(0, value)) : 0;
}

export function setShieldLevels(game, levels) {
  game.shieldLevels = {wood:upgradeLevel(levels?.wood), iron:upgradeLevel(levels?.iron)};
}

export function setGearLoadout(game,loadout) {
  game.gearLoadout={weapon:null,shield:null};
  for(const slot of GEAR_SLOTS) {
    const item=loadout[slot];
    const definition=GEAR_CATALOG[item?.gearId];
    if(definition?.slot===slot) {
      const raid=definition.origin==='nameless';
      game.gearLoadout[slot]={id:item.id,gearId:item.gearId,level:raid?item.level:upgradeLevel(item.level),
        ...(raid && {nameless:{...item.nameless}}),...(item.abilities?.length?{abilities:item.abilities}:{})};
    }
    if(slot==='weapon' || slot==='shield')game[slot]=game.gearLoadout[slot]?definition.material:null;
  }
  game.hp=Math.min(game.hp,maxHp(game));
}

export function getEquippedGear(game,slot) {
  return game.gearLoadout ? game.gearLoadout[slot] : game[slot];
}

function mitigation(shield,level) {
  if(shield && typeof shield==='object')return equippedPower(shield);
  return (shield==='iron'?1:0)+upgradeLevel(level);
}

export function monsterDamage(kind,shield,level,floor=1) {
  const attack=RARE_MONSTERS[kind]?.attack ?? MONSTERS[kind].attack+Math.floor(.72*(floor-1));
  return Math.max(1,attack-mitigation(shield,level));
}

function returnToTown(game,exhausted=false) {
  game.zone = 'town';
  game.floor = 0;
  game.dungeon = null;
  game.battle=null;
  game.lootedSources.clear();
  game.goldenVictories=null;
  game.discoveredChests=new Set();
  if(exhausted && game.gearLoadout)setGearLoadout(game,{});
  game.path.length = 0;
  game.player = {x:19, y:9, facing:'down'};
  if (exhausted) game.hp=1;
}

export function canUseQuestItem(game, item) {
  if (item==='herb' || item==='highHerb') return game.hp<maxHp(game);
  if (item==='antidote') return game.battle?.playerPoison>0;
  return item==='scroll' && game.zone==='dungeon' && !game.battle;
}

export function applyQuestItem(game, item) {
  if (!canUseQuestItem(game, item)) return null;
  if (item === 'scroll') {
    returnToTown(game);
    return {type:'return', reason:'scroll'};
  }
  if(game.battle)return playBattleTurn(game,item);
  const amount = Math.min(herbRecovery(game,item), maxHp(game) - game.hp);
  game.hp += amount;
  return {type:'heal', amount,...(item==='highHerb' && {item})};
}

export function setShield(game, shield) {
  if (shield !== 'wood' && shield !== 'iron') return false;
  game.shield = shield;
  return true;
}

export function setWeapon(game, weapon) {
  if (weapon !== 'wood' && weapon !== 'iron') return false;
  game.weapon = weapon;
  return true;
}

export function weaponAttack(weapon) {
  if(weapon && typeof weapon==='object')return equippedPower(weapon);
  if(!weapon)return 0;
  return weapon === 'iron' ? 4 : 2;
}

export function tileAt(game, x, y) {
  if (!inBounds(x, y)) return 'wall';
  return game.zone === 'town' ? townTile(x, y) : game.dungeon.grid[y][x];
}

export function isWalkable(game, x, y) {
  const tile = tileAt(game, x, y);
  const chest=game.dungeon?.chest;
  return tile !== 'wall' && tile !== 'water' && !(chest?.x===x && chest.y===y)
    && (game.zone !== 'town' || !(solidTownObject(x,y) || game.statues?.some(({kind})=>{
      const site=statueSites[kind];
      return site && site.x===x && site.y-1===y;
    })));
}

const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function visibleDungeonChest(game) {
  const chest=game.dungeon?.chest;
  return chest && (chest.opened || game.discoveredChests.has(game.floor)) ? chest : null;
}

function discoverNearbyChest(game) {
  const chest=game.dungeon?.chest;
  if(!chest || visibleDungeonChest(game) || distance(game.player,chest)!==1)return false;
  // Prediction shares the previous floor set until a first discovery actually happens.
  game.discoveredChests=new Set(game.discoveredChests).add(game.floor);
  return true;
}

const townMap = {zone:'town'};
export function getFishingWater(player) {
  if (typeof player?.facing !== 'string' || !Object.hasOwn(DELTAS, player.facing)) return null;
  if (!isWalkable(townMap, player.x, player.y)) return null;
  const [dx,dy] = DELTAS[player.facing];
  const x = player.x + dx, y = player.y + dy;
  return tileAt(townMap, x, y) === 'water' ? {x,y} : null;
}

export function resumeFishingShore(shore) {
  if (getFishingWater(shore)) return {x:shore.x,y:shore.y,facing:shore.facing};
  // Casts saved on the removed pier, or before shore positions were saved, resume on the adjoining bridge.
  return {x:5,y:12,facing:'right'};
}

function targets(game) {
  if (game.zone === 'town') {
    if(!game.statues?.length)return TOWN_TARGETS;
    return {...TOWN_TARGETS,...Object.fromEntries(activeStatueTargets(game).map(site=>[site.id,site]))};
  }
  return {
    up: { ...game.dungeon.up, label: game.floor === game.entryFloor ? '街へ戻る' : 'ひとつ上の階へ' },
    down: { ...game.dungeon.down, label: 'ひとつ下の階へ' },
  };
}

export function getInteraction(game) {
  if(game.battle)return null;
  if(game.zone==='town' && getFishingWater(game.player))return {id:'fishing',label:'川で釣る'};
  const [dx, dy] = DELTAS[game.player.facing];
  const front = { x: game.player.x + dx, y: game.player.y + dy };
  if(game.zone==='town' && game.statues?.length) {
    const site=activeStatueTargets(game).find(s=>s.x===front.x && s.y-1===front.y);
    if(site)return {id:site.id,label:site.label};
  }
  const chest=visibleDungeonChest(game);
  const nearChest=chest && !chest.opened && distance(game.player,chest)===1;
  const chestAction=()=>({id:'chest',label:'宝箱を開ける',x:chest.x,y:chest.y});
  if(nearChest && front.x===chest.x && front.y===chest.y)return chestAction();
  let best = null;
  for (const [id, target] of Object.entries(targets(game))) {
    const dist = distance(game.player, target);
    if (dist > 1) continue;
    const rank = dist === 0 ? 0 : distance(front, target) === 0 ? 1 : 2;
    if (!best || rank < best.rank) best = { id, label: target.label, rank };
  }
  if (best) return { id: best.id, label: best.label };
  return nearChest ? chestAction() : null;
}

function collectGear(game,source) {
  const loot=gearDrop(game.seed,game.floor,source);
  if(game.lootedSources.has(loot.source))return null;
  game.lootedSources.add(loot.source);
  return loot;
}

function openChest(game,x,y) {
  const chest=visibleDungeonChest(game);
  if(!chest || chest.opened || chest.x!==x || chest.y!==y || distance(game.player,chest)!==1)return null;
  chest.opened=true;
  // The claim records an open chest permanently for this run.
  game.discoveredChests.delete(game.floor);
  game.player.facing=Object.keys(DELTAS).find(dir=>game.player.x+DELTAS[dir][0]===x && game.player.y+DELTAS[dir][1]===y);
  return {type:'loot',x,y,loot:collectGear(game,'chest')};
}

function encounterRandom(game,salt,rewindable=false) {
  return numberGenerator(game.seed^Math.imul(game.encounterSerial,0x85ebca6b)^salt,game.floor,rewindable);
}
function resetDistance(game) {
  game.stepsToEncounter=7+encounterRandom(game,0x165667b1)(17);
}
function playBattleTurn(game,action,mealHp=0) {
  const salt=Math.imul(game.battle.turn+1,0x27d4eb2d);
  const roll=encounterRandom(game,salt,Boolean(game.supportCompanion));
  const assistRoll=game.activeCompanion?encounterRandom(game,salt^0x4cf5ad43):null;
  const golden=game.battle.golden;
  const event=battleTurn(game,action,roll,mealHp,assistRoll);
  if(event?.type==='return')returnToTown(game,true);
  else if(event?.outcome==='victory' && !RARE_MONSTERS[event.kind] &&
    roll(0x100000000)/0x100000000<monsterDropChance(game.blessings?.loot,game.gearLoadout?.arms?.gearId==='arms-gold',game.newYearRank)) {
    // A new encounter always has a unique serial, even when walking back to a
    // previously cleared floor. Only chests need a persistent claimed set.
    event.loot=gearDrop(game.seed,game.floor,'battle-'+game.encounterSerial);
  }
  if(golden && event?.outcome==='victory') {
    const remaining=--game.dungeon.goldenRemaining;
    game.goldenVictories[game.floor]=GOLDEN_SWARM_SIZE-remaining;
    event.messages.push(remaining?'金色の群れはあと'+remaining+'体。':'金色の群れは去った。この階の魔物の気配が消えた。');
  }
  return event;
}

export function canRecall(game) {
  if(game.zone!=='dungeon' || game.battle || game.recallUsed || !game.equippedAccessories.includes('ebb-bracelet'))return false;
  return distance(game.player,game.dungeon[game.arrivalStair])>0;
}

// The service supplies the recovery value for the selected rank.
export function useBattleMeal(game,healHp) {
  if(!game.battle || game.battleMealUsed || !game.equippedAccessories.includes('skewer-brooch') ||
      game.hp>=maxHp(game) || !Number.isSafeInteger(healHp) || healHp<=0)return null;
  game.battleMealUsed=true;
  return playBattleTurn(game,'meal',healHp);
}

function loadFloor(game,chestBonus=loadoutEffects(game.gearLoadout).chestChance+(newYearGrants(game.newYearRank,'treasure')?15:0)) {
  // Freeze the chest roll at entry. A mid-floor equipment swap or reload must
  // not create or remove a solid tile under the adventurer.
  game.chestBonus=chestBonus;
  const opened=game.lootedSources.has(game.floor+':chest');
  const preserveChest=opened || game.legacyChestFloor===game.floor;
  game.dungeon=generateFloor(game.seed,game.floor,game.terrain,preserveChest,chestBonus,game.entryFloor);
  // An independent draw preserves the existing cave, chest and encounter rolls.
  const roll=numberGenerator(game.seed^0x3c6ef372,game.floor)(1000);
  game.dungeon.goldenRemaining=game.goldenVictories && roll<10*goldenSwarmChance(game.floor)
    ? GOLDEN_SWARM_SIZE-(game.goldenVictories[game.floor] || 0) : null;
  if(game.dungeon.chest)game.dungeon.chest.opened=opened;
}

// The seed reconstructs the floor; only the active run and collected loot need storage.
export function serializeExpedition(game) {
  if(game.zone!=='dungeon')return null;
  return {seed:game.seed,floor:game.floor,hp:game.hp,xp:game.xp,player:{...game.player},
    ...(game.xpRemainder?{xpRemainder:game.xpRemainder}:{}),
    ...(game.terrain?{terrain:game.terrain}:{}),
    entryFloor:game.entryFloor,legacyChestFloor:game.legacyChestFloor,battle:game.battle?{...game.battle}:null,encounterSerial:game.encounterSerial,
    stepsToEncounter:game.stepsToEncounter,endureUsed:game.endureUsed,looted:[...game.lootedSources],
    ...(game.goldenVictories && {goldenVictories:{...game.goldenVictories}}),
    ...(game.footprints.length?{footprints:game.footprints.slice()}:{}),
    ...(game.arrivalStair==='down'?{arrivalStair:'down'}:{}),
    ...(game.recallUsed?{recallUsed:true}:{}),...(game.battleMealUsed?{battleMealUsed:true}:{}),
    ...(game.tideCallUsed?{tideCallUsed:true}:{}),
    ...(game.phoenixUsed?{phoenixUsed:true}:{}),
    ...(game.chestBonus?{chestBonus:game.chestBonus}:{}),
    ...(game.discoveredChests.size?{discoveredChests:[...game.discoveredChests]}:{})};
}

export function restoreExpedition(game,snapshot) {
  if(!snapshot || !Number.isSafeInteger(snapshot.floor) || snapshot.floor<1 || !Number.isSafeInteger(snapshot.seed)
    || !Number.isSafeInteger(snapshot.hp) || snapshot.hp<1
    || !inBounds(snapshot.player?.x,snapshot.player?.y) || !Object.hasOwn(DELTAS,snapshot.player.facing)) {
    throw new Error('探索の記録を読み込めません。');
  }
  game.zone='dungeon';game.floor=snapshot.floor;game.seed=snapshot.seed>>>0;game.hp=snapshot.hp;
  game.player={...snapshot.player};game.path.length=0;
  game.xp=adventureProgress(snapshot.xp??game.xp,game.grade).xp;
  game.xpRemainder=snapshot.xpRemainder ?? 0;
  game.terrain=snapshot.terrain??0;
  if(game.terrain!==0 && game.terrain!==TERRAIN)throw new Error('探索の記録を読み込めません。');
  game.entryFloor=snapshot.entryFloor??1;
  // Before probabilistic chests, players could already see their current
  // floor's coffer. Honor it through reloads and revisits of this expedition.
  game.legacyChestFloor=snapshot.legacyChestFloor??snapshot.floor;
  game.encounterSerial=snapshot.encounterSerial??0;
  game.battle=snapshot.battle?{...snapshot.battle}:null;
  game.endureUsed=snapshot.endureUsed===true;
  game.arrivalStair=snapshot.arrivalStair==='down'?'down':'up';
  game.footprints=(snapshot.footprints ?? []).slice(-8);
  game.recallUsed=snapshot.recallUsed===true;
  game.battleMealUsed=snapshot.battleMealUsed===true;
  game.tideCallUsed=snapshot.tideCallUsed===true;
  if(snapshot.stepsToEncounter==null)resetDistance(game);
  else game.stepsToEncounter=snapshot.stepsToEncounter;
  // Old snapshots may include mining progress. All those passages now start open.
  game.lootedSources=new Set(snapshot.looted || []);
  game.discoveredChests=new Set(snapshot.discoveredChests || []);
  // Expeditions already in progress at launch keep their original encounters.
  game.goldenVictories=snapshot.goldenVictories?{...snapshot.goldenVictories}:null;
  game.phoenixUsed=snapshot.phoenixUsed===true;
  loadFloor(game,snapshot.chestBonus ?? 0);
  return game;
}

export function beginExpedition(game,seed,startFloor=1,terrain=0) {
  if(game.zone!=='town')return null;
  if(!Number.isSafeInteger(startFloor) || startFloor<1)return null;
  game.seed=seed>>>0;
  return perform(game,'gate',startFloor,terrain);
}

function perform(game, id, startFloor=1, terrain=0) {
  if(game.zone==='town' && game.statues?.length) {
    const statue=activeStatueTargets(game).find(site=>site.id===id);
    if(statue){
      if(game.player.y===statue.y)game.player.facing='up';
      return {type:'statue',kind:statue.kind};
    }
  }
  game.path.length = 0;
  if (id==='campfire') {
    if(game.zone!=='town' || distance(game.player,firePit)!==1)return null;
    const [facing]=Object.entries(DELTAS).find(([, [dx,dy]])=>
      game.player.x+dx===firePit.x && game.player.y+dy===firePit.y);
    game.player.facing=facing;
    return {type:'campfire'};
  }
  if (id==='fishing') return {type:'fishing'};
  if (['forge','shop','inn','fountain','board','guild','relics','ranch','stadium','goddess'].includes(id)) {
    game.player.facing = id==='ranch' || id==='stadium'?'down':'up';
    return { type: id };
  }
  if (id === 'up' && game.floor === game.entryFloor) {
    returnToTown(game);
    return { type: 'return' };
  }

  const entering = id === 'gate';
  if(entering && game.gearLoadout && (!game.gearLoadout.weapon || !game.gearLoadout.shield))return {type:'needsGear'};
  const ascending = id === 'up';
  game.floor = entering ? startFloor : game.floor + (ascending ? -1 : 1);
  if(entering) {
    game.terrain=terrain;
    game.entryFloor=startFloor;game.legacyChestFloor=0;game.encounterSerial=0;game.endureUsed=false;game.battle=null;
    game.goldenVictories={};
    game.phoenixUsed=false;
    game.recallUsed=false;game.battleMealUsed=false;game.tideCallUsed=false;
    resetDistance(game);
  }
  game.zone = 'dungeon';
  loadFloor(game);
  game.arrivalStair=ascending?'down':'up';
  game.footprints=[];
  game.player = { ...game.dungeon[game.arrivalStair], facing: 'down' };
  return { type: entering ? 'enter' : ascending ? 'ascend' : 'descend' };
}

export function interact(game) {
  const interaction = getInteraction(game);
  if(interaction?.id==='chest')return openChest(game,interaction.x,interaction.y);
  return interaction ? perform(game, interaction.id) : null;
}

function doorAt(game, x, y) {
  if (game.zone === 'town') return x === TOWN_TARGETS.gate.x && y === TOWN_TARGETS.gate.y ? 'gate' : null;
  const tile = tileAt(game, x, y);
  return tile === 'up' || tile === 'down' ? tile : null;
}

function advance(game, direction, guided=false) {
  const delta = DELTAS[direction];
  if (!delta || game.battle) return null;
  const x = game.player.x + delta[0];
  const y = game.player.y + delta[1];
  game.player.facing = direction;
  if (!isWalkable(game, x, y)) {
    if(game.zone==='town' && x===firePit.x && y===firePit.y)return perform(game,'campfire');
    if(game.zone==='town' && direction==='down' && game.player.x===TOWN_TARGETS.stadium.x &&
      game.player.y===TOWN_TARGETS.stadium.y)return perform(game,'stadium');
    if (game.zone==='town' && getFishingWater(game.player)) return perform(game,'fishing');
    const chest=game.dungeon?.chest;
    if(chest && chest.x===x && chest.y===y) {
      game.path.length=0;
      if(!guided && discoverNearbyChest(game))return {type:'discoverChest'};
    }
    return null;
  }
  if(game.zone==='dungeon' && game.equippedAccessories.includes('track-shell')) {
    // Store one tile number per step. Prediction and authoritative replay share the same history.
    game.footprints=[...game.footprints.slice(-7),game.player.y*COLS+game.player.x];
  } else if(game.footprints.length)game.footprints=[];
  game.player.x = x;
  game.player.y = y;
  const door = doorAt(game, x, y);
  if (door) return perform(game,door);
  const discovered=!guided && discoverNearbyChest(game);
  if(discovered)game.path.length=0;
  const canEncounter=game.zone==='dungeon' && game.dungeon.goldenRemaining!==0;
  if(canEncounter && --game.stepsToEncounter<=0) {
    game.encounterSerial++;
    // A separate stream keeps the ordinary species and color for every non-rare encounter.
    const rareTicket=encounterRandom(game,0x315cb9d7)(10000);
    game.battle=createEncounter(game.floor,encounterRandom(game,0x9e3779b9),rareTicket,game.dungeon.goldenRemaining>0);
    game.path.length=0;resetDistance(game);
    return {type:'encounter',kind:game.battle.kind,name:game.battle.name};
  }
  const event={type:'move'};
  if(discovered)event.discoveredChest=true;
  if(canEncounter && game.stepsToEncounter===3 && game.equippedAccessories.includes('tide-earring'))event.encounterWarning=true;
  return event;
}

export function step(game, direction, guided=false) {
  game.path.length = 0;
  return advance(game,direction,guided);
}

// Queued commands are short enough to recompute on each tap, including on mobile.
export function route(game,x,y,unseenChest=null) {
  // Until manually seen, a tap on the coffer's tile plans the same route as a tap
  // on ordinary floor. The next step still checks the real collision at the site.
  const canPlan=(cx,cy)=>(unseenChest?.x===cx && unseenChest.y===cy) || isWalkable(game,cx,cy);
  if (!canPlan(x,y)) return null;
  const startKey = game.player.y * COLS + game.player.x;
  const goalKey = y * COLS + x;
  const queue = [startKey];
  const parents = new Map([[startKey, null]]);
  for (let i = 0; i < queue.length && !parents.has(goalKey); i++) {
    const at = queue[i];
    for (const [direction, [dx, dy]] of Object.entries(DELTAS)) {
      const nx = at % COLS + dx;
      const ny = Math.floor(at / COLS) + dy;
      const next = ny * COLS + nx;
      if (parents.has(next) || !canPlan(nx,ny)) continue;
      if (next !== goalKey && doorAt(game, nx, ny)) continue;
      parents.set(next, { previous: at, direction });
      queue.push(next);
    }
  }
  if (!parents.has(goalKey)) return null;
  const path = [];
  for (let at = goalKey; at !== startKey; at = parents.get(at).previous) path.push(parents.get(at).direction);
  return path.reverse();
}

export function walkToLandmark(game, id) {
  game.path.length = 0;
  if(game.battle)return false;
  const target = targets(game)[id];
  if (!target) return false;
  if(id==='campfire') {
    // Leave each visitor on their nearest bank-side tile so they can gather around the fire.
    if(!approachPlayer(game,target))return false;
    game.path.push('campfire');
    return true;
  }
  const path = route(game, target.x, target.y);
  if (!path) return false;
  game.path.push(...path, 'interact');
  return true;
}

// Approach a live avatar without activating any building or staircase en route.
export function approachPlayer(game, peer) {
  game.path.length = 0;
  if (game.zone !== 'town' || !inBounds(peer.x, peer.y)) return false;
  if (distance(game.player, peer) <= 1) return true;
  let shortest = null;
  for (const [dx, dy] of Object.values(DELTAS)) {
    const x = peer.x + dx, y = peer.y + dy;
    if (doorAt(game, x, y)) continue;
    const path = route(game, x, y);
    if (path && (!shortest || path.length < shortest.length)) shortest = path;
  }
  if (!shortest) return false;
  game.path.push(...shortest);
  return true;
}

// Start at the tapped water and expand across the river until a bank is reachable.
// For banks equally close to the tap, prefer the shortest walk from the player.
function walkToWater(game, x, y) {
  let water = [{x,y}];
  const visited = new Set([y*COLS+x]);
  while (water.length) {
    let shortest = null;
    const next = [];
    for (const tile of water) {
      for (const [direction,[dx,dy]] of Object.entries(DELTAS)) {
        const bx = tile.x-dx, by = tile.y-dy;
        if (tileAt(game,bx,by)==='water') {
          const key = by*COLS+bx;
          if (!visited.has(key)) {visited.add(key);next.push({x:bx,y:by});}
          continue;
        }
        if (doorAt(game,bx,by)) continue;
        const path = route(game,bx,by);
        if (path && (!shortest || path.length+1 < shortest.length)) shortest = [...path,direction];
      }
    }
    if (shortest) {game.path.push(...shortest);return true;}
    water = next;
  }
  return false;
}

export function walkTo(game, x, y) {
  game.path.length = 0;
  if (game.battle || !inBounds(x, y)) return false;
  const chest=visibleDungeonChest(game);
  if(chest?.x===x && chest.y===y) {
    if(chest.opened || distance(game.player,chest)!==1)return false;
    game.path.push({type:'chest',x,y});
    return true;
  }
  if (game.zone === 'town') {
    const statue=activeStatueTargets(game).find(site=>x===site.x && (y===site.y || y===site.y-1));
    if(statue)return walkToLandmark(game,statue.id);
    if(x===TOWN_TARGETS.goddess.x && (y===TOWN_TARGETS.goddess.y || y===2))return walkToLandmark(game,'goddess');
    if(x===firePit.x && y===firePit.y)return walkToLandmark(game,'campfire');
    if (tileAt(game,x,y)==='water') return walkToWater(game,x,y);
    if (x===TOWN_TARGETS.stadium.x && y===TOWN_TARGETS.stadium.y) return walkToLandmark(game,'stadium');
    if (y===TOWN_TARGETS.ranch.y && Math.abs(x-TOWN_TARGETS.ranch.x)<=1) return walkToLandmark(game,'ranch');
    if (rectangle(x,y,8,2,10,3) || (x===TOWN_TARGETS.inn.x && y===TOWN_TARGETS.inn.y)) return walkToLandmark(game,'inn');
    if (rectangle(x,y,12,2,14,3) || (x===TOWN_TARGETS.guild.x && y===TOWN_TARGETS.guild.y)) return walkToLandmark(game,'guild');
    if ((x===TOWN_TARGETS.relics.x && y===TOWN_TARGETS.relics.y) ||
      townRelics.some(relic=>Math.floor(relic.x)===x && Math.floor(relic.y)===y)) return walkToLandmark(game,'relics');
    if (x===13 && (y===5 || y===6 || y===7)) return walkToLandmark(game,'board');
    if (rectangle(x, y, 3, 3, 7, 6) || (x === 5 && y === 7)) return walkToLandmark(game, 'forge');
    if (rectangle(x, y, 16, 3, 18, 4) || (x === 17 && y === 5)) return walkToLandmark(game, 'shop');
    if (rectangle(x, y, 18, 6, 20, 8)) return walkToLandmark(game, 'gate');
    if (rectangle(x, y, 11, 7, 12, 8)) return walkToLandmark(game, 'fountain');
  }
  const door = doorAt(game, x, y);
  if (door) return walkToLandmark(game, door);
  const path = route(game,x,y,chest?null:game.dungeon?.chest);
  if (!path) return false;
  game.path.push(...path);
  return true;
}

export function tickPath(game) {
  const command = game.path.shift();
  if (!command) return null;
  if (command === 'campfire') return perform(game,'campfire');
  if (command === 'interact') return interact(game);
  if (typeof command === 'object') return replayCommand(game,command);
  // Only a landmark route ends in an automatic interaction at the stairs.
  return advance(game,command,game.path.at(-1)==='interact');
}

// Only primitive dungeon inputs cross the network. Recheck adjacency and the
// specific target at execution so stale clicks cannot hit another encounter.
export function replayCommand(game,command) {
  if(game.zone!=='dungeon' || !command || typeof command!=='object')return null;
  if(game.battle)return command.type==='battle' && ['attack','guard','flee','tideCall'].includes(command.action)?playBattleTurn(game,command.action):null;
  if(command.type==='step')return Object.hasOwn(DELTAS,command.direction)?advance(game,command.direction,command.guided===true):null;
  if(command.type==='recall' && canRecall(game)) {
    game.player={...game.dungeon[game.arrivalStair],facing:'down'};
    game.recallUsed=true;game.footprints=[];game.path.length=0;
    return {type:'recall'};
  }
  if(command.type==='interact')return interact(game);
  const {x,y}=command;
  if(!inBounds(x,y) || distance(game.player,{x,y})!==1)return null;
  if(command.type==='chest')return openChest(game,x,y);
  return null;
}
