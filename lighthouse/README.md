# 灯台めぐり (3D)

夜の平原を歩き、消えた灯台に明かりをともします。全部ともすと夜が明けます。[遊ぶ](https://garashia.github.io/carol-test/lighthouse/)

- 移動は WASD か矢印、視点はドラッグ、Shift で走ります。スマホでは左半分で移動、右半分で視点です。R でやり直します。
- ステージは Antigravity (Gemini) が作りました。配置図と構図の狙いは [notes/stage-map.md](../notes/stage-map.md) にあります。

| 触る場所 | 内容 |
|---|---|
| `world.json` | 灯台、岩、柱、照明、カメラの配置。灯台は `beacon1` のような「beacon + 数字」のIDで認識する |
| `world/look.js` | 空、霧、灯台の光、星、月、夜明けの色 |
| `world/systems.js` | ゲームの進行 |
| `generators/*.py` | 灯台、岩、人物の形を作る Blender スクリプト |

エンジンの標準から変えたのは、`world/systems.js`、`world/look.js` (新規)、`world/compositor.js` (暗部の縞を防ぐ)、`world/passes.js` (にじみの上限)、`index.html` です。

[一覧へ戻る](../README.md)
