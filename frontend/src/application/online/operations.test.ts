import { describe, expect, it } from 'vitest'
import { createGame, playMove, startGame, type Game } from '../../domain/game/game'
import { parseMoveCode } from '../../domain/shogi/moveCode'
import { parseSquare } from '../../domain/shogi/square'
import { createGameSession, gameSessionReducer, type GameSession } from '../gameSession'
import { countTap, NO_OPERATIONS, reportOperations, type Tap } from './operations'

const play = (codes: readonly string[]): Game =>
  codes.reduce((game, code) => {
    const played = playMove(game, parseMoveCode(code))
    if (!played.ok) throw new Error(played.reason)
    return played.game
  }, startGame(createGame()))

/** 先手の画面で、codes のあとから指す */
const session = (...codes: string[]): GameSession => ({
  ...createGameSession(play(codes)),
  online: {
    you: 'sente',
    clock: {
      spent: {
        sente: { mainMs: 0, considerations: 0 },
        gote: { mainMs: 0, considerations: 0 }
      } as never,
      thinkMs: 0,
      receivedAt: 0
    }
  }
})
const at = (code: string): Tap => ({ square: parseSquare(code) })

/** 続けて押す。1 回ごとに 100 ミリ秒たつ */
function tap(start: GameSession, taps: readonly Tap[]) {
  let now = start
  let counted = NO_OPERATIONS
  taps.forEach((each, i) => {
    counted = countTap(counted, now, each, (i + 1) * 100)
    now = gameSessionReducer(
      now,
      each.square
        ? { type: 'SELECT_SQUARE', square: each.square }
        : { type: 'SELECT_HAND', pieceType: each.hand! }
    )
  })
  return counted
}

describe('オンラインの対局の、操作の数え方', () => {
  const opened = session('7776', '3334')

  it('選んで指すだけなら、数は 0。最初に触るまでの時間は 1 手に 1 つ', () => {
    expect(tap(opened, [at('27'), at('26')])).toMatchObject({
      reselects: 0,
      misses: 0,
      firstTouches: [100]
    })
  })

  it('別の駒の選び直しと、指せない所を分けて数える。選ぶのをやめたのは数えない', () => {
    const taps = [at('55'), at('27'), at('67'), at('67'), at('27'), at('24')]
    expect(tap(opened, taps)).toMatchObject({ reselects: 1, misses: 2, firstTouches: [100] })
  })

  it('持ち駒と盤の駒の選び直しも数え、持っていない駒は、指せない所と同じに数える', () => {
    const holding = session('7776', '3334', '8822+', '3122')
    expect(tap(holding, [{ hand: 'bishop' }, at('27'), { hand: 'rook' }])).toMatchObject({
      reselects: 1,
      misses: 1
    })
  })

  it('相手の番と、オンラインでない対局では数えない', () => {
    expect(tap(session('7776'), [at('33')])).toEqual(NO_OPERATIONS)
    expect(tap({ ...opened, online: null }, [at('55')])).toEqual(NO_OPERATIONS)
  })

  it('対局の最初の手は、時間を数えない', () => {
    expect(tap(session(), [at('77')]).firstTouches).toEqual([])
  })

  it('送るときは、時間を中央の値だけにする', () => {
    const report = reportOperations({ ...NO_OPERATIONS, firstTouches: [900, 100, 300] }, 'tall')
    expect(report).toEqual({ screen: 'tall', reselects: 0, misses: 0, firstTouchMs: 300 })
    expect(reportOperations(NO_OPERATIONS, 'pc').firstTouchMs).toBeNull()
  })
})
