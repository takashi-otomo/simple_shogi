/** 盤・駒・局面・指し手の型。座標系は square.ts の冒頭を参照 */

export type Player = 'sente' | 'gote'

export type PieceType = 'king' | 'rook' | 'bishop' | 'gold' | 'silver' | 'knight' | 'lance' | 'pawn'

/** 持ち駒になりうる駒（王以外） */
export type HandPieceType = Exclude<PieceType, 'king'>

export interface Piece {
  readonly type: PieceType
  readonly owner: Player
  readonly promoted: boolean
}

export type Cell = Piece | null

/** 9×9。board[row][col] */
export type Board = readonly (readonly Cell[])[]

export interface Square {
  readonly row: number
  readonly col: number
}

/** 駒種ごとの枚数 */
export type Hand = Readonly<Record<HandPieceType, number>>

export type Hands = Readonly<Record<Player, Hand>>

/** 局面: 盤・持ち駒・手番 */
export interface Position {
  readonly board: Board
  readonly hands: Hands
  readonly turn: Player
}

export interface BoardMove {
  readonly kind: 'move'
  readonly player: Player
  readonly from: Square
  readonly to: Square
  /** 動かす前の駒 */
  readonly piece: Piece
  /** この手で成るか */
  readonly promote: boolean
  /** 取った駒（取る前の状態のまま。成り駒なら promoted: true） */
  readonly captured: Piece | null
}

export interface DropMove {
  readonly kind: 'drop'
  readonly player: Player
  readonly to: Square
  readonly pieceType: HandPieceType
}

export type Move = BoardMove | DropMove

/** 棋譜の 1 手 */
export interface KifuEntry {
  readonly move: Move
  /** 例: ▲７六歩 / △同銀 / ▲２二角成 / ▲９三歩不成 / △９五角打 */
  readonly notation: string
  /** 行き所のない駒のため自動で成った手 */
  readonly forcedPromotion: boolean
  /** この手で相手の王に王手をかけたか（連続王手の千日手の判定に使う） */
  readonly check: boolean
}
