/** サーバーから届いた通知を積み重ねた、部屋の対局。勝敗と時計は、これを正とする */
import {
  createGame,
  endGame,
  playMove,
  startGame,
  type Game,
  type GameResult
} from '../../domain/game/game'
import { parseMoveCode } from '../../domain/shogi/moveCode'
import { opponent } from '../../domain/shogi/pieces'
import type { Player } from '../../domain/shogi/types'
import type { ServerClock } from '../gameSession'
import type { ClockView, RoomEnding, RoomTerms, ServerMessage } from './protocol'

export interface ServedGame {
  readonly you: Player
  readonly terms: RoomTerms
  /** 2 人そろうまでは idle */
  readonly game: Game
  readonly clock: ServerClock
  /** 相手がつながらなくなった時刻（ミリ秒）。つながっていれば null */
  readonly peerOfflineSince: number | null
}

const received = (clock: ClockView, now: number): ServerClock => ({ ...clock, receivedAt: now })

const end = (game: Game, { reason, winner }: RoomEnding): Game =>
  endGame(game, { endReason: reason, winner } as GameResult)

function play(game: Game, code: string): Game {
  const played = playMove(game, parseMoveCode(code))
  if (!played.ok) throw new Error(`指せない手が届いた: ${code}`)
  return played.game
}

/** 通知を反映する。手が抜けていて続けられなければ null（つなぎ直して、もらい直す） */
export function receive(
  served: ServedGame | null,
  message: ServerMessage,
  now: number
): ServedGame | null {
  if (message.type === 'state') {
    const { you, terms, status, moves, clock, online, ending } = message
    const idle = createGame(terms.handicap)
    const game = status === 'waiting' ? idle : moves.reduce(play, startGame(idle))
    return {
      you,
      terms,
      game: ending ? end(game, ending) : game,
      clock: received(clock, now),
      // いつから切れているかは分からないので、いまから数える。あとで presence が届けば直る
      peerOfflineSince: online[opponent(you)] ? null : (served?.peerOfflineSince ?? now)
    }
  }
  if (!served) return null
  switch (message.type) {
    case 'moved': {
      if (message.ply < served.game.kifu.length) return served
      if (message.ply > served.game.kifu.length) return null
      return {
        ...served,
        game: play(served.game, message.code),
        clock: received(message.clock, now)
      }
    }
    case 'ended':
      return { ...served, game: end(served.game, message.ending) }
    case 'presence':
      return message.player === served.you
        ? served
        : { ...served, peerOfflineSince: message.online ? null : now - message.offlineMs }
    case 'rejected':
      return served
  }
}
