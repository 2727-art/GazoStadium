import { createHash, randomUUID } from 'node:crypto';
import { defaults, jstDay, quotaAt, valid } from './service.mjs';
import { preference } from './guard.mjs';
import { preflight, respond } from './protocol.mjs';
import { release, limitsAt, reserve, settle, usageMicros, fitRequest, leaseMs, reservation } from './budget.mjs';

const hash = text => createHash('sha256').update(text).digest('hex');
const expired = { error: 'EXPIRED' };
const paused = { error: 'PAUSED' };
const status = (limits, enabled = !!limits) => ({
  edition: 7, live: true, demo: false, enabled, left: enabled ? limits.left : 0,
  ...(limits && { personalLeft: limits.personalLeft, resetsAt: limits.resetsAt }),
});
const expiry = (since, now) => new Date(Math.min(since + defaults.lifetimeMs, now + defaults.idleMs));
const current = (seat, now) => seat?.consent === 1 && seat.expiresAt.toMillis() > now;
function openSeat(now, previous) {
  const since = previous?.since ?? now;
  return {
    id: randomUUID(), since, consent: 1, adult: true, expiresAt: expiry(since, now),
    noTeasing: previous?.noTeasing ?? false, order: 0, turns: [], receipt: null, seen: [], ended: false,
  };
}
function read(seat, request, now) {
  const entry = seat.receipt;
  if (entry?.request !== request) return { state: 'missing', order: seat.order };
  if (entry.result) return entry.result;
  const error = entry.error ?? (entry.until <= now ? 'OPENAI_TIMEOUT' : null);
  return error ? { state: 'failed', error, order: seat.order } : { state: 'pending', order: seat.order };
}
function record(seat, answer, text, allowance) {
  const { request, order } = seat.receipt;
  seat.ended = !!answer.ended;
  seat.order = order;
  if (answer.ended) seat.turns = [];
  else if (!answer.notice) seat.turns = [...seat.turns, { user: text, reply: answer.line }].slice(-4);
  const result = {
    state: 'done', order, request, line: answer.line, cue: answer.cue, notice: answer.notice ?? null,
    ended: seat.ended, noTeasing: seat.noTeasing, generated: !answer.notice,
    counted: !!seat.receipt.ticket, ...allowance,
  };
  seat.receipt.result = result;
  return result;
}

