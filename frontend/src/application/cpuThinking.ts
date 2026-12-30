/** CPU の 1 手の考え方。アプリ（Web Worker）と、USI のソフト（scripts/usi）で同じものを使う */
import { chooseMove, type Reading, type Thinking } from '../domain/cpu/chooseMove'
import { longThinkingOf, thinkingOf, type CpuLevel } from '../domain/cpu/levels'
import { isHopeless, resignLimitsOf } from '../domain/cpu/resign'
import type { CpuStyle } from '../domain/cpu/style'
import type { CpuTaste } from '../domain/cpu/taste'
import type { Past } from '../domain/cpu/search'
import type { Position } from '../domain/shogi/types'
import type { CpuTurnTime } from './cpuTurnTime'
import type { MoveCommand } from '../domain/shogi/moveCommand'
import type { CpuChoice, CpuRequest, CpuThought } from './ports/cpuPlayer'
import { seededRandom } from '../domain/cpu/seededRandom'

/** 手番の CPU のレベルと、使ってよい時間から、思考への依頼を作る */
export function cpuRequestOf(
  game: Past & { readonly position: Position },
  {
    level,
    style,
    taste
  }: {
    readonly level: CpuLevel
    readonly style: CpuStyle | null
    readonly taste?: CpuTaste
  },
  { stopAfterMs, thinksLonger }: Omit<CpuTurnTime, 'waitMs'>,
  seed?: string
): CpuRequest {
  return {
    position: game.position,
    past: game,
    thinking: {
      ...(thinksLonger ? longThinkingOf : thinkingOf)(level),
      style: style ?? undefined,
      taste
    },
    resign: resignLimitsOf(level),
    stopAfterMs,
    seed
  }
}

/** 依頼に答えるときに使う乱数。SEED があれば、SEED と手数で決まる */
export const randomOf = ({ seed, past }: Pick<CpuRequest, 'seed' | 'past'>): (() => number) =>
  seed === undefined ? Math.random : seededRandom(seed, past.kifu.length)

/** 思考が動かないときに、画面の側で代わりに使う読み。画面が固まらないように 1 手だけ読む */
const FALLBACK: Thinking = { depth: 1, quiescence: true }
/** 代わりの読みで指した手の印。時間を確かめる前にやめたのと同じに扱う */
export const FALLBACK_STOP = 0

/** 思考が動かないときの、代わりの手 */
export const fallbackMove = (
  game: Past & { readonly position: Position },
  seed?: string
): MoveCommand | null => chooseMove(game.position, randomOf({ seed, past: game }), FALLBACK, game)

/** 手を選び、読みの点と、読むのをやめた所も返す。stopAt を渡すと、時計を見ずに、同じ所で読むのをやめる */
export function thinkOver(
  request: CpuRequest,
  stopAt?: number
): CpuThought & { readonly choice: CpuChoice | null } {
  const deadline = performance.now() + (request.stopAfterMs ?? Infinity)
  let score: number | null = null
  let checks = 0
  let stopped = false
  const isStopped = () => {
    if (!stopped) {
      checks += 1
      stopped = stopAt === undefined ? performance.now() >= deadline : checks >= stopAt
    }
    return stopped
  }
  const choice = answerCpuRequest(
    { ...request, stopAfterMs: undefined },
    randomOf(request),
    isStopped,
    (reading) => {
      score = reading.score
    }
  )
  return { choice, score, stoppedAt: stopped ? checks : null }
}

/**
 * 指し手か投了を選ぶ。指せる手がなければ null
 * @param isStopped 外から止められたか。止められたら、その時の手で終える
 * @param onRead 手を選んだときに、読んだ内容を受け取る
 */
export function answerCpuRequest(
  { position, thinking, past, resign, stopAfterMs = Infinity }: CpuRequest,
  random: () => number,
  isStopped: () => boolean = () => false,
  onRead?: (reading: Reading) => void
): CpuChoice | null {
  const deadline = performance.now() + stopAfterMs
  const isTimeUp = () => performance.now() >= deadline || isStopped()
  const command = chooseMove(position, random, { ...thinking, isTimeUp, onRead }, past)
  if (command && isHopeless(position, command, { ...resign, isTimeUp })) return 'resign'
  return command
}
