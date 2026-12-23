import { getShopProductLabel } from "./shop-products.mjs?v=lazy-loading-v1-ranch-premium-icons-v2-ranch-premium-icons-v3";
import { ensureHariaiUser, assertHariaiUser, runHariaiAccountTransition } from "./auth-session.js?v=auth-session-v1-lazy-loading-v1-mobile-loading-v1";
import { getPreviousAccount, selectGoogleAccount, useSelectedAccount, runSafeAccountSwitch } from "./account-switch.js?v=account-switch-v1-lazy-loading-v1-mobile-loading-v1";
import {
  GoogleAuthProvider,
  browserPopupRedirectResolver,
  linkWithPopup,
  onIdTokenChanged,
  signInWithCredential,
  signInWithCustomToken,
} from "./assets/firebase/firebase-auth-BU4OMZEH.js";
import {
  httpsCallable,
} from "./firebase-functions-session.mjs?v=auth-gate-v1";
import {
  auth,
  functions,
  useOfflineMarketPreview,
} from "./firebase-services.js?v=app-check-v3-remove-royale-v1-retire-team-v1-ai-text-training-v1-roulette-training-v1-lazy-loading-v1-mobile-loading-v1";
import {
  ANJU_PAY_UNIT,
  formatAnjuPay,
  formatAnjuPayNumber,
} from "./anju-pay-format.mjs?v=anju-pay-format-v1";

const appRoot = document.querySelector("#app");
const economyActionCallable = httpsCallable(functions, "economyAction");
const accountTransferCallable = httpsCallable(functions, "accountTransfer", {
  limitedUseAppCheckTokens: true,
});
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
const TRANSFER_SESSION_KEY = "hariaiActiveTransferCodeV1";
const ANJU_PAY_HISTORY_PAGE_SIZE = 20;
const ANJU_PAY_MAX_BALANCE = 999_999_999;
const ANJU_PAY_CATEGORIES = new Set(["opening", "earn", "spend", "market", "flea", "tip", "tribute"]);
const ANJU_PAY_STATUSES = new Set(["posted", "held", "settled", "refunded", "partial", "capped"]);
const ANJU_PAY_LABELS = Object.freeze({
  creator_card_refund: "推しカード終了に伴う返還",
  anju_pay_creator_card_refund: "推しカード終了に伴う返還",
  opening: "AnjuPay開始残高",
  opening_balance: "AnjuPay開始残高",
  anju_pay_opening: "AnjuPay開始残高",
  daily_mission: "デイリーミッション報酬",
  daily_reward: "デイリーミッション報酬",
  daily_play: "デイリープレイ報酬",
  daily_play_reward: "デイリープレイ報酬",
  period_reward: "期間戦績報酬",
  period_rewards: "期間戦績報酬",
  shop_purchase: "AnjuPayストアで購入",
  purchase: "AnjuPayストアで購入",
  patron_upgrade: "VALUE MARKET パトロン支援",
  oshijo_patron_upgrade: "推し嬢営業収益のパトロン基金還元",
  patronage: "VALUE MARKET パトロン支援",
  post_match_tip_sent: "対戦後の応援",
  post_match_tip_received: "対戦後に受けた応援",
  tip_sent: "対戦後の応援",
  tip_received: "対戦後に受けた応援",
  market_sale: "推し値市場で販売",
  market_purchase: "推し値市場で購入",
  market_hold: "推し値市場でお預かり",
  market_settlement: "推し値市場の取引成立",
  market_refund: "推し値市場から返却",
  market_cancel: "推し値市場の取引取消",
  flea_listing_fee: "AnjuPayフリマの出品料",
  flea_purchase: "AnjuPayフリマで一品を選んだ",
  flea_sale: "AnjuPayフリマで一品が選ばれた",
  flea_success_fee: "AnjuPayフリマの販売手数料",
  ai_text_training_publish: "応援台本の公開・改訂料",
  ai_text_training_publish_fee: "応援台本の公開・改訂料",
  ai_text_training_use: "文字コラの応援を1回利用",
  ai_text_training_sale: "文字コラの応援が1回利用された",
  roulette_training_publish: "ルーレットトレーニングメニューの公開・改訂料",
  roulette_training_publish_fee: "ルーレットトレーニングメニューの公開・改訂料",
  roulette_training_use: "ルーレットトレーニングメニューを1回利用",
  roulette_training_sale: "ルーレットトレーニングメニューが1回利用された",
  tribute_sent: "お貢ぎ牧場で献上",
  anju_pay_tribute_sent: "お貢ぎ牧場で献上",
  anju_pay_tribute_escrow_take: "お貢ぎ牧場の管理口座から徴収された",
  tribute_received: "お貢ぎ牧場で献上を受け取った",
  anju_pay_tribute_received: "お貢ぎ牧場で献上を受け取った",
  tribute_escrow_hold: "お貢ぎ牧場の管理口座へ預け入れ",
  anju_pay_tribute_escrow_hold: "お貢ぎ牧場の管理口座へ預け入れ",
  tribute_escrow_return: "お貢ぎ牧場の管理口座から返還",
  anju_pay_tribute_escrow_return: "お貢ぎ牧場の管理口座から返還",
  tribute_operator_refund: "お貢ぎ牧場：運営からの返金（請求の二重払い）",
  anju_pay_tribute_operator_refund: "お貢ぎ牧場：運営からの返金（請求の二重払い）",
  tribute_offering: "お貢ぎ牧場で牧場基金へ上納",
  anju_pay_tribute_offering: "お貢ぎ牧場で牧場基金へ上納",
  tribute_vault_deposit: "お貢ぎ牧場の金庫へ入れた",
  anju_pay_tribute_vault_deposit: "お貢ぎ牧場の金庫へ入れた",
  tribute_vault_withdraw: "お貢ぎ牧場の金庫から出した",
  anju_pay_tribute_vault_withdraw: "お貢ぎ牧場の金庫から出した",
  stadium_revenue: "マイスタジアムの売上を回収",
  anju_pay_stadium_revenue: "マイスタジアムの売上を回収",
  stadium_build: "マイスタジアムの施設を建設",
  anju_pay_stadium_build: "マイスタジアムの施設を建設",
  quest_shield_upgrade: "貼り合いクエストの盾を強化",
  anju_pay_quest_shield_upgrade: "貼り合いクエストの盾を強化",
  quest_weapon_upgrade: "貼り合いクエストの剣を強化",
  anju_pay_quest_weapon_upgrade: "貼り合いクエストの剣を強化",
  quest_item_purchase: "貼り合いクエストの道具を購入",
  anju_pay_quest_item_purchase: "貼り合いクエストの道具を購入",
  quest_gear_purchase: "貼り合いクエストの装備を購入",
  anju_pay_quest_gear_purchase: "貼り合いクエストの装備を購入",
  quest_gear_sale: "貼り合いクエストの装備を売却",
  quest_daily_fishing: "ギルドの釣り依頼・餌代の受取",
  anju_pay_quest_daily_fishing: "ギルドの釣り依頼・餌代の受取",
  quest_daily_dungeon: "ギルドの探索依頼・薬草代の受取",
  anju_pay_quest_daily_dungeon: "ギルドの探索依頼・薬草代の受取",
  quest_storage_expansion: "ギルドの装備倉庫を拡張",
  anju_pay_quest_storage_expansion: "ギルドの装備倉庫を拡張",
  quest_fish_sale: "貼り合いクエストの魚を売却",
  quest_inn_stay: "貼り合いクエストの宿泊料",
  anju_pay_quest_inn_stay: "貼り合いクエストの宿泊料",
  anju_pay_quest_fish_sale: "貼り合いクエストの魚を売却",
  anju_pay_quest_gear_sale: "貼り合いクエストの装備を売却",
});
const STADIUM_FACILITY_LABELS = Object.freeze({
  stand: "スタンド",
  shop: "売店",
  vault: "金庫",
});
const ANJU_PAY_STATUS_LABELS = Object.freeze({
  posted: "反映済み",
  held: "保留開始",
  settled: "成立",
  refunded: "返還済み",
  partial: "一部反映",
  capped: "上限精算",
});

const PATRON_TIERS = Object.freeze([
  Object.freeze({ level: 0, id: "guest", label: "MARKET GUEST", threshold: 0, icon: "◇" }),
  Object.freeze({ level: 1, id: "supporter", label: "SUPPORTER", threshold: 300, icon: "✦" }),
  Object.freeze({ level: 2, id: "patron", label: "PATRON", threshold: 1_500, icon: "◆" }),
  Object.freeze({ level: 3, id: "grand_patron", label: "GRAND PATRON", threshold: 5_000, icon: "♛" }),
]);
const PATRON_POLICY_OPTIONS = Object.freeze([
  Object.freeze({
    id: "balanced",
    label: "出会いと常連",
    description: "新しい出会いと、育ってきた信頼の両方を支えます。",
  }),
  Object.freeze({
    id: "discovery",
    label: "新しい出会い",
    description: "まだ取引したことのない店主との商談を優先します。",
  }),
  Object.freeze({
    id: "trust",
    label: "常連の信頼",
    description: "別日に再び成立した常連商談を優先します。",
  }),
]);
const PATRON_POLICY_IDS = new Set(PATRON_POLICY_OPTIONS.map((policy) => policy.id));
const PATRON_METRIC_MAX = 999_999_999;
const OSHIJO_PATRON_START_KEY = "2026-08";
const useAccountPreview = useOfflineMarketPreview;
const previewKind = new URLSearchParams(location.search).get("accountPreview") || "guest";

let active = false;
let countdownTimer = null;
let unsubscribeAuth = null;
let state = createState();

function createState() {
  return {
    loading: true,
    busyAction: "",
    user: null,
    balance: null,
    balanceError: "",
    accessIssue: false,
    authNotice: "",
    authNoticeUid: "",
    accountRequestId: 0,
    patron: normalizePatronage(null),
    patronFund: normalizePatronFund(null),
    patronImpact: normalizePatronImpact(null),
    oshijoPatron: normalizeOshijoPatronEligibility(null),
    historyAvailable: null,
    historyEntries: [],
    historyStartedAt: 0,
    historyNextCursor: null,
    historyHasMore: false,
    historyLoading: false,
    historyError: "",
    historyRequestId: 0,
    pendingGoogleCredential: null,
    previousAccount: null,
    transferCode: "",
    transferExpiresAt: 0,
    notice: "",
    error: "",
  };
}

function shared() {
  return window.HariaiApp?.shared;
}

function escapeHtml(value) {
  const appEscape = shared()?.escapeHtml;
  if (typeof appEscape === "function") return appEscape(value);
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function showToast(message) {
  shared()?.showToast(message);
}

function finiteInteger(value, fallback = null) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.trunc(number) : fallback;
}

function timestampMillis(value) {
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (value && typeof value === "object") {
    const seconds = finiteInteger(value.seconds ?? value._seconds, null);
    if (seconds !== null) {
      const millis = seconds * 1000;
      return millis > 0 && millis <= 8_640_000_000_000_000 ? millis : 0;
    }
    if (typeof value.toMillis === "function") {
      const millis = finiteInteger(value.toMillis(), 0);
      return millis > 0 && millis <= 8_640_000_000_000_000 ? millis : 0;
    }
  }
  const number = finiteInteger(value, 0);
  if (number <= 0) return 0;
  const millis = number < 100_000_000_000 ? number * 1000 : number;
  return millis <= 8_640_000_000_000_000 ? millis : 0;
}

function formatHistoryTime(value, { dateOnly = false } = {}) {
  const millis = timestampMillis(value);
  if (!millis) return "日時不明";
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(dateOnly ? {} : { hour: "2-digit", minute: "2-digit" }),
  }).format(new Date(millis));
}

function historyDateTime(value) {
  const millis = timestampMillis(value);
  return millis ? new Date(millis).toISOString() : "";
}

