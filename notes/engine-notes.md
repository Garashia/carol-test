# エンジンを使って分かったこと

対象は carol-engine のコミット `67b2394` です。2026年12月27日に、Linux のクラウド環境 (GPUなし) で確かめました。

## 結果のまとめ

| 試したこと | 結果 |
|---|---|
| `make` と付属テスト18本 | すべて成功 |
| `playtest`、`examples/walk2d.json`、`examples/walk3d.json` | 成功 |
| `build` (2D、3D、このリポジトリの3本) と `pack` | 成功 |
| 拡張: C++、Rust、Lua | ビルドでき、3つ同時に有効にしても読み込みエラーなし。効き具合は測っていない |
| 制作ツール: Python、Go | 成功 |
| Blender 4.0.2 での `generator run` と `.blend` の `import` | numpy を追加したあと成功 |
| AIモデルとの接続、ローカルモデル、MCP | **未実施。** APIキーやモデルを用意していないため。付属テストの模擬サーバーでの確認だけ |
| `publish` | **未実施。** 実行すると新しい公開リポジトリを作るため |
| 実機のGPUでの速さ | **未確認。** この環境では測れない |

## 見つけた不具合と注意点

### 1. ボタンを押したあと、スペースキーでもう一度ボタンが押される

エンジン付属の3Dサンプルで再現しました。

1. `./carol new ../demo --3d` で作り、`./carol serve` で開く。
2. 画面の一時停止ボタンをクリックする (止まる)。
3. スペースキーを押す。
4. 一時停止が解ける。

押したボタンにフォーカスが残るためです。スペースキーを射撃などに使うゲームで困ります。このリポジトリでは、クリック後に `blur()` を呼んで避けています。

### 2. 暗い画面に縞が出る

`compositor.js` の途中の描画先が8ビットなので、夜の場面で階調の縞がはっきり見えました。`WebGLRenderTarget` に `{type: T.HalfFloatType}` を渡すと消えます。明るさが1を超えるようになるため、`passes.js` のにじみは上限を1に抑えています。

### 3. 起動直後の1コマは `dt` が0になることがある

`systems.js` の `update` に、`self.dt` が0で届くことがあります。「移動量 ÷ dt」で速さを求めると NaN になり、画面の一部が黒く抜けました。手動で時間を進めるテストでは `dt` が必ず 1/60 なので、気づけません。普段どおりの起動でも確認が必要です。

### 4. Ubuntu の Blender には numpy が要る

`apt-get install --no-install-recommends blender` だけだと、GLB の書き出しが `No module named 'numpy'` で失敗します。`python3-numpy` を追加すると動きます。

### 5. マニュアルの紛らわしい点

`docs/runtime.md` と `docs/ja/runtime.md` に「3D シーンや Three.js の統合は含みません」とあります。2Dエディターについての説明ですが、README の「WebGL 3D に対応」と食い違って見えます。

## 作るときのコツ

### 2D

- 足場の出現と消滅、門の条件は、`scene.json` の `on` だけで作れます。コードは要りません。
- 足場を消す仕掛けには、`player` の `respawn` で元に戻す設定を付けると、詰みを防げます。

### 3D

- 標準の `ui` ボタンの動作は `pause`、`camera`、`sprint` だけです。独自のボタンは、`action` を `camera` にして今のカメラを指定し、`systems.js` で `addEventListener('click', …)` を足すと作れます。エンジンの操作テストからも押せます。
- `sprint` は「押している間」を伝えるので、倍率を1にすれば射撃ボタンになります。
- `self.scene.getObjectByName('ID')` で、`world.json` に置いた物を探せます。GLB の中の部品も名前で探せます。
- GLB はコピーしても材質を共有します。1つだけ光らせるには、材質を作り直します。
- 独自のシェーダーは、`setup` で全画面の板を `self.scene` に足す方法で動きました。`pose` の中で小さな描画先に描いてから板に貼ると、画質を下げて軽くできます。
- スコアなどの状態は標準の `inspect` に出ません。`ui` に文字で出すか、開発時だけ `window` に出します。

## テスト環境

| 必要なもの | 今回使った版 |
|---|---|
| Node.js、Playwright | 22.24、1.63 |
| three (npm) | 0.160.0。なければ jsDelivr から読む |
| Blender、python3-numpy | 4.0.2、1.26.4 |
| Rust | 1.100.1。`rustup target add wasm32-unknown-unknown` が必要だった |
