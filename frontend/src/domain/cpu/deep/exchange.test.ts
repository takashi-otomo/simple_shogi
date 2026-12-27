import { describe, expect, it } from 'vitest'
import { hand, makePosition } from '../../../test/fixtures'
import { DeepBoard, dropOf, squareOf, toOf } from './board'
import { EXCHANGE } from './evaluate'
import { exchangeGain } from './exchange'

const [PAWN, LANCE, ROOK] = [1, 2, 7]

/** ５五へ歩を打つ手の損得。column は ５筋の 9 マス（上から） */
function gainOfDrop(column: readonly string[]): number {
  const rows = column.map((piece) => `・ ・ ・ ・ ${piece} ・ ・ ・ ・`)
  const board = new DeepBoard(makePosition({ rows, senteHand: hand({ pawn: 1 }) }))
  const moves = new Int32Array(600)
  const end = board.generate(moves, 0, 'all')
  const move = moves.subarray(0, end).find((m) => dropOf(m) === PAWN && toOf(m) === squareOf(4, 4))
  return exchangeGain(board, move!)
}

describe('exchangeGain', () => {
  it('取られても取り返せなければ、駒の分だけ損', () => {
    expect(gainOfDrop(['・', '・', '・', 'v飛', '・', '・', '・', '・', '・'])).toBe(
      -EXCHANGE[PAWN]
    )
  })

  it('取り返すと得になる駒では、相手は取らない', () => {
    expect(gainOfDrop(['・', '・', '・', 'v飛', '・', '・', '・', '・', '^香'])).toBe(0)
  })

  it('前の飛車が動くまで、後ろの香車では取れない', () => {
    // 香 → 飛 の順に取れるなら相手は取るが、飛 が先なので取らない
    const front = ['v香', '・', '・', 'v飛', '・', '・', '・', '・', '^香']
    expect(EXCHANGE[LANCE]).toBeLessThan(EXCHANGE[ROOK])
    expect(gainOfDrop(front)).toBe(0)
  })

  it('前の駒が動いた後は、後ろの飛び道具も使う', () => {
    // v香 が取り、^香 が取り返しても、後ろの v飛 がもう一度取れる
    const backed = ['・', '・', 'v飛', 'v香', '・', '・', '・', '・', '^香']
    expect(gainOfDrop(backed)).toBe(-EXCHANGE[PAWN])
  })

  it('間に利かない駒があれば、その後ろの駒は使えない', () => {
    expect(gainOfDrop(['・', 'v飛', 'v桂', '・', '・', '・', '・', '・', '・'])).toBe(0)
  })
  it('空の盤では損も得もない', () => {
    expect(gainOfDrop(Array<string>(9).fill('・'))).toBe(0)
  })
})