function normalizeHistoryEntry(value, index = 0) {
  const source = value && typeof value === "object" ? value : {};
  const categoryValue = String(source.category || "").toLowerCase();
  const statusValue = String(source.status || "").toLowerCase();
  const sequence = Math.max(0, finiteInteger(source.sequence, 0));
  const delta = Math.max(-ANJU_PAY_MAX_BALANCE, Math.min(ANJU_PAY_MAX_BALANCE, finiteInteger(source.delta, 0)));
  const openingBalance = Math.max(0, Math.min(ANJU_PAY_MAX_BALANCE, finiteInteger(source.openingBalance, 0)));
  const balanceAfterValue = finiteInteger(source.balanceAfter, null);
  return {
    key: String(source.id || source.entryId || `${sequence}-${index}`).slice(0, 100),
    sequence,
    category: ANJU_PAY_CATEGORIES.has(categoryValue) ? categoryValue : "other",
    status: ANJU_PAY_STATUSES.has(statusValue) ? statusValue : "posted",
    labelKey: String(source.labelKey || source.kind || source.type || "").slice(0, 80),
    label: String(source.label || "").slice(0, 80),
    detail: typeof source.detail === "string" ? source.detail.slice(0, 240) : "",
    details: source.details && typeof source.details === "object" && !Array.isArray(source.details)
      ? {
        productId: String(source.details.productId || "").slice(0, 80),
        missionId: String(source.details.missionId || "").slice(0, 80),
        dateKey: String(source.details.dateKey || "").slice(0, 16),
        periods: (Array.isArray(source.details.periods) ? source.details.periods : [])
          .map((period) => {
            if (typeof period === "string") {
              return { period: period.slice(0, 16), key: "", nominalAmount: null };
            }
            if (!period || typeof period !== "object") return null;
            const nominalAmount = finiteInteger(period.nominalAmount, null);
            return {
              period: String(period.period || "").slice(0, 16),
              key: String(period.key || "").slice(0, 16),
              nominalAmount: nominalAmount === null
                ? null
                : Math.max(0, Math.min(ANJU_PAY_MAX_BALANCE, nominalAmount)),
            };
          })
          .filter((period) => period?.period)
          .slice(0, 50),
        tierIds: (Array.isArray(source.details.tierIds) ? source.details.tierIds : [])
          .map((tierId) => String(tierId || "").slice(0, 40)).slice(0, 100),
        dailyPlayClaims: (Array.isArray(source.details.dailyPlayClaims)
          ? source.details.dailyPlayClaims
          : [])
          .map((claim) => {
            if (!claim || typeof claim !== "object") return null;
            const credited = finiteInteger(claim.credited, 0);
            const nominalAmount = finiteInteger(claim.nominalAmount, 0);
            return {
              dateKey: String(claim.dateKey || "").slice(0, 16),
              tierId: String(claim.tierId || "").slice(0, 40),
              credited: Math.max(0, Math.min(ANJU_PAY_MAX_BALANCE, credited)),
              nominalAmount: Math.max(0, Math.min(ANJU_PAY_MAX_BALANCE, nominalAmount)),
              status: ANJU_PAY_STATUSES.has(String(claim.status || "").toLowerCase())
                ? String(claim.status).toLowerCase()
                : "posted",
            };
          })
          .filter((claim) => claim?.dateKey && claim?.tierId)
          .slice(0, 100),
        targetTier: finiteInteger(source.details.targetTier, null),
        mode: String(source.details.mode || "").slice(0, 24),
        role: String(source.details.role || "").slice(0, 24),
        counterpartyName: String(source.details.counterpartyName || "").slice(0, 40),
        publicSellerId: String(source.details.publicSellerId || "").slice(0, 40),
        listingTitle: String(source.details.listingTitle || "").slice(0, 80),
        facility: String(source.details.facility || "").slice(0, 16),
        facilityLevel: finiteInteger(source.details.facilityLevel, null),
        questItem: String(source.details.questItem || "").slice(0, 16),
        questGearName: String(source.details.questGearName || "").slice(0, 32),
        questGearRank: String(source.details.questGearRank || "").slice(0, 3),
        shieldLevel: finiteInteger(source.details.shieldLevel, null),
      }
      : {},
    delta,
    nominalAmount: Math.max(0, Math.min(ANJU_PAY_MAX_BALANCE, finiteInteger(source.nominalAmount, 0))),
    openingBalance,
    balanceAfter: balanceAfterValue === null ? null : Math.max(0, Math.min(ANJU_PAY_MAX_BALANCE, balanceAfterValue)),
    occurredAt: timestampMillis(source.occurredAt || source.createdAt || source.timestamp),
  };
}

function historyDetail(entry) {
  if (entry.detail) return entry.detail;
  const details = entry.details || {};
  const parts = [];
  if (details.productId) {
    const productLabel = getShopProductLabel(details.productId);
    parts.push(productLabel ? `商品「${productLabel}」` : "AnjuPayストアの商品");
  }
  if (details.missionId) parts.push("デイリーミッション達成");
  if (details.dailyPlayClaims?.length) {
    const dates = [...new Set(details.dailyPlayClaims.map((claim) => claim.dateKey))];
    parts.push(`${details.dailyPlayClaims.length}段階分${dates.length > 1 ? `（${dates.length}日分）` : ""}`);
  } else if (details.tierIds?.length) {
    parts.push(`${details.tierIds.length}段階分`);
  }
  if (details.periods?.length) {
    const periodLabels = { daily: "デイリー", weekly: "ウィークリー", monthly: "マンスリー" };
    const labels = details.periods
      .map((period) => {
        const label = periodLabels[period.period] || "";
        if (!label) return "";
        const key = period.key ? ` ${period.key}` : "";
        const amount = Number(period.nominalAmount) > 0
          ? ` ${formatAnjuPay(period.nominalAmount)}`
          : "";
        return `${label}${key}${amount}`;
      })
      .filter(Boolean);
    if (labels.length) {
      const visible = labels.slice(0, 3);
      const rest = labels.length > visible.length ? `ほか${labels.length - visible.length}件` : "";
      parts.push(`${visible.join("・")}${rest}の戦績報酬`);
    }
  }
  if (details.targetTier !== null && details.targetTier !== undefined) {
    parts.push(`${tierForLevel(details.targetTier).label}へ昇格`);
  }
  if (details.listingTitle) parts.push(`「${details.listingTitle}」`);
  if (details.counterpartyName) parts.push(`相手: ${details.counterpartyName}`);
  if (details.role === "seller") parts.push("販売側");
  if (details.role === "buyer") parts.push("購入側");
  if (entry.labelKey === "anju_pay_tribute_escrow_take" && entry.nominalAmount > 0) {
    parts.push(`管理口座（預け済み）から ${formatAnjuPay(entry.nominalAmount)}`);
  }
  if (details.mode === "stadium" && STADIUM_FACILITY_LABELS[details.facility]) {
    const level = Number.isSafeInteger(details.facilityLevel) ? ` Lv${details.facilityLevel}` : "";
    parts.push(`${STADIUM_FACILITY_LABELS[details.facility]}${level}`);
  }
  if (details.mode === "quest") {
    const items = {wood: "木の盾", iron: "鉄の盾", woodSword: "木の剣", ironSword: "鉄の剣", herb: "薬草", highHerb: "上薬草", antidote: "毒消し草", scroll: "帰還の巻物"};
    const name=details.questGearName || (Object.hasOwn(items,details.questItem)?items[details.questItem]:"");
    if (name) {
      const level = Number.isSafeInteger(details.shieldLevel) ? ` +${details.shieldLevel}` : "";
      const rank = ["R","SR","SSR","LR"].includes(details.questGearRank) ? `【${details.questGearRank}】` : "";
      parts.push(rank + name + level);
    }
  }
  if (details.mode === "tribute" && details.role === "payer") parts.push("預ける側");
  if (details.mode === "tribute" && details.role === "manager") parts.push("管理する側");
  if (details.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(details.dateKey)) parts.push(details.dateKey);
  if (parts.length) return parts.join(" / ");
  if (entry.category === "opening") return "この残高からAnjuPay利用履歴の記録を開始しました。";
  if (entry.status === "capped") return "所持上限に合わせて精算されました。";
  return "";
}

function historyLabel(entry) {
  const key = String(entry.labelKey || "").trim().toLowerCase().replace(/[.\-\s]+/g, "_");
  if (ANJU_PAY_LABELS[key]) return ANJU_PAY_LABELS[key];
  if (key.includes("opening")) return ANJU_PAY_LABELS.opening;
  if (key.includes("daily_play")) return ANJU_PAY_LABELS.daily_play;
  if (key.includes("daily") || key.includes("mission")) return ANJU_PAY_LABELS.daily_mission;
  if (key.includes("period")) return ANJU_PAY_LABELS.period_reward;
  if (key.includes("patron")) return ANJU_PAY_LABELS.patron_upgrade;
  if (key.includes("tribute_escrow_take")) return ANJU_PAY_LABELS.anju_pay_tribute_escrow_take;
  if (key.includes("tribute_escrow_hold")) return ANJU_PAY_LABELS.tribute_escrow_hold;
  if (key.includes("tribute_escrow_return")) return ANJU_PAY_LABELS.tribute_escrow_return;
  if (key.includes("tribute_operator_refund")) return ANJU_PAY_LABELS.tribute_operator_refund;
  if (key.includes("tribute_offering")) return ANJU_PAY_LABELS.tribute_offering;
  if (key.includes("tribute_vault_deposit")) return ANJU_PAY_LABELS.tribute_vault_deposit;
  if (key.includes("tribute_vault_withdraw")) return ANJU_PAY_LABELS.tribute_vault_withdraw;
  if (key.includes("tribute_received")) return ANJU_PAY_LABELS.tribute_received;
  if (key.includes("tribute")) return ANJU_PAY_LABELS.tribute_sent;
  if (key.includes("flea_listing_fee")) return ANJU_PAY_LABELS.flea_listing_fee;
  if (key.includes("flea_purchase")) return ANJU_PAY_LABELS.flea_purchase;
  if (key.includes("flea_success_fee")) return ANJU_PAY_LABELS.flea_success_fee;
  if (key.includes("flea_sale")) return ANJU_PAY_LABELS.flea_sale;
  if (key.includes("flea") && entry.delta < 0) return ANJU_PAY_LABELS.flea_purchase;
  if (key.includes("flea")) return ANJU_PAY_LABELS.flea_sale;
  if (key.includes("ai_text_training_publish")) return ANJU_PAY_LABELS.ai_text_training_publish;
  if (key.includes("ai_text_training_use")) return ANJU_PAY_LABELS.ai_text_training_use;
  if (key.includes("ai_text_training_sale")) return ANJU_PAY_LABELS.ai_text_training_sale;
  if (key.includes("roulette_training_publish")) return ANJU_PAY_LABELS.roulette_training_publish;
  if (key.includes("roulette_training_use")) return ANJU_PAY_LABELS.roulette_training_use;
  if (key.includes("roulette_training_sale")) return ANJU_PAY_LABELS.roulette_training_sale;
  if (!key.includes("market") && (key.includes("purchase") || key.includes("shop"))) {
    return ANJU_PAY_LABELS.shop_purchase;
  }
  if (key.includes("tip") && entry.delta < 0) return ANJU_PAY_LABELS.tip_sent;
  if (key.includes("tip")) return ANJU_PAY_LABELS.tip_received;
  if (key.includes("entry_fee_hold") || key.includes("market_accept_pitch")) {
    return "推し値市場の着手料を保留";
  }
  if (key.includes("extension_hold") || key.includes("market_offer_extension")) {
    return "追加営業の内金を保留";
  }
  if (key.includes("entry_fee_refund")) return "推し値市場の着手料を返還";
  if (key.includes("extension_refund") || key.includes("market_decline_extension")) {
    return "追加営業の内金を返還";
  }
  if (key.includes("entry_fee_settlement")) {
    return entry.details?.role === "buyer"
      ? "推し値市場の着手料を支払確定"
      : "推し値市場の着手料を受取";
  }
  if (key.includes("entry_fee_compensation")) {
    return entry.details?.role === "buyer"
      ? "取引取消の着手料を支払確定"
      : "取引取消の着手料を受取";
  }
  if (key.includes("market_pitch_complete")) {
    if (entry.details?.role === "buyer") {
      return entry.delta > 0
        ? "推し値市場の着手料を精算・一部返還"
        : "推し値市場の着手料を支払確定";
    }
    return entry.delta > 0
      ? "推し値市場の着手料を受取"
      : "推し値市場の着手料を精算";
  }
  if (key.includes("extension_incentive") || key.includes("market_accept_extension")) {
    return entry.delta > 0 ? "追加営業の内金を受取" : "追加営業の内金を支払確定";
  }
  if (key.includes("market_cancel")) {
    if (entry.status === "refunded") return "推し値市場からAnjuPayを返還";
    if (entry.status === "settled") return "推し値市場の支払を確定";
    return "推し値市場の取引終了精算";
  }
  if (key.includes("market_buy")) {
    return entry.details?.role === "seller"
      ? ANJU_PAY_LABELS.market_sale
      : ANJU_PAY_LABELS.market_purchase;
  }
  if (key.includes("refund") || key.includes("cancel")) return ANJU_PAY_LABELS.market_refund;
  if (key.includes("market") && entry.status === "held") return "推し値市場でAnjuPayを保留";
  if (key.includes("market") && entry.status === "refunded") return "推し値市場からAnjuPayを返還";
  if (key.includes("market") && entry.delta < 0) return ANJU_PAY_LABELS.market_purchase;
  if (key.includes("market")) return ANJU_PAY_LABELS.market_sale;
  if (entry.label) return entry.label;
  if (entry.category === "opening") return ANJU_PAY_LABELS.opening;
  if (entry.category === "earn") return "AnjuPayを獲得";
  if (entry.category === "spend") return "AnjuPayを利用";
  if (entry.category === "market") return "推し値市場";
  if (entry.category === "flea") return "AnjuPayフリマ";
  if (entry.category === "tip") return entry.delta < 0 ? "対戦後の応援" : "対戦後に受けた応援";
  return "AnjuPay残高の更新";
}

