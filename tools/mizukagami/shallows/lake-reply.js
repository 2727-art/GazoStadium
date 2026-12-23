"use strict";

// Transport hints are deliberately absent from the persisted order. Retrying
// after a reload has no trusted base and needs the full authoritative reply.
(function (root) {
  const eligible = new Set(["castLake", "reelLake", "buyLakeBait", "feedCat", "moveLakeFish", "equipRod", "upgradeRod"]);
  const amount = n => Number.isSafeInteger(n) && n >= 0 && n <= 999999999;
  function lakeRequest(previous, order) {
    if (!previous || !amount(previous.balance) || !Number.isSafeInteger(previous.sequence) || previous.sequence < 0 ||
        previous.fishing?.journalReady !== true || !previous.fishing.lake?.away ||
        !(eligible.has(order.action) || (order.action === "sellLakeFish" && order.currency === undefined))) return order;
    return {...order, replyVersion: 2, baseSequence: previous.sequence, reuseBalance: true};
  }

  // A delta applies exactly once, to the same player's immediately prior view.
  // Return null for a gap: the caller can request the receipt by its original ID.
  function mergeLakeReply(previous, reply, order) {
    const {replyVersion, baseSequence, fishing, event, ...fields} = reply;
    const old = previous?.fishing;
    if (replyVersion !== 2 || !previous?.ownerUid || previous.ownerUid !== reply.ownerUid ||
        !Number.isSafeInteger(baseSequence) || baseSequence < 0 || baseSequence !== previous.sequence ||
        reply.sequence !== baseSequence + 1 || reply.replayed !== false ||
        !amount(Object.hasOwn(reply, "balance") ? reply.balance : previous.balance) ||
        !old?.journalReady || !Array.isArray(old.lakeFish) || !old.journal ||
        fishing?.schemaVersion !== 2 || !fishing.lake?.away || !fishing.lake.boat || !fishing.lake.companion ||
        !["open", "paused", "closed"].includes(fishing.lakeAccess) || !Number.isFinite(fishing.serverNow) ||
        !fishing.lakeBuyback || !fishing.tackle || !event) return null;
    const next = {...old, ...fishing};
    const cast = old.lake.cast;
    if (event.type === "lakeCast") {
      if (cast || !event.castId || fishing.lake.cast?.id !== event.castId ||
          (order && (order.action !== "castLake" || order.requestId !== event.castId))) return null;
    } else {
      if (!cast?.id || fishing.lake.cast || (order && (order.action !== "reelLake" || order.castId !== cast.id))) return null;
      if (event.type === "lakeCatch" || event.type === "lakeLegend") {
        const fish = event.type === "lakeCatch" ? event.fish : event.legend;
        if (fish?.id !== cast.id || !fish.speciesId || !Object.hasOwn(fishing.journal || {}, fish.speciesId)) return null;
        next.journal = {...old.journal, ...fishing.journal};
        if (event.type === "lakeCatch") {
          if (old.lakeFish.some(item => item.id === fish.id)) return null;
          next.lakeFish = [...old.lakeFish, fish];
        } else if (fishing.lake.legend?.id !== fish.id) return null;
      } else if (event.type !== "lakeMiss") return null;
    }
    const view = {...previous, ...fields, fishing: next, event};
    // A state-only validator cannot be reused after a mutation.
    delete view.facilityRevision;
    if (!Object.hasOwn(reply, "nameless")) delete view.nameless;
    delete view.fishing.migrated;
    delete view.fishing.needsMigration;
    for (const field of ["shrinePrayer", "goddessActive"]) if (view[field] === null) delete view[field];
    return view;
  }
  function resolveLakeReply(previous, reply, order) {
    if (reply.replyVersion !== undefined) return mergeLakeReply(previous, reply, order);
    // Older servers, a different tab, a migration and receipt replays can
    // all return complete saves. Only a fresh, consecutive save may omit Pay.
    if (Object.hasOwn(reply, "balance")) return amount(reply.balance) ? reply : null;
    if (!previous || previous.ownerUid !== reply.ownerUid || !amount(previous.balance) ||
        reply.sequence !== previous.sequence + 1 || reply.replayed !== false ||
        !Array.isArray(reply.fishing?.lakeFish) || !reply.fishing.lake?.away) return null;
    return {...reply, balance:previous.balance};
  }
  const api = {lakeRequest, mergeLakeReply, resolveLakeReply};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.lakeReplies = api;
})(globalThis);
