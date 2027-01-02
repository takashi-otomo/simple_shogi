/**
 * futile-sample が集めた図を KomoringHeights に解かせ、無駄合の除き方の違いを手数で比べる。
 * 「無駄合候補の除外」（PvRedundantInterposition）を入れた場合と切った場合の 2 通りで解く。
 * 使い方: node futile.mjs <図の TSV> <Linux 用の実行ファイル> <結果の TSV>
 */
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'

const [samples, engine, output] = process.argv.slice(2)
const rows = readFileSync(samples, 'utf8')
  .trimEnd()
  .split('\n')
  .map((l) => l.split('\t'))

async function solveAll(exclude) {
  const child = spawn(
    'docker',
    ['run', '--rm', '-i', '--network', 'none', '--cpus', '1', '--memory', '1g']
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
  const options = { USI_Hash: 128, Threads: 1, PvInterval: 0, PvRedundantInterposition: exclude }
  const set = Object.entries(options).map(([k, v]) => `setoption name ${k} value ${v}`)
  await ask(['usi', ...set, 'isready'], 'readyok')
  const answers = []
  for (const row of rows)
    answers.push(await ask(['usinewgame', `position sfen ${row[4]}`, 'go mate 5000'], 'checkmate'))
  child.stdin.end('quit\n')
  return answers
}
const [excluded, kept] = await Promise.all([solveAll(true), solveAll(false)])

const length = (answer) => (/^(timeout|nomate)/.test(answer) ? answer : answer.split(' ').length)
const counts = {}
const table = rows.map((row, i) => {
  const [kind, plain, clear, broad] = row
  const [cut, all] = [length(excluded[i]), length(kept[i])]
  const same = [
    ['無視', plain],
    ['狭い', clear],
    ['広い', broad]
  ].filter(([, n]) => Number(n) === cut)
  const key = `${kind}: 除外ありは ${same.map(([name]) => name).join('・') || 'どれとも違う'} と同じ`
  counts[key] = (counts[key] ?? 0) + 1
  const off = `${kind}: 除外なしは、無視と${Number(plain) === all ? '同じ' : '違う'}`
  counts[off] = (counts[off] ?? 0) + 1
  return [...row, cut, all, excluded[i], kept[i]].join('\t')
})
writeFileSync(output, `${table.join('\n')}\n`)
console.log(counts)
