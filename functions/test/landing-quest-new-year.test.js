"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { newYearView } = require("../quest-new-year");

test("the homepage notice follows the quest server's one-off JST window and leaves the river tile alone", async () => {
  const { updateQuestNewYearNotice, updateQuestRiverNotice } = await import("../../landing-hero.mjs");
  let notice;
  const hero = {
    insertAdjacentHTML(position, html) {
      assert.equal(position, "beforebegin");
      assert.equal(notice, undefined, "refreshes must not duplicate the notice");
      notice = { html, remove() { notice = undefined; } };
    },
  };
  const label = { textContent: "街で対戦を申し込み、洞窟や釣りへ" };
  const tile = { dataset: {}, querySelector: () => label };
  const root = {
    querySelector(selector) {
      if (selector === ".vl-landing > .vl-hero") return hero;
      if (selector === ".vl-new-year-notice") return notice;
      if (selector === ".vl-tile-quest") return tile;
      assert.fail(selector);
    },
  };
  const start = Date.parse("2027-01-01T00:00:00+09:00");
  const end = Date.parse("2027-01-08T00:00:00+09:00");
  for (const now of [start - 1, start, start, end - 1, end, end + 1, Date.parse("2028-01-01T00:00:00+09:00")]) {
    const active = Boolean(newYearView(null, now));
    assert.equal(updateQuestNewYearNotice(root, now), active);
    assert.equal(Boolean(notice), active);
    if (active) {
      assert.match(notice.html, /href="\.\/quest\/"/);
      assert.match(notice.html, /1月7日まで/);
      assert.match(notice.html, /貼り合いクエスト.*お正月イベント/);
    }
  }
  // A fresh home render during the morning's golden fishing session.
  const { getRiverEvent } = await import("../../quest/river-event.mjs");
  let now = start + 6 * 3600000;
  while (now < start + 10 * 3600000 && !getRiverEvent(now)) now += 60000;
  updateQuestRiverNotice(root, now);
  updateQuestNewYearNotice(root, now);
  assert.match(label.textContent, /金色の釣り場/);
  assert.match(notice.html, /おみくじ/);
});
