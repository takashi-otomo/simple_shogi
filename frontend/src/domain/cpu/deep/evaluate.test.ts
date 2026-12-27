import { describe, expect, it } from 'vitest'
import { hand, makePosition } from '../../../test/fixtures'
import type { PieceType, Position } from '../../shogi/types'
import { DeepBoard } from './board'
import { evaluateDeep, termsOf } from './evaluate'
import type { DeepTrial } from './trials'

const EMPTY = '・ ・ ・ ・ ・ ・ ・ ・ ・'
const score = (position: Position, ...trials: DeepTrial[]) =>
  evaluateDeep(new DeepBoard(position), termsOf(trials))
/** その変更を入れたときの、先手から見た点の動き */
const effect = (position: Position, trial: DeepTrial) => score(position, trial) - score(position)

/** 後手玉のそばに先手の金がいる。attack がなければ、玉の周りに利きはない */
const attacked = (gold: string, senteHand: Partial<Record<PieceType, number>> = {}) =>
  makePosition({
    rows: [
      '・ ・ ・ ・ v王 ・ ・ ・ ・',
      EMPTY,
      gold,
      ...Array<string>(5).fill(EMPTY),
      '・ ・ ・ ・ ^王 ・ ・ ・ ・'
    ],
    senteHand: hand(senteHand)
  })
const NEAR = '・ ・ ・ ・ ^金 ・ ・ ・ ・'
const NONE = '・ ・ ・ ・ ・ ・ ・ ・ ・'

describe('hands: 相手の持ち駒で、玉の危なさを増やす', () => {
  it('玉の周りに利きがあるとき、攻める側の持ち駒が多いほど点が上がる', () => {
    expect(effect(attacked(NEAR), 'hands')).toBe(0)
    const one = effect(attacked(NEAR, { gold: 1 }), 'hands')
    expect(one).toBeGreaterThan(0)
    expect(effect(attacked(NEAR, { gold: 2 }), 'hands')).toBeGreaterThan(one)
  })

  it('玉の周りに利きがなければ、変わらない', () => {
    expect(effect(attacked(NONE, { gold: 2 }), 'hands')).toBe(0)
  })
})

describe('generals: 攻めに出た銀と成駒', () => {
  it('自玉から遠い銀とと金の減点がなくなり、金は変わらない', () => {
    const withPiece = (piece: string) => attacked(`${piece} ・ ・ ・ ・ ・ ・ ・ ・`)
    expect(effect(withPiece('^銀'), 'generals')).toBeGreaterThan(0)
    expect(effect(withPiece('^と'), 'generals')).toBeGreaterThan(0)
    expect(effect(withPiece('^金'), 'generals')).toBe(0)
  })
})

describe('escape: 玉の逃げ道', () => {
  it('攻められていて、逃げられるマスが少ないと危ない', () => {
    const surrounded = attacked(NEAR)
    const walled = {
      ...surrounded,
      board: makePosition({
        rows: [
          '・ ・ ・ v金 v王 v金 ・ ・ ・',
          EMPTY,
          NEAR,
          ...Array<string>(5).fill(EMPTY),
          '・ ・ ・ ・ ^王 ・ ・ ・ ・'
        ]
      }).board
    }
    expect(effect(walled, 'escape')).toBeGreaterThan(effect(surrounded, 'escape'))
  })

  it('玉の周りに利きがなければ、変わらない', () => {
    expect(effect(attacked(NONE), 'escape')).toBe(0)
  })
})

describe('phase: 序盤と終盤', () => {
  it('持ち駒が増えるほど、玉の危なさを重くみる', () => {
    const early = effect(attacked(NEAR), 'phase')
    const late = effect(attacked(NEAR, { rook: 2, bishop: 2, gold: 3 }), 'phase')
    expect(late).toBeGreaterThan(early)
  })
})

describe('place: 駒の位置', () => {
  it('中央へ出た銀は、最初の段の端の銀より高い', () => {
    const at = (row: number, cells: string) => {
      const rows = Array<string>(9).fill(EMPTY)
      rows[0] = '・ ・ ・ ・ v王 ・ ・ ・ ・'
      rows[8] = '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      rows[row] = cells
      return effect(makePosition({ rows }), 'place')
    }
    expect(at(4, '・ ・ ・ ・ ^銀 ・ ・ ・ ・')).toBeGreaterThan(
      at(8, '^銀 ・ ・ ・ ^王 ・ ・ ・ ・')
    )
  })
})
