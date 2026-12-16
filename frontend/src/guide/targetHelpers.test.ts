import { describe, expect, it } from 'vitest'
import { cell, hand, tacticMarks } from './targets'

describe('cell', () => {
  it('マスと駒を指す。expect は駒の名前', () => {
    expect(cell('７六', '歩')).toEqual({
      target: { css: '.board [aria-label^="７六"]' },
      expect: '歩'
    })
  })

  it('駒を省くと expect は付かない（空きマス）', () => {
    expect(cell('５五')).toEqual({ target: { css: '.board [aria-label^="５五"]' } })
  })

  it('マスの書き方が違うと例外', () => {
    expect(() => cell('76', '歩')).toThrow()
    expect(() => cell('０六', '歩')).toThrow()
    expect(() => cell('７十', '歩')).toThrow()
  })
})

describe('hand', () => {
  it('持ち駒の 1 種類を指す', () => {
    expect(hand('先手', '角')).toEqual({
      target: { css: '[aria-label="先手の持ち駒"] [aria-label^="角 "]' },
      expect: '角'
    })
  })

  it('駒を省くと駒台全体を指す', () => {
    expect(hand('後手')).toEqual({ target: { role: 'region', name: '後手の持ち駒', exact: true } })
  })
})

describe('tacticMarks', () => {
  it('3 番目の要素はポイントの説明（#72）。なければ付けない', () => {
    const marks = tacticMarks(
      [cell('２七', '銀'), '２七の先手の銀', '銀が飛車の前に入ります。'],
      [cell('２八', '飛'), '２八の先手の飛']
    )
    expect(marks[0].point).toBe('銀が飛車の前に入ります。')
    expect(marks[1]).not.toHaveProperty('point')
  })

  it('番号を 1 から振り、expect と adjust を引き継ぐ', () => {
    const marks = tacticMarks(
      [cell('２七', '銀'), '銀が進む'],
      [hand('先手', '角'), '持ち駒', undefined, { badge: 'top' }]
    )
    expect(marks).toEqual([
      {
        target: { css: '.board [aria-label^="２七"]' },
        label: 1,
        caption: '銀が進む',
        expect: '銀'
      },
      {
        target: { css: '[aria-label="先手の持ち駒"] [aria-label^="角 "]' },
        label: 2,
        caption: '持ち駒',
        expect: '角',
        adjust: { badge: 'top' }
      }
    ])
  })
})
