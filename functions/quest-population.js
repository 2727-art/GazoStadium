"use strict";

const {randomUUID} = require("node:crypto");
const LEASE_MS = 90000;

function countAdventurers(rows) {
  const people = new Map();
  for (const row of Object.values(rows || {})) {
    if (!row?.actor || (row.zone !== "town" && row.zone !== "dungeon")) continue;
    const previous = people.get(row.actor);
    // A run transition updates all tabs with the inventory sequence. A later
    // heartbeat on an older tab must not undo it.
    if (!previous || row.sequence > previous.sequence ||
        (row.sequence === previous.sequence && row.at > previous.at)) {
      people.set(row.actor, row);
    }
  }
  const totals = {town: 0, dungeon: 0};
  for (const row of people.values()) totals[row.zone]++;
  return totals;
}

function publishTotals(current, ticket, totals) {
  // Returning the current value also lets the SDK retry a cold cache miss.
  if (current?.ticket !== ticket ||
      (current.totals?.town === totals.town && current.totals?.dungeon === totals.dungeon)) return current;
  return {...current, totals};
}

async function refreshQuestPopulation(realtime) {
  const state = realtime.ref("questTown/population");
  // Claim the latest refresh before reading leases. This private child write
  // never touches subscribers to totals. An older snapshot cannot publish even
  // when the newer snapshot had identical counts and needed no publication.
  const ticket = randomUUID();
  // Use a transaction here too: a set() on a child cancels an in-flight Admin
  // SDK transaction on its parent from another concurrent invocation.
  await state.child("ticket").transaction(() => ticket);
  const snapshot = await realtime.ref("questTown/occupancy").get();
  const totals = countAdventurers(snapshot.val());
  await state.transaction(current => publishTotals(current, ticket, totals));
}

async function expireAttendance(realtime, now = Date.now()) {
  const cutoff = now - LEASE_MS;
  const leases = realtime.ref("questTown/occupancy");
  const stale = leases.orderByChild("at").endAt(cutoff).limitToFirst(100);
  let batch;
  let pages = 0;
  do {
    batch = await stale.get();
    const jobs = [];
    batch.forEach(row => {
      // A sleeping tab can renew before cleanup, or register a new lease after
      // removal. Only an actual deletion changes membership and triggers a count.
      jobs.push(row.ref.transaction(current =>
        current && (!Number.isFinite(current.at) || current.at <= cutoff) ? null : current));
    });
    await Promise.all(jobs);
    pages++;
  } while (batch.numChildren() === 100 && pages < 5);
}

// Bootstrap existing sessions on rollout even when older tabs are sending only
// timestamps. Once established, a warm instance has no further bootstrap reads.
const initialized = new WeakSet();
async function ensureQuestPopulation(realtime) {
  if (initialized.has(realtime)) return;
  if (!(await realtime.ref("questTown/population/totals").get()).exists()) {
    await refreshQuestPopulation(realtime);
  }
  initialized.add(realtime);
}

module.exports = {countAdventurers, publishTotals, refreshQuestPopulation, expireAttendance, ensureQuestPopulation};
