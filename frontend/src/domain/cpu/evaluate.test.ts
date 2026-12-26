import { describe, expect, it } from 'vitest'
import { createInitialPosition } from '../shogi/board'
import { opponent } from '../shogi/pieces'
import type { Position } from '../shogi/types'
import { makePosition } from '../../test/fixtures'
import { evaluate } from './evaluate'

const EMPTY = '・ ・ ・ ・ ・ ・ ・ ・ ・'
const rows = (extra: string) => [
  '・ ・ ・ ・ v王 ・ ・ ・ ・',
  EMPTY,
  EMPTY,
  EMPTY,
  extra,
  EMPTY,
  EMPTY,
  EMPTY,
  '・ ・ ・ ・ ^王 ・ ・ ・ ・'
]

/** 盤を 180 度回し、先手と後手を入れ替える */
const swapSides = (p: Position): Position => ({
  board: [...p.board]
    .reverse()
    .map((row) =>
      [...row].reverse().map((cell) => cell && { ...cell, owner: opponent(cell.owner) })
    ),
  hands: { sente: p.hands.gote, gote: p.hands.sente },
  turn: opponent(p.turn)
})

describe('evaluate', () => {
  it('初期局面は互角（0 点）', () => {
    expect(evaluate(createInitialPosition(), 'sente')).toBe(0)
    expect(evaluate(createInitialPosition(), 'gote')).toBe(0)
  })

  it('歩 1 枚の得は 100 点', () => {
    const position = makePosition({ rows: rows('・ ・ ・ ・ ^歩 ・ ・ ・ ・') })
    expect(evaluate(position, 'sente')).toBe(100)
    expect(evaluate(position, 'gote')).toBe(-100)
  })

  it('持ち駒も数える', () => {
    const position = makePosition({ rows: rows(EMPTY), goteHand: { rook: 1 } })
    expect(evaluate(position, 'gote')).toBeGreaterThan(evaluate(position, 'sente'))
  })

  it.each(['歩 と', '香 杏', '桂 圭', '銀 全', '角 馬', '飛 龍'])(
    '成り駒は成る前より高い: %s',
    (pair) => {
      const [before, after] = pair
        .split(' ')
        .map((p) =>
          evaluate(makePosition({ rows: rows(`・ ・ ・ ・ ^${p} ・ ・ ・ ・`) }), 'sente')
        )
      expect(after).toBeGreaterThan(before)
    }
  )

  it('先手と後手を入れ替えると符号が逆になる', () => {
    const position = makePosition({
      rows: rows('^龍 ・ v銀 ・ ^歩 ・ v馬 ・ v香'),
      senteHand: { gold: 2, pawn: 3 },
      goteHand: { knight: 1 }
    })
    expect(evaluate(position, 'sente')).not.toBe(0)
    expect(evaluate(swapSides(position), 'sente')).toBe(-evaluate(position, 'sente'))
  })
})