// Each input reserves its own lease in a short transaction. Neither HTTP calls nor logs
// occur in retryable transactions. Only accepted message pairs are persisted.
export function createSharedRoom({ db, transport, now = Date.now, warn = level =>
  console.warn('shino_budget_threshold', { percent: level }) }) {
  const control = db.doc('shinoControls/release');
  async function begin(data, refs) {
    return db.runTransaction(async tx => {
      const { action, request, order } = data;
      const { room, limit } = refs;
      const seat = action === 'status' ? null : (await tx.get(room)).data();
      const time = now();
      if (seat && !current(seat, time) && !['status', 'open'].includes(action)) {
        tx.delete(room);
        return expired;
      }
      let text, digest, input, fixed;
      if (!['status', 'open'].includes(action)) {
        if (!seat || seat.id !== data.id) return expired;
        if (action === 'leave') {
          tx.delete(room);
          return { closed: true };
        }
        if (action === 'result') return read(seat, request, time);
        if (action === 'turn') {
          text = data.text.trim();
          digest = hash(seat.id + ':' + text);
          if (seat.receipt?.request === request) {
            if (seat.receipt.hash !== digest || seat.receipt.order !== order) return { error: 'TURN' };
            return read(seat, request, time);
          }
          if (seat.seen.length >= 256 || seat.ended) return expired;
          if (seat.receipt && read(seat, seat.receipt.request, time).state === 'pending') return { error: 'BUSY' };
          if (order !== seat.order + 1 || seat.seen.includes(request)) return { error: 'TURN' };
          seat.noTeasing = preference(text, seat.noTeasing);
          input = { text, turns: seat.turns, noTeasing: seat.noTeasing };
          fixed = preflight(input);
        }
      }

      const config = release((await tx.get(control)).data(), time);
      if (!config && !fixed) {
        if (action === 'clear') tx.delete(room);
        return action === 'status' ? status(null) : paused;
      }
      const ledger = config && db.doc('shinoBudgets/' + config.period);
      const [userSnap, budgetSnap] = ledger ? await tx.getAll(limit, ledger) : [await tx.get(limit)];
      // Safety and help notices remain available without a grant or remaining turns.
      if (fixed) {
        const quota = quotaAt(userSnap.data(), budgetSnap?.data(), time);
        seat.seen.push(request);
        seat.receipt = { request, order, hash: digest };
        seat.expiresAt = expiry(seat.since, time);
        const result = record(seat, fixed, text, status(quota, !!config));
        tx.set(room, seat);
        return result;
      }
      const limits = limitsAt(userSnap.data(), budgetSnap.data(), config, time);
      if (action === 'status') return status(limits);
      if (action === 'open' || action === 'clear') {
        if (action === 'clear' && seat.ended) return expired;
        if (action === 'open' && current(seat, time) && !seat.ended && !data.replace)
          return { error: 'OCCUPIED' };
        const next = openSeat(time, action === 'clear' ? seat : undefined);
        tx.set(room, next);
        return { ...status(limits), id: next.id, noTeasing: next.noTeasing };
      }

      const ticket = randomUUID();
      const error = reserve(limits, config, ticket, time);
      if (error) {
        if (seat.noTeasing) tx.update(room, { noTeasing: true });
        if (error === 'DAY_LIMIT') return { error, ...status(limits) };
        return { error };
      }
      seat.seen.push(request);
      seat.expiresAt = expiry(seat.since, time);
      seat.receipt = { request, order, hash: digest, ticket, until: time + leaseMs };
      tx.set(room, seat);
      tx.set(limit, limits.user);
      tx.set(ledger, limits.budget);
      return {
        ticket, ledger, period: config.period, day: jstDay(time), input,
        warning: limits.warning, allowance: status(limits),
      };
    });
  }

  async function complete(refs, job, actual, answer, error) {
    return db.runTransaction(async tx => {
      const [roomSnap, limitSnap, budgetSnap, configSnap] =
        await tx.getAll(refs.room, refs.limit, job.ledger, control);
      const time = now();
      const budget = budgetSnap.data();
      const user = limitSnap.data();
      const seat = roomSnap.data();
      const held = settle(budget, job.ticket, job.day, actual);
      if (held) tx.set(job.ledger, budget);
      if (user?.lease?.ticket === job.ticket) {
        delete user.lease;
        tx.set(refs.limit, user);
      }
      // Paying for an accepted request must never recreate a closed or cleared seat.
      if (!current(seat, time) || seat.receipt?.ticket !== job.ticket) return expired;
      const code = !held || seat.receipt.until <= time ? 'OPENAI_TIMEOUT'
        : release(configSnap.data(), time)?.period !== job.period ? 'PAUSED' : error;
      if (code) {
        seat.receipt.error = code;
        tx.set(refs.room, seat);
        return { error: code };
      }
      const result = record(seat, answer, job.input.text, job.allowance);
      tx.set(refs.room, seat);
      return result;
    });
  }

  async function handle(uid, data) {
    if (typeof uid !== 'string' || !uid || uid.length > 128 || !valid(data, true)) return { error: 'INPUT' };
    const owner = hash(uid);
    const refs = { room: db.doc('shinoRooms/' + owner), limit: db.doc('shinoLimits/' + owner) };
    const job = await begin(data, refs);
    if (!job.ticket) return job;
    if (job.warning) warn(job.warning);
    let actual = 0;
    const signal = AbortSignal.timeout(defaults.timeoutMs);
    async function send(path, body, deadline) {
      if (path !== 'responses') return transport(path, body, deadline);
      const [config, room] = await db.getAll(control, refs.room);
      const seat = room.data();
      if (release(config.data(), now())?.period !== job.period ||
          !current(seat, now()) || seat.receipt?.ticket !== job.ticket) throw Error('CLOSED');
      const request = fitRequest(body);
      deadline.throwIfAborted();
      // A lost response or a crash leaves the reservation in place.
      actual = reservation;
      const raw = await transport(path, request, deadline);
      actual = usageMicros(raw?.usage);
      return raw;
    }
    let answer, error;
    try {
      answer = await respond(job.input, send, signal);
      signal.throwIfAborted();
    } catch (e) {
      error = signal.aborted || e?.name === 'TimeoutError' || e?.message === 'OPENAI_TIMEOUT'
        ? 'OPENAI_TIMEOUT' : 'SERVICE';
    }
    return complete(refs, job, actual, answer, error);
  }
  return { handle };
}

// No dependency on database TTL settings. Use updateTime to protect seats that were
// refreshed after the query, and delete the document containing the entire context.
export async function expireSharedRooms(db, now = Date.now()) {
  const cutoff = new Date(now);
  for (const collection of ['shinoRooms', 'shinoLimits', 'shinoBudgets']) {
    const snapshot = await db.collection(collection).where('expiresAt', '<=', cutoff).limit(400).get();
    for (let i = 0; i < snapshot.size; i += 25) {
      await Promise.all(snapshot.docs.slice(i, i + 25).map(async doc => {
        try { await doc.ref.delete({ lastUpdateTime: doc.updateTime }); }
        catch (e) { if (![5, 9].includes(e.code)) throw e; }
      }));
    }
  }
}
