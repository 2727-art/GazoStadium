// Protected one-shot lobby counts, shared by the landing and the lazy game UI.
// Do not import firebase-services: counts need neither Auth, Firestore nor Functions.
import { get, ref } from "./assets/firebase/firebase-database-W4EXZUO6.js";
import { database } from "./firebase-database-client.mjs?v=lazy-loading-v1-mobile-loading-v1";
import { summarizeBattlePresence, syncWaitingPreferenceBreakdowns } from "./battle-presence-stats.mjs?v=presence-check-v1-presence-preference-v1-strategy-presence-preference-v1";

const params = new URLSearchParams(location.search);
const local = ["localhost", "127.0.0.1"].includes(location.hostname);
const preview = local && !params.has("firebaseEmulators") && ["marketPreview", "aiTextTrainingPreview", "rouletteTrainingPreview"].some(key => params.has(key));
let request;
let serverOffset = 0;
const serverNow = () => Date.now() + serverOffset;
let stats = { solo: { waiting: null, playing: null }, strategy: { waiting: null, playing: null } };
const getStats = () => Object.fromEntries(Object.entries(stats).map(([mode, value]) => [mode, { ...value,
  ...(value.waitingByPreference ? { waitingByPreference: { ...value.waitingByPreference } } : {}),
}]));
function render() {
  const townLink = document.getElementById("soloTownLink");
  if (townLink) {
    townLink.hidden = stats.solo.waiting !== 0 || navigator.onLine === false;
    if (local && params.has("firebaseEmulators")) townLink.search = "?firebaseEmulators=1";
  }
  for (const [mode, ids] of Object.entries({ solo: ["heroSolo", "boardSolo"], strategy: ["boardStrategy"] })) {
    for (const prefix of ids) for (const kind of ["waiting", "playing"]) {
      const element = document.getElementById(`${prefix}${kind === "waiting" ? "Waiting" : "Playing"}Count`);
      if (element) element.textContent = Number.isInteger(stats[mode][kind]) ? stats[mode][kind] : "--";
    }
    syncWaitingPreferenceBreakdowns(document, stats[mode].waitingByPreference, mode);
  }
}
const bounded = (value, ms) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("Lobby snapshot timed out")), ms);
  Promise.resolve(value).then(resolve, reject).finally(() => clearTimeout(timer));
});
export function loadInitialLobbyStats() {
  if (new URLSearchParams(location.search).has("freeTableInvite")) return Promise.resolve(getStats());
  if (request) return request;
  request = Promise.resolve().then(async () => {
    if (preview) return;
    try { serverOffset = Number((await bounded(get(ref(database, ".info/serverTimeOffset")), 3000)).val()) || 0; } catch { /* Device clock fallback. */ }
    const snapshot = await bounded(get(ref(database, "online/publicPresence")), 6000);
    stats = Object.fromEntries(["solo", "strategy"].map(mode => {
      const value = summarizeBattlePresence(snapshot.val(), { mode, now: serverNow(), freshMs: 45000 });
      return [mode, { waiting: value.waiting, playing: value.playing,
        waitingByPreference: value.waitingByPreference,
      }];
    }));
  }).catch(() => {}).then(() => {
    render();
    window.dispatchEvent(new CustomEvent("hariai-lobby-stats-updated", { detail: getStats() }));
    return getStats();
  });
  return request;
}
window.HariaiLobby = Object.freeze({ getStats, serverNow, load: loadInitialLobbyStats });
window.addEventListener("offline", render);
window.addEventListener("online", render);
window.addEventListener("hariai-landing-rendered", () => { render(); loadInitialLobbyStats(); });
loadInitialLobbyStats();
