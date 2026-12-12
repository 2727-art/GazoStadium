"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {getRiverEvent, isGoldenWater} = require("../quest-engine/river-event.mjs");
const core = require("../quest-engine/game-core.mjs");

const minute = 60_000, day = 1440 * minute;
const midnight = Date.parse("2026-12-01T00:00:00+09:00");
const windows = [[6,10], [12,16], [18,23]];

function eventsForDay(start) {
  const events = new Map();
  for (let now = start; now < start + day; now += minute) {
    const event = getRiverEvent(now);
    if (event) events.set(event.startsAt, event);
  }
  return [...events.values()];
}

test("the stadium, quest and packaged Functions use the same river schedule", () => {
  const source = relative => fs.readFileSync(path.join(__dirname, relative), "utf8").replaceAll("\r\n","\n");
  assert.equal(source("../../quest/river-event.mjs"), source("../quest-engine/river-event.mjs"));
});

test("each JST day has three twenty-minute visits, each with one accessible water tile", () => {
  const waterTiles = new Map(), starts = new Set();
  for (let offset = 0; offset < 60; offset++) {
    const start = midnight + offset * day;
    const events = eventsForDay(start);
    assert.equal(events.length, 3);
    events.forEach(({startsAt, endsAt, water}, i) => {
      const [open,close] = windows[i];
      assert.ok(startsAt >= start + open * 60 * minute && endsAt <= start + close * 60 * minute);
      assert.equal(endsAt - startsAt, 20 * minute);
      assert.equal(getRiverEvent(startsAt - 1), null);
      assert.equal(getRiverEvent(endsAt), null);
      assert.deepEqual(getRiverEvent(startsAt), getRiverEvent(endsAt - 1));
      assert.equal(isGoldenWater(water, startsAt), true);
      assert.equal(isGoldenWater({x:water.x+1,y:water.y}, startsAt), false);
      assert.equal(isGoldenWater(null, startsAt), false);
      assert.equal(isGoldenWater(water, endsAt), false);
      starts.add(startsAt - start);
      waterTiles.set(water.x + "," + water.y, water);
    });
  }
  assert.ok(starts.size > 3);
  assert.ok(waterTiles.size > 1);
  for (const water of waterTiles.values()) {
    const town = core.createGame();
    assert.ok(core.walkTo(town, water.x, water.y));
    while (town.path.length) core.tickPath(town);
    assert.deepEqual(core.getFishingWater(town.player), water, "tap routes to an exact cast on " + JSON.stringify(water));
  }
});

test("the quest tile gains a countdown during the event and restores its ordinary description", async () => {
  const {updateQuestRiverNotice} = await import("../../landing-hero.mjs");
  const normal = "街で対戦を申し込み、洞窟や釣りへ", label = {textContent:normal};
  const tile = {dataset:{}, querySelector:() => label};
  const root = {querySelector:() => tile};
  const {startsAt,endsAt} = eventsForDay(midnight)[0];
  updateQuestRiverNotice(root, startsAt - 1);
  assert.equal(label.textContent, normal);
  updateQuestRiverNotice(root, startsAt);
  assert.match(label.textContent, /金色.*あと20分/);
  updateQuestRiverNotice(root, endsAt - 1);
  assert.match(label.textContent, /あと1分/);
  updateQuestRiverNotice(root, endsAt);
  assert.equal(label.textContent, normal);
  assert.deepEqual(tile.dataset, {});
});

test("the reduced-motion frame contains a gold ripple and stars inside the marked tile", async () => {
  const {drawGoldenWater} = await import("../../quest/terrain.mjs");
  const fills = [], water = {x:4,y:11};
  const ctx = {fillRect(x,y,w,h){ fills.push([this.fillStyle,x,y,w,h]); }};
  drawGoldenWater(ctx, water, 0);
  assert.equal(fills.filter(([color]) => color === "#fff9d2").length, 3);
  for (const [,x,y,w,h] of fills) {
    assert.ok(x >= water.x*core.TILE && x+w <= (water.x+1)*core.TILE);
    assert.ok(y >= water.y*core.TILE && y+h <= (water.y+1)*core.TILE);
  }
});
