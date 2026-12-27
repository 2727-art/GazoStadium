# 鍾乳洞の2.5D試作

公開中の洞窟はそのままで、比較ページだけが新しい表示を使います。`game.mjs` と `field.mjs` は変更していません。

## 見方

`quest/art/preview/cavern-2.5D.html` をブラウザーで開きます。通信、ログイン、記録の保存は行いません。今の表示と2.5Dは同じ冒険の状態を描いているので、片方で歩くともう片方も動きます。

## 構成

- `cavern-native/surfaces.cpp` 石畳、岩肌、土の地面、洞窟の岩盤の色・高さ・法線・遮蔽・粗さ（1024四方、4マスで繰り返し）
- `cavern-native/models.cpp` 岩6種、石筍3種、石柱、水晶3種、かがり火、上下の階段、つり橋。距離場で彫り、面を減らしてから元の形の陰影を焼き込みます。
- `quest/cavern/land.mjs` 24×16の地形を立体にします。手前の岩は視線より高くならないよう、通路からの距離で高さを決めます。灯りの影は入場時に一度だけ計算します。
- `quest/cavern/view.mjs` / `shaders.mjs` WebGL 2の描画。`draw` / `resize` / `toTile` は `makeField` と同じ使い方です。対応しない端末では `makeCavern` が `null` を返します。

## フロアの形

`quest/cavern/layouts.mjs` の `makeLayout(form, seed, floor)` が作ります。

- `rooms` 今の形。本編の `generateDungeon` をそのまま呼びます。
- `cave` 自然の洞窟、`nest` 蟻の巣、`chasm` 大きな裂け目。

歩行、階段、宝箱は本編の処理がそのまま動きます。裂け目は `grid` では歩けない `wall` とし、`chasm` に谷（1）と橋（2）の場所を、`bridges` に橋の向きと長さを持たせます。階段までの歩数は今の中央値20歩にそろえました。敵が歩数で出るためです。

サーバーでも同じ地形を再現できるよう、整数の乱数と四則演算だけで作ります。端末ごとに末尾の桁が変わりうる `Math.sin` などは使いません。

比較ページでは、新しい3種に必ず宝箱を置きます。本編の出現確率はまだ使っていません。

未発見の宝箱は描画側で参照しません。発見後は `visibleDungeonChest` の結果だけを使います。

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

`chasm` の部分は `rooms`、`cave`、`nest` に替えられます。

C++20対応のclang++、WebP対応のPillow、esbuildを使います。場所は `CXX`（または `.build/compiler.txt`）と `ESBUILD_MODULE` で指定できます。
