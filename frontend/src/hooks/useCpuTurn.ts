import { useEffect, useEffectEvent, type Dispatch } from 'react'
import { isCpuTurn } from '../application/cpuOpponent'
import { cpuRequestOf, FALLBACK_STOP, fallbackMove } from '../application/cpuThinking'
import { cpuTurnTime } from '../application/cpuTurnTime'
import { cpuOf } from '../application/cpuWatch'
import type { GameSession, GameSessionAction } from '../application/gameSession'
import type { CpuPlayer, CpuThought } from '../application/ports/cpuPlayer'
import type { CpuOpponent } from '../domain/cpu/opponent'
import type { ClockState, TimeControl } from '../domain/clock/types'

/** 観戦の進め方 */
export interface CpuPace {
  /** false の間は、考えるのも指すのも止める */
  readonly running: boolean
  /** 指すまでに最低これだけ待つ */
  readonly waitMs: number
}

/** 勝ちを後から確かめる対局の、CPU の指し方 */
export interface CpuProof {
  readonly seed: string
  /** 指すか投了するときに、考えた様子を知らせる。ply は、その手の前に何手指したか */
  onAnswer(ply: number, how: Pick<CpuThought, 'stoppedAt'> & { thinksLonger: boolean }): void
}

/** CPU の番になったら考えさせ、指すか投了する。対局の状態が変わったら、考えるのを止める */
export function useCpuTurn(
  cpuPlayer: CpuPlayer,
  session: GameSession,
  limits: ClockState['limits'],
  counting: TimeControl['counting'],
  dispatch: Dispatch<GameSessionAction>,
  /** 観戦のときだけ渡す */
  pace?: CpuPace,
  /** 勝ちを後から確かめる対局でだけ渡す */
  proof?: CpuProof | null
): void {
  const { game, cpu } = session
  const running = pace?.running ?? true
  // 手番の始めの残り時間だけを使う。時計が進むたびに考え直さない
  // 速さを変えても考え直さないように、間もここで読む
  const decideTime = useEffectEvent(({ level, side }: CpuOpponent) => {
    const time = cpuTurnTime(level, limits?.[side] ?? null, counting)
    return pace ? { ...time, waitMs: pace.waitMs } : time
  })

  const report = useEffectEvent((stoppedAt: number | null, thinksLonger: boolean) =>
    proof?.onAnswer(game.kifu.length, { stoppedAt, thinksLonger })
  )
  const seed = proof?.seed

  useEffect(() => {
    const seat = isCpuTurn({ game, cpu }) ? cpuOf(cpu, game.position.turn) : null
    if (!running || !seat) return
    const time = decideTime(seat)
    const controller = new AbortController()
    const waited = new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, time.waitMs)
      controller.signal.addEventListener('abort', () => clearTimeout(timer))
    })
    let thought: CpuThought = { score: null, stoppedAt: null }
    const onThought = (read: CpuThought) => {
      thought = read
    }
    const chosen = cpuPlayer
      .choose(cpuRequestOf(game, seat, time, seed), controller.signal, onThought)
      .then(
        (command) => ({ command, fallback: false }),
        () =>
          controller.signal.aborted
            ? null
            : {
                command: fallbackMove(game, seed),
                fallback: true
              }
      )
    void Promise.all([chosen, waited]).then(([result]) => {
      if (controller.signal.aborted || !result?.command) return
      report(result.fallback ? FALLBACK_STOP : thought.stoppedAt, time.thinksLonger)
      if (result.command === 'resign') {
        dispatch({ type: 'CPU_RESIGN', game })
        return
      }
      dispatch({
        type: 'CPU_MOVE',
        game,
        command: result.command,
        fallback: result.fallback,
        score: thought.score
      })
    })
    return () => controller.abort()
  }, [cpuPlayer, game, cpu, running, seed, dispatch])
}
