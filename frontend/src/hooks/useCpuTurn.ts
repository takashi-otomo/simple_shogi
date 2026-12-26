import { useEffect, type Dispatch } from 'react'
import { isCpuTurn } from '../application/cpuOpponent'
import type { GameSession, GameSessionAction } from '../application/gameSession'
import type { CpuPlayer } from '../application/ports/cpuPlayer'
import { thinkingOf } from '../domain/cpu/levels'
import { chooseMove, type Thinking } from '../domain/cpu/chooseMove'

/** CPU がすぐに指すと、どの駒が動いたか分かりにくいので、指すまでに最低これだけ待つ */
export const CPU_MIN_WAIT_MS = 700

/** 思考が動かないときに、画面の側で代わりに使う読み。画面が固まらないように 1 手だけ読む */
const FALLBACK: Thinking = { depth: 1, quiescence: true }

/** CPU の番になったら考えさせ、指す。対局の状態が変わったら、考えるのを止める */
export function useCpuTurn(
  cpuPlayer: CpuPlayer,
  session: GameSession,
  dispatch: Dispatch<GameSessionAction>
): void {
  const { game, cpu } = session

  useEffect(() => {
    if (!cpu || !isCpuTurn({ game, cpu })) return
    const thinking: Thinking = { ...thinkingOf(cpu.level), style: cpu.style ?? undefined }
    const controller = new AbortController()
    const waited = new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, CPU_MIN_WAIT_MS)
      controller.signal.addEventListener('abort', () => clearTimeout(timer))
    })
    const chosen = cpuPlayer
      .choose({ position: game.position, past: game, thinking }, controller.signal)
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
      dispatch({ type: 'CPU_MOVE', game, command: result.command, fallback: result.fallback })
    })
    return () => controller.abort()
  }, [cpuPlayer, game, cpu, dispatch])
}
