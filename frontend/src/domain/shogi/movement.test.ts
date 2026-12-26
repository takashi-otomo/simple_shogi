import { describe, it, expect } from 'vitest'
import { countAttacks, getPseudoMoveTargets, isSquareAttackedBy } from './movement'
import { INITIAL_ROWS, parseBoard, sq, squaresToCodes } from '../../test/fixtures'
import { ALL_SQUARES } from './square'
import type { Board, PieceType, Player, Square } from './types'

const EMPTY_ROWS = Array.from({ length: 9 }, () => '・ ・ ・ ・ ・ ・ ・ ・ ・')

type Placement = [string, PieceType, Player, boolean?]

function boardWith(...placements: Placement[]): Board {
  const board = parseBoard(EMPTY_ROWS)
  for (const [at, type, owner, promoted = false] of placements) {
    const { row, col } = sq(at)
    board[row][col] = { type, owner, promoted }
  }
  return board
}

/** '55 54' → ソート済みの配列 */
const codes = (list: string): string[] => (list === '' ? [] : list.split(' ').sort())

const targets = (board: Board, from: string): string[] =>
  squaresToCodes(getPseudoMoveTargets(board, sq(from)))

/** 盤を 180° 回したマス（後手の期待値は先手の点対称） */
const flip = (code: string): string => `${10 - Number(code[0])}${10 - Number(code[1])}`

const GOLD = '44 54 64 45 65 56'
const KING = '44 54 64 45 65 46 56 66'
const ROOK = '51 52 53 54 56 57 58 59 15 25 35 45 65 75 85 95'
const BISHOP = '11 22 33 44 66 77 88 99 19 28 37 46 64 73 82 91'

// ５五に置いた先手の駒の移動先（'筋段'）
const FROM_CENTER: [string, PieceType, boolean, string][] = [
  ['王', 'king', false, KING],
  ['金', 'gold', false, GOLD],
  ['銀', 'silver', false, '44 54 64 46 66'],
  ['桂', 'knight', false, '43 63'],
  ['香', 'lance', false, '51 52 53 54'],
  ['歩', 'pawn', false, '54'],
  ['飛', 'rook', false, ROOK],
  ['角', 'bishop', false, BISHOP],
  ['龍', 'rook', true, `${ROOK} 44 64 46 66`],
  ['馬', 'bishop', true, `${BISHOP} 54 45 65 56`],
  ['成銀', 'silver', true, GOLD],
  ['成桂', 'knight', true, GOLD],
  ['成香', 'lance', true, GOLD],
  ['と', 'pawn', true, GOLD]
]

describe('getPseudoMoveTargets: 各駒の動き', () => {
  describe.each(FROM_CENTER)('%s', (_name, type, promoted, expected) => {
    it('先手', () => {
      const board = boardWith(['55', type, 'sente', promoted])
      expect(targets(board, '55')).toEqual(codes(expected))
    })

    it('後手（上下反転）', () => {
      const board = boardWith(['55', type, 'gote', promoted])
      expect(targets(board, '55')).toEqual(codes(expected).map(flip).sort())
    })
  })

  it('空きマスからは []', () => {
    expect(getPseudoMoveTargets(boardWith(), sq('55'))).toEqual([])
  })
})

describe('getPseudoMoveTargets: 盤端', () => {
  it.each<[string, PieceType, Player, string, string]>([
    ['隅の王', 'king', 'sente', '99', '89 98 88'],
    ['右上隅の王', 'king', 'gote', '11', '21 12 22'],
    ['端の金', 'gold', 'sente', '15', '14 24 25 16'],
    ['端の銀', 'silver', 'sente', '95', '94 84 86'],
    ['端の桂（片側のみ）', 'knight', 'sente', '95', '83'],
    ['後手の端の桂', 'knight', 'gote', '95', '87'],
    ['奥の段の先手の歩', 'pawn', 'sente', '51', ''],
    ['奥の段の後手の歩', 'pawn', 'gote', '59', ''],
    ['２段目の先手の桂', 'knight', 'sente', '52', ''],
    ['隅の角', 'bishop', 'sente', '99', '88 77 66 55 44 33 22 11'],
    ['隅の飛', 'rook', 'sente', '11', '21 31 41 51 61 71 81 91 12 13 14 15 16 17 18 19']
  ])('%s', (_name, type, owner, from, expected) => {
    expect(targets(boardWith([from, type, owner]), from)).toEqual(codes(expected))
  })
})

