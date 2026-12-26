import { describe, expect, it } from 'vitest'
import { createInitialPosition, pieceAt } from './board'
import { HANDICAPS, handicapName, handicapPosition, isHandicap } from './handicap'
import { ALL_SQUARES } from './square'

const countOf = (position: ReturnType<typeof handicapPosition>, owner: 'sente' | 'gote') =>
  ALL_SQUARES.filter((sq) => pieceAt(position.board, sq)?.owner === owner).length

describe('handicapPosition', () => {
  it.each([
    ['lance', '香落ち', 1],
    ['bishop', '角落ち', 1],
    ['rook', '飛車落ち', 1],
    ['rookLance', '飛香落ち', 2],
    ['two', '二枚落ち', 2],
    ['four', '四枚落ち', 4],
    ['six', '六枚落ち', 6],
    ['eight', '八枚落ち', 8],
    ['ten', '十枚落ち', 10]
  ] as const)('%s（%s）は、上手の駒を %i 枚除き、上手から指す', (handicap, name, removed) => {
    const position = handicapPosition(handicap)
    expect(handicapName(handicap)).toBe(name)
    expect(countOf(position, 'gote')).toBe(20 - removed)
    expect(countOf(position, 'sente')).toBe(20)
    expect(position.turn).toBe('gote')
    expect(position.hands).toEqual(createInitialPosition().hands)
  })

  it('香落ちは、上手から見て左の香（１一）を除く', () => {
    const { board } = handicapPosition('lance')
    expect(pieceAt(board, { row: 0, col: 8 })).toBeNull()
    expect(pieceAt(board, { row: 0, col: 0 })?.type).toBe('lance')
  })

  it('十枚落ちの上手は、玉と歩だけ', () => {
    const { board } = handicapPosition('ten')
    const types = ALL_SQUARES.flatMap((sq) => {
      const piece = pieceAt(board, sq)
      return piece?.owner === 'gote' ? [piece.type] : []
    })
    expect(new Set(types)).toEqual(new Set(['king', 'pawn']))
  })

  it('平手（null）は、いつもの初期配置で先手から指す', () => {
    expect(handicapPosition(null)).toEqual(createInitialPosition())
  })
})

describe('isHandicap', () => {
  it('選べる 9 種類だけを受け付ける', () => {
    expect(HANDICAPS).toHaveLength(9)
    expect(HANDICAPS.every(isHandicap)).toBe(true)
    expect(['none', '', null, 3].some(isHandicap)).toBe(false)
  })
})
