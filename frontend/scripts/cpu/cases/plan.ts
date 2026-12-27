/** 対局テストを小さく分ける（副作用なし） */
import type { Suite, TestCase } from './types'

export interface Job {
  readonly suite: Suite
  readonly test: TestCase
  readonly index: number
  /** 対局の組の数。1 組 = 2 局 */
  readonly pairs: number
  readonly seed: number
}

/** 1 つのプロセスで続けて指す組の数。途中で切れたときに失う分を小さくする */
const PAIRS_PER_JOB = 2

/** 文字列から決まる種。ケースごとに違う対局になり、定義の並びを変えても同じ対局になる */
function seedOf(text: string): number {
  let hash = 2166136261
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  return hash >>> 0
}

/**
 * どのケースも最初の分から順に進む並びにする。早いうちに全体の様子と残りの時間が分かる
 * @param round 何回目の測定か。変えると、同じケースでも違う対局になる
 */
export function planJobs(suites: readonly Suite[], scale = 1, round = 1): Job[] {
  const suffix = round === 1 ? '' : `/round${round}`
  return suites
    .flatMap((suite) =>
      suite.cases.flatMap((test) => {
        const pairs = Math.max(1, Math.round((test.games * scale) / 2))
        return Array.from({ length: Math.ceil(pairs / PAIRS_PER_JOB) }, (_, index) => ({
          suite,
          test,
          index,
          pairs: Math.min(PAIRS_PER_JOB, pairs - index * PAIRS_PER_JOB),
          seed: seedOf(`${suite.id}/${test.id}/${index}${suffix}`)
        }))
      })
    )
    .sort((x, y) => x.index - y.index)
}

/**
 * 何台かで手分けするときの、part 番目（1 から）の分。
 * どのケースも、全員がほぼ同じ数を受け持つ。重いケースが 1 台に偏らないようにするため
 */
export function shareOf(jobs: readonly Job[], part: number, total: number): Job[] {
  const cases = [...new Set(jobs.map((job) => job.test))]
  return jobs.filter((job) => (cases.indexOf(job.test) + job.index) % total === part - 1)
}

/** 残りの時間の見積もり。まだ 1 つも終わっていないケースがあれば null */
export function remainingMs(
  done: ReadonlyMap<Job, { readonly ms: number }>,
  rest: readonly Job[],
  workers: number
): number | null {
  const used = new Map<TestCase, { ms: number; pairs: number }>()
  for (const [{ test, pairs }, { ms }] of done) {
    const sum = used.get(test) ?? { ms: 0, pairs: 0 }
    used.set(test, { ms: sum.ms + ms, pairs: sum.pairs + pairs })
  }
  let total = 0
  for (const { test, pairs } of rest) {
    const same = used.get(test)
    if (!same) return null
    total += (same.ms / same.pairs) * pairs
  }
  return total / workers
}
