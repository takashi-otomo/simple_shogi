import { describe, expect, it } from 'vitest'
import { hand, makePosition, sq } from '../../test/fixtures'
import { applyBoardMove, applyDrop } from '../shogi/rules'
import { revertMove } from './undo'

const position = () =>
  makePosition({
    rows: [
      '・ ・ ・ ・ v王 ・ ・ ・ ・',
      'v龍 ・ ・ ・ ・ ・ ・ ・ ・',
      '^銀 ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ^王 ・ ・ ・ ・'
    ],
    senteHand: { gold: 1, rook: 1 }
  })

describe('revertMove（指し手の取り消し）', () => {
  it.each([false, true])('成り駒を取る手（成り: %s）を元の局面に戻す', (promote) => {
    const before = position()
    const after = applyBoardMove(before, sq('93'), sq('92'), promote)
    expect(revertMove(after.position, after.move)).toEqual(before)
  })

  it('駒打ちを取り消すと持ち駒に戻る', () => {
    const before = position()
    const after = applyDrop(before, 'gold', sq('55'))
    const reverted = revertMove(after.position, after.move)
    expect(reverted).toEqual(before)
    expect(reverted.hands.sente).toEqual(hand({ gold: 1, rook: 1 }))
  })

  it('引数の局面を書き換えない', () => {
    const after = applyBoardMove(position(), sq('93'), sq('92'), true)
    const snapshot = structuredClone(after.position)
    revertMove(after.position, after.move)
    expect(after.position).toEqual(snapshot)
  })
})
