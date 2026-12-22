import { describe, expect, it } from 'vitest'
import { makePosition, parseBoard, sq, squaresToCodes, INITIAL_ROWS } from '../../test/fixtures'
import {
  applyBoardMove,
  applyDrop,
  findKing,
  getLegalDropTargets,
  getLegalMoveTargets,
  hasAnyLegalMove,
  isCheckmate,
  isInCheck
} from './rules'
import type { Board, Piece, PieceType, Player, Position, Square } from './types'

const EMPTY = '・ ・ ・ ・ ・ ・ ・ ・ ・'

const ALL_SQUARES: Square[] = Array.from({ length: 81 }, (_, i) => ({
  row: Math.floor(i / 9),
  col: i % 9
}))

/** 駒の無いマスのうち、条件を満たすものの符号一覧 */
function emptyCodes(position: Position, keep: (s: Square) => boolean = () => true): string[] {
  return squaresToCodes(ALL_SQUARES.filter((s) => !position.board[s.row][s.col] && keep(s)))
}

const codes = (...list: string[]): string[] => [...list].sort()

type Placement = [square: string, owner: Player, type: PieceType, promoted?: boolean]

/** 単純な局面用: 指定した駒だけを置いた盤 */
function boardWith(...placements: Placement[]): Board {
  const board = parseBoard(Array<string>(9).fill(EMPTY))
  for (const [square, owner, type, promoted = false] of placements) {
    const { row, col } = sq(square)
    board[row][col] = { type, owner, promoted }
  }
  return board
}

const piece = (owner: Player, type: PieceType, promoted = false): Piece => ({
  type,
  owner,
  promoted
})

const at = (position: Position, square: string) => {
  const { row, col } = sq(square)
  return position.board[row][col]
}

describe('findKing', () => {
  it('先手・後手それぞれの王のマスを返す', () => {
    const board = parseBoard(INITIAL_ROWS)
    expect(findKing(board, 'sente')).toEqual(sq('５九'))
    expect(findKing(board, 'gote')).toEqual(sq('５一'))
  })

  it('王が無ければ null', () => {
    const board = boardWith(['５九', 'sente', 'king'])
    expect(findKing(board, 'gote')).toBeNull()
  })
})

describe('isInCheck', () => {
  // 先手王は ５五。後手の駒 1 枚を置いて王手かどうかを調べる
  it.each<[string, string, PieceType, boolean, boolean]>([
    ['歩が正面', '５四', 'pawn', false, true],
    ['歩が背後', '５六', 'pawn', false, false],
    ['香が遠くから', '５一', 'lance', false, true],
    ['香が背後', '５九', 'lance', false, false],
    ['桂（４三）', '４三', 'knight', false, true],
    ['桂（６三）', '６三', 'knight', false, true],
    ['桂が逆方向', '４七', 'knight', false, false],
    ['銀が斜め前', '４四', 'silver', false, true],
    ['銀が斜め後ろ', '６六', 'silver', false, true],
    ['銀が横', '６五', 'silver', false, false],
    ['銀が真後ろ', '５六', 'silver', false, false],
    ['金が横', '４五', 'gold', false, true],
    ['金が真後ろ', '５六', 'gold', false, true],
    ['金が斜め後ろ', '４六', 'gold', false, false],
    ['角が遠くから', '１一', 'bishop', false, true],
    ['飛が遠くから', '９五', 'rook', false, true],
    ['馬が縦に隣接', '５四', 'bishop', true, true],
    ['龍が斜めに隣接', '４四', 'rook', true, true],
    ['と（金の動き）', '５六', 'pawn', true, true],
    ['成銀（金の動き）', '４五', 'silver', true, true],
    ['成桂（金の動き）', '５四', 'knight', true, true],
    ['成香（金の動き）', '６五', 'lance', true, true]
  ])('%s', (_name, square, type, promoted, expected) => {
    const board = boardWith(['５五', 'sente', 'king'], [square, 'gote', type, promoted])
    expect(isInCheck(board, 'sente')).toBe(expected)
  })

  it('後手王への王手を判定し、先手側は王手にならない', () => {
    const board = boardWith(
      ['５一', 'gote', 'king'],
      ['５二', 'sente', 'pawn'],
      ['５九', 'sente', 'king']
    )
    expect(isInCheck(board, 'gote')).toBe(true)
    expect(isInCheck(board, 'sente')).toBe(false)
  })

  it.each<[string, Placement, Placement]>([
    ['飛', ['５一', 'gote', 'rook'], ['５三', 'sente', 'silver']],
    ['角', ['１一', 'gote', 'bishop'], ['３三', 'sente', 'silver']],
    ['香（後手の駒が遮る）', ['５一', 'gote', 'lance'], ['５三', 'gote', 'gold']]
  ])('飛び駒は間の駒に遮られる: %s', (_name, attacker, blocker) => {
    const board = boardWith(['５五', 'sente', 'king'], attacker, blocker)
    expect(isInCheck(board, 'sente')).toBe(false)
  })

  it('両王手', () => {
    const board = boardWith(
      ['５九', 'sente', 'king'],
      ['５一', 'gote', 'rook'],
      ['１五', 'gote', 'bishop']
    )
    expect(isInCheck(board, 'sente')).toBe(true)
  })
})

