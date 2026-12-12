const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const JST_OFFSET = 9 * 60 * MINUTE;
const DURATION = 20 * MINUTE;

// JST hours. Each window contains one twenty-minute visit, starting on a five-minute mark.
const WINDOWS = [[6,10], [12,16], [18,23]];
// Water tiles reachable directly from the bank or bridge when tapped.
const WATERS = [[2,10], [3,10], [4,11], [6,12], [7,12], [8,13], [9,14]];

function riverRoll(seed) {
  let mixed = Math.imul(seed ^ (seed >>> 16), 0x21f0aaad);
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x735a2d97);
  return (mixed ^ (mixed >>> 15)) >>> 0;
}

export function getRiverEvent(nowMs) {
  const day = Math.floor((nowMs + JST_OFFSET) / DAY);
  const midnight = day * DAY - JST_OFFSET;
  const hour = (nowMs - midnight) / (60 * MINUTE);
  for (const [open, close] of WINDOWS) {
    if (hour < open || hour >= close) continue;
    const seed = day * 24 + open;
    const step = 5 * MINUTE;
    const startCount = ((close - open) * 60 * MINUTE - DURATION) / step + 1;
    const startsAt = midnight + open * 60 * MINUTE + (riverRoll(seed) % startCount) * step;
    const endsAt = startsAt + DURATION;
    if (nowMs >= startsAt && nowMs < endsAt) {
      const [x,y] = WATERS[riverRoll(seed ^ 0x9275b213) % WATERS.length];
      return {startsAt, endsAt, water:{x,y}};
    }
  }
  return null;
}

export function isGoldenWater(water, nowMs) {
  if (!water) return false;
  const event = getRiverEvent(nowMs);
  return Boolean(event && water.x === event.water.x && water.y === event.water.y);
}
