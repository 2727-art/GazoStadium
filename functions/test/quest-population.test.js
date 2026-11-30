"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const {countAdventurers, refreshQuestPopulation, ensureQuestPopulation, expireAttendance} = require("../quest-population");

test("tabs count as one adventurer in the last committed zone regardless of their heartbeat order", () => {
  assert.deepEqual(countAdventurers(null), {town: 0, dungeon: 0});
  const rows = {
    first: {actor: "one", zone: "town", sequence: 2, at: 400},
    second: {actor: "one", zone: "dungeon", sequence: 3, at: 200},
    other: {actor: "two", zone: "town", sequence: 0, at: 100},
  };
  assert.deepEqual(countAdventurers(rows), {town: 1, dungeon: 1});
});

test("server counts bootstrap existing leases, ignore delayed events, and remove only expired tabs",
  {skip: process.env.RUN_QUEST_CHANNELS_EMULATOR !== "1", timeout: 45000}, async t => {
    const {initializeApp, deleteApp} = require("firebase-admin/app");
    const {getDatabase} = require("firebase-admin/database");
    const host = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
    assert.match(host || "", /^127\.0\.0\.1:\d+$/, "only run against a loopback emulator");
    const project = "demo-pop-" + randomUUID().slice(0, 8);
    const endpoint = "http://" + host, namespace = "?ns=" + project + "-default-rtdb";
    const headers = {Authorization: "Bearer owner", "Content-Type": "application/json"};
    const rules = await fetch(endpoint + "/.settings/rules.json" + namespace, {
      method: "PUT", headers, body: JSON.stringify(require("../../database.rules.json")),
    });
    assert.equal(rules.ok, true, await rules.text());
    const readPublished = async () => (await fetch(endpoint + "/questTown/population/totals.json" + namespace, {headers})).json();
    const options = {projectId: project, databaseURL: "https://" + project + "-default-rtdb.firebaseio.com"};
    const apps = ["a", "b", "observer"].map(name => initializeApp(options, project + name));
    const [db, second, observer] = apps.map(app => getDatabase(app));
    const leases = db.ref("questTown/occupancy"), totals = observer.ref("questTown/population/totals");
    t.after(async () => {
      await db.ref("questTown").remove();
      await Promise.all(apps.map(app => deleteApp(app)));
    });
    const now = Date.now();
    const first = {actor: "one", zone: "town", sequence: 0, at: now};
    await leases.set({a: first, b: first});
    await ensureQuestPopulation(db);
    assert.deepEqual((await totals.get()).val(), {town: 1, dungeon: 0});
    const {createMockUserToken} = require("@firebase/util");
    const auth = "&auth=" + encodeURIComponent(createMockUserToken({sub: "traveler"}, project));
    const publicURL = endpoint + "/questTown/population/totals.json" + namespace;
    const privateURL = endpoint + "/questTown/population/ticket.json" + namespace;
    const fakeWrite = {method: "PUT", headers: {"Content-Type": "application/json"}, body: "0"};
    assert.deepEqual(await (await fetch(publicURL + auth)).json(), {town: 1, dungeon: 0});
    for (const response of await Promise.all([
      fetch(publicURL), fetch(privateURL + auth), fetch(privateURL + auth, fakeWrite), fetch(publicURL + auth, fakeWrite),
    ])) assert.equal(response.status, 401);
    const notices = [];
    const onChange = snap => notices.push(snap.val());
    totals.on("value", onChange);
    t.after(() => totals.off("value", onChange));
    await leases.child("a").update({zone: "dungeon", sequence: 1});

    // Hold an actual emulator snapshot of the dungeon state until after a newer
    // event has finished. The newer counts match the already published 1/0.
    let signalSnapshot, resume;
    const captured = new Promise(resolve => {signalSnapshot = resolve;});
    const paused = new Promise(resolve => {resume = resolve;});
    const delayed = {ref(path) {
      const ref = db.ref(path);
      if (path !== "questTown/occupancy") return ref;
      return {async get() { const snapshot = await ref.get(); signalSnapshot(); await paused; return snapshot; }};
    }};
    const older = refreshQuestPopulation(delayed);
    await captured;
    try {
      await leases.child("a").update({zone: "town", sequence: 2});
      await refreshQuestPopulation(second);
    } finally {
      resume();
      await older;
    }
    assert.deepEqual((await totals.get()).val(), {town: 1, dungeon: 0});
    assert.deepEqual(notices, [{town: 1, dungeon: 0}]);
    await leases.update({a: null, c: {...first, actor: "two", zone: "dungeon", sequence: 3}});
    await Promise.all(Array.from({length: 12}, (_, i) => refreshQuestPopulation(i % 2 ? db : second)));
    // An observer with an existing listener can still have the old local
    // snapshot on the event loop that acknowledged the writers' transactions.
    assert.deepEqual(await readPublished(), {town: 1, dungeon: 1});
    // A stale second tab does not evict someone whose other tab still renews.
    await leases.update({expired: {...first, at: now - 92000}, incomplete: {actor: "legacy", zone: "town"}});
    await leases.child("c/at").set(now - 91000);
    await expireAttendance(db, now);
    assert.deepEqual(Object.keys((await leases.get()).val()), ["b"]);
    await refreshQuestPopulation(db);
    assert.deepEqual(await readPublished(), {town: 1, dungeon: 0});
    await leases.remove();
    await refreshQuestPopulation(db);
    assert.deepEqual(await readPublished(), {town: 0, dungeon: 0});
  });
