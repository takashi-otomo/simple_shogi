/**
 * 対局テストを並列に動かし、合否を付けた報告を作る。手元の PC では重いので、Google Colab で使う。
 * 使い方: npx tsx scripts/cpu/cases/run.ts --out <保存先> [--scale 1] [--workers N] [--round 1] [--plan] <目的の id> ...
 * --round は何回目の測定か。変えると違う対局になるので、保存先も分ける。
 * 小さく分けて保存するので、同じ保存先でもう一度動かすと続きから進む。--plan は対局せずに数だけを出す
 */
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs, promisify } from 'node:util'
import { evaluateCase } from './evaluate'
import { planJobs, remainingMs, type Job } from './plan'
import { reportText, type SuiteResult } from './report'
import { findSuites, SUITES } from './suites'
import { parseSaved, type Saved } from './saved'

const run = promisify(execFile)
const PLAY = fileURLToPath(new URL('./playCase.ts', import.meta.url))
const minutes = (ms: number): string => `${(ms / 60_000).toFixed(1)} 分`

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string' },
    scale: { type: 'string', default: '1' },
    workers: { type: 'string', default: String(availableParallelism()) },
    round: { type: 'string', default: '1' },
    plan: { type: 'boolean', default: false }
  }
})
const [scale, workers, round] = [values.scale, values.workers, values.round].map(Number)
if (!(scale > 0)) throw new Error('--scale は 0 より大きい数にする')
if (!Number.isInteger(workers) || workers < 1) throw new Error('--workers は 1 以上の整数にする')
if (!Number.isInteger(round) || round < 1) throw new Error('--round は 1 以上の整数にする')

const suites = findSuites(positionals.length > 0 ? positionals : SUITES.map((s) => s.id))
const jobs = planJobs(suites, scale, round)
for (const suite of suites) {
  const own = jobs.filter((job) => job.suite === suite)
  const games = own.reduce((total, job) => total + job.pairs * 2, 0)
  console.log(`${suite.title}（${suite.id}）: ${suite.cases.length} ケース、${games} 局`)
}
if (values.plan) process.exit()

const { out } = values
if (!out) throw new Error('--out が要る')
mkdirSync(out, { recursive: true })
const fileOf = ({ suite, test, index, pairs }: Job): string =>
  join(out, `${suite.id}_${test.id}_${index}x${pairs}.json`)

async function play(job: Job): Promise<Saved> {
  const started = performance.now()
  const args = [JSON.stringify(job.test.conditions), String(job.pairs), String(job.seed)]
  const { stdout } = await run(process.execPath, ['--import', 'tsx', PLAY, ...args])
  const saved: Saved = { outcomes: JSON.parse(stdout), ms: performance.now() - started }
  // 書きかけのファイルが残らないように、別の名前で書いてから置き換える
  writeFileSync(`${fileOf(job)}.tmp`, JSON.stringify(saved))
  renameSync(`${fileOf(job)}.tmp`, fileOf(job))
  return saved
}

const done = new Map<Job, Saved>()
for (const job of jobs) {
  if (!existsSync(fileOf(job))) continue
  const saved = parseSaved(readFileSync(fileOf(job), 'utf8'), job.pairs * 2)
  if (saved) done.set(job, saved)
  else console.log(`読めない結果なので、指し直す: ${fileOf(job)}`)
}
const queue = jobs.filter((job) => !done.has(job))
console.log(`並列 ${workers}、全 ${jobs.length} 個のうち ${done.size} 個は終わっている`)

/** 途中で見ても分かるように、終わった分だけで報告を書く */
function report(): string {
  const all: SuiteResult[] = suites.map((suite) => ({
    suite,
    results: suite.cases.flatMap((test) => {
      const outcomes = jobs
        .filter((job) => job.suite === suite && job.test.id === test.id)
        .flatMap((job) => done.get(job)?.outcomes ?? [])
      const games = Math.max(1, Math.round(test.games * scale))
      return outcomes.length > 0 ? [evaluateCase({ ...test, games }, outcomes)] : []
    })
  }))
  const results = all.map(({ suite, results }) => ({ suite: suite.id, results }))
  writeFileSync(join(out!, 'results.json'), `${JSON.stringify(results, null, 2)}\n`)
  const about = `局数の倍率 ${scale}、並列 ${workers}、${done.size} / ${jobs.length} 個が終わった時点の結果。`
  const text = reportText(all, about)
  writeFileSync(join(out!, 'report.md'), text)
  return text
}

const started = performance.now()
const running = new Set<Job>()
await Promise.all(
  Array.from({ length: workers }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      running.add(job)
      done.set(job, await play(job))
      running.delete(job)
      const left = remainingMs(done, [...queue, ...running], workers)
      const eta = left === null ? '見積もり中' : `残り 約 ${minutes(left)}`
      const elapsed = minutes(performance.now() - started)
      console.log(`${done.size}/${jobs.length} ${job.test.label}（${elapsed} 経過、${eta}）`)
      report()
    }
  })
)
console.log(`\n${report()}`)
