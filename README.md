# carol-test

[Carol Engine](https://github.com/garashia/carol-engine) を使って、いろいろ試したものを置く場所です。

## ゲーム

| 名前 | 種類 | 状態 |
|---|---|---|
| [月夜の鍵](https://garashia.github.io/carol-test/moon-key/) | 2Dのアクションパズル | 遊べます |
| [灯台めぐり](https://garashia.github.io/carol-test/lighthouse/) | 3Dの夜歩き | 遊べます。配置は仮 |
| [万華鏡シューティング](https://garashia.github.io/carol-test/kaleido/) | レイマーチングのシューティング | 遊べます。色と形は仮 |

![万華鏡シューティングの各場面](images/kaleido-now.jpg)

## メモ

| ファイル | 内容 |
|---|---|
| [AGENTS.md](AGENTS.md) | ChatGPT (Codex) や Antigravity など、このリポジトリを読むAI向けの引き継ぎメモ |
| [notes/engine-notes.md](notes/engine-notes.md) | エンジンを使って分かったこと、見つけた不具合 |
| [notes/game-plans.md](notes/game-plans.md) | 3本の設計と狙い |
| `tests/` | 3本を自動で遊ぶテストと、見た目の撮影 |
| `tools/stage.sh` | ゲームのフォルダを `carol` コマンドで扱えるようにする |

動かし方とテストの手順は [AGENTS.md](AGENTS.md#動かし方) にあります。
