import { useEffect, useEffectEvent, type Dispatch } from 'react'
import { isCpuTurn } from '../application/cpuOpponent'
import { cpuTurnTime } from '../application/cpuTurnTime'
import type { GameSession, GameSessionAction } from '../application/gameSession'
import type { CpuPlayer } from '../application/ports/cpuPlayer'
import type { CpuOpponent } from '../domain/cpu/opponent'
import type { ClockState, TimeControl } from '../domain/clock/types'
import { longThinkingOf, thinkingOf } from '../domain/cpu/levels'
import { resignLimitsOf } from '../domain/cpu/resign'
import { chooseMove, type Thinking } from '../domain/cpu/chooseMove'

/** 思考が動かないときに、画面の側で代わりに使う読み。画面が固まらないように 1 手だけ読む */
const FALLBACK: Thinking = { depth: 1, quiescence: true }

/** CPU の番になったら考えさせ、指すか投了する。対局の状態が変わったら、考えるのを止める */
export function useCpuTurn(
  cpuPlayer: CpuPlayer,
  session: GameSession,
  limits: ClockState['limits'],
  counting: TimeControl['counting'],
  dispatch: Dispatch<GameSessionAction>
): void {
  const { game, cpu } = session
  // 手番の始めの残り時間だけを使う。時計が進むたびに考え直さない
  const decideTime = useEffectEvent(({ level, side }: CpuOpponent) =>
    cpuTurnTime(level, limits?.[side] ?? null, counting)
  )

  useEffect(() => {
    if (!cpu || !isCpuTurn({ game, cpu })) return
    const { waitMs, stopAfterMs, thinksLonger } = decideTime(cpu)
    const thinking: Thinking = {
      ...(thinksLonger ? longThinkingOf : thinkingOf)(cpu.level),
      style: cpu.style ?? undefined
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
          resign: resignLimitsOf(cpu.level),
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
  }, [cpuPlayer, game, cpu, dispatch])
}
