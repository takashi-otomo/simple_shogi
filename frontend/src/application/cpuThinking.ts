/** CPU の 1 手の考え方。アプリ（Web Worker）と、USI のソフト（scripts/usi）で同じものを使う */
import { chooseMove, type Reading } from '../domain/cpu/chooseMove'
import { longThinkingOf, thinkingOf, type CpuLevel } from '../domain/cpu/levels'
import { isHopeless, resignLimitsOf } from '../domain/cpu/resign'
import type { CpuStyle } from '../domain/cpu/style'
import type { CpuTaste } from '../domain/cpu/taste'
import type { Past } from '../domain/cpu/search'
import type { Position } from '../domain/shogi/types'
import type { CpuTurnTime } from './cpuTurnTime'
import type { CpuChoice, CpuRequest } from './ports/cpuPlayer'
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
