import { createHash, randomUUID } from 'node:crypto';
import { preference } from './guard.mjs';
import { preflight, respond } from './protocol.mjs';
import { createDemoTransport } from './replies.mjs';

const split = new Intl.Segmenter('ja', { granularity: 'grapheme' });
const fields = {
  status: [], open: ['adult'], leave: ['id'], clear: ['id'],
  result: ['id', 'request'], turn: ['id', 'request', 'order', 'text'],
};

export function valid(data, requireConsent = false) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const { action, request, text, order } = data;
  if (typeof action !== 'string' || !Object.hasOwn(fields, action)) return false;
  if (action === 'open') {
    if (data.adult !== true || ((requireConsent || Object.hasOwn(data, 'consent')) && data.consent !== 1)) return false;
    if (Object.hasOwn(data, 'replace') && data.replace !== true) return false;
    return Object.keys(data).every(k => ['action', 'adult', 'consent', 'replace'].includes(k));
  }
  const keys = fields[action];
  if (Object.keys(data).length !== keys.length + 1 || !keys.every(k => Object.hasOwn(data, k))) return false;
  if (keys.includes('id') && (typeof data.id !== 'string' || data.id.length !== 36)) return false;
  if (keys.includes('request') && (typeof request !== 'string' || !/^[\w-]{16,64}$/.test(request))) return false;
  if (action !== 'turn') return true;
  return Number.isSafeInteger(order) && order > 0 && typeof text === 'string' &&
    text.length <= 4096 && text.trim().length > 0 &&
    !/[\p{Cc}\p{Cs}]/u.test(text.replace(/[\t\n\r]/g, '')) && [...split.segment(text.trim())].length <= 300;
}

export const defaults = {
  minute: 6, day: 40, sharedMinute: 60, sharedDay: 800, parallel: 4, seats: 50,
  idleMs: 30 * 60_000, lifetimeMs: 120 * 60_000, timeoutMs: 24_000,
};
export const jstDay = ms => Math.floor((ms + 9 * 3600_000) / 86400_000);
export const counter = () => ({ day: null, count: 0, times: [] });

// The room may run out before this guest does. Only disclose their effective and
// personal allowance, never the shared ledger or another guest's activity.
export function quotaAt(user, shared, now, cap = defaults) {
  const day = jstDay(now);
  const used = c => c?.day === day ? c.count : 0;
  const personalLeft = Math.max(0, cap.day - used(user));
  const left = Math.max(0, Math.min(personalLeft, cap.sharedDay - used(shared)));
  return { left, personalLeft, resetsAt: (day + 1) * 86_400_000 - 9 * 3600_000 };
}

export function refresh(c, now) {
  if (c.day !== jstDay(now)) {
    c.day = jstDay(now);
    c.count = 0;
  }
  while (c.times.length && c.times[0] <= now - 60_000) c.times.shift();
}