describe('getPseudoMoveTargets: 他の駒との関係', () => {
  it('味方の駒は含まず、その先へも進めない', () => {
    const board = boardWith(
      ['55', 'rook', 'sente'],
      ['53', 'pawn', 'sente'],
      ['35', 'pawn', 'sente']
    )
    expect(targets(board, '55')).toEqual(codes('54 56 57 58 59 45 65 75 85 95'))
  })

  it('相手の駒は取れるマスに含み、その先へは進めない', () => {
    const board = boardWith(['55', 'rook', 'sente'], ['53', 'pawn', 'gote'], ['35', 'pawn', 'gote'])
    expect(targets(board, '55')).toEqual(codes('54 53 56 57 58 59 45 35 65 75 85 95'))
  })

  it('角と馬の斜めも駒で止まる', () => {
    const blockers: Placement[] = [
      ['33', 'pawn', 'gote'],
      ['77', 'pawn', 'sente']
    ]
    const diagonal = '44 33 66 19 28 37 46 64 73 82 91'
    expect(targets(boardWith(['55', 'bishop', 'sente'], ...blockers), '55')).toEqual(
      codes(diagonal)
    )
    expect(targets(boardWith(['55', 'bishop', 'sente', true], ...blockers), '55')).toEqual(
      codes(`${diagonal} 54 45 65 56`)
    )
  })

  it('龍の斜め 1 マスは味方を除き、相手を含む', () => {
    const board = boardWith(
      ['55', 'rook', 'sente', true],
      ['44', 'pawn', 'sente'],
      ['66', 'pawn', 'gote']
    )
    expect(targets(board, '55')).toEqual(codes(`${ROOK} 64 46 66`))
  })

  it('香は駒で止まる（後手）', () => {
    const board = boardWith(['51', 'lance', 'gote'], ['54', 'pawn', 'sente'])
    expect(targets(board, '51')).toEqual(codes('52 53 54'))
  })

  it('桂は周りの駒を飛び越える', () => {
    const board = parseBoard([
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ^歩 ^歩 ^歩 ・ ・ ・',
      '・ ・ ・ ^歩 ^桂 ^歩 ・ ・ ・',
      '・ ・ ・ ^歩 ^歩 ^歩 ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・'
    ])
    expect(targets(board, '55')).toEqual(codes('43 63'))
  })

  it('桂の着地点が味方なら除き、相手なら含む', () => {
    const board = boardWith(
      ['55', 'knight', 'sente'],
      ['43', 'pawn', 'sente'],
      ['63', 'pawn', 'gote']
    )
    expect(targets(board, '55')).toEqual(codes('63'))
  })

  it('初期配置の飛・角・香', () => {
    const board = parseBoard(INITIAL_ROWS)
    expect(targets(board, '28')).toEqual(codes('18 38 48 58 68 78'))
    expect(targets(board, '88')).toEqual([])
    expect(targets(board, '99')).toEqual(codes('98'))
  })

  it('盤を変更しない', () => {
    const board = parseBoard(INITIAL_ROWS)
    getPseudoMoveTargets(board, sq('28'))
    expect(board).toEqual(parseBoard(INITIAL_ROWS))
  })
})

describe('isSquareAttackedBy', () => {
  const attacked = (board: Board, at: string, player: Player): boolean => {
    const square: Square = sq(at)
    return isSquareAttackedBy(board, square, player)
  }

  it('利きがあれば true。指定した側の駒だけを見る', () => {
    const board = boardWith(['55', 'pawn', 'sente'])
    expect(attacked(board, '54', 'sente')).toBe(true)
    expect(attacked(board, '54', 'gote')).toBe(false)
    expect(attacked(board, '56', 'sente')).toBe(false)
  })

  it('後手の駒の向き', () => {
    const board = boardWith(['55', 'pawn', 'gote'])
    expect(attacked(board, '56', 'gote')).toBe(true)
    expect(attacked(board, '54', 'gote')).toBe(false)
  })

  it('飛び駒の利きは間の駒で遮られる', () => {
    const board = boardWith(['59', 'rook', 'sente'], ['55', 'pawn', 'gote'])
    expect(attacked(board, '55', 'sente')).toBe(true)
    expect(attacked(board, '54', 'sente')).toBe(false)
  })

  it('味方の駒があるマス（ひも付き）にも利いている', () => {
    const board = boardWith(['55', 'gold', 'sente'], ['54', 'pawn', 'sente'])
    expect(attacked(board, '54', 'sente')).toBe(true)
  })

  it('飛び駒は味方の駒のマスまで利き、その先には利かない', () => {
    const board = boardWith(['59', 'rook', 'sente'], ['55', 'pawn', 'sente'])
    expect(attacked(board, '55', 'sente')).toBe(true)
    expect(attacked(board, '53', 'sente')).toBe(false)
  })

  it('相手の王のマスへの利き', () => {
    const board = boardWith(['51', 'king', 'gote'], ['84', 'bishop', 'sente'])
    expect(attacked(board, '51', 'sente')).toBe(true)
  })

  it('桂の利きは飛び越える', () => {
    const board = boardWith(['55', 'knight', 'sente'], ['54', 'pawn', 'gote'])
    expect(attacked(board, '43', 'sente')).toBe(true)
  })

  it('駒がなければ false', () => {
    expect(attacked(boardWith(), '55', 'sente')).toBe(false)
  })
})

