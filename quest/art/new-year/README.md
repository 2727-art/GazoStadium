# こもれびの街のお正月

`quest/art/preview/quest-new-year.html` をブラウザで開くと、通信やログインなしで街を歩けます。ファイルは単独で持ち運べます。「いつもの冬」と切り替えても、旅人の位置と時間帯は変わりません。スマートフォン幅では旅人を追う表示から始まります。「全景」で街全体を表示できます。

地面のタップまたは矢印キーで移動します。鏡餅を選ぶと、広場へ歩いておみくじを引きます。施設や洞窟は到着までの試作です。セーブ、特典、オンライン機能、開催期間の設定はありません。

## 再生成

リポジトリのルートから実行します。背景と深度画像は同梱済みのため、Blender の実行は造形や照明を変更した場合だけ必要です。

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' -b --factory-startup --python-exit-code 1 -P quest/art/komorebi.py -- --new-year
node quest/art/new-year/build.cjs
node quest/art/new-year/verify.cjs --shots
node functions/scripts/qa-quest-diorama.cjs
```

ビルドには esbuild、確認には Playwright と Chrome を使用します。別の場所にインストールしている場合は `ESBUILD_MODULE` と `PLAYWRIGHT_MODULE` に該当モジュールのパスを指定できます。

正月用の朝・昼・夜と深度画像は `quest/assets/komorebi/new-year/` に出力します。夕方は街の既存の描画処理で昼と夜を合成します。通常の冬の背景と深度画像は変更しません。確認用の HTML と画像は `quest/art/preview/` に出力します。
