/**
 * sfen.test.ts が書き出した局面を KomoringHeights に解かせ、アプリの正解と比べる。
 * 正解以外の王手は、玉方の番の局面で「詰まない」と答えるだけでなく、逃れる応手を 1 つ見つけ、
 * その後の局面（攻方の番）も「詰まない」ことを確かめる。
 * エンジンは、通信を切ったコンテナで 2 つ動かす（1 つにつき 1 スレッド）。
 * 使い方: node komoring.mjs <局面の TSV> <Linux 用の実行ファイル> <結果の TSV>
 */
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'

/** 1 局面にかける時間（ミリ秒）。時間切れなら長いほうでやり直す */
const LIMITS = [4_000, 30_000]
const [positions, engine, output] = process.argv.slice(2)
const rows = readFileSync(positions, 'utf8')
  .trimEnd()
  .split('\n')
  .map((l) => l.split('\t'))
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
  const solve = async (sfen, limits = LIMITS) => {
    let answer
    for (const limit of limits) {
      const go = ['usinewgame', `position sfen ${sfen}`, `go mate ${limit}`]
      answer = await ask(go, 'checkmate')
      if (answer !== 'timeout') break
    }
    return answer
  }
  /** 詰まない応手を探す。まず短い時間で全部を試し、なければ長い時間で試す */
  const findEscape = async (replies) => {
    for (const limits of [[300], LIMITS]) {
      for (const reply of replies.split('|')) {
        const [move, sfen] = reply.split('=')
        if ((await solve(sfen, limits)) === 'nomate') return move
      }
    }
    return ''
  }
  for (const i of queue) {
    const [kind, , , , sfen, replies] = rows[i]
    const began = Date.now()
    const answer = await solve(sfen)
    const escape = kind === 'other' ? await findEscape(replies) : ''
    results[i] = [answer, escape, (Date.now() - began) / 1000]
  }
  child.stdin.end('quit\n')
}
await Promise.all([work(), work()])

/** 答えを読む。違いのうち、玉方の同じ長さの別の応手から先が違うだけのものは defense に分ける */
function verdict([kind, , , moves], answer, escape) {
  if (answer === 'timeout') return 'timeout'
  if (kind === 'other') return answer === 'nomate' && escape ? 'ok' : 'DIFFERENT'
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
  const [answer, escape, seconds] = results[i]
  const result = verdict(row, answer, escape)
  const key = `${row[0]} ${result}`
  counts[key] = (counts[key] ?? 0) + 1
  if (result === 'DIFFERENT' || result === 'timeout')
    console.log(result, ...row.slice(0, 4), '|', answer)
  return [...row.slice(0, 5), answer, escape, seconds, result].join('\t')
})
writeFileSync(output, `${table.join('\n')}\n`)
console.log(counts, `最長 ${Math.max(...results.map(([, , s]) => s))} 秒`)
process.exitCode = Object.keys(counts).some((k) => /DIFFERENT|timeout/.test(k)) ? 1 : 0
