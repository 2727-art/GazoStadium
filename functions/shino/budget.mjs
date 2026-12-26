import { counter, defaults, jstDay, refresh } from './service.mjs';

const dayMs = 86_400_000;
const maxInput = 26_000;
const maxOutput = 1_200;
export const reservation = maxInput * 2.5 + maxOutput * 15;
export const leaseMs = 35_000; // An abandoned reservation expires as a lease, never as a refund.

// Explicit period only. A new period requires an operator to check the grant and select a fresh ID.
export function release(data, now) {
  const start = data?.startsAt?.toMillis?.();
  const end = data?.endsAt?.toMillis?.();
  if (data?.enabled !== true || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
      !(start <= now && now < end) || end - start > 32 * dayMs ||
      typeof data.period !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(data.period) ||
      !Number.isSafeInteger(data.budgetMicros) || data.budgetMicros <= 0 || data.budgetMicros > 150_000_000)
    return null;
  return { start, end, period: data.period, cap: data.budgetMicros };
}

// GPT-5.4 standard USD per million tokens. Keep the full reservation if billing data is missing.
export function usageMicros(usage) {
  const tokens = usage?.input_tokens;
  const output = usage?.output_tokens;
  const cached = usage?.input_tokens_details?.cached_tokens ?? 0;
  if (![tokens, output, cached].every(t => Number.isSafeInteger(t) && t >= 0) || cached > tokens || !tokens)
    return reservation;
  return Math.ceil((tokens - cached) * 2.5 + cached * 0.25 + output * 15);
}

// Only drop complete pairs, never instructions, input, the schema or a boundary preference.
// Budget by bytes without assuming a favorable token ratio. Leave 2K tokens for model framing.
export function fitRequest(body) {
  if (body.model !== 'gpt-5.4-2026-03-05' || body.max_output_tokens !== maxOutput) throw Error('SERVICE');
  const trimmed = { ...body, input: [...body.input] };
  while (Buffer.byteLength(JSON.stringify(trimmed), 'utf8') > maxInput - 2000) {
    const first = trimmed.input[0]?.role === 'developer' ? 1 : 0;
    if (trimmed.input.length - first < 3) throw Error('INPUT');
    trimmed.input.splice(first, 2);
  }
  return trimmed;
}

export function limitsAt(userData, budgetData, config, now) {
  const user = userData ?? counter();
  const budget = budgetData ?? {
    ...counter(), spent: 0, daily: 0, active: [], warning: 0, start: config.start, end: config.end,
  };
  if (budget.day !== jstDay(now)) budget.daily = 0;
  refresh(user, now);
  refresh(budget, now);
  budget.active = budget.active.filter(lease => lease.until > now);
  const days = jstDay(config.end - 1) - jstDay(now) + 1;
  const allowance = Math.floor((config.cap - budget.spent + budget.daily) / days);
  // A period ID cannot be reused to silently extend a grant.
  const stopped = budget.start !== config.start || budget.end !== config.end || budget.blocked;
  const available = !stopped && budget.daily + reservation <= allowance &&
    budget.spent + reservation <= config.cap;
  const left = Math.max(0, Math.min(defaults.day - user.count, defaults.sharedDay - budget.count));
  return { user, budget, left, available };
}

export function reserve(limits, config, ticket, now) {
  const { user, budget, left, available } = limits;
  if (!left) return 'DAY_LIMIT';
  if (!available) return 'BUDGET';
  if (user.lease?.until > now || budget.active.length >= defaults.parallel) return 'BUSY';
  if (user.times.length >= defaults.minute || budget.times.length >= defaults.sharedMinute) return 'WAIT';
  for (const c of [user, budget]) {
    c.count++;
    c.times.push(now);
  }
  user.expiresAt = new Date(now + 36 * 3600_000);
  user.lease = { ticket, until: now + leaseMs };
  budget.active.push(user.lease);
  budget.spent += reservation;
  budget.daily += reservation;
  budget.expiresAt = new Date(config.end + 90 * dayMs);
  limits.left--;
  const rate = 100 * budget.spent / config.cap;
  const level = rate >= 90 ? 90 : rate >= 70 ? 70 : 0;
  if (level > budget.warning) {
    budget.warning = level;
    limits.warning = level;
  }
  return null;
}

export function settle(budget, ticket, day, actual) {
  if (!budget?.active.some(lease => lease.ticket === ticket)) return false;
  budget.active = budget.active.filter(lease => lease.ticket !== ticket);
  budget.spent += actual - reservation;
  if (budget.day === day) budget.daily += actual - reservation;
  if (actual > reservation) budget.blocked = true;
  return true;
}
