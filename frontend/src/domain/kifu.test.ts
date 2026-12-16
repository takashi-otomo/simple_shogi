import { describe, expect, it } from 'vitest'
import { sq } from '../test/fixtures'
import { forcedPromotionMessage, formatMove } from './kifu'
import type {
  BoardMove,
  DropMove,
  ForcedPromotionNotice,
  HandPieceType,
  Piece,
  PieceType,
  Player
} from './types'

function boardMove(
  type: PieceType,
  from: string,
  to: string,
  opts: { player?: Player; promoted?: boolean; promote?: boolean; captured?: Piece } = {}
): BoardMove {
  const player = opts.player ?? 'sente'
  return {
    kind: 'move',
    player,
    from: sq(from),
    to: sq(to),
    piece: { type, owner: player, promoted: opts.promoted ?? false },
    promote: opts.promote ?? false,
    captured: opts.captured ?? null
  }
}

function drop(pieceType: HandPieceType, to: string, player: Player = 'sente'): DropMove {
  return { kind: 'drop', player, to: sq(to), pieceType }
}

describe('formatMove: 手番の記号と移動先', () => {
  it('先手の手は ▲ で始まり、全角筋と漢数字段で表す', () => {
    expect(formatMove(boardMove('pawn', '77', '76'), null)).toBe('▲７六歩')
  })

  it('後手の手は △ で始まる', () => {
    expect(formatMove(boardMove('pawn', '33', '34', { player: 'gote' }), null)).toBe('△３四歩')
  })

  it.each([
    ['11', '▲１一金'],
    ['55', '▲５五金'],
    ['99', '▲９九金'],
    ['28', '▲２八金'],
    ['82', '▲８二金']
  ])('移動先 %s は %s', (to, expected) => {
    const from = to === '55' ? '56' : '54'
    expect(formatMove(boardMove('gold', from, to), null)).toBe(expected)
  })
})

describe('formatMove: 同', () => {
  it('直前の手の移動先と同じなら「同」', () => {
    const previous = boardMove('bishop', '88', '22', { promote: true })
    const move = boardMove('silver', '31', '22', { player: 'gote' })
    expect(formatMove(move, previous)).toBe('△同銀')
  })

  it('直前の手が駒打ちでも、同じマスなら「同」', () => {
    const previous = drop('pawn', '55')
    const move = boardMove('pawn', '54', '55', { player: 'gote' })
    expect(formatMove(move, previous)).toBe('△同歩')
  })

  it('直前の手の移動先と違えば符号で表す', () => {
    const previous = boardMove('pawn', '77', '76')
    const move = boardMove('pawn', '33', '34', { player: 'gote' })
    expect(formatMove(move, previous)).toBe('△３四歩')
  })

  it('直前の手の移動元と同じマスは「同」にしない', () => {
    const previous = boardMove('pawn', '77', '76')
    const move = boardMove('bishop', '88', '77')
    expect(formatMove(move, previous)).toBe('▲７七角')
  })

  it('「同」にも成・不成を付ける', () => {
    const previous = boardMove('pawn', '23', '22', { player: 'gote' })
    expect(formatMove(boardMove('bishop', '88', '22', { promote: true }), previous)).toBe('▲同角成')
    expect(formatMove(boardMove('bishop', '88', '22'), previous)).toBe('▲同角不成')
  })
})

describe('formatMove: 駒名', () => {
  it.each<[PieceType, string]>([
    ['king', '王'],
    ['rook', '飛'],
    ['bishop', '角'],
    ['gold', '金'],
    ['silver', '銀'],
    ['knight', '桂'],
    ['lance', '香'],
    ['pawn', '歩']
  ])('%s は %s', (type, name) => {
    expect(formatMove(boardMove(type, '56', '55'), null)).toBe(`▲５五${name}`)
  })

  it('後手の王将は「玉」', () => {
    expect(formatMove(boardMove('king', '51', '52', { player: 'gote' }), null)).toBe('△５二玉')
  })

  it.each<[PieceType, string]>([
    ['silver', '成銀'],
    ['knight', '成桂'],
    ['lance', '成香'],
    ['pawn', 'と'],
    ['bishop', '馬'],
    ['rook', '龍']
  ])('成った %s は %s と表し、敵陣で動いても「不成」を付けない', (type, name) => {
    const move = boardMove(type, '53', '52', { promoted: true })
    expect(formatMove(move, null)).toBe(`▲５二${name}`)
  })
})

