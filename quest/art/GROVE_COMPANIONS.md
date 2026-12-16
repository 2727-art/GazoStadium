# 猛毒ヘビと癒しの妖精の素材

戦闘画面となかま図鑑では `quest/assets/illustrations/viper.webp` と `quest/assets/illustrations/fairy.webp` を使用します。原画は内蔵の imagegen で透明背景を指定し、1体ずつ生成しました。原画の縦横比と透明度を保ち、464 × 464 px に収めて上下左右に24 pxずつ透明な余白を付け、512 × 512 px の WebP に書き出しています。

## 原画の生成指示

各原画の指示文は次の共通部分にそれぞれの Subject を続けたものです。

Use case: illustration-story. A single original Japanese RPG bestiary monster in a poised three-quarter front battle stance angled very slightly toward our left, looking at us. Hand-inked picture-book brush drawing, strong dark plum contour with line weight variations, crisp white highlights and precise dark hatch lines in cel-shaded areas, slightly grainy watercolor marker fills. Bright saturated, cute yet feisty classic fantasy RPG manual art. One clear charming silhouette easy to read as a tiny icon. Full body centered on transparent background filling 92% of a square, uncropped, no ground shadow, no aura, NO backdrop, no text, no frame, no white sticker rim or watermark.

### 猛毒ヘビ

Subject: a stocky magical purple venom viper, coiled thick snake in a dynamic S shape, with its head raised and mouth open in a determined, cheeky hiss. Broad triangular wedge-shaped head with a vivid amber pair of slit-pupil eyes under sharp brows, two long pearly curved fangs tipped with a tiny drop of bright lime green venom. Its amethyst scales carry a row of large rhombus markings in deep purple with bright pink diamond centers. Lavender cream segmented belly. Only one head and a single tail curling up on the right of its coils. Anatomically coherent, no limbs, no wings, no horns.

### 癒しの妖精

Subject: a little hovering healing fairy spirit, a tiny non-human botanical mascot with a large rounded peach face with two black expressive glossy oval eyes, pink cheeks, tiny smiling mouth, long pointed elf-like leaf ears and fluffy mint-green bob haircut crowned with a little daisy. Tiny body in a white and green flower-petal tunic with leaf slippers. Light translucent mint-green leaf-shaped butterfly wings with fine golden veins, two lobes on each side. Gently presenting a single glowing golden five-petaled flower held out in front with both hands. Three small golden twinkles float close by the flower. A magical botanical creature with a sweet sprite-like design.

## ドット絵の生成

描画設定がピクセルの場合と原画を取得できない場合は `quest/assets/bestiary/` の80 px角のPNGを使います。道具屋の上薬草と毒消し草は `quest/assets/items/` の40 px角です。街・洞窟で同行する姿は `quest/assets/actors/grove-companions.png` にまとめています。上の行は猛毒ヘビ、下の行は癒しの妖精で、各色ごとに下・左・右・上の順に並びます。

Blender 5.2 でリポジトリのルートから順に実行すると、編集用の `grove-companions.blend` とこれらのPNGを再生成できます。

```powershell
blender -b --factory-startup --python-exit-code 1 -P quest/art/grove_companions.py
blender -b --factory-startup --python-exit-code 1 -P quest/art/companions_source.py -- --grove
```

`node quest/art/monster-preview-src/build.cjs` を実行し、`quest/art/preview/quest-monsters.html` を開くと、2種の原画、ドット絵、金色を含む全色を見比べられます。
