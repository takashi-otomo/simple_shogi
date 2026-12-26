/** CPU どうしの対局を小さく分けて並列に動かすための、分け方と集計（副作用なし） */
import { CPU_LEVELS, type CpuLevel } from '../../src/domain/cpu/levels'
import type { MatchStats } from './match'

export interface Matchup {
  readonly a: CpuLevel
  readonly b: CpuLevel
}

export interface Chunk extends Matchup {
  readonly index: number
  /** 対局の組の数。1 組 = 先手と後手を入れ替えた 2 局 */
  readonly pairs: number
  readonly seed: number
}

/** 1 つのプロセスで続けて指す組の数。途中で切れたときに失う分を小さくする */
const PAIRS_PER_CHUNK = 2
/** 種 1 つあたりの、分けた数の上限 */
const CHUNKS_PER_SEED = 100_000

const toLevel = (text: string): CpuLevel | undefined =>
  CPU_LEVELS.find((level) => String(level) === text)

/** 「10:9」の形の並びを読む */
export function parseMatchups(texts: readonly string[]): Matchup[] {
  return texts.map((text) => {
    const [a, b, ...rest] = text.split(':').map(toLevel)
    if (!a || !b || rest.length > 0) throw new Error(`組み合わせは「10:9」の形で書く: ${text}`)
    return { a, b }
  })
}

/** どの組み合わせも最初の分から順に進む並びにする。早いうちに残りの時間を見積もれる */
export function planChunks(matchups: readonly Matchup[], pairs: number, seed: number): Chunk[] {
  const count = Math.ceil(pairs / PAIRS_PER_CHUNK)
  return Array.from({ length: count }, (_, index) =>
    matchups.map((matchup) => ({
      ...matchup,
      index,
      pairs: Math.min(PAIRS_PER_CHUNK, pairs - index * PAIRS_PER_CHUNK),
      seed: seed * CHUNKS_PER_SEED + index
    }))
  ).flat()
}

const sides = (
  list: readonly MatchStats[],
  key: 'slowest' | 'thinkingMs' | 'moves',
  join: (values: number[]) => number
) => ({ a: join(list.map((s) => s[key].a)), b: join(list.map((s) => s[key].b)) })

const sum = (values: readonly number[]): number => values.reduce((total, v) => total + v, 0)

export function mergeStats(list: readonly MatchStats[]): MatchStats {
  return {
    games: sum(list.map((s) => s.games)),
    points: sum(list.map((s) => s.points)),
    draws: sum(list.map((s) => s.draws)),
    plies: sum(list.map((s) => s.plies)),
    slowest: sides(list, 'slowest', (values) => Math.max(...values)),
    thinkingMs: sides(list, 'thinkingMs', sum),
    moves: sides(list, 'moves', sum)
  }
}

const sameMatchup = (x: Matchup, y: Matchup): boolean => x.a === y.a && x.b === y.b

/** 残りの時間の見積もり。まだ 1 つも終わっていない組み合わせがあれば null */
export function remainingMs(
  done: readonly { readonly chunk: Chunk; readonly ms: number }[],
  rest: readonly Chunk[],
  workers: number
): number | null {
  let total = 0
  for (const chunk of rest) {
    const same = done.filter((d) => sameMatchup(d.chunk, chunk))
    if (same.length === 0) return null
    total += (sum(same.map((d) => d.ms)) / sum(same.map((d) => d.chunk.pairs))) * chunk.pairs
  }
  return total / workers
}
