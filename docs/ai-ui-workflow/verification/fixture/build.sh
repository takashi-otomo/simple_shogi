#!/usr/bin/env bash
# 検証用アプリを MSW v2 / v3 でそれぞれバンドルする
set -euo pipefail
cd "$(dirname "$0")/.."
ESB=node_modules/.bin/esbuild
common=(fixture/app.ts --bundle --format=iife --platform=browser '--define:process.env.NODE_ENV="development"' --log-level=warning)
pdf_opts='{"onUnhandledRequest":"bypass","serviceWorker":{"url":"/mockServiceWorker.js"}}'
v3_opts='{"onUnhandledFrame":"bypass","serviceWorker":{"url":"/mockServiceWorker.js"}}'
mkdir -p output/fixture
"$ESB" "${common[@]}" --alias:msw=msw2 "--define:__MSW_START_OPTIONS__=${pdf_opts}" --outfile=output/fixture/app.msw2.js
"$ESB" "${common[@]}" "--define:__MSW_START_OPTIONS__=${pdf_opts}" --outfile=output/fixture/app.msw3-pdf.js
"$ESB" "${common[@]}" "--define:__MSW_START_OPTIONS__=${v3_opts}" --outfile=output/fixture/app.msw3-fixed.js
