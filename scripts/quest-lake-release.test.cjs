"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const vm = require("node:vm");
const { collect, validate } = require("./build-quest-lake.cjs");
const { PRIMARY_ORIGIN, LEGACY_HOSTS } = require("../functions-legacy-router/route.cjs");
const read = name => readFile(path.resolve(__dirname, "..", name), "utf8");
const release = collect();

test("Cloudflare excludes the retired market but serves every lake entry", async () => {
  const patterns = (await read(".assetsignore")).split(/\r?\n/);
  const files = await release;
  for (const name of ["market.js", "market.css"]) {
    assert.ok(files.has(name));
    assert.ok(patterns.includes(name));
    assert.ok(!patterns.includes("!" + name));
  }
  for (const name of files.keys()) {
    const basename = path.posix.basename(name);
    const excluded = patterns.lastIndexOf(basename);
    if (excluded >= 0) assert.ok(patterns.lastIndexOf("!quest/lake/" + name) > excluded, name);
  }
});

// A "scripts/**" glob alone misses Windows paths in the Firebase CLI.
test("the Functions package excludes the entire operator and trial directory", () => {
  assert.ok(require("../firebase.json").functions.ignore.includes("scripts"));
});

test("release bundles all nine views and the town pier, using the shared SDK and sky", async () => {
  const files = await release;
  const stats = await validate(files);
  for (const map of ["charcoal", "convection"]) assert.ok(files.has("ember-detail/" + map + ".png"));
  assert.doesNotMatch(files.get("market.js").toString(), /has\(['"]embers['"]\)/);
  assert.equal([...files.keys()].filter(name => name.startsWith("views/")).length, 9);
  const mixer=files.get("shallows-audio.js").toString();
  const banks=new Set([...mixer.matchAll(/(?:bed|cue):'([a-z]+\.(?:mp3|wav))'/g)].map(m=>m[1]));
  assert.equal(banks.size,17);
  for(const file of banks)assert.ok(files.has("sound/"+file),file);
  assert.ok(stats.largest <= 25 * 1024 * 1024);
  assert.equal(files.get("lake-sky.js").toString(), await read("functions/quest-lake-sky.js"));
  assert.match(files.get("lake-cloud.js").toString(), /import\('\.\.\/shop-network\.mjs\?v=/);
  assert.match(await read("quest/shop-network.mjs"), /\.\.\/firebase-functions-session\.mjs/);
  assert.match(await read("firebase-functions-session.mjs"), /\.\/assets\/firebase\/firebase-functions-[A-Z0-9]+\.js/);
  const html = files.get("index.html").toString();
  assert.ok(html.includes("lake-cloud.js?v=") && html.includes("lake.js?v="));
  assert.ok(!html.includes("demoBadge") && !html.includes("体験版"));
  assert.ok(!html.includes("radioTry") && !html.includes("radioMorning") && !html.includes("架空の順位"));
  const station = require("../tools/mizukagami/shallows/radio-clock.js");
  assert.ok(html.includes('radio-episodes.js?v=') && !html.includes('radioClip'));
  assert.deepEqual([...files.keys()].filter(name => name.startsWith("radio/")).sort(),
    station.catalogue.map(clip => "radio/" + clip + ".mp3").sort());
  assert.ok(![...files.keys()].some(name => /^radio\/(?:rank|cm|.*-(?:open|talk|letter))/.test(name)));
  assert.equal([...files.keys()].filter(name => name.endsWith(".html")).join(), "index.html");
  assert.deepEqual([...files.keys()].filter(name => /^(sdk|trial|demo|scripts|tools|tmp)\//.test(name)), []);
});

test("a missing dependency, stale cache key, demo page or trial endpoint fails the build", async () => {
  const files = await release;
  const missing = new Map(files);
  missing.delete("town/dialogs.mjs");
  await assert.rejects(validate(missing), /Missing dependency/);
  await assert.rejects(validate(new Map(files).set("lake.js", Buffer.from("changed"))), /Stale lake link/);
  await assert.rejects(validate(new Map(files).set("trial/index.html", Buffer.from("x"))), /Unexpected lake file/);
  await assert.rejects(validate(new Map(files).set("other.js", Buffer.from('fetch("/trial/start")'))), /Preview code/);
});

test("a missing adapter or denied connection exits before demo rendering or local inventory", async () => {
  const files = await release;
  const program = new vm.Script(files.get("lake.js").toString());
  for (const adapter of [undefined, { connect: async () => false }]) {
    const ctx = vm.createContext({ URLSearchParams, document: { getElementById() {} }, lakeCloud: adapter });
    ctx.window = ctx;
    await program.runInContext(ctx);
    assert.equal(ctx.lakeTest, undefined);
  }
  const ctx = vm.createContext({ window: {}, lakeCloud: {
    read: () => ({ quest: { balance: 9 } }), cat: { coatId: 4, name: "みけ" }
  } });
  vm.runInContext(files.get("quest-link.js").toString(), ctx);
  const link = ctx.window.lakeLink;
  assert.equal(link.start().balance, 9);
  assert.equal(link.coatName(), "三毛猫");
  assert.equal(link.catName(), "みけ");
  assert.equal(link.trial, false);
  assert.equal(link.reward, undefined);
  assert.equal(link.tier({ healingRank: "SSR" }).hp, 24);
});

test("the Worker redirects old entries, revalidates the lake page and passes through other assets", async () => {
  const config = JSON.parse((await read("wrangler.jsonc")).replace(/^\/\/.*$/gm, ""));
  assert.equal(config.build.command, "node scripts/prepare-legacy-hosting.cjs");
  assert.match(await read("scripts/prepare-legacy-hosting.cjs"), /build-quest-lake\.cjs/);
  const ignored = (await read(".assetsignore")).split(/\r?\n/);
  for (const name of ["functions/", "scripts/", "tools/", "tmp/", "quest/stage-harbor.cjs"]) assert.ok(ignored.includes(name));
  assert.ok(!ignored.some(name => /^(?:\/?quest\/?$|\/?quest\/lake)/.test(name)));
  const { default: worker } = await import("./legacy-worker.mjs");
  // In-memory ASSETS stub. No HTTP requests or live services.
  const env = { ASSETS: { fetch: () => new Response("body", { headers: { ETag: '"test"', "Cache-Control": "public" } }) } };
  for (const entry of ["/quest/lake", "/quest/lake/", "/quest/lake/index.html"]) {
    assert.ok(config.assets.run_worker_first.includes(entry));
    for (const legacy of LEGACY_HOSTS) {
      const redirect = await worker.fetch(new Request("https://" + legacy + entry + "?x=1"), {});
      assert.equal(redirect.status, 301);
      assert.equal(redirect.headers.get("location"), PRIMARY_ORIGIN + entry + "?x=1");
    }
    const result = await worker.fetch(new Request(PRIMARY_ORIGIN + entry), env);
    assert.equal(result.headers.get("cache-control"), "no-cache");
    assert.equal(result.headers.get("etag"), '"test"');
    assert.equal(await result.text(), "body");
  }
  for (const other of ["/", "/quest/", "/quest/lake/lake.js?v=example"]) {
    const result = await worker.fetch(new Request(PRIMARY_ORIGIN + other), env);
    assert.equal(result.headers.get("cache-control"), "public");
  }
});
