/** CPU が 1 手に使う時間の決まり。考え方の説明は docs/cpu-player.md */
import type { PlayerClockLimit, TimeControl } from '../domain/clock/types'
import type { CpuLevel } from '../domain/cpu/levels'

/** CPU がすぐに指すと、どの駒が動いたか分かりにくいので、指すまでに最低これだけ待つ */
export const CPU_MIN_WAIT_MS = 700

/** この段階から上は、時間切れで負けないように、考えるのを途中で切り上げる */
const FIRST_CAREFUL_LEVEL = 7
/** この段階から上は、時間に余裕があれば、難しい局面で長く考える */
const FIRST_LONG_THINKING_LEVEL = 9
/** この段階から上は、時間制限がなくても、1 手の上限で切り上げる。遅い端末で待たせすぎないため */
const FIRST_CAPPED_LEVEL = 11

/** 残り時間は秒に切り上げた値なので、その 1 秒と、思考の受け渡しや描画の遅れの分 */
const MARGIN_MS = 1500
/** 相手を待たせすぎないための、1 手の上限 */
const MAX_THINK_MS = 10_000
const MIN_THINK_MS = 50
/** 持ち時間は、残りのこの分の 1 ずつ使う。残りが減るほど早く指す */
const MAIN_TIME_SHARE = 20
/** 秒読みがない切れ負けでは、長い対局でも使い切らないように、少しずつ使う */
const SUDDEN_DEATH_SHARE = 50
/** これだけ使えるなら、長く考える */
const LONG_THINKING_MS = 3000

export interface CpuTurnTime {
  /** 指すまでに最低これだけ待つ */
  readonly waitMs: number
  /** 考え始めてからこれだけたったら、読むのをやめて指す。省略すると、最後まで読む */
  readonly stopAfterMs?: number
  /** 難しい局面で長く考えてよいか */
  readonly thinksLonger: boolean
}

/**
 * 手番の始めに、この手に使う時間を決める。
 * @param limit CPU の残り時間。時間制限がなければ null
 */
export function cpuTurnTime(
  level: CpuLevel,
  limit: PlayerClockLimit | null,
  counting?: TimeControl['counting']
): CpuTurnTime {
  if (!limit) {
    return {
      waitMs: CPU_MIN_WAIT_MS,
      ...(level >= FIRST_CAPPED_LEVEL && { stopAfterMs: MAX_THINK_MS }),
      thinksLonger: false
    }
  }
  const mainMs = limit.mainLeft * 1000
  // 考慮時間は、遅れたときの備えに残し、使うつもりの時間には入れない
  const byoyomiMs = (limit.byoyomiLeft ?? 0) * 1000
  const usable = mainMs + byoyomiMs - MARGIN_MS
  // 秒読みの中と、1 分未満が減らないストップウォッチ方式では、使っても残りが減らない
  const isFree = mainMs === 0 || counting === 'stopwatch'
  const share = isFree
    ? usable
    : byoyomiMs > 0
      ? mainMs / MAIN_TIME_SHARE + byoyomiMs / 2
      : usable / SUDDEN_DEATH_SHARE
  const budget = Math.max(MIN_THINK_MS, Math.min(MAX_THINK_MS, usable, share))
  return {
    waitMs: Math.min(CPU_MIN_WAIT_MS, budget),
    ...(level >= FIRST_CAREFUL_LEVEL && { stopAfterMs: budget }),
    thinksLonger: level >= FIRST_LONG_THINKING_LEVEL && budget >= LONG_THINKING_MS
  }
}
