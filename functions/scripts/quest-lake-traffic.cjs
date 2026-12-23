"use strict";

// node functions/scripts/quest-lake-traffic.cjs [--baseline-only] [--json]
// Offline comparison of actual shop actions. No Firebase app or emulator.
// UTF-8 callable envelopes, gzipped separately per message. SDK retries,
// transport headers, Auth, App Check and periodic lakeStatus are out of scope.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { mock } = require("node:test");
const { gzipSync } = require("node:zlib");
const { FieldValue, Timestamp } = require("firebase-admin/firestore");
const { HttpsError } = require("firebase-functions/v2/https");
const sky = require("../quest-lake-sky");

const baselineOnly = process.argv.includes("--baseline-only");
const replies = baselineOnly ? null : require("../../tools/mizukagami/shallows/lake-reply.js");
const uid = "x".repeat(28);
const inventory = "questInventories/" + uid;
const start = Date.parse("2026-06-22T04:30:00Z");
const stocks = new Set([0, 10, 50, 100, 199]);
let now = start, seed = 1, serial = 0;

// Capture deterministic rolls only in this script's instance of the service.
// Reset the stream for each client so both land exactly the same fish.
const rolls = mock.method(crypto, "randomInt", n => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor(seed * n / 4294967296);
});
const { createQuestShopService } = require("../quest-shop-service");
rolls.mock.restore();

function requestId() {
  const hex = crypto.createHash("sha256").update(String(++serial)).digest("hex");
  return [hex.slice(0, 8), hex.slice(8, 12), "4" + hex.slice(13, 16),
    "a" + hex.slice(17, 20), hex.slice(20, 32)].join("-");
}

function bytes(envelope) {
  const raw = Buffer.from(JSON.stringify(envelope));
  return { json: raw.length, gzip: gzipSync(raw).length };
}

// Just the document operations exercised here. Snapshot.get and .data are
// local reads. Every transaction.get counts, including a missing receipt.
function memoryStore() {
  const docs = new Map([
    ["wallets/" + uid, { balance: 20 }],
    ["questControls/lakeRelease", { mode: "closed", percent: 0, revision: 1, paused: false, allowlist: [] }],
    ["questControls/fishingV2", { paused: false }],
  ]);
  const counts = { reads: 0, writes: 0 };
  const stamp = Timestamp.fromMillis(start);
  function copy(value) {
    if (!value || typeof value !== "object" || value instanceof Timestamp) return value;
    if (value instanceof FieldValue) {
      assert.ok(value.isEqual(FieldValue.serverTimestamp()));
      return stamp;
    }
    if (Array.isArray(value)) return value.map(copy);
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, copy(item)]));
  }
  const firestore = {
    doc: path => ({ path, id: path.split("/").at(-1), firestore,
      collection: name => firestore.collection(path + "/" + name) }),
    collection: path => ({ doc: id => firestore.doc(path + "/" + id) }),
    runTransaction: work => work(tx),
  };
  const tx = {
    async get(ref) {
      counts.reads++;
      const value = docs.get(ref.path);
      return { ref, id: ref.id, exists: docs.has(ref.path), createTime: stamp, updateTime: stamp,
        data: () => copy(value), get: key => copy(value?.[key]) };
    },
    create(ref, value) {
      assert.ok(!docs.has(ref.path), ref.path);
      tx.set(ref, value);
    },
    set(ref, value, options) {
      counts.writes++;
      const prior = options?.mergeFields ? docs.get(ref.path) : null;
      docs.set(ref.path, { ...prior, ...copy(value) });
    },
    update(ref, patch) {
      counts.writes++;
      for (const [path, value] of Object.entries(patch)) {
        const parts = path.split("."), key = parts.pop();
        const parent = parts.reduce((doc, part) => doc[part], docs.get(ref.path));
        if (value instanceof FieldValue && value.isEqual(FieldValue.delete())) delete parent[key];
        else parent[key] = copy(value);
      }
    },
  };
  return { firestore, docs, counts };
}

