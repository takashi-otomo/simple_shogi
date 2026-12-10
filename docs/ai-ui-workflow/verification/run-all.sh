#!/usr/bin/env bash
# PDF 掲載の撮影スクリプトを無修正で検証用アプリに対して実行する
set -uo pipefail
cd "$(dirname "$0")"
V=$PWD
./fixture/build.sh
# reference/ から依存パッケージを解決できるよう、検証中だけシンボリックリンクを張る
ln -sfn "$V/node_modules" ../reference/node_modules
pids=()
failures=0
start() { node fixture/server.mjs "$1" "$2" "$3" > "output/server-$1.log" 2>&1 & pids+=($!); }
cleanup() { for p in "${pids[@]}"; do kill "$p" 2>/dev/null || true; done; rm -f ../reference/node_modules; }
trap cleanup EXIT
start 3101 output/fixture/app.msw2.js node_modules/msw2/lib/mockServiceWorker.js
start 3102 output/fixture/app.msw3-pdf.js node_modules/msw/lib/mockServiceWorker.js
start 3103 output/fixture/app.msw3-fixed.js node_modules/msw/lib/mockServiceWorker.js
for port in 3101 3102 3103; do
  for i in $(seq 1 30); do curl -fsS "http://localhost:$port/orders" >/dev/null 2>&1 && break; sleep 0.2; done
done

run() { # name, script, env...
  local name=$1 script=$2; shift 2
  local dir="output/run-$name"; rm -rf "$dir"; mkdir -p "$dir"
  echo "=== [$name] $script"
  ( cd "$dir" && env "$@" "$V/node_modules/.bin/tsx" "$V/$script" ) > "$dir/log.txt" 2>&1
  local code=$?
  [ "$code" -ne 0 ] && failures=$((failures + 1))
  echo "exit=$code"; tail -5 "$dir/log.txt"
  find "$dir" -name '*.png' | sort
}

run A-route-msw2 pdf-code/scripts/manual/capture-order-guide.route.ts BASE_URL=http://localhost:3101
run B-preview-msw2 pdf-code/scripts/manual/capture-order-guide.preview.ts PREVIEW_URL=http://localhost:3101
run C-preview-msw3-pdf pdf-code/scripts/manual/capture-order-guide.preview.ts PREVIEW_URL=http://localhost:3102
run D-preview-msw3-fixed pdf-code/scripts/manual/capture-order-guide.preview.ts PREVIEW_URL=http://localhost:3103

# 訂正版（reference/）の撮影スクリプトを、ネイティブ <dialog> を使う検証用アプリに対して実行
run E-reference-route ../reference/scripts/manual/capture-order-guide.ts BASE_URL=http://localhost:3101

# highlight.ts の境界条件（fullPage / native dialog / div モーダル）を PDF 版・訂正版で比較
for impl in pdf reference; do
  mkdir -p "output/checks-$impl"
  echo "=== [edge-cases:$impl]"
  HIGHLIGHT_IMPL=$impl node_modules/.bin/tsx checks/highlight-edge-cases.ts "output/checks-$impl" 2>&1 | tail -3
done
node_modules/.bin/tsx checks/route-glob.ts
node checks/ssr-setupworker.mjs msw2
node checks/ssr-setupworker.mjs msw

if [ "$failures" -ne 0 ]; then
  echo "失敗したシナリオ: ${failures} 件"
  exit 1
fi
echo "全シナリオ成功"
