import {createGoddessFight, playGoddessTurn} from './goddess-combat.mjs?v=quest-cavern-1';

const STORAGE_KEY = 'hariai-quest:goddess-demo:v1';
const DAY = 86_400_000;
const JST = 9 * 3_600_000;
const GRACE = 10 * 60_000;
const SEAL_GOAL = 1800;
const SEAL_RINGS = 3;

export function createGoddessDemoPlayer(preset = 'adventurer') {
  if (preset === 'hero') {
    return {
      id: 'goddess-demo-hero', name: '森の勇者', grade: 5, xp: 0,
      gearLoadout: {
        weapon: {id:'hero-sword',gearId:'dawn-brand',level:3,abilities:[
          {id:'multiHit',value:25},{id:'critRate',value:7},{id:'lifeSteal',value:12}]},
        shield: {id:'hero-shield',gearId:'sun-disc',level:3,abilities:[
          {id:'heavyResist',value:35},{id:'blockRate',value:14},{id:'blockHeal',value:6}]},
      },
      blessings: {}, equippedAccessories: ['leviathan-pearl'],
      activeCompanion: {kind:'star-stag',variant:0,level:60},
      supportCompanion: {kind:'wyvern',variant:0,level:60},
    };
  }
  if (preset !== 'adventurer') throw new Error('デモ冒険者を選んでください。');
  return {
    id: 'goddess-demo-adventurer', name: '森の冒険者', grade: 1, xp: 0,
    gearLoadout: {
      weapon: {id:'demo-sword',gearId:'frost-fang',level:2,abilities:[
        {id:'multiHit',value:16},{id:'poisonStrike',value:24}]},
      shield: {id:'demo-shield',gearId:'drake-scale',level:2,abilities:[
        {id:'maxHp',value:10},{id:'heavyResist',value:20}]},
    },
    blessings: {}, equippedAccessories: [],
    activeCompanion: {kind:'bell-crab',variant:0,level:15},
    supportCompanion: {kind:'rat',variant:0,level:15},
  };
}

function calendar(time) {
  const local = new Date(time + JST);
  const midnight = Math.floor((time + JST) / DAY) * DAY - JST;
  const weekStart = midnight - (local.getUTCDay() + 6) % 7 * DAY;
  return {day: local.toISOString().slice(0,10), weekStart, nextResetAt: midnight + DAY};
}

// Derive the board and the communal total from the same settled attempts. Replaying a
// command, opening the board or returning after a weekly rollover cannot add points twice.
function rankings(attempts) {
  const winners = new Map();
  for (const entry of attempts) {
    const previous = winners.get(entry.playerId);
    if (!previous || entry.score > previous.score ||
        (entry.score === previous.score && entry.finishedAt < previous.achievedAt)) {
      winners.set(entry.playerId, {id:entry.playerId, name:entry.name,
        score:entry.score, achievedAt:entry.finishedAt});
    }
  }
  return [...winners.values()]
    .sort((a,b) => b.score - a.score || a.achievedAt - b.achievedAt || a.id.localeCompare(b.id))
    .map((entry,index) => ({...entry, rank:index+1}));
}

export function createGoddessDemoStore({
  storage = globalThis.localStorage, now = Date.now, locks = globalThis.navigator?.locks,
} = {}) {
  function read(time) {
    const raw = storage.getItem(STORAGE_KEY);
    const saved = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(saved)) throw new Error('女神戦のデモ記録を読み込めませんでした。');
    const {weekStart} = calendar(time);
    // Two weeks retain both the current board and the preceding champion.
    const attempts = saved.filter(attempt => attempt.weekStart >= weekStart - 7 * DAY);
    for (const attempt of attempts) {
      if (attempt.status === 'active' && time >= attempt.expiresAt) {
        attempt.status = 'expired';
        attempt.finishedAt = attempt.expiresAt;
        attempt.combat = {...attempt.combat, status:'expired'};
      }
    }
    return attempts;
  }

  function snapshot(attempts, player, time) {
    const {day, weekStart, nextResetAt} = calendar(time);
    const own = attempts.filter(attempt => attempt.playerId === player.id);
    const settled = attempts.filter(attempt => attempt.mode === 'ranked' && attempt.status !== 'active');
    const week = settled.filter(attempt => attempt.weekStart === weekStart);
    const list = rankings(week);
    const active = own.find(attempt => attempt.status === 'active') ?? null;
    const today = own.find(attempt => attempt.mode === 'ranked' && attempt.day === day);
    const damage = week.reduce((total,attempt) => total + attempt.score, 0);
    const previousPending = time < weekStart + GRACE;
    const previousChampion = previousPending ? null :
      rankings(settled.filter(attempt => attempt.weekStart === weekStart - 7 * DAY))[0] ?? null;
    return {
      active, todayResult: today && today.status !== 'active' ? today : null,
      lastResult: own.findLast(attempt => attempt.status !== 'active') ?? null,
      available: !today, unlocked: player.grade >= 1, best: list.find(entry => entry.id === player.id) ?? null,
      board: list.slice(0,10), previousChampion, previousPending,
      community: {damage, goal:SEAL_GOAL, rings:Math.min(SEAL_RINGS, Math.floor(damage * SEAL_RINGS / SEAL_GOAL)), maxRings:SEAL_RINGS},
      day, weekStart, nextResetAt,
    };
  }

  function view(player) {
    const time = now();
    return snapshot(read(time), player, time);
  }

  async function edit(player, change) {
    const apply = async () => {
      const time = now(), attempts = read(time);
      change(attempts, time);
      storage.setItem(STORAGE_KEY, JSON.stringify(attempts));
      return snapshot(attempts, player, time);
    };
    return locks?.request ? locks.request(STORAGE_KEY, apply) : apply();
  }

  function start(player, mode) {
    return edit(player, (attempts,time) => {
      const {day,weekStart} = calendar(time);
      if (!player.id || !player.name || !(player.grade >= 1)) {
        throw new Error('正規冒険者に昇級すると挑戦できます。');
      }
      const own = attempts.filter(attempt => attempt.playerId === player.id);
      if (own.some(attempt => attempt.status === 'active')) return;
      if (mode === 'ranked' && own.some(attempt => attempt.mode === 'ranked' && attempt.day === day)) return;
      // Keep only the most recent practice per person. Ranked records survive unlimited practice.
      if (mode === 'practice') {
        const prior = attempts.findIndex(attempt => attempt.playerId === player.id && attempt.mode === 'practice');
        if (prior >= 0) attempts.splice(prior,1);
      }
      const combat = createGoddessFight(player, crypto.getRandomValues(new Uint32Array(1))[0],weekStart);
      attempts.push({id:crypto.randomUUID(), playerId:player.id, name:player.name, mode, status:'active',
        revision:0, day, weekStart, startedAt:time, expiresAt:time + GRACE, finishedAt:null,
        score:0, combat});
    });
  }

  function act(player, encounterId, revision, command) {
    return edit(player, (attempts,time) => {
      const attempt = attempts.find(entry => entry.id === encounterId && entry.playerId === player.id);
      if (!attempt) throw new Error('この女神戦を開き直してください。');
      if (attempt.status !== 'active' || attempt.revision !== revision) return;
      const next = playGoddessTurn(attempt.combat, command);
      if (next === attempt.combat) throw new Error('この行動は今は選べません。');
      attempt.combat = next;
      attempt.score = next.score;
      attempt.status = next.status;
      attempt.revision++;
      if (next.status !== 'active') attempt.finishedAt = time;
    });
  }

  return {view, start:player => start(player,'ranked'), startPractice:player => start(player,'practice'), act};
}