describe('applyBoardMove', () => {
  it('駒を動かし、手番を交代し、指し手を返す', () => {
    const position = makePosition({ rows: INITIAL_ROWS })
    const { position: next, move } = applyBoardMove(position, sq('７七'), sq('７六'), false)

    expect(at(next, '７七')).toBeNull()
    expect(at(next, '７六')).toEqual(piece('sente', 'pawn'))
    expect(next.turn).toBe('gote')
    expect(next.hands).toEqual(position.hands)
    expect(move).toEqual({
      kind: 'move',
      player: 'sente',
      from: sq('７七'),
      to: sq('７六'),
      piece: piece('sente', 'pawn'),
      promote: false,
      captured: null
    })
  })

  // ２八の飛で ２三の後手「と」を取れる
  const captureRows = [
    'v王 ・ ・ ・ ・ ・ ・ ・ ・',
    EMPTY,
    '・ ・ ・ ・ ・ ・ ・ vと ・',
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
    '・ ・ ・ ・ ・ ・ ・ ^飛 ・',
    '・ ・ ・ ・ ^王 ・ ・ ・ ・'
  ]

  it('取った成り駒は成りを戻して手番側の持ち駒になる', () => {
    const position = makePosition({ rows: captureRows, senteHand: { pawn: 2 } })
    const { position: next, move } = applyBoardMove(position, sq('２八'), sq('２三'), false)

    expect(next.hands.sente.pawn).toBe(3)
    expect(next.hands.gote.pawn).toBe(0)
    expect(at(next, '２三')).toEqual(piece('sente', 'rook'))
    expect(move.captured).toEqual(piece('gote', 'pawn', true))
  })

  it('promote が true なら成る（move.piece は動かす前の駒）', () => {
    const position = makePosition({ rows: captureRows })
    const { position: next, move } = applyBoardMove(position, sq('２八'), sq('２三'), true)

    expect(at(next, '２三')).toEqual(piece('sente', 'rook', true))
    expect(move.piece).toEqual(piece('sente', 'rook'))
    expect(move.promote).toBe(true)
  })

  it('後手が馬を取ると後手の持ち駒に角が増える', () => {
    const position = makePosition({
      rows: [
        'v王 v飛 ・ ・ ・ ・ ・ ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        '・ ^馬 ・ ・ ・ ・ ・ ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      turn: 'gote'
    })
    const { position: next, move } = applyBoardMove(position, sq('８一'), sq('８五'), false)

    expect(next.hands.gote.bishop).toBe(1)
    expect(next.hands.sente.bishop).toBe(0)
    expect(next.turn).toBe('sente')
    expect(move.player).toBe('gote')
  })

  it('元の局面を変更しない', () => {
    const position = makePosition({ rows: captureRows })
    const before = structuredClone(position)
    applyBoardMove(position, sq('２八'), sq('２三'), true)
    expect(position).toEqual(before)
  })
})

describe('applyDrop', () => {
  const rows = [
    'v王 ・ ・ ・ ・ ・ ・ ・ ・',
    ...Array<string>(7).fill(EMPTY),
    '・ ・ ・ ・ ^王 ・ ・ ・ ・'
  ]

  it('持ち駒を 1 枚減らして盤に置き、手番を交代する', () => {
    const position = makePosition({ rows, senteHand: { silver: 2 } })
    const { position: next, move } = applyDrop(position, 'silver', sq('５五'))

    expect(at(next, '５五')).toEqual(piece('sente', 'silver'))
    expect(next.hands.sente.silver).toBe(1)
    expect(next.turn).toBe('gote')
    expect(move).toEqual({ kind: 'drop', player: 'sente', pieceType: 'silver', to: sq('５五') })
  })

  it('後手の駒打ち', () => {
    const position = makePosition({ rows, turn: 'gote', goteHand: { pawn: 1 } })
    const { position: next, move } = applyDrop(position, 'pawn', sq('３四'))

    expect(at(next, '３四')).toEqual(piece('gote', 'pawn'))
    expect(next.hands.gote.pawn).toBe(0)
    expect(next.turn).toBe('sente')
    expect(move.player).toBe('gote')
  })

  it('元の局面を変更しない', () => {
    const position = makePosition({ rows, senteHand: { silver: 1 } })
    const before = structuredClone(position)
    applyDrop(position, 'silver', sq('５五'))
    expect(position).toEqual(before)
  })
})

describe('applyDrop: 持っていない駒', () => {
  it('エラーになり、枚数が負にならない', () => {
    const position = makePosition({ rows: INITIAL_ROWS })
    expect(() => applyDrop(position, 'gold', sq('５五'))).toThrow('持っていない駒は打てません')
    expect(position.hands.sente.gold).toBe(0)
  })
})

describe('getLegalMoveTargets', () => {
  it('手番側の駒でないマス（相手の駒・空き）は []', () => {
    const position = makePosition({ rows: INITIAL_ROWS })
    expect(getLegalMoveTargets(position, sq('３三'))).toEqual([])
    expect(getLegalMoveTargets(position, sq('５五'))).toEqual([])
  })

  it('初期局面の歩と王', () => {
    const position = makePosition({ rows: INITIAL_ROWS })
    expect(squaresToCodes(getLegalMoveTargets(position, sq('７七')))).toEqual(['76'])
    expect(squaresToCodes(getLegalMoveTargets(position, sq('５九')))).toEqual(
      codes('48', '58', '68')
    )
  })

  // ５一の後手飛が ５八の駒を ５九の王に縫い付けている
  const pinned = (token: string) => [
    'v王 ・ ・ ・ v飛 ・ ・ ・ ・',
    ...Array<string>(6).fill(EMPTY),
    `・ ・ ・ ・ ${token} ・ ・ ・ ・`,
    '・ ・ ・ ・ ^王 ・ ・ ・ ・'
  ]

  it('ピンされた桂は動けない', () => {
    const position = makePosition({ rows: pinned('^桂') })
    expect(getLegalMoveTargets(position, sq('５八'))).toEqual([])
  })

  it('ピンされた飛はピンの筋上だけ動ける（ピンしている駒を取る手を含む）', () => {
    const position = makePosition({ rows: pinned('^飛') })
    expect(squaresToCodes(getLegalMoveTargets(position, sq('５八')))).toEqual(
      codes('51', '52', '53', '54', '55', '56', '57')
    )
  })

  it('王は相手の利きがあるマスへ行けない', () => {
    // 先手王 ５五、後手飛 ４一が ４筋を押さえる
    const position = makePosition({
      rows: [
        'v王 ・ ・ ・ ・ v飛 ・ ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        '・ ・ ・ ・ ^王 ・ ・ ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        EMPTY
      ]
    })
    expect(squaresToCodes(getLegalMoveTargets(position, sq('５五')))).toEqual(
      codes('54', '56', '64', '65', '66')
    )
  })

  it('王は飛び駒の利きの延長線上へ下がれない', () => {
    // ５一の飛の王手。５六は王が退いた後に利きが通る
    const position = makePosition({
      rows: [
        'v王 ・ ・ ・ v飛 ・ ・ ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        '・ ・ ・ ・ ^王 ・ ・ ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        EMPTY
      ]
    })
    expect(squaresToCodes(getLegalMoveTargets(position, sq('５五')))).toEqual(
      codes('44', '45', '46', '64', '65', '66')
    )
  })

  it('王は紐の付いた駒を取れない', () => {
    // 頭金: ５八の金を ５七の歩が支える
    const board = boardWith(
      ['５九', 'sente', 'king'],
      ['５八', 'gote', 'gold'],
      ['５七', 'gote', 'pawn']
    )
    const position = { ...makePosition({ rows: INITIAL_ROWS }), board }
    expect(getLegalMoveTargets(position, sq('５九'))).toEqual([])
  })

  it('王は紐の無い王手駒を取れる', () => {
    const board = boardWith(['５九', 'sente', 'king'], ['５八', 'gote', 'gold'])
    const position = { ...makePosition({ rows: INITIAL_ROWS }), board }
    expect(squaresToCodes(getLegalMoveTargets(position, sq('５九')))).toEqual(['58'])
  })

  describe('王手中は王手を解除する手だけ', () => {
    // ５一の飛が王手。６九の金は合駒、１五の角は飛を取れる、９七の歩は無関係
    const position = makePosition({
      rows: [
        'v王 ・ ・ ・ v飛 ・ ・ ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        '・ ・ ・ ・ ・ ・ ・ ・ ^角',
        EMPTY,
        '^歩 ・ ・ ・ ・ ・ ・ ・ ・',
        EMPTY,
        '・ ・ ・ ^金 ^王 ・ ・ ・ ・'
      ]
    })

    it.each<[string, string, string[]]>([
      ['移動合', '６九', ['58']],
      ['王手駒を取る', '１五', ['51']],
      ['無関係な駒は動けない', '９七', []],
      ['王は利きから逃げる', '５九', ['48', '49', '68']]
    ])('%s', (_name, from, expected) => {
      expect(squaresToCodes(getLegalMoveTargets(position, sq(from)))).toEqual(codes(...expected))
    })
  })

  it('両王手は王が逃げるしかない', () => {
    // ５一の飛と １五の角の両王手。９五の飛はどちらか一方にしか対応できない
    const position = makePosition({
      rows: [
        'v王 ・ ・ ・ v飛 ・ ・ ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        '^飛 ・ ・ ・ ・ ・ ・ ・ v角',
        EMPTY,
        EMPTY,
        EMPTY,
        '・ ・ ・ ^金 ^王 ・ ・ ・ ・'
      ]
    })
    expect(getLegalMoveTargets(position, sq('９五'))).toEqual([])
    expect(getLegalMoveTargets(position, sq('６九'))).toEqual([])
    expect(squaresToCodes(getLegalMoveTargets(position, sq('５九')))).toEqual(codes('49', '68'))
  })
})

describe('getLegalDropTargets', () => {
  const kingsRows = [
    '・ ・ ・ ・ v王 ・ ・ ・ ・',
    ...Array<string>(7).fill(EMPTY),
    '・ ・ ・ ・ ^王 ・ ・ ・ ・'
  ]

  it('持っていない駒は []（相手が持っていても）', () => {
    const position = makePosition({ rows: kingsRows, goteHand: { gold: 1 } })
    expect(getLegalDropTargets(position, 'gold')).toEqual([])
  })

  it('空きマスすべてに打てる', () => {
    const position = makePosition({ rows: kingsRows, senteHand: { gold: 1 } })
    const targets = squaresToCodes(getLegalDropTargets(position, 'gold'))
    expect(targets).toHaveLength(79)
    expect(targets).toEqual(emptyCodes(position))
  })

  it('二歩は打てない。成った「と」は数えない（先手）', () => {
    const position = makePosition({
      rows: [
        '・ ・ ・ ・ v王 ・ ・ ・ ・',
        EMPTY,
        '・ ・ ・ ・ ・ ・ ^と ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        '・ ・ ^歩 ・ ・ ・ ・ ・ ・',
        EMPTY,
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      senteHand: { pawn: 1 }
    })
    // ７筋(col 2)と一段目を除く
    expect(squaresToCodes(getLegalDropTargets(position, 'pawn'))).toEqual(
      emptyCodes(position, (s) => s.col !== 2 && s.row !== 0)
    )
  })

  it('二歩は自分の歩だけを数える（後手）', () => {
    const position = makePosition({
      rows: [
        '・ ・ ・ ・ v王 ・ ・ ・ ・',
        EMPTY,
        '・ ・ ・ ・ ・ ・ v歩 ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        '・ ・ ^歩 ・ ・ ・ ・ ・ ・',
        EMPTY,
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      turn: 'gote',
      goteHand: { pawn: 1 }
    })
    // ３筋(col 6)と九段目を除く。７筋には打てる
    expect(squaresToCodes(getLegalDropTargets(position, 'pawn'))).toEqual(
      emptyCodes(position, (s) => s.col !== 6 && s.row !== 8)
    )
  })

  it.each<[Player, 'pawn' | 'lance' | 'knight' | 'silver', string, (row: number) => boolean]>([
    ['sente', 'pawn', '一段目に打てない', (row) => row >= 1],
    ['sente', 'lance', '一段目に打てない', (row) => row >= 1],
    ['sente', 'knight', '一・二段目に打てない', (row) => row >= 2],
    ['sente', 'silver', 'どの段にも打てる', () => true],
    ['gote', 'pawn', '九段目に打てない', (row) => row <= 7],
    ['gote', 'lance', '九段目に打てない', (row) => row <= 7],
    ['gote', 'knight', '八・九段目に打てない', (row) => row <= 6],
    ['gote', 'silver', 'どの段にも打てる', () => true]
  ])('行き所のない駒: %s の %s は%s', (turn, type, _label, rowOk) => {
    const position = makePosition({
      rows: kingsRows,
      turn,
      senteHand: { [type]: 1 },
      goteHand: { [type]: 1 }
    })
    expect(squaresToCodes(getLegalDropTargets(position, type))).toEqual(
      emptyCodes(position, (s) => rowOk(s.row))
    )
  })

  describe('王手中は合駒になるマスだけ', () => {
    const rookCheck = [
      'v王 ・ ・ ・ v飛 ・ ・ ・ ・',
      ...Array<string>(7).fill(EMPTY),
      '・ ・ ・ ・ ^王 ・ ・ ・ ・'
    ]

    it('飛の王手', () => {
      const position = makePosition({ rows: rookCheck, senteHand: { gold: 1 } })
      expect(squaresToCodes(getLegalDropTargets(position, 'gold'))).toEqual(
        codes('52', '53', '54', '55', '56', '57', '58')
      )
    })

    it('行き所の制限と同時に適用する（桂は ５二に打てない）', () => {
      const position = makePosition({ rows: rookCheck, senteHand: { knight: 1 } })
      expect(squaresToCodes(getLegalDropTargets(position, 'knight'))).toEqual(
        codes('53', '54', '55', '56', '57', '58')
      )
    })

    it('９五の角の王手には ８六・７七・６八だけ', () => {
      const position = makePosition({
        rows: [
          '・ ・ ・ ・ v王 ・ ・ ・ ・',
          EMPTY,
          EMPTY,
          EMPTY,
          'v角 ・ ・ ・ ・ ・ ・ ・ ・',
          EMPTY,
          EMPTY,
          EMPTY,
          '・ ・ ・ ・ ^王 ・ ・ ・ ・'
        ],
        senteHand: { gold: 1 }
      })
      expect(squaresToCodes(getLegalDropTargets(position, 'gold'))).toEqual(codes('68', '77', '86'))
    })

    it.each<[string, Placement[]]>([
      ['隣接した駒の王手', [['５八', 'gote', 'gold']]],
      ['桂の王手', [['４七', 'gote', 'knight']]],
      [
        '両王手',
        [
          ['５一', 'gote', 'rook'],
          ['１五', 'gote', 'bishop']
        ]
      ]
    ])('%sは駒打ちで防げない', (_name, attackers) => {
      const position = {
        ...makePosition({ rows: kingsRows, senteHand: { gold: 1 } }),
        board: boardWith(['５九', 'sente', 'king'], ['９一', 'gote', 'king'], ...attackers)
      }
      expect(getLegalDropTargets(position, 'gold')).toEqual([])
    })
  })

  describe('打ち歩詰め', () => {
    /** 後手王 １一。row0 は ２一、row1 は ２二、row2 は １三、row3 は １四の駒 */
    const corner = (
      opts: { at21?: string; at22?: string; at13?: string; at14?: string; at55?: string } = {}
    ) => {
      const { at21 = 'v香', at22 = '・', at13 = '^金', at14 = '・', at55 = '・' } = opts
      return makePosition({
        rows: [
          `・ ・ ・ ・ ・ ・ ・ ${at21} v王`,
          `・ ・ ・ ・ ・ ・ ・ ${at22} ・`,
          `・ ・ ・ ・ ・ ・ ・ ・ ${at13}`,
          `・ ・ ・ ・ ・ ・ ・ ・ ${at14}`,
          `・ ・ ・ ・ ${at55} ・ ・ ・ ・`,
          EMPTY,
          EMPTY,
          EMPTY,
          '・ ・ ・ ・ ^王 ・ ・ ・ ・'
        ],
        senteHand: { pawn: 1, gold: 1 }
      })
    }
    const pawnTargets = (position: Position) =>
      squaresToCodes(getLegalDropTargets(position, 'pawn'))

    it('詰みになる歩打ちは除き、他のマスには打てる', () => {
      const position = corner()
      expect(pawnTargets(position)).toEqual(
        emptyCodes(position, (s) => s.row !== 0 && !(s.row === 1 && s.col === 8))
      )
    })

    it('歩以外の駒を打って詰ますのは可', () => {
      expect(squaresToCodes(getLegalDropTargets(corner(), 'gold'))).toContain('12')
    })

    it('王に逃げ道があれば打てる', () => {
      expect(pawnTargets(corner({ at21: '・' }))).toContain('12')
    })

    it('王が歩を取れれば打てる', () => {
      // １四の桂は ２二に利くが １二には利かない
      expect(pawnTargets(corner({ at13: '・', at14: '^桂' }))).toContain('12')
    })

    it('王以外の駒で歩を取れれば打てる', () => {
      expect(pawnTargets(corner({ at22: 'v金' }))).toContain('12')
    })

    it('歩を取れる駒がピンされていれば打ち歩詰め', () => {
      // ５五の角が ２二の金を １一の王に縫い付ける
      expect(pawnTargets(corner({ at22: 'v金', at55: '^角' }))).not.toContain('12')
    })

    it('後手の打ち歩詰めも除く', () => {
      // 先手王 ９九、８九の先手香、９七の後手金
      const position = makePosition({
        rows: [
          '・ ・ ・ ・ v王 ・ ・ ・ ・',
          ...Array<string>(5).fill(EMPTY),
          'v金 ・ ・ ・ ・ ・ ・ ・ ・',
          EMPTY,
          '^王 ^香 ・ ・ ・ ・ ・ ・ ・'
        ],
        turn: 'gote',
        goteHand: { pawn: 1 }
      })
      const targets = pawnTargets(position)
      expect(targets).not.toContain('98')
      expect(targets).toContain('55')
    })

    it('歩を突いて詰ますのは可（打ち歩詰めではない）', () => {
      const position = makePosition({
        rows: [
          '・ ・ ・ ・ ・ ・ ・ v香 v王',
          EMPTY,
          '・ ・ ・ ・ ・ ・ ・ ^金 ^歩',
          ...Array<string>(5).fill(EMPTY),
          '・ ・ ・ ・ ^王 ・ ・ ・ ・'
        ]
      })
      expect(squaresToCodes(getLegalMoveTargets(position, sq('１三')))).toContain('12')
      expect(isCheckmate(applyBoardMove(position, sq('１三'), sq('１二'), false).position)).toBe(
        true
      )
    })
  })
})

describe('hasAnyLegalMove / isCheckmate', () => {
  it('初期局面は合法手があり、詰みではない', () => {
    const position = makePosition({ rows: INITIAL_ROWS })
    expect(hasAnyLegalMove(position)).toBe(true)
    expect(isCheckmate(position)).toBe(false)
  })

  /** 頭金: ５九の先手王、５八の後手金。５七の歩と先手の飛は任意 */
  const headGold = (opts: { support?: string; rook?: string; hand?: boolean } = {}) =>
    makePosition({
      rows: [
        '・ ・ ・ ・ v王 ・ ・ ・ ・',
        ...Array<string>(5).fill(EMPTY),
        `・ ・ ・ ・ ${opts.support ?? 'v歩'} ・ ・ ・ ・`,
        `${opts.rook ?? '・'} ・ ・ ・ v金 ・ ・ ・ ・`,
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      senteHand: opts.hand ? { rook: 1, gold: 1, pawn: 1 } : {}
    })

  it('頭金は詰み', () => {
    expect(hasAnyLegalMove(headGold())).toBe(false)
    expect(isCheckmate(headGold())).toBe(true)
  })

  it('持ち駒があっても隣接した王手は合駒できず詰み', () => {
    expect(isCheckmate(headGold({ hand: true }))).toBe(true)
  })

  it('王で王手駒を取れれば詰みではない', () => {
    expect(isCheckmate(headGold({ support: '・' }))).toBe(false)
  })

  it('他の駒で王手駒を取れれば詰みではない', () => {
    expect(isCheckmate(headGold({ rook: '^飛' }))).toBe(false)
  })

  it('王に逃げ道があれば詰みではない', () => {
    const position = makePosition({
      rows: [
        'v王 ・ ・ ・ v飛 ・ ・ ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        '・ ・ ・ ・ ^王 ・ ・ ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        EMPTY
      ]
    })
    expect(isCheckmate(position)).toBe(false)
  })

  /**
   * ９九の後手飛が九段目から １九の先手王に王手。１八・２八は自分の歩。
   * 盤上の駒だけでは防げない。
   */
  const backRank = (
    opts: {
      senteHand?: Partial<Record<'gold' | 'knight' | 'pawn', number>>
      gold38?: boolean
      pawnsOnAllFiles?: boolean
    } = {}
  ) =>
    makePosition({
      rows: [
        '・ ・ ・ ・ v王 ・ ・ ・ ・',
        ...Array<string>(5).fill(EMPTY),
        opts.pawnsOnAllFiles ? '・ ^歩 ^歩 ^歩 ^歩 ^歩 ^歩 ・ ・' : EMPTY,
        `・ ・ ・ ・ ・ ・ ${opts.gold38 ? '^金' : '・'} ^歩 ^歩`,
        'v飛 ・ ・ ・ ・ ・ ・ ・ ^王'
      ],
      senteHand: opts.senteHand
    })

  it('合駒できなければ詰み', () => {
    expect(isCheckmate(backRank())).toBe(true)
    expect(hasAnyLegalMove(backRank())).toBe(false)
  })

  it.each(['gold', 'knight', 'pawn'] as const)('持ち駒の %s で合駒できれば詰みではない', (type) => {
    const position = backRank({ senteHand: { [type]: 1 } })
    expect(hasAnyLegalMove(position)).toBe(true)
    expect(isCheckmate(position)).toBe(false)
  })

  it('合駒できる持ち駒が歩だけで、すべて二歩なら詰み', () => {
    const position = backRank({ senteHand: { pawn: 1 }, pawnsOnAllFiles: true })
    expect(getLegalDropTargets(position, 'pawn')).toEqual([])
    expect(isCheckmate(position)).toBe(true)
  })

  it('移動合で防げれば詰みではない', () => {
    const position = backRank({ gold38: true })
    expect(squaresToCodes(getLegalMoveTargets(position, sq('３八')))).toEqual(['39'])
    expect(isCheckmate(position)).toBe(false)
  })

  it('両王手は合駒でも駒を取っても防げず詰み', () => {
    // ９九の飛と ５五の角の両王手。９五の飛はどちらか片方を取れるだけ
    const position = makePosition({
      rows: [
        '・ ・ ・ ・ v王 ・ ・ ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        '^飛 ・ ・ ・ v角 ・ ・ ・ ・',
        EMPTY,
        EMPTY,
        '・ ・ ・ ・ ・ ・ ・ ・ ^歩',
        'v飛 ・ ・ ・ ・ ・ ・ ・ ^王'
      ],
      senteHand: { gold: 1 }
    })
    expect(getLegalDropTargets(position, 'gold')).toEqual([])
    expect(isCheckmate(position)).toBe(true)
  })

  /** 王手ではないが指し手が無い: ２八の後手飛を ３七の後手銀が支える */
  const noMoves = (senteHand: { gold?: number } = {}) =>
    makePosition({
      rows: [
        '・ ・ ・ ・ v王 ・ ・ ・ ・',
        ...Array<string>(5).fill(EMPTY),
        '・ ・ ・ ・ ・ ・ v銀 ・ ・',
        '・ ・ ・ ・ ・ ・ ・ v飛 ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ^王'
      ],
      senteHand
    })

  it('王手でなければ合法手が無くても詰みではない', () => {
    expect(hasAnyLegalMove(noMoves())).toBe(false)
    expect(isCheckmate(noMoves())).toBe(false)
  })

  it('駒打ちだけでも合法手があると数える', () => {
    expect(hasAnyLegalMove(noMoves({ gold: 1 }))).toBe(true)
  })

  it('後手が詰んでいる局面（金打ちで詰み）', () => {
    const position = makePosition({
      rows: [
        '・ ・ ・ ・ ・ ・ ・ v香 v王',
        EMPTY,
        '・ ・ ・ ・ ・ ・ ・ ・ ^金',
        ...Array<string>(5).fill(EMPTY),
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      senteHand: { gold: 1 }
    })
    expect(isCheckmate(applyDrop(position, 'gold', sq('１二')).position)).toBe(true)
  })
})
