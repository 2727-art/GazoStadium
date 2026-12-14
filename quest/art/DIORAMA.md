# 貼り合いクエストの2.5Dフィールド

## 確認方法

`preview/quest-2.5D.html` をブラウザーで開きます。通信やログインは不要です。「行き先まで歩く…」で5か所を選べます。封印の点灯数、銅像の種類、金色の魚影の位置は、体験版だけで切り替えられます。名前や順位は見本です。参拝や売買などの記録は行いません。

ゲーム本体の `/quest/` では2.5Dを標準にしています。従来の表示は `/quest/?graphics=pixel` で確認できます。季節と時刻は `town-time.mjs` の日本時間を使います。

## 描画とゲームの連携

- `komorebi.py` はゲームの地形と建物の座標を読み込み、朝・昼・夜の背景を季節ごとに描画します。木や建物が旅人の手前にあるかは共通の `depth.png` で判定します。
- 無名の女神は北東の異空間に現れます。`goddess-rift.mjs` が取得した今週の金環数を `sanctuary.mjs` で祠の足元に表示します。
- 牧場の銅像は `game.statues` に対応するものだけを表示します。銘板の名前はサーバーから受け取った値です。二冠のときは左の台座に1体が立ちます。
- 川辺の焚き火は12コマの透過素材を使い、夜の照り返しは地面に焼き込んでいます。
- 橋の南の旗と石畳は背景の一部です。矢印と案内板のタップ先は `TOWN_TARGETS.stadium` です。
- `river-event.mjs` が返す水面の1マスに金色の波紋と光を描きます。時刻や抽選の判定は既存の釣り処理に任せています。

## 素材の再生成

リポジトリのルートで Blender 5.2 と Node.js を使います。Blender の実行ファイルにパスが通っていない場合は `blender` をその絶対パスに置き換えます。`komorebi.py` の夏の処理は編集用の `komorebi.blend` と深度画像も出力します。

```powershell
foreach ($season in 'summer','spring','autumn','winter') {
  blender -b --factory-startup --python-exit-code 1 -P quest/art/komorebi.py -- --season $season
}
blender -b --factory-startup --python-exit-code 1 -P quest/art/hearth.py
blender -b --factory-startup --python-exit-code 1 -P quest/art/sanctuary.py
blender -b --factory-startup --python-exit-code 1 -P quest/art/cave_source.py
node quest/art/preview-src/build.cjs
node functions/scripts/qa-quest-diorama.cjs
```

体験版の生成に esbuild、ブラウザー試験に Playwright と Chrome を使います。別のディレクトリにある場合は環境変数 `ESBUILD_MODULE` と `PLAYWRIGHT_MODULE` にそれぞれのモジュールのパスを指定できます。試験では外部への通信を止め、PC・スマートフォン両方でタップ先、移動後のイベント、釣り場全7地点、洞窟の宝箱を検査します。