function resetHistoryState() {
  state.historyRequestId += 1;
  state.historyAvailable = null;
  state.historyEntries = [];
  state.historyStartedAt = 0;
  state.historyNextCursor = null;
  state.historyHasMore = false;
  state.historyLoading = false;
  state.historyError = "";
}

function previewHistory(protectedPreview) {
  const startedAt = Date.now() - (protectedPreview ? 12 : 4) * 86_400_000;
  const samples = protectedPreview
    ? [
      { sequence: 4, category: "earn", status: "posted", labelKey: "daily_play_reward", details: { tierIds: ["daily_play_10"] }, delta: 40, balanceAfter: 6_400, occurredAt: Date.now() - 50 * 60_000 },
      { sequence: 3, category: "spend", status: "posted", labelKey: "shop_purchase", detail: "トップメッセージ枠", delta: -500, balanceAfter: 6_360, occurredAt: Date.now() - 22 * 60 * 60_000 },
      { sequence: 2, category: "tip", status: "posted", labelKey: "post_match_tip_sent", details: { counterpartyName: "ANJU FAN" }, delta: -10, balanceAfter: 6_860, occurredAt: Date.now() - 2 * 86_400_000 },
      { sequence: 1, category: "market", status: "settled", labelKey: "market_sale", detail: "推し値市場で取引成立", delta: 800, balanceAfter: 6_870, occurredAt: Date.now() - 5 * 86_400_000 },
      { sequence: 0, category: "opening", status: "posted", labelKey: "opening_balance", detail: "この日時から利用履歴の記録を開始", delta: 0, openingBalance: 6_070, balanceAfter: 6_070, occurredAt: startedAt },
    ]
    : [
      { sequence: 3, category: "market", status: "settled", labelKey: "market_sale", details: { role: "seller", listingTitle: "推し画像セレクト" }, delta: 10, balanceAfter: 2_100, occurredAt: Date.now() - 40 * 60_000 },
      { sequence: 2, category: "tip", status: "posted", labelKey: "post_match_tip_sent", details: { counterpartyName: "RIVAL" }, delta: -10, balanceAfter: 2_090, occurredAt: Date.now() - 18 * 60 * 60_000 },
      { sequence: 1, category: "earn", status: "posted", labelKey: "daily_mission", details: { missionId: "complete_match" }, delta: 100, balanceAfter: 2_100, occurredAt: Date.now() - 2 * 86_400_000 },
      { sequence: 0, category: "opening", status: "posted", labelKey: "opening_balance", detail: "この日時から利用履歴の記録を開始", delta: 0, openingBalance: 2_000, balanceAfter: 2_000, occurredAt: startedAt },
    ];
  return {
    available: true,
    balance: protectedPreview ? 6_400 : 2_100,
    historyStartedAt: startedAt,
    entries: samples,
    nextCursor: null,
    hasMore: false,
  };
}

function applyHistoryResponse(value, { append = false } = {}) {
  const response = value && typeof value === "object" ? value : {};
  state.historyAvailable = response.available !== false;
  const balanceValue = response.availableBalance ?? response.balance;
  const balance = typeof balanceValue === "number" && Number.isSafeInteger(balanceValue)
    && balanceValue >= 0 && balanceValue <= ANJU_PAY_MAX_BALANCE ? balanceValue : null;
  if (balance !== null) {
    state.balance = Math.max(0, Math.min(ANJU_PAY_MAX_BALANCE, balance));
    state.balanceError = "";
  }
  state.historyStartedAt = timestampMillis(response.historyStartedAt);
  const incoming = (Array.isArray(response.entries) ? response.entries : [])
    .map(normalizeHistoryEntry)
    .sort((left, right) => right.sequence - left.sequence || right.occurredAt - left.occurredAt);
  const combined = append ? [...state.historyEntries, ...incoming] : incoming;
  const unique = new Map();
  combined.forEach((entry) => {
    const dedupeKey = entry.key || `${entry.sequence}:${entry.occurredAt}`;
    if (!unique.has(dedupeKey)) unique.set(dedupeKey, entry);
  });
  state.historyEntries = [...unique.values()]
    .sort((left, right) => right.sequence - left.sequence || right.occurredAt - left.occurredAt);
  state.historyNextCursor = response.nextCursor ?? null;
  state.historyHasMore = response.hasMore === true && state.historyNextCursor !== null;
}

function addPreviewHistoryEntry(entry) {
  const sequence = Math.max(0, ...state.historyEntries.map((item) => item.sequence)) + 1;
  state.historyEntries = [
    normalizeHistoryEntry({
      ...entry,
      entryId: `preview-${sequence}`,
      sequence,
      occurredAt: Date.now(),
      balanceAfter: state.balance,
    }),
    ...state.historyEntries,
  ];
}

function historyRequestIsCurrent(requestState, requestId, operationUid) {
  if (!active || state !== requestState || requestState.historyRequestId !== requestId) return false;
  return useAccountPreview
    || (requestState.user?.uid === operationUid && auth.currentUser?.uid === operationUid);
}

async function loadAnjuPayHistory({
  append = false,
  showLoading = false,
  force = false,
} = {}) {
  if ((state.historyLoading && !force) || (append && !state.historyHasMore)) return false;
  const requestState = state;
  const operationUid = requestState.user?.uid || "";
  const requestId = requestState.historyRequestId + 1;
  const focusTargetId = append ? "anjuPayHistoryMore" : "anjuPayHistoryReload";
  requestState.historyRequestId = requestId;
  requestState.historyLoading = true;
  requestState.historyError = "";
  if (showLoading) {
    const trigger = document.querySelector(`#${focusTargetId}`);
    if (trigger) {
      trigger.disabled = true;
      trigger.textContent = "読み込み中…";
      trigger.setAttribute("aria-busy", "true");
    }
    const liveStatus = document.querySelector(".account-live-status");
    if (liveStatus) liveStatus.textContent = "AnjuPay利用履歴を読み込んでいます。";
  }
  try {
    if (useAccountPreview) {
      if (historyRequestIsCurrent(requestState, requestId, operationUid)) {
        applyHistoryResponse(previewHistory(isGoogleLinked()), { append: false });
      }
      return true;
    }
    const request = {
      action: "get_anju_pay_wallet",
      expectedUid: operationUid,
      limit: ANJU_PAY_HISTORY_PAGE_SIZE,
    };
    if (append && requestState.historyNextCursor !== null) {
      request.cursor = requestState.historyNextCursor;
    }
    const response = await economyActionCallable(request);
    requireOperationUid(operationUid);
    if (!historyRequestIsCurrent(requestState, requestId, operationUid)) return false;
    applyHistoryResponse(response.data, { append });
    return true;
  } catch (error) {
    if (historyRequestIsCurrent(requestState, requestId, operationUid)) {
      if (isAccountAccessError(error)) requestState.accessIssue = true;
      requestState.historyError = friendlyError(error, "AnjuPay利用履歴を読み込めませんでした。");
    }
    return false;
  } finally {
    if (historyRequestIsCurrent(requestState, requestId, operationUid)) {
      requestState.historyLoading = false;
      if (showLoading) {
        render({ focus: false });
        const liveStatus = document.querySelector(".account-live-status");
        if (liveStatus && !requestState.historyError) {
          liveStatus.textContent = "AnjuPay利用履歴を更新しました。";
        }
        window.setTimeout(() => {
          if (!active || state !== requestState) return;
          const target = document.querySelector(`#${focusTargetId}`)
            || document.querySelector("#anjuPayHistoryReload");
          target?.focus({ preventScroll: true });
        }, 0);
      }
    }
  }
}

