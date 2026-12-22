import type { HandPieceType, Piece, PieceType, Player } from './types'

type PromotableType = Exclude<PieceType, 'king' | 'gold'>

/**
 * 持ち駒の種類の並び（強い順）。駒台の表示の順と、千日手の判定に使う局面のキー（repetition.ts）の両方に使う。
 * 並びを変えると、その両方が変わる
 */
export const HAND_ORDER: readonly HandPieceType[] = [
  'rook',
  'bishop',
  'gold',
  'silver',
  'knight',
  'lance',
  'pawn'
]

const BASE_CHARS: Record<PieceType, string> = {
  king: '王',
  rook: '飛',
  bishop: '角',
  gold: '金',
  silver: '銀',
  knight: '桂',
  lance: '香',
  pawn: '歩'
}

/** 王将の字。先手は「王」、後手は「玉」 */
const KING_CHARS: Record<Player, string> = { sente: '王', gote: '玉' }

const PROMOTED_CHARS: Record<PromotableType, string> = {
  rook: '龍',
  bishop: '馬',
  silver: '全',
  knight: '圭',
  lance: '杏',
  pawn: 'と'
}

const PROMOTED_NAMES: Record<PromotableType, string> = {
  rook: '龍',
  bishop: '馬',
  silver: '成銀',
  knight: '成桂',
  lance: '成香',
  pawn: 'と'
}

const PLAYER_NAMES: Record<Player, string> = { sente: '先手', gote: '後手' }
const PLAYER_MARKS: Record<Player, string> = { sente: '▲', gote: '△' }

export function canPieceTypePromote(type: PieceType): type is PromotableType {
  return type !== 'king' && type !== 'gold'
}

/** 盤上の 1 文字 */
export function pieceChar(piece: Piece): string {
  if (piece.type === 'king') return KING_CHARS[piece.owner]
  if (piece.promoted && canPieceTypePromote(piece.type)) return PROMOTED_CHARS[piece.type]
  return BASE_CHARS[piece.type]
}

export function handPieceChar(type: HandPieceType): string {
  return BASE_CHARS[type]
}

/** 棋譜用の駒名 */
export function kifuPieceName(piece: Piece): string {
  if (piece.type === 'king') return KING_CHARS[piece.owner]
  if (piece.promoted && canPieceTypePromote(piece.type)) return PROMOTED_NAMES[piece.type]
  return BASE_CHARS[piece.type]
}

export function promotedName(type: PromotableType): string {
  return PROMOTED_NAMES[type]
}

export function playerName(player: Player): string {
  return PLAYER_NAMES[player]
}

export function playerMark(player: Player): string {
  return PLAYER_MARKS[player]
}

/** 王将の字（先手は「王」、後手は「玉」） */
export function kingChar(player: Player): string {
  return KING_CHARS[player]
}

export function opponent(player: Player): Player {
  return player === 'sente' ? 'gote' : 'sente'
}

/** アクセシブル名 */
export function pieceLabel(piece: Piece): string {
  return `${playerName(piece.owner)}の${kifuPieceName(piece)}`
}
