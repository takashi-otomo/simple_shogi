#!/bin/sh
# 全身で動く案内役の見本の検査を、まとめて流す。
#   1. 絵の静的な検査（parts.py）  2. 胸の揺れの式と NatuPy の正解の突き合わせ（sway_check.js）  3. 画面を動かす検査と、目で見る用の写し（run.mjs）
# 使い方: tools/check/run.sh [名前] [見本の URL] [出力先]
#   名前   : art/<名前>/parts と rig/avatar.<名前>.json の名前。既定は base1t
#   URL    : 既定は http://localhost:8791/index-<名前>.html（サーバーは、この道具では起動しない。止めもしない）
#   出力先 : 既定は check-out/<名前>
# 1 つでも不合格なら、終了コード 1。報告は <出力先>/report.md
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
V=$(cd "$HERE/../.." && pwd)
NAME=${1:-base1t}
URL=${2:-http://localhost:8791/index-$NAME.html}
OUT=${3:-$V/check-out/$NAME}
case "$OUT" in /*) ;; *) OUT="$PWD/$OUT" ;; esac   # 相対パスは、呼んだ場所からの絶対パスに直す（絵の検査は、別のフォルダーで動くため）
MAS=${MAS:-$V/../mesh-avatar-studio}   # Python の実行（uv）と Playwright を借りる所
mkdir -p "$OUT"

py() { (cd "$MAS" && uv run --quiet --with numpy --with pillow --with opencv-python-headless python -I "$@"); }

echo "== 1/3 絵の静的な検査（parts.py） =="
py "$HERE/parts.py" "$V/rig/avatar.$NAME.json" "$V/art/$NAME/parts" --out "$OUT/parts.json"; P=$?

echo
echo "== 2/3 胸の揺れの式と、NatuPy の正解の数値（sway_check.js） =="
node "$HERE/natupy.mjs" --out "$OUT/natupy.json"; N=$?

echo
echo "== 3/3 画面を動かす検査（run.mjs） =="
PLAYWRIGHT_FROM=${PLAYWRIGHT_FROM:-$MAS} node "$HERE/run.mjs" "$URL" "$OUT" --name "$NAME" --src "$V" --with "$OUT/parts.json" --with "$OUT/natupy.json"; R=$?

say() { if [ "$1" -eq 0 ]; then echo "合格"; else echo "不合格（終了コード $1）"; fi; }
echo
echo "== まとめ =="
echo "絵の静的な検査        : $(say $P)"
echo "NatuPy との突き合わせ : $(say $N)"
echo "全部を合わせた結果    : $(say $R)  ← report.md の表（上の 2 つの結果も入っている）"
echo "報告: $OUT/report.md"
[ "$P" -eq 0 ] && [ "$N" -eq 0 ] && [ "$R" -eq 0 ]