function currentSeasonKey() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}`;
}

function tierForLevel(level) {
  return PATRON_TIERS.find((tier) => tier.level === Number(level)) || PATRON_TIERS[0];
}

function tierForSpent(spent) {
  return [...PATRON_TIERS].reverse().find((tier) => spent >= tier.threshold) || PATRON_TIERS[0];
}

function normalizePatronage(value) {
  const seasonKey = currentSeasonKey();
  const sameSeason = String(value?.seasonKey || "") === seasonKey;
  const seasonSpent = sameSeason
    ? Math.max(0, Math.min(5_000, Math.floor(Number(value?.seasonSpent || 0))))
    : 0;
  const tier = tierForSpent(seasonSpent);
  return {
    seasonKey,
    seasonSpent,
    oshijoSeasonSpent: sameSeason
      ? Math.min(seasonSpent, patronMetric(value?.oshijoSeasonSpent, 5_000))
      : 0,
    tier: tier.level,
    tierId: tier.id,
    tierLabel: tier.label,
    lifetimeSpent: Math.max(0, Math.floor(Number(value?.lifetimeSpent || 0))),
    oshijoLifetimeSpent: patronMetric(value?.oshijoLifetimeSpent),
  };
}

function patronMetric(value, maximum = PATRON_METRIC_MAX) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(maximum, Math.trunc(number)));
}

function patronSeasonKey(value) {
  const seasonKey = String(value || "");
  return /^\d{4}-(?:0[1-9]|1[0-2])$/.test(seasonKey) ? seasonKey : currentSeasonKey();
}

function normalizePatronFund(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const voteSource = source.votes && typeof source.votes === "object" && !Array.isArray(source.votes)
    ? source.votes
    : {};
  const activePolicy = PATRON_POLICY_IDS.has(String(source.activePolicy || ""))
    ? String(source.activePolicy)
    : "balanced";
  const viewerVote = PATRON_POLICY_IDS.has(String(source.viewerVote || ""))
    ? String(source.viewerVote)
    : "";
  return {
    seasonKey: patronSeasonKey(source.seasonKey),
    contributed: patronMetric(source.contributed),
    burned: patronMetric(source.burned),
    budget: patronMetric(source.budget),
    subsidyPaid: patronMetric(source.subsidyPaid),
    remaining: patronMetric(source.remaining),
    supportedDeals: patronMetric(source.supportedDeals),
    activePolicy,
    votes: {
      balanced: patronMetric(voteSource.balanced),
      discovery: patronMetric(voteSource.discovery),
      trust: patronMetric(voteSource.trust),
    },
    viewerVote,
  };
}

function normalizePatronImpact(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const recommendationLimit = patronMetric(source.recommendationLimit, 100);
  return {
    contributed: patronMetric(source.contributed),
    recommendedShopCount: Math.min(
      recommendationLimit,
      patronMetric(source.recommendedShopCount, 10_000),
    ),
    recommendationLimit,
  };
}

function normalizeOshijoPatronEligibility(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const minimumSales = Math.max(1, patronMetric(source.minimumSales, 1_000) || 5);
  const minimumUniqueBuyers = Math.max(
    1,
    patronMetric(source.minimumUniqueBuyers, 1_000) || 3,
  );
  const netProceeds = patronMetric(source.netProceeds);
  const proceedsUsed = Math.min(netProceeds, patronMetric(source.proceedsUsed));
  return {
    seasonKey: patronSeasonKey(source.seasonKey),
    popular: source.popular === true,
    salesCount: patronMetric(source.salesCount),
    uniqueBuyers: patronMetric(source.uniqueBuyers),
    netProceeds,
    proceedsUsed,
    availableProceeds: Math.min(
      netProceeds - proceedsUsed,
      patronMetric(source.availableProceeds),
    ),
    minimumSales,
    minimumUniqueBuyers,
    canUpgrade: source.canUpgrade === true,
  };
}

function applyPatronEconomyResponse(targetState, responseData) {
  targetState.patronFund = normalizePatronFund(responseData?.patronFund);
  targetState.patronImpact = normalizePatronImpact(responseData?.patronImpact);
  targetState.oshijoPatron = normalizeOshijoPatronEligibility(
    responseData?.oshijoPatron
      || responseData?.oshijoPatronEligibility
      || responseData?.patronEligibility,
  );
}

function resetPatronEconomyState(targetState = state) {
  targetState.patronFund = normalizePatronFund(null);
  targetState.patronImpact = normalizePatronImpact(null);
  targetState.oshijoPatron = normalizeOshijoPatronEligibility(null);
}

function isGoogleLinked(user = state.user) {
  return Boolean(user?.providerData?.some((provider) => provider?.providerId === "google.com"));
}

function requireCurrentAccount({ google = false, anonymous = false } = {}) {
  if (useAccountPreview) return state.user;
  const current = assertHariaiUser();
  if (!current || !state.user || current.uid !== state.user.uid) {
    throw new Error("ログイン状態が別のタブで変わりました。画面を開き直してから操作してください。");
  }
  if (google && !isGoogleLinked(current)) {
    throw new Error("Google保護状態を確認できません。画面を開き直してください。");
  }
  if (anonymous && current.isAnonymous !== true) {
    throw new Error("コードの復元先には、新しいゲストデータを使用してください。");
  }
  return current;
}

function requireOperationUid(uid) {
  if (!useAccountPreview && auth.currentUser?.uid !== uid) {
    throw new Error("操作中にログイン状態が変わりました。新しいアカウント情報を読み直してください。");
  }
}

function detachTransferCode() {
  state.transferCode = "";
  state.transferExpiresAt = 0;
}

function clearTransferCode() {
  detachTransferCode();
  try {
    sessionStorage.removeItem(TRANSFER_SESSION_KEY);
  } catch {
    // Session storage can be unavailable in hardened privacy modes.
  }
}

function persistTransferCode() {
  if (!state.user?.uid || !state.transferCode || state.transferExpiresAt <= Date.now()) return;
  try {
    sessionStorage.setItem(TRANSFER_SESSION_KEY, JSON.stringify({
      uid: state.user.uid,
      code: state.transferCode,
      expiresAt: state.transferExpiresAt,
    }));
  } catch {
    // The visible code remains usable even when this convenience storage is unavailable.
  }
}

function restoreTransferCode(uid) {
  detachTransferCode();
  try {
    const saved = JSON.parse(sessionStorage.getItem(TRANSFER_SESSION_KEY) || "null");
    if (saved?.uid === uid && typeof saved.code === "string" && Number(saved.expiresAt) > Date.now()) {
      state.transferCode = saved.code;
      state.transferExpiresAt = Number(saved.expiresAt);
      return;
    }
    if (saved) sessionStorage.removeItem(TRANSFER_SESSION_KEY);
  } catch {
    try {
      sessionStorage.removeItem(TRANSFER_SESSION_KEY);
    } catch {
      // Ignore storage cleanup failures.
    }
  }
}

function maskedEmail(user = state.user) {
  const email = String(user?.providerData?.find((provider) => provider?.providerId === "google.com")?.email || "");
  const [name, domain] = email.split("@");
  if (!name || !domain) return "";
  return `${name.slice(0, 2)}${name.length > 2 ? "•••" : ""}@${domain}`;
}

function accountKind() {
  if (isGoogleLinked()) return "protected";
  if (state.user && state.user.isAnonymous === false) return "transferred";
  return "guest";
}

function setAccountChrome() {
  const status = document.querySelector(".status-dot");
  const privacy = document.querySelector(".privacy-badge");
  const footerItems = document.querySelectorAll(".site-footer span");
  if (status) status.innerHTML = "<i></i> ANJUPAY WALLET";
  if (privacy) privacy.textContent = "スタジアム内専用";
  if (footerItems[0]) footerItems[0].textContent = "ANJUPAY WALLET + ACCOUNT PROTECTION";
  if (footerItems[1]) footerItems[1].textContent = "現金購入・換金・自由送金・ゲーム外利用は今後も追加しません";
}

function modesAreActive() {
  return Boolean(
    window.HariaiOnline?.isActive?.()
    || window.HariaiStrategy?.isActive?.()
    || window.HariaiAiTextTraining?.isActive?.()
    || window.HariaiRouletteTraining?.isActive?.()
    || window.HariaiTribute?.isActive?.()
    || window.HariaiMarket?.isActive?.()
    || window.HariaiFleaMarket?.isActive?.(),
  );
}

async function ensureUser() {
  return ensureHariaiUser();
}

async function loadAccountData({ notice = "" } = {}) {
  const requestState = state;
  const requestId = ++requestState.accountRequestId;
  let operationUid = "";
  const requestIsCurrent = () => active && state === requestState
    && requestState.accountRequestId === requestId
    && (!operationUid || useAccountPreview
      || (auth.currentUser?.uid === operationUid && requestState.user?.uid === operationUid));
  if (useAccountPreview) {
    const protectedPreview = previewKind === "protected";
    requestState.user = {
      uid: "local-account-preview",
      isAnonymous: !protectedPreview,
      providerData: protectedPreview ? [{ providerId: "google.com", email: "player@example.com" }] : [],
    };
    requestState.balance = protectedPreview ? 6_400 : 2_100;
    requestState.patron = normalizePatronage(protectedPreview
      ? { seasonKey: currentSeasonKey(), seasonSpent: 1_500, lifetimeSpent: 4_800 }
      : null);
    applyPatronEconomyResponse(requestState, protectedPreview ? {
      patronFund: {
        seasonKey: currentSeasonKey(),
        contributed: 1_600,
        burned: 6_400,
        budget: 1_600,
        subsidyPaid: 620,
        remaining: 980,
        supportedDeals: 48,
        activePolicy: "balanced",
        votes: { balanced: 18, discovery: 12, trust: 9 },
        viewerVote: "balanced",
      },
      patronImpact: {
        contributed: 300,
        recommendedShopCount: 1,
        recommendationLimit: 2,
      },
      oshijoPatron: {
        seasonKey: currentSeasonKey(),
        popular: true,
        salesCount: 8,
        uniqueBuyers: 5,
        netProceeds: 6_100,
        proceedsUsed: 1_500,
        availableProceeds: 4_600,
        minimumSales: 5,
        minimumUniqueBuyers: 3,
        canUpgrade: true,
      },
    } : null);
    resetHistoryState();
    await loadAnjuPayHistory();
    if (!requestIsCurrent()) return false;
    if (protectedPreview) clearTransferCode();
    else restoreTransferCode(requestState.user.uid);
    requestState.loading = false;
    requestState.notice = notice;
    render();
    return true;
  }
  requestState.loading = true;
  requestState.error = "";
  requestState.balanceError = "";
  requestState.accessIssue = false;
  requestState.balance = null;
  resetHistoryState();
  render();
  const previousUid = requestState.user?.uid || "";
  try {
    const user = await ensureUser();
    if (!requestIsCurrent()) return false;
    requestState.user = user;
    operationUid = user.uid;
    restoreSwitchNotice(user);
    // A slow return-session lookup must not delay the current wallet.
    getPreviousAccount().then(previous => {
      if (!requestIsCurrent()) return;
      requestState.previousAccount = previous;
      if (!requestState.loading) render();
    }).catch(() => {});
    if (previousUid && previousUid !== user.uid) {
      requestState.balance = null;
      requestState.patron = normalizePatronage(null);
      resetPatronEconomyState(requestState);
      resetHistoryState();
    }
    if (isGoogleLinked(user)) clearTransferCode();
    else restoreTransferCode(user.uid);
    const historyRequestId = requestState.historyRequestId;
    const response = await economyActionCallable({
      action: "initialize", expectedUid: operationUid, includeWalletHistory: true,
    });
    if (!requestIsCurrent()) return false;
    const balance = requireWalletBalance(response.data?.balance);
    requestState.patron = normalizePatronage(response.data?.patron);
    applyPatronEconomyResponse(requestState, response.data);
    if (requestState.historyRequestId === historyRequestId) {
      requestState.balance = balance;
      const page = response.data.walletHistory;
      if (page === undefined) {
        // Older functions do not yet include a first page.
        await loadAnjuPayHistory();
      } else if (Array.isArray(page?.entries) && (page.availableBalance ?? page.balance) === balance) {
        applyHistoryResponse(page);
      } else {
        requestState.historyError = "残高は確認済みです。利用履歴を再読み込みしてください。";
      }
    }
    if (!requestIsCurrent()) return false;
    requestState.notice = notice;
    return true;
  } catch (error) {
    if (!requestIsCurrent()) return false;
    requestState.balance = null;
    requestState.accessIssue = isAccountAccessError(error);
    requestState.balanceError = "残高を取得できませんでした。データが消えたとは限りません。時間を置いて再読み込みしてください。";
    requestState.patron = normalizePatronage(null);
    resetPatronEconomyState(requestState);
    resetHistoryState();
    throw error;
  } finally {
    if (requestIsCurrent()) {
      requestState.loading = false;
      render();
    }
  }
}

function requireWalletBalance(value) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 || value > ANJU_PAY_MAX_BALANCE) {
    throw new Error("残高を確認できませんでした。再読み込みしてください。");
  }
  return value;
}

function walletBalanceIsKnown() {
  return !state.loading && Number.isSafeInteger(state.balance) && state.balance >= 0;
}

async function reloadAccountData() {
  if (state.loading || state.busyAction) return;
  const requestState = state;
  try {
    await loadAccountData();
  } catch (error) {
    if (active && state === requestState) {
      requestState.error = friendlyError(error, "アカウント情報を読み込めませんでした。");
      render();
    }
  }
}

// Authentication has already succeeded. A later token refresh or wallet read
// must not turn that success into a Google/transfer failure or repeat sign-in.
async function refreshAfterAccountSignIn(user, notice) {
  const requestState = state;
  const requestIsCurrent = () => active && state === requestState
    && auth.currentUser?.uid === user.uid && requestState.user?.uid === user.uid;
  if (!requestIsCurrent()) return;
  requestState.authNotice = notice;
  requestState.authNoticeUid = user.uid;
  requestState.notice = "";
  requestState.error = "";
  requestState.balance = null;
  requestState.balanceError = "";
  requestState.accessIssue = false;
  render();
  try {
    await user.getIdToken(true);
    if (!requestIsCurrent()) return;
    await loadAccountData();
  } catch (error) {
    if (!requestIsCurrent()) return;
    requestState.balance = null;
    requestState.balanceError = "残高を取得できませんでした。アカウントの切り替え・連携は完了しています。";
    requestState.accessIssue = isAccountAccessError(error);
    requestState.error = friendlyError(error, "残高などのアカウント情報を読み込めませんでした。");
    requestState.loading = false;
    render();
  }
}

function isAccountAccessError(error) {
  const code = String(error?.code || "");
  return code.startsWith("appCheck/") || code === "functions/unauthenticated";
}

function renderAccountAccessHelp() {
  if (!state.accessIssue) return "";
  return `<aside class="account-notice" aria-label="安全性確認の案内">
    <p>サイトデータやCookieは削除しないでください。ログイン情報が失われることがあります。</p>
    <p>まずページ全体を再読み込みしてください。改善しない場合は、このサイトで通信を遮断する拡張機能やブラウザ設定を確認し、時間を置いてお試しください。</p>
    <p>Google連携や引き継ぎの完了が上に表示されている場合、その操作をやり直す必要はありません。</p>
    <button class="button button-primary" type="button" id="accountPageReload" ${state.busyAction ? "disabled" : ""}>ページ全体を再読み込み</button>
  </aside>`;
}

function renderAccountStatus() {
  const kind = accountKind();
  const status = kind === "protected"
    ? {
      className: "is-protected",
      eyebrow: "GOOGLE PROTECTED",
      title: "ゲームデータは保護済みです",
      copy: `${maskedEmail() || "Googleアカウント"}で別端末から同じデータを開けます。`,
      icon: "✓",
    }
    : kind === "transferred"
      ? {
        className: "is-transferred",
        eyebrow: "TRANSFERRED GUEST",
        title: "引き継ぎコードで復元しました",
        copy: "この端末では利用できますが、Googleで保護すると再復元が簡単になります。",
        icon: "↗",
      }
      : {
        className: "is-guest",
        eyebrow: "GUEST DATA",
        title: "現在はゲストデータです",
        copy: "サイトデータを削除すると、AnjuPay残高・購入品・戦績を復元できません。",
        icon: "!",
      };
  const pendingChoice = state.pendingGoogleCredential
    ? `<div class="account-collision" role="alert">
        <strong>このGoogleアカウントには既存のゲームデータがあります</strong>
        <p>現在のゲストデータと自動合算はしません。既存データを開く場合だけ切り替えてください。</p>
        <div><button class="button button-primary" type="button" id="accountUseExistingGoogle">既存のGoogleデータを開く</button>
        <button class="button button-ghost" type="button" id="accountCancelGoogleChoice">現在のゲストデータへ戻る</button></div>
      </div>`
    : "";
  const actions = kind === "protected"
    ? `<div class="account-protected-note"><span>PRIVATE</span><p>Googleの名前・メールアドレスはゲーム内表示名やランキングへ使用しません。</p></div>
       <button class="button button-ghost" type="button" id="accountRestoreGoogle" ${state.busyAction ? "disabled" : ""}>別のGoogleデータへ切り替える</button>`
    : `<div class="account-auth-actions">
        <button class="button button-primary" type="button" id="accountProtectGoogle" ${state.busyAction ? "disabled" : ""}>${state.busyAction === "protect" ? "Googleへ接続中…" : "Googleでこのデータを保護"}</button>
        <button class="button button-ghost" type="button" id="accountRestoreGoogle" ${state.busyAction ? "disabled" : ""}>${state.busyAction === "restore" ? "復元中…" : "別端末のGoogleデータを復元"}</button>
      </div>`;
  return `<section class="account-protection-card ${status.className}">
    <div class="account-status-icon" aria-hidden="true">${escapeHtml(status.icon)}</div>
    <div class="account-status-copy"><span>${escapeHtml(status.eyebrow)}</span><h2>${escapeHtml(status.title)}</h2><p>${escapeHtml(status.copy)}</p>${actions}
      <p class="account-device-local-note">切り替えでは残高・購入品・実績・戦績を合算・削除しません。Google連携もそれぞれのデータに残ります。プロフィール画像、対戦画像・音声、端末設定はこの端末だけに残ります。</p>
      ${state.previousAccount ? `<aside class="account-notice"><p>このブラウザに、直前のログイン情報を保存しています。</p><button class="button button-ghost" type="button" id="accountReturnPrevious" ${state.busyAction ? "disabled" : ""}>切り替え前のデータへ戻る</button><p>保存はこのURL・ブラウザの直前1件です。次の切り替えで入れ替わります。サイトデータの削除や認証の失効後は戻れないため、大切なデータはGoogleで保護してください。</p></aside>` : ""}
    </div>
    ${pendingChoice}
  </section>`;
}

// VALUE MARKET パトロンと循環基金は、推し値市場の終了（2026年10月）にあわせて受付を終えた。
// お貢ぎ牧場の牧場基金も2026年10月に終わり、管理人の金庫に変わった。ここでは獲得済みの記録だけを表示する。
function renderPatronage() {
  const patron = state.patron;
  const currentTier = tierForLevel(patron.tier);
  return `<section class="account-patron-section is-closed" id="accountPatronSection" tabindex="-1" aria-labelledby="accountPatronTitle">
    <div class="account-section-head"><div><span class="eyebrow">ANJUPAY PATRONAGE</span><h2 id="accountPatronTitle">VALUE MARKET パトロン（終了）</h2>
      <p>推し値市場の終了にあわせ、パトロン還元と循環基金は2026年10月で受付を終えました。お貢ぎ牧場の牧場基金も同じ月に終わり、管理人の金庫に変わりました。</p></div>
      <div class="patron-current-badge tier-${currentTier.id}"><span>${currentTier.icon}</span><small>RECORD</small><strong>${currentTier.label}</strong></div></div>
    <p class="account-fine-print">これまでの累計支援 ${formatAnjuPay(patron.lifetimeSpent)} と獲得したバッジの記録は残ります。基金へ還元したAnjuPayの払い戻しはありません。</p>
    <button class="button button-ghost button-small" type="button" id="accountOpenTributeVault">お貢ぎ牧場の金庫を見る</button>
  </section>`;
}

function transferCountdownText() {
  if (!state.transferCode || !state.transferExpiresAt) return "";
  const remaining = Math.max(0, state.transferExpiresAt - Date.now());
  if (!remaining) return "期限切れ";
  const minutes = Math.floor(remaining / 60_000);
  const seconds = Math.floor((remaining % 60_000) / 1000);
  return `残り ${minutes}:${String(seconds).padStart(2, "0")}`;
}

function renderTransfer() {
  const codePanel = state.transferCode
    ? `<div class="transfer-code-result">
        <span>ONE-TIME CODE</span><strong>${escapeHtml(state.transferCode)}</strong>
        <div><time id="transferCodeCountdown">${transferCountdownText()}</time><button class="button button-ghost button-small" type="button" id="copyTransferCode">コードをコピー</button><button class="button button-danger button-small" type="button" id="cancelTransferCode">コードを無効化</button></div>
      </div>`
    : "";
  const canCreate = !isGoogleLinked();
  const sourcePanel = canCreate
    ? `<p>16文字・1回限り・10分間有効です。新しく発行すると前のコードは無効になります。</p>
        <button class="button button-cyan" type="button" id="createTransferCode" ${state.busyAction || state.transferCode ? "disabled" : ""}>${state.busyAction === "create-code" ? "発行中…" : state.transferCode ? "発行済み" : "引き継ぎコードを発行"}</button>${codePanel}`
    : `<div class="transfer-protected-note">このデータはGoogleで保護済みです。別端末ではGoogleから復元できるため、コードは発行しません。</div>`;
  return `<section class="account-transfer-section">
    <div class="account-section-head"><div><span class="eyebrow">OPTIONAL DEVICE HANDOFF</span><h2>使い捨て引き継ぎコード</h2>
      <p>Googleを使わず、コード発行元のデータへ切り替える方法です。新URLでプレイ済み・Google連携済みでも入力できます。</p></div></div>
    <div class="account-transfer-grid">
      <article><span>OLD DEVICE</span><h3>このデータからコードを発行</h3>${sourcePanel}</article>
      <article><span>NEW DEVICE</span><h3>コードで同じデータを開く</h3><p>現在この端末で使っているデータとは合算せず、確認後に発行元のデータへ切り替えます。</p>
        <form id="redeemTransferForm"><label for="transferCodeInput">引き継ぎコード</label><input id="transferCodeInput" maxlength="19" inputmode="text" autocomplete="one-time-code" placeholder="XXXX-XXXX-XXXX-XXXX" required />
          <button class="button button-primary" ${state.busyAction ? "disabled" : ""}>${state.busyAction === "redeem-code" ? "引き継ぎ中…" : "コードで復元"}</button></form>
      </article>
    </div>
    <p class="account-fine-print">コードを知った人はゲームデータへアクセスできます。SNSやチャットへ投稿しないでください。復元後も元端末は自動ログアウトされません。</p>
  </section>`;
}

function renderAnjuPayPolicy() {
  return `<section class="anju-pay-policy" aria-labelledby="anjuPayPolicyTitle">
    <div class="anju-pay-policy-mark" aria-hidden="true">A</div>
    <div><span class="eyebrow">IN-STADIUM CURRENCY</span><h2 id="anjuPayPolicyTitle">貼り合いスタジアムの中だけで使えるAnjuPay</h2>
      <p>対戦やミッションで稼ぎ、AnjuPayストア、お貢ぎ牧場、対戦後の応援など、ゲーム内で用意された用途に使うゲーム内通貨です。</p>
      <strong>現金での購入・チャージ、換金、自由送金、ゲーム外での利用には対応せず、今後も追加しません。</strong>
    </div>
  </section>`;
}

function renderAnjuPayQuickActions() {
  return `<nav class="anju-pay-quick-actions" aria-label="AnjuPayの主な使い方">
    <button type="button" data-anju-pay-destination="missions"><span aria-hidden="true">＋</span><small>稼ぐ</small><strong>デイリーミッション</strong></button>
    <button type="button" data-anju-pay-destination="shop"><span aria-hidden="true">◇</span><small>使う</small><strong>AnjuPayストア</strong></button>
    <button type="button" data-anju-pay-destination="market"><span aria-hidden="true">↔</span><small>記録を見る</small><strong>旧推し値市場</strong></button>
    <button type="button" data-anju-pay-destination="patron"><span aria-hidden="true">◆</span><small>実績を見る</small><strong>旧市場パトロン</strong></button>
  </nav>`;
}

function renderHistoryEntry(entry) {
  const opening = entry.category === "opening";
  const amount = opening ? entry.openingBalance : entry.delta;
  const amountText = formatAnjuPay(amount, { sign: !opening });
  const detail = historyDetail(entry);
  const balanceAfter = entry.balanceAfter === null
    ? ""
    : `<small>反映後 ${formatAnjuPay(entry.balanceAfter)}</small>`;
  const dateTime = historyDateTime(entry.occurredAt);
  return `<li class="anju-pay-history-entry is-${entry.category} ${amount > 0 ? "is-positive" : amount < 0 ? "is-negative" : "is-neutral"}">
    <div class="anju-pay-history-icon" aria-hidden="true">${entry.category === "earn" ? "＋" : entry.category === "spend" ? "－" : entry.category === "market" ? "↔" : entry.category === "flea" ? "◇" : entry.category === "tip" ? "♡" : "A"}</div>
    <div class="anju-pay-history-copy"><div><time${dateTime ? ` datetime="${escapeHtml(dateTime)}"` : ""}>${escapeHtml(formatHistoryTime(entry.occurredAt))}</time><span>${escapeHtml(ANJU_PAY_STATUS_LABELS[entry.status] || "反映済み")}</span></div>
      <strong>${escapeHtml(historyLabel(entry))}</strong>${detail ? `<p>${escapeHtml(detail)}</p>` : ""}</div>
    <div class="anju-pay-history-amount"><strong>${escapeHtml(amountText)}</strong>${balanceAfter}</div>
  </li>`;
}

function renderAnjuPayHistory() {
  const startedAt = state.historyStartedAt
    || state.historyEntries.find((entry) => entry.category === "opening")?.occurredAt
    || 0;
  const headingMeta = startedAt
    ? `記録開始 ${escapeHtml(formatHistoryTime(startedAt))}`
    : "記録開始日時を確認中";
  let content = "";
  if (state.historyAvailable === false) {
    content = `<div class="anju-pay-history-state"><strong>利用履歴を準備しています</strong><p>AnjuPay残高と既存機能は通常どおり利用できます。履歴の記録が有効になると、開始残高から表示します。</p></div>`;
  } else if (!state.historyEntries.length && state.historyLoading) {
    content = `<div class="anju-pay-history-state"><div class="loader"></div><strong>利用履歴を読み込んでいます</strong></div>`;
  } else if (!state.historyEntries.length && state.historyError) {
    content = `<div class="anju-pay-history-state is-error"><strong>利用履歴を読み込めませんでした</strong><p>${escapeHtml(state.historyError)}</p></div>`;
  } else if (!state.historyEntries.length) {
    content = `<div class="anju-pay-history-state"><strong>この期間の履歴はありません</strong><p>次にAnjuPay残高が動くと、ここへ記録されます。</p></div>`;
  } else {
    content = `<ol class="anju-pay-history-list" aria-label="AnjuPay利用履歴、新しい順">${state.historyEntries.map(renderHistoryEntry).join("")}</ol>`;
  }
  const reloadLabel = state.historyLoading ? "読み込み中…" : "再読み込み";
  const liveMessage = state.historyLoading
    ? "AnjuPay利用履歴を読み込んでいます。"
    : state.historyError
      ? "AnjuPay利用履歴の読み込みでエラーが発生しました。"
      : "";
  return `<section class="anju-pay-history-section" aria-labelledby="anjuPayHistoryTitle">
    <div class="account-section-head anju-pay-history-head"><div><span class="eyebrow">ANJUPAY ACTIVITY</span><h2 id="anjuPayHistoryTitle">AnjuPay利用履歴</h2>
      <p>残高の増減を新しい順に表示します。${headingMeta}。</p></div>
      <button class="button button-ghost button-small" type="button" id="anjuPayHistoryReload" ${state.historyLoading ? "disabled" : ""}>${reloadLabel}</button></div>
    <div>${content}</div>
    <p class="account-live-status" role="status" aria-live="polite">${escapeHtml(liveMessage)}</p>
    ${state.historyError && state.historyEntries.length ? `<p class="anju-pay-history-inline-error" role="alert">${escapeHtml(state.historyError)}</p>` : ""}
    ${state.historyHasMore ? `<button class="button button-ghost anju-pay-history-more" type="button" id="anjuPayHistoryMore" ${state.historyLoading ? "disabled" : ""}>${state.historyLoading ? "読み込み中…" : "さらに前の履歴を表示"}</button>` : ""}
    <p class="anju-pay-history-boundary"><strong>履歴の範囲について</strong> 記録開始より前の増減をさかのぼった完全な履歴はありません。開始時点の残高を1件記録し、それ以降の増減をすべて保存します。</p>
  </section>`;
}

function render({ focus = true } = {}) {
  if (!active) return;
  const authNotice = state.authNotice && state.authNoticeUid === state.user?.uid
    ? `<div class="account-notice" data-account-auth-notice role="status">${escapeHtml(state.authNotice)}</div>` : "";
  if (state.loading) {
    appRoot.innerHTML = `<section class="screen account-screen account-loading">${authNotice}<div class="loader"></div><span class="eyebrow">ANJUPAY WALLET</span><h1>AnjuPayウォレットを確認しています</h1><p>残高、利用履歴、データ保護状態を読み込んでいます。</p></section>`;
    return;
  }
  const kind = accountKind();
  appRoot.innerHTML = `<section class="screen account-screen">
    ${authNotice}
    <div class="account-hero">
      <div><span class="eyebrow">ANJUPAY WALLET</span><h1>AnjuPayウォレット</h1><p>貼り合いスタジアムで稼いだ価値を、残高と利用履歴で確かめられます。</p></div>
      <div class="account-wallet"><span>${kind === "protected" ? "PROTECTED ANJUPAY" : kind === "transferred" ? "TRANSFERRED ANJUPAY" : "GUEST ANJUPAY"}</span><strong>${formatAnjuPayNumber(state.balance)} <small>${ANJU_PAY_UNIT}</small></strong><em>${walletBalanceIsKnown() ? "利用可能残高" : "残高は未確認です"}</em>${state.balanceError ? `<p role="status">${escapeHtml(state.balanceError)}</p>` : ""}${!walletBalanceIsKnown() ? `<button class="button button-primary button-small" type="button" id="accountReload" ${state.busyAction ? "disabled" : ""}>残高を再読み込み</button>` : ""}<button class="button button-ghost button-small" type="button" id="accountBackHome">トップへ戻る</button></div>
    </div>
    ${state.notice ? `<div class="account-notice" role="status">${escapeHtml(state.notice)}</div>` : ""}
    ${state.error ? `<div class="account-error" role="alert">${escapeHtml(state.error)}</div>` : ""}
    ${renderAccountAccessHelp()}
    ${renderAnjuPayPolicy()}
    ${renderAnjuPayQuickActions()}
    ${renderAnjuPayHistory()}
    ${renderAccountStatus()}
    ${renderPatronage()}
    ${renderTransfer()}
  </section>`;
  bindEvents();
  updateCountdown();
  if (focus) appRoot.focus({ preventScroll: true });
}

function friendlyError(error, fallback) {
  const message = accountErrorMessage(error, fallback);
  const diagnosticId = error?.details?.diagnosticId;
  return typeof diagnosticId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(diagnosticId)
    ? `${message} お問い合わせ番号: ${diagnosticId}` : message;
}

function accountErrorMessage(error, fallback) {
  const code = String(error?.code || "");
  if (code.startsWith("appCheck/")) return "ブラウザの安全性確認が通らず、処理を続けられませんでした。ページ全体を再読み込みしてお試しください。";
  // Callable 401 does not identify which token was rejected. Never claim that
  // an account was lost, or that App Check definitely caused this response.
  if (code === "functions/unauthenticated") return "ログイン状態またはブラウザの安全性を確認できず、処理を続けられませんでした。ページ全体を再読み込みしてお試しください。";
  if (code === "functions/unavailable" || code === "functions/deadline-exceeded" || code === "auth/network-request-failed") return "通信に失敗しました。接続を確認してから、もう一度お試しください。";
  if (code.includes("popup-closed-by-user") || code.includes("cancelled-popup-request")) return "Google認証をキャンセルしました。";
  if (code.includes("popup-blocked")) return "Google認証のポップアップがブロックされました。ブラウザ設定を確認してください。";
  if (code.includes("operation-not-allowed")) return "Firebase AuthenticationでGoogleログインを有効にしてください。";
  if (code.includes("unauthorized-domain")) return "この公開ドメインをFirebase Authenticationの承認済みドメインへ追加してください。";
  if (code.includes("resource-exhausted")) return "操作回数が多すぎます。表示された時間をおいてください。";
  return error?.message || fallback;
}

async function protectWithGoogle() {
  if (state.busyAction || isGoogleLinked()) return;
  try {
    requireCurrentAccount();
  } catch (error) {
    state.error = friendlyError(error, "ログイン状態を確認できませんでした。");
    render();
    return;
  }
  state.busyAction = "protect";
  state.error = "";
  state.authNotice = "";
  state.accessIssue = false;
  state.pendingGoogleCredential = null;
  render();
  try {
    if (useAccountPreview) {
      state.user = { ...state.user, isAnonymous: false, providerData: [{ providerId: "google.com", email: "player@example.com" }] };
      clearTransferCode();
      state.notice = "Google保護のプレビュー状態へ切り替えました。";
      return;
    }
    const user = requireCurrentAccount();
    const result = await runHariaiAccountTransition(() => linkWithPopup(user, googleProvider, browserPopupRedirectResolver));
    state.user = result.user;
    await refreshAfterAccountSignIn(result.user, "Google連携が完了しました。現在のデータをそのまま保護しました。");
  } catch (error) {
    const credential = GoogleAuthProvider.credentialFromError(error);
    if (credential && ["auth/credential-already-in-use", "auth/email-already-in-use"].includes(error?.code)) {
      state.pendingGoogleCredential = credential;
      state.error = "";
    } else {
      state.accessIssue = isAccountAccessError(error);
      state.error = friendlyError(error, "Googleでデータを保護できませんでした。");
    }
  } finally {
    state.busyAction = "";
    render();
  }
}

function confirmAccountSwitch(destination) {
  const balance = walletBalanceIsKnown() ? formatAnjuPay(state.balance) : "未確認";
  const current = maskedEmail() || "Google未連携のデータ";
  return window.confirm(`現在：${current}（AnjuPay残高 ${balance}）\n切り替え先：${destination}\n\n残高・購入品・実績・戦績は合算・削除しません。現在のGoogle連携も変更しません。\n直前のログイン情報をこのURL・ブラウザに1件保存します。サイトデータの削除や認証の失効後は戻れない場合があります。\n\n切り替えますか？`);
}

function reloadAfterAccountSwitch(user, notice) {
  // Discard all game modules' cached state before any further play.
  try {
    sessionStorage.setItem("hariai-account-switch-notice-v1", JSON.stringify({ uid: user.uid, notice, at: Date.now() }));
  } catch { /* The persisted Firebase session is already authoritative. */ }
  const destination = new URL(location.href);
  destination.pathname = "/";
  destination.hash = "";
  destination.searchParams.set("account", "1");
  window.location.replace(destination.href);
}

function restoreSwitchNotice(user) {
  try {
    const saved = JSON.parse(sessionStorage.getItem("hariai-account-switch-notice-v1") || "null");
    sessionStorage.removeItem("hariai-account-switch-notice-v1");
    if (saved?.uid === user.uid && Date.now() - saved.at < 60_000 && typeof saved.notice === "string") {
      state.authNotice = saved.notice;
      state.authNoticeUid = user.uid;
    }
  } catch { /* Optional success message only; never changes identity. */ }
}

async function switchGoogleAccount() {
  if (state.busyAction) return;
  let operationUid;
  try { operationUid = requireCurrentAccount().uid; } catch (error) {
    state.error = friendlyError(error, "ログイン状態を確認できませんでした。"); render(); return;
  }
  state.busyAction = "restore";
  state.error = "";
  state.accessIssue = false;
  render();
  try {
    const selected = await selectGoogleAccount(googleProvider);
    requireOperationUid(operationUid);
    if (selected.user.uid === operationUid) {
      state.notice = "選択したGoogleアカウントのデータをすでに使用しています。";
      return;
    }
    if (!confirmAccountSwitch(`${maskedEmail(selected.user) || "選択したGoogleアカウント"}のデータ`)) return;
    const result = await runSafeAccountSwitch(operationUid, () => useSelectedAccount(selected.user));
    reloadAfterAccountSwitch(result.user, "Googleで保護済みのアカウントへの切り替えが完了しました。");
  } catch (error) {
    state.accessIssue = isAccountAccessError(error);
    state.error = friendlyError(error, "Googleデータへ切り替えられませんでした。");
  } finally { state.busyAction = ""; render(); }
}

async function returnPreviousAccount() {
  if (state.busyAction || !state.previousAccount) return;
  const previous = state.previousAccount;
  let operationUid;
  try { operationUid = requireCurrentAccount().uid; } catch (error) {
    state.error = friendlyError(error, "ログイン状態を確認できませんでした。"); render(); return;
  }
  if (!confirmAccountSwitch(`${maskedEmail(previous) || "このブラウザに保存した直前のアカウント"}のデータ`)) return;
  state.busyAction = "restore";
  state.error = "";
  state.accessIssue = false;
  render();
  try {
    await previous.getIdToken(true);
    const saved = await getPreviousAccount();
    if (saved?.uid !== previous.uid) throw new Error("保存されたログイン情報が変わりました。ページを再読み込みしてください。");
    const result = await runSafeAccountSwitch(operationUid, () => useSelectedAccount(previous));
    reloadAfterAccountSwitch(result.user, "切り替え前のデータへの復元が完了しました。");
  } catch (error) {
    state.accessIssue = isAccountAccessError(error);
    state.error = friendlyError(error, "切り替え前のデータを開けませんでした。");
  } finally { state.busyAction = ""; render(); }
}

async function restoreWithGoogle() {
  if (state.busyAction) return;
  if (isGoogleLinked() && !useAccountPreview) return switchGoogleAccount();
  try {
    requireCurrentAccount();
  } catch (error) {
    state.error = friendlyError(error, "ログイン状態を確認できませんでした。");
    render();
    return;
  }
  if (!confirmAccountSwitch("旧URLなどで保護したGoogleアカウントのデータ（未連携のGoogleを選ぶと現在のデータを保護します）")) return;
  state.busyAction = "restore";
  state.error = "";
  state.authNotice = "";
  state.accessIssue = false;
  render();
  try {
    if (useAccountPreview) {
      state.user = { ...state.user, isAnonymous: false, providerData: [{ providerId: "google.com", email: "restored@example.com" }] };
      state.balance = 6_400;
      state.patron = normalizePatronage({ seasonKey: currentSeasonKey(), seasonSpent: 1_500, lifetimeSpent: 4_800 });
      applyPatronEconomyResponse(state, {
        patronFund: {
          seasonKey: currentSeasonKey(),
          contributed: 1_600,
          burned: 6_400,
          budget: 1_600,
          subsidyPaid: 620,
          remaining: 980,
          supportedDeals: 48,
          activePolicy: "balanced",
          votes: { balanced: 18, discovery: 12, trust: 9 },
          viewerVote: "balanced",
        },
        patronImpact: { contributed: 300, recommendedShopCount: 1, recommendationLimit: 2 },
      });
      applyHistoryResponse(previewHistory(true));
      clearTransferCode();
      state.notice = "Googleデータを復元したプレビュー状態です。";
      return;
    }
    const user = requireCurrentAccount();
    const result = await runHariaiAccountTransition(() => linkWithPopup(user, googleProvider, browserPopupRedirectResolver));
    state.user = result.user;
    await refreshAfterAccountSignIn(result.user, "このGoogleアカウントとの連携が完了しました。現在のデータをそのまま保護しました。");
  } catch (error) {
    const credential = GoogleAuthProvider.credentialFromError(error);
    if (credential && ["auth/credential-already-in-use", "auth/email-already-in-use"].includes(error?.code)) {
      state.pendingGoogleCredential = credential;
      state.error = "";
    } else {
      state.accessIssue = isAccountAccessError(error);
      state.error = friendlyError(error, "Googleデータを復元できませんでした。");
    }
  } finally {
    state.busyAction = "";
    render();
  }
}

async function useExistingGoogleData() {
  if (!state.pendingGoogleCredential || state.busyAction) return;
  let operationUid;
  try { operationUid = requireCurrentAccount().uid; } catch (error) {
    state.error = friendlyError(error, "ログイン状態を確認できませんでした。"); render(); return;
  }
  if (!confirmAccountSwitch("選択したGoogleアカウントの既存データ")) return;
  state.busyAction = "restore";
  state.error = "";
  state.authNotice = "";
  state.accessIssue = false;
  render();
  try {
    const result = await runSafeAccountSwitch(operationUid, () => signInWithCredential(auth, state.pendingGoogleCredential));
    state.pendingGoogleCredential = null;
    state.user = result.user;
    state.balance = null;
    state.patron = normalizePatronage(null);
    resetPatronEconomyState();
    resetHistoryState();
    clearTransferCode();
    reloadAfterAccountSwitch(result.user, "Googleで保護済みのアカウントへの切り替えが完了しました。");
  } catch (error) {
    state.accessIssue = isAccountAccessError(error);
    state.error = friendlyError(error, "既存のGoogleデータを開けませんでした。");
  } finally {
    state.busyAction = "";
    render();
  }
}

function newActionId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const random = crypto.getRandomValues(new Uint32Array(4));
  return [...random].map((value) => value.toString(16).padStart(8, "0")).join("");
}

async function upgradePatron(targetTier) {
  if (state.busyAction || !isGoogleLinked()) return;
  if (!walletBalanceIsKnown()) {
    state.error = "残高を確認できるまで支払いはできません。残高を再読み込みしてください。";
    render();
    return;
  }
  const requestState = state;
  let operationUid = "";
  try {
    operationUid = requireCurrentAccount({ google: true }).uid;
  } catch (error) {
    if (state === requestState) {
      requestState.error = friendlyError(error, "Google保護状態を確認できませんでした。");
      render();
    }
    return;
  }
  const target = tierForLevel(targetTier);
  const required = Math.max(0, target.threshold - requestState.patron.seasonSpent);
  if (!required || requestState.balance < required) return;
  const oshijoProgram = requestState.patron.seasonKey >= OSHIJO_PATRON_START_KEY;
  if (
    oshijoProgram
    && (
      !requestState.oshijoPatron.popular
      || requestState.oshijoPatron.availableProceeds < required
    )
  ) return;
  const fundContribution = Math.floor(required * 0.2);
  const burnedAmount = required - fundContribution;
  const sourceCopy = oshijoProgram
    ? `当月の推し嬢営業収益から${formatAnjuPay(required)}を基金へ還元し、今月の${target.label}へ昇格します。`
    : `${formatAnjuPay(required)}を払い戻しなしで支払い、今月の${target.label}へ昇格します。`;
  if (!window.confirm(`${sourceCopy} 80%（${formatAnjuPay(burnedAmount)}）は消却、20%（${formatAnjuPay(fundContribution)}）は循環基金へ入ります。続けますか？`)) return;
  requestState.busyAction = "patron";
  requestState.error = "";
  render();
  try {
    if (useAccountPreview) {
      requestState.balance -= required;
      requestState.patron = normalizePatronage({
        seasonKey: currentSeasonKey(),
        seasonSpent: target.threshold,
        lifetimeSpent: requestState.patron.lifetimeSpent + required,
        oshijoSeasonSpent: oshijoProgram
          ? requestState.patron.oshijoSeasonSpent + required
          : requestState.patron.oshijoSeasonSpent,
        oshijoLifetimeSpent: oshijoProgram
          ? requestState.patron.oshijoLifetimeSpent + required
          : requestState.patron.oshijoLifetimeSpent,
      });
      if (oshijoProgram) {
        requestState.oshijoPatron = normalizeOshijoPatronEligibility({
          ...requestState.oshijoPatron,
          proceedsUsed: requestState.oshijoPatron.proceedsUsed + required,
          availableProceeds: requestState.oshijoPatron.availableProceeds - required,
        });
      }
      requestState.patronFund = normalizePatronFund({
        ...requestState.patronFund,
        seasonKey: currentSeasonKey(),
        contributed: requestState.patronFund.contributed + fundContribution,
        burned: requestState.patronFund.burned + burnedAmount,
        budget: requestState.patronFund.budget + fundContribution,
        remaining: requestState.patronFund.remaining + fundContribution,
      });
      requestState.patronImpact = normalizePatronImpact({
        ...requestState.patronImpact,
        contributed: requestState.patronImpact.contributed + fundContribution,
        recommendationLimit: target.level,
      });
      addPreviewHistoryEntry({
        category: "spend",
        status: "posted",
        labelKey: oshijoProgram ? "oshijo_patron_upgrade" : "patron_upgrade",
        details: { targetTier: target.level },
        delta: -required,
      });
      requestState.notice = `${target.label}へ昇格したプレビュー状態です。`;
      return;
    }
    const response = await economyActionCallable({
      action: oshijoProgram ? "oshijo_patron_upgrade" : "patron_upgrade",
      targetTier: target.level,
      actionId: newActionId(),
    });
    requireOperationUid(operationUid);
    if (!active || state !== requestState) return;
    if (response.data?.outcome === "short") throw new Error("AnjuPay残高が不足しています。");
    if (response.data?.outcome === "ineligible") {
      throw new Error("今月の人気推し嬢条件をまだ満たしていません。");
    }
    if (response.data?.outcome === "short-proceeds") {
      throw new Error("基金へ還元できる今月の推し嬢営業収益が不足しています。");
    }
    requestState.balance = requireWalletBalance(response.data?.balance);
    requestState.patron = normalizePatronage(response.data?.patron);
    applyPatronEconomyResponse(requestState, response.data);
    await loadAnjuPayHistory({ force: true });
    if (!active || state !== requestState) return;
    requestState.notice = oshijoProgram
      ? `推し嬢営業収益を基金へ還元し、${target.label}の名誉バッジを獲得しました。`
      : `${target.label}へ昇格しました。市場で新しいバッジが表示されます。`;
  } catch (error) {
    if (state === requestState) {
      requestState.error = friendlyError(error, "パトロンランクを更新できませんでした。");
    }
  } finally {
    if (state === requestState) {
      requestState.busyAction = "";
      if (active) render();
    }
  }
}

async function votePatronPolicy(policyId) {
  const policy = PATRON_POLICY_OPTIONS.find((option) => option.id === String(policyId || ""));
  if (!policy || state.busyAction || state.patronFund.viewerVote === policy.id) return;
  if (!isGoogleLinked() || state.patron.tier < 1) {
    state.error = "市場政策への投票には、Google保護済みのSUPPORTER以上のパトロンランクが必要です。";
    render({ focus: false });
    return;
  }
  const requestState = state;
  let operationUid = "";
  try {
    operationUid = requireCurrentAccount({ google: true }).uid;
  } catch (error) {
    state.error = friendlyError(error, "Google保護状態を確認できませんでした。");
    render({ focus: false });
    return;
  }
  requestState.busyAction = "patron-policy";
  requestState.error = "";
  requestState.notice = "";
  render({ focus: false });
  try {
    if (useAccountPreview) {
      const votes = { ...requestState.patronFund.votes };
      const previousVote = requestState.patronFund.viewerVote;
      if (previousVote && votes[previousVote] > 0) votes[previousVote] -= 1;
      votes[policy.id] += 1;
      const activePolicy = PATRON_POLICY_OPTIONS.reduce((leading, option) => (
        votes[option.id] > votes[leading.id] ? option : leading
      ), PATRON_POLICY_OPTIONS[0]).id;
      requestState.patronFund = normalizePatronFund({
        ...requestState.patronFund,
        votes,
        activePolicy,
        viewerVote: policy.id,
      });
      requestState.notice = `「${policy.label}」へ投票したプレビュー状態です。`;
      return;
    }
    const response = await economyActionCallable({
      action: "patron_policy_vote",
      policyId: policy.id,
      actionId: newActionId(),
    });
    requireOperationUid(operationUid);
    if (!active || state !== requestState) return;
    applyPatronEconomyResponse(requestState, response.data);
    requestState.notice = `今月の市場政策「${policy.label}」へ投票しました。`;
  } catch (error) {
    if (state === requestState) {
      requestState.error = friendlyError(error, "今月の市場政策へ投票できませんでした。");
    }
  } finally {
    if (state === requestState) {
      requestState.busyAction = "";
      if (active) {
        render({ focus: false });
        window.setTimeout(() => {
          if (!active || state !== requestState) return;
          document.querySelector(`[data-patron-policy="${policy.id}"]`)?.focus({ preventScroll: true });
        }, 0);
      }
    }
  }
}

async function createTransfer() {
  if (state.busyAction || state.transferCode) return;
  let operationUid = "";
  try {
    operationUid = requireCurrentAccount().uid;
  } catch (error) {
    state.error = friendlyError(error, "ログイン状態を確認できませんでした。");
    render();
    return;
  }
  if (!window.confirm("10分間有効な使い捨てコードを発行します。コードを他人へ見せないでください。")) return;
  state.busyAction = "create-code";
  state.error = "";
  state.accessIssue = false;
  render();
  try {
    if (useAccountPreview) {
      state.transferCode = "7KMP-9RDX-W4HZ-3QCV";
      state.transferExpiresAt = Date.now() + (10 * 60 * 1000);
    } else {
      const response = await accountTransferCallable({ action: "create", expectedUid: operationUid });
      requireOperationUid(operationUid);
      state.transferCode = String(response.data?.code || "");
      state.transferExpiresAt = Number(response.data?.expiresAt || 0);
    }
    persistTransferCode();
    state.notice = "引き継ぎコードを発行しました。新しい端末で10分以内に入力してください。";
  } catch (error) {
    state.accessIssue = isAccountAccessError(error);
    state.error = friendlyError(error, "引き継ぎコードを発行できませんでした。");
  } finally {
    state.busyAction = "";
    render();
  }
}

async function cancelTransfer() {
  if (state.busyAction || !state.transferCode) return;
  let operationUid = "";
  try {
    operationUid = requireCurrentAccount().uid;
  } catch (error) {
    state.error = friendlyError(error, "ログイン状態を確認できませんでした。");
    render();
    return;
  }
  state.busyAction = "cancel-code";
  state.error = "";
  state.accessIssue = false;
  render();
  try {
    if (!useAccountPreview) {
      await accountTransferCallable({ action: "cancel", expectedUid: operationUid });
      requireOperationUid(operationUid);
    }
    clearTransferCode();
    state.notice = "引き継ぎコードを無効にしました。";
  } catch (error) {
    state.accessIssue = isAccountAccessError(error);
    state.error = friendlyError(error, "引き継ぎコードを無効にできませんでした。");
  } finally {
    state.busyAction = "";
    render();
  }
}

async function redeemTransfer(code) {
  if (state.busyAction) return;
  let operationUid = "";
  try {
    operationUid = requireCurrentAccount().uid;
  } catch (error) {
    state.error = friendlyError(error, "現在のログイン状態を確認できませんでした。");
    render();
    return;
  }
  if (!confirmAccountSwitch("引き継ぎコードを発行したアカウントのデータ")) return;
  state.busyAction = "redeem-code";
  state.error = "";
  state.authNotice = "";
  state.accessIssue = false;
  render();
  try {
    if (useAccountPreview) {
      state.user = { ...state.user, isAnonymous: false, providerData: [] };
      state.balance = 3_800;
      state.patron = normalizePatronage({ seasonKey: currentSeasonKey(), seasonSpent: 300, lifetimeSpent: 900 });
      applyPatronEconomyResponse(state, {
        patronFund: {
          seasonKey: currentSeasonKey(),
          contributed: 600,
          burned: 2_400,
          budget: 600,
          subsidyPaid: 160,
          remaining: 440,
          supportedDeals: 12,
          activePolicy: "discovery",
          votes: { balanced: 4, discovery: 7, trust: 2 },
          viewerVote: "discovery",
        },
        patronImpact: { contributed: 60, recommendedShopCount: 1, recommendationLimit: 1 },
      });
      const startedAt = Date.now() - 3 * 86_400_000;
      applyHistoryResponse({
        available: true,
        balance: 3_800,
        historyStartedAt: startedAt,
        entries: [{ sequence: 0, category: "opening", status: "posted", labelKey: "opening_balance", openingBalance: 3_800, balanceAfter: 3_800, occurredAt: startedAt }],
        nextCursor: null,
        hasMore: false,
      });
      clearTransferCode();
      state.notice = "引き継ぎコードで発行元データを復元したプレビュー状態です。";
      return;
    }
    const credential = await runSafeAccountSwitch(operationUid, async () => {
      const response = await accountTransferCallable({ action: "redeem", code, expectedUid: operationUid, switchMode: "preserve-accounts-v1" });
      requireOperationUid(operationUid);
      const token = String(response.data?.token || "");
      if (!token) throw new Error("引き継ぎ用の認証情報を受け取れませんでした。");
      return signInWithCustomToken(auth, token);
    });
    state.user = credential.user;
    state.balance = null;
    state.patron = normalizePatronage(null);
    resetPatronEconomyState();
    resetHistoryState();
    clearTransferCode();
    reloadAfterAccountSwitch(credential.user, "引き継ぎが完了しました。コード発行元のアカウントに切り替えました。");
  } catch (error) {
    state.accessIssue = isAccountAccessError(error);
    state.error = friendlyError(error, "引き継ぎコードで復元できませんでした。");
  } finally {
    state.busyAction = "";
    render();
  }
}

function updateCountdown() {
  const countdown = document.querySelector("#transferCodeCountdown");
  if (!countdown) return;
  countdown.textContent = transferCountdownText();
  if (state.transferExpiresAt <= Date.now()) {
    clearTransferCode();
    window.clearInterval(countdownTimer);
    countdownTimer = null;
    render();
  }
}

function openAccountDestination(destination) {
  if (state.busyAction) return;
  if (destination === "patron") {
    const section = document.querySelector("#accountPatronSection");
    section?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(() => section?.focus({ preventScroll: true }), 320);
    return;
  }
  if (!active) return;
  requestHome();
  if (destination === "missions") window.HariaiApp.openOnlineFeature("openDailyMissions");
  else if (destination === "shop") window.HariaiApp.openOnlineFeature("openPointShop");
  else if (destination === "market") document.querySelector("#valueMarketRankingButton")?.click();
}

function bindEvents() {
  document.querySelector("#accountBackHome")?.addEventListener("click", requestHome);
  document.querySelector("#accountReload")?.addEventListener("click", reloadAccountData);
  document.querySelector("#accountPageReload")?.addEventListener("click", () => {
    if (state.busyAction || state.loading) return;
    try { sessionStorage.setItem("hariai-open-account-recovery-v1", "1"); } catch { /* Reload is still safe. */ }
    window.location.reload();
  });
  document.querySelectorAll("[data-anju-pay-destination]").forEach((button) => {
    button.addEventListener("click", () => openAccountDestination(button.dataset.anjuPayDestination));
  });
  document.querySelector("#anjuPayHistoryReload")?.addEventListener("click", () => loadAnjuPayHistory({
    append: false,
    showLoading: true,
    force: true,
  }));
  document.querySelector("#anjuPayHistoryMore")?.addEventListener("click", () => loadAnjuPayHistory({
    append: true,
    showLoading: true,
  }));
  document.querySelector("#accountProtectGoogle")?.addEventListener("click", protectWithGoogle);
  document.querySelector("#accountRestoreGoogle")?.addEventListener("click", restoreWithGoogle);
  document.querySelector("#accountReturnPrevious")?.addEventListener("click", returnPreviousAccount);
  document.querySelector("#accountUseExistingGoogle")?.addEventListener("click", useExistingGoogleData);
  document.querySelector("#accountCancelGoogleChoice")?.addEventListener("click", () => {
    state.pendingGoogleCredential = null;
    state.notice = "現在のゲストデータを維持しています。別のGoogleアカウントなら保護に使用できます。";
    render();
  });
  document.querySelector("#accountOpenTributeVault")?.addEventListener("click", () => {
    if (state.busyAction) return;
    requestHome();
    window.setTimeout(() => window.HariaiApp?.openTribute?.({ initialScreen: "vault" }), 0);
  });
  document.querySelectorAll("[data-patron-tier]").forEach((button) => {
    button.addEventListener("click", () => upgradePatron(Number(button.dataset.patronTier)));
  });
  document.querySelectorAll("[data-patron-policy]").forEach((button) => {
    button.addEventListener("click", () => votePatronPolicy(button.dataset.patronPolicy));
  });
  document.querySelector("#createTransferCode")?.addEventListener("click", createTransfer);
  document.querySelector("#cancelTransferCode")?.addEventListener("click", cancelTransfer);
  document.querySelector("#copyTransferCode")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(state.transferCode);
      showToast("引き継ぎコードをコピーしました。");
    } catch {
      showToast("コピーできませんでした。コードを選択してコピーしてください。");
    }
  });
  document.querySelector("#redeemTransferForm")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = document.querySelector("#transferCodeInput");
    redeemTransfer(input?.value || "");
  });
  const input = document.querySelector("#transferCodeInput");
  input?.addEventListener("input", () => {
    const compact = input.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
    input.value = compact.match(/.{1,4}/g)?.join("-") || "";
  });
}

function startCountdown() {
  window.clearInterval(countdownTimer);
  countdownTimer = window.setInterval(updateCountdown, 1000);
}

function subscribeToAuthChanges() {
  unsubscribeAuth?.();
  if (useAccountPreview) {
    unsubscribeAuth = null;
    return;
  }
  unsubscribeAuth = onIdTokenChanged(auth, (user) => {
    if (!active) return;
    const displayedUid = state.user?.uid || "";
    const nextUid = user?.uid || "";
    const authTransitionAction = ["protect", "restore", "redeem-code"].includes(state.busyAction);
    if (!displayedUid || displayedUid === nextUid || authTransitionAction) {
      state.user = user;
      if (displayedUid === nextUid && !state.loading) render();
      return;
    }
    state.user = user;
    state.balance = null;
    state.patron = normalizePatronage(null);
    resetPatronEconomyState();
    resetHistoryState();
    detachTransferCode();
    state.loading = true;
    state.notice = "別のタブでログイン状態が変わったため、データを読み直しています。";
    state.error = "";
    render();
    const reloadState = state;
    loadAccountData({ notice: "別のタブで変更されたログイン状態へ更新しました。" }).catch((error) => {
      if (!active || state !== reloadState) return;
      reloadState.loading = false;
      reloadState.error = friendlyError(error, "変更後のアカウント情報を読み込めませんでした。");
      render();
    });
  });
}

function start() {
  if (active) return;
  if (modesAreActive()) {
    showToast("対戦・市場を終了してからAnjuPayウォレットを開いてください。");
    return;
  }
  active = true;
  state = createState();
  subscribeToAuthChanges();
  setAccountChrome();
  render();
  startCountdown();
  const startState = state;
  loadAccountData().catch((error) => {
    if (!active || state !== startState) return;
    startState.loading = false;
    startState.error = friendlyError(error, "アカウント情報を読み込めませんでした。");
    render();
  });
}

function requestHome() {
  if (!active || state.busyAction) return;
  active = false;
  state.historyRequestId += 1;
  state.historyLoading = false;
  window.clearInterval(countdownTimer);
  countdownTimer = null;
  unsubscribeAuth?.();
  unsubscribeAuth = null;
  state.pendingGoogleCredential = null;
  if (document.documentElement.dataset.domainHost === "legacy"
      && ["/account-transfer.html", "/account-transfer"].includes(location.pathname)) {
    location.assign("https://hariaistadium.com/");
    return;
  }
  window.HariaiApp?.returnHome?.();
}

window.HariaiAccount = Object.freeze({
  isActive: () => active,
  requestHome,
  start,
  openRequestedLink: openRequestedAccountRecovery,
});
window.dispatchEvent(new Event("hariai-account-ready"));

// A deliberate recovery step reloads first so no game retains the old UID.
function openRequestedAccountRecovery() {
  const url = new URL(location.href);
  const transferPage = ["/account-transfer.html", "/account-transfer"].includes(url.pathname);
  let requested = url.searchParams.get("account") === "1" || transferPage;
  if (requested && !transferPage) {
    url.searchParams.delete("account");
    history.replaceState(history.state, "", url.href);
  }
  try {
    requested ||= sessionStorage.getItem("hariai-open-account-recovery-v1") === "1";
    sessionStorage.removeItem("hariai-open-account-recovery-v1");
  } catch { /* Explicit wallet links work even when sessionStorage is unavailable. */ }
  if (requested) start();
}
