#!/bin/sh
# 案内役の見本（base1t）のパーツを、元の絵から全部作り直し、見本の HTML を組み立てる。
# 背景の抜き方・切り分けの数値・衣装の仕様（rig/outfits/<id>.json）を変えたあと、衣装を足したあとに流す。約 4 分。
# 使い方: sh tools/rebuild.sh [uv を動かすフォルダー。既定は ../mesh-avatar-studio]
# 衣装は、rig/outfits/<id>.json があり、絵（art/outfits/<id>/upper/nohair.png）がそろっているものを、すべて切り出す。
set -e
(set -o pipefail) 2>/dev/null && set -o pipefail   # 道具が失敗したら、出力を tail に通していても、ここで止める（2027-01-01: 失敗に気づかず、古いパーツのまま進んだため）
V=$(cd "$(dirname "$0")/.." && pwd); cd "${1:-$V/../mesh-avatar-studio}"
py() { uv run --with numpy --with pillow --with opencv-python-headless python -I "$@"; }
J=$V/rig/avatar.base1t.json; P=$V/art/base1t/parts
py $V/tools/rekey_base.py $V/art/base3/base1.png $V/art/base1/parts/base.webp 2>&1 | tail -1          # 立ち絵の背景を抜き直す
py $V/tools/layers.py $V/art/base1/body $V/rig/avatar.base1.json $V/art/base1/parts $V/art/base1/chest3/chest.png 2>&1 | tail -1   # 立ち絵を、胴・腕・胸などに分ける
py $V/tools/spread.py $J $V/art/base1 $P 2>&1 | tail -1                                               # 広げた姿から、腕・脚・胸・スカートを分ける
/usr/bin/python3 $V/tools/wardrobe_base.py $J | cut -c1-40                                            # 着せ替えの枠と、衣装の仕様を、数値に書く
py $V/tools/split.py $J $V/art/base1t/split-upper $P 2>&1 | tail -2                                   # 頭を、素体・髪・髪飾りに分ける
py $V/tools/redress.py $J $V/art/base1t/split-upper $P $V/art/redo2-under $V/art/redo2 2>&1 | tail -6           # 頭・首・腰・太ももの飾りを、作り直したものに替える（経緯の 52）
py $V/tools/braid_join.py $J $P 2>&1 | tail -3                                                        # 三つ編みのつけ根を、横髪の下へ延ばす
for f in $V/rig/outfits/*.json; do
  n=$(basename "$f" .json)
  if [ -f "$V/art/outfits/$n/upper/nohair.png" ]; then py $V/tools/outfit.py $J $V/art/outfits/$n $P $V/art/base1/spread/spread.png 2>&1 | tail -1 | cut -c1-120
  else echo "衣装 $n: 絵がまだない（art/outfits/$n/upper/nohair.png）ので、飛ばした"; fi
done
py $V/tools/crumbs.py $J $P                                                                            # 胴に残った、離れた小さなかけらを消す
cd $V && /usr/bin/python3 build.py base1t
