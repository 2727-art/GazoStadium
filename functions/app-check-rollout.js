"use strict";

// 変更するのはこの値だけです。関数間で不整合な強制設定を作らない段階定義です。
const APP_CHECK_ROLLOUT_STAGE = "economy_enforced";
const APP_CHECK_ROLLOUT_STAGES = Object.freeze([
  "monitor",
  "rankings_enforced",
  "market_migration",
  "market_enforced",
  "economy_enforced",
]);

const rolloutIndex = APP_CHECK_ROLLOUT_STAGES.indexOf(APP_CHECK_ROLLOUT_STAGE);
if (rolloutIndex < 0) {
  throw new Error(`Unknown App Check rollout stage: ${APP_CHECK_ROLLOUT_STAGE}`);
}

const reached = (stage) => rolloutIndex >= APP_CHECK_ROLLOUT_STAGES.indexOf(stage);
const APP_CHECK_ENFORCEMENT = Object.freeze({
  // ウォレットの所有UIDへ再認証できるため、段階ロールアウトの対象外で常時強制します。
  accountTransfer: true,
  playerSafetyAction: true,
  questLobbyAction: true,
  questShopAction: true,
  // 顔なじみ関係と再会permitは相手UIDを扱うため、段階公開前から常時強制します。
  soloFamiliarAction: true,
  // 通常版1on1のV2セッションとマッチ生成はサーバー専用境界のため、常時強制します。
  soloSessionAction: true,
  // 対戦相手の実績公開設定をルームへ固定する境界は、正規参加者だけに常時制限します。
  matchAchievementShowcase: true,
  // 断惑NOTEは日数・履歴・公開設定をサーバーだけで確定するため、初日から強制します。
  danwakuNoteAction: true,
  // TURN認証情報の発行は課金可能な外部リソースのため、常時強制します。
  getP2pIceServers: true,
  // 接続診断は内部保存領域への書き込みとなるため、常時強制します。
  reportP2pConnectivity: true,
  reportMarketP2pConnectivity: true,
  reportFreeTableP2pConnectivity: true,
  // 新規公開の非同期フリマは旧クライアント移行を待つ必要がないため、初日から強制します。
  anjuPayFleaAction: true,
  // 別ゲーム特典コードは総当たりを避けるため、専用境界で初日から強制します。
  redeemAchievementCode: true,
  // ソロ台本市場は残高・UGC・公開プロフィールを扱う新規境界のため、初日から強制します。
  aiTextTrainingAction: true,
  // ルーレットトレーニング市場も残高と自由入力UGCを扱うため、初日から強制します。
  rouletteTrainingAction: true,
  // お貢ぎ牧場は残高の移動・自由入力・ブロック・通報を扱う新規境界のため、初日から強制します。
  tributeAction: true,
  // マイスタジアムはAnjuPayを発行・消費する新規境界のため、初日から強制します。
  stadiumAction: true,
  // トップ向けの仲間人数も、生の実績セッションを読ませず集計境界だけを公開します。
  aiTextTrainingPublicStats: true,
  // 貼り合い自由卓は公開ID・承認・ブロック・通報を扱う新規サーバー境界のため、初日から強制します。
  freeTableAction: true,
  // Xへ置く灯り札も、発行・取り消しと公開プレビューを別境界で常時保護します。
  freeTableInviteAction: true,
  freeTableInvitePreview: true,
  // トップ向け統計も生の卓情報を読まず、App Check済みの集計境界だけを公開します。
  freeTablePublicStats: true,
  economyAction: reached("economy_enforced"),
  valueMarketQueue: reached("market_enforced"),
  valueMarketAction: reached("market_enforced"),
  valueMarketShop: reached("market_enforced"),
  valueMarketRankings: reached("rankings_enforced"),
});
const MARKET_APP_CHECK_MIGRATION = reached("market_migration");

module.exports = Object.freeze({
  APP_CHECK_ENFORCEMENT,
  APP_CHECK_ROLLOUT_STAGE,
  APP_CHECK_ROLLOUT_STAGES,
  MARKET_APP_CHECK_MIGRATION,
});
