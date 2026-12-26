import type { Game } from '../../domain/game/game'
import { replayMoveCodes } from '../../domain/game/replay'
import { displayName } from '../../domain/settings/settings'
import type { Handicap } from '../../domain/shogi/handicap'
import type { GameRecord } from '../../domain/record/types'
import type { PlayerNames } from '../../domain/settings/types'
import { kifFileName, toKif } from './kif'

/** 書き出す KIF のファイル */
export interface KifFile {
  fileName: string
  text: string
}

/** KIF の対局者名。名前が空なら「先手」「後手」（駒落ちでは「下手」「上手」） */
const kifPlayers = (
  names: PlayerNames,
  handicap: Handicap | null
): { sente: string; gote: string } => ({
  sente: displayName(names, 'sente', handicap),
  gote: displayName(names, 'gote', handicap)
})

/** いまの対局（対局中でもよい）の棋譜を KIF にする */
export function exportGameKif(
  { game, startedAt, players }: { game: Game; startedAt: Date; players: PlayerNames },
  now: Date
): KifFile {
  const started = startedAt.toISOString()
  return {
    fileName: kifFileName(started, now),
    text: toKif({
      moves: game.kifu.map((entry) => entry.move),
      startedAt: started,
      handicap: game.handicap,
      players: kifPlayers(players, game.handicap),
      result: game.status === 'finished' ? game.result : undefined
    })
  }
}

/** 対局履歴の 1 件を KIF にする */
export function exportRecordKif(record: GameRecord, now: Date): KifFile {
  const { handicap = null } = record
  const { entries } = replayMoveCodes(record.moves ?? [], handicap)
  return {
    fileName: kifFileName(record.startedAt, now),
    text: toKif({
      moves: entries.map((entry) => entry.move),
      startedAt: record.startedAt,
      endedAt: record.endedAt,
      handicap,
      players: record.players && kifPlayers(record.players, handicap),
      result: { winner: record.winner, endReason: record.endReason }
    })
  }
}