async function player(compact) {
  const { firestore, docs, counts } = memoryStore();
  const { performAction } = createQuestShopService({
    firestore, HttpsError, walletRef: id => firestore.doc("wallets/" + id), readWallet: snap => snap.data(),
  });
  const client = { expectedUid: uid, bestiary: 3, gearVersion: 3, riverVersion: 2, fishingVersion: 2 };
  const state = () => performAction(uid, { action: "state", ...client, facilityView: 1 });
  await state();
  Object.assign(docs.get("questControls/lakeRelease"), { mode: "open", percent: 100 });
  await state();
  Object.assign(docs.get(inventory).fishing.lake, {
    away: true, boat: true, companion: { coatId: 4, name: "みけ", exp: 0, selectedForm: 0, auto: true },
  });
  let view = JSON.parse(JSON.stringify(await state()));
  const total = { request: 0, requestGzip: 0, response: 0, responseGzip: 0, reads: 0, writes: 0 };
  const rows = [];
  let pair;
  async function call(order, stock) {
    if (order.action === "castLake") pair = {};
    const requestOrder = compact ? replies.lakeRequest(view, order) : order;
    const data = { ...requestOrder, ...client };
    counts.reads = counts.writes = 0;
    const result = JSON.parse(JSON.stringify(await performAction(uid, data)));
    const request = bytes({ data }), response = bytes({ result });
    const metrics = { request: request.json, requestGzip: request.gzip,
      response: response.json, responseGzip: response.gzip, ...counts };
    for (const key of Object.keys(metrics)) {
      pair[key] = (pair[key] ?? 0) + metrics[key];
      total[key] += metrics[key];
    }
    if (order.action === "reelLake" && stocks.has(stock)) rows.push({ stock, ...pair });
    if (compact) assert.equal(result.replyVersion, 2, `unexpected full view at ${stock} ${order.action}`);
    if (result.replyVersion) {
      const prior = JSON.stringify(view);
      const next = replies.resolveLakeReply(view, result, order);
      assert.ok(JSON.stringify(view) === prior, "delta merge mutated its base view");
      view = next;
    } else view = result;
    assert.ok(view, `could not apply ${order.action} at ${stock}`);
    return view;
  }
  return { docs, call, rows, total };
}

async function run() {
  const full = await player(false);
  const delta = baselineOnly ? null : await player(true);
  async function compare(order, stock) {
    const before = seed;
    const expected = await full.call(order, stock);
    if (delta) {
      seed = before;
      const actual = await delta.call(order, stock);
      assert.deepEqual(actual, expected, `client view mismatch at ${stock} ${order.action}`);
    }
    return expected;
  }
  // A single visible one-star species for this four-minute weather window.
  for (let stock = 0; stock < 200; stock++) {
    const { season, time, weather } = sky.current(now);
    const startView = await compare({ kind: "boat", habitat: "白砂の浜", target: 10, season, time, weather,
      bait: 0, action: "castLake", requestId: requestId() }, stock);
    assert.equal(startView.fishing.lakeFish.length, stock);
    const cast = startView.fishing.lake.cast;
    now += 1100;
    const landed = await compare({ castId: cast.id, direction: cast.direction === "left" ? "right" : "left",
      trace: [], action: "reelLake", requestId: requestId() }, stock);
    assert.equal(landed.event.type, "lakeCatch");
    assert.equal(landed.fishing.lakeFish.length, stock + 1);
    now += 100;
  }
  if (delta) assert.deepEqual(delta.docs, full.docs, "commands must persist identical documents");
  const report = (mode, player) => [...player.rows, { stock: "all 200", ...player.total }]
    .map(row => ({ mode, ...row }));
  const rows = [...report("full", full), ...(delta ? report("delta", delta) : [])];
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify({ node: process.version, zlib: process.versions.zlib, rows }));
  } else console.table(rows);
}

mock.method(Date, "now", () => now);
run().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => mock.restoreAll());
