#!/usr/bin/env bash
# ゲームのフォルダを carol コマンドで扱えるプロジェクトに組み立てる。
#   CAROL_ENGINE=../carol-engine tools/stage.sh moon-key /tmp/moon-key
# エンジン側は先に make しておく。元のフォルダは変更しない。
set -euo pipefail
game=${1:?ゲームのフォルダ名}; dest=${2:?作成先}
root=$(cd "$(dirname "$0")/.." && pwd)
engine=$(cd "${CAROL_ENGINE:-$root/../carol-engine}" && pwd)
[ -x "$engine/carol" ] || { echo "先に $engine で make を実行してください" >&2; exit 1; }
[ ! -e "$dest" ] || { echo "$dest は既にあります" >&2; exit 1; }
dest=$(realpath -m "$dest")
three=(); page=play.html
if [ -f "$root/$game/world.json" ]; then three=(--3d); page=world.html; fi
(cd "$engine" && ./carol new "$dest" "${three[@]}" >/dev/null)
cp "$engine/carol" "$dest/carol"
[ "$page" = play.html ] || rm -rf "$dest/web/world" "$dest/web/world.js"
# web/index.html はエディター用なので残し、ゲームの入口だけ名前を変えて置く。
cp "$root/$game/index.html" "$dest/web/$page"
for f in "$root/$game"/*; do
  case ${f##*/} in index.html|README.md) ;; *) cp -r "$f" "$dest/web/" ;; esac
done
if [ -d "$dest/web/generators" ]; then rm -rf "$dest/generators"; mv "$dest/web/generators" "$dest/generators"; fi
(cd "$dest" && ./carol check)
