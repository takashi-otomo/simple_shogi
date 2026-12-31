import { describe, expect, it } from 'vitest'
import type { PieceType } from '../domain/shogi/types'
import { GUIDE } from './content'
import { pieceMoveRows } from './pieceMoves'

/** ・ = 何もないマス、● = 行けるマス、駒 = 駒のあるマス */
const draw = (type: PieceType, promoted = false): string[] =>
  pieceMoveRows({ type, promoted }).map((row) =>
    row.map((cell) => ({ empty: '・', target: '●', piece: '駒' })[cell]).join('')
  )

describe('pieceMoveRows', () => {
  it.each<[string, PieceType, boolean, string[]]>([
    ['歩', 'pawn', false, ['・・・・・', '・・●・・', '・・駒・・', '・・・・・', '・・・・・']],
    ['香車', 'lance', false, ['・・●・・', '・・●・・', '・・駒・・', '・・・・・', '・・・・・']],
    ['桂馬', 'knight', false, ['・●・●・', '・・・・・', '・・駒・・', '・・・・・', '・・・・・']],
    ['銀', 'silver', false, ['・・・・・', '・●●●・', '・・駒・・', '・●・●・', '・・・・・']],
    ['金', 'gold', false, ['・・・・・', '・●●●・', '・●駒●・', '・・●・・', '・・・・・']],
    ['王様', 'king', false, ['・・・・・', '・●●●・', '・●駒●・', '・●●●・', '・・・・・']],
    ['飛車', 'rook', false, ['・・●・・', '・・●・・', '●●駒●●', '・・●・・', '・・●・・']],
    ['角', 'bishop', false, ['●・・・●', '・●・●・', '・・駒・・', '・●・●・', '●・・・●']],
    ['龍', 'rook', true, ['・・●・・', '・●●●・', '●●駒●●', '・●●●・', '・・●・・']],
    ['馬', 'bishop', true, ['●・・・●', '・●●●・', '・●駒●・', '・●●●・', '●・・・●']]
  ])('%s の行けるマス', (_, type, promoted, rows) => {
    expect(draw(type, promoted)).toEqual(rows)
  })

  it.each<PieceType>(['pawn', 'lance', 'knight', 'silver'])('成った %s は金と同じ', (type) => {
    expect(draw(type, true)).toEqual(draw('gold'))
  })
})

describe('駒ごとの動き方の章', () => {
  const section = GUIDE.sections.find((s) => s.id === 'pieces')
  const moves = section?.steps.flatMap((step) => step.moves ?? []) ?? []

  it('8 種類の駒と、成った 6 種類の駒が、1 つずつある', () => {
    const keys = moves.map((m) => `${m.promoted ? '+' : ''}${m.type}`)
    expect([...keys].sort()).toEqual(
      [
        ...['king', 'rook', 'bishop', 'gold', 'silver', 'knight', 'lance', 'pawn'],
        ...['+rook', '+bishop', '+silver', '+knight', '+lance', '+pawn']
      ].sort()
    )
  })

  it('どの駒にも、名前と動き方の説明がある', () => {
    for (const move of moves) {
      expect(move.name.trim()).not.toBe('')
      expect(move.caption.trim()).not.toBe('')
    }
  })
})
