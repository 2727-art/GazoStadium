// トップの見本（なりきりDM）：口調スイッチ、見えた時に1回だけ流す演出、入口の人数の言い方。
// 見本は app.js の renderLanding が描き、この部品は描かれた後に動きだけを付ける。通信は行わない。
import { ROLEPLAY_VOICE_SETS } from "./finish-roleplay.mjs?v=finish-reply-v2-girl-voice-v1";
import { getRiverEvent } from "./quest/river-event.mjs?v=quest-golden-events-v1";
import { newYearDay } from "./quest/new-year.mjs?v=ny27-1";

export const HERO_SCORE = 90;
export const HERO_DEFAULT_PERSONA = "tsuyotsuyo";
const INTRO_COUNT_DELAY_MS = 950;
const INTRO_COUNT_DURATION_MS = 700;

// 入口の人数の言い方。0人をそのまま出さず、いる方だけを言葉にする（app.js の初回表示と同じ判定）。
export function heroLiveState(solo) {
  const waiting = solo?.waiting;
  const playing = solo?.playing;
  if (!Number.isInteger(waiting) || !Number.isInteger(playing)) return "unknown";
  if (waiting > 0 && playing > 0) return "both";
  if (waiting > 0) return "waiting";
  if (playing > 0) return "playing";
  return "empty";
}

// 返事のセリフは、通常型1on1で実際に出る高得点帯のリアクション（各口調の1つ目）を使う。
export function heroReplyLine(personaId, score = HERO_SCORE) {
  const voiceSet = ROLEPLAY_VOICE_SETS.find((set) => set.id === personaId);
  const template = voiceSet?.reactions?.high?.[0];
  return template ? template.replaceAll("{score}", String(score)) : "";
}

export function heroPersonaLabel(personaId) {
  return ROLEPLAY_VOICE_SETS.find((set) => set.id === personaId)?.label || "";
}

function replyTextNode(reply) {
  const number = reply.querySelector(".ha-score-number");
  let node = number?.nextSibling || null;
  while (node && node.nodeType !== Node.TEXT_NODE) node = node.nextSibling;
  if (!node && number) {
    node = document.createTextNode("");
    number.after(node);
  }
  return node;
}

function applyPersona(stage, personaId) {
  const label = heroPersonaLabel(personaId);
  const line = heroReplyLine(personaId);
  const reply = stage.querySelector("[data-hero-reply]");
  if (!label || !line || !reply) return;
  reply.classList.forEach((name) => {
    if (name.startsWith("chat-persona-")) reply.classList.remove(name);
  });
  reply.classList.add(`chat-persona-${personaId}`);
  const text = replyTextNode(reply);
  if (text) text.textContent = line;
  const me = stage.querySelector("[data-hero-me]");
  if (me) me.textContent = `あなた（${label}）`;
  const mark = stage.querySelector("[data-hero-mark]");
  if (mark) mark.className = `chat-persona-mark is-${personaId}`;
  stage.querySelectorAll("[data-hero-persona]").forEach((chip) => {
    chip.setAttribute("aria-pressed", String(chip.dataset.heroPersona === personaId));
  });
  if (!prefersReducedMotion()) {
    reply.classList.remove("is-bump");
    void reply.offsetWidth;
    reply.classList.add("is-bump");
  }
}

function prefersReducedMotion() {
  return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

function countUpScore(thread) {
  const number = thread.querySelector(".ha-score-number");
  const text = number?.firstChild;
  if (!text || text.nodeType !== Node.TEXT_NODE) return;
  text.textContent = "0";
  const startAt = performance.now() + INTRO_COUNT_DELAY_MS;
  const step = (now) => {
    if (!text.isConnected) return;
    const progress = Math.min(1, Math.max(0, (now - startAt) / INTRO_COUNT_DURATION_MS));
    text.textContent = String(Math.round(HERO_SCORE * (1 - (1 - progress) ** 3)));
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  // 描画が止められて requestAnimationFrame が進まない時も、最後は必ず90点で止める。
  window.setTimeout(() => {
    if (text.isConnected) text.textContent = String(HERO_SCORE);
  }, INTRO_COUNT_DELAY_MS + INTRO_COUNT_DURATION_MS + 100);
}

// 演出はページを開いてから1回だけ。トップへ戻って描き直した時は完成形のまま見せる。
let introPlayed = false;

function prepareIntro(thread) {
  if (introPlayed || prefersReducedMotion()) return;
  const play = () => {
    if (introPlayed || !thread.isConnected) return;
    introPlayed = true;
    thread.classList.remove("is-intro-ready");
    thread.classList.add("is-intro");
    countUpScore(thread);
  };
  if (typeof IntersectionObserver !== "function") {
    play();
    return;
  }
  thread.classList.add("is-intro-ready");
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    play();
  }, { threshold: 0.35 });
  observer.observe(thread);
}

