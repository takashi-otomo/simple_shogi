import { describe, it, expect } from 'vitest'
import {
  ALL_SQUARES,
  BOARD_SIZE,
  fileOf,
  isInside,
  parseSquare,
  rankOf,
  sameSquare,
  squareCode,
  squareName,
  squareOf
} from './square'

describe('ALL_SQUARES', () => {
  it('9 × 9 の 81 マスを、上の段の左から順に、重なりなく並べる', () => {
    expect(BOARD_SIZE).toBe(9)
    expect(ALL_SQUARES).toHaveLength(81)
    expect(ALL_SQUARES[0]).toEqual({ row: 0, col: 0 })
    expect(ALL_SQUARES[1]).toEqual({ row: 0, col: 1 })
    expect(ALL_SQUARES[80]).toEqual({ row: 8, col: 8 })
    expect(new Set(ALL_SQUARES.map(squareCode)).size).toBe(81)
  })
})

describe('筋・段とマスの変換', () => {
  it('全 81 マスで、符号にしてから読むと元のマスに戻る', () => {
    for (const sq of ALL_SQUARES) {
      expect(parseSquare(squareCode(sq))).toEqual(sq)
      expect(squareOf(fileOf(sq), rankOf(sq))).toEqual(sq)
    }
  })

  it.each([
    [0, 0, 9, 1, '91'],
    [0, 8, 1, 1, '11'],
    [8, 0, 9, 9, '99'],
    [8, 8, 1, 9, '19'],
    [5, 2, 7, 6, '76']
  ])('row=%i col=%i は %i 筋 %i 段（%s）', (row, col, file, rank, code) => {
    const sq = { row, col }
    expect(fileOf(sq)).toBe(file)
    expect(rankOf(sq)).toBe(rank)
    expect(squareCode(sq)).toBe(code)
  })

  it.each([
    [0, 1],
    [10, 1],
    [1, 0],
    [1, 10],
    [1.5, 1]
  ])('%d 筋 %d 段は盤の外なのでエラー', (file, rank) => {
    expect(() => squareOf(file, rank)).toThrow()
  })

  it.each(['', '7', '760', '06', '70', 'ab'])('符号 %j は読めないのでエラー', (code) => {
    expect(() => parseSquare(code)).toThrow(`マスの指定が正しくありません: ${code}`)
  })
})

describe('isInside', () => {
  it.each([
    [0, 0, true],
    [8, 8, true],
    [4, 4, true],
    [-1, 0, false],
    [0, -1, false],
    [9, 0, false],
    [0, 9, false]
  ])('row=%i col=%i → %s', (row, col, expected) => {
    expect(isInside({ row, col })).toBe(expected)
  })
})

describe('sameSquare', () => {
  it('行と列が一致すれば true', () => {
    expect(sameSquare({ row: 2, col: 3 }, { row: 2, col: 3 })).toBe(true)
    expect(sameSquare({ row: 2, col: 3 }, { row: 3, col: 2 })).toBe(false)
    expect(sameSquare({ row: 2, col: 3 }, { row: 2, col: 4 })).toBe(false)
    expect(sameSquare({ row: 2, col: 3 }, { row: 1, col: 3 })).toBe(false)
  })
})

describe('squareName', () => {
  it.each([
    [5, 2, '７六'],
    [0, 0, '９一'],
    [0, 8, '１一'],
    [8, 0, '９九'],
    [8, 8, '１九'],
    [4, 4, '５五']
  ])('row=%i col=%i → %s', (row, col, name) => {
    expect(squareName({ row, col })).toBe(name)
  })

  it('段は一〜九', () => {
    const names = Array.from({ length: 9 }, (_, row) => squareName({ row, col: 4 }))
    expect(names).toEqual(['５一', '５二', '５三', '５四', '５五', '５六', '５七', '５八', '５九'])
  })

  it('筋は左から ９〜１', () => {
    const names = Array.from({ length: 9 }, (_, col) => squareName({ row: 0, col }))
    expect(names).toEqual(['９一', '８一', '７一', '６一', '５一', '４一', '３一', '２一', '１一'])
  })
})
