#!/bin/sh
# 読みの核（deep_search.rs）を WebAssembly にする。Docker だけがあれば動く。使い方: npm run wasm:build
set -eu
cd "$(dirname "$0")/.."
out=src/infrastructure/cpu
docker run --rm -v "$PWD/wasm:/src:ro" -v "$PWD/$out:/out" rust:1.80.1-slim sh -euc '
  rustup target add wasm32-unknown-unknown 2>/dev/null
  rustc --edition 2021 --target wasm32-unknown-unknown --crate-type cdylib \
    -C opt-level=3 -C lto=fat -C panic=abort -C strip=symbols \
    -o /out/deepSearch.wasm /src/deep_search.rs
'
# どのソースから作ったかを残す。作り直し忘れは scripts/cpu/kernel.test.ts が知らせる
shasum -a 256 wasm/deep_search.rs | cut -d' ' -f1 > wasm/deep_search.sha256
ls -l "$out/deepSearch.wasm"
