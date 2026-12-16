import { describe, it, expect } from 'vitest'
import {
  HAND_ORDER,
  pieceChar,
  handPieceChar,
  kifuPieceName,
  promotedName,
  playerName,
  playerMark,
  opponent,
  canPieceTypePromote,
  pieceLabel
} from './pieces'
import type { HandPieceType, PieceType, Player } from './types'

// [駒種, 成り, 盤上の 1 文字, 棋譜の駒名]
const PIECE_TABLE: [PieceType, boolean, string, string][] = [
  ['rook', false, '飛', '飛'],
  ['rook', true, '龍', '龍'],
  ['bishop', false, '角', '角'],
  ['bishop', true, '馬', '馬'],
  ['gold', false, '金', '金'],
  ['silver', false, '銀', '銀'],
  ['silver', true, '全', '成銀'],
  ['knight', false, '桂', '桂'],
  ['knight', true, '圭', '成桂'],
  ['lance', false, '香', '香'],
  ['lance', true, '杏', '成香'],
  ['pawn', false, '歩', '歩'],
  ['pawn', true, 'と', 'と']
]
const PLAYERS: Player[] = ['sente', 'gote']

describe('HAND_ORDER', () => {
  it('飛角金銀桂香歩の順', () => {
    expect(HAND_ORDER).toEqual(['rook', 'bishop', 'gold', 'silver', 'knight', 'lance', 'pawn'])
  })
})

describe.each(PLAYERS)('pieceChar / kifuPieceName（%s）', (owner) => {
  it.each(PIECE_TABLE)('%s promoted=%s → %s / %s', (type, promoted, char, name) => {
    expect(pieceChar({ type, owner, promoted })).toBe(char)
    expect(kifuPieceName({ type, owner, promoted })).toBe(name)
  })
})

describe('王将の字（先手は王、後手は玉）', () => {
  it.each<[Player, string]>([
    ['sente', '王'],
    ['gote', '玉']
  ])('%s の王将は「%s」（盤の字・棋譜の駒名・アクセシブル名）', (owner, char) => {
    const king = { type: 'king' as const, owner, promoted: false }
    expect(pieceChar(king)).toBe(char)
    expect(kifuPieceName(king)).toBe(char)
    expect(pieceLabel(king)).toBe(`${playerName(owner)}の${char}`)
  })
})

describe('handPieceChar', () => {
  it.each<[HandPieceType, string]>([
    ['rook', '飛'],
    ['bishop', '角'],
    ['gold', '金'],
    ['silver', '銀'],
    ['knight', '桂'],
    ['lance', '香'],
    ['pawn', '歩']
  ])('%s → %s', (type, char) => {
    expect(handPieceChar(type)).toBe(char)
  })
})

describe('promotedName', () => {
  it.each([
    ['rook', '龍'],
    ['bishop', '馬'],
    ['silver', '成銀'],
    ['knight', '成桂'],
    ['lance', '成香'],
    ['pawn', 'と']
  ] as const)('%s → %s', (type, name) => {
    expect(promotedName(type)).toBe(name)
  })
})

describe('手番の表記', () => {
  it('playerName', () => {
    expect(playerName('sente')).toBe('先手')
    expect(playerName('gote')).toBe('後手')
  })
  it('playerMark', () => {
    expect(playerMark('sente')).toBe('▲')
    expect(playerMark('gote')).toBe('△')
  })
  it('opponent', () => {
    expect(opponent('sente')).toBe('gote')
    expect(opponent('gote')).toBe('sente')
  })
})

describe('canPieceTypePromote', () => {
  it.each<[PieceType, boolean]>([
    ['king', false],
    ['gold', false],
    ['rook', true],
    ['bishop', true],
    ['silver', true],
    ['knight', true],
    ['lance', true],
    ['pawn', true]
  ])('%s → %s', (type, expected) => {
    expect(canPieceTypePromote(type)).toBe(expected)
  })
})

describe('pieceLabel', () => {
  it.each(PIECE_TABLE)('%s promoted=%s は手番と駒名', (type, promoted, _char, name) => {
    expect(pieceLabel({ type, owner: 'sente', promoted })).toBe(`先手の${name}`)
    expect(pieceLabel({ type, owner: 'gote', promoted })).toBe(`後手の${name}`)
  })
})