describe('countAttacks: 盤全体の利きの数', () => {
  const at = (board: Board, code: string) => {
    const { row, col } = sq(code)
    return countAttacks(board)[row][col]
  }

  it('平手の初期局面。左から９筋→１筋、上から一段目→九段目', () => {
    const counts = countAttacks(parseBoard(INITIAL_ROWS))
    const sente = [
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [1, 1, 1, 1, 1, 1, 1, 1, 1],
      [3, 0, 2, 0, 0, 0, 1, 1, 2],
      [1, 2, 3, 4, 4, 4, 3, 1, 2],
      [1, 0, 2, 1, 2, 1, 1, 1, 0]
    ]
    // 後手は、盤を 180° 回した形になる
    const gote = sente.map((row) => [...row].reverse()).reverse()
    expect(counts.map((row) => row.map((cell) => cell.sente))).toEqual(sente)
    expect(counts.map((row) => row.map((cell) => cell.gote))).toEqual(gote)
  })

  it('駒がなければ、全マスが 0', () => {
    const counts = countAttacks(boardWith())
    expect(counts.flat()).toHaveLength(81)
    expect(counts.flat().every(({ sente, gote }) => sente === 0 && gote === 0)).toBe(true)
  })

  it('同じマスの先手と後手の利きを、別々に数える', () => {
    const board = boardWith(
      ['56', 'gold', 'sente'],
      ['59', 'king', 'sente'],
      ['15', 'rook', 'sente'],
      ['54', 'pawn', 'gote']
    )
    expect(at(board, '55')).toEqual({ sente: 2, gote: 1 })
  })

  it('味方の駒があるマス（ひも付き）も、相手の駒があるマスも数える', () => {
    const board = boardWith(
      ['55', 'gold', 'sente'],
      ['54', 'pawn', 'sente'],
      ['45', 'pawn', 'gote']
    )
    expect(at(board, '54')).toEqual({ sente: 1, gote: 0 })
    expect(at(board, '45')).toEqual({ sente: 1, gote: 0 })
  })

  it.each<Player>(['sente', 'gote'])('飛び駒は、%s の駒に当たって止まる', (owner) => {
    const board = boardWith(['59', 'rook', 'sente'], ['55', 'silver', owner])
    expect(at(board, '56').sente).toBe(1)
    expect(at(board, '55').sente).toBe(1)
    expect(at(board, '53').sente).toBe(0)
  })

  it('自分の駒が重なっていても、後ろの駒の利きは先へ通さない', () => {
    const board = boardWith(['59', 'lance', 'sente'], ['58', 'rook', 'sente'])
    expect(at(board, '57')).toEqual({ sente: 1, gote: 0 })
  })

  it('動かすと自玉が王手になる駒の利きも数える', () => {
    const board = boardWith(
      ['59', 'king', 'sente'],
      ['58', 'gold', 'sente'],
      ['51', 'rook', 'gote']
    )
    expect(at(board, '47').sente).toBe(1)
  })

  /** 成り駒も含む全種類の駒を、決まった乱数で並べた盤 */
  const scattered = (seed: number, density: number): Board => {
    let state = seed
    const random = () => (state = (state * 16807) % 2147483647) / 2147483647
    const types: PieceType[] = [
      'king',
      'rook',
      'bishop',
      'gold',
      'silver',
      'knight',
      'lance',
      'pawn'
    ]
    return parseBoard(EMPTY_ROWS).map((row) =>
      row.map(() => {
        if (random() >= density) return null
        const type = types[Math.floor(random() * types.length)]
        const promoted = type !== 'king' && type !== 'gold' && random() < 0.4
        return { type, owner: random() < 0.5 ? 'sente' : 'gote', promoted }
      })
    )
  }

  it.each<[string, Board]>([
    ['初期配置', parseBoard(INITIAL_ROWS)],
    ...Array.from({ length: 60 }, (_, i): [string, Board] => [
      `無作為な盤 ${i + 1}`,
      scattered(i + 1, 0.1 + (i % 6) * 0.1)
    ])
  ])('数が 1 以上のマスは、isSquareAttackedBy が true のマスと同じ: %s', (_, board) => {
    const counts = countAttacks(board)
    for (const player of ['sente', 'gote'] as const) {
      for (const square of ALL_SQUARES) {
        expect(counts[square.row][square.col][player] > 0).toBe(
          isSquareAttackedBy(board, square, player)
        )
      }
    }
  })
})
