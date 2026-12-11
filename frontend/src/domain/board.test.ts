import { describe, it, expect } from 'vitest'
import {
  createInitialBoard,
  emptyHand,
  createInitialPosition,
  cloneBoard,
  isInside,
  sameSquare,
  pieceAt,
  squareName
} from './board'
import { INITIAL_ROWS, parseBoard, sq } from '../test/fixtures'

const EMPTY_HAND = { rook: 0, bishop: 0, gold: 0, silver: 0, knight: 0, lance: 0, pawn: 0 }

describe('createInitialBoard', () => {
  it('平手の初期配置', () => {
    expect(createInitialBoard()).toEqual(parseBoard(INITIAL_ROWS))
  })

  it('先手・後手 20 枚ずつの計 40 枚', () => {
    const pieces = createInitialBoard()
      .flat()
      .filter((p) => p !== null)
    expect(pieces).toHaveLength(40)
    expect(pieces.filter((p) => p.owner === 'sente')).toHaveLength(20)
    expect(pieces.filter((p) => p.owner === 'gote')).toHaveLength(20)
  })

  it('飛角と王の位置', () => {
    const board = createInitialBoard()
    expect(board[7][7]).toEqual({ type: 'rook', owner: 'sente', promoted: false }) // ２八
    expect(board[7][1]).toEqual({ type: 'bishop', owner: 'sente', promoted: false }) // ８八
    expect(board[1][1]).toEqual({ type: 'rook', owner: 'gote', promoted: false }) // ８二
    expect(board[1][7]).toEqual({ type: 'bishop', owner: 'gote', promoted: false }) // ２二
    expect(board[8][4]).toEqual({ type: 'king', owner: 'sente', promoted: false })
    expect(board[0][4]).toEqual({ type: 'king', owner: 'gote', promoted: false })
  })

  it('呼ぶたびに独立した盤を返す', () => {
    const a = createInitialBoard()
    const b = createInitialBoard()
    a[6][0] = null
    expect(b[6][0]).not.toBeNull()
  })
})

describe('emptyHand', () => {
  it('全種 0 で、毎回新しいオブジェクト', () => {
    const a = emptyHand()
    expect(a).toEqual(EMPTY_HAND)
    a.pawn = 1
    expect(emptyHand()).toEqual(EMPTY_HAND)
  })
})

describe('createInitialPosition', () => {
  it('初期盤・持ち駒なし・先手番', () => {
    expect(createInitialPosition()).toEqual({
      board: parseBoard(INITIAL_ROWS),
      hands: { sente: EMPTY_HAND, gote: EMPTY_HAND },
      turn: 'sente'
    })
  })

  it('先手と後手の持ち駒は別のオブジェクト', () => {
    const { hands } = createInitialPosition()
    expect(hands.sente).not.toBe(hands.gote)
  })
})

describe('cloneBoard', () => {
  it('内容が同じで、行を書き換えても元に影響しない', () => {
    const original = createInitialBoard()
    const copy = cloneBoard(original)
    expect(copy).toEqual(original)
    expect(copy).not.toBe(original)
    copy[6][0] = null
    expect(original[6][0]).not.toBeNull()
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

describe('pieceAt', () => {
  it('駒があれば駒、なければ null', () => {
    const board = createInitialBoard()
    expect(pieceAt(board, sq('７七'))).toEqual({ type: 'pawn', owner: 'sente', promoted: false })
    expect(pieceAt(board, sq('５五'))).toBeNull()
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
