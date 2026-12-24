/**
 * sfen.test.ts が書き出した局面を KomoringHeights に解かせ、アプリの正解と比べる。
 * エンジンは、通信を切ったコンテナで 2 つ動かす（1 つにつき 1 スレッド）。
 * 使い方: node komoring.mjs <局面の TSV> <Linux 用の実行ファイル> <結果の TSV>
 */
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'

const LIMIT_MS = 20_000
const [positions, engine, output] = process.argv.slice(2)
const rows = readFileSync(positions, 'utf8').trimEnd().split('\n').map((l) => l.split('\t'))
const queue = rows.keys()
const results = []

async function work() {
  const child = spawn(
    'docker',
    ['run', '--rm', '-i', '--network', 'none', '--cpus', '1', '--memory', '3g']
      .concat(['-v', `${resolve(engine)}:/engine:ro`, 'rust:1.80-slim'])
      .concat(['sh', '-c', 'cp /engine /tmp/e && chmod +x /tmp/e && exec /tmp/e']),
    { stdio: ['pipe', 'pipe', 'inherit'] }
  )
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  const ask = async (commands, word) => {
    child.stdin.write(`${commands.join('\n')}\n`)
    for (;;) {
      const { value, done } = await lines.next()
      if (done) throw new Error('エンジンが途中で止まった')
      if (value.startsWith(word)) return value.slice(word.length).trim()
    }
  }
  const options = { USI_Hash: 128, Threads: 1, PvInterval: 0 }
  const set = Object.entries(options).map(([k, v]) => `setoption name ${k} value ${v}`)
  await ask(['usi', ...set, 'isready'], 'readyok')
  for (const i of queue) {
    const sfen = rows[i][4]
    const began = Date.now()
    const go = ['usinewgame', `position sfen ${sfen}`, `go mate ${LIMIT_MS}`]
    results[i] = [await ask(go, 'checkmate'), (Date.now() - began) / 1000]
  }
  child.stdin.end('quit\n')
}
await Promise.all([work(), work()])

/** 答えを読む。違いのうち、玉方の同じ長さの別の応手から先が違うだけのものは defense に分ける */
function verdict([kind, , , moves], answer) {
  if (answer === 'timeout') return 'timeout'
  if (kind === 'other') return answer === 'nomate' ? 'ok' : 'DIFFERENT'
  if (answer === 'nomate') return 'DIFFERENT'
  if (kind === 'right') return 'ok'
  const [mine, theirs] = [moves.split(' '), answer.split(' ')]
  if (mine.length !== theirs.length) return 'DIFFERENT'
  const at = mine.findIndex((move, i) => move !== theirs[i])
  if (at < 0) return 'ok'
  return at % 2 === 1 ? 'defense' : 'DIFFERENT'
}

const counts = {}
const table = rows.map((row, i) => {
  const [answer, seconds] = results[i]
  const result = verdict(row, answer)
  const key = `${row[0]} ${result}`
  counts[key] = (counts[key] ?? 0) + 1
  if (result === 'DIFFERENT' || result === 'timeout') console.log(result, ...row.slice(0, 4), '|', answer)
  return [...row, answer, seconds, result].join('\t')
})
writeFileSync(output, `${table.join('\n')}\n`)
console.log(counts, `最長 ${Math.max(...results.map(([, s]) => s))} 秒`)
process.exitCode = Object.keys(counts).some((k) => /DIFFERENT|timeout/.test(k)) ? 1 : 0
