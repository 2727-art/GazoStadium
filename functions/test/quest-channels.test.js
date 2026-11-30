"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {allocateSeat, createQuestChannels, CHANNEL_CAPACITY} = require("../quest-channels");

test("admission packs the fullest non-full channel, counts a player once across tabs and reclaims expired seats", () => {
  let seats;
  const admit = (uid, sid = uid, preferred, at = 1) => {
    seats = allocateSeat(seats, {uid, sid, preferred, sequence: 1, at});
    return Number(Object.keys(seats).find(room => seats[room][uid]?.[sid]).slice(2));
  };
  for (let i = 0; i < CHANNEL_CAPACITY; i++) assert.equal(admit("p" + i), 1);
  assert.equal(admit("p0", "another-tab", 2), 1);
  assert.equal(admit("p10"), 2);
  assert.equal(admit("p11", "p11", 1), 2);
  delete seats.ch1.p9;
  assert.equal(admit("p12"), 1);
  assert.equal(admit("returnee", "new", 2), 2);
  assert.equal(admit("p99", "new", null, 90001), 1);
  assert.deepEqual(Object.keys(seats), ["ch1"]);
  assert.deepEqual(Object.keys(seats.ch1), ["p99"]);
});

test("releases and simultaneous admissions enforce channel isolation in Realtime Database", {
  skip: process.env.RUN_QUEST_CHANNEL_EMULATOR !== "1", timeout: 90000,
}, async () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const {randomBytes} = require("node:crypto");
  const {initializeTestEnvironment, assertFails, assertSucceeds} = require("@firebase/rules-unit-testing");
  const host = process.env.FIREBASE_DATABASE_EMULATOR_HOST || "127.0.0.1:9100";
  assert.match(host, /^127\.0\.0\.1:\d+$/);
  const options = {projectId: "demo-quest-channel-" + randomBytes(4).toString("hex"),
    database: {host: "127.0.0.1", port: Number(host.split(":")[1]),
      rules: fs.readFileSync(path.join(__dirname, "../../database.rules.json"), "utf8")}};
  const env = await initializeTestEnvironment(options);
  try {
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.database();
      const service = createQuestChannels({realtime: db});
      const users = Array.from({length: 21}, (_, i) => "user" + i);
      const arrivals = await Promise.all(users.map(async uid => {
        let arrival;
        await env.withSecurityRulesDisabled(async connection => {
          arrival = await createQuestChannels({realtime: connection.database()}).assign(uid, uid);
        });
        return arrival;
      }));
      const sizes = new Map();
      for (const {channel} of arrivals) sizes.set(channel, (sizes.get(channel) || 0) + 1);
      assert.deepEqual([...sizes.values()].sort((a, b) => a - b), [1, 10, 10]);
      const inRoom = n => users.filter((_, i) => arrivals[i].channel === n);
      const [first, second] = inRoom(1), [distant] = inRoom(2);
      assert.equal((await service.assign(first, "second-tab", true)).channel, 1);
      assert.equal((await service.occupants(1)).size, 10);
      await service.release(first, first, 1);
      assert.deepEqual([...(await service.occupants(1)).get(first)], ["second-tab"]);
      await service.releaseForDungeon(first, 1);
      assert.equal(await service.isMember(first, "second-tab", 1), false);
      assert.equal((await service.assign("late", "late")).channel, 1);
      assert.equal((await service.assign(first, "return", true, 2)).channel, 3);
      assert.equal(await service.releaseForDungeon(first, 1), null);
      assert.equal(await service.touch(first, "return", 3), true);
      await service.release(first, "return", 3, 2);
      await service.release("late", "late", 1);
      // A genuine return keeps Ch.3 even though the automatic choice would be Ch.1.
      assert.equal((await service.assign(first, "home", true, 3)).channel, 3);
      assert.equal((await service.assign("newcomer", "newcomer", 3)).channel, 1);
      const now = Date.now();
      const sessions = db.ref("questTown/sessions");
      const presence = {name: "旅人", x: 4, y: 4, facing: "down", shield: "wood", at: now};
      const viewers = {[first]: {sid: "home", until: now+60000, pair: "pair"},
        [distant]: {sid: distant, until: now+60000, pair: "pair"},
        newcomer: {sid: "newcomer", until: now+60000, pair: "pair"}};
      await sessions.update({
        [second]: {uid: second, channel: 1, viewers, presence, stamp: {id:"sample"}},
        [distant]: {uid: distant, channel: 2, presence},
        home: {uid: first, channel: 3, presence},
        newcomer: {uid: "newcomer", channel: 1, presence},
      });
      const local = env.authenticatedContext("newcomer").database();
      const other = env.authenticatedContext(distant).database();
      const anonymous = env.unauthenticatedContext().database();
      const liveUntil = "questTown/channelSeats/ch1/newcomer/newcomer/until";
      const posePath = "questTown/sessions/" + second + "/presence";
      const grantPath = "questTown/sessions/" + second + "/viewers/newcomer";
      await assertSucceeds(local.ref("questTown").update({
        "channelSeats/ch1/newcomer/newcomer/until": Date.now()+90000,
        "sessions/newcomer/presence/at": Date.now(),
      }));
      await assertFails(anonymous.ref(liveUntil).set(Date.now()+90000));
      await assertFails(other.ref(liveUntil).set(Date.now()+90000));
      await assertFails(local.ref("questTown/channelSeats/ch5/newcomer/newcomer/until").set(Date.now()+90000));
      await assertFails(local.ref(grantPath).update({sessionBound:true}));
      await db.ref(grantPath).update({until:now-100,sessionBound:true});
      await assertSucceeds(local.ref(posePath).once("value"));
      await db.ref("online/contactGates/pair/blocked").set(true);
      await assertFails(local.ref(posePath).once("value"));
      await assertFails(local.ref("questTown/sessions/" + second + "/stamp").once("value"));
      await db.ref("online/contactGates/pair").remove();
      await db.ref(liveUntil).set(Date.now()-100);
      await assertFails(local.ref(liveUntil).set(Date.now()+90000));
      await assertFails(local.ref(posePath).once("value"));
      await db.ref(liveUntil).set(Date.now()+90000);
      await assertSucceeds(local.ref("questTown/sessions/" + second + "/presence").get());
      await assertSucceeds(local.ref("questTown/sessions/" + second + "/stamp").get());
      await assertFails(other.ref("questTown/sessions/" + second + "/presence").once("value"));
      await assertFails(other.ref("questTown/sessions/" + second + "/stamp").once("value"));
      await assertFails(other.ref("questTown/channelSeats/ch1/newcomer/newcomer").remove());
      await assertFails(local.ref("questTown/channelSeats/ch1/newcomer/newcomer/until").set(now + 3600000));
      await assertSucceeds(local.ref("questTown/channelSeats/ch1/newcomer/newcomer").remove());
      await assertFails(local.ref("questTown/sessions/newcomer/presence/x").set(2));
      await assertFails(local.ref("questTown/sessions/" + second + "/presence").once("value"));
    });
  } finally {
    await env.cleanup();
  }
});
