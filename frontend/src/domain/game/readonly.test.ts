import { describe, expect, it } from 'vitest'
import type { ClockState } from '../clock/types'
import type { GameRecord } from '../record/types'
import type { GameSettings } from '../settings/types'
import { cloneBoard, createInitialPosition } from '../shogi/board'
import type { Piece } from '../shogi/types'
import { createGame, type Game } from './game'

/**
 * ドメインの値は書き換えない、という決まりを型で守れていることを確かめる。
 * @ts-expect-error の行がエラーにならなくなると、型チェックが失敗する。
 * 書き換える関数は型を確かめるためだけのもので、呼ばない
 */
describe('ドメインの型は書き換えられない', () => {
  it('局面・棋譜・記録・設定・時計への代入は型エラーになる', () => {
    const writes = [
      (game: Game, piece: Piece) => {
        // @ts-expect-error 盤のマス
        game.position.board[0][0] = null
        // @ts-expect-error 盤の行
        game.position.board[0] = []
        // @ts-expect-error 持ち駒の枚数
        game.position.hands.sente.pawn = 1
        // @ts-expect-error 局面の手番
        game.position.turn = 'gote'
        // @ts-expect-error 駒の成り
        piece.promoted = true
        // @ts-expect-error 棋譜への追加
        game.kifu.push(game.kifu[0])
        // @ts-expect-error 棋譜の 1 手
        game.kifu[0].notation = ''
        // @ts-expect-error 局面の履歴
        game.positionHistory.pop()
      },
      (record: GameRecord, settings: GameSettings, clock: ClockState) => {
        // @ts-expect-error 記録の項目
        record.totalMoves = 0
        // @ts-expect-error 記録の指し手の列
        record.moves?.push('7776')
        // @ts-expect-error 対局者名
        settings.players.sente = ''
        // @ts-expect-error 持ち時間
        settings.timeControl.mainSeconds = 0
        // @ts-expect-error 時計の経過秒
        clock.elapsed = 0
      }
    ]
    expect(writes).toHaveLength(2)
  })

  it('cloneBoard で複製した盤だけは書き換えてよく、元の局面は変わらない', () => {
    const { position } = createGame()
    const board = cloneBoard(position.board)
    board[6][0] = null
    expect(position).toEqual(createInitialPosition())
  })
})
