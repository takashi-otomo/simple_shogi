/**
 * CPU どうしを対局させて、勝率を出す。強さを測るときだけ手元で使う。
 * 使い方: npx tsx scripts/cpu/match.ts <A> <B> <組の数> [乱数の種]
 * A と B は、段階の番号（1〜10）、deep-<調べる局面の数>（遠くまで読む考え方）、考え方の設定の JSON。
 * deep-64000+exchange のように、試している変更（src/domain/cpu/deep/trials.ts）を後ろに付けられる。
 * 段階の後に戦法も付けられる（例: 7:bougin）
 * 1 組 = 同じ出だしから、先手と後手を入れ替えた 2 局
 */
import { chooseMove, type Thinking } from '../../src/domain/cpu/chooseMove'
import { deepThinking, thinkingOf, type CpuLevel } from '../../src/domain/cpu/levels'
import { SearchMemory } from '../../src/domain/cpu/deep/memory'
import { isDeepTrial } from '../../src/domain/cpu/deep/trials'
import type { CpuStyle } from '../../src/domain/cpu/style'
import { createGame, playMove, startGame, type Game } from '../../src/domain/game/game'
import { wilson, type Range } from './cases/evaluate'
import { installKernelFromFile } from './kernel'

/** これを超えたら引き分けにする */
const MAX_PLIES = 256
/** 出だしの手数。偏りのない対局を集めるため、ここだけは弱い読みで無作為に指す */
const OPENING_PLIES = 8
const OPENING: Thinking = { depth: 1, quiescence: true, noise: 50 }

/** 種から決まる乱数（mulberry32） */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface MatchStats {
  games: number
  /** A の得点（勝ち 1、引き分け 0.5） */
  points: number
  draws: number
  plies: number
  /** 1 手にかかった最大の時間（ミリ秒） */
  slowest: Record<'a' | 'b', number>
  thinkingMs: Record<'a' | 'b', number>
  moves: Record<'a' | 'b', number>
}

function step(game: Game, random: () => number, thinking: Thinking): Game {
  const command = chooseMove(game.position, random, thinking, game)
  const result = command && playMove(game, command)
  if (!result?.ok) throw new Error('CPU が指せない手を選びました')
  return result.game
}

/** CPU ごとに分けた、読んだ局面の表。対局が変わるたびに消して使い回す */
export const createMemories = (): Record<'a' | 'b', SearchMemory> => ({
  a: new SearchMemory(),
  b: new SearchMemory()
})

export function playMatch(a: Thinking, b: Thinking, pairs: number, seed: number): MatchStats {
  const random = seededRandom(seed)
  const memories = createMemories()
  const stats: MatchStats = {
    games: 0,
    points: 0,
    draws: 0,
    plies: 0,
    slowest: { a: 0, b: 0 },
    thinkingMs: { a: 0, b: 0 },
    moves: { a: 0, b: 0 }
  }
  for (let pair = 0; pair < pairs; pair += 1) {
    let opening = startGame(createGame())
    while (opening.kifu.length < OPENING_PLIES && opening.status === 'playing') {
      opening = step(opening, random, OPENING)
    }
    for (const sideOfA of ['sente', 'gote'] as const) {
      let game = opening
      memories.a.clear()
      memories.b.clear()
      while (game.status === 'playing' && game.kifu.length < MAX_PLIES) {
        const who = game.position.turn === sideOfA ? 'a' : 'b'
        const started = performance.now()
        game = step(game, random, { ...(who === 'a' ? a : b), memory: memories[who] })
        const ms = performance.now() - started
        stats.slowest[who] = Math.max(stats.slowest[who], ms)
        stats.thinkingMs[who] += ms
        stats.moves[who] += 1
      }
      const winner = game.status === 'finished' ? game.result.winner : null
      stats.games += 1
      stats.plies += game.kifu.length
      if (winner === null) stats.draws += 1
      stats.points += winner === null ? 0.5 : winner === sideOfA ? 1 : 0
    }
  }
  return stats
}

/** 勝率と、その 95% の幅（引き分けは 0.5 勝として数える） */
export const winRate = ({
  points,
  games
}: Pick<MatchStats, 'points' | 'games'>): { rate: number; range: Range } => ({
  rate: points / games,
  range: wilson(points, games)
})

/** 対局の道具で使う、考え方の書き方を読む */
export function parseThinking(text: string): Thinking {
  const [, nodes, added] = /^deep-(\d+)((?:\+[a-z]+)*)$/.exec(text) ?? []
  if (nodes) {
    const names = added.split('+').slice(1)
    const unknown = names.filter((name) => !isDeepTrial(name))
    if (unknown.length > 0) throw new Error(`知らない変更: ${unknown.join('・')}`)
    const thinking = deepThinking(Number(nodes))
    return names.length > 0 ? { ...thinking, trials: names.filter(isDeepTrial) } : thinking
  }
  const [, level, style] = /^(\d+)(?::([a-z-]+))?$/.exec(text) ?? []
  if (!level) return JSON.parse(text)
  return { ...thinkingOf(Number(level) as CpuLevel), style: style as CpuStyle | undefined }
}

if (process.argv[1]?.endsWith('match.ts')) {
  installKernelFromFile()
  const [a, b, pairs, seed = '1'] = process.argv.slice(2)
  const stats = playMatch(parseThinking(a), parseThinking(b), Number(pairs), Number(seed))
  console.log(JSON.stringify({ a, b, ...winRate(stats), ...stats }))
}