export function applyHeroLive(root = document) {
  const live = root.querySelector?.("[data-hero-live]");
  const getLobbyStats = window.HariaiLobby?.getStats || window.HariaiOnline?.getLobbyStats;
  // 人数をまだ読めない時は、描いた時の表示をそのまま残す。
  if (!live || typeof getLobbyStats !== "function") return;
  live.dataset.heroLive = heroLiveState(getLobbyStats()?.solo);
}

// 街と同じ開催期間だけ表示する。釣り場の予告と重なっても両方から街へ行ける。
export function updateQuestNewYearNotice(root, now) {
  const notice = root.querySelector(".vl-new-year-notice");
  if (!newYearDay(now)) {
    notice?.remove();
    return false;
  }
  if (notice) return true;
  const hero = root.querySelector(".vl-landing > .vl-hero");
  if (!hero) return false;
  hero.insertAdjacentHTML("beforebegin", `
    <a class="vl-new-year-notice" href="./quest/">
      <svg aria-hidden="true" width="64" height="60" viewBox="0 0 64 60">
        <path fill="#edb658" d="M32 48 2 25Q32-6 62 25Z"/>
        <path fill="#ffdc93" d="M32 48 9 19l8-4zm0 0L27 12h10zm0 0 15-33 8 4z"/>
        <path fill="#217261" d="M33 49Q5 50 3 32q23-1 30 17M31 49q28 1 30-17-23-1-30 17"/>
        <path fill="#cf392c" stroke="#ffd388" d="M13 46h38v11H13z"/>
        <path fill="#fff3da" stroke="#efc99b" d="M12 40c0-19 40-19 40 0 0 8-40 8-40 0Z"/>
        <path fill="#fffaf0" stroke="#efc99b" d="M18 24c0-14 28-14 28 0 0 7-28 7-28 0Z"/>
        <circle cx="32" cy="10" r="6.5" fill="#ff8d22"/>
        <path fill="#76b251" d="M32 6Q35-2 45 2q-3 7-13 4Z"/>
        <path stroke="#ad211f" stroke-width="2" fill="none" d="M9 46h46M32 46q-10-13-12-6t12 6q10-13 12-6t-12 6l-6 7m6-7 6 7"/>
        <circle cx="32" cy="46" r="3" fill="#ffd275"/>
      </svg>
      <span class="vl-new-year-heading"><span>お知らせ</span>1月7日まで</span>
      <strong>貼り合いクエスト<wbr> お正月イベント</strong>
      <span class="vl-new-year-detail">広場の鏡餅で1日1回おみくじ。<wbr>運勢ごとのご利益つき！<wbr>HPは何度でも全回復。</span>
      <span class="vl-new-year-go"><span>街へ行く</span><b aria-hidden="true">›</b></span>
    </a>`);
  return true;
}

export function updateQuestRiverNotice(root, now) {
  const tile = root.querySelector(".vl-tile-quest");
  const label = tile?.querySelector("small");
  if (!label) return false;
  const event = getRiverEvent(now);
  if (event) {
    tile.dataset.ordinaryLabel ??= label.textContent;
    const minutes = Math.ceil((event.endsAt - now) / 60_000);
    label.textContent = `金色の釣り場で高経験値の魚を狙おう！ あと${minutes}分`;
  } else if (tile.dataset.ordinaryLabel !== undefined) {
    label.textContent = tile.dataset.ordinaryLabel;
    delete tile.dataset.ordinaryLabel;
  }
  return true;
}

export function bindLandingHero(root = document) {
  const stage = root.querySelector?.("[data-landing-hero]");
  if (!stage || stage.dataset.heroBound === "1") return;
  stage.dataset.heroBound = "1";
  stage.addEventListener("click", (event) => {
    const chip = event.target.closest?.("[data-hero-persona]");
    if (chip) applyPersona(stage, chip.dataset.heroPersona);
  });
  const thread = stage.querySelector(".vl-hero-thread");
  if (thread) prepareIntro(thread);
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  let questTimer;
  const refreshQuestNotices = () => {
    window.clearTimeout(questTimer);
    if (document.hidden) return;
    const now = window.HariaiLobby?.serverNow?.() ?? Date.now();
    const newYear = updateQuestNewYearNotice(document, now);
    if (updateQuestRiverNotice(document, now) || newYear) {
      // The minute boundary also covers the event's exact JST midnight cutoff.
      questTimer = window.setTimeout(refreshQuestNotices, 60_000 - now % 60_000);
    }
  };
  window.addEventListener("hariai-landing-rendered", refreshQuestNotices);
  window.addEventListener("hariai-lobby-stats-updated", refreshQuestNotices);
  window.addEventListener("pageshow", refreshQuestNotices);
  document.addEventListener("visibilitychange", refreshQuestNotices);
  refreshQuestNotices();
  window.addEventListener("hariai-landing-rendered", () => bindLandingHero());
  window.addEventListener("hariai-lobby-stats-updated", () => applyHeroLive());
  // app.js が先にトップを描いていた場合に備えて、読み込んだ時点でも結び付ける。
  bindLandingHero();
  applyHeroLive();
}
