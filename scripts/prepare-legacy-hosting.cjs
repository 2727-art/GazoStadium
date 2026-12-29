"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { LEGACY_HOSTS } = require("../functions-legacy-router/route.cjs");
const root = path.resolve(__dirname, "..");

// Only the recovery shell needs the old-origin notice and its assets.
function transferPage(html) {
  if (!html.includes("<head>") || !html.includes("<body>")) throw new Error("Missing transfer page insertion point");
  return html.replace("<head>", `<head>
    <meta name="robots" content="noindex,follow" />
    <link rel="stylesheet" href="domain-move.css?v=legacy-only-v1" />
    <script data-domain-bootstrap>
      if (${JSON.stringify([...LEGACY_HOSTS])}.includes(location.hostname)) {
        const data = document.documentElement.dataset;
        data.domainHost = "legacy";
        try {
          if (sessionStorage.getItem("hariai-domain-move-closed-v2") === "1") data.domainNotice = "hidden";
        } catch { /* Keep recovery available when storage is blocked. */ }
      }
    </script>
    <script src="domain-move.js?v=legacy-only-v1" defer></script>`)
    .replace("<body>", `<body>
    <aside id="domainMoveNotice" class="domain-move" aria-label="新URLへの引き継ぎ案内">
      <div class="domain-move-copy"><strong>新URLへの引き継ぎをお願いします</strong><p>新URLは hariaistadium.com です。移動前に、このURLでGoogle保護または引き継ぎコードを用意してください。</p><p class="domain-move-note">同じ端末・ブラウザでも、URLが変わるとログイン状態は自動では引き継がれません。</p></div>
      <div class="domain-move-actions"><button type="button" data-domain-wallet disabled>このURLでウォレットを開く</button><a href="/account-guide/">引き継ぎ手順を見る</a></div>
      <button class="domain-move-close" type="button" aria-label="引き継ぎ案内を閉じる">×</button>
    </aside>`);
}

module.exports = { transferPage };
if (require.main === module) {
  const html = transferPage(fs.readFileSync(path.join(root, "index.html"), "utf8"));
  fs.writeFileSync(path.join(root, "account-transfer.html"), html);
  console.log("Prepared the same-origin account transfer page.");
  require("./build-quest-lake.cjs").build().catch(error => { console.error(error); process.exitCode = 1; });
}
