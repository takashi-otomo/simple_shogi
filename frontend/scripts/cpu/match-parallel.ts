/**
 * CPU どうしの対局を、使えるコアの数だけ並列に動かして勝率を出す。
 * 手元の PC では重いので、Google Colab などで使う（docs/cpu-match-colab.md）。
 * 使い方: npx tsx scripts/cpu/match-parallel.ts --out <保存先> [--pairs 100] [--seed 1] [--workers N] 10:9 9:8 ...
 * 分けた対局ごとに結果を保存する。同じ保存先でもう一度動かすと、終わった分は飛ばして続きから進む
 */
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs, promisify } from 'node:util'
import { thinkingOf } from '../../src/domain/cpu/levels'
import { winRate, type MatchStats } from './match'
import { mergeStats, parseMatchups, planChunks, remainingMs, type Chunk } from './matchPlan'

interface Saved {
  readonly stats: MatchStats
  readonly ms: number
  /** 対局したときの条件。違っていれば使い回さない */
  readonly condition: string
}

const run = promisify(execFile)
const MATCH = fileURLToPath(new URL('./match.ts', import.meta.url))
const minutes = (ms: number): string => `${(ms / 60_000).toFixed(1)} 分`

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string' },
    pairs: { type: 'string', default: '100' },
    seed: { type: 'string', default: '1' },
    workers: { type: 'string', default: String(availableParallelism()) }
  }
})

const positive = (name: 'pairs' | 'seed' | 'workers'): number => {
  const value = Number(values[name])
  if (!Number.isInteger(value) || value < 1) throw new Error(`--${name} は 1 以上の整数にする`)
  return value
}

const out = values.out
if (!out || positionals.length === 0) throw new Error('--out と、組み合わせ（例: 10:9）が要る')
mkdirSync(out, { recursive: true })
const matchups = parseMatchups(positionals)
const seed = positive('seed')
const workers = positive('workers')
const chunks = planChunks(matchups, positive('pairs'), seed)

const fileOf = (c: Chunk): string => join(out, `${c.a}-${c.b}-s${seed}-${c.index}.json`)
const conditionOf = (c: Chunk): string =>
  JSON.stringify([thinkingOf(c.a), thinkingOf(c.b), c.pairs, c.seed])

function load(chunk: Chunk): Saved | null {
  if (!existsSync(fileOf(chunk))) return null
  const saved = JSON.parse(readFileSync(fileOf(chunk), 'utf8')) as Saved
  return saved.condition === conditionOf(chunk) ? saved : null
}

async function play(chunk: Chunk): Promise<Saved> {
  const started = performance.now()
  const args = [chunk.a, chunk.b, chunk.pairs, chunk.seed].map(String)
  const { stdout } = await run(process.execPath, ['--import', 'tsx', MATCH, ...args])
  const stats = JSON.parse(stdout) as MatchStats
  const saved = { stats, ms: performance.now() - started, condition: conditionOf(chunk) }
  // 書きかけのファイルが残らないように、別の名前で書いてから置き換える
  writeFileSync(`${fileOf(chunk)}.tmp`, JSON.stringify(saved))
  renameSync(`${fileOf(chunk)}.tmp`, fileOf(chunk))
  return saved
}

const done: { chunk: Chunk; ms: number; stats: MatchStats }[] = []
const rest: Chunk[] = []
for (const chunk of chunks) {
  const saved = load(chunk)
  if (saved) done.push({ chunk, ...saved })
  else rest.push(chunk)
}
console.log(`並列 ${workers}、全 ${chunks.length} 個のうち ${done.length} 個は終わっている`)

const started = performance.now()
const queue = [...rest]
const running = new Set<Chunk>()
await Promise.all(
  Array.from({ length: workers }, async () => {
    for (let chunk = queue.shift(); chunk; chunk = queue.shift()) {
      running.add(chunk)
      const saved = await play(chunk)
      running.delete(chunk)
      done.push({ chunk, ...saved })
      const left = remainingMs(done, [...queue, ...running], workers)
      const eta = left === null ? '見積もり中' : `残り 約 ${minutes(left)}`
      const elapsed = minutes(performance.now() - started)
      console.log(
        `${done.length}/${chunks.length} ${chunk.a} 対 ${chunk.b}（${elapsed} 経過、${eta}）`
      )
    }
  })
)

const results = matchups.map(({ a, b }) => {
  const stats = mergeStats(
    done.filter(({ chunk }) => chunk.a === a && chunk.b === b).map((d) => d.stats)
  )
  return { a, b, ...winRate(stats), ...stats }
})
writeFileSync(join(out, `summary-s${seed}.json`), `${JSON.stringify(results, null, 2)}\n`)
console.log('\n| 組 | 上の段階の勝率 | 局数 | 引き分け |\n|---|---|---|---|')
for (const { a, b, rate, error, games, draws } of results) {
  const percent = `${(rate * 100).toFixed(1)}% ± ${(error * 100).toFixed(1)}`
  console.log(`| ${a} 対 ${b} | ${percent} | ${games} | ${draws} |`)
}
