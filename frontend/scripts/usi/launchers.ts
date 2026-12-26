/** 将棋の画面に登録する、起動用のファイル。Node.js で本体を動かす */
export const ENGINE_FILE = 'shogi-cpu.mjs'

/** Windows 用。改行は CRLF、文字は ASCII だけにする（文字コードの違いで読めなくなるため） */
export const WINDOWS_LAUNCHER = ['@echo off', `node "%~dp0${ENGINE_FILE}"`, ''].join('\r\n')

/**
 * Mac と Linux 用。Mac の画面から起動すると、ターミナルで設定した PATH が渡らないので、
 * Node.js がよく置かれる場所も探す
 */
export const UNIX_LAUNCHER = `#!/bin/sh
PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:$HOME/.volta/bin:$HOME/.nodebrew/current/bin"
exec node "$(dirname "$0")/${ENGINE_FILE}"
`
