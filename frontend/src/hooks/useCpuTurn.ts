import { useEffect, useEffectEvent, type Dispatch } from 'react'
import { isCpuTurn } from '../application/cpuOpponent'
import { cpuTurnTime } from '../application/cpuTurnTime'
import { cpuOf } from '../application/cpuWatch'
import type { GameSession, GameSessionAction } from '../application/gameSession'
import type { CpuPlayer } from '../application/ports/cpuPlayer'
import type { CpuOpponent } from '../domain/cpu/opponent'
import type { ClockState, TimeControl } from '../domain/clock/types'
import { longThinkingOf, thinkingOf } from '../domain/cpu/levels'
import { resignLimitsOf } from '../domain/cpu/resign'
import { chooseMove, type Thinking } from '../domain/cpu/chooseMove'

/** 思考が動かないときに、画面の側で代わりに使う読み。画面が固まらないように 1 手だけ読む */
const FALLBACK: Thinking = { depth: 1, quiescence: true }

/** 観戦の進め方 */
export interface CpuPace {
  /** false の間は、考えるのも指すのも止める */
  readonly running: boolean
  /** 指すまでに最低これだけ待つ */
  readonly waitMs: number
}

/** CPU の番になったら考えさせ、指すか投了する。対局の状態が変わったら、考えるのを止める */
export function useCpuTurn(
  cpuPlayer: CpuPlayer,
  session: GameSession,
  limits: ClockState['limits'],
  counting: TimeControl['counting'],
  dispatch: Dispatch<GameSessionAction>,
  /** 観戦のときだけ渡す */
  pace?: CpuPace
): void {
  const { game, cpu } = session
  const running = pace?.running ?? true
  // 手番の始めの残り時間だけを使う。時計が進むたびに考え直さない
  // 速さを変えても考え直さないように、間もここで読む
  const decideTime = useEffectEvent(({ level, side }: CpuOpponent) => {
    const time = cpuTurnTime(level, limits?.[side] ?? null, counting)
    return pace ? { ...time, waitMs: pace.waitMs } : time
  })

  useEffect(() => {
    const seat = isCpuTurn({ game, cpu }) ? cpuOf(cpu, game.position.turn) : null
    if (!running || !seat) return
    const { waitMs, stopAfterMs, thinksLonger } = decideTime(seat)
    const thinking: Thinking = {
      ...(thinksLonger ? longThinkingOf : thinkingOf)(seat.level),
      style: seat.style ?? undefined
    }
    const controller = new AbortController()
    const waited = new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, waitMs)
      controller.signal.addEventListener('abort', () => clearTimeout(timer))
    })
    const chosen = cpuPlayer
      .choose(
        {
          position: game.position,
          past: game,
          thinking,
          resign: resignLimitsOf(seat.level),
          stopAfterMs
        },
        controller.signal
      )
      .then(
        (command) => ({ command, fallback: false }),
        () =>
          controller.signal.aborted
            ? null
            : {
                command: chooseMove(game.position, Math.random, FALLBACK, game),
                fallback: true
              }
      )
    void Promise.all([chosen, waited]).then(([result]) => {
      if (controller.signal.aborted || !result?.command) return
      if (result.command === 'resign') {
        dispatch({ type: 'CPU_RESIGN', game })
        return
      }
      dispatch({ type: 'CPU_MOVE', game, command: result.command, fallback: result.fallback })
    })
    return () => controller.abort()
  }, [cpuPlayer, game, cpu, running, dispatch])
}
