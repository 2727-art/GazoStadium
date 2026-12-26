# 志乃の管理人室　待機中の会話と公開前検証

## 遊び方

- ホームの「志乃の管理人室」から入ると、対戦相手を探さずに話せる。「通常対戦の準備へ」から対戦を始める場合は、退室の確認後に準備画面へ進む。
- 通常型の初回の相手探し中は「志乃と話しながら待つ」を選べる。18歳以上の確認と説明への同意後に入室する。検索時刻と条件を維持し、条件を広げられる時刻は元の待機画面と同じ。
- 退室すると検索を続けて待機画面に戻る。「待機をやめる」→「待機だけやめる」では検索が止まったことを確認して会話と下書きを残す。確認中は二重操作を防ぐ。
- 対戦成立を優先する。入室前、確認中、返事待ちでも管理人室を閉じる。相手には会話も下書きも渡さない。離席と通信断には通常対戦のルールを適用する。
- 第6稿の志乃は両手を日誌に置いたまま応答する。表情、視線、首の動きを確認するには「今日はへとへと」「ゆっくり考えて」などを試す。端末に合わせて静止画や非表示にも切り替えられる。広告とDMM通信は含めない。
- 個人の残り5通で日誌に目を落とし、残り1通で小さく頷き、最後の返答を終えてから見送る。返答が長いときは最終ページでひと言を添える。疲れやからかいを控える希望を尊重し、安全案内、断り、別れには別の台詞を重ねない。追加の台詞は画面内だけで扱い、外部送信も通数の消費もしない。
- 全体の枠が先に尽きそうなときは全体の残数を案内する。送信枠が尽きても、直前の返答、履歴、退室、対戦操作は引き続き使える。

## 手元での再現

本番用の設定を置いていない作業ツリーで、Node.js 24、Java、Firebase CLI、Chromeを使用する。Web版Cubism Coreは許諾を確認のうえ、手元の正規配布ファイルを `%LOCALAPPDATA%\ShinoRoom\cubism\live2dcubismcore.min.js` に用意する。リポジトリには同梱しない。

1. PowerShellで `.\tools\shino-private\emulators.ps1` を起動する。既存の秘密値がある場合は別の作業ツリーを使う。ローカル用の無効な値を置くため、この作業場所からは公開しない。
2. 起動完了後、別の端末で `node tools/shino-private/prepare-demo.mjs` を実行し、続けて `node tools/shino-private/server.mjs` を起動する。
3. [ローカルの検証専用ページ](http://127.0.0.1:43731/?firebaseEmulators&shinoPreview) を開く。プロジェクトは `demo-gazostadium`。返答と安全判定はテストデータで、実際のAI利用枠は消費しない。
4. 次のコマンドを別の端末で実行する。検証画像の出力先は `validation/`。終了後は各サーバーを Ctrl+C で止める。

```powershell
npm.cmd install --prefix "$env:TEMP\shino-browser-test" --no-save --ignore-scripts playwright-core@1.66.1
$env:NODE_PATH = "$env:TEMP\shino-browser-test\node_modules"
node tools/shino-private/verify.cjs
node tools/shino-private/verify-wait.cjs
node tools/shino-private/verify-quota.cjs
$env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
$env:RUN_SHINO_SERVICE_EMULATOR_TESTS = '1'
$env:METADATA_SERVER_DETECTION = 'none'
node --test tools/shino-private/*.test.mjs functions/test/shino*.test.js functions/test/landing-*.test.js functions/test/auth-session.test.js functions/test/online-*.test.js
```

通常の会話画面の検証に加え、待機テストでは独立したブラウザーを使い、エミュレーターで2組の対戦を成立させる。退室と再入室、条件拡大、会話を続けたままの検索解除、返答待ち・年齢確認中からの対戦遷移を確認する。外部への通信は遮断する。

## 本番運用

- 対象は `https://hariaistadium.com` と `gazostadium` のみ。Firebase Auth と App Check を使う。入退室や送信結果の確認は `shinoRoom`、会話の送信は `shinoRoomTurn`。OpenAIのシークレットは送信関数にのみ設定する。会話をゲームの対戦データやプレイヤー間の通信には含めない。
- サーバーの制御文書は Firestore の `shinoControls/release`。緊急停止時は権限のある管理者が `enabled` だけを false にする。期限・金額・期間IDを変更したり、台帳を消したりしない。停止時も対戦を利用できる。処理開始済みの外部送信は消費として扱う。
- 初回は期間ID `grant20261226_20270121`、終了は日本時間2027年1月22日午前0時。合計150ドルから事前の実APIテスト2通の見積額0.012813ドルを差し引き、`budgetMicros` は149987187とする。自動更新しない。次回は実際の残高と失効日を確認して別期間を設定する。
- 利用状況は `shinoBudgets/{期間ID}` の `spent`（予約込みの推定額、100万単位で1米ドル）と、OpenAIの利用実績を照合する。これは管理人室側の上限で、他用途の利用料や残高を取得・制御しない。残額を残り日数で配分し、送信前に最大額を予約する。課金額が不明なときは予約を残す。単価・モデルの変更時には予約額も再検証する。
- 1ユーザー毎分6通・1日40通、全体毎分60通・1日800通・同時4件まで。日本時間の午前0時に日次通数を更新する。残り通数があっても予算・混雑で送信できない場合がある。
- 退室時に会話を破棄し、異常終了時も無操作30分、最長2時間で失効する。期限切れのデータは `cleanupShinoRooms` が15分ごとに順次削除する。ログには鍵や会話本文を残さない。
- 公開時は改行がGitと一致するクリーンな作業場所で `npm.cmd ci --prefix functions` を実行する。対象の3関数のみを反映し、認証なしでの拒否と制御文書の値を確認する。静的ファイルは main からの Cloudflare ビルドで反映する。公開後は通常ドメインで入室・会話・退室、予算の計上を点検する。対戦成立テストは他のプレイヤーに影響しないエミュレーターで行う。
