# 万華鏡シューティング (レイマーチング)

折りたたまれた幾何学の空間を飛ぶシューティングです。敵を倒すと、背景へ溶け込んで折り目が組み変わります。[遊ぶ](https://garashia.github.io/carol-test/kaleido/)

- 移動は WASD か矢印、射撃は Space か Shift の押しっぱなし。スマホでは左半分で移動、「撃つ」ボタンで射撃です。R でやり直します。
- 14体倒すごとに場面が変わります。続けて倒すと、得点が最大5倍になります。
- 重いときは画質が自動で下がります。左下のボタンで選ぶこともできます。
- 色と形は Antigravity (Gemini) が作りました。場面ごとの狙いは [notes/kaleido-look.md](../notes/kaleido-look.md) にあります。

| 触る場所 | 内容 |
|---|---|
| `world/look.js` | 色、折りたたみ方、敵と自機の形、画質 |
| `world/render.js` | レイマーチングの本体 |
| `world/systems.js` | 敵の動き、当たり判定、スコア |
| `world.json` | 自機の速さ、画面の文字とボタン |

URLに `?act=0`、`?act=1`、`?act=2` を付けると、その場面で固定して遊べます。`?q=low`、`?q=mid`、`?q=high` は画質です。

`modules/engine.js` は、効果音のためにエンジンの2D用の部品をそのまま置いたものです。

[一覧へ戻る](../README.md)
