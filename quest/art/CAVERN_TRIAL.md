# 洞窟の2.5D表示

比較ページで試したあと、ゲーム本体（`quest/game.mjs`）に組み込みました。

## 比較ページ

`quest/art/preview/cavern-2.5D.html` をブラウザーで開きます。通信、ログイン、記録の保存は行いません。今の表示と2.5Dは同じ冒険の状態を描いているので、片方で歩くともう片方も動きます。

## 構成

- `cavern-native/surfaces.cpp` 石畳、岩肌、土の地面、洞窟の岩盤の色・高さ・法線・遮蔽・粗さ（1024四方、4マスで繰り返し）
- `cavern-native/models.cpp` 岩6種、石筍3種と大石筍2種、石柱、水晶3種、かがり火、上下の階段、つり橋、石段、飛び石2種、神殿の柱・折れた柱・がれき・獣の像。距離場で彫り、面を減らしてから元の形の陰影を焼き込みます。
- `quest/cavern/land.mjs` 24×16の地形を立体にします。手前の岩は視線より高くならないよう、通路からの距離で高さを決めます。灯りの影は入場時に一度だけ計算します。
- `quest/cavern/view.mjs` / `shaders.mjs` WebGL 2の描画。`draw` / `resize` / `toTile` は `makeField` と同じ使い方です。対応しない端末では `makeCavern` が `null` を返します。
- `quest/cave-forms.mjs` 平面の表示で、水面、裂け目、橋、段差、神殿の床と柱などを描きます。
- `quest/cavern/stage.mjs` 平面の `makeField` と2.5Dの切り替え役。街、入力、フォーカスは平面の `#field` が持ち続け、洞窟の間だけ前面に2.5Dを重ねます。
- `quest/cavern/land-worker.mjs` 次の階と前の階の立体を、歩いている間に別スレッドで作ります。
- `quest/cavern/vendor/three.min.js` 三次元描画のライブラリ（`tools/mizukagami/shallows/vendor/` と同じもの。`tools/` は配信されないため複製）。

## 平面の表示に切り替わる条件

- WebGL 2 か浮動小数の描画先が使えない、または `?graphics=pixel`。
- 読み込み中と読み込みの失敗。失敗は30秒後に取り直します。
- 最初の1枚が真っ黒などの一色、または描画の例外。
- 描画の間隔が、標準画質で40ミリ秒を超えたら軽い画質へ、軽い画質で70ミリ秒を超えたら平面へ。ページを開き直すと標準から始めます。
- 画面の情報を失う `webglcontextlost` が、1分以内の間隔で3回続いたとき。2回までは作り直します。

## フロアの形

`quest/floor-plans.mjs` の `makePlan(form, seed, floor)` が作り、`formAt(seed, floor)` が階ごとの形を決めます。サーバーの `functions/quest-engine/floor-plans.mjs` は同じ内容の複製で、一致を検査しています。

- `rooms` 以前の形（`generateDungeon`）。形が作れなかった階と、以前に始めた探索だけが使います。
- `cave` 自然の洞窟。岩に囲まれた、形の定まらない広間です。
- `nest` 蟻の巣。小さな部屋を曲がった細道がつなぎ、輪になります。
- `chasm` 大きな裂け目。谷がフロアを横切り、つり橋で渡ります。
- `lake` 地底湖。岸が2つに分かれ、島を橋と飛び石でたどります。宝箱は島に置かれやすくしています。
- `funnel` すり鉢の縦穴。石段で2段下り、底に次の階段があります。
- `hollow` 大空洞。仕切りがなく、大きな石筍と水晶が立ちます。
- `temple` 沈んだ神殿。左右対称の広間が4種類あり、崩れた場所が毎回変わります。

出る順番は、10階ごとの1階目が `cave`、10階目が `temple` です。2～6階目に残りの5種が1回ずつ並び、7～9階目には `temple` 以外が並びます。前の2階と同じ形は出しません。

歩行、階段、宝箱は本編の処理がそのまま動きます。`grid` では歩けない場所をすべて `wall` とし、岩ではない場所の見た目を横に持たせます。

- `chasm` と `water` 谷や水（1）と、そこに架かる橋（2）。`bridges` が橋の向きと長さで、`stones` 付きは飛び石です。
- `tiers` 入口の高さから何段下かを表す数。.5は段の境目で、`ramps` が石段の場所と下る向きです。
- `things` 床に立つ柱、像、石筍、水晶、かがり火など。`wide:2` は2×2マスを使います。

階段までの歩数は、どの形も以前の中央値20歩にそろえました（神殿は21歩）。敵が歩数で出るためです。

サーバーでも同じ地形を再現できるよう、整数の乱数と四則演算だけで作ります。端末ごとに末尾の桁が変わりうる `Math.sin` などは使いません。

探索の記録には地形の番号 `terrain: 1` を残します。番号のない記録は以前の地形で読み込むので、探索中の人の足元は変わりません。番号は開始時に画面からサーバーへ送り、古い画面は送らないため、画面とサーバーのどちらを先に更新しても動きます。`makePlan` や `formAt` の結果を変えるときは `TERRAIN` を増やし、以前の番号の作り方も残してください。

公開後は、新しい地形の探索が残っている間にサーバーだけを以前の版へ戻さないでください。以前の版は番号を読まず、同じ座標を部屋の地形に置いてしまいます。

宝箱が出るかどうかは以前と同じ抽選です。比較ページだけは、`rooms` 以外の形に必ず宝箱を置きます。

未発見の宝箱は描画側で参照しません。発見後は `visibleDungeonChest` の結果だけを使います。

## 手元で遊ぶ

```powershell
node functions/scripts/run-fishing-v2-local.cjs --play
```

`http://127.0.0.1:4178/trial/?firebaseEmulators` を開きます。通信はこのPCの中だけで、記録は終了すると消えます。

## 作り直しと検査

```powershell
python quest/art/cavern-native/bake.py
node quest/art/cavern-preview-src/build.cjs
node quest/art/cavern-native/check-winding.mjs
node quest/art/cavern-native/check-layouts.mjs chasm 3000 --draw
node quest/art/cavern-native/check-sight.mjs pc chasm
node quest/art/cavern-native/check-sight.mjs phone chasm
node quest/art/cavern-native/check-land.mjs
```

地形の規則とサーバーの扱いは `functions/test/quest-terrain.test.js` が確かめます。画面の切り替えは、手元のサーバーを動かして `functions/scripts/qa-quest-cavern.cjs` を実行すると確かめられます。

`chasm` の部分は `rooms` や、ほかの6種の名前に替えられます。`check-sight.mjs` は岩、段差、大きな置物の陰になるマスを調べます。神殿の柱は細いので対象から外しました。柱の真後ろでは腰まで隠れることがありますが、輪郭が透けて見えます。

C++20対応のclang++、WebP対応のPillow、esbuildを使います。場所は `CXX`（または `.build/compiler.txt`）と `ESBUILD_MODULE` で指定できます。
