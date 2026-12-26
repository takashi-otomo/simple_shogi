/** テスト用に、途中の局面から始まる対局を作るヘルパー */
import { createGameSession, type GameSession } from '../application/gameSession'
import type { Game, GameResult } from '../domain/game/game'
import { positionKey } from '../domain/shogi/repetition'
import { isInCheck } from '../domain/shogi/rules'
import type { Position } from '../domain/shogi/types'

/** 指定した局面から始まる、対局中の対局 */
export function playingGame(position: Position): Game {
  return {
    status: 'playing',
    handicap: null,
    position,
    inCheck: isInCheck(position.board, position.turn),
    kifu: [],
    positionHistory: [positionKey(position)]
  }
}

export function playingSession(position: Position): GameSession {
  return createGameSession(playingGame(position))
}

/** 終局の結果。終局していなければ、勝者も理由も null */
export function resultOf({ game }: GameSession): GameResult | { winner: null; endReason: null } {
  return game.status === 'finished' ? game.result : { winner: null, endReason: null }
}
