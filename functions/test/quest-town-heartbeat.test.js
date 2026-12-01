"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");

async function fixture() {
  const {createQuestHeartbeat} = await import("../../quest/town-heartbeat.mjs");
  const timers = new Map(), writes = [], errors = [];
  let time = 0, nextId = 0;
  const visibility = new EventTarget();
  visibility.visibilityState = "visible";
  const heartbeat = createQuestHeartbeat({
    now: () => time,
    setTimer(run, delay) {
      const id = ++nextId;
      timers.set(id, {run, at: time + delay});
      return id;
    },
    clearTimer: id => timers.delete(id),
    visibility,
  });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  async function advance(ms) {
    const end = time + ms;
    for (;;) {
      const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      timers.delete(next[0]);
      time = next[1].at;
      next[1].run();
      await settle();
    }
    time = end;
  }
  function register(kind, {id = kind, uid = "owner", send} = {}) {
    return heartbeat.register(kind, {
      uid,
      changes: at => ({[id]: at}),
      async write(patch) {
        writes.push({id, patch});
        await send?.(patch);
      },
      onError: error => errors.push({id, error}),
    });
  }
  return {advance, settle, register, writes, errors, timers, visibility};
}

test("one idle town hour refreshes both leases in 163 writes, and attendance alone in 144", async () => {
  const {advance, register, writes, timers} = await fixture();
  const leaveAttendance = register("attendance"), leaveTown = register("town");
  assert.equal(timers.size, 1);
  await advance(3600000);
  assert.equal(writes.length, 163);
  for (const [i, {id, patch}] of writes.entries()) {
    const at = (i + 1) * 22000;
    assert.equal(id, "town");
    assert.deepEqual(patch, {town: at, attendance: at});
  }
  leaveTown();
  writes.length = 0;
  await advance(3600000);
  assert.equal(writes.length, 144);
  assert.ok(writes.every(({id, patch}) => id === "attendance" && Object.keys(patch).length === 1));
  leaveAttendance();
  assert.equal(timers.size, 0);
});

test("rapid visibility changes share a single fresh renewal and different accounts renew independently", async () => {
  const {advance, register, writes, settle, visibility} = await fixture();
  register("town");
  register("attendance");
  await advance(12000);
  visibility.visibilityState = "hidden";
  visibility.dispatchEvent(new Event("visibilitychange"));
  assert.equal(writes.length, 0);
  visibility.visibilityState = "visible";
  visibility.dispatchEvent(new Event("visibilitychange"));
  await settle();
  visibility.dispatchEvent(new Event("visibilitychange"));
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].patch, {town: 12000, attendance: 12000});
  register("attendance", {uid: "other", id: "otherAttendance"});
  await advance(25000);
  assert.deepEqual(writes.slice(1), [
    {id: "town", patch: {town: 34000}},
    {id: "otherAttendance", patch: {otherAttendance: 37000}},
  ]);
});

test("permission denial retries live leases individually and reports only the rejected lease", async () => {
  const {advance, register, writes, errors} = await fixture();
  const denied = Object.assign(new Error("expired seat"), {code: "PERMISSION_DENIED"});
  register("town", {send() {throw denied;}});
  register("attendance");
  await advance(22000);
  assert.deepEqual(writes.map(({patch}) => Object.keys(patch)), [["town", "attendance"], ["town"], ["attendance"]]);
  assert.deepEqual(errors, [{id: "town", error: denied}]);
});

test("a late rejection cannot renew or fail a replaced session", async () => {
  const {advance, register, settle, writes, errors} = await fixture();
  let reject;
  const pending = new Promise((resolve, rejectWrite) => {reject = rejectWrite;});
  const oldTown = register("town", {id: "oldTown", send: () => pending});
  const oldAttendance = register("attendance", {id: "oldAttendance"});
  await advance(22000);
  assert.equal(writes.length, 1);
  register("town", {id: "newTown"});
  register("attendance", {id: "newAttendance"});
  oldTown();
  oldAttendance();
  reject(Object.assign(new Error("old connection"), {code: "PERMISSION_DENIED"}));
  await settle();
  assert.deepEqual(errors, []);
  assert.equal(writes.length, 1);
  await advance(22000);
  assert.deepEqual(writes.at(-1), {id: "newTown", patch: {newTown: 44000, newAttendance: 44000}});
});