describe('formatMove: 成・不成', () => {
  it('敵陣へ入って成れば「成」', () => {
    expect(formatMove(boardMove('bishop', '88', '22', { promote: true }), null)).toBe('▲２二角成')
  })

  it('敵陣へ入って成らなければ「不成」', () => {
    expect(formatMove(boardMove('pawn', '94', '93'), null)).toBe('▲９三歩不成')
  })

  it('敵陣から出るときに成らなければ「不成」', () => {
    expect(formatMove(boardMove('silver', '53', '64'), null)).toBe('▲６四銀不成')
  })

  it('敵陣から出るときに成れば「成」', () => {
    expect(formatMove(boardMove('silver', '53', '64', { promote: true }), null)).toBe('▲６四銀成')
  })

  it('後手は七〜九段目が敵陣', () => {
    const into = boardMove('pawn', '56', '57', { player: 'gote' })
    expect(formatMove(into, null)).toBe('△５七歩不成')
    const promoted = boardMove('pawn', '56', '57', { player: 'gote', promote: true })
    expect(formatMove(promoted, null)).toBe('△５七歩成')
  })

  it('後手にとって一〜三段目は敵陣ではないので何も付けない', () => {
    const move = boardMove('silver', '52', '53', { player: 'gote' })
    expect(formatMove(move, null)).toBe('△５三銀')
  })

  it('敵陣に関係しない手には何も付けない', () => {
    expect(formatMove(boardMove('silver', '55', '54'), null)).toBe('▲５四銀')
  })

  it.each<[PieceType, string]>([
    ['gold', '金'],
    ['king', '王']
  ])('成れない %s には敵陣でも「不成」を付けない', (type, name) => {
    expect(formatMove(boardMove(type, '54', '53'), null)).toBe(`▲５三${name}`)
  })
})

describe('formatMove: 駒打ち', () => {
  it('常に「打」を付ける', () => {
    expect(formatMove(drop('bishop', '95', 'gote'), null)).toBe('△９五角打')
    expect(formatMove(drop('gold', '52'), null)).toBe('▲５二金打')
  })

  it('敵陣へ打っても「不成」を付けない', () => {
    expect(formatMove(drop('silver', '53'), null)).toBe('▲５三銀打')
  })
})

describe('forcedPromotionMessage', () => {
  function notice(
    owner: Player,
    pieceType: ForcedPromotionNotice['pieceType'],
    notation: string
  ): ForcedPromotionNotice {
    return { kind: 'forcedPromotion', owner, pieceType, notation }
  }

  it('設計書の例文と一致する', () => {
    expect(forcedPromotionMessage(notice('sente', 'pawn', '▲９一歩成'))).toEqual({
      title: '自動で成りました',
      body: '歩は一段目では動けないため、成りを選ばずに「と」になりました（▲９一歩成）。'
    })
  })

  it.each<[Player, ForcedPromotionNotice['pieceType'], string, string]>([
    [
      'gote',
      'pawn',
      '△９九歩成',
      '歩は九段目では動けないため、成りを選ばずに「と」になりました（△９九歩成）。'
    ],
    [
      'sente',
      'lance',
      '▲１一香成',
      '香は一段目では動けないため、成りを選ばずに「成香」になりました（▲１一香成）。'
    ],
    [
      'gote',
      'lance',
      '△１九香成',
      '香は九段目では動けないため、成りを選ばずに「成香」になりました（△１九香成）。'
    ],
    [
      'sente',
      'knight',
      '▲３二桂成',
      '桂は一・二段目では動けないため、成りを選ばずに「成桂」になりました（▲３二桂成）。'
    ],
    [
      'gote',
      'knight',
      '△２八桂成',
      '桂は八・九段目では動けないため、成りを選ばずに「成桂」になりました（△２八桂成）。'
    ]
  ])('%s の %s（%s）', (owner, pieceType, notation, body) => {
    expect(forcedPromotionMessage(notice(owner, pieceType, notation))).toEqual({
      title: '自動で成りました',
      body
    })
  })
})
