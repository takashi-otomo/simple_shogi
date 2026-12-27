import { useEffect, useRef } from 'react'
import { isCpuTurn } from '../application/cpuOpponent'
import type { GameSession } from '../application/gameSession'
import type { SoundKind } from '../application/ports/sound'
import { clockCue } from '../domain/clock/clockCue'
import type { ClockState, PlayerClockLimit } from '../domain/clock/types'
import type { Game } from '../domain/game/game'

/**
 * 手番の側の時間切れが近づいたら音で知らせる。CPU の番では鳴らさない。
 * @param enabled 再生を開いている間は false
 */
export function useClockSound(
  { game, cpu }: Pick<GameSession, 'game' | 'cpu'>,
  limits: ClockState['limits'],
  play: (kind: SoundKind) => void,
  enabled: boolean
): void {
  const heard = enabled && game.status === 'playing' && !isCpuTurn({ game, cpu })
  const limit = heard ? (limits?.[game.position.turn] ?? null) : null
  // game は指し手や待ったで替わるので、手番ごとに数え直す目印にする
  const previous = useRef<{ game: Game; limit: PlayerClockLimit } | null>(null)

  useEffect(() => {
    const before = previous.current?.game === game ? previous.current.limit : null
    previous.current = limit && { game, limit }
    const cue = limit && clockCue(before, limit)
    if (cue) play(cue)
  }, [game, limit, play])
}
