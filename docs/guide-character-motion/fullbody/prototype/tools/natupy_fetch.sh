#!/bin/sh
# NatuPy の係数（片側の体積 9 つ × 支えの条件 4 つ = 36 件、合わせて約 10 MB）を、third_party/natupy/data/ に取得する。
# リポジトリには、大きいので 2 件（300_bra・635.07_bra）しか入れていない。見本を組み立てる（build.py）には、36 件が要る。
# 取得元: https://github.com/mino-minomushi/NatuPy （MIT License）。コミット 1a670c32 に固定。
# 使い方: sh tools/natupy_fetch.sh   （GitHub の CLI「gh」が要る。すでにあるファイルは取得しない）
set -e
cd "$(dirname "$0")/../third_party/natupy/data"
for v in 100 200 300 400 534.21 635.07 743.54 859.93 984.55; do
  for c in none bikini bra sports; do
    f="${v}_${c}.json"
    [ -s "$f" ] || gh api "repos/mino-minomushi/NatuPy/contents/src/natupy/data/$f?ref=1a670c32" -H "Accept: application/vnd.github.raw" > "$f"
  done
done
ls | wc -l
