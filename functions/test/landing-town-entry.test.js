"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.resolve(__dirname, "../..");
const source = fs.readFileSync(path.join(root, "landing-presence.mjs"), "utf8")
  .replace(/^import .*;\r?$/gm, "").replace("export function", "function");

async function snapshot({ waiting, playing = 0, hostname = "hariaistadium.com" }) {
  const reads = [], window = new EventTarget(), navigator = { onLine: true };
  const link = { hidden: true, search: "" };
  const document = { getElementById: id => id === "soloTownLink" ? link : null };
  const location = { hostname, search: "?firebaseEmulators=1&ref=private" };
  const get = async key => {
    reads.push(key);
    if (key === ".info/serverTimeOffset") return { val: () => 0 };
    if (waiting === undefined) throw new Error("snapshot unavailable");
    return { val: () => ({ solo: { waiting, playing }, strategy: { waiting: 2, playing: 0 } }) };
  };
  vm.runInNewContext(source, {
    window, document, location, navigator, database: {}, get, ref: (_, key) => key,
    summarizeBattlePresence: (data, { mode }) => data[mode], syncWaitingPreferenceBreakdowns() {},
    setTimeout, clearTimeout, URLSearchParams, CustomEvent,
  });
  assert.equal(link.hidden, true);
  await window.HariaiLobby.load();
  return { window, navigator, link, reads };
}

test("the town entry appears on a confirmed zero even while others play, and survives a landing rerender without a read", async () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(html, /id="soloTownLink"[^>]+href="\.\/quest\/" hidden>街で遊びながら相手を探す<\/a>/);
  const { window, navigator, link, reads } = await snapshot({ waiting: 0, playing: 2 });
  assert.equal(link.hidden, false);
  assert.equal(link.search, "");
  link.hidden = true; // The fresh landing markup always starts hidden.
  window.dispatchEvent(new Event("hariai-landing-rendered"));
  assert.equal(link.hidden, false);
  navigator.onLine = false;
  window.dispatchEvent(new Event("offline"));
  assert.equal(link.hidden, true);
  assert.deepEqual(reads, [".info/serverTimeOffset", "online/publicPresence"]);
});

test("waiting players and unknown or failed counts keep the link hidden; localhost keeps only the emulator flag", async () => {
  for (const waiting of [1, null, undefined]) assert.equal((await snapshot({ waiting })).link.hidden, true);
  const { link } = await snapshot({ waiting: 0, hostname: "127.0.0.1" });
  assert.equal(link.hidden, false);
  assert.equal(link.search, "?firebaseEmulators=1");
});
