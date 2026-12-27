import type { CpuOpponent } from '../cpu/opponent'
import type { Game } from '../game/game'
import { encodeMove } from '../shogi/moveCode'
import type { ClockState } from '../clock/types'
import type { GameRecord } from './types'
import type { GameSettings } from '../settings/types'

/** 端末の時計が戻っても記録が残るように、0 以上の整数にそろえる */
const toWholeSeconds = (seconds: number): number => Math.max(0, Math.trunc(seconds))

/**
 * 終局した対局から、対局履歴の 1 件を作る。
 * 終局していなければエラー。端末の時計のように外から来る値は、エラーにせず決まりに合わせてそろえる
 */
export function createGameRecord({
  id,
  game,
  clock,
  startedAt,
  endedAt,
  settings,
  cpu,
  usedUndo
}: {
  readonly id: string
  readonly game: Game
  readonly clock: ClockState
  readonly startedAt: Date
  readonly endedAt: Date
  readonly settings: Pick<GameSettings, 'players' | 'timeControl'>
  /** 相手の CPU。人どうしの対局では null */
  readonly cpu?: CpuOpponent | null
  readonly usedUndo?: boolean
}): GameRecord {
  if (game.status !== 'finished') throw new Error('終局していない対局は記録できません')
  const moves = game.kifu.map((entry) => encodeMove(entry.move))
  return {
    id,
    startedAt: startedAt.toISOString(),
    endedAt: (endedAt < startedAt ? startedAt : endedAt).toISOString(),
    winner: game.result.winner,
    endReason: game.result.endReason,
    totalMoves: moves.length,
    elapsedSeconds: toWholeSeconds(clock.elapsed),
    senteSeconds: toWholeSeconds(clock.sente),
    goteSeconds: toWholeSeconds(clock.gote),
    moves,
    players: settings.players,
    timeControl: settings.timeControl,
    ...(game.handicap && { handicap: game.handicap }),
    // 人物は画面に出すだけなので、記録には残さない
    ...(cpu && { cpu: { side: cpu.side, level: cpu.level, style: cpu.style } }),
    ...(usedUndo && { usedUndo })
  }
}

/** 1 手ずつ再生できるか。指し手の列を保存する前の記録は再生できない */
export function isReplayable(record: GameRecord): boolean {
  return record.moves !== undefined
}