// エミュレーターの一プロセス専用。会話・送信枠はプロセスの終了時にすべて破棄する。
// 応答と検査の差し替えはテストからのみ。リクエストからは選択できない。
export function createRoomService({ generate, transport = createDemoTransport(generate), now = Date.now, limits = {} } = {}) {
  const cap = { ...defaults, ...limits };
  const seats = new Map();
  const users = new Map();
  const shared = counter();
  const active = new Set();

  function end(uid) {
    const seat = seats.get(uid);
    if (!seat) return;
    seats.delete(uid);
    seat.turns.length = 0;
    seat.receipt = null;
    seat.seen.clear();
    seat.abort?.abort();
  }

  function expire() {
    const t = now();
    for (const [uid, seat] of seats) {
      if (t >= seat.since + cap.lifetimeMs || t >= seat.active + cap.idleMs) end(uid);
    }
    for (const [uid, count] of users) {
      refresh(count, t);
      if (!count.count && !count.times.length) users.delete(uid);
    }
    refresh(shared, t);
  }

  function status(uid) {
    return { edition: 7, live: true, demo: true, ...quotaAt(users.get(uid), shared, now(), cap) };
  }

  function open(uid, previous) {
    if (!seats.has(uid) && seats.size >= cap.seats) return { error: 'BUSY' };
    end(uid);
    const seat = {
      id: randomUUID(), since: previous?.since ?? now(), active: now(),
      turns: [], noTeasing: previous?.noTeasing ?? false, order: 0, ended: false, seen: new Set(),
    };
    seats.set(uid, seat);
    return { id: seat.id, noTeasing: seat.noTeasing, ...status(uid) };
  }

  function read(uid, seat, request) {
    const current = { order: seat.order, ...status(uid) };
    const entry = seat.receipt;
    if (entry?.request !== request) return { state: 'missing', ...current };
    if (entry.error) return { state: 'failed', error: entry.error, ...current };
    return entry.result ?? { state: 'pending', ...current };
  }

  // すべての枠を await の前に確保。席の再作成では回復させない。
  function reserve(uid) {
    const user = users.get(uid) ?? counter();
    const t = now();
    refresh(user, t);
    refresh(shared, t);
    if (active.has(uid) || active.size >= cap.parallel) return 'BUSY';
    if (user.count >= cap.day || shared.count >= cap.sharedDay) return 'DAY_LIMIT';
    if (user.times.length >= cap.minute || shared.times.length >= cap.sharedMinute) return 'WAIT';
    for (const count of [user, shared]) {
      count.times.push(t);
      count.count++;
    }
    users.set(uid, user);
    active.add(uid);
    return null;
  }

  async function handle(uid, data) {
    if (typeof uid !== 'string' || !uid || uid.length > 128 || !valid(data)) return { error: 'INPUT' };
    expire();
    const { action, request, order } = data;
    if (action === 'status') return status(uid);
    if (action === 'open') return open(uid);
    const seat = seats.get(uid);
    if (!seat || data.id !== seat.id) return { error: 'EXPIRED' };
    if (action === 'leave') {
      end(uid);
      return { closed: true };
    }
    if (action === 'result') return read(uid, seat, request);
    if (action === 'clear') return seat.ended ? { error: 'EXPIRED' } : open(uid, seat);

    const text = data.text.trim();
    const hash = createHash('sha256').update(text).digest('hex');
    if (seat.receipt?.request === request) {
      if (seat.receipt.hash !== hash || seat.receipt.order !== order) return { error: 'TURN' };
      return read(uid, seat, request);
    }
    if (seat.ended || seat.seen.size >= 256) return { error: 'EXPIRED' };
    if (seat.abort) return { error: 'BUSY' };
    if (order !== seat.order + 1 || seat.seen.has(request)) return { error: 'TURN' };
    seat.noTeasing = preference(text, seat.noTeasing);
    const input = { text, turns: seat.turns.slice(), noTeasing: seat.noTeasing };
    let answer = preflight(input);
    const counted = !answer;
    if (counted) {
      const error = reserve(uid);
      if (error === 'DAY_LIMIT') return { error, ...status(uid) };
      if (error) return { error };
    }
    const allowance = status(uid);
    seat.active = now();
    seat.seen.add(request);
    const receipt = { request, order, hash };
    seat.receipt = receipt;
    if (counted) {
      seat.abort = new AbortController();
      const signal = AbortSignal.any([seat.abort.signal, AbortSignal.timeout(cap.timeoutMs)]);
      try {
        answer = await respond(input, transport, signal);
        expire();
        if (seats.get(uid) !== seat) return { error: 'EXPIRED' };
        signal.throwIfAborted();
      } catch {
        if (seats.get(uid) !== seat) return { error: 'EXPIRED' };
        receipt.error = signal.aborted ? 'OPENAI_TIMEOUT' : 'SERVICE';
        return { error: receipt.error };
      } finally {
        seat.abort = null;
        active.delete(uid);
      }
    }
    if (answer.ended) {
      seat.ended = true;
      seat.turns.length = 0;
    } else if (!answer.notice) {
      seat.turns.push({ user: text, reply: answer.line, cue: answer.cue });
      if (seat.turns.length > 4) seat.turns.shift();
    }
    seat.order = order;
    seat.active = now();
    receipt.result = {
      state: 'done', order, request, line: answer.line, cue: answer.cue, notice: answer.notice ?? null,
      ended: seat.ended, noTeasing: seat.noTeasing, generated: false, counted, ...allowance,
    };
    return receipt.result;
  }

  return { handle, expire };
}
