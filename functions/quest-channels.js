"use strict";

const CHANNEL_CAPACITY = 10;
const SEAT_LIFETIME_MS = 90000;
const validChannel = value => Number.isSafeInteger(value) && value > 0;
const active = (seat, at) => Number.isFinite(seat?.until) && seat.until > at;

// Transactions on the seat directory serialize admission. Only the compact
// leases live here; renewal touches one leaf and movement stays in sessions.
function allocateSeat(directory, {uid, sid, preferred, sequence, at}) {
  const rooms = new Map();
  let existing, fullest, highestCount = 0;
  for (const [key, members] of Object.entries(directory || {})) {
    const number = Number(key.slice(2));
    if (!validChannel(number) || key !== "ch" + number) continue;
    const room = new Map();
    for (const [actor, sessions] of Object.entries(members || {})) {
      const live = Object.entries(sessions || {}).filter(([, seat]) => active(seat, at));
      if (live.length) room.set(actor, Object.fromEntries(live));
    }
    if (!room.size) continue;
    rooms.set(number, room);
    if (room.has(uid)) existing = number;
    if (room.size < CHANNEL_CAPACITY &&
        (room.size > highestCount || (room.size === highestCount && number < fullest))) {
      fullest = number;
      highestCount = room.size;
    }
  }
  let channel = existing;
  if (!channel && validChannel(preferred) && (rooms.get(preferred)?.size || 0) < CHANNEL_CAPACITY) {
    channel = preferred;
  }
  if (!channel) channel = fullest;
  if (!channel) {
    channel = 1;
    while (rooms.has(channel)) channel++;
  }
  const room = rooms.get(channel) || new Map();
  const sessions = room.get(uid) || {};
  const prior = sessions[sid];
  if (!prior || sequence >= prior.sequence) {
    sessions[sid] = {until: at + SEAT_LIFETIME_MS, sequence};
  }
  room.set(uid, sessions);
  rooms.set(channel, room);
  return Object.fromEntries(Array.from(rooms, ([id, seats]) => ["ch" + id, Object.fromEntries(seats)]));
}

function createQuestChannels({realtime, now = Date.now}) {
  const town = realtime.ref("questTown");
  const directory = town.child("channelSeats");
  const seatRef = (uid, sid, channel) => directory.child("ch" + channel).child(uid).child(sid);

  async function assign(uid, sid, preferredChannel, sequence = 0) {
    const history = town.child("lastChannels").child(uid);
    let preferred = null;
    if (preferredChannel === true || validChannel(preferredChannel)) {
      const last = (await history.get()).val()?.channel;
      if (preferredChannel === true || last === preferredChannel) preferred = last;
    }
    const result = await directory.transaction(state =>
      allocateSeat(state, {uid, sid, preferred, sequence, at: now()}));
    const state = result.snapshot.val();
    const key = Object.keys(state).find(key => state[key][uid]?.[sid]);
    const channel = Number(key.slice(2));
    // Keep the most recent channel for a genuine return from a duel or dungeon.
    const at = state[key][uid][sid].until - SEAT_LIFETIME_MS;
    await history.transaction(old => old?.sequence > sequence || (old?.sequence === sequence && old.at > at)
      ? old : {channel, sequence, at});
    return {channel, channelCount: Object.keys(state[key]).length};
  }

  async function occupants(channel) {
    const members = new Map();
    if (!validChannel(channel)) return members;
    const state = (await directory.child("ch" + channel).get()).val();
    const at = now();
    for (const [uid, sessions] of Object.entries(state || {})) {
      const ids = Object.keys(sessions).filter(sid => active(sessions[sid], at));
      if (ids.length) members.set(uid, new Set(ids));
    }
    return members;
  }

  async function isMember(uid, sid, channel) {
    return validChannel(channel) && active((await seatRef(uid, sid, channel).get()).val(), now());
  }

  async function touch(uid, sid, channel) {
    if (!validChannel(channel)) return false;
    const result = await seatRef(uid, sid, channel).transaction(seat => {
      const at = now();
      return active(seat, at) ? {...seat, until: at + SEAT_LIFETIME_MS} : seat;
    });
    return active(result.snapshot.val(), now());
  }

  async function release(uid, sid, channel, expectedSequence) {
    if (!validChannel(channel)) return false;
    const ref = seatRef(uid, sid, channel);
    let removed = false;
    await ref.transaction(seat => {
      removed = Boolean(seat && (expectedSequence === undefined || seat.sequence === expectedSequence));
      return removed ? null : seat;
    });
    return removed;
  }

  async function releaseForDungeon(uid, sequence) {
    const channel = (await town.child("lastChannels").child(uid).get()).val()?.channel;
    if (!validChannel(channel)) return null;
    let removed = false;
    await directory.child("ch" + channel).child(uid).transaction(sessions => {
      const entries = Object.entries(sessions || {});
      const keep = entries.filter(([, seat]) => seat.sequence >= sequence);
      removed = keep.length < entries.length;
      if (!removed) return sessions;
      return keep.length ? Object.fromEntries(keep) : null;
    });
    return removed ? channel : null;
  }

  return {assign, occupants, isMember, touch, release, releaseForDungeon};
}

module.exports = {createQuestChannels, allocateSeat, CHANNEL_CAPACITY};
