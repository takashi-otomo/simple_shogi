/** 将棋の画面に登録する、起動用のファイル。Node.js で本体を動かす */
export const ENGINE_FILE = 'shogi-cpu.mjs'

/**
 * 対応するのは Mac だけ（CI の確認では Linux でも動かす）。Mac の画面から起動すると、ターミナルで設定した PATH が渡らないので、
 * Node.js がよく置かれる場所も探す
 */
export const LAUNCHER = `#!/bin/sh
PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:$HOME/.volta/bin:$HOME/.nodebrew/current/bin"
exec node "$(dirname "$0")/${ENGINE_FILE}"
`
