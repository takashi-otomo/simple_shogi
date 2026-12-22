/** 盤・駒・局面・指し手の型。座標系は square.ts の冒頭を参照 */

export type Player = 'sente' | 'gote'

export type PieceType = 'king' | 'rook' | 'bishop' | 'gold' | 'silver' | 'knight' | 'lance' | 'pawn'

/** 持ち駒になりうる駒（王以外） */
export type HandPieceType = Exclude<PieceType, 'king'>

export interface Piece {
  type: PieceType
  owner: Player
  promoted: boolean
}

export type Cell = Piece | null

/** 9×9。board[row][col] */
export type Board = Cell[][]

export interface Square {
  row: number
  col: number
}

/** 駒種ごとの枚数 */
export type Hand = Record<HandPieceType, number>

export type Hands = Record<Player, Hand>

/** 局面: 盤・持ち駒・手番 */
export interface Position {
  board: Board
  hands: Hands
  turn: Player
}

export interface BoardMove {
  kind: 'move'
  player: Player
  from: Square
  to: Square
  /** 動かす前の駒 */
  piece: Piece
  /** この手で成るか */
  promote: boolean
  /** 取った駒（取る前の状態のまま。成り駒なら promoted: true） */
  captured: Piece | null
}

export interface DropMove {
  kind: 'drop'
  player: Player
  to: Square
  pieceType: HandPieceType
}

export type Move = BoardMove | DropMove

/** 棋譜の 1 手 */
export interface KifuEntry {
  move: Move
  /** 例: ▲７六歩 / △同銀 / ▲２二角成 / ▲９三歩不成 / △９五角打 */
  notation: string
  /** 行き所のない駒のため自動で成った手 */
  forcedPromotion: boolean
  /** この手で相手の王に王手をかけたか（連続王手の千日手の判定に使う） */
  check: boolean
}
